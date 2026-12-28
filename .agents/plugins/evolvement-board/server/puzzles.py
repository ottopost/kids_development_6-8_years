"""Deterministic puzzle and geometry engine for Evolvement Board (ages 6-8).

Pure Python stdlib only. All geometry counts and win conditions are computed
deterministically so the chat LLM never has to count shapes by guessing.
"""

from __future__ import annotations

import copy
import json
import os
import tempfile
from pathlib import Path
from typing import Any

# Canonical edge IDs for matchsticks:
#   "h:x,y" = horizontal segment from (x, y) to (x + 1, y)
#   "v:x,y" = vertical segment   from (x, y) to (x, y + 1)

SHAPE_WEIGHTS: dict[str, int] = {
    "circle": 1,
    "triangle": 2,
    "square": 3,
    "star": 4,
}

SHAPE_LABELS_RU: dict[str, str] = {
    "circle": "кружок",
    "triangle": "треугольник",
    "square": "квадрат",
    "star": "звезда",
}

PUZZLE_ORDER: list[str] = [
    "match_1",
    "match_2",
    "match_3",
    "rooms_1",
    "sym_1",
    "scale_1",
]


def _make_full_grid_edges(cols: int, rows: int) -> list[str]:
    edges: list[str] = []
    for y in range(rows + 1):
        for x in range(cols):
            edges.append(f"h:{x},{y}")
    for y in range(rows):
        for x in range(cols + 1):
            edges.append(f"v:{x},{y}")
    return sorted(edges)


def _square_edges(x: int, y: int, size: int) -> list[str]:
    edges: list[str] = []
    for dx in range(size):
        edges.append(f"h:{x + dx},{y}")
        edges.append(f"h:{x + dx},{y + size}")
    for dy in range(size):
        edges.append(f"v:{x},{y + dy}")
        edges.append(f"v:{x + size},{y + dy}")
    return edges


def parse_edge_id(edge_id: str) -> tuple[str, int, int] | None:
    if not isinstance(edge_id, str) or ":" not in edge_id:
        return None
    orient, coords = edge_id.split(":", 1)
    if orient not in ("h", "v") or "," not in coords:
        return None
    xs, ys = coords.split(",", 1)
    try:
        return orient, int(xs), int(ys)
    except ValueError:
        return None


def valid_edges_for_grid(cols: int, rows: int) -> set[str]:
    return set(_make_full_grid_edges(cols, rows))


def _butterfly_left() -> list[list[int]]:
    # 6x6 grid, mirror axis between col 2 and col 3
    return [
        [2, 0],
        [1, 1],
        [2, 1],
        [0, 2],
        [1, 2],
        [1, 3],
        [2, 3],
        [2, 4],
        [1, 5],
    ]


def _mirror_cells(cells: list[list[int]], total_cols: int = 6) -> list[list[int]]:
    return sorted([[total_cols - 1 - x, y] for x, y in cells], key=lambda c: (c[1], c[0]))


