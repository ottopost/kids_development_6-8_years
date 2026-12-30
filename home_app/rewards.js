/* Logic & Reading Lab — Star Calendar, Milestones & Achievements Board
 * Pure Vanilla JS, zero external dependencies, 100% offline.
 * Exposes window.Rewards.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "logic_lab_rewards_v1";

  const MILESTONE_LADDER = [
    { target: 10, bonus: 3 },
    { target: 25, bonus: 5 },
    { target: 50, bonus: 8 },
    { target: 100, bonus: 12 },
    { target: 175, bonus: 15 },
    { target: 250, bonus: 20 },
    { target: 350, bonus: 25 },
    { target: 500, bonus: 35 },
  ];
  const ENDLESS_STEP = 200;
  const ENDLESS_BONUS = 40;

  const LOGIC_MODULES = ["matchsticks", "symmetry", "scales", "sudoku", "robot"];
  const TRIAL_MODULES = new Set(["reading_en", "reading_ru"]);

  function isTrialModule(modId) {
    return TRIAL_MODULES.has(modId);
  }

  const MODULE_META = {
    matchsticks: { icon: "🥢", name: "Matchsticks", name_ru: "Спички" },
    symmetry: { icon: "🦋", name: "Mirrors", name_ru: "Зеркала" },
    scales: { icon: "⚖️", name: "Scales", name_ru: "Весы" },
    sudoku: { icon: "🧩", name: "Sudoku", name_ru: "Судоку" },
    robot: { icon: "🤖", name: "Lightbot", name_ru: "Робот" },
    reading_en: { icon: "🔤", name: "Reading EN", name_ru: "Чтение EN" },
    reading_ru: { icon: "📖", name: "Reading RU", name_ru: "Чтение RU" },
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
  // 18 Achievements (bilingual EN + RU voice explanations)
  // -------------------------------------------------------------------
  const ACHIEVEMENTS = [
    {
      id: "first_spark",
      icon: "✨",
      category: "progress",
      title: "First Spark",
      title_ru: "Первая искра",
      desc: "Solve your very first puzzle!",
      desc_ru: "Реши свою самую первую задачку!",
      speak_en: "Achievement unlocked! First Spark! You solved your very first puzzle and started your adventure.",
      speak_ru: "Достижение открыто! Первая искра! Ты решил свою самую первую задачку и начал большое приключение.",
      check: function (ctx) { return ctx.totalSolved >= 1; },
    },
    {
      id: "five_alive",
      icon: "✋",
      category: "progress",
      title: "High Five",
      title_ru: "Дай пять!",
      desc: "Solve 5 puzzles.",
      desc_ru: "Реши 5 задачек.",
      speak_en: "Achievement unlocked! High Five! You solved five puzzles. Your brain is warming up fast!",
      speak_ru: "Достижение открыто! Дай пять! Ты решил уже пять задачек. Отличная разминка для ума!",
      check: function (ctx) { return ctx.totalSolved >= 5; },
    },
    {
      id: "twenty_club",
      icon: "🚀",
      category: "progress",
      title: "Rocket Thinker",
      title_ru: "Ракета мысли",
      desc: "Solve 20 puzzles.",
      desc_ru: "Реши 20 задачек.",
      speak_en: "Achievement unlocked! Rocket Thinker! Twenty puzzles solved! You are blasting off!",
      speak_ru: "Достижение открыто! Ракета мысли! Целых двадцать решённых задачек. Так держать!",
      check: function (ctx) { return ctx.totalSolved >= 20; },
    },
    {
      id: "fifty_legend",
      icon: "👑",
      category: "progress",
      title: "Puzzle Legend",
      title_ru: "Легенда загадок",
      desc: "Solve 50 puzzles.",
      desc_ru: "Реши 50 задачек.",
      speak_en: "Achievement unlocked! Puzzle Legend! Fifty puzzles solved! You earned the golden crown!",
      speak_ru: "Достижение открыто! Легенда загадок! Пятьдесят решённых задачек! Золотая корона твоя!",
      check: function (ctx) { return ctx.totalSolved >= 50; },
    },
    {
      id: "star_25",
      icon: "⭐",
      category: "stars",
      title: "Star Gatherer",
      title_ru: "Собиратель звёзд",
      desc: "Collect 25 total stars.",
      desc_ru: "Собери 25 звёзд всего.",
      speak_en: "Achievement unlocked! Star Gatherer! You collected twenty-five shining stars!",
      speak_ru: "Достижение открыто! Собиратель звёзд! Ты собрал двадцать пять ярких звёздочек!",
      check: function (ctx) { return ctx.totalStars >= 25; },
    },
    {
      id: "star_100",
      icon: "🌟",
      category: "stars",
      title: "Hundred Star Hero",
      title_ru: "Герой ста звёзд",
      desc: "Collect 100 total stars.",
      desc_ru: "Собери 100 звёзд всего.",
      speak_en: "Achievement unlocked! Hundred Star Hero! You reached one hundred stars. What a constellation!",
      speak_ru: "Достижение открыто! Герой ста звёзд! У тебя уже сто звёздочек. Целое созвездие!",
      check: function (ctx) { return ctx.totalStars >= 100; },
    },
    {
      id: "mix_three",
      icon: "🎨",
      category: "topics",
      title: "Curious Explorer",
      title_ru: "Любопытный исследователь",
      desc: "Try 3 different topics.",
      desc_ru: "Попробуй 3 разные темы.",
      speak_en: "Achievement unlocked! Curious Explorer! You solved puzzles in three different topics!",
      speak_ru: "Достижение открыто! Любопытный исследователь! Ты попробовал сразу три разные темы!",
      check: function (ctx) { return countDistinctModules(ctx) >= 3; },
    },
    {
      id: "all_five_logic",
      icon: "🧠",
      category: "topics",
      title: "Logic Master",
      title_ru: "Мастер логики",
      desc: "Solve one puzzle in all 5 logic topics.",
      desc_ru: "Реши по одной задачке во всех 5 темах логики.",
      speak_en: "Achievement unlocked! Logic Master! You conquered matchsticks, mirrors, scales, sudoku, and the robot!",
      speak_ru: "Достижение открыто! Мастер логики! Тебе покорились спички, зеркала, весы, судоку и робот!",
      check: function (ctx) {
        return LOGIC_MODULES.every(function (m) { return getModuleCount(ctx, m) >= 1; });
      },
    },
    {
      id: "robot_coder",
      icon: "⚡",
      category: "topics",
      title: "Code Pilot",
      title_ru: "Пилот робота",
      desc: "Solve 5 Lightbot puzzles.",
      desc_ru: "Реши 5 задачек с роботом.",
      speak_en: "Achievement unlocked! Code Pilot! You guided the robot through five courses like a real programmer!",
      speak_ru: "Достижение открыто! Пилот робота! Ты провёл робота через пять маршрутов как настоящий программист!",
      check: function (ctx) { return getModuleCount(ctx, "robot") >= 5; },
    },
    {
      id: "brave_tier3",
      icon: "🧗",
      category: "skills",
      title: "Mountain Climber",
      title_ru: "Покоритель вершин",
      desc: "Solve a Tier 3 or higher puzzle.",
      desc_ru: "Реши задачку третьего уровня сложности или выше.",
      speak_en: "Achievement unlocked! Mountain Climber! You stepped up and solved a tricky Tier 3 puzzle!",
      speak_ru: "Достижение открыто! Покоритель вершин! Ты смело выбрал сложную задачку и справился с ней!",
      check: function (ctx) { return ctx.maxTier >= 3; },
    },
    {
      id: "tier5_hero",
      icon: "🔥",
      category: "skills",
      title: "Grandmaster Flame",
      title_ru: "Огонь грандмастера",
      desc: "Solve a Tier 5 Master puzzle.",
      desc_ru: "Реши задачку пятого уровня сложности.",
      speak_en: "Achievement unlocked! Grandmaster Flame! You beat a five-star master puzzle. Unstoppable!",
      speak_ru: "Достижение открыто! Огонь грандмастера! Ты одолел самую сложную пятизвёздочную задачу!",
      check: function (ctx) { return ctx.maxTier >= 5; },
    },
    {
      id: "sudoku_9x9",
      icon: "🧩",
      category: "skills",
      title: "Grid Champion",
      title_ru: "Чемпион сетки",
      desc: "Solve a big 9×9 Sudoku.",
      desc_ru: "Реши большое судоку девять на девять.",
      speak_en: "Achievement unlocked! Grid Champion! You filled a giant nine by nine sudoku with pure logic!",
      speak_ru: "Достижение открыто! Чемпион сетки! Ты заполнил огромное судоку девять на девять!",
      check: function (ctx) { return !!ctx.solvedSudoku9x9; },
    },
    {
      id: "clean_sweep",
      icon: "🎯",
      category: "skills",
      title: "Steady Hands",
      title_ru: "Точная рука",
      desc: "Solve 3 puzzles in a row without pressing Reset.",
      desc_ru: "Реши 3 задачки подряд без кнопки сброса.",
      speak_en: "Achievement unlocked! Steady Hands! Three puzzles solved in a row without resetting once!",
      speak_ru: "Достижение открыто! Точная рука! Три задачки подряд без единого сброса!",
      check: function (ctx) { return ctx.bestNoResetStreak >= 3; },
    },
    {
      id: "bot_fixer",
      icon: "🤖",
      category: "skills",
      title: "Robot Helper",
      title_ru: "Помощник робота",
      desc: "Fix 3 Clumsy Bot puzzles.",
      desc_ru: "Исправь 3 ошибки неуклюжего робота.",
      speak_en: "Achievement unlocked! Robot Helper! You fixed three of Clumsy Bot's silly mistakes!",
      speak_ru: "Достижение открыто! Помощник робота! Ты исправил сразу три смешные ошибки неуклюжего робота!",
      check: function (ctx) { return ctx.clumsyFixes >= 3; },
    },
    {
      id: "stick_architect",
      icon: "🥢",
      category: "topics",
      title: "Stick Architect",
      title_ru: "Архитектор спичек",
      desc: "Solve 5 Matchsticks puzzles.",
      desc_ru: "Реши 5 задачек со спичками.",
      speak_en: "Achievement unlocked! Stick Architect! Five matchstick shapes solved like a true builder!",
      speak_ru: "Достижение открыто! Архитектор спичек! Пять задачек со спичками — как настоящий строитель!",
      check: function (ctx) { return getModuleCount(ctx, "matchsticks") >= 5; },
    },
    {
      id: "mirror_wizard",
      icon: "🦋",
      category: "topics",
      title: "Mirror Wizard",
      title_ru: "Волшебник зеркал",
      desc: "Solve 5 Mirrors puzzles.",
      desc_ru: "Реши 5 задачек с зеркалами.",
      speak_en: "Achievement unlocked! Mirror Wizard! Five reflections solved with magical symmetry!",
      speak_ru: "Достижение открыто! Волшебник зеркал! Пять идеальных отражений — настоящее волшебство!",
      check: function (ctx) { return getModuleCount(ctx, "symmetry") >= 5; },
    },
    {
      id: "scale_detective",
      icon: "⚖️",
      category: "topics",
      title: "Balance Detective",
      title_ru: "Детектив весов",
      desc: "Solve 5 Scales puzzles.",
      desc_ru: "Реши 5 задачек с весами.",
      speak_en: "Achievement unlocked! Balance Detective! You balanced and cracked five scale mysteries!",
      speak_ru: "Достижение открыто! Детектив весов! Ты раскрыл пять секретов равновесия!",
      check: function (ctx) { return getModuleCount(ctx, "scales") >= 5; },
    },
    {
      id: "three_day_explorer",
      icon: "📅",
      category: "stars",
      title: "Three-Day Club",
      title_ru: "Клуб трёх дней",
      desc: "Collect stars on 3 different days.",
      desc_ru: "Собирай звёзды в 3 разных дня.",
      speak_en: "Achievement unlocked! Three-Day Club! You came back and learned on three different days!",
      speak_ru: "Достижение открыто! Клуб трёх дней! Ты возвращался и играл целых три разных дня!",
      check: function (ctx) { return ctx.activeDays >= 3; },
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
      maxTier: 0,
      moduleCounts: {},
      totalSolved: 0,
    };
  }

  function seedStatsFromLog(rewards, solvedLog) {
    if (!Array.isArray(solvedLog) || !solvedLog.length) return rewards;
    if ((Number(rewards.totalSolved) || 0) > 0) return rewards;
    let maxTier = Number(rewards.maxTier) || 0;
    const modCounts = Object.assign({}, rewards.moduleCounts || {});
    let solved9 = !!rewards.solvedSudoku9x9;
    let counted = 0;
    solvedLog.forEach(function (entry) {
      if (!entry || isTrialModule(entry.module)) return;
      counted++;
      const t = Number(entry.difficulty) || 1;
      if (t > maxTier) maxTier = t;
      if (entry.module) modCounts[entry.module] = (Number(modCounts[entry.module]) || 0) + 1;
      if (entry.module === "sudoku" && entry.level && Number(entry.level.size) === 9) solved9 = true;
    });
    rewards.totalSolved = counted;
    rewards.maxTier = maxTier;
    rewards.moduleCounts = modCounts;
    rewards.solvedSudoku9x9 = solved9;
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
    r = Object.assign(base, r);
    if (!r.dailyStars || typeof r.dailyStars !== "object") r.dailyStars = {};
    if (!Array.isArray(r.claimedMilestones)) r.claimedMilestones = [];
    if (!r.unlockedAchievements || typeof r.unlockedAchievements !== "object") r.unlockedAchievements = {};
    if (!r.segmentCounts || typeof r.segmentCounts !== "object") r.segmentCounts = {};
    if (!r.moduleCounts || typeof r.moduleCounts !== "object") r.moduleCounts = {};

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
    return {
      totalStars: Number(rewards.totalStars) || 0,
      totalSolved: Number(rewards.totalSolved) || 0,
      maxTier: Number(rewards.maxTier) || 0,
      moduleCounts: rewards.moduleCounts || {},
      solvedSudoku9x9: !!rewards.solvedSudoku9x9,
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
    rewards.moduleCounts[modId] = (Number(rewards.moduleCounts[modId]) || 0) + 1;
    if (modId === "sudoku" && Number(level && level.size) === 9) {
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
    const shown = ACHIEVEMENTS.filter(function (a) { return filter === "all" || a.category === filter; });
    shown.forEach(function (ach) {
      const isOpen = !!unlockedMap[ach.id];
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "ach-card" + (isOpen ? " unlocked" : " locked");
      const titleTxt = isRu ? ach.title_ru : ach.title;
      const descTxt = isRu ? ach.desc_ru : ach.desc;
      tile.innerHTML =
        "<span class='ach-medal'>" + (isOpen ? ach.icon : "🔒") + "</span>" +
        "<span class='ach-title'>" + titleTxt + "</span>" +
        "<span class='ach-desc'>" + descTxt + "</span>" +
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
  // UI 4: Animated Celebration Overlay Queue (Milestones + Achievements)
  // -------------------------------------------------------------------
  let activeOverlayCleanup = null;

  function showCelebrationQueue(events, opts) {
    if (!Array.isArray(events) || !events.length) return;
    if (typeof document === "undefined") return;
    const o = opts || {};
    const lang = o.lang || "en";
    const isRu = lang === "ru";

    if (activeOverlayCleanup) {
      activeOverlayCleanup();
      activeOverlayCleanup = null;
    }

    let idx = 0;
    const overlay = document.createElement("div");
    overlay.id = "reward-overlay";
    overlay.className = "reward-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");

    function closeAll() {
      document.removeEventListener("keydown", onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      activeOverlayCleanup = null;
      if (o.onDone) o.onDone();
    }

    function advance() {
      idx++;
      if (idx >= events.length) {
        closeAll();
      } else {
        renderCurrent();
      }
    }

    function onKey(ev) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeAll();
      } else if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        advance();
      }
    }

    function renderCurrent() {
      const ev = events[idx];
      const isMs = ev.type === "milestone";
      const titleTxt = isRu ? ev.title_ru : ev.title;
      const descTxt = isRu ? ev.desc_ru : ev.desc;
      const speakTxt = isRu ? ev.speak_ru : ev.speak_en;
      const badgeTxt = isMs
        ? (isRu ? "НОВЫЙ РУБЕЖ!" : "MILESTONE REACHED!")
        : (isRu ? "ДОСТИЖЕНИЕ ОТКРЫТО!" : "ACHIEVEMENT UNLOCKED!");

      overlay.innerHTML = "";
      const card = document.createElement("div");
      card.className = "reward-card " + (isMs ? "is-milestone" : "is-achievement");

      const rays = document.createElement("div");
      rays.className = "reward-rays";
      rays.setAttribute("aria-hidden", "true");
      card.appendChild(rays);

      const kicker = document.createElement("div");
      kicker.className = "reward-kicker";
      kicker.textContent = badgeTxt;
      card.appendChild(kicker);

      const medalWrap = document.createElement("div");
      medalWrap.className = "reward-medal-wrap";
      const medal = document.createElement("div");
      medal.className = "reward-medal";
      medal.textContent = ev.icon || "🏆";
      medalWrap.appendChild(medal);
      card.appendChild(medalWrap);

      const titleEl = document.createElement("h2");
      titleEl.className = "reward-title";
      titleEl.textContent = titleTxt;
      card.appendChild(titleEl);

      const descEl = document.createElement("p");
      descEl.className = "reward-desc";
      descEl.textContent = descTxt;
      card.appendChild(descEl);

      if (isMs && ev.bonus) {
        const bonusEl = document.createElement("div");
        bonusEl.className = "reward-bonus";
        bonusEl.textContent = "+" + ev.bonus + " ⭐ BONUS";
        card.appendChild(bonusEl);
      }

      const actions = document.createElement("div");
      actions.className = "reward-actions";

      const replayVoiceBtn = document.createElement("button");
      replayVoiceBtn.type = "button";
      replayVoiceBtn.className = "reward-voice-btn";
      replayVoiceBtn.textContent = "🔊 " + (isRu ? "Послушать" : "Hear it");
      replayVoiceBtn.addEventListener("click", function () {
        if (o.speak) o.speak(speakTxt, { lang: isRu ? "ru" : "en", voice: "owl", el: replayVoiceBtn });
      });

      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "reward-ok-btn";
      const hasMore = idx < events.length - 1;
      okBtn.textContent = hasMore
        ? (isRu ? "Дальше (" + (events.length - idx - 1) + ") →" : "Next (" + (events.length - idx - 1) + ") →")
        : (isRu ? "Ура!" : "Awesome!");
      okBtn.addEventListener("click", advance);

      actions.appendChild(replayVoiceBtn);
      actions.appendChild(okBtn);
      card.appendChild(actions);

      if (events.length > 1) {
        const dots = document.createElement("div");
        dots.className = "reward-count";
        dots.textContent = (idx + 1) + " / " + events.length;
        card.appendChild(dots);
      }

      overlay.appendChild(card);

      if (o.onCelebrate) o.onCelebrate(ev);
      if (o.speak) o.speak(speakTxt, { lang: isRu ? "ru" : "en", voice: "owl", el: replayVoiceBtn });
    }

    overlay.addEventListener("click", function (cev) {
      if (cev.target === overlay) closeAll();
    });

    activeOverlayCleanup = closeAll;
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKey);
    renderCurrent();
  }

  global.Rewards = {
    STORAGE_KEY: STORAGE_KEY,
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
