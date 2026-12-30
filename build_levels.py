#!/usr/bin/env python3
"""Deterministic generator and mathematical verifier for 200 Logic Lab levels.

Generates 50 smoothly progressing, proven-solvable English levels for each of
the 4 modules (matchsticks, symmetry, scales, robot) across 5 difficulty tiers
(10 levels per tier) and writes `home_app/levels_data.js`.

Matchsticks supports three grid modes:
- Classic orthogonal square grids (`grid_type: "square"`, `allow_diag: false`)
- Square grids with 45° diagonal sticks (`grid_type: "square"`, `allow_diag: true`)
  supporting tilted diamond squares and right triangles
- Equal-length 60° triangular grids (`grid_type: "tri"`) supporting equilateral
  triangles, shared diagonal walls, and hexagon wheels

Pure Python 3 stdlib only. Deterministic seed ensures reproducible output.
"""

from __future__ import annotations

import itertools
import json
import random
from collections import Counter, deque
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
OUT_JS = ROOT / "home_app" / "levels_data.js"


# ---------------------------------------------------------------------------
# Shared geometry helpers & verifiers (mirrored identically in JS engine)
# ---------------------------------------------------------------------------
def make_full_grid_edges(cols: int, rows: int, allow_diag: bool = False) -> list[str]:
    edges: list[str] = []
    for y in range(rows + 1):
        for x in range(cols):
            edges.append(f"h:{x},{y}")
    for y in range(rows):
        for x in range(cols + 1):
            edges.append(f"v:{x},{y}")
    if allow_diag:
        for y in range(rows):
            for x in range(cols):
                edges.append(f"d1:{x},{y}")
                edges.append(f"d2:{x},{y}")
    return sorted(edges)


def square_edges(x: int, y: int, size: int) -> list[str]:
    edges: list[str] = []
    for dx in range(size):
        edges.append(f"h:{x + dx},{y}")
        edges.append(f"h:{x + dx},{y + size}")
    for dy in range(size):
        edges.append(f"v:{x},{y + dy}")
        edges.append(f"v:{x + size},{y + dy}")
    return edges


def tri_shape_edges(kind: str, q: int, r: int, size: int = 1) -> list[str]:
    """Return canonical edges for an equilateral triangle on the axial tri grid.

    kind == "d": down-pointing ▽ with top-left vertex (q, r)
    kind == "u": up-pointing   △ with top apex (q, r)
    """
    edges: list[str] = []
    if kind == "d":
        for k in range(size):
            edges.append(f"a:{q + k},{r}")
            edges.append(f"b:{q},{r + k}")
            edges.append(f"c:{q + size - 1 - k},{r + k}")
    else:
        for k in range(size):
            edges.append(f"c:{q - 1 - k},{r + k}")
            edges.append(f"b:{q},{r + k}")
            edges.append(f"a:{q - size + k},{r + size}")
    return edges


def edges_for_tri_list(tris: list[tuple[str, int, int]]) -> list[str]:
    out: set[str] = set()
    for kind, q, r in tris:
        out.update(tri_shape_edges(kind, q, r, 1))
    return sorted(out)


def size_n_up_triangle_edges(apex_q: int, apex_r: int, size: int) -> list[str]:
    tris: list[tuple[str, int, int]] = []
    for row in range(size):
        for k in range(row + 1):
            tris.append(("u", apex_q - row + k, apex_r + row))
        for k in range(row):
            tris.append(("d", apex_q - row + k, apex_r + row))
    return edges_for_tri_list(tris)


def hexagon_wheel_edges(center_q: int = 1, center_r: int = 1) -> list[str]:
    q, r = center_q, center_r
    tris = [
        ("u", q, r - 1),
        ("d", q, r - 1),
        ("u", q + 1, r - 1),
        ("d", q - 1, r),
        ("u", q, r),
        ("d", q, r),
    ]
    return edges_for_tri_list(tris)


def tri_edge_endpoints(eid: str) -> tuple[tuple[int, int], tuple[int, int]]:
    orient, coords = eid.split(":", 1)
    q, r = (int(v) for v in coords.split(",", 1))
    if orient == "a":
        return (q, r), (q + 1, r)
    if orient == "b":
        return (q, r), (q, r + 1)
    return (q + 1, r), (q, r + 1)