def _build_puzzles() -> dict[str, dict[str, Any]]:
    full_2x2 = _make_full_grid_edges(2, 2)
    match_3_initial = [e for e in full_2x2 if e not in ("h:0,0", "h:1,2")]

    sym_left = _butterfly_left()
    sym_target_right = _mirror_cells(sym_left, 6)
    # 2 deliberate Clumsy AI bugs: missing [5,2] (wing tip) and extra [4,4]
    sym_initial_right = sorted(
        [c for c in sym_target_right if c != [5, 2]] + [[4, 4]],
        key=lambda c: (c[1], c[0]),
    )

    return {
        "match_1": {
            "id": "match_1",
            "family": "matchsticks",
            "title": "Два квадрата из 7 спичек",
            "short_title": "7 спичек",
            "icon": "🥢",
            "goal_text": "Оставь 2 маленьких квадрата, чтобы было всего 7 спичек и ни одной лишней.",
            "pedagogy_tag": "Общая стенка: экономия ресурса",
            "cols": 4,
            "rows": 3,
            "mode": "move_or_remove",
            "initial_edges": sorted([
                "h:0,1", "h:0,2", "v:0,1", "v:1,1",
                "h:2,1", "h:2,2", "v:2,1", "v:3,1",
            ]),
            "goal": {
                "exact_stick_count": 7,
                "exact_total_squares": 2,
                "max_loose_sticks": 0,
                "required_square_size": 1,
            },
            "default_ai_mode": "co_explorer",
            "default_ai_bubble": "Тут 8 спичек и 2 квадрата. Как сделать 2 квадрата, если спичек останется всего 7?",
            "hint_steps": [
                "Подумай: может ли одна спичка работать сразу для двух квадратов?",
                "Попробуй убрать одну боковую спичку и придвинуть правый квадрат поближе к левому.",
                "У квадратов может быть одна общая стеночка посередине!",
                "Решение: убери спичку v:2,1 и перенеси h:2,1→h:1,1, h:2,2→h:1,2, v:3,1→v:2,1.",
            ],
        },
        "match_2": {
            "id": "match_2",
            "family": "matchsticks",
            "title": "Убери 2 спички — оставь 2 квадрата",
            "short_title": "2 квадрата",
            "icon": "🪟",
            "goal_text": "Убери ровно 2 спички, чтобы осталось ровно 2 квадрата и ни одной торчащей палочки.",
            "pedagogy_tag": "Системность + скрытый большой квадрат",
            "cols": 2,
            "rows": 2,
            "mode": "remove",
            "max_removes": 2,
            "initial_edges": list(full_2x2),
            "goal": {
                "exact_stick_count": 10,
                "exact_removed": 2,
                "exact_total_squares": 2,
                "max_loose_sticks": 0,
                "no_additions": True,
            },
            "default_ai_mode": "co_explorer",
            "default_ai_bubble": "В окне спрятано целых 5 квадратов! Убери ровно 2 спички — и пусть останется только 2 квадрата.",
            "hint_steps": [
                "Квадраты бывают не только маленькие! Поищи большой квадрат снаружи.",
                "Не трогай рамку снаружи — тогда большой квадрат точно выживет.",
                "Попробуй убрать две внутренние спички, которые касаются одного маленького угла.",
                "Например, убери h:1,1 и v:1,1 — останется маленький (0,0) и большой 2×2. А найдёшь ещё 3 способа?",
            ],
        },
        "match_3": {
            "id": "match_3",
            "family": "matchsticks",
            "title": "Поймай ошибку Неуклюжего ИИ",
            "short_title": "Ошибка ИИ",
            "icon": "🤪",
            "goal_text": "Неуклюжий ИИ хвастается, что оставил 2 квадрата без лишних палочек. Почини доску, перекладывая спички (их должно остаться 10).",
            "pedagogy_tag": "Логика и контрпример",
            "cols": 2,
            "rows": 2,
            "mode": "move",
            "initial_edges": sorted(match_3_initial),
            "goal": {
                "exact_stick_count": 10,
                "exact_total_squares": 2,
                "max_loose_sticks": 0,
            },
            "default_ai_mode": "clumsy_student",
            "default_ai_bubble": "Ура! Я убрал 2 спички и оставил ровно 2 красивых квадрата без всяких лишних палочек! Я молодец?",
            "hint_steps": [
                "Посмотри на углы сверху слева и снизу справа — эти палочки ничего не держат!",
                "Если вернуть две палочки на внешнюю рамку, появится большой квадрат 2×2.",
                "Переложи 2 внутренние спички на пустые места рамки h:0,0 и h:1,2.",
                "Например, перенеси h:1,1 → h:0,0 и v:1,1 → h:1,2. Станет 2 квадрата и 0 лишних спичек!",
            ],
        },
        "rooms_1": {
            "id": "rooms_1",
            "family": "grid_rooms",
            "title": "Экономный забор для 4 домиков",
            "short_title": "Забор",
            "icon": "🏡",
            "goal_text": "Расставь ровно 4 домика так, чтобы забора вокруг них понадобилось не больше 8 кусочков.",
            "pedagogy_tag": "Перенос абстракции: общая стенка",
            "cols": 4,
            "rows": 4,
            "initial_cells": [[0, 0], [3, 0], [0, 3], [3, 3]],
            "goal": {
                "house_count": 4,
                "max_perimeter": 8,
            },
            "default_ai_mode": "co_explorer",
            "default_ai_bubble": "Помнишь фокус с общей спичкой? Сейчас 4 домика в углах требуют 16 кусков забора. Как сэкономить?",
            "hint_steps": [
                "Когда два домика стоят рядом, между ними не нужен забор!",
                "Попробуй сдвинуть домики ближе к центру, чтобы они касались стенками.",
                "Если поставить 4 домика квадратом 2×2, каждый будет касаться сразу двух соседей.",
                "Решение: любой квадрат 2×2 (4 домика, 4 общие стенки, всего 8 кусков забора).",
            ],
        },
        "sym_1": {
            "id": "sym_1",
            "family": "symmetry",
            "title": "Зеркало с ошибками ИИ",
            "short_title": "Зеркало",
            "icon": "🦋",
            "goal_text": "Слева нарисована половинка бабочки. Найди и исправь все ошибки Неуклюжего ИИ справа!",
            "pedagogy_tag": "Поиск нарушений правила",
            "cols": 6,
            "rows": 6,
            "left_cells": sym_left,
            "initial_right_cells": sym_initial_right,
            "goal": {
                "exact_mirror": True,
            },
            "default_ai_mode": "clumsy_student",
            "default_ai_bubble": "Я старался и отразил бабочку в зеркале! По-моему, идеально ровно... или нет?",
            "hint_steps": [
                "Сравни правое крыло с левым по одной строчке сверху вниз.",
                "Загляни на строчку 3 (самую широкую) и на строчку 5 внизу.",
                "Справа потерялся кончик крыла, а ниже появилась лишняя клеточка!",
                "Нужно включить клетку [5,2] и выключить лишнюю [4,4].",
            ],
        },
        "scale_1": {
            "id": "scale_1",
            "family": "scales",
            "title": "Загадка весов",
            "short_title": "Весы",
            "icon": "⚖️",
            "goal_text": "Посмотри на подсказки наверху и уравновесь правую чашу только кружками!",
            "pedagogy_tag": "Транзитивная подстановка без цифр",
            "clues": [
                {"left": ["triangle"], "right": ["circle", "circle"]},
                {"left": ["square"], "right": ["triangle", "circle"]},
            ],
            "left_pan": ["square"],
            "initial_right_pan": [],
            "palette": ["circle"],
            "goal": {
                "balanced": True,
                "allowed_shapes": ["circle"],
                "non_empty_right": True,
            },
            "default_ai_mode": "co_explorer",
            "default_ai_bubble": "Сколько кружков нужно положить справа, чтобы квадрат встал ровно? Загляни в две подсказки сверху!",
            "hint_steps": [
                "На второй подсказке квадрат равен треугольнику и ещё одному кружку.",
                "А сколько кружков прячется в одном треугольнике? Посмотри на первую подсказку!",
                "Замени треугольник на два кружка и добавь тот кружок, что уже был рядом.",
                "Решение: 2 кружка + 1 кружок = 3 кружка уравновесят один квадрат.",
            ],
        },
    }


