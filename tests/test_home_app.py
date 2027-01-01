"""Automated verification for Logic Lab (250 verified logic levels + static audio + Worker/D1)."""

from __future__ import annotations

import functools
import http.client
import http.server
import json
import re
import shutil
import sqlite3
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
            "manifest.webmanifest",
            "sw.js",
            "levels_data.js",
            "audio_manifest.js",
            "engine.js",
            "generators.js",
            "rewards.js",
            "auth.js",
            "examples.js",
            "app.js",
        ]
        self.assertFalse((HOME_APP / "igroteka_single.html").exists(), "Stale Russian bundle should be removed")
        self.assertFalse((HOME_APP / "logic_lab_single.html").exists(), "Standalone bundle should be removed")
        self.assertFalse((HOME_APP / "reading_ui.js").exists(), "Reading UI should be removed")
        self.assertFalse((HOME_APP / "illustrations.js").exists(), "Reading illustrations should be removed")
        self.assertFalse((ROOT / "build_reading_levels.py").exists(), "Reading builder should be removed")

        strict_no_cyrillic = {"index.html", "style.css", "manifest.webmanifest", "sw.js", "audio_manifest.js", "engine.js", "generators.js", "auth.js", "examples.js"}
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

            # Zero external URLs (allow SVG XML namespace + Turnstile script in auth.js)
            sanitized = text.replace("http://www.w3.org/2000/svg", "")
            if name == "auth.js":
                sanitized = sanitized.replace("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", "")
            urls = re.findall(r"https?://[A-Za-z0-9._:-]+", sanitized)
            self.assertEqual(urls, [], f"Unexpected external URLs in {name}: {urls}")

        # Verify zero Cyrillic inside all 5 logic modules
        data = _load_levels_data()
        for mod in ("matchsticks", "symmetry", "scales", "sudoku", "robot"):
            dump = json.dumps(data[mod], ensure_ascii=False)
            cyr = re.findall(r"[А-Яа-яЁё]+", dump)
            self.assertEqual(cyr, [], f"Unexpected Cyrillic in module {mod}: {cyr[:5]}")

        html = (HOME_APP / "index.html").read_text(encoding="utf-8")
        self.assertNotIn('type="module"', html)
        self.assertIn('lang="en"', html)
        self.assertLess(html.index("levels_data.js"), html.index("engine.js"))
        self.assertLess(html.index("audio_manifest.js"), html.index("app.js"))
        self.assertLess(html.index("engine.js"), html.index("generators.js"))
        self.assertLess(html.index("generators.js"), html.index("rewards.js"))
        self.assertLess(html.index("rewards.js"), html.index("auth.js"))
        self.assertLess(html.index("auth.js"), html.index("examples.js"))
        self.assertLess(html.index("examples.js"), html.index("app.js"))

    def test_js_syntax_balance(self) -> None:
        for name in ("sw.js", "levels_data.js", "audio_manifest.js", "engine.js", "generators.js", "rewards.js", "auth.js", "examples.js", "app.js"):
            src = (HOME_APP / name).read_text(encoding="utf-8")
            ok, msg = _check_balanced_js(src)
            self.assertTrue(ok, f"{name}: {msg}")

        worker_src = (ROOT / "src" / "worker.js").read_text(encoding="utf-8")
        ok, msg = _check_balanced_js(worker_src)
        self.assertTrue(ok, f"src/worker.js: {msg}")

    def test_all_250_logic_levels_verified(self) -> None:
        data = _load_levels_data()
        self.assertEqual(
            sorted(data.keys()),
            ["matchsticks", "robot", "scales", "sudoku", "symmetry"],
        )

        for mod, lvls in data.items():
            self.assertGreaterEqual(len(lvls), 50, mod)
            diffs = [l["difficulty"] for l in lvls]
            self.assertEqual(diffs, sorted(diffs), f"{mod} difficulty not non-decreasing")
            self.assertEqual(set(diffs), {1, 2, 3, 4, 5}, f"{mod} missing tiers")

        # Full mathematical proof of all 250 logic levels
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
        for token in ("PuzzleGen", "StarEconomy", "generateMatchsticks", "generateSymmetry", "generateScales", "generateRobot", "generateSpatial", "getNextStarReward"):
            self.assertIn(token, gen_js, f"Missing {token} in generators.js")
        rewards_js = (HOME_APP / "rewards.js").read_text(encoding="utf-8")
        for token in ("ACH_VERSION", "MILESTONE_LADDER", "ACHIEVEMENTS", "isTrialModule", "robot_coder", "spatial_builder", "getNextMilestone", "claimMilestones", "renderCalendar", "renderStarsCalendarDrawer", "renderAchievementsBoard", "showCelebrationQueue"):
            self.assertIn(token, rewards_js, f"Missing {token} in rewards.js")
        app_js = (HOME_APP / "app.js").read_text(encoding="utf-8")
        for token in ("VoiceBox", "AUDIO_MANIFEST", "LogicAuth", "startProcedural", "gen-bar", "logic_lab_session_v1", "logic_lab_solved_log_v1", "star-pill", "log-drawer", "window.Rewards", "ach-btn", "renderAchievementsDrawer", "auth-controls", "app-header", "hub-grid", "hub-card", "play-header", "play-back-btn", "play-pill", "bottom-sheet", "sheet-backdrop", "prompt-speak-btn", "renderSpatial", "WorkedExamples", "ex-btn"):
            self.assertIn(token, app_js, f"Missing {token} in app.js")
        style_css = (HOME_APP / "style.css").read_text(encoding="utf-8")
        for token in (".gen-bar", ".star-pill", ".stars-drawer", ".log-drawer", ".cal-grid", ".ms-card", ".ach-board", ".reward-toast", "@keyframes toastIn", "@keyframes targetCatch", ".ach-prog", ".same-sym", ".error-step", ".auth-controls", ".auth-modal", ".app-header", ".hub-grid", ".hub-card", ".play-header", ".play-back-btn", ".play-pill", ".bottom-sheet", ".sheet-backdrop", ".sheet-backdrop.sheet-enter", ".bottom-sheet.sheet-enter", ".prompt-speak-btn", ".ex-modal-backdrop", ".poly-board-svg", "repeat(3, minmax(0, 1fr))"):
            self.assertIn(token, style_css, f"Missing {token} in style.css")
        self.assertIn("updateSyncStatusInPlace", app_js)
        self.assertIn("data-sync-dot", app_js)
        # Ensure .sheet-backdrop and .bottom-sheet do NOT run entrance animations unconditionally
        m_bd = re.search(r"\.sheet-backdrop\s*\{([^}]*)\}", style_css)
        m_bs = re.search(r"\.bottom-sheet\s*\{([^}]*)\}", style_css)
        self.assertIsNotNone(m_bd)
        self.assertIsNotNone(m_bs)
        self.assertNotIn("animation:", m_bd.group(1), ".sheet-backdrop must only animate under .sheet-enter")
        self.assertNotIn("animation:", m_bs.group(1), ".bottom-sheet must only animate under .sheet-enter")

    def test_static_audio_manifest_complete(self) -> None:
        raw = (HOME_APP / "audio_manifest.js").read_text(encoding="utf-8")
        m = re.search(r"window\.AUDIO_MANIFEST\s*=\s*(\{.*\})\s*;", raw, re.DOTALL)
        self.assertIsNotNone(m, "window.AUDIO_MANIFEST assignment not found")
        manifest = json.loads(m.group(1))
        self.assertGreaterEqual(len(manifest), 150)

        for key, rel in manifest.items():
            self.assertTrue(rel.startswith("audio/") and rel.endswith(".mp3"), f"Unexpected path: {rel}")
            mp3_path = HOME_APP / rel
            self.assertTrue(mp3_path.is_file(), f"Missing audio file {mp3_path} for {key}")
            self.assertGreater(mp3_path.stat().st_size, 500, f"Suspiciously small MP3: {mp3_path}")

        # Every logic level prompt_text must be present
        data = _load_levels_data()
        for mod, lvls in data.items():
            for lvl in lvls:
                voice = "clumsy" if lvl.get("bot_role") == "clumsy" else "owl"
                txt = tts_server.strip_emojis(lvl.get("prompt_text", ""))
                k = f"{voice}|{txt}"
                self.assertIn(k, manifest, f"Missing audio for {mod}/{lvl['id']}: {k}")

        # Every achievement speak_en must be present
        rewards_src = (HOME_APP / "rewards.js").read_text(encoding="utf-8")
        speak_lines = re.findall(r'speak_en:\s*"(Achievement unlocked![^"]+)"', rewards_src)
        self.assertEqual(len(speak_lines), 15)
        for line in speak_lines:
            k = f"owl|{tts_server.strip_emojis(line)}"
            self.assertIn(k, manifest, f"Missing achievement audio: {k}")

        # Every Worked Example narration line must be present
        examples_src = (HOME_APP / "examples.js").read_text(encoding="utf-8")
        ex_lines = re.findall(r'speak:\s*"([^"]+)"', examples_src)
        self.assertGreaterEqual(len(ex_lines), 72)
        for line in ex_lines:
            k = f"owl|{tts_server.strip_emojis(line)}"
            self.assertIn(k, manifest, f"Missing example audio: {k}")

        # Fixed milestone celebration lines must be present
        for target, bonus in ((25, 5), (75, 10), (150, 15), (300, 25), (500, 40)):
            k = f"owl|Milestone reached! {target} stars! You earned a bonus of {bonus} extra stars!"
            self.assertIn(k, manifest, f"Missing milestone audio: {k}")

        # Regression checks for high-tier procedural prompt coverage (incl. Matchsticks & Spatial)
        for k in (
            "owl|Remove 2 sticks so you keep exactly 6 squares and 0 loose sticks!",
            "owl|Remove 4 sticks so you keep exactly 3 squares and 0 loose sticks!",
            "owl|Move 1 stick to make the math equation true!",
            "owl|Move 2 sticks to make the math equation true!",
            "owl|Remove 1 stick to make the math equation true!",
            "owl|Move 2 sticks so the exact same cup shape stays, and the star is outside!",
            "owl|Move 2 sticks to flip this shape upside down!",
            "owl|One of the 5 balls is heavier! Find it in at most 2 weighings.",
            "owl|One of the 12 balls is heavier! Find it in at most 3 weighings.",
            "owl|Drag or tap the 2 blocks — and rotate them — to fill the glowing cutout with zero gaps!",
            "owl|Turn the blue shape clockwise from 12 to 3! Which one matches without flipping it?",
            "owl|Turn the blue shape counter-clockwise from 12 to 9! Which one matches without flipping it?",
            "clumsy|Clumsy Bot forgot the hidden support blocks underneath! How many blocks are really in this tower?",
            "owl|Look straight along the big SIDE arrow! Match the green and orange dots to paint the flat shadow.",
            "owl|Fold this paper pattern into a cube in your mind! Tap the square opposite the star.",
        ):
            self.assertIn(k, manifest, f"Missing procedural audio: {k}")

        # Zero speechSynthesis fallback anywhere in app.js
        app_src = (HOME_APP / "app.js").read_text(encoding="utf-8")
        self.assertNotIn("speechSynthesis", app_src, "app.js must not fall back to speechSynthesis")

    def _run_js_driver(self, source: str) -> dict:
        runtime = shutil.which("node") or shutil.which("gjs")
        if not runtime:
            self.skipTest("Neither node nor gjs runtime available")
        is_node = Path(runtime).name == "node"
        print_shim = "const print = function (s) { console.log(s); };\n" if is_node else ""
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
            tmp.write(print_shim + source)
            tmp_path = Path(tmp.name)
        try:
            proc = subprocess.run([runtime, str(tmp_path)], capture_output=True, text=True, timeout=30, check=False)
            self.assertEqual(proc.returncode, 0, proc.stderr + proc.stdout)
            return json.loads(proc.stdout.strip().splitlines()[-1])
        finally:
            tmp_path.unlink(missing_ok=True)

    def test_spatial_and_examples_in_prod_engine(self) -> None:
        levels_src = (HOME_APP / "levels_data.js").read_text(encoding="utf-8")
        eng_src = (HOME_APP / "engine.js").read_text(encoding="utf-8")
        gen_src = (HOME_APP / "generators.js").read_text(encoding="utf-8")
        ex_src = (HOME_APP / "examples.js").read_text(encoding="utf-8")
        man_src = (HOME_APP / "audio_manifest.js").read_text(encoding="utf-8")

        driver = r"""
        const E = globalThis.HomeEngine;
        const PG = globalThis.PuzzleGen;
        const WE = globalThis.WorkedExamples;
        const MANIFEST = globalThis.AUDIO_MANIFEST || {};
        const errors = [];

        function normSpeech(t) {
          return String(t || "")
            .replace(/[\u2019\u2018]/g, "'")
            .replace(/[\u201c\u201d]/g, '"')
            .replace(/…/g, "...")
            .replace(/[\u{1F1E0}-\u{1F1FF}\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\uFE0E\uFE0F\u200D\u20E3]+/gu, " ")
            .replace(/\s+/g, " ")
            .trim();
        }
        function checkAudio(lvl) {
          const voice = lvl.bot_role === "clumsy" ? "clumsy" : "owl";
          const k = voice + "|" + normSpeech(lvl.prompt_text);
          if (!MANIFEST[k] && !MANIFEST["owl|" + normSpeech(lvl.prompt_text)]) {
            errors.push("MISSING_AUDIO: " + k);
          }
        }

        if (!PG.isProceduralModule("spatial")) errors.push("spatial not in LOGIC_MODULES");
        if (E.MODULES.length !== 6) errors.push("expected 6 modules, got " + E.MODULES.length);

        // Cube nets validity
        PG.VALID_CUBE_NETS.forEach(function (n, i) {
          if (!E.simulateCubeNet(n).valid) errors.push("valid net " + i + " failed");
        });
        PG.INVALID_CUBE_NETS.forEach(function (n, i) {
          if (E.simulateCubeNet(n).valid) errors.push("invalid net " + i + " accepted");
        });
        if (E.isUnambiguousCubeTower([[0,0,0],[1,1,0],[1,1,1],[1,0,0],[0,1,0]], 2)) {
          errors.push("ambiguous hidden filled back corner accepted");
        }
        if (!E.isUnambiguousCubeTower([[0,0,0],[0,0,1],[1,0,0],[0,1,0],[1,1,0]], 2)) {
          errors.push("valid 2x2 staircase rejected");
        }

        // SIDE projection mirror fix verification
        const sideLeft = E.projectCubes([[2, 2, 0]], "side", 3).cells;
        const sideRight = E.projectCubes([[2, 0, 0]], "side", 3).cells;
        if (sideLeft.join(",") !== "0,2") errors.push("SIDE left corner expected 0,2 got " + sideLeft.join(","));
        if (sideRight.join(",") !== "2,2") errors.push("SIDE right corner expected 2,2 got " + sideRight.join(","));

        // Spatial generation + Cube Nets isolation + Clock Rotation invariants
        const modes = ["polyomino", "rotation", "3d", "nets", "auto"];
        let count = 0;
        let sawCW = false;
        let sawCCW = false;
        modes.forEach(function (m) {
          for (let tier = 1; tier <= 5; tier++) {
            const reps = (m === "auto" || m === "3d") ? 12 : 6;
            for (let r = 0; r < reps; r++) {
              count++;
              const lvl = PG.generate("spatial", { tier: tier, mode: m });
              if (!lvl || lvl.family !== "spatial") { errors.push("missing spatial level"); continue; }
              checkAudio(lvl);
              if ((m === "auto" || m === "3d") && lvl.mode === "nets") {
                errors.push("nets leaked into spatial mode=" + m + " T" + tier);
              }
              if (m === "nets" && lvl.bonus_age !== "8+") {
                errors.push("nets missing bonus_age 8+");
              }
              const init = E.createInitialData(lvl);
              if (E.analyze(lvl, init).solved) errors.push(lvl.id + ": initially solved");

              const sol = E.createInitialData(lvl);
              if (lvl.mode === "polyomino") {
                if (tier === 1 && lvl.pieces.length !== 2) errors.push(lvl.id + ": tier 1 tangram should have 2 pieces");
                sol.placements = JSON.parse(JSON.stringify(lvl.solution.placements));
              } else if (lvl.mode === "rotation") {
                if (!E.isChiral(lvl.base_cells)) errors.push(lvl.id + ": non-chiral rotation");
                if (lvl.prompt_text.indexOf("°") >= 0 || lvl.title.indexOf("°") >= 0) {
                  errors.push(lvl.id + ": degree symbol found in rotation text: " + lvl.prompt_text);
                }
                if (/clockwise.*clockwise/i.test(lvl.prompt_text)) {
                  errors.push(lvl.id + ": repeated clockwise wording: " + lvl.prompt_text);
                }
                if (lvl.turn_dir === "cw") sawCW = true;
                if (lvl.turn_dir === "ccw") sawCCW = true;
                if (tier <= 3 && !lvl.anchor_cell) errors.push(lvl.id + ": missing anchor on T" + tier);
                if (tier >= 4 && lvl.anchor_cell) errors.push(lvl.id + ": unexpected anchor on T" + tier);
                sol.picked_id = lvl.solution.picked_id;
              } else if (lvl.mode === "cubes") {
                if (!E.isUnambiguousCubeTower(lvl.cubes, lvl.grid_size)) errors.push(lvl.id + ": ambiguous cube tower");
                const vis = E.countVisibleVsHidden(lvl.cubes);
                vis.hidden.forEach(function (hc) {
                  const without = lvl.cubes.filter(function (c) { return !(c[0] === hc[0] && c[1] === hc[1] && c[2] === hc[2]); });
                  if (E.validateGravity(without)) errors.push(lvl.id + ": non-load-bearing hidden cube");
                });
                if (lvl.subkind === "count") sol.guess = lvl.solution.guess;
                else sol.user_grid = lvl.solution.user_grid.slice();
              } else if (lvl.mode === "nets") {
                if (lvl.subkind === "opposite_face") sol.picked_cell = lvl.solution.picked_cell;
                else sol.picked_id = lvl.solution.picked_id;
              }
              const res = E.analyze(lvl, sol);
              if (!res.solved) errors.push(lvl.id + ": solution failed verify");
              const ek = WE.getKeyForLevel(lvl);
              if (!WE.EXAMPLES[ek]) errors.push("missing example for " + ek);
            }
          }
        });
        if (!sawCW || !sawCCW) errors.push("rotation generator did not produce both CW and CCW");

        // Matchsticks all 6 modes + max_moves enforcement + clean-to-clean + equation audio
        const mModes = ["auto", "square", "diag", "tri", "olympiad", "math"];
        mModes.forEach(function (gm) {
          for (let tier = 1; tier <= 5; tier++) {
            for (let r = 0; r < 10; r++) {
              count++;
              const lvl = PG.generate("matchsticks", { tier: tier, gridMode: gm });
              if (!lvl) { errors.push("null matchstick " + gm + " T" + tier); continue; }
              checkAudio(lvl);
              const init = E.createInitialData(lvl);
              const initRes = E.analyze(lvl, init);
              if (initRes.solved) errors.push(lvl.id + ": matchstick initially solved");
              if (lvl.subtype === "clean" && initRes.loose_sticks.length !== 0) {
                errors.push(lvl.id + ": clean puzzle starts with loose sticks");
              }
              const solRes = E.analyze(lvl, { edges: lvl.solution.edges.slice() });
              if (!solRes.solved) errors.push(lvl.id + ": matchstick sol failed " + JSON.stringify(solRes.checks));
              if (lvl.goal.max_moves !== undefined && solRes.moves_used > lvl.goal.max_moves) {
                errors.push(lvl.id + ": solution exceeds max_moves");
              }
              if (lvl.grid_type === "equation" && (!solRes.equation || !solRes.equation.holds)) {
                errors.push(lvl.id + ": equation solution does not hold");
              }
            }
          }
        });

        // Verify strict max_moves failure when exceeding budget
        const olyCup = PG.generate("matchsticks", { tier: 3, gridMode: "olympiad" });
        if (olyCup && olyCup.goal && olyCup.goal.max_moves !== undefined) {
          const zeroMoveCheck = E.analyze(olyCup, { edges: olyCup.initial_edges.slice() });
          if (zeroMoveCheck.solved) errors.push("0-move olympiad should not pass");
        }
        // Explicitly test max_moves > budget on a 2-move clean triangle puzzle
        const testMaxMoveLvl = {
          family: "matchsticks", grid_type: "square", allow_diag: false, cols: 4, rows: 3, mode: "move",
          initial_edges: ["h:0,0","h:0,1","v:0,0","v:1,0"],
          goal: { exact_stick_count: 4, exact_total_squares: 1, max_loose_sticks: 0, max_moves: 1 },
        };
        const twoMovesRes = E.analyze(testMaxMoveLvl, { edges: ["h:2,1","h:2,2","v:2,1","v:3,1"] });
        if (twoMovesRes.solved) errors.push("max_moves=1 should reject 4-move shift");

        // Verify audio manifest coverage for symmetry, scales, robot
        for (let tier = 1; tier <= 5; tier++) {
          ["auto","v","h","vh","d"].forEach(function (ax) {
            for (let i = 0; i < 4; i++) checkAudio(PG.generate("symmetry", { tier: tier, axes: ax }));
          });
          ["auto","order","locked_weigh","broken_scale","exact_slots","transform","find_heavy"].forEach(function (k) {
            for (let i = 0; i < 4; i++) checkAudio(PG.generate("scales", { tier: tier, kind: k }));
          });
          ["auto","build","fix"].forEach(function (bm) {
            const bug = bm === "build" ? false : (bm === "fix" ? true : "auto");
            for (let i = 0; i < 4; i++) checkAudio(PG.generate("robot", { tier: tier, bugMode: bug }));
          });
        }

        // Ensure WorkedExamples covers all 24 dedicated challenge keys & routes every subtype
        const expectedKeys = [
          "matchsticks_move", "matchsticks_remove", "matchsticks_tri", "matchsticks_diag", "matchsticks_olympiad", "matchsticks_math",
          "symmetry_v", "symmetry_h", "symmetry_vh", "symmetry_d",
          "scales_order", "scales_weigh", "scales_liar", "scales_slots", "scales_algebra", "scales_balls",
          "sudoku", "robot_build", "robot_fix",
          "spatial_polyomino", "spatial_rotation", "spatial_cubes_count", "spatial_cubes_shadow", "spatial_nets",
        ];
        expectedKeys.forEach(function (k) {
          if (!WE.EXAMPLES[k] || WE.EXAMPLES[k].steps.length !== 3) errors.push("bad example " + k);
        });
        const routingChecks = [
          [{ family: "matchsticks", grid_type: "square", mode: "move" }, "matchsticks_move"],
          [{ family: "matchsticks", grid_type: "square", mode: "remove" }, "matchsticks_remove"],
          [{ family: "matchsticks", grid_type: "tri", mode: "move" }, "matchsticks_tri"],
          [{ family: "matchsticks", grid_type: "square", allow_diag: true, mode: "move" }, "matchsticks_diag"],
          [{ family: "matchsticks", subtype: "olympiad", mode: "move" }, "matchsticks_olympiad"],
          [{ family: "matchsticks", grid_type: "equation", mode: "move" }, "matchsticks_math"],
          [{ family: "symmetry", axes: ["v"] }, "symmetry_v"],
          [{ family: "symmetry", axes: ["h"] }, "symmetry_h"],
          [{ family: "symmetry", axes: ["v", "h"] }, "symmetry_vh"],
          [{ family: "symmetry", axes: ["d"] }, "symmetry_d"],
          [{ family: "scales", kind: "order" }, "scales_order"],
          [{ family: "scales", kind: "locked_weigh" }, "scales_weigh"],
          [{ family: "scales", kind: "broken_scale" }, "scales_liar"],
          [{ family: "scales", kind: "exact_slots" }, "scales_slots"],
          [{ family: "scales", kind: "transform" }, "scales_algebra"],
          [{ family: "scales", kind: "find_heavy" }, "scales_balls"],
          [{ family: "sudoku" }, "sudoku"],
          [{ family: "robot", initial_program: [] }, "robot_build"],
          [{ family: "robot", initial_program: ["F", "L"] }, "robot_fix"],
          [{ family: "spatial", mode: "polyomino" }, "spatial_polyomino"],
          [{ family: "spatial", mode: "rotation" }, "spatial_rotation"],
          [{ family: "spatial", mode: "cubes", subkind: "count" }, "spatial_cubes_count"],
          [{ family: "spatial", mode: "cubes", subkind: "blueprint" }, "spatial_cubes_shadow"],
          [{ family: "spatial", mode: "nets" }, "spatial_nets"],
        ];
        routingChecks.forEach(function (pair) {
          const got = WE.getKeyForLevel(pair[0]);
          if (got !== pair[1]) errors.push("route mismatch: expected " + pair[1] + " got " + got);
        });

        print(JSON.stringify({ count: count, errors: errors }));
        """
        preamble = "globalThis.window = globalThis; globalThis.localStorage = { getItem: function(){ return null; }, setItem: function(){} };\n"
        result = self._run_js_driver(preamble + levels_src + "\n" + eng_src + "\n" + gen_src + "\n" + ex_src + "\n" + man_src + "\n" + driver)
        self.assertGreaterEqual(result["count"], 450)
        self.assertEqual(result["errors"], [], "\n".join(result["errors"][:15]))

    def test_worked_examples_waits_for_speech_end(self) -> None:
        ex_src = (HOME_APP / "examples.js").read_text(encoding="utf-8")
        driver = r"""
        const errors = [];
        let now = 10000;
        let nextTimerId = 1;
        const timers = [];

        globalThis.Date = Object.create(Date);
        globalThis.Date.now = function () { return now; };
        globalThis.setTimeout = function (fn, ms) {
          const id = nextTimerId++;
          timers.push({ id: id, at: now + (ms || 0), fn: fn, cancelled: false });
          return id;
        };
        globalThis.clearTimeout = function (id) {
          timers.forEach(function (t) { if (t.id === id) t.cancelled = true; });
        };

        function advanceBy(ms) {
          const target = now + ms;
          while (true) {
            let earliest = null;
            for (let i = 0; i < timers.length; i++) {
              const t = timers[i];
              if (!t.cancelled && t.at <= target) {
                if (!earliest || t.at < earliest.at) earliest = t;
              }
            }
            if (!earliest) break;
            earliest.cancelled = true;
            now = earliest.at;
            earliest.fn();
          }
          now = target;
        }

        function makeEl(tag) {
          let _innerHTML = "";
          const el = {
            tagName: tag,
            className: "",
            textContent: "",
            disabled: false,
            children: [],
            parentNode: null,
            attrs: {},
            listeners: {},
            get innerHTML() { return _innerHTML; },
            set innerHTML(v) {
              _innerHTML = String(v);
              if (_innerHTML === "") {
                el.children.forEach(function (c) { c.parentNode = null; });
                el.children = [];
              }
            },
            setAttribute: function (k, v) { el.attrs[k] = String(v); },
            getAttribute: function (k) { return el.attrs[k] || null; },
            appendChild: function (child) {
              child.parentNode = el;
              el.children.push(child);
              return child;
            },
            removeChild: function (child) {
              const idx = el.children.indexOf(child);
              if (idx >= 0) el.children.splice(idx, 1);
              child.parentNode = null;
            },
            addEventListener: function (ev, fn) {
              if (!el.listeners[ev]) el.listeners[ev] = [];
              el.listeners[ev].push(fn);
            },
            click: function () {
              (el.listeners.click || []).forEach(function (fn) { fn({ target: el }); });
            },
            classList: {
              add: function () {},
              remove: function () {},
            },
          };
          return el;
        }

        const body = makeEl("body");
        globalThis.document = {
          body: body,
          createElement: makeEl,
          createElementNS: function (_, tag) { return makeEl(tag); },
        };
        globalThis.window = globalThis;
        globalThis.localStorage = { getItem: function () { return null; }, setItem: function () {} };

        function findByClass(root, cls) {
          if ((root.className || "").split(/\s+/).indexOf(cls) >= 0) return root;
          for (let i = 0; i < (root.children || []).length; i++) {
            const found = findByClass(root.children[i], cls);
            if (found) return found;
          }
          return null;
        }

        function activeStep(backdrop) {
          const dots = findByClass(backdrop, "ex-dots").children;
          for (let i = 0; i < dots.length; i++) {
            if ((dots[i].className || "").indexOf("active") >= 0) return i;
          }
          return -1;
        }

        function playButton(backdrop) {
          return findByClass(backdrop, "ex-controls").children[1];
        }

        function speakButton(backdrop) {
          return findByClass(backdrop, "ex-speak-btn");
        }

        """ + ex_src + r"""

        const WE = globalThis.WorkedExamples;

        // 1. Auto-play waits for onEnd rather than cutting off at 3200ms
        const calls = [];
        let stopCalls = 0;
        WE.open("matchsticks_move", {
          soundEnabled: true,
          speak: function (txt, el, onEnd) { calls.push({ txt: txt, onEnd: onEnd }); },
          stopSpeak: function () { stopCalls++; },
        });
        let backdrop = body.children[0];
        if (activeStep(backdrop) !== 0) errors.push("expected initial step 0");
        if (calls.length !== 1) errors.push("expected 1 speak call on open");

        advanceBy(3200);
        if (activeStep(backdrop) !== 0) errors.push("cut off at 3200ms before onEnd");
        advanceBy(1800); // total 5000ms
        if (activeStep(backdrop) !== 0) errors.push("cut off at 5000ms before onEnd");

        // Trigger step 0 onEnd; should pause 750ms before advancing to step 1
        calls[0].onEnd();
        advanceBy(700);
        if (activeStep(backdrop) !== 0) errors.push("advanced before 750ms post-speech pause");
        advanceBy(50);
        if (activeStep(backdrop) !== 1 || calls.length !== 2) errors.push("failed to advance to step 1 after pause");

        // Step 1 -> wait 4100ms, finish, pause 750ms -> step 2
        advanceBy(4100);
        if (activeStep(backdrop) !== 1) errors.push("step 1 advanced before onEnd");
        calls[1].onEnd();
        advanceBy(750);
        if (activeStep(backdrop) !== 2 || calls.length !== 3) errors.push("failed to advance to step 2");

        // Step 2 finishes -> switches button to Replay
        advanceBy(4200);
        calls[2].onEnd();
        if (playButton(backdrop).textContent !== "▶ Replay") {
          errors.push("expected Replay button after last step, got " + playButton(backdrop).textContent);
        }
        WE.close();

        // 2. Pausing cancels pending timers, calls stopSpeak, and ignores stale onEnd
        const calls2 = [];
        let stops2 = 0;
        WE.open("symmetry_v", {
          soundEnabled: true,
          speak: function (txt, el, onEnd) { calls2.push({ txt: txt, onEnd: onEnd }); },
          stopSpeak: function () { stops2++; },
        });
        backdrop = body.children[0];
        advanceBy(1000);
        playButton(backdrop).click();
        if (stops2 !== 1) errors.push("pause did not call stopSpeak");
        calls2[0].onEnd();
        advanceBy(2000);
        if (activeStep(backdrop) !== 0 || calls2.length !== 1) {
          errors.push("stale onEnd or timer advanced while paused");
        }
        WE.close();

        // 3. Clicking speak button during auto-play cancels pending advance and resumes after replay onEnd
        const calls3 = [];
        WE.open("robot_build", {
          soundEnabled: true,
          speak: function (txt, el, onEnd) { calls3.push({ txt: txt, onEnd: onEnd }); },
          stopSpeak: function () {},
        });
        backdrop = body.children[0];
        advanceBy(4000);
        calls3[0].onEnd();
        advanceBy(400); // mid-pause before advancing
        speakButton(backdrop).click();
        if (calls3.length !== 2) errors.push("speak button did not replay step 0");
        advanceBy(500);
        if (activeStep(backdrop) !== 0) errors.push("pending auto timer fired after manual replay");
        advanceBy(3600);
        calls3[1].onEnd();
        advanceBy(750);
        if (activeStep(backdrop) !== 1 || calls3.length !== 3) {
          errors.push("auto-play did not resume after manual replay onEnd");
        }
        WE.close();

        // 4. soundEnabled: false advances via silent timer without calling speak
        let silentSpeakCalls = 0;
        WE.open("sudoku", {
          soundEnabled: false,
          speak: function (txt, el, onEnd) { silentSpeakCalls++; },
          stopSpeak: function () {},
        });
        backdrop = body.children[0];
        if (silentSpeakCalls !== 0) errors.push("speak called when soundEnabled is false");
        advanceBy(3799);
        if (activeStep(backdrop) !== 0) errors.push("silent step advanced too early");
        advanceBy(1);
        if (activeStep(backdrop) !== 1 || silentSpeakCalls !== 0) {
          errors.push("silent step did not advance at 3800ms");
        }
        WE.close();

        print(JSON.stringify({ errors: errors }));
        """
        result = self._run_js_driver(driver)
        self.assertEqual(result["errors"], [], "\n".join(result["errors"]))

    def test_worker_and_d1_schema_valid(self) -> None:
        schema_path = ROOT / "migrations" / "0001_init.sql"
        self.assertTrue(schema_path.is_file())
        sql = schema_path.read_text(encoding="utf-8")

        conn = sqlite3.connect(":memory:")
        try:
            conn.execute("PRAGMA foreign_keys = ON")
            conn.executescript(sql)
            conn.execute(
                "INSERT INTO users (id, username, username_lower, password_hash, password_salt, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                ("u1", "FoxKid", "foxkid", "hash", "salt", 1000),
            )
            conn.execute(
                "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                ("th1", "u1", 1000, 2000),
            )
            conn.execute(
                "INSERT INTO progress (user_id, payload, updated_at, version) VALUES (?, ?, ?, ?)",
                ("u1", '{"v":1,"doneIds":[],"solvedLog":[],"rewards":{},"prefs":{"theme":"dark","sound":true}}', 1000, 1),
            )
            conn.execute(
                "INSERT INTO rate_limits (bucket_key, count, window_start, blocked_until) VALUES (?, ?, ?, ?)",
                ("signup:ip:abc", 1, 1000, 0),
            )
            conn.execute(
                "INSERT INTO daily_counters (day_key, count) VALUES (?, ?)",
                ("signup:2026-12-30", 1),
            )
            # Cascade delete check
            conn.execute("DELETE FROM users WHERE id = 'u1'")
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 0)
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM progress").fetchone()[0], 0)
        finally:
            conn.close()

        worker_src = (ROOT / "src" / "worker.js").read_text(encoding="utf-8")
        for token in (
            "PBKDF2",
            "challenges.cloudflare.com/turnstile/v0/siteverify",
            "HttpOnly",
            "SameSite=Lax",
            "rate_limits",
            "daily_counters",
            "verifySameOrigin",
            "/api/config",
            "/api/auth/me",
            "/api/auth/signup",
            "/api/auth/signin",
            "/api/auth/signout",
            "/api/progress",
        ):
            self.assertIn(token, worker_src, f"Missing {token} in src/worker.js")

        wrangler = json.loads((ROOT / "wrangler.jsonc").read_text(encoding="utf-8"))
        self.assertTrue(wrangler["observability"]["enabled"])
        self.assertTrue(wrangler["observability"]["traces"]["enabled"])
        self.assertEqual(wrangler["assets"]["directory"], "./home_app")
        self.assertIn("/api/*", wrangler["assets"]["run_worker_first"])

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

    def test_pwa_manifest_icons_and_service_worker(self) -> None:
        import struct

        manifest_path = HOME_APP / "manifest.webmanifest"
        self.assertTrue(manifest_path.is_file())
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for key in ("name", "short_name", "start_url", "display", "theme_color", "background_color", "icons"):
            self.assertIn(key, manifest, f"Missing {key} in manifest.webmanifest")
        self.assertEqual(manifest["display"], "standalone")

        icons = manifest["icons"]
        sizes_seen = set()
        has_maskable = False
        for entry in icons:
            icon_file = HOME_APP / entry["src"]
            self.assertTrue(icon_file.is_file(), f"Missing icon file: {icon_file}")
            raw = icon_file.read_bytes()
            self.assertEqual(raw[:8], b"\x89PNG\r\n\x1a\n", f"Not a valid PNG: {icon_file}")
            w, h = struct.unpack(">II", raw[16:24])
            self.assertEqual(entry["sizes"], f"{w}x{h}", f"Size mismatch for {entry['src']}")
            sizes_seen.add(entry["sizes"])
            if "maskable" in entry.get("purpose", ""):
                has_maskable = True
        self.assertIn("192x192", sizes_seen)
        self.assertIn("512x512", sizes_seen)
        self.assertTrue(has_maskable, "Missing maskable icon in manifest.webmanifest")

        apple_icon = HOME_APP / "icons" / "apple-touch-icon.png"
        self.assertTrue(apple_icon.is_file())
        apple_raw = apple_icon.read_bytes()
        self.assertEqual(apple_raw[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">II", apple_raw[16:24]), (180, 180))

        svg_icon = HOME_APP / "icons" / "icon.svg"
        self.assertTrue(svg_icon.is_file())
        svg_text = svg_icon.read_text(encoding="utf-8")
        self.assertEqual(re.findall(r"[А-Яа-яЁё]+", svg_text), [])
        svg_sanitized = svg_text.replace("http://www.w3.org/2000/svg", "")
        self.assertEqual(re.findall(r"https?://[A-Za-z0-9._:-]+", svg_sanitized), [])

        html = (HOME_APP / "index.html").read_text(encoding="utf-8")
        for token in ("viewport-fit=cover", 'rel="manifest"', "manifest.webmanifest", "apple-touch-icon.png", 'name="theme-color"'):
            self.assertIn(token, html, f"Missing {token} in index.html")

        sw_src = (HOME_APP / "sw.js").read_text(encoding="utf-8")
        m_ver = re.search(r'const\s+ASSET_VERSION\s*=\s*"(\d+)";', sw_src)
        self.assertIsNotNone(m_ver, "ASSET_VERSION not found in sw.js")
        sw_ver = m_ver.group(1)
        html_vers = set(re.findall(r"\?v=(\d+)", html))
        self.assertEqual(html_vers, {sw_ver}, f"index.html ?v={html_vers} does not match sw.js ASSET_VERSION={sw_ver}")

        for token in ("/api/", "206", "Content-Range", "CACHE_AUDIO", "logic-lab-audio-v1"):
            self.assertIn(token, sw_src, f"Missing {token} in sw.js")

        app_src = (HOME_APP / "app.js").read_text(encoding="utf-8")
        self.assertIn("sw.js", app_src)
        style_src = (HOME_APP / "style.css").read_text(encoding="utf-8")
        for token in ("safe-area-inset-top", "safe-area-inset-bottom"):
            self.assertIn(token, style_src, f"Missing {token} in style.css")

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
                "/style.css?v=23",
                "/levels_data.js?v=23",
                "/audio_manifest.js?v=23",
                "/engine.js?v=23",
                "/generators.js?v=23",
                "/rewards.js?v=23",
                "/auth.js?v=23",
                "/app.js?v=23",
            ):
                with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5) as resp:
                    self.assertEqual(resp.status, 200)
                    cc = resp.headers.get("Cache-Control", "")
                    self.assertIn("no-store", cc, f"Expected no-store on {path}, got {cc!r}")
                    self.assertGreater(len(resp.read()), 100)

            with urllib.request.urlopen(f"http://127.0.0.1:{port}/manifest.webmanifest", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertIn("application/manifest+json", resp.headers.get("Content-Type", ""))
                self.assertEqual(json.loads(resp.read().decode("utf-8"))["display"], "standalone")

            with urllib.request.urlopen(f"http://127.0.0.1:{port}/sw.js", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertIn("ASSET_VERSION", resp.read().decode("utf-8"))

            with urllib.request.urlopen(f"http://127.0.0.1:{port}/icons/icon-192.png", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertIn("image/png", resp.headers.get("Content-Type", ""))
                self.assertEqual(resp.read()[:8], b"\x89PNG\r\n\x1a\n")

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
