#!/usr/bin/env python3
"""Zero-dependency Python stdio MCP server for Evolvement Board (SEP-1865 MCP App).

Communicates over stdin/stdout with newline-delimited JSON-RPC 2.0.
All diagnostic logs go strictly to stderr.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

# Ensure sibling module import works regardless of cwd
SERVER_DIR = Path(__file__).resolve().parent
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

from puzzles import (  # noqa: E402
    PUZZLE_ORDER,
    PUZZLES,
    apply_ai_action,
    apply_move,
    build_view_payload,
    create_initial_state,
    list_puzzles_meta,
    load_state,
    resolve_state_path,
    save_state,
    summarize_for_model,
)

APP_URI = "ui://evolvement/board.html"
UI_HTML_PATH = SERVER_DIR.parent / "ui" / "board.html"

OPEN_BOARD_META = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {
                "type": "aux_pane",
                "title": "Доска задач",
                "hideFloatingComposer": True,
            }
        ]
    },
}

INLINE_UI_META = {"ui": {"resourceUri": APP_URI}}
APP_ONLY_META = {"ui": {"visibility": ["app"]}}

TOOLS: list[dict[str, Any]] = [
    {
        "name": "open_board",
        "title": "Открыть доску задач",
        "description": (
            "Открывает интерактивную SVG-доску логических задач (6–8 лет) в боковой панели "
            "и возвращает детерминированные факты о текущем состоянии доски."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "puzzle_id": {
                    "type": "string",
                    "enum": PUZZLE_ORDER,
                    "description": "Необязательный ID задачи для открытия (по умолчанию — текущая сохранённая).",
                }
            },
            "additionalProperties": False,
        },
        "_meta": OPEN_BOARD_META,
    },
    {
        "name": "load_puzzle",
        "title": "Загрузить задачу",
        "description": (
            "Переключает доску на выбранную задачу (match_1, match_2, match_3, rooms_1, sym_1, scale_1) "
            "и при необходимости задаёт роль и реплику ИИ на доске."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "puzzle_id": {
                    "type": "string",
                    "enum": PUZZLE_ORDER,
                    "description": "ID задачи для загрузки.",
                },
                "ai_mode": {
                    "type": "string",
                    "enum": ["co_explorer", "clumsy_student"],
                    "description": "Роль ИИ: со-исследователь или неуклюжий ученик.",
                },
                "ai_bubble": {
                    "type": "string",
                    "description": "Короткая дружелюбная реплика (1–2 предложения) в облачке на доске.",
                },
            },
            "required": ["puzzle_id"],
            "additionalProperties": False,
        },
        "_meta": INLINE_UI_META,
    },
    {
        "name": "ai_action",
        "title": "Действие ИИ на доске",
        "description": (
            "Выполняет действие ИИ на интерактивной доске: подсветка детали (highlight), "
            "пунктирная подсказка (show_ghost), очистка подсказок (clear_hints), смена роли (set_persona) "
            "или ход неуклюжего ИИ (move_stick, toggle_stick, toggle_cell, set_right_pan)."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": [
                        "highlight",
                        "show_ghost",
                        "clear_hints",
                        "move_stick",
                        "toggle_stick",
                        "toggle_cell",
                        "set_right_pan",
                        "set_persona",
                    ],
                },
                "targets": {
                    "type": "array",
                    "description": (
                        "Список целей: edge_id строки (например 'h:1,1'), клетки [x,y] "
                        "или названия фигур ('circle', 'triangle', 'square')."
                    ),
                    "items": {},
                },
                "from_edge": {
                    "type": "string",
                    "description": "Исходная спичка для action='move_stick' (например 'v:2,1').",
                },
                "to_edge": {
                    "type": "string",
                    "description": "Целевое место для action='move_stick' (например 'h:1,1').",
                },
                "edge_id": {
                    "type": "string",
                    "description": "Одна спичка для action='toggle_stick'.",
                },
                "ai_mode": {
                    "type": "string",
                    "enum": ["co_explorer", "clumsy_student"],
                },
                "ai_bubble": {
                    "type": "string",
                    "description": "Короткая реплика (1–2 предложения) в облачке на доске.",
                },
            },
            "required": ["action"],
            "additionalProperties": False,
        },
        "_meta": INLINE_UI_META,
    },
    {
        "name": "get_board_state",
        "title": "Прочитать состояние доски",
        "description": (
            "Возвращает точные детерминированные факты текущего состояния доски "
            "(число квадратов, лишние/общие спички, периметр забора, ошибки симметрии, баланс весов). "
            "Всегда доверяй этим числам, не пересчитывай фигуры на глаз."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
    {
        "name": "app_apply_move",
        "title": "Применить ход игрока (app-only)",
        "description": "Внутренний инструмент для UI доски.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "op": {
                    "type": "string",
                    "enum": [
                        "get_state",
                        "select_puzzle",
                        "move_stick",
                        "toggle_stick",
                        "toggle_cell",
                        "add_weight",
                        "remove_weight",
                        "set_right_pan",
                        "undo",
                        "reset",
                    ],
                },
                "puzzle_id": {"type": "string"},
                "from_edge": {"type": "string"},
                "to_edge": {"type": "string"},
                "edge_id": {"type": "string"},
                "x": {"type": "integer"},
                "y": {"type": "integer"},
                "shape": {"type": "string"},
                "index": {"type": "integer"},
                "shapes": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["op"],
        },
        "_meta": APP_ONLY_META,
    },
    {
        "name": "app_list_puzzles",
        "title": "Список задач (app-only)",
        "description": "Внутренний инструмент для UI доски.",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
        "_meta": APP_ONLY_META,
    },
]


def _log(msg: str) -> None:
    print(f"[evolvement-board] {msg}", file=sys.stderr, flush=True)


def _send(obj: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def _send_result(req_id: Any, result: dict[str, Any]) -> None:
    _send({"jsonrpc": "2.0", "id": req_id, "result": result})


def _send_error(req_id: Any, code: int, message: str) -> None:
    _send({"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}})


def _tool_response(payload: dict[str, Any], text: str | None = None) -> dict[str, Any]:
    return {
        "content": [
            {
                "type": "text",
                "text": text if text is not None else summarize_for_model(payload),
            }
        ],
        "structuredContent": payload,
    }


def _handle_tool_call(name: str, args: dict[str, Any], state_path: Path) -> dict[str, Any]:
    state = load_state(state_path)

    if name == "open_board":
        pid = args.get("puzzle_id")
        if pid and pid in PUZZLES:
            state = create_initial_state(pid)
            save_state(state_path, state)
        elif not state_path.exists():
            save_state(state_path, state)
        payload = build_view_payload(state)
        return _tool_response(payload)

    if name == "load_puzzle":
        pid = args.get("puzzle_id")
        if pid not in PUZZLES:
            return {
                "isError": True,
                "content": [{"type": "text", "text": f"Неизвестная задача: {pid}"}],
            }
        state = create_initial_state(pid)
        if args.get("ai_mode") in ("co_explorer", "clumsy_student"):
            state["ai_mode"] = args["ai_mode"]
        if isinstance(args.get("ai_bubble"), str) and args["ai_bubble"].strip():
            state["ai_bubble"] = args["ai_bubble"].strip()
        save_state(state_path, state)
        payload = build_view_payload(state)
        return _tool_response(payload)

    if name == "ai_action":
        state = apply_ai_action(state, args)
        save_state(state_path, state)
        payload = build_view_payload(state)
        return _tool_response(payload)

    if name == "get_board_state":
        payload = build_view_payload(state)
        return _tool_response(payload)

    if name == "app_apply_move":
        op = args.get("op", "get_state")
        if op == "get_state":
            if not state_path.exists():
                save_state(state_path, state)
        else:
            state = apply_move(state, op, args)
            save_state(state_path, state)
        payload = build_view_payload(state)
        return _tool_response(payload)

    if name == "app_list_puzzles":
        puzzles = list_puzzles_meta()
        return {
            "content": [{"type": "text", "text": json.dumps(puzzles, ensure_ascii=False)}],
            "structuredContent": {"puzzles": puzzles},
        }

    return {
        "isError": True,
        "content": [{"type": "text", "text": f"Неизвестный инструмент: {name}"}],
    }


def _handle_request(req: dict[str, Any], state_path: Path) -> None:
    method = req.get("method")
    req_id = req.get("id")
    params = req.get("params") or {}

    # Notifications have no id -> never reply
    if req_id is None:
        return

    if method == "initialize":
        proto = params.get("protocolVersion") or "2025-06-18"
        _send_result(
            req_id,
            {
                "protocolVersion": proto,
                "capabilities": {
                    "tools": {"listChanged": False},
                    "resources": {"listChanged": False},
                },
                "serverInfo": {
                    "name": "evolvement-board",
                    "version": "0.1.0",
                },
            },
        )
        return

    if method == "ping":
        _send_result(req_id, {})
        return

    if method == "tools/list":
        _send_result(req_id, {"tools": TOOLS})
        return

    if method == "tools/call":
        name = params.get("name", "")
        arguments = params.get("arguments") or {}
        try:
            result = _handle_tool_call(name, arguments, state_path)
            _send_result(req_id, result)
        except Exception as exc:  # noqa: BLE001
            _log(f"tools/call error ({name}): {exc}")
            _send_result(
                req_id,
                {
                    "isError": True,
                    "content": [{"type": "text", "text": f"Ошибка: {exc}"}],
                },
            )
        return

    if method == "resources/list":
        _send_result(
            req_id,
            {
                "resources": [
                    {
                        "uri": APP_URI,
                        "name": "Evolvement Board",
                        "description": "Интерактивная доска логических задач (6–8 лет)",
                        "mimeType": "text/html;profile=mcp-app",
                    }
                ]
            },
        )
        return

    if method == "resources/read":
        uri = params.get("uri")
        if uri != APP_URI:
            _send_error(req_id, -32002, f"Resource not found: {uri}")
            return
        try:
            html = UI_HTML_PATH.read_text(encoding="utf-8")
        except OSError as exc:
            _log(f"Failed to read UI HTML: {exc}")
            _send_error(req_id, -32603, f"Unable to read UI resource: {exc}")
            return
        _send_result(
            req_id,
            {
                "contents": [
                    {
                        "uri": APP_URI,
                        "mimeType": "text/html;profile=mcp-app",
                        "text": html,
                        "_meta": {"ui": {"prefersBorder": False}},
                    }
                ]
            },
        )
        return

    _send_error(req_id, -32601, f"Method not found: {method}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Evolvement Board MCP App server")
    parser.add_argument("--state-file", default=None, help="Path to JSON state file")
    args = parser.parse_args()
    state_path = resolve_state_path(args.state_file)
    _log(f"Started (state_file={state_path})")

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as exc:
            _log(f"Invalid JSON input: {exc}")
            continue
        if isinstance(req, dict):
            _handle_request(req, state_path)


if __name__ == "__main__":
    main()