PUZZLES: dict[str, dict[str, Any]] = _build_puzzles()


def list_puzzles_meta() -> list[dict[str, Any]]:
    return [
        {
            "id": pid,
            "family": PUZZLES[pid]["family"],
            "title": PUZZLES[pid]["title"],
            "short_title": PUZZLES[pid]["short_title"],
            "icon": PUZZLES[pid]["icon"],
            "goal_text": PUZZLES[pid]["goal_text"],
            "pedagogy_tag": PUZZLES[pid]["pedagogy_tag"],
        }
        for pid in PUZZLE_ORDER
    ]


def analyze_matchsticks(
    edges: list[str],
    initial_edges: list[str],
    cols: int,
    rows: int,
    goal: dict[str, Any],
) -> dict[str, Any]:
    edge_set = set(edges)
    init_set = set(initial_edges)

    squares: list[dict[str, int]] = []
    edge_to_squares: dict[str, int] = {e: 0 for e in edge_set}

    max_size = min(cols, rows)
    for size in range(1, max_size + 1):
        for y in range(rows - size + 1):
            for x in range(cols - size + 1):
                sq_edges = _square_edges(x, y, size)
                if all(se in edge_set for se in sq_edges):
                    squares.append({"x": x, "y": y, "size": size})
                    for se in sq_edges:
                        edge_to_squares[se] = edge_to_squares.get(se, 0) + 1

    squares_by_size: dict[str, int] = {}
    for sq in squares:
        key = str(sq["size"])
        squares_by_size[key] = squares_by_size.get(key, 0) + 1

    shared_edges = sorted([e for e, cnt in edge_to_squares.items() if cnt >= 2])
    loose_sticks = sorted([e for e, cnt in edge_to_squares.items() if cnt == 0])
    added = sorted(edge_set - init_set)
    removed = sorted(init_set - edge_set)

    stick_count = len(edge_set)
    total_squares = len(squares)
    checks: list[dict[str, Any]] = []
    all_ok = True

    if "exact_stick_count" in goal:
        need = goal["exact_stick_count"]
        ok = stick_count == need
        all_ok = all_ok and ok
        checks.append({
            "id": "sticks",
            "label": f"Спичек: {stick_count}/{need}",
            "ok": ok,
        })

    if "exact_removed" in goal:
        need = goal["exact_removed"]
        ok = len(removed) == need and (not goal.get("no_additions") or len(added) == 0)
        all_ok = all_ok and ok
        checks.append({
            "id": "removed",
            "label": f"Убрано: {len(removed)}/{need}",
            "ok": ok,
        })

    if "exact_total_squares" in goal:
        need = goal["exact_total_squares"]
        ok = total_squares == need
        all_ok = all_ok and ok
        checks.append({
            "id": "squares",
            "label": f"Квадратов: {total_squares}/{need}",
            "ok": ok,
        })

    if "required_square_size" in goal:
        req = goal["required_square_size"]
        ok = all(sq["size"] == req for sq in squares) and total_squares > 0
        all_ok = all_ok and ok
        if not ok:
            checks.append({
                "id": "size",
                "label": f"Размер {req}×{req}",
                "ok": ok,
            })

    if "max_loose_sticks" in goal:
        max_loose = goal["max_loose_sticks"]
        ok = len(loose_sticks) <= max_loose
        all_ok = all_ok and ok
        checks.append({
            "id": "loose",
            "label": f"Лишних: {len(loose_sticks)}",
            "ok": ok,
        })

    if all_ok:
        reason_ru = "Задача решена! Все условия выполнены."
    else:
        problems = []
        if "exact_total_squares" in goal and total_squares != goal["exact_total_squares"]:
            problems.append(f"сейчас квадратов: {total_squares} (нужно {goal['exact_total_squares']})")
        if "exact_stick_count" in goal and stick_count != goal["exact_stick_count"]:
            problems.append(f"спичек: {stick_count} (нужно {goal['exact_stick_count']})")
        if goal.get("no_additions") and added:
            problems.append(f"добавлены лишние спички: {len(added)}")
        if "max_loose_sticks" in goal and len(loose_sticks) > goal["max_loose_sticks"]:
            problems.append(f"торчат лишние спички: {len(loose_sticks)} ({', '.join(loose_sticks)})")
        reason_ru = "Пока не решено: " + "; ".join(problems) + "."

    return {
        "family": "matchsticks",
        "stick_count": stick_count,
        "squares": squares,
        "squares_by_size": squares_by_size,
        "total_squares": total_squares,
        "shared_edges": shared_edges,
        "loose_sticks": loose_sticks,
        "added_edges": added,
        "removed_edges": removed,
        "moves_used": max(len(added), len(removed)),
        "checks": checks,
        "solved": all_ok,
        "reason_ru": reason_ru,
    }


