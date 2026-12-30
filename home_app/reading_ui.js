/* Production-level Reading UI Renderers (EN Synthetic Phonics + RU Elkonin/Zaitsev)
 * Pure Vanilla JS, zero external dependencies, supports Mouse/Touch drag + 1-tap play.
 * Exposes window.ReadingUI = { renderBoard, renderVaultDrawer, getHelperText, getLocalizedChrome, localizeFacts }
 */
(function (global) {
  "use strict";

  const ILL = function () { return global.Illustrations; };
  const RU_VOWELS = new Set(["А", "Е", "Ё", "И", "О", "У", "Ы", "Э", "Ю", "Я"]);
  const RU_SOFT = new Set(["Ь", "Й", "Ч", "Щ"]);

  function ruLetterClass(ch) {
    const u = (ch || "").toUpperCase();
    if (RU_VOWELS.has(u)) return "el-vowel";
    if (RU_SOFT.has(u)) return "el-soft";
    return "el-cons";
  }

  function makeArt(key, size, cls) {
    if (ILL() && ILL().renderArt) {
      return ILL().renderArt(key, { size: size || 120, className: cls || "" });
    }
    const d = document.createElement("div");
    d.textContent = key;
    return d;
  }

  function makeSpeakPill(label, text, lang, voice, speed, ctx, extraCls) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rd-speak-btn" + (extraCls ? " " + extraCls : "");
    b.textContent = label;
    b.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (ctx && ctx.speak) {
        ctx.speak(text, { lang: lang, voice: voice || "owl", speed: speed, el: b });
      }
    });
    return b;
  }

  function makeArtCard(artKey, size, onClick, badgeText) {
    const card = document.createElement("div");
    card.className = "rd-art-card";
    card.appendChild(makeArt(artKey, size || 132, "rd-hero-art"));
    if (badgeText) {
      const badge = document.createElement("span");
      badge.className = "rd-art-badge";
      badge.textContent = badgeText;
      card.appendChild(badge);
    }
    if (onClick) {
      card.style.cursor = "pointer";
      card.addEventListener("click", onClick);
    }
    return card;
  }

  function makeChipGhost(text, cls) {
    const g = document.createElement("div");
    g.className = "drag-ghost rd-drag-ghost " + (cls || "");
    g.textContent = text;
    return g;
  }

  function makeArtGhost(artKey, size) {
    const g = document.createElement("div");
    g.className = "drag-ghost rd-drag-art-ghost";
    g.appendChild(makeArt(artKey, size || 64));
    return g;
  }

  function highlightZoneUnder(zonesMap, clientX, clientY) {
    let best = null;
    let bestDist = Infinity;
    Object.keys(zonesMap).forEach(function (zid) {
      const node = zonesMap[zid];
      const r = node.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const d = Math.hypot(clientX - cx, clientY - cy);
      node.classList.remove("drop-hot");
      if (d < Math.max(r.width, r.height) * 0.85 && d < bestDist) {
        bestDist = d;
        best = zid;
      }
    });
    if (best && zonesMap[best]) zonesMap[best].classList.add("drop-hot");
    return best;
  }

  function clearHot(nodes) {
    nodes.forEach(function (n) { if (n) n.classList.remove("drop-hot"); });
  }

  // -------------------------------------------------------------------
  // RUSSIAN RENDERERS
  // -------------------------------------------------------------------
  function renderRuLetterHunt(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const artCard = makeArtCard(level.art, 138, function () {
      ctx.speak(level.speak_word, { lang: "ru", voice: "clear", el: artCard });
    });
    wrap.appendChild(artCard);

    const wordRow = document.createElement("div");
    wordRow.className = "rd-tile-row";
    let slotEl = null;
    level.display_slots.forEach(function (ch, idx) {
      const tile = document.createElement("div");
      const isTarget = idx === level.target_index;
      if (isTarget) {
        const filled = data.chosen;
        tile.className = "rd-letter-tile slot" + (filled ? " " + ruLetterClass(filled) + (facts.solved ? " correct" : " wrong") : " pulse-slot");
        tile.textContent = filled || "?";
        slotEl = tile;
      } else {
        tile.className = "rd-letter-tile " + ruLetterClass(ch);
        tile.textContent = ch;
      }
      wordRow.appendChild(tile);
    });
    wrap.appendChild(wordRow);

    const tools = document.createElement("div");
    tools.className = "rd-audio-row";
    tools.appendChild(makeSpeakPill("🔊 Слово", level.speak_word, "ru", "clear", 0.84, ctx));
    tools.appendChild(makeSpeakPill("🎵 Звук", level.speak_sound, "ru", "owl", 0.8, ctx));
    wrap.appendChild(tools);

    const tray = document.createElement("div");
    tray.className = "rd-option-tray";
    level.options.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isPicked = data.chosen === opt;
      btn.className = "rd-opt-tile draggable " + ruLetterClass(opt) + (isPicked ? (facts.solved ? " picked-ok" : " picked-bad") : "");
      btn.textContent = opt;
      const pick = function () {
        data.chosen = opt;
        ctx.commit(opt === level.answer ? "ok" : "try", opt);
        if (opt === level.answer) {
          ctx.speak(level.speak_word, { lang: "ru", voice: "owl", speed: 0.9 });
        }
      };
      ctx.attachDrag(btn, {
        makeGhost: function () { return makeChipGhost(opt, ruLetterClass(opt)); },
        onDragMove: function (mev) {
          if (!slotEl) return;
          const r = slotEl.getBoundingClientRect();
          slotEl.classList.toggle("drop-hot", ctx.hitTestRect(mev.clientX, mev.clientY, r, 24));
        },
        onDrop: function (uev) {
          if (slotEl) {
            const r = slotEl.getBoundingClientRect();
            slotEl.classList.remove("drop-hot");
            if (ctx.hitTestRect(uev.clientX, uev.clientY, r, 32)) pick();
          }
        },
        onTap: pick,
      });
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);

    const legend = document.createElement("div");
    legend.className = "rd-elkonin-legend";
    legend.innerHTML = "<span class='el-dot el-vowel'></span>гласный <span class='el-dot el-cons'></span>твёрдый <span class='el-dot el-soft'></span>мягкий";
    wrap.appendChild(legend);
    return wrap;
  }

  function renderRuSyllableBuild(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const artCard = makeArtCard(level.art, 132, function () {
      ctx.speak(level.speak_word, { lang: "ru", voice: "clear", el: artCard });
    });
    wrap.appendChild(artCard);

    // Syllable Train (Складовой паровозик)
    const train = document.createElement("div");
    train.className = "rd-train";
    const engine = document.createElement("div");
    engine.className = "rd-locomotive";
    engine.textContent = "🚂";
    engine.title = "Послушать слово";
    engine.addEventListener("click", function () {
      ctx.speak(level.speak_word, { lang: "ru", voice: "owl", speed: 0.85, el: engine });
    });
    train.appendChild(engine);

    const slotEls = [];
    const slots = data.slots || [];
    level.target_syllables.forEach(function (targetSyl, idx) {
      const car = document.createElement("button");
      car.type = "button";
      const val = slots[idx];
      const ok = val && val === targetSyl;
      car.className = "rd-car" + (val ? " filled" + (ok ? " car-ok" : " car-bad") : " empty");
      car.textContent = val || String(idx + 1);
      car.addEventListener("click", function () {
        if (!val) return;
        data.slots[idx] = null;
        ctx.commit("remove");
      });
      slotEls.push(car);
      train.appendChild(car);
    });
    wrap.appendChild(train);

    const tools = document.createElement("div");
    tools.className = "rd-audio-row";
    tools.appendChild(makeSpeakPill("🔊 Послушать слово", level.speak_word, "ru", "clear", 0.84, ctx));
    wrap.appendChild(tools);

    const tray = document.createElement("div");
    tray.className = "rd-option-tray";
    level.options.forEach(function (syl) {
      const used = slots.indexOf(syl) >= 0;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rd-syl-tile draggable" + (used ? " used" : "");
      btn.textContent = syl;
      const placeIn = function (targetIdx) {
        let idx = targetIdx;
        if (idx === undefined || idx === null) {
          idx = data.slots.findIndex(function (s) { return !s; });
        }
        if (idx < 0) return;
        data.slots[idx] = syl;
        const solvedNow = level.target_syllables.every(function (t, i) { return data.slots[i] === t; });
        ctx.commit(solvedNow ? "ok" : "place", syl);
        if (solvedNow) {
          ctx.speak(level.speak_word, { lang: "ru", voice: "owl", speed: 0.9 });
        } else {
          ctx.speak(syl.toLowerCase(), { lang: "ru", voice: "clear", speed: 0.85 });
        }
      };
      ctx.attachDrag(btn, {
        disabled: used,
        makeGhost: function () { return makeChipGhost(syl, "rd-syl-ghost"); },
        onDragMove: function (mev) {
          slotEls.forEach(function (sEl) {
            sEl.classList.toggle("drop-hot", ctx.hitTestRect(mev.clientX, mev.clientY, sEl.getBoundingClientRect(), 18));
          });
        },
        onDrop: function (uev) {
          let hitIdx = -1;
          slotEls.forEach(function (sEl, i) {
            const r = sEl.getBoundingClientRect();
            sEl.classList.remove("drop-hot");
            if (ctx.hitTestRect(uev.clientX, uev.clientY, r, 24)) hitIdx = i;
          });
          if (hitIdx >= 0) placeIn(hitIdx);
        },
        onTap: function () {
          if (!used) placeIn(null);
        },
      });
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);
    return wrap;
  }

  function renderRuWordMatch(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const wordBanner = document.createElement("div");
    wordBanner.className = "rd-big-word-card";
    const wordTxt = document.createElement("div");
    wordTxt.className = "rd-big-word";
    wordTxt.textContent = level.display_word;
    wordBanner.appendChild(wordTxt);
    wordBanner.appendChild(makeSpeakPill("🔊", level.speak_word, "ru", "clear", 0.82, ctx, "mini"));
    wrap.appendChild(wordBanner);

    const revealed = !!data.revealed || facts.solved;
    if (!revealed) {
      const revBtn = document.createElement("button");
      revBtn.type = "button";
      revBtn.className = "rd-action-btn";
      revBtn.textContent = "👀 Я прочитал — открыть картинки!";
      revBtn.addEventListener("click", function () {
        data.revealed = true;
        ctx.commit("select");
      });
      wrap.appendChild(revBtn);
    }

    const grid = document.createElement("div");
    grid.className = "rd-choice-grid" + (revealed ? "" : " obscured");
    level.choices.forEach(function (ch) {
      const card = document.createElement("button");
      card.type = "button";
      const isPicked = data.chosen_art === ch.art;
      const isRight = ch.art === level.answer_art;
      card.className = "rd-choice-card" + (isPicked ? (isRight ? " choice-ok" : " choice-bad") : "");
      card.appendChild(makeArt(ch.art, 108));
      card.addEventListener("click", function () {
        if (!revealed) {
          data.revealed = true;
          ctx.commit("select");
          return;
        }
        data.chosen_art = ch.art;
        ctx.commit(isRight ? "ok" : "try", ch.art);
        if (isRight) ctx.speak(level.speak_word, { lang: "ru", voice: "owl", speed: 0.9 });
      });
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  function renderRuWordChain(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const compare = document.createElement("div");
    compare.className = "rd-morph-row";
    const leftCard = makeArtCard(facts.solved ? level.target_art : level.start_art, 128, function () {
      ctx.speak(facts.solved ? level.speak_target : level.speak_start, { lang: "ru", voice: "clear", el: leftCard });
    }, facts.solved ? level.target_word : level.start_word);
    const arrow = document.createElement("div");
    arrow.className = "rd-morph-arrow";
    arrow.textContent = "➜";
    const rightCard = makeArtCard(level.target_art, 128, function () {
      ctx.speak(level.speak_target, { lang: "ru", voice: "clear", el: rightCard });
    }, "Цель: " + level.target_word);
    rightCard.classList.add("rd-target-card");
    compare.appendChild(leftCard);
    compare.appendChild(arrow);
    compare.appendChild(rightCard);
    wrap.appendChild(compare);

    const letters = data.letters || level.start_word.split("");
    const diffSet = new Set(level.diff_indices || [level.focus_index]);
    const wordRow = document.createElement("div");
    wordRow.className = "rd-tile-row";
    letters.forEach(function (ch, idx) {
      const isDiff = diffSet.has(idx);
      const btn = document.createElement("button");
      btn.type = "button";
      const isActive = data.active_index === idx;
      const isRightChar = ch === level.target_word[idx];
      btn.className = "rd-letter-tile " + ruLetterClass(ch) +
        (isDiff ? " chain-diff" : "") +
        (isActive && isDiff ? " pulse-slot" : "") +
        (isDiff && isRightChar ? " correct" : "");
      btn.textContent = ch;
      if (isDiff) {
        btn.addEventListener("click", function () {
          data.active_index = idx;
          ctx.commit("select");
        });
      } else {
        btn.disabled = true;
      }
      wordRow.appendChild(btn);
    });
    wrap.appendChild(wordRow);

    const tray = document.createElement("div");
    tray.className = "rd-option-tray";
    level.options.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rd-opt-tile " + ruLetterClass(opt);
      btn.textContent = opt;
      btn.addEventListener("click", function () {
        let targetIdx = data.active_index;
        if (!diffSet.has(targetIdx)) {
          targetIdx = level.diff_indices[0];
        }
        data.letters[targetIdx] = opt;
        // Advance active index if another diff slot still doesn't match target
        const nextDiff = (level.diff_indices || []).find(function (di) {
          return data.letters[di] !== level.target_word[di];
        });
        if (nextDiff !== undefined) data.active_index = nextDiff;
        const done = data.letters.join("") === level.target_word;
        ctx.commit(done ? "ok" : "place", opt);
        if (done) ctx.speak(level.speak_target, { lang: "ru", voice: "owl", speed: 0.9 });
      });
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);
    return wrap;
  }

  function renderRuStressHunt(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const artRow = document.createElement("div");
    artRow.className = "rd-morph-row";
    const tCard = makeArtCard(level.target_art, 134, function () {
      ctx.speak(level.speak_by_index[String(level.target_vowel_index)], { lang: "ru", voice: "clear", el: tCard });
    }, "Найди это!");
    tCard.classList.add("rd-target-card");
    const oCard = makeArtCard(level.other_art, 102, function () {
      const otherKey = Object.keys(level.speak_by_index).find(function (k) { return Number(k) !== level.target_vowel_index; });
      if (otherKey !== undefined) ctx.speak(level.speak_by_index[otherKey], { lang: "ru", voice: "clear", el: oCard });
    }, "Не это");
    oCard.style.opacity = "0.62";
    artRow.appendChild(tCard);
    artRow.appendChild(oCard);
    wrap.appendChild(artRow);

    const vSet = new Set(level.vowel_indices || []);
    const wordRow = document.createElement("div");
    wordRow.className = "rd-tile-row";
    level.word.split("").forEach(function (ch, idx) {
      const isVowel = vSet.has(idx);
      const isChosen = data.stress_index === idx;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rd-letter-tile rd-stress-tile " + (isVowel ? "el-vowel stress-cand" : "el-cons") +
        (isChosen ? (facts.solved ? " correct stress-on" : " wrong stress-on") : "");
      btn.innerHTML = (isChosen ? "<span class='stress-mark'>́</span>" : "") + ch;
      if (isVowel) {
        btn.addEventListener("click", function () {
          data.stress_index = idx;
          const sp = level.speak_by_index[String(idx)];
          const ok = idx === level.target_vowel_index;
          ctx.commit(ok ? "ok" : "try", String(idx));
          if (sp) ctx.speak(sp, { lang: "ru", voice: "owl", speed: 0.85 });
        });
      } else {
        btn.disabled = true;
      }
      wordRow.appendChild(btn);
    });
    wrap.appendChild(wordRow);
    return wrap;
  }

  // -------------------------------------------------------------------
  // ENGLISH RENDERERS
  // -------------------------------------------------------------------
  function renderEnSoundBlend(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const graphRow = document.createElement("div");
    graphRow.className = "rd-grapheme-row";
    const activeIdx = data.slider >= 0 ? Math.min(level.graphemes.length - 1, Math.floor(data.slider)) : -1;
    const gEls = [];
    level.graphemes.forEach(function (item, idx) {
      const box = document.createElement("div");
      box.className = "rd-graph-box" + (item.t === "d" ? " digraph" : "") + (idx <= activeIdx ? " lit" : "");
      const letter = document.createElement("div");
      letter.className = "rd-graph-text";
      letter.textContent = item.g;
      const btn = document.createElement("div");
      btn.className = "rd-sound-btn " + (item.t === "d" ? "dash" : "dot");
      box.appendChild(letter);
      box.appendChild(btn);
      box.addEventListener("click", function () {
        data.slider = idx;
        if (idx === level.graphemes.length - 1) data.blended = true;
        ctx.commit("select");
      });
      gEls.push(box);
      graphRow.appendChild(box);
    });
    wrap.appendChild(graphRow);

    // Tactile Blending Slider
    const sliderWrap = document.createElement("div");
    sliderWrap.className = "rd-slider-wrap";
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = String(level.graphemes.length * 10);
    slider.value = data.slider >= 0 ? String(Math.min(level.graphemes.length * 10, Math.round((data.slider + 1) * 10))) : "0";
    slider.className = "rd-blend-slider";
    slider.setAttribute("aria-label", "Blending slider");
    slider.addEventListener("input", function () {
      const v = Number(slider.value);
      const idx = Math.floor((v - 1) / 10);
      data.slider = idx;
      gEls.forEach(function (el, i) { el.classList.toggle("lit", i <= idx); });
      if (v >= level.graphemes.length * 8) {
        if (!data.blended) {
          data.blended = true;
          grid.classList.remove("obscured");
          if (revBtn) revBtn.hidden = true;
        }
      }
    });
    slider.addEventListener("change", function () {
      if (data.blended) {
        ctx.speak(level.speak_word, { lang: "en", voice: "clear", speed: 0.85 });
      }
    });
    sliderWrap.appendChild(slider);
    const sLbl = document.createElement("div");
    sLbl.className = "rd-slider-hint";
    sLbl.textContent = "👉 Slide to blend sounds!";
    sliderWrap.appendChild(sLbl);
    wrap.appendChild(sliderWrap);

    const revealed = !!data.blended || facts.solved;
    let revBtn = null;
    if (!revealed) {
      revBtn = document.createElement("button");
      revBtn.type = "button";
      revBtn.className = "rd-action-btn";
      revBtn.textContent = "👀 I read it — show pictures!";
      revBtn.addEventListener("click", function () {
        data.blended = true;
        ctx.commit("select");
      });
      wrap.appendChild(revBtn);
    }

    const grid = document.createElement("div");
    grid.className = "rd-choice-grid" + (revealed ? "" : " obscured");
    level.choices.forEach(function (ch) {
      const card = document.createElement("button");
      card.type = "button";
      const isPicked = data.chosen_art === ch.art;
      const isRight = ch.art === level.answer_art;
      card.className = "rd-choice-card" + (isPicked ? (isRight ? " choice-ok" : " choice-bad") : "");
      card.appendChild(makeArt(ch.art, 108));
      card.addEventListener("click", function () {
        if (!data.blended) {
          data.blended = true;
          ctx.commit("select");
          return;
        }
        data.chosen_art = ch.art;
        ctx.commit(isRight ? "ok" : "try", ch.art);
        if (isRight) ctx.speak(level.speak_word, { lang: "en", voice: "owl", speed: 0.9 });
      });
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  function renderEnMagicE(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const hasE = !!data.has_e;
    const baseArt = level.action === "add_e" ? level.base_art : level.target_art;
    const eArt = level.action === "add_e" ? level.target_art : level.base_art;
    const shownArt = hasE ? eArt : baseArt;
    const shownWord = hasE ? (level.action === "add_e" ? level.target_word : level.base_word) : (level.action === "add_e" ? level.base_word : level.target_word);

    const artCard = makeArtCard(shownArt, 140, function () {
      ctx.speak(shownWord, { lang: "en", voice: "clear", el: artCard });
    }, shownWord);
    if (hasE) artCard.classList.add("magic-glow");
    wrap.appendChild(artCard);

    // Split digraph word row with animated rainbow arc when Magic E is present
    const stageWord = document.createElement("div");
    stageWord.className = "rd-magic-stage" + (hasE ? " magic-on" : "");
    const arcSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    arcSvg.setAttribute("viewBox", "0 0 260 56");
    arcSvg.setAttribute("class", "rd-magic-arc");
    const arcPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    arcPath.setAttribute("d", "M 206 50 Q 130 2 76 48");
    arcPath.setAttribute("fill", "none");
    arcPath.setAttribute("stroke", "url(#magicGrad)");
    arcPath.setAttribute("stroke-width", "6");
    arcPath.setAttribute("stroke-linecap", "round");
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const lg = document.createElementNS("http://www.w3.org/2000/svg", "linearGradient");
    lg.setAttribute("id", "magicGrad");
    [["0%", "#f59f00"], ["50%", "#e64980"], ["100%", "#7950f2"]].forEach(function (stop) {
      const st = document.createElementNS("http://www.w3.org/2000/svg", "stop");
      st.setAttribute("offset", stop[0]);
      st.setAttribute("stop-color", stop[1]);
      lg.appendChild(st);
    });
    defs.appendChild(lg);
    arcSvg.appendChild(defs);
    arcSvg.appendChild(arcPath);
    stageWord.appendChild(arcSvg);

    const row = document.createElement("div");
    row.className = "rd-tile-row";
    const stem = (level.action === "add_e" ? level.base_word : level.target_word);
    stem.split("").forEach(function (ch, idx) {
      const tile = document.createElement("div");
      const isVowel = idx === level.vowel_index;
      tile.className = "rd-letter-tile" + (isVowel ? (hasE ? " magic-vowel-on" : " el-vowel") : " el-cons");
      tile.textContent = ch;
      row.appendChild(tile);
    });

    const eSlot = document.createElement("button");
    eSlot.type = "button";
    eSlot.className = "rd-letter-tile magic-e-slot" + (hasE ? " magic-e-active" : " pulse-slot");
    eSlot.textContent = hasE ? "e" : "+e";
    eSlot.addEventListener("click", function () {
      data.has_e = !data.has_e;
      const nextWord = data.has_e
        ? (level.action === "add_e" ? level.target_word : level.base_word)
        : (level.action === "add_e" ? level.base_word : level.target_word);
      const ok = (level.action === "add_e" ? data.has_e : !data.has_e);
      ctx.commit(ok ? "ok" : "place");
      ctx.speak(nextWord, { lang: "en", voice: "owl", speed: 0.9 });
    });
    row.appendChild(eSlot);
    stageWord.appendChild(row);
    wrap.appendChild(stageWord);

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "rd-magic-wand-btn draggable";
    toggleBtn.textContent = hasE ? "🪄 Remove Magic E" : "🪄 Snap Magic E ✨";
    const toggle = function () {
      eSlot.click();
    };
    ctx.attachDrag(toggleBtn, {
      makeGhost: function () { return makeChipGhost("e ✨", "magic-ghost"); },
      onDragMove: function (mev) {
        eSlot.classList.toggle("drop-hot", ctx.hitTestRect(mev.clientX, mev.clientY, eSlot.getBoundingClientRect(), 32));
      },
      onDrop: function (uev) {
        eSlot.classList.remove("drop-hot");
        if (ctx.hitTestRect(uev.clientX, uev.clientY, eSlot.getBoundingClientRect(), 48)) toggle();
      },
      onTap: toggle,
    });
    wrap.appendChild(toggleBtn);

    const tools = document.createElement("div");
    tools.className = "rd-audio-row";
    tools.appendChild(makeSpeakPill("🔊 " + level.base_word, level.speak_base, "en", "clear", 0.85, ctx));
    tools.appendChild(makeSpeakPill("✨ " + level.target_word, level.speak_target, "en", "owl", 0.88, ctx));
    wrap.appendChild(tools);
    return wrap;
  }

  function renderEnPatternBuild(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const artCard = makeArtCard(level.art, 134, function () {
      ctx.speak(level.speak_word, { lang: "en", voice: "clear", el: artCard });
    });
    wrap.appendChild(artCard);

    const wordRow = document.createElement("div");
    wordRow.className = "rd-tile-row";
    if (level.prefix) {
      const pre = document.createElement("div");
      pre.className = "rd-letter-tile el-cons";
      pre.textContent = level.prefix;
      wordRow.appendChild(pre);
    }
    const slot = document.createElement("div");
    slot.className = "rd-letter-tile team-slot" + (data.chosen ? (facts.solved ? " correct" : " wrong") : " pulse-slot");
    slot.textContent = data.chosen || "??";
    wordRow.appendChild(slot);
    if (level.suffix) {
      const suf = document.createElement("div");
      suf.className = "rd-letter-tile el-cons";
      suf.textContent = level.suffix;
      wordRow.appendChild(suf);
    }
    wrap.appendChild(wordRow);

    const tools = document.createElement("div");
    tools.className = "rd-audio-row";
    tools.appendChild(makeSpeakPill("🔊 Listen", level.speak_word, "en", "clear", 0.84, ctx));
    wrap.appendChild(tools);

    const tray = document.createElement("div");
    tray.className = "rd-option-tray";
    level.options.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isPicked = data.chosen === opt;
      btn.className = "rd-syl-tile draggable" + (isPicked ? (facts.solved ? " picked-ok" : " picked-bad") : "");
      btn.textContent = opt;
      const pick = function () {
        data.chosen = opt;
        ctx.commit(opt === level.answer ? "ok" : "try", opt);
        if (opt === level.answer) ctx.speak(level.speak_word, { lang: "en", voice: "owl", speed: 0.9 });
      };
      ctx.attachDrag(btn, {
        makeGhost: function () { return makeChipGhost(opt, "rd-syl-ghost"); },
        onDragMove: function (mev) {
          slot.classList.toggle("drop-hot", ctx.hitTestRect(mev.clientX, mev.clientY, slot.getBoundingClientRect(), 26));
        },
        onDrop: function (uev) {
          slot.classList.remove("drop-hot");
          if (ctx.hitTestRect(uev.clientX, uev.clientY, slot.getBoundingClientRect(), 34)) pick();
        },
        onTap: pick,
      });
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);
    return wrap;
  }

  function renderEnHeartWords(level, data, facts, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const artCard = makeArtCard(level.art, 124, function () {
      ctx.speak(level.word, { lang: "en", voice: "clear", el: artCard });
    });
    wrap.appendChild(artCard);

    const sent = document.createElement("div");
    sent.className = "rd-context-sentence";
    const shownWord = facts.solved ? level.word : "_____";
    sent.textContent = level.sentence_template.replace("___", shownWord);
    sent.appendChild(makeSpeakPill("🔊", level.speak_word, "en", "owl", 0.88, ctx, "mini"));
    wrap.appendChild(sent);

    const row = document.createElement("div");
    row.className = "rd-tile-row";
    let slotEl = null;
    level.parts.forEach(function (part, idx) {
      const box = document.createElement("div");
      const isTarget = idx === level.target_index;
      box.className = "rd-heart-box" + (part.heart ? " tricky" : " fair");
      if (part.heart) {
        const hb = document.createElement("span");
        hb.className = "rd-heart-badge";
        hb.textContent = "❤️";
        box.appendChild(hb);
      }
      const tile = document.createElement("div");
      if (isTarget) {
        tile.className = "rd-letter-tile team-slot" + (data.chosen ? (facts.solved ? " correct" : " wrong") : " pulse-slot");
        tile.textContent = data.chosen || "?";
        slotEl = tile;
      } else {
        tile.className = "rd-letter-tile " + (part.heart ? "heart-tile" : "el-cons");
        tile.textContent = part.g;
      }
      box.appendChild(tile);
      if (!part.heart) {
        const dot = document.createElement("span");
        dot.className = "rd-sound-btn " + (part.g.length > 1 ? "dash" : "dot");
        box.appendChild(dot);
      }
      row.appendChild(box);
    });
    wrap.appendChild(row);

    const tray = document.createElement("div");
    tray.className = "rd-option-tray";
    level.options.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isPicked = data.chosen === opt;
      btn.className = "rd-syl-tile heart-opt" + (isPicked ? (facts.solved ? " picked-ok" : " picked-bad") : "");
      btn.textContent = opt;
      const pick = function () {
        data.chosen = opt;
        ctx.commit(opt === level.answer ? "ok" : "try", opt);
        if (opt === level.answer) ctx.speak(level.speak_word, { lang: "en", voice: "owl", speed: 0.9 });
      };
      if (slotEl) {
        ctx.attachDrag(btn, {
          makeGhost: function () { return makeChipGhost(opt, "heart-ghost"); },
          onDragMove: function (mev) {
            slotEl.classList.toggle("drop-hot", ctx.hitTestRect(mev.clientX, mev.clientY, slotEl.getBoundingClientRect(), 24));
          },
          onDrop: function (uev) {
            slotEl.classList.remove("drop-hot");
            if (ctx.hitTestRect(uev.clientX, uev.clientY, slotEl.getBoundingClientRect(), 34)) pick();
          },
          onTap: pick,
        });
      } else {
        btn.addEventListener("click", pick);
      }
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);
    return wrap;
  }

  // -------------------------------------------------------------------
  // SHARED: CLUMSY BOT FIX (RU & EN)
  // -------------------------------------------------------------------
  function renderClumsyFix(level, data, facts, ctx) {
    const lang = level.lang || "en";
    const wrap = document.createElement("div");
    wrap.className = "rd-stage";

    const artCard = makeArtCard(level.art, 134, function () {
      ctx.speak(level.answer, { lang: lang, voice: "clear", el: artCard });
    });
    wrap.appendChild(artCard);

    const bubble = document.createElement("div");
    bubble.className = "rd-bot-bubble";
    const parts = level.sentence.split(level.wrong_word);
    bubble.appendChild(document.createTextNode(parts[0] || ""));
    const bug = document.createElement("span");
    bug.className = "rd-bug-word" + (facts.solved ? " fixed" : "");
    bug.textContent = facts.solved ? level.answer : (data.chosen_word || level.wrong_word);
    bubble.appendChild(bug);
    bubble.appendChild(document.createTextNode(parts[1] || ""));
    bubble.appendChild(makeSpeakPill("🔊", facts.solved ? level.speak_word : level.sentence, lang, "clumsy", 0.95, ctx, "mini"));
    wrap.appendChild(bubble);

    const tray = document.createElement("div");
    tray.className = "rd-option-tray";
    level.options.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isPicked = data.chosen_word === opt;
      btn.className = "rd-syl-tile" + (isPicked ? (facts.solved ? " picked-ok" : " picked-bad") : "");
      btn.textContent = opt;
      btn.addEventListener("click", function () {
        data.chosen_word = opt;
        const ok = opt === level.answer;
        ctx.commit(ok ? "ok" : "try", opt);
        if (ok) ctx.speak(level.speak_word, { lang: lang, voice: "owl", speed: 0.9 });
      });
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);
    return wrap;
  }

  // -------------------------------------------------------------------
  // SHARED: INTERACTIVE STORY SCENE (Reading-to-Do, RU & EN)
  // -------------------------------------------------------------------
  function renderReadDoScene(level, data, facts, ctx) {
    const lang = level.lang || "en";
    const isRu = lang === "ru";
    const wrap = document.createElement("div");
    wrap.className = "rd-stage rd-scene-stage";

    // Clickable word-by-word story/instruction card
    const card = document.createElement("div");
    card.className = "rd-story-card";
    const words = level.instruction.split(/\s+/);
    const wordsWrap = document.createElement("div");
    wordsWrap.className = "rd-story-words";
    words.forEach(function (w) {
      const clean = w.replace(new RegExp("[.,!?;:—«»()\"]", "g"), "");
      const wp = document.createElement("button");
      wp.type = "button";
      wp.className = "rd-word-pill";
      wp.textContent = w;
      wp.addEventListener("click", function () {
        ctx.speak(clean || w, { lang: lang, voice: "clear", speed: 0.85, el: wp });
      });
      wordsWrap.appendChild(wp);
    });
    card.appendChild(wordsWrap);
    card.appendChild(makeSpeakPill(isRu ? "🔊 Всё задание" : "🔊 Read story", level.instruction, lang, "owl", 0.9, ctx, "mini"));
    wrap.appendChild(card);

    // Interactive SVG backdrop + absolute-positioned overlay drop zones
    const sceneBox = document.createElement("div");
    sceneBox.className = "rd-scene-box";
    if (ILL() && ILL().renderSceneBackdrop) {
      sceneBox.appendChild(ILL().renderSceneBackdrop(level.scene, 560, 280));
    }

    const placed = data.placed || {};
    const zonesMap = {};
    const zoneOrder = Object.keys(level.zones || {});
    zoneOrder.forEach(function (zid) {
      const z = level.zones[zid];
      const zBtn = document.createElement("button");
      zBtn.type = "button";
      zBtn.className = "rd-zone-btn";
      zBtn.style.left = ((z.x / 560) * 100).toFixed(2) + "%";
      zBtn.style.top = ((z.y / 280) * 100).toFixed(2) + "%";
      const zLbl = document.createElement("span");
      zLbl.className = "rd-zone-lbl";
      zLbl.textContent = isRu ? z.label_ru : z.label_en;
      zBtn.appendChild(zLbl);

      // Show any items currently placed inside this zone
      const inZone = level.items.filter(function (it) { return placed[it.id] === zid; });
      if (inZone.length) {
        zBtn.classList.add("occupied");
        inZone.forEach(function (it) {
          const holder = document.createElement("div");
          holder.className = "rd-placed-item";
          holder.appendChild(makeArt(it.art, 56));
          holder.addEventListener("click", function (ev) {
            ev.stopPropagation();
            delete data.placed[it.id];
            ctx.commit("remove");
          });
          zBtn.appendChild(holder);
        });
      }

      zBtn.addEventListener("click", function () {
        if (ctx.getSelectedItem()) {
          data.placed[ctx.getSelectedItem()] = zid;
          ctx.setSelectedItem(null);
          ctx.commit("place");
        }
      });

      zonesMap[zid] = zBtn;
      sceneBox.appendChild(zBtn);
    });
    wrap.appendChild(sceneBox);

    // Draggable / tappable tray items
    const tray = document.createElement("div");
    tray.className = "rd-item-tray";
    level.items.forEach(function (it) {
      const isPlaced = !!placed[it.id];
      const btn = document.createElement("button");
      btn.type = "button";
      const isSel = ctx.getSelectedItem() === it.id;
      btn.className = "rd-item-card draggable" + (isPlaced ? " used" : "") + (isSel ? " selected" : "");
      btn.appendChild(makeArt(it.art, 60));
      const lbl = document.createElement("span");
      lbl.textContent = it.label;
      btn.appendChild(lbl);

      ctx.attachDrag(btn, {
        disabled: isPlaced,
        makeGhost: function () { return makeArtGhost(it.art, 68); },
        onDragMove: function (mev) {
          highlightZoneUnder(zonesMap, mev.clientX, mev.clientY);
        },
        onDrop: function (uev) {
          const zid = highlightZoneUnder(zonesMap, uev.clientX, uev.clientY);
          clearHot(Object.values(zonesMap));
          if (zid) {
            data.placed[it.id] = zid;
            ctx.setSelectedItem(null);
            ctx.commit("place");
          }
        },
        onTap: function () {
          if (isPlaced) {
            delete data.placed[it.id];
            ctx.commit("remove");
            return;
          }
          ctx.setSelectedItem(isSel ? null : it.id);
          ctx.commit("select");
        },
      });
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);
    return wrap;
  }

  // -------------------------------------------------------------------
  // PUBLIC ROUTER
  // -------------------------------------------------------------------
  function renderBoard(level, data, facts, ctx) {
    const k = level.kind;
    if (k === "ru_letter_hunt") return renderRuLetterHunt(level, data, facts, ctx);
    if (k === "ru_syllable_build") return renderRuSyllableBuild(level, data, facts, ctx);
    if (k === "ru_word_match") return renderRuWordMatch(level, data, facts, ctx);
    if (k === "ru_word_chain") return renderRuWordChain(level, data, facts, ctx);
    if (k === "ru_stress_hunt") return renderRuStressHunt(level, data, facts, ctx);
    if (k === "ru_clumsy_fix" || k === "en_clumsy_fix") return renderClumsyFix(level, data, facts, ctx);
    if (k === "en_sound_blend") return renderEnSoundBlend(level, data, facts, ctx);
    if (k === "en_magic_e") return renderEnMagicE(level, data, facts, ctx);
    if (k === "en_pattern_build") return renderEnPatternBuild(level, data, facts, ctx);
    if (k === "en_heart_words") return renderEnHeartWords(level, data, facts, ctx);
    if (k === "ru_read_do" || k === "en_read_do") return renderReadDoScene(level, data, facts, ctx);
    const fallback = document.createElement("div");
    fallback.textContent = "Unsupported reading level: " + k;
    return fallback;
  }

  function renderVaultDrawer(levels, doneSet, lang, ctx) {
    const isRu = lang === "ru";
    const card = document.createElement("div");
    card.className = "vault-card";
    const unlocked = levels.filter(function (l) { return doneSet.has(l.id); });
    const h = document.createElement("h3");
    h.textContent = isRu
      ? "📚 Моя коллекция слов (" + unlocked.length + " / " + levels.length + ")"
      : "📚 Word Discovery Vault (" + unlocked.length + " / " + levels.length + ")";
    card.appendChild(h);

    const grid = document.createElement("div");
    grid.className = "vault-grid";
    levels.forEach(function (lvl) {
      const wc = lvl.word_card;
      if (!wc) return;
      const open = doneSet.has(lvl.id);
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "vault-tile" + (open ? " open" : " locked");
      if (open) {
        tile.appendChild(makeArt(wc.art, 52));
        const w = document.createElement("span");
        w.className = "vault-word";
        w.textContent = wc.word;
        tile.appendChild(w);
        tile.title = wc.note || wc.word;
        tile.addEventListener("click", function () {
          ctx.speak(wc.speak || wc.word, { lang: lang, voice: "owl", speed: 0.9, el: tile });
        });
      } else {
        const q = document.createElement("span");
        q.className = "vault-q";
        q.textContent = "?";
        tile.appendChild(q);
        const n = document.createElement("span");
        n.className = "vault-num";
        n.textContent = "#" + lvl.short_title;
        tile.appendChild(n);
      }
      grid.appendChild(tile);
    });
    card.appendChild(grid);
    return card;
  }

  function getHelperText(level, selectedItem) {
    const k = level.kind;
    if (k === "ru_letter_hunt") return "Перетащи или нажми нужную букву. Синий — твёрдый, зелёный — мягкий, коралловый — гласный.";
    if (k === "ru_syllable_build") return "Перетащи склады в вагончики паровозика! Нажми на вагончик, чтобы убрать склад.";
    if (k === "ru_word_match") return "Сначала прочитай слово по складам, потом открой картинки!";
    if (k === "ru_word_chain") return "Нажми на нужную букву снизу, чтобы заменить подсвеченную букву.";
    if (k === "ru_stress_hunt") return "Нажми на гласную букву, чтобы переставить ударение и послушать слово!";
    if (k === "ru_clumsy_fix") return "Найди слово, которое исправит смешную ошибку Неуклюжего бота.";
    if (k === "ru_read_do") return selectedItem ? "Нажми на подсвеченное место на сцене!" : "Нажми на любое слово, чтобы услышать его. Перетащи картинки на сцену!";
    if (k === "en_sound_blend") return "Slide across the dots (1 letter) and dashes (2 letters), then pick the matching picture!";
    if (k === "en_magic_e") return "Drag or tap the glowing Magic E wand to hear the vowel transform!";
    if (k === "en_pattern_build") return "Drag or tap the vowel team that builds the word.";
    if (k === "en_heart_words") return "Regular letters have sound dots — remember only the ❤️ Heart letters!";
    if (k === "en_clumsy_fix") return "Tap the word that fixes Clumsy Bot's silly mistake.";
    if (k === "en_read_do") return selectedItem ? "Tap a glowing spot on the scene to place it!" : "Tap any story word to hear it. Drag items onto the scene!";
    return "";
  }

  function getLocalizedChrome(lang) {
    if (lang === "ru") {
      return {
        tierNames: {
          1: "Уровень 1 · Буквы",
          2: "Уровень 2 · Склады",
          3: "Уровень 3 · Цепочки",
          4: "Уровень 4 · Ударение",
          5: "Уровень 5 · Сцены",
        },
        levelLabel: "Уровень",
        parentTitle: "👨‍👧 Для родителей: ",
        next: "Дальше →",
        undo: "Назад",
        reset: "Заново",
        speakTitle: "Озвучить задание",
        vaultTitle: "Коллекция слов",
      };
    }
    return null;
  }

  function localizeFacts(level, data, facts) {
    if (!level || level.family !== "reading_ru") return facts;
    const k = level.kind;
    const ok = !!facts.solved;
    const out = Object.assign({}, facts);
    if (k === "ru_letter_hunt") {
      out.checks = [{ label: ok ? "Буква найдена!" : "Найди букву", ok: ok }];
      out.reason = ok ? "Молодец! Получилось слово " + level.word + "!" : "Послушай звук и попробуй ещё раз.";
    } else if (k === "ru_syllable_build") {
      const slots = (data && data.slots) || [];
      const target = level.target_syllables || [];
      const filled = slots.filter(function (s) { return !!s; }).length;
      out.checks = [
        { label: "Склады: " + filled + "/" + target.length, ok: filled === target.length },
        { label: ok ? "Слово собрано!" : "Проверь порядок", ok: ok },
      ];
      out.reason = ok ? "Отлично! Ты собрал слово " + level.word + "!" : "Сверь звуки каждого склада с рисунком.";
    } else if (k === "ru_word_match") {
      out.checks = [{ label: ok ? "Верная картинка!" : "Выбери картинку", ok: ok }];
      out.reason = ok ? "Точно! Это " + level.display_word + "!" : "Прочитай слово по складам ещё раз.";
    } else if (k === "ru_word_chain") {
      const cur = ((data && data.letters) || level.start_word.split("")).join("");
      out.checks = [{ label: ok ? "Готово: " + cur + "!" : cur + " → " + level.target_word, ok: ok }];
      out.reason = ok ? "Волшебство! " + level.start_word + " превратилось в " + level.target_word + "!" : "Замени подсвеченную букву!";
    } else if (k === "ru_clumsy_fix") {
      out.checks = [{ label: ok ? "Бот исправлен!" : "Почини подпись", ok: ok }];
      out.reason = ok ? "Ха-ха! Конечно, " + level.answer + "!" : "Сравни слово с картинкой.";
    } else if (k === "ru_stress_hunt") {
      out.checks = [{ label: ok ? "Верное ударение!" : "Выбери ударную", ok: ok }];
      out.reason = ok ? "Браво! Ударение совпало со смыслом!" : "Послушай оба варианта и найди нужную картинку.";
    } else if (k === "ru_read_do") {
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
      out.checks = [
        { label: "Верно: " + right + "/" + reqKeys.length, ok: right === reqKeys.length },
        { label: "Лишнее: " + extraWrong, ok: extraWrong === 0 },
      ];
      out.reason = ok ? "Ура! Всё расставлено точно по заданию!" : "Перечитай предложение — проверь места и лишние предметы.";
    }
    return out;
  }

  global.ReadingUI = {
    renderBoard: renderBoard,
    renderVaultDrawer: renderVaultDrawer,
    getHelperText: getHelperText,
    getLocalizedChrome: getLocalizedChrome,
    localizeFacts: localizeFacts,
  };
})(window);
