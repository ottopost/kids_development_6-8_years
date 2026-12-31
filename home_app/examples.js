/* Logic Lab — Universal Visual Worked Examples (Ages 6-8)
 * Pure Vanilla JS + inline SVG, zero external dependencies, 100% offline.
 * 12 miniature non-spoiler animated demos (3 steps each = 36 narrated lines).
 * Exposes window.WorkedExamples.
 */
(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const SEEN_KEY = "logic_lab_seen_ex_v1";

  function loadSeen() {
    try {
      const arr = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function markSeen(key) {
    try {
      const s = loadSeen();
      s.add(key);
      localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(s)));
    } catch (_) {}
  }

  function hasSeen(key) {
    return loadSeen().has(key);
  }

  function svgEl(tag, attrs, parent) {
    const n = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, String(attrs[k]));
      });
    }
    if (parent) parent.appendChild(n);
    return n;
  }

  function newStage() {
    return svgEl("svg", {
      viewBox: "0 0 320 190",
      class: "ex-stage-svg",
      "aria-hidden": "true",
    });
  }

  function drawMiniStick(svg, x1, y1, x2, y2, opts) {
    const o = opts || {};
    svgEl("line", {
      x1: x1, y1: y1, x2: x2, y2: y2,
      stroke: o.color || "#d49b57",
      "stroke-width": o.w || 9,
      "stroke-linecap": "round",
      "stroke-dasharray": o.dashed ? "7 7" : null,
      opacity: o.opacity !== undefined ? o.opacity : 1,
    }, svg);
    if (!o.dashed) {
      svgEl("circle", { cx: x2, cy: y2, r: 5.5, fill: o.head || "#e03131", stroke: "#fff", "stroke-width": 1.4 }, svg);
    }
  }

  function drawMiniCell(svg, x, y, s, fill, stroke, rx) {
    return svgEl("rect", {
      x: x, y: y, width: s, height: s, rx: rx || 7,
      fill: fill, stroke: stroke || "rgba(255,255,255,0.5)", "stroke-width": 1.6,
    }, svg);
  }

  function drawMiniBadge(svg, x, y, txt, fill) {
    const g = svgEl("g", {}, svg);
    svgEl("rect", { x: x - 48, y: y - 13, width: 96, height: 26, rx: 13, fill: fill || "#2b8a3e" }, g);
    const t = svgEl("text", { x: x, y: y + 5, "text-anchor": "middle", "font-size": 12, "font-weight": 900, fill: "#fff" }, g);
    t.textContent = txt;
    return g;
  }

  function drawMiniShapeIcon(svg, kind, x, y, r) {
    if (kind === "circle") svgEl("circle", { cx: x, cy: y, r: r, fill: "#4c6ef5", stroke: "#fff", "stroke-width": 1.6 }, svg);
    else if (kind === "tri") svgEl("polygon", { points: x + "," + (y - r) + " " + (x + r) + "," + (y + r) + " " + (x - r) + "," + (y + r), fill: "#f59f00", stroke: "#fff", "stroke-width": 1.6 }, svg);
    else if (kind === "sq") svgEl("rect", { x: x - r, y: y - r, width: r * 2, height: r * 2, rx: 4, fill: "#20c997", stroke: "#fff", "stroke-width": 1.6 }, svg);
    else svgEl("rect", { x: x - r, y: y - r, width: r * 2, height: r * 2, rx: 5, fill: "#f06595", stroke: "#fff", "stroke-width": 1.6 }, svg);
  }

  // -------------------------------------------------------------------
  // 12 Worked Examples (3 concise visual steps each)
  // -------------------------------------------------------------------
  const EXAMPLES = {
    matchsticks: {
      icon: "🥢",
      title: "Matchsticks",
      steps: [
        {
          caption: "Spot the loose stick sticking out from the squares.",
          speak: "Spot the loose stick sticking out from the squares.",
          draw: function (s) {
            // 2 adjacent squares sharing middle wall + 1 loose stick
            svgEl("rect", { x: 84, y: 60, width: 64, height: 64, fill: "rgba(116,143,252,0.12)" }, s);
            svgEl("rect", { x: 148, y: 60, width: 64, height: 64, fill: "rgba(116,143,252,0.12)" }, s);
            drawMiniStick(s, 84, 60, 148, 60);
            drawMiniStick(s, 148, 60, 212, 60);
            drawMiniStick(s, 84, 124, 148, 124);
            drawMiniStick(s, 148, 124, 212, 124);
            drawMiniStick(s, 84, 60, 84, 124);
            drawMiniStick(s, 148, 60, 148, 124);
            drawMiniStick(s, 212, 60, 212, 124);
            drawMiniStick(s, 212, 124, 266, 124, { color: "#ff6b6b", head: "#c92a2a" });
            drawMiniBadge(s, 238, 152, "Loose!", "#c92a2a");
          },
        },
        {
          caption: "Drag or tap a stick to move it into a dotted slot or remove it.",
          speak: "Drag or tap a stick to move it into a dotted slot or remove it.",
          draw: function (s) {
            drawMiniStick(s, 84, 60, 148, 60);
            drawMiniStick(s, 148, 60, 212, 60, { dashed: true, color: "#4c6ef5", w: 5 });
            drawMiniStick(s, 84, 124, 148, 124);
            drawMiniStick(s, 148, 124, 212, 124);
            drawMiniStick(s, 84, 60, 84, 124);
            drawMiniStick(s, 148, 60, 148, 124);
            drawMiniStick(s, 212, 60, 212, 124);
            drawMiniStick(s, 212, 124, 266, 124, { color: "#fcc419", opacity: 0.55 });
            svgEl("path", { d: "M238,116 Q228,70 184,56", fill: "none", stroke: "#4c6ef5", "stroke-width": 4, "stroke-dasharray": "6 5" }, s);
            svgEl("text", { x: 182, y: 48, "text-anchor": "middle", "font-size": 20 }, s).textContent = "👆";
          },
        },
        {
          caption: "Share walls to build clean shapes with zero loose sticks!",
          speak: "Share walls to build clean shapes with zero loose sticks!",
          draw: function (s) {
            svgEl("rect", { x: 96, y: 58, width: 64, height: 64, fill: "rgba(43,138,62,0.22)", rx: 4 }, s);
            svgEl("rect", { x: 160, y: 58, width: 64, height: 64, fill: "rgba(43,138,62,0.22)", rx: 4 }, s);
            drawMiniStick(s, 96, 58, 160, 58);
            drawMiniStick(s, 160, 58, 224, 58);
            drawMiniStick(s, 96, 122, 160, 122);
            drawMiniStick(s, 160, 122, 224, 122);
            drawMiniStick(s, 96, 58, 96, 122);
            drawMiniStick(s, 160, 58, 160, 122, { color: "#51cf66", head: "#2b8a3e" });
            drawMiniStick(s, 224, 58, 224, 122);
            drawMiniBadge(s, 160, 158, "2 Squares ✓", "#2b8a3e");
          },
        },
      ],
    },

    symmetry: {
      icon: "🦋",
      title: "Mirrors",
      steps: [
        {
          caption: "Look at the blue tiles on one side of the dashed mirror line.",
          speak: "Look at the blue tiles on one side of the dashed mirror line.",
          draw: function (s) {
            for (let r = 0; r < 3; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (c === 1 && r === 0) || (c === 0 && r === 1) || (c === 1 && r === 1) || (c === 1 && r === 2);
                drawMiniCell(s, 82 + c * 40, 32 + r * 40, 36, isBlue ? "#4c6ef5" : "var(--svg-tile)", "var(--border)");
              }
            }
            svgEl("line", { x1: 160, y1: 18, x2: 160, y2: 160, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            drawMiniBadge(s, 160, 174, "Mirror Line", "#d97706");
          },
        },
        {
          caption: "Count steps away from the mirror, then paint the matching spot.",
          speak: "Count steps away from the mirror, then paint the matching spot.",
          draw: function (s) {
            for (let r = 0; r < 3; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (c === 1 && r === 0) || (c === 0 && r === 1) || (c === 1 && r === 1) || (c === 1 && r === 2);
                const isMir = (c === 2 && r === 1) || (c === 3 && r === 1);
                drawMiniCell(s, 82 + c * 40, 32 + r * 40, 36, isBlue ? "#4c6ef5" : (isMir ? "#74c0fc" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 160, y1: 18, x2: 160, y2: 160, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            svgEl("text", { x: 140, y: 95, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" }, s).textContent = "1";
            svgEl("text", { x: 100, y: 95, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" }, s).textContent = "2";
            svgEl("text", { x: 180, y: 95, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#1864ab" }, s).textContent = "1";
            svgEl("text", { x: 220, y: 95, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#1864ab" }, s).textContent = "2";
          },
        },
        {
          caption: "When both sides match perfectly, your mirror is complete!",
          speak: "When both sides match perfectly, your mirror is complete!",
          draw: function (s) {
            for (let r = 0; r < 3; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (c === 1 && r === 0) || (c === 0 && r === 1) || (c === 1 && r === 1) || (c === 1 && r === 2);
                const isMir = (c === 2 && r === 0) || (c === 3 && r === 1) || (c === 2 && r === 1) || (c === 2 && r === 2);
                drawMiniCell(s, 82 + c * 40, 32 + r * 40, 36, isBlue ? "#4c6ef5" : (isMir ? "#2b8a3e" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 160, y1: 18, x2: 160, y2: 154, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            drawMiniBadge(s, 160, 170, "Exact Match ✓", "#2b8a3e");
          },
        },
      ],
    },

    scales_order: {
      icon: "⚖️",
      title: "Scale Ranking",
      steps: [
        {
          caption: "The heavier shape pushes its side of the scale down.",
          speak: "The heavier shape pushes its side of the scale down.",
          draw: function (s) {
            svgEl("polygon", { points: "160,104 142,140 178,140", fill: "var(--svg-stand)" }, s);
            svgEl("line", { x1: 72, y1: 84, x2: 248, y2: 120, stroke: "var(--svg-beam)", "stroke-width": 7, "stroke-linecap": "round" }, s);
            drawMiniShapeIcon(s, "circle", 88, 66, 15);
            drawMiniShapeIcon(s, "tri", 232, 100, 18);
            drawMiniBadge(s, 232, 156, "Heavier ↓", "#d97706");
          },
        },
        {
          caption: "Compare every tilted scale to find lightest, middle, and heaviest.",
          speak: "Compare every tilted scale to find lightest, middle, and heaviest.",
          draw: function (s) {
            drawMiniShapeIcon(s, "circle", 72, 92, 18);
            svgEl("text", { x: 116, y: 100, "text-anchor": "middle", "font-size": 24, "font-weight": 900, fill: "var(--accent)" }, s).textContent = "<";
            drawMiniShapeIcon(s, "tri", 160, 92, 18);
            svgEl("text", { x: 204, y: 100, "text-anchor": "middle", "font-size": 24, "font-weight": 900, fill: "var(--accent)" }, s).textContent = "<";
            drawMiniShapeIcon(s, "sq", 248, 92, 18);
            svgEl("text", { x: 72, y: 136, "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: "var(--text-muted)" }, s).textContent = "Lightest";
            svgEl("text", { x: 248, y: 136, "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: "var(--text-muted)" }, s).textContent = "Heaviest";
          },
        },
        {
          caption: "Drag shapes into the boxes in order from lightest to heaviest!",
          speak: "Drag shapes into the boxes in order from lightest to heaviest!",
          draw: function (s) {
            [50, 134, 218].forEach(function (x) {
              drawMiniCell(s, x, 54, 52, "var(--ok-soft)", "#2b8a3e", 12);
            });
            drawMiniShapeIcon(s, "circle", 76, 80, 15);
            drawMiniShapeIcon(s, "tri", 160, 80, 15);
            drawMiniShapeIcon(s, "sq", 244, 80, 15);
            drawMiniBadge(s, 160, 148, "All True ✓", "#2b8a3e");
          },
        },
      ],
    },

    scales_weigh: {
      icon: "⚖️",
      title: "Balance Clues",
      steps: [
        {
          caption: "Read the clue card first: one triangle equals two circles.",
          speak: "Read the clue card first: one triangle equals two circles.",
          draw: function (s) {
            svgEl("rect", { x: 56, y: 52, width: 208, height: 74, rx: 16, fill: "var(--surface-soft)", stroke: "var(--accent)", "stroke-width": 2.5 }, s);
            drawMiniShapeIcon(s, "tri", 110, 89, 20);
            svgEl("text", { x: 160, y: 98, "text-anchor": "middle", "font-size": 28, "font-weight": 900, fill: "var(--text)" }, s).textContent = "=";
            drawMiniShapeIcon(s, "circle", 204, 89, 13);
            drawMiniShapeIcon(s, "circle", 236, 89, 13);
            drawMiniBadge(s, 160, 156, "Clue Card", "#4c6ef5");
          },
        },
        {
          caption: "Count in your head, place circles on the right pan, and press Weigh!",
          speak: "Count in your head, place circles on the right pan, and press Weigh!",
          draw: function (s) {
            svgEl("polygon", { points: "160,104 142,140 178,140", fill: "var(--svg-stand)" }, s);
            svgEl("line", { x1: 68, y1: 100, x2: 252, y2: 100, stroke: "var(--svg-beam)", "stroke-width": 7, "stroke-linecap": "round" }, s);
            drawMiniShapeIcon(s, "tri", 90, 78, 17);
            drawMiniShapeIcon(s, "circle", 214, 82, 12);
            drawMiniShapeIcon(s, "circle", 242, 82, 12);
            drawMiniBadge(s, 160, 162, "Weigh!", "#4c6ef5");
          },
        },
        {
          caption: "When the beam balances completely flat, you cracked it!",
          speak: "When the beam balances completely flat, you cracked it!",
          draw: function (s) {
            svgEl("polygon", { points: "160,104 142,140 178,140", fill: "var(--svg-stand)" }, s);
            svgEl("line", { x1: 68, y1: 100, x2: 252, y2: 100, stroke: "#2b8a3e", "stroke-width": 7, "stroke-linecap": "round" }, s);
            drawMiniShapeIcon(s, "tri", 90, 78, 17);
            drawMiniShapeIcon(s, "circle", 214, 82, 12);
            drawMiniShapeIcon(s, "circle", 242, 82, 12);
            drawMiniBadge(s, 160, 162, "Balanced ✓", "#2b8a3e");
          },
        },
      ],
    },

    scales_algebra: {
      icon: "🎁",
      title: "Gift Box Mystery",
      steps: [
        {
          caption: "Drag identical shapes onto each other across the scale to cancel them.",
          speak: "Drag identical shapes onto each other across the scale to cancel them.",
          draw: function (s) {
            svgEl("line", { x1: 56, y1: 112, x2: 264, y2: 112, stroke: "var(--svg-beam)", "stroke-width": 7, "stroke-linecap": "round" }, s);
            svgEl("text", { x: 82, y: 98, "text-anchor": "middle", "font-size": 30 }, s).textContent = "🎁";
            drawMiniShapeIcon(s, "circle", 122, 92, 12);
            drawMiniShapeIcon(s, "circle", 206, 92, 12);
            drawMiniShapeIcon(s, "circle", 236, 92, 12);
            svgEl("path", { d: "M122,74 Q164,34 206,74", fill: "none", stroke: "#c2255c", "stroke-width": 3, "stroke-dasharray": "6 4" }, s);
            drawMiniBadge(s, 160, 152, "Cancel Twins", "#c2255c");
          },
        },
        {
          caption: "Drag a shape up onto a rule box to swap it for smaller pieces.",
          speak: "Drag a shape up onto a rule box to swap it for smaller pieces.",
          draw: function (s) {
            svgEl("rect", { x: 84, y: 24, width: 152, height: 48, rx: 14, fill: "var(--swap-bg)", stroke: "var(--swap-border)", "stroke-width": 2 }, s);
            drawMiniShapeIcon(s, "tri", 118, 48, 13);
            svgEl("text", { x: 150, y: 54, "text-anchor": "middle", "font-size": 18, "font-weight": 900, fill: "var(--text)" }, s).textContent = "→";
            drawMiniShapeIcon(s, "circle", 184, 48, 10);
            drawMiniShapeIcon(s, "circle", 210, 48, 10);
            svgEl("line", { x1: 64, y1: 132, x2: 256, y2: 132, stroke: "var(--svg-beam)", "stroke-width": 7, "stroke-linecap": "round" }, s);
            svgEl("text", { x: 88, y: 118, "text-anchor": "middle", "font-size": 30 }, s).textContent = "🎁";
            drawMiniShapeIcon(s, "tri", 220, 110, 15);
            drawMiniBadge(s, 160, 164, "Swap Rule", "#d97706");
          },
        },
        {
          caption: "Leave the gift box alone on one side to discover what it weighs!",
          speak: "Leave the gift box alone on one side to discover what it weighs!",
          draw: function (s) {
            svgEl("line", { x1: 64, y1: 112, x2: 256, y2: 112, stroke: "#2b8a3e", "stroke-width": 7, "stroke-linecap": "round" }, s);
            svgEl("text", { x: 96, y: 98, "text-anchor": "middle", "font-size": 34 }, s).textContent = "🎁";
            drawMiniShapeIcon(s, "circle", 204, 92, 13);
            drawMiniShapeIcon(s, "circle", 236, 92, 13);
            drawMiniBadge(s, 160, 156, "Solved ✓", "#2b8a3e");
          },
        },
      ],
    },

    scales_balls: {
      icon: "🎱",
      title: "Heavy Ball Hunt",
      steps: [
        {
          caption: "Put the exact same number of balls on the left and right pans.",
          speak: "Put the exact same number of balls on the left and right pans.",
          draw: function (s) {
            svgEl("line", { x1: 64, y1: 108, x2: 256, y2: 108, stroke: "var(--svg-beam)", "stroke-width": 7, "stroke-linecap": "round" }, s);
            svgEl("circle", { cx: 92, cy: 86, r: 16, fill: "#495057", stroke: "#fff", "stroke-width": 2 }, s);
            svgEl("text", { x: 92, y: 92, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" }, s).textContent = "1";
            svgEl("circle", { cx: 228, cy: 86, r: 16, fill: "#495057", stroke: "#fff", "stroke-width": 2 }, s);
            svgEl("text", { x: 228, y: 92, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" }, s).textContent = "2";
            drawMiniBadge(s, 160, 156, "Equal Groups", "#4c6ef5");
          },
        },
        {
          caption: "If one pan dips down, the heavy ball is hiding on the lower side!",
          speak: "If one pan dips down, the heavy ball is hiding on the lower side!",
          draw: function (s) {
            svgEl("line", { x1: 64, y1: 90, x2: 256, y2: 124, stroke: "var(--svg-beam)", "stroke-width": 7, "stroke-linecap": "round" }, s);
            svgEl("circle", { cx: 92, cy: 68, r: 16, fill: "#2b8a3e", opacity: 0.45 }, s);
            svgEl("text", { x: 92, y: 74, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" }, s).textContent = "✓";
            svgEl("circle", { cx: 228, cy: 102, r: 18, fill: "#f08c00", stroke: "#fff", "stroke-width": 2 }, s);
            svgEl("text", { x: 228, y: 108, "text-anchor": "middle", "font-size": 15, "font-weight": 900, fill: "#fff" }, s).textContent = "2";
            drawMiniBadge(s, 228, 156, "Heavy Here!", "#d97706");
          },
        },
        {
          caption: "If it balances flat, the unweighed ball left off the scale is heavy!",
          speak: "If it balances flat, the unweighed ball left off the scale is heavy!",
          draw: function (s) {
            svgEl("line", { x1: 56, y1: 96, x2: 212, y2: 96, stroke: "#2b8a3e", "stroke-width": 7, "stroke-linecap": "round" }, s);
            svgEl("circle", { cx: 82, cy: 74, r: 14, fill: "#2b8a3e", opacity: 0.45 }, s);
            svgEl("circle", { cx: 186, cy: 74, r: 14, fill: "#2b8a3e", opacity: 0.45 }, s);
            svgEl("circle", { cx: 268, cy: 86, r: 20, fill: "#f08c00", stroke: "#ffd43b", "stroke-width": 3 }, s);
            svgEl("text", { x: 268, y: 92, "text-anchor": "middle", "font-size": 16, "font-weight": 900, fill: "#fff" }, s).textContent = "3";
            drawMiniBadge(s, 160, 154, "Mark Safe & Pick!", "#2b8a3e");
          },
        },
      ],
    },

    sudoku: {
      icon: "🧩",
      title: "Smart Sudoku",
      steps: [
        {
          caption: "Every row, column, and colored box needs one of each picture.",
          speak: "Every row, column, and colored box needs one of each picture.",
          draw: function (s) {
            const icons = ["🦋", "🐝", "🐞", "🌸"];
            const grid = [[0, 1, 2, 3], [2, 3, 0, 1], [1, 0, 3, 2], [3, 2, 1, -1]];
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                drawMiniCell(s, 84 + c * 38, 16 + r * 38, 35, grid[r][c] < 0 ? "var(--accent-soft)" : "var(--surface-soft)", grid[r][c] < 0 ? "var(--accent)" : "var(--border)", 6);
                if (grid[r][c] >= 0) {
                  svgEl("text", { x: 101 + c * 38, y: 40 + r * 38, "text-anchor": "middle", "font-size": 19 }, s).textContent = icons[grid[r][c]];
                } else {
                  svgEl("text", { x: 101 + c * 38, y: 40 + r * 38, "text-anchor": "middle", "font-size": 18, "font-weight": 900, fill: "var(--accent)" }, s).textContent = "?";
                }
              }
            }
          },
        },
        {
          caption: "Tap an empty box and see which pictures are already in its row.",
          speak: "Tap an empty box and see which pictures are already in its row.",
          draw: function (s) {
            const icons = ["🦋", "🐝", "🐞", "🌸"];
            const grid = [[0, 1, 2, 3], [2, 3, 0, 1], [1, 0, 3, 2], [3, 2, 1, -1]];
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const peer = r === 3 || c === 3;
                drawMiniCell(s, 84 + c * 38, 16 + r * 38, 35, peer ? "var(--accent-soft)" : "var(--surface-soft)", peer ? "var(--accent)" : "var(--border)", 6);
                if (grid[r][c] >= 0) svgEl("text", { x: 101 + c * 38, y: 40 + r * 38, "text-anchor": "middle", "font-size": 19 }, s).textContent = icons[grid[r][c]];
                else svgEl("text", { x: 101 + c * 38, y: 40 + r * 38, "text-anchor": "middle", "font-size": 18, "font-weight": 900, fill: "var(--accent)" }, s).textContent = "?";
              }
            }
          },
        },
        {
          caption: "Only the missing picture can fit inside the empty spot!",
          speak: "Only the missing picture can fit inside the empty spot!",
          draw: function (s) {
            const icons = ["🦋", "🐝", "🐞", "🌸"];
            const grid = [[0, 1, 2, 3], [2, 3, 0, 1], [1, 0, 3, 2], [3, 2, 1, 0]];
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const win = r === 3 && c === 3;
                drawMiniCell(s, 84 + c * 38, 16 + r * 38, 35, win ? "var(--ok-soft)" : "var(--surface-soft)", win ? "#2b8a3e" : "var(--border)", 6);
                svgEl("text", { x: 101 + c * 38, y: 40 + r * 38, "text-anchor": "middle", "font-size": 19 }, s).textContent = icons[grid[r][c]];
              }
            }
          },
        },
      ],
    },

    robot: {
      icon: "🤖",
      title: "Lightbot",
      steps: [
        {
          caption: "Look where the robot faces and count steps to the star.",
          speak: "Look where the robot faces and count steps to the star.",
          draw: function (s) {
            for (let c = 0; c < 3; c++) {
              drawMiniCell(s, 72 + c * 62, 54, 54, c === 2 ? "var(--accent-soft)" : "var(--svg-tile)", "var(--border)", 10);
            }
            svgEl("text", { x: 99, y: 90, "text-anchor": "middle", "font-size": 28 }, s).textContent = "🤖";
            svgEl("text", { x: 223, y: 90, "text-anchor": "middle", "font-size": 26 }, s).textContent = "⭐";
            svgEl("path", { d: "M128,81 L186,81", fill: "none", stroke: "#4c6ef5", "stroke-width": 4, "stroke-dasharray": "6 5" }, s);
          },
        },
        {
          caption: "Add arrows to move forward, turn, and finish with Light.",
          speak: "Add arrows to move forward, turn, and finish with Light.",
          draw: function (s) {
            ["⬆️", "⬆️", "💡"].forEach(function (ic, idx) {
              drawMiniCell(s, 74 + idx * 62, 62, 50, "var(--surface-soft)", "var(--accent)", 12);
              svgEl("text", { x: 99 + idx * 62, y: 96, "text-anchor": "middle", "font-size": 24 }, s).textContent = ic;
            });
            drawMiniBadge(s, 160, 148, "Press ▶ Run", "#4c6ef5");
          },
        },
        {
          caption: "Use Step to test one move at a time and light every star!",
          speak: "Use Step to test one move at a time and light every star!",
          draw: function (s) {
            for (let c = 0; c < 3; c++) {
              drawMiniCell(s, 72 + c * 62, 54, 54, c === 2 ? "var(--ok-soft)" : "var(--svg-tile)", c === 2 ? "#2b8a3e" : "var(--border)", 10);
            }
            svgEl("text", { x: 223, y: 90, "text-anchor": "middle", "font-size": 28 }, s).textContent = "🤖";
            svgEl("text", { x: 223, y: 44, "text-anchor": "middle", "font-size": 22 }, s).textContent = "🌟";
            drawMiniBadge(s, 160, 148, "Star Lit ✓", "#2b8a3e");
          },
        },
      ],
    },

    spatial_polyomino: {
      icon: "🧩",
      title: "Tangram Blocks",
      steps: [
        {
          caption: "The glowing cutout is a puzzle mold — fill every square inside it.",
          speak: "The glowing cutout is a puzzle mold. Fill every square inside it.",
          draw: function (s) {
            // Unified 2x2 cutout mold with bold perimeter
            svgEl("rect", { x: 112, y: 42, width: 96, height: 96, rx: 12, fill: "var(--accent-soft)", stroke: "#4c6ef5", "stroke-width": 4 }, s);
            svgEl("line", { x1: 160, y1: 42, x2: 160, y2: 138, stroke: "#4c6ef5", "stroke-width": 1.4, opacity: 0.35 }, s);
            svgEl("line", { x1: 112, y1: 90, x2: 208, y2: 90, stroke: "#4c6ef5", "stroke-width": 1.4, opacity: 0.35 }, s);
            drawMiniBadge(s, 160, 164, "Fill the Mold", "#4c6ef5");
          },
        },
        {
          caption: "Drag a block inside — or tap Rotate ninety degrees to turn it sideways.",
          speak: "Drag a block inside, or tap Rotate ninety degrees to turn it sideways.",
          draw: function (s) {
            svgEl("rect", { x: 112, y: 36, width: 96, height: 96, rx: 12, fill: "var(--accent-soft)", stroke: "#4c6ef5", "stroke-width": 3.5 }, s);
            // Piece 1 already placed on left column
            drawMiniCell(s, 116, 40, 42, "#f59f00");
            drawMiniCell(s, 116, 86, 42, "#f59f00");
            // Piece 2 spinning from horizontal into right column
            svgEl("g", { transform: "translate(238,84) rotate(22)" }, s);
            drawMiniCell(s, 224, 56, 36, "#4c6ef5");
            drawMiniCell(s, 262, 56, 36, "#4c6ef5");
            svgEl("text", { x: 256, y: 42, "text-anchor": "middle", "font-size": 16, "font-weight": 900, fill: "#4c6ef5" }, s).textContent = "↻ 90°";
            svgEl("path", { d: "M222,86 Q198,98 182,86", fill: "none", stroke: "#4c6ef5", "stroke-width": 3.5, "stroke-dasharray": "5 4" }, s);
            drawMiniBadge(s, 160, 162, "Rotate & Fit", "#4c6ef5");
          },
        },
        {
          caption: "All blocks fit tightly inside the mold with zero gaps or overlaps!",
          speak: "All blocks fit tightly inside the mold with zero gaps or overlaps!",
          draw: function (s) {
            svgEl("rect", { x: 110, y: 38, width: 100, height: 100, rx: 14, fill: "var(--ok-soft)", stroke: "#2b8a3e", "stroke-width": 4 }, s);
            drawMiniCell(s, 116, 44, 42, "#f59f00");
            drawMiniCell(s, 116, 90, 42, "#f59f00");
            drawMiniCell(s, 162, 44, 42, "#4c6ef5");
            drawMiniCell(s, 162, 90, 42, "#4c6ef5");
            drawMiniBadge(s, 160, 164, "Perfect Fit ✓", "#2b8a3e");
          },
        },
      ],
    },

    spatial_rotation: {
      icon: "🔄",
      title: "Mental Rotation",
      steps: [
        {
          caption: "Watch the yellow corner dot on the original blue shape.",
          speak: "Watch the yellow corner dot on the original blue shape.",
          draw: function (s) {
            // L-shape upright with yellow anchor dot at bottom-right
            drawMiniCell(s, 128, 30, 32, "#4c6ef5");
            drawMiniCell(s, 128, 64, 32, "#4c6ef5");
            drawMiniCell(s, 128, 98, 32, "#4c6ef5");
            drawMiniCell(s, 162, 98, 32, "#fab005");
            svgEl("circle", { cx: 178, cy: 114, r: 6, fill: "#fff" }, s);
            drawMiniBadge(s, 160, 160, "Track Yellow", "#d97706");
          },
        },
        {
          caption: "Turn it clockwise like a clock hand — never flip it like a mirror!",
          speak: "Turn it clockwise like a clock hand. Never flip it like a mirror!",
          draw: function (s) {
            // True rotated 90 CW on left
            drawMiniCell(s, 58, 70, 26, "#4c6ef5");
            drawMiniCell(s, 86, 70, 26, "#4c6ef5");
            drawMiniCell(s, 114, 70, 26, "#4c6ef5");
            drawMiniCell(s, 58, 98, 26, "#fab005");
            drawMiniBadge(s, 96, 152, "Turn ✓", "#2b8a3e");
            // Flipped mirror decoy on right
            drawMiniCell(s, 206, 40, 26, "#ff6b6b");
            drawMiniCell(s, 206, 68, 26, "#ff6b6b");
            drawMiniCell(s, 206, 96, 26, "#ff6b6b");
            drawMiniCell(s, 178, 96, 26, "#fab005");
            drawMiniBadge(s, 210, 152, "Flipped ✗", "#c92a2a");
          },
        },
        {
          caption: "Tap the matching rotated shape to win!",
          speak: "Tap the matching rotated shape to win!",
          draw: function (s) {
            svgEl("rect", { x: 96, y: 40, width: 128, height: 98, rx: 16, fill: "var(--ok-soft)", stroke: "#2b8a3e", "stroke-width": 3.5 }, s);
            drawMiniCell(s, 114, 58, 32, "#2b8a3e");
            drawMiniCell(s, 148, 58, 32, "#2b8a3e");
            drawMiniCell(s, 182, 58, 32, "#2b8a3e");
            drawMiniCell(s, 114, 92, 32, "#fab005");
            svgEl("circle", { cx: 130, cy: 108, r: 6, fill: "#fff" }, s);
            drawMiniBadge(s, 160, 164, "True Match ✓", "#2b8a3e");
          },
        },
      ],
    },

    spatial_cubes: {
      icon: "🧊",
      title: "3D Cubes",
      steps: [
        {
          caption: "Blocks cannot float in the air — taller stacks rest on blocks below.",
          speak: "Blocks cannot float in the air. Taller stacks rest on blocks below.",
          draw: function (s) {
            const drawIso = function (px, py, col) {
              const dx = 24; const dy = 13; const dz = 26;
              svgEl("polygon", { points: (px - dx) + "," + (py - dz) + " " + px + "," + (py + dy - dz) + " " + px + "," + (py + dy) + " " + (px - dx) + "," + py, fill: col.l, stroke: "#181d29", "stroke-width": 1.3 }, s);
              svgEl("polygon", { points: px + "," + (py + dy - dz) + " " + (px + dx) + "," + (py - dz) + " " + (px + dx) + "," + py + " " + px + "," + (py + dy), fill: col.r, stroke: "#181d29", "stroke-width": 1.3 }, s);
              svgEl("polygon", { points: px + "," + (py - dy - dz) + " " + (px + dx) + "," + (py - dz) + " " + px + "," + (py + dy - dz) + " " + (px - dx) + "," + (py - dz), fill: col.t, stroke: "#181d29", "stroke-width": 1.3 }, s);
            };
            const blue = { t: "#748ffc", l: "#5c7cfa", r: "#3b5bdb" };
            const gold = { t: "#ffd43b", l: "#fcc419", r: "#e67700" };
            drawIso(160, 96, blue);
            drawIso(136, 109, blue);
            drawIso(184, 109, blue);
            drawIso(160, 70, gold);
            drawMiniBadge(s, 160, 164, "Count Every Block", "#4c6ef5");
          },
        },
        {
          caption: "Peek underneath: the hidden blue block holds up the yellow block!",
          speak: "Peek underneath. The hidden blue block holds up the yellow block!",
          draw: function (s) {
            const drawIso = function (px, py, col, op) {
              const dx = 22; const dy = 12; const dz = 24;
              svgEl("polygon", { points: (px - dx) + "," + (py - dz) + " " + px + "," + (py + dy - dz) + " " + px + "," + (py + dy) + " " + (px - dx) + "," + py, fill: col.l, stroke: "#181d29", "stroke-width": 1.3, opacity: op || 1 }, s);
              svgEl("polygon", { points: px + "," + (py + dy - dz) + " " + (px + dx) + "," + (py - dz) + " " + (px + dx) + "," + py + " " + px + "," + (py + dy), fill: col.r, stroke: "#181d29", "stroke-width": 1.3, opacity: op || 1 }, s);
              svgEl("polygon", { points: px + "," + (py - dy - dz) + " " + (px + dx) + "," + (py - dz) + " " + px + "," + (py + dy - dz) + " " + (px - dx) + "," + (py - dz), fill: col.t, stroke: "#181d29", "stroke-width": 1.3, opacity: op || 1 }, s);
            };
            const blue = { t: "#748ffc", l: "#5c7cfa", r: "#3b5bdb" };
            const gold = { t: "#ffd43b", l: "#fcc419", r: "#e67700" };
            drawIso(108, 114, blue, 1);
            drawIso(108, 88, gold, 0.35);
            svgEl("text", { x: 162, y: 100, "text-anchor": "middle", "font-size": 20, "font-weight": 900, fill: "var(--accent)" }, s).textContent = "→";
            drawIso(212, 114, blue, 1);
            drawIso(212, 88, gold, 1);
            drawMiniBadge(s, 160, 164, "Hidden Support!", "#d97706");
          },
        },
        {
          caption: "For shadow maps, shine an imaginary flashlight and paint the flat shadow!",
          speak: "For shadow maps, shine an imaginary flashlight and paint the flat shadow!",
          draw: function (s) {
            drawMiniCell(s, 108, 40, 44, "#4c6ef5");
            drawMiniCell(s, 156, 40, 44, "var(--svg-tile)", "var(--border)");
            drawMiniCell(s, 108, 88, 44, "#4c6ef5");
            drawMiniCell(s, 156, 88, 44, "#4c6ef5");
            drawMiniBadge(s, 160, 164, "Top Shadow ✓", "#2b8a3e");
          },
        },
      ],
    },

    spatial_nets: {
      icon: "📦",
      title: "Cube Folding Nets",
      steps: [
        {
          caption: "Imagine folding each square up along the dashed white creases.",
          speak: "Imagine folding each square up along the dashed white creases.",
          draw: function (s) {
            const net = [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]];
            net.forEach(function (c) {
              drawMiniCell(s, 84 + c[0] * 38, 28 + c[1] * 38, 35, "#4c6ef5", "#fff", 5);
            });
            drawMiniBadge(s, 160, 166, "6 Cube Faces", "#4c6ef5");
          },
        },
        {
          caption: "Watch out! Two flaps on the same side overlap and leave a hole.",
          speak: "Watch out! Two flaps on the same side overlap and leave a hole.",
          draw: function (s) {
            const bad = [[0, 0], [1, 0], [2, 0], [3, 0], [1, 1], [2, 1]];
            bad.forEach(function (c, i) {
              drawMiniCell(s, 84 + c[0] * 38, 44 + c[1] * 38, 35, i >= 4 ? "#ff6b6b" : "#4c6ef5", "#fff", 5);
            });
            drawMiniBadge(s, 160, 156, "Overlap! ✗", "#c92a2a");
          },
        },
        {
          caption: "Opposite faces never touch — skip one square across the strip!",
          speak: "Opposite faces never touch. Skip one square across the strip!",
          draw: function (s) {
            const net = [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]];
            net.forEach(function (c, i) {
              const fill = i === 1 ? "#fab005" : (i === 3 ? "#2b8a3e" : "#4c6ef5");
              drawMiniCell(s, 84 + c[0] * 38, 26 + c[1] * 38, 35, fill, "#fff", 5);
              if (i === 1) svgEl("text", { x: 101 + c[0] * 38, y: 50 + c[1] * 38, "text-anchor": "middle", "font-size": 16 }, s).textContent = "⭐";
              if (i === 3) svgEl("text", { x: 101 + c[0] * 38, y: 50 + c[1] * 38, "text-anchor": "middle", "font-size": 16, "font-weight": 900, fill: "#fff" }, s).textContent = "✓";
            });
            drawMiniBadge(s, 160, 166, "Opposite Face ✓", "#2b8a3e");
          },
        },
      ],
    },
  };

  function getKeyForLevel(level) {
    if (!level) return "matchsticks";
    if (level.family === "matchsticks") return "matchsticks";
    if (level.family === "symmetry") return "symmetry";
    if (level.family === "sudoku") return "sudoku";
    if (level.family === "robot") return "robot";
    if (level.family === "scales") {
      if (level.kind === "order") return "scales_order";
      if (level.kind === "transform") return "scales_algebra";
      if (level.kind === "find_heavy") return "scales_balls";
      return "scales_weigh";
    }
    if (level.family === "spatial") {
      if (level.mode === "rotation") return "spatial_rotation";
      if (level.mode === "cubes") return "spatial_cubes";
      if (level.mode === "nets") return "spatial_nets";
      return "spatial_polyomino";
    }
    return "matchsticks";
  }

  const POST_SPEECH_PAUSE_MS = 750;
  const SILENT_STEP_MS = 3800;
  const SPEECH_WATCHDOG_MS = 15000;
  let activeModal = null;
  let autoTimer = null;
  let watchdogTimer = null;

  function stopAuto() {
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  }

  function close() {
    stopAuto();
    if (activeModal && activeModal.onClose) {
      const cb = activeModal.onClose;
      activeModal.onClose = null;
      cb();
    }
    if (activeModal && activeModal.el && activeModal.el.parentNode) {
      activeModal.el.parentNode.removeChild(activeModal.el);
    }
    activeModal = null;
  }

  function isOpen() {
    return !!activeModal;
  }

  function open(levelOrKey, opts) {
    close();
    const o = opts || {};
    const key = typeof levelOrKey === "string" ? levelOrKey : getKeyForLevel(levelOrKey);
    const ex = EXAMPLES[key] || EXAMPLES.matchsticks;
    markSeen(key);

    let stepIdx = 0;
    let playing = true;
    let runSeq = 0;

    const backdrop = document.createElement("div");
    backdrop.className = "ex-modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", ex.title + " Example");

    const modal = document.createElement("div");
    modal.className = "ex-modal drawer-enter";
    backdrop.appendChild(modal);

    const head = document.createElement("div");
    head.className = "ex-head";
    const titleWrap = document.createElement("div");
    titleWrap.className = "ex-title";
    titleWrap.textContent = ex.icon + " " + ex.title + " · Quick Example";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "drawer-close-btn";
    closeBtn.setAttribute("aria-label", "Close example");
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", close);
    head.appendChild(titleWrap);
    head.appendChild(closeBtn);
    modal.appendChild(head);

    const stageWrap = document.createElement("div");
    stageWrap.className = "ex-stage";
    modal.appendChild(stageWrap);

    const capRow = document.createElement("div");
    capRow.className = "ex-caption-row";
    const capTxt = document.createElement("p");
    capTxt.className = "ex-caption";
    const spkBtn = document.createElement("button");
    spkBtn.type = "button";
    spkBtn.className = "icon-btn ex-speak-btn";
    spkBtn.setAttribute("aria-label", "Replay voice explanation");
    spkBtn.textContent = "🗣️";
    spkBtn.addEventListener("click", function () {
      if (typeof o.speak !== "function") return;
      stopAuto();
      const mySeq = ++runSeq;
      triggerStepSpeech(mySeq, playing);
    });
    capRow.appendChild(capTxt);
    capRow.appendChild(spkBtn);
    modal.appendChild(capRow);

    const dotsRow = document.createElement("div");
    dotsRow.className = "ex-dots";
    modal.appendChild(dotsRow);

    const ctrlRow = document.createElement("div");
    ctrlRow.className = "ex-controls";
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "ctrl-btn";
    backBtn.textContent = "◀ Back";
    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "ctrl-btn";
    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "next-btn";
    ctrlRow.appendChild(backBtn);
    ctrlRow.appendChild(playBtn);
    ctrlRow.appendChild(nextBtn);
    modal.appendChild(ctrlRow);

    function finishOrAdvance(expectedSeq, delayMs) {
      stopAuto();
      if (expectedSeq !== runSeq || !playing || !activeModal) return;
      if (stepIdx < ex.steps.length - 1) {
        autoTimer = setTimeout(function () {
          if (expectedSeq !== runSeq || !playing || !activeModal) return;
          stepIdx++;
          renderStep(true);
        }, delayMs);
      } else {
        playing = false;
        playBtn.textContent = "▶ Replay";
      }
    }

    function triggerStepSpeech(expectedSeq, autoContinue) {
      const st = ex.steps[stepIdx];
      const hasSpeak = typeof o.speak === "function";
      const supportsOnEnd = hasSpeak && o.speak.length >= 3;
      const startedAt = Date.now();
      let settled = false;

      const onSpeechDone = function () {
        if (settled || expectedSeq !== runSeq || !activeModal) return;
        settled = true;
        if (watchdogTimer) {
          clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
        if (autoContinue && playing) {
          const elapsed = Date.now() - startedAt;
          finishOrAdvance(expectedSeq, elapsed < 300 ? SILENT_STEP_MS : POST_SPEECH_PAUSE_MS);
        }
      };

      if (autoContinue && playing) {
        if (supportsOnEnd) {
          watchdogTimer = setTimeout(onSpeechDone, SPEECH_WATCHDOG_MS);
          o.speak(st.speak, spkBtn, onSpeechDone);
        } else {
          if (hasSpeak) o.speak(st.speak, spkBtn);
          finishOrAdvance(expectedSeq, SILENT_STEP_MS);
        }
      } else if (hasSpeak) {
        o.speak(st.speak, spkBtn);
      }
    }

    function renderStep(speakNow) {
      stopAuto();
      const mySeq = ++runSeq;
      const st = ex.steps[stepIdx];
      stageWrap.innerHTML = "";
      const svg = newStage();
      st.draw(svg);
      stageWrap.appendChild(svg);
      capTxt.textContent = st.caption;

      dotsRow.innerHTML = "";
      ex.steps.forEach(function (_, i) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "ex-dot" + (i === stepIdx ? " active" : "");
        d.setAttribute("aria-label", "Step " + (i + 1));
        d.addEventListener("click", function () {
          stepIdx = i;
          playing = false;
          renderStep(true);
        });
        dotsRow.appendChild(d);
      });

      backBtn.disabled = stepIdx === 0;
      playBtn.textContent = playing ? "⏸ Pause" : (stepIdx === ex.steps.length - 1 ? "▶ Replay" : "▶ Play");
      nextBtn.textContent = stepIdx === ex.steps.length - 1 ? "Got it! ✓" : "Next ▶";

      const shouldSpeak = !!(speakNow && o.soundEnabled !== false && typeof o.speak === "function");
      if (shouldSpeak) {
        triggerStepSpeech(mySeq, playing);
      } else {
        if (typeof o.stopSpeak === "function") o.stopSpeak();
        if (playing) finishOrAdvance(mySeq, SILENT_STEP_MS);
      }
    }

    backBtn.addEventListener("click", function () {
      if (stepIdx > 0) {
        stepIdx--;
        playing = false;
        renderStep(true);
      }
    });

    playBtn.addEventListener("click", function () {
      if (playing) {
        playing = false;
        runSeq++;
        stopAuto();
        if (typeof o.stopSpeak === "function") o.stopSpeak();
        playBtn.textContent = stepIdx === ex.steps.length - 1 ? "▶ Replay" : "▶ Play";
      } else {
        if (stepIdx === ex.steps.length - 1) stepIdx = 0;
        playing = true;
        renderStep(true);
      }
    });

    nextBtn.addEventListener("click", function () {
      if (stepIdx < ex.steps.length - 1) {
        stepIdx++;
        playing = false;
        renderStep(true);
      } else {
        close();
      }
    });

    backdrop.addEventListener("pointerdown", function (ev) {
      if (ev.target === backdrop) close();
    });

    document.body.appendChild(backdrop);
    activeModal = { el: backdrop, onClose: o.onClose || null };
    renderStep(true);
  }

  global.WorkedExamples = {
    EXAMPLES: EXAMPLES,
    getKeyForLevel: getKeyForLevel,
    hasSeen: hasSeen,
    markSeen: markSeen,
    open: open,
    close: close,
    isOpen: isOpen,
  };
})(typeof window !== "undefined" ? window : globalThis);