def analyze_rooms(cells: list[list[int]], goal: dict[str, Any]) -> dict[str, Any]:
    cell_set = {(int(x), int(y)) for x, y in cells}
    house_count = len(cell_set)

    fence_edges: list[dict[str, Any]] = []
    shared_walls: list[dict[str, Any]] = []

    for x, y in sorted(cell_set):
        # Top
        if (x, y - 1) not in cell_set:
            fence_edges.append({"id": f"h:{x},{y}", "orient": "h", "x": x, "y": y})
        # Bottom
        if (x, y + 1) not in cell_set:
            fence_edges.append({"id": f"h:{x},{y + 1}", "orient": "h", "x": x, "y": y + 1})
        # Left
        if (x - 1, y) not in cell_set:
            fence_edges.append({"id": f"v:{x},{y}", "orient": "v", "x": x, "y": y})
        # Right
        if (x + 1, y) not in cell_set:
            fence_edges.append({"id": f"v:{x + 1},{y}", "orient": "v", "x": x + 1, "y": y})
        else:
            shared_walls.append({"id": f"v:{x + 1},{y}", "orient": "v", "x": x + 1, "y": y})
        if (x, y + 1) in cell_set:
            shared_walls.append({"id": f"h:{x},{y + 1}", "orient": "h", "x": x, "y": y + 1})

    perimeter = len(fence_edges)
    need_houses = goal.get("house_count", 4)
    max_perim = goal.get("max_perimeter", 8)

    # Connected components
    visited: set[tuple[int, int]] = set()
    groups = 0
    for start in cell_set:
        if start in visited:
            continue
        groups += 1
        stack = [start]
        while stack:
            cx, cy = stack.pop()
            if (cx, cy) in visited:
                continue
            visited.add((cx, cy))
            for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                if (nx, ny) in cell_set and (nx, ny) not in visited:
                    stack.append((nx, ny))

    houses_ok = house_count == need_houses
    perim_ok = perimeter <= max_perim and houses_ok
    solved = houses_ok and perim_ok

    checks = [
        {"id": "houses", "label": f"Домиков: {house_count}/{need_houses}", "ok": houses_ok},
        {"id": "fence", "label": f"Забор: {perimeter} (нужно ≤ {max_perim})", "ok": perim_ok},
        {"id": "shared", "label": f"Общих стенок: {len(shared_walls)}", "ok": len(shared_walls) >= 4},
    ]

    if solved:
        reason_ru = f"Отлично! {house_count} домика, {len(shared_walls)} общие стенки — всего {perimeter} кусков забора!"
    elif not houses_ok:
        reason_ru = f"Сейчас домиков: {house_count}, а нужно ровно {need_houses}."
    else:
        reason_ru = f"Сейчас нужно {perimeter} кусков забора (общих стенок: {len(shared_walls)}). Цель: ≤ {max_perim}."

    return {
        "family": "grid_rooms",
        "house_count": house_count,
        "fence_perimeter": perimeter,
        "fence_edges": fence_edges,
        "shared_walls": shared_walls,
        "shared_wall_count": len(shared_walls),
        "connected_groups": groups,
        "checks": checks,
        "solved": solved,
        "reason_ru": reason_ru,
    }


