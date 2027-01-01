/* Logic Lab — Universal Visual Worked Examples (Ages 6-8)
 * Pure Vanilla JS + inline SVG, zero external dependencies, 100% offline.
 * 24 dedicated non-spoiler animated demos (3 steps each = 72 narrated lines),
 * covering every puzzle type and subtype across all 6 logic modules.
 * Exposes window.WorkedExamples.
 */
(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const SEEN_KEY = "logic_lab_seen_ex_v2";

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

  function drawMiniBadge(svg, x, y, txt, fill, w) {
    const bw = w || 108;
    const g = svgEl("g", {}, svg);
    svgEl("rect", { x: x - bw / 2, y: y - 13, width: bw, height: 26, rx: 13, fill: fill || "#2b8a3e" }, g);
    const t = svgEl("text", { x: x, y: y + 4.5, "text-anchor": "middle", "font-size": 12, "font-weight": 900, fill: "#fff" }, g);
    t.textContent = txt;
    return g;
  }

  function drawMiniShapeIcon(svg, kind, x, y, r) {
    if (kind === "circle") svgEl("circle", { cx: x, cy: y, r: r, fill: "#4c6ef5", stroke: "#fff", "stroke-width": 1.6 }, svg);
    else if (kind === "tri") svgEl("polygon", { points: x + "," + (y - r) + " " + (x + r) + "," + (y + r) + " " + (x - r) + "," + (y + r), fill: "#f59f00", stroke: "#fff", "stroke-width": 1.6 }, svg);
    else if (kind === "sq") svgEl("rect", { x: x - r, y: y - r, width: r * 2, height: r * 2, rx: 4, fill: "#20c997", stroke: "#fff", "stroke-width": 1.6 }, svg);
    else svgEl("rect", { x: x - r, y: y - r, width: r * 2, height: r * 2, rx: 5, fill: "#f06595", stroke: "#fff", "stroke-width": 1.6 }, svg);
  }

  function drawMiniDigit(svg, x, y, w, h, activeSegs, hiSeg, opGhostSeg) {
    const segs = {
      t: [x, y, x + w, y],
      m: [x, y + h, x + w, y + h],
      b: [x, y + h * 2, x + w, y + h * 2],
      tl: [x, y, x, y + h],
      tr: [x + w, y, x + w, y + h],
      bl: [x, y + h, x, y + h * 2],
      br: [x + w, y + h, x + w, y + h * 2],
    };
    const act = new Set(activeSegs || []);
    Object.keys(segs).forEach(function (k) {
      const p = segs[k];
      if (act.has(k)) {
        const col = k === hiSeg ? "#51cf66" : "#d49b57";
        const hd = k === hiSeg ? "#2b8a3e" : "#e03131";
        drawMiniStick(svg, p[0], p[1], p[2], p[3], { w: 7, color: col, head: hd });
      } else if (k === opGhostSeg) {
        drawMiniStick(svg, p[0], p[1], p[2], p[3], { dashed: true, color: "#4c6ef5", w: 4 });
      } else {
        svgEl("line", { x1: p[0], y1: p[1], x2: p[2], y2: p[3], stroke: "var(--border)", "stroke-width": 2.5, "stroke-dasharray": "3 5", opacity: 0.45 }, svg);
      }
    });
  }

  function drawMiniIso(svg, px, py, col, op) {
    const dx = 22;
    const dy = 12;
    const dz = 24;
    svgEl("polygon", { points: (px - dx) + "," + (py - dz) + " " + px + "," + (py + dy - dz) + " " + px + "," + (py + dy) + " " + (px - dx) + "," + py, fill: col.l, stroke: "#181d29", "stroke-width": 1.3, opacity: op || 1 }, svg);
    svgEl("polygon", { points: px + "," + (py + dy - dz) + " " + (px + dx) + "," + (py - dz) + " " + (px + dx) + "," + py + " " + px + "," + (py + dy), fill: col.r, stroke: "#181d29", "stroke-width": 1.3, opacity: op || 1 }, svg);
    svgEl("polygon", { points: px + "," + (py - dy - dz) + " " + (px + dx) + "," + (py - dz) + " " + px + "," + (py + dy - dz) + " " + (px - dx) + "," + (py - dz), fill: col.t, stroke: "#181d29", "stroke-width": 1.3, opacity: op || 1 }, svg);
  }

  // -------------------------------------------------------------------
  // 24 Dedicated Worked Examples (3 concise visual steps each = 72 lines)
  // -------------------------------------------------------------------
  const EXAMPLES = {
    // 1. Matchsticks: Square Move
    matchsticks_move: {
      icon: "🥢",
      title: "Move Matchsticks",
      steps: [
        {
          caption: "Spot the extra stick sticking out from the squares.",
          speak: "Spot the extra stick sticking out from the squares.",
          draw: function (s) {
            svgEl("rect", { x: 84, y: 58, width: 64, height: 64, fill: "rgba(116,143,252,0.12)" }, s);
            svgEl("rect", { x: 148, y: 58, width: 64, height: 64, fill: "rgba(116,143,252,0.12)" }, s);
            drawMiniStick(s, 84, 58, 148, 58);
            drawMiniStick(s, 84, 122, 148, 122);
            drawMiniStick(s, 148, 122, 212, 122);
            drawMiniStick(s, 84, 58, 84, 122);
            drawMiniStick(s, 148, 58, 148, 122);
            drawMiniStick(s, 212, 58, 212, 122);
            drawMiniStick(s, 212, 122, 266, 122, { color: "#ff6b6b", head: "#c92a2a" });
            drawMiniBadge(s, 238, 154, "Loose!", "#c92a2a", 86);
          },
        },
        {
          caption: "Drag or tap a stick to move it into an open dotted slot.",
          speak: "Drag or tap a stick to move it into an open dotted slot.",
          draw: function (s) {
            drawMiniStick(s, 84, 58, 148, 58);
            drawMiniStick(s, 148, 58, 212, 58, { dashed: true, color: "#4c6ef5", w: 5 });
            drawMiniStick(s, 84, 122, 148, 122);
            drawMiniStick(s, 148, 122, 212, 122);
            drawMiniStick(s, 84, 58, 84, 122);
            drawMiniStick(s, 148, 58, 148, 122);
            drawMiniStick(s, 212, 58, 212, 122);
            drawMiniStick(s, 212, 122, 266, 122, { color: "#fcc419", opacity: 0.55 });
            svgEl("path", { d: "M238,116 Q228,70 184,56", fill: "none", stroke: "#4c6ef5", "stroke-width": 4, "stroke-dasharray": "6 5" }, s);
            svgEl("text", { x: 182, y: 48, "text-anchor": "middle", "font-size": 20 }, s).textContent = "👆";
          },
        },
        {
          caption: "Share walls to build clean shapes with zero loose sticks!",
          speak: "Share walls to build clean shapes with zero loose sticks!",
          draw: function (s) {
            svgEl("rect", { x: 96, y: 56, width: 64, height: 64, fill: "rgba(43,138,62,0.22)", rx: 4 }, s);
            svgEl("rect", { x: 160, y: 56, width: 64, height: 64, fill: "rgba(43,138,62,0.22)", rx: 4 }, s);
            drawMiniStick(s, 96, 56, 160, 56);
            drawMiniStick(s, 160, 56, 224, 56);
            drawMiniStick(s, 96, 120, 160, 120);
            drawMiniStick(s, 160, 120, 224, 120);
            drawMiniStick(s, 96, 56, 96, 120);
            drawMiniStick(s, 160, 56, 160, 120, { color: "#51cf66", head: "#2b8a3e" });
            drawMiniStick(s, 224, 56, 224, 120);
            drawMiniBadge(s, 160, 158, "2 Squares ✓", "#2b8a3e", 112);
          },
        },
      ],
    },

    // 2. Matchsticks: Remove Sticks
    matchsticks_remove: {
      icon: "✂️",
      title: "Remove Matchsticks",
      steps: [
        {
          caption: "Look carefully for hidden big outer squares too, not just small ones.",
          speak: "Look carefully for hidden big outer squares too, not just small ones.",
          draw: function (s) {
            svgEl("rect", { x: 106, y: 26, width: 108, height: 108, fill: "rgba(76,110,245,0.12)", stroke: "#4c6ef5", "stroke-width": 2.5, "stroke-dasharray": "6 4" }, s);
            [106, 160, 214].forEach(function (x) { drawMiniStick(s, x, 26, x, 80, { w: 7 }); drawMiniStick(s, x, 80, x, 134, { w: 7 }); });
            [26, 80, 134].forEach(function (y) { drawMiniStick(s, 106, y, 160, y, { w: 7 }); drawMiniStick(s, 160, y, 214, y, { w: 7 }); });
            drawMiniBadge(s, 160, 162, "4 Small + 1 Big", "#3b5bdb", 132);
          },
        },
        {
          caption: "Tap an inside stick to remove it — or drag it to the trash.",
          speak: "Tap an inside stick to remove it, or drag it to the trash.",
          draw: function (s) {
            [106, 214].forEach(function (x) { drawMiniStick(s, x, 26, x, 80, { w: 7 }); drawMiniStick(s, x, 80, x, 134, { w: 7 }); });
            [26, 134].forEach(function (y) { drawMiniStick(s, 106, y, 160, y, { w: 7 }); drawMiniStick(s, 160, y, 214, y, { w: 7 }); });
            drawMiniStick(s, 106, 80, 160, 80, { w: 7 });
            drawMiniStick(s, 160, 80, 214, 80, { w: 7 });
            drawMiniStick(s, 160, 80, 160, 134, { w: 7 });
            drawMiniStick(s, 160, 26, 160, 80, { w: 7, color: "#ff6b6b", head: "#c92a2a" });
            svgEl("text", { x: 184, y: 60, "font-size": 20 }, s).textContent = "👆";
            drawMiniBadge(s, 160, 162, "Tap to Remove", "#c92a2a", 124);
          },
        },
        {
          caption: "Now count what stays — zero loose sticks, exact target count!",
          speak: "Now count what stays. Zero loose sticks and the exact target count!",
          draw: function (s) {
            svgEl("rect", { x: 106, y: 26, width: 108, height: 108, fill: "rgba(76,110,245,0.12)" }, s);
            svgEl("rect", { x: 106, y: 80, width: 54, height: 54, fill: "rgba(43,138,62,0.22)" }, s);
            svgEl("rect", { x: 160, y: 80, width: 54, height: 54, fill: "rgba(43,138,62,0.22)" }, s);
            [106, 214].forEach(function (x) { drawMiniStick(s, x, 26, x, 80, { w: 7 }); drawMiniStick(s, x, 80, x, 134, { w: 7 }); });
            [26, 134].forEach(function (y) { drawMiniStick(s, 106, y, 160, y, { w: 7 }); drawMiniStick(s, 160, y, 214, y, { w: 7 }); });
            drawMiniStick(s, 106, 80, 160, 80, { w: 7 });
            drawMiniStick(s, 160, 80, 214, 80, { w: 7 });
            drawMiniStick(s, 160, 80, 160, 134, { w: 7 });
            drawMiniStick(s, 160, 26, 160, 80, { dashed: true, color: "#4c6ef5", w: 4 });
            drawMiniBadge(s, 160, 162, "2 Small + 1 Big = 3 ✓", "#2b8a3e", 162);
          },
        },
      ],
    },

    // 3. Matchsticks: 60° Triangular Grid
    matchsticks_tri: {
      icon: "🔺",
      title: "Triangle Sticks",
      steps: [
        {
          caption: "Every stick on this slanted grid is the exact same length!",
          speak: "Every stick on this slanted grid is the exact same length!",
          draw: function (s) {
            svgEl("polygon", { points: "160,34 114,114 206,114", fill: "rgba(43,138,62,0.16)" }, s);
            drawMiniStick(s, 160, 34, 114, 114, { w: 8 });
            drawMiniStick(s, 160, 34, 206, 114, { w: 8 });
            drawMiniStick(s, 114, 114, 206, 114, { w: 8 });
            drawMiniBadge(s, 160, 154, "Equal Slanted Sides", "#3b5bdb", 148);
          },
        },
        {
          caption: "Share a slanted wall to build two triangles with just five sticks.",
          speak: "Share a slanted wall to build two triangles with just five sticks.",
          draw: function (s) {
            svgEl("polygon", { points: "140,38 94,118 186,118", fill: "rgba(43,138,62,0.16)" }, s);
            svgEl("polygon", { points: "140,38 232,38 186,118", fill: "rgba(76,110,245,0.16)" }, s);
            drawMiniStick(s, 140, 38, 94, 118, { w: 7 });
            drawMiniStick(s, 94, 118, 186, 118, { w: 7 });
            drawMiniStick(s, 140, 38, 232, 38, { w: 7 });
            drawMiniStick(s, 232, 38, 186, 118, { w: 7 });
            drawMiniStick(s, 140, 38, 186, 118, { w: 8, color: "#51cf66", head: "#2b8a3e" });
            drawMiniBadge(s, 160, 156, "Shared Wall!", "#2b8a3e", 116);
          },
        },
        {
          caption: "Watch for big triangles made of four smaller triangles inside!",
          speak: "Watch for big triangles made of four smaller triangles inside!",
          draw: function (s) {
            svgEl("polygon", { points: "160,24 92,138 228,138", fill: "rgba(76,110,245,0.12)", stroke: "#4c6ef5", "stroke-width": 2.5, "stroke-dasharray": "5 4" }, s);
            drawMiniStick(s, 160, 24, 126, 81, { w: 6 });
            drawMiniStick(s, 126, 81, 92, 138, { w: 6 });
            drawMiniStick(s, 160, 24, 194, 81, { w: 6 });
            drawMiniStick(s, 194, 81, 228, 138, { w: 6 });
            drawMiniStick(s, 92, 138, 160, 138, { w: 6 });
            drawMiniStick(s, 160, 138, 228, 138, { w: 6 });
            drawMiniStick(s, 126, 81, 194, 81, { w: 6, color: "#fab005", head: "#d97706" });
            drawMiniStick(s, 126, 81, 160, 138, { w: 6, color: "#fab005", head: "#d97706" });
            drawMiniStick(s, 194, 81, 160, 138, { w: 6, color: "#fab005", head: "#d97706" });
            drawMiniBadge(s, 160, 166, "4 Small + 1 Big = 5 ✓", "#2b8a3e", 160);
          },
        },
      ],
    },

    // 4. Matchsticks: 45° Diagonals
    matchsticks_diag: {
      icon: "🔷",
      title: "Diagonal Sticks",
      steps: [
        {
          caption: "Here sticks can also slant diagonally right through a square!",
          speak: "Here sticks can also slant diagonally right through a square!",
          draw: function (s) {
            drawMiniStick(s, 118, 42, 202, 42, { w: 7 });
            drawMiniStick(s, 118, 126, 202, 126, { w: 7 });
            drawMiniStick(s, 118, 42, 118, 126, { w: 7 });
            drawMiniStick(s, 202, 42, 202, 126, { w: 7 });
            drawMiniStick(s, 118, 42, 202, 126, { dashed: true, color: "#0c8599", w: 4.5 });
            drawMiniBadge(s, 160, 158, "Slanted Slot!", "#0c8599", 116);
          },
        },
        {
          caption: "One diagonal stick cuts one square into two right triangles.",
          speak: "One diagonal stick cuts one square into two right triangles.",
          draw: function (s) {
            svgEl("polygon", { points: "118,42 202,42 202,126", fill: "rgba(12,133,153,0.18)" }, s);
            svgEl("polygon", { points: "118,42 118,126 202,126", fill: "rgba(76,110,245,0.16)" }, s);
            drawMiniStick(s, 118, 42, 202, 42, { w: 7 });
            drawMiniStick(s, 118, 126, 202, 126, { w: 7 });
            drawMiniStick(s, 118, 42, 118, 126, { w: 7 });
            drawMiniStick(s, 202, 42, 202, 126, { w: 7 });
            drawMiniStick(s, 118, 42, 202, 126, { w: 8, color: "#51cf66", head: "#2b8a3e" });
            drawMiniBadge(s, 160, 158, "1 Square + 2 ▲ ✓", "#2b8a3e", 136);
          },
        },
        {
          caption: "Remember: a tilted diamond turned sideways counts as a square too!",
          speak: "Remember: a tilted diamond turned sideways counts as a square too!",
          draw: function (s) {
            svgEl("polygon", { points: "160,26 218,84 160,142 102,84", fill: "rgba(214,51,108,0.16)" }, s);
            drawMiniStick(s, 160, 26, 218, 84, { w: 8 });
            drawMiniStick(s, 218, 84, 160, 142, { w: 8 });
            drawMiniStick(s, 160, 142, 102, 84, { w: 8 });
            drawMiniStick(s, 102, 84, 160, 26, { w: 8 });
            drawMiniBadge(s, 160, 166, "Tilted Square ✓", "#c2255c", 130);
          },
        },
      ],
    },

    // 5. Matchsticks: Olympiad Brainteasers (Free the Star & Flip)
    matchsticks_olympiad: {
      icon: "🌟",
      title: "Brainteaser Tricks",
      steps: [
        {
          caption: "Here the star is trapped inside the cup — you must free it!",
          speak: "Here the star is trapped inside the cup. You must free it!",
          draw: function (s) {
            svgEl("circle", { cx: 132, cy: 84, r: 22, fill: "rgba(250,176,5,0.22)", stroke: "#fab005", "stroke-width": 2 }, s);
            svgEl("text", { x: 132, y: 93, "text-anchor": "middle", "font-size": 26 }, s).textContent = "⭐";
            drawMiniStick(s, 98, 48, 98, 120, { w: 8, color: "#ff6b6b", head: "#c92a2a" });
            drawMiniStick(s, 98, 120, 166, 120, { w: 8, color: "#ff6b6b", head: "#c92a2a" });
            drawMiniStick(s, 166, 48, 166, 120, { w: 8 });
            drawMiniStick(s, 166, 120, 234, 120, { w: 8 });
            drawMiniBadge(s, 160, 158, "Star Trapped!", "#c92a2a", 122);
          },
        },
        {
          caption: "Keep the two sticks that stay put, and slide just two red sticks!",
          speak: "Keep the two sticks that stay put, and slide just two red sticks!",
          draw: function (s) {
            svgEl("circle", { cx: 132, cy: 84, r: 22, fill: "rgba(250,176,5,0.22)", stroke: "#fab005", "stroke-width": 2 }, s);
            svgEl("text", { x: 132, y: 93, "text-anchor": "middle", "font-size": 26 }, s).textContent = "⭐";
            drawMiniStick(s, 166, 48, 166, 120, { w: 8 });
            drawMiniStick(s, 166, 120, 234, 120, { w: 8 });
            drawMiniStick(s, 234, 48, 234, 120, { dashed: true, color: "#4c6ef5", w: 5 });
            drawMiniStick(s, 234, 120, 290, 120, { dashed: true, color: "#4c6ef5", w: 5 });
            svgEl("path", { d: "M108,42 Q170,12 228,42", fill: "none", stroke: "#4c6ef5", "stroke-width": 3.5, "stroke-dasharray": "6 4" }, s);
            drawMiniBadge(s, 160, 158, "Only 2 Moves!", "#3b5bdb", 120);
          },
        },
        {
          caption: "The exact same cup shape moved sideways, and the star is free!",
          speak: "The exact same cup shape moved sideways, and the star is free!",
          draw: function (s) {
            svgEl("circle", { cx: 112, cy: 84, r: 22, fill: "rgba(250,176,5,0.28)", stroke: "#2b8a3e", "stroke-width": 2.4 }, s);
            svgEl("text", { x: 112, y: 93, "text-anchor": "middle", "font-size": 26 }, s).textContent = "⭐";
            drawMiniStick(s, 164, 48, 164, 120, { w: 8 });
            drawMiniStick(s, 164, 120, 224, 120, { w: 8 });
            drawMiniStick(s, 224, 48, 224, 120, { w: 8, color: "#51cf66", head: "#2b8a3e" });
            drawMiniStick(s, 224, 120, 282, 120, { w: 8, color: "#51cf66", head: "#2b8a3e" });
            drawMiniBadge(s, 160, 158, "Star Free! ✓", "#2b8a3e", 118);
          },
        },
      ],
    },

    // 6. Matchsticks: 7-Segment Arithmetic
    matchsticks_math: {
      icon: "🔢",
      title: "Matchstick Math",
      steps: [
        {
          caption: "Check the equation first — six plus four does not equal four!",
          speak: "Check the equation first. Six plus four does not equal four!",
          draw: function (s) {
            drawMiniDigit(s, 36, 36, 34, 34, ["t", "tl", "m", "bl", "br", "b"]);
            drawMiniStick(s, 90, 70, 118, 70, { w: 6.5 });
            drawMiniStick(s, 104, 56, 104, 84, { w: 6.5, color: "#ff6b6b", head: "#c92a2a" });
            drawMiniDigit(s, 138, 36, 34, 34, ["tl", "tr", "m", "br"]);
            svgEl("line", { x1: 192, y1: 63, x2: 218, y2: 63, stroke: "var(--text-muted)", "stroke-width": 5 }, s);
            svgEl("line", { x1: 192, y1: 77, x2: 218, y2: 77, stroke: "var(--text-muted)", "stroke-width": 5 }, s);
            drawMiniDigit(s, 240, 36, 34, 34, ["tl", "tr", "m", "br"]);
            drawMiniBadge(s, 160, 154, "6 + 4 ≠ 4", "#c92a2a", 104);
          },
        },
        {
          caption: "Borrow one stick from the plus sign and drop it onto the six!",
          speak: "Borrow one stick from the plus sign and drop it onto the six!",
          draw: function (s) {
            drawMiniDigit(s, 36, 36, 34, 34, ["t", "tl", "m", "bl", "br", "b"], null, "tr");
            drawMiniStick(s, 90, 70, 118, 70, { w: 6.5 });
            drawMiniStick(s, 104, 56, 104, 84, { w: 6.5, color: "#fcc419", opacity: 0.45 });
            drawMiniDigit(s, 138, 36, 34, 34, ["tl", "tr", "m", "br"]);
            svgEl("line", { x1: 192, y1: 63, x2: 218, y2: 63, stroke: "var(--text-muted)", "stroke-width": 5 }, s);
            svgEl("line", { x1: 192, y1: 77, x2: 218, y2: 77, stroke: "var(--text-muted)", "stroke-width": 5 }, s);
            drawMiniDigit(s, 240, 36, 34, 34, ["tl", "tr", "m", "br"]);
            svgEl("path", { d: "M104,48 Q90,14 70,42", fill: "none", stroke: "#4c6ef5", "stroke-width": 3.5, "stroke-dasharray": "5 4" }, s);
            drawMiniBadge(s, 160, 154, "+ becomes −", "#3b5bdb", 122);
          },
        },
        {
          caption: "Now eight minus four equals four — math solved with one move!",
          speak: "Now eight minus four equals four. Math solved with one move!",
          draw: function (s) {
            drawMiniDigit(s, 36, 36, 34, 34, ["t", "tl", "tr", "m", "bl", "br", "b"], "tr");
            drawMiniStick(s, 90, 70, 118, 70, { w: 6.5 });
            drawMiniDigit(s, 138, 36, 34, 34, ["tl", "tr", "m", "br"]);
            svgEl("line", { x1: 192, y1: 63, x2: 218, y2: 63, stroke: "var(--text-muted)", "stroke-width": 5 }, s);
            svgEl("line", { x1: 192, y1: 77, x2: 218, y2: 77, stroke: "var(--text-muted)", "stroke-width": 5 }, s);
            drawMiniDigit(s, 240, 36, 34, 34, ["tl", "tr", "m", "br"]);
            drawMiniBadge(s, 160, 154, "8 − 4 = 4 ✓", "#2b8a3e", 116);
          },
        },
      ],
    },

    // 7. Symmetry: Vertical Mirror
    symmetry_v: {
      icon: "🦋",
      title: "Vertical Mirror",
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
            svgEl("line", { x1: 160, y1: 18, x2: 160, y2: 158, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            drawMiniBadge(s, 160, 173, "Mirror Line", "#d97706", 104);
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
            svgEl("line", { x1: 160, y1: 18, x2: 160, y2: 158, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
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
            drawMiniBadge(s, 160, 170, "Exact Match ✓", "#2b8a3e", 118);
          },
        },
      ],
    },

    // 8. Symmetry: Horizontal Water Mirror
    symmetry_h: {
      icon: "💧",
      title: "Water Mirror",
      steps: [
        {
          caption: "Imagine a calm lake along the horizontal dashed line in the middle.",
          speak: "Imagine a calm lake along the horizontal dashed line in the middle.",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 3; c++) {
                const isBlue = (r === 1 && c === 0) || (r === 1 && c === 1) || (r === 0 && c === 1);
                drawMiniCell(s, 106 + c * 38, 18 + r * 36, 33, isBlue ? "#4c6ef5" : "var(--svg-tile)", "var(--border)");
              }
            }
            svgEl("line", { x1: 72, y1: 88, x2: 248, y2: 88, stroke: "#0c8599", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            drawMiniBadge(s, 160, 174, "Water Line", "#0c8599", 104);
          },
        },
        {
          caption: "Tiles close to the water stay close; top tiles reflect far down!",
          speak: "Tiles close to the water stay close. Top tiles reflect far down!",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 3; c++) {
                const isBlue = (r === 1 && c === 0) || (r === 1 && c === 1) || (r === 0 && c === 1);
                const isMir = (r === 2 && c === 1) || (r === 3 && c === 1);
                drawMiniCell(s, 106 + c * 38, 18 + r * 36, 33, isBlue ? "#4c6ef5" : (isMir ? "#74c0fc" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 72, y1: 88, x2: 248, y2: 88, stroke: "#0c8599", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            svgEl("text", { x: 160, y: 74, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" }, s).textContent = "1";
            svgEl("text", { x: 160, y: 39, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" }, s).textContent = "2";
            svgEl("text", { x: 160, y: 111, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#1864ab" }, s).textContent = "1";
            svgEl("text", { x: 160, y: 147, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#1864ab" }, s).textContent = "2";
          },
        },
        {
          caption: "Check upside down — your water reflection matches perfectly!",
          speak: "Check upside down. Your water reflection matches perfectly!",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 3; c++) {
                const isBlue = (r === 1 && c === 0) || (r === 1 && c === 1) || (r === 0 && c === 1);
                const isMir = (r === 2 && c === 0) || (r === 2 && c === 1) || (r === 3 && c === 1);
                drawMiniCell(s, 106 + c * 38, 18 + r * 36, 33, isBlue ? "#4c6ef5" : (isMir ? "#2b8a3e" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 72, y1: 88, x2: 248, y2: 88, stroke: "#0c8599", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            drawMiniBadge(s, 160, 174, "Water Match ✓", "#2b8a3e", 120);
          },
        },
      ],
    },

    // 9. Symmetry: 4-Way Kaleidoscope (v+h)
    symmetry_vh: {
      icon: "✨",
      title: "4-Way Kaleidoscope",
      steps: [
        {
          caption: "Two mirrors cross in the center, making four matching corners!",
          speak: "Two mirrors cross in the center, making four matching corners!",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (r === 0 && c === 1) || (r === 1 && c === 0) || (r === 1 && c === 1);
                drawMiniCell(s, 86 + c * 38, 18 + r * 36, 33, isBlue ? "#4c6ef5" : "var(--svg-tile)", "var(--border)");
              }
            }
            svgEl("line", { x1: 160, y1: 12, x2: 160, y2: 160, stroke: "#f08c00", "stroke-width": 3.5, "stroke-dasharray": "6 4" }, s);
            svgEl("line", { x1: 76, y1: 88, x2: 244, y2: 88, stroke: "#0c8599", "stroke-width": 3.5, "stroke-dasharray": "6 4" }, s);
          },
        },
        {
          caption: "First flip across the side mirror, then flip both halves down!",
          speak: "First flip across the side mirror, then flip both halves down!",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (r === 0 && c === 1) || (r === 1 && c === 0) || (r === 1 && c === 1);
                const isTR = (r === 0 && c === 2) || (r === 1 && c === 3) || (r === 1 && c === 2);
                drawMiniCell(s, 86 + c * 38, 18 + r * 36, 33, isBlue ? "#4c6ef5" : (isTR ? "#74c0fc" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 160, y1: 12, x2: 160, y2: 160, stroke: "#f08c00", "stroke-width": 3.5, "stroke-dasharray": "6 4" }, s);
            svgEl("line", { x1: 76, y1: 88, x2: 244, y2: 88, stroke: "#0c8599", "stroke-width": 3.5, "stroke-dasharray": "6 4" }, s);
            drawMiniBadge(s, 160, 174, "Flip Right, Then Down", "#3b5bdb", 150);
          },
        },
        {
          caption: "All four corners match like a sparkling snowflake!",
          speak: "All four corners match like a sparkling snowflake!",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const rr = r < 2 ? r : 3 - r;
                const cc = c < 2 ? c : 3 - c;
                const on = (rr === 0 && cc === 1) || (rr === 1 && cc === 0) || (rr === 1 && cc === 1);
                const isBlue = r < 2 && c < 2 && on;
                drawMiniCell(s, 86 + c * 38, 18 + r * 36, 33, isBlue ? "#4c6ef5" : (on ? "#2b8a3e" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 160, y1: 12, x2: 160, y2: 158, stroke: "#f08c00", "stroke-width": 3.5, "stroke-dasharray": "6 4" }, s);
            svgEl("line", { x1: 76, y1: 88, x2: 244, y2: 88, stroke: "#0c8599", "stroke-width": 3.5, "stroke-dasharray": "6 4" }, s);
            drawMiniBadge(s, 160, 174, "4-Way Match ✓", "#2b8a3e", 122);
          },
        },
      ],
    },

    // 10. Symmetry: Diagonal Mirror
    symmetry_d: {
      icon: "⟋",
      title: "Diagonal Mirror",
      steps: [
        {
          caption: "This mirror cuts diagonally from top-left to bottom-right!",
          speak: "This mirror cuts diagonally from top-left to bottom-right!",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (c === 1 && r === 0) || (c === 2 && r === 0) || (c === 2 && r === 1);
                drawMiniCell(s, 88 + c * 36, 18 + r * 36, 32, isBlue ? "#4c6ef5" : "var(--svg-tile)", "var(--border)");
              }
            }
            svgEl("line", { x1: 84, y1: 14, x2: 234, y2: 164, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            drawMiniBadge(s, 160, 174, "Diagonal Line", "#d97706", 116);
          },
        },
        {
          caption: "Imagine folding the square corner-to-corner along the slanted line.",
          speak: "Imagine folding the square corner to corner along the slanted line.",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (c === 1 && r === 0) || (c === 2 && r === 0) || (c === 2 && r === 1);
                const isMir = (r === 1 && c === 0) || (r === 2 && c === 0);
                drawMiniCell(s, 88 + c * 36, 18 + r * 36, 32, isBlue ? "#4c6ef5" : (isMir ? "#74c0fc" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 84, y1: 14, x2: 234, y2: 164, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            svgEl("path", { d: "M176,34 Q130,80 104,106", fill: "none", stroke: "#4c6ef5", "stroke-width": 3, "stroke-dasharray": "5 4" }, s);
          },
        },
        {
          caption: "Every blue tile jumps straight across the diagonal to its twin!",
          speak: "Every blue tile jumps straight across the diagonal to its twin!",
          draw: function (s) {
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                const isBlue = (c === 1 && r === 0) || (c === 2 && r === 0) || (c === 2 && r === 1);
                const isMir = (r === 1 && c === 0) || (r === 2 && c === 0) || (r === 2 && c === 1);
                drawMiniCell(s, 88 + c * 36, 18 + r * 36, 32, isBlue ? "#4c6ef5" : (isMir ? "#2b8a3e" : "var(--svg-tile)"), "var(--border)");
              }
            }
            svgEl("line", { x1: 84, y1: 14, x2: 234, y2: 164, stroke: "#f08c00", "stroke-width": 4, "stroke-dasharray": "7 5" }, s);
            drawMiniBadge(s, 160, 174, "Diagonal Match ✓", "#2b8a3e", 132);
          },
        },
      ],
    },

    // 11. Scales: Order / Ranking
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
            drawMiniBadge(s, 232, 156, "Heavier ↓", "#d97706", 98);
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
            [50, 134, 218].forEach(function (x) { drawMiniCell(s, x, 54, 52, "var(--ok-soft)", "#2b8a3e", 12); });
            drawMiniShapeIcon(s, "circle", 76, 80, 15);
            drawMiniShapeIcon(s, "tri", 160, 80, 15);
            drawMiniShapeIcon(s, "sq", 244, 80, 15);
            drawMiniBadge(s, 160, 148, "All True ✓", "#2b8a3e", 104);
          },
        },
      ],
    },

    // 12. Scales: Locked Weigh / Balance Clues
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
            drawMiniBadge(s, 160, 156, "Clue Card", "#4c6ef5", 104);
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
            drawMiniBadge(s, 160, 162, "Weigh!", "#4c6ef5", 94);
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
            drawMiniBadge(s, 160, 162, "Balanced ✓", "#2b8a3e", 108);
          },
        },
      ],
    },

    // 13. Scales: Spot the Lying Scale
    scales_liar: {
      icon: "🕵️",
      title: "Spot the Lying Scale",
      steps: [
        {
          caption: "Start with the rule card at the top: it always tells the truth!",
          speak: "Start with the rule card at the top. It always tells the truth!",
          draw: function (s) {
            svgEl("rect", { x: 56, y: 46, width: 208, height: 74, rx: 16, fill: "var(--ok-soft)", stroke: "#2b8a3e", "stroke-width": 2.5 }, s);
            drawMiniShapeIcon(s, "tri", 108, 83, 18);
            svgEl("text", { x: 160, y: 92, "text-anchor": "middle", "font-size": 26, "font-weight": 900, fill: "#2b8a3e" }, s).textContent = "=";
            drawMiniShapeIcon(s, "circle", 204, 83, 12);
            drawMiniShapeIcon(s, "circle", 234, 83, 12);
            drawMiniBadge(s, 160, 154, "True Rule ✓", "#2b8a3e", 112);
          },
        },
        {
          caption: "Check each scale: count the circles on both pans and watch the tilt!",
          speak: "Check each scale. Count the circles on both pans and watch the tilt!",
          draw: function (s) {
            svgEl("line", { x1: 42, y1: 96, x2: 142, y2: 96, stroke: "#2b8a3e", "stroke-width": 6, "stroke-linecap": "round" }, s);
            drawMiniShapeIcon(s, "tri", 62, 76, 13);
            drawMiniShapeIcon(s, "circle", 108, 79, 9);
            drawMiniShapeIcon(s, "circle", 128, 79, 9);
            drawMiniBadge(s, 92, 134, "True ✓", "#2b8a3e", 76);

            svgEl("line", { x1: 178, y1: 82, x2: 278, y2: 110, stroke: "#c92a2a", "stroke-width": 6, "stroke-linecap": "round" }, s);
            drawMiniShapeIcon(s, "tri", 198, 62, 13);
            drawMiniShapeIcon(s, "circle", 244, 84, 9);
            drawMiniShapeIcon(s, "circle", 264, 90, 9);
            drawMiniBadge(s, 228, 134, "Liar! ✗", "#c92a2a", 76);
          },
        },
        {
          caption: "Tap the ONE broken scale whose tilt disagrees with the rule!",
          speak: "Tap the one broken scale whose tilt disagrees with the rule!",
          draw: function (s) {
            svgEl("rect", { x: 84, y: 38, width: 152, height: 96, rx: 16, fill: "var(--bad-soft)", stroke: "#c92a2a", "stroke-width": 3 }, s);
            svgEl("line", { x1: 108, y1: 78, x2: 212, y2: 104, stroke: "#c92a2a", "stroke-width": 6, "stroke-linecap": "round" }, s);
            drawMiniShapeIcon(s, "tri", 128, 58, 14);
            drawMiniShapeIcon(s, "circle", 174, 78, 10);
            drawMiniShapeIcon(s, "circle", 198, 84, 10);
            drawMiniBadge(s, 160, 162, "Caught the Liar ✓", "#2b8a3e", 140);
          },
        },
      ],
    },

    // 14. Scales: Exact Slots
    scales_slots: {
      icon: "🎯",
      title: "Exact Slots Balance",
      steps: [
        {
          caption: "Count the weight on the left pan using the top clue cards.",
          speak: "Count the weight on the left pan using the top clue cards.",
          draw: function (s) {
            svgEl("rect", { x: 58, y: 38, width: 204, height: 84, rx: 16, fill: "var(--surface-soft)", stroke: "var(--accent)", "stroke-width": 2.5 }, s);
            drawMiniShapeIcon(s, "sq", 112, 80, 18);
            drawMiniShapeIcon(s, "circle", 156, 80, 12);
            svgEl("text", { x: 208, y: 88, "text-anchor": "middle", "font-size": 22, "font-weight": 900, fill: "#3b5bdb" }, s).textContent = "= 4";
            drawMiniBadge(s, 160, 156, "Left Pan = 4", "#3b5bdb", 118);
          },
        },
        {
          caption: "You must fill the exact number of slots with a different mix!",
          speak: "You must fill the exact number of slots with a different mix!",
          draw: function (s) {
            drawMiniCell(s, 84, 48, 56, "var(--bad-soft)", "#c92a2a", 12);
            drawMiniCell(s, 180, 48, 56, "var(--bad-soft)", "#c92a2a", 12);
            drawMiniShapeIcon(s, "sq", 112, 76, 15);
            drawMiniShapeIcon(s, "circle", 208, 76, 12);
            svgEl("text", { x: 160, y: 132, "text-anchor": "middle", "font-size": 13, "font-weight": 900, fill: "#c92a2a" }, s).textContent = "Don't copy the exact same mix!";
            drawMiniBadge(s, 160, 162, "2 Slots Needed", "#d97706", 126);
          },
        },
        {
          caption: "Trade a big and small shape for two matching triangles — balanced!",
          speak: "Trade a big and small shape for two matching triangles. Balanced!",
          draw: function (s) {
            drawMiniCell(s, 84, 48, 56, "var(--ok-soft)", "#2b8a3e", 12);
            drawMiniCell(s, 180, 48, 56, "var(--ok-soft)", "#2b8a3e", 12);
            drawMiniShapeIcon(s, "tri", 112, 76, 16);
            drawMiniShapeIcon(s, "tri", 208, 76, 16);
            svgEl("text", { x: 160, y: 132, "text-anchor": "middle", "font-size": 15, "font-weight": 900, fill: "#2b8a3e" }, s).textContent = "2 + 2 = 4!";
            drawMiniBadge(s, 160, 162, "Different & Balanced ✓", "#2b8a3e", 162);
          },
        },
      ],
    },

    // 15. Scales: Gift Box Algebra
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
            drawMiniBadge(s, 160, 152, "Cancel Twins", "#c2255c", 112);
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
            drawMiniBadge(s, 160, 164, "Swap Rule", "#d97706", 104);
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
            drawMiniBadge(s, 160, 156, "Solved ✓", "#2b8a3e", 100);
          },
        },
      ],
    },

    // 16. Scales: Heavy Ball Hunt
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
            drawMiniBadge(s, 160, 156, "Equal Groups", "#4c6ef5", 114);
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
            drawMiniBadge(s, 228, 156, "Heavy Here!", "#d97706", 104);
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
            drawMiniBadge(s, 160, 154, "Mark Safe & Pick!", "#2b8a3e", 132);
          },
        },
      ],
    },

    // 17. Sudoku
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
                if (grid[r][c] >= 0) svgEl("text", { x: 101 + c * 38, y: 40 + r * 38, "text-anchor": "middle", "font-size": 19 }, s).textContent = icons[grid[r][c]];
                else svgEl("text", { x: 101 + c * 38, y: 40 + r * 38, "text-anchor": "middle", "font-size": 18, "font-weight": 900, fill: "var(--accent)" }, s).textContent = "?";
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

    // 18. Robot: Build Program
    robot_build: {
      icon: "🤖",
      title: "Lightbot Coding",
      steps: [
        {
          caption: "Look where the robot faces and count steps to the star.",
          speak: "Look where the robot faces and count steps to the star.",
          draw: function (s) {
            for (let c = 0; c < 3; c++) drawMiniCell(s, 72 + c * 62, 54, 54, c === 2 ? "var(--accent-soft)" : "var(--svg-tile)", "var(--border)", 10);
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
            drawMiniBadge(s, 160, 148, "Press ▶ Run", "#4c6ef5", 112);
          },
        },
        {
          caption: "Use Step to test one move at a time and light every star!",
          speak: "Use Step to test one move at a time and light every star!",
          draw: function (s) {
            for (let c = 0; c < 3; c++) drawMiniCell(s, 72 + c * 62, 54, 54, c === 2 ? "var(--ok-soft)" : "var(--svg-tile)", c === 2 ? "#2b8a3e" : "var(--border)", 10);
            svgEl("text", { x: 223, y: 90, "text-anchor": "middle", "font-size": 28 }, s).textContent = "🤖";
            svgEl("text", { x: 223, y: 44, "text-anchor": "middle", "font-size": 22 }, s).textContent = "🌟";
            drawMiniBadge(s, 160, 148, "Star Lit ✓", "#2b8a3e", 104);
          },
        },
      ],
    },

    // 19. Robot: Debug Clumsy Bot
    robot_fix: {
      icon: "🛠️",
      title: "Fix Bot's Program",
      steps: [
        {
          caption: "Press Run first to watch where Clumsy Bot goes wrong!",
          speak: "Press Run first to watch where Clumsy Bot goes wrong!",
          draw: function (s) {
            ["⬆️", "↩️", "⬆️", "💡"].forEach(function (ic, idx) {
              const bad = idx === 1;
              drawMiniCell(s, 42 + idx * 62, 58, 50, bad ? "var(--bad-soft)" : "var(--surface-soft)", bad ? "#c92a2a" : "var(--border)", 12);
              svgEl("text", { x: 67 + idx * 62, y: 92, "text-anchor": "middle", "font-size": 24 }, s).textContent = ic;
            });
            drawMiniBadge(s, 160, 148, "Wrong Turn! ✗", "#c92a2a", 122);
          },
        },
        {
          caption: "Tap the red mistake block to swap it, insert a step, or delete it.",
          speak: "Tap the red mistake block to swap it, insert a step, or delete it.",
          draw: function (s) {
            ["⬆️", "↪️", "⬆️", "💡"].forEach(function (ic, idx) {
              const fix = idx === 1;
              drawMiniCell(s, 42 + idx * 62, 58, 50, fix ? "var(--accent-soft)" : "var(--surface-soft)", fix ? "#4c6ef5" : "var(--border)", 12);
              svgEl("text", { x: 67 + idx * 62, y: 92, "text-anchor": "middle", "font-size": 24 }, s).textContent = ic;
            });
            svgEl("text", { x: 129, y: 48, "text-anchor": "middle", "font-size": 20 }, s).textContent = "👆";
            drawMiniBadge(s, 160, 148, "Swap ↩️ → ↪️", "#3b5bdb", 124);
          },
        },
        {
          caption: "Run again — now the robot reaches and lights every star!",
          speak: "Run again. Now the robot reaches and lights every star!",
          draw: function (s) {
            ["⬆️", "↪️", "⬆️", "💡"].forEach(function (ic, idx) {
              drawMiniCell(s, 42 + idx * 62, 58, 50, "var(--ok-soft)", "#2b8a3e", 12);
              svgEl("text", { x: 67 + idx * 62, y: 92, "text-anchor": "middle", "font-size": 24 }, s).textContent = ic;
            });
            drawMiniBadge(s, 160, 148, "Bug Fixed ✓", "#2b8a3e", 116);
          },
        },
      ],
    },

    // 20. Spatial: Tangram Blocks
    spatial_polyomino: {
      icon: "🧩",
      title: "Tangram Blocks",
      steps: [
        {
          caption: "The glowing cutout is a puzzle mold — fill every square inside it.",
          speak: "The glowing cutout is a puzzle mold. Fill every square inside it.",
          draw: function (s) {
            svgEl("rect", { x: 112, y: 42, width: 96, height: 96, rx: 12, fill: "var(--accent-soft)", stroke: "#4c6ef5", "stroke-width": 4 }, s);
            svgEl("line", { x1: 160, y1: 42, x2: 160, y2: 138, stroke: "#4c6ef5", "stroke-width": 1.4, opacity: 0.35 }, s);
            svgEl("line", { x1: 112, y1: 90, x2: 208, y2: 90, stroke: "#4c6ef5", "stroke-width": 1.4, opacity: 0.35 }, s);
            drawMiniBadge(s, 160, 164, "Fill the Mold", "#4c6ef5", 116);
          },
        },
        {
          caption: "Drag a block inside, or tap Rotate to turn it sideways to fit.",
          speak: "Drag a block inside, or tap Rotate to turn it sideways to fit.",
          draw: function (s) {
            svgEl("rect", { x: 112, y: 36, width: 96, height: 96, rx: 12, fill: "var(--accent-soft)", stroke: "#4c6ef5", "stroke-width": 3.5 }, s);
            drawMiniCell(s, 116, 40, 42, "#f59f00");
            drawMiniCell(s, 116, 86, 42, "#f59f00");
            drawMiniCell(s, 224, 56, 36, "#4c6ef5");
            drawMiniCell(s, 262, 56, 36, "#4c6ef5");
            svgEl("text", { x: 256, y: 42, "text-anchor": "middle", "font-size": 16, "font-weight": 900, fill: "#4c6ef5" }, s).textContent = "↻ Turn";
            svgEl("path", { d: "M222,86 Q198,98 182,86", fill: "none", stroke: "#4c6ef5", "stroke-width": 3.5, "stroke-dasharray": "5 4" }, s);
            drawMiniBadge(s, 160, 162, "Turn & Fit", "#4c6ef5", 104);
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
            drawMiniBadge(s, 160, 164, "Perfect Fit ✓", "#2b8a3e", 118);
          },
        },
      ],
    },

    // 21. Spatial: Clock-Face Rotations
    spatial_rotation: {
      icon: "🕰️",
      title: "Clock Turn",
      steps: [
        {
          caption: "Pretend the blue shape is standing right at twelve on a clock!",
          speak: "Pretend the blue shape is standing right at twelve on a clock!",
          draw: function (s) {
            svgEl("circle", { cx: 160, cy: 88, r: 66, fill: "var(--surface)", stroke: "#3b5bdb", "stroke-width": 2.5 }, s);
            svgEl("text", { x: 160, y: 38, "text-anchor": "middle", "font-size": 13, "font-weight": 900, fill: "#3b5bdb" }, s).textContent = "12";
            svgEl("text", { x: 214, y: 92, "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: "var(--text-muted)" }, s).textContent = "3";
            svgEl("text", { x: 160, y: 146, "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: "var(--text-muted)" }, s).textContent = "6";
            svgEl("text", { x: 106, y: 92, "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: "var(--text-muted)" }, s).textContent = "9";
            drawMiniCell(s, 140, 56, 20, "#4c6ef5");
            drawMiniCell(s, 140, 78, 20, "#4c6ef5");
            drawMiniCell(s, 140, 100, 20, "#4c6ef5");
            drawMiniCell(s, 162, 100, 20, "#fab005");
            drawMiniBadge(s, 160, 174, "Start at 12", "#3b5bdb", 108);
          },
        },
        {
          caption: "Follow the arrow clockwise to three — or backwards to nine!",
          speak: "Follow the arrow clockwise to three, or backwards to nine!",
          draw: function (s) {
            svgEl("circle", { cx: 160, cy: 88, r: 66, fill: "var(--surface)", stroke: "#3b5bdb", "stroke-width": 2.5 }, s);
            svgEl("path", { d: "M176,34 A56,56 0 0,1 214,74", fill: "none", stroke: "#3b5bdb", "stroke-width": 6, "stroke-linecap": "round" }, s);
            svgEl("polygon", { points: "216,80 206,68 222,66", fill: "#3b5bdb" }, s);
            svgEl("path", { d: "M144,34 A56,56 0 0,0 106,74", fill: "none", stroke: "#d9480f", "stroke-width": 6, "stroke-linecap": "round" }, s);
            svgEl("polygon", { points: "104,80 114,68 98,66", fill: "#d9480f" }, s);
            svgEl("text", { x: 160, y: 38, "text-anchor": "middle", "font-size": 13, "font-weight": 900, fill: "#3b5bdb" }, s).textContent = "12";
            svgEl("text", { x: 214, y: 95, "text-anchor": "middle", "font-size": 13, "font-weight": 900, fill: "#3b5bdb" }, s).textContent = "3";
            svgEl("text", { x: 106, y: 95, "text-anchor": "middle", "font-size": 13, "font-weight": 900, fill: "#d9480f" }, s).textContent = "9";
            drawMiniBadge(s, 96, 172, "↺ Back to 9", "#d9480f", 104);
            drawMiniBadge(s, 224, 172, "↻ Turn to 3", "#3b5bdb", 104);
          },
        },
        {
          caption: "Turn the shape smoothly without ever flipping it like a mirror!",
          speak: "Turn the shape smoothly without ever flipping it like a mirror!",
          draw: function (s) {
            drawMiniCell(s, 54, 68, 26, "#2b8a3e");
            drawMiniCell(s, 82, 68, 26, "#2b8a3e");
            drawMiniCell(s, 110, 68, 26, "#2b8a3e");
            drawMiniCell(s, 54, 96, 26, "#fab005");
            drawMiniBadge(s, 95, 152, "Turned ✓", "#2b8a3e", 96);

            drawMiniCell(s, 206, 40, 26, "#ff6b6b");
            drawMiniCell(s, 206, 68, 26, "#ff6b6b");
            drawMiniCell(s, 206, 96, 26, "#ff6b6b");
            drawMiniCell(s, 178, 96, 26, "#fab005");
            drawMiniBadge(s, 210, 152, "Flipped ✗", "#c92a2a", 96);
          },
        },
      ],
    },

    // 22. Spatial: 3D Cube Counting
    spatial_cubes_count: {
      icon: "🧊",
      title: "Count 3D Blocks",
      steps: [
        {
          caption: "Blocks cannot float in the air — taller stacks rest on blocks below!",
          speak: "Blocks cannot float in the air. Taller stacks rest on blocks below!",
          draw: function (s) {
            const blue = { t: "#748ffc", l: "#5c7cfa", r: "#3b5bdb" };
            const gold = { t: "#ffd43b", l: "#fcc419", r: "#e67700" };
            drawMiniIso(s, 160, 96, blue);
            drawMiniIso(s, 138, 108, blue);
            drawMiniIso(s, 182, 108, blue);
            drawMiniIso(s, 160, 72, gold);
            drawMiniBadge(s, 160, 162, "No Floating!", "#3b5bdb", 116);
          },
        },
        {
          caption: "Count the hidden support block underneath the tall yellow block!",
          speak: "Count the hidden support block underneath the tall yellow block!",
          draw: function (s) {
            const blue = { t: "#748ffc", l: "#5c7cfa", r: "#3b5bdb" };
            const gold = { t: "#ffd43b", l: "#fcc419", r: "#e67700" };
            drawMiniIso(s, 108, 114, blue, 1);
            drawMiniIso(s, 108, 90, gold, 0.35);
            svgEl("text", { x: 162, y: 100, "text-anchor": "middle", "font-size": 22, "font-weight": 900, fill: "var(--accent)" }, s).textContent = "→";
            drawMiniIso(s, 212, 114, blue, 1);
            drawMiniIso(s, 212, 90, gold, 1);
            drawMiniBadge(s, 160, 162, "1 Hidden Support!", "#d97706", 138);
          },
        },
        {
          caption: "Add every floor together to find the true total number of blocks!",
          speak: "Add every floor together to find the true total number of blocks!",
          draw: function (s) {
            const blue = { t: "#748ffc", l: "#5c7cfa", r: "#3b5bdb" };
            const gold = { t: "#ffd43b", l: "#fcc419", r: "#e67700" };
            drawMiniIso(s, 160, 96, blue);
            drawMiniIso(s, 138, 108, blue);
            drawMiniIso(s, 182, 108, blue);
            drawMiniIso(s, 160, 72, gold);
            svgEl("text", { x: 244, y: 92, "text-anchor": "middle", "font-size": 20, "font-weight": 900, fill: "#2b8a3e" }, s).textContent = "3 + 1 = 4";
            drawMiniBadge(s, 160, 162, "4 Blocks Total ✓", "#2b8a3e", 132);
          },
        },
      ],
    },

    // 23. Spatial: 3D Shadow Projections
    spatial_cubes_shadow: {
      icon: "🔦",
      title: "3D Shadow Maps",
      steps: [
        {
          caption: "Stand right where the big blue arrow points at the tower!",
          speak: "Stand right where the big blue arrow points at the tower!",
          draw: function (s) {
            const blue = { t: "#748ffc", l: "#5c7cfa", r: "#3b5bdb" };
            const gold = { t: "#ffd43b", l: "#fcc419", r: "#e67700" };
            drawMiniIso(s, 160, 92, blue);
            drawMiniIso(s, 138, 104, blue);
            drawMiniIso(s, 138, 80, gold);
            svgEl("line", { x1: 80, y1: 146, x2: 122, y2: 118, stroke: "#3b5bdb", "stroke-width": 7, "stroke-linecap": "round" }, s);
            svgEl("polygon", { points: "128,114 114,114 121,126", fill: "#3b5bdb" }, s);
            drawMiniBadge(s, 160, 168, "Follow the Arrow!", "#3b5bdb", 138);
          },
        },
        {
          caption: "Line up the green left dot and orange right dot on the shadow grid.",
          speak: "Line up the green left dot and orange right dot on the shadow grid.",
          draw: function (s) {
            drawMiniCell(s, 102, 34, 48, "var(--svg-tile)", "var(--border)");
            drawMiniCell(s, 158, 34, 48, "var(--svg-tile)", "var(--border)");
            drawMiniCell(s, 102, 90, 48, "#4c6ef5");
            drawMiniCell(s, 158, 90, 48, "#4c6ef5");
            svgEl("line", { x1: 102, y1: 152, x2: 206, y2: 152, stroke: "#3b5bdb", "stroke-width": 4 }, s);
            svgEl("circle", { cx: 102, cy: 152, r: 10, fill: "#2b8a3e", stroke: "#fff", "stroke-width": 2 }, s);
            svgEl("text", { x: 102, y: 156, "text-anchor": "middle", "font-size": 10, "font-weight": 900, fill: "#fff" }, s).textContent = "L";
            svgEl("circle", { cx: 206, cy: 152, r: 10, fill: "#f08c00", stroke: "#fff", "stroke-width": 2 }, s);
            svgEl("text", { x: 206, y: 156, "text-anchor": "middle", "font-size": 10, "font-weight": 900, fill: "#fff" }, s).textContent = "R";
            drawMiniBadge(s, 154, 178, "Match L & R Dots", "#2b8a3e", 128);
          },
        },
        {
          caption: "Paint how tall each column looks from that side — flat like a shadow!",
          speak: "Paint how tall each column looks from that side, flat like a shadow!",
          draw: function (s) {
            drawMiniCell(s, 102, 34, 48, "#2b8a3e");
            drawMiniCell(s, 158, 34, 48, "var(--svg-tile)", "var(--border)");
            drawMiniCell(s, 102, 90, 48, "#2b8a3e");
            drawMiniCell(s, 158, 90, 48, "#2b8a3e");
            drawMiniBadge(s, 154, 166, "Exact Shadow ✓", "#2b8a3e", 126);
          },
        },
      ],
    },

    // 24. Spatial: Cube Folding Nets (8+ Bonus)
    spatial_nets: {
      icon: "📦",
      title: "Cube Folding Nets",
      steps: [
        {
          caption: "Imagine folding each square up along the dashed white creases.",
          speak: "Imagine folding each square up along the dashed white creases.",
          draw: function (s) {
            const net = [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]];
            net.forEach(function (c) { drawMiniCell(s, 84 + c[0] * 38, 28 + c[1] * 38, 35, "#4c6ef5", "#fff", 5); });
            drawMiniBadge(s, 160, 166, "6 Cube Faces", "#4c6ef5", 116);
          },
        },
        {
          caption: "Watch out! Two flaps on the same side overlap and leave a hole.",
          speak: "Watch out! Two flaps on the same side overlap and leave a hole.",
          draw: function (s) {
            const bad = [[0, 0], [1, 0], [2, 0], [3, 0], [1, 1], [2, 1]];
            bad.forEach(function (c, i) { drawMiniCell(s, 84 + c[0] * 38, 44 + c[1] * 38, 35, i >= 4 ? "#ff6b6b" : "#4c6ef5", "#fff", 5); });
            drawMiniBadge(s, 160, 156, "Overlap! ✗", "#c92a2a", 104);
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
            drawMiniBadge(s, 160, 166, "Opposite Face ✓", "#2b8a3e", 130);
          },
        },
      ],
    },
  };

  function getKeyForLevel(level) {
    if (!level) return "matchsticks_move";
    if (level.family === "matchsticks") {
      if (level.grid_type === "equation") return "matchsticks_math";
      if (level.subtype === "olympiad") return "matchsticks_olympiad";
      if (level.mode === "remove") return "matchsticks_remove";
      if (level.grid_type === "tri") return "matchsticks_tri";
      if (level.allow_diag) return "matchsticks_diag";
      return "matchsticks_move";
    }
    if (level.family === "symmetry") {
      const axes = level.axes || ["v"];
      if (axes.length >= 2) return "symmetry_vh";
      if (axes[0] === "d") return "symmetry_d";
      if (axes[0] === "h") return "symmetry_h";
      return "symmetry_v";
    }
    if (level.family === "sudoku") return "sudoku";
    if (level.family === "robot") {
      if (level.initial_program && level.initial_program.length > 0) return "robot_fix";
      return "robot_build";
    }
    if (level.family === "scales") {
      if (level.kind === "order") return "scales_order";
      if (level.kind === "broken_scale") return "scales_liar";
      if (level.kind === "exact_slots") return "scales_slots";
      if (level.kind === "transform") return "scales_algebra";
      if (level.kind === "find_heavy") return "scales_balls";
      return "scales_weigh";
    }
    if (level.family === "spatial") {
      if (level.mode === "rotation") return "spatial_rotation";
      if (level.mode === "cubes") {
        return level.subkind === "blueprint" ? "spatial_cubes_shadow" : "spatial_cubes_count";
      }
      if (level.mode === "nets") return "spatial_nets";
      return "spatial_polyomino";
    }
    return "matchsticks_move";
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
    const ex = EXAMPLES[key] || EXAMPLES.matchsticks_move;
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