def find_tri_triangles(edge_set: set[str]) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Enumerate all equilateral triangles (size 1..4) in a tri edge set."""
    verts: set[tuple[int, int]] = set()
    for eid in edge_set:
        p1, p2 = tri_edge_endpoints(eid)
        verts.add(p1)
        verts.add(p2)

    triangles: list[dict[str, Any]] = []
    edge_count: dict[str, int] = {e: 0 for e in edge_set}
    if not verts:
        return triangles, edge_count

    min_q = min(v[0] for v in verts)
    max_q = max(v[0] for v in verts)
    min_r = min(v[1] for v in verts)
    max_r = max(v[1] for v in verts)
    max_size = min(4, max(max_q - min_q, max_r - min_r))

    for size in range(1, max_size + 1):
        for r in range(min_r, max_r - size + 1):
            for q in range(min_q, max_q + 1):
                # Down-pointing
                d_edges = tri_shape_edges("d", q, r, size)
                if all(e in edge_set for e in d_edges):
                    triangles.append({
                        "kind": "d", "q": q, "r": r, "size": size,
                        "pts": [[q, r], [q + size, r], [q, r + size]],
                    })
                    for e in d_edges:
                        edge_count[e] = edge_count.get(e, 0) + 1
                # Up-pointing
                u_edges = tri_shape_edges("u", q, r, size)
                if all(e in edge_set for e in u_edges):
                    triangles.append({
                        "kind": "u", "q": q, "r": r, "size": size,
                        "pts": [[q, r], [q - size, r + size], [q, r + size]],
                    })
                    for e in u_edges:
                        edge_count[e] = edge_count.get(e, 0) + 1

    return triangles, edge_count


def analyze_matchsticks(level: dict[str, Any], edges: list[str]) -> dict[str, Any]:
    edge_set = set(edges)
    init_set = set(level["initial_edges"])
    grid_type = level.get("grid_type", "square")
    allow_diag = bool(level.get("allow_diag", False))
    goal = level["goal"]

    squares: list[dict[str, Any]] = []
    triangles: list[dict[str, Any]] = []
    edge_count: dict[str, int] = {e: 0 for e in edge_set}

    if grid_type == "tri":
        triangles, edge_count = find_tri_triangles(edge_set)
    else:
        cols = level["cols"]
        rows = level["rows"]
        # Axis-aligned squares
        for size in range(1, min(cols, rows) + 1):
            for y in range(rows - size + 1):
                for x in range(cols - size + 1):
                    sq_e = square_edges(x, y, size)
                    if all(se in edge_set for se in sq_e):
                        squares.append({"kind": "square", "x": x, "y": y, "size": size})
                        for se in sq_e:
                            edge_count[se] = edge_count.get(se, 0) + 1

        if allow_diag:
            # Tilted diamond squares (◇) centered at interior vertex (cx, cy)
            for cy in range(1, rows):
                for cx in range(1, cols):
                    dm_e = [f"d2:{cx - 1},{cy - 1}", f"d1:{cx},{cy - 1}", f"d1:{cx - 1},{cy}", f"d2:{cx},{cy}"]
                    if all(de in edge_set for de in dm_e):
                        squares.append({
                            "kind": "diamond", "cx": cx, "cy": cy, "size": 1,
                            "pts": [[cx, cy - 1], [cx + 1, cy], [cx, cy + 1], [cx - 1, cy]],
                        })
                        for de in dm_e:
                            edge_count[de] = edge_count.get(de, 0) + 1

            # Right triangles inside each 1x1 cell
            for y in range(rows):
                for x in range(cols):
                    combos = [
                        ([f"h:{x},{y}", f"v:{x + 1},{y}", f"d1:{x},{y}"], [[x, y], [x + 1, y], [x + 1, y + 1]]),
                        ([f"v:{x},{y}", f"h:{x},{y + 1}", f"d1:{x},{y}"], [[x, y], [x, y + 1], [x + 1, y + 1]]),
                        ([f"h:{x},{y}", f"v:{x},{y}", f"d2:{x},{y}"], [[x, y], [x + 1, y], [x, y + 1]]),
                        ([f"v:{x + 1},{y}", f"h:{x},{y + 1}", f"d2:{x},{y}"], [[x + 1, y], [x + 1, y + 1], [x, y + 1]]),
                    ]
                    for te, pts in combos:
                        if all(e in edge_set for e in te):
                            triangles.append({"kind": "right", "x": x, "y": y, "size": 1, "pts": pts})
                            for e in te:
                                edge_count[e] = edge_count.get(e, 0) + 1

    shared = sorted(e for e, c in edge_count.items() if c >= 2)
    loose = sorted(e for e, c in edge_count.items() if c == 0)
    added = sorted(edge_set - init_set)
    removed = sorted(init_set - edge_set)

    ok = True
    if "exact_stick_count" in goal:
        ok = ok and len(edge_set) == goal["exact_stick_count"]
    if "exact_removed" in goal:
        ok = ok and len(removed) == goal["exact_removed"] and (not goal.get("no_additions") or not added)
    if "exact_total_squares" in goal:
        ok = ok and len(squares) == goal["exact_total_squares"]
    if "required_square_size" in goal:
        req = goal["required_square_size"]
        ok = ok and len(squares) > 0 and all(s["size"] == req for s in squares)
    if "exact_total_triangles" in goal:
        ok = ok and len(triangles) == goal["exact_total_triangles"]
    if "required_triangle_size" in goal:
        req = goal["required_triangle_size"]
        ok = ok and len(triangles) > 0 and all(t["size"] == req for t in triangles)
    if "max_loose_sticks" in goal:
        ok = ok and len(loose) <= goal["max_loose_sticks"]

    return {
        "solved": ok,
        "squares": squares,
        "triangles": triangles,
        "total_squares": len(squares),
        "total_triangles": len(triangles),
        "stick_count": len(edge_set),
        "shared_edges": shared,
        "loose_sticks": loose,
        "added": added,
        "removed": removed,
    }


def is_source_cell(x: int, y: int, axes: list[str], cols: int, rows: int) -> bool:
    if axes == ["d"]:
        return y <= x
    has_v = "v" in axes
    has_h = "h" in axes
    if has_v and has_h:
        return x < cols // 2 and y < rows // 2
    if has_h:
        return y < rows // 2
    return x < cols // 2


def compute_mirror_targets(
    source_cells: list[list[int]], axes: list[str], cols: int, rows: int
) -> list[list[int]]:
    src_set = {(c[0], c[1]) for c in source_cells}
    raw: set[tuple[int, int]] = set()
    if axes == ["d"]:
        for x, y in src_set:
            if y < x:
                raw.add((y, x))
    else:
        has_v = "v" in axes
        has_h = "h" in axes
        for x, y in src_set:
            if has_v:
                raw.add((cols - 1 - x, y))
            if has_h:
                raw.add((x, rows - 1 - y))
            if has_v and has_h:
                raw.add((cols - 1 - x, rows - 1 - y))
    raw -= src_set
    return sorted([[x, y] for x, y in raw], key=lambda c: (c[1], c[0]))


def analyze_symmetry(level: dict[str, Any], user_cells: list[list[int]]) -> dict[str, Any]:
    targets = compute_mirror_targets(
        level["source_cells"], level["axes"], level["cols"], level["rows"]
    )
    target_set = {(c[0], c[1]) for c in targets}
    actual_set = {(c[0], c[1]) for c in user_cells}
    missing = len(target_set - actual_set)
    extra = len(actual_set - target_set)
    return {
        "solved": missing == 0 and extra == 0,
        "missing": missing,
        "extra": extra,
        "targets": targets,
    }


def _verify_transform_solvable(level: dict[str, Any]) -> tuple[bool, str]:
    """Bounded BFS proof that a DragonBox-style transform puzzle reaches gift = circles."""
    rules: dict[str, list[str]] = level["rules"]
    weights: dict[str, int] = level["weights"]
    gw = int(level["gift_weight"])

    def norm(items: list[str]) -> tuple[str, ...]:
        return tuple(sorted(items))

    init_left = list(level["left_pan"])
    init_right = list(level["right_pan"])
    if init_left.count("gift") != 1 or "gift" in init_right:
        return False, "must have exactly one gift on left_pan and none on right_pan"

    def side_w(items: list[str]) -> int:
        return sum(gw if s == "gift" else weights[s] for s in items)

    if side_w(init_left) != side_w(init_right):
        return False, "initial pans are not balanced"

    for sh, repl in rules.items():
        if sh == "gift" or "gift" in repl or sh == "circle":
            return False, f"invalid rule key/value: {sh} -> {repl}"
        if weights[sh] != sum(weights[r] for r in repl):
            return False, f"rule {sh} -> {repl} does not preserve weight"

    if norm(init_left) == ("gift",) and all(s == "circle" for s in init_right):
        return False, "starts already solved"

    start = (norm(init_left), norm(init_right))
    queue = deque([start])
    visited = {start}
    steps = 0
    max_states = 4000
    max_len = 14

    while queue and steps < max_states:
        steps += 1
        left, right = queue.popleft()
        if left == ("gift",) and len(right) == gw and all(s == "circle" for s in right):
            return True, "ok"

        # 1. Cancel identical non-gift shapes from both sides
        l_cnt = Counter(left)
        r_cnt = Counter(right)
        for sh in set(l_cnt) & set(r_cnt):
            if sh == "gift":
                continue
            nl = list(left)
            nr = list(right)
            nl.remove(sh)
            nr.remove(sh)
            nxt = (norm(nl), norm(nr))
            if nxt not in visited:
                visited.add(nxt)
                queue.append(nxt)

        # 2. Unpack one shape on left or right
        for sh in set(left):
            if sh in rules and len(left) - 1 + len(rules[sh]) <= max_len:
                nl = list(left)
                nl.remove(sh)
                nl.extend(rules[sh])
                nxt = (norm(nl), right)
                if nxt not in visited:
                    visited.add(nxt)
                    queue.append(nxt)
        for sh in set(right):
            if sh in rules and len(right) - 1 + len(rules[sh]) <= max_len:
                nr = list(right)
                nr.remove(sh)
                nr.extend(rules[sh])
                nxt = (left, norm(nr))
                if nxt not in visited:
                    visited.add(nxt)
                    queue.append(nxt)

    return False, f"no path to isolated gift within {max_states} states"


def analyze_scales(level: dict[str, Any], payload: Any) -> dict[str, Any]:
    kind = level.get("kind", "locked_weigh")
    weights = level.get("weights", {})

    if kind == "order":
        order = payload.get("order", []) if isinstance(payload, dict) else list(payload or [])
        expected = level["shapes"]
        valid = len(order) == len(expected) and sorted(order) == sorted(expected)
        if not valid:
            return {"solved": False, "kind": kind, "reason": "incomplete"}
        pos = {s: i for i, s in enumerate(order)}
        for comp in level["comparisons"]:
            lw = pos[comp["left"][0]]
            rw = pos[comp["right"][0]]
            if comp["tilt"] == "left" and not (lw > rw):
                return {"solved": False, "kind": kind, "reason": "comparison mismatch"}
            if comp["tilt"] == "right" and not (rw > lw):
                return {"solved": False, "kind": kind, "reason": "comparison mismatch"}
        return {"solved": True, "kind": kind}

    if kind == "broken_scale":
        picked = payload.get("picked") if isinstance(payload, dict) else payload
        cands = level["candidates"]
        if picked is None or not (0 <= int(picked) < len(cands)):
            return {"solved": False, "kind": kind}
        c = cands[int(picked)]
        lw = sum(weights[s] for s in c["left"])
        rw = sum(weights[s] for s in c["right"])
        true_tilt = "balanced" if lw == rw else ("left" if lw > rw else "right")
        return {"solved": c["tilt"] != true_tilt, "kind": kind, "true_tilt": true_tilt}

    if kind == "transform":
        if isinstance(payload, dict):
            left = list(payload.get("left_pan", level["left_pan"]))
            right = list(payload.get("right_pan", level["right_pan"]))
        else:
            left = list(level["left_pan"])
            right = list(level["right_pan"])
        gw = int(level["gift_weight"])
        solved = left == ["gift"] and len(right) == gw and all(s == "circle" for s in right)
        return {"solved": solved, "kind": kind, "left_count": len(left), "right_count": len(right)}

    if kind == "find_heavy":
        if isinstance(payload, dict):
            guess = payload.get("guess")
            heavy = payload.get("heavy_index", level["default_heavy_index"])
        else:
            guess = payload
            heavy = level["default_heavy_index"]
        return {"solved": guess is not None and int(guess) == int(heavy), "kind": kind}

    # locked_weigh and exact_slots
    if isinstance(payload, dict):
        right_added = list(payload.get("right_pan", []))
        checked = bool(payload.get("checked", True))
    else:
        right_added = list(payload or [])
        checked = True
    left_w = sum(weights[s] for s in level["left_pan"])
    locked_w = sum(weights[s] for s in level.get("right_locked", []))
    added_w = sum(weights[s] for s in right_added)
    right_w = locked_w + added_w
    non_empty_ok = (not level["goal"].get("non_empty_right")) or (len(right_added) > 0 or len(level.get("right_locked", [])) > 0)
    slot_ok = True
    diff_ok = True
    if kind == "exact_slots":
        slot_ok = len(right_added) == int(level["slot_limit"])
        if level.get("forbid_same_as_left"):
            diff_ok = sorted(right_added) != sorted(level["left_pan"])
    solved = checked and left_w == right_w and non_empty_ok and slot_ok and diff_ok
    return {
        "solved": solved,
        "kind": kind,
        "left_w": left_w,
        "right_w": right_w,
        "tilt": "balanced" if left_w == right_w else ("left" if left_w > right_w else "right"),
        "slot_ok": slot_ok,
        "diff_ok": diff_ok,
    }


def simulate_robot(level: dict[str, Any], program: list[str]) -> dict[str, Any]:
    dx = [0, 1, 0, -1]
    dy = [-1, 0, 1, 0]
    rocks = {(c[0], c[1]) for c in level["rocks"]}
    stars = {(c[0], c[1]) for c in level["stars"]}
    lit: set[tuple[int, int]] = set()
    x, y, d = level["start"]["x"], level["start"]["y"], level["start"]["dir"]
    bonks = 0
    for cmd in program:
        if cmd == "L":
            d = (d + 3) % 4
        elif cmd == "R":
            d = (d + 1) % 4
        elif cmd == "F":
            nx, ny = x + dx[d], y + dy[d]
            if not (0 <= nx < level["cols"] and 0 <= ny < level["rows"]) or (nx, ny) in rocks:
                bonks += 1
            else:
                x, y = nx, ny
        elif cmd == "LIT" and (x, y) in stars:
            lit.add((x, y))
    return {
        "solved": len(lit) == len(stars) and len(stars) > 0,
        "lit": len(lit),
        "total_stars": len(stars),
        "bonks": bonks,
    }


def bfs_robot_solution(
    cols: int,
    rows: int,
    start: dict[str, int],
    rocks: list[list[int]],
    stars: list[list[int]],
    max_depth: int = 24,
) -> list[str] | None:
    """Exact BFS shortest-path solver over (x, y, dir, lit_mask) with 0 bonks."""
    dx = [0, 1, 0, -1]
    dy = [-1, 0, 1, 0]
    rock_set = {(c[0], c[1]) for c in rocks}
    star_list = [(c[0], c[1]) for c in stars]
    star_idx = {pos: i for i, pos in enumerate(star_list)}
    goal_mask = (1 << len(star_list)) - 1

    start_state = (start["x"], start["y"], start["dir"], 0)
    queue: deque[tuple[tuple[int, int, int, int], list[str]]] = deque([(start_state, [])])
    visited: set[tuple[int, int, int, int]] = {start_state}

    while queue:
        (x, y, d, mask), path = queue.popleft()
        if len(path) >= max_depth:
            continue

        if (x, y) in star_idx:
            bit = 1 << star_idx[(x, y)]
            if not (mask & bit):
                nmask = mask | bit
                npath = path + ["LIT"]
                if nmask == goal_mask:
                    return npath
                st = (x, y, d, nmask)
                if st not in visited:
                    visited.add(st)
                    queue.append((st, npath))
                continue

        nx, ny = x + dx[d], y + dy[d]
        if 0 <= nx < cols and 0 <= ny < rows and (nx, ny) not in rock_set:
            st = (nx, ny, d, mask)
            if st not in visited:
                visited.add(st)
                queue.append((st, path + ["F"]))

        for nd, cmd in (((d + 3) % 4, "L"), ((d + 1) % 4, "R")):
            st = (x, y, nd, mask)
            if st not in visited:
                visited.add(st)
                queue.append((st, path + [cmd]))

    return None


# ---------------------------------------------------------------------------
# 1. MATCHSTICKS (50 verified levels: square + 45° diagonal + 60° tri!)
# ---------------------------------------------------------------------------
def _edges_for_squares(sq_coords: list[tuple[int, int]]) -> list[str]:
    edges: set[str] = set()
    for x, y in sq_coords:
        edges.update(square_edges(x, y, 1))
    return sorted(edges)


def _goal_phrase(goal: dict[str, Any]) -> str:
    parts = []
    if "exact_total_squares" in goal:
        n = goal["exact_total_squares"]
        parts.append(f"{n} square{'s' if n != 1 else ''}")
    if "exact_total_triangles" in goal:
        n = goal["exact_total_triangles"]
        parts.append(f"{n} triangle{'s' if n != 1 else ''}")
    return " and ".join(parts) if parts else "clean shapes"


def _make_match_level(
    idx: int,
    difficulty: int,
    title: str,
    mode: str,
    init_edges: list[str],
    sol_edges: list[str],
    goal: dict[str, Any],
    prompt_text: str,
    *,
    grid_type: str = "square",
    cols: int = 3,
    rows: int = 3,
    allow_diag: bool = False,
    valid_edges: list[str] | None = None,
    bot_role: str = "calm",
    parent_why: str = "",
    parent_questions: list[str] | None = None,
    parent_tip: str = "",
) -> dict[str, Any]:
    lvl: dict[str, Any] = {
        "id": f"m{idx:02d}",
        "module": "matchsticks",
        "family": "matchsticks",
        "grid_type": grid_type,
        "allow_diag": allow_diag,
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "cols": cols,
        "rows": rows,
        "mode": mode,
        "initial_edges": sorted(set(init_edges)),
        "goal": goal,
        "bot_role": bot_role,
        "prompt_text": prompt_text,
        "parent_why": parent_why or (
            "Diagonal sticks unlock equilateral triangles, tilted diamonds, and richer shared walls."
            if (grid_type == "tri" or allow_diag)
            else "Spatial structuring and spotting how one stick affects multiple shapes."
        ),
        "parent_questions": parent_questions or [
            "Which stick is shared between two shapes?",
            "Before tapping, predict what happens when you move or remove it!",
        ],
        "parent_tip": parent_tip or "Celebrate any valid solution — many puzzles have more than one!",
        "solution": {"edges": sorted(set(sol_edges))},
    }
    if valid_edges is not None:
        lvl["valid_edges"] = sorted(set(valid_edges) | set(init_edges) | set(sol_edges))
    if mode == "remove" and "exact_removed" in goal:
        lvl["max_removes"] = goal["exact_removed"]
    return lvl


def _find_remove_puzzles(
    grid_type: str,
    base_edges: list[str],
    remove_count: int,
    rng: random.Random,
    *,
    cols: int = 3,
    rows: int = 3,
    allow_diag: bool = False,
    max_results: int = 12,
    count_key: str = "triangles",
) -> list[tuple[dict[str, int], list[str]]]:
    dummy = {
        "grid_type": grid_type,
        "allow_diag": allow_diag,
        "cols": cols,
        "rows": rows,
        "initial_edges": base_edges,
        "goal": {},
    }
    results: list[tuple[dict[str, int], list[str]]] = []
    seen_sigs: set[tuple[Any, ...]] = set()

    if len(base_edges) <= 18 and remove_count <= 4:
        combos = list(itertools.combinations(base_edges, remove_count))
        if len(combos) > 5000:
            combos = rng.sample(combos, 5000)
        else:
            rng.shuffle(combos)
    else:
        combos = [tuple(sorted(rng.sample(base_edges, remove_count))) for _ in range(4000)]

    for rem in combos:
        rem_set = set(rem)
        kept = [e for e in base_edges if e not in rem_set]
        info = analyze_matchsticks(dummy, kept)
        if info["loose_sticks"]:
            continue
        if count_key == "triangles":
            if info["total_triangles"] == 0:
                continue
            sig = (info["total_triangles"], tuple(sorted(t["size"] for t in info["triangles"])))
            counts = {"exact_total_triangles": info["total_triangles"]}
        elif count_key == "both":
            if info["total_squares"] == 0 or info["total_triangles"] == 0:
                continue
            sig = (info["total_squares"], info["total_triangles"])
            counts = {
                "exact_total_squares": info["total_squares"],
                "exact_total_triangles": info["total_triangles"],
            }
        else:
            if info["total_squares"] == 0:
                continue
            sig = (info["total_squares"], tuple(sorted(s["size"] for s in info["squares"])))
            counts = {"exact_total_squares": info["total_squares"]}

        if sig in seen_sigs:
            continue
        seen_sigs.add(sig)
        results.append((counts, kept))
        if len(results) >= max_results:
            break
    return results


def build_matchsticks(rng: random.Random) -> list[dict[str, Any]]:
    levels: list[dict[str, Any]] = []
    seen_keys: set[tuple[Any, ...]] = set()

    def add(lvl: dict[str, Any]) -> bool:
        key = (
            lvl["grid_type"],
            lvl.get("allow_diag", False),
            lvl["cols"],
            lvl["rows"],
            lvl["mode"],
            tuple(lvl["initial_edges"]),
            tuple(sorted(lvl["goal"].items())),
        )
        if key in seen_keys:
            return False
        init_chk = analyze_matchsticks(lvl, lvl["initial_edges"])
        sol_chk = analyze_matchsticks(lvl, lvl["solution"]["edges"])
        if init_chk["solved"] or not sol_chk["solved"]:
            return False
        seen_keys.add(key)
        levels.append(lvl)
        return True

    # Shared canonical shapes
    full_2x2 = make_full_grid_edges(2, 2)
    full_3x2 = make_full_grid_edges(3, 2)
    full_3x3 = make_full_grid_edges(3, 3)
    tri2 = size_n_up_triangle_edges(2, 0, 2)      # 9 sticks, 5 triangles
    tri3 = size_n_up_triangle_edges(3, 0, 3)      # 18 sticks, 13 triangles
    hex6 = hexagon_wheel_edges(1, 1)              # 12 sticks, 6 triangles
    tri_pad = sorted(set(edges_for_tri_list([
        ("u", 1, 0), ("d", 1, 0), ("u", 2, 0), ("d", 2, 0), ("u", 3, 0),
        ("u", 0, 1), ("d", 0, 1), ("u", 1, 1), ("d", 1, 1), ("u", 2, 1), ("d", 2, 1), ("u", 3, 1),
    ])))

    # ---- Tier 1 (m01..m10, ★): 1-move warmups across square, 60° tri, and 45° diag! ----
    # m01: Close 1 square
    sq1 = _edges_for_squares([(1, 1)])
    add(_make_match_level(
        len(levels) + 1, 1, "Close the Square", "move",
        sorted((set(sq1) - {"h:1,1"}) | {"h:2,1"}), sq1,
        {"exact_stick_count": 4, "exact_total_squares": 1, "max_loose_sticks": 0},
        "Move 1 stick so you have 1 clean square and 0 loose sticks!",
        cols=3, rows=3,
    ))
    # m02: Close 1 equilateral triangle (tri!)
    t1_sol = edges_for_tri_list([("u", 1, 0)])
    t1_valid = edges_for_tri_list([("u", 1, 0), ("d", 1, 0), ("u", 2, 0)])
    add(_make_match_level(
        len(levels) + 1, 1, "Close the Triangle", "move",
        sorted((set(t1_sol) - {"c:0,0"}) | {"a:1,0"}), t1_sol,
        {"exact_stick_count": 3, "exact_total_triangles": 1, "max_loose_sticks": 0},
        "Now sticks can slant! Move 1 stick to build 1 triangle with 0 loose sticks.",
        grid_type="tri", valid_edges=t1_valid,
        parent_why="First diagonal matchsticks! All three sticks are the exact same length.",
        parent_questions=["Which side of the triangle is open?"],
    ))
    # m03: Split a square into 2 right triangles (square + allow_diag!)
    sq_diag_sol = sorted(set(_edges_for_squares([(1, 1)])) | {"d1:1,1"})
    add(_make_match_level(
        len(levels) + 1, 1, "Diagonal Cut!", "move",
        sorted((set(_edges_for_squares([(1, 1)])) | {"h:0,1"})), sq_diag_sol,
        {"exact_stick_count": 5, "exact_total_squares": 1, "exact_total_triangles": 2, "max_loose_sticks": 0},
        "Move 1 stick diagonally inside the square to make 1 square and 2 triangles!",
        cols=3, rows=3, allow_diag=True,
        parent_why="One diagonal stick cuts a single square into two right triangles at once!",
        parent_questions=["Where can the spare stick cut the square in half?"],
    ))
    # m04: Close a tilted diamond square (square + allow_diag!)
    dm_sol = sorted(["d2:0,0", "d1:1,0", "d1:0,1", "d2:1,1"])
    add(_make_match_level(
        len(levels) + 1, 1, "Tilted Diamond Square", "move",
        sorted((set(dm_sol) - {"d2:1,1"}) | {"h:0,0"}), dm_sol,
        {"exact_stick_count": 4, "exact_total_squares": 1, "max_loose_sticks": 0},
        "A square turned sideways is still a square! Move 1 stick diagonally to close it.",
        cols=2, rows=2, allow_diag=True,
        parent_why="Spotting a square even when it is rotated 45 degrees (fights rigid orientation bias!).",
        parent_questions=["Tilt your head sideways — does this diamond look like a square?"],
    ))
    # m05: Close 2 touching squares
    sq2 = _edges_for_squares([(0, 1), (1, 1)])
    add(_make_match_level(
        len(levels) + 1, 1, "Two Cozy Squares", "move",
        sorted((set(sq2) - {"h:1,1"}) | {"h:2,1"}), sq2,
        {"exact_stick_count": len(sq2), "exact_total_squares": 2, "max_loose_sticks": 0},
        "Move 1 stick to build 2 clean squares and 0 loose sticks!",
        cols=4, rows=3,
    ))
    # m06: Close 2 touching equilateral triangles (tri!)
    t2_sol = edges_for_tri_list([("u", 1, 0), ("d", 1, 0)])
    t2_valid = edges_for_tri_list([("u", 1, 0), ("d", 1, 0), ("u", 2, 0), ("d", 2, 0)])
    add(_make_match_level(
        len(levels) + 1, 1, "Twin Triangles", "move",
        sorted((set(t2_sol) - {"a:1,0"}) | {"b:2,0"}), t2_sol,
        {"exact_stick_count": 5, "exact_total_triangles": 2, "max_loose_sticks": 0},
        "Move 1 diagonal stick to close 2 triangles sharing a slanted wall!",
        grid_type="tri", valid_edges=t2_valid,
    ))
    # m07: Remove 1 loose diagonal stick (tri!)
    t_loose = sorted(set(t2_sol) | {"a:2,0"})
    add(_make_match_level(
        len(levels) + 1, 1, "Snip the Loose Stick", "remove",
        t_loose, t2_sol,
        {"exact_stick_count": len(t2_sol), "exact_removed": 1, "exact_total_triangles": 2, "max_loose_sticks": 0, "no_additions": True},
        "Remove 1 stick sticking out so 2 clean triangles remain!",
        grid_type="tri", valid_edges=t_loose, bot_role="clumsy",
    ))
    # m08: Remove 1 from 2x2 window -> 3 squares
    add(_make_match_level(
        len(levels) + 1, 1, "Open the Big Window", "remove",
        full_2x2, sorted(set(full_2x2) - {"v:1,0"}),
        {"exact_stick_count": 11, "exact_removed": 1, "exact_total_squares": 3, "max_loose_sticks": 0, "no_additions": True},
        "Remove 1 stick to leave 3 squares (hint: look for the BIG outer square!).",
        cols=2, rows=2,
    ))
    # m09: Remove 1 from size-2 triangle (9 sticks -> 8 sticks, 3 triangles!)
    tri2_rem1 = sorted(set(tri2) - {"a:1,1"})
    info_t2r1 = analyze_matchsticks({"grid_type": "tri", "initial_edges": tri2, "goal": {}}, tri2_rem1)
    add(_make_match_level(
        len(levels) + 1, 1, "Open the Big Triangle", "remove",
        tri2, tri2_rem1,
        {"exact_stick_count": 8, "exact_removed": 1, "exact_total_triangles": info_t2r1["total_triangles"], "max_loose_sticks": 0, "no_additions": True},
        f"Remove 1 inner stick to leave {info_t2r1['total_triangles']} triangles (don't miss the BIG triangle!).",
        grid_type="tri", valid_edges=tri2,
        parent_why="Exact analogy of the 2×2 window puzzle, now in triangle geometry!",
    ))
    # m10: Hexagon remove 1 outer edge -> 5 triangles!
    hex_rem1 = sorted(set(hex6) - {"a:1,0"})
    info_hr1 = analyze_matchsticks({"grid_type": "tri", "initial_edges": hex6, "goal": {}}, hex_rem1)
    add(_make_match_level(
        len(levels) + 1, 1, "Hexagon Rim Out", "remove",
        hex6, hex_rem1,
        {"exact_stick_count": 11, "exact_removed": 1, "exact_total_triangles": info_hr1["total_triangles"], "max_loose_sticks": 0, "no_additions": True},
        f"Remove 1 outer stick from the hexagon to leave {info_hr1['total_triangles']} clean triangles!",
        grid_type="tri", valid_edges=hex6,
    ))

    # ---- Tier 2 (m11..m20, ★★): Shared walls (sq + tri) & remove 2 & Clumsy Bot ----
    # m11: 2 squares from 7 sticks
    sep2 = _edges_for_squares([(0, 1), (2, 1)])
    add(_make_match_level(
        len(levels) + 1, 2, "2 Squares from 7 Sticks", "move_or_remove",
        sep2, sq2,
        {"exact_stick_count": 7, "exact_total_squares": 2, "max_loose_sticks": 0, "required_square_size": 1},
        "Make 2 squares using only 7 sticks and 0 loose sticks!",
        cols=4, rows=3,
    ))
    # m12: 2 triangles from 5 sticks (shared diagonal wall!)
    t_sep2 = edges_for_tri_list([("u", 1, 0), ("u", 3, 0)])
    t_join2 = edges_for_tri_list([("u", 1, 0), ("d", 1, 0)])
    add(_make_match_level(
        len(levels) + 1, 2, "2 Triangles from 5 Sticks", "move_or_remove",
        t_sep2, t_join2,
        {"exact_stick_count": 5, "exact_total_triangles": 2, "max_loose_sticks": 0, "required_triangle_size": 1},
        "Now with triangles! Make 2 triangles using only 5 sticks (share a slanted wall!).",
        grid_type="tri", valid_edges=sorted(set(t_sep2) | set(t_join2) | set(tri_pad)),
        parent_why="Transferring the shared-wall principle directly from squares (8→7) to triangles (6→5)!",
    ))
    # m13: 3 squares from 10 sticks
    sep3 = _edges_for_squares([(0, 1), (2, 1), (4, 1)])
    sol3 = _edges_for_squares([(0, 1), (1, 1), (2, 1)])
    add(_make_match_level(
        len(levels) + 1, 2, "3 Squares from 10 Sticks", "move_or_remove",
        sep3, sol3,
        {"exact_stick_count": 10, "exact_total_squares": 3, "max_loose_sticks": 0, "required_square_size": 1},
        "Keep 3 squares using just 10 sticks and 0 loose sticks!",
        cols=5, rows=3,
    ))
    # m14: 3 triangles from 7 sticks!
    t_sep3 = edges_for_tri_list([("u", 1, 0), ("u", 3, 0), ("u", 2, 1)])
    t_join3 = edges_for_tri_list([("u", 1, 0), ("d", 1, 0), ("u", 2, 0)])
    add(_make_match_level(
        len(levels) + 1, 2, "3 Triangles from 7 Sticks", "move_or_remove",
        t_sep3, t_join3,
        {"exact_stick_count": 7, "exact_total_triangles": 3, "max_loose_sticks": 0, "required_triangle_size": 1},
        "Here are 9 sticks and 3 triangles. Keep 3 triangles using only 7 sticks!",
        grid_type="tri", valid_edges=sorted(set(t_sep3) | set(t_join3) | set(tri_pad)),
    ))
    # m15: 2x2 window remove 2 -> 2 squares
    add(_make_match_level(
        len(levels) + 1, 2, "Window: Remove 2", "remove",
        full_2x2, sorted(set(full_2x2) - {"h:1,1", "v:1,1"}),
        {"exact_stick_count": 10, "exact_removed": 2, "exact_total_squares": 2, "max_loose_sticks": 0, "no_additions": True},
        "Remove 2 sticks to leave 2 squares and 0 loose sticks!",
        cols=2, rows=2,
    ))
    # m16: Size-2 triangle remove 2 -> 2 triangles (1 small + 1 big!)
    tri2_rem2 = sorted(set(tri2) - {"a:1,1", "b:2,1"})
    info_t2r2 = analyze_matchsticks({"grid_type": "tri", "initial_edges": tri2, "goal": {}}, tri2_rem2)
    add(_make_match_level(
        len(levels) + 1, 2, "Big Triangle: Remove 2", "remove",
        tri2, tri2_rem2,
        {"exact_stick_count": 7, "exact_removed": 2, "exact_total_triangles": info_t2r2["total_triangles"], "max_loose_sticks": 0, "no_additions": True},
        f"Remove 2 inner sticks from the big triangle to leave exactly {info_t2r2['total_triangles']} triangles!",
        grid_type="tri", valid_edges=tri2,
    ))
    # m17: Clumsy Bot 2x2 bug -> tap the 2 loose sticks to REMOVE them!
    clumsy_win_init = sorted(set(full_2x2) - {"h:0,0", "h:1,2"})
    clumsy_win_sol = sorted(set(clumsy_win_init) - {"v:0,0", "v:2,1"})
    add(_make_match_level(
        len(levels) + 1, 2, "Fix Clumsy Bot's Window", "remove",
        clumsy_win_init, clumsy_win_sol,
        {"exact_stick_count": 8, "exact_removed": 2, "exact_total_squares": 2, "max_loose_sticks": 0, "no_additions": True},
        "Clumsy Bot claims 2 squares and NO loose sticks! Tap the 2 loose sticks to remove them.",
        cols=2, rows=2, bot_role="clumsy",
        parent_why="Spotting dangling sticks that violate the rule and cleaning them up in one tap each.",
        parent_questions=["He really does have 2 squares — so which 2 sticks are NOT helping?"],
        parent_tip="One tap removes a loose stick right away!",
    ))
    # m18: Clumsy Bot hexagon bug (removed 2 spokes leaving loose? Or outer edge!)
    hex_bug = sorted(set(hex6) - {"a:1,0", "b:2,0"})
    add(_make_match_level(
        len(levels) + 1, 2, "Fix Clumsy Bot's Hexagon", "move",
        hex_bug, sorted(set(hex6) - {"b:1,0", "c:1,0"}),
        {"exact_stick_count": 10, "exact_total_triangles": 4, "max_loose_sticks": 0},
        "Clumsy Bot broke the hexagon rim! Move 2 sticks to get 4 clean triangles and 0 loose sticks.",
        grid_type="tri", valid_edges=hex6, bot_role="clumsy",
    ))
    # m19: Hexagon remove 2 -> 4 triangles
    for counts, kept in _find_remove_puzzles("tri", hex6, 2, rng, max_results=2, count_key="triangles"):
        if len(levels) >= 19:
            break
        add(_make_match_level(
            len(levels) + 1, 2, f"Hexagon: Leave {counts['exact_total_triangles']}", "remove",
            hex6, kept,
            {"exact_stick_count": len(kept), "exact_removed": 2, "max_loose_sticks": 0, "no_additions": True, **counts},
            f"Remove 2 sticks from the hexagon wheel to leave {counts['exact_total_triangles']} clean triangles!",
            grid_type="tri", valid_edges=hex6,
        ))
    # m20: Square + Diagonal Diamond (move 1 stick to complete diamond + 4 corner triangles!)
    dm_plus_sq = sorted(set(full_2x2) | {"d2:0,0", "d1:1,0", "d1:0,1", "d2:1,1"})
    dm_bug = sorted((set(dm_plus_sq) - {"d1:1,0"}) | {"h:0,2"})
    # Instead use clean remove-1 from diamond+2x2 so valid slots stay simple
    dm_rem1 = sorted(set(dm_plus_sq) - {"d2:1,1"})
    dm_r1_info = analyze_matchsticks({"grid_type": "square", "allow_diag": True, "cols": 2, "rows": 2, "initial_edges": dm_plus_sq, "goal": {}}, dm_rem1)
    add(_make_match_level(
        len(levels) + 1, 2, "Cut the Diamond", "remove",
        dm_plus_sq, dm_rem1,
        {
            "exact_stick_count": len(dm_rem1),
            "exact_removed": 1,
            "exact_total_squares": dm_r1_info["total_squares"],
            "exact_total_triangles": dm_r1_info["total_triangles"],
            "max_loose_sticks": 0,
            "no_additions": True,
        },
        f"Remove 1 diagonal stick to leave {dm_r1_info['total_squares']} squares and {dm_r1_info['total_triangles']} triangles!",
        cols=2, rows=2, allow_diag=True,
    ))

    # ---- Tier 3 (m21..m30, ★★★): Move-2 restorations (tri + diag + square!) ----
    tri_t3_configs: list[tuple[list[tuple[str, int, int]], str]] = [
        ([("u", 1, 0), ("d", 1, 0), ("u", 2, 0), ("d", 0, 1)], "Diagonal Zigzag"),
        ([("u", 1, 0), ("d", 1, 0), ("u", 2, 0), ("u", 1, 1)], "Triangle Crown"),
        ([("d", 0, 1), ("u", 1, 1), ("d", 1, 1), ("u", 2, 1)], "Slant Bridge"),
        ([("u", 1, 0), ("d", 1, 0), ("d", 0, 1), ("u", 1, 1)], "Bowtie Repair"),
        ([("u", 2, 0), ("d", 1, 1), ("u", 1, 1), ("u", 2, 1)], "Triforce Fix"),
    ]
    for i_t, (tris, title) in enumerate(tri_t3_configs):
        sol = edges_for_tri_list(tris)
        free = sorted(set(tri_pad) - set(sol))
        if len(free) < 2:
            continue
        rem2 = rng.sample(sol, 2)
        add2 = rng.sample(free, 2)
        init = sorted((set(sol) - set(rem2)) | set(add2))
        sol_info = analyze_matchsticks({"grid_type": "tri", "initial_edges": sol, "goal": {}}, sol)
        bot = "clumsy" if i_t % 2 == 0 else "calm"
        add(_make_match_level(
            len(levels) + 1, 3, title, "move", init, sol,
            {"exact_stick_count": len(sol), "exact_total_triangles": sol_info["total_triangles"], "max_loose_sticks": 0},
            f"Move 2 sticks to build {sol_info['total_triangles']} clean triangles with 0 loose sticks!",
            grid_type="tri", valid_edges=tri_pad, bot_role=bot,
        ))

    # 3 classic 2-move square puzzles
    for cols, rows, sqs, title in [
        (3, 3, [(0, 0), (1, 0), (0, 1)], "Corner Trio Shift"),
        (3, 3, [(0, 1), (1, 1), (2, 1)], "Bridge of Three"),
        (3, 3, [(0, 0), (1, 0), (1, 1), (2, 1)], "Zigzag Repair"),
    ]:
        sol = _edges_for_squares(sqs)
        free = sorted(set(make_full_grid_edges(cols, rows)) - set(sol))
        rem2 = rng.sample(sol, 2)
        add2 = rng.sample(free, 2)
        init = sorted((set(sol) - set(rem2)) | set(add2))
        sol_info = analyze_matchsticks({"cols": cols, "rows": rows, "initial_edges": sol, "goal": {}}, sol)
        add(_make_match_level(
            len(levels) + 1, 3, title, "move", init, sol,
            {"exact_stick_count": len(sol), "exact_total_squares": sol_info["total_squares"], "max_loose_sticks": 0},
            f"Move 2 sticks to restore {sol_info['total_squares']} clean squares with 0 loose sticks!",
            cols=cols, rows=rows,
        ))

    # 2 square + 45° diagonal puzzles (diamond + right triangles!)
    dm_house_sol = sorted(set(_edges_for_squares([(1, 1)])) | {"d2:0,0", "d1:1,0"})
    dm_house_sol_2 = sorted(set(_edges_for_squares([(0, 1), (1, 1)])) | {"d2:0,0", "d1:1,0"})
    for base_sol, title in [
        (sorted(set(_edges_for_squares([(0, 1), (1, 1)])) | {"d1:0,1", "d2:1,1"}), "Twin Roofs"),
        (sorted(set(dm_plus_sq) - {"h:0,0", "v:2,1"}), "Diamond Repair"),
    ]:
        sol_info = analyze_matchsticks({"grid_type": "square", "allow_diag": True, "cols": 2, "rows": 2, "initial_edges": base_sol, "goal": {}}, base_sol)
        full_diag = set(make_full_grid_edges(2, 2, allow_diag=True))
        # Ensure we pick non-crossing free slots
        occupied_cells = set()
        for e in base_sol:
            if e.startswith("d1:") or e.startswith("d2:"):
                occupied_cells.add(e.split(":")[1])
        free = sorted([
            e for e in (full_diag - set(base_sol))
            if not ((e.startswith("d1:") or e.startswith("d2:")) and e.split(":")[1] in occupied_cells)
        ])
        if len(free) >= 2:
            rem2 = rng.sample(base_sol, 2)
            add2 = []
            used_cells = set()
            for f in free:
                if f.startswith("d1:") or f.startswith("d2:"):
                    c = f.split(":")[1]
                    if c in used_cells:
                        continue
                    used_cells.add(c)
                add2.append(f)
                if len(add2) == 2:
                    break
            init = sorted((set(base_sol) - set(rem2)) | set(add2))
            goal_t3: dict[str, Any] = {
                "exact_stick_count": len(base_sol),
                "max_loose_sticks": 0,
            }
            if sol_info["total_squares"] > 0:
                goal_t3["exact_total_squares"] = sol_info["total_squares"]
            if sol_info["total_triangles"] > 0:
                goal_t3["exact_total_triangles"] = sol_info["total_triangles"]
            add(_make_match_level(
                len(levels) + 1, 3, title, "move", init, base_sol, goal_t3,
                f"Move 2 sticks (including diagonals!) to make {_goal_phrase(goal_t3)}!",
                cols=2, rows=2, allow_diag=True, bot_role="clumsy",
            ))

    # Top up Tier 3 to exactly 30 with bounded attempts (3x3 remove 2 + 2-move tri/sq)
    for rem_k in (2,):
        for counts, kept in _find_remove_puzzles("tri", tri2, rem_k, rng, max_results=6, count_key="triangles"):
            if len(levels) >= 30:
                break
            add(_make_match_level(
                len(levels) + 1, 3, f"Triangle Cut: {counts['exact_total_triangles']}", "remove",
                tri2, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks to leave {_goal_phrase(counts)}!",
                grid_type="tri", valid_edges=tri2,
            ))
        for counts, kept in _find_remove_puzzles("square", full_3x2, rem_k, rng, cols=3, rows=2, max_results=6, count_key="squares"):
            if len(levels) >= 30:
                break
            add(_make_match_level(
                len(levels) + 1, 3, f"3×2 Cut: {counts['exact_total_squares']}", "remove",
                full_3x2, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks to leave {_goal_phrase(counts)}!",
                cols=3, rows=2,
            ))
        for counts, kept in _find_remove_puzzles("square", full_3x3, rem_k, rng, cols=3, rows=3, max_results=6, count_key="squares"):
            if len(levels) >= 30:
                break
            add(_make_match_level(
                len(levels) + 1, 3, f"3×3 Cut: {counts['exact_total_squares']}", "remove",
                full_3x3, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks to leave {_goal_phrase(counts)}!",
                cols=3, rows=3,
            ))
    # Ensure Tier 3 hits 30 with extra unique 2-move tri patterns
    t3_extra_tri = [
        ([("u", 1, 0), ("d", 1, 0), ("u", 2, 0), ("d", 1, 1)], "Pinwheel Fix"),
        ([("d", 0, 1), ("u", 1, 1), ("d", 1, 1), ("u", 2, 1), ("d", 2, 1)], "Long Sawtooth"),
        ([("u", 1, 0), ("u", 2, 0), ("d", 1, 0), ("u", 1, 1), ("d", 0, 1)], "Diamond Peak"),
        ([("u", 2, 0), ("d", 1, 1), ("u", 1, 1), ("d", 2, 1), ("u", 2, 1)], "Twin Arch"),
        ([("u", 1, 0), ("d", 1, 0), ("d", 0, 1), ("u", 1, 1), ("d", 1, 1), ("u", 2, 1)], "Stepping Stones"),
    ]
    for tris, title in t3_extra_tri:
        if len(levels) >= 30:
            break
        sol = edges_for_tri_list(tris)
        free = sorted(set(tri_pad) - set(sol))
        if len(free) >= 2:
            rem2 = rng.sample(sol, 2)
            add2 = rng.sample(free, 2)
            init = sorted((set(sol) - set(rem2)) | set(add2))
            info = analyze_matchsticks({"grid_type": "tri", "initial_edges": sol, "goal": {}}, sol)
            add(_make_match_level(
                len(levels) + 1, 3, title, "move", init, sol,
                {"exact_stick_count": len(sol), "exact_total_triangles": info["total_triangles"], "max_loose_sticks": 0},
                f"Move 2 sticks to build {info['total_triangles']} clean triangles with 0 loose sticks!",
                grid_type="tri", valid_edges=tri_pad,
            ))

    # ---- Tier 4 (m31..m40, ★★★★): Remove 3 & 4 (tri2, hex6, tri3, 2x2 diag, 3x2!) ----
    # Classic corner twins (2x2 remove 4 -> 2 diagonal squares)
    add(_make_match_level(
        len(levels) + 1, 4, "Remove 4: Corner Twins!", "remove",
        full_2x2, sorted(set(full_2x2) - {"h:1,0", "v:2,0", "h:0,2", "v:0,1"}),
        {"exact_stick_count": 8, "exact_removed": 4, "exact_total_squares": 2, "max_loose_sticks": 0, "no_additions": True},
        "Remove 4 sticks so 2 squares remain with 0 loose sticks!",
        cols=2, rows=2,
    ))
    # Size-2 triangle remove 3 -> 1 big triangle!
    tri2_outer = sorted(set(tri2) - {"a:1,1", "b:2,1", "c:1,1"})
    add(_make_match_level(
        len(levels) + 1, 4, "Triangle: Leave Just 1!", "remove",
        tri2, tri2_outer,
        {"exact_stick_count": 6, "exact_removed": 3, "exact_total_triangles": 1, "max_loose_sticks": 0, "no_additions": True},
        "Remove 3 inside sticks to leave 1 BIG triangle with 0 loose sticks!",
        grid_type="tri", valid_edges=tri2,
    ))
    # Hexagon remove 3 & 4
    for rem_k in (3, 4):
        for counts, kept in _find_remove_puzzles("tri", hex6, rem_k, rng, max_results=2, count_key="triangles"):
            if len(levels) >= 40:
                break
            add(_make_match_level(
                len(levels) + 1, 4, f"Hex Cut ({rem_k}): {counts['exact_total_triangles']} Tri", "remove",
                hex6, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks from the hexagon to leave {_goal_phrase(counts)}!",
                grid_type="tri", valid_edges=hex6,
            ))
    # Size-3 triangle (18 sticks, 13 triangles!) remove 3 & 4
    for rem_k in (3, 4):
        for counts, kept in _find_remove_puzzles("tri", tri3, rem_k, rng, max_results=3, count_key="triangles"):
            if len(levels) >= 40:
                break
            add(_make_match_level(
                len(levels) + 1, 4, f"Big Tri Cut ({rem_k}): {counts['exact_total_triangles']}", "remove",
                tri3, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks from this big triangle to leave {_goal_phrase(counts)}!",
                grid_type="tri", valid_edges=tri3,
            ))
    # Square + Diamond remove 2 & 3
    for rem_k in (2, 3):
        for counts, kept in _find_remove_puzzles("square", dm_plus_sq, rem_k, rng, cols=2, rows=2, allow_diag=True, max_results=2, count_key="both"):
            if len(levels) >= 40:
                break
            add(_make_match_level(
                len(levels) + 1, 4, f"Diamond Cut ({rem_k})", "remove",
                dm_plus_sq, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks to leave {_goal_phrase(counts)} with 0 loose sticks!",
                cols=2, rows=2, allow_diag=True,
            ))
    # Finish Tier 4 to exactly 40 with 3x2 / tri3 cuts
    for counts, kept in _find_remove_puzzles("square", full_3x2, 3, rng, cols=3, rows=2, max_results=6, count_key="squares"):
        if len(levels) >= 40:
            break
        add(_make_match_level(
            len(levels) + 1, 4, f"3×2 Cut (3): {counts['exact_total_squares']} Sq", "remove",
            full_3x2, kept,
            {"exact_stick_count": len(kept), "exact_removed": 3, "max_loose_sticks": 0, "no_additions": True, **counts},
            f"Remove 3 sticks to leave {_goal_phrase(counts)}!",
            cols=3, rows=2,
        ))

    # ---- Tier 5 (m41..m50, ★★★★★): Master cuts (tri3 remove 5..6, 3x3 remove 5..6, diamond remove 4, move 3!) ----
    for rem_k in (5, 6):
        for counts, kept in _find_remove_puzzles("tri", tri3, rem_k, rng, max_results=3, count_key="triangles"):
            if len(levels) >= 44:
                break
            add(_make_match_level(
                len(levels) + 1, 5, f"Grand Tri ({rem_k}): {counts['exact_total_triangles']}", "remove",
                tri3, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Master puzzle! Remove {rem_k} sticks to leave {_goal_phrase(counts)}!",
                grid_type="tri", valid_edges=tri3,
            ))
    for counts, kept in _find_remove_puzzles("square", dm_plus_sq, 4, rng, cols=2, rows=2, allow_diag=True, max_results=2, count_key="both"):
        if len(levels) >= 46:
            break
        add(_make_match_level(
            len(levels) + 1, 5, "Diamond Master Cut", "remove",
            dm_plus_sq, kept,
            {"exact_stick_count": len(kept), "exact_removed": 4, "max_loose_sticks": 0, "no_additions": True, **counts},
            f"Master cut! Remove 4 sticks to leave {_goal_phrase(counts)} with 0 loose sticks!",
            cols=2, rows=2, allow_diag=True,
        ))
    # 3-move master diagonal & square rebuilds
    t5_tri_moves = [
        ([("u", 1, 0), ("d", 1, 0), ("u", 2, 0), ("d", 2, 0), ("u", 3, 0)], "Five-Peak Ridge"),
        ([("u", 1, 0), ("d", 1, 0), ("d", 0, 1), ("u", 1, 1), ("d", 1, 1)], "Diagonal Wing"),
    ]
    for tris, title in t5_tri_moves:
        if len(levels) >= 48:
            break
        sol = edges_for_tri_list(tris)
        free = sorted(set(tri_pad) - set(sol))
        if len(free) >= 3:
            rem3 = rng.sample(sol, 3)
            add3 = rng.sample(free, 3)
            init = sorted((set(sol) - set(rem3)) | set(add3))
            info = analyze_matchsticks({"grid_type": "tri", "initial_edges": sol, "goal": {}}, sol)
            add(_make_match_level(
                len(levels) + 1, 5, title, "move", init, sol,
                {"exact_stick_count": len(sol), "exact_total_triangles": info["total_triangles"], "max_loose_sticks": 0},
                f"Master repair! Move 3 sticks to build {info['total_triangles']} clean triangles!",
                grid_type="tri", valid_edges=tri_pad,
            ))

    for rem_k in (5, 6, 7):
        if len(levels) >= 50:
            break
        for counts, kept in _find_remove_puzzles("square", full_3x3, rem_k, rng, cols=3, rows=3, max_results=6, count_key="squares"):
            if len(levels) >= 50:
                break
            add(_make_match_level(
                len(levels) + 1, 5, f"Grand 3×3 ({rem_k}): {counts['exact_total_squares']} Sq", "remove",
                full_3x3, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks to leave {_goal_phrase(counts)} with 0 loose sticks!",
                cols=3, rows=3,
            ))

    # Safety fill with tri3 remove 6/7 if < 50
    for rem_k in (6, 7, 8):
        if len(levels) >= 50:
            break
        for counts, kept in _find_remove_puzzles("tri", tri3, rem_k, rng, max_results=10, count_key="triangles"):
            if len(levels) >= 50:
                break
            add(_make_match_level(
                len(levels) + 1, 5, f"Grand Tri ({rem_k}): {counts['exact_total_triangles']}", "remove",
                tri3, kept,
                {"exact_stick_count": len(kept), "exact_removed": rem_k, "max_loose_sticks": 0, "no_additions": True, **counts},
                f"Remove {rem_k} sticks to leave {_goal_phrase(counts)} with 0 loose sticks!",
                grid_type="tri", valid_edges=tri3,
            ))

    assert len(levels) == 50, f"Expected 50 matchstick levels, got {len(levels)}"
    return levels


# ---------------------------------------------------------------------------
# 2. MIRRORS / SYMMETRY (50 verified levels: s01..s50, v / h / v+h / d)
# ---------------------------------------------------------------------------
def _gen_sym_source(
    axes: list[str],
    cols: int,
    rows: int,
    count: int,
    rng: random.Random,
    connected: bool = True,
) -> list[list[int]]:
    if axes == ["d"]:
        pool = [(x, y) for y in range(rows) for x in range(cols) if y < x]
        if connected:
            chosen: set[tuple[int, int]] = set()
            near = [p for p in pool if p[0] - p[1] == 1]
            chosen.add(rng.choice(near))
            guard = 0
            while len(chosen) < count and guard < 200:
                guard += 1
                bx, by = rng.choice(list(chosen))
                dx, dy = rng.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])
                nx, ny = bx + dx, by + dy
                if 0 <= nx < cols and 0 <= ny < rows and ny < nx:
                    chosen.add((nx, ny))
            spine = [(k, k) for k in range(cols)]
            out = sorted(chosen | {rng.choice(spine)})
            return [[x, y] for x, y in out]
        picks = rng.sample(pool, min(count, len(pool)))
        return sorted([[x, y] for x, y in picks], key=lambda c: (c[1], c[0]))

    has_v = "v" in axes
    has_h = "h" in axes
    max_x = cols // 2 if has_v else cols
    max_y = rows // 2 if has_h else rows
    pool = [(x, y) for y in range(max_y) for x in range(max_x)]

    if connected:
        chosen = set()
        sx = max_x - 1 if has_v else rng.randint(1, max_x - 2)
        sy = max_y - 1 if has_h else rng.randint(1, max_y - 2)
        chosen.add((sx, sy))
        guard = 0
        while len(chosen) < count and guard < 200:
            guard += 1
            bx, by = rng.choice(list(chosen))
            dx, dy = rng.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])
            nx, ny = bx + dx, by + dy
            if 0 <= nx < max_x and 0 <= ny < max_y:
                chosen.add((nx, ny))
        return sorted([[x, y] for x, y in chosen], key=lambda c: (c[1], c[0]))

    picks = rng.sample(pool, min(count, len(pool)))
    return sorted([[x, y] for x, y in picks], key=lambda c: (c[1], c[0]))


def _make_sym_level(
    idx: int,
    difficulty: int,
    axes: list[str],
    cols: int,
    rows: int,
    source_cells: list[list[int]],
    bug_mode: bool,
    num_bugs: int,
    title: str,
    rng: random.Random,
) -> dict[str, Any]:
    targets = compute_mirror_targets(source_cells, axes, cols, rows)
    target_set = {(c[0], c[1]) for c in targets}
    missing: list[list[int]] = []
    extra: list[list[int]] = []

    if bug_mode:
        empty_pool = [
            [x, y]
            for y in range(rows)
            for x in range(cols)
            if not is_source_cell(x, y, axes, cols, rows) and (x, y) not in target_set
        ]
        n_miss = max(1, (num_bugs + 1) // 2)
        n_extra = max(0, num_bugs - n_miss)
        if axes == ["v", "h"]:
            br = [c for c in targets if c[0] >= cols // 2 and c[1] >= rows // 2]
            other = [c for c in targets if not (c[0] >= cols // 2 and c[1] >= rows // 2)]
            if br:
                missing.append(rng.choice(br))
            rest = [c for c in other if c not in missing]
            while len(missing) < n_miss and rest:
                pick = rng.choice(rest)
                missing.append(pick)
                rest.remove(pick)
        else:
            missing = rng.sample(targets, min(n_miss, len(targets)))
        if empty_pool and n_extra > 0:
            extra = rng.sample(empty_pool, min(n_extra, len(empty_pool)))
        miss_set = {(c[0], c[1]) for c in missing}
        init_user = sorted(
            [c for c in targets if (c[0], c[1]) not in miss_set] + extra,
            key=lambda c: (c[1], c[0]),
        )
    else:
        init_user = []

    mode_name = {
        ("v",): "vertical mirror",
        ("h",): "water mirror",
        ("v", "h"): "double-mirror kaleidoscope",
        ("d",): "diagonal mirror",
    }[tuple(axes)]

    if bug_mode:
        prompt = f"Clumsy Bot tried the {mode_name} and made {len(missing) + len(extra)} mistake{'s' if len(missing) + len(extra) != 1 else ''}! Spot and fix them all."
    else:
        prompt = f"Build the exact reflection across the {mode_name}!"

    why_map = {
        ("v",): "Left-right reflection and distance counting from a vertical axis.",
        ("h",): "Top-bottom reflection breaks left-right habits and builds mental flipping.",
        ("v", "h"): "Composition of two perpendicular reflections (bottom-right flips TWICE!).",
        ("d",): "Diagonal reflection — swapping (x, y) to (y, x) is pure coordinate geometry!",
    }

    return {
        "id": f"s{idx:02d}",
        "module": "symmetry",
        "family": "symmetry",
        "difficulty": difficulty,
        "axes": axes,
        "title": title,
        "short_title": str(idx),
        "cols": cols,
        "rows": rows,
        "source_cells": source_cells,
        "initial_user_cells": init_user,
        "goal": {"exact_mirror": True},
        "bot_role": "clumsy" if bug_mode else "calm",
        "prompt_text": prompt,
        "parent_why": why_map[tuple(axes)],
        "parent_questions": [
            "Which tile is closest to the mirror line?",
            "How can you check your reflection one row or corner at a time?",
        ],
        "parent_tip": "Holding a ruler or pencil right along the dashed mirror line makes it click immediately!",
        "solution": {"user_cells": targets},
    }


def build_symmetry(rng: random.Random) -> list[dict[str, Any]]:
    levels: list[dict[str, Any]] = []
    seen: set[tuple[Any, ...]] = set()

    def push(lvl: dict[str, Any]) -> bool:
        key = (
            tuple(lvl["axes"]),
            lvl["cols"],
            lvl["rows"],
            tuple((c[0], c[1]) for c in lvl["source_cells"]),
            lvl["bot_role"],
        )
        if key in seen:
            return False
        init_chk = analyze_symmetry(lvl, lvl["initial_user_cells"])
        sol_chk = analyze_symmetry(lvl, lvl["solution"]["user_cells"])
        if init_chk["solved"] or not sol_chk["solved"] or not sol_chk["targets"]:
            return False
        seen.add(key)
        levels.append(lvl)
        return True

    butterfly = [[2, 0], [1, 1], [2, 1], [0, 2], [1, 2], [1, 3], [2, 3], [2, 4], [1, 5]]
    rocket = [[2, 0], [1, 1], [2, 1], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3], [1, 4], [2, 4], [0, 5]]
    lake_boat = [[2, 0], [3, 0], [1, 1], [2, 1], [3, 1], [4, 1], [2, 2], [3, 2]]
    kaleido_star = [[2, 0], [1, 1], [2, 1], [0, 2], [2, 2]]
    snowflake = [[2, 0], [1, 1], [2, 1], [0, 2]]

    push(_make_sym_level(1, 1, ["v"], 6, 6, butterfly, True, 2, "Clumsy Bot's Butterfly", rng))
    t1_titles = [
        "Tiny Flag", "Fix the Duck", "Mirror Tower", "Twin Leaf", "Check the Heart",
        "Rocket Wing", "Pixel Tree", "Patch the Bird", "Arrow Twin",
    ]
    for i, t in enumerate(t1_titles):
        while len(levels) < i + 2:
            cols = 4 if i < 3 else 6
            rows = 4 if i < 3 else 6
            src = rocket if t == "Rocket Wing" else _gen_sym_source(["v"], cols, rows, rng.randint(3, 6), rng, True)
            bug = (i % 2 == 1)
            push(_make_sym_level(len(levels) + 1, 1, ["v"], cols, rows, src, bug, 1 if i < 4 else 2, t, rng))

    push(_make_sym_level(len(levels) + 1, 2, ["h"], 6, 6, lake_boat, False, 0, "Castle on the Lake", rng))
    t2_titles = [
        "Rippling Pond", "Lake Bug Hunt", "Cloud Reflection", "Floating Bridge", "Sunset Island",
        "Split Stars", "Floating Dots", "Fish in Water", "Twin Islands",
    ]
    for i, t in enumerate(t2_titles):
        while len(levels) < 11 + i + 1:
            axes = ["h"] if i < 6 else ["v"]
            cols = 4 if i == 0 else 6
            rows = 4 if i == 0 else 6
            connected = i < 6
            src = _gen_sym_source(axes, cols, rows, rng.randint(5, 8), rng, connected)
            bug = (i % 2 == 1)
            push(_make_sym_level(len(levels) + 1, 2, axes, cols, rows, src, bug, 2, t, rng))

    push(_make_sym_level(len(levels) + 1, 3, ["v", "h"], 6, 6, kaleido_star, True, 3, "Kaleidoscope Bug Hunt", rng))
    t3_titles = [
        "Mini Kaleidoscope", "Four-Way Gem", "Mirror Cross", "Check the Tile", "Diamond Bloom",
        "Snowflake Build", "Star Patch", "Petal Symmetry", "Crystal Grid",
    ]
    for i, t in enumerate(t3_titles):
        while len(levels) < 21 + i + 1:
            cols = 4 if i < 3 else 6
            rows = 4 if i < 3 else 6
            src = snowflake if t == "Snowflake Build" else _gen_sym_source(["v", "h"], cols, rows, rng.randint(2 if cols == 4 else 3, 3 if cols == 4 else 5), rng, True)
            bug = (i % 2 == 1)
            push(_make_sym_level(len(levels) + 1, 3, ["v", "h"], cols, rows, src, bug, 2 if cols == 4 else 3, t, rng))

    t4_titles = [
        "Diagonal Intro", "Corner Flip", "Fix the Diagonal", "Triangle Fold", "Slant Pattern",
        "Diagonal Bugs", "Floating Kaleido 1", "Corner Fold", "Diagonal Spark", "Floating Kaleido 2",
    ]
    for i, t in enumerate(t4_titles):
        while len(levels) < 30 + i + 1:
            is_diag = i not in (6, 9)
            axes = ["d"] if is_diag else ["v", "h"]
            cols = 4 if i < 2 else 6
            rows = cols
            src = _gen_sym_source(axes, cols, rows, rng.randint(2 if cols == 4 else 4, 3 if cols == 4 else 6), rng, is_diag)
            bug = (i in (2, 5, 7, 9))
            push(_make_sym_level(len(levels) + 1, 4, axes, cols, rows, src, bug, 3, t, rng))

    t5_titles = [
        "Grand Kaleidoscope", "Diagonal Master", "Star Quilt 8×8", "Royal Crest 8×8", "Diagonal Hunt",
        "Prism Tile 8×8", "Mirror Maze 8×8", "Snow Burst 8×8", "Origami Fold", "Champion Quilt 8×8",
    ]
    for i, t in enumerate(t5_titles):
        while len(levels) < 40 + i + 1:
            is_diag = i in (1, 4, 8)
            axes = ["d"] if is_diag else ["v", "h"]
            size = 8 if "8×8" in t else 6
            cnt = rng.randint(5, 7) if size == 6 else rng.randint(6, 9)
            src = _gen_sym_source(axes, size, size, cnt, rng, i % 3 != 0)
            bug = (i % 2 == 0)
            push(_make_sym_level(len(levels) + 1, 5, axes, size, size, src, bug, 4, t, rng))

    assert len(levels) == 50, f"Expected 50 symmetry levels, got {len(levels)}"
    return levels


# ---------------------------------------------------------------------------
# 3. SCALES (50 verified levels: b01..b50, zero numbers/formulas!)
# ---------------------------------------------------------------------------
def _count_order_solutions(shapes: list[str], comparisons: list[dict[str, Any]]) -> list[list[str]]:
    import itertools

    matches: list[list[str]] = []
    for perm in itertools.permutations(shapes):
        pos = {s: i for i, s in enumerate(perm)}
        ok = True
        for comp in comparisons:
            lw = pos[comp["left"][0]]
            rw = pos[comp["right"][0]]
            if comp["tilt"] == "left" and not (lw > rw):
                ok = False
                break
            if comp["tilt"] == "right" and not (rw > lw):
                ok = False
                break
        if ok:
            matches.append(list(perm))
    return matches


def _make_order_level(
    idx: int,
    difficulty: int,
    title: str,
    shapes: list[str],
    weights: dict[str, int],
    comparisons: list[dict[str, Any]],
    parent_why: str,
    parent_tip: str,
) -> dict[str, Any]:
    sols = _count_order_solutions(shapes, comparisons)
    assert len(sols) == 1, f"{title}: expected unique order, got {sols}"
    return {
        "id": f"b{idx:02d}",
        "module": "scales",
        "family": "scales",
        "kind": "order",
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "weights": weights,
        "clues": [],
        "shapes": shapes,
        "comparisons": comparisons,
        "goal": {"order_light_to_heavy": True},
        "bot_role": "calm",
        "prompt_text": "Look at the tilted scales! Line the shapes up from lightest to heaviest.",
        "parent_why": parent_why,
        "parent_questions": [
            "Which shape sank down? That side is heavier!",
            "If A is heavier than B, and B is heavier than C, who is the heaviest of all?",
        ],
        "parent_tip": parent_tip,
        "solution": {"order": sols[0]},
    }


def _make_locked_weigh_level(
    idx: int,
    difficulty: int,
    title: str,
    weights: dict[str, int],
    clues: list[dict[str, list[str]]],
    left_pan: list[str],
    right_locked: list[str],
    parent_why: str,
    parent_tip: str,
) -> dict[str, Any]:
    lw = sum(weights[s] for s in left_pan)
    rw = sum(weights[s] for s in right_locked)
    needed = lw - rw
    ghosts = ["circle"] * needed

    if len(clues) == 1:
        prompt = "The beam is locked! Count in your head, place circles, then press Weigh!"
    else:
        prompt = "Read the clues from top to bottom! Place your circles, then press Weigh!"

    return {
        "id": f"b{idx:02d}",
        "module": "scales",
        "family": "scales",
        "kind": "locked_weigh",
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "weights": weights,
        "clues": clues,
        "left_pan": left_pan,
        "right_locked": right_locked,
        "initial_right_pan": [],
        "palette": ["circle"],
        "goal": {"balanced": True, "non_empty_right": True},
        "bot_role": "calm",
        "prompt_text": prompt,
        "parent_why": parent_why,
        "parent_questions": [
            "Before pressing Weigh, tell me out loud why you picked that exact number!",
            "If the right side sinks too low, did we put too many circles or too few?",
        ],
        "parent_tip": parent_tip,
        "solution": {"right_pan": ghosts},
    }


def _make_broken_scale_level(
    idx: int,
    difficulty: int,
    title: str,
    weights: dict[str, int],
    clues: list[dict[str, list[str]]],
    candidates: list[dict[str, Any]],
    parent_why: str,
    parent_tip: str,
) -> dict[str, Any]:
    false_indices = []
    for i, c in enumerate(candidates):
        lw = sum(weights[s] for s in c["left"])
        rw = sum(weights[s] for s in c["right"])
        true_tilt = "balanced" if lw == rw else ("left" if lw > rw else "right")
        if c["tilt"] != true_tilt:
            false_indices.append(i)
    assert len(false_indices) == 1, f"{title}: expected exactly 1 false scale, got {false_indices}"

    return {
        "id": f"b{idx:02d}",
        "module": "scales",
        "family": "scales",
        "kind": "broken_scale",
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "weights": weights,
        "clues": clues,
        "candidates": candidates,
        "goal": {"find_lying_scale": True},
        "bot_role": "calm",
        "prompt_text": "Two scales below tell the truth, and ONE is broken! Tap the lying scale.",
        "parent_why": parent_why,
        "parent_questions": [
            "Use the green check-mark rules on top: how many circles is each side worth?",
            "Why can't this tilt be true at the same time as the clues?",
        ],
        "parent_tip": parent_tip,
        "solution": {"broken_index": false_indices[0]},
    }


def _make_exact_slots_level(
    idx: int,
    difficulty: int,
    title: str,
    weights: dict[str, int],
    clues: list[dict[str, list[str]]],
    left_pan: list[str],
    slot_limit: int,
    solution_right: list[str],
    parent_why: str,
    parent_tip: str,
) -> dict[str, Any]:
    assert len(solution_right) == slot_limit, f"{title}: slot_limit mismatch"
    assert sum(weights[s] for s in left_pan) == sum(weights[s] for s in solution_right), f"{title}: not balanced"
    assert sorted(solution_right) != sorted(left_pan), f"{title}: same as left pan"

    return {
        "id": f"b{idx:02d}",
        "module": "scales",
        "family": "scales",
        "kind": "exact_slots",
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "weights": weights,
        "clues": clues,
        "left_pan": left_pan,
        "right_locked": [],
        "initial_right_pan": [],
        "slot_limit": slot_limit,
        "forbid_same_as_left": True,
        "palette": ["circle", "triangle", "square", "star"],
        "goal": {"balanced": True, "exact_slots": slot_limit, "forbid_same_as_left": True},
        "bot_role": "calm",
        "prompt_text": f"Fill all {slot_limit} slots with a DIFFERENT mix that weighs the same as the left pan!",
        "parent_why": parent_why,
        "parent_questions": [
            "How many circles is the left pan worth? Now split that number into exactly the right number of shapes!",
            "Can you swap one big shape for two smaller ones?",
        ],
        "parent_tip": parent_tip,
        "solution": {"right_pan": solution_right},
    }


def _make_transform_level(
    idx: int,
    difficulty: int,
    title: str,
    weights: dict[str, int],
    rules: dict[str, list[str]],
    gift_weight: int,
    left_pan: list[str],
    right_pan: list[str],
    parent_why: str,
    parent_tip: str,
) -> dict[str, Any]:
    clues = [{"left": [sh], "right": repl} for sh, repl in rules.items()]
    lvl = {
        "id": f"b{idx:02d}",
        "module": "scales",
        "family": "scales",
        "kind": "transform",
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "weights": weights,
        "rules": rules,
        "clues": clues,
        "gift_weight": gift_weight,
        "left_pan": left_pan,
        "right_pan": right_pan,
        "goal": {"isolate_gift": True},
        "bot_role": "calm",
        "prompt_text": "Leave the Gift Box all alone with only circles on the right! Tap a shape to Swap or Cancel.",
        "parent_why": parent_why,
        "parent_questions": [
            "Are any shapes exact twins on both sides? Canceling twins keeps the scale balanced!",
            "If we unpack one big shape into smaller ones, does the weight stay equal?",
        ],
        "parent_tip": parent_tip,
        "solution": {
            "gift_weight": gift_weight,
            "left_pan": ["gift"],
            "right_pan": ["circle"] * gift_weight,
        },
    }
    ok, msg = _verify_transform_solvable(lvl)
    assert ok, f"{title}: transform not solvable: {msg}"
    return lvl


def _make_find_heavy_level(
    idx: int,
    difficulty: int,
    title: str,
    ball_count: int,
    max_weighings: int,
    default_heavy_index: int,
    parent_why: str,
    parent_tip: str,
) -> dict[str, Any]:
    assert 3 ** max_weighings >= ball_count, f"{title}: insufficient weighings"
    assert 0 <= default_heavy_index < ball_count
    return {
        "id": f"b{idx:02d}",
        "module": "scales",
        "family": "scales",
        "kind": "find_heavy",
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "weights": {},
        "clues": [],
        "ball_count": ball_count,
        "max_weighings": max_weighings,
        "default_heavy_index": default_heavy_index,
        "goal": {"find_heavy_ball": True},
        "bot_role": "calm",
        "prompt_text": f"One of the {ball_count} balls is heavier! Find it in at most {max_weighings} weighing{'s' if max_weighings > 1 else ''}.",
        "parent_why": parent_why,
        "parent_questions": [
            "What do we learn even if the two pans balance perfectly?",
            "Before pressing Weigh, split the balls into groups — which group stays off the scale?",
        ],
        "parent_tip": parent_tip,
        "solution": {"default_heavy_index": default_heavy_index},
    }


def build_scales(rng: random.Random) -> list[dict[str, Any]]:
    levels: list[dict[str, Any]] = []

    # ------------------------------------------------------------------
    # Tier 1 (b01–b10, ★): order — sort 3–4 shapes lightest to heaviest
    # ------------------------------------------------------------------
    def mk_comp(w: dict[str, int], a: str, b: str) -> dict[str, Any]:
        assert w[a] != w[b]
        return {"left": [a], "right": [b], "tilt": "left" if w[a] > w[b] else "right"}

    order_specs = [
        ("Who Is Heaviest?", ["circle", "triangle", "square"], {"circle": 1, "triangle": 2, "square": 3},
         [("triangle", "circle"), ("square", "triangle")]),
        ("Flip the Order", ["circle", "triangle", "square"], {"circle": 1, "triangle": 2, "square": 3},
         [("circle", "triangle"), ("triangle", "square")]),
        ("Square in Charge", ["circle", "triangle", "square"], {"circle": 2, "triangle": 3, "square": 1},
         [("circle", "square"), ("triangle", "circle")]),
        ("Triangle on Top", ["circle", "triangle", "square"], {"circle": 2, "triangle": 3, "square": 1},
         [("square", "circle"), ("circle", "triangle")]),
        ("Light Triangle", ["circle", "triangle", "square"], {"circle": 3, "triangle": 1, "square": 2},
         [("square", "triangle"), ("circle", "square")]),
        ("Four-Shape Lineup", ["circle", "triangle", "square", "star"],
         {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [("triangle", "circle"), ("square", "triangle"), ("star", "square")]),
        ("Scrambled Clues", ["circle", "triangle", "square", "star"],
         {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [("square", "triangle"), ("circle", "triangle"), ("square", "star")]),
        ("Heavy Circle!", ["circle", "triangle", "square", "star"],
         {"circle": 4, "triangle": 1, "square": 3, "star": 2},
         [("star", "triangle"), ("square", "star"), ("circle", "square")]),
        ("Secret Ranking", ["circle", "triangle", "square", "star"],
         {"circle": 3, "triangle": 4, "square": 1, "star": 2},
         [("circle", "star"), ("square", "star"), ("triangle", "circle")]),
        ("Champion Lineup", ["circle", "triangle", "square", "star"],
         {"circle": 2, "triangle": 1, "square": 4, "star": 3},
         [("star", "circle"), ("triangle", "circle"), ("square", "star")]),
    ]
    for title, shapes, w, pairs in order_specs:
        comps = [mk_comp(w, a, b) for a, b in pairs]
        order_str = " < ".join(sorted(shapes, key=lambda s: w[s]))
        levels.append(_make_order_level(
            len(levels) + 1, 1, title, shapes, w, comps,
            "Transitive reasoning (A > B and B > C ⇒ A > C) — pure logic with zero numbers or guessing.",
            f"Lightest to heaviest: {order_str}.",
        ))

    # ------------------------------------------------------------------
    # Tier 2 (b11–b20, ★★): locked_weigh — predict first, then Weigh!
    # ------------------------------------------------------------------
    lw_specs = [
        # 4× 1-clue
        ("Lock & Balance I", {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [{"left": ["triangle"], "right": ["circle", "circle"]}], ["triangle"], []),
        ("Two Triangles", {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [{"left": ["triangle"], "right": ["circle", "circle"]}], ["triangle", "triangle"], []),
        ("Big Triangle", {"circle": 1, "triangle": 3, "square": 4, "star": 5},
         [{"left": ["triangle"], "right": ["circle", "circle", "circle"]}], ["triangle", "circle"], []),
        ("Heavy Pair", {"circle": 1, "triangle": 3, "square": 4, "star": 5},
         [{"left": ["triangle"], "right": ["circle", "circle", "circle"]}], ["triangle", "triangle"], []),
        # 6× 2-clue
        ("Square Riddle", {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}], ["square"], []),
        ("Heavy Square", {"circle": 1, "triangle": 2, "square": 4, "star": 5},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle", "circle"]}], ["square"], []),
        ("Square + Dot", {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}], ["square", "circle"], []),
        ("Tall Square", {"circle": 1, "triangle": 3, "square": 4, "star": 5},
         [{"left": ["triangle"], "right": ["circle", "circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}], ["square", "circle"], []),
        ("Square + Triangle", {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}], ["square", "triangle"], []),
        ("Two Squares", {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}], ["square", "square"], []),
    ]
    for title, w, clues, left_pan, locked in lw_specs:
        ans = sum(w[s] for s in left_pan) - sum(w[s] for s in locked)
        assert 2 <= ans <= 8, f"{title}: needed={ans} out of 2..8"
        levels.append(_make_locked_weigh_level(
            len(levels) + 1, 2, title, w, clues, left_pan, locked,
            "Mental substitution before feedback — locking the beam stops mindless +1 clicking.",
            f"Swap shapes mentally using the clues on top, then check once! Answer: {ans} circles.",
        ))

    # ------------------------------------------------------------------
    # Tier 3A (b21–b25, ★★★): broken_scale — spot the 1 lying scale
    # ------------------------------------------------------------------
    bs_specs = [
        ("Spot the Fibber", {"circle": 1, "triangle": 2, "square": 3, "star": 4},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}],
         [
             {"left": ["square"], "right": ["circle", "circle", "circle"], "tilt": "balanced"},
             {"left": ["triangle", "circle"], "right": ["square"], "tilt": "left"},  # FALSE (3 vs 3)
             {"left": ["square"], "right": ["triangle"], "tilt": "left"},
         ]),
        ("Heavy Lie", {"circle": 1, "triangle": 2, "square": 4, "star": 5},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "triangle"]}],
         [
             {"left": ["square"], "right": ["triangle", "circle"], "tilt": "left"},
             {"left": ["triangle", "circle"], "right": ["square"], "tilt": "right"},
             {"left": ["square"], "right": ["circle", "circle", "circle"], "tilt": "balanced"},  # FALSE (4 vs 3)
         ]),
        ("Sneaky Twin", {"circle": 1, "triangle": 3, "square": 4, "star": 6},
         [{"left": ["triangle"], "right": ["circle", "circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}],
         [
             {"left": ["triangle", "triangle"], "right": ["square", "circle"], "tilt": "right"},  # FALSE (6 vs 5)
             {"left": ["square"], "right": ["triangle"], "tilt": "left"},
             {"left": ["triangle", "circle"], "right": ["square"], "tilt": "balanced"},
         ]),
        ("Tricky Star", {"circle": 1, "triangle": 2, "square": 3, "star": 5},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["star"], "right": ["triangle", "circle", "circle", "circle"]}],
         [
             {"left": ["star"], "right": ["triangle", "triangle"], "tilt": "left"},
             {"left": ["triangle", "triangle"], "right": ["star"], "tilt": "right"},
             {"left": ["star"], "right": ["triangle", "triangle", "circle"], "tilt": "left"},  # FALSE (5 vs 5)
         ]),
        ("Detective Master", {"circle": 1, "triangle": 2, "square": 3, "star": 5},
         [{"left": ["triangle"], "right": ["circle", "circle"]},
          {"left": ["square"], "right": ["triangle", "circle"]}],
         [
             {"left": ["square", "circle"], "right": ["triangle", "triangle"], "tilt": "balanced"},
             {"left": ["square", "triangle"], "right": ["circle", "circle", "circle", "circle"], "tilt": "right"},  # FALSE (5 vs 4)
             {"left": ["triangle", "triangle"], "right": ["square"], "tilt": "left"},
         ]),
    ]
    for title, w, clues, cands in bs_specs:
        levels.append(_make_broken_scale_level(
            len(levels) + 1, 3, title, w, clues, cands,
            "Consistency checking and error detection — spotting a contradiction against known truths.",
            "Evaluate both pans of each candidate scale using the top clues; exactly one tilt disagrees.",
        ))

    # ------------------------------------------------------------------
    # Tier 3B (b26–b30, ★★★): exact_slots — balance in K slots, different mix
    # ------------------------------------------------------------------
    es_w = {"circle": 1, "triangle": 2, "square": 3, "star": 4}
    es_clues_base = [
        {"left": ["triangle"], "right": ["circle", "circle"]},
        {"left": ["square"], "right": ["triangle", "circle"]},
    ]
    es_clues_star = es_clues_base + [{"left": ["star"], "right": ["square", "circle"]}]
    es_specs = [
        ("Split the Star", es_w, es_clues_star, ["star"], 2, ["triangle", "triangle"]),
        ("Different Four", es_w, es_clues_star, ["square", "circle"], 2, ["triangle", "triangle"]),
        ("Split the Five", es_w, es_clues_star, ["star", "circle"], 2, ["square", "triangle"]),
        ("Three-Slot Five", es_w, es_clues_star, ["star", "circle"], 3, ["triangle", "triangle", "circle"]),
        ("Three-Slot Seven", es_w, es_clues_star, ["star", "square"], 3, ["square", "triangle", "triangle"]),
    ]
    for title, w, clues, left_pan, slot_limit, sol_r in es_specs:
        levels.append(_make_exact_slots_level(
            len(levels) + 1, 3, title, w, clues, left_pan, slot_limit, sol_r,
            "Composing numbers under constraints (partitioning a target sum into exactly K non-identical pieces).",
            f"Left pan weighs {sum(w[s] for s in left_pan)}. One valid {slot_limit}-shape mix: {', '.join(sol_r)}.",
        ))

    # ------------------------------------------------------------------
    # Tier 4 (b31–b40, ★★★★): transform — DragonBox algebraic isolation
    # ------------------------------------------------------------------
    tr_w = {"circle": 1, "triangle": 2, "square": 3, "star": 4}
    tr_rules_tri = {"triangle": ["circle", "circle"]}
    tr_rules_sq = {"triangle": ["circle", "circle"], "square": ["triangle", "circle"]}
    tr_rules_all = {
        "triangle": ["circle", "circle"],
        "square": ["triangle", "circle"],
        "star": ["square", "circle"],
    }
    tr_specs = [
        # b31–b32: pure unpack
        ("Open the Triangle", tr_w, tr_rules_tri, 2, ["gift"], ["triangle"]),
        ("Unpack the Square", tr_w, tr_rules_sq, 3, ["gift"], ["square"]),
        # b33–b36: cancel + unpack
        ("Drop the Twin Dot", tr_w, tr_rules_tri, 2, ["gift", "circle"], ["triangle", "circle"]),
        ("Twin Triangle Cancel", tr_w, tr_rules_sq, 3, ["gift", "triangle"], ["square", "triangle"]),
        ("Two-Step Clear", tr_w, tr_rules_sq, 4, ["gift", "circle", "circle"], ["square", "triangle", "circle"]),
        ("Cancel & Unpack", tr_w, tr_rules_all, 4, ["gift", "square"], ["star", "square"]),
        # b37–b40: unpack before cancel!
        ("Break Before Cancel", tr_w, tr_rules_tri, 3, ["gift", "circle"], ["triangle", "triangle"]),
        ("Crack the Square", tr_w, tr_rules_sq, 4, ["gift", "triangle"], ["square", "square"]),
        ("Star Trade Puzzle", tr_w, tr_rules_all, 5, ["gift", "circle", "circle"], ["star", "square"]),
        ("Master Gift Box", tr_w, tr_rules_all, 6, ["gift", "triangle", "circle"], ["star", "square", "triangle"]),
    ]
    for title, w, rules, gw, left_pan, right_pan in tr_specs:
        # Double-check balance
        lw = sum(gw if s == "gift" else w[s] for s in left_pan)
        rw = sum(w[s] for s in right_pan)
        assert lw == rw, f"{title}: transform unbalanced {lw} vs {rw}"
        levels.append(_make_transform_level(
            len(levels) + 1, 4, title, w, rules, gw, left_pan, right_pan,
            "Real algebra without x: swapping equivalents and canceling twins from both pans isolates the Gift Box.",
            f"The Gift Box weighs {gw} circles. Cancel matching twins first, or unpack a bigger shape to reveal twins!",
        ))

    # ------------------------------------------------------------------
    # Tier 5 (b41–b50, ★★★★★): find_heavy — decision trees & information theory
    # ------------------------------------------------------------------
    fh_specs = [
        ("Three Balls I", 3, 1, 0),
        ("Three Balls II", 3, 1, 2),
        ("Three Balls III", 3, 1, 1),
        ("Four Balls I", 4, 2, 3),
        ("Four Balls II", 4, 2, 0),
        ("Six Balls I", 6, 2, 4),
        ("Six Balls II", 6, 2, 1),
        ("Six Balls III", 6, 2, 5),
        ("Nine Balls I", 9, 2, 6),
        ("Nine Balls II", 9, 2, 2),
    ]
    for title, count, max_w, heavy in fh_specs:
        if count == 3:
            tip = "Put 1 ball on each side and keep 1 off! Balance means the leftover ball is heavy."
        elif count == 4:
            tip = "Weigh 2 vs 2 first! Then weigh the 2 balls from the heavier side against each other."
        elif count == 6:
            tip = "Weigh 3 vs 3 first! Then weigh 1 vs 1 from the heavy group (leaving 1 off)."
        else:
            tip = "The famous 3-group trick: weigh 3 vs 3 first, leaving 3 off! That always finds the heavy group of 3."
        levels.append(_make_find_heavy_level(
            len(levels) + 1, 5, title, count, max_w, heavy,
            "Information theory and binary/ternary splitting — every weighing must shrink the possibilities even if it balances!",
            tip,
        ))

    assert len(levels) == 50, f"Expected 50 scale levels, got {len(levels)}"
    return levels


# ---------------------------------------------------------------------------
# 4. LIGHTBOT / ROBOT (50 verified levels: bot01..bot50, BFS-proven!)
# ---------------------------------------------------------------------------
CMD_ICON = {"F": "⬆️", "L": "↩️", "R": "↪️", "LIT": "💡"}


def _fmt_cmds(cmds: list[str]) -> str:
    return " ".join(CMD_ICON[c] for c in cmds)


def _make_robot_level(
    idx: int,
    difficulty: int,
    title: str,
    cols: int,
    rows: int,
    start: dict[str, int],
    rocks: list[list[int]],
    stars: list[list[int]],
    initial_program: list[str],
    sol_cmds: list[str],
    bot_role: str,
    prompt_text: str,
    hi_indices: list[int] | None = None,
    parent_why: str = "",
) -> dict[str, Any]:
    max_cmds = max(len(sol_cmds) + 4, len(initial_program) + 2, 8)
    return {
        "id": f"bot{idx:02d}",
        "module": "robot",
        "family": "robot",
        "difficulty": difficulty,
        "title": title,
        "short_title": str(idx),
        "cols": cols,
        "rows": rows,
        "start": start,
        "rocks": rocks,
        "stars": stars,
        "initial_program": initial_program,
        "max_cmds": max_cmds,
        "bot_role": bot_role,
        "prompt_text": prompt_text,
        "parent_why": parent_why or "Planning ahead, mental simulation, and debugging exact instructions.",
        "parent_questions": [
            "Stand up facing the same way as the robot — which way is YOUR left?",
            "Try running halfway first to see where the robot lands!",
        ],
        "parent_tip": "Tapping a block in the program lets you replace it in-place or remove it with ×.",
        "solution": {"program": sol_cmds},
    }


def _mutate_program_for_bug(sol: list[str], num_bugs: int, rng: random.Random) -> tuple[list[str], list[int]]:
    prog = list(sol)
    hi: list[int] = []
    turn_idxs = [i for i, c in enumerate(prog) if c in ("L", "R")]
    if num_bugs == 1:
        if prog[-1] == "LIT" and rng.random() < 0.45:
            hi = [len(prog) - 1]
            return prog[:-1], hi
        if turn_idxs:
            ti = rng.choice(turn_idxs)
            prog[ti] = "R" if prog[ti] == "L" else "L"
            return prog, [ti]
        return prog[:-1], [len(prog) - 1]

    if len(turn_idxs) >= 2 and rng.random() < 0.5:
        chosen = sorted(rng.sample(turn_idxs, 2))
        for ti in chosen:
            prog[ti] = "R" if prog[ti] == "L" else "L"
        return prog, chosen
    if turn_idxs and prog[-1] == "LIT":
        ti = rng.choice(turn_idxs)
        prog[ti] = "R" if prog[ti] == "L" else "L"
        return prog[:-1], [ti]
    return prog[:-1], [len(prog) - 1]


def build_robot(rng: random.Random) -> list[dict[str, Any]]:
    levels: list[dict[str, Any]] = []
    seen_layouts: set[tuple[Any, ...]] = set()

    def try_add(
        difficulty: int,
        title: str,
        cols: int,
        rows: int,
        start: dict[str, int],
        rocks: list[list[int]],
        stars: list[list[int]],
        debug_bugs: int,
        custom_init: list[str] | None = None,
        custom_hi: list[int] | None = None,
        custom_prompt: str | None = None,
    ) -> bool:
        layout_key = (
            cols, rows,
            start["x"], start["y"], start["dir"],
            tuple(sorted((c[0], c[1]) for c in rocks)),
            tuple(sorted((c[0], c[1]) for c in stars)),
        )
        if layout_key in seen_layouts:
            return False
        sol = bfs_robot_solution(cols, rows, start, rocks, stars, max_depth=22)
        if sol is None or len(sol) < 3:
            return False
        if custom_init is not None:
            init_prog = custom_init
            hi = custom_hi or []
            bot_role = "clumsy"
        elif debug_bugs > 0:
            init_prog, hi = _mutate_program_for_bug(sol, debug_bugs, rng)
            bot_role = "clumsy"
        else:
            init_prog, hi = [], []
            bot_role = "calm"

        lvl = _make_robot_level(
            len(levels) + 1, difficulty, title, cols, rows, start, rocks, stars, init_prog, sol, bot_role,
            custom_prompt or (
                "Press Run and catch Clumsy Bot's mistake! Fix the program so every star lights up."
                if bot_role == "clumsy"
                else "Build a program to light up every star without bonking any rock!"
            ),
            hi_indices=hi,
        )
        if not simulate_robot(lvl, sol)["solved"] or simulate_robot(lvl, sol)["bonks"] > 0:
            return False
        if bot_role == "clumsy" and simulate_robot(lvl, init_prog)["solved"]:
            return False
        seen_layouts.add(layout_key)
        levels.append(lvl)
        return True

    def gen_tier(
        tier: int,
        target_len: int,
        cols: int,
        rows: int,
        n_stars: int,
        n_rocks: int,
        min_cmds: int,
        max_cmds: int,
        bug_every: int,
        debug_bugs: int,
        title_prefix: str,
    ) -> None:
        attempts = 0
        while len(levels) < target_len and attempts < 800:
            attempts += 1
            start = {"x": rng.randint(0, cols - 1), "y": rng.randint(0, rows - 1), "dir": rng.randint(0, 3)}
            all_cells = [
                [x, y]
                for y in range(rows)
                for x in range(cols)
                if not (x == start["x"] and y == start["y"])
            ]
            if len(all_cells) < n_stars + n_rocks:
                continue
            picked = rng.sample(all_cells, n_stars + n_rocks)
            stars = sorted(picked[:n_stars], key=lambda c: (c[1], c[0]))
            rocks = sorted(picked[n_stars:], key=lambda c: (c[1], c[0]))
            sol = bfs_robot_solution(cols, rows, start, rocks, stars, max_depth=max_cmds)
            if sol is None or not (min_cmds <= len(sol) <= max_cmds):
                continue
            use_bug = (bug_every > 0 and (len(levels) + 1) % bug_every == 0)
            num_in_tier = len(levels) - (target_len - 10) + 1
            try_add(
                tier,
                f"{title_prefix} {num_in_tier}",
                cols, rows, start, rocks, stars,
                debug_bugs if use_bug else 0,
            )

    try_add(1, "First Star", 4, 4, {"x": 0, "y": 2, "dir": 1}, [], [[2, 2]], 0,
            custom_prompt="Guide the robot forward and light up the star with the bulb!")
    try_add(1, "Forgot the Light!", 4, 4, {"x": 0, "y": 3, "dir": 0}, [[1, 2]], [[0, 1], [2, 1]], 1,
            custom_init=["F", "F", "LIT", "R", "F", "F"], custom_hi=[6],
            custom_prompt="Press Run: the robot stops on the second star… but forgets to light it!")
    gen_tier(1, 10, 4, 4, n_stars=1, n_rocks=0, min_cmds=3, max_cmds=6, bug_every=3, debug_bugs=1, title_prefix="Warmup")

    try_add(2, "Wrong Turn Bug!", 4, 4, {"x": 0, "y": 2, "dir": 1}, [[1, 0]], [[2, 0]], 1,
            custom_init=["F", "F", "R", "F", "F", "LIT"], custom_hi=[2],
            custom_prompt="Clumsy Bot bonked the wall! Fix ONE bad turn command.")
    try_add(2, "Corner Around Rock", 4, 4, {"x": 0, "y": 2, "dir": 1}, [[1, 2]], [[2, 1]], 0)
    gen_tier(2, 20, 4, 4, n_stars=2, n_rocks=2, min_cmds=6, max_cmds=10, bug_every=3, debug_bugs=1, title_prefix="Turn & Rock")

    try_add(3, "Around the Center Rock", 5, 5, {"x": 0, "y": 2, "dir": 1}, [[2, 2]], [[2, 0], [4, 2]], 0)
    gen_tier(3, 30, 5, 5, n_stars=2, n_rocks=3, min_cmds=8, max_cmds=13, bug_every=3, debug_bugs=1, title_prefix="Twin Stars")

    try_add(4, "Three-Star Rhythm", 5, 5, {"x": 0, "y": 4, "dir": 0}, [[0, 1], [1, 1], [3, 2]], [[0, 2], [2, 2], [2, 0]], 0,
            custom_prompt="Light all 3 stars through the rocks! Can you spot a repeating pattern?")
    gen_tier(4, 40, 5, 5, n_stars=3, n_rocks=3, min_cmds=10, max_cmds=15, bug_every=3, debug_bugs=2, title_prefix="Triple Star")

    gen_tier(5, 50, 6, 6, n_stars=3, n_rocks=5, min_cmds=12, max_cmds=19, bug_every=4, debug_bugs=2, title_prefix="Maze Master")

    assert len(levels) == 50, f"Expected 50 robot levels, got {len(levels)}"
    return levels


# ---------------------------------------------------------------------------
# 5. SUDOKU (50 unique-solution levels: su01..su50, pictures -> letters -> numbers)
# ---------------------------------------------------------------------------
def _base_sudoku(size: int) -> list[list[int]]:
    if size == 4:
        return [
            [0, 1, 2, 3],
            [2, 3, 0, 1],
            [1, 0, 3, 2],
            [3, 2, 1, 0],
        ]
    if size == 6:
        return [
            [0, 1, 2, 3, 4, 5],
            [3, 4, 5, 0, 1, 2],
            [1, 2, 0, 4, 5, 3],
            [4, 5, 3, 1, 2, 0],
            [2, 0, 1, 5, 3, 4],
            [5, 3, 4, 2, 0, 1],
        ]
    return [[(r * 3 + r // 3 + c) % 9 for c in range(9)] for r in range(9)]


def _permute_sudoku(size: int, box_r: int, box_c: int, rng: random.Random) -> list[list[int]]:
    g = [row[:] for row in _base_sudoku(size)]
    # Shuffle rows within bands and band order
    bands = [list(range(b, b + box_r)) for b in range(0, size, box_r)]
    for b in bands:
        rng.shuffle(b)
    rng.shuffle(bands)
    row_order = [r for b in bands for r in b]
    g = [g[r] for r in row_order]

    # Shuffle cols within stacks and stack order
    stacks = [list(range(s, s + box_c)) for s in range(0, size, box_c)]
    for s in stacks:
        rng.shuffle(s)
    rng.shuffle(stacks)
    col_order = [c for s in stacks for c in s]
    g = [[row[c] for c in col_order] for row in g]

    # Shuffle symbol labels
    sym_perm = list(range(size))
    rng.shuffle(sym_perm)
    return [[sym_perm[v] for v in row] for row in g]


def analyze_sudoku(level: dict[str, Any], grid: list[list[int]]) -> dict[str, Any]:
    size = level["size"]
    box_r = level["box_r"]
    box_c = level["box_c"]
    conflicts: set[tuple[int, int]] = set()
    filled = 0

    for r in range(size):
        for c in range(size):
            val = grid[r][c]
            if val < 0:
                continue
            filled += 1
            for k in range(size):
                if k != c and grid[r][k] == val:
                    conflicts.add((r, c))
                    conflicts.add((r, k))
                if k != r and grid[k][c] == val:
                    conflicts.add((r, c))
                    conflicts.add((k, c))
            br = (r // box_r) * box_r
            bc = (c // box_c) * box_c
            for rr in range(br, br + box_r):
                for cc in range(bc, bc + box_c):
                    if (rr != r or cc != c) and grid[rr][cc] == val:
                        conflicts.add((r, c))
                        conflicts.add((rr, cc))

    total = size * size
    empty_count = total - filled
    return {
        "solved": empty_count == 0 and len(conflicts) == 0,
        "filled": filled,
        "total": total,
        "empty_count": empty_count,
        "conflicts": sorted(f"{r},{c}" for r, c in conflicts),
    }


def count_sudoku_solutions(
    grid: list[list[int]], size: int, box_r: int, box_c: int, limit: int = 2
) -> int:
    """MRV backtracking solver proving strict uniqueness (returns <= limit)."""
    board = [row[:] for row in grid]
    full_mask = (1 << size) - 1
    row_m = [0] * size
    col_m = [0] * size
    box_m = [0] * size
    boxes_per_row = size // box_c

    for r in range(size):
        for c in range(size):
            v = board[r][c]
            if v >= 0:
                bit = 1 << v
                b = (r // box_r) * boxes_per_row + (c // box_c)
                if (row_m[r] & bit) or (col_m[c] & bit) or (box_m[b] & bit):
                    return 0
                row_m[r] |= bit
                col_m[c] |= bit
                box_m[b] |= bit

    found = 0

    def solve() -> None:
        nonlocal found
        if found >= limit:
            return
        best_r = -1
        best_c = -1
        best_b = -1
        best_avail = 0
        best_cnt = size + 1

        for r in range(size):
            for c in range(size):
                if board[r][c] >= 0:
                    continue
                b = (r // box_r) * boxes_per_row + (c // box_c)
                avail = full_mask & ~(row_m[r] | col_m[c] | box_m[b])
                cnt = avail.bit_count()
                if cnt == 0:
                    return
                if cnt < best_cnt:
                    best_cnt = cnt
                    best_r, best_c, best_b, best_avail = r, c, b, avail
                    if cnt == 1:
                        break
            if best_cnt == 1:
                break

        if best_r < 0:
            found += 1
            return

        avail = best_avail
        while avail and found < limit:
            bit = avail & -avail
            avail ^= bit
            val = bit.bit_length() - 1
            board[best_r][best_c] = val
            row_m[best_r] |= bit
            col_m[best_c] |= bit
            box_m[best_b] |= bit
            solve()
            board[best_r][best_c] = -1
            row_m[best_r] ^= bit
            col_m[best_c] ^= bit
            box_m[best_b] ^= bit

    solve()
    return found


def _carve_unique_sudoku(
    solved: list[list[int]], size: int, box_r: int, box_c: int, target_blanks: int, rng: random.Random
) -> list[list[int]]:
    puzzle = [row[:] for row in solved]
    positions = [(r, c) for r in range(size) for c in range(size)]
    rng.shuffle(positions)
    removed = 0
    for r, c in positions:
        if removed >= target_blanks:
            break
        old = puzzle[r][c]
        puzzle[r][c] = -1
        if count_sudoku_solutions(puzzle, size, box_r, box_c, limit=2) == 1:
            removed += 1
        else:
            puzzle[r][c] = old
    return puzzle


SUDOKU_THEMES_4: list[tuple[str, str, list[str]]] = [
    ("Butterflies", "emoji", ["🦋", "🐞", "🐝", "🐛"]),
    ("Little People", "emoji", ["👧", "👦", "🧑‍🚀", "🧙"]),
    ("Pets & Friends", "emoji", ["🐱", "🐶", "🐸", "🦊"]),
    ("Sweet Fruits", "emoji", ["🍓", "🍌", "🍏", "🍇"]),
    ("Sky & Garden", "emoji", ["☀️", "🌙", "🌈", "🌸"]),
    ("Zoom Vehicles", "emoji", ["🚗", "🚀", "⛵", "🚂"]),
]

SUDOKU_THEMES_6: list[tuple[str, str, list[str]]] = [
    ("Butterfly Garden", "emoji", ["🦋", "🐞", "🐝", "🐌", "🌸", "🍄"]),
    ("Little People", "emoji", ["👧", "👦", "👸", "🧙", "🧑‍🚀", "🤠"]),
    ("Animal Club", "emoji", ["🐱", "🐶", "🐸", "🦊", "🐼", "🦁"]),
    ("Fruit Basket", "emoji", ["🍓", "🍌", "🍏", "🍇", "🍊", "🍉"]),
]


def build_sudoku(rng: random.Random) -> list[dict[str, Any]]:
    levels: list[dict[str, Any]] = []
    seen: set[tuple[Any, ...]] = set()

    def make_one(
        difficulty: int,
        size: int,
        box_r: int,
        box_c: int,
        theme_name: str,
        sym_kind: str,
        symbols: list[str],
        target_blanks: int,
        title: str,
    ) -> None:
        while True:
            solved = _permute_sudoku(size, box_r, box_c, rng)
            given = _carve_unique_sudoku(solved, size, box_r, box_c, target_blanks, rng)
            key = (size, sym_kind, tuple(tuple(row) for row in given))
            if key in seen:
                continue
            blanks_actual = sum(1 for r in given for v in r if v < 0)
            if blanks_actual < max(2, target_blanks - 2):
                continue
            seen.add(key)

            kind_word = "picture" if sym_kind == "emoji" else ("letter" if sym_kind == "letter" else "number")
            lvl = {
                "id": f"su{len(levels) + 1:02d}",
                "module": "sudoku",
                "family": "sudoku",
                "difficulty": difficulty,
                "size": size,
                "box_r": box_r,
                "box_c": box_c,
                "symbols": symbols,
                "symbol_kind": sym_kind,
                "theme_name": theme_name,
                "given": given,
                "title": title,
                "short_title": str(len(levels) + 1),
                "bot_role": "calm",
                "prompt_text": f"Fill every empty spot so each row, column, and {box_r}×{box_c} box has one of each {kind_word}!",
                "parent_why": (
                    "Multi-constraint logic: scanning row, column, and box simultaneously builds working memory and deduction."
                    if sym_kind == "emoji"
                    else f"Symbolic {size}×{size} Sudoku bridges visual logic directly into {kind_word} patterns."
                ),
                "parent_questions": [
                    "Which row, column, or box has only ONE missing spot right now?",
                    "If you try that spot, does it already appear in its row, column, or box?",
                ],
                "parent_tip": "Tap any white square, then tap a symbol below. On a laptop you can also use keys 1–9 or A–I!",
                "solution": {"grid": solved},
            }
            levels.append(lvl)
            return

    # Tier 1 (su01..su10, ★): 4x4 Pictures, 3 -> 6 blanks
    t1_blanks = [3, 3, 4, 4, 4, 5, 5, 5, 6, 6]
    for i, bl in enumerate(t1_blanks):
        tname, skind, syms = SUDOKU_THEMES_4[i % len(SUDOKU_THEMES_4)]
        make_one(1, 4, 2, 2, tname, skind, syms, bl, f"{tname} #{i + 1}")

    # Tier 2 (su11..su20, ★★): 4x4 Pictures, 7 -> 10 blanks
    t2_blanks = [7, 7, 8, 8, 8, 9, 9, 9, 10, 10]
    for i, bl in enumerate(t2_blanks):
        tname, skind, syms = SUDOKU_THEMES_4[(i + 2) % len(SUDOKU_THEMES_4)]
        make_one(2, 4, 2, 2, tname, skind, syms, bl, f"{tname} Challenge {i + 1}")

    # Tier 3 (su21..su30, ★★★): 6x6 Pictures, 10 -> 16 blanks
    t3_blanks = [10, 11, 11, 12, 13, 13, 14, 15, 15, 16]
    for i, bl in enumerate(t3_blanks):
        tname, skind, syms = SUDOKU_THEMES_6[i % len(SUDOKU_THEMES_6)]
        make_one(3, 6, 2, 3, tname, skind, syms, bl, f"{tname} 6×6 #{i + 1}")

    # Tier 4 (su31..su40, ★★★★): 6x6 Hard Pictures (4) -> Letters A-F (3) -> Numbers 1-6 (3)
    for i, bl in enumerate([17, 17, 18, 19]):
        tname, skind, syms = SUDOKU_THEMES_6[i % len(SUDOKU_THEMES_6)]
        make_one(4, 6, 2, 3, tname, skind, syms, bl, f"{tname} Master {i + 1}")
    for i, bl in enumerate([14, 16, 17]):
        make_one(4, 6, 2, 3, "Letters A–F", "letter", ["A", "B", "C", "D", "E", "F"], bl, f"Letter Grid A–F #{i + 1}")
    for i, bl in enumerate([14, 16, 17]):
        make_one(4, 6, 2, 3, "Numbers 1–6", "number", ["1", "2", "3", "4", "5", "6"], bl, f"Number Grid 1–6 #{i + 1}")

    # Tier 5 (su41..su50, ★★★★★): Hard 6x6 Letters/Numbers (6) + 9x9 Letters A-I (2) + 9x9 Numbers 1-9 (2)
    for i, bl in enumerate([19, 20, 21]):
        make_one(5, 6, 2, 3, "Letters A–F", "letter", ["A", "B", "C", "D", "E", "F"], bl, f"Letter Pro A–F #{i + 1}")
    for i, bl in enumerate([19, 20, 21]):
        make_one(5, 6, 2, 3, "Numbers 1–6", "number", ["1", "2", "3", "4", "5", "6"], bl, f"Number Pro 1–6 #{i + 1}")
    for i, bl in enumerate([22, 26]):
        make_one(5, 9, 3, 3, "Letters A–I", "letter", ["A", "B", "C", "D", "E", "F", "G", "H", "I"], bl, f"Grand Letters A–I #{i + 1}")
    for i, bl in enumerate([24, 30]):
        make_one(5, 9, 3, 3, "Numbers 1–9", "number", ["1", "2", "3", "4", "5", "6", "7", "8", "9"], bl, f"Grand Numbers 1–9 #{i + 1}")

    assert len(levels) == 50, f"Expected 50 sudoku levels, got {len(levels)}"
    return levels


# ---------------------------------------------------------------------------
# Full mathematical verifier across all 250 levels
# ---------------------------------------------------------------------------
def verify_all_levels(data: dict[str, list[dict[str, Any]]]) -> tuple[bool, list[str]]:
    errors: list[str] = []
    expected_modules = ["matchsticks", "symmetry", "scales", "robot", "sudoku", "reading_en", "reading_ru"]
    if sorted(data.keys()) != sorted(expected_modules):
        errors.append(f"Unexpected modules: {sorted(data.keys())}")
        return False, errors

    import build_reading_levels  # local module

    errors.extend(build_reading_levels.verify_reading_levels(data["reading_ru"], data["reading_en"]))

    for mod in ["matchsticks", "symmetry", "scales", "robot", "sudoku"]:
        lvls = data[mod]
        if len(lvls) < 50:
            errors.append(f"{mod}: expected >= 50 levels, got {len(lvls)}")
        prev_diff = 0
        for lvl in lvls:
            if lvl["difficulty"] < prev_diff:
                errors.append(f"{lvl['id']}: difficulty decreased ({prev_diff} -> {lvl['difficulty']})")
            prev_diff = lvl["difficulty"]
            if not lvl.get("parent_why") or not lvl.get("parent_questions") or not lvl.get("parent_tip"):
                errors.append(f"{lvl['id']}: missing parent guidance")

            if mod == "matchsticks":
                if lvl.get("grid_type") == "tri":
                    valid_set = set(lvl.get("valid_edges", []))
                    if not set(lvl["initial_edges"]).issubset(valid_set):
                        errors.append(f"{lvl['id']}: initial_edges outside valid_edges")
                    if not set(lvl["solution"]["edges"]).issubset(valid_set):
                        errors.append(f"{lvl['id']}: solution outside valid_edges")
                init_r = analyze_matchsticks(lvl, lvl["initial_edges"])
                sol_r = analyze_matchsticks(lvl, lvl["solution"]["edges"])
                if init_r["solved"]:
                    errors.append(f"{lvl['id']}: starts already solved!")
                if not sol_r["solved"]:
                    errors.append(f"{lvl['id']}: stored solution fails ({sol_r})")
            elif mod == "symmetry":
                init_r = analyze_symmetry(lvl, lvl["initial_user_cells"])
                sol_r = analyze_symmetry(lvl, lvl["solution"]["user_cells"])
                if init_r["solved"]:
                    errors.append(f"{lvl['id']}: starts already solved!")
                if not sol_r["solved"]:
                    errors.append(f"{lvl['id']}: stored solution fails ({sol_r})")
            elif mod == "scales":
                kind = lvl.get("kind")
                if kind == "order":
                    init_r = analyze_scales(lvl, {"order": []})
                    sol_r = analyze_scales(lvl, {"order": lvl["solution"]["order"]})
                    if len(_count_order_solutions(lvl["shapes"], lvl["comparisons"])) != 1:
                        errors.append(f"{lvl['id']}: order puzzle does not have a unique solution")
                elif kind == "broken_scale":
                    init_r = analyze_scales(lvl, {"picked": None})
                    sol_r = analyze_scales(lvl, {"picked": lvl["solution"]["broken_index"]})
                    for c in lvl.get("clues", []):
                        lw = sum(lvl["weights"][s] for s in c["left"])
                        rw = sum(lvl["weights"][s] for s in c["right"])
                        if lw != rw:
                            errors.append(f"{lvl['id']}: broken_scale clue is unbalanced")
                    false_cnt = 0
                    for c in lvl["candidates"]:
                        lw = sum(lvl["weights"][s] for s in c["left"])
                        rw = sum(lvl["weights"][s] for s in c["right"])
                        tt = "balanced" if lw == rw else ("left" if lw > rw else "right")
                        if c["tilt"] != tt:
                            false_cnt += 1
                    if false_cnt != 1:
                        errors.append(f"{lvl['id']}: expected 1 false candidate, got {false_cnt}")
                elif kind == "transform":
                    init_r = analyze_scales(lvl, {"left_pan": lvl["left_pan"], "right_pan": lvl["right_pan"]})
                    sol_r = analyze_scales(lvl, {"left_pan": lvl["solution"]["left_pan"], "right_pan": lvl["solution"]["right_pan"]})
                    t_ok, t_msg = _verify_transform_solvable(lvl)
                    if not t_ok:
                        errors.append(f"{lvl['id']}: transform unsolvable ({t_msg})")
                elif kind == "find_heavy":
                    init_r = analyze_scales(lvl, {"guess": None, "heavy_index": lvl["default_heavy_index"]})
                    sol_r = analyze_scales(lvl, {"guess": lvl["solution"]["default_heavy_index"], "heavy_index": lvl["default_heavy_index"]})
                    if 3 ** lvl["max_weighings"] < lvl["ball_count"]:
                        errors.append(f"{lvl['id']}: find_heavy needs more weighings")
                elif kind in ("locked_weigh", "exact_slots"):
                    for c in lvl.get("clues", []):
                        lw = sum(lvl["weights"][s] for s in c["left"])
                        rw = sum(lvl["weights"][s] for s in c["right"])
                        if lw != rw:
                            errors.append(f"{lvl['id']}: clue is unbalanced")
                    init_r = analyze_scales(lvl, {"right_pan": [], "checked": False})
                    sol_r = analyze_scales(lvl, {"right_pan": lvl["solution"]["right_pan"], "checked": True})
                    if kind == "exact_slots":
                        if len(lvl["solution"]["right_pan"]) != lvl["slot_limit"]:
                            errors.append(f"{lvl['id']}: exact_slots length mismatch")
                        if sorted(lvl["solution"]["right_pan"]) == sorted(lvl["left_pan"]):
                            errors.append(f"{lvl['id']}: exact_slots solution matches left_pan")
                else:
                    errors.append(f"{lvl['id']}: unknown scale kind {kind!r}")
                    continue
                if init_r["solved"]:
                    errors.append(f"{lvl['id']}: starts already solved!")
                if not sol_r["solved"]:
                    errors.append(f"{lvl['id']}: stored solution fails ({sol_r})")
            elif mod == "robot":
                sol_r = simulate_robot(lvl, lvl["solution"]["program"])
                if not sol_r["solved"] or sol_r["bonks"] > 0:
                    errors.append(f"{lvl['id']}: robot solution invalid ({sol_r})")
                if lvl["initial_program"]:
                    init_r = simulate_robot(lvl, lvl["initial_program"])
                    if init_r["solved"]:
                        errors.append(f"{lvl['id']}: clumsy bot debug level starts solved!")
            elif mod == "sudoku":
                init_r = analyze_sudoku(lvl, lvl["given"])
                sol_r = analyze_sudoku(lvl, lvl["solution"]["grid"])
                if init_r["solved"] or init_r["empty_count"] == 0:
                    errors.append(f"{lvl['id']}: sudoku starts already solved!")
                if not sol_r["solved"]:
                    errors.append(f"{lvl['id']}: sudoku stored solution invalid ({sol_r})")
                size = lvl["size"]
                for r in range(size):
                    for c in range(size):
                        gv = lvl["given"][r][c]
                        if gv >= 0 and lvl["solution"]["grid"][r][c] != gv:
                            errors.append(f"{lvl['id']}: given mismatch at ({r},{c})")
                if count_sudoku_solutions(lvl["given"], size, lvl["box_r"], lvl["box_c"], limit=2) != 1:
                    errors.append(f"{lvl['id']}: sudoku does not have a unique solution!")

    return len(errors) == 0, errors


def main() -> None:
    import build_reading_levels  # local module

    rng = random.Random(42)
    payload = {
        "matchsticks": build_matchsticks(rng),
        "symmetry": build_symmetry(rng),
        "scales": build_scales(rng),
        "robot": build_robot(rng),
        "sudoku": build_sudoku(rng),
        "reading_en": build_reading_levels.build_reading_en(),
        "reading_ru": build_reading_levels.build_reading_ru(),
    }

    ok, errors = verify_all_levels(payload)
    if not ok:
        raise SystemExit("Verification failed:\n" + "\n".join(errors))

    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    header = (
        "/* Auto-generated by build_levels.py — 350 mathematically verified levels.\n"
        " * Plain global JS (no ES module exports) so file:// and http:// both work.\n"
        " */\n"
    )
    js_body = "window.HOME_LEVELS = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT_JS.write_text(header + js_body, encoding="utf-8")

    counts = {k: len(v) for k, v in payload.items()}
    tri_cnt = sum(1 for l in payload["matchsticks"] if l.get("grid_type") == "tri")
    diag_sq_cnt = sum(1 for l in payload["matchsticks"] if l.get("allow_diag"))
    print(f"Verified and wrote {OUT_JS} ({OUT_JS.stat().st_size} bytes): {counts}")
    print(f"Matchsticks breakdown: tri={tri_cnt}, square+45diag={diag_sq_cnt}, classic_square={50 - tri_cnt - diag_sq_cnt}")


if __name__ == "__main__":
    main()