def analyze_symmetry(
    left_cells: list[list[int]],
    right_cells: list[list[int]],
    cols: int = 6,
) -> dict[str, Any]:
    target = {(cols - 1 - x, y) for x, y in left_cells}
    actual = {(int(x), int(y)) for x, y in right_cells}

    missing = sorted([[x, y] for x, y in (target - actual)], key=lambda c: (c[1], c[0]))
    extra = sorted([[x, y] for x, y in (actual - target)], key=lambda c: (c[1], c[0]))
    mismatched = sorted(missing + extra, key=lambda c: (c[1], c[0]))
    is_sym = len(mismatched) == 0

    checks = [
        {"id": "missing", "label": f"Не хватает: {len(missing)}", "ok": len(missing) == 0},
        {"id": "extra", "label": f"Лишних: {len(extra)}", "ok": len(extra) == 0},
    ]

    if is_sym:
        reason_ru = "Идеальное зеркало! Обе половинки полностью симметричны."
    else:
        reason_ru = (
            f"Нарушена симметрия: не хватает клеток: {len(missing)} {missing}, "
            f"лишних: {len(extra)} {extra}."
        )

    return {
        "family": "symmetry",
        "missing_cells": missing,
        "extra_cells": extra,
        "mismatched_cells": mismatched,
        "mismatch_count": len(mismatched),
        "is_symmetric": is_sym,
        "checks": checks,
        "solved": is_sym,
        "reason_ru": reason_ru,
    }


