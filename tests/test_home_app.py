"""Automated verification for Logic & Reading Lab (350 verified levels + TTS)."""

from __future__ import annotations

import functools
import http.server
import json
import re
import sys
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
