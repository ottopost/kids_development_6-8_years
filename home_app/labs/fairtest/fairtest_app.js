/* Fair Test Lab UI Controller (Pure Vanilla JS, zero dependencies)
 * Mirrors Logic Lab UX/UI conventions with isolated lab_fairtest_v1_* storage.
 */
(function () {
  "use strict";

  const FE = window.FairTestEngine;
  const FG = window.FairTestGen;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const THEME_KEY = "logic_lab_theme_v1";
  const SOUND_KEY = "logic_lab_sound_v1";
  const STARS_KEY = "lab_fairtest_v1_stars";
  const LOG_KEY = "lab_fairtest_v1_log";
  const SEG_KEY = "lab_fairtest_v1_segments";
  const MAX_LOG = 100;

  const TIER_NAMES = {
    1: "Tier 1 · Warmup",
    2: "Tier 2 · Explorer",
    3: "Tier 3 · Thinker",
    4: "Tier 4 · Challenger",
    5: "Tier 5 · Master",
  };

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, String(attrs[k]));
      });
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function getTheme() {
    if (document.documentElement.dataset.theme) return document.documentElement.dataset.theme;
    try { return localStorage.getItem(THEME_KEY) || "dark"; } catch (_) { return "dark"; }
  }
  function applyTheme(t) {
    const next = t === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  }
  applyTheme(getTheme());

  // Warm Montessori tactile sound synthesizer
  const SoundFX = {
    enabled: (function () {
      try { return localStorage.getItem(SOUND_KEY) !== "0"; } catch (_) { return true; }
    })(),
    ctx: null,
    setEnabled: function (on) {
      this.enabled = !!on;
      try { localStorage.setItem(SOUND_KEY, this.enabled ? "1" : "0"); } catch (_) {}
    },
    ensure: function () {
      if (!this.enabled) return null;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === "suspended") this.ctx.resume().catch(function () {});
        return this.ctx;
      } catch (_) { return null; }
    },
    tone: function (freq, dur, type, vol, delay, endFreq) {
      const ctx = this.ensure();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + (delay || 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(Math.max(40, freq), now);
        if (endFreq && endFreq > 0) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.08), now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.03);
      } catch (_) {}
    },
    noise: function (dur, freq, vol, delay) {
      const ctx = this.ensure();
      if (!ctx) return;
      try {
        const len = Math.max(128, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = freq || 700;
        filter.Q.value = 1.6;
        const gain = ctx.createGain();
        const now = ctx.currentTime + (delay || 0);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.045), now + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + dur + 0.02);
      } catch (_) {}
    },
    click: function () { this.tone(540, 0.055, "sine", 0.055, 0, 380); },
    nav: function () { this.tone(440, 0.07, "triangle", 0.05, 0, 520); },
    drawer: function () { this.tone(320, 0.08, "sine", 0.045, 0, 420); },
    launch: function () { this.tone(280, 0.25, "triangle", 0.07, 0, 620); },
    playThemeRun: function (themeId) {
      if (themeId === "ramp") {
        this.tone(260, 0.06, "triangle", 0.07, 0, 190);
        this.tone(220, 0.36, "triangle", 0.05, 0.04, 410);
      } else if (themeId === "boat") {
        this.noise(0.55, 520, 0.05, 0);
        this.tone(310, 0.18, "sine", 0.03, 0.08, 390);
      } else if (themeId === "garden") {
        this.tone(587.33, 0.14, "sine", 0.055, 0.0);
        this.tone(783.99, 0.14, "sine", 0.055, 0.12);
        this.tone(1046.5, 0.24, "sine", 0.06, 0.24);
      } else if (themeId === "rocket") {
        this.noise(0.6, 360, 0.055, 0);
        this.tone(140, 0.58, "triangle", 0.075, 0.04, 460);
      } else {
        this.launch();
      }
    },
    warn: function () { this.tone(240, 0.14, "triangle", 0.07, 0, 170); },
    win: function () {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (n, idx) { SoundFX.tone(n, 0.24, "triangle", 0.08, idx * 0.075); });
    },
  };

  // Speech helper
  const VoiceBox = {
    audio: null,
    speak: function (text, role, btnEl) {
      this.stop();
      if (!text) return;
      const clean = String(text).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s+/g, " ").trim();
      const setSpeaking = function (on) { if (btnEl) btnEl.classList.toggle("speaking", !!on); };
      const fallback = function () {
        try {
          if (!window.speechSynthesis) { setSpeaking(false); return; }
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(clean);
          u.lang = "en-US";
          u.rate = role === "clumsy" ? 1.02 : 0.94;
          u.pitch = role === "clumsy" ? 1.15 : 1.0;
          u.onend = function () { setSpeaking(false); };
          u.onerror = function () { setSpeaking(false); };
          setSpeaking(true);
          window.speechSynthesis.speak(u);
        } catch (_) { setSpeaking(false); }
      };
      if (location.protocol === "http:" || location.protocol === "https:") {
        setSpeaking(true);
        const url = "/api/tts?lang=en&voice=" + encodeURIComponent(role === "clumsy" ? "clumsy" : "owl") + "&text=" + encodeURIComponent(clean);
        fetch(url)
          .then(function (r) { if (!r.ok) throw new Error("no tts"); return r.blob(); })
          .then(function (blob) {
            const objUrl = URL.createObjectURL(blob);
            const audio = new Audio(objUrl);
            VoiceBox.audio = audio;
            const done = function () {
              URL.revokeObjectURL(objUrl);
              if (VoiceBox.audio === audio) VoiceBox.audio = null;
              setSpeaking(false);
            };
            audio.onended = done;
            audio.onerror = function () { done(); fallback(); };
            audio.play().catch(function () { done(); fallback(); });
          })
          .catch(fallback);
      } else {
        fallback();
      }
    },
    stop: function () {
      if (this.audio) { try { this.audio.pause(); } catch (_) {} this.audio = null; }
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
    },
  };

  // Isolated storage
  function loadNum(k) { try { return Math.max(0, Number(localStorage.getItem(k)) || 0); } catch (_) { return 0; } }
  function loadJSON(k, fb) {
    try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v === null ? fb : v; } catch (_) { return fb; }
  }

  let totalStars = loadNum(STARS_KEY);
  let solvedLog = loadJSON(LOG_KEY, []);
  if (!Array.isArray(solvedLog)) solvedLog = [];
  let segData = loadJSON(SEG_KEY, { date: todayISO(), counts: {} });
  if (!segData || segData.date !== todayISO()) segData = { date: todayISO(), counts: {} };

  function saveProgress() {
    try {
      localStorage.setItem(STARS_KEY, String(totalStars));
      localStorage.setItem(LOG_KEY, JSON.stringify(solvedLog.slice(0, MAX_LOG)));
      localStorage.setItem(SEG_KEY, JSON.stringify(segData));
    } catch (_) {}
  }

  function getNextStarReward(mode, tier) {
    if (segData.date !== todayISO()) segData = { date: todayISO(), counts: {} };
    const base = FG.STAR_BASE[tier] || (tier + 1);
    const cnt = Number(segData.counts[mode + ":" + tier]) || 0;
    return Math.max(1, base - cnt);
  }

  function awardSolve(level) {
    if (!level || solvedLog.some(function (e) { return e.id === level.id; })) return 0;
    const earned = getNextStarReward(level.mode, level.difficulty);
    const key = level.mode + ":" + level.difficulty;
    segData.counts[key] = (segData.counts[key] || 0) + 1;
    totalStars += earned;
    solvedLog.unshift({
      id: level.id,
      mode: level.mode,
      title: level.title,
      difficulty: level.difficulty,
      starsEarned: earned,
      solvedAt: new Date().toISOString(),
    });
    if (solvedLog.length > MAX_LOG) solvedLog.length = MAX_LOG;
    saveProgress();
    return earned;
  }

  function spawnConfetti() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let layer = document.getElementById("fx-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "fx-layer";
      layer.className = "fx-layer";
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    layer.innerHTML = "";
    const colors = ["#4c6ef5", "#2b8a3e", "#fab005", "#e64980", "#0c8599", "#7950f2", "#fd7e14"];
    for (let i = 0; i < 28; i++) {
      const p = document.createElement("span");
      p.className = "confetti-piece" + (i % 3 === 0 ? " round" : "");
      p.style.setProperty("--cx", (8 + Math.random() * 84).toFixed(1) + "%");
      p.style.setProperty("--drift", (Math.random() * 160 - 80).toFixed(0) + "px");
      p.style.setProperty("--rot", (Math.random() * 720 - 360).toFixed(0) + "deg");
      p.style.setProperty("--delay", (Math.random() * 0.2).toFixed(2) + "s");
      p.style.setProperty("--dur", (1.2 + Math.random() * 0.8).toFixed(2) + "s");
      p.style.setProperty("--bg", colors[i % colors.length]);
      layer.appendChild(p);
    }
    setTimeout(function () { if (layer) layer.innerHTML = ""; }, 2200);
  }

  // App state
  const state = {
    mode: "fix_bot",
    tier: 1,
    themeFilter: "auto",
    filtersOpen: false,
    activePanel: null,
    level: null,
    data: null,
    history: [],
    animScores: null, // { A: score, B: score } when settled after a run
    running: false,
    rafId: null,
    pendingRun: null, // { res, onComplete }
    laneRefs: { A: null, B: null },
    lastSolvedId: null,
    lastEarned: 0,
  };

  function cancelPhysicsAnim() {
    if (state.rafId !== null && typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(state.rafId); } catch (_) {}
    }
    state.rafId = null;
    state.running = false;
    state.pendingRun = null;
    state.laneRefs = { A: null, B: null };
  }

  function pushHistory() {
    state.history.push(clone(state.data));
    if (state.history.length > 50) state.history.shift();
  }

  function startNew(modeOverride, tierOverride) {
    cancelPhysicsAnim();
    VoiceBox.stop();
    if (modeOverride) state.mode = modeOverride;
    if (tierOverride) state.tier = tierOverride;
    state.level = FG.generate({
      mode: state.mode,
      tier: state.tier,
      theme: state.themeFilter,
    });
    state.data = FE.createInitialData(state.level);
    state.history = [clone(state.data)];
    state.animScores = null;
    state.lastSolvedId = null;
    state.lastEarned = 0;
    state.activePanel = null;
    render();
  }

  function handleUndo() {
    cancelPhysicsAnim();
    if (state.history.length <= 1) return;
    state.history.pop();
    state.data = clone(state.history[state.history.length - 1]);
    state.animScores = state.data.lastRun
      ? { A: state.data.lastRun.scoreA, B: state.data.lastRun.scoreB }
      : null;
    SoundFX.click();
    render();
  }

  function handleReset() {
    cancelPhysicsAnim();
    state.data = FE.createInitialData(state.level);
    state.history = [clone(state.data)];
    state.animScores = null;
    state.lastSolvedId = null;
    state.lastEarned = 0;
    SoundFX.nav();
    render();
  }

  function checkAndCelebrate(facts) {
    if (facts.solved && state.lastSolvedId !== state.level.id) {
      state.lastSolvedId = state.level.id;
      state.lastEarned = awardSolve(state.level);
      SoundFX.win();
      spawnConfetti();
    }
  }

  // -------------------------------------------------------------------
  // Dynamic Apparatus SVG Renderers + 60 FPS Physics Frame Updater
  // -------------------------------------------------------------------
  function applyPhysicsFrame(themeId, cfg, targetScore, progress, refs, scorePillEl, unit) {
    if (!refs) return;
    const f = FE.samplePhysics(themeId, cfg, targetScore, progress);
    if (scorePillEl && typeof targetScore === "number") {
      const shown = progress >= 1 ? targetScore : Number(f.liveScore.toFixed(1));
      scorePillEl.textContent = shown + (unit || "");
    }

    if (themeId === "ramp") {
      const cx = f.x;
      const cy = f.y + f.bounceY;
      refs.carG.setAttribute(
        "transform",
        "translate(" + cx.toFixed(2) + "," + cy.toFixed(2) + ") rotate(" + f.angleDeg.toFixed(2) + ")",
      );
      if (refs.wheel1) refs.wheel1.setAttribute("transform", "translate(-6,12) rotate(" + f.wheelDeg.toFixed(1) + ")");
      if (refs.wheel2) refs.wheel2.setAttribute("transform", "translate(10,12) rotate(" + f.wheelDeg.toFixed(1) + ")");
      if (refs.dustG) {
        refs.dustG.setAttribute("opacity", f.dustOpacity.toFixed(2));
        refs.dustG.setAttribute("transform", "translate(" + (cx - 16).toFixed(1) + "," + (cy + 10).toFixed(1) + ")");
      }
      return;
    }

    if (themeId === "boat") {
      const bigSail = cfg.sail === 1;
      const mastTop = bigSail ? -38 : -22;
      const sailEnd = bigSail ? 26 : 14;
      const bx = f.x;
      const by = f.y + f.bobY;
      refs.boatG.setAttribute(
        "transform",
        "translate(" + bx.toFixed(2) + "," + by.toFixed(2) + ") rotate(" + f.tiltDeg.toFixed(2) + ")",
      );
      if (refs.sailPath) {
        const ctrlX = (sailEnd * 0.52 + f.sailBulge).toFixed(2);
        const ctrlY = (mastTop * 0.35 + 2).toFixed(2);
        refs.sailPath.setAttribute(
          "d",
          "M0," + mastTop + " Q" + ctrlX + "," + ctrlY + " " + sailEnd + ",4 L0,6 Z",
        );
      }
      if (refs.wavePath) {
        const wp = f.wavePhase % 40;
        refs.wavePath.setAttribute(
          "d",
          "M" + (10 - wp).toFixed(1) + ",82 Q" + (30 - wp).toFixed(1) + ",76 " + (50 - wp).toFixed(1) + ",82 T" + (90 - wp).toFixed(1) + ",82 T" + (130 - wp).toFixed(1) + ",82 T" + (170 - wp).toFixed(1) + ",82 T" + (210 - wp).toFixed(1) + ",82 T" + (250 - wp).toFixed(1) + ",82",
        );
      }
      if (refs.windG) {
        refs.windG.setAttribute("transform", "translate(" + (f.windShift - 20).toFixed(1) + ",0)");
      }
      if (refs.wakePath) {
        if (f.wakeLen > 0.5) {
          refs.wakePath.setAttribute("opacity", "0.85");
          refs.wakePath.setAttribute(
            "d",
            "M" + (bx - 16).toFixed(1) + ",84 L" + (bx - 16 - f.wakeLen).toFixed(1) + ",88 M" + (bx - 16).toFixed(1) + ",86 L" + (bx - 14 - f.wakeLen * 0.72).toFixed(1) + ",91",
          );
        } else {
          refs.wakePath.setAttribute("opacity", "0");
        }
      }
      return;
    }

    if (themeId === "garden") {
      const topY = 88 - f.stemH;
      refs.stemLine.setAttribute("y2", topY.toFixed(2));
      if (refs.leaf1) {
        const ly1 = 88 - f.stemH * 0.42;
        refs.leaf1.setAttribute(
          "transform",
          "translate(110," + ly1.toFixed(1) + ") rotate(-28) scale(" + f.leaf1Scale.toFixed(3) + ")",
        );
        refs.leaf1.setAttribute("opacity", f.leaf1Scale > 0.02 ? "1" : "0");
      }
      if (refs.leaf2) {
        const ly2 = 88 - f.stemH * 0.66;
        refs.leaf2.setAttribute(
          "transform",
          "translate(110," + ly2.toFixed(1) + ") rotate(28) scale(" + f.leaf2Scale.toFixed(3) + ")",
        );
        refs.leaf2.setAttribute("opacity", f.leaf2Scale > 0.02 ? "1" : "0");
      }
      if (refs.flowerG) {
        const headScale = progress === 0 ? 0.55 : Math.max(0.45, f.bloomScale || 0.45);
        refs.flowerG.setAttribute(
          "transform",
          "translate(110," + topY.toFixed(1) + ") scale(" + headScale.toFixed(3) + ")",
        );
      }
      if (refs.petalsG) {
        refs.petalsG.setAttribute("opacity", f.bloomScale > 0.05 ? "1" : "0");
      }
      if (refs.dropsG) {
        if (progress > 0 && f.dropProgress < 1) {
          const dropY = f.dropProgress * f.dropProgress * 58;
          refs.dropsG.setAttribute("opacity", (1 - f.dropProgress * 0.7).toFixed(2));
          refs.dropsG.setAttribute("transform", "translate(0," + dropY.toFixed(1) + ")");
        } else {
          refs.dropsG.setAttribute("opacity", "0");
        }
      }
      if (refs.sunRays) {
        const rs = 0.85 + f.sunPulse * 0.3;
        refs.sunRays.setAttribute("opacity", (cfg.sun === 1 ? (0.45 + f.sunPulse * 0.55) : 0).toFixed(2));
        refs.sunRays.setAttribute("transform", "translate(32,26) scale(" + rs.toFixed(2) + ")");
      }
      return;
    }

    // Rocket theme
    refs.rocketG.setAttribute(
      "transform",
      "translate(" + f.x.toFixed(2) + "," + f.y.toFixed(2) + ")",
    );
    if (refs.flameOuter && refs.flameInner) {
      if (f.flameScale > 0.02) {
        refs.flameOuter.setAttribute("opacity", "1");
        refs.flameOuter.setAttribute("transform", "translate(0,14) scale(" + f.flameScale.toFixed(2) + ")");
        refs.flameInner.setAttribute("opacity", "1");
        refs.flameInner.setAttribute("transform", "translate(0,14) scale(" + (f.flameScale * 0.78).toFixed(2) + ")");
      } else {
        refs.flameOuter.setAttribute("opacity", "0");
        refs.flameInner.setAttribute("opacity", "0");
      }
    }
    if (refs.smokeG) {
      refs.smokeG.setAttribute("opacity", f.smokeOpacity.toFixed(2));
      refs.smokeG.setAttribute(
        "transform",
        "translate(110,110) scale(" + Math.max(0.1, f.smokeScale).toFixed(2) + ")",
      );
    }
    if (refs.trailLine) {
      if (progress > 0.14) {
        refs.trailLine.setAttribute("opacity", "0.55");
        refs.trailLine.setAttribute("y2", f.trailTopY.toFixed(1));
      } else {
        refs.trailLine.setAttribute("opacity", "0");
      }
    }
    if (refs.peakG) {
      refs.peakG.setAttribute("opacity", f.showPeakMarker ? "1" : "0");
      refs.peakG.setAttribute("transform", "translate(148," + (f.y - 4).toFixed(1) + ")");
    }
  }

  function renderLaneSvg(themeId, cfg, score, laneColor, isRunning) {
    const svg = el("svg", { viewBox: "0 0 220 128", class: "ft-lane-svg" });
    const hasScore = typeof score === "number";
    const initProgress = isRunning ? 0 : (hasScore ? 1 : 0);
    const refs = {};

    if (themeId === "ramp") {
      const steep = cfg.slope === 1;
      const smooth = cfg.surface === 1;
      const heavy = cfg.weight === 1;
      const carColor = cfg.color === 1 ? "#e03131" : "#339af0";
      const rampTopY = steep ? 22 : 52;
      // Ruler base
      el("rect", { x: 10, y: 98, width: 200, height: 18, rx: 6, fill: "var(--svg-tile)", stroke: "var(--border)" }, svg);
      for (let t = 0; t <= 10; t += 2) {
        const tx = 66 + (t / 10) * 136;
        el("line", { x1: tx, y1: 98, x2: tx, y2: 104, stroke: "var(--text-muted)", "stroke-width": 1.2 }, svg);
        el("text", { x: tx, y: 113, "text-anchor": "middle", "font-size": 8, "font-weight": 700, fill: "var(--text-muted)" }, svg).textContent = String(t);
      }
      // Ramp triangle
      el("polygon", {
        points: "12,98 12," + rampTopY + " 68,98",
        fill: smooth ? "#a5d8ff" : "#d8c3a5",
        stroke: "var(--border)",
        "stroke-width": 1.5,
      }, svg);
      // Surface bumps on rough
      if (!smooth) {
        for (let b = 0; b < 7; b++) {
          const bx = 74 + b * 20;
          el("circle", { cx: bx, cy: 97, r: 2.3, fill: "#868e96" }, svg);
        }
      } else {
        el("line", { x1: 68, y1: 96, x2: 206, y2: 96, stroke: "#4dabf7", "stroke-width": 3, "stroke-linecap": "round" }, svg);
      }
      // Dust puffs
      refs.dustG = el("g", { opacity: 0 }, svg);
      el("circle", { cx: 0, cy: 0, r: 3.5, fill: smooth ? "#dbe4ff" : "#ced4da" }, refs.dustG);
      el("circle", { cx: -7, cy: -3, r: 2.5, fill: smooth ? "#edf2ff" : "#adb5bd" }, refs.dustG);
      el("circle", { cx: -12, cy: 1, r: 2, fill: "#dee2e6" }, refs.dustG);

      // Car
      refs.carG = el("g", {}, svg);
      el("rect", { x: -12, y: 0, width: 28, height: 11, rx: 4, fill: carColor, stroke: "#fff", "stroke-width": 1.2 }, refs.carG);
      el("rect", { x: -6, y: -6, width: 14, height: 7, rx: 3, fill: carColor, stroke: "#fff", "stroke-width": 1 }, refs.carG);
      if (heavy) {
        el("rect", { x: -4, y: -13, width: 10, height: 7, rx: 2, fill: "#495057", stroke: "#fff", "stroke-width": 1 }, refs.carG);
      }
      refs.wheel1 = el("g", { transform: "translate(-6,12)" }, refs.carG);
      el("circle", { cx: 0, cy: 0, r: 4.4, fill: "#212529" }, refs.wheel1);
      el("line", { x1: -3, y1: 0, x2: 3, y2: 0, stroke: "#ced4da", "stroke-width": 1.1 }, refs.wheel1);
      el("line", { x1: 0, y1: -3, x2: 0, y2: 3, stroke: "#ced4da", "stroke-width": 1.1 }, refs.wheel1);

      refs.wheel2 = el("g", { transform: "translate(10,12)" }, refs.carG);
      el("circle", { cx: 0, cy: 0, r: 4.4, fill: "#212529" }, refs.wheel2);
      el("line", { x1: -3, y1: 0, x2: 3, y2: 0, stroke: "#ced4da", "stroke-width": 1.1 }, refs.wheel2);
      el("line", { x1: 0, y1: -3, x2: 0, y2: 3, stroke: "#ced4da", "stroke-width": 1.1 }, refs.wheel2);

      applyPhysicsFrame("ramp", cfg, hasScore ? score : 0, initProgress, refs);
      return { svg: svg, refs: refs };
    }

    if (themeId === "boat") {
      const bigSail = cfg.sail === 1;
      const strongWind = cfg.wind === 1;
      const sleek = cfg.hull === 1;
      const heartFlag = cfg.flag === 1;
      // Clip waves cleanly inside water zone
      const clipId = "boat-clip-" + laneColor.replace("#", "");
      const defs = el("defs", {}, svg);
      const cp = el("clipPath", { id: clipId }, defs);
      el("rect", { x: 8, y: 6, width: 204, height: 112, rx: 8 }, cp);
      const scene = el("g", { "clip-path": "url(#" + clipId + ")" }, svg);
      // Water
      el("rect", { x: 8, y: 78, width: 204, height: 38, rx: 8, fill: "#339af0", opacity: 0.24 }, scene);
      refs.wavePath = el("path", { fill: "none", stroke: "#339af0", "stroke-width": 2.2 }, scene);
      // Wind lines
      refs.windG = el("g", {}, scene);
      const nWind = strongWind ? 4 : 2;
      for (let w = 0; w < nWind; w++) {
        const wy = 20 + w * 13;
        const x0 = 14 + (w % 2) * 24;
        el("line", { x1: x0, y1: wy, x2: x0 + (strongWind ? 40 : 20), y2: wy, stroke: "#74c0fc", "stroke-width": strongWind ? 3 : 1.6, "stroke-linecap": "round", opacity: 0.85 }, refs.windG);
      }
      // Wake
      refs.wakePath = el("path", { fill: "none", stroke: "#e7f5ff", "stroke-width": 2, "stroke-linecap": "round", opacity: 0 }, scene);
      // Ruler ticks
      for (let t = 0; t <= 10; t += 2) {
        const rx = 24 + (t / 10) * 172;
        el("text", { x: rx, y: 111, "text-anchor": "middle", "font-size": 8, "font-weight": 700, fill: "var(--text-muted)" }, scene).textContent = String(t);
      }
      // Boat
      refs.boatG = el("g", {}, scene);
      const hullPath = sleek ? "M-18,10 L20,10 L13,20 L-13,20 Z" : "M-20,10 L18,10 L17,22 L-19,22 Z";
      el("path", { d: hullPath, fill: laneColor, stroke: "#fff", "stroke-width": 1.4 }, refs.boatG);
      el("line", { x1: 0, y1: 10, x2: 0, y2: bigSail ? -40 : -24, stroke: "#adb5bd", "stroke-width": 2.5 }, refs.boatG);
      refs.sailPath = el("path", { fill: "#fff", stroke: "var(--border)", "stroke-width": 1.4 }, refs.boatG);
      el("text", { x: -1, y: bigSail ? -34 : -18, "text-anchor": "end", "font-size": 10 }, refs.boatG).textContent = heartFlag ? "❤️" : "⭐";

      applyPhysicsFrame("boat", cfg, hasScore ? score : 0, initProgress, refs);
      return { svg: svg, refs: refs };
    }

    if (themeId === "garden") {
      const sunny = cfg.sun === 1;
      const plenty = cfg.water === 1;
      const compost = cfg.soil === 1;
      const dots = cfg.pot === 1;
      // Pulsing sun rays
      refs.sunRays = el("g", { opacity: 0 }, svg);
      for (let r = 0; r < 8; r++) {
        const ang = (r * Math.PI) / 4;
        el("line", {
          x1: (Math.cos(ang) * 12).toFixed(1),
          y1: (Math.sin(ang) * 12).toFixed(1),
          x2: (Math.cos(ang) * 18).toFixed(1),
          y2: (Math.sin(ang) * 18).toFixed(1),
          stroke: "#fcc419",
          "stroke-width": 2,
          "stroke-linecap": "round",
        }, refs.sunRays);
      }
      // Sky badge
      el("text", { x: 20, y: 33, "font-size": 22 }, svg).textContent = sunny ? "☀️" : "☁️";
      el("text", { x: 182, y: 30, "font-size": 16 }, svg).textContent = plenty ? "💦" : "💧";
      // Falling water drops
      refs.dropsG = el("g", { opacity: 0 }, svg);
      const dropXs = plenty ? [96, 106, 114, 124] : [105, 115];
      dropXs.forEach(function (dx, idx) {
        el("ellipse", { cx: dx, cy: 26 + (idx % 2) * 8, rx: 2.3, ry: 4, fill: "#339af0" }, refs.dropsG);
      });
      // Height ruler
      for (let t = 0; t <= 10; t += 2) {
        const ry = 88 - (t / 10) * 68;
        el("line", { x1: 18, y1: ry, x2: 202, y2: ry, stroke: "var(--border)", "stroke-width": 1, "stroke-dasharray": "3 4" }, svg);
        el("text", { x: 12, y: ry + 3, "font-size": 7.5, "font-weight": 700, fill: "var(--text-muted)" }, svg).textContent = String(t);
      }
      // Stem
      refs.stemLine = el("line", { x1: 110, y1: 88, x2: 110, y2: 78, stroke: "#2b8a3e", "stroke-width": 5, "stroke-linecap": "round" }, svg);
      // Leaves
      refs.leaf1 = el("g", { opacity: 0 }, svg);
      el("ellipse", { cx: -10, cy: 0, rx: 10, ry: 5, fill: "#51cf66" }, refs.leaf1);
      refs.leaf2 = el("g", { opacity: 0 }, svg);
      el("ellipse", { cx: 10, cy: 0, rx: 10, ry: 5, fill: "#40c057" }, refs.leaf2);
      // Flower head & petals
      refs.flowerG = el("g", {}, svg);
      refs.petalsG = el("g", { opacity: 0 }, refs.flowerG);
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        el("circle", {
          cx: (Math.cos(ang) * 7.5).toFixed(1),
          cy: (Math.sin(ang) * 7.5).toFixed(1),
          r: 4.5,
          fill: laneColor === "#4c6ef5" ? "#ff922b" : "#f06595",
        }, refs.petalsG);
      }
      el("circle", { cx: 0, cy: 0, r: 5.8, fill: "#fcc419", stroke: "#f08c00", "stroke-width": 1.6 }, refs.flowerG);
      // Pot
      el("polygon", { points: "84,88 136,88 128,118 92,118", fill: laneColor, stroke: "#fff", "stroke-width": 1.4 }, svg);
      el("rect", { x: 86, y: 86, width: 48, height: 8, rx: 3, fill: compost ? "#5c3d2e" : "#e9c46a" }, svg);
      if (dots) {
        el("circle", { cx: 100, cy: 104, r: 3, fill: "#fff", opacity: 0.7 }, svg);
        el("circle", { cx: 118, cy: 106, r: 3, fill: "#fff", opacity: 0.7 }, svg);
      } else {
        el("line", { x1: 90, y1: 104, x2: 130, y2: 104, stroke: "#fff", "stroke-width": 2.5, opacity: 0.65 }, svg);
      }

      applyPhysicsFrame("garden", cfg, hasScore ? score : 0, initProgress, refs);
      return { svg: svg, refs: refs };
    }

    // Rocket theme
    const moreFuel = cfg.fuel === 1;
    const pointy = cfg.nose === 1;
    const bigFins = cfg.fins === 1;
    const gold = cfg.paint === 1;
    const bodyCol = gold ? "#f59f00" : "#845ef7";
    // Altitude ruler
    for (let t = 0; t <= 10; t += 2) {
      const ry = 102 - (t / 10) * 70;
      el("line", { x1: 24, y1: ry, x2: 204, y2: ry, stroke: "var(--border)", "stroke-width": 1, "stroke-dasharray": "3 4" }, svg);
      el("text", { x: 10, y: ry + 3, "font-size": 7.5, "font-weight": 700, fill: "var(--text-muted)" }, svg).textContent = String(t);
    }
    // Trajectory trail
    refs.trailLine = el("line", { x1: 110, y1: 108, x2: 110, y2: 108, stroke: laneColor, "stroke-width": 2, "stroke-dasharray": "3 4", opacity: 0 }, svg);
    // Exhaust smoke puffs at launchpad
    refs.smokeG = el("g", { opacity: 0 }, svg);
    el("circle", { cx: -10, cy: 0, r: 8, fill: "#dee2e6" }, refs.smokeG);
    el("circle", { cx: 10, cy: 0, r: 8, fill: "#dee2e6" }, refs.smokeG);
    el("circle", { cx: 0, cy: -4, r: 9, fill: "#f1f3f5" }, refs.smokeG);
    // Launchpad
    el("rect", { x: 88, y: 112, width: 44, height: 8, rx: 3, fill: "#495057" }, svg);
    // Rocket group
    refs.rocketG = el("g", {}, svg);
    refs.flameOuter = el("polygon", {
      points: moreFuel ? "-7,0 0,20 7,0" : "-5,0 0,14 5,0",
      fill: "#fd7e14",
      opacity: 0,
    }, refs.rocketG);
    refs.flameInner = el("polygon", {
      points: moreFuel ? "-4,0 0,13 4,0" : "-3,0 0,9 3,0",
      fill: "#ffd43b",
      opacity: 0,
    }, refs.rocketG);
    // Fins
    const finPtsL = bigFins ? "-8,4 -22,16 -8,14" : "-8,6 -14,14 -8,13";
    const finPtsR = bigFins ? "8,4 22,16 8,14" : "8,6 14,14 8,13";
    el("polygon", { points: finPtsL, fill: laneColor }, refs.rocketG);
    el("polygon", { points: finPtsR, fill: laneColor }, refs.rocketG);
    // Body
    el("rect", { x: -9, y: -12, width: 18, height: 26, rx: 3, fill: bodyCol, stroke: "#fff", "stroke-width": 1.3 }, refs.rocketG);
    // Nose cone
    if (pointy) {
      el("polygon", { points: "-9,-12 0,-28 9,-12", fill: "#fa5252", stroke: "#fff", "stroke-width": 1.2 }, refs.rocketG);
    } else {
      el("rect", { x: -9, y: -17, width: 18, height: 6, rx: 2, fill: "#fa5252", stroke: "#fff", "stroke-width": 1.2 }, refs.rocketG);
    }
    el("circle", { cx: 0, cy: -2, r: 4, fill: "#a5d8ff", stroke: "#fff", "stroke-width": 1 }, refs.rocketG);
    // Peak marker flag
    refs.peakG = el("g", { opacity: 0 }, svg);
    el("line", { x1: -24, y1: 0, x2: -4, y2: 0, stroke: "var(--ok)", "stroke-width": 1.8, "stroke-dasharray": "3 2" }, refs.peakG);
    el("text", { x: 0, y: 3, "font-size": 8, "font-weight": 900, fill: "var(--ok)" }, refs.peakG).textContent = "PEAK";

    applyPhysicsFrame("rocket", cfg, hasScore ? score : 0, initProgress, refs);
    return { svg: svg, refs: refs };
  }

  function startPhysicsRun(res, onComplete) {
    cancelPhysicsAnim();
    const level = state.level;
    const theme = FE.getTheme(level.theme_id);
    SoundFX.playThemeRun(level.theme_id);

    const reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reducedMotion || typeof requestAnimationFrame !== "function") {
      onComplete();
      return;
    }

    state.running = true;
    state.animScores = null;
    state.pendingRun = { res: res, onComplete: onComplete };
    render();

    const durationMs = (level.theme_id === "rocket" || level.theme_id === "garden") ? 1350 : 1250;
    const startTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();

    function step(nowTs) {
      if (!state.running) return;
      const cur = typeof nowTs === "number" ? nowTs : ((typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now());
      const p = Math.min(1, Math.max(0, (cur - startTs) / durationMs));
      const rA = state.laneRefs.A;
      const rB = state.laneRefs.B;
      if (rA) applyPhysicsFrame(level.theme_id, state.data.configA, res.scoreA, p, rA.refs, rA.scoreEl, theme.metricUnit);
      if (rB) applyPhysicsFrame(level.theme_id, state.data.configB, res.scoreB, p, rB.refs, rB.scoreEl, theme.metricUnit);

      if (p < 1) {
        state.rafId = requestAnimationFrame(step);
      } else {
        state.rafId = null;
        state.running = false;
        state.pendingRun = null;
        onComplete();
      }
    }

    state.rafId = requestAnimationFrame(step);
  }

  function runCurrentTest() {
    if (state.running) return;
    const level = state.level;
    const res = FE.runExperiment(level, state.data.configA, state.data.configB);

    if (level.mode === "mystery") {
      if (res.diffVars.length === 0) {
        state.data.feedback = { type: "warn", text: "Both tests are identical! Flip at least one switch on Test A or Test B first." };
        SoundFX.warn();
        render();
        return;
      }
      startPhysicsRun(res, function () {
        pushHistory();
        state.data.trials.unshift(res);
        if (state.data.trials.length > 12) state.data.trials.length = 12;
        state.data.lastRun = res;
        state.data.runCount = (state.data.runCount || 0) + 1;
        const single = res.diffVars.length === 1;
        const vName = single ? FE.getVarDef(level.theme_id, res.diffVars[0]).label : "";
        if (single) {
          state.data.feedback = res.winner === "tie"
            ? { type: "ok", text: "Clean fair test of " + vName + ": exact TIE! So " + vName + " does NOT change the score." }
            : { type: "ok", text: "Clean fair test of " + vName + ": Test " + res.winner + " won! So " + vName + " IS a secret cause!" };
        } else {
          state.data.feedback = { type: "warn", text: "Wait! " + res.diffVars.length + " switches differed at once — hard to tell which one mattered. Try changing just ONE!" };
        }
        state.animScores = { A: res.scoreA, B: res.scoreB };
        render();
      });
      return;
    }

    // fix_bot & build_fair
    startPhysicsRun(res, function () {
      pushHistory();
      state.data.lastRun = res;
      state.data.runCount = (state.data.runCount || 0) + 1;
      state.animScores = { A: res.scoreA, B: res.scoreB };
      const targetDef = FE.getVarDef(level.theme_id, level.target_var);
      if (res.isFair) {
        const predNote = state.data.prediction
          ? (state.data.prediction === res.winner ? " Your prediction matched!" : " Surprise — great observing!")
          : "";
        state.data.feedback = {
          type: "ok",
          text: "Fair test complete! Only " + targetDef.label + " differed → " + (res.winner === "tie" ? "Exact TIE (it doesn't change the score!)" : "Test " + res.winner + " wins!") + predNote,
        };
      } else if (!res.targetDiffers && res.confounds.length > 0) {
        SoundFX.warn();
        const cNames = res.confounds.map(function (id) { return FE.getVarDef(level.theme_id, id).label; }).join(" & ");
        state.data.feedback = { type: "warn", text: "Not fair yet! Make " + targetDef.label + " DIFFERENT, and make " + cNames + " MATCH." };
      } else if (!res.targetDiffers) {
        SoundFX.warn();
        state.data.feedback = { type: "warn", text: "Nothing differed for " + targetDef.label + "! Flip " + targetDef.label + " on one side to test it." };
      } else {
        SoundFX.warn();
        const cNames = res.confounds.map(function (id) { return FE.getVarDef(level.theme_id, id).label; }).join(" & ");
        state.data.feedback = { type: "warn", text: "Unfair test! " + cNames + " also differed, so we can't blame " + targetDef.label + " yet." };
      }
      render();
    });
  }

  function submitMysteryGuess() {
    const level = state.level;
    if (!level || level.mode !== "mystery") return;
    if (!state.data.trials.length) {
      state.data.feedback = { type: "warn", text: "Run at least 1 experiment first before guessing!" };
      SoundFX.warn();
      render();
      return;
    }
    pushHistory();
    state.data.submitted = true;
    const facts = FE.analyze(level, state.data);
    if (!facts.matchesCauses) {
      SoundFX.warn();
      const needed = level.hidden_causes.length;
      state.data.feedback = {
        type: "warn",
        text: "Not quite! Remember there " + (needed === 1 ? "is 1 secret cause" : "are " + needed + " secret causes") + ". Test each switch alone to be sure!",
      };
    } else {
      state.data.feedback = { type: "ok", text: "Discovery proven by fair experiments!" };
    }
    render();
  }

  // -------------------------------------------------------------------
  // Main Shell Render (follows Logic Lab UX/UI standards)
  // -------------------------------------------------------------------
  function render() {
    const root = document.getElementById("app");
    if (!state.level) {
      startNew("fix_bot", 1);
      return;
    }
    const level = state.level;
    const theme = FE.getTheme(level.theme_id);
    const facts = FE.analyze(level, state.data);
    checkAndCelebrate(facts);

    root.innerHTML = "";

    // 1. Two-row responsive header
    const header = document.createElement("header");
    header.className = "app-header";

    const topbar = document.createElement("div");
    topbar.className = "topbar";

    const topLeft = document.createElement("div");
    topLeft.className = "topbar-left";

    const brand = document.createElement("div");
    brand.className = "brand-mark";
    brand.innerHTML = "<span class='brand-ico'>🔬</span><span class='brand-name'>Fair Test Lab</span><span class='beta-pill'>Beta</span>";
    topLeft.appendChild(brand);

    const progCluster = document.createElement("div");
    progCluster.className = "progress-cluster";

    const starBtn = document.createElement("button");
    starBtn.type = "button";
    starBtn.className = "star-pill" + (state.activePanel === "stars" ? " on" : "");
    starBtn.title = "Fair Test Lab session stars";
    starBtn.innerHTML = "<span class='sp-txt'>⭐ " + totalStars + "</span>";
    starBtn.addEventListener("click", function () {
      state.activePanel = state.activePanel === "stars" ? null : "stars";
      SoundFX.drawer();
      render();
    });
    progCluster.appendChild(starBtn);
    topLeft.appendChild(progCluster);
    topbar.appendChild(topLeft);

    const utils = document.createElement("div");
    utils.className = "util-icons";

    const isDark = getTheme() === "dark";
    const menuAnchor = document.createElement("div");
    menuAnchor.className = "popover-anchor";

    const menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.className = "icon-btn menu-btn" + ((state.activePanel === "menu" || state.activePanel === "parent" || state.activePanel === "log") ? " on" : "");
    menuBtn.setAttribute("aria-label", "Menu & settings");
    menuBtn.textContent = "⚙️";
    menuBtn.addEventListener("click", function () {
      state.activePanel = state.activePanel === "menu" ? null : "menu";
      SoundFX.click();
      render();
    });
    menuAnchor.appendChild(menuBtn);

    if (state.activePanel === "menu") {
      const pop = document.createElement("div");
      pop.className = "header-popover settings-popover drawer-enter";

      const soundItem = document.createElement("button");
      soundItem.type = "button";
      soundItem.className = "pop-item";
      soundItem.innerHTML = "<span class='pop-item-lbl'>" + (SoundFX.enabled ? "🔊" : "🔇") + " Sound Effects</span><span class='pop-toggle" + (SoundFX.enabled ? " on" : "") + "'>" + (SoundFX.enabled ? "On" : "Off") + "</span>";
      soundItem.addEventListener("click", function () {
        SoundFX.setEnabled(!SoundFX.enabled);
        if (SoundFX.enabled) SoundFX.click();
        render();
      });
      pop.appendChild(soundItem);

      const themeItem = document.createElement("button");
      themeItem.type = "button";
      themeItem.className = "pop-item";
      themeItem.innerHTML = "<span class='pop-item-lbl'>" + (isDark ? "🌙 Dark Theme" : "☀️ Light Theme") + "</span><span class='pop-toggle" + (isDark ? " on" : "") + "'>" + (isDark ? "Dark" : "Light") + "</span>";
      themeItem.addEventListener("click", function () {
        applyTheme(isDark ? "light" : "dark");
        SoundFX.click();
        render();
      });
      pop.appendChild(themeItem);

      const div1 = document.createElement("div");
      div1.className = "pop-divider";
      pop.appendChild(div1);

      const parentItem = document.createElement("button");
      parentItem.type = "button";
      parentItem.className = "pop-item";
      parentItem.innerHTML = "<span class='pop-item-lbl'>👨‍👧 Parent Co-Play Guide</span><span class='pop-arrow'>›</span>";
      parentItem.addEventListener("click", function () {
        state.activePanel = "parent";
        SoundFX.drawer();
        render();
      });
      pop.appendChild(parentItem);

      const logItem = document.createElement("button");
      logItem.type = "button";
      logItem.className = "pop-item";
      logItem.innerHTML = "<span class='pop-item-lbl'>📜 Solved Log</span><span class='pop-count'>" + solvedLog.length + "</span>";
      logItem.addEventListener("click", function () {
        state.activePanel = "log";
        SoundFX.drawer();
        render();
      });
      pop.appendChild(logItem);

      const div2 = document.createElement("div");
      div2.className = "pop-divider";
      pop.appendChild(div2);

      const linkMain = document.createElement("a");
      linkMain.className = "pop-item pop-link";
      linkMain.href = "../../index.html";
      linkMain.innerHTML = "<span class='pop-item-lbl'>🦉 Main Logic Lab</span><span class='pop-arrow'>›</span>";
      pop.appendChild(linkMain);

      const div3 = document.createElement("div");
      div3.className = "pop-divider";
      pop.appendChild(div3);

      const resetProg = document.createElement("button");
      resetProg.type = "button";
      resetProg.className = "pop-item pop-danger";
      resetProg.textContent = "Reset Fair Test Lab Progress";
      resetProg.addEventListener("click", function () {
        totalStars = 0;
        solvedLog = [];
        segData = { date: todayISO(), counts: {} };
        saveProgress();
        state.activePanel = null;
        SoundFX.click();
        render();
      });
      pop.appendChild(resetProg);

      menuAnchor.appendChild(pop);
    }

    utils.appendChild(menuAnchor);
    topbar.appendChild(utils);
    header.appendChild(topbar);

    // Row 2: Mode Tabs
    const modTabs = document.createElement("nav");
    modTabs.className = "mod-tabs lab-mod-tabs";
    modTabs.setAttribute("aria-label", "Fair Test Lab modes");
    FE.MODES.forEach(function (m) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mod-tab" + (m.id === state.mode ? " active" : "");
      btn.innerHTML =
        "<span class='mod-ico'>" + m.icon + "</span>" +
        "<span class='mod-lbl-full'>" + m.title + "</span>" +
        "<span class='mod-lbl-short'>" + m.short + "</span>";
      btn.addEventListener("click", function () {
        SoundFX.nav();
        startNew(m.id, state.tier);
      });
      modTabs.appendChild(btn);
    });
    header.appendChild(modTabs);
    root.appendChild(header);

    // Optional drawers
    if (state.activePanel === "stars") {
      const card = document.createElement("div");
      card.className = "log-drawer drawer-enter";
      card.innerHTML = "<div class='log-head'><strong>⭐ Fair Test Lab Beta Progress</strong></div>" +
        "<div class='log-empty'>Total stars earned in this lab: <strong>" + totalStars + "</strong> · Puzzles solved: <strong>" + solvedLog.length + "</strong>. Progress is stored separately from the main Logic Lab.</div>";
      root.appendChild(card);
    } else if (state.activePanel === "log") {
      const card = document.createElement("div");
      card.className = "log-drawer drawer-enter";
      const head = document.createElement("div");
      head.className = "log-head";
      head.innerHTML = "<strong>📜 Solved Log (" + solvedLog.length + ")</strong>";
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "drawer-close-btn";
      closeBtn.textContent = "✕";
      closeBtn.addEventListener("click", function () { state.activePanel = null; render(); });
      head.appendChild(closeBtn);
      card.appendChild(head);
      if (!solvedLog.length) {
        const empty = document.createElement("div");
        empty.className = "log-empty";
        empty.textContent = "No solved Fair Test puzzles yet!";
        card.appendChild(empty);
      } else {
        const list = document.createElement("div");
        list.className = "log-list";
        solvedLog.slice(0, 20).forEach(function (entry) {
          const row = document.createElement("div");
          row.className = "log-item";
          row.innerHTML = "<span class='log-info'><span class='log-title'>" + entry.title + "</span>" +
            "<span class='log-sub'>" + "★".repeat(entry.difficulty || 1) + " · " + entry.mode + "</span></span>" +
            "<span class='log-stars'>+" + (entry.starsEarned || 1) + "⭐</span>";
          list.appendChild(row);
        });
        card.appendChild(list);
      }
      root.appendChild(card);
    } else if (state.activePanel === "parent") {
      const pCard = document.createElement("div");
      pCard.className = "parent-card drawer-enter";
      const pHead = document.createElement("div");
      pHead.className = "parent-head";
      const pH = document.createElement("h3");
      pH.textContent = "👨‍👧 For Parents: " + level.parent_why;
      const pClose = document.createElement("button");
      pClose.type = "button";
      pClose.className = "drawer-close-btn";
      pClose.textContent = "✕";
      pClose.addEventListener("click", function () { state.activePanel = null; render(); });
      pHead.appendChild(pH);
      pHead.appendChild(pClose);
      pCard.appendChild(pHead);
      const ul = document.createElement("ul");
      (level.parent_questions || []).forEach(function (q) {
        const li = document.createElement("li");
        li.textContent = "\"" + q + "\"";
        ul.appendChild(li);
      });
      pCard.appendChild(ul);
      const tip = document.createElement("div");
      tip.className = "parent-tip";
      tip.textContent = "💡 " + level.parent_tip;
      pCard.appendChild(tip);
      root.appendChild(pCard);
    }

    // 2. Prompt Bubble
    const isClumsy = level.bot_role === "clumsy";
    const prompt = document.createElement("div");
    prompt.className = "prompt-card" + (isClumsy ? " clumsy" : "");
    const av = document.createElement("div");
    av.className = "prompt-avatar";
    av.textContent = isClumsy ? "🤪" : "🦉";
    const pBody = document.createElement("div");
    pBody.className = "prompt-body";
    const pTitle = document.createElement("div");
    pTitle.className = "prompt-title";
    pTitle.innerHTML = "<span>" + level.title + "</span><span class='diff-pill'>" + "★".repeat(level.difficulty) + "</span>";
    const pText = document.createElement("p");
    pText.className = "prompt-text";
    pText.textContent = level.prompt_text;
    pBody.appendChild(pTitle);
    pBody.appendChild(pText);

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "icon-btn prompt-speak-btn";
    speakBtn.setAttribute("aria-label", "Read aloud");
    speakBtn.textContent = "🗣️";
    speakBtn.addEventListener("click", function () {
      VoiceBox.speak(level.prompt_text, isClumsy ? "clumsy" : "owl", speakBtn);
    });

    prompt.appendChild(av);
    prompt.appendChild(pBody);
    prompt.appendChild(speakBtn);
    root.appendChild(prompt);

    // 3. Single-row 5-tier Difficulty & Generator Bar
    const genBar = document.createElement("div");
    genBar.className = "gen-bar";
    const mainRow = document.createElement("div");
    mainRow.className = "gen-main-row";

    const tierGrp = document.createElement("div");
    tierGrp.className = "gen-tiers";
    [1, 2, 3, 4, 5].forEach(function (t) {
      const b = document.createElement("button");
      b.type = "button";
      const rew = getNextStarReward(state.mode, t);
      const isWarmed = rew === 1 && (FG.STAR_BASE[t] || 2) > 1;
      b.className = "gen-pill" + (state.tier === t ? " active" : "") + (isWarmed ? " warmed" : " fresh");
      b.innerHTML =
        "<span class='gp-tier-full'>" + "★".repeat(t) + "</span>" +
        "<span class='gp-tier-short'>" + t + "★</span>" +
        "<span class='gp-rew'>+" + rew + "⭐</span>";
      b.title = TIER_NAMES[t];
      b.addEventListener("click", function () {
        SoundFX.nav();
        startNew(state.mode, t);
      });
      tierGrp.appendChild(b);
    });
    mainRow.appendChild(tierGrp);

    const actions = document.createElement("div");
    actions.className = "gen-actions";
    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "gen-btn";
    newBtn.textContent = "🎲 New Puzzle";
    newBtn.addEventListener("click", function () { SoundFX.nav(); startNew(); });
    actions.appendChild(newBtn);

    const fBtn = document.createElement("button");
    fBtn.type = "button";
    fBtn.className = "gen-filter-btn" + (state.filtersOpen ? " open" : "") + (state.themeFilter !== "auto" ? " has-active" : "");
    fBtn.innerHTML = "🎛️<span class='gen-filter-lbl'> Filters</span>";
    fBtn.addEventListener("click", function () {
      state.filtersOpen = !state.filtersOpen;
      SoundFX.click();
      render();
    });
    actions.appendChild(fBtn);
    mainRow.appendChild(actions);
    genBar.appendChild(mainRow);

    const fPanel = document.createElement("div");
    fPanel.className = "gen-filters-panel";
    fPanel.hidden = !state.filtersOpen;
    const fGrp = document.createElement("div");
    fGrp.className = "gen-group";
    [
      { val: "auto", label: "Mix Labs" },
      { val: "ramp", label: "🚗 Ramp" },
      { val: "boat", label: "⛵ Boat" },
      { val: "garden", label: "🌱 Garden" },
      { val: "rocket", label: "🚀 Rocket" },
    ].forEach(function (item) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gen-pill mini" + (state.themeFilter === item.val ? " selected" : "");
      b.textContent = item.label;
      b.addEventListener("click", function () {
        state.themeFilter = item.val;
        SoundFX.click();
        startNew();
      });
      fGrp.appendChild(b);
    });
    fPanel.appendChild(fGrp);
    genBar.appendChild(fPanel);
    root.appendChild(genBar);

    // 4. Main Interactive Board Card
    const bCard = document.createElement("div");
    bCard.className = "board-card" + (facts.solved ? " solved" : "");

    // Goal banner
    const goal = document.createElement("div");
    goal.className = "ft-goal-banner" + (isClumsy ? " clumsy" : "");
    const gTxt = document.createElement("span");
    gTxt.className = "ft-goal-text";
    if (level.mode === "mystery") {
      gTxt.textContent = theme.icon + " Find the " + level.hidden_causes.length + " secret switch" + (level.hidden_causes.length > 1 ? "es" : "") + "!";
    } else if (level.mode === "fix_bot") {
      gTxt.textContent = "🤪 \"" + level.bot_claim + "\"";
    } else {
      const td = FE.getVarDef(level.theme_id, level.target_var);
      gTxt.textContent = theme.icon + " Test: " + td.icon + " " + td.label;
    }
    goal.appendChild(gTxt);

    if (level.mode !== "mystery") {
      const td = FE.getVarDef(level.theme_id, level.target_var);
      const tChip = document.createElement("span");
      tChip.className = "ft-target-chip";
      tChip.textContent = "Only vary: " + td.label;
      goal.appendChild(tChip);
    }
    bCard.appendChild(goal);

    // Side-by-side Test A vs Test B SVG stage
    const lastRun = state.running ? null : state.data.lastRun;
    const scoreA = (!state.running && state.animScores) ? state.animScores.A : null;
    const scoreB = (!state.running && state.animScores) ? state.animScores.B : null;
    const winA = !!(lastRun && lastRun.winner === "A");
    const winB = !!(lastRun && lastRun.winner === "B");
    const isTie = !!(lastRun && lastRun.winner === "tie");

    const stageGrid = document.createElement("div");
    stageGrid.className = "ft-stage-grid";
    state.laneRefs = { A: null, B: null };

    ["A", "B"].forEach(function (side) {
      const lane = document.createElement("div");
      const isWin = side === "A" ? winA : winB;
      lane.className = "ft-lane-card" + (state.running ? " running" : (isWin ? " winner" : (isTie ? " tie" : "")));
      const lHead = document.createElement("div");
      lHead.className = "ft-lane-head";
      const badge = document.createElement("span");
      badge.className = "ft-lane-badge " + side.toLowerCase();
      badge.textContent = "Test " + side;
      lHead.appendChild(badge);
      let sPill = null;
      const sVal = side === "A" ? scoreA : scoreB;
      if (state.running) {
        sPill = document.createElement("span");
        sPill.className = "ft-score-pill live";
        sPill.textContent = "0" + theme.metricUnit;
        lHead.appendChild(sPill);
      } else if (typeof sVal === "number") {
        sPill = document.createElement("span");
        sPill.className = "ft-score-pill";
        sPill.textContent = sVal + theme.metricUnit + (isWin ? " 🏆" : "");
        lHead.appendChild(sPill);
      }
      lane.appendChild(lHead);
      const cfg = side === "A" ? state.data.configA : state.data.configB;
      const built = renderLaneSvg(level.theme_id, cfg, sVal, side === "A" ? "#4c6ef5" : "#e67700", state.running);
      state.laneRefs[side] = { refs: built.refs, scoreEl: sPill };
      lane.appendChild(built.svg);
      stageGrid.appendChild(lane);
    });
    bCard.appendChild(stageGrid);

    // Variable Control Matrix
    const matrix = document.createElement("div");
    matrix.className = "ft-matrix";
    const confoundSet = new Set(facts.confounds || []);
    const showWarnConfound = level.mode !== "mystery" && state.data.lastRun && !state.data.lastRun.isFair;

    level.active_vars.forEach(function (vid) {
      const vDef = FE.getVarDef(level.theme_id, vid);
      const valA = state.data.configA[vid];
      const valB = state.data.configB[vid];
      const differs = valA !== valB;
      const isTarget = level.mode !== "mystery" && vid === level.target_var;
      const isBadConfound = showWarnConfound && confoundSet.has(vid);

      const row = document.createElement("div");
      row.className = "ft-var-row" + (isTarget ? " is-target" : "") + (isBadConfound ? " is-confound" : "");

      const lbl = document.createElement("div");
      lbl.className = "ft-var-label";
      const nm = document.createElement("span");
      nm.className = "ft-var-name";
      nm.textContent = vDef.icon + " " + vDef.label;
      lbl.appendChild(nm);

      if (isTarget) {
        const tg = document.createElement("span");
        tg.className = "ft-var-tag";
        tg.textContent = "Testing this!";
        lbl.appendChild(tg);
      } else if (level.mode === "mystery" && facts.evidence && facts.evidence[vid] && facts.evidence[vid].testedFairly) {
        const tg = document.createElement("span");
        tg.className = "ft-var-tag ok";
        tg.textContent = facts.evidence[vid].madeDifference ? "Changed score ✓" : "Tie (no effect)";
        lbl.appendChild(tg);
      } else if (isBadConfound) {
        const tg = document.createElement("span");
        tg.className = "ft-var-tag warn";
        tg.textContent = "Make match!";
        lbl.appendChild(tg);
      }
      row.appendChild(lbl);

      // Test A toggle button
      const btnA = document.createElement("button");
      btnA.type = "button";
      btnA.className = "ft-val-btn a-side" + (valA === 1 ? " val-high" : "");
      btnA.disabled = state.running;
      btnA.textContent = vDef.emojis[valA] + " " + vDef.values[valA];
      btnA.addEventListener("click", function () {
        cancelPhysicsAnim();
        pushHistory();
        state.data.configA[vid] = 1 - valA;
        if (level.mode !== "mystery") state.data.lastRun = null;
        state.animScores = null;
        SoundFX.click();
        render();
      });
      row.appendChild(btnA);

      // Middle diff badge
      const mid = document.createElement("span");
      if (level.mode === "mystery") {
        mid.className = "ft-mid-status " + (differs ? "diff" : "same");
        mid.textContent = differs ? "≠" : "=";
      } else if (isTarget) {
        mid.className = "ft-mid-status " + (differs ? "same" : "confound");
        mid.textContent = differs ? "≠ OK" : "= Same!";
      } else {
        mid.className = "ft-mid-status " + (differs ? "confound" : "same");
        mid.textContent = differs ? "⚠️ ≠" : "= OK";
      }
      row.appendChild(mid);

      // Test B toggle button
      const btnB = document.createElement("button");
      btnB.type = "button";
      btnB.className = "ft-val-btn b-side" + (valB === 1 ? " val-high" : "");
      btnB.disabled = state.running;
      btnB.textContent = vDef.emojis[valB] + " " + vDef.values[valB];
      btnB.addEventListener("click", function () {
        cancelPhysicsAnim();
        pushHistory();
        state.data.configB[vid] = 1 - valB;
        if (level.mode !== "mystery") state.data.lastRun = null;
        state.animScores = null;
        SoundFX.click();
        render();
      });
      row.appendChild(btnB);

      matrix.appendChild(row);
    });
    bCard.appendChild(matrix);

    // Predict (POE) + Run Test button
    const poeBar = document.createElement("div");
    poeBar.className = "ft-poe-bar";

    if (level.mode === "build_fair" && !facts.solved) {
      const pRow = document.createElement("div");
      pRow.className = "ft-predict-row";
      const pLbl = document.createElement("span");
      pLbl.className = "ft-predict-lbl";
      pLbl.textContent = "Predict:";
      pRow.appendChild(pLbl);
      [
        { id: "A", lbl: "A wins" },
        { id: "tie", lbl: "Tie" },
        { id: "B", lbl: "B wins" },
      ].forEach(function (opt) {
        const pb = document.createElement("button");
        pb.type = "button";
        pb.className = "ft-pred-pill" + (state.data.prediction === opt.id ? " selected" : "");
        pb.textContent = opt.lbl;
        pb.addEventListener("click", function () {
          state.data.prediction = opt.id;
          SoundFX.click();
          render();
        });
        pRow.appendChild(pb);
      });
      poeBar.appendChild(pRow);
    }

    const runBtn = document.createElement("button");
    runBtn.type = "button";
    runBtn.className = "ft-run-btn" + (state.running ? " running" : "");
    runBtn.disabled = state.running;
    runBtn.textContent = state.running
      ? "⏳ Running…"
      : (state.animScores ? "🔬 Run Again!" : "🔬 Run Test!");
    runBtn.addEventListener("click", runCurrentTest);
    poeBar.appendChild(runBtn);
    bCard.appendChild(poeBar);

    if (state.data.feedback) {
      const fb = document.createElement("div");
      fb.className = "ft-feedback " + state.data.feedback.type;
      fb.textContent = state.data.feedback.text;
      bCard.appendChild(fb);
    }

    // Mystery mode cause picker & experiment history
    if (level.mode === "mystery") {
      const mPanel = document.createElement("div");
      mPanel.className = "ft-mystery-panel";

      const cBox = document.createElement("div");
      cBox.className = "ft-cause-box";
      const cTitle = document.createElement("div");
      cTitle.className = "ft-cause-title";
      cTitle.textContent = "Pick the " + level.hidden_causes.length + " secret switch" + (level.hidden_causes.length > 1 ? "es" : "") + " that change the score:";
      cBox.appendChild(cTitle);

      const cRow = document.createElement("div");
      cRow.className = "ft-cause-chips";
      level.active_vars.forEach(function (vid) {
        const vDef = FE.getVarDef(level.theme_id, vid);
        const sel = state.data.selectedCauses.indexOf(vid) >= 0;
        const fairOk = facts.evidence && facts.evidence[vid] && facts.evidence[vid].testedFairly;
        const cb = document.createElement("button");
        cb.type = "button";
        cb.className = "ft-cause-chip" + (sel ? " selected" : "") + (fairOk ? " fair-tested" : "");
        cb.disabled = facts.solved;
        cb.textContent = vDef.icon + " " + vDef.label + (fairOk ? " ✓" : "");
        cb.addEventListener("click", function () {
          if (facts.solved) return;
          pushHistory();
          state.data.submitted = false;
          const idx = state.data.selectedCauses.indexOf(vid);
          if (idx >= 0) state.data.selectedCauses.splice(idx, 1);
          else {
            if (level.hidden_causes.length === 1) state.data.selectedCauses = [vid];
            else if (state.data.selectedCauses.length < level.hidden_causes.length) state.data.selectedCauses.push(vid);
            else {
              state.data.selectedCauses.shift();
              state.data.selectedCauses.push(vid);
            }
          }
          SoundFX.click();
          render();
        });
        cRow.appendChild(cb);
      });
      cBox.appendChild(cRow);

      const subBtn = document.createElement("button");
      subBtn.type = "button";
      subBtn.className = "ft-submit-btn";
      subBtn.disabled = facts.solved || state.data.selectedCauses.length !== level.hidden_causes.length;
      subBtn.textContent = "✅ Submit Discovery!";
      subBtn.addEventListener("click", submitMysteryGuess);
      cBox.appendChild(subBtn);
      mPanel.appendChild(cBox);

      if (state.data.trials.length > 0) {
        const logCard = document.createElement("div");
        logCard.className = "weigh-log";
        const lTitle = document.createElement("div");
        lTitle.className = "weigh-log-title";
        lTitle.textContent = "Experiment History (" + state.data.trials.length + ")";
        logCard.appendChild(lTitle);
        const lTable = document.createElement("div");
        lTable.className = "ft-log-table";
        state.data.trials.slice(0, 6).forEach(function (tr) {
          const item = document.createElement("div");
          item.className = "ft-log-item";
          const dNames = tr.diffVars.map(function (id) { return FE.getVarDef(level.theme_id, id).label; }).join(" + ");
          const left = document.createElement("span");
          left.textContent = "Changed: " + dNames + " → " + (tr.winner === "tie" ? "Tie (" + tr.scoreA + "=" + tr.scoreB + ")" : tr.winner + " wins (" + tr.scoreA + " vs " + tr.scoreB + ")");
          const badge = document.createElement("span");
          badge.className = "ft-log-badge " + (tr.isFairSingle ? "fair" : "confound");
          badge.textContent = tr.isFairSingle ? "Fair" : "Mixed";
          item.appendChild(left);
          item.appendChild(badge);
          lTable.appendChild(item);
        });
        logCard.appendChild(lTable);
        mPanel.appendChild(logCard);
      }

      bCard.appendChild(mPanel);
    }

    // Bottom bar: status chips + Undo / Reset
    const bBar = document.createElement("div");
    bBar.className = "bottom-bar";

    const chips = document.createElement("div");
    chips.className = "chips";
    function addChip(txt, cls) {
      const c = document.createElement("span");
      c.className = "chip" + (cls ? " " + cls : "");
      c.textContent = txt;
      chips.appendChild(c);
    }

    if (level.mode === "mystery") {
      addChip("Trials: " + facts.trialCount, facts.trialCount >= 1 ? "ok" : "");
      addChip("Selected: " + facts.selectedCount + "/" + facts.neededCount, facts.solved ? "ok" : "");
    } else {
      addChip("Fair setup: " + (facts.isFair ? "Yes ✓" : "Not yet"), facts.isFair ? "ok" : "warn");
      if (facts.confounds.length > 0) addChip("Extra changes: " + facts.confounds.length, "over");
    }
    bBar.appendChild(chips);

    const aRow = document.createElement("div");
    aRow.className = "action-row";

    const undoBtn = document.createElement("button");
    undoBtn.type = "button";
    undoBtn.className = "ctrl-btn";
    undoBtn.disabled = state.history.length <= 1;
    undoBtn.textContent = "↩ Undo";
    undoBtn.addEventListener("click", handleUndo);
    aRow.appendChild(undoBtn);

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "ctrl-btn";
    resetBtn.textContent = "🔄 Reset";
    resetBtn.addEventListener("click", handleReset);
    aRow.appendChild(resetBtn);

    bBar.appendChild(aRow);
    bCard.appendChild(bBar);

    if (facts.solved) {
      const banner = document.createElement("div");
      banner.className = "solved-banner";
      const msg = document.createElement("span");
      msg.textContent = "🎉 Awesome scientist! Fair test proven!" + (state.lastEarned > 0 ? " +" + state.lastEarned + "⭐" : "");
      const nxt = document.createElement("button");
      nxt.type = "button";
      nxt.className = "next-btn next-pulse";
      nxt.textContent = "Next Puzzle ▶";
      nxt.addEventListener("click", function () { SoundFX.nav(); startNew(); });
      banner.appendChild(msg);
      banner.appendChild(nxt);
      bCard.appendChild(banner);
    }

    root.appendChild(bCard);
  }

  startNew("fix_bot", 1);
})();