def analyze_scales(
    left_pan: list[str],
    right_pan: list[str],
    goal: dict[str, Any],
) -> dict[str, Any]:
    left_weight = sum(SHAPE_WEIGHTS.get(s, 0) for s in left_pan)
    right_weight = sum(SHAPE_WEIGHTS.get(s, 0) for s in right_pan)
    diff = left_weight - right_weight

    if diff > 0:
        tilt = "left"
    elif diff < 0:
        tilt = "right"
    else:
        tilt = "balanced"

    allowed = set(goal.get("allowed_shapes", list(SHAPE_WEIGHTS.keys())))
    only_allowed = all(s in allowed for s in right_pan)
    non_empty = len(right_pan) > 0 if goal.get("non_empty_right") else True
    balanced_ok = (tilt == "balanced") if goal.get("balanced", True) else True
    solved = balanced_ok and only_allowed and non_empty

    balance_label = {
        "left": "Перевесила левая чаша",
        "right": "Перевесила правая чаша",
        "balanced": "Весы в равновесии!",
    }[tilt]

    checks = [
        {"id": "balance", "label": balance_label, "ok": balanced_ok},
        {"id": "count", "label": f"Справа фигур: {len(right_pan)}", "ok": non_empty and only_allowed},
    ]

    if solved:
        reason_ru = f"Ура! Весы в равновесии ({left_weight} = {right_weight})."
    elif tilt == "left":
        reason_ru = f"Левая чаша тяжелее ({left_weight} > {right_weight}). Справа не хватает веса."
    elif tilt == "right":
        reason_ru = f"Правая чаша тяжелее ({right_weight} > {left_weight}). Справа слишком много."
    else:
        reason_ru = "Весы ровные, но проверь, какие фигуры разрешены."

    return {
        "family": "scales",
        "left_weight": left_weight,
        "right_weight": right_weight,
        "diff": diff,
        "tilt": tilt,
        "right_count": len(right_pan),
        "only_allowed_shapes": only_allowed,
        "checks": checks,
        "solved": solved,
        "reason_ru": reason_ru,
    }


def _default_board_data(puzzle_id: str) -> dict[str, Any]:
    p = PUZZLES[puzzle_id]
    fam = p["family"]
    if fam == "matchsticks":
        return {"edges": list(p["initial_edges"])}
    if fam == "grid_rooms":
        return {"cells": [list(c) for c in p["initial_cells"]]}
    if fam == "symmetry":
        return {"right_cells": [list(c) for c in p["initial_right_cells"]]}
    if fam == "scales":
        return {"right_pan": list(p["initial_right_pan"])}
    raise ValueError(f"Unknown family: {fam}")


def create_initial_state(puzzle_id: str = "match_1") -> dict[str, Any]:
    if puzzle_id not in PUZZLES:
        puzzle_id = "match_1"
    p = PUZZLES[puzzle_id]
    data = _default_board_data(puzzle_id)
    return {
        "puzzle_id": puzzle_id,
        "data": data,
        "history": [copy.deepcopy(data)],
        "ai_mode": p["default_ai_mode"],
        "ai_bubble": p["default_ai_bubble"],
        "highlights": [],
        "ghosts": [],
    }


def compute_facts(state: dict[str, Any]) -> dict[str, Any]:
    pid = state["puzzle_id"]
    p = PUZZLES[pid]
    fam = p["family"]
    data = state["data"]
    if fam == "matchsticks":
        return analyze_matchsticks(
            data["edges"], p["initial_edges"], p["cols"], p["rows"], p["goal"]
        )
    if fam == "grid_rooms":
        return analyze_rooms(data["cells"], p["goal"])
    if fam == "symmetry":
        return analyze_symmetry(p["left_cells"], data["right_cells"], p["cols"])
    if fam == "scales":
        return analyze_scales(p["left_pan"], data["right_pan"], p["goal"])
    raise ValueError(f"Unknown family: {fam}")


def build_view_payload(state: dict[str, Any]) -> dict[str, Any]:
    pid = state["puzzle_id"]
    p = PUZZLES[pid]
    facts = compute_facts(state)
    return {
        "puzzle": {
            "id": p["id"],
            "family": p["family"],
            "title": p["title"],
            "short_title": p["short_title"],
            "icon": p["icon"],
            "goal_text": p["goal_text"],
            "pedagogy_tag": p["pedagogy_tag"],
            "cols": p.get("cols"),
            "rows": p.get("rows"),
            "mode": p.get("mode"),
            "max_removes": p.get("max_removes"),
            "left_cells": p.get("left_cells"),
            "clues": p.get("clues"),
            "left_pan": p.get("left_pan"),
            "palette": p.get("palette"),
            "hint_steps": p.get("hint_steps", []),
        },
        "puzzles": list_puzzles_meta(),
        "state": {
            "puzzle_id": pid,
            "data": copy.deepcopy(state["data"]),
            "history": copy.deepcopy(state.get("history", [])),
            "history_len": len(state.get("history", [])),
            "ai_mode": state.get("ai_mode", "co_explorer"),
            "ai_bubble": state.get("ai_bubble", ""),
            "highlights": list(state.get("highlights", [])),
            "ghosts": list(state.get("ghosts", [])),
        },
        "facts": facts,
    }


