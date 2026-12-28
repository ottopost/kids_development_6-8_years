"""Automated tests for Evolvement Board engine, MCP server, and plugin bundle."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLUGIN_DIR = ROOT / ".agents" / "plugins" / "evolvement-board"
SERVER_DIR = PLUGIN_DIR / "server"
SERVER_SCRIPT = SERVER_DIR / "mcp_server.py"
UI_HTML = PLUGIN_DIR / "ui" / "board.html"

if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

import puzzles  # noqa: E402


class TestPuzzleEngine(unittest.TestCase):
    def test_match_1_initial_and_shared_wall_solution(self) -> None:
        st = puzzles.create_initial_state("match_1")
        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["stick_count"], 8)
        self.assertEqual(facts["total_squares"], 2)
        self.assertEqual(facts["shared_edges"], [])
        self.assertEqual(facts["loose_sticks"], [])
        self.assertFalse(facts["solved"])

        # Remove v:2,1 and move right square left by 1 to share v:1,1
        st = puzzles.apply_move(st, "toggle_stick", {"edge_id": "v:2,1"})
        st = puzzles.apply_move(st, "move_stick", {"from_edge": "h:2,1", "to_edge": "h:1,1"})
        st = puzzles.apply_move(st, "move_stick", {"from_edge": "h:2,2", "to_edge": "h:1,2"})
        st = puzzles.apply_move(st, "move_stick", {"from_edge": "v:3,1", "to_edge": "v:2,1"})

        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["stick_count"], 7)
        self.assertEqual(facts["total_squares"], 2)
        self.assertEqual(facts["shared_edges"], ["v:1,1"])
        self.assertEqual(facts["loose_sticks"], [])
        self.assertTrue(facts["solved"])

    def test_match_2_all_four_inner_solutions_and_loose_reject(self) -> None:
        st = puzzles.create_initial_state("match_2")
        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["stick_count"], 12)
        self.assertEqual(facts["total_squares"], 5)
        self.assertEqual(facts["squares_by_size"], {"1": 4, "2": 1})
        self.assertFalse(facts["solved"])

        # Removing 2 adjacent inner edges leaves 1 small + 1 big = 2 squares, 0 loose sticks
        for pair in [
            ("h:1,1", "v:1,1"),
            ("h:0,1", "v:1,1"),
            ("h:1,1", "v:1,0"),
            ("h:0,1", "v:1,0"),
        ]:
            s = puzzles.create_initial_state("match_2")
            s = puzzles.apply_move(s, "toggle_stick", {"edge_id": pair[0]})
            s = puzzles.apply_move(s, "toggle_stick", {"edge_id": pair[1]})
            f = puzzles.compute_facts(s)
            self.assertEqual(f["stick_count"], 10, pair)
            self.assertEqual(f["total_squares"], 2, pair)
            self.assertEqual(f["squares_by_size"], {"1": 1, "2": 1}, pair)
            self.assertEqual(f["loose_sticks"], [], pair)
            self.assertTrue(f["solved"], pair)

        # Removing 2 opposite outer edges (like Clumsy AI) leaves loose sticks -> not solved
        bad = puzzles.create_initial_state("match_2")
        bad = puzzles.apply_move(bad, "toggle_stick", {"edge_id": "h:0,0"})
        bad = puzzles.apply_move(bad, "toggle_stick", {"edge_id": "h:1,2"})
        bf = puzzles.compute_facts(bad)
        self.assertEqual(bf["total_squares"], 2)
        self.assertEqual(len(bf["loose_sticks"]), 2)
        self.assertFalse(bf["solved"])

        # In remove mode, adding a brand-new stick is ignored
        before = set(st["data"]["edges"])
        st2 = puzzles.apply_move(st, "toggle_stick", {"edge_id": "h:0,0"})
        self.assertEqual(len(st2["data"]["edges"]), len(before) - 1)

    def test_match_3_clumsy_ai_bug_and_fix(self) -> None:
        st = puzzles.create_initial_state("match_3")
        self.assertEqual(st["ai_mode"], "clumsy_student")
        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["stick_count"], 10)
        self.assertEqual(facts["total_squares"], 2)
        self.assertEqual(sorted(facts["loose_sticks"]), ["v:0,0", "v:2,1"])
        self.assertFalse(facts["solved"])

        st = puzzles.apply_move(st, "move_stick", {"from_edge": "h:1,1", "to_edge": "h:0,0"})
        st = puzzles.apply_move(st, "move_stick", {"from_edge": "v:1,1", "to_edge": "h:1,2"})
        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["stick_count"], 10)
        self.assertEqual(facts["total_squares"], 2)
        self.assertEqual(facts["loose_sticks"], [])
        self.assertTrue(facts["solved"])

    def test_rooms_1_shared_walls_transfer(self) -> None:
        st = puzzles.create_initial_state("rooms_1")
        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["house_count"], 4)
        self.assertEqual(facts["fence_perimeter"], 16)
        self.assertEqual(facts["shared_wall_count"], 0)
        self.assertFalse(facts["solved"])

        # Replace 4 corners with a 2x2 block at (1,1)..(2,2)
        for c in [[0, 0], [3, 0], [0, 3], [3, 3]]:
            st = puzzles.apply_move(st, "toggle_cell", {"x": c[0], "y": c[1]})
        for c in [[1, 1], [2, 1], [1, 2], [2, 2]]:
            st = puzzles.apply_move(st, "toggle_cell", {"x": c[0], "y": c[1]})

        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["house_count"], 4)
        self.assertEqual(facts["fence_perimeter"], 8)
        self.assertEqual(facts["shared_wall_count"], 4)
        self.assertTrue(facts["solved"])

    def test_sym_1_two_bugs_and_fix(self) -> None:
        st = puzzles.create_initial_state("sym_1")
        facts = puzzles.compute_facts(st)
        self.assertFalse(facts["solved"])
        self.assertEqual(facts["missing_cells"], [[5, 2]])
        self.assertEqual(facts["extra_cells"], [[4, 4]])

        # Toggle locked left cell must be ignored
        before = list(st["data"]["right_cells"])
        st = puzzles.apply_move(st, "toggle_cell", {"x": 1, "y": 1})
        self.assertEqual(st["data"]["right_cells"], before)

        # Fix the 2 right-side cells
        st = puzzles.apply_move(st, "toggle_cell", {"x": 5, "y": 2})
        st = puzzles.apply_move(st, "toggle_cell", {"x": 4, "y": 4})
        facts = puzzles.compute_facts(st)
        self.assertEqual(facts["mismatched_cells"], [])
        self.assertTrue(facts["is_symmetric"])
        self.assertTrue(facts["solved"])

    def test_scale_1_tilt_and_balance(self) -> None:
        st = puzzles.create_initial_state("scale_1")
        f0 = puzzles.compute_facts(st)
        self.assertEqual(f0["tilt"], "left")
        self.assertFalse(f0["solved"])

        for _ in range(3):
            st = puzzles.apply_move(st, "add_weight", {"shape": "circle"})
        f3 = puzzles.compute_facts(st)
        self.assertEqual(f3["tilt"], "balanced")
        self.assertEqual(f3["right_weight"], 3)
        self.assertTrue(f3["solved"])

        st = puzzles.apply_move(st, "add_weight", {"shape": "circle"})
        f4 = puzzles.compute_facts(st)
        self.assertEqual(f4["tilt"], "right")
        self.assertFalse(f4["solved"])

        # Undo restores balanced state
        st = puzzles.apply_move(st, "undo", {})
        f_undo = puzzles.compute_facts(st)
        self.assertEqual(f_undo["tilt"], "balanced")
        self.assertTrue(f_undo["solved"])

        # Reset returns to empty right pan
        st = puzzles.apply_move(st, "reset", {})
        self.assertEqual(st["data"]["right_pan"], [])
        self.assertEqual(len(st["history"]), 1)


class TestMcpServerAndPlugin(unittest.TestCase):
    def _rpc(self, proc: subprocess.Popen[str], req: dict) -> dict | None:
        assert proc.stdin is not None and proc.stdout is not None
        proc.stdin.write(json.dumps(req, ensure_ascii=False) + "\n")
        proc.stdin.flush()
        if "id" not in req:
            return None
        line = proc.stdout.readline()
        self.assertTrue(line, f"Expected JSON-RPC reply for {req.get('method')}")
        return json.loads(line)

    def test_plugin_manifests_and_ui_constraints(self) -> None:
        manifest = json.loads((PLUGIN_DIR / "plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["name"], "evolvement-board")
        allowed_top_keys = {
            "name", "displayName", "description", "logo", "suggestedPrompts",
            "version", "author", "homepage", "repository", "disabled",
        }
        self.assertTrue(set(manifest.keys()).issubset(allowed_top_keys))

        mcp_cfg = json.loads((PLUGIN_DIR / "mcp_config.json").read_text(encoding="utf-8"))
        self.assertIn("evolvement-board", mcp_cfg["mcpServers"])

        html = UI_HTML.read_text(encoding="utf-8")
        # Allow only the standard SVG XML namespace URI; no external scripts/links/fetch.
        sanitized_html = html.replace("http://www.w3.org/2000/svg", "")
        self.assertNotIn("https://", sanitized_html)
        self.assertNotIn("http://", sanitized_html)
        self.assertNotIn("fetch(", sanitized_html)
        for token in (
            "ui/initialize",
            "ui/notifications/initialized",
            "ui/notifications/tool-result",
            "ui/message",
            "ui/update-model-context",
            "tools/call",
        ):
            self.assertIn(token, html)

        skill = (PLUGIN_DIR / "skills" / "play-evolvement" / "SKILL.md").read_text(encoding="utf-8")
        self.assertIn("name: play-evolvement", skill)

    def test_mcp_stdio_roundtrip_and_persistence(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state_file = Path(tmp) / "state.json"

            # First server session
            proc = subprocess.Popen(
                [sys.executable, "-u", str(SERVER_SCRIPT), "--state-file", str(state_file)],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
            )
            try:
                init = self._rpc(proc, {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "initialize",
                    "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}},
                })
                self.assertEqual(init["result"]["serverInfo"]["name"], "evolvement-board")
                self.assertIn("tools", init["result"]["capabilities"])
                self.assertIn("resources", init["result"]["capabilities"])

                # Notification MUST NOT emit a response (verified because ping id=2 gets reply id=2)
                self._rpc(proc, {"jsonrpc": "2.0", "method": "notifications/initialized"})
                pong = self._rpc(proc, {"jsonrpc": "2.0", "id": 2, "method": "ping"})
                self.assertEqual(pong["id"], 2)
                self.assertEqual(pong["result"], {})

                # tools/list
                tlist = self._rpc(proc, {"jsonrpc": "2.0", "id": 3, "method": "tools/list"})
                names = {t["name"] for t in tlist["result"]["tools"]}
                self.assertEqual(
                    names,
                    {"open_board", "load_puzzle", "ai_action", "get_board_state", "app_apply_move", "app_list_puzzles"},
                )

                # resources/list & resources/read
                rlist = self._rpc(proc, {"jsonrpc": "2.0", "id": 4, "method": "resources/list"})
                self.assertEqual(rlist["result"]["resources"][0]["uri"], "ui://evolvement/board.html")
                self.assertEqual(rlist["result"]["resources"][0]["mimeType"], "text/html;profile=mcp-app")

                rread = self._rpc(proc, {
                    "jsonrpc": "2.0",
                    "id": 5,
                    "method": "resources/read",
                    "params": {"uri": "ui://evolvement/board.html"},
                })
                contents = rread["result"]["contents"][0]
                self.assertEqual(contents["mimeType"], "text/html;profile=mcp-app")
                self.assertIn("<!DOCTYPE html>", contents["text"])

                # open_board with empty {} (entrypoint launch)
                ob = self._rpc(proc, {
                    "jsonrpc": "2.0",
                    "id": 6,
                    "method": "tools/call",
                    "params": {"name": "open_board", "arguments": {}},
                })
                self.assertEqual(ob["result"]["structuredContent"]["puzzle"]["id"], "match_1")

                # app_apply_move switches to scale_1 and adds 2 circles
                self._rpc(proc, {
                    "jsonrpc": "2.0",
                    "id": 7,
                    "method": "tools/call",
                    "params": {"name": "app_apply_move", "arguments": {"op": "select_puzzle", "puzzle_id": "scale_1"}},
                })
                mv = self._rpc(proc, {
                    "jsonrpc": "2.0",
                    "id": 8,
                    "method": "tools/call",
                    "params": {"name": "app_apply_move", "arguments": {"op": "add_weight", "shape": "circle"}},
                })
                self.assertEqual(mv["result"]["structuredContent"]["facts"]["right_weight"], 1)

                # ai_action sets clumsy persona + bubble + ghost hint
                ai = self._rpc(proc, {
                    "jsonrpc": "2.0",
                    "id": 9,
                    "method": "tools/call",
                    "params": {
                        "name": "ai_action",
                        "arguments": {
                            "action": "show_ghost",
                            "targets": ["circle", "circle", "circle"],
                            "ai_mode": "clumsy_student",
                            "ai_bubble": "Кажется, хватит и одного!",
                        },
                    },
                })
                self.assertEqual(ai["result"]["structuredContent"]["state"]["ai_mode"], "clumsy_student")
                self.assertEqual(ai["result"]["structuredContent"]["state"]["ghosts"], ["circle", "circle", "circle"])
            finally:
                for stream in (proc.stdin, proc.stdout, proc.stderr):
                    if stream is not None:
                        stream.close()
                proc.wait(timeout=5)

            # Second session verifies persistence across restarts
            proc2 = subprocess.Popen(
                [sys.executable, "-u", str(SERVER_SCRIPT), "--state-file", str(state_file)],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
            )
            try:
                gs = self._rpc(proc2, {
                    "jsonrpc": "2.0",
                    "id": 10,
                    "method": "tools/call",
                    "params": {"name": "get_board_state", "arguments": {}},
                })
                sc = gs["result"]["structuredContent"]
                self.assertEqual(sc["puzzle"]["id"], "scale_1")
                self.assertEqual(sc["facts"]["right_weight"], 1)
                self.assertEqual(sc["state"]["ai_mode"], "clumsy_student")
            finally:
                for stream in (proc2.stdin, proc2.stdout, proc2.stderr):
                    if stream is not None:
                        stream.close()
                proc2.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()
