/* Handcrafted Storybook SVG Illustration Engine for Logic & Reading Lab
 * Pure Vanilla JS, zero external URLs, works cleanly in Light & Dark themes.
 * Exposes window.Illustrations = { KEYS, SCENES, has, hasScene, renderArt, renderSceneBackdrop }
 */
(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, parent) {
    const n = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) n.setAttribute(k, String(attrs[k]));
    }
    if (parent) parent.appendChild(n);
    return n;
  }

  function shadow(svg, cx, cy, rx, ry, op) {
    el("ellipse", {
      cx: cx || 80,
      cy: cy || 138,
      rx: rx || 42,
      ry: ry || 9,
      fill: "rgba(25,22,20," + (op || 0.14) + ")",
    }, svg);
  }

  function eyes(svg, lx, rx, y, r, pupilColor) {
    const pr = r || 5.2;
    const col = pupilColor || "#22242d";
    [lx, rx].forEach(function (cx) {
      el("circle", { cx: cx, cy: y, r: pr, fill: col }, svg);
      el("circle", { cx: cx - pr * 0.3, cy: y - pr * 0.32, r: Math.max(1.4, pr * 0.34), fill: "#fff" }, svg);
    });
  }

  function cheeks(svg, lx, rx, y, r) {
    el("ellipse", { cx: lx, cy: y, rx: r || 7, ry: (r || 7) * 0.6, fill: "#ff8787", opacity: 0.42 }, svg);
    el("ellipse", { cx: rx, cy: y, rx: r || 7, ry: (r || 7) * 0.6, fill: "#ff8787", opacity: 0.42 }, svg);
  }

  function smile(svg, x1, y1, cx, cy, x2, y2, w, color) {
    el("path", {
      d: "M" + x1 + " " + y1 + " Q" + cx + " " + cy + " " + x2 + " " + y2,
      fill: "none",
      stroke: color || "#3b2f2f",
      "stroke-width": w || 3,
      "stroke-linecap": "round",
    }, svg);
  }

  // Handcrafted art builders (viewBox 0 0 160 160)
  const ART = {
    // ------------------------------------------------------------------
    // ANIMALS
    // ------------------------------------------------------------------
    cat: function (s) {
      shadow(s, 80, 140, 44, 9);
      el("path", { d: "M108 122 Q142 120 140 90 Q138 74 128 78", fill: "none", stroke: "#f08c00", "stroke-width": 11, "stroke-linecap": "round" }, s);
      el("path", { d: "M108 122 Q142 120 140 90 Q138 74 128 78", fill: "none", stroke: "#ffd43b", "stroke-width": 5, "stroke-linecap": "round", opacity: 0.5 }, s);
      el("ellipse", { cx: 80, cy: 108, rx: 36, ry: 30, fill: "#f59f00" }, s);
      el("ellipse", { cx: 80, cy: 113, rx: 21, ry: 20, fill: "#fff4d6" }, s);
      el("ellipse", { cx: 64, cy: 135, rx: 10, ry: 7, fill: "#f08c00" }, s);
      el("ellipse", { cx: 96, cy: 135, rx: 10, ry: 7, fill: "#f08c00" }, s);
      el("polygon", { points: "47,64 51,26 74,48", fill: "#f59f00" }, s);
      el("polygon", { points: "53,56 54,36 68,49", fill: "#ffc9c9" }, s);
      el("polygon", { points: "113,64 109,26 86,48", fill: "#f59f00" }, s);
      el("polygon", { points: "107,56 106,36 92,49", fill: "#ffc9c9" }, s);
      el("ellipse", { cx: 80, cy: 69, rx: 37, ry: 30, fill: "#fab005" }, s);
      el("path", { d: "M72 42 L74 52 M80 40 L80 51 M88 42 L86 52", stroke: "#d97706", "stroke-width": 4, "stroke-linecap": "round" }, s);
      eyes(s, 66, 94, 67, 5.5);
      cheeks(s, 56, 104, 77, 7);
      el("polygon", { points: "75,74 85,74 80,80", fill: "#e64980" }, s);
      smile(s, 72, 83, 76, 88, 80, 81, 2.5);
      smile(s, 80, 81, 84, 88, 88, 83, 2.5);
      el("path", { d: "M42 74 L60 76 M42 82 L60 81 M118 74 L100 76 M118 82 L100 81", stroke: "#5c4a38", "stroke-width": 2.4, "stroke-linecap": "round" }, s);
    },

    whale: function (s) {
      el("ellipse", { cx: 80, cy: 130, rx: 58, ry: 12, fill: "#339af0", opacity: 0.25 }, s);
      // Water spout
      el("path", { d: "M72 52 Q64 26 50 28 M76 52 Q84 22 98 28 M74 52 L74 20", fill: "none", stroke: "#74c0fc", "stroke-width": 5, "stroke-linecap": "round" }, s);
      // Tail
      el("path", { d: "M114 96 Q138 82 146 66 Q132 76 128 86 Q136 74 120 62 Q112 78 106 90 Z", fill: "#1c7ed6" }, s);
      // Body
      el("path", { d: "M24 98 Q24 54 78 52 Q122 52 126 92 Q126 118 82 122 Q30 124 24 98 Z", fill: "#228be6" }, s);
      el("path", { d: "M26 98 Q42 104 72 106 Q104 106 120 96 Q116 120 80 122 Q34 122 26 98 Z", fill: "#d0ebff" }, s);
      el("path", { d: "M42 105 Q46 114 48 119 M58 107 Q62 115 64 121 M74 108 Q77 115 79 121", stroke: "#74c0fc", "stroke-width": 2.5, "stroke-linecap": "round" }, s);
      // Fin
      el("path", { d: "M84 96 Q104 108 100 122 Q86 116 78 102 Z", fill: "#1864ab" }, s);
      el("circle", { cx: 48, cy: 82, r: 5, fill: "#111" }, s);
      el("circle", { cx: 46.5, cy: 80.5, r: 1.8, fill: "#fff" }, s);
      smile(s, 30, 96, 42, 104, 58, 96, 3, "#1864ab");
      el("ellipse", { cx: 56, cy: 91, rx: 6, ry: 3.5, fill: "#ff8787", opacity: 0.45 }, s);
      // Highlight
      el("path", { d: "M44 65 Q70 57 96 63", fill: "none", stroke: "#a5d8ff", "stroke-width": 4.5, "stroke-linecap": "round", opacity: 0.65 }, s);
    },

    fox: function (s) {
      shadow(s, 80, 141, 45, 9);
      // Fluffy tail
      el("path", { d: "M104 124 Q146 118 142 74 Q122 86 108 108 Z", fill: "#e8590c" }, s);
      el("path", { d: "M138 78 Q144 72 142 74 Q145 86 136 96 Q128 92 132 84 Z", fill: "#fff5eb" }, s);
      // Body
      el("ellipse", { cx: 78, cy: 112, rx: 30, ry: 26, fill: "#f76707" }, s);
      el("ellipse", { cx: 78, cy: 116, rx: 16, ry: 19, fill: "#fff5eb" }, s);
      el("ellipse", { cx: 64, cy: 136, rx: 9, ry: 6, fill: "#343a40" }, s);
      el("ellipse", { cx: 92, cy: 136, rx: 9, ry: 6, fill: "#343a40" }, s);
      // Ears
      el("polygon", { points: "44,64 46,20 74,44", fill: "#f76707" }, s);
      el("polygon", { points: "46,20 56,36 45,42", fill: "#343a40" }, s);
      el("polygon", { points: "52,55 54,36 66,46", fill: "#ffe8cc" }, s);
      el("polygon", { points: "112,64 110,20 82,44", fill: "#f76707" }, s);
      el("polygon", { points: "110,20 100,36 111,42", fill: "#343a40" }, s);
      el("polygon", { points: "104,55 102,36 90,46", fill: "#ffe8cc" }, s);
      // Head
      el("path", { d: "M38 68 Q56 42 78 44 Q100 42 118 68 Q104 94 78 96 Q52 94 38 68 Z", fill: "#fd7e14" }, s);
      el("path", { d: "M38 68 Q56 70 78 86 Q100 70 118 68 Q104 94 78 96 Q52 94 38 68 Z", fill: "#fff5eb" }, s);
      eyes(s, 63, 93, 66, 4.8);
      el("ellipse", { cx: 78, cy: 84, rx: 6, ry: 4.5, fill: "#2b2d42" }, s);
      smile(s, 72, 89, 78, 93, 84, 89, 2.2);
    },

    owl: function (s) {
      shadow(s, 80, 141, 38, 8);
      el("rect", { x: 26, y: 129, width: 108, height: 10, rx: 5, fill: "#8c5a32" }, s);
      // Feet
      el("path", { d: "M64 128 L60 135 M68 128 L68 136 M72 128 L75 135", stroke: "#f08c00", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("path", { d: "M88 128 L85 135 M92 128 L92 136 M96 128 L100 135", stroke: "#f08c00", "stroke-width": 4, "stroke-linecap": "round" }, s);
      // Ear tufts
      el("polygon", { points: "44,48 40,20 66,36", fill: "#7a5230" }, s);
      el("polygon", { points: "116,48 120,20 94,36", fill: "#7a5230" }, s);
      // Body
      el("ellipse", { cx: 80, cy: 86, rx: 44, ry: 48, fill: "#9c6b43" }, s);
      // Wings
      el("ellipse", { cx: 40, cy: 90, rx: 14, ry: 28, fill: "#6f4a2b", transform: "rotate(-12 40 90)" }, s);
      el("ellipse", { cx: 120, cy: 90, rx: 14, ry: 28, fill: "#6f4a2b", transform: "rotate(12 120 90)" }, s);
      // Belly
      el("ellipse", { cx: 80, cy: 101, rx: 29, ry: 28, fill: "#f3e5d0" }, s);
      el("path", { d: "M64 94 Q68 100 72 94 M76 94 Q80 100 84 94 M88 94 Q92 100 96 94 M69 107 Q73 113 77 107 M83 107 Q87 113 91 107", fill: "none", stroke: "#b08968", "stroke-width": 2.6, "stroke-linecap": "round" }, s);
      // Eyes disc
      el("circle", { cx: 63, cy: 62, r: 17, fill: "#fff8ec", stroke: "#6f4a2b", "stroke-width": 3 }, s);
      el("circle", { cx: 97, cy: 62, r: 17, fill: "#fff8ec", stroke: "#6f4a2b", "stroke-width": 3 }, s);
      eyes(s, 65, 95, 62, 7.2, "#222");
      el("polygon", { points: "73,68 87,68 80,82", fill: "#fab005", stroke: "#d97706", "stroke-width": 1.5 }, s);
    },

    frog: function (s) {
      shadow(s, 80, 138, 48, 9);
      el("ellipse", { cx: 44, cy: 126, rx: 18, ry: 11, fill: "#2f9e44" }, s);
      el("ellipse", { cx: 116, cy: 126, rx: 18, ry: 11, fill: "#2f9e44" }, s);
      el("ellipse", { cx: 80, cy: 102, rx: 44, ry: 34, fill: "#40c057" }, s);
      el("ellipse", { cx: 80, cy: 114, rx: 28, ry: 18, fill: "#d8f5a2" }, s);
      el("ellipse", { cx: 60, cy: 132, rx: 10, ry: 6, fill: "#2b8a3e" }, s);
      el("ellipse", { cx: 100, cy: 132, rx: 10, ry: 6, fill: "#2b8a3e" }, s);
      // Eye bumps
      el("circle", { cx: 56, cy: 52, r: 18, fill: "#40c057" }, s);
      el("circle", { cx: 104, cy: 52, r: 18, fill: "#40c057" }, s);
      el("circle", { cx: 56, cy: 52, r: 12, fill: "#fff" }, s);
      el("circle", { cx: 104, cy: 52, r: 12, fill: "#fff" }, s);
      eyes(s, 56, 104, 52, 6);
      cheeks(s, 52, 108, 86, 8);
      smile(s, 54, 84, 80, 102, 106, 84, 3.6, "#1f5e2c");
    },

    fish: function (s) {
      el("ellipse", { cx: 80, cy: 132, rx: 42, ry: 8, fill: "#339af0", opacity: 0.2 }, s);
      el("polygon", { points: "110,80 144,50 138,80 144,110", fill: "#fd7e14" }, s);
      el("path", { d: "M64 46 Q82 22 104 48 Z", fill: "#f76707" }, s);
      el("path", { d: "M70 112 Q84 128 96 112 Z", fill: "#f76707" }, s);
      el("ellipse", { cx: 72, cy: 80, rx: 46, ry: 34, fill: "#ffa94d" }, s);
      el("path", { d: "M68 48 Q62 80 68 112", fill: "none", stroke: "#fff4e6", "stroke-width": 9, opacity: 0.7 }, s);
      el("path", { d: "M88 50 Q83 80 88 110", fill: "none", stroke: "#fff4e6", "stroke-width": 7, opacity: 0.65 }, s);
      el("path", { d: "M52 54 Q58 80 52 106", fill: "none", stroke: "#e8590c", "stroke-width": 3 }, s);
      el("circle", { cx: 42, cy: 72, r: 8, fill: "#fff" }, s);
      el("circle", { cx: 40, cy: 72, r: 4.5, fill: "#222" }, s);
      el("circle", { cx: 38.5, cy: 70.5, r: 1.6, fill: "#fff" }, s);
      smile(s, 28, 84, 34, 92, 42, 86, 2.8, "#c2410c");
      // Bubbles
      el("circle", { cx: 20, cy: 60, r: 5, fill: "none", stroke: "#74c0fc", "stroke-width": 2.4 }, s);
      el("circle", { cx: 14, cy: 44, r: 3.5, fill: "none", stroke: "#74c0fc", "stroke-width": 2 }, s);
    },

    duck: function (s) {
      shadow(s, 80, 138, 46, 9);
      el("ellipse", { cx: 82, cy: 102, rx: 42, ry: 28, fill: "#ffd43b" }, s);
      el("path", { d: "M116 96 L136 80 L124 108 Z", fill: "#fab005" }, s);
      el("ellipse", { cx: 86, cy: 102, rx: 24, ry: 15, fill: "#fcc419", stroke: "#f08c00", "stroke-width": 2 }, s);
      el("circle", { cx: 58, cy: 60, r: 24, fill: "#ffd43b" }, s);
      // Tuft
      el("path", { d: "M54 38 Q56 26 64 30", fill: "none", stroke: "#f59f00", "stroke-width": 5, "stroke-linecap": "round" }, s);
      // Bill
      el("ellipse", { cx: 31, cy: 64, rx: 14, ry: 7.5, fill: "#ff922b" }, s);
      el("path", { d: "M20 65 Q30 68 41 64", fill: "none", stroke: "#d9480f", "stroke-width": 2 }, s);
      el("circle", { cx: 51, cy: 56, r: 4.8, fill: "#222" }, s);
      el("circle", { cx: 49.5, cy: 54.5, r: 1.7, fill: "#fff" }, s);
      el("ellipse", { cx: 61, cy: 67, rx: 6, ry: 3.6, fill: "#ff8787", opacity: 0.45 }, s);
    },

    crab: function (s) {
      shadow(s, 80, 136, 48, 8);
      // Legs
      [56, 68, 92, 104].forEach(function (x, i) {
        const dir = i < 2 ? -1 : 1;
        el("path", { d: "M" + x + " 104 Q" + (x + dir * 24) + " 118 " + (x + dir * 28) + " 132", fill: "none", stroke: "#e03131", "stroke-width": 5.5, "stroke-linecap": "round" }, s);
      });
      // Claws
      el("path", { d: "M44 82 Q24 68 28 48", fill: "none", stroke: "#fa5252", "stroke-width": 8, "stroke-linecap": "round" }, s);
      el("path", { d: "M28 52 C14 44 16 24 34 26 L28 38 L42 30 C44 44 36 52 28 52 Z", fill: "#e03131" }, s);
      el("path", { d: "M116 82 Q136 68 132 48", fill: "none", stroke: "#fa5252", "stroke-width": 8, "stroke-linecap": "round" }, s);
      el("path", { d: "M132 52 C146 44 144 24 126 26 L132 38 L118 30 C116 44 124 52 132 52 Z", fill: "#e03131" }, s);
      // Stalks
      el("line", { x1: 66, y1: 72, x2: 62, y2: 52, stroke: "#e03131", "stroke-width": 5 }, s);
      el("line", { x1: 94, y1: 72, x2: 98, y2: 52, stroke: "#e03131", "stroke-width": 5 }, s);
      el("circle", { cx: 62, cy: 50, r: 9, fill: "#fff" }, s);
      el("circle", { cx: 98, cy: 50, r: 9, fill: "#fff" }, s);
      eyes(s, 62, 98, 50, 4.6);
      el("ellipse", { cx: 80, cy: 94, rx: 42, ry: 27, fill: "#fa5252" }, s);
      el("ellipse", { cx: 80, cy: 90, rx: 28, ry: 12, fill: "#ff8787", opacity: 0.45 }, s);
      smile(s, 65, 98, 80, 108, 95, 98, 3, "#7d1313");
    },

    dog: function (s) {
      shadow(s, 80, 140, 44, 9);
      el("ellipse", { cx: 80, cy: 112, rx: 32, ry: 26, fill: "#c68b59" }, s);
      el("ellipse", { cx: 80, cy: 114, rx: 17, ry: 20, fill: "#f5e1c8" }, s);
      // Collar
      el("rect", { x: 56, y: 88, width: 48, height: 10, rx: 5, fill: "#e03131" }, s);
      el("circle", { cx: 80, cy: 100, r: 6, fill: "#ffd43b" }, s);
      // Floppy ears
      el("ellipse", { cx: 40, cy: 70, rx: 13, ry: 26, fill: "#8c5a32", transform: "rotate(14 40 70)" }, s);
      el("ellipse", { cx: 120, cy: 70, rx: 13, ry: 26, fill: "#8c5a32", transform: "rotate(-14 120 70)" }, s);
      // Head
      el("ellipse", { cx: 80, cy: 64, rx: 34, ry: 30, fill: "#d49b6a" }, s);
      el("ellipse", { cx: 80, cy: 74, rx: 18, ry: 14, fill: "#f5e1c8" }, s);
      eyes(s, 65, 95, 58, 5.2);
      el("ellipse", { cx: 80, cy: 69, rx: 7.5, ry: 5.5, fill: "#2b2d42" }, s);
      // Tongue
      el("path", { d: "M75 78 Q80 91 85 78", fill: "#ff6b6b" }, s);
      smile(s, 69, 77, 74, 81, 80, 75, 2.4);
      smile(s, 80, 75, 86, 81, 91, 77, 2.4);
    },

    pig: function (s) {
      shadow(s, 80, 140, 44, 9);
      el("ellipse", { cx: 80, cy: 104, rx: 42, ry: 33, fill: "#ffadad" }, s);
      el("polygon", { points: "44,58 40,28 68,42", fill: "#ff99a4" }, s);
      el("polygon", { points: "116,58 120,28 92,42", fill: "#ff99a4" }, s);
      el("circle", { cx: 80, cy: 72, r: 34, fill: "#ffc2d1" }, s);
      eyes(s, 64, 96, 63, 4.8);
      el("ellipse", { cx: 80, cy: 80, rx: 16, ry: 11, fill: "#ff8fab", stroke: "#f06595", "stroke-width": 2 }, s);
      el("ellipse", { cx: 74, cy: 80, rx: 3, ry: 4.5, fill: "#8f2d56" }, s);
      el("ellipse", { cx: 86, cy: 80, rx: 3, ry: 4.5, fill: "#8f2d56" }, s);
      el("ellipse", { cx: 64, cy: 134, rx: 10, ry: 6, fill: "#ff8fab" }, s);
      el("ellipse", { cx: 96, cy: 134, rx: 10, ry: 6, fill: "#ff8fab" }, s);
    },

    hen: function (s) {
      shadow(s, 80, 138, 40, 8);
      el("path", { d: "M68 124 L68 136 M62 136 L74 136 M92 124 L92 136 M86 136 L98 136", stroke: "#f08c00", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("path", { d: "M108 82 Q128 60 132 82 Q122 96 108 94 Z", fill: "#e67700" }, s);
      el("ellipse", { cx: 80, cy: 96, rx: 36, ry: 30, fill: "#fff3e0", stroke: "#e6c79c", "stroke-width": 2 }, s);
      // Comb
      el("path", { d: "M58 46 Q56 26 68 32 Q74 18 82 32 Q88 26 88 46 Z", fill: "#e03131" }, s);
      el("circle", { cx: 66, cy: 60, r: 22, fill: "#fff3e0" }, s);
      el("polygon", { points: "36,60 48,54 48,68", fill: "#fab005" }, s);
      el("ellipse", { cx: 48, cy: 71, rx: 4, ry: 7, fill: "#e03131" }, s);
      el("circle", { cx: 59, cy: 56, r: 4, fill: "#222" }, s);
      el("ellipse", { cx: 92, cy: 96, rx: 20, ry: 14, fill: "#f5cba7", stroke: "#d99b66", "stroke-width": 2 }, s);
    },

    chick: function (s) {
      shadow(s, 80, 138, 34, 7);
      el("path", { d: "M68 122 L68 134 M62 134 L74 134 M92 122 L92 134 M86 134 L98 134", stroke: "#f08c00", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 80, cy: 98, rx: 32, ry: 28, fill: "#ffe066" }, s);
      el("circle", { cx: 80, cy: 64, r: 26, fill: "#ffe066" }, s);
      el("path", { d: "M76 38 Q80 24 88 32", fill: "none", stroke: "#f59f00", "stroke-width": 5, "stroke-linecap": "round" }, s);
      eyes(s, 69, 91, 61, 4.4);
      el("polygon", { points: "73,68 87,68 80,79", fill: "#ff922b" }, s);
      cheeks(s, 60, 100, 69, 5.5);
      el("ellipse", { cx: 50, cy: 98, rx: 9, ry: 16, fill: "#fcc419", transform: "rotate(18 50 98)" }, s);
      el("ellipse", { cx: 110, cy: 98, rx: 9, ry: 16, fill: "#fcc419", transform: "rotate(-18 110 98)" }, s);
    },

    bee: function (s) {
      el("ellipse", { cx: 66, cy: 52, rx: 24, ry: 16, fill: "#e7f5ff", stroke: "#74c0fc", "stroke-width": 2.5, transform: "rotate(-28 66 52)" }, s);
      el("ellipse", { cx: 96, cy: 52, rx: 24, ry: 16, fill: "#e7f5ff", stroke: "#74c0fc", "stroke-width": 2.5, transform: "rotate(28 96 52)" }, s);
      el("ellipse", { cx: 80, cy: 92, rx: 42, ry: 28, fill: "#ffd43b" }, s);
      el("rect", { x: 64, y: 65, width: 11, height: 54, rx: 4, fill: "#2b2d42" }, s);
      el("rect", { x: 86, y: 65, width: 11, height: 54, rx: 4, fill: "#2b2d42" }, s);
      el("polygon", { points: "120,92 138,92 120,100", fill: "#2b2d42" }, s);
      el("circle", { cx: 48, cy: 86, r: 16, fill: "#2b2d42" }, s);
      el("circle", { cx: 44, cy: 84, r: 4.5, fill: "#fff" }, s);
      el("circle", { cx: 43, cy: 84, r: 2.2, fill: "#111" }, s);
      el("path", { d: "M42 72 Q34 52 24 54 M52 70 Q50 48 40 48", fill: "none", stroke: "#2b2d42", "stroke-width": 3, "stroke-linecap": "round" }, s);
    },

    bird: function (s) {
      shadow(s, 80, 138, 36, 7);
      el("path", { d: "M68 120 L68 134 M92 120 L92 134", stroke: "#f08c00", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("polygon", { points: "106,86 142,66 136,96", fill: "#228be6" }, s);
      el("ellipse", { cx: 80, cy: 88, rx: 38, ry: 30, fill: "#4dabf7" }, s);
      el("ellipse", { cx: 68, cy: 96, rx: 22, ry: 18, fill: "#e7f5ff" }, s);
      el("ellipse", { cx: 92, cy: 88, rx: 20, ry: 13, fill: "#1c7ed6", transform: "rotate(-10 92 88)" }, s);
      el("polygon", { points: "30,78 46,71 46,85", fill: "#fab005" }, s);
      el("circle", { cx: 56, cy: 74, r: 5, fill: "#111" }, s);
      el("circle", { cx: 54.5, cy: 72.5, r: 1.8, fill: "#fff" }, s);
    },

    moth: function (s) {
      el("ellipse", { cx: 48, cy: 76, rx: 32, ry: 22, fill: "#d0bfff", stroke: "#7950f2", "stroke-width": 2.5, transform: "rotate(-18 48 76)" }, s);
      el("ellipse", { cx: 112, cy: 76, rx: 32, ry: 22, fill: "#d0bfff", stroke: "#7950f2", "stroke-width": 2.5, transform: "rotate(18 112 76)" }, s);
      el("ellipse", { cx: 56, cy: 108, rx: 22, ry: 15, fill: "#b197fc", stroke: "#7950f2", "stroke-width": 2, transform: "rotate(22 56 108)" }, s);
      el("ellipse", { cx: 104, cy: 108, rx: 22, ry: 15, fill: "#b197fc", stroke: "#7950f2", "stroke-width": 2, transform: "rotate(-22 104 108)" }, s);
      el("circle", { cx: 46, cy: 74, r: 8, fill: "#ffd43b" }, s);
      el("circle", { cx: 114, cy: 74, r: 8, fill: "#ffd43b" }, s);
      el("ellipse", { cx: 80, cy: 88, rx: 9, ry: 32, fill: "#495057" }, s);
      el("circle", { cx: 80, cy: 52, r: 9, fill: "#495057" }, s);
      el("path", { d: "M75 45 Q60 28 50 34 M85 45 Q100 28 110 34", fill: "none", stroke: "#495057", "stroke-width": 3, "stroke-linecap": "round" }, s);
    },

    hedgehog: function (s) {
      shadow(s, 80, 134, 48, 8);
      // Spikes
      let d = "M38 110 ";
      for (let i = 0; i <= 10; i++) {
        const ang = Math.PI + (i / 10) * Math.PI * 0.85;
        const r = i % 2 === 0 ? 54 : 42;
        d += "L" + (84 + Math.cos(ang) * r).toFixed(1) + " " + (100 + Math.sin(ang) * r).toFixed(1) + " ";
      }
      d += "L126 112 Z";
      el("path", { d: d, fill: "#5c4033" }, s);
      el("ellipse", { cx: 82, cy: 108, rx: 38, ry: 22, fill: "#8c6239" }, s);
      el("path", { d: "M34 104 Q44 74 70 84 Q78 106 66 122 Q38 122 22 108 Z", fill: "#f2d2b6" }, s);
      el("circle", { cx: 22, cy: 108, r: 5.5, fill: "#2b2d42" }, s);
      el("circle", { cx: 48, cy: 96, r: 4.4, fill: "#222" }, s);
      el("circle", { cx: 46.8, cy: 94.8, r: 1.4, fill: "#fff" }, s);
      el("ellipse", { cx: 66, cy: 128, rx: 9, ry: 5, fill: "#6f4e37" }, s);
      el("ellipse", { cx: 102, cy: 128, rx: 9, ry: 5, fill: "#6f4e37" }, s);
    },

    bear: function (s) {
      shadow(s, 80, 141, 44, 9);
      el("ellipse", { cx: 80, cy: 112, rx: 38, ry: 28, fill: "#8c5a32" }, s);
      el("ellipse", { cx: 80, cy: 115, rx: 22, ry: 20, fill: "#d4a373" }, s);
      el("circle", { cx: 48, cy: 40, r: 14, fill: "#8c5a32" }, s);
      el("circle", { cx: 48, cy: 40, r: 8, fill: "#d4a373" }, s);
      el("circle", { cx: 112, cy: 40, r: 14, fill: "#8c5a32" }, s);
      el("circle", { cx: 112, cy: 40, r: 8, fill: "#d4a373" }, s);
      el("ellipse", { cx: 80, cy: 68, rx: 38, ry: 31, fill: "#9c6644" }, s);
      el("ellipse", { cx: 80, cy: 78, rx: 16, ry: 12, fill: "#eddcd2" }, s);
      eyes(s, 64, 96, 61, 5);
      el("ellipse", { cx: 80, cy: 73, rx: 6.5, ry: 4.8, fill: "#2b2d42" }, s);
      smile(s, 72, 81, 80, 86, 88, 81, 2.5);
    },

    mouse: function (s) {
      shadow(s, 80, 138, 42, 8);
      el("path", { d: "M112 118 Q144 122 142 96 Q140 82 128 84", fill: "none", stroke: "#ffa8a8", "stroke-width": 4.5, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 84, cy: 108, rx: 34, ry: 26, fill: "#adb5bd" }, s);
      el("circle", { cx: 56, cy: 44, r: 16, fill: "#adb5bd" }, s);
      el("circle", { cx: 56, cy: 44, r: 10, fill: "#ffc9c9" }, s);
      el("circle", { cx: 98, cy: 44, r: 16, fill: "#adb5bd" }, s);
      el("circle", { cx: 98, cy: 44, r: 10, fill: "#ffc9c9" }, s);
      el("ellipse", { cx: 74, cy: 74, rx: 28, ry: 22, fill: "#ced4da" }, s);
      eyes(s, 62, 86, 70, 4.2);
      el("circle", { cx: 74, cy: 84, r: 5.2, fill: "#f06595" }, s);
      el("path", { d: "M42 80 L58 82 M42 87 L58 86 M106 80 L90 82 M106 87 L90 86", stroke: "#495057", "stroke-width": 1.8, "stroke-linecap": "round" }, s);
    },

    elephant: function (s) {
      shadow(s, 80, 140, 48, 9);
      el("ellipse", { cx: 40, cy: 72, rx: 22, ry: 30, fill: "#868e96" }, s);
      el("ellipse", { cx: 42, cy: 72, rx: 14, ry: 22, fill: "#ffc9c9", opacity: 0.6 }, s);
      el("ellipse", { cx: 120, cy: 72, rx: 22, ry: 30, fill: "#868e96" }, s);
      el("ellipse", { cx: 118, cy: 72, rx: 14, ry: 22, fill: "#ffc9c9", opacity: 0.6 }, s);
      el("ellipse", { cx: 80, cy: 112, rx: 36, ry: 24, fill: "#adb5bd" }, s);
      el("rect", { x: 58, y: 122, width: 16, height: 18, rx: 6, fill: "#868e96" }, s);
      el("rect", { x: 86, y: 122, width: 16, height: 18, rx: 6, fill: "#868e96" }, s);
      el("circle", { cx: 80, cy: 70, r: 30, fill: "#adb5bd" }, s);
      el("path", { d: "M72 78 Q72 114 92 114 Q102 114 100 104", fill: "none", stroke: "#adb5bd", "stroke-width": 14, "stroke-linecap": "round" }, s);
      el("path", { d: "M72 86 L72 90 M74 96 L79 98", stroke: "#868e96", "stroke-width": 2.4, "stroke-linecap": "round" }, s);
      eyes(s, 66, 94, 64, 4.5);
    },

    tiger: function (s) {
      shadow(s, 80, 140, 44, 9);
      el("circle", { cx: 48, cy: 40, r: 12, fill: "#fd7e14" }, s);
      el("circle", { cx: 112, cy: 40, r: 12, fill: "#fd7e14" }, s);
      el("ellipse", { cx: 80, cy: 112, rx: 32, ry: 26, fill: "#fd7e14" }, s);
      el("ellipse", { cx: 80, cy: 114, rx: 18, ry: 20, fill: "#fff4e6" }, s);
      el("ellipse", { cx: 80, cy: 68, rx: 36, ry: 30, fill: "#ff922b" }, s);
      // Stripes
      el("path", { d: "M72 40 L74 52 M80 39 L80 54 M88 40 L86 52 M46 66 L58 68 M46 76 L58 75 M114 66 L102 68 M114 76 L102 75", stroke: "#2b2d42", "stroke-width": 4.2, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 80, cy: 80, rx: 15, ry: 10, fill: "#fff4e6" }, s);
      eyes(s, 66, 94, 64, 5);
      el("polygon", { points: "75,74 85,74 80,80", fill: "#e03131" }, s);
      smile(s, 72, 83, 80, 88, 88, 83, 2.5);
    },

    mole: function (s) {
      // Dirt mound
      el("path", { d: "M24 134 Q80 86 136 134 Z", fill: "#6f4e37" }, s);
      el("ellipse", { cx: 80, cy: 90, rx: 30, ry: 34, fill: "#343a40" }, s);
      el("ellipse", { cx: 80, cy: 86, rx: 16, ry: 12, fill: "#f2d2b6" }, s);
      el("circle", { cx: 80, cy: 88, r: 6.5, fill: "#ff8787" }, s);
      // Tiny glasses
      el("circle", { cx: 68, cy: 70, r: 8, fill: "none", stroke: "#ffd43b", "stroke-width": 2.6 }, s);
      el("circle", { cx: 92, cy: 70, r: 8, fill: "none", stroke: "#ffd43b", "stroke-width": 2.6 }, s);
      el("line", { x1: 76, y1: 70, x2: 84, y2: 70, stroke: "#ffd43b", "stroke-width": 2.6 }, s);
      eyes(s, 68, 92, 70, 3);
      // Paws
      el("ellipse", { cx: 48, cy: 112, rx: 12, ry: 7, fill: "#f2d2b6" }, s);
      el("ellipse", { cx: 112, cy: 112, rx: 12, ry: 7, fill: "#f2d2b6" }, s);
    },

    goat: function (s) {
      shadow(s, 80, 140, 42, 8);
      el("ellipse", { cx: 84, cy: 108, rx: 34, ry: 22, fill: "#f1f3f5" }, s);
      el("rect", { x: 60, y: 120, width: 9, height: 18, rx: 4, fill: "#ced4da" }, s);
      el("rect", { x: 96, y: 120, width: 9, height: 18, rx: 4, fill: "#ced4da" }, s);
      // Horns
      el("path", { d: "M58 46 Q48 22 36 30 M74 44 Q82 18 96 26", fill: "none", stroke: "#a87c4f", "stroke-width": 6, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 64, cy: 66, rx: 22, ry: 26, fill: "#fff" }, s);
      el("ellipse", { cx: 46, cy: 60, rx: 11, ry: 5, fill: "#e9ecef", transform: "rotate(-25 46 60)" }, s);
      eyes(s, 56, 72, 62, 4);
      el("polygon", { points: "60,90 68,90 64,106", fill: "#dee2e6" }, s);
      el("circle", { cx: 64, cy: 79, r: 4, fill: "#495057" }, s);
    },

    pike: function (s) {
      el("ellipse", { cx: 80, cy: 132, rx: 44, ry: 8, fill: "#20c997", opacity: 0.2 }, s);
      el("polygon", { points: "118,80 148,54 140,80 148,106", fill: "#2b8a3e" }, s);
      el("path", { d: "M16 82 Q52 54 124 72 Q128 80 124 88 Q52 108 16 82 Z", fill: "#40c057" }, s);
      el("path", { d: "M24 86 Q60 98 118 86 Q80 100 24 86 Z", fill: "#d8f5a2" }, s);
      el("path", { d: "M48 64 L56 80 M68 62 L76 80 M88 64 L96 80", stroke: "#2b8a3e", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("circle", { cx: 38, cy: 76, r: 6, fill: "#ffd43b" }, s);
      el("circle", { cx: 37, cy: 76, r: 3, fill: "#111" }, s);
      el("path", { d: "M18 82 L32 82", stroke: "#fff", "stroke-width": 2.4, "stroke-dasharray": "3 3" }, s);
    },

    heron: function (s) {
      shadow(s, 80, 142, 34, 6);
      el("line", { x1: 72, y1: 98, x2: 72, y2: 140, stroke: "#f08c00", "stroke-width": 4 }, s);
      el("line", { x1: 88, y1: 98, x2: 96, y2: 120, stroke: "#f08c00", "stroke-width": 4 }, s);
      el("line", { x1: 96, y1: 120, x2: 82, y2: 124, stroke: "#f08c00", "stroke-width": 4 }, s);
      el("ellipse", { cx: 80, cy: 86, rx: 28, ry: 20, fill: "#e9ecef", transform: "rotate(-18 80 86)" }, s);
      el("path", { d: "M64 78 Q56 54 70 36", fill: "none", stroke: "#e9ecef", "stroke-width": 12, "stroke-linecap": "round" }, s);
      el("circle", { cx: 70, cy: 36, r: 12, fill: "#fff" }, s);
      el("polygon", { points: "30,36 62,31 62,41", fill: "#fab005" }, s);
      el("circle", { cx: 66, cy: 34, r: 3.5, fill: "#111" }, s);
    },

    squirrel: function (s) {
      shadow(s, 80, 140, 40, 8);
      el("path", { d: "M96 122 Q144 108 136 52 Q126 24 104 42 Q112 68 98 102 Z", fill: "#e8590c" }, s);
      el("ellipse", { cx: 76, cy: 110, rx: 24, ry: 26, fill: "#f76707" }, s);
      el("ellipse", { cx: 70, cy: 112, rx: 12, ry: 18, fill: "#fff4e6" }, s);
      el("polygon", { points: "56,54 54,28 70,44", fill: "#e8590c" }, s);
      el("polygon", { points: "84,54 88,28 72,44", fill: "#e8590c" }, s);
      el("circle", { cx: 70, cy: 66, r: 22, fill: "#fd7e14" }, s);
      eyes(s, 60, 78, 63, 4);
      el("circle", { cx: 64, cy: 74, r: 4, fill: "#2b2d42" }, s);
      // Tiny acorn
      el("ellipse", { cx: 52, cy: 108, rx: 8, ry: 10, fill: "#a87c4f" }, s);
      el("path", { d: "M43 103 Q52 94 61 103 Z", fill: "#5c4033" }, s);
    },

    horse: function (s) {
      shadow(s, 80, 140, 46, 8);
      el("ellipse", { cx: 80, cy: 96, rx: 36, ry: 22, fill: "#a8643a" }, s);
      el("rect", { x: 52, y: 108, width: 10, height: 30, rx: 4, fill: "#8c5230" }, s);
      el("rect", { x: 98, y: 108, width: 10, height: 30, rx: 4, fill: "#8c5230" }, s);
      el("path", { d: "M114 90 Q138 96 132 128", fill: "none", stroke: "#4a2c18", "stroke-width": 9, "stroke-linecap": "round" }, s);
      el("path", { d: "M56 84 Q42 52 52 38 L66 44 Q72 64 74 82 Z", fill: "#a8643a" }, s);
      el("path", { d: "M56 38 Q74 44 76 74", fill: "none", stroke: "#4a2c18", "stroke-width": 10, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 48, cy: 48, rx: 20, ry: 12, fill: "#a8643a", transform: "rotate(-20 48 48)" }, s);
      el("circle", { cx: 52, cy: 42, r: 3.8, fill: "#111" }, s);
    },

    catfish: function (s) {
      el("ellipse", { cx: 80, cy: 130, rx: 44, ry: 8, fill: "#228be6", opacity: 0.2 }, s);
      el("polygon", { points: "112,80 144,54 136,80 144,106", fill: "#495057" }, s);
      el("ellipse", { cx: 76, cy: 82, rx: 44, ry: 28, fill: "#6c757d" }, s);
      el("ellipse", { cx: 72, cy: 92, rx: 34, ry: 14, fill: "#dee2e6" }, s);
      el("circle", { cx: 44, cy: 76, r: 5, fill: "#fff" }, s);
      el("circle", { cx: 43, cy: 76, r: 2.6, fill: "#111" }, s);
      // Big catfish whiskers!
      el("path", { d: "M34 86 Q12 96 14 114 M36 88 Q16 74 16 58 M34 84 Q10 80 12 88", fill: "none", stroke: "#343a40", "stroke-width": 3, "stroke-linecap": "round" }, s);
    },

    beetle: function (s) {
      shadow(s, 80, 136, 40, 8);
      [62, 80, 98].forEach(function (y) {
        el("path", { d: "M48 " + y + " Q28 " + (y - 6) + " 24 " + (y + 10) + " M112 " + y + " Q132 " + (y - 6) + " 136 " + (y + 10), fill: "none", stroke: "#2b2d42", "stroke-width": 4.5, "stroke-linecap": "round" }, s);
      });
      el("ellipse", { cx: 80, cy: 88, rx: 32, ry: 38, fill: "#20c997" }, s);
      el("line", { x1: 80, y1: 54, x2: 80, y2: 126, stroke: "#087f5b", "stroke-width": 3.5 }, s);
      el("path", { d: "M60 56 Q80 34 100 56 Z", fill: "#2b2d42" }, s);
      el("path", { d: "M72 44 Q58 24 44 28 M88 44 Q102 24 116 28", fill: "none", stroke: "#2b2d42", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 66, cy: 76, rx: 6, ry: 12, fill: "#c3fae8", opacity: 0.45 }, s);
    },

    crayfish: function (s) {
      shadow(s, 80, 136, 42, 8);
      el("path", { d: "M54 66 Q32 52 28 32", fill: "none", stroke: "#c92a2a", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("path", { d: "M28 34 C14 26 22 10 38 18 L30 28 L44 24 C44 38 34 40 28 34 Z", fill: "#e03131" }, s);
      el("path", { d: "M106 66 Q128 52 132 32", fill: "none", stroke: "#c92a2a", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("path", { d: "M132 34 C146 26 138 10 122 18 L130 28 L116 24 C116 38 126 40 132 34 Z", fill: "#e03131" }, s);
      el("ellipse", { cx: 80, cy: 84, rx: 22, ry: 34, fill: "#e03131" }, s);
      el("path", { d: "M60 92 L100 92 M62 102 L98 102 M66 112 L94 112", stroke: "#a61e4d", "stroke-width": 3 }, s);
      el("path", { d: "M64 118 L54 134 L80 126 L106 134 L96 118 Z", fill: "#c92a2a" }, s);
      eyes(s, 72, 88, 56, 3.8);
    },

    sheep: function (s) {
      shadow(s, 80, 140, 46, 9);
      el("rect", { x: 56, y: 112, width: 10, height: 26, rx: 4, fill: "#495057" }, s);
      el("rect", { x: 94, y: 112, width: 10, height: 26, rx: 4, fill: "#495057" }, s);
      [[60, 86, 22], [96, 86, 22], [80, 72, 24], [80, 102, 24], [52, 104, 18], [108, 104, 18]].forEach(function (c) {
        el("circle", { cx: c[0], cy: c[1], r: c[2], fill: "#f8f9fa", stroke: "#dee2e6", "stroke-width": 2 }, s);
      });
      el("ellipse", { cx: 48, cy: 76, rx: 18, ry: 20, fill: "#343a40" }, s);
      el("ellipse", { cx: 30, cy: 70, rx: 10, ry: 5, fill: "#495057", transform: "rotate(-20 30 70)" }, s);
      el("ellipse", { cx: 66, cy: 70, rx: 10, ry: 5, fill: "#495057", transform: "rotate(20 66 70)" }, s);
      el("circle", { cx: 42, cy: 72, r: 3.4, fill: "#fff" }, s);
      el("circle", { cx: 54, cy: 72, r: 3.4, fill: "#fff" }, s);
    },

    snail: function (s) {
      shadow(s, 80, 134, 48, 8);
      el("path", { d: "M24 120 Q72 118 128 118 Q138 118 134 108 Q128 100 100 104 L42 104 Q24 92 24 120 Z", fill: "#ffe8cc" }, s);
      el("circle", { cx: 88, cy: 84, r: 34, fill: "#f76707" }, s);
      el("path", { d: "M88 84 m -22 0 a 22 22 0 1 0 44 0 a 16 16 0 1 0 -32 0 a 10 10 0 1 0 20 0", fill: "none", stroke: "#ffd8a8", "stroke-width": 5, "stroke-linecap": "round" }, s);
      el("path", { d: "M34 104 L24 72 M46 102 L44 68", stroke: "#e8a87c", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("circle", { cx: 24, cy: 70, r: 5, fill: "#222" }, s);
      el("circle", { cx: 44, cy: 66, r: 5, fill: "#222" }, s);
    },

    wolf: function (s) {
      shadow(s, 80, 140, 44, 9);
      el("ellipse", { cx: 80, cy: 112, rx: 32, ry: 26, fill: "#6c757d" }, s);
      el("ellipse", { cx: 80, cy: 114, rx: 16, ry: 18, fill: "#e9ecef" }, s);
      el("polygon", { points: "46,62 46,20 74,46", fill: "#6c757d" }, s);
      el("polygon", { points: "114,62 114,20 86,46", fill: "#6c757d" }, s);
      el("ellipse", { cx: 80, cy: 68, rx: 36, ry: 28, fill: "#868e96" }, s);
      el("path", { d: "M50 74 Q80 68 110 74 Q96 96 80 96 Q64 96 50 74 Z", fill: "#f1f3f5" }, s);
      eyes(s, 65, 95, 62, 4.8);
      el("ellipse", { cx: 80, cy: 80, rx: 6, ry: 4.5, fill: "#212529" }, s);
      smile(s, 72, 86, 80, 91, 88, 86, 2.4);
    },

    butterfly: function (s) {
      el("ellipse", { cx: 48, cy: 62, rx: 30, ry: 26, fill: "#ff8787", stroke: "#c92a2a", "stroke-width": 2.5, transform: "rotate(-20 48 62)" }, s);
      el("ellipse", { cx: 112, cy: 62, rx: 30, ry: 26, fill: "#ff8787", stroke: "#c92a2a", "stroke-width": 2.5, transform: "rotate(20 112 62)" }, s);
      el("ellipse", { cx: 54, cy: 102, rx: 22, ry: 19, fill: "#ffd43b", stroke: "#e67700", "stroke-width": 2 }, s);
      el("ellipse", { cx: 106, cy: 102, rx: 22, ry: 19, fill: "#ffd43b", stroke: "#e67700", "stroke-width": 2 }, s);
      el("circle", { cx: 48, cy: 60, r: 8, fill: "#fff" }, s);
      el("circle", { cx: 112, cy: 60, r: 8, fill: "#fff" }, s);
      el("ellipse", { cx: 80, cy: 84, rx: 8, ry: 34, fill: "#343a40" }, s);
      el("path", { d: "M76 52 Q64 26 52 28 M84 52 Q96 26 108 28", fill: "none", stroke: "#343a40", "stroke-width": 3, "stroke-linecap": "round" }, s);
    },

    bat: function (s) {
      el("path", { d: "M80 68 Q48 36 16 62 Q28 74 28 92 Q42 82 52 94 Q62 84 80 100 Q98 84 108 94 Q118 82 132 92 Q132 74 144 62 Q112 36 80 68 Z", fill: "#495057" }, s);
      el("polygon", { points: "66,62 66,42 78,56", fill: "#343a40" }, s);
      el("polygon", { points: "94,62 94,42 82,56", fill: "#343a40" }, s);
      el("circle", { cx: 80, cy: 70, r: 16, fill: "#343a40" }, s);
      el("circle", { cx: 74, cy: 68, r: 3.5, fill: "#ffd43b" }, s);
      el("circle", { cx: 86, cy: 68, r: 3.5, fill: "#ffd43b" }, s);
    },

    // ------------------------------------------------------------------
    // NATURE & SKY
    // ------------------------------------------------------------------
    sun: function (s) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        el("line", {
          x1: (80 + Math.cos(a) * 44).toFixed(1),
          y1: (80 + Math.sin(a) * 44).toFixed(1),
          x2: (80 + Math.cos(a) * 64).toFixed(1),
          y2: (80 + Math.sin(a) * 64).toFixed(1),
          stroke: "#fab005",
          "stroke-width": 8,
          "stroke-linecap": "round",
        }, s);
      }
      el("circle", { cx: 80, cy: 80, r: 36, fill: "#ffd43b", stroke: "#f59f00", "stroke-width": 3 }, s);
      eyes(s, 68, 92, 76, 4.2);
      cheeks(s, 58, 102, 85, 6);
      smile(s, 68, 88, 80, 98, 92, 88, 3, "#c26d00");
    },

    moon: function (s) {
      el("path", { d: "M96 24 A56 56 0 1 0 132 114 A44 44 0 1 1 96 24 Z", fill: "#ffe066", stroke: "#f59f00", "stroke-width": 2.5 }, s);
      el("circle", { cx: 112, cy: 46, r: 5, fill: "#ffd43b" }, s);
      el("circle", { cx: 126, cy: 66, r: 3.5, fill: "#ffd43b" }, s);
      el("circle", { cx: 102, cy: 26, r: 3, fill: "#fff3bf" }, s);
      el("path", { d: "M64 78 Q70 84 76 78", fill: "none", stroke: "#9c6d00", "stroke-width": 3, "stroke-linecap": "round" }, s);
    },

    star: function (s) {
      el("polygon", {
        points: "80,16 98,58 144,62 110,94 120,138 80,114 40,138 50,94 16,62 62,58",
        fill: "#ffd43b",
        stroke: "#f08c00",
        "stroke-width": 3,
        "stroke-linejoin": "round",
      }, s);
      eyes(s, 68, 92, 76, 4);
      smile(s, 70, 88, 80, 96, 90, 88, 2.8, "#9c6d00");
    },

    cloud: function (s) {
      [[54, 96, 26], [82, 76, 32], [110, 96, 26], [78, 102, 24]].forEach(function (c) {
        el("circle", { cx: c[0], cy: c[1], r: c[2], fill: "#e7f5ff" }, s);
      });
      el("rect", { x: 48, y: 92, width: 68, height: 30, rx: 14, fill: "#e7f5ff" }, s);
      el("path", { d: "M34 106 Q46 122 126 116", fill: "none", stroke: "#a5d8ff", "stroke-width": 3, "stroke-linecap": "round" }, s);
    },

    rain: function (s) {
      [[54, 62, 22], [80, 46, 28], [108, 62, 22]].forEach(function (c) {
        el("circle", { cx: c[0], cy: c[1], r: c[2], fill: "#ced4da" }, s);
      });
      el("rect", { x: 48, y: 60, width: 64, height: 24, rx: 12, fill: "#ced4da" }, s);
      [[50, 98], [76, 108], [102, 98], [64, 128], [92, 128]].forEach(function (p) {
        el("path", { d: "M" + p[0] + " " + p[1] + " Q" + (p[0] - 8) + " " + (p[1] + 16) + " " + p[0] + " " + (p[1] + 20) + " Q" + (p[0] + 8) + " " + (p[1] + 16) + " " + p[0] + " " + p[1] + " Z", fill: "#339af0" }, s);
      });
    },

    snow: function (s) {
      el("rect", { x: 18, y: 18, width: 124, height: 124, rx: 28, fill: "#364fc7", opacity: 0.16 }, s);
      [[80, 80, 48], [46, 48, 12], [116, 48, 10], [42, 114, 10], [118, 116, 12]].forEach(function (f, i) {
        const cx = f[0], cy = f[1], r = f[2];
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          el("line", {
            x1: (cx + Math.cos(a) * r).toFixed(1),
            y1: (cy + Math.sin(a) * r).toFixed(1),
            x2: (cx - Math.cos(a) * r).toFixed(1),
            y2: (cy - Math.sin(a) * r).toFixed(1),
            stroke: i === 0 ? "#74c0fc" : "#a5d8ff",
            "stroke-width": i === 0 ? 7 : 3.5,
            "stroke-linecap": "round",
          }, s);
        }
      });
      el("circle", { cx: 80, cy: 80, r: 10, fill: "#fff" }, s);
    },

    tree: function (s) {
      shadow(s, 80, 140, 44, 8);
      el("rect", { x: 68, y: 88, width: 24, height: 52, rx: 6, fill: "#8c5a32" }, s);
      [[80, 56, 36, "#2f9e44"], [54, 76, 26, "#40c057"], [106, 76, 26, "#40c057"], [80, 74, 30, "#51cf66"]].forEach(function (c) {
        el("circle", { cx: c[0], cy: c[1], r: c[2], fill: c[3] }, s);
      });
      el("circle", { cx: 66, cy: 62, r: 5, fill: "#ff6b6b" }, s);
      el("circle", { cx: 98, cy: 76, r: 5, fill: "#ff6b6b" }, s);
      el("circle", { cx: 82, cy: 48, r: 5, fill: "#ff6b6b" }, s);
    },

    pine: function (s) {
      shadow(s, 80, 140, 38, 8);
      el("rect", { x: 70, y: 112, width: 20, height: 28, rx: 4, fill: "#7a4f2b" }, s);
      el("polygon", { points: "80,58 28,118 132,118", fill: "#2b8a3e" }, s);
      el("polygon", { points: "80,38 38,90 122,90", fill: "#37b24d" }, s);
      el("polygon", { points: "80,18 48,62 112,62", fill: "#40c057" }, s);
    },

    mushroom: function (s) {
      shadow(s, 80, 138, 38, 8);
      el("path", { d: "M64 84 L58 134 Q80 142 102 134 L96 84 Z", fill: "#fff4e6", stroke: "#e4c9a8", "stroke-width": 2 }, s);
      el("path", { d: "M24 88 Q24 28 80 28 Q136 28 136 88 Z", fill: "#e03131" }, s);
      el("circle", { cx: 58, cy: 56, r: 10, fill: "#fff" }, s);
      el("circle", { cx: 96, cy: 48, r: 9, fill: "#fff" }, s);
      el("circle", { cx: 110, cy: 72, r: 7, fill: "#fff" }, s);
      el("circle", { cx: 46, cy: 76, r: 6, fill: "#fff" }, s);
    },

    rose: function (s) {
      el("path", { d: "M80 78 L80 142", stroke: "#2b8a3e", "stroke-width": 8, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 58, cy: 114, rx: 18, ry: 9, fill: "#40c057", transform: "rotate(-28 58 114)" }, s);
      el("ellipse", { cx: 102, cy: 122, rx: 18, ry: 9, fill: "#40c057", transform: "rotate(28 102 122)" }, s);
      el("path", { d: "M48 64 Q44 30 80 30 Q116 30 112 64 Q106 88 80 88 Q54 88 48 64 Z", fill: "#e64980" }, s);
      el("path", { d: "M80 56 m -18 0 a 18 18 0 1 0 36 0 a 12 12 0 1 0 -24 0 a 6 6 0 1 0 12 0", fill: "none", stroke: "#ffc9c9", "stroke-width": 4.5, "stroke-linecap": "round" }, s);
    },

    poppy: function (s) {
      el("path", { d: "M80 82 L80 142", stroke: "#2f9e44", "stroke-width": 7, "stroke-linecap": "round" }, s);
      [[58, 60], [102, 60], [60, 88], [100, 88], [80, 44]].forEach(function (p) {
        el("circle", { cx: p[0], cy: p[1], r: 22, fill: "#f03e3e" }, s);
      });
      el("circle", { cx: 80, cy: 68, r: 16, fill: "#212529" }, s);
      el("circle", { cx: 80, cy: 68, r: 6, fill: "#ffd43b" }, s);
    },

    flower: function (s) {
      el("path", { d: "M80 86 L80 142", stroke: "#2f9e44", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 60, cy: 120, rx: 16, ry: 8, fill: "#40c057", transform: "rotate(-28 60 120)" }, s);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        el("circle", { cx: (80 + Math.cos(a) * 24).toFixed(1), cy: (62 + Math.sin(a) * 24).toFixed(1), r: 16, fill: "#ff8787" }, s);
      }
      el("circle", { cx: 80, cy: 62, r: 15, fill: "#ffd43b" }, s);
    },

    iris_flower: function (s) {
      el("path", { d: "M80 82 L80 142", stroke: "#2f9e44", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 60, cy: 122, rx: 10, ry: 28, fill: "#40c057", transform: "rotate(-22 60 122)" }, s);
      el("ellipse", { cx: 100, cy: 122, rx: 10, ry: 28, fill: "#40c057", transform: "rotate(22 100 122)" }, s);
      el("ellipse", { cx: 80, cy: 46, rx: 16, ry: 28, fill: "#7950f2" }, s);
      el("ellipse", { cx: 54, cy: 76, rx: 22, ry: 14, fill: "#9775fa", transform: "rotate(-20 54 76)" }, s);
      el("ellipse", { cx: 106, cy: 76, rx: 22, ry: 14, fill: "#9775fa", transform: "rotate(20 106 76)" }, s);
      el("ellipse", { cx: 80, cy: 70, rx: 10, ry: 14, fill: "#ffd43b" }, s);
    },

    leaf: function (s) {
      el("path", { d: "M30 128 Q30 40 126 30 Q122 122 30 128 Z", fill: "#40c057" }, s);
      el("path", { d: "M24 134 Q68 86 116 40", fill: "none", stroke: "#2b8a3e", "stroke-width": 5, "stroke-linecap": "round" }, s);
      el("path", { d: "M58 98 L46 74 M80 76 L68 54 M66 90 L92 98 M86 68 L108 76", stroke: "#2b8a3e", "stroke-width": 3, "stroke-linecap": "round" }, s);
    },

    shell: function (s) {
      shadow(s, 80, 134, 44, 8);
      el("path", { d: "M28 110 Q24 44 80 34 Q136 44 132 110 Q106 126 80 128 Q54 126 28 110 Z", fill: "#ffc9c9", stroke: "#f06595", "stroke-width": 3 }, s);
      el("path", { d: "M80 124 L48 52 M80 124 L64 40 M80 124 L80 36 M80 124 L96 40 M80 124 L112 52", stroke: "#f783ac", "stroke-width": 3 }, s);
      el("ellipse", { cx: 80, cy: 124, rx: 18, ry: 8, fill: "#ffdeeb" }, s);
    },

    // ------------------------------------------------------------------
    // HOME, FOOD & EVERYDAY
    // ------------------------------------------------------------------
    house: function (s) {
      shadow(s, 80, 140, 52, 8);
      el("rect", { x: 34, y: 74, width: 92, height: 64, rx: 6, fill: "#fff4e6", stroke: "#d4a373", "stroke-width": 3 }, s);
      el("polygon", { points: "20,78 80,26 140,78", fill: "#e03131" }, s);
      el("rect", { x: 102, y: 36, width: 14, height: 24, rx: 2, fill: "#a61e4d" }, s);
      el("rect", { x: 68, y: 98, width: 24, height: 40, rx: 4, fill: "#9c6644" }, s);
      el("circle", { cx: 86, cy: 118, r: 3, fill: "#ffd43b" }, s);
      el("rect", { x: 44, y: 86, width: 18, height: 18, rx: 3, fill: "#a5d8ff", stroke: "#4dabf7", "stroke-width": 2.5 }, s);
      el("rect", { x: 98, y: 86, width: 18, height: 18, rx: 3, fill: "#a5d8ff", stroke: "#4dabf7", "stroke-width": 2.5 }, s);
    },

    castle: function (s) {
      shadow(s, 80, 141, 56, 8);
      el("rect", { x: 24, y: 54, width: 26, height: 84, rx: 3, fill: "#ced4da", stroke: "#868e96", "stroke-width": 2 }, s);
      el("rect", { x: 110, y: 54, width: 26, height: 84, rx: 3, fill: "#ced4da", stroke: "#868e96", "stroke-width": 2 }, s);
      el("rect", { x: 48, y: 74, width: 64, height: 64, rx: 3, fill: "#e9ecef", stroke: "#868e96", "stroke-width": 2 }, s);
      el("polygon", { points: "18,56 37,24 56,56", fill: "#4c6ef5" }, s);
      el("polygon", { points: "104,56 123,24 142,56", fill: "#4c6ef5" }, s);
      el("polygon", { points: "60,74 80,38 100,74", fill: "#e03131" }, s);
      el("path", { d: "M68 138 L68 108 A12 12 0 0 1 92 108 L92 138 Z", fill: "#5c4033" }, s);
      el("line", { x1: 80, y1: 16, x2: 80, y2: 38, stroke: "#495057", "stroke-width": 3 }, s);
      el("polygon", { points: "80,16 102,22 80,29", fill: "#ffd43b" }, s);
    },

    padlock: function (s) {
      shadow(s, 80, 140, 40, 8);
      el("path", { d: "M52 72 L52 46 A28 28 0 0 1 108 46 L108 72", fill: "none", stroke: "#868e96", "stroke-width": 12, "stroke-linecap": "round" }, s);
      el("rect", { x: 38, y: 68, width: 84, height: 68, rx: 14, fill: "#fab005", stroke: "#d97706", "stroke-width": 3 }, s);
      el("circle", { cx: 80, cy: 98, r: 10, fill: "#343a40" }, s);
      el("polygon", { points: "75,104 85,104 89,122 71,122", fill: "#343a40" }, s);
    },

    bridge: function (s) {
      el("rect", { x: 14, y: 112, width: 132, height: 22, rx: 10, fill: "#4dabf7", opacity: 0.7 }, s);
      el("path", { d: "M16 112 Q80 54 144 112 L144 126 Q80 78 16 126 Z", fill: "#b08968", stroke: "#7f5539", "stroke-width": 3 }, s);
      [34, 56, 80, 104, 126].forEach(function (x) {
        const y = 112 - Math.sin(((x - 16) / 128) * Math.PI) * 32;
        el("line", { x1: x, y1: y.toFixed(1), x2: x, y2: (y - 22).toFixed(1), stroke: "#7f5539", "stroke-width": 5, "stroke-linecap": "round" }, s);
      });
      el("path", { d: "M18 88 Q80 34 142 88", fill: "none", stroke: "#7f5539", "stroke-width": 5, "stroke-linecap": "round" }, s);
    },

    nest: function (s) {
      shadow(s, 80, 132, 52, 9);
      el("ellipse", { cx: 66, cy: 84, rx: 13, ry: 17, fill: "#a5d8ff", stroke: "#4dabf7", "stroke-width": 2 }, s);
      el("ellipse", { cx: 92, cy: 84, rx: 13, ry: 17, fill: "#d0ebff", stroke: "#4dabf7", "stroke-width": 2 }, s);
      el("ellipse", { cx: 80, cy: 100, rx: 52, ry: 24, fill: "#9c6644" }, s);
      el("path", { d: "M34 98 Q80 120 126 98 M40 108 Q80 128 120 108 M46 92 Q80 108 114 92", fill: "none", stroke: "#6f4e37", "stroke-width": 4.5, "stroke-linecap": "round" }, s);
    },

    apple: function (s) {
      shadow(s, 80, 138, 38, 8);
      el("path", { d: "M80 42 Q82 22 92 18", fill: "none", stroke: "#7f5539", "stroke-width": 6, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 98, cy: 30, rx: 16, ry: 8, fill: "#40c057", transform: "rotate(-22 98 30)" }, s);
      el("path", { d: "M80 48 C50 32 24 62 34 102 C42 134 68 140 80 128 C92 140 118 134 126 102 C136 62 110 32 80 48 Z", fill: "#e03131" }, s);
      el("ellipse", { cx: 56, cy: 76, rx: 8, ry: 16, fill: "#ff8787", opacity: 0.55, transform: "rotate(18 56 76)" }, s);
    },

    cake: function (s) {
      shadow(s, 80, 140, 52, 8);
      el("ellipse", { cx: 80, cy: 132, rx: 56, ry: 10, fill: "#dee2e6" }, s);
      el("rect", { x: 34, y: 74, width: 92, height: 56, rx: 10, fill: "#ffe8cc", stroke: "#e8a87c", "stroke-width": 2 }, s);
      el("path", { d: "M34 86 Q44 102 56 86 Q68 102 80 86 Q92 102 104 86 Q116 102 126 86 L126 74 Q80 68 34 74 Z", fill: "#ff8787" }, s);
      el("rect", { x: 75, y: 40, width: 10, height: 34, rx: 3, fill: "#74c0fc" }, s);
      el("path", { d: "M80 18 Q90 32 80 40 Q70 32 80 18 Z", fill: "#ffd43b" }, s);
      el("circle", { cx: 56, cy: 76, r: 5, fill: "#e03131" }, s);
      el("circle", { cx: 104, cy: 76, r: 5, fill: "#e03131" }, s);
    },

    cup: function (s) {
      shadow(s, 80, 138, 38, 8);
      el("path", { d: "M110 72 Q136 72 134 94 Q132 114 108 112", fill: "none", stroke: "#ffd43b", "stroke-width": 10, "stroke-linecap": "round" }, s);
      el("path", { d: "M42 62 L114 62 L106 128 Q78 136 50 128 Z", fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 2.5 }, s);
      el("ellipse", { cx: 78, cy: 62, rx: 36, ry: 9, fill: "#fff3bf" }, s);
      el("ellipse", { cx: 78, cy: 62, rx: 28, ry: 5.5, fill: "#9c6644" }, s);
    },

    mug: function (s) {
      ART.cup(s);
    },

    circles: function (s) {
      shadow(s, 80, 136, 48, 7);
      [[54, 96, "#ff6b6b"], [106, 96, "#4c6ef5"], [80, 58, "#51cf66"]].forEach(function (c) {
        el("circle", { cx: c[0], cy: c[1], r: 28, fill: c[2], stroke: "#fff", "stroke-width": 4 }, s);
        el("circle", { cx: c[0], cy: c[1], r: 10, fill: "#fff", opacity: 0.45 }, s);
      });
    },

    cheese: function (s) {
      shadow(s, 80, 134, 48, 8);
      el("polygon", { points: "22,94 116,44 138,88 22,126", fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 2.5 }, s);
      el("polygon", { points: "22,94 138,88 138,124 22,126", fill: "#fcc419", stroke: "#f08c00", "stroke-width": 2.5 }, s);
      el("circle", { cx: 56, cy: 108, r: 9, fill: "#e67700", opacity: 0.6 }, s);
      el("circle", { cx: 92, cy: 112, r: 7, fill: "#e67700", opacity: 0.6 }, s);
      el("circle", { cx: 116, cy: 102, r: 10, fill: "#e67700", opacity: 0.6 }, s);
      el("circle", { cx: 88, cy: 76, r: 6, fill: "#f08c00", opacity: 0.55 }, s);
    },

    soup: function (s) {
      shadow(s, 80, 138, 48, 8);
      el("path", { d: "M60 44 Q54 30 62 18 M82 42 Q76 28 84 16 M104 44 Q98 30 106 18", fill: "none", stroke: "#adb5bd", "stroke-width": 4, "stroke-linecap": "round" }, s);
      el("path", { d: "M24 72 L136 72 Q132 132 80 132 Q28 132 24 72 Z", fill: "#e03131" }, s);
      el("ellipse", { cx: 80, cy: 72, rx: 56, ry: 16, fill: "#fff" }, s);
      el("ellipse", { cx: 80, cy: 73, rx: 48, ry: 12, fill: "#ffa94d" }, s);
      el("circle", { cx: 62, cy: 72, r: 5, fill: "#f03e3e" }, s);
      el("circle", { cx: 94, cy: 74, r: 6, fill: "#51cf66" }, s);
    },

    porridge: function (s) {
      shadow(s, 80, 138, 48, 8);
      el("path", { d: "M24 74 L136 74 Q132 132 80 132 Q28 132 24 74 Z", fill: "#4c6ef5" }, s);
      el("ellipse", { cx: 80, cy: 74, rx: 56, ry: 16, fill: "#fff" }, s);
      el("ellipse", { cx: 80, cy: 74, rx: 48, ry: 12, fill: "#fff3bf" }, s);
      el("rect", { x: 70, y: 66, width: 20, height: 12, rx: 3, fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 1.5 }, s);
      el("line", { x1: 102, y1: 68, x2: 126, y2: 34, stroke: "#adb5bd", "stroke-width": 7, "stroke-linecap": "round" }, s);
    },

    onion: function (s) {
      shadow(s, 80, 138, 36, 7);
      el("path", { d: "M80 48 L70 18 M80 48 L80 16 M80 48 L92 18", stroke: "#40c057", "stroke-width": 6, "stroke-linecap": "round" }, s);
      el("path", { d: "M80 42 C42 54 32 94 46 122 C60 138 100 138 114 122 C128 94 118 54 80 42 Z", fill: "#fab005", stroke: "#d97706", "stroke-width": 2.5 }, s);
      el("path", { d: "M80 44 Q62 84 68 130 M80 44 Q98 84 92 130", fill: "none", stroke: "#e67700", "stroke-width": 2.5 }, s);
    },

    juice: function (s) {
      shadow(s, 80, 140, 34, 7);
      el("path", { d: "M90 66 L108 18 L122 20", fill: "none", stroke: "#e03131", "stroke-width": 6, "stroke-linecap": "round", "stroke-linejoin": "round" }, s);
      el("polygon", { points: "46,48 114,48 104,132 56,132", fill: "#fff", stroke: "#adb5bd", "stroke-width": 3 }, s);
      el("polygon", { points: "50,68 110,68 102,128 58,128", fill: "#ff922b" }, s);
      el("circle", { cx: 68, cy: 86, r: 6, fill: "#ffd8a8", opacity: 0.7 }, s);
      el("circle", { cx: 92, cy: 108, r: 5, fill: "#ffd8a8", opacity: 0.7 }, s);
    },

    milk: function (s) {
      shadow(s, 80, 140, 36, 7);
      el("rect", { x: 46, y: 54, width: 68, height: 82, rx: 6, fill: "#fff", stroke: "#74c0fc", "stroke-width": 3 }, s);
      el("polygon", { points: "46,54 80,26 114,54", fill: "#e7f5ff", stroke: "#74c0fc", "stroke-width": 3 }, s);
      el("rect", { x: 48, y: 80, width: 64, height: 34, fill: "#4dabf7" }, s);
      el("circle", { cx: 80, cy: 97, r: 10, fill: "#fff" }, s);
    },

    vase: function (s) {
      shadow(s, 80, 140, 34, 7);
      el("path", { d: "M60 44 L100 44 L92 66 Q122 92 104 134 L56 134 Q38 92 68 66 Z", fill: "#3bc9db", stroke: "#0b7285", "stroke-width": 2.5 }, s);
      el("ellipse", { cx: 80, cy: 44, rx: 22, ry: 7, fill: "#1098ad" }, s);
      el("path", { d: "M58 98 Q80 108 102 98", fill: "none", stroke: "#fff", "stroke-width": 4, "stroke-linecap": "round", opacity: 0.65 }, s);
    },

    fork: function (s) {
      el("path", { d: "M74 86 L74 140 Q80 144 86 140 L86 86 Z", fill: "#ced4da", stroke: "#868e96", "stroke-width": 2 }, s);
      el("path", { d: "M56 26 L56 68 Q56 90 80 90 Q104 90 104 68 L104 26 L94 26 L94 60 L85 60 L85 26 L75 26 L75 60 L66 60 L66 26 Z", fill: "#dee2e6", stroke: "#868e96", "stroke-width": 2 }, s);
    },

    drum: function (s) {
      shadow(s, 80, 138, 50, 9);
      el("rect", { x: 30, y: 66, width: 100, height: 64, rx: 10, fill: "#e03131" }, s);
      el("path", { d: "M34 74 L52 126 L70 74 L88 126 L106 74 L124 126", fill: "none", stroke: "#ffd43b", "stroke-width": 4.5, "stroke-linejoin": "round" }, s);
      el("ellipse", { cx: 80, cy: 66, rx: 50, ry: 16, fill: "#fff4e6", stroke: "#adb5bd", "stroke-width": 3 }, s);
      el("line", { x1: 32, y1: 30, x2: 76, y2: 64, stroke: "#9c6644", "stroke-width": 6, "stroke-linecap": "round" }, s);
      el("line", { x1: 128, y1: 28, x2: 88, y2: 62, stroke: "#9c6644", "stroke-width": 6, "stroke-linecap": "round" }, s);
      el("circle", { cx: 76, cy: 64, r: 6, fill: "#d4a373" }, s);
      el("circle", { cx: 88, cy: 62, r: 6, fill: "#d4a373" }, s);
    },

    flag: function (s) {
      shadow(s, 54, 142, 24, 6);
      el("line", { x1: 44, y1: 22, x2: 44, y2: 140, stroke: "#868e96", "stroke-width": 8, "stroke-linecap": "round" }, s);
      el("circle", { cx: 44, cy: 20, r: 7, fill: "#ffd43b" }, s);
      el("path", { d: "M48 28 Q84 18 128 36 L112 60 L128 84 Q84 68 48 80 Z", fill: "#ff6b6b" }, s);
      el("circle", { cx: 80, cy: 52, r: 10, fill: "#ffd43b" }, s);
    },

    ball: function (s) {
      shadow(s, 80, 138, 42, 8);
      el("circle", { cx: 80, cy: 80, r: 52, fill: "#4c6ef5" }, s);
      el("path", { d: "M34 56 Q80 86 126 56", fill: "none", stroke: "#ffd43b", "stroke-width": 12 }, s);
      el("path", { d: "M34 104 Q80 74 126 104", fill: "none", stroke: "#ff6b6b", "stroke-width": 12 }, s);
      el("circle", { cx: 80, cy: 80, r: 52, fill: "none", stroke: "#fff", "stroke-width": 3, opacity: 0.45 }, s);
    },

    key: function (s) {
      el("circle", { cx: 48, cy: 80, r: 28, fill: "#ffd43b", stroke: "#d97706", "stroke-width": 4 }, s);
      el("circle", { cx: 48, cy: 80, r: 11, fill: "#fff9db" }, s);
      el("rect", { x: 74, y: 73, width: 66, height: 14, rx: 4, fill: "#ffd43b", stroke: "#d97706", "stroke-width": 3 }, s);
      el("rect", { x: 106, y: 86, width: 11, height: 18, rx: 2, fill: "#fab005" }, s);
      el("rect", { x: 124, y: 86, width: 11, height: 24, rx: 2, fill: "#fab005" }, s);
    },

    ring: function (s) {
      el("circle", { cx: 80, cy: 96, r: 36, fill: "none", stroke: "#ffd43b", "stroke-width": 14 }, s);
      el("polygon", { points: "80,18 102,42 80,68 58,42", fill: "#74c0fc", stroke: "#1c7ed6", "stroke-width": 3 }, s);
      el("polygon", { points: "80,18 92,42 80,68", fill: "#d0ebff", opacity: 0.65 }, s);
    },

    book: function (s) {
      shadow(s, 80, 138, 48, 8);
      el("rect", { x: 32, y: 26, width: 96, height: 108, rx: 10, fill: "#4c6ef5" }, s);
      el("rect", { x: 32, y: 26, width: 18, height: 108, rx: 4, fill: "#364fc7" }, s);
      el("rect", { x: 58, y: 46, width: 54, height: 22, rx: 4, fill: "#ffe066" }, s);
      el("line", { x1: 60, y1: 86, x2: 110, y2: 86, stroke: "#dbe4ff", "stroke-width": 5, "stroke-linecap": "round" }, s);
      el("line", { x1: 60, y1: 102, x2: 96, y2: 102, stroke: "#dbe4ff", "stroke-width": 5, "stroke-linecap": "round" }, s);
    },

    chin: function (s) {
      el("circle", { cx: 80, cy: 78, r: 50, fill: "#ffd8a8" }, s);
      eyes(s, 62, 98, 64, 5);
      smile(s, 60, 88, 80, 100, 100, 88, 3.2, "#8c5a32");
      // Highlight chin arrow
      el("path", { d: "M64 114 Q80 124 96 114", fill: "none", stroke: "#e03131", "stroke-width": 5, "stroke-linecap": "round" }, s);
      el("polygon", { points: "80,144 68,128 92,128", fill: "#e03131" }, s);
    },

    chalk: function (s) {
      el("rect", { x: 24, y: 28, width: 112, height: 84, rx: 8, fill: "#2b8a3e", stroke: "#8c5a32", "stroke-width": 8 }, s);
      el("path", { d: "M42 64 Q60 44 80 68 Q100 92 118 56", fill: "none", stroke: "#fff", "stroke-width": 4.5, "stroke-linecap": "round" }, s);
      el("rect", { x: 54, y: 120, width: 52, height: 14, rx: 4, fill: "#f8f9fa", stroke: "#ced4da", "stroke-width": 2 }, s);
    },

    hammer: function (s) {
      el("rect", { x: 70, y: 54, width: 18, height: 84, rx: 6, fill: "#c68b59", stroke: "#8c5a32", "stroke-width": 2 }, s);
      el("rect", { x: 34, y: 26, width: 92, height: 34, rx: 8, fill: "#495057" }, s);
      el("rect", { x: 108, y: 26, width: 18, height: 34, rx: 4, fill: "#868e96" }, s);
    },

    hatch: function (s) {
      shadow(s, 80, 140, 44, 7);
      el("rect", { x: 28, y: 28, width: 104, height: 104, rx: 14, fill: "#212529", stroke: "#868e96", "stroke-width": 8 }, s);
      el("rect", { x: 40, y: 40, width: 80, height: 80, rx: 8, fill: "#343a40" }, s);
      el("line", { x1: 80, y1: 54, x2: 80, y2: 106, stroke: "#ffd43b", "stroke-width": 5 }, s);
      el("polygon", { points: "80,114 66,94 94,94", fill: "#ffd43b" }, s);
    },

    eggwhite: function (s) {
      shadow(s, 80, 134, 48, 8);
      el("path", { d: "M24 94 Q24 44 74 44 Q112 38 134 76 Q142 118 92 124 Q30 128 24 94 Z", fill: "#fff", stroke: "#dee2e6", "stroke-width": 3 }, s);
      el("circle", { cx: 82, cy: 86, r: 22, fill: "#fcc419", stroke: "#f08c00", "stroke-width": 2 }, s);
      el("ellipse", { cx: 74, cy: 78, rx: 6, ry: 4, fill: "#fff3bf" }, s);
    },

    clock_hands: function (s) {
      shadow(s, 80, 140, 40, 8);
      el("circle", { cx: 80, cy: 80, r: 54, fill: "#fff", stroke: "#4c6ef5", "stroke-width": 8 }, s);
      el("line", { x1: 80, y1: 80, x2: 80, y2: 40, stroke: "#e03131", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("line", { x1: 80, y1: 80, x2: 112, y2: 92, stroke: "#e03131", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("circle", { cx: 80, cy: 80, r: 7, fill: "#212529" }, s);
    },

    arrows: function (s) {
      el("path", { d: "M26 52 L114 52", stroke: "#2b8a3e", "stroke-width": 14, "stroke-linecap": "round" }, s);
      el("polygon", { points: "140,52 104,28 104,76", fill: "#2b8a3e" }, s);
      el("path", { d: "M134 108 L46 108", stroke: "#4c6ef5", "stroke-width": 14, "stroke-linecap": "round" }, s);
      el("polygon", { points: "20,108 56,84 56,132", fill: "#4c6ef5" }, s);
    },

    toffee: function (s) {
      el("polygon", { points: "18,58 48,76 48,96 18,114", fill: "#f783ac" }, s);
      el("polygon", { points: "142,58 112,76 112,96 142,114", fill: "#f783ac" }, s);
      el("rect", { x: 46, y: 58, width: 68, height: 56, rx: 18, fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 3 }, s);
      el("path", { d: "M58 72 L102 72 M58 98 L102 98", stroke: "#ff8787", "stroke-width": 6, "stroke-linecap": "round" }, s);
    },

    gift: function (s) {
      shadow(s, 80, 140, 44, 8);
      el("rect", { x: 34, y: 66, width: 92, height: 70, rx: 8, fill: "#ff6b6b" }, s);
      el("rect", { x: 28, y: 48, width: 104, height: 24, rx: 6, fill: "#e03131" }, s);
      el("rect", { x: 70, y: 48, width: 20, height: 88, fill: "#ffd43b" }, s);
      el("ellipse", { cx: 64, cy: 36, rx: 18, ry: 12, fill: "#ffd43b", transform: "rotate(-20 64 36)" }, s);
      el("ellipse", { cx: 96, cy: 36, rx: 18, ry: 12, fill: "#ffd43b", transform: "rotate(20 96 36)" }, s);
    },

    umbrella: function (s) {
      el("path", { d: "M80 78 L80 128 Q80 142 64 140", fill: "none", stroke: "#7f5539", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("path", { d: "M18 82 Q24 26 80 26 Q136 26 142 82 Q122 70 100 82 Q80 70 60 82 Q40 70 18 82 Z", fill: "#4c6ef5" }, s);
      el("path", { d: "M80 26 Q62 54 60 82 M80 26 Q98 54 100 82", fill: "none", stroke: "#748ffc", "stroke-width": 4 }, s);
    },

    // ------------------------------------------------------------------
    // CLOTHES, PHONICS & VEHICLES
    // ------------------------------------------------------------------
    cap: function (s) {
      shadow(s, 80, 134, 46, 8);
      el("path", { d: "M34 94 A46 42 0 0 1 124 94 Z", fill: "#e03131" }, s);
      el("path", { d: "M96 94 Q134 92 146 106 Q116 112 78 100 Z", fill: "#c92a2a" }, s);
      el("circle", { cx: 79, cy: 50, r: 6, fill: "#ffd43b" }, s);
      el("path", { d: "M58 58 Q74 68 78 92", fill: "none", stroke: "#ff8787", "stroke-width": 3 }, s);
    },

    cape: function (s) {
      shadow(s, 80, 140, 46, 7);
      el("path", { d: "M52 34 L108 34 L138 134 Q80 120 22 134 Z", fill: "#7950f2", stroke: "#5f3dc4", "stroke-width": 3 }, s);
      el("path", { d: "M56 34 Q80 48 104 34", fill: "none", stroke: "#ffd43b", "stroke-width": 8, "stroke-linecap": "round" }, s);
      el("circle", { cx: 80, cy: 40, r: 7, fill: "#ffd43b" }, s);
    },

    hat: function (s) {
      shadow(s, 80, 134, 52, 8);
      el("path", { d: "M46 98 L54 44 Q80 34 106 44 L114 98 Z", fill: "#4c6ef5" }, s);
      el("rect", { x: 48, y: 82, width: 64, height: 14, fill: "#ffd43b" }, s);
      el("ellipse", { cx: 80, cy: 102, rx: 58, ry: 14, fill: "#364fc7" }, s);
    },

    robe: function (s) {
      shadow(s, 80, 140, 38, 7);
      el("path", { d: "M48 34 L20 68 L36 80 L48 64 L48 136 L112 136 L112 64 L124 80 L140 68 L112 34 Z", fill: "#e64980" }, s);
      el("rect", { x: 48, y: 88, width: 64, height: 10, fill: "#ffd43b" }, s);
      el("polygon", { points: "64,34 80,60 96,34", fill: "#ffdeeb" }, s);
    },

    rob: function (s) {
      shadow(s, 80, 140, 44, 8);
      // Cheeky cartoon bandit mask + loot sack for Magic-E contrast (rob -> robe)
      el("ellipse", { cx: 106, cy: 108, rx: 28, ry: 30, fill: "#e8a87c", stroke: "#8c5a32", "stroke-width": 3 }, s);
      el("path", { d: "M96 76 L116 76 L110 64 L102 64 Z", fill: "#e8a87c" }, s);
      el("rect", { x: 96, y: 74, width: 20, height: 6, rx: 3, fill: "#e03131" }, s);
      el("circle", { cx: 56, cy: 64, r: 28, fill: "#ced4da", stroke: "#495057", "stroke-width": 3 }, s);
      // Bandit mask
      el("rect", { x: 28, y: 54, width: 56, height: 18, rx: 9, fill: "#212529" }, s);
      el("circle", { cx: 45, cy: 63, r: 4.2, fill: "#fff" }, s);
      el("circle", { cx: 67, cy: 63, r: 4.2, fill: "#fff" }, s);
      el("circle", { cx: 46, cy: 63, r: 2.2, fill: "#212529" }, s);
      el("circle", { cx: 68, cy: 63, r: 2.2, fill: "#212529" }, s);
      smile(s, 46, 80, 56, 85, 66, 80, 2.5, "#343a40");
      el("path", { d: "M34 94 L78 94 L82 134 L30 134 Z", fill: "#343a40" }, s);
      el("rect", { x: 32, y: 104, width: 48, height: 8, fill: "#f8f9fa" }, s);
      el("rect", { x: 31, y: 120, width: 50, height: 8, fill: "#f8f9fa" }, s);
    },

    furcoat: function (s) {
      shadow(s, 80, 140, 42, 7);
      el("path", { d: "M46 32 L18 72 L36 84 L46 66 L44 134 L116 134 L114 66 L124 84 L142 72 L114 32 Z", fill: "#a87c4f", stroke: "#6f4e37", "stroke-width": 3 }, s);
      el("ellipse", { cx: 80, cy: 36, rx: 24, ry: 11, fill: "#f5e1c8" }, s);
      el("rect", { x: 75, y: 40, width: 10, height: 94, fill: "#f5e1c8" }, s);
    },

    sock: function (s) {
      shadow(s, 80, 138, 36, 7);
      el("path", { d: "M58 26 L94 26 L94 94 Q122 106 116 128 Q106 138 76 128 L58 118 Z", fill: "#ff6b6b", stroke: "#c92a2a", "stroke-width": 2.5 }, s);
      el("rect", { x: 56, y: 26, width: 40, height: 16, rx: 4, fill: "#ffd43b" }, s);
      el("line", { x1: 58, y1: 60, x2: 94, y2: 60, stroke: "#fff", "stroke-width": 7 }, s);
    },

    kite: function (s) {
      el("path", { d: "M80 120 Q72 138 92 146", fill: "none", stroke: "#868e96", "stroke-width": 3.5, "stroke-linecap": "round" }, s);
      el("polygon", { points: "80,18 124,66 80,122 36,66", fill: "#ff6b6b" }, s);
      el("polygon", { points: "80,18 124,66 80,66", fill: "#ffd43b" }, s);
      el("polygon", { points: "80,66 36,66 80,122", fill: "#4dabf7" }, s);
      el("line", { x1: 80, y1: 18, x2: 80, y2: 122, stroke: "#fff", "stroke-width": 2.5 }, s);
      el("line", { x1: 36, y1: 66, x2: 124, y2: 66, stroke: "#fff", "stroke-width": 2.5 }, s);
      el("polygon", { points: "70,132 82,138 70,144", fill: "#51cf66" }, s);
    },

    kit: function (s) {
      shadow(s, 80, 138, 46, 8);
      el("path", { d: "M60 56 L60 40 A20 12 0 0 1 100 40 L100 56", fill: "none", stroke: "#c92a2a", "stroke-width": 8 }, s);
      el("rect", { x: 28, y: 54, width: 104, height: 76, rx: 14, fill: "#fff", stroke: "#e03131", "stroke-width": 4 }, s);
      el("rect", { x: 70, y: 72, width: 20, height: 40, rx: 4, fill: "#e03131" }, s);
      el("rect", { x: 60, y: 82, width: 40, height: 20, rx: 4, fill: "#e03131" }, s);
    },

    pin: function (s) {
      el("line", { x1: 80, y1: 62, x2: 80, y2: 138, stroke: "#adb5bd", "stroke-width": 7, "stroke-linecap": "round" }, s);
      el("polygon", { points: "76,134 84,134 80,148", fill: "#868e96" }, s);
      el("circle", { cx: 80, cy: 48, r: 24, fill: "#fa5252", stroke: "#c92a2a", "stroke-width": 3 }, s);
      el("ellipse", { cx: 70, cy: 40, rx: 6, ry: 8, fill: "#ffc9c9", opacity: 0.7 }, s);
    },

    tub: function (s) {
      shadow(s, 80, 138, 52, 8);
      el("path", { d: "M24 78 L136 78 L128 122 Q80 138 32 122 Z", fill: "#fff", stroke: "#74c0fc", "stroke-width": 4 }, s);
      el("circle", { cx: 52, cy: 70, r: 12, fill: "#d0ebff" }, s);
      el("circle", { cx: 72, cy: 62, r: 14, fill: "#e7f5ff" }, s);
      el("circle", { cx: 96, cy: 68, r: 13, fill: "#d0ebff" }, s);
      el("circle", { cx: 112, cy: 72, r: 10, fill: "#e7f5ff" }, s);
      el("rect", { x: 42, y: 124, width: 12, height: 12, rx: 4, fill: "#ffd43b" }, s);
      el("rect", { x: 106, y: 124, width: 12, height: 12, rx: 4, fill: "#ffd43b" }, s);
    },

    tube: function (s) {
      el("polygon", { points: "64,116 96,116 106,36 54,36", fill: "#4dabf7", stroke: "#1c7ed6", "stroke-width": 3 }, s);
      el("rect", { x: 52, y: 30, width: 56, height: 10, rx: 3, fill: "#1864ab" }, s);
      el("rect", { x: 66, y: 116, width: 28, height: 18, rx: 4, fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 2 }, s);
      el("rect", { x: 64, y: 58, width: 32, height: 34, rx: 4, fill: "#fff" }, s);
    },

    cub: function (s) {
      shadow(s, 80, 140, 42, 8);
      el("ellipse", { cx: 80, cy: 112, rx: 30, ry: 24, fill: "#f59f00" }, s);
      el("circle", { cx: 52, cy: 46, r: 12, fill: "#f59f00" }, s);
      el("circle", { cx: 108, cy: 46, r: 12, fill: "#f59f00" }, s);
      el("circle", { cx: 80, cy: 70, r: 28, fill: "#fcc419" }, s);
      el("ellipse", { cx: 80, cy: 80, rx: 14, ry: 10, fill: "#fff3bf" }, s);
      eyes(s, 68, 92, 65, 4.4);
      el("circle", { cx: 80, cy: 76, r: 4.5, fill: "#2b2d42" }, s);
      smile(s, 73, 83, 80, 88, 87, 83, 2.2);
    },

    cube: function (s) {
      shadow(s, 80, 140, 44, 8);
      el("polygon", { points: "80,22 132,50 80,78 28,50", fill: "#ff8787" }, s);
      el("polygon", { points: "28,50 80,78 80,134 28,106", fill: "#4c6ef5" }, s);
      el("polygon", { points: "132,50 80,78 80,134 132,106", fill: "#ffd43b" }, s);
      el("polygon", { points: "80,22 132,50 132,106 80,134 28,106 28,50", fill: "none", stroke: "#fff", "stroke-width": 2.5, "stroke-linejoin": "round" }, s);
    },

    tap: function (s) {
      el("path", { d: "M24 64 L88 64 Q112 64 112 88 L112 96", fill: "none", stroke: "#adb5bd", "stroke-width": 18, "stroke-linecap": "round" }, s);
      el("rect", { x: 64, y: 34, width: 12, height: 22, fill: "#868e96" }, s);
      el("rect", { x: 48, y: 26, width: 44, height: 12, rx: 6, fill: "#4c6ef5" }, s);
      el("path", { d: "M112 110 Q100 130 112 136 Q124 130 112 110 Z", fill: "#339af0" }, s);
    },

    tape: function (s) {
      shadow(s, 80, 134, 44, 8);
      el("circle", { cx: 74, cy: 82, r: 44, fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 3 }, s);
      el("circle", { cx: 74, cy: 82, r: 18, fill: "#fff9db", stroke: "#f08c00", "stroke-width": 3 }, s);
      el("rect", { x: 74, y: 112, width: 62, height: 14, rx: 3, fill: "#ffe066", stroke: "#f08c00", "stroke-width": 2 }, s);
    },

    boat: function (s) {
      el("ellipse", { cx: 80, cy: 130, rx: 56, ry: 10, fill: "#4dabf7", opacity: 0.35 }, s);
      el("line", { x1: 80, y1: 24, x2: 80, y2: 102, stroke: "#8c5a32", "stroke-width": 6 }, s);
      el("polygon", { points: "84,26 128,86 84,86", fill: "#fff" }, s);
      el("polygon", { points: "76,38 42,86 76,86", fill: "#ff8787" }, s);
      el("path", { d: "M22 96 L138 96 L118 128 L42 128 Z", fill: "#b08968", stroke: "#7f5539", "stroke-width": 3 }, s);
    },

    ship: function (s) {
      el("ellipse", { cx: 80, cy: 134, rx: 58, ry: 10, fill: "#339af0", opacity: 0.35 }, s);
      el("rect", { x: 52, y: 66, width: 56, height: 34, rx: 4, fill: "#fff", stroke: "#ced4da", "stroke-width": 2 }, s);
      el("rect", { x: 70, y: 36, width: 20, height: 32, rx: 3, fill: "#e03131" }, s);
      el("circle", { cx: 68, cy: 82, r: 6, fill: "#74c0fc" }, s);
      el("circle", { cx: 92, cy: 82, r: 6, fill: "#74c0fc" }, s);
      el("path", { d: "M16 96 L144 96 L124 130 L36 130 Z", fill: "#364fc7" }, s);
      el("rect", { x: 26, y: 104, width: 108, height: 7, fill: "#e03131" }, s);
    },

    car: function (s) {
      shadow(s, 80, 134, 52, 8);
      el("path", { d: "M38 86 L54 52 L106 52 L122 86 Z", fill: "#ff6b6b" }, s);
      el("path", { d: "M48 82 L59 59 L99 59 L110 82 Z", fill: "#d0ebff" }, s);
      el("rect", { x: 20, y: 80, width: 120, height: 38, rx: 14, fill: "#fa5252" }, s);
      el("circle", { cx: 48, cy: 118, r: 16, fill: "#212529" }, s);
      el("circle", { cx: 48, cy: 118, r: 7, fill: "#dee2e6" }, s);
      el("circle", { cx: 112, cy: 118, r: 16, fill: "#212529" }, s);
      el("circle", { cx: 112, cy: 118, r: 7, fill: "#dee2e6" }, s);
      el("circle", { cx: 132, cy: 96, r: 6, fill: "#ffd43b" }, s);
    },

    train: function (s) {
      shadow(s, 80, 138, 56, 8);
      el("rect", { x: 24, y: 66, width: 102, height: 50, rx: 8, fill: "#4c6ef5" }, s);
      el("rect", { x: 24, y: 42, width: 42, height: 34, rx: 6, fill: "#e03131" }, s);
      el("rect", { x: 32, y: 50, width: 26, height: 18, rx: 3, fill: "#d0ebff" }, s);
      el("rect", { x: 100, y: 38, width: 16, height: 28, rx: 3, fill: "#343a40" }, s);
      el("circle", { cx: 112, cy: 26, r: 9, fill: "#e9ecef" }, s);
      el("circle", { cx: 128, cy: 18, r: 7, fill: "#dee2e6" }, s);
      el("circle", { cx: 44, cy: 120, r: 14, fill: "#212529" }, s);
      el("circle", { cx: 80, cy: 120, r: 14, fill: "#212529" }, s);
      el("circle", { cx: 112, cy: 120, r: 14, fill: "#212529" }, s);
    },

    rocket: function (s) {
      el("polygon", { points: "68,118 80,148 92,118", fill: "#ff922b" }, s);
      el("polygon", { points: "74,118 80,138 86,118", fill: "#ffd43b" }, s);
      el("polygon", { points: "56,94 34,122 56,116", fill: "#e03131" }, s);
      el("polygon", { points: "104,94 126,122 104,116", fill: "#e03131" }, s);
      el("path", { d: "M56 118 L56 66 Q56 26 80 16 Q104 26 104 66 L104 118 Z", fill: "#f8f9fa", stroke: "#adb5bd", "stroke-width": 2.5 }, s);
      el("path", { d: "M61 48 Q80 18 99 48 Z", fill: "#e03131" }, s);
      el("circle", { cx: 80, cy: 74, r: 14, fill: "#74c0fc", stroke: "#364fc7", "stroke-width": 4 }, s);
    },

    balloon: function (s) {
      el("path", { d: "M80 104 Q74 128 84 146", fill: "none", stroke: "#868e96", "stroke-width": 3, "stroke-linecap": "round" }, s);
      el("ellipse", { cx: 80, cy: 62, rx: 38, ry: 44, fill: "#ff6b6b" }, s);
      el("polygon", { points: "73,104 87,104 80,114", fill: "#e03131" }, s);
      el("ellipse", { cx: 64, cy: 48, rx: 9, ry: 16, fill: "#ffc9c9", opacity: 0.55, transform: "rotate(18 64 48)" }, s);
    },

    log: function (s) {
      shadow(s, 80, 130, 50, 8);
      el("rect", { x: 24, y: 66, width: 108, height: 54, rx: 14, fill: "#8c5a32" }, s);
      el("ellipse", { cx: 126, cy: 93, rx: 16, ry: 27, fill: "#e8c39e", stroke: "#6f4e37", "stroke-width": 3 }, s);
      el("ellipse", { cx: 126, cy: 93, rx: 9, ry: 15, fill: "none", stroke: "#b08968", "stroke-width": 2.5 }, s);
      el("path", { d: "M42 82 L84 82 M54 102 L100 102", stroke: "#6f4e37", "stroke-width": 3.5, "stroke-linecap": "round" }, s);
    },

    tent: function (s) {
      shadow(s, 80, 138, 56, 8);
      el("polygon", { points: "20,132 80,34 140,132", fill: "#fd7e14" }, s);
      el("polygon", { points: "60,132 80,74 100,132", fill: "#343a40" }, s);
      el("line", { x1: 80, y1: 34, x2: 80, y2: 18, stroke: "#8c5a32", "stroke-width": 4 }, s);
      el("polygon", { points: "80,18 102,24 80,30", fill: "#ffd43b" }, s);
    },

    stone: function (s) {
      shadow(s, 80, 134, 48, 8);
      el("path", { d: "M28 118 Q24 68 68 54 Q112 46 132 90 Q138 122 104 128 Q52 132 28 118 Z", fill: "#868e96" }, s);
      el("path", { d: "M48 76 Q74 58 102 72", fill: "none", stroke: "#dee2e6", "stroke-width": 6, "stroke-linecap": "round", opacity: 0.45 }, s);
    },

    friends: function (s) {
      shadow(s, 80, 138, 52, 8);
      // Left kid
      el("circle", { cx: 54, cy: 56, r: 22, fill: "#ffd8a8" }, s);
      el("rect", { x: 36, y: 80, width: 36, height: 50, rx: 14, fill: "#4c6ef5" }, s);
      eyes(s, 46, 62, 54, 3.4);
      smile(s, 48, 63, 54, 69, 60, 63, 2.2);
      // Right kid
      el("circle", { cx: 106, cy: 56, r: 22, fill: "#e8b48c" }, s);
      el("rect", { x: 88, y: 80, width: 36, height: 50, rx: 14, fill: "#ff6b6b" }, s);
      eyes(s, 98, 114, 54, 3.4);
      smile(s, 100, 63, 106, 69, 112, 63, 2.2);
      // Holding hands
      el("path", { d: "M68 96 Q80 106 92 96", fill: "none", stroke: "#ffd8a8", "stroke-width": 8, "stroke-linecap": "round" }, s);
      el("path", { d: "M72 28 Q80 14 88 28 Q96 14 104 28 Q88 46 80 46 Q72 46 56 28", fill: "#e03131", opacity: 0.0 }, s);
    },

    speech: function (s) {
      el("path", { d: "M24 34 L136 34 Q146 34 146 44 L146 102 Q146 112 136 112 L70 112 L42 138 L46 112 L24 112 Q14 112 14 102 L14 44 Q14 34 24 34 Z", fill: "#e7f5ff", stroke: "#4dabf7", "stroke-width": 4 }, s);
      el("circle", { cx: 52, cy: 73, r: 7, fill: "#4c6ef5" }, s);
      el("circle", { cx: 80, cy: 73, r: 7, fill: "#4c6ef5" }, s);
      el("circle", { cx: 108, cy: 73, r: 7, fill: "#4c6ef5" }, s);
    },

    one_badge: function (s) {
      el("circle", { cx: 80, cy: 80, r: 54, fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 5 }, s);
      const t = el("text", { x: 80, y: 106, "text-anchor": "middle", "font-size": 84, "font-weight": 900, fill: "#27231e", "font-family": "system-ui, sans-serif" }, s);
      t.textContent = "1";
    },

    // Russian phonics helper icons
    juice_box: function (s) { ART.juice(s); },
    beetle_leaf: function (s) { ART.beetle(s); },
    heart: function (s) {
      el("path", { d: "M80 134 C20 96 14 40 50 32 C68 28 80 46 80 46 C80 46 92 28 110 32 C146 40 140 96 80 134 Z", fill: "#fa5252", stroke: "#c92a2a", "stroke-width": 3 }, s);
      el("ellipse", { cx: 54, cy: 56, rx: 10, ry: 16, fill: "#ffc9c9", opacity: 0.5, transform: "rotate(25 54 56)" }, s);
    },
    clock: function (s) { ART.clock_hands(s); },
    lamp: function (s) {
      shadow(s, 80, 140, 34, 7);
      el("rect", { x: 74, y: 74, width: 12, height: 56, fill: "#868e96" }, s);
      el("ellipse", { cx: 80, cy: 132, rx: 28, ry: 9, fill: "#495057" }, s);
      el("polygon", { points: "44,78 60,30 100,30 116,78", fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 3 }, s);
    },
    crown: function (s) {
      el("polygon", { points: "22,118 32,48 60,82 80,34 100,82 128,48 138,118", fill: "#ffd43b", stroke: "#f08c00", "stroke-width": 3, "stroke-linejoin": "round" }, s);
      el("circle", { cx: 80, cy: 96, r: 8, fill: "#e03131" }, s);
      el("circle", { cx: 52, cy: 100, r: 6, fill: "#4c6ef5" }, s);
      el("circle", { cx: 108, cy: 100, r: 6, fill: "#40c057" }, s);
    },
    pan: function (s) {
      shadow(s, 72, 132, 46, 8);
      el("rect", { x: 106, y: 80, width: 42, height: 14, rx: 6, fill: "#495057" }, s);
      el("ellipse", { cx: 68, cy: 88, rx: 46, ry: 28, fill: "#343a40", stroke: "#868e96", "stroke-width": 4 }, s);
      el("ellipse", { cx: 68, cy: 88, rx: 38, ry: 20, fill: "#495057" }, s);
    },
    pot: function (s) {
      shadow(s, 80, 138, 44, 8);
      el("rect", { x: 20, y: 74, width: 120, height: 10, rx: 5, fill: "#868e96" }, s);
      el("path", { d: "M34 72 L126 72 L120 128 Q80 138 40 128 Z", fill: "#74c0fc", stroke: "#1c7ed6", "stroke-width": 3 }, s);
      el("path", { d: "M38 70 Q80 34 122 70 Z", fill: "#a5d8ff", stroke: "#1c7ed6", "stroke-width": 3 }, s);
      el("circle", { cx: 80, cy: 48, r: 7, fill: "#1c7ed6" }, s);
    },
    bed: function (s) {
      shadow(s, 80, 136, 56, 7);
      el("rect", { x: 18, y: 54, width: 16, height: 78, rx: 4, fill: "#8c5a32" }, s);
      el("rect", { x: 126, y: 80, width: 16, height: 52, rx: 4, fill: "#8c5a32" }, s);
      el("rect", { x: 30, y: 92, width: 100, height: 24, rx: 4, fill: "#fff" }, s);
      el("rect", { x: 66, y: 88, width: 64, height: 28, rx: 8, fill: "#4c6ef5" }, s);
      el("ellipse", { cx: 48, cy: 86, rx: 14, ry: 9, fill: "#e7f5ff" }, s);
    },
    bone: function (s) {
      el("circle", { cx: 34, cy: 66, r: 16, fill: "#fff4e6", stroke: "#d4a373", "stroke-width": 2.5 }, s);
      el("circle", { cx: 34, cy: 94, r: 16, fill: "#fff4e6", stroke: "#d4a373", "stroke-width": 2.5 }, s);
      el("circle", { cx: 126, cy: 66, r: 16, fill: "#fff4e6", stroke: "#d4a373", "stroke-width": 2.5 }, s);
      el("circle", { cx: 126, cy: 94, r: 16, fill: "#fff4e6", stroke: "#d4a373", "stroke-width": 2.5 }, s);
      el("rect", { x: 34, y: 66, width: 92, height: 28, fill: "#fff4e6" }, s);
    },
    cone: function (s) {
      el("polygon", { points: "80,144 48,68 112,68", fill: "#e8a87c", stroke: "#b07d52", "stroke-width": 2.5 }, s);
      el("circle", { cx: 80, cy: 56, r: 30, fill: "#ff8787" }, s);
      el("circle", { cx: 80, cy: 26, r: 8, fill: "#e03131" }, s);
    },
    bread: function (s) {
      shadow(s, 80, 134, 48, 8);
      el("path", { d: "M34 126 L34 78 Q34 40 80 40 Q126 40 126 78 L126 126 Z", fill: "#f08c00" }, s);
      el("path", { d: "M44 122 L44 82 Q44 52 80 52 Q116 52 116 82 L116 122 Z", fill: "#ffe8cc" }, s);
    },
    acorn: function (s) {
      shadow(s, 80, 140, 32, 7);
      el("path", { d: "M44 68 Q44 124 80 134 Q116 124 116 68 Z", fill: "#a87c4f" }, s);
      el("path", { d: "M34 70 Q34 38 80 38 Q126 38 126 70 Z", fill: "#5c4033" }, s);
      el("line", { x1: 80, y1: 22, x2: 80, y2: 40, stroke: "#5c4033", "stroke-width": 7, "stroke-linecap": "round" }, s);
    },
    rainbow: function (s) {
      const cols = ["#ff6b6b", "#ffa94d", "#ffd43b", "#51cf66", "#4dabf7", "#9775fa"];
      cols.forEach(function (c, i) {
        const r = 64 - i * 8;
        el("path", {
          d: "M" + (80 - r) + " 118 A" + r + " " + r + " 0 0 1 " + (80 + r) + " 118",
          fill: "none",
          stroke: c,
          "stroke-width": 8,
        }, s);
      });
    },
    scarf: function (s) {
      el("path", { d: "M32 54 Q80 34 128 54 L122 86 Q80 68 38 86 Z", fill: "#e03131" }, s);
      el("rect", { x: 86, y: 72, width: 28, height: 64, rx: 6, fill: "#ff6b6b" }, s);
      el("line", { x1: 86, y1: 118, x2: 114, y2: 118, stroke: "#ffd43b", "stroke-width": 7 }, s);
    },
    jam: function (s) {
      shadow(s, 80, 140, 38, 7);
      el("rect", { x: 42, y: 52, width: 76, height: 84, rx: 16, fill: "#e03131" }, s);
      el("rect", { x: 46, y: 36, width: 68, height: 18, rx: 6, fill: "#ffd43b" }, s);
      el("rect", { x: 52, y: 78, width: 56, height: 34, rx: 6, fill: "#fff" }, s);
      el("circle", { cx: 80, cy: 95, r: 9, fill: "#e64980" }, s);
    },
    tea: function (s) {
      ART.cup(s);
      el("path", { d: "M66 44 Q62 30 68 20 M86 44 Q82 30 88 20", fill: "none", stroke: "#adb5bd", "stroke-width": 4, "stroke-linecap": "round" }, s);
    },
    candy: function (s) {
      el("polygon", { points: "16,56 48,76 48,88 16,108", fill: "#74c0fc" }, s);
      el("polygon", { points: "144,56 112,76 112,88 144,108", fill: "#74c0fc" }, s);
      el("circle", { cx: 80, cy: 82, r: 34, fill: "#ff6b6b" }, s);
      el("path", { d: "M80 82 m -18 0 a 18 18 0 1 0 36 0 a 10 10 0 1 0 -20 0", fill: "none", stroke: "#fff", "stroke-width": 6, "stroke-linecap": "round" }, s);
    },
    table: function (s) {
      el("rect", { x: 24, y: 66, width: 112, height: 16, rx: 5, fill: "#b08968" }, s);
      el("rect", { x: 34, y: 80, width: 12, height: 56, rx: 3, fill: "#8c5a32" }, s);
      el("rect", { x: 114, y: 80, width: 12, height: 56, rx: 3, fill: "#8c5a32" }, s);
    },
    spoon: function (s) {
      el("rect", { x: 73, y: 74, width: 14, height: 66, rx: 7, fill: "#ced4da", stroke: "#868e96", "stroke-width": 2 }, s);
      el("ellipse", { cx: 80, cy: 50, rx: 22, ry: 28, fill: "#dee2e6", stroke: "#868e96", "stroke-width": 2 }, s);
    },
    lantern: function (s) {
      el("path", { d: "M64 36 Q80 18 96 36", fill: "none", stroke: "#495057", "stroke-width": 4 }, s);
      el("rect", { x: 52, y: 36, width: 56, height: 12, rx: 4, fill: "#343a40" }, s);
      el("rect", { x: 48, y: 48, width: 64, height: 74, rx: 10, fill: "#fff3bf", stroke: "#f08c00", "stroke-width": 4 }, s);
      el("circle", { cx: 80, cy: 85, r: 16, fill: "#ffd43b" }, s);
      el("rect", { x: 52, y: 120, width: 56, height: 14, rx: 4, fill: "#343a40" }, s);
    },
    top_toy: function (s) {
      shadow(s, 80, 140, 26, 6);
      el("rect", { x: 74, y: 30, width: 12, height: 22, rx: 4, fill: "#e03131" }, s);
      el("polygon", { points: "80,140 28,68 132,68", fill: "#4c6ef5" }, s);
      el("rect", { x: 28, y: 62, width: 104, height: 12, rx: 5, fill: "#ffd43b" }, s);
      el("polygon", { points: "44,90 116,90 102,110 58,110", fill: "#ff6b6b" }, s);
    },
    broom: function (s) {
      el("line", { x1: 118, y1: 22, x2: 64, y2: 102, stroke: "#8c5a32", "stroke-width": 9, "stroke-linecap": "round" }, s);
      el("polygon", { points: "44,92 84,116 48,144 18,122", fill: "#ffd43b", stroke: "#d97706", "stroke-width": 2.5 }, s);
    },
    shark: function (s) {
      el("polygon", { points: "70,48 92,16 100,54", fill: "#495057" }, s);
      el("polygon", { points: "118,82 146,54 136,82 146,110", fill: "#495057" }, s);
      el("path", { d: "M18 88 Q52 44 126 74 Q124 108 62 112 Q28 112 18 88 Z", fill: "#868e96" }, s);
      el("path", { d: "M24 94 Q60 112 118 92 Q86 112 24 94 Z", fill: "#f1f3f5" }, s);
      el("circle", { cx: 42, cy: 76, r: 4.5, fill: "#111" }, s);
    },
    swan: function (s) {
      el("ellipse", { cx: 80, cy: 130, rx: 48, ry: 9, fill: "#4dabf7", opacity: 0.3 }, s);
      el("ellipse", { cx: 86, cy: 104, rx: 42, ry: 22, fill: "#fff", stroke: "#dee2e6", "stroke-width": 2 }, s);
      el("path", { d: "M54 96 Q38 66 56 44 Q64 36 70 46", fill: "none", stroke: "#fff", "stroke-width": 14, "stroke-linecap": "round" }, s);
      el("polygon", { points: "72,44 86,49 72,54", fill: "#ff922b" }, s);
      el("circle", { cx: 66, cy: 42, r: 3, fill: "#111" }, s);
    },
  };

  // Optional crisp scene backdrops for Reading-to-Do (viewBox 0 0 560 280)
  const SCENES = {
    meadow: function (svg) {
      el("rect", { x: 0, y: 0, width: 560, height: 280, rx: 18, fill: "#b8e6ff" }, svg);
      // Sun
      el("circle", { cx: 484, cy: 52, r: 28, fill: "#ffe066" }, svg);
      // Clouds
      [[90, 56], [280, 42]].forEach(function (c) {
        el("ellipse", { cx: c[0], cy: c[1], rx: 44, ry: 18, fill: "#fff", opacity: 0.92 }, svg);
        el("circle", { cx: c[0] - 18, cy: c[1] - 10, r: 16, fill: "#fff", opacity: 0.92 }, svg);
        el("circle", { cx: c[0] + 10, cy: c[1] - 14, r: 20, fill: "#fff", opacity: 0.92 }, svg);
      });
      // Rolling hills
      el("path", { d: "M0 175 Q140 120 300 170 Q440 128 560 168 L560 280 L0 280 Z", fill: "#8ce99a" }, svg);
      el("path", { d: "M0 202 Q200 170 400 206 Q500 186 560 198 L560 280 L0 280 Z", fill: "#51cf66" }, svg);
      // Big cozy tree in center
      el("rect", { x: 262, y: 128, width: 36, height: 86, rx: 6, fill: "#8c5a32" }, svg);
      [[280, 96, 52, "#2b8a3e"], [238, 118, 36, "#37b24d"], [322, 118, 36, "#37b24d"], [280, 112, 42, "#40c057"]].forEach(function (c) {
        el("circle", { cx: c[0], cy: c[1], r: c[2], fill: c[3] }, svg);
      });
      // Little flowers
      [[84, 240, "#ff6b6b"], [446, 244, "#ffd43b"], [168, 254, "#fff"]].forEach(function (f) {
        el("circle", { cx: f[0], cy: f[1], r: 6, fill: f[2] }, svg);
        el("circle", { cx: f[0], cy: f[1], r: 2.5, fill: "#fab005" }, svg);
      });
    },

    room: function (svg) {
      el("rect", { x: 0, y: 0, width: 560, height: 280, rx: 18, fill: "#fff4e6" }, svg);
      // Floor
      el("rect", { x: 0, y: 204, width: 560, height: 76, fill: "#d4a373" }, svg);
      el("line", { x1: 0, y1: 204, x2: 560, y2: 204, stroke: "#b08968", "stroke-width": 4 }, svg);
      // Window
      el("rect", { x: 40, y: 34, width: 112, height: 108, rx: 12, fill: "#a5d8ff", stroke: "#8c5a32", "stroke-width": 6 }, svg);
      el("line", { x1: 96, y1: 34, x2: 96, y2: 142, stroke: "#8c5a32", "stroke-width": 4 }, svg);
      el("line", { x1: 40, y1: 88, x2: 152, y2: 88, stroke: "#8c5a32", "stroke-width": 4 }, svg);
      // Shelf on right
      el("rect", { x: 382, y: 84, width: 136, height: 14, rx: 4, fill: "#9c6644" }, svg);
      // Rug
      el("ellipse", { cx: 140, cy: 244, rx: 94, ry: 22, fill: "#ff8787", opacity: 0.72 }, svg);
      el("ellipse", { cx: 140, cy: 244, rx: 72, ry: 14, fill: "#ffc9c9", opacity: 0.65 }, svg);
      // Cozy wooden table
      el("rect", { x: 210, y: 152, width: 170, height: 18, rx: 5, fill: "#8c5a32" }, svg);
      el("rect", { x: 226, y: 168, width: 14, height: 68, rx: 3, fill: "#6f4e37" }, svg);
      el("rect", { x: 350, y: 168, width: 14, height: 68, rx: 3, fill: "#6f4e37" }, svg);
    },

    pond: function (svg) {
      el("rect", { x: 0, y: 0, width: 560, height: 280, rx: 18, fill: "#d0ebff" }, svg);
      el("circle", { cx: 88, cy: 52, r: 24, fill: "#ffe066" }, svg);
      el("path", { d: "M0 132 Q160 100 320 128 Q450 106 560 128 L560 280 L0 280 Z", fill: "#69db7c" }, svg);
      // Sparkling pond
      el("ellipse", { cx: 300, cy: 210, rx: 205, ry: 56, fill: "#339af0", stroke: "#74c0fc", "stroke-width": 4 }, svg);
      el("ellipse", { cx: 260, cy: 196, rx: 64, ry: 12, fill: "#a5d8ff", opacity: 0.45 }, svg);
      // Lily pad
      el("path", { d: "M228 214 A28 14 0 1 1 224 202 L200 208 Z", fill: "#2f9e44" }, svg);
      // Wooden dock
      el("rect", { x: 388, y: 158, width: 132, height: 20, rx: 4, fill: "#9c6644" }, svg);
      el("rect", { x: 404, y: 178, width: 10, height: 34, fill: "#6f4e37" }, svg);
      el("rect", { x: 492, y: 178, width: 10, height: 34, fill: "#6f4e37" }, svg);
      // Cattails
      [62, 78].forEach(function (x) {
        el("line", { x1: x, y1: 112, x2: x, y2: 198, stroke: "#2b8a3e", "stroke-width": 4 }, svg);
        el("rect", { x: x - 5, y: 104, width: 10, height: 26, rx: 5, fill: "#5c4033" }, svg);
      });
    },

    cottage: function (svg) {
      el("rect", { x: 0, y: 0, width: 560, height: 280, rx: 18, fill: "#c5f6fa" }, svg);
      el("circle", { cx: 80, cy: 48, r: 24, fill: "#ffe066" }, svg);
      el("rect", { x: 0, y: 190, width: 560, height: 90, fill: "#69db7c" }, svg);
      // Cozy house
      el("rect", { x: 190, y: 116, width: 180, height: 106, rx: 6, fill: "#fff4e6", stroke: "#d4a373", "stroke-width": 3 }, svg);
      el("polygon", { points: "168,122 280,52 392,122", fill: "#e03131" }, svg);
      el("rect", { x: 260, y: 160, width: 40, height: 62, rx: 5, fill: "#8c5a32" }, svg);
      el("rect", { x: 208, y: 136, width: 34, height: 30, rx: 4, fill: "#a5d8ff", stroke: "#4dabf7", "stroke-width": 3 }, svg);
      el("rect", { x: 318, y: 136, width: 34, height: 30, rx: 4, fill: "#a5d8ff", stroke: "#4dabf7", "stroke-width": 3 }, svg);
      // Garden fence on left
      [44, 72, 100, 128, 156].forEach(function (x) {
        el("rect", { x: x, y: 170, width: 14, height: 50, rx: 3, fill: "#fff", stroke: "#ced4da", "stroke-width": 2 }, svg);
      });
      el("rect", { x: 38, y: 184, width: 140, height: 9, rx: 3, fill: "#e9ecef" }, svg);
      el("rect", { x: 38, y: 204, width: 140, height: 9, rx: 3, fill: "#e9ecef" }, svg);
    },

    tabletop: function (svg) {
      el("rect", { x: 0, y: 0, width: 560, height: 280, rx: 18, fill: "#fff9db" }, svg);
      // Party bunting
      el("path", { d: "M0 24 Q280 56 560 24", fill: "none", stroke: "#868e96", "stroke-width": 2.5 }, svg);
      [[70, "#ff6b6b"], [160, "#4c6ef5"], [280, "#51cf66"], [400, "#ffd43b"], [490, "#f06595"]].forEach(function (b) {
        el("polygon", { points: (b[0] - 18) + ",33 " + (b[0] + 18) + ",33 " + b[0] + ",62", fill: b[1] }, svg);
      });
      // Large checkered cloth table
      el("rect", { x: 24, y: 146, width: 512, height: 28, rx: 10, fill: "#e8a87c" }, svg);
      el("rect", { x: 48, y: 174, width: 464, height: 92, fill: "#fff", stroke: "#f08c00", "stroke-width": 3 }, svg);
      el("rect", { x: 48, y: 174, width: 464, height: 18, fill: "#ff8787", opacity: 0.45 }, svg);
    },

    night_lake: function (svg) {
      el("rect", { x: 0, y: 0, width: 560, height: 280, rx: 18, fill: "#1b2845" }, svg);
      // Stars
      [[60, 36], [140, 26], [230, 50], [340, 30], [490, 44], [520, 82]].forEach(function (p) {
        el("circle", { cx: p[0], cy: p[1], r: 3, fill: "#fff3bf" }, svg);
      });
      // Glowing crescent moon
      el("path", { d: "M466 28 A26 26 0 1 0 486 72 A21 21 0 1 1 466 28 Z", fill: "#ffe066" }, svg);
      // Pine silhouettes
      [78, 128, 434].forEach(function (x) {
        el("polygon", { points: x + ",78 " + (x - 32) + ",164 " + (x + 32) + ",164", fill: "#2b8a3e" }, svg);
        el("polygon", { points: x + ",56 " + (x - 24) + ",124 " + (x + 24) + ",124", fill: "#37b24d" }, svg);
      });
      // Shore & lake
      el("path", { d: "M0 158 Q200 144 560 158 L560 280 L0 280 Z", fill: "#1e3a5f" }, svg);
      el("ellipse", { cx: 462, cy: 204, rx: 46, ry: 8, fill: "#ffe066", opacity: 0.35 }, svg);
      // Wooden dock
      el("rect", { x: 30, y: 162, width: 156, height: 18, rx: 4, fill: "#8c5a32" }, svg);
    },
  };

  function renderArt(key, opts) {
    const o = opts || {};
    const size = o.size || 120;
    const svg = el("svg", {
      viewBox: "0 0 160 160",
      width: size,
      height: size,
      class: "story-art" + (o.className ? " " + o.className : ""),
      role: "img",
      "aria-label": o.label || key,
    });
    const fn = ART[key];
    if (fn) {
      fn(svg);
    } else {
      el("circle", { cx: 80, cy: 80, r: 52, fill: "#ffd43b" }, svg);
      const t = el("text", { x: 80, y: 96, "text-anchor": "middle", "font-size": 44, "font-weight": 900, fill: "#27231e" }, svg);
      t.textContent = "?";
    }
    return svg;
  }

  function renderSceneBackdrop(sceneId, width, height) {
    const svg = el("svg", {
      viewBox: "0 0 560 280",
      width: width || 560,
      height: height || 280,
      class: "scene-backdrop-svg",
      "aria-hidden": "true",
    });
    const fn = SCENES[sceneId] || SCENES.meadow;
    fn(svg);
    return svg;
  }

  global.Illustrations = {
    KEYS: Object.keys(ART).sort(),
    SCENES: Object.keys(SCENES).sort(),
    has: function (key) { return Object.prototype.hasOwnProperty.call(ART, key); },
    hasScene: function (id) { return Object.prototype.hasOwnProperty.call(SCENES, id); },
    renderArt: renderArt,
    renderSceneBackdrop: renderSceneBackdrop,
  };
})(window);