def summarize_for_model(payload: dict[str, Any]) -> str:
    p = payload["puzzle"]
    st = payload["state"]
    facts = payload["facts"]
    summary_obj = {
        "puzzle_id": p["id"],
        "title": p["title"],
        "family": p["family"],
        "goal": p["goal_text"],
        "ai_mode": st["ai_mode"],
        "moves_count": max(0, st["history_len"] - 1),
        "solved": facts["solved"],
        "reason": facts["reason_ru"],
        "facts": {
            k: v
            for k, v in facts.items()
            if k not in ("fence_edges", "shared_walls")
        },
        "board_data": st["data"],
    }
    return json.dumps(summary_obj, ensure_ascii=False, indent=2)


def _push_history(state: dict[str, Any]) -> None:
    hist = state.setdefault("history", [])
    snapshot = copy.deepcopy(state["data"])
    if not hist or hist[-1] != snapshot:
        hist.append(snapshot)
        if len(hist) > 60:
            del hist[0]


def apply_move(state: dict[str, Any], op: str, args: dict[str, Any]) -> dict[str, Any]:
    """Mutate a copy of state for a user interaction or puzzle switch."""
    if op == "select_puzzle":
        target = args.get("puzzle_id") or "match_1"
        return create_initial_state(target)

    if op == "get_state":
        return copy.deepcopy(state)

    new_state = copy.deepcopy(state)
    pid = new_state["puzzle_id"]
    p = PUZZLES[pid]
    fam = p["family"]

    if op == "reset":
        fresh = create_initial_state(pid)
        return fresh

    if op == "undo":
        hist = new_state.get("history", [])
        if len(hist) > 1:
            hist.pop()
            new_state["data"] = copy.deepcopy(hist[-1])
            new_state["highlights"] = []
            new_state["ghosts"] = []
        return new_state

    if fam == "matchsticks":
        valid = valid_edges_for_grid(p["cols"], p["rows"])
        edges = set(new_state["data"]["edges"])
        if op == "move_stick":
            src = args.get("from_edge")
            dst = args.get("to_edge")
            if src in edges and dst in valid and dst not in edges:
                edges.remove(src)
                edges.add(dst)
                new_state["data"]["edges"] = sorted(edges)
                new_state["highlights"] = []
                new_state["ghosts"] = []
                _push_history(new_state)
        elif op == "toggle_stick":
            eid = args.get("edge_id")
            if eid in valid:
                if eid in edges:
                    edges.remove(eid)
                else:
                    # In remove mode, allow restoring originally present sticks only
                    if p.get("mode") == "remove" and eid not in set(p["initial_edges"]):
                        return new_state
                    edges.add(eid)
                new_state["data"]["edges"] = sorted(edges)
                new_state["highlights"] = []
                new_state["ghosts"] = []
                _push_history(new_state)

    elif fam == "grid_rooms":
        if op == "toggle_cell":
            x, y = int(args["x"]), int(args["y"])
            if 0 <= x < p["cols"] and 0 <= y < p["rows"]:
                cells = {(c[0], c[1]) for c in new_state["data"]["cells"]}
                if (x, y) in cells:
                    cells.remove((x, y))
                else:
                    cells.add((x, y))
                new_state["data"]["cells"] = sorted([[cx, cy] for cx, cy in cells], key=lambda c: (c[1], c[0]))
                new_state["highlights"] = []
                new_state["ghosts"] = []
                _push_history(new_state)

    elif fam == "symmetry":
        if op == "toggle_cell":
            x, y = int(args["x"]), int(args["y"])
            half = p["cols"] // 2
            if half <= x < p["cols"] and 0 <= y < p["rows"]:
                cells = {(c[0], c[1]) for c in new_state["data"]["right_cells"]}
                if (x, y) in cells:
                    cells.remove((x, y))
                else:
                    cells.add((x, y))
                new_state["data"]["right_cells"] = sorted([[cx, cy] for cx, cy in cells], key=lambda c: (c[1], c[0]))
                new_state["highlights"] = []
                new_state["ghosts"] = []
                _push_history(new_state)

    elif fam == "scales":
        pan = list(new_state["data"]["right_pan"])
        if op == "add_weight":
            shape = args.get("shape", "circle")
            allowed = p.get("palette", list(SHAPE_WEIGHTS.keys()))
            if shape in allowed and len(pan) < 12:
                pan.append(shape)
                new_state["data"]["right_pan"] = pan
                new_state["highlights"] = []
                new_state["ghosts"] = []
                _push_history(new_state)
        elif op == "remove_weight":
            idx = args.get("index")
            shape = args.get("shape")
            if isinstance(idx, int) and 0 <= idx < len(pan):
                pan.pop(idx)
            elif shape in pan:
                pan.remove(shape)
            elif pan:
                pan.pop()
            else:
                return new_state
            new_state["data"]["right_pan"] = pan
            new_state["highlights"] = []
            new_state["ghosts"] = []
            _push_history(new_state)
        elif op == "set_right_pan":
            shapes = [s for s in args.get("shapes", []) if s in SHAPE_WEIGHTS]
            new_state["data"]["right_pan"] = shapes[:12]
            new_state["highlights"] = []
            new_state["ghosts"] = []
            _push_history(new_state)

    return new_state


