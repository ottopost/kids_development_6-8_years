/* Fair Test Lab Procedural Generator (Ages 6-8)
 * Grounded in Schwichow et al. (2016) Control-of-Variables Strategy (CVS):
 *   Overall g = 0.61; with cognitive conflict (Clumsy Bot) g = 0.80.
 * Exposes window.FairTestGen.
 */
(function (global) {
  "use strict";

  function E() {
    return global.FairTestEngine;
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

  function randBit() {
    return Math.random() < 0.5 ? 0 : 1;
  }

  function uid(prefix) {
    return prefix + "_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
  }

  function resolveTheme(themeFilter) {
    const eng = E();
    const keys = Object.keys(eng.THEMES);
    if (themeFilter && themeFilter !== "auto" && eng.THEMES[themeFilter]) {
      return eng.THEMES[themeFilter];
    }
    return eng.THEMES[pick(keys)];
  }

  function buildTargetQuestion(theme, varDef) {
    const noun = {
      ramp: "cars roll farther",
      boat: "boats sail farther",
      garden: "plants grow taller",
      rocket: "rockets fly higher",
    }[theme.id] || "things go farther";
    return "Does " + varDef.label.toUpperCase() + " (" + varDef.values[0] + " vs " + varDef.values[1] + ") make " + noun + "?";
  }

  function buildBotClaim(theme, varDef) {
    const verb = {
      ramp: "roll farther",
      boat: "sail farther",
      garden: "grow taller",
      rocket: "fly higher",
    }[theme.id] || "win";
    return "I bet " + varDef.values[1] + " " + varDef.label + " makes it " + verb + " — watch my test!";
  }

  // -------------------------------------------------------------------
  // 1. Fix Bot's Unfair Test (Cognitive Conflict, g = 0.80)
  // -------------------------------------------------------------------
  function generateFixBot(tier, themeFilter) {
    const eng = E();
    const theme = resolveTheme(themeFilter);
    const numVars = tier === 1 ? 3 : 4;
    const allVars = theme.vars.slice(0, numVars).map(function (v) { return v.id; });
    const targetVar = pick(allVars);
    const targetDef = eng.getVarDef(theme.id, targetVar);
    const others = shuffle(allVars.filter(function (v) { return v !== targetVar; }));

    const numConfounds = tier <= 2 ? 1 : (tier <= 4 ? 2 : Math.min(3, others.length));
    const confoundVars = others.slice(0, numConfounds);
    const sameTargetBug = tier >= 4;

    const configA = {};
    const configB = {};
    allVars.forEach(function (v) {
      const bit = randBit();
      configA[v] = bit;
      configB[v] = bit;
    });

    if (!sameTargetBug) {
      configB[targetVar] = 1 - configA[targetVar];
    }
    confoundVars.forEach(function (cv) {
      configB[cv] = 1 - configA[cv];
    });

    // Build a valid solution config by holding all non-target variables equal
    const solA = JSON.parse(JSON.stringify(configA));
    const solB = JSON.parse(JSON.stringify(configA));
    solB[targetVar] = 1 - solA[targetVar];

    const confoundNames = confoundVars.map(function (cv) {
      return eng.getVarDef(theme.id, cv).label;
    }).join(" & ");

    return {
      id: uid("ft_fix"),
      procedural: true,
      module: "fairtest",
      mode: "fix_bot",
      difficulty: tier,
      bot_role: "clumsy",
      theme_id: theme.id,
      active_vars: allVars,
      target_var: targetVar,
      initial_a: configA,
      initial_b: configB,
      bot_claim: buildBotClaim(theme, targetDef),
      title: "Fix Bot's Unfair " + theme.name,
      prompt_text: sameTargetBug
        ? "Clumsy Bot tried to test " + targetDef.label + ", changed " + confoundNames + ", AND forgot to make " + targetDef.label + " different! Fix it and run a fair test."
        : "Clumsy Bot wants to test " + targetDef.label + ", but also changed " + confoundNames + "! Make everything else match, then press Run Test.",
      parent_why: "Control-of-Variables Strategy with cognitive conflict (Schwichow et al., 2016: g = 0.80 vs g = 0.53 without conflict).",
      parent_questions: [
        "If two things are different at the same time, can we tell which one caused the win?",
        "Which switch should stay DIFFERENT, and which ones MUST match?",
      ],
      parent_tip: "Try running Bot's unfair test FIRST to see why it's confusing, then fix just one switch at a time!",
      solution: { configA: solA, configB: solB },
    };
  }

  // -------------------------------------------------------------------
  // 2. Build a Fair Test (POE Cycle)
  // -------------------------------------------------------------------
  function generateBuildFair(tier, themeFilter) {
    const eng = E();
    const theme = resolveTheme(themeFilter);
    const numVars = tier <= 2 ? 3 : 4;
    const allVars = theme.vars.slice(0, numVars).map(function (v) { return v.id; });
    const targetVar = pick(allVars);
    const targetDef = eng.getVarDef(theme.id, targetVar);

    const configA = {};
    const configB = {};
    if (tier === 1) {
      allVars.forEach(function (v) {
        const bit = randBit();
        configA[v] = bit;
        configB[v] = bit;
      });
      // Pre-match everything, target starts identical so child must flip target
    } else {
      // Scramble until NOT already a fair test
      let guard = 0;
      do {
        guard++;
        allVars.forEach(function (v) {
          configA[v] = randBit();
          configB[v] = randBit();
        });
      } while (eng.checkFairTest(configA, configB, targetVar, allVars).isFair && guard < 30);
      if (eng.checkFairTest(configA, configB, targetVar, allVars).isFair) {
        configB[targetVar] = configA[targetVar];
      }
    }

    const solA = JSON.parse(JSON.stringify(configA));
    const solB = JSON.parse(JSON.stringify(configA));
    solB[targetVar] = 1 - solA[targetVar];

    return {
      id: uid("ft_bld"),
      procedural: true,
      module: "fairtest",
      mode: "build_fair",
      difficulty: tier,
      bot_role: "calm",
      theme_id: theme.id,
      active_vars: allVars,
      target_var: targetVar,
      initial_a: configA,
      initial_b: configB,
      title: "Build a Fair " + theme.name + " Test",
      prompt_text: buildTargetQuestion(theme, targetDef) + " Set up a fair test, predict the winner, and press Run Test!",
      parent_why: "Scientific hypothesis testing & Predict–Observe–Explain (CVS meta-analysis: Schwichow et al., 2016, g = 0.61).",
      parent_questions: [
        "Change ONLY " + targetDef.label + " — what do you predict will happen before we run it?",
        "Why is it important to keep all other dials identical?",
      ],
      parent_tip: "Ask 'Wait — did your guess match the result?' even when it's a tie!",
      solution: { configA: solA, configB: solB },
    };
  }

  // -------------------------------------------------------------------
  // 3. Mystery Cause Hunt (Active Scientific Discovery)
  // -------------------------------------------------------------------
  function generateMystery(tier, themeFilter) {
    const eng = E();
    const theme = resolveTheme(themeFilter);
    const numVars = tier <= 3 ? 3 : 4;
    const allVars = theme.vars.slice(0, numVars).map(function (v) { return v.id; });
    const numCauses = tier >= 5 ? 2 : 1;
    const hiddenCauses = shuffle(allVars).slice(0, numCauses).sort();

    // Start both lanes identical at 0 so the child chooses what to isolate
    const configA = {};
    const configB = {};
    allVars.forEach(function (v) {
      configA[v] = 0;
      configB[v] = 0;
    });

    const causeWord = numCauses === 1 ? "ONE secret switch" : "TWO secret switches";
    return {
      id: uid("ft_mys"),
      procedural: true,
      module: "fairtest",
      mode: "mystery",
      difficulty: tier,
      bot_role: "calm",
      theme_id: theme.id,
      active_vars: allVars,
      hidden_causes: hiddenCauses,
      initial_a: configA,
      initial_b: configB,
      title: "Mystery " + theme.name + " Rule",
      prompt_text: "A secret machine powers this " + theme.name + "! Only " + causeWord + " actually changes the score. Run fair tests to find " + (numCauses === 1 ? "it" : "both") + "!",
      parent_why: "Active causal inference: isolating variables one at a time distinguishes real causes from coincidences (Schwichow et al., 2016).",
      parent_questions: [
        "Which switches haven't we tested all by themselves yet?",
        "If changing one switch gave a Tie, does it power the machine?",
      ],
      parent_tip: "Watch the green 'Tested Fairly ✓' ring — once every switch has been tested alone, you'll know for sure!",
      solution: { selectedCauses: hiddenCauses },
    };
  }

  function generate(opts) {
    const o = opts || {};
    const tier = Math.max(1, Math.min(5, Number(o.tier) || 1));
    const modeChoice = o.mode || "fix_bot";
    const themeFilter = o.theme || "auto";

    let mode = modeChoice;
    if (mode === "auto") {
      if (tier <= 2) mode = Math.random() < 0.55 ? "fix_bot" : "build_fair";
      else if (tier <= 4) mode = pick(["fix_bot", "build_fair", "mystery"]);
      else mode = Math.random() < 0.65 ? "mystery" : "fix_bot";
    }

    if (mode === "fix_bot") return generateFixBot(tier, themeFilter);
    if (mode === "build_fair") return generateBuildFair(tier, themeFilter);
    if (mode === "mystery") return generateMystery(tier, themeFilter);
    return generateFixBot(tier, themeFilter);
  }

  global.FairTestGen = {
    STAR_BASE: { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6 },
    generateFixBot: generateFixBot,
    generateBuildFair: generateBuildFair,
    generateMystery: generateMystery,
    generate: generate,
  };
})(typeof window !== "undefined" ? window : globalThis);
