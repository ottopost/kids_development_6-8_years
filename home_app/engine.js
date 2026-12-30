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
    { id: "reading_en", icon: "🔤", title: "Reading EN" },
    { id: "reading_ru", icon: "📖", title: "Reading RU" },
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

  function getValidMatchEdges(level) {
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
      reading_en: [],
      reading_ru: [],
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
        attempts: 0,
        notice: "",
      };
    }
    if (level.family === "sudoku") return { grid: clone(level.given) };
    if (level.family === "robot") return { program: level.initial_program.slice() };
    if (level.family === "reading_ru") {
      const k = level.kind;
      if (k === "ru_letter_hunt") return { chosen: null, wrong: [] };
      if (k === "ru_syllable_build") return { slots: level.target_syllables.map(function () { return null; }) };
      if (k === "ru_word_match") return { chosen_art: null, revealed: false };
      if (k === "ru_word_chain") return { letters: level.start_word.split(""), active_index: level.focus_index };
      if (k === "ru_clumsy_fix") return { chosen_word: null };
      if (k === "ru_stress_hunt") return { stress_index: null };
      if (k === "ru_read_do") return { placed: {} };
    }
    if (level.family === "reading_en") {
      const k = level.kind;
      if (k === "en_sound_blend") return { chosen_art: null, blended: false, slider: -1 };
      if (k === "en_magic_e") return { has_e: level.action !== "add_e" };
      if (k === "en_pattern_build") return { chosen: null };
      if (k === "en_heart_words") return { chosen: null };
      if (k === "en_clumsy_fix") return { chosen_word: null };
      if (k === "en_read_do") return { placed: {} };
    }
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
    const edgeSet = new Set(data.edges || []);
    const initSet = new Set(level.initial_edges || []);
    const isTri = level.grid_type === "tri";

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
    const added = [];
    edgeSet.forEach(function (e) { if (!initSet.has(e)) added.push(e); });
    const removed = [];
    initSet.forEach(function (e) { if (!edgeSet.has(e)) removed.push(e); });

    const goal = level.goal;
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
      checks.push({ label: "Removed: " + removed.length + "/" + goal.exact_removed, ok: rOk });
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
    if (goal.max_loose_sticks !== undefined) {
      const lOk = looseSticks.length <= goal.max_loose_sticks;
      ok = ok && lOk;
      checks.push({ label: "Loose: " + looseSticks.length, ok: lOk });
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

  function analyzeReadDo(level, data, lang) {
    const placed = (data && data.placed) || {};
    const req = level.required || {};
    const reqKeys = Object.keys(req);
    let right = 0;
    reqKeys.forEach(function (itemId) {
      if (placed[itemId] === req[itemId]) right++;
    });
    let extraWrong = 0;
    Object.keys(placed).forEach(function (itemId) {
      if (placed[itemId] && !Object.prototype.hasOwnProperty.call(req, itemId)) extraWrong++;
    });
    const solved = right === reqKeys.length && extraWrong === 0;
    const isRu = lang === "ru";
    return {
      family: "reading_" + lang,
      kind: level.kind,
      checks: [
        { label: (isRu ? "OK: " : "Placed: ") + right + "/" + reqKeys.length, ok: right === reqKeys.length },
        { label: (isRu ? "Extra: " : "Extra: ") + extraWrong, ok: extraWrong === 0 },
      ],
      solved: solved,
      reason: isRu
        ? (solved ? "All placed right!" : "Re-read and check every spot.")
        : (solved ? "Awesome! You acted out the story perfectly!" : "Re-read the story carefully and check every spot."),
    };
  }

  function analyzeReadingRu(level, data) {
    const k = level.kind;
    if (k === "ru_letter_hunt") {
      const ok = data.chosen === level.answer;
      return {
        family: "reading_ru", kind: k, solved: ok,
        checks: [{ label: ok ? "OK!" : "?", ok: ok }],
        reason: ok ? level.word : "",
      };
    }
    if (k === "ru_syllable_build") {
      const slots = data.slots || [];
      const target = level.target_syllables || [];
      const filled = slots.filter(function (s) { return !!s; }).length;
      const ok = slots.length === target.length && target.every(function (t, i) { return slots[i] === t; });
      return {
        family: "reading_ru", kind: k, solved: ok,
        checks: [{ label: filled + "/" + target.length, ok: filled === target.length }, { label: ok ? "OK!" : "...", ok: ok }],
        reason: ok ? level.word : "",
      };
    }
    if (k === "ru_word_match") {
      const ok = data.chosen_art === level.answer_art;
      return {
        family: "reading_ru", kind: k, solved: ok,
        checks: [{ label: ok ? "OK!" : "?", ok: ok }],
        reason: ok ? level.display_word : "",
      };
    }
    if (k === "ru_word_chain") {
      const cur = (data.letters || level.start_word.split("")).join("");
      const ok = cur === level.target_word;
      return {
        family: "reading_ru", kind: k, current_word: cur, solved: ok,
        checks: [{ label: ok ? cur : cur + " -> " + level.target_word, ok: ok }],
        reason: ok ? level.start_word + " -> " + level.target_word : "",
      };
    }
    if (k === "ru_clumsy_fix") {
      const ok = data.chosen_word === level.answer;
      return {
        family: "reading_ru", kind: k, solved: ok,
        checks: [{ label: ok ? "OK!" : "?", ok: ok }],
        reason: ok ? level.answer : "",
      };
    }
    if (k === "ru_stress_hunt") {
      const ok = data.stress_index === level.target_vowel_index;
      return {
        family: "reading_ru", kind: k, solved: ok,
        checks: [{ label: ok ? "OK!" : "?", ok: ok }],
        reason: ok ? level.word : "",
      };
    }
    if (k === "ru_read_do") return analyzeReadDo(level, data, "ru");
    return { family: "reading_ru", kind: k, checks: [], solved: false, reason: "" };
  }

  function analyzeReadingEn(level, data) {
    const k = level.kind;
    if (k === "en_sound_blend") {
      const ok = data.chosen_art === level.answer_art;
      return {
        family: "reading_en", kind: k, solved: ok,
        checks: [{ label: ok ? "Matched!" : "Blend & choose", ok: ok }],
        reason: ok ? "Awesome! You blended " + level.word + "!" : "Slide across the sound buttons and try again.",
      };
    }
    if (k === "en_magic_e") {
      const ok = level.action === "add_e" ? !!data.has_e : !data.has_e;
      return {
        family: "reading_en", kind: k, solved: ok,
        checks: [{ label: ok ? "Magic E set!" : (level.action === "add_e" ? "Add Magic E" : "Remove Magic E"), ok: ok }],
        reason: ok ? "Sparkle! You made " + level.target_word + "!" : "Try dragging the glowing 'e' wand!",
      };
    }
    if (k === "en_pattern_build") {
      const ok = data.chosen === level.answer;
      return {
        family: "reading_en", kind: k, solved: ok,
        checks: [{ label: ok ? "Team matched!" : "Pick vowel team", ok: ok }],
        reason: ok ? "Brilliant! You built " + level.word + "!" : "Listen to the vowel sound in the middle.",
      };
    }
    if (k === "en_heart_words") {
      const ok = data.chosen === level.answer;
      return {
        family: "reading_en", kind: k, solved: ok,
        checks: [{ label: ok ? "Heart word built!" : "Fill tricky part", ok: ok }],
        reason: ok ? "You mastered '" + level.word + "'!" : "Look for the tricky heart letters.",
      };
    }
    if (k === "en_clumsy_fix") {
      const ok = data.chosen_word === level.answer;
      return {
        family: "reading_en", kind: k, solved: ok,
        checks: [{ label: ok ? "Bug fixed!" : "Fix bot's word", ok: ok }],
        reason: ok ? "Nice catch! It's '" + level.answer + "'!" : "Read the whole sentence carefully.",
      };
    }
    if (k === "en_read_do") return analyzeReadDo(level, data, "en");
    return { family: "reading_en", kind: k, checks: [], solved: false, reason: "" };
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

  function analyze(level, data) {
    if (level.family === "matchsticks") return analyzeMatchsticks(level, data);
    if (level.family === "symmetry") return analyzeSymmetry(level, data);
    if (level.family === "scales") return analyzeScales(level, data);
    if (level.family === "sudoku") return analyzeSudoku(level, data);
    if (level.family === "robot") return analyzeRobot(level, data);
    if (level.family === "reading_ru") return analyzeReadingRu(level, data);
    if (level.family === "reading_en") return analyzeReadingEn(level, data);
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
    triEdgeEndpoints: triEdgeEndpoints,
    generateSudoku: generateSudoku,
    countSudokuSolutions: countSudokuSolutions,
    gradeSudokuLogic: gradeSudokuLogic,
  };
})(window);
