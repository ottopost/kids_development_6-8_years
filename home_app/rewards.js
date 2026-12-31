/* Logic & Reading Lab — Star Calendar, Milestones & Achievements Board
 * Pure Vanilla JS, zero external dependencies, 100% offline.
 * Exposes window.Rewards.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "logic_lab_rewards_v1";
  const ACH_VERSION = 2;

  const MILESTONE_LADDER = [
    { target: 25, bonus: 5 },
    { target: 75, bonus: 10 },
    { target: 150, bonus: 15 },
    { target: 300, bonus: 25 },
    { target: 500, bonus: 40 },
  ];
  const ENDLESS_STEP = 250;
  const ENDLESS_BONUS = 50;

  const LOGIC_MODULES = ["matchsticks", "symmetry", "scales", "sudoku", "robot", "spatial"];
  const TRIAL_MODULES = new Set();

  function isTrialModule(modId) {
    return TRIAL_MODULES.has(modId);
  }

  const MODULE_META = {
    matchsticks: { icon: "🥢", name: "Matchsticks", name_ru: "Спички" },
    symmetry: { icon: "🦋", name: "Mirrors", name_ru: "Зеркала" },
    scales: { icon: "⚖️", name: "Scales", name_ru: "Весы" },
    sudoku: { icon: "🧩", name: "Sudoku", name_ru: "Судоку" },
    robot: { icon: "🤖", name: "Lightbot", name_ru: "Робот" },
    spatial: { icon: "🧱", name: "Spatial", name_ru: "Пространство" },
  };

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function currentMonthKey() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  function shiftMonthKey(monthKey, delta) {
    const parts = String(monthKey || currentMonthKey()).split("-").map(Number);
    const dt = new Date(parts[0] || new Date().getFullYear(), (parts[1] || 1) - 1 + delta, 1);
    return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0");
  }

  function getModuleCount(ctx, modId) {
    if (!ctx || !ctx.moduleCounts) return 0;
    return Number(ctx.moduleCounts[modId]) || 0;
  }

  function countDistinctModules(ctx) {
    if (!ctx || !ctx.moduleCounts) return 0;
    let n = 0;
    for (const k in ctx.moduleCounts) {
      if (ctx.moduleCounts[k] > 0) n++;
    }
    return n;
  }

  function countActiveDays(dailyStars) {
    if (!dailyStars) return 0;
    let n = 0;
    for (const k in dailyStars) {
      const entry = dailyStars[k];
      if (entry && (Number(entry.stars) > 0 || Number(entry.solved) > 0)) n++;
    }
    return n;
  }

  // -------------------------------------------------------------------
  // 14 Rare Mastery Achievements (bilingual EN + RU voice explanations)
  // -------------------------------------------------------------------
  const ACHIEVEMENTS = [
    {
      id: "solve_30",
      icon: "🚀",
      category: "progress",
      title: "Rocket Thinker",
      title_ru: "Ракета мысли",
      desc: "Solve 30 puzzles.",
      desc_ru: "Реши 30 задачек.",
      speak_en: "Achievement unlocked! Rocket Thinker! Thirty puzzles solved. You are building real brain power!",
      speak_ru: "Достижение открыто! Ракета мысли! Целых тридцать решённых задачек. Так держать!",
      progress: function (ctx) { return { cur: Math.min(30, ctx.totalSolved), max: 30 }; },
      check: function (ctx) { return ctx.totalSolved >= 30; },
    },
    {
      id: "solve_150",
      icon: "👑",
      category: "progress",
      title: "Puzzle Legend",
      title_ru: "Легенда загадок",
      desc: "Solve 150 puzzles.",
      desc_ru: "Реши 150 задачек.",
      speak_en: "Achievement unlocked! Puzzle Legend! One hundred and fifty puzzles solved! You earned the golden crown!",
      speak_ru: "Достижение открыто! Легенда загадок! Сто пятьдесят решённых задачек! Золотая корона твоя!",
      progress: function (ctx) { return { cur: Math.min(150, ctx.totalSolved), max: 150 }; },
      check: function (ctx) { return ctx.totalSolved >= 150; },
    },
    {
      id: "star_500",
      icon: "🌌",
      category: "stars",
      title: "Galaxy Legend",
      title_ru: "Легенда галактики",
      desc: "Collect 500 total stars.",
      desc_ru: "Собери 500 звёзд всего.",
      speak_en: "Achievement unlocked! Galaxy Legend! Five hundred shining stars collected. What a constellation!",
      speak_ru: "Достижение открыто! Легенда галактики! Пятьсот ярких звёздочек. Целая галактика!",
      progress: function (ctx) { return { cur: Math.min(500, ctx.totalStars), max: 500 }; },
      check: function (ctx) { return ctx.totalStars >= 500; },
    },
    {
      id: "days_7",
      icon: "📅",
      category: "stars",
      title: "Seven-Day Club",
      title_ru: "Клуб семи дней",
      desc: "Collect stars on 7 different days.",
      desc_ru: "Собирай звёзды в 7 разных дней.",
      speak_en: "Achievement unlocked! Seven-Day Club! You practiced and earned stars on seven different days!",
      speak_ru: "Достижение открыто! Клуб семи дней! Ты возвращался и учился целых семь разных дней!",
      progress: function (ctx) { return { cur: Math.min(7, ctx.activeDays), max: 7 }; },
      check: function (ctx) { return ctx.activeDays >= 7; },
    },
    {
      id: "days_21",
      icon: "🗓️",
      category: "stars",
      title: "Brain Builder",
      title_ru: "Строитель ума",
      desc: "Collect stars on 21 different days.",
      desc_ru: "Собирай звёзды в 21 разный день.",
      speak_en: "Achievement unlocked! Brain Builder! Twenty-one active days! That is a true learning habit!",
      speak_ru: "Достижение открыто! Строитель ума! Двадцать один день практики! Настоящая привычка победителя!",
      progress: function (ctx) { return { cur: Math.min(21, ctx.activeDays), max: 21 }; },
      check: function (ctx) { return ctx.activeDays >= 21; },
    },
    {
      id: "stick_architect",
      icon: "🥢",
      category: "topics",
      title: "Stick Architect",
      title_ru: "Архитектор спичек",
      desc: "Solve 25 Matchsticks puzzles.",
      desc_ru: "Реши 25 задачек со спичками.",
      speak_en: "Achievement unlocked! Stick Architect! Twenty-five matchstick puzzles solved like a master builder!",
      speak_ru: "Достижение открыто! Архитектор спичек! Двадцать пять задачек со спичками — как настоящий мастер!",
      progress: function (ctx) { return { cur: Math.min(25, getModuleCount(ctx, "matchsticks")), max: 25 }; },
      check: function (ctx) { return getModuleCount(ctx, "matchsticks") >= 25; },
    },
    {
      id: "mirror_wizard",
      icon: "🦋",
      category: "topics",
      title: "Mirror Wizard",
      title_ru: "Волшебник зеркал",
      desc: "Solve 25 Mirrors puzzles.",
      desc_ru: "Реши 25 задачек с зеркалами.",
      speak_en: "Achievement unlocked! Mirror Wizard! Twenty-five reflections solved with magical symmetry!",
      speak_ru: "Достижение открыто! Волшебник зеркал! Двадцать пять идеальных отражений!",
      progress: function (ctx) { return { cur: Math.min(25, getModuleCount(ctx, "symmetry")), max: 25 }; },
      check: function (ctx) { return getModuleCount(ctx, "symmetry") >= 25; },
    },
    {
      id: "scale_detective",
      icon: "⚖️",
      category: "topics",
      title: "Balance Detective",
      title_ru: "Детектив весов",
      desc: "Solve 25 Scales puzzles.",
      desc_ru: "Реши 25 задачек с весами.",
      speak_en: "Achievement unlocked! Balance Detective! Twenty-five scale mysteries cracked with sharp logic!",
      speak_ru: "Достижение открыто! Детектив весов! Двадцать пять загадок равновесия раскрыто!",
      progress: function (ctx) { return { cur: Math.min(25, getModuleCount(ctx, "scales")), max: 25 }; },
      check: function (ctx) { return getModuleCount(ctx, "scales") >= 25; },
    },
    {
      id: "robot_coder",
      icon: "⚡",
      category: "topics",
      title: "Code Pilot",
      title_ru: "Пилот робота",
      desc: "Solve 25 Lightbot puzzles.",
      desc_ru: "Реши 25 задачек с роботом.",
      speak_en: "Achievement unlocked! Code Pilot! You guided the robot through twenty-five courses like a true programmer!",
      speak_ru: "Достижение открыто! Пилот робота! Двадцать пять маршрутов пройдено как настоящий программист!",
      progress: function (ctx) { return { cur: Math.min(25, getModuleCount(ctx, "robot")), max: 25 }; },
      check: function (ctx) { return getModuleCount(ctx, "robot") >= 25; },
    },
    {
      id: "spatial_builder",
      icon: "🧱",
      category: "topics",
      title: "Spatial Builder",
      title_ru: "Мастер 3D",
      desc: "Solve 25 Spatial puzzles.",
      desc_ru: "Реши 25 пространственных задачек.",
      speak_en: "Achievement unlocked! Spatial Builder! Twenty-five spatial puzzles solved with amazing three D vision!",
      speak_ru: "Достижение открыто! Мастер 3D! Двадцать пять пространственных задачек позади!",
      progress: function (ctx) { return { cur: Math.min(25, getModuleCount(ctx, "spatial")), max: 25 }; },
      check: function (ctx) { return getModuleCount(ctx, "spatial") >= 25; },
    },
    {
      id: "all_five_logic",
      icon: "🧠",
      category: "topics",
      title: "Logic Master",
      title_ru: "Мастер логики",
      desc: "Solve 10 puzzles in all 6 logic topics.",
      desc_ru: "Реши по 10 задачек во всех 6 темах логики.",
      speak_en: "Achievement unlocked! Logic Master! Ten puzzles solved in matchsticks, mirrors, scales, sudoku, Lightbot, and spatial!",
      speak_ru: "Достижение открыто! Мастер логики! По десять задачек во всех шести темах логики!",
      progress: function (ctx) {
        let sum = 0;
        LOGIC_MODULES.forEach(function (m) { sum += Math.min(10, getModuleCount(ctx, m)); });
        return { cur: sum, max: 60 };
      },
      check: function (ctx) {
        return LOGIC_MODULES.every(function (m) { return getModuleCount(ctx, m) >= 10; });
      },
    },
    {
      id: "tier5_hero",
      icon: "🔥",
      category: "skills",
      title: "Grandmaster Flame",
      title_ru: "Огонь грандмастера",
      desc: "Solve 5 Tier 5 Master puzzles.",
      desc_ru: "Реши 5 задачек пятого уровня сложности.",
      speak_en: "Achievement unlocked! Grandmaster Flame! You conquered five five-star master puzzles!",
      speak_ru: "Достижение открыто! Огонь грандмастера! Пять самых сложных пятизвёздочных задач позади!",
      progress: function (ctx) { return { cur: Math.min(5, ctx.tier5Solved), max: 5 }; },
      check: function (ctx) { return ctx.tier5Solved >= 5; },
    },
    {
      id: "clean_sweep",
      icon: "🎯",
      category: "skills",
      title: "Steady Hands",
      title_ru: "Точная рука",
      desc: "Solve 10 puzzles in a row without Reset.",
      desc_ru: "Реши 10 задачек подряд без кнопки сброса.",
      speak_en: "Achievement unlocked! Steady Hands! Ten puzzles solved in a row without resetting once!",
      speak_ru: "Достижение открыто! Точная рука! Десять задачек подряд без единого сброса!",
      progress: function (ctx) { return { cur: Math.min(10, ctx.bestNoResetStreak), max: 10 }; },
      check: function (ctx) { return ctx.bestNoResetStreak >= 10; },
    },
    {
      id: "bot_fixer",
      icon: "🤖",
      category: "skills",
      title: "Master Debugger",
      title_ru: "Мастер отладки",
      desc: "Fix 15 Clumsy Bot mistakes.",
      desc_ru: "Исправь 15 ошибок неуклюжего робота.",
      speak_en: "Achievement unlocked! Master Debugger! You fixed fifteen of Clumsy Bot's silly mistakes!",
      speak_ru: "Достижение открыто! Мастер отладки! Пятнадцать ошибок неуклюжего робота исправлено!",
      progress: function (ctx) { return { cur: Math.min(15, ctx.clumsyFixes), max: 15 }; },
      check: function (ctx) { return ctx.clumsyFixes >= 15; },
    },
    {
      id: "sudoku_9x9",
      icon: "🧩",
      category: "skills",
      title: "Grid Champion",
      title_ru: "Чемпион сетки",
      desc: "Solve 3 giant 9×9 Sudokus.",
      desc_ru: "Реши 3 больших судоку девять на девять.",
      speak_en: "Achievement unlocked! Grid Champion! You solved three giant nine by nine sudokus with pure logic!",
      speak_ru: "Достижение открыто! Чемпион сетки! Целых три больших судоку девять на девять!",
      progress: function (ctx) { return { cur: Math.min(3, ctx.sudoku9x9Count), max: 3 }; },
      check: function (ctx) { return ctx.sudoku9x9Count >= 3; },
    },
  ];

  // -------------------------------------------------------------------
  // Milestones ladder (no fixed daily goal; escalating endless bonus)
  // -------------------------------------------------------------------
  function getMilestoneBonus(target) {
    for (let i = 0; i < MILESTONE_LADDER.length; i++) {
      if (MILESTONE_LADDER[i].target === target) return MILESTONE_LADDER[i].bonus;
    }
    if (target > 500 && (target - 500) % ENDLESS_STEP === 0) return ENDLESS_BONUS;
    return 10;
  }

  function listTargetsUpTo(maxStars) {
    const out = [];
    for (let i = 0; i < MILESTONE_LADDER.length; i++) {
      out.push(MILESTONE_LADDER[i]);
    }
    let cur = 500 + ENDLESS_STEP;
    let guard = 0;
    while (cur <= maxStars + ENDLESS_STEP && guard < 100) {
      out.push({ target: cur, bonus: ENDLESS_BONUS });
      cur += ENDLESS_STEP;
      guard++;
    }
    return out;
  }

  function getNextMilestone(totalStars, claimedMilestones) {
    const stars = Math.max(0, Number(totalStars) || 0);
    const claimed = new Set(Array.isArray(claimedMilestones) ? claimedMilestones.map(Number) : []);
    const ladder = listTargetsUpTo(stars);
    let prev = 0;
    for (let i = 0; i < ladder.length; i++) {
      const m = ladder[i];
      if (!claimed.has(m.target) || stars < m.target) {
        if (stars < m.target) {
          const span = Math.max(1, m.target - prev);
          const prog = Math.max(0, stars - prev);
          return {
            prev: prev,
            target: m.target,
            bonus: m.bonus,
            progress: prog,
            span: span,
            needed: Math.max(0, m.target - stars),
            pct: Math.min(100, Math.round((prog / span) * 100)),
          };
        }
      }
      prev = m.target;
    }
    const last = ladder[ladder.length - 1];
    const nextT = last.target + ENDLESS_STEP;
    const span = nextT - last.target;
    return {
      prev: last.target,
      target: nextT,
      bonus: ENDLESS_BONUS,
      progress: 0,
      span: span,
      needed: Math.max(0, nextT - stars),
      pct: 0,
    };
  }

  function ensureDailyBucket(rewards, dateKey) {
    if (!rewards.dailyStars || typeof rewards.dailyStars !== "object") {
      rewards.dailyStars = {};
    }
    if (!rewards.dailyStars[dateKey]) {
      rewards.dailyStars[dateKey] = { stars: 0, solved: 0, modules: {} };
    }
    if (!rewards.dailyStars[dateKey].modules || typeof rewards.dailyStars[dateKey].modules !== "object") {
      rewards.dailyStars[dateKey].modules = {};
    }
    return rewards.dailyStars[dateKey];
  }

  function recordDailySolve(rewards, dateKey, stars, moduleId) {
    const dk = dateKey || todayISO();
    const bucket = ensureDailyBucket(rewards, dk);
    bucket.stars = (Number(bucket.stars) || 0) + Math.max(0, Number(stars) || 0);
    bucket.solved = (Number(bucket.solved) || 0) + 1;
    if (moduleId) {
      bucket.modules[moduleId] = (Number(bucket.modules[moduleId]) || 0) + 1;
    }
    return bucket;
  }

  function claimMilestones(rewards, dateKey) {
    if (!Array.isArray(rewards.claimedMilestones)) rewards.claimedMilestones = [];
    const dk = dateKey || todayISO();
    const claimedEvents = [];
    let guard = 0;

    while (guard < 40) {
      guard++;
      const total = Math.max(0, Number(rewards.totalStars) || 0);
      const claimedSet = new Set(rewards.claimedMilestones.map(Number));
      const ladder = listTargetsUpTo(total);
      let nextUnclaimed = null;
      for (let i = 0; i < ladder.length; i++) {
        if (!claimedSet.has(ladder[i].target) && total >= ladder[i].target) {
          nextUnclaimed = ladder[i];
          break;
        }
      }
      if (!nextUnclaimed) break;
      rewards.claimedMilestones.push(nextUnclaimed.target);
      rewards.totalStars = total + nextUnclaimed.bonus;
      const bucket = ensureDailyBucket(rewards, dk);
      bucket.stars = (Number(bucket.stars) || 0) + nextUnclaimed.bonus;
      claimedEvents.push({
        type: "milestone",
        id: "ms_" + nextUnclaimed.target,
        icon: "🌠",
        target: nextUnclaimed.target,
        bonus: nextUnclaimed.bonus,
        title: nextUnclaimed.target + " Stars Milestone!",
        title_ru: "Рубеж " + nextUnclaimed.target + " звёзд!",
        desc: "Amazing! You earned +" + nextUnclaimed.bonus + " bonus stars!",
        desc_ru: "Супер! Тебе начислено +" + nextUnclaimed.bonus + " бонусных звёзд!",
        speak_en: "Milestone reached! " + nextUnclaimed.target + " stars! You earned a bonus of " + nextUnclaimed.bonus + " extra stars!",
        speak_ru: "Новый рубеж! " + nextUnclaimed.target + " звёзд! Ты получаешь бонус: плюс " + nextUnclaimed.bonus + " звёздочек!",
      });
    }
    return claimedEvents;
  }

  function backfillDailyFromLog(rewards, solvedLog) {
    if (!Array.isArray(solvedLog) || !solvedLog.length) return rewards;
    const hasDaily = rewards.dailyStars && Object.keys(rewards.dailyStars).length > 0;
    if (hasDaily) return rewards;
    rewards.dailyStars = {};
    solvedLog.forEach(function (entry) {
      if (!entry || isTrialModule(entry.module)) return;
      const dk = entry.sessionDate || (entry.solvedAt ? String(entry.solvedAt).slice(0, 10) : todayISO());
      recordDailySolve(rewards, dk, Number(entry.starsEarned) || 1, entry.module);
    });
    return rewards;
  }

  function defaultRewards(legacyTotalStars) {
    const startStars = Math.max(0, Number(legacyTotalStars) || 0);
    return {
      achVersion: ACH_VERSION,
      totalStars: startStars,
      dailyStars: {},
      claimedMilestones: [],
      unlockedAchievements: {},
      unseenAchCount: 0,
      segmentCounts: {},
      segmentDate: todayISO(),
      noResetStreak: 0,
      bestNoResetStreak: 0,
      clumsyFixes: 0,
      solvedSudoku9x9: false,
      sudoku9x9Count: 0,
      tier5Solved: 0,
      maxTier: 0,
      moduleCounts: {},
      totalSolved: 0,
    };
  }

  function seedStatsFromLog(rewards, solvedLog) {
    if (!Array.isArray(solvedLog) || !solvedLog.length) return rewards;
    const needTotal = (Number(rewards.totalSolved) || 0) === 0;
    const needNewCounters = (Number(rewards.tier5Solved) || 0) === 0 && (Number(rewards.sudoku9x9Count) || 0) === 0;
    if (!needTotal && !needNewCounters) return rewards;
    let maxTier = Number(rewards.maxTier) || 0;
    const modCounts = needTotal ? Object.assign({}, rewards.moduleCounts || {}) : (rewards.moduleCounts || {});
    let solved9 = !!rewards.solvedSudoku9x9;
    let sudoku9Count = Number(rewards.sudoku9x9Count) || 0;
    let tier5Count = Number(rewards.tier5Solved) || 0;
    let counted = 0;
    solvedLog.forEach(function (entry) {
      if (!entry || isTrialModule(entry.module)) return;
      counted++;
      const t = Number(entry.difficulty) || 1;
      if (t > maxTier) maxTier = t;
      if (needNewCounters && t >= 5) tier5Count++;
      if (needTotal && entry.module) modCounts[entry.module] = (Number(modCounts[entry.module]) || 0) + 1;
      if (entry.module === "sudoku" && entry.level && Number(entry.level.size) === 9) {
        solved9 = true;
        if (needNewCounters) sudoku9Count++;
      }
    });
    if (needTotal) {
      rewards.totalSolved = counted;
      rewards.moduleCounts = modCounts;
    }
    rewards.maxTier = maxTier;
    rewards.solvedSudoku9x9 = solved9;
    rewards.tier5Solved = Math.max(Number(rewards.tier5Solved) || 0, tier5Count);
    rewards.sudoku9x9Count = Math.max(Number(rewards.sudoku9x9Count) || 0, sudoku9Count);
    return rewards;
  }

  function loadRewards(opts) {
    const o = opts || {};
    const today = todayISO();
    let r = null;
    try {
      const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (raw) r = JSON.parse(raw);
    } catch (_) {
      r = null;
    }

    if (!r || typeof r !== "object") {
      r = defaultRewards(o.legacyTotalStars);
      if (o.legacySegmentCounts && typeof o.legacySegmentCounts === "object") {
        r.segmentCounts = Object.assign({}, o.legacySegmentCounts);
      }
      backfillDailyFromLog(r, o.solvedLog);
      seedStatsFromLog(r, o.solvedLog);
      // Pre-mark already-passed milestones silently on initial migration so returning players aren't spammed
      if (r.totalStars > 0) {
        const ladder = listTargetsUpTo(r.totalStars);
        ladder.forEach(function (m) {
          if (r.totalStars >= m.target) r.claimedMilestones.push(m.target);
        });
      }
      saveRewards(r);
      return r;
    }

    const base = defaultRewards(0);
    const prevAchVersion = Number(r.achVersion) || 0;
    r = Object.assign(base, r);
    if (!r.dailyStars || typeof r.dailyStars !== "object") r.dailyStars = {};
    if (!Array.isArray(r.claimedMilestones)) r.claimedMilestones = [];
    if (!r.unlockedAchievements || typeof r.unlockedAchievements !== "object") r.unlockedAchievements = {};
    if (!r.segmentCounts || typeof r.segmentCounts !== "object") r.segmentCounts = {};
    if (!r.moduleCounts || typeof r.moduleCounts !== "object") r.moduleCounts = {};

    // Clean one-time achievement reset when migrating to v2 hard mastery medals
    // (preserves totalStars, dailyStars calendar, claimedMilestones, and stats)
    if (prevAchVersion < ACH_VERSION) {
      r.achVersion = ACH_VERSION;
      r.unlockedAchievements = {};
      r.unseenAchCount = 0;
      saveRewards(r);
    }

    // Daily freshness reset for diminishing returns (does NOT wipe stars, calendar, or achievements)
    if (r.segmentDate !== today) {
      r.segmentDate = today;
      r.segmentCounts = {};
    }

    if (o.legacyTotalStars && Number(o.legacyTotalStars) > (Number(r.totalStars) || 0)) {
      r.totalStars = Number(o.legacyTotalStars);
    }
    backfillDailyFromLog(r, o.solvedLog);
    seedStatsFromLog(r, o.solvedLog);
    return r;
  }

  function saveRewards(rewards) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(rewards));
      }
    } catch (_) {}
  }

  function buildCheckContext(rewards) {
    const s9Count = Number(rewards.sudoku9x9Count) || (rewards.solvedSudoku9x9 ? 1 : 0);
    return {
      totalStars: Number(rewards.totalStars) || 0,
      totalSolved: Number(rewards.totalSolved) || 0,
      maxTier: Number(rewards.maxTier) || 0,
      tier5Solved: Number(rewards.tier5Solved) || 0,
      moduleCounts: rewards.moduleCounts || {},
      solvedSudoku9x9: !!rewards.solvedSudoku9x9 || s9Count > 0,
      sudoku9x9Count: s9Count,
      bestNoResetStreak: Number(rewards.bestNoResetStreak) || 0,
      clumsyFixes: Number(rewards.clumsyFixes) || 0,
      activeDays: countActiveDays(rewards.dailyStars),
    };
  }

  function evaluateAchievements(rewards) {
    const ctx = buildCheckContext(rewards);
    const unlockedNow = [];
    if (!rewards.unlockedAchievements) rewards.unlockedAchievements = {};
    ACHIEVEMENTS.forEach(function (ach) {
      if (rewards.unlockedAchievements[ach.id]) return;
      let ok = false;
      try {
        ok = !!ach.check(ctx);
      } catch (_) {
        ok = false;
      }
      if (ok) {
        rewards.unlockedAchievements[ach.id] = { at: new Date().toISOString() };
        rewards.unseenAchCount = (Number(rewards.unseenAchCount) || 0) + 1;
        unlockedNow.push({
          type: "achievement",
          id: ach.id,
          icon: ach.icon,
          category: ach.category,
          title: ach.title,
          title_ru: ach.title_ru,
          desc: ach.desc,
          desc_ru: ach.desc_ru,
          speak_en: ach.speak_en,
          speak_ru: ach.speak_ru,
        });
      }
    });
    return unlockedNow;
  }

  function recordSolveAndEvaluate(rewards, level, earnedStars, dateKey) {
    const modId = (level && level.module) || "matchsticks";
    if (isTrialModule(modId) || (level && isTrialModule(level.family))) {
      return [];
    }
    const dk = dateKey || todayISO();
    const stars = Math.max(0, Number(earnedStars) || 0);
    const tier = Number(level && level.difficulty) || 1;

    rewards.totalStars = (Number(rewards.totalStars) || 0) + stars;
    rewards.totalSolved = (Number(rewards.totalSolved) || 0) + 1;
    if (tier > (Number(rewards.maxTier) || 0)) rewards.maxTier = tier;
    if (tier >= 5) rewards.tier5Solved = (Number(rewards.tier5Solved) || 0) + 1;
    rewards.moduleCounts[modId] = (Number(rewards.moduleCounts[modId]) || 0) + 1;
    if (modId === "sudoku" && Number(level && level.size) === 9) {
      rewards.sudoku9x9Count = (Number(rewards.sudoku9x9Count) || 0) + 1;
      rewards.solvedSudoku9x9 = true;
    }
    if (level && level.bot_role === "clumsy") {
      rewards.clumsyFixes = (Number(rewards.clumsyFixes) || 0) + 1;
    }
    rewards.noResetStreak = (Number(rewards.noResetStreak) || 0) + 1;
    if (rewards.noResetStreak > (Number(rewards.bestNoResetStreak) || 0)) {
      rewards.bestNoResetStreak = rewards.noResetStreak;
    }

    recordDailySolve(rewards, dk, stars, modId);
    const msEvents = claimMilestones(rewards, dk);
    const achEvents = evaluateAchievements(rewards);
    return msEvents.concat(achEvents);
  }

  // -------------------------------------------------------------------
  // UI 1: Calendar Month Grid
  // -------------------------------------------------------------------
  function formatMonthLabel(monthKey) {
    const parts = String(monthKey || currentMonthKey()).split("-").map(Number);
    const y = parts[0] || new Date().getFullYear();
    const m = Math.max(1, Math.min(12, parts[1] || 1));
    return MONTH_NAMES[m - 1] + " " + y;
  }

  function renderCalendar(dailyStars, calState, onChange) {
    const wrap = document.createElement("div");
    wrap.className = "cal-wrap";

    const monthKey = (calState && calState.monthKey) || currentMonthKey();
    const selectedDate = (calState && calState.selectedDate) || todayISO();
    const today = todayISO();

    const parts = monthKey.split("-").map(Number);
    const year = parts[0];
    const monthIdx = (parts[1] || 1) - 1;
    const firstDay = new Date(year, monthIdx, 1);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const head = document.createElement("div");
    head.className = "cal-head";

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "cal-nav-btn";
    prevBtn.textContent = "◀";
    prevBtn.title = "Previous month";
    prevBtn.addEventListener("click", function () {
      if (onChange) onChange({ monthKey: shiftMonthKey(monthKey, -1) });
    });

    const mLabel = document.createElement("div");
    mLabel.className = "cal-month-title";
    let monthTotalStars = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const key = year + "-" + String(monthIdx + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
      const b = dailyStars && dailyStars[key];
      if (b) monthTotalStars += Number(b.stars) || 0;
    }
    mLabel.innerHTML = "<span>" + formatMonthLabel(monthKey) + "</span>" +
      "<span class='cal-month-sum'>⭐ " + monthTotalStars + "</span>";

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "cal-nav-btn";
    nextBtn.textContent = "▶";
    nextBtn.title = "Next month";
    nextBtn.addEventListener("click", function () {
      if (onChange) onChange({ monthKey: shiftMonthKey(monthKey, 1) });
    });

    head.appendChild(prevBtn);
    head.appendChild(mLabel);
    head.appendChild(nextBtn);
    wrap.appendChild(head);

    const grid = document.createElement("div");
    grid.className = "cal-grid";
    WEEKDAYS.forEach(function (wd) {
      const h = document.createElement("div");
      h.className = "cal-wd";
      h.textContent = wd;
      grid.appendChild(h);
    });

    for (let i = 0; i < startOffset; i++) {
      const pad = document.createElement("div");
      pad.className = "cal-empty";
      grid.appendChild(pad);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dk = year + "-" + String(monthIdx + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
      const bucket = dailyStars && dailyStars[dk];
      const dayStars = bucket ? (Number(bucket.stars) || 0) : 0;
      const heat = dayStars <= 0 ? 0 : (dayStars < 6 ? 1 : (dayStars < 15 ? 2 : 3));

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cal-cell cal-heat-" + heat +
        (dk === today ? " cal-today" : "") +
        (dk === selectedDate ? " cal-selected" : "");
      cell.innerHTML = "<span class='cal-day-num'>" + d + "</span>" +
        (dayStars > 0 ? "<span class='cal-day-star'>★" + dayStars + "</span>" : "<span class='cal-day-star blank'>·</span>");
      cell.addEventListener("click", function () {
        if (onChange) onChange({ selectedDate: dk });
      });
      grid.appendChild(cell);
    }
    wrap.appendChild(grid);

    // Selected day detail strip
    const detail = document.createElement("div");
    detail.className = "cal-detail";
    const selBucket = dailyStars && dailyStars[selectedDate];
    if (selBucket && (Number(selBucket.stars) > 0 || Number(selBucket.solved) > 0)) {
      const modsHtml = Object.keys(selBucket.modules || {}).map(function (mId) {
        const meta = MODULE_META[mId] || { icon: "🎲", name: mId };
        return "<span class='cal-mod-pill'>" + meta.icon + " " + selBucket.modules[mId] + "</span>";
      }).join("");
      detail.innerHTML =
        "<div class='cal-detail-top'><strong>" + (selectedDate === today ? "Today" : selectedDate) + "</strong>" +
        "<span>⭐ " + (Number(selBucket.stars) || 0) + " stars · ✓ " + (Number(selBucket.solved) || 0) + " solved</span></div>" +
        (modsHtml ? "<div class='cal-mod-row'>" + modsHtml + "</div>" : "");
    } else {
      detail.innerHTML = "<div class='cal-detail-top'><strong>" + (selectedDate === today ? "Today" : selectedDate) + "</strong><span>No stars yet on this day</span></div>";
    }
    wrap.appendChild(detail);
    return wrap;
  }

  // -------------------------------------------------------------------
  // UI 2: Combined Stars, Milestones & Calendar Drawer
  // -------------------------------------------------------------------
  function renderStarsCalendarDrawer(rewards, opts) {
    const o = opts || {};
    const card = document.createElement("div");
    card.className = "stars-drawer" + (o.animate ? " drawer-enter" : "");

    const total = Math.max(0, Number(rewards.totalStars) || 0);
    const ms = getNextMilestone(total, rewards.claimedMilestones);
    const todayBucket = rewards.dailyStars && rewards.dailyStars[todayISO()];
    const todayStars = todayBucket ? (Number(todayBucket.stars) || 0) : 0;

    const head = document.createElement("div");
    head.className = "sd-head";
    head.innerHTML = "<strong>⭐ Total Stars: " + total + "</strong>" +
      "<span class='sd-life'>Today: +" + todayStars + " ★</span>";
    card.appendChild(head);

    // Nearest Milestone block
    const msCard = document.createElement("div");
    msCard.className = "ms-card";
    const msTop = document.createElement("div");
    msTop.className = "ms-top";
    msTop.innerHTML = "<span class='ms-title'>🎯 Next Milestone: <strong>" + ms.target + " ★</strong></span>" +
      "<span class='ms-bonus'>+" + ms.bonus + " ★ bonus</span>";
    msCard.appendChild(msTop);

    const track = document.createElement("div");
    track.className = "sd-track";
    const fill = document.createElement("div");
    fill.className = "sd-fill ms-fill";
    fill.style.width = ms.pct + "%";
    track.appendChild(fill);
    msCard.appendChild(track);

    const msSub = document.createElement("div");
    msSub.className = "ms-sub";
    msSub.textContent = ms.needed + " more star" + (ms.needed === 1 ? "" : "s") + " to unlock your +" + ms.bonus + "★ milestone bonus!";
    msCard.appendChild(msSub);

    if (rewards.claimedMilestones && rewards.claimedMilestones.length) {
      const badgeRow = document.createElement("div");
      badgeRow.className = "ms-badges";
      rewards.claimedMilestones.slice(-6).forEach(function (t) {
        const b = document.createElement("span");
        b.className = "ms-badge";
        b.textContent = "✓ " + t + "★";
        badgeRow.appendChild(b);
      });
      msCard.appendChild(badgeRow);
    }
    card.appendChild(msCard);

    // Daily Star Calendar
    card.appendChild(renderCalendar(rewards.dailyStars, o.calState, o.onCalChange));

    // Footer controls
    const ctrlRow = document.createElement("div");
    ctrlRow.className = "sd-controls";
    const note = document.createElement("span");
    note.className = "sd-note";
    note.textContent = "Fresh topics earn bonus stars! Stars & calendar are saved forever.";
    ctrlRow.appendChild(note);

    const resetFreshBtn = document.createElement("button");
    resetFreshBtn.type = "button";
    resetFreshBtn.className = "ctrl-btn";
    resetFreshBtn.textContent = "🔄 Reset Today's Freshness";
    resetFreshBtn.title = "Resets diminishing-return counters so every tier gives full bonus stars again";
    resetFreshBtn.addEventListener("click", function () {
      if (o.onResetFreshness) o.onResetFreshness();
    });
    ctrlRow.appendChild(resetFreshBtn);
    card.appendChild(ctrlRow);

    return card;
  }

  // -------------------------------------------------------------------
  // UI 3: Achievements Board Drawer
  // -------------------------------------------------------------------
  function renderAchievementsBoard(rewards, opts) {
    const o = opts || {};
    const lang = o.lang || "en";
    const isRu = lang === "ru";
    const filter = o.filter || "all";

    const card = document.createElement("div");
    card.className = "ach-board" + (o.animate ? " drawer-enter" : "");

    const unlockedMap = rewards.unlockedAchievements || {};
    const unlockedCount = ACHIEVEMENTS.filter(function (a) { return !!unlockedMap[a.id]; }).length;

    const head = document.createElement("div");
    head.className = "ach-head";
    const hTitle = document.createElement("strong");
    hTitle.textContent = (isRu ? "🏆 Доска достижений: " : "🏆 Achievements Board: ") + unlockedCount + " / " + ACHIEVEMENTS.length;
    head.appendChild(hTitle);

    const fGrp = document.createElement("div");
    fGrp.className = "gen-group";
    [
      { val: "all", label: isRu ? "Все" : "All" },
      { val: "progress", label: isRu ? "Шаги" : "Steps" },
      { val: "stars", label: isRu ? "Звёзды" : "Stars" },
      { val: "topics", label: isRu ? "Темы" : "Topics" },
      { val: "skills", label: isRu ? "Навыки" : "Skills" },
    ].forEach(function (item) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gen-pill mini" + (filter === item.val ? " selected" : "");
      b.textContent = item.label;
      b.addEventListener("click", function () {
        if (o.onFilterChange) o.onFilterChange(item.val);
      });
      fGrp.appendChild(b);
    });
    head.appendChild(fGrp);
    card.appendChild(head);

    const sub = document.createElement("div");
    sub.className = "ach-sub";
    sub.textContent = isRu
      ? "Нажми на открытую медаль, чтобы послушать, за что она получена!"
      : "Tap any unlocked medal to hear why you earned it!";
    card.appendChild(sub);

    const grid = document.createElement("div");
    grid.className = "ach-grid";
    const ctx = buildCheckContext(rewards);
    const shown = ACHIEVEMENTS.filter(function (a) { return filter === "all" || a.category === filter; });
    shown.forEach(function (ach) {
      const isOpen = !!unlockedMap[ach.id];
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "ach-card" + (isOpen ? " unlocked" : " locked");
      const titleTxt = isRu ? ach.title_ru : ach.title;
      const descTxt = isRu ? ach.desc_ru : ach.desc;
      let progHtml = "";
      if (!isOpen && typeof ach.progress === "function") {
        const p = ach.progress(ctx) || { cur: 0, max: 1 };
        const pct = p.max > 0 ? Math.min(100, Math.round((Math.min(p.cur, p.max) / p.max) * 100)) : 0;
        progHtml =
          "<div class='ach-prog'>" +
          "<div class='ach-prog-track'><div class='ach-prog-fill' style='width:" + pct + "%'></div></div>" +
          "<span class='ach-prog-txt'>" + Math.min(p.cur, p.max) + " / " + p.max + "</span>" +
          "</div>";
      }
      tile.innerHTML =
        "<span class='ach-medal'>" + (isOpen ? ach.icon : "🔒") + "</span>" +
        "<span class='ach-title'>" + titleTxt + "</span>" +
        "<span class='ach-desc'>" + descTxt + "</span>" +
        progHtml +
        (isOpen ? "<span class='ach-listen'>🔊</span>" : "");
      tile.addEventListener("click", function () {
        if (!o.speak) return;
        const msg = isOpen
          ? (isRu ? ach.speak_ru : ach.speak_en)
          : (isRu ? (ach.title_ru + ". " + ach.desc_ru) : (ach.title + ". " + ach.desc));
        o.speak(msg, { lang: isRu ? "ru" : "en", voice: "owl", el: tile });
      });
      grid.appendChild(tile);
    });
    card.appendChild(grid);
    return card;
  }

  // -------------------------------------------------------------------
  // UI 4: Non-blocking Toast Queue -> Curved Fly-to-Trophy / Star Pill
  // -------------------------------------------------------------------
  let activeToastCleanup = null;

  function showCelebrationQueue(events, opts) {
    if (!Array.isArray(events) || !events.length) return;
    if (typeof document === "undefined") return;
    const o = opts || {};
    const lang = o.lang || "en";
    const isRu = lang === "ru";

    if (activeToastCleanup) {
      activeToastCleanup();
      activeToastCleanup = null;
    }

    const prefersReduced = !!(
      global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches
    );

    const layer = document.createElement("div");
    layer.id = "reward-toast-layer";
    layer.className = "reward-toast-layer";
    layer.setAttribute("aria-live", "polite");

    let idx = 0;
    let closed = false;
    let holdTimer = null;
    let flyTimer = null;

    function clearTimers() {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (flyTimer) { clearTimeout(flyTimer); flyTimer = null; }
    }

    function closeAll() {
      if (closed) return;
      closed = true;
      clearTimers();
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      activeToastCleanup = null;
      if (o.onDone) o.onDone();
    }

    function pulseTarget(targetEl) {
      if (!targetEl) return;
      targetEl.classList.remove("target-catch");
      void targetEl.offsetWidth;
      targetEl.classList.add("target-catch");
      setTimeout(function () {
        if (targetEl.classList) targetEl.classList.remove("target-catch");
      }, 560);
    }

    function showCurrent() {
      if (closed) return;
      if (idx >= events.length) {
        closeAll();
        return;
      }
      const ev = events[idx];
      const isMs = ev.type === "milestone";
      const titleTxt = isRu ? ev.title_ru : ev.title;
      const descTxt = isMs && ev.bonus ? ("+" + ev.bonus + " ★") : (isRu ? ev.desc_ru : ev.desc);
      const kickerTxt = isMs
        ? (isRu ? "НОВЫЙ РУБЕЖ" : "MILESTONE")
        : (isRu ? "ДОСТИЖЕНИЕ" : "ACHIEVEMENT");

      layer.innerHTML = "";
      const toast = document.createElement("button");
      toast.type = "button";
      toast.className = "reward-toast " + (isMs ? "is-milestone" : "is-achievement");
      toast.innerHTML =
        "<span class='rt-ico'>" + (ev.icon || "🏆") + "</span>" +
        "<span class='rt-body'>" +
        "<span class='rt-kicker'>" + kickerTxt + "</span>" +
        "<span class='rt-title'>" + titleTxt + "</span>" +
        "<span class='rt-desc'>" + descTxt + "</span>" +
        "</span>";
      layer.appendChild(toast);

      if (o.onCelebrate) o.onCelebrate(ev);

      let flying = false;
      function launchFly() {
        if (closed || flying) return;
        flying = true;
        clearTimers();

        const targetSel = isMs ? ".star-pill" : ".ach-btn";
        const targetEl = document.querySelector(targetSel);

        function finishStep() {
          if (closed) return;
          pulseTarget(targetEl);
          if (toast.parentNode) toast.parentNode.removeChild(toast);
          idx++;
          flyTimer = setTimeout(showCurrent, 120);
        }

        if (prefersReduced || !targetEl || typeof toast.animate !== "function") {
          toast.style.transition = "opacity 0.25s ease, transform 0.25s ease";
          toast.style.opacity = "0";
          toast.style.transform = "translateY(-14px) scale(0.9)";
          flyTimer = setTimeout(finishStep, 260);
          return;
        }

        const fromRect = toast.getBoundingClientRect();
        const toRect = targetEl.getBoundingClientRect();
        const dx = (toRect.left + toRect.width / 2) - (fromRect.left + fromRect.width / 2);
        const dy = (toRect.top + toRect.height / 2) - (fromRect.top + fromRect.height / 2);

        const anim = toast.animate(
          [
            { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 },
            { transform: "translate3d(" + (dx * 0.45).toFixed(1) + "px, " + (dy * 0.35 - 24).toFixed(1) + "px, 0) scale(0.68)", opacity: 0.92, offset: 0.5 },
            { transform: "translate3d(" + dx.toFixed(1) + "px, " + dy.toFixed(1) + "px, 0) scale(0.18)", opacity: 0.12 },
          ],
          {
            duration: 520,
            easing: "cubic-bezier(.4, 0, .2, 1)",
            fill: "forwards",
          }
        );
        anim.onfinish = finishStep;
        flyTimer = setTimeout(finishStep, 600);
      }

      toast.addEventListener("click", launchFly);
      holdTimer = setTimeout(launchFly, 2300);
    }

    activeToastCleanup = closeAll;
    document.body.appendChild(layer);
    showCurrent();
  }

  global.Rewards = {
    STORAGE_KEY: STORAGE_KEY,
    ACH_VERSION: ACH_VERSION,
    MILESTONE_LADDER: MILESTONE_LADDER,
    ENDLESS_STEP: ENDLESS_STEP,
    ENDLESS_BONUS: ENDLESS_BONUS,
    ACHIEVEMENTS: ACHIEVEMENTS,
    isTrialModule: isTrialModule,
    todayISO: todayISO,
    currentMonthKey: currentMonthKey,
    getMilestoneBonus: getMilestoneBonus,
    getNextMilestone: getNextMilestone,
    recordDailySolve: recordDailySolve,
    claimMilestones: claimMilestones,
    backfillDailyFromLog: backfillDailyFromLog,
    loadRewards: loadRewards,
    saveRewards: saveRewards,
    evaluateAchievements: evaluateAchievements,
    recordSolveAndEvaluate: recordSolveAndEvaluate,
    countActiveDays: countActiveDays,
    renderCalendar: renderCalendar,
    renderStarsCalendarDrawer: renderStarsCalendarDrawer,
    renderAchievementsBoard: renderAchievementsBoard,
    showCelebrationQueue: showCelebrationQueue,
  };
})(typeof window !== "undefined" ? window : globalThis);
