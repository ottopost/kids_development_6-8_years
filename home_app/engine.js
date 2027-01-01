/* Logic Lab Home App Engine (Ages 6-8)
 * Pure Vanilla JS, zero dependencies, 100% offline.
 * Plain global JS (no ES modules) so both file:// and http:// work.
 * Loads 200 mathematically verified levels from window.HOME_LEVELS.
 * Supports square, square + 45-degree diagonal, and 60-degree triangular matchsticks.
 */
(function (global) {
  "use strict";

  const SHAPE_LABELS = {
    circle: "circle",
    triangle: "triangle",
    square: "square",
    star: "star",
  };

  const MODULES = [
    { id: "matchsticks", icon: "🥢", title: "Matchsticks" },
    { id: "symmetry", icon: "🦋", title: "Mirrors" },
    { id: "scales", icon: "⚖️", title: "Scales" },
    { id: "sudoku", icon: "🧩", title: "Sudoku" },
    { id: "robot", icon: "🤖", title: "Lightbot" },
    { id: "spatial", icon: "🧱", title: "Spatial" },
  ];

  function makeFullGridEdges(cols, rows, allowDiag) {
    const edges = [];
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x < cols; x++) edges.push("h:" + x + "," + y);
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x <= cols; x++) edges.push("v:" + x + "," + y);
    }
    if (allowDiag) {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          edges.push("d1:" + x + "," + y);
          edges.push("d2:" + x + "," + y);
        }
      }
    }
    return edges.sort();
  }

  const SEG_NAMES = ["t", "tl", "tr", "m", "bl", "br", "b"];
  const SEG_DIGITS = {
    0: ["t", "tl", "tr", "bl", "br", "b"],
    1: ["tr", "br"],
    2: ["t", "tr", "m", "bl", "b"],
    3: ["t", "tr", "m", "br", "b"],
    4: ["tl", "tr", "m", "br"],
    5: ["t", "tl", "m", "br", "b"],
    6: ["t", "tl", "m", "bl", "br", "b"],
    7: ["t", "tr", "br"],
    8: ["t", "tl", "tr", "m", "bl", "br", "b"],
    9: ["t", "tl", "tr", "m", "br", "b"],
  };
  const SEG_MASK_TO_DIGIT = {};
  Object.keys(SEG_DIGITS).forEach(function (d) {
    SEG_MASK_TO_DIGIT[SEG_DIGITS[d].slice().sort().join(",")] = Number(d);
  });

  function makeEquationValidEdges() {
    const out = [];
    ["d0", "d1", "d2"].forEach(function (slot) {
      SEG_NAMES.forEach(function (seg) { out.push(slot + ":" + seg); });
    });
    out.push("op:h");
    out.push("op:v");
    return out.sort();
  }

  function decodeEquationEdges(edges) {
    const set = new Set(edges || []);
    function readDigit(prefix) {
      const segs = [];
      SEG_NAMES.forEach(function (s) {
        if (set.has(prefix + ":" + s)) segs.push(s);
      });
      const key = segs.sort().join(",");
      return SEG_MASK_TO_DIGIT[key] !== undefined ? SEG_MASK_TO_DIGIT[key] : null;
    }
    const d0 = readDigit("d0");
    const d1 = readDigit("d1");
    const d2 = readDigit("d2");
    const hasH = set.has("op:h");
    const hasV = set.has("op:v");
    const op = hasH ? (hasV ? "+" : "-") : null;
    const valid = d0 !== null && d1 !== null && d2 !== null && op !== null;
    const holds = valid && (op === "+" ? (d0 + d1 === d2) : (d0 - d1 === d2));
    const expr = valid ? (d0 + " " + op + " " + d1 + " = " + d2) : "";
    return { d0: d0, op: op, d1: d1, d2: d2, valid: valid, holds: holds, expr: expr };
  }

  function getValidMatchEdges(level) {
    if (level.grid_type === "equation") {
      return makeEquationValidEdges();
    }
    if (level.grid_type === "tri") {
      return (level.valid_edges || []).slice();
    }
    return makeFullGridEdges(level.cols, level.rows, !!level.allow_diag);
  }

  function squareEdges(x, y, size) {
    const out = [];
    for (let dx = 0; dx < size; dx++) {
      out.push("h:" + (x + dx) + "," + y);
      out.push("h:" + (x + dx) + "," + (y + size));
    }
    for (let dy = 0; dy < size; dy++) {
      out.push("v:" + x + "," + (y + dy));
      out.push("v:" + (x + size) + "," + (y + dy));
    }
    return out;
  }

  function triShapeEdges(kind, q, r, size) {
    const s = size || 1;
    const out = [];
    if (kind === "d") {
      for (let k = 0; k < s; k++) {
        out.push("a:" + (q + k) + "," + r);
        out.push("b:" + q + "," + (r + k));
        out.push("c:" + (q + s - 1 - k) + "," + (r + k));
      }
    } else {
      for (let k = 0; k < s; k++) {
        out.push("c:" + (q - 1 - k) + "," + (r + k));
        out.push("b:" + q + "," + (r + k));
        out.push("a:" + (q - s + k) + "," + (r + s));
      }
    }
    return out;
  }

  function triEdgeEndpoints(eid) {
    const parts = eid.split(":");
    const orient = parts[0];
    const qr = parts[1].split(",").map(Number);
    const q = qr[0];
    const r = qr[1];
    if (orient === "a") return [[q, r], [q + 1, r]];
    if (orient === "b") return [[q, r], [q, r + 1]];
    return [[q + 1, r], [q, r + 1]];
  }

  function findTriTriangles(edgeSet) {
    let minQ = Infinity, maxQ = -Infinity, minR = Infinity, maxR = -Infinity;
    let hasVert = false;
    edgeSet.forEach(function (eid) {
      const pts = triEdgeEndpoints(eid);
      pts.forEach(function (p) {
        hasVert = true;
        if (p[0] < minQ) minQ = p[0];
        if (p[0] > maxQ) maxQ = p[0];
        if (p[1] < minR) minR = p[1];
        if (p[1] > maxR) maxR = p[1];
      });
    });

    const triangles = [];
    const edgeCount = {};
    edgeSet.forEach(function (e) { edgeCount[e] = 0; });
    if (!hasVert) return { triangles: triangles, edgeCount: edgeCount };

    const maxSize = Math.min(4, Math.max(maxQ - minQ, maxR - minR));
    for (let size = 1; size <= maxSize; size++) {
      for (let r = minR; r <= maxR - size; r++) {
        for (let q = minQ; q <= maxQ; q++) {
          const dE = triShapeEdges("d", q, r, size);
          if (dE.every(function (e) { return edgeSet.has(e); })) {
            triangles.push({
              kind: "d", q: q, r: r, size: size,
              pts: [[q, r], [q + size, r], [q, r + size]],
            });
            dE.forEach(function (e) { edgeCount[e] = (edgeCount[e] || 0) + 1; });
          }
          const uE = triShapeEdges("u", q, r, size);
          if (uE.every(function (e) { return edgeSet.has(e); })) {
            triangles.push({
              kind: "u", q: q, r: r, size: size,
              pts: [[q, r], [q - size, r + size], [q, r + size]],
            });
            uE.forEach(function (e) { edgeCount[e] = (edgeCount[e] || 0) + 1; });
          }
        }
      }
    }
    return { triangles: triangles, edgeCount: edgeCount };
  }

  function findSquareDiagShapes(edgeSet, cols, rows, allowDiag) {
    const squares = [];
    const triangles = [];
    const edgeCount = {};
    edgeSet.forEach(function (e) { edgeCount[e] = 0; });

    const maxSize = Math.min(cols, rows);
    for (let size = 1; size <= maxSize; size++) {
      for (let y = 0; y <= rows - size; y++) {
        for (let x = 0; x <= cols - size; x++) {
          const sqE = squareEdges(x, y, size);
          if (sqE.every(function (se) { return edgeSet.has(se); })) {
            squares.push({ kind: "square", x: x, y: y, size: size });
            sqE.forEach(function (se) { edgeCount[se] = (edgeCount[se] || 0) + 1; });
          }
        }
      }
    }

    if (allowDiag) {
      // Tilted diamond squares centered at (cx, cy)
      for (let cy = 1; cy < rows; cy++) {
        for (let cx = 1; cx < cols; cx++) {
          const dmE = [
            "d2:" + (cx - 1) + "," + (cy - 1),
            "d1:" + cx + "," + (cy - 1),
            "d1:" + (cx - 1) + "," + cy,
            "d2:" + cx + "," + cy,
          ];
          if (dmE.every(function (de) { return edgeSet.has(de); })) {
            squares.push({
              kind: "diamond", cx: cx, cy: cy, size: 1,
              pts: [[cx, cy - 1], [cx + 1, cy], [cx, cy + 1], [cx - 1, cy]],
            });
            dmE.forEach(function (de) { edgeCount[de] = (edgeCount[de] || 0) + 1; });
          }
        }
      }
      // Right triangles inside each 1x1 cell
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const combos = [
            { te: ["h:" + x + "," + y, "v:" + (x + 1) + "," + y, "d1:" + x + "," + y], pts: [[x, y], [x + 1, y], [x + 1, y + 1]] },
            { te: ["v:" + x + "," + y, "h:" + x + "," + (y + 1), "d1:" + x + "," + y], pts: [[x, y], [x, y + 1], [x + 1, y + 1]] },
            { te: ["h:" + x + "," + y, "v:" + x + "," + y, "d2:" + x + "," + y], pts: [[x, y], [x + 1, y], [x, y + 1]] },
            { te: ["v:" + (x + 1) + "," + y, "h:" + x + "," + (y + 1), "d2:" + x + "," + y], pts: [[x + 1, y], [x + 1, y + 1], [x, y + 1]] },
          ];
          combos.forEach(function (item) {
            if (item.te.every(function (e) { return edgeSet.has(e); })) {
              triangles.push({ kind: "right", x: x, y: y, size: 1, pts: item.pts });
              item.te.forEach(function (e) { edgeCount[e] = (edgeCount[e] || 0) + 1; });
            }
          });
        }
      }
    }

    return { squares: squares, triangles: triangles, edgeCount: edgeCount };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function sortCells(cells) {
    return cells.slice().sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  }

  function uniqueCells(cells) {
    const seen = new Set();
    const out = [];
    cells.forEach(function (c) {
      const k = c[0] + "," + c[1];
      if (!seen.has(k)) {
        seen.add(k);
        out.push([c[0], c[1]]);
      }
    });
    return sortCells(out);
  }

  // -------------------------------------------------------------------
  // Multi-mirror symmetry helpers: ["v"], ["h"], ["v", "h"], ["d"]
  // -------------------------------------------------------------------
  function isSourceCell(x, y, axes, cols, rows) {
    const c = cols || 6;
    const r = rows || 6;
    const ax = axes || ["v"];
    if (ax.length === 1 && ax[0] === "d") return y <= x;
    const hasV = ax.indexOf("v") >= 0;
    const hasH = ax.indexOf("h") >= 0;
    if (hasV && hasH) return x < c / 2 && y < r / 2;
    if (hasH) return y < r / 2;
    return x < c / 2;
  }

  function computeMirrorTargets(sourceCells, axes, cols, rows) {
    const c = cols || 6;
    const r = rows || 6;
    const ax = axes || ["v"];
    const srcSet = new Set(sourceCells.map(function (p) { return p[0] + "," + p[1]; }));
    const raw = [];

    if (ax.length === 1 && ax[0] === "d") {
      sourceCells.forEach(function (p) {
        if (p[1] < p[0]) raw.push([p[1], p[0]]);
      });
    } else {
      const hasV = ax.indexOf("v") >= 0;
      const hasH = ax.indexOf("h") >= 0;
      sourceCells.forEach(function (p) {
        const x = p[0];
        const y = p[1];
        if (hasV) raw.push([c - 1 - x, y]);
        if (hasH) raw.push([x, r - 1 - y]);
        if (hasV && hasH) raw.push([c - 1 - x, r - 1 - y]);
      });
    }

    return uniqueCells(raw.filter(function (p) {
      return !srcSet.has(p[0] + "," + p[1]);
    }));
  }

  function getDataBank() {
    return global.HOME_LEVELS || {
      matchsticks: [],
      symmetry: [],
      scales: [],
      sudoku: [],
      robot: [],
    };
  }

  function getLevelsForModule(moduleId) {
    return getDataBank()[moduleId] || [];
  }

  function getLevelById(id) {
    const bank = getDataBank();
    for (let m = 0; m < MODULES.length; m++) {
      const list = bank[MODULES[m].id] || [];
      for (let i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i];
      }
    }
    const first = getLevelsForModule("matchsticks");
    return first[0] || null;
  }

  function createInitialData(level) {
    if (level.family === "matchsticks") return { edges: level.initial_edges.slice() };
    if (level.family === "symmetry") return { user_cells: clone(level.initial_user_cells) };
    if (level.family === "scales") {
      const kind = level.kind || "locked_weigh";
      if (kind === "order") {
        return { order: level.shapes.map(function () { return null; }) };
      }
      if (kind === "broken_scale") {
        return { picked: null, wrong_picks: [] };
      }
      if (kind === "transform") {
        return { left_pan: level.left_pan.slice(), right_pan: level.right_pan.slice(), steps: 0 };
      }
      if (kind === "find_heavy") {
        return {
          heavy_index: level.default_heavy_index,
          left_balls: [],
          right_balls: [],
          safe_balls: [],
          weighings_used: 0,
          log: [],
          last_tilt: null,
          guess: null,
          notice: "",
        };
      }
      return {
        right_pan: (level.initial_right_pan || []).slice(),
        checked: false,
        last_tilt: null,
        last_note: null,
        history: [],
        attempts: 0,
        notice: "",
      };
    }
    if (level.family === "sudoku") return { grid: clone(level.given) };
    if (level.family === "robot") return { program: level.initial_program.slice() };
    if (level.family === "spatial") return createSpatialInitialData(level);
    return {};
  }

  function getTransformRule(level, shape) {
    if (!level || !level.rules || shape === "gift") return null;
    const repl = level.rules[shape];
    return Array.isArray(repl) ? repl.slice() : null;
  }

  function sameMultiset(a, b) {
    const sa = (a || []).slice().sort();
    const sb = (b || []).slice().sort();
    if (sa.length !== sb.length) return false;
    for (let i = 0; i < sa.length; i++) {
      if (sa[i] !== sb[i]) return false;
    }
    return true;
  }

  // -------------------------------------------------------------------
  // Deterministic analyzers
  // -------------------------------------------------------------------
  function analyzeMatchsticks(level, data) {
    const edgeArr = (data.edges || []).slice().sort();
    const edgeSet = new Set(edgeArr);
    const initSet = new Set(level.initial_edges || []);
    const isTri = level.grid_type === "tri";
    const isEq = level.grid_type === "equation";
    const goal = level.goal || {};

    const added = [];
    edgeSet.forEach(function (e) { if (!initSet.has(e)) added.push(e); });
    const removed = [];
    initSet.forEach(function (e) { if (!edgeSet.has(e)) removed.push(e); });
    const movesUsed = Math.max(added.length, removed.length);

    if (isEq) {
      const eq = decodeEquationEdges(edgeArr);
      const checks = [];
      let ok = true;

      if (goal.exact_stick_count !== undefined) {
        const cOk = edgeSet.size === goal.exact_stick_count;
        ok = ok && cOk;
        checks.push({ label: "Sticks: " + edgeSet.size + "/" + goal.exact_stick_count, ok: cOk });
      }
      if (goal.exact_removed !== undefined) {
        const rOk = removed.length === goal.exact_removed && (!goal.no_additions || added.length === 0);
        ok = ok && rOk;
        checks.push({ label: "Removed: " + removed.length + "/" + goal.exact_removed, ok: rOk, over: removed.length > goal.exact_removed });
      }
      if (goal.max_moves !== undefined) {
        const mOk = movesUsed >= 1 && movesUsed <= goal.max_moves;
        ok = ok && mOk;
        checks.push({ label: "Moves: " + movesUsed + "/" + goal.max_moves, ok: mOk, over: movesUsed > goal.max_moves });
      }
      ok = ok && eq.holds;
      checks.push({
        label: eq.valid ? (eq.expr + (eq.holds ? " ✓" : " ≠")) : "Check digits",
        ok: eq.holds,
      });

      return {
        family: "matchsticks",
        grid_type: "equation",
        equation: eq,
        squares: [],
        triangles: [],
        shared_edges: [],
        loose_sticks: [],
        stick_count: edgeSet.size,
        total_squares: 0,
        total_triangles: 0,
        moves_used: movesUsed,
        checks: checks,
        solved: ok,
        reason: ok ? "Awesome! The equation is true!" : (eq.valid ? "Almost — check the math!" : "Make sure every digit looks clean!"),
      };
    }

    let squares = [];
    let triangles = [];
    let edgeCount = {};

    if (isTri) {
      const res = findTriTriangles(edgeSet);
      triangles = res.triangles;
      edgeCount = res.edgeCount;
    } else {
      const res = findSquareDiagShapes(edgeSet, level.cols, level.rows, !!level.allow_diag);
      squares = res.squares;
      triangles = res.triangles;
      edgeCount = res.edgeCount;
    }

    const sharedEdges = Object.keys(edgeCount).filter(function (e) { return edgeCount[e] >= 2; }).sort();
    const looseSticks = Object.keys(edgeCount).filter(function (e) { return edgeCount[e] === 0; }).sort();

    const checks = [];
    let ok = true;

    if (goal.exact_stick_count !== undefined) {
      const cOk = edgeSet.size === goal.exact_stick_count;
      ok = ok && cOk;
      checks.push({ label: "Sticks: " + edgeSet.size + "/" + goal.exact_stick_count, ok: cOk });
    }
    if (goal.exact_removed !== undefined) {
      const rOk = removed.length === goal.exact_removed && (!goal.no_additions || added.length === 0);
      const rOver = removed.length > goal.exact_removed;
      ok = ok && rOk;
      checks.push({ label: "Removed: " + removed.length + "/" + goal.exact_removed, ok: rOk, over: rOver });
    }
    if (goal.max_moves !== undefined) {
      const mOk = movesUsed >= 1 && movesUsed <= goal.max_moves;
      ok = ok && mOk;
      checks.push({ label: "Moves: " + movesUsed + "/" + goal.max_moves, ok: mOk, over: movesUsed > goal.max_moves });
    } else if (goal.exact_moves !== undefined) {
      if (movesUsed > goal.exact_moves) {
        checks.push({ label: "Moves: " + movesUsed + "/" + goal.exact_moves, ok: false, over: true });
      }
    }
    if (goal.exact_total_squares !== undefined) {
      const sOk = squares.length === goal.exact_total_squares;
      ok = ok && sOk;
      checks.push({ label: "Squares: " + squares.length + "/" + goal.exact_total_squares, ok: sOk });
    }
    if (goal.required_square_size !== undefined) {
      const zOk = squares.length > 0 && squares.every(function (s) { return s.size === goal.required_square_size; });
      ok = ok && zOk;
      if (!zOk) checks.push({ label: "Size 1x1", ok: false });
    }
    if (goal.min_big_squares !== undefined) {
      const bigSq = squares.filter(function (s) { return s.size >= 2; }).length;
      const bOk = bigSq >= goal.min_big_squares;
      ok = ok && bOk;
      checks.push({ label: "Big squares: " + bigSq + "/" + goal.min_big_squares, ok: bOk });
    }
    if (goal.exact_total_triangles !== undefined) {
      const tOk = triangles.length === goal.exact_total_triangles;
      ok = ok && tOk;
      checks.push({ label: "Triangles: " + triangles.length + "/" + goal.exact_total_triangles, ok: tOk });
    }
    if (goal.required_triangle_size !== undefined) {
      const tzOk = triangles.length > 0 && triangles.every(function (t) { return t.size === goal.required_triangle_size; });
      ok = ok && tzOk;
      if (!tzOk) checks.push({ label: "Small triangles", ok: false });
    }
    if (goal.min_big_triangles !== undefined) {
      const bigTri = triangles.filter(function (t) { return t.size >= 2; }).length;
      const btOk = bigTri >= goal.min_big_triangles;
      ok = ok && btOk;
      checks.push({ label: "Big triangles: " + bigTri + "/" + goal.min_big_triangles, ok: btOk });
    }
    if (goal.max_loose_sticks !== undefined) {
      const lOk = looseSticks.length <= goal.max_loose_sticks;
      ok = ok && lOk;
      checks.push({ label: "Loose: " + looseSticks.length, ok: lOk });
    }
    if (goal.free_star && level.star_cell) {
      let starFree = false;
      if (Array.isArray(level.cup_patterns) && level.cup_patterns.length > 0) {
        const keyNow = edgeArr.join("|");
        const sc = level.star_cell;
        let cupOk = false;
        let starOutside = false;
        for (let i = 0; i < level.cup_patterns.length; i++) {
          const pat = level.cup_patterns[i];
          if (pat.edges.join("|") === keyNow) {
            cupOk = true;
            starOutside = (pat.inside[0] !== sc[0] || pat.inside[1] !== sc[1]);
            break;
          }
        }
        checks.push({ label: cupOk ? "Cup shape ✓" : "Keep cup shape", ok: cupOk });
        starFree = cupOk && starOutside;
      } else if (isTri) {
        const sc = level.star_cell;
        const trapped = triangles.some(function (t) {
          return t.size === 1 && t.kind === sc.kind && t.q === sc.q && t.r === sc.r;
        });
        starFree = !trapped && (goal.exact_total_triangles === undefined || triangles.length === goal.exact_total_triangles);
      } else {
        const sx = level.star_cell[0];
        const sy = level.star_cell[1];
        const trapped = squares.some(function (s) {
          return s.kind === "square" && s.x <= sx && sx < s.x + s.size && s.y <= sy && sy < s.y + s.size;
        });
        starFree = !trapped && (goal.exact_total_squares === undefined || squares.length === goal.exact_total_squares);
      }
      ok = ok && starFree;
      checks.push({ label: starFree ? "Star is free!" : "Star trapped", ok: starFree });
    }
    if (goal.flip_target && Array.isArray(level.target_edge_sets)) {
      const keyNow = edgeArr.join("|");
      const matched = level.target_edge_sets.some(function (tSet) {
        return tSet.join("|") === keyNow;
      });
      ok = ok && matched;
      checks.push({ label: matched ? "Flipped!" : "Flip the shape", ok: matched });
    }

    return {
      family: "matchsticks",
      grid_type: isTri ? "tri" : "square",
      squares: squares,
      triangles: triangles,
      shared_edges: sharedEdges,
      loose_sticks: looseSticks,
      stick_count: edgeSet.size,
      total_squares: squares.length,
      total_triangles: triangles.length,
      moves_used: movesUsed,
      checks: checks,
      solved: ok,
      reason: ok ? "Awesome! Every rule matches!" : "Keep trying — you're close!",
    };
  }

  function analyzeSymmetry(level, data) {
    const cols = level.cols || 6;
    const rows = level.rows || 6;
    const axes = level.axes || ["v"];
    const targets = computeMirrorTargets(level.source_cells, axes, cols, rows);
    const targetSet = new Set(targets.map(function (c) { return c[0] + "," + c[1]; }));
    const actualSet = new Set((data.user_cells || []).map(function (c) { return c[0] + "," + c[1]; }));

    let missing = 0;
    let extra = 0;
    targetSet.forEach(function (k) { if (!actualSet.has(k)) missing++; });
    actualSet.forEach(function (k) { if (!targetSet.has(k)) extra++; });

    const solved = missing === 0 && extra === 0;
    let solvedMsg = "Perfect mirror!";
    if (axes.length === 2) solvedMsg = "Magic kaleidoscope complete!";
    else if (axes[0] === "d") solvedMsg = "Brilliant diagonal flip!";
    else if (axes[0] === "h") solvedMsg = "Crisp water reflection!";

    return {
      family: "symmetry",
      missing_count: missing,
      extra_count: extra,
      target_count: targets.length,
      checks: [
        { label: "Missing: " + missing, ok: missing === 0 },
        { label: "Extra: " + extra, ok: extra === 0 },
      ],
      solved: solved,
      reason: solved ? solvedMsg : "Compare your tiles with the blue template.",
    };
  }

  function analyzeScales(level, data) {
    const kind = level.kind || "locked_weigh";
    const weights = level.weights || { circle: 1, triangle: 2, square: 3, star: 4 };

    if (kind === "order") {
      const order = data.order || [];
      const shapes = level.shapes || [];
      const filled = order.filter(function (s) { return !!s; });
      const allPlaced = filled.length === shapes.length && new Set(filled).size === shapes.length;
      const comps = level.comparisons || [];
      let matched = 0;
      const pos = {};
      order.forEach(function (s, i) { if (s) pos[s] = i; });
      const compStatus = comps.map(function (c) {
        const l = c.left[0];
        const r = c.right[0];
        if (pos[l] === undefined || pos[r] === undefined) return null;
        const ok = c.tilt === "left" ? pos[l] > pos[r] : pos[r] > pos[l];
        if (ok) matched++;
        return ok;
      });
      const solved = allPlaced && matched === comps.length;
      return {
        family: "scales",
        kind: kind,
        filled_count: filled.length,
        total_shapes: shapes.length,
        comp_status: compStatus,
        matched: matched,
        checks: [
          { label: "Placed: " + filled.length + "/" + shapes.length, ok: allPlaced },
          { label: "Scales matched: " + matched + "/" + comps.length, ok: matched === comps.length },
        ],
        solved: solved,
        reason: solved ? "Perfect lineup from lightest to heaviest!" : "Match every tilted scale above.",
      };
    }

    if (kind === "broken_scale") {
      const picked = data.picked;
      const cands = level.candidates || [];
      let solved = false;
      let trueTilt = null;
      if (picked !== null && picked !== undefined && picked >= 0 && picked < cands.length) {
        const c = cands[picked];
        const lw = c.left.reduce(function (s, sh) { return s + (weights[sh] || 0); }, 0);
        const rw = c.right.reduce(function (s, sh) { return s + (weights[sh] || 0); }, 0);
        trueTilt = lw === rw ? "balanced" : (lw > rw ? "left" : "right");
        solved = c.tilt !== trueTilt;
      }
      return {
        family: "scales",
        kind: kind,
        picked: picked,
        true_tilt: trueTilt,
        checks: [
          { label: solved ? "Found the liar!" : "Find 1 broken scale", ok: solved },
        ],
        solved: solved,
        reason: solved ? "Sharp detective eyes! You spotted the lying scale!" : "Check each scale against the top rules.",
      };
    }

    if (kind === "transform") {
      const left = data.left_pan || level.left_pan || [];
      const right = data.right_pan || level.right_pan || [];
      const gw = level.gift_weight || 0;
      const leftOnlyGift = left.length === 1 && left[0] === "gift";
      const rightOnlyCircles = right.length === gw && right.every(function (s) { return s === "circle"; });
      const solved = leftOnlyGift && rightOnlyCircles;
      return {
        family: "scales",
        kind: kind,
        tilt: "balanced",
        left_only_gift: leftOnlyGift,
        right_only_circles: rightOnlyCircles,
        checks: [
          { label: leftOnlyGift ? "Gift alone!" : "Extras on left: " + (left.length - 1), ok: leftOnlyGift },
          { label: rightOnlyCircles ? "Only circles!" : "Swap big shapes", ok: rightOnlyCircles },
        ],
        solved: solved,
        reason: solved ? "Mystery solved! Gift Box = " + gw + " circles!" : "Isolate the Gift Box with only circles on the right.",
      };
    }

    if (kind === "find_heavy") {
      const ballCount = level.ball_count || 3;
      const maxW = level.max_weighings || 1;
      const used = data.weighings_used || 0;
      const leftW = (data.left_balls || []).reduce(function (s, idx) {
        return s + (idx === data.heavy_index ? 2 : 1);
      }, 0);
      const rightW = (data.right_balls || []).reduce(function (s, idx) {
        return s + (idx === data.heavy_index ? 2 : 1);
      }, 0);
      const computedTilt = leftW === rightW ? "balanced" : (leftW > rightW ? "left" : "right");
      const tilt = data.last_tilt || "balanced";
      const solved = data.guess !== null && data.guess !== undefined && data.guess === data.heavy_index;
      return {
        family: "scales",
        kind: kind,
        tilt: tilt,
        computed_tilt: computedTilt,
        weighings_used: used,
        weighings_left: Math.max(0, maxW - used),
        ball_count: ballCount,
        checks: [
          { label: "Weighings left: " + Math.max(0, maxW - used) + "/" + maxW, ok: used <= maxW },
          { label: solved ? "Found ball #" + (data.guess + 1) + "!" : "Find the heavy ball", ok: solved },
        ],
        solved: solved,
        reason: solved ? "Brilliant deduction! Ball #" + (data.guess + 1) + " is the heavy one!" : "Use your weighing log to deduce the heavy ball.",
      };
    }

    // locked_weigh and exact_slots
    const leftSum = (level.left_pan || []).reduce(function (s, sh) { return s + (weights[sh] || 0); }, 0);
    const lockedSum = (level.right_locked || []).reduce(function (s, sh) { return s + (weights[sh] || 0); }, 0);
    const rightItems = data.right_pan || [];
    const rightAddedSum = rightItems.reduce(function (s, sh) { return s + (weights[sh] || 0); }, 0);
    const rightSum = lockedSum + rightAddedSum;

    let actualTilt = "balanced";
    if (leftSum > rightSum) actualTilt = "left";
    else if (rightSum > leftSum) actualTilt = "right";

    const checked = !!data.checked;
    const isExact = kind === "exact_slots";
    const slotLimit = isExact ? level.slot_limit : null;
    const slotOk = !isExact || rightItems.length === slotLimit;
    const diffOk = !isExact || !level.forbid_same_as_left || !sameMultiset(rightItems, level.left_pan);
    const nonEmptyOk = !level.goal.non_empty_right || (rightItems.length > 0 || (level.right_locked || []).length > 0);
    const solved = checked && actualTilt === "balanced" && nonEmptyOk && slotOk && diffOk;

    const visualTilt = checked ? actualTilt : (data.last_tilt || "balanced");
    const checks = [];
    if (isExact) {
      checks.push({ label: "Slots: " + rightItems.length + "/" + slotLimit, ok: slotOk });
      checks.push({ label: diffOk ? "Different mix" : "Same as left!", ok: diffOk && slotOk });
    } else {
      checks.push({ label: "Circles placed: " + rightItems.length, ok: solved });
      checks.push({ label: solved ? "Balanced!" : (checked ? "Try again!" : "Locked"), ok: solved });
    }

    let reason = "Predict first, then press Weigh!";
    if (solved) reason = isExact ? "Clever different mix — exact balance!" : "Spot-on prediction! Level balance!";
    else if (checked && actualTilt === "left") reason = "Left was heavier — too light!";
    else if (checked && actualTilt === "right") reason = "Right was heavier — too heavy!";

    return {
      family: "scales",
      kind: kind,
      left_weight: leftSum,
      right_weight: rightSum,
      actual_tilt: actualTilt,
      tilt: visualTilt,
      checked: checked,
      right_count: rightItems.length,
      slot_limit: slotLimit,
      slot_ok: slotOk,
      diff_ok: diffOk,
      same_as_left: isExact && !diffOk,
      checks: checks,
      solved: solved,
      reason: reason,
    };
  }

  function simulateRobot(level, program) {
    const dx = [0, 1, 0, -1];
    const dy = [-1, 0, 1, 0];
    const rockSet = new Set((level.rocks || []).map(function (c) { return c[0] + "," + c[1]; }));
    const starSet = new Set((level.stars || []).map(function (c) { return c[0] + "," + c[1]; }));
    const litSet = new Set();

    let x = level.start.x;
    let y = level.start.y;
    let dir = level.start.dir;
    const frames = [];

    for (let i = 0; i < program.length; i++) {
      const cmd = program[i];
      let event = "ok";
      if (cmd === "L") {
        dir = (dir + 3) % 4;
      } else if (cmd === "R") {
        dir = (dir + 1) % 4;
      } else if (cmd === "F") {
        const nx = x + dx[dir];
        const ny = y + dy[dir];
        if (nx < 0 || nx >= level.cols || ny < 0 || ny >= level.rows || rockSet.has(nx + "," + ny)) {
          event = "bonk";
        } else {
          x = nx;
          y = ny;
        }
      } else if (cmd === "LIT") {
        const key = x + "," + y;
        if (starSet.has(key)) {
          litSet.add(key);
          event = "lit";
        } else {
          event = "miss";
        }
      }
      frames.push({
        step: i,
        cmd: cmd,
        x: x,
        y: y,
        dir: dir,
        lit: Array.from(litSet),
        event: event,
      });
    }

    const solved = litSet.size === starSet.size && starSet.size > 0;
    return {
      frames: frames,
      lit: Array.from(litSet),
      total_stars: starSet.size,
      lit_count: litSet.size,
      solved: solved,
    };
  }

  function analyzeRobot(level, data) {
    const prog = data.program || [];
    const sim = simulateRobot(level, prog);
    return {
      family: "robot",
      lit_count: sim.lit_count,
      total_stars: sim.total_stars,
      cmd_count: prog.length,
      max_cmds: level.max_cmds,
      checks: [
        { label: "Stars lit: " + sim.lit_count + "/" + sim.total_stars, ok: sim.solved },
        { label: "Steps: " + prog.length + "/" + level.max_cmds, ok: prog.length <= level.max_cmds },
      ],
      solved: sim.solved,
      reason: sim.solved ? "Every star is glowing!" : "Press Run to test your route.",
    };
  }

  function analyzeSudoku(level, data) {
    const size = level.size;
    const boxR = level.box_r;
    const boxC = level.box_c;
    const grid = data.grid || level.given;
    const conflictSet = new Set();
    let filled = 0;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const val = grid[r][c];
        if (val < 0) continue;
        filled++;
        for (let k = 0; k < size; k++) {
          if (k !== c && grid[r][k] === val) {
            conflictSet.add(r + "," + c);
            conflictSet.add(r + "," + k);
          }
          if (k !== r && grid[k][c] === val) {
            conflictSet.add(r + "," + c);
            conflictSet.add(k + "," + c);
          }
        }
        const br = Math.floor(r / boxR) * boxR;
        const bc = Math.floor(c / boxC) * boxC;
        for (let rr = br; rr < br + boxR; rr++) {
          for (let cc = bc; cc < bc + boxC; cc++) {
            if ((rr !== r || cc !== c) && grid[rr][cc] === val) {
              conflictSet.add(r + "," + c);
              conflictSet.add(rr + "," + cc);
            }
          }
        }
      }
    }

    const total = size * size;
    const emptyCount = total - filled;
    const conflicts = Array.from(conflictSet).sort();
    const solved = emptyCount === 0 && conflicts.length === 0;

    return {
      family: "sudoku",
      filled: filled,
      total: total,
      empty_count: emptyCount,
      conflicts: conflicts,
      checks: [
        { label: "Filled: " + filled + "/" + total, ok: emptyCount === 0 },
        { label: "Conflicts: " + conflicts.length, ok: conflicts.length === 0 },
      ],
      solved: solved,
      reason: solved ? "Every row, column, and box is perfect!" : (conflicts.length ? "Oops, a duplicate crept in!" : "Keep filling the empty spots!"),
    };
  }

  // -------------------------------------------------------------------
  // On-the-fly procedural Sudoku generator (unique-solution verified)
  // -------------------------------------------------------------------
  const SUDOKU_THEMES = {
    4: {
      emoji: [
        { name: "Butterflies", symbols: ["🦋", "🐞", "🐝", "🐛"] },
        { name: "Little People", symbols: ["👧", "👦", "🧑‍🚀", "🧙"] },
        { name: "Pets & Friends", symbols: ["🐱", "🐶", "🐸", "🦊"] },
        { name: "Sweet Fruits", symbols: ["🍓", "🍌", "🍏", "🍇"] },
        { name: "Sky & Garden", symbols: ["☀️", "🌙", "🌈", "🌸"] },
        { name: "Zoom Vehicles", symbols: ["🚗", "🚀", "⛵", "🚂"] },
      ],
      letter: [{ name: "Letters A-D", symbols: ["A", "B", "C", "D"] }],
      number: [{ name: "Numbers 1-4", symbols: ["1", "2", "3", "4"] }],
    },
    6: {
      emoji: [
        { name: "Butterfly Garden", symbols: ["🦋", "🐞", "🐝", "🐌", "🌸", "🍄"] },
        { name: "Little People", symbols: ["👧", "👦", "👸", "🧙", "🧑‍🚀", "🤠"] },
        { name: "Animal Club", symbols: ["🐱", "🐶", "🐸", "🦊", "🐼", "🦁"] },
        { name: "Fruit Basket", symbols: ["🍓", "🍌", "🍏", "🍇", "🍊", "🍉"] },
      ],
      letter: [{ name: "Letters A-F", symbols: ["A", "B", "C", "D", "E", "F"] }],
      number: [{ name: "Numbers 1-6", symbols: ["1", "2", "3", "4", "5", "6"] }],
    },
    9: {
      emoji: [
        { name: "Nature Mix", symbols: ["🦋", "🌸", "🍄", "☀️", "🌙", "🌈", "🍀", "🍓", "⭐"] },
        { name: "Critter World", symbols: ["🐱", "🐶", "🐸", "🦊", "🐼", "🦁", "🐝", "🐞", "🐢"] },
      ],
      letter: [{ name: "Letters A-I", symbols: ["A", "B", "C", "D", "E", "F", "G", "H", "I"] }],
      number: [{ name: "Numbers 1-9", symbols: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] }],
    },
  };

  const SUDOKU_BLANK_RANGES = {
    4: { 1: [4, 6], 2: [7, 9], 3: [9, 10], 4: [10, 11], 5: [11, 12] },
    6: { 1: [8, 10], 2: [11, 14], 3: [14, 17], 4: [18, 21], 5: [21, 24] },
    9: { 1: [18, 24], 2: [25, 31], 3: [32, 37], 4: [38, 43], 5: [44, 50] },
  };

  const SUDOKU_TIERS = {
    1: { size: 4, label: "Warmup", maxLogic: 1, prefLogic: 1 },
    2: { size: 4, label: "Explorer", maxLogic: 2, prefLogic: 1 },
    3: { size: 6, label: "Thinker", maxLogic: 2, prefLogic: 2 },
    4: { size: 6, label: "Challenger", maxLogic: 2, prefLogic: 2 },
    5: { size: 9, label: "Master", maxLogic: 3, prefLogic: 2 },
  };

  function bitCount(x) {
    let n = x | 0;
    let c = 0;
    while (n) {
      n &= n - 1;
      c++;
    }
    return c;
  }

  function shuffleArr(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function randInt(lo, hi) {
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  }

  function generateSolvedSudoku(size, boxR, boxC) {
    const base = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        row.push(((r % boxR) * boxC + Math.floor(r / boxR) + c) % size);
      }
      base.push(row);
    }

    const symPerm = shuffleArr(Array.from({ length: size }, function (_, i) { return i; }));
    const numBands = Math.floor(size / boxR);
    const numStacks = Math.floor(size / boxC);

    const rowOrder = [];
    shuffleArr(Array.from({ length: numBands }, function (_, i) { return i; })).forEach(function (b) {
      shuffleArr(Array.from({ length: boxR }, function (_, i) { return b * boxR + i; })).forEach(function (r) {
        rowOrder.push(r);
      });
    });

    const colOrder = [];
    shuffleArr(Array.from({ length: numStacks }, function (_, i) { return i; })).forEach(function (s) {
      shuffleArr(Array.from({ length: boxC }, function (_, i) { return s * boxC + i; })).forEach(function (c) {
        colOrder.push(c);
      });
    });

    let out = rowOrder.map(function (r) {
      return colOrder.map(function (c) {
        return symPerm[base[r][c]];
      });
    });

    if (boxR === boxC && Math.random() < 0.5) {
      const tr = Array.from({ length: size }, function () { return new Array(size); });
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) tr[c][r] = out[r][c];
      }
      out = tr;
    }
    return out;
  }

  function countSudokuSolutions(grid, size, boxR, boxC, limit) {
    const lim = limit === undefined ? 2 : limit;
    const boxesPerRow = Math.floor(size / boxC);
    const fullMask = (1 << size) - 1;
    const rowM = new Array(size).fill(0);
    const colM = new Array(size).fill(0);
    const boxM = new Array(size).fill(0);
    const board = grid.map(function (row) { return row.slice(); });

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const v = board[r][c];
        if (v >= 0) {
          const bit = 1 << v;
          const b = Math.floor(r / boxR) * boxesPerRow + Math.floor(c / boxC);
          if ((rowM[r] & bit) || (colM[c] & bit) || (boxM[b] & bit)) return 0;
          rowM[r] |= bit;
          colM[c] |= bit;
          boxM[b] |= bit;
        }
      }
    }

    let found = 0;
    function solve() {
      if (found >= lim) return;
      let bestR = -1;
      let bestC = -1;
      let bestB = -1;
      let bestAvail = 0;
      let bestCnt = size + 1;

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (board[r][c] >= 0) continue;
          const b = Math.floor(r / boxR) * boxesPerRow + Math.floor(c / boxC);
          const avail = fullMask & ~(rowM[r] | colM[c] | boxM[b]);
          const cnt = bitCount(avail);
          if (cnt === 0) return;
          if (cnt < bestCnt) {
            bestCnt = cnt;
            bestR = r;
            bestC = c;
            bestB = b;
            bestAvail = avail;
            if (cnt === 1) break;
          }
        }
        if (bestCnt === 1) break;
      }

      if (bestR < 0) {
        found++;
        return;
      }

      let avail = bestAvail;
      while (avail && found < lim) {
        const bit = avail & -avail;
        avail ^= bit;
        const val = 31 - Math.clz32(bit);
        board[bestR][bestC] = val;
        rowM[bestR] |= bit;
        colM[bestC] |= bit;
        boxM[bestB] |= bit;
        solve();
        board[bestR][bestC] = -1;
        rowM[bestR] ^= bit;
        colM[bestC] ^= bit;
        boxM[bestB] ^= bit;
      }
    }

    solve();
    return found;
  }

  function gradeSudokuLogic(given, size, boxR, boxC) {
    const boxesPerRow = Math.floor(size / boxC);
    const fullMask = (1 << size) - 1;
    const board = given.map(function (row) { return row.slice(); });
    const rowM = new Array(size).fill(0);
    const colM = new Array(size).fill(0);
    const boxM = new Array(size).fill(0);
    let empty = 0;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const v = board[r][c];
        if (v >= 0) {
          const bit = 1 << v;
          const b = Math.floor(r / boxR) * boxesPerRow + Math.floor(c / boxC);
          rowM[r] |= bit;
          colM[c] |= bit;
          boxM[b] |= bit;
        } else {
          empty++;
        }
      }
    }

    function place(r, c, v) {
      const bit = 1 << v;
      const b = Math.floor(r / boxR) * boxesPerRow + Math.floor(c / boxC);
      board[r][c] = v;
      rowM[r] |= bit;
      colM[c] |= bit;
      boxM[b] |= bit;
      empty--;
    }

    let usedHidden = false;
    while (empty > 0) {
      let progress = false;

      // Pass 1: Naked Singles
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (board[r][c] >= 0) continue;
          const b = Math.floor(r / boxR) * boxesPerRow + Math.floor(c / boxC);
          const avail = fullMask & ~(rowM[r] | colM[c] | boxM[b]);
          const cnt = bitCount(avail);
          if (cnt === 0) return { solvedBySingles: false, usedHidden: usedHidden, maxStepDifficulty: 3 };
          if (cnt === 1) {
            place(r, c, 31 - Math.clz32(avail));
            progress = true;
          }
        }
      }
      if (progress) continue;

      // Pass 2: Hidden Singles (rows, columns, boxes)
      for (let v = 0; v < size && !progress; v++) {
        const bit = 1 << v;
        for (let r = 0; r < size && !progress; r++) {
          if (rowM[r] & bit) continue;
          let count = 0;
          let lastC = -1;
          for (let c = 0; c < size; c++) {
            if (board[r][c] >= 0) continue;
            const b = Math.floor(r / boxR) * boxesPerRow + Math.floor(c / boxC);
            if (!(colM[c] & bit) && !(boxM[b] & bit)) {
              count++;
              lastC = c;
            }
          }
          if (count === 1) {
            place(r, lastC, v);
            usedHidden = true;
            progress = true;
          }
        }
        for (let c = 0; c < size && !progress; c++) {
          if (colM[c] & bit) continue;
          let count = 0;
          let lastR = -1;
          for (let r = 0; r < size; r++) {
            if (board[r][c] >= 0) continue;
            const b = Math.floor(r / boxR) * boxesPerRow + Math.floor(c / boxC);
            if (!(rowM[r] & bit) && !(boxM[b] & bit)) {
              count++;
              lastR = r;
            }
          }
          if (count === 1) {
            place(lastR, c, v);
            usedHidden = true;
            progress = true;
          }
        }
        for (let b = 0; b < size && !progress; b++) {
          if (boxM[b] & bit) continue;
          const br = Math.floor(b / boxesPerRow) * boxR;
          const bc = (b % boxesPerRow) * boxC;
          let count = 0;
          let lastR = -1;
          let lastC = -1;
          for (let rr = br; rr < br + boxR; rr++) {
            for (let cc = bc; cc < bc + boxC; cc++) {
              if (board[rr][cc] >= 0) continue;
              if (!(rowM[rr] & bit) && !(colM[cc] & bit)) {
                count++;
                lastR = rr;
                lastC = cc;
              }
            }
          }
          if (count === 1) {
            place(lastR, lastC, v);
            usedHidden = true;
            progress = true;
          }
        }
      }

      if (!progress) {
        return { solvedBySingles: false, usedHidden: usedHidden, maxStepDifficulty: 3 };
      }
    }

    return { solvedBySingles: true, usedHidden: usedHidden, maxStepDifficulty: usedHidden ? 2 : 1 };
  }

  function carveUniqueSudoku(solved, size, boxR, boxC, targetBlanks) {
    const puzzle = solved.map(function (row) { return row.slice(); });
    const positions = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) positions.push([r, c]);
    }
    shuffleArr(positions);

    let removed = 0;
    let rejections = 0;
    const maxRejections = size === 9 ? 28 : 40;
    for (let i = 0; i < positions.length; i++) {
      if (removed >= targetBlanks) break;
      if (rejections >= maxRejections) break;
      const r = positions[i][0];
      const c = positions[i][1];
      const old = puzzle[r][c];
      puzzle[r][c] = -1;
      if (countSudokuSolutions(puzzle, size, boxR, boxC, 2) === 1) {
        removed++;
        rejections = 0;
      } else {
        puzzle[r][c] = old;
        rejections++;
      }
    }
    return { given: puzzle, blanks: removed };
  }

  function generateSudoku(opts) {
    const o = opts || {};
    const tier = Math.max(1, Math.min(5, Number(o.tier) || 1));
    const preset = SUDOKU_TIERS[tier];
    const size = (o.size === 4 || o.size === 6 || o.size === 9) ? o.size : preset.size;
    const boxR = size === 4 ? 2 : (size === 6 ? 2 : 3);
    const boxC = size === 4 ? 2 : 3;

    let symKind = o.symbolKind;
    if (symKind !== "emoji" && symKind !== "letter" && symKind !== "number") {
      if (tier <= 3) symKind = "emoji";
      else if (tier === 4) {
        const pool = ["emoji", "letter", "number"];
        symKind = pool[Math.floor(Math.random() * pool.length)];
      } else {
        symKind = Math.random() < 0.55 ? "number" : "letter";
      }
    }

    const themeList = SUDOKU_THEMES[size][symKind];
    const avoid = o.avoidTheme || "";
    const filtered = themeList.length > 1 ? themeList.filter(function (t) { return t.name !== avoid; }) : themeList;
    const theme = filtered[Math.floor(Math.random() * filtered.length)];

    const range = SUDOKU_BLANK_RANGES[size][tier];
    const targetBlanks = randInt(range[0], range[1]);

    let best = null;
    let bestScore = Infinity;
    const attempts = size === 9 ? 5 : 8;

    for (let a = 0; a < attempts; a++) {
      const solved = generateSolvedSudoku(size, boxR, boxC);
      const carved = carveUniqueSudoku(solved, size, boxR, boxC, targetBlanks);
      if (carved.blanks < Math.max(2, Math.floor(range[0] * 0.6))) continue;
      if (countSudokuSolutions(carved.given, size, boxR, boxC, 2) !== 1) continue;

      const grade = gradeSudokuLogic(carved.given, size, boxR, boxC);
      const blankGap = Math.abs(carved.blanks - targetBlanks);
      const logicGap = Math.abs(grade.maxStepDifficulty - preset.prefLogic);
      const overHardPenalty = grade.maxStepDifficulty > preset.maxLogic ? 8 : 0;
      const score = blankGap + logicGap * 2.5 + overHardPenalty;

      if (score < bestScore) {
        bestScore = score;
        best = { solved: solved, given: carved.given, blanks: carved.blanks, grade: grade };
        if (blankGap === 0 && overHardPenalty === 0 && grade.maxStepDifficulty === preset.prefLogic) break;
      }
    }

    if (!best) {
      const fallbackSolved = generateSolvedSudoku(size, boxR, boxC);
      const fallbackCarved = carveUniqueSudoku(fallbackSolved, size, boxR, boxC, Math.max(3, range[0]));
      const fallbackGrade = gradeSudokuLogic(fallbackCarved.given, size, boxR, boxC);
      best = { solved: fallbackSolved, given: fallbackCarved.given, blanks: fallbackCarved.blanks, grade: fallbackGrade };
    }

    const kindWord = symKind === "emoji" ? "picture" : (symKind === "letter" ? "letter" : "number");
    const gradeLabel = best.grade.maxStepDifficulty === 1
      ? "Singles"
      : (best.grade.maxStepDifficulty === 2 ? "Hidden Singles" : "Deep Logic");

    return {
      id: "su_gen_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
      procedural: true,
      module: "sudoku",
      family: "sudoku",
      difficulty: tier,
      size: size,
      box_r: boxR,
      box_c: boxC,
      symbols: theme.symbols.slice(),
      symbol_kind: symKind,
      theme_name: theme.name,
      given: best.given,
      blanks: best.blanks,
      logic_grade: best.grade.maxStepDifficulty,
      logic_label: gradeLabel,
      title: theme.name + " " + size + "×" + size + " (" + preset.label + ")",
      short_title: "🎲",
      bot_role: "calm",
      prompt_text: "Fill every empty spot so each row, column, and " + boxR + "×" + boxC + " box has one of each " + kindWord + "!",
      parent_why:
        "Freshly generated " + size + "×" + size + " Sudoku with a proven unique solution (" +
        best.blanks + " blanks · " + gradeLabel + ").",
      parent_questions: [
        "Which row, column, or box has only ONE missing spot right now?",
        "Where can this " + kindWord + " go inside this " + boxR + "×" + boxC + " box?",
      ],
      parent_tip: "Use the generator bar above anytime for a brand-new board, size, or difficulty!",
      solution: { grid: best.solved },
    };
  }

  // -------------------------------------------------------------------
  // Spatial Geometry & 3D Verification Helpers (Tangrams, Rotate, 3D)
  // -------------------------------------------------------------------
  const NORMAL_LABELS = {
    "0,0,-1": "Bottom",
    "0,0,1": "Top",
    "0,1,0": "Front",
    "0,-1,0": "Back",
    "1,0,0": "Right",
    "-1,0,0": "Left",
  };

  function cellKey(x, y) {
    return x + "," + y;
  }

  function parseCellKey(k) {
    const parts = String(k).split(",");
    return [Number(parts[0]), Number(parts[1])];
  }

  function normalizeCells(cells) {
    if (!cells || !cells.length) return [];
    let minX = Infinity;
    let minY = Infinity;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i][0] < minX) minX = cells[i][0];
      if (cells[i][1] < minY) minY = cells[i][1];
    }
    return cells
      .map(function (c) { return [c[0] - minX, c[1] - minY]; })
      .sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  }

  function rotateCellsCW(cells, times) {
    let cur = cells.map(function (c) { return [c[0], c[1]]; });
    const t = ((times || 0) % 4 + 4) % 4;
    for (let k = 0; k < t; k++) {
      cur = cur.map(function (c) { return [-c[1], c[0]]; });
    }
    return normalizeCells(cur);
  }

  function rotatePointWithCellsCW(cells, pt, times) {
    const t = ((times || 0) % 4 + 4) % 4;
    let cur = cells.map(function (c) { return [c[0], c[1]]; });
    let p = pt ? [pt[0], pt[1]] : null;
    for (let k = 0; k < t; k++) {
      cur = cur.map(function (c) { return [-c[1], c[0]]; });
      if (p) p = [-p[1], p[0]];
    }
    let minX = Infinity;
    let minY = Infinity;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i][0] < minX) minX = cur[i][0];
      if (cur[i][1] < minY) minY = cur[i][1];
    }
    return {
      cells: cur
        .map(function (c) { return [c[0] - minX, c[1] - minY]; })
        .sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; }),
      anchor: p ? [p[0] - minX, p[1] - minY] : null,
    };
  }

  function mirrorCellsX(cells) {
    return normalizeCells(cells.map(function (c) { return [-c[0], c[1]]; }));
  }

  function mirrorPointWithCellsX(cells, pt) {
    const flipped = cells.map(function (c) { return [-c[0], c[1]]; });
    const p = pt ? [-pt[0], pt[1]] : null;
    let minX = Infinity;
    let minY = Infinity;
    for (let i = 0; i < flipped.length; i++) {
      if (flipped[i][0] < minX) minX = flipped[i][0];
      if (flipped[i][1] < minY) minY = flipped[i][1];
    }
    return {
      cells: flipped
        .map(function (c) { return [c[0] - minX, c[1] - minY]; })
        .sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; }),
      anchor: p ? [p[0] - minX, p[1] - minY] : null,
    };
  }

  function cellsKey(cells) {
    return normalizeCells(cells).map(function (c) { return c[0] + "," + c[1]; }).join("|");
  }

  function isChiral(cells) {
    const rotKeys = new Set();
    for (let r = 0; r < 4; r++) rotKeys.add(cellsKey(rotateCellsCW(cells, r)));
    return !rotKeys.has(cellsKey(mirrorCellsX(cells)));
  }

  function getBoundingBox(cells) {
    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i][0] > maxX) maxX = cells[i][0];
      if (cells[i][1] > maxY) maxY = cells[i][1];
    }
    return { w: maxX + 1, h: maxY + 1 };
  }

  function placePieceCells(piece, rot, ox, oy) {
    return rotateCellsCW(piece.base_cells, rot).map(function (c) { return [ox + c[0], oy + c[1]]; });
  }

  function cubeKey(x, y, z) {
    return x + "," + y + "," + z;
  }

  function validateGravity(cubes) {
    if (!cubes || !cubes.length) return false;
    const set = new Set(cubes.map(function (c) { return cubeKey(c[0], c[1], c[2]); }));
    if (set.size !== cubes.length) return false;
    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];
      if (c[0] < 0 || c[1] < 0 || c[2] < 0) return false;
      if (c[2] > 0 && !set.has(cubeKey(c[0], c[1], c[2] - 1))) return false;
    }
    return true;
  }

  function cubeFaceTris(x, y, z) {
    const u = x - y;
    const v = x + y - 2 * z;
    return {
      top_L: (3 * u - 1) + "," + (3 * v - 6),
      top_R: (3 * u + 1) + "," + (3 * v - 6),
      left_T: (3 * u - 2) + "," + (3 * v - 3),
      left_B: (3 * u - 1) + "," + (3 * v),
      right_T: (3 * u + 2) + "," + (3 * v - 3),
      right_B: (3 * u + 1) + "," + (3 * v),
    };
  }

  function floorDiamondTris(x, y) {
    const u = x - y;
    const v = x + y + 2;
    return [(3 * u - 1) + "," + (3 * v - 6), (3 * u + 1) + "," + (3 * v - 6)];
  }

  function renderIsoFrontMap(cubes) {
    const front = {};
    const sorted = (cubes || []).slice().sort(function (a, b) {
      return (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]) || a[0] - b[0] || a[1] - b[1];
    });
    for (let i = 0; i < sorted.length; i++) {
      const c = sorted[i];
      const tris = cubeFaceTris(c[0], c[1], c[2]);
      const keys = Object.keys(tris);
      for (let k = 0; k < keys.length; k++) {
        front[tris[keys[k]]] = { x: c[0], y: c[1], z: c[2], face: keys[k] };
      }
    }
    return front;
  }

  function countVisibleVsHidden(cubes) {
    const front = renderIsoFrontMap(cubes);
    const visSet = new Set();
    Object.keys(front).forEach(function (tk) {
      const f = front[tk];
      visSet.add(cubeKey(f.x, f.y, f.z));
    });
    const visible = [];
    const hidden = [];
    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];
      if (visSet.has(cubeKey(c[0], c[1], c[2]))) visible.push(c);
      else hidden.push(c);
    }
    return {
      total: cubes.length,
      visibleCount: visible.length,
      hiddenCount: hidden.length,
      visible: visible,
      hidden: hidden,
    };
  }

  function isUnambiguousCubeTower(cubes, gridSize) {
    if (!validateGravity(cubes)) return false;
    const gs = gridSize || 3;
    const cSet = new Set(cubes.map(function (c) { return cubeKey(c[0], c[1], c[2]); }));
    const heights = {};
    const nonEmpty = [];
    for (let x = 0; x < gs; x++) {
      for (let y = 0; y < gs; y++) {
        let h = 0;
        while (cSet.has(cubeKey(x, y, h))) h++;
        heights[cellKey(x, y)] = h;
        if (h > 0) nonEmpty.push([x, y]);
      }
    }
    if (!nonEmpty.length) return false;

    const colSet = new Set(nonEmpty.map(function (p) { return cellKey(p[0], p[1]); }));
    const seen = new Set();
    const queue = [nonEmpty[0]];
    seen.add(cellKey(nonEmpty[0][0], nonEmpty[0][1]));
    while (queue.length > 0) {
      const cur = queue.shift();
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let d = 0; d < dirs.length; d++) {
        const nk = cellKey(cur[0] + dirs[d][0], cur[1] + dirs[d][1]);
        if (colSet.has(nk) && !seen.has(nk)) {
          seen.add(nk);
          queue.push([cur[0] + dirs[d][0], cur[1] + dirs[d][1]]);
        }
      }
    }
    if (seen.size !== colSet.size) return false;

    const front = renderIsoFrontMap(cubes);
    for (let x = 0; x < gs; x++) {
      for (let y = 0; y < gs; y++) {
        const h = heights[cellKey(x, y)];
        if (h > 0) {
          const tcTris = cubeFaceTris(x, y, h - 1);
          const fL = front[tcTris.top_L];
          const fR = front[tcTris.top_R];
          if (
            !fL || fL.x !== x || fL.y !== y || fL.z !== h - 1 ||
            !fR || fR.x !== x || fR.y !== y || fR.z !== h - 1
          ) return false;
        } else {
          const fTris = floorDiamondTris(x, y);
          if (front[fTris[0]] || front[fTris[1]]) return false;
        }
        const candTris = cubeFaceTris(x, y, h);
        const candKeys = Object.keys(candTris);
        let visibleAdd = false;
        for (let k = 0; k < candKeys.length; k++) {
          const cur = front[candTris[candKeys[k]]];
          if (!cur || (x + y + h) > (cur.x + cur.y + cur.z)) {
            visibleAdd = true;
            break;
          }
        }
        if (!visibleAdd) return false;
      }
    }

    const visSet = new Set();
    Object.keys(front).forEach(function (tk) {
      const f = front[tk];
      visSet.add(cubeKey(f.x, f.y, f.z));
    });
    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];
      if (!visSet.has(cubeKey(c[0], c[1], c[2]))) {
        if (!cSet.has(cubeKey(c[0], c[1], c[2] + 1))) return false;
      }
    }
    return true;
  }

  function projectCubes(cubes, view, gridSize) {
    let maxZ = 0;
    for (let i = 0; i < cubes.length; i++) {
      if (cubes[i][2] > maxZ) maxZ = cubes[i][2];
    }
    const cols = gridSize;
    const rows = view === "top" ? gridSize : Math.max(gridSize, maxZ + 1);
    const filledSet = new Set();
    for (let i = 0; i < cubes.length; i++) {
      const x = cubes[i][0];
      const y = cubes[i][1];
      const z = cubes[i][2];
      const c = view === "side" ? (gridSize - 1 - y) : x;
      const r = view === "top" ? y : (rows - 1 - z);
      filledSet.add(cellKey(c, r));
    }
    return { cols: cols, rows: rows, cells: Array.from(filledSet).sort() };
  }

  function neg3(v) { return [-v[0], -v[1], -v[2]]; }
  function vecKey(v) { return v[0] + "," + v[1] + "," + v[2]; }

  function simulateCubeNet(cells) {
    if (!Array.isArray(cells) || cells.length !== 6) {
      return { valid: false, connected: false, faceMap: {}, overlaps: 0 };
    }
    const norm = normalizeCells(cells);
    const byKey = {};
    for (let i = 0; i < norm.length; i++) {
      const k = cellKey(norm[i][0], norm[i][1]);
      if (byKey[k]) return { valid: false, connected: false, faceMap: {}, overlaps: 1 };
      byKey[k] = norm[i];
    }
    const startKey = cellKey(norm[0][0], norm[0][1]);
    const queue = [{ x: norm[0][0], y: norm[0][1], right: [1, 0, 0], down: [0, 1, 0], normal: [0, 0, -1] }];
    const visited = {};
    const seenNormals = {};
    let overlaps = 0;
    const faceMap = {};
    visited[startKey] = true;

    while (queue.length > 0) {
      const cur = queue.shift();
      const k = cellKey(cur.x, cur.y);
      const nk = vecKey(cur.normal);
      if (seenNormals[nk]) overlaps++;
      else seenNormals[nk] = true;
      faceMap[k] = { normal: cur.normal, label: NORMAL_LABELS[nk] || nk };

      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let d = 0; d < dirs.length; d++) {
        const dx = dirs[d][0];
        const dy = dirs[d][1];
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const nKey = cellKey(nx, ny);
        if (!byKey[nKey] || visited[nKey]) continue;
        visited[nKey] = true;
        let nr;
        let nd;
        let nn;
        if (dx === 1) { nr = cur.normal; nd = cur.down; nn = neg3(cur.right); }
        else if (dx === -1) { nr = neg3(cur.normal); nd = cur.down; nn = cur.right; }
        else if (dy === 1) { nr = cur.right; nd = cur.normal; nn = neg3(cur.down); }
        else { nr = cur.right; nd = neg3(cur.normal); nn = cur.down; }
        queue.push({ x: nx, y: ny, right: nr, down: nd, normal: nn });
      }
    }
    const connected = Object.keys(visited).length === 6;
    const valid = connected && Object.keys(seenNormals).length === 6 && overlaps === 0;
    return { valid: valid, connected: connected, faceMap: faceMap, overlaps: overlaps };
  }

  function createSpatialInitialData(level) {
    if (level.mode === "polyomino") {
      const placements = {};
      const trayRots = {};
      (level.pieces || []).forEach(function (p) {
        placements[p.id] = null;
        trayRots[p.id] = (level.initial_tray_rots && level.initial_tray_rots[p.id]) || 0;
      });
      if (level.initial_placements) {
        Object.keys(level.initial_placements).forEach(function (pid) {
          const val = level.initial_placements[pid];
          placements[pid] = val ? { x: val.x, y: val.y, rot: val.rot || 0 } : null;
        });
      }
      return { placements: placements, trayRots: trayRots };
    }
    if (level.mode === "rotation") return { picked_id: null, wrong_ids: [] };
    if (level.mode === "cubes") {
      if (level.subkind === "blueprint") return { user_grid: [] };
      return { guess: null, wrong_guesses: [] };
    }
    if (level.mode === "nets") {
      if (level.subkind === "opposite_face") return { picked_cell: null, wrong_cells: [] };
      return { picked_id: null, wrong_ids: [] };
    }
    return {};
  }

  function analyzeSpatial(level, data) {
    if (level.mode === "polyomino") {
      const targetSet = new Set(level.target_cells.map(function (c) { return cellKey(c[0], c[1]); }));
      const placements = (data && data.placements) || {};
      const occCount = {};
      const outOfBounds = [];
      const pieceCellsMap = {};
      let placedCount = 0;

      for (let i = 0; i < level.pieces.length; i++) {
        const piece = level.pieces[i];
        const pl = placements[piece.id];
        if (!pl) continue;
        placedCount++;
        const abs = placePieceCells(piece, pl.rot || 0, pl.x, pl.y);
        pieceCellsMap[piece.id] = abs;
        for (let j = 0; j < abs.length; j++) {
          const k = cellKey(abs[j][0], abs[j][1]);
          occCount[k] = (occCount[k] || 0) + 1;
          if (!targetSet.has(k)) outOfBounds.push(abs[j]);
        }
      }
      const missing = [];
      level.target_cells.forEach(function (c) {
        if ((occCount[cellKey(c[0], c[1])] || 0) < 1) missing.push(c);
      });
      const overlaps = [];
      Object.keys(occCount).forEach(function (k) {
        if (occCount[k] >= 2) overlaps.push(parseCellKey(k));
      });
      const solved = placedCount === level.pieces.length && missing.length === 0 && outOfBounds.length === 0 && overlaps.length === 0;
      const checks = [
        { label: "Placed: " + placedCount + "/" + level.pieces.length, ok: placedCount === level.pieces.length },
        { label: "Gaps: " + missing.length, ok: missing.length === 0 },
      ];
      if (overlaps.length > 0) checks.push({ label: "Overlaps: " + overlaps.length, ok: false, over: true });
      if (outOfBounds.length > 0) checks.push({ label: "Outside: " + outOfBounds.length, ok: false, over: true });
      return {
        solved: solved,
        placedCount: placedCount,
        totalPieces: level.pieces.length,
        missing: missing,
        outOfBounds: outOfBounds,
        overlaps: overlaps,
        pieceCellsMap: pieceCellsMap,
        checks: checks,
      };
    }

    if (level.mode === "rotation") {
      const pickedId = data ? data.picked_id : null;
      const wrongIds = data && Array.isArray(data.wrong_ids) ? data.wrong_ids : [];
      const correctOpt = (level.options || []).find(function (o) { return o.is_correct; });
      const solved = !!(correctOpt && pickedId === correctOpt.id);
      const dirSym = level.turn_dir === "ccw" ? "↺" : "↻";
      const dirShort = level.turn_dir === "ccw" ? "CCW" : "CW";
      const rotLbl = level.target_hour
        ? (dirSym + " 12 → " + level.target_hour + " " + dirShort)
        : ("Turn: " + level.angle_deg + "° CW");
      const checks = [{ label: rotLbl, ok: solved }];
      if (wrongIds.length > 0) checks.push({ label: "Tries: " + (wrongIds.length + (solved ? 1 : 0)), ok: false });
      return { solved: solved, pickedId: pickedId, correctId: correctOpt ? correctOpt.id : null, wrongCount: wrongIds.length, checks: checks };
    }

    if (level.mode === "cubes") {
      if (level.subkind === "blueprint") {
        const proj = projectCubes(level.cubes, level.view || "top", level.grid_size || 3);
        const targetSet = new Set(proj.cells);
        const userSet = new Set(data && Array.isArray(data.user_grid) ? data.user_grid : []);
        let extra = 0;
        let missing = 0;
        userSet.forEach(function (k) { if (!targetSet.has(k)) extra++; });
        targetSet.forEach(function (k) { if (!userSet.has(k)) missing++; });
        const solved = extra === 0 && missing === 0 && targetSet.size > 0;
        const checks = [{ label: "Painted: " + userSet.size + "/" + targetSet.size, ok: solved, over: userSet.size > targetSet.size }];
        if (extra > 0) checks.push({ label: "Extra: " + extra, ok: false, over: true });
        return { solved: solved, subkind: "blueprint", targetCount: targetSet.size, userCount: userSet.size, extraCount: extra, missingCount: missing, checks: checks };
      }
      const total = level.cubes.length;
      const guess = data && typeof data.guess === "number" ? data.guess : null;
      const wrongGuesses = data && Array.isArray(data.wrong_guesses) ? data.wrong_guesses : [];
      const solved = guess === total;
      const checks = [{ label: solved ? ("Exact: " + total + " blocks") : "Count all blocks", ok: solved }];
      if (solved && level.hidden_count > 0) checks.push({ label: level.hidden_count + " hidden!", ok: true });
      if (wrongGuesses.length > 0 && !solved) checks.push({ label: "Tries: " + wrongGuesses.length, ok: false });
      return { solved: solved, subkind: "count", total: total, guess: guess, wrongCount: wrongGuesses.length, checks: checks };
    }

    if (level.mode === "nets") {
      if (level.subkind === "opposite_face") {
        const pickedKey = data ? data.picked_cell : null;
        const wrongCells = data && Array.isArray(data.wrong_cells) ? data.wrong_cells : [];
        const folded = simulateCubeNet(level.cells);
        const starKey = cellKey(level.star_cell[0], level.star_cell[1]);
        const starFace = folded.faceMap[starKey];
        const targetNormalKey = starFace ? vecKey(neg3(starFace.normal)) : null;
        let oppKey = null;
        Object.keys(folded.faceMap).forEach(function (k) {
          if (targetNormalKey && vecKey(folded.faceMap[k].normal) === targetNormalKey) oppKey = k;
        });
        const solved = !!(oppKey && pickedKey === oppKey);
        const checks = [{ label: "Opposite to ⭐", ok: solved }];
        if (wrongCells.length > 0) checks.push({ label: "Mistakes: " + wrongCells.length, ok: false });
        return { solved: solved, subkind: "opposite_face", oppositeKey: oppKey, starKey: starKey, faceMap: folded.faceMap, wrongCount: wrongCells.length, checks: checks };
      }
      const pickedId = data ? data.picked_id : null;
      const wrongIds = data && Array.isArray(data.wrong_ids) ? data.wrong_ids : [];
      const correctOpt = (level.options || []).find(function (o) { return o.is_correct; });
      const solved = !!(correctOpt && pickedId === correctOpt.id);
      const checks = [{ label: level.subkind === "pick_broken" ? "Spot 1 broken net" : "Spot 1 valid net", ok: solved }];
      if (wrongIds.length > 0) checks.push({ label: "Mistakes: " + wrongIds.length, ok: false });
      return { solved: solved, subkind: level.subkind, pickedId: pickedId, correctId: correctOpt ? correctOpt.id : null, wrongCount: wrongIds.length, checks: checks };
    }
    return { solved: false, checks: [] };
  }

  function analyze(level, data) {
    if (level.family === "matchsticks") return analyzeMatchsticks(level, data);
    if (level.family === "symmetry") return analyzeSymmetry(level, data);
    if (level.family === "scales") return analyzeScales(level, data);
    if (level.family === "sudoku") return analyzeSudoku(level, data);
    if (level.family === "robot") return analyzeRobot(level, data);
    if (level.family === "spatial") return analyzeSpatial(level, data);
    return { solved: false, checks: [], reason: "" };
  }

  global.HomeEngine = {
    MODULES: MODULES,
    SHAPE_LABELS: SHAPE_LABELS,
    isSourceCell: isSourceCell,
    computeMirrorTargets: computeMirrorTargets,
    getLevelsForModule: getLevelsForModule,
    getLevelById: getLevelById,
    createInitialData: createInitialData,
    getTransformRule: getTransformRule,
    sameMultiset: sameMultiset,
    analyze: analyze,
    simulateRobot: simulateRobot,
    makeFullGridEdges: makeFullGridEdges,
    getValidMatchEdges: getValidMatchEdges,
    SEG_NAMES: SEG_NAMES,
    SEG_DIGITS: SEG_DIGITS,
    decodeEquationEdges: decodeEquationEdges,
    triEdgeEndpoints: triEdgeEndpoints,
    generateSudoku: generateSudoku,
    countSudokuSolutions: countSudokuSolutions,
    gradeSudokuLogic: gradeSudokuLogic,
    cellKey: cellKey,
    parseCellKey: parseCellKey,
    normalizeCells: normalizeCells,
    rotateCellsCW: rotateCellsCW,
    rotatePointWithCellsCW: rotatePointWithCellsCW,
    mirrorCellsX: mirrorCellsX,
    mirrorPointWithCellsX: mirrorPointWithCellsX,
    cellsKey: cellsKey,
    isChiral: isChiral,
    getBoundingBox: getBoundingBox,
    placePieceCells: placePieceCells,
    validateGravity: validateGravity,
    countVisibleVsHidden: countVisibleVsHidden,
    isUnambiguousCubeTower: isUnambiguousCubeTower,
    projectCubes: projectCubes,
    simulateCubeNet: simulateCubeNet,
  };
})(window);
