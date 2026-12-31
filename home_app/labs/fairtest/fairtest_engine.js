/* Fair Test Lab Engine (Ages 6-8)
 * Deterministic physics / causal rules and Control-of-Variables Strategy (CVS) verifier.
 * Exposes window.FairTestEngine.
 */
(function (global) {
  "use strict";

  const MODES = [
    { id: "fix_bot", icon: "🤪", title: "Fix Bot's Test", short: "Fix Bot" },
    { id: "build_fair", icon: "⚖️", title: "Build Fair Test", short: "Fair Test" },
    { id: "mystery", icon: "🕵️", title: "Mystery Cause", short: "Mystery" },
  ];

  const THEMES = {
    ramp: {
      id: "ramp",
      icon: "🚗",
      name: "Ramp Racer",
      metricLabel: "Distance",
      metricUnit: "m",
      baseScore: 2,
      vars: [
        { id: "slope", icon: "⛰️", label: "Slope", values: ["Flat", "Steep"], emojis: ["📐", "⛰️"], weight: 3 },
        { id: "surface", icon: "🧊", label: "Surface", values: ["Rough", "Smooth"], emojis: ["🪨", "🧊"], weight: 2 },
        { id: "weight", icon: "🏋️", label: "Weight", values: ["Light", "Heavy"], emojis: ["🪶", "🏋️"], weight: 2 },
        { id: "color", icon: "🎨", label: "Paint", values: ["Blue", "Red"], emojis: ["🔵", "🔴"], weight: 0 },
      ],
    },
    boat: {
      id: "boat",
      icon: "⛵",
      name: "Sailboat Race",
      metricLabel: "Distance",
      metricUnit: "m",
      baseScore: 2,
      vars: [
        { id: "sail", icon: "⛵", label: "Sail", values: ["Small", "Big"], emojis: ["▫️", "⛵"], weight: 3 },
        { id: "wind", icon: "💨", label: "Wind", values: ["Gentle", "Strong"], emojis: ["🍃", "💨"], weight: 2 },
        { id: "hull", icon: "🚤", label: "Hull", values: ["Wide", "Sleek"], emojis: ["🛟", "🚤"], weight: 2 },
        { id: "flag", icon: "🚩", label: "Flag", values: ["Star", "Heart"], emojis: ["⭐", "❤️"], weight: 0 },
      ],
    },
    garden: {
      id: "garden",
      icon: "🌱",
      name: "Magic Garden",
      metricLabel: "Height",
      metricUnit: "cm",
      baseScore: 2,
      vars: [
        { id: "sun", icon: "☀️", label: "Sun", values: ["Cloudy", "Sunny"], emojis: ["☁️", "☀️"], weight: 3 },
        { id: "water", icon: "💧", label: "Water", values: ["Little", "Plenty"], emojis: ["💧", "🌊"], weight: 2 },
        { id: "soil", icon: "🪴", label: "Soil", values: ["Sand", "Compost"], emojis: ["🏜️", "🪱"], weight: 2 },
        { id: "pot", icon: "🏺", label: "Pot", values: ["Striped", "Dots"], emojis: ["🦓", "⚪"], weight: 0 },
      ],
    },
    rocket: {
      id: "rocket",
      icon: "🚀",
      name: "Mini Rocket",
      metricLabel: "Height",
      metricUnit: "m",
      baseScore: 2,
      vars: [
        { id: "fuel", icon: "⛽", label: "Fuel", values: ["1 Scoop", "2 Scoops"], emojis: ["🥄", "⛽"], weight: 3 },
        { id: "nose", icon: "🔺", label: "Nose", values: ["Flat", "Pointy"], emojis: ["⬛", "🔺"], weight: 2 },
        { id: "fins", icon: "🪽", label: "Fins", values: ["Small", "Big"], emojis: ["▫️", "🪽"], weight: 2 },
        { id: "paint", icon: "🎨", label: "Paint", values: ["Purple", "Gold"], emojis: ["🟣", "🟡"], weight: 0 },
      ],
    },
  };

  function getTheme(themeId) {
    return THEMES[themeId] || THEMES.ramp;
  }

  function getVarDef(themeId, varId) {
    const t = getTheme(themeId);
    return t.vars.find(function (v) { return v.id === varId; }) || t.vars[0];
  }

  function evaluateScore(themeId, config, customCauses) {
    const theme = getTheme(themeId);
    if (Array.isArray(customCauses)) {
      let score = 3;
      customCauses.forEach(function (cid) {
        if (config && config[cid] === 1) score += 3;
      });
      return Math.min(10, Math.max(1, score));
    }

    let score = theme.baseScore || 2;
    theme.vars.forEach(function (v) {
      if (config && config[v.id] === 1) {
        score += v.weight;
      }
    });
    return Math.min(10, Math.max(1, score));
  }

  function checkFairTest(configA, configB, targetVar, activeVars) {
    const diffVars = (activeVars || []).filter(function (v) {
      return configA[v] !== configB[v];
    });
    const targetDiffers = configA[targetVar] !== configB[targetVar];
    const confounds = diffVars.filter(function (v) { return v !== targetVar; });
    return {
      isFair: targetDiffers && confounds.length === 0,
      targetDiffers: targetDiffers,
      confounds: confounds,
      diffVars: diffVars,
    };
  }

  function runExperiment(level, configA, configB) {
    const isMystery = level.mode === "mystery";
    const causes = isMystery ? level.hidden_causes : null;
    const scoreA = evaluateScore(level.theme_id, configA, causes);
    const scoreB = evaluateScore(level.theme_id, configB, causes);
    const winner = scoreA > scoreB ? "A" : (scoreB > scoreA ? "B" : "tie");
    const activeVars = level.active_vars || getTheme(level.theme_id).vars.map(function (v) { return v.id; });
    const diffVars = activeVars.filter(function (v) { return configA[v] !== configB[v]; });

    if (isMystery) {
      return {
        configA: JSON.parse(JSON.stringify(configA)),
        configB: JSON.parse(JSON.stringify(configB)),
        diffVars: diffVars,
        isFairSingle: diffVars.length === 1,
        scoreA: scoreA,
        scoreB: scoreB,
        winner: winner,
      };
    }

    const cvs = checkFairTest(configA, configB, level.target_var, activeVars);
    return {
      isFair: cvs.isFair,
      targetDiffers: cvs.targetDiffers,
      confounds: cvs.confounds,
      diffVars: cvs.diffVars,
      scoreA: scoreA,
      scoreB: scoreB,
      winner: winner,
    };
  }

  function computeEvidenceMap(trials, activeVars) {
    const map = {};
    (activeVars || []).forEach(function (v) {
      map[v] = { testedFairly: false, madeDifference: null };
    });
    (trials || []).forEach(function (tr) {
      if (tr.diffVars && tr.diffVars.length === 1) {
        const v = tr.diffVars[0];
        if (map[v]) {
          map[v].testedFairly = true;
          map[v].madeDifference = tr.winner !== "tie";
        }
      }
    });
    return map;
  }

  function arraysEqualSorted(a, b) {
    const sa = (a || []).slice().sort();
    const sb = (b || []).slice().sort();
    if (sa.length !== sb.length) return false;
    for (let i = 0; i < sa.length; i++) {
      if (sa[i] !== sb[i]) return false;
    }
    return true;
  }

  function analyze(level, data) {
    if (!level) return { solved: false };
    const activeVars = level.active_vars || getTheme(level.theme_id).vars.map(function (v) { return v.id; });
    const configA = (data && data.configA) || {};
    const configB = (data && data.configB) || {};

    if (level.mode === "mystery") {
      const trials = data && Array.isArray(data.trials) ? data.trials : [];
      const selectedCauses = data && Array.isArray(data.selectedCauses) ? data.selectedCauses : [];
      const submitted = !!(data && data.submitted);
      const diffVars = activeVars.filter(function (v) { return configA[v] !== configB[v]; });
      const evidence = computeEvidenceMap(trials, activeVars);
      const matchesCauses = arraysEqualSorted(selectedCauses, level.hidden_causes);
      const solved = trials.length >= 1 && submitted && matchesCauses;
      return {
        solved: solved,
        mode: "mystery",
        diffVars: diffVars,
        isFairSingle: diffVars.length === 1,
        trialCount: trials.length,
        evidence: evidence,
        matchesCauses: matchesCauses,
        selectedCount: selectedCauses.length,
        neededCount: level.hidden_causes.length,
      };
    }

    const cvs = checkFairTest(configA, configB, level.target_var, activeVars);
    const lastRun = data ? data.lastRun : null;
    const solved = !!(lastRun && lastRun.isFair && cvs.isFair);
    return {
      solved: solved,
      mode: level.mode,
      isFair: cvs.isFair,
      targetDiffers: cvs.targetDiffers,
      confounds: cvs.confounds,
      diffVars: cvs.diffVars,
      hasRun: !!lastRun,
      lastRun: lastRun,
      runCount: (data && data.runCount) || 0,
    };
  }

  // -------------------------------------------------------------------
  // Pure Deterministic Physics Kinematics Sampler (progress in [0, 1])
  // -------------------------------------------------------------------
  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  function samplePhysics(themeId, cfg, targetScore, progress) {
    const c = cfg || {};
    const p = clamp01(typeof progress === "number" ? progress : 0);
    const score = typeof targetScore === "number" ? Math.max(0, Math.min(10, targetScore)) : 0;
    const pct = Math.max(0.08, Math.min(1, score / 10));

    if (themeId === "ramp") {
      const steep = c.slope === 1;
      const smooth = c.surface === 1;
      const rampTopY = steep ? 22 : 52;
      const startX = 20;
      const startY = rampTopY - 2;
      const rampEndX = 68;
      const flatY = 82;
      const endX = 66 + pct * 126;
      const slopeDeg = Math.atan2(98 - rampTopY, 68 - 12) * 180 / Math.PI;
      const tRamp = steep ? 0.34 : 0.42;

      let x;
      let y;
      let angleDeg;
      let bounceY = 0;
      let liveScore = 0;
      let flatU = 0;

      if (p <= tRamp) {
        const u = tRamp > 0 ? p / tRamp : 1;
        const s = u * u;
        x = startX + (rampEndX - startX) * s;
        y = startY + (flatY - startY) * s;
        angleDeg = u > 0.85 ? slopeDeg * (1 - (u - 0.85) / 0.15) : slopeDeg;
        liveScore = 0;
      } else {
        flatU = (p - tRamp) / (1 - tRamp);
        const s = 1 - (1 - flatU) * (1 - flatU);
        x = rampEndX + (endX - rampEndX) * s;
        y = flatY;
        angleDeg = 0;
        if (!smooth && p < 1) {
          bounceY = -Math.abs(Math.sin(p * 42)) * 2.2 * (1 - flatU);
        }
        liveScore = score * s;
      }

      const rampArc = Math.hypot(Math.min(x, rampEndX) - startX, Math.min(y, flatY) - startY);
      const flatArc = Math.max(0, x - rampEndX);
      const wheelDeg = (rampArc + flatArc) * 9;
      const dustOpacity = (p > 0.05 && p < 0.96)
        ? (smooth ? 0.35 : 0.85) * Math.sin(p * Math.PI)
        : 0;

      return {
        x: x,
        y: y,
        angleDeg: angleDeg,
        wheelDeg: wheelDeg,
        bounceY: bounceY,
        dustOpacity: dustOpacity,
        liveScore: liveScore,
        moving: p > 0 && p < 1,
      };
    }

    if (themeId === "boat") {
      const bigSail = c.sail === 1;
      const strongWind = c.wind === 1;
      const startX = 32;
      const endX = 26 + pct * 158;

      const boatEase = function (t) {
        const ct = clamp01(t);
        const drag = 1 - Math.pow(1 - ct, 2.4);
        const smoothS = ct * ct * (3 - 2 * ct);
        return drag * 0.65 + smoothS * 0.35;
      };

      const ease = boatEase(p);
      const vel = Math.max(0, (boatEase(p + 0.02) - boatEase(p - 0.02)) / 0.04);
      const x = startX + (endX - startX) * ease;
      const bobY = Math.sin(p * Math.PI * 5) * (strongWind ? 3.2 : 1.8) * (1 - 0.5 * p);
      const tiltDeg = -4 * (1 - p) * (strongWind ? 1.4 : 0.8) + Math.cos(p * Math.PI * 5) * 2.2;
      const sailBulge = (bigSail ? 7 : 4) + (strongWind ? 5 : 2) * (0.35 + 0.65 * Math.min(1, vel));
      const wavePhase = p * 64;
      const windShift = (p * (strongWind ? 180 : 95)) % 140;
      const wakeLen = (p > 0 && p < 1) ? Math.min(28, vel * (strongWind ? 18 : 13)) : 0;

      return {
        x: x,
        y: 66,
        bobY: bobY,
        tiltDeg: p === 0 ? 0 : tiltDeg,
        sailBulge: p === 0 ? (bigSail ? 6 : 3.5) : sailBulge,
        wavePhase: wavePhase,
        windShift: windShift,
        wakeLen: wakeLen,
        liveScore: score * ease,
      };
    }

    if (themeId === "garden") {
      const sunny = c.sun === 1;
      const endH = Math.max(12, pct * 68);
      const dropProgress = p < 0.35 ? p / 0.35 : 1;
      const sunPulse = sunny ? (0.5 + 0.5 * Math.sin(p * Math.PI * 4)) : 0;
      const u = clamp01((p - 0.12) / 0.76);
      const stemFrac = u * u * (3 - 2 * u);
      const stemH = 10 + (endH - 10) * stemFrac;
      const leaf1Scale = clamp01((stemFrac - 0.30) / 0.25);
      const leaf2Scale = clamp01((stemFrac - 0.55) / 0.25);
      const bloomU = clamp01((p - 0.75) / 0.25);
      const bloomScale = bloomU === 0
        ? 0
        : (bloomU < 0.65
          ? (bloomU / 0.65) * 1.12
          : 1.12 - ((bloomU - 0.65) / 0.35) * 0.12);

      return {
        stemH: stemH,
        leaf1Scale: leaf1Scale,
        leaf2Scale: leaf2Scale,
        bloomScale: bloomScale,
        dropProgress: dropProgress,
        sunPulse: sunPulse,
        liveScore: score * stemFrac,
      };
    }

    // Rocket theme (pad ignition shake + C1 burn + gravity coast to apogee)
    const moreFuel = c.fuel === 1;
    const startY = 96;
    const endY = 102 - pct * 70;
    const burnEnd = moreFuel ? 0.62 : 0.48;

    let y = startY;
    let shakeX = 0;
    let flameScale = 0;
    let smokeScale = 0;
    let smokeOpacity = 0;
    let liveScore = 0;

    if (p === 0) {
      y = startY;
      flameScale = 0;
      smokeScale = 0;
      smokeOpacity = 0;
    } else if (p < 0.14) {
      const ig = p / 0.14;
      shakeX = Math.sin(p * 110) * 1.8;
      smokeScale = ig;
      smokeOpacity = 0.72 * ig;
      flameScale = (moreFuel ? 1.15 : 0.85) * (0.45 + 0.55 * ig);
      y = startY;
      liveScore = 0;
    } else {
      const u = clamp01((p - 0.14) / (1 - 0.14));
      const ub = (burnEnd - 0.14) / (1 - 0.14);
      const s = u <= ub
        ? (u * u) / ub
        : 1 - ((1 - u) * (1 - u)) / (1 - ub);
      y = startY + (endY - startY) * s;
      liveScore = score * s;

      if (p <= burnEnd) {
        shakeX = Math.sin(p * 110) * 0.6;
        flameScale = (moreFuel ? 1.2 : 0.88) * (0.88 + 0.18 * Math.sin(p * 95));
      } else {
        shakeX = 0;
        flameScale = 0;
      }

      smokeScale = 1 + (p - 0.14) * 2.2;
      smokeOpacity = Math.max(0, 0.85 * (1 - (p - 0.14) / 0.42));
    }

    return {
      x: 110 + shakeX,
      y: y,
      shakeX: shakeX,
      flameScale: flameScale,
      smokeScale: smokeScale,
      smokeOpacity: smokeOpacity,
      trailTopY: y + 12,
      showPeakMarker: p >= 0.96,
      liveScore: liveScore,
    };
  }

  function createInitialData(level) {
    if (!level) return {};
    return {
      configA: JSON.parse(JSON.stringify(level.initial_a || {})),
      configB: JSON.parse(JSON.stringify(level.initial_b || {})),
      prediction: null,
      lastRun: null,
      runCount: 0,
      trials: [],
      selectedCauses: [],
      submitted: false,
      feedback: null,
    };
  }

  global.FairTestEngine = {
    MODES: MODES,
    THEMES: THEMES,
    getTheme: getTheme,
    getVarDef: getVarDef,
    evaluateScore: evaluateScore,
    checkFairTest: checkFairTest,
    runExperiment: runExperiment,
    computeEvidenceMap: computeEvidenceMap,
    samplePhysics: samplePhysics,
    createInitialData: createInitialData,
    analyze: analyze,
  };
})(typeof window !== "undefined" ? window : globalThis);
