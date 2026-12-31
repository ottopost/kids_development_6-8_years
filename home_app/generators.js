/* Endless On-the-Fly Procedural Puzzle Generators for Logic Lab (Ages 6-8)
 * Pure Vanilla JS, zero external dependencies, 100% English, 100% offline.
 * Covers all 5 logic modules: matchsticks, symmetry, scales, sudoku, robot.
 * Reading modules (reading_en, reading_ru) remain structured 50-level tracks.
 * Exposes window.PuzzleGen and window.StarEconomy.
 */
(function (global) {
  "use strict";

  const LOGIC_MODULES = ["matchsticks", "symmetry", "scales", "sudoku", "robot", "spatial"];

  const STAR_BASE = {
    1: 2,
    2: 3,
    3: 4,
    4: 5,
    5: 6,
  };

  function getNextStarReward(moduleId, tier, segmentCounts) {
    const t = Math.max(1, Math.min(5, Number(tier) || 1));
    const base = STAR_BASE[t] || 2;
    const key = moduleId + ":" + t;
    const count = (segmentCounts && segmentCounts[key]) ? Number(segmentCounts[key]) : 0;
    return Math.max(1, base - Math.max(0, count));
  }

  global.StarEconomy = {
    STAR_BASE: STAR_BASE,
    getNextStarReward: getNextStarReward,
  };

  function E() { return global.HomeEngine; }

  function randInt(lo, hi) {
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function sample(arr, k) {
    return shuffle(arr).slice(0, Math.min(k, arr.length));
  }

  function uid(prefix) {
    return prefix + "_gen_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
  }

  function uniqueSorted(list) {
    return Array.from(new Set(list)).sort();
  }

  // -------------------------------------------------------------------
  // 1. SYMMETRY / MIRRORS GENERATOR (v, h, v+h, d + optional Clumsy Bot)
  // -------------------------------------------------------------------
  function genSymSource(axes, cols, rows, count, connected) {
    if (axes.length === 1 && axes[0] === "d") {
      const pool = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (y < x) pool.push([x, y]);
        }
      }
      if (connected) {
        const chosen = new Set();
        const near = pool.filter(function (p) { return p[0] - p[1] === 1; });
        if (near.length) {
          const s = pick(near);
          chosen.add(s[0] + "," + s[1]);
        }
        let guard = 0;
        while (chosen.size < count && guard < 240) {
          guard++;
          const arr = Array.from(chosen).map(function (k) { return k.split(",").map(Number); });
          const base = pick(arr);
          const dir = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
          const nx = base[0] + dir[0];
          const ny = base[1] + dir[1];
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && ny < nx) {
            chosen.add(nx + "," + ny);
          }
        }
        const sp = randInt(0, cols - 1);
        chosen.add(sp + "," + sp);
        return Array.from(chosen).map(function (k) { return k.split(",").map(Number); })
          .sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
      }
      return sample(pool, count).sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
    }

    const hasV = axes.indexOf("v") >= 0;
    const hasH = axes.indexOf("h") >= 0;
    const maxX = hasV ? Math.floor(cols / 2) : cols;
    const maxY = hasH ? Math.floor(rows / 2) : rows;
    const pool = [];
    for (let y = 0; y < maxY; y++) {
      for (let x = 0; x < maxX; x++) pool.push([x, y]);
    }
    if (connected) {
      const chosen = new Set();
      const sx = hasV ? maxX - 1 : randInt(Math.min(1, maxX - 1), Math.max(0, maxX - 2));
      const sy = hasH ? maxY - 1 : randInt(Math.min(1, maxY - 1), Math.max(0, maxY - 2));
      chosen.add(sx + "," + sy);
      let guard = 0;
      while (chosen.size < count && guard < 240) {
        guard++;
        const arr = Array.from(chosen).map(function (k) { return k.split(",").map(Number); });
        const base = pick(arr);
        const dir = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
        const nx = base[0] + dir[0];
        const ny = base[1] + dir[1];
        if (nx >= 0 && nx < maxX && ny >= 0 && ny < maxY) {
          chosen.add(nx + "," + ny);
        }
      }
      return Array.from(chosen).map(function (k) { return k.split(",").map(Number); })
        .sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
    }
    return sample(pool, count).sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  }

  function generateSymmetry(opts) {
    const o = opts || {};
    const tier = Math.max(1, Math.min(5, Number(o.tier) || 1));
    const eng = E();

    const axesChoice = o.axes || "auto";
    let axes;
    if (axesChoice === "v") axes = ["v"];
    else if (axesChoice === "h") axes = ["h"];
    else if (axesChoice === "vh") axes = ["v", "h"];
    else if (axesChoice === "d") axes = ["d"];
    else {
      if (tier === 1) axes = ["v"];
      else if (tier === 2) axes = Math.random() < 0.55 ? ["v"] : ["h"];
      else if (tier === 3) axes = Math.random() < 0.55 ? ["h"] : ["v", "h"];
      else if (tier === 4) axes = Math.random() < 0.55 ? ["v", "h"] : ["d"];
      else axes = Math.random() < 0.5 ? ["v", "h"] : ["d"];
    }

    const isVH = axes.length === 2;
    const isDiag = axes.length === 1 && axes[0] === "d";
    const cols = tier >= 5 ? (isDiag ? 6 : 8) : (tier === 4 && !isDiag && Math.random() < 0.5 ? 8 : (tier === 1 && !isVH && !isDiag && Math.random() < 0.5 ? 4 : 6));
    const rows = cols;

    let count;
    if (isVH) count = tier <= 3 ? randInt(3, 5) : (tier === 4 ? randInt(4, 6) : randInt(5, 8));
    else if (isDiag) count = tier <= 3 ? randInt(4, 5) : (tier === 4 ? randInt(5, 7) : randInt(6, 9));
    else if (cols === 4) count = randInt(3, 5);
    else count = tier <= 2 ? randInt(4, 6) : (tier <= 3 ? randInt(5, 8) : randInt(7, 10));

    const connected = tier < 5 || Math.random() < 0.65;
    const bugMode = o.bugMode === true || o.bugMode === false
      ? o.bugMode
      : Math.random() < (0.28 + tier * 0.03);
    const numBugs = tier <= 1 ? 1 : (tier <= 3 ? randInt(1, 2) : (tier === 4 ? randInt(2, 3) : randInt(2, 4)));

    const sourceCells = genSymSource(axes, cols, rows, count, connected);
    const targets = eng.computeMirrorTargets(sourceCells, axes, cols, rows);
    const targetSet = new Set(targets.map(function (c) { return c[0] + "," + c[1]; }));

    let initUser = [];
    let bugCount = 0;
    if (bugMode && targets.length >= 2) {
      const emptyPool = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (!eng.isSourceCell(x, y, axes, cols, rows) && !targetSet.has(x + "," + y)) {
            emptyPool.push([x, y]);
          }
        }
      }
      const nMiss = Math.min(targets.length - 1, Math.max(1, Math.ceil(numBugs / 2)));
      const nExtra = Math.min(emptyPool.length, Math.max(0, numBugs - nMiss));
      const missing = sample(targets, nMiss);
      const extra = nExtra > 0 ? sample(emptyPool, nExtra) : [];
      const missSet = new Set(missing.map(function (c) { return c[0] + "," + c[1]; }));
      initUser = targets.filter(function (c) { return !missSet.has(c[0] + "," + c[1]); })
        .concat(extra)
        .sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
      bugCount = missing.length + extra.length;
    }

    const modeKey = axes.join("+");
    const modeName = {
      "v": "vertical mirror",
      "h": "water mirror",
      "v+h": "double-mirror kaleidoscope",
      "d": "diagonal mirror",
    }[modeKey];
    const titlePrefix = {
      "v": "Mirror",
      "h": "Water Reflection",
      "v+h": "Kaleidoscope",
      "d": "Diagonal Flip",
    }[modeKey];
    const whyMap = {
      "v": "Left-right reflection and distance counting from a vertical axis.",
      "h": "Top-bottom reflection breaks left-right habits and builds mental flipping.",
      "v+h": "Composition of two perpendicular reflections (bottom-right flips TWICE!).",
      "d": "Diagonal reflection — swapping (x, y) to (y, x) is pure coordinate geometry!",
    };

    const isClumsy = bugCount > 0;
    const lvl = {
      id: uid("s"),
      procedural: true,
      module: "symmetry",
      family: "symmetry",
      difficulty: tier,
      axes: axes,
      cols: cols,
      rows: rows,
      source_cells: sourceCells,
      initial_user_cells: initUser,
      goal: { exact_mirror: true },
      bot_role: isClumsy ? "clumsy" : "calm",
      title: (isClumsy ? "Fix Bot's " : "") + titlePrefix + " " + cols + "×" + rows,
      short_title: "🎲",
      prompt_text: isClumsy
        ? "Clumsy Bot tried the " + modeName + " and made " + bugCount + " mistake" + (bugCount !== 1 ? "s" : "") + "! Spot and fix them all."
        : "Build the exact reflection across the " + modeName + "!",
      parent_why: whyMap[modeKey],
      parent_questions: [
        "Which tile is closest to the mirror line?",
        "How can you check your reflection one row or corner at a time?",
      ],
      parent_tip: "Holding a pencil right along the dashed mirror line makes distance counting click immediately!",
      solution: { user_cells: targets },
    };

    // Safety fallback if random bugs accidentally cancelled out
    if (eng.analyze(lvl, { user_cells: lvl.initial_user_cells }).solved) {
      lvl.initial_user_cells = [];
      lvl.bot_role = "calm";
      lvl.prompt_text = "Build the exact reflection across the " + modeName + "!";
    }
    return lvl;
  }

  // -------------------------------------------------------------------
  // 2. SCALES GENERATOR (all 6 anti-guessing mechanics)
  // -------------------------------------------------------------------
  function sumW(list, w) {
    let s = 0;
    for (let i = 0; i < list.length; i++) s += (w[list[i]] || 0);
    return s;
  }

  function permutations(arr) {
    if (arr.length <= 1) return [arr.slice()];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const rest = arr.slice(0, i).concat(arr.slice(i + 1));
      permutations(rest).forEach(function (p) {
        out.push([arr[i]].concat(p));
      });
    }
    return out;
  }

  function countOrderSolutions(shapes, comps) {
    const perms = permutations(shapes);
    const sols = [];
    for (let p = 0; p < perms.length; p++) {
      const perm = perms[p];
      const pos = {};
      perm.forEach(function (s, i) { pos[s] = i; });
      let ok = true;
      for (let i = 0; i < comps.length; i++) {
        const c = comps[i];
        const l = pos[c.left[0]];
        const r = pos[c.right[0]];
        if (c.tilt === "left" && !(l > r)) { ok = false; break; }
        if (c.tilt === "right" && !(r > l)) { ok = false; break; }
      }
      if (ok) sols.push(perm);
    }
    return sols;
  }

  function verifyTransformSolvable(lvl) {
    let left = lvl.left_pan.slice();
    let right = lvl.right_pan.slice();
    const rules = lvl.rules || {};
    for (let step = 0; step < 30; step++) {
      if (left.length === 1 && left[0] === "gift" && right.every(function (s) { return s === "circle"; }) && right.length === lvl.gift_weight) {
        return true;
      }
      // Cancel twin if present on both pans
      let cancelled = false;
      for (let i = 0; i < left.length; i++) {
        const sh = left[i];
        if (sh === "gift") continue;
        const j = right.indexOf(sh);
        if (j >= 0) {
          left.splice(i, 1);
          right.splice(j, 1);
          cancelled = true;
          break;
        }
      }
      if (cancelled) continue;
      // Swap first expandable shape
      let swapped = false;
      for (let i = 0; i < left.length; i++) {
        const sh = left[i];
        if (rules[sh]) {
          left.splice.apply(left, [i, 1].concat(rules[sh]));
          swapped = true;
          break;
        }
      }
      if (swapped) continue;
      for (let i = 0; i < right.length; i++) {
        const sh = right[i];
        if (rules[sh]) {
          right.splice.apply(right, [i, 1].concat(rules[sh]));
          swapped = true;
          break;
        }
      }
      if (!swapped) return false;
    }
    return false;
  }

  function genScaleOrder(tier) {
    const allShapes = ["circle", "triangle", "square", "star"];
    const n = tier <= 1 ? 3 : 4;
    const shapes = n === 3 ? sample(allShapes, 3) : allShapes.slice();
    const trueOrder = shuffle(shapes);
    const weights = {};
    trueOrder.forEach(function (sh, i) { weights[sh] = i + 1; });

    // Chain comparisons guarantee unique order; randomly add 1 extra comparison on higher tiers for distraction/checking
    const comps = [];
    for (let i = 0; i < trueOrder.length - 1; i++) {
      const lighter = trueOrder[i];
      const heavier = trueOrder[i + 1];
      if (Math.random() < 0.5) comps.push({ left: [heavier], right: [lighter], tilt: "left" });
      else comps.push({ left: [lighter], right: [heavier], tilt: "right" });
    }
    if (tier >= 4 && Math.random() < 0.45 && trueOrder.length >= 4) {
      const lighter = trueOrder[0];
      const heavier = trueOrder[2];
      comps.push(Math.random() < 0.5
        ? { left: [heavier], right: [lighter], tilt: "left" }
        : { left: [lighter], right: [heavier], tilt: "right" });
    }
    const shuffledComps = shuffle(comps);
    const sols = countOrderSolutions(shapes, shuffledComps);
    return {
      id: uid("b"),
      procedural: true,
      module: "scales",
      family: "scales",
      kind: "order",
      difficulty: tier,
      title: "Shape Lineup (" + n + " shapes)",
      short_title: "🎲",
      weights: weights,
      clues: [],
      shapes: shapes,
      comparisons: shuffledComps,
      goal: { order_light_to_heavy: true },
      bot_role: "calm",
      prompt_text: "Look at the tilted scales! Line the shapes up from lightest to heaviest.",
      parent_why: "Transitive ordering: linking pairwise comparisons builds pure deductive reasoning.",
      parent_questions: [
        "Which shape sank down? That side is heavier!",
        "If A is heavier than B, and B is heavier than C, who is the heaviest of all?",
      ],
      parent_tip: "Ask your child to check every single tilted scale after placing the shapes!",
      solution: { order: sols[0] || trueOrder },
    };
  }

  function genScaleLockedWeigh(tier) {
    const tri = tier <= 1 ? 2 : randInt(2, 3);
    const sq = tri + randInt(1, tier >= 3 ? 3 : 2);
    const st = sq + randInt(1, tier >= 4 ? 3 : 2);
    const weights = { circle: 1, triangle: tri, square: sq, star: st };

    let clues;
    let leftPan;
    let rightLocked = [];
    if (tier <= 1) {
      clues = [{ left: ["triangle"], right: repeat("circle", tri) }];
      leftPan = ["triangle", "triangle"];
    } else if (tier === 2) {
      clues = [
        { left: ["triangle"], right: repeat("circle", tri) },
        { left: ["square"], right: ["triangle"].concat(repeat("circle", sq - tri)) },
      ];
      leftPan = Math.random() < 0.5 ? ["square"] : ["triangle", "circle"];
    } else if (tier === 3) {
      clues = [
        { left: ["triangle"], right: repeat("circle", tri) },
        { left: ["square"], right: ["triangle", "circle"].concat(repeat("circle", Math.max(0, sq - tri - 1))) },
      ];
      leftPan = ["square", "triangle"];
      rightLocked = ["circle"];
    } else {
      clues = [
        { left: ["triangle"], right: repeat("circle", tri) },
        { left: ["square"], right: ["triangle"].concat(repeat("circle", sq - tri)) },
        { left: ["star"], right: ["square"].concat(repeat("circle", st - sq)) },
      ];
      leftPan = tier === 4 ? ["star", "circle"] : ["star", "triangle"];
      rightLocked = Math.random() < 0.5 ? ["circle", "circle"] : ["triangle"];
      if (sumW(leftPan, weights) - sumW(rightLocked, weights) < 2) rightLocked = ["circle"];
    }

    const needed = sumW(leftPan, weights) - sumW(rightLocked, weights);
    return {
      id: uid("b"),
      procedural: true,
      module: "scales",
      family: "scales",
      kind: "locked_weigh",
      difficulty: tier,
      title: "Predict & Weigh",
      short_title: "🎲",
      weights: weights,
      clues: clues,
      left_pan: leftPan,
      right_locked: rightLocked,
      initial_right_pan: [],
      palette: ["circle"],
      goal: { balanced: true, non_empty_right: true },
      bot_role: "calm",
      prompt_text: clues.length === 1
        ? "The beam is locked! Count in your head, place circles, then press Weigh!"
        : "Read the clues from top to bottom! Place your circles, then press Weigh!",
      parent_why: "Predict-before-weigh eliminates mindless +1 clicking and trains mental substitution.",
      parent_questions: [
        "Before pressing Weigh, tell me out loud why you picked that exact number!",
        "If the right side sinks too low, did we put too many circles or too few?",
      ],
      parent_tip: "Use the weight packs (1, 2, or 3 circles) once you know the total!",
      solution: { right_pan: repeat("circle", needed) },
    };
  }

  function repeat(item, count) {
    const out = [];
    for (let i = 0; i < count; i++) out.push(item);
    return out;
  }

  function genScaleBroken(tier) {
    const tri = randInt(2, 3);
    const sq = tri + randInt(1, 2);
    const weights = { circle: 1, triangle: tri, square: sq, star: sq + 2 };
    const clues = [
      { left: ["triangle"], right: repeat("circle", tri) },
      { left: ["square"], right: ["triangle"].concat(repeat("circle", sq - tri)) },
    ];
    const pools = ["circle", "triangle", "square"];
    const candidates = [];
    const liarIdx = randInt(0, 2);

    for (let i = 0; i < 3; i++) {
      let left = [];
      let right = [];
      let guard = 0;
      while (guard < 40) {
        guard++;
        left = [pick(pools)];
        if (tier >= 3 && Math.random() < 0.7) left.push(pick(pools));
        right = [pick(pools)];
        if (Math.random() < 0.8) right.push(pick(pools));
        if (left.join(",") !== right.join(",")) break;
      }
      const lw = sumW(left, weights);
      const rw = sumW(right, weights);
      const trueTilt = lw === rw ? "balanced" : (lw > rw ? "left" : "right");
      let shownTilt = trueTilt;
      if (i === liarIdx) {
        const wrongOpts = ["balanced", "left", "right"].filter(function (t) { return t !== trueTilt; });
        shownTilt = pick(wrongOpts);
      }
      candidates.push({ left: left, right: right, tilt: shownTilt });
    }

    return {
      id: uid("b"),
      procedural: true,
      module: "scales",
      family: "scales",
      kind: "broken_scale",
      difficulty: tier,
      title: "Spot the Lying Scale",
      short_title: "🎲",
      weights: weights,
      clues: clues,
      candidates: candidates,
      goal: { find_lying_scale: true },
      bot_role: "calm",
      prompt_text: "Two scales below tell the truth, and ONE is broken! Tap the lying scale.",
      parent_why: "Contradiction hunting trains kids to verify claims against known rules.",
      parent_questions: [
        "Use the green check-mark rules on top: how many circles is each side worth?",
        "Why can't this tilt be true at the same time as the clues?",
      ],
      parent_tip: "Check each scale one by one like a detective!",
      solution: { broken_index: liarIdx },
    };
  }

  function genScaleExactSlots(tier) {
    const tri = 2;
    const sq = randInt(3, 4);
    const st = sq + randInt(1, 2);
    const weights = { circle: 1, triangle: tri, square: sq, star: st };
    const clues = [
      { left: ["triangle"], right: repeat("circle", tri) },
      { left: ["square"], right: ["triangle"].concat(repeat("circle", sq - tri)) },
    ];
    const palette = ["circle", "triangle", "square", "star"];
    const slotLimit = tier >= 4 ? 3 : (Math.random() < 0.5 ? 2 : 3);

    // Search for two DIFFERENT multisets with equal total weight (one length 2, one length slotLimit)
    const combos = [];
    function build(cur, minIdx, targetLen) {
      if (cur.length === targetLen) {
        combos.push(cur.slice());
        return;
      }
      for (let i = minIdx; i < palette.length; i++) {
        cur.push(palette[i]);
        build(cur, i, targetLen);
        cur.pop();
      }
    }
    build([], 0, slotLimit);
    const leftPool = [];
    buildLeft([], 0, slotLimit === 2 ? 2 : randInt(2, 3));
    function buildLeft(cur, minIdx, targetLen) {
      if (cur.length === targetLen) {
        leftPool.push(cur.slice());
        return;
      }
      for (let i = minIdx; i < palette.length; i++) {
        cur.push(palette[i]);
        buildLeft(cur, i, targetLen);
        cur.pop();
      }
    }

    const pairs = [];
    for (let i = 0; i < leftPool.length; i++) {
      const lp = leftPool[i];
      const lw = sumW(lp, weights);
      const lpKey = lp.slice().sort().join(",");
      for (let j = 0; j < combos.length; j++) {
        const rp = combos[j];
        if (sumW(rp, weights) === lw && rp.slice().sort().join(",") !== lpKey) {
          pairs.push({ left: lp, right: rp });
        }
      }
    }
    const chosen = pairs.length ? pick(pairs) : { left: ["square", "circle"], right: ["triangle", "triangle"] };
    return {
      id: uid("b"),
      procedural: true,
      module: "scales",
      family: "scales",
      kind: "exact_slots",
      difficulty: tier,
      title: "Exact Slots (" + slotLimit + " shapes)",
      short_title: "🎲",
      weights: weights,
      clues: clues,
      left_pan: chosen.left,
      right_locked: [],
      initial_right_pan: [],
      slot_limit: chosen.right.length,
      forbid_same_as_left: true,
      palette: palette,
      goal: { balanced: true, exact_slots: chosen.right.length, forbid_same_as_left: true },
      bot_role: "calm",
      prompt_text: "Fill all " + chosen.right.length + " slots with a DIFFERENT mix that weighs the same as the left pan!",
      parent_why: "Constrained composition teaches equivalent substitutions and number decomposition.",
      parent_questions: [
        "How many circles is the left pan worth? Split that total into the exact number of slots!",
        "Can you swap one big shape for two smaller ones?",
      ],
      parent_tip: "Copying the left pan is blocked so kids discover a clever new combination!",
      solution: { right_pan: chosen.right },
    };
  }

  function genScaleTransform(tier) {
    const tri = randInt(2, 3);
    const sq = tri + 1;
    const weights = { circle: 1, triangle: tri, square: sq, star: sq + 2 };
    const rules = { triangle: repeat("circle", tri) };
    if (tier >= 3) rules.square = ["triangle", "circle"];
    if (tier >= 5) rules.star = ["square", "circle", "circle"];

    for (let attempt = 0; attempt < 20; attempt++) {
      const giftW = randInt(tier <= 2 ? 2 : 3, tier >= 4 ? 7 : 5);
      const extras = tier <= 2 ? ["circle"] : (tier === 3 ? ["triangle"] : sample(["circle", "triangle", "square"], randInt(1, 2)));
      const leftPan = ["gift"].concat(extras);
      const totalRightW = giftW + sumW(extras, weights);

      // Build right pan using big shapes + circles that equals totalRightW
      const rightPan = [];
      let rem = totalRightW;
      if (rules.square && rem >= sq && Math.random() < 0.7) { rightPan.push("square"); rem -= sq; }
      if (rem >= tri && Math.random() < 0.8) { rightPan.push("triangle"); rem -= tri; }
      while (rem > 0) { rightPan.push("circle"); rem--; }
      // Ensure rightPan contains at least one shared twin with leftPan extras
      const twin = extras[0];
      if (rightPan.indexOf(twin) < 0 && sumW(rightPan, weights) >= weights[twin]) {
        continue;
      }

      const lvl = {
        id: uid("b"),
        procedural: true,
        module: "scales",
        family: "scales",
        kind: "transform",
        difficulty: tier,
        title: "Mystery Gift Algebra",
        short_title: "🎲",
        weights: weights,
        rules: rules,
        clues: Object.keys(rules).map(function (sh) { return { left: [sh], right: rules[sh] }; }),
        gift_weight: giftW,
        left_pan: leftPan,
        right_pan: rightPan,
        goal: { isolate_gift: true },
        bot_role: "calm",
        prompt_text: "Leave the Gift Box all alone with only circles on the right! Drag to Swap or Cancel.",
        parent_why: "DragonBox-style visual algebra: isolate the unknown without letters or formulas.",
        parent_questions: [
          "Are any shapes exact twins on both sides? Canceling twins keeps the scale balanced!",
          "If we unpack one big shape into smaller ones, does the weight stay equal?",
        ],
        parent_tip: "Drag matching shapes onto each other to cancel them in a puff of sparkles!",
        solution: { gift_weight: giftW, left_pan: ["gift"], right_pan: repeat("circle", giftW) },
      };
      if (verifyTransformSolvable(lvl)) return lvl;
    }

    // Guaranteed clean fallback
    return {
      id: uid("b"),
      procedural: true,
      module: "scales",
      family: "scales",
      kind: "transform",
      difficulty: tier,
      title: "Mystery Gift Algebra",
      short_title: "🎲",
      weights: { circle: 1, triangle: 2, square: 3, star: 4 },
      rules: { triangle: ["circle", "circle"] },
      clues: [{ left: ["triangle"], right: ["circle", "circle"] }],
      gift_weight: 3,
      left_pan: ["gift", "circle"],
      right_pan: ["triangle", "circle", "circle"],
      goal: { isolate_gift: true },
      bot_role: "calm",
      prompt_text: "Leave the Gift Box all alone with only circles on the right! Drag to Swap or Cancel.",
      parent_why: "DragonBox-style visual algebra: isolate the unknown without letters or formulas.",
      parent_questions: [
        "Which twin sits on both pans right now?",
        "What happens if you unpack the triangle using the top rule?",
      ],
      parent_tip: "Drag matching shapes onto each other to cancel them!",
      solution: { gift_weight: 3, left_pan: ["gift"], right_pan: ["circle", "circle", "circle"] },
    };
  }

  function genScaleFindHeavy(tier) {
    let balls = 3;
    let maxW = 1;
    if (tier === 2) { balls = randInt(4, 5); maxW = 2; }
    else if (tier === 3) { balls = randInt(6, 7); maxW = 2; }
    else if (tier === 4) { balls = randInt(8, 9); maxW = 2; }
    else if (tier >= 5) { balls = randInt(10, 12); maxW = 3; }
    const heavyIdx = randInt(0, balls - 1);
    return {
      id: uid("b"),
      procedural: true,
      module: "scales",
      family: "scales",
      kind: "find_heavy",
      difficulty: tier,
      title: "Heavy Ball Hunt (" + balls + " balls)",
      short_title: "🎲",
      weights: {},
      clues: [],
      ball_count: balls,
      max_weighings: maxW,
      default_heavy_index: heavyIdx,
      goal: { find_heavy_ball: true },
      bot_role: "calm",
      prompt_text: "One of the " + balls + " balls is heavier! Find it in at most " + maxW + " weighing" + (maxW > 1 ? "s" : "") + ".",
      parent_why: "Information theory for kids: one weighing splits the balls into 3 clues (left, right, or off-scale!).",
      parent_questions: [
        "What do we learn even if the two pans balance perfectly?",
        "Split the balls into groups — which group stays off the scale?",
      ],
      parent_tip: "Every weighing gives you a free clue in the log below.",
      solution: { default_heavy_index: heavyIdx },
    };
  }

  function generateScales(opts) {
    const o = opts || {};
    const tier = Math.max(1, Math.min(5, Number(o.tier) || 1));
    const kindOpt = o.kind || "auto";
    const tierPools = {
      1: ["order", "locked_weigh", "find_heavy"],
      2: ["order", "locked_weigh", "broken_scale", "find_heavy"],
      3: ["order", "locked_weigh", "broken_scale", "exact_slots", "transform", "find_heavy"],
      4: ["broken_scale", "exact_slots", "transform", "find_heavy", "locked_weigh"],
      5: ["transform", "find_heavy", "exact_slots", "broken_scale"],
    };
    const kind = (kindOpt && kindOpt !== "auto") ? kindOpt : pick(tierPools[tier]);
    if (kind === "order") return genScaleOrder(tier);
    if (kind === "locked_weigh") return genScaleLockedWeigh(tier);
    if (kind === "broken_scale") return genScaleBroken(tier);
    if (kind === "exact_slots") return genScaleExactSlots(tier);
    if (kind === "transform") return genScaleTransform(tier);
    return genScaleFindHeavy(tier);
  }

  // -------------------------------------------------------------------
  // 3. LIGHTBOT / ROBOT GENERATOR (exact BFS shortest path)
  // -------------------------------------------------------------------
  function bfsRobotSolution(cols, rows, start, rocks, stars) {
    const dx = [0, 1, 0, -1];
    const dy = [-1, 0, 1, 0];
    const rockSet = new Set(rocks.map(function (c) { return c[0] + "," + c[1]; }));
    const starIdx = {};
    stars.forEach(function (c, i) { starIdx[c[0] + "," + c[1]] = i; });
    const fullMask = (1 << stars.length) - 1;

    const startKey = start.x + "," + start.y + "," + start.dir + ",0";
    const visited = new Set([startKey]);
    const queue = [{ x: start.x, y: start.y, dir: start.dir, mask: 0, cmds: [] }];
    let head = 0;
    const maxNodes = 14000;

    while (head < queue.length && head < maxNodes) {
      const cur = queue[head++];
      if (cur.mask === fullMask) return cur.cmds;

      // Try LIT first if standing on an unlit star
      const posKey = cur.x + "," + cur.y;
      if (starIdx[posKey] !== undefined) {
        const bit = 1 << starIdx[posKey];
        if (!(cur.mask & bit)) {
          const nmask = cur.mask | bit;
          const nk = cur.x + "," + cur.y + "," + cur.dir + "," + nmask;
          if (!visited.has(nk)) {
            visited.add(nk);
            queue.push({ x: cur.x, y: cur.y, dir: cur.dir, mask: nmask, cmds: cur.cmds.concat(["LIT"]) });
          }
          continue;
        }
      }

      // Forward
      const nx = cur.x + dx[cur.dir];
      const ny = cur.y + dy[cur.dir];
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !rockSet.has(nx + "," + ny)) {
        const nk = nx + "," + ny + "," + cur.dir + "," + cur.mask;
        if (!visited.has(nk)) {
          visited.add(nk);
          queue.push({ x: nx, y: ny, dir: cur.dir, mask: cur.mask, cmds: cur.cmds.concat(["F"]) });
        }
      }
      // Turns
      [3, 1].forEach(function (delta) {
        const nd = (cur.dir + delta) % 4;
        const cmd = delta === 3 ? "L" : "R";
        const nk = cur.x + "," + cur.y + "," + nd + "," + cur.mask;
        if (!visited.has(nk)) {
          visited.add(nk);
          queue.push({ x: cur.x, y: cur.y, dir: nd, mask: cur.mask, cmds: cur.cmds.concat([cmd]) });
        }
      });
    }
    return null;
  }

  function mutateProgramForBug(sol, numBugs) {
    const prog = sol.slice();
    const turnIdxs = [];
    prog.forEach(function (c, i) { if (c === "L" || c === "R") turnIdxs.push(i); });
    if (numBugs === 1) {
      if (prog[prog.length - 1] === "LIT" && Math.random() < 0.45) {
        return prog.slice(0, -1);
      }
      if (turnIdxs.length) {
        const ti = pick(turnIdxs);
        prog[ti] = prog[ti] === "L" ? "R" : "L";
        return prog;
      }
      return prog.slice(0, -1);
    }
    if (turnIdxs.length >= 2 && Math.random() < 0.5) {
      sample(turnIdxs, 2).forEach(function (ti) {
        prog[ti] = prog[ti] === "L" ? "R" : "L";
      });
      return prog;
    }
    if (turnIdxs.length && prog[prog.length - 1] === "LIT") {
      const ti = pick(turnIdxs);
      prog[ti] = prog[ti] === "L" ? "R" : "L";
      return prog.slice(0, -1);
    }
    return prog.slice(0, -1);
  }

  function generateRobot(opts) {
    const o = opts || {};
    const tier = Math.max(1, Math.min(5, Number(o.tier) || 1));
    const eng = E();
    const cols = tier <= 2 ? 4 : (tier <= 4 ? 5 : 6);
    const rows = tier <= 1 ? 4 : (tier <= 3 ? 4 : 5);
    const numStars = tier <= 1 ? 1 : (tier <= 2 ? randInt(1, 2) : (tier <= 4 ? randInt(2, 3) : 3));
    const numRocks = tier <= 1 ? randInt(1, 2) : (tier <= 2 ? randInt(2, 3) : (tier <= 4 ? randInt(3, 5) : randInt(5, 7)));
    const minLen = [0, 3, 5, 7, 10, 12][tier];
    const maxLen = [0, 7, 10, 14, 18, 22][tier];

    const wantBug = o.bugMode === true || (o.bugMode !== false && Math.random() < 0.35);

    for (let attempt = 0; attempt < 35; attempt++) {
      const cells = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) cells.push([x, y]);
      }
      const picked = shuffle(cells);
      const startPt = picked[0];
      const start = { x: startPt[0], y: startPt[1], dir: randInt(0, 3) };
      const stars = picked.slice(1, 1 + numStars);
      const rocks = picked.slice(1 + numStars, 1 + numStars + numRocks);

      const sol = bfsRobotSolution(cols, rows, start, rocks, stars);
      if (!sol || sol.length < minLen || sol.length > maxLen) continue;

      let initProg = [];
      let isClumsy = false;
      if (wantBug) {
        const mutated = mutateProgramForBug(sol, tier >= 4 ? 2 : 1);
        if (mutated.length >= 2 && !eng.simulateRobot({ cols: cols, rows: rows, start: start, rocks: rocks, stars: stars }, mutated).solved) {
          initProg = mutated;
          isClumsy = true;
        }
      }

      const maxCmds = Math.max(sol.length + 4, initProg.length + 2, 8);
      return {
        id: uid("bot"),
        procedural: true,
        module: "robot",
        family: "robot",
        difficulty: tier,
        title: (isClumsy ? "Debug Bot Route " : "Robot Course ") + cols + "×" + rows,
        short_title: "🎲",
        cols: cols,
        rows: rows,
        start: start,
        rocks: rocks,
        stars: stars,
        initial_program: initProg,
        max_cmds: maxCmds,
        bot_role: isClumsy ? "clumsy" : "calm",
        prompt_text: isClumsy
          ? "Clumsy Bot wrote a buggy program! Find the mistake and light every star."
          : "Guide the robot around the rocks and light up all " + stars.length + " star" + (stars.length > 1 ? "s" : "") + "!",
        parent_why: "Planning ahead, mental simulation, and debugging exact instructions.",
        parent_questions: [
          "Stand up facing the same way as the robot — which way is YOUR left?",
          "Try running halfway first to see where the robot lands!",
        ],
        parent_tip: "Tapping a block in the program lets you replace it in-place or remove it with ×.",
        solution: { program: sol },
      };
    }

    // Guaranteed clean fallback course
    const fbStart = { x: 0, y: 1, dir: 1 };
    const fbStars = [[3, 1]];
    const fbRocks = [[1, 0], [2, 2]];
    const fbSol = ["F", "F", "F", "LIT"];
    return {
      id: uid("bot"),
      procedural: true,
      module: "robot",
      family: "robot",
      difficulty: tier,
      title: "Robot Warmup",
      short_title: "🎲",
      cols: 4,
      rows: 3,
      start: fbStart,
      rocks: fbRocks,
      stars: fbStars,
      initial_program: wantBug ? ["F", "F", "LIT"] : [],
      max_cmds: 8,
      bot_role: wantBug ? "clumsy" : "calm",
      prompt_text: wantBug
        ? "Clumsy Bot stopped one step early! Add the missing step."
        : "Guide the robot straight ahead and light up the star!",
      parent_why: "Planning ahead and counting exact steps before hitting Run.",
      parent_questions: ["How many steps away is the star?"],
      parent_tip: "Tapping a block lets you replace or delete it.",
      solution: { program: fbSol },
    };
  }

  // -------------------------------------------------------------------
  // 4. MATCHSTICKS GENERATOR (square, 45-deg diag, 60-deg tri)
  // -------------------------------------------------------------------
  function sqEdges(x, y, s) {
    const out = [];
    for (let dx = 0; dx < s; dx++) {
      out.push("h:" + (x + dx) + "," + y);
      out.push("h:" + (x + dx) + "," + (y + s));
    }
    for (let dy = 0; dy < s; dy++) {
      out.push("v:" + x + "," + (y + dy));
      out.push("v:" + (x + s) + "," + (y + dy));
    }
    return out;
  }

  function triEdges(kind, q, r) {
    if (kind === "d") return ["a:" + q + "," + r, "b:" + q + "," + r, "c:" + q + "," + r];
    return ["c:" + (q - 1) + "," + r, "b:" + q + "," + r, "a:" + (q - 1) + "," + (r + 1)];
  }

  function triAdj(kind, q, r) {
    if (kind === "d") {
      return [["u", q, r], ["u", q + 1, r], ["u", q, r - 1]];
    }
    return [["d", q, r], ["d", q - 1, r], ["d", q - 1, r + 1]];
  }

  function buildTriCluster(nTris) {
    const chosen = [["d", 1, 1]];
    const keys = new Set(["d:1,1"]);
    let guard = 0;
    while (chosen.length < nTris && guard < 120) {
      guard++;
      const base = pick(chosen);
      const nb = pick(triAdj(base[0], base[1], base[2]));
      if (nb[1] < 0 || nb[2] < 0 || nb[1] > 3 || nb[2] > 3) continue;
      const k = nb[0] + ":" + nb[1] + "," + nb[2];
      if (!keys.has(k)) {
        keys.add(k);
        chosen.push(nb);
      }
    }
    const edgeSet = new Set();
    chosen.forEach(function (t) {
      triEdges(t[0], t[1], t[2]).forEach(function (e) { edgeSet.add(e); });
    });
    return { edges: Array.from(edgeSet).sort(), tris: chosen };
  }

  function buildTriNeighborPool(edgeSet, targetExtra) {
    const eng = E();
    const pool = new Set(edgeSet);
    const verts = new Set();
    edgeSet.forEach(function (eid) {
      eng.triEdgeEndpoints(eid).forEach(function (p) { verts.add(p[0] + "," + p[1]); });
    });
    const extra = [];
    verts.forEach(function (vk) {
      const qr = vk.split(",").map(Number);
      const q = qr[0], r = qr[1];
      ["a:" + q + "," + r, "a:" + (q - 1) + "," + r, "b:" + q + "," + r, "b:" + q + "," + (r - 1), "c:" + q + "," + r, "c:" + (q - 1) + "," + (r + 1)].forEach(function (eid) {
        if (!pool.has(eid)) {
          extra.push(eid);
        }
      });
    });
    shuffle(uniqueSorted(extra)).slice(0, targetExtra).forEach(function (e) { pool.add(e); });
    return Array.from(pool).sort();
  }

  function genSquareMatch(tier) {
    const eng = E();
    const isRemove = tier >= 2 && Math.random() < 0.42;
    const cols = tier <= 2 ? 3 : 4;
    const rows = tier <= 2 ? 3 : 3;

    if (isRemove) {
      const baseType = tier <= 2 ? "2x2" : (tier <= 3 ? pick(["2x2", "2x3"]) : pick(["2x3", "3x2"]));
      const bw = baseType === "2x2" ? 2 : (baseType === "2x3" ? 2 : 3);
      const bh = baseType === "2x2" ? 2 : (baseType === "2x3" ? 3 : 2);
      const ox = 0;
      const oy = 0;
      const bSet = new Set();
      for (let x = 0; x < bw; x++) {
        for (let y = 0; y < bh; y++) {
          sqEdges(ox + x, oy + y, 1).forEach(function (e) { bSet.add(e); });
        }
      }
      const baseEdges = Array.from(bSet).sort();
      const remCount = tier <= 2 ? randInt(1, 2) : (tier === 3 ? 2 : randInt(2, 4));
      for (let t = 0; t < 160; t++) {
        const rem = sample(baseEdges, remCount);
        const remSet = new Set(rem);
        const kept = baseEdges.filter(function (e) { return !remSet.has(e); });
        const dummy = { family: "matchsticks", grid_type: "square", allow_diag: false, cols: bw + 1, rows: bh + 1, initial_edges: baseEdges, goal: {} };
        const info = eng.analyze(dummy, { edges: kept });
        if (info.loose_sticks.length === 0 && info.total_squares >= 1) {
          const baseInfo = eng.analyze(dummy, { edges: baseEdges });
          if (info.total_squares < baseInfo.total_squares) {
            const goal = {
              exact_removed: remCount,
              no_additions: true,
              exact_total_squares: info.total_squares,
              max_loose_sticks: 0,
            };
            const lvl = {
              id: uid("m"),
              procedural: true,
              module: "matchsticks",
              family: "matchsticks",
              grid_type: "square",
              allow_diag: false,
              difficulty: tier,
              title: "Remove " + remCount + " Stick" + (remCount > 1 ? "s" : ""),
              short_title: "🎲",
              cols: bw + 1,
              rows: bh + 1,
              mode: "remove",
              max_removes: remCount,
              initial_edges: baseEdges,
              goal: goal,
              bot_role: "calm",
              prompt_text: "Remove " + remCount + " stick" + (remCount > 1 ? "s" : "") + " so you keep exactly " + info.total_squares + " square" + (info.total_squares > 1 ? "s" : "") + " and 0 loose sticks!",
              parent_why: "Removing a shared wall changes multiple squares at once — watch out for hidden big squares!",
              parent_questions: ["Which stick is shared between two squares?", "Can a bigger square stay behind?"],
              parent_tip: "Celebrate any valid solution — many matchstick puzzles have several!",
              solution: { edges: kept },
            };
            if (!eng.analyze(lvl, { edges: lvl.initial_edges }).solved && eng.analyze(lvl, { edges: kept }).solved) {
              return lvl;
            }
          }
        }
      }
    }

    // Move mode: connected cluster of 1..5 squares
    const nSq = tier === 1 ? randInt(1, 2) : (tier === 2 ? randInt(2, 3) : (tier === 3 ? randInt(3, 4) : randInt(3, 5)));
    const sqs = [[1, 1]];
    const sqSet = new Set(["1,1"]);
    let guard = 0;
    while (sqs.length < nSq && guard < 80) {
      guard++;
      const base = pick(sqs);
      const d = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      const nx = base[0] + d[0];
      const ny = base[1] + d[1];
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !sqSet.has(nx + "," + ny)) {
        sqSet.add(nx + "," + ny);
        sqs.push([nx, ny]);
      }
    }
    const targetSet = new Set();
    sqs.forEach(function (sq) { sqEdges(sq[0], sq[1], 1).forEach(function (e) { targetSet.add(e); }); });
    const targetEdges = Array.from(targetSet).sort();
    const allSlots = eng.makeFullGridEdges(cols, rows, false);
    const emptySlots = allSlots.filter(function (e) { return !targetSet.has(e); });
    const dummy = { family: "matchsticks", grid_type: "square", allow_diag: false, cols: cols, rows: rows, initial_edges: targetEdges, goal: {} };
    const tInfo = eng.analyze(dummy, { edges: targetEdges });
    const moveK = tier <= 2 ? 1 : (tier <= 4 ? 2 : Math.min(3, Math.max(2, emptySlots.length)));
    const goal = {
      exact_stick_count: targetEdges.length,
      exact_total_squares: tInfo.total_squares,
      max_loose_sticks: 0,
    };

    for (let t = 0; t < 40; t++) {
      if (emptySlots.length < moveK || targetEdges.length < moveK) break;
      const movedOut = sample(targetEdges, moveK);
      const movedIn = sample(emptySlots, moveK);
      const outSet = new Set(movedOut);
      const initEdges = targetEdges.filter(function (e) { return !outSet.has(e); }).concat(movedIn).sort();
      const lvl = {
        id: uid("m"),
        procedural: true,
        module: "matchsticks",
        family: "matchsticks",
        grid_type: "square",
        allow_diag: false,
        difficulty: tier,
        title: "Move " + moveK + " Stick" + (moveK > 1 ? "s" : ""),
        short_title: "🎲",
        cols: cols,
        rows: rows,
        mode: "move",
        initial_edges: initEdges,
        goal: goal,
        bot_role: "calm",
        prompt_text: "Move " + moveK + " stick" + (moveK > 1 ? "s" : "") + " to build exactly " + tInfo.total_squares + " square" + (tInfo.total_squares > 1 ? "s" : "") + " with 0 loose sticks!",
        parent_why: "Spatial restructuring: reusing existing walls builds more squares with the same sticks.",
        parent_questions: ["Which sticks look loose or unfinished?", "Where would moving a stick close a whole square?"],
        parent_tip: "Drag a stick straight onto a glowing dotted slot!",
        solution: { edges: targetEdges },
      };
      if (!eng.analyze(lvl, { edges: initEdges }).solved && eng.analyze(lvl, { edges: targetEdges }).solved) {
        return lvl;
      }
    }
    return null;
  }

  function genDiagMatch(tier) {
    const eng = E();
    const cols = tier <= 2 ? 2 : 3;
    const rows = tier <= 2 ? 2 : 3;
    const targetSet = new Set();
    if (tier <= 1 || (Math.random() < 0.45 && cols === 2)) {
      // Tilted diamond square or single square + diagonal cut
      if (Math.random() < 0.5) {
        ["d2:0,0", "d1:1,0", "d1:0,1", "d2:1,1"].forEach(function (e) { targetSet.add(e); });
      } else {
        sqEdges(0, 0, 1).forEach(function (e) { targetSet.add(e); });
        targetSet.add(Math.random() < 0.5 ? "d1:0,0" : "d2:0,0");
      }
    } else {
      sqEdges(0, 0, 1).forEach(function (e) { targetSet.add(e); });
      targetSet.add(Math.random() < 0.5 ? "d1:0,0" : "d2:0,0");
      if (cols >= 3 && tier >= 3) {
        sqEdges(1, 0, 1).forEach(function (e) { targetSet.add(e); });
        if (tier >= 4) targetSet.add(Math.random() < 0.5 ? "d2:1,0" : "d1:1,0");
      }
    }

    const targetEdges = Array.from(targetSet).sort();
    const allSlots = eng.makeFullGridEdges(cols, rows, true).filter(function (eid) {
      if (targetSet.has(eid)) return false;
      if (eid.indexOf("d1:") === 0 && targetSet.has("d2:" + eid.slice(3))) return false;
      if (eid.indexOf("d2:") === 0 && targetSet.has("d1:" + eid.slice(3))) return false;
      return true;
    });
    const dummy = { family: "matchsticks", grid_type: "square", allow_diag: true, cols: cols, rows: rows, initial_edges: targetEdges, goal: {} };
    const tInfo = eng.analyze(dummy, { edges: targetEdges });
    const goal = {
      exact_stick_count: targetEdges.length,
      max_loose_sticks: 0,
    };
    if (tInfo.total_squares > 0) goal.exact_total_squares = tInfo.total_squares;
    if (tInfo.total_triangles > 0) goal.exact_total_triangles = tInfo.total_triangles;

    const moveK = tier <= 2 ? 1 : 2;
    const goalParts = [];
    if (goal.exact_total_squares) goalParts.push(goal.exact_total_squares + " square" + (goal.exact_total_squares > 1 ? "s" : ""));
    if (goal.exact_total_triangles) goalParts.push(goal.exact_total_triangles + " triangle" + (goal.exact_total_triangles > 1 ? "s" : ""));

    for (let t = 0; t < 40; t++) {
      const movedOut = sample(targetEdges, moveK);
      const movedIn = sample(allSlots, moveK);
      const outSet = new Set(movedOut);
      const initEdges = targetEdges.filter(function (e) { return !outSet.has(e); }).concat(movedIn).sort();
      const lvl = {
        id: uid("m"),
        procedural: true,
        module: "matchsticks",
        family: "matchsticks",
        grid_type: "square",
        allow_diag: true,
        difficulty: tier,
        title: "Diagonal Sticks (" + moveK + " move" + (moveK > 1 ? "s" : "") + ")",
        short_title: "🎲",
        cols: cols,
        rows: rows,
        mode: "move",
        initial_edges: initEdges,
        goal: goal,
        bot_role: "calm",
        prompt_text: "Sticks can slant! Move " + moveK + " stick" + (moveK > 1 ? "s" : "") + " to build " + goalParts.join(" and ") + " with 0 loose sticks!",
        parent_why: "45-degree diagonals unlock tilted squares (diamonds) and cut squares into triangles!",
        parent_questions: ["Can a slanted stick split a square into two triangles?", "Remember a tilted diamond is still a square!"],
        parent_tip: "Look for glowing diagonal dotted slots inside each square.",
        solution: { edges: targetEdges },
      };
      if (!eng.analyze(lvl, { edges: initEdges }).solved && eng.analyze(lvl, { edges: targetEdges }).solved) {
        return lvl;
      }
    }
    return null;
  }

  function genTriMatch(tier) {
    const eng = E();
    const nTris = tier === 1 ? randInt(1, 2) : (tier === 2 ? randInt(2, 3) : (tier === 3 ? randInt(3, 4) : randInt(4, 6)));
    const cluster = buildTriCluster(nTris);
    const targetEdges = cluster.edges;
    const targetSet = new Set(targetEdges);
    const validEdges = buildTriNeighborPool(targetSet, 6);
    const emptySlots = validEdges.filter(function (e) { return !targetSet.has(e); });

    const dummy = { family: "matchsticks", grid_type: "tri", allow_diag: false, cols: 3, rows: 3, initial_edges: targetEdges, valid_edges: validEdges, goal: {} };
    const tInfo = eng.analyze(dummy, { edges: targetEdges });
    const moveK = tier <= 2 ? 1 : (tier <= 4 ? 2 : Math.min(2, emptySlots.length));
    if (emptySlots.length < moveK) return null;

    const goal = {
      exact_stick_count: targetEdges.length,
      exact_total_triangles: tInfo.total_triangles,
      max_loose_sticks: 0,
    };

    for (let t = 0; t < 40; t++) {
      const movedOut = sample(targetEdges, moveK);
      const movedIn = sample(emptySlots, moveK);
      const outSet = new Set(movedOut);
      const initEdges = targetEdges.filter(function (e) { return !outSet.has(e); }).concat(movedIn).sort();
      const lvl = {
        id: uid("m"),
        procedural: true,
        module: "matchsticks",
        family: "matchsticks",
        grid_type: "tri",
        allow_diag: false,
        difficulty: tier,
        title: "Triangle Sticks (" + tInfo.total_triangles + "▲)",
        short_title: "🎲",
        cols: 3,
        rows: 3,
        mode: "move",
        initial_edges: initEdges,
        valid_edges: validEdges,
        goal: goal,
        bot_role: "calm",
        prompt_text: "Move " + moveK + " slanted stick" + (moveK > 1 ? "s" : "") + " to build exactly " + tInfo.total_triangles + " triangle" + (tInfo.total_triangles > 1 ? "s" : "") + " with 0 loose sticks!",
        parent_why: "60-degree equilateral triangles pack tightly with shared slanted walls!",
        parent_questions: ["Which slanted stick completes an open triangle?", "Watch if 4 small triangles hide 1 giant triangle!"],
        parent_tip: "All sticks on this board are the exact same length!",
        solution: { edges: targetEdges },
      };
      if (!eng.analyze(lvl, { edges: initEdges }).solved && eng.analyze(lvl, { edges: targetEdges }).solved) {
        return lvl;
      }
    }
    return null;
  }

  function generateMatchsticks(opts) {
    const o = opts || {};
    const tier = Math.max(1, Math.min(5, Number(o.tier) || 1));
    const gMode = o.gridMode || "auto";

    for (let attempt = 0; attempt < 15; attempt++) {
      let mode = gMode;
      if (mode === "auto") {
        const r = Math.random();
        if (r < 0.42) mode = "square";
        else if (r < 0.72) mode = "tri";
        else mode = "diag";
      }
      let lvl = null;
      if (mode === "square") lvl = genSquareMatch(tier);
      else if (mode === "tri") lvl = genTriMatch(tier);
      else lvl = genDiagMatch(tier);
      if (lvl) return lvl;
    }

    // Guaranteed clean square fallback
    const fbTarget = ["h:1,1", "h:1,2", "v:1,1", "v:2,1"];
    const fbInit = ["h:1,2", "h:2,1", "v:1,1", "v:2,1"];
    return {
      id: uid("m"),
      procedural: true,
      module: "matchsticks",
      family: "matchsticks",
      grid_type: "square",
      allow_diag: false,
      difficulty: tier,
      title: "Close the Square",
      short_title: "🎲",
      cols: 3,
      rows: 3,
      mode: "move",
      initial_edges: fbInit,
      goal: { exact_stick_count: 4, exact_total_squares: 1, max_loose_sticks: 0 },
      bot_role: "calm",
      prompt_text: "Move 1 stick so you have 1 clean square and 0 loose sticks!",
      parent_why: "Spatial structuring and closing open polygons.",
      parent_questions: ["Which side of the square is still open?"],
      parent_tip: "Drag a stick straight onto a dotted slot!",
      solution: { edges: fbTarget },
    };
  }

  // -------------------------------------------------------------------
  // 6. SPATIAL GENERATOR (3-Mode Progression: Tangrams, Rotate, 3D)
  // -------------------------------------------------------------------
  const SPATIAL_COLORS = ["#4c6ef5", "#f59f00", "#20c997", "#f06595", "#845ef7", "#339af0", "#ff8787"];
  const SPATIAL_SHAPES = {
    domino: [[[0, 0], [1, 0]]],
    tri: [
      [[0, 0], [1, 0], [0, 1]],
      [[0, 0], [1, 0], [2, 0]],
    ],
    tetro: [
      [[0, 0], [1, 0], [0, 1], [1, 1]],
      [[0, 0], [0, 1], [0, 2], [1, 2]],
      [[0, 0], [1, 0], [2, 0], [1, 1]],
      [[0, 0], [1, 0], [1, 1], [2, 1]],
      [[0, 0], [1, 0], [2, 0], [3, 0]],
    ],
    pento: [
      [[0, 0], [1, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
      [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],
      [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
      [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]],
      [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]],
    ],
  };

  const SPATIAL_CHIRAL = [
    { minTier: 1, maxTier: 2, cells: [[0, 0], [0, 1], [0, 2], [1, 2]], anchor: [1, 2] },
    { minTier: 1, maxTier: 2, cells: [[0, 0], [1, 0], [1, 1], [2, 1]], anchor: [0, 0] },
    { minTier: 1, maxTier: 3, cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], anchor: [0, 2] },
    { minTier: 2, maxTier: 4, cells: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]], anchor: [0, 0] },
    { minTier: 2, maxTier: 4, cells: [[0, 0], [1, 0], [1, 1], [2, 1], [1, 2]], anchor: [0, 0] },
    { minTier: 3, maxTier: 5, cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1]], anchor: [2, 1] },
    { minTier: 4, maxTier: 5, cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 2]], anchor: [2, 2] },
    { minTier: 4, maxTier: 5, cells: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2], [2, 3]], anchor: [0, 0] },
    { minTier: 5, maxTier: 5, cells: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2], [3, 2]], anchor: [0, 0] },
  ];

  const VALID_CUBE_NETS = [
    [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [3, 2]],
    [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [1, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [2, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]],
    [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [4, 1]],
  ];

  const INVALID_CUBE_NETS = [
    [[0, 0], [1, 0], [2, 0], [3, 0], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [3, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1], [2, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [1, 2], [2, 2]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]],
  ];

  function spConnected(cells) {
    if (!cells.length) return false;
    const set = new Set(cells.map(function (c) { return c[0] + "," + c[1]; }));
    const seen = new Set();
    const q = [cells[0]];
    seen.add(cells[0][0] + "," + cells[0][1]);
    while (q.length) {
      const cur = q.shift();
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let d = 0; d < dirs.length; d++) {
        const k = (cur[0] + dirs[d][0]) + "," + (cur[1] + dirs[d][1]);
        if (set.has(k) && !seen.has(k)) { seen.add(k); q.push([cur[0] + dirs[d][0], cur[1] + dirs[d][1]]); }
      }
    }
    return seen.size === cells.length;
  }

  function spAdjToSet(cells, occSet) {
    for (let i = 0; i < cells.length; i++) {
      const x = cells[i][0];
      const y = cells[i][1];
      if (occSet.has((x + 1) + "," + y) || occSet.has((x - 1) + "," + y) || occSet.has(x + "," + (y + 1)) || occSet.has(x + "," + (y - 1))) return true;
    }
    return false;
  }

  function spRandomTransform(cells) {
    const eng = E();
    let out = cells.map(function (c) { return [c[0], c[1]]; });
    if (Math.random() < 0.5) out = eng.mirrorCellsX(out);
    return eng.rotateCellsCW(out, randInt(0, 3));
  }

  function genSpatialPolyomino(tier) {
    const eng = E();
    const isClumsy = tier >= 2 && Math.random() < (0.28 + tier * 0.04);
    const spec = tier === 1
      ? { count: 2, cols: 4, rows: 3, kinds: ["domino", "tri"] }
      : tier === 2
        ? { count: 3, cols: 4, rows: 4, kinds: ["tri", "tetro"] }
        : tier === 3
          ? { count: randInt(3, 4), cols: 5, rows: 4, kinds: ["tetro"] }
          : tier === 4
            ? { count: 4, cols: 5, rows: 5, kinds: ["tetro", "pento"] }
            : { count: randInt(4, 5), cols: 6, rows: 5, kinds: ["tetro", "pento"] };

    let pieces = [];
    let targetCells = [];
    let solPlacements = {};
    for (let attempt = 0; attempt < 40; attempt++) {
      pieces = [];
      solPlacements = {};
      const occSet = new Set();
      const colors = shuffle(SPATIAL_COLORS);
      let ok = true;
      for (let idx = 0; idx < spec.count; idx++) {
        const shape = eng.normalizeCells(pick(SPATIAL_SHAPES[pick(spec.kinds)]));
        const pid = "p" + (idx + 1);
        const candidates = [];
        for (let rot = 0; rot < 4; rot++) {
          const rCells = eng.rotateCellsCW(shape, rot);
          const bb = eng.getBoundingBox(rCells);
          for (let oy = 0; oy <= spec.rows - bb.h; oy++) {
            for (let ox = 0; ox <= spec.cols - bb.w; ox++) {
              const abs = rCells.map(function (c) { return [ox + c[0], oy + c[1]]; });
              if (abs.some(function (c) { return occSet.has(eng.cellKey(c[0], c[1])); })) continue;
              if (idx > 0 && !spAdjToSet(abs, occSet)) continue;
              let adj = 0;
              abs.forEach(function (c) {
                if (occSet.has((c[0] + 1) + "," + c[1])) adj++;
                if (occSet.has((c[0] - 1) + "," + c[1])) adj++;
                if (occSet.has(c[0] + "," + (c[1] + 1))) adj++;
                if (occSet.has(c[0] + "," + (c[1] - 1))) adj++;
              });
              candidates.push({ ox: ox, oy: oy, rot: rot, abs: abs, score: adj });
            }
          }
        }
        if (!candidates.length) { ok = false; break; }
        candidates.sort(function (a, b) { return b.score - a.score; });
        const chosen = pick(candidates.slice(0, Math.min(6, candidates.length)));
        chosen.abs.forEach(function (c) { occSet.add(eng.cellKey(c[0], c[1])); });
        pieces.push({ id: pid, label: String.fromCharCode(65 + idx), color: colors[idx % colors.length], base_cells: shape });
        solPlacements[pid] = { x: chosen.ox, y: chosen.oy, rot: chosen.rot };
      }
      if (ok && pieces.length === spec.count) {
        targetCells = Array.from(occSet).map(function (k) { return eng.parseCellKey(k); });
        break;
      }
    }

    const normTarget = eng.normalizeCells(targetCells);
    let minX = Infinity;
    let minY = Infinity;
    targetCells.forEach(function (c) { if (c[0] < minX) minX = c[0]; if (c[1] < minY) minY = c[1]; });
    const bbT = eng.getBoundingBox(normTarget);
    const cols = Math.max(spec.cols, bbT.w);
    const rows = Math.max(spec.rows, bbT.h);
    const shiftX = Math.floor((cols - bbT.w) / 2) - minX;
    const shiftY = Math.floor((rows - bbT.h) / 2) - minY;
    const finalTarget = targetCells.map(function (c) { return [c[0] + shiftX, c[1] + shiftY]; });
    const finalSol = {};
    pieces.forEach(function (p) {
      const s = solPlacements[p.id];
      finalSol[p.id] = { x: s.x + shiftX, y: s.y + shiftY, rot: s.rot };
    });

    const initialTrayRots = {};
    pieces.forEach(function (p, i) {
      let r = (finalSol[p.id].rot + (i === 0 ? 1 : randInt(1, 3))) % 4;
      initialTrayRots[p.id] = r;
    });

    const initialPlacements = {};
    const clumsyIds = [];
    if (isClumsy && pieces.length >= 2) {
      const wrongSet = new Set(shuffle(pieces.map(function (_, i) { return i; })).slice(0, tier <= 2 ? 1 : Math.min(2, pieces.length - 1)));
      pieces.forEach(function (p, i) {
        const s = finalSol[p.id];
        if (!wrongSet.has(i)) initialPlacements[p.id] = { x: s.x, y: s.y, rot: s.rot };
        else {
          clumsyIds.push(p.id);
          const badRot = (s.rot + 1) % 4;
          const rBB = eng.getBoundingBox(eng.rotateCellsCW(p.base_cells, badRot));
          initialPlacements[p.id] = { x: Math.max(0, Math.min(cols - rBB.w, s.x)), y: Math.max(0, Math.min(rows - rBB.h, s.y)), rot: badRot };
        }
      });
    }

    const lvl = {
      id: uid("sp_poly"),
      procedural: true,
      module: "spatial",
      family: "spatial",
      mode: "polyomino",
      difficulty: tier,
      bot_role: isClumsy ? "clumsy" : "calm",
      short_title: "🎲",
      cols: cols,
      rows: rows,
      target_cells: finalTarget,
      pieces: pieces,
      initial_placements: isClumsy ? initialPlacements : null,
      initial_tray_rots: initialTrayRots,
      clumsy_ids: clumsyIds,
      title: isClumsy ? "Fix Bot's Tangram" : "Fit All " + pieces.length + " Blocks",
      prompt_text: isClumsy
        ? "Clumsy Bot jammed the blocks in sideways! Turn and slide them to fill the cutout cleanly."
        : "Drag or tap the " + pieces.length + " blocks — and rotate them — to fill the glowing cutout with zero gaps!",
      parent_why: "Mental rotation and shape composition (Yang et al., 2020: g = 0.96 early spatial; Hawes et al., 2022: g = 0.28 math transfer).",
      parent_questions: [
        "Which corner or long edge can only fit one shape?",
        "If we turn this block once to the right, where does its bump point?",
      ],
      parent_tip: "Tap 👀 Example anytime for a quick visual demo without spoiling this puzzle!",
      solution: { placements: finalSol },
    };

    if (eng.analyze(lvl, eng.createInitialData(lvl)).solved) {
      lvl.initial_placements = null;
      lvl.clumsy_ids = [];
      lvl.bot_role = "calm";
      lvl.title = "Fit All " + pieces.length + " Blocks";
      lvl.prompt_text = "Drag or tap the " + pieces.length + " blocks — and rotate them — to fill the glowing cutout with zero gaps!";
    }
    return lvl;
  }

  function spMutateShape(cells, eng) {
    const set = new Set(cells.map(function (c) { return eng.cellKey(c[0], c[1]); }));
    const bb = eng.getBoundingBox(cells);
    const frontier = [];
    for (let i = 0; i < cells.length; i++) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let d = 0; d < dirs.length; d++) {
        const nx = cells[i][0] + dirs[d][0];
        const ny = cells[i][1] + dirs[d][1];
        if (nx >= -1 && nx <= bb.w && ny >= -1 && ny <= bb.h && !set.has(eng.cellKey(nx, ny))) frontier.push([nx, ny]);
      }
    }
    if (!frontier.length) return null;
    for (let idx = 0; idx < cells.length; idx++) {
      const rem = cells.filter(function (_, j) { return j !== idx; });
      if (spConnected(rem)) {
        const cand = eng.normalizeCells(rem.concat([pick(frontier)]));
        if (cand.length === cells.length) return cand;
      }
    }
    return null;
  }

  function genSpatialRotation(tier) {
    const eng = E();
    const isClumsy = Math.random() < (0.30 + tier * 0.04);
    const pool = SPATIAL_CHIRAL.filter(function (s) { return tier >= s.minTier && tier <= s.maxTier && eng.isChiral(s.cells); });
    const template = pick(pool.length ? pool : SPATIAL_CHIRAL);
    const baseRot = eng.rotatePointWithCellsCW(template.cells, template.anchor, randInt(0, 3));
    const baseCells = baseRot.cells;
    const useAnchor = tier <= 3;
    const baseAnchor = useAnchor ? (baseRot.anchor || baseCells[0]) : null;
    const times = tier === 1 ? 1 : (tier === 2 ? pick([1, 3]) : pick([1, 2, 3]));
    const angleDeg = times * 90;
    const numOptions = tier <= 2 ? 3 : 4;

    const correctRot = eng.rotatePointWithCellsCW(baseCells, baseAnchor, times);
    const usedKeys = new Set([eng.cellsKey(correctRot.cells)]);
    const options = [{ id: "correct", cells: correctRot.cells, anchor: correctRot.anchor, is_correct: true, kind: "rotated" }];

    const mirBase = eng.mirrorPointWithCellsX(baseCells, baseAnchor);
    const mirRot = eng.rotatePointWithCellsCW(mirBase.cells, mirBase.anchor, times);
    if (!usedKeys.has(eng.cellsKey(mirRot.cells))) {
      usedKeys.add(eng.cellsKey(mirRot.cells));
      options.push({ id: "mirror", cells: mirRot.cells, anchor: mirRot.anchor, is_correct: false, kind: "mirrored" });
    }

    const wrongTimes = shuffle([0, 1, 2, 3].filter(function (t) { return t !== times; }));
    for (let i = 0; i < wrongTimes.length && options.length < numOptions; i++) {
      const wr = eng.rotatePointWithCellsCW(baseCells, baseAnchor, wrongTimes[i]);
      const wk = eng.cellsKey(wr.cells);
      if (!usedKeys.has(wk)) {
        usedKeys.add(wk);
        options.push({ id: "rot_" + i, cells: wr.cells, anchor: wr.anchor, is_correct: false, kind: "wrong_angle" });
      }
    }

    let guard = 0;
    while (options.length < numOptions && guard < 30) {
      guard++;
      const mut = spMutateShape(baseCells, eng);
      if (mut && !usedKeys.has(eng.cellsKey(mut))) {
        usedKeys.add(eng.cellsKey(mut));
        options.push({ id: "mut_" + guard, cells: mut, anchor: useAnchor ? mut[0] : null, is_correct: false, kind: "altered" });
      }
    }

    const shuffled = shuffle(options).map(function (o, i) {
      return { id: String.fromCharCode(65 + i), cells: o.cells, anchor: o.anchor, is_correct: o.is_correct, kind: o.kind, _orig: o.id };
    });
    const botObj = shuffled.find(function (o) { return o._orig === "mirror"; }) || shuffled.find(function (o) { return !o.is_correct; });
    const cleanOptions = shuffled.map(function (o) {
      return { id: o.id, cells: o.cells, anchor: o.anchor, is_correct: o.is_correct, kind: o.kind };
    });
    const phrase = angleDeg === 90 ? "a quarter-turn (90°)" : (angleDeg === 180 ? "a half-turn upside down (180°)" : "a 270° clockwise turn");

    return {
      id: uid("sp_rot"),
      procedural: true,
      module: "spatial",
      family: "spatial",
      mode: "rotation",
      difficulty: tier,
      bot_role: isClumsy ? "clumsy" : "calm",
      short_title: "🎲",
      base_cells: baseCells,
      anchor_cell: baseAnchor,
      angle_deg: angleDeg,
      options: cleanOptions,
      bot_wrong_id: isClumsy && botObj ? botObj.id : null,
      title: isClumsy ? "Catch Bot's Mirror Trick!" : "Turn It " + angleDeg + "° Right",
      prompt_text: isClumsy
        ? "Clumsy Bot picked a flipped mirror instead of turning " + phrase + " clockwise! Find the true rotated match."
        : "Spin the blue shape " + phrase + " clockwise. Which one matches without flipping it?",
      parent_why: "Mental rotation vs. mirror reflection (Uttal et al., 2013: g = 0.47).",
      parent_questions: [
        "Notice which way the bumpy tip points before turning — where should it point after?",
        "Why does Clumsy Bot's choice look flipped instead of turned?",
      ],
      parent_tip: "Tilting your head or gently turning the tablet proves the answer right after guessing!",
      solution: { picked_id: cleanOptions.find(function (o) { return o.is_correct; }).id },
    };
  }

  function spBuildHeightmap(gridSize, maxH, minCubes, maxCubes, needHidden) {
    const eng = E();
    let best = null;
    for (let attempt = 0; attempt < 180; attempt++) {
      const h = [];
      for (let x = 0; x < gridSize; x++) { h[x] = []; for (let y = 0; y < gridSize; y++) h[x][y] = 0; }
      if (attempt < 120 || Math.random() < 0.7) {
        for (let x = 0; x < gridSize; x++) {
          for (let y = 0; y < gridSize; y++) {
            let hi = maxH;
            if (x > 0) hi = Math.min(hi, h[x - 1][y]);
            if (y > 0) hi = Math.min(hi, h[x][y - 1]);
            h[x][y] = (x === 0 && y === 0) ? Math.max(1, randInt(Math.min(2, maxH), maxH)) : randInt(0, hi);
          }
        }
      } else {
        const allCols = [];
        for (let x = 0; x < gridSize; x++) for (let y = 0; y < gridSize; y++) allCols.push([x, y]);
        shuffle(allCols).slice(0, Math.max(2, randInt(Math.ceil(gridSize * gridSize * 0.5), gridSize * gridSize))).forEach(function (c) {
          h[c[0]][c[1]] = randInt(1, maxH);
        });
      }
      const cubes = [];
      for (let x = 0; x < gridSize; x++) for (let y = 0; y < gridSize; y++) for (let z = 0; z < h[x][y]; z++) cubes.push([x, y, z]);
      if (cubes.length < minCubes || cubes.length > maxCubes) continue;
      if (!eng.isUnambiguousCubeTower(cubes, gridSize)) continue;
      const vis = eng.countVisibleVsHidden(cubes);
      if (!needHidden || vis.hiddenCount >= 1) return { cubes: cubes, vis: vis };
      if (!best || vis.hiddenCount > best.vis.hiddenCount) best = { cubes: cubes, vis: vis };
    }
    const fb = gridSize === 2
      ? [[0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [1, 1, 0]]
      : [[0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 2, 0], [1, 1, 0]];
    return best || { cubes: fb, vis: eng.countVisibleVsHidden(fb) };
  }

  function genSpatialCubes(tier) {
    const eng = E();
    const isClumsy = Math.random() < (0.30 + tier * 0.04);
    const subkind = tier <= 2 ? "count" : (tier === 3 ? (Math.random() < 0.35 ? "count" : "blueprint") : "blueprint");

    if (subkind === "count") {
      const gs = tier === 1 ? 2 : 3;
      const maxH = tier === 1 ? 2 : 3;
      const built = spBuildHeightmap(gs, maxH, tier === 1 ? 4 : 6, tier === 1 ? 7 : (tier === 2 ? 12 : 16), tier >= 2);
      const total = built.cubes.length;
      const canClumsy = isClumsy && built.vis.hiddenCount >= 1;
      const lo = Math.max(2, total - 3);
      const hi = Math.max(lo + 5, total + 3);
      const choices = [];
      for (let n = lo; n <= hi; n++) choices.push(n);
      return {
        id: uid("sp_cube_cnt"),
        procedural: true,
        module: "spatial",
        family: "spatial",
        mode: "cubes",
        subkind: "count",
        difficulty: tier,
        bot_role: canClumsy ? "clumsy" : "calm",
        short_title: "🎲",
        grid_size: gs,
        cubes: built.cubes,
        hidden_count: built.vis.hiddenCount,
        bot_guess: canClumsy ? built.vis.visibleCount : null,
        choices: choices,
        title: canClumsy ? "Don't Forget Hidden Blocks!" : "Count Every 3D Block",
        prompt_text: canClumsy
          ? "Clumsy Bot forgot the hidden support blocks underneath! How many blocks are really in this tower?"
          : "Count all the blocks in the tower — remember the hidden support blocks underneath!",
        parent_why: "Every hidden block in this tower is load-bearing and unambiguous (Yang et al., 2020: g = 0.96).",
        parent_questions: [
          "How tall is each stack? Could a block float with nothing under it?",
          "What if you count layer by layer from the bottom up?",
        ],
        parent_tip: "After solving, tap the Floor buttons to slice the 3D tower layer by layer!",
        solution: { guess: total },
      };
    }

    const view = tier === 3 ? "top" : pick(["top", "front", "side"]);
    let chosenCubes = null;
    let proj = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      const built = spBuildHeightmap(3, tier === 3 ? 2 : 3, 5, tier >= 5 ? 16 : 12, false);
      const p = eng.projectCubes(built.cubes, view, 3);
      if (p.cells.length >= 3 && p.cells.length < p.cols * p.rows - 1) { chosenCubes = built.cubes; proj = p; break; }
    }
    if (!chosenCubes) {
      chosenCubes = [[0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 2, 0], [1, 1, 0]];
      proj = eng.projectCubes(chosenCubes, view, 3);
    }
    const vLabel = view === "top" ? "Top" : (view === "front" ? "Front" : "Side");
    return {
      id: uid("sp_cube_bp"),
      procedural: true,
      module: "spatial",
      family: "spatial",
      mode: "cubes",
      subkind: "blueprint",
      difficulty: tier,
      bot_role: "calm",
      short_title: "🎲",
      grid_size: 3,
      cubes: chosenCubes,
      view: view,
      view_label: vLabel,
      proj_cols: proj.cols,
      proj_rows: proj.rows,
      title: vLabel + " Shadow Map",
      prompt_text: view === "top"
        ? "Imagine looking straight down from a helicopter! Paint every square that has at least one block."
        : "Look straight from the " + vLabel.toUpperCase() + " arrow! Paint the flat silhouette shadow you would see.",
      parent_why: "Orthographic 3D-to-2D projection builds blueprint reading and spatial geometry.",
      parent_questions: [
        "If two stacks line up behind each other, do you see the tallest one?",
        "Which empty gap stays clear from the " + vLabel + " view?",
      ],
      parent_tip: "Think of shining a flashlight from the " + vLabel + " side and tracing the shadow!",
      solution: { user_grid: proj.cells },
    };
  }

  function genSpatialNets(tier) {
    const eng = E();
    const isClumsy = Math.random() < 0.35;
    if (tier >= 5 && !isClumsy) {
      const baseNet = spRandomTransform(pick(VALID_CUBE_NETS));
      const folded = eng.simulateCubeNet(baseNet);
      const starCell = pick(baseNet);
      const starFace = folded.faceMap[eng.cellKey(starCell[0], starCell[1])];
      const oppTarget = [-starFace.normal[0], -starFace.normal[1], -starFace.normal[2]].join(",");
      let oppKey = null;
      Object.keys(folded.faceMap).forEach(function (k) {
        const n = folded.faceMap[k].normal;
        if (n[0] + "," + n[1] + "," + n[2] === oppTarget) oppKey = k;
      });
      return {
        id: uid("sp_net_opp"),
        procedural: true,
        module: "spatial",
        family: "spatial",
        mode: "nets",
        subkind: "opposite_face",
        difficulty: tier,
        bot_role: "calm",
        short_title: "🎲",
        cells: baseNet,
        star_cell: starCell,
        title: "Find the Opposite Face",
        prompt_text: "Fold this paper pattern into a cube in your mind! Tap the square opposite the star.",
        parent_why: "Mental paper-folding trains dynamic 3D surface transformations (Uttal et al., 2013: g = 0.47).",
        parent_questions: [
          "Keep one square flat as the Bottom — which flaps fold straight up?",
          "Which square lands two flips away from the star?",
        ],
        parent_tip: "Opposite faces on a cube never share an edge or corner!",
        solution: { picked_cell: oppKey },
      };
    }

    const validPool = shuffle(VALID_CUBE_NETS);
    const invalidPool = shuffle(INVALID_CUBE_NETS);
    if (isClumsy) {
      const opts = [{ id: "bad", cells: spRandomTransform(invalidPool[0]), is_correct: true, folds_ok: false }];
      for (let i = 0; i < 3; i++) opts.push({ id: "ok_" + i, cells: spRandomTransform(validPool[i]), is_correct: false, folds_ok: true });
      const cleanOpts = shuffle(opts).map(function (o, i) { return { id: String.fromCharCode(65 + i), cells: o.cells, is_correct: o.is_correct, folds_ok: o.folds_ok }; });
      return {
        id: uid("sp_net_brk"),
        procedural: true,
        module: "spatial",
        family: "spatial",
        mode: "nets",
        subkind: "pick_broken",
        difficulty: tier,
        bot_role: "clumsy",
        short_title: "🎲",
        options: cleanOpts,
        title: "Find Bot's Broken Box!",
        prompt_text: "Clumsy Bot claims all of these fold into a cube, but one overlaps and leaves a hole! Tap the broken one.",
        parent_why: "Spotting counterexamples in 3D folding strengthens mental simulation.",
        parent_questions: ["Do two flaps land on the same side of the strip?"],
        parent_tip: "Try tracing Front, Right, Back, Left around the middle strip!",
        solution: { picked_id: cleanOpts.find(function (o) { return o.is_correct; }).id },
      };
    }

    const opts = [{ id: "ok", cells: spRandomTransform(validPool[0]), is_correct: true, folds_ok: true }];
    for (let i = 0; i < 3; i++) opts.push({ id: "bad_" + i, cells: spRandomTransform(invalidPool[i]), is_correct: false, folds_ok: false });
    const cleanOpts = shuffle(opts).map(function (o, i) { return { id: String.fromCharCode(65 + i), cells: o.cells, is_correct: o.is_correct, folds_ok: o.folds_ok }; });
    return {
      id: uid("sp_net_val"),
      procedural: true,
      module: "spatial",
      family: "spatial",
      mode: "nets",
      subkind: "pick_valid",
      difficulty: tier,
      bot_role: "calm",
      short_title: "🎲",
      options: cleanOpts,
      title: "Which One Folds Into a Cube?",
      prompt_text: "Only one of these six-square cutouts folds cleanly into a closed cube! Tap it.",
      parent_why: "Mental paper-folding develops 3D spatial visualization (Yang et al., 2020: g = 0.96).",
      parent_questions: ["Pick a middle square as the floor — where do the 4 walls fold up?"],
      parent_tip: "Cutting out the winning shape on paper makes it click forever!",
      solution: { picked_id: cleanOpts.find(function (o) { return o.is_correct; }).id },
    };
  }

  function generateSpatial(opts) {
    const o = opts || {};
    const tier = Math.max(1, Math.min(5, Number(o.tier) || 1));
    let mode = o.mode || "auto";
    if (mode === "auto") {
      mode = pick(["polyomino", "rotation", "3d"]);
    }
    if (mode === "polyomino") return genSpatialPolyomino(tier);
    if (mode === "rotation") return genSpatialRotation(tier);
    // 3D progressive track: 1-2* Counting, 3* Top Shadow/Count, 4* Front/Side/Nets, 5* Nets/Front/Side
    if (tier <= 2) return genSpatialCubes(tier);
    if (tier === 3) return genSpatialCubes(tier);
    if (tier === 4) return Math.random() < 0.5 ? genSpatialCubes(tier) : genSpatialNets(tier);
    return Math.random() < 0.65 ? genSpatialNets(tier) : genSpatialCubes(tier);
  }

  // -------------------------------------------------------------------
  // PUBLIC ROUTER
  // -------------------------------------------------------------------
  function isProceduralModule(modId) {
    return LOGIC_MODULES.indexOf(modId) >= 0;
  }

  function generate(moduleId, opts) {
    if (moduleId === "sudoku") return E().generateSudoku(opts);
    if (moduleId === "symmetry") return generateSymmetry(opts);
    if (moduleId === "scales") return generateScales(opts);
    if (moduleId === "robot") return generateRobot(opts);
    if (moduleId === "matchsticks") return generateMatchsticks(opts);
    if (moduleId === "spatial") return generateSpatial(opts);
    return null;
  }

  global.PuzzleGen = {
    LOGIC_MODULES: LOGIC_MODULES,
    VALID_CUBE_NETS: VALID_CUBE_NETS,
    INVALID_CUBE_NETS: INVALID_CUBE_NETS,
    isProceduralModule: isProceduralModule,
    generate: generate,
    generateMatchsticks: generateMatchsticks,
    generateSymmetry: generateSymmetry,
    generateScales: generateScales,
    generateRobot: generateRobot,
    generateSpatial: generateSpatial,
    generateSudoku: function (opts) { return E().generateSudoku(opts); },
  };
})(window);