def apply_ai_action(state: dict[str, Any], args: dict[str, Any]) -> dict[str, Any]:
    """Apply an LLM-initiated visual hint, persona change, or Clumsy AI board move."""
    action = args.get("action", "set_persona")
    new_state = copy.deepcopy(state)

    if args.get("ai_mode") in ("co_explorer", "clumsy_student"):
        new_state["ai_mode"] = args["ai_mode"]
    if isinstance(args.get("ai_bubble"), str):
        new_state["ai_bubble"] = args["ai_bubble"]

    targets = args.get("targets") or []

    if action == "clear_hints":
        new_state["highlights"] = []
        new_state["ghosts"] = []
    elif action == "highlight":
        new_state["highlights"] = list(targets)
    elif action == "show_ghost":
        new_state["ghosts"] = list(targets)
    elif action == "set_persona":
        pass
    elif action == "move_stick":
        new_state = apply_move(
            new_state,
            "move_stick",
            {"from_edge": args.get("from_edge"), "to_edge": args.get("to_edge")},
        )
        # Re-apply bubble/mode after apply_move clears hints
        if args.get("ai_mode") in ("co_explorer", "clumsy_student"):
            new_state["ai_mode"] = args["ai_mode"]
        if isinstance(args.get("ai_bubble"), str):
            new_state["ai_bubble"] = args["ai_bubble"]
    elif action == "toggle_stick":
        for eid in (targets or [args.get("edge_id")]):
            if eid:
                new_state = apply_move(new_state, "toggle_stick", {"edge_id": eid})
        if args.get("ai_mode") in ("co_explorer", "clumsy_student"):
            new_state["ai_mode"] = args["ai_mode"]
        if isinstance(args.get("ai_bubble"), str):
            new_state["ai_bubble"] = args["ai_bubble"]
    elif action == "toggle_cell":
        for cell in targets:
            if isinstance(cell, (list, tuple)) and len(cell) == 2:
                new_state = apply_move(new_state, "toggle_cell", {"x": cell[0], "y": cell[1]})
        if args.get("ai_mode") in ("co_explorer", "clumsy_student"):
            new_state["ai_mode"] = args["ai_mode"]
        if isinstance(args.get("ai_bubble"), str):
            new_state["ai_bubble"] = args["ai_bubble"]
    elif action == "set_right_pan":
        new_state = apply_move(new_state, "set_right_pan", {"shapes": list(targets)})
        if args.get("ai_mode") in ("co_explorer", "clumsy_student"):
            new_state["ai_mode"] = args["ai_mode"]
        if isinstance(args.get("ai_bubble"), str):
            new_state["ai_bubble"] = args["ai_bubble"]

    return new_state


def resolve_state_path(raw_path: str | None) -> Path:
    if not raw_path or "${" in raw_path:
        return Path(tempfile.gettempdir()) / "evolvement_board_state.json"
    return Path(raw_path).expanduser()


def load_state(state_path: Path) -> dict[str, Any]:
    if state_path.exists():
        try:
            raw = json.loads(state_path.read_text(encoding="utf-8"))
            if isinstance(raw, dict) and raw.get("puzzle_id") in PUZZLES and "data" in raw:
                return raw
        except (OSError, json.JSONDecodeError):
            pass
    return create_initial_state("match_1")


def save_state(state_path: Path, state: dict[str, Any]) -> None:
    state_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = state_path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, state_path)
