"""Automated verification for Logic & Reading Lab (350 verified levels + TTS)."""

from __future__ import annotations

import functools
import http.client
import http.server
import json
import re
import ssl
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HOME_APP = ROOT / "home_app"
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import build_levels  # noqa: E402
import build_reading_levels  # noqa: E402
import play_home  # noqa: E402
import setup_https  # noqa: E402
import tts_server  # noqa: E402


def _check_balanced_js(src: str) -> tuple[bool, str]:
    """Basic lexer-aware bracket balance checker for Vanilla JS."""
    stack: list[str] = []
    pairs = {")": "(", "]": "[", "}": "{"}
    i = 0
    n = len(src)
    in_str: str | None = None
    in_line_comment = False
    in_block_comment = False

    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""

        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
            i += 1
            continue

        if in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue

        if in_str is not None:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue

        if ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block_comment = True
            i += 2
            continue
        if ch in ("'", '"', "`"):
            in_str = ch
            i += 1
            continue
        if ch in "([{":
            stack.append(ch)
        elif ch in ")]}":
            if not stack or stack[-1] != pairs[ch]:
                return False, f"Unmatched {ch!r} at index {i} (stack={stack[-5:]})"
            stack.pop()
        i += 1

    if stack:
        return False, f"Unclosed delimiters: {stack}"
    return True, "ok"


def _load_levels_data() -> dict:
    raw = (HOME_APP / "levels_data.js").read_text(encoding="utf-8")
    m = re.search(r"window\.HOME_LEVELS\s*=\s*(\{.*\})\s*;", raw, re.DOTALL)
    assert m is not None, "window.HOME_LEVELS assignment not found"
    return json.loads(m.group(1))


