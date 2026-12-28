"""Automated verification for Logic Lab (200 verified English levels, 0 fences)."""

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
import play_home  # noqa: E402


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
    def test_files_offline_english_and_no_fences(self) -> None:
        required = ["index.html", "style.css", "levels_data.js", "engine.js", "app.js"]
        self.assertFalse((HOME_APP / "igroteka_single.html").exists(), "Stale Russian bundle should be removed")
        self.assertFalse((HOME_APP / "logic_lab_single.html").exists(), "Standalone bundle should be removed")

        for name in required:
            p = HOME_APP / name
            self.assertTrue(p.is_file(), f"Missing {p}")
            text = p.read_text(encoding="utf-8")
            self.assertTrue(len(text) > 100)

            # Strictly English (zero Cyrillic anywhere in home_app/)
            cyr = re.findall(r"[А-Яа-яЁё]+", text)
            self.assertEqual(cyr, [], f"Unexpected Cyrillic in {name}: {cyr[:5]}")

            # Zero fences / grid_rooms anywhere
            self.assertNotIn("grid_rooms", text, f"Stale grid_rooms in {name}")
            self.assertNotIn("renderRooms", text, f"Stale renderRooms in {name}")

            # Zero external URLs (allow SVG XML namespace)
            sanitized = text.replace("http://www.w3.org/2000/svg", "")
            urls = re.findall(r"https?://[A-Za-z0-9._:-]+", sanitized)
            self.assertEqual(urls, [], f"Unexpected external URLs in {name}: {urls}")

        html = (HOME_APP / "index.html").read_text(encoding="utf-8")
        self.assertNotIn('type="module"', html)
        self.assertIn('lang="en"', html)
        self.assertLess(html.index("levels_data.js"), html.index("engine.js"))
        self.assertLess(html.index("engine.js"), html.index("app.js"))

    def test_js_syntax_balance(self) -> None:
        for name in ("levels_data.js", "engine.js", "app.js"):
            src = (HOME_APP / name).read_text(encoding="utf-8")
            ok, msg = _check_balanced_js(src)
            self.assertTrue(ok, f"{name}: {msg}")

    def test_all_250_levels_verified_and_smooth_progression(self) -> None:
        data = _load_levels_data()
        self.assertEqual(sorted(data.keys()), ["matchsticks", "robot", "scales", "sudoku", "symmetry"])

        for mod, lvls in data.items():
            self.assertGreaterEqual(len(lvls), 50, mod)
            diffs = [l["difficulty"] for l in lvls]
            self.assertEqual(diffs, sorted(diffs), f"{mod} difficulty not non-decreasing")
            self.assertEqual(set(diffs), {1, 2, 3, 4, 5}, f"{mod} missing tiers")

        # Full mathematical proof of all 250 levels (including Sudoku uniqueness!)
        ok, errors = build_levels.verify_all_levels(data)
        self.assertTrue(ok, "\n".join(errors[:20]))

        # Matchsticks bugfix: Clumsy Bot's Window must be 1-tap remove mode
        cb = [l for l in data["matchsticks"] if l["title"] == "Fix Clumsy Bot's Window"]
        self.assertEqual(len(cb), 1)
        self.assertEqual(cb[0]["mode"], "remove")
        self.assertEqual(cb[0]["goal"]["exact_removed"], 2)
        cb_init = build_levels.analyze_matchsticks(cb[0], cb[0]["initial_edges"])
        self.assertEqual(cb_init["loose_sticks"], ["v:0,0", "v:2,1"])
        cb_fixed = [e for e in cb[0]["initial_edges"] if e not in ("v:0,0", "v:2,1")]
        self.assertTrue(build_levels.analyze_matchsticks(cb[0], cb_fixed)["solved"])

        # Sudoku variety: emoji themes + letters + numbers, sizes 4/6/9
        su_lvls = data["sudoku"]
        self.assertEqual({l["symbol_kind"] for l in su_lvls}, {"emoji", "letter", "number"})
        self.assertEqual({l["size"] for l in su_lvls}, {4, 6, 9})
        theme_names = {l["theme_name"] for l in su_lvls}
        self.assertIn("Butterflies", theme_names)
        self.assertIn("Little People", theme_names)
        self.assertIn("Letters A–I", theme_names)
        self.assertIn("Numbers 1–9", theme_names)

        # Verify all 4 mirror modes exist in symmetry
        axis_sets = {tuple(l["axes"]) for l in data["symmetry"]}
        self.assertEqual(axis_sets, {("v",), ("h",), ("v", "h"), ("d",)})

        # Verify all 6 anti-guessing scales mechanics exist across b01..b50
        scale_lvls = data["scales"]
        scale_kinds = {l["kind"] for l in scale_lvls}
        self.assertEqual(
            scale_kinds,
            {"order", "locked_weigh", "broken_scale", "exact_slots", "transform", "find_heavy"},
        )
        kind_counts = {k: sum(1 for l in scale_lvls if l["kind"] == k) for k in scale_kinds}
        self.assertEqual(
            kind_counts,
            {"order": 10, "locked_weigh": 10, "broken_scale": 5, "exact_slots": 5, "transform": 10, "find_heavy": 10},
        )
        for l in scale_lvls:
            if l["kind"] == "broken_scale":
                self.assertEqual(len(l["clues"]), 2)
                self.assertEqual(len(l["candidates"]), 3)
            elif l["kind"] == "exact_slots":
                self.assertTrue(l["forbid_same_as_left"])
                self.assertIn(l["slot_limit"], (2, 3))
            elif l["kind"] == "transform":
                self.assertEqual(l["left_pan"].count("gift"), 1)
                self.assertNotIn("gift", l["right_pan"])
            elif l["kind"] == "find_heavy":
                self.assertGreaterEqual(3 ** l["max_weighings"], l["ball_count"])

        # Verify all 3 matchsticks modes (classic square, square+45diag, 60deg tri)
        tri_lvls = [l for l in data["matchsticks"] if l.get("grid_type") == "tri"]
        diag_sq_lvls = [l for l in data["matchsticks"] if l.get("allow_diag")]
        classic_lvls = [l for l in data["matchsticks"] if l.get("grid_type") == "square" and not l.get("allow_diag")]
        self.assertGreaterEqual(len(tri_lvls), 20)
        self.assertGreaterEqual(len(diag_sq_lvls), 5)
        self.assertGreaterEqual(len(classic_lvls), 10)
        # Diagonal matchsticks must span Tiers 1..5
        diag_tiers = {l["difficulty"] for l in (tri_lvls + diag_sq_lvls)}
        self.assertEqual(diag_tiers, {1, 2, 3, 4, 5})

        # Ensure hint system has been completely removed
        for mod, lvls in data.items():
            for l in lvls:
                self.assertNotIn("hints", l, f"{mod}/{l['id']} should not contain hints")
        app_js = (HOME_APP / "app.js").read_text(encoding="utf-8")
        self.assertNotIn("💡 Hint", app_js)
        self.assertNotIn("hintIndex", app_js)
        self.assertNotIn("hint-bubble", app_js)

        # Ensure new tactile animations, hardened drag-and-drop, weight packs & Web Audio sounds are present
        for token in (
            "spawnConfetti", "scaleWeigh", "scaleSwap", "scaleCancel", "tileOn", "robotStep",
            "attachDrag", "clientToSvg", "weight-pack-btn", "heavy-drop-zone", "pan-drop-zone",
            "setPointerCapture", "preventTouchScroll", "dragstart", "pointer-events", "drag-grip",
            "logic_lab_theme_v1", "var(--svg-clue-bg)",
        ):
            self.assertIn(token, app_js, f"Missing {token} in app.js")
        index_html = (HOME_APP / "index.html").read_text(encoding="utf-8")
        self.assertIn("logic_lab_theme_v1", index_html)
        style_css = (HOME_APP / "style.css").read_text(encoding="utf-8")
        for token in (
            "prefers-reduced-motion", "beamSwing", "confettiFall", "robotHop", "mirrorShimmer",
            "drag-layer", "weight-pack-btn", "heavy-drop-zone", "pan-drop-zone", ".draggable *",
            '[data-theme="dark"]',
        ):
            self.assertIn(token, style_css, f"Missing {token} in style.css")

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

    def test_local_http_serving(self) -> None:
        class QuietNoCacheHandler(play_home.NoCacheHTTPRequestHandler):
            def log_message(self, format: str, *args) -> None:  # noqa: A002
                pass

        handler = functools.partial(QuietNoCacheHandler, directory=str(HOME_APP))
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            for path in ("/", "/style.css?v=7", "/levels_data.js?v=7", "/engine.js?v=7", "/app.js?v=7"):
                with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5) as resp:
                    self.assertEqual(resp.status, 200)
                    cc = resp.headers.get("Cache-Control", "")
                    self.assertIn("no-store", cc, f"Expected no-store on {path}, got {cc!r}")
                    self.assertGreater(len(resp.read()), 100)
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