class TestHomeApp(unittest.TestCase):
    def test_files_offline_and_clean_language_separation(self) -> None:
        required = [
            "index.html",
            "style.css",
            "levels_data.js",
            "illustrations.js",
            "engine.js",
            "generators.js",
            "rewards.js",
            "reading_ui.js",
            "app.js",
        ]
        self.assertFalse((HOME_APP / "igroteka_single.html").exists(), "Stale Russian bundle should be removed")
        self.assertFalse((HOME_APP / "logic_lab_single.html").exists(), "Standalone bundle should be removed")

        strict_no_cyrillic = {"index.html", "style.css", "illustrations.js", "engine.js", "generators.js"}
        for name in required:
            p = HOME_APP / name
            self.assertTrue(p.is_file(), f"Missing {p}")
            text = p.read_text(encoding="utf-8")
            self.assertTrue(len(text) > 100)

            if name in strict_no_cyrillic:
                cyr = re.findall(r"[А-Яа-яЁё]+", text)
                self.assertEqual(cyr, [], f"Unexpected Cyrillic in {name}: {cyr[:5]}")

            # Zero fences / grid_rooms anywhere
            self.assertNotIn("grid_rooms", text, f"Stale grid_rooms in {name}")
            self.assertNotIn("renderRooms", text, f"Stale renderRooms in {name}")

            # Zero external URLs (allow SVG XML namespace)
            sanitized = text.replace("http://www.w3.org/2000/svg", "")
            urls = re.findall(r"https?://[A-Za-z0-9._:-]+", sanitized)
            self.assertEqual(urls, [], f"Unexpected external URLs in {name}: {urls}")

        # Verify zero Cyrillic inside English modules (logic + reading_en)
        data = _load_levels_data()
        for mod in ("matchsticks", "symmetry", "scales", "sudoku", "robot", "reading_en"):
            dump = json.dumps(data[mod], ensure_ascii=False)
            cyr = re.findall(r"[А-Яа-яЁё]+", dump)
            self.assertEqual(cyr, [], f"Unexpected Cyrillic in English module {mod}: {cyr[:5]}")

        html = (HOME_APP / "index.html").read_text(encoding="utf-8")
        self.assertNotIn('type="module"', html)
        self.assertIn('lang="en"', html)
        self.assertLess(html.index("levels_data.js"), html.index("engine.js"))
        self.assertLess(html.index("engine.js"), html.index("generators.js"))
        self.assertLess(html.index("generators.js"), html.index("rewards.js"))
        self.assertLess(html.index("rewards.js"), html.index("app.js"))
        self.assertLess(html.index("illustrations.js"), html.index("reading_ui.js"))
        self.assertLess(html.index("reading_ui.js"), html.index("app.js"))

    def test_js_syntax_balance(self) -> None:
        for name in ("levels_data.js", "illustrations.js", "engine.js", "generators.js", "rewards.js", "reading_ui.js", "app.js"):
            src = (HOME_APP / name).read_text(encoding="utf-8")
            ok, msg = _check_balanced_js(src)
            self.assertTrue(ok, f"{name}: {msg}")

    def test_all_350_levels_verified_and_illustrations_complete(self) -> None:
        data = _load_levels_data()
        self.assertEqual(
            sorted(data.keys()),
            ["matchsticks", "reading_en", "reading_ru", "robot", "scales", "sudoku", "symmetry"],
        )

        for mod, lvls in data.items():
            self.assertGreaterEqual(len(lvls), 50, mod)
            diffs = [l["difficulty"] for l in lvls]
            self.assertEqual(diffs, sorted(diffs), f"{mod} difficulty not non-decreasing")
            self.assertEqual(set(diffs), {1, 2, 3, 4, 5}, f"{mod} missing tiers")

        # Full mathematical + art-registry proof of all 350 levels
        ok, errors = build_levels.verify_all_levels(data)
        self.assertTrue(ok, "\n".join(errors[:20]))

        # Extra reading artwork registry check
        art_keys, scene_keys = build_reading_levels.parse_illustrations_registry()
        self.assertGreaterEqual(len(art_keys), 75)
        self.assertEqual(scene_keys, {"cottage", "meadow", "night_lake", "pond", "room", "tabletop"})

        # Check reading mechanics coverage
        en_kinds = {l["kind"] for l in data["reading_en"]}
        self.assertEqual(
            en_kinds,
            {"en_sound_blend", "en_magic_e", "en_pattern_build", "en_heart_words", "en_clumsy_fix", "en_read_do"},
        )
        ru_kinds = {l["kind"] for l in data["reading_ru"]}
        self.assertEqual(
            ru_kinds,
            {
                "ru_letter_hunt",
                "ru_syllable_build",
                "ru_word_match",
                "ru_word_chain",
                "ru_clumsy_fix",
                "ru_stress_hunt",
                "ru_read_do",
            },
        )

        # Matchsticks bugfix: Clumsy Bot's Window must be 1-tap remove mode
        cb = [l for l in data["matchsticks"] if l["title"] == "Fix Clumsy Bot's Window"]
        self.assertEqual(len(cb), 1)
        self.assertEqual(cb[0]["mode"], "remove")
        self.assertEqual(cb[0]["goal"]["exact_removed"], 2)
        cb_init = build_levels.analyze_matchsticks(cb[0], cb[0]["initial_edges"])
        self.assertEqual(cb_init["loose_sticks"], ["v:0,0", "v:2,1"])
        cb_fixed = [e for e in cb[0]["initial_edges"] if e not in ("v:0,0", "v:2,1")]
        self.assertTrue(build_levels.analyze_matchsticks(cb[0], cb_fixed)["solved"])

        # Sudoku variety
        su_lvls = data["sudoku"]
        self.assertEqual({l["symbol_kind"] for l in su_lvls}, {"emoji", "letter", "number"})
        self.assertEqual({l["size"] for l in su_lvls}, {4, 6, 9})

        # Symmetry modes
        axis_sets = {tuple(l["axes"]) for l in data["symmetry"]}
        self.assertEqual(axis_sets, {("v",), ("h",), ("v", "h"), ("d",)})

        # Scales anti-guessing mechanics
        scale_lvls = data["scales"]
        scale_kinds = {l["kind"] for l in scale_lvls}
        self.assertEqual(
            scale_kinds,
            {"order", "locked_weigh", "broken_scale", "exact_slots", "transform", "find_heavy"},
        )

        # Ensure hint system remains removed and endless procedural generators + star economy are wired
        for mod, lvls in data.items():
            for l in lvls:
                self.assertNotIn("hints", l, f"{mod}/{l['id']} should not contain hints")
        engine_js = (HOME_APP / "engine.js").read_text(encoding="utf-8")
        for token in ("generateSudoku", "countSudokuSolutions", "gradeSudokuLogic"):
            self.assertIn(token, engine_js, f"Missing {token} in engine.js")
        gen_js = (HOME_APP / "generators.js").read_text(encoding="utf-8")
        for token in ("PuzzleGen", "StarEconomy", "generateMatchsticks", "generateSymmetry", "generateScales", "generateRobot", "getNextStarReward"):
            self.assertIn(token, gen_js, f"Missing {token} in generators.js")
        rewards_js = (HOME_APP / "rewards.js").read_text(encoding="utf-8")
        for token in ("MILESTONE_LADDER", "ACHIEVEMENTS", "isTrialModule", "robot_coder", "getNextMilestone", "claimMilestones", "renderCalendar", "renderStarsCalendarDrawer", "renderAchievementsBoard", "showCelebrationQueue"):
            self.assertIn(token, rewards_js, f"Missing {token} in rewards.js")
        app_js = (HOME_APP / "app.js").read_text(encoding="utf-8")
        for token in ("VoiceBox", "/api/tts/status", "ReadingUI", "startProcedural", "gen-bar", "logic_lab_session_v1", "logic_lab_solved_log_v1", "star-pill", "log-drawer", "window.Rewards", "ach-btn", "renderAchievementsDrawer", "isReadingModule", "trial-dock", "trial-banner"):
            self.assertIn(token, app_js, f"Missing {token} in app.js")
        style_css = (HOME_APP / "style.css").read_text(encoding="utf-8")
        for token in (".gen-bar", ".star-pill", ".stars-drawer", ".log-drawer", ".cal-grid", ".ms-card", ".ach-board", ".reward-overlay", "@keyframes medalFlip", "@keyframes raySpin", ".trial-dock", ".trial-banner"):
            self.assertIn(token, style_css, f"Missing {token} in style.css")

    def test_tts_server_helpers(self) -> None:
        self.assertEqual(tts_server.strip_emojis("🦉 Hello! 🎉  world"), "Hello! world")
        self.assertEqual(tts_server.normalize_ru_stress("за\u0301мок и замо\u0301к", "silero"), "з+амок и зам+ок")
        self.assertEqual(tts_server.normalize_ru_stress("з+амок и зам\u0301ок", "strip"), "замок и замок")

        k1 = tts_server.compute_cache_key("kokoro", "en", "owl", 0.92, "Hello")
        k2 = tts_server.compute_cache_key("kokoro", "en", "owl", 0.92, "Hello")
        k3 = tts_server.compute_cache_key("kokoro", "en", "clumsy", 0.92, "Hello")
        self.assertEqual(k1, k2)
        self.assertNotEqual(k1, k3)

        # Graceful status on an empty directory (CI has no models)
        empty_engine = tts_server.LocalTTSEngine(ROOT / "nonexistent_dir_for_test")
        st = empty_engine.get_status()
        self.assertFalse(st["available"])
        self.assertIsNone(st["engines"]["en"])
        self.assertIsNone(st["engines"]["ru"])

    def test_github_publication_files_exist(self) -> None:
        for rel in ("README.md", "LICENSE", ".gitignore", "CONTRIBUTING.md", ".github/workflows/ci.yml"):
            p = ROOT / rel
            self.assertTrue(p.is_file(), f"Missing GitHub file: {p}")
            self.assertGreater(p.stat().st_size, 50, f"Empty GitHub file: {p}")

    def test_parse_ip_brief_prefers_wifi_and_skips_virtual(self) -> None:
        sample = "\n".join([
            "lo               UNKNOWN        127.0.0.1/8",
            "docker0          UP             172.17.0.1/16",
            "br-abc123def     UP             172.18.0.1/16",
            "veth12345@if2    UP             172.18.0.2/16",
            "wg0              UP             10.8.0.2/24",
            "tailscale0       UNKNOWN        100.77.12.34/32",
            "enp3s0           UP             192.168.1.20/24",
            "wlp2s0           UP             192.168.1.42/24",
            "wlp3s0           DOWN           192.168.1.99/24",
        ])
        ranked = play_home.parse_ip_brief_output(sample)
        self.assertEqual(ranked, [("wlp2s0", "192.168.1.42"), ("enp3s0", "192.168.1.20")])

    def test_mdns_url_formatting(self) -> None:
        self.assertEqual(play_home.format_mdns_url("games.local", 80), "http://games.local")
        self.assertEqual(play_home.format_mdns_url("games.local.", 8080), "http://games.local:8080")
        self.assertEqual(play_home.format_mdns_url(" my-lab.local ", 8000), "http://my-lab.local:8000")
        self.assertEqual(play_home.format_mdns_url("games.local", 443, https=True), "https://games.local")
        self.assertEqual(play_home.format_mdns_url("games.local.", 8443, https=True), "https://games.local:8443")

    def test_local_tls_cert_generation_and_https_redirect(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tls_dir = Path(tmp) / "tls"
            ca_cert, server_cert, server_key = play_home.ensure_local_tls_certs(
                tls_dir=tls_dir,
                mdns_name="games.local",
                lan_ips=["192.168.1.42"],
            )
            self.assertTrue(ca_cert.is_file())
            self.assertTrue(server_cert.is_file())
            self.assertTrue(server_key.is_file())

            def _read_cert_text(path: Path) -> str:
                proc = subprocess.run(
                    ["openssl", "x509", "-in", str(path), "-noout", "-text"],
                    capture_output=True,
                    text=True,
                    check=True,
                )
                return proc.stdout

            cert_txt = _read_cert_text(server_cert)
            self.assertIn("DNS:games.local", cert_txt)
            self.assertIn("IP Address:192.168.1.42", cert_txt)

            first_bytes = server_cert.read_bytes()
            play_home.ensure_local_tls_certs(
                tls_dir=tls_dir,
                mdns_name="games.local",
                lan_ips=["192.168.1.42"],
            )
            self.assertEqual(server_cert.read_bytes(), first_bytes, "Unchanged SANs should reuse existing leaf cert")

            play_home.ensure_local_tls_certs(
                tls_dir=tls_dir,
                mdns_name="games.local",
                lan_ips=["192.168.1.99"],
            )
            cert_txt2 = _read_cert_text(server_cert)
            self.assertIn("IP Address:192.168.1.99", cert_txt2)

            class QuietHTTPSHandler(play_home.NoCacheHTTPRequestHandler):
                tts_service = None
                ca_cert_path = ca_cert

                def log_message(self, format: str, *args) -> None:  # noqa: A002
                    pass

            ssl_ctx = play_home.create_ssl_context(server_cert, server_key)
            https_handler = functools.partial(QuietHTTPSHandler, directory=str(HOME_APP))
            https_srv = play_home.ThreadingHTTPSServer(("127.0.0.1", 0), https_handler, ssl_context=ssl_ctx)
            https_port = https_srv.server_address[1]
            https_thread = threading.Thread(target=https_srv.serve_forever, daemon=True)
            https_thread.start()

            redir_handler = play_home.make_http_redirect_handler(
                https_port=https_port,
                default_host="games.local",
                ca_cert_path=ca_cert,
            )
            http_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), redir_handler)
            http_port = http_srv.server_address[1]
            http_thread = threading.Thread(target=http_srv.serve_forever, daemon=True)
            http_thread.start()

            try:
                client_ctx = ssl.create_default_context(cafile=str(ca_cert))
                for path in ("/", "/api/tts/status", "/ca.crt"):
                    with urllib.request.urlopen(
                        f"https://127.0.0.1:{https_port}{path}",
                        context=client_ctx,
                        timeout=5,
                    ) as resp:
                        self.assertEqual(resp.status, 200)
                        body = resp.read()
                        self.assertGreater(len(body), 50)
                        if path == "/ca.crt":
                            self.assertEqual(resp.headers.get("Content-Type"), "application/x-x509-ca-cert")

                conn = http.client.HTTPConnection("127.0.0.1", http_port, timeout=5)
                try:
                    conn.request("GET", "/ca.crt")
                    r_ca = conn.getresponse()
                    self.assertEqual(r_ca.status, 200)
                    self.assertEqual(r_ca.getheader("Content-Type"), "application/x-x509-ca-cert")
                    self.assertGreater(len(r_ca.read()), 100)

                    conn.request("GET", "/?test=1", headers={"Host": f"games.local:{http_port}"})
                    r_redir = conn.getresponse()
                    self.assertEqual(r_redir.status, 301)
                    self.assertEqual(
                        r_redir.getheader("Location"),
                        f"https://games.local:{https_port}/?test=1",
                    )
                    r_redir.read()
                finally:
                    conn.close()
            finally:
                http_srv.shutdown()
                http_srv.server_close()
                http_thread.join(timeout=2)
                https_srv.shutdown()
                https_srv.server_close()
                https_thread.join(timeout=2)

    def test_setup_https_helpers(self) -> None:
        ca = "/usr/local/share/ca-certificates/logic-lab-ca.crt"
        existing = {
            "policies": {
                "DisableTelemetry": True,
                "Certificates": {"Install": ["/etc/ssl/other.crt"]},
            }
        }
        merged = setup_https.merge_firefox_policy(existing, ca)
        self.assertTrue(merged["policies"]["DisableTelemetry"])
        self.assertTrue(merged["policies"]["Certificates"]["ImportEnterpriseRoots"])
        self.assertEqual(merged["policies"]["Certificates"]["Install"], ["/etc/ssl/other.crt", ca])

        merged_again = setup_https.merge_firefox_policy(merged, ca)
        self.assertEqual(merged_again["policies"]["Certificates"]["Install"].count(ca), 1)

        cleaned = setup_https.remove_firefox_policy_entry(merged_again, ca)
        assert cleaned is not None
        self.assertEqual(cleaned["policies"]["Certificates"]["Install"], ["/etc/ssl/other.crt"])

        unit = setup_https.render_systemd_unit(Path("/srv/lab"), "/usr/bin/python3", "alice", "games.local")
        self.assertIn("User=alice", unit)
        self.assertIn("AmbientCapabilities=CAP_NET_BIND_SERVICE", unit)
        self.assertIn("play_home.py --https --port 443 --http-port 80 --mdns-name games.local", unit)
        self.assertIn("avahi-daemon.service", unit)

    def test_local_http_serving_and_tts_status(self) -> None:
        class QuietNoCacheHandler(play_home.NoCacheHTTPRequestHandler):
            tts_service = None

            def log_message(self, format: str, *args) -> None:  # noqa: A002
                pass

        handler = functools.partial(QuietNoCacheHandler, directory=str(HOME_APP))
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            for path in (
                "/",
                "/style.css?v=12",
                "/levels_data.js?v=12",
                "/illustrations.js?v=12",
                "/engine.js?v=12",
                "/generators.js?v=12",
                "/rewards.js?v=12",
                "/reading_ui.js?v=12",
                "/app.js?v=12",
            ):
                with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5) as resp:
                    self.assertEqual(resp.status, 200)
                    cc = resp.headers.get("Cache-Control", "")
                    self.assertIn("no-store", cc, f"Expected no-store on {path}, got {cc!r}")
                    self.assertGreater(len(resp.read()), 100)

            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/tts/status", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                payload = json.loads(resp.read().decode("utf-8"))
                self.assertIn("available", payload)
                self.assertIn("engines", payload)
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
