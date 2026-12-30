/* Logic Lab — Optional Accounts & Cloud Progress Sync
 * Plain global JS (no ES modules) exposing window.LogicAuth.
 *
 * - Guests play immediately with localStorage persistence.
 * - If `/api/config` is unreachable (e.g., local `play_home.py` or `file://`),
 *   auth controls stay hidden gracefully with zero errors.
 * - Supports optional Cloudflare Turnstile explicit rendering & reset on every
 *   submit attempt (single-use tokens).
 * - Merges guest + cloud progress non-destructively on Sign in / Sign up.
 */
(function (global) {
  "use strict";

  const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const SYNC_DEBOUNCE_MS = 1200;
  const MAX_LOG_ENTRIES = 200;

  let callbacks = {};
  let state = {
    available: false,
    initialized: false,
    turnstileSiteKey: "",
    user: null,
    syncStatus: "idle", // "idle" | "saving" | "saved" | "error"
    lastError: "",
  };

  let syncTimer = null;
  let pendingSnapshot = null;
  let turnstileLoadPromise = null;
  let activeModalEl = null;
  let activeWidgetId = null;
  let activeTurnstileToken = "";
  let savedTimer = null;

  function notifyChange() {
    if (callbacks.onStateChange) callbacks.onStateChange(getPublicState());
  }

  function getPublicState() {
    return {
      available: state.available,
      initialized: state.initialized,
      user: state.user ? { id: state.user.id, username: state.user.username } : null,
      syncStatus: state.syncStatus,
      lastError: state.lastError,
    };
  }

  function isAvailable() {
    return state.available;
  }

  function isSignedIn() {
    return !!(state.user && state.user.id);
  }

  function getUser() {
    return state.user ? { id: state.user.id, username: state.user.username } : null;
  }

  function getSyncStatus() {
    return state.syncStatus;
  }

  function hasGuestProgress(snap) {
    if (!snap || typeof snap !== "object") return false;
    if (Array.isArray(snap.doneIds) && snap.doneIds.length > 0) return true;
    if (Array.isArray(snap.solvedLog) && snap.solvedLog.length > 0) return true;
    const r = snap.rewards;
    if (r && typeof r === "object") {
      if ((Number(r.totalStars) || 0) > 0) return true;
      if ((Number(r.totalSolved) || 0) > 0) return true;
      if (r.unlockedAchievements && Object.keys(r.unlockedAchievements).length > 0) return true;
    }
    return false;
  }

  function mergeDailyStars(a, b) {
    const out = {};
    const keys = new Set([].concat(Object.keys(a || {}), Object.keys(b || {})));
    keys.forEach(function (dk) {
      const ea = (a && a[dk]) || {};
      const eb = (b && b[dk]) || {};
      const mods = {};
      const mKeys = new Set([].concat(Object.keys(ea.modules || {}), Object.keys(eb.modules || {})));
      mKeys.forEach(function (mk) {
        mods[mk] = Math.max(Number((ea.modules && ea.modules[mk]) || 0), Number((eb.modules && eb.modules[mk]) || 0));
      });
      out[dk] = {
        stars: Math.max(Number(ea.stars) || 0, Number(eb.stars) || 0),
        solved: Math.max(Number(ea.solved) || 0, Number(eb.solved) || 0),
        modules: mods,
      };
    });
    return out;
  }

  function mergeModuleCounts(a, b) {
    const out = {};
    const keys = new Set([].concat(Object.keys(a || {}), Object.keys(b || {})));
    keys.forEach(function (k) {
      out[k] = Math.max(Number((a && a[k]) || 0), Number((b && b[k]) || 0));
    });
    return out;
  }

  function mergeAchievements(a, b) {
    const out = {};
    const keys = new Set([].concat(Object.keys(a || {}), Object.keys(b || {})));
    keys.forEach(function (k) {
      const va = a && a[k];
      const vb = b && b[k];
      if (va && vb) {
        out[k] = String(va) <= String(vb) ? va : vb;
      } else {
        out[k] = va || vb;
      }
    });
    return out;
  }

  function mergeProgress(localSnap, remoteSnap) {
    if (!remoteSnap || typeof remoteSnap !== "object") return localSnap;
    if (!localSnap || typeof localSnap !== "object") return remoteSnap;

    const doneSet = new Set([].concat(
      Array.isArray(remoteSnap.doneIds) ? remoteSnap.doneIds : [],
      Array.isArray(localSnap.doneIds) ? localSnap.doneIds : [],
    ));

    const logById = new Map();
    const combinedLogs = [].concat(
      Array.isArray(remoteSnap.solvedLog) ? remoteSnap.solvedLog : [],
      Array.isArray(localSnap.solvedLog) ? localSnap.solvedLog : [],
    );
    combinedLogs.forEach(function (entry) {
      if (!entry || typeof entry !== "object" || !entry.id) return;
      const prev = logById.get(entry.id);
      if (!prev || String(entry.solvedAt || "") > String(prev.solvedAt || "")) {
        logById.set(entry.id, entry);
      }
    });
    const mergedLog = Array.from(logById.values())
      .sort(function (x, y) {
        return String(y.solvedAt || "").localeCompare(String(x.solvedAt || ""));
      })
      .slice(0, MAX_LOG_ENTRIES);

    const ra = (localSnap.rewards && typeof localSnap.rewards === "object") ? localSnap.rewards : {};
    const rb = (remoteSnap.rewards && typeof remoteSnap.rewards === "object") ? remoteSnap.rewards : {};

    const msSet = new Set([].concat(
      Array.isArray(rb.claimedMilestones) ? rb.claimedMilestones.map(Number) : [],
      Array.isArray(ra.claimedMilestones) ? ra.claimedMilestones.map(Number) : [],
    ).filter(function (n) { return Number.isFinite(n); }));

    const dateA = String(ra.segmentDate || "");
    const dateB = String(rb.segmentDate || "");
    let segDate = dateB || dateA;
    let segCounts = {};
    if (dateA > dateB) {
      segDate = dateA;
      segCounts = Object.assign({}, ra.segmentCounts || {});
    } else if (dateB > dateA) {
      segDate = dateB;
      segCounts = Object.assign({}, rb.segmentCounts || {});
    } else {
      segCounts = mergeModuleCounts(ra.segmentCounts, rb.segmentCounts);
    }

    const vA = Number(ra.achVersion) || 1;
    const vB = Number(rb.achVersion) || 1;
    const maxV = Math.max(vA, vB);
    const achA = vA === maxV ? ra.unlockedAchievements : {};
    const achB = vB === maxV ? rb.unlockedAchievements : {};
    const unseenA = vA === maxV ? (Number(ra.unseenAchCount) || 0) : 0;
    const unseenB = vB === maxV ? (Number(rb.unseenAchCount) || 0) : 0;

    const mergedRewards = Object.assign({}, rb, ra, {
      achVersion: maxV,
      totalStars: Math.max(Number(ra.totalStars) || 0, Number(rb.totalStars) || 0),
      totalSolved: Math.max(Number(ra.totalSolved) || 0, Number(rb.totalSolved) || 0),
      maxTier: Math.max(Number(ra.maxTier) || 0, Number(rb.maxTier) || 0),
      tier5Solved: Math.max(Number(ra.tier5Solved) || 0, Number(rb.tier5Solved) || 0),
      noResetStreak: Math.max(Number(ra.noResetStreak) || 0, Number(rb.noResetStreak) || 0),
      bestNoResetStreak: Math.max(Number(ra.bestNoResetStreak) || 0, Number(rb.bestNoResetStreak) || 0),
      clumsyFixes: Math.max(Number(ra.clumsyFixes) || 0, Number(rb.clumsyFixes) || 0),
      solvedSudoku9x9: !!(ra.solvedSudoku9x9 || rb.solvedSudoku9x9),
      sudoku9x9Count: Math.max(Number(ra.sudoku9x9Count) || 0, Number(rb.sudoku9x9Count) || 0),
      unseenAchCount: Math.max(unseenA, unseenB),
      dailyStars: mergeDailyStars(ra.dailyStars, rb.dailyStars),
      moduleCounts: mergeModuleCounts(ra.moduleCounts, rb.moduleCounts),
      unlockedAchievements: mergeAchievements(achA, achB),
      claimedMilestones: Array.from(msSet).sort(function (x, y) { return x - y; }),
      segmentDate: segDate,
      segmentCounts: segCounts,
    });

    const prefs = Object.assign(
      { theme: "dark", sound: true },
      remoteSnap.prefs || {},
      localSnap.prefs || {},
    );

    return {
      v: 1,
      doneIds: Array.from(doneSet),
      solvedLog: mergedLog,
      rewards: mergedRewards,
      prefs: prefs,
    };
  }

  function loadTurnstileScript() {
    if (!state.turnstileSiteKey) return Promise.resolve(false);
    if (global.turnstile && typeof global.turnstile.render === "function") {
      return Promise.resolve(true);
    }
    if (turnstileLoadPromise) return turnstileLoadPromise;
    turnstileLoadPromise = new Promise(function (resolve) {
      const s = document.createElement("script");
      s.src = TURNSTILE_SCRIPT_URL;
      s.async = true;
      s.defer = true;
      s.onload = function () { resolve(true); };
      s.onerror = function () {
        turnstileLoadPromise = null;
        resolve(false);
      };
      document.head.appendChild(s);
    });
    return turnstileLoadPromise;
  }

  function cleanupTurnstileWidget() {
    activeTurnstileToken = "";
    if (activeWidgetId !== null && global.turnstile && typeof global.turnstile.remove === "function") {
      try { global.turnstile.remove(activeWidgetId); } catch (_) {}
    }
    activeWidgetId = null;
  }

  function resetTurnstileWidget() {
    activeTurnstileToken = "";
    if (activeWidgetId !== null && global.turnstile && typeof global.turnstile.reset === "function") {
      try { global.turnstile.reset(activeWidgetId); } catch (_) {}
    }
  }

  function renderTurnstileInto(container, action, errorEl) {
    cleanupTurnstileWidget();
    if (!container) return;
    container.innerHTML = "";
    if (!state.turnstileSiteKey) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    loadTurnstileScript().then(function (ok) {
      if (!ok || !container.isConnected || !global.turnstile) {
        if (errorEl) errorEl.textContent = "Could not load bot verification. Check your connection.";
        return;
      }
      const theme = (document.documentElement.dataset.theme === "light") ? "light" : "dark";
      try {
        activeWidgetId = global.turnstile.render(container, {
          sitekey: state.turnstileSiteKey,
          action: action,
          theme: theme,
          size: (global.innerWidth && global.innerWidth < 360) ? "compact" : "normal",
          callback: function (token) {
            activeTurnstileToken = token || "";
          },
          "expired-callback": function () {
            activeTurnstileToken = "";
          },
          "error-callback": function () {
            activeTurnstileToken = "";
          },
        });
      } catch (_) {}
    });
  }

  function pushProgressNow(snapshot, useKeepalive) {
    if (!isSignedIn() || !snapshot) return Promise.resolve(false);
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (savedTimer) {
      clearTimeout(savedTimer);
      savedTimer = null;
    }
    pendingSnapshot = null;
    state.syncStatus = "saving";
    notifyChange();

    const body = JSON.stringify({ progress: snapshot });
    return fetch("/api/progress", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: body,
      keepalive: !!useKeepalive,
    })
      .then(function (res) {
        if (res.status === 401) {
          state.user = null;
          state.syncStatus = "idle";
          notifyChange();
          return false;
        }
        if (!res.ok) throw new Error("sync failed");
        state.syncStatus = "saved";
        notifyChange();
        savedTimer = setTimeout(function () {
          if (state.syncStatus === "saved") {
            state.syncStatus = "idle";
            notifyChange();
          }
        }, 2500);
        return true;
      })
      .catch(function () {
        state.syncStatus = "error";
        notifyChange();
        return false;
      });
  }

  function scheduleSync(snapshot) {
    if (!isSignedIn() || !snapshot) return;
    pendingSnapshot = snapshot;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(function () {
      syncTimer = null;
      if (pendingSnapshot) pushProgressNow(pendingSnapshot, false);
    }, SYNC_DEBOUNCE_MS);
  }

  function flushSync() {
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (pendingSnapshot && isSignedIn()) {
      pushProgressNow(pendingSnapshot, true);
    }
  }

  function closeModal() {
    cleanupTurnstileWidget();
    document.removeEventListener("keydown", onModalKey);
    if (activeModalEl && activeModalEl.parentNode) {
      activeModalEl.parentNode.removeChild(activeModalEl);
    }
    activeModalEl = null;
  }

  function onModalKey(ev) {
    if (ev.key === "Escape") closeModal();
  }

  function openModal(initialMode) {
    if (!state.available) return;
    closeModal();

    let mode = initialMode === "signup" ? "signup" : "signin";
    let submitting = false;

    const backdrop = document.createElement("div");
    backdrop.className = "auth-modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");

    const modal = document.createElement("div");
    modal.className = "auth-modal";

    const head = document.createElement("div");
    head.className = "auth-modal-head";
    const title = document.createElement("h2");
    title.className = "auth-modal-title";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "auth-close-btn";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", closeModal);
    head.appendChild(title);
    head.appendChild(closeBtn);

    const tabs = document.createElement("div");
    tabs.className = "auth-tabs";
    const tabIn = document.createElement("button");
    tabIn.type = "button";
    tabIn.className = "auth-tab";
    tabIn.textContent = "Sign in";
    const tabUp = document.createElement("button");
    tabUp.type = "button";
    tabUp.className = "auth-tab";
    tabUp.textContent = "Sign up";
    tabs.appendChild(tabIn);
    tabs.appendChild(tabUp);

    const hint = document.createElement("p");
    hint.className = "auth-hint";

    const form = document.createElement("form");
    form.className = "auth-form";

    const userField = document.createElement("label");
    userField.className = "auth-field";
    const userLbl = document.createElement("span");
    userLbl.textContent = "Username";
    const userInput = document.createElement("input");
    userInput.type = "text";
    userInput.name = "username";
    userInput.required = true;
    userInput.minLength = 3;
    userInput.maxLength = 24;
    userInput.autocomplete = "username";
    userInput.autocapitalize = "none";
    userInput.spellcheck = false;
    userInput.placeholder = "e.g. clever_fox";
    userField.appendChild(userLbl);
    userField.appendChild(userInput);

    const passField = document.createElement("label");
    passField.className = "auth-field";
    const passLbl = document.createElement("span");
    passLbl.textContent = "Password";
    const passInput = document.createElement("input");
    passInput.type = "password";
    passInput.name = "password";
    passInput.required = true;
    passInput.minLength = 6;
    passInput.maxLength = 128;
    passInput.placeholder = "At least 6 characters";
    passField.appendChild(passLbl);
    passField.appendChild(passInput);

    const tsWrap = document.createElement("div");
    tsWrap.className = "auth-turnstile-wrap";

    const errEl = document.createElement("div");
    errEl.className = "auth-error";
    errEl.setAttribute("role", "alert");

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.className = "auth-submit-btn";

    form.appendChild(userField);
    form.appendChild(passField);
    form.appendChild(tsWrap);
    form.appendChild(errEl);
    form.appendChild(submitBtn);

    modal.appendChild(head);
    modal.appendChild(tabs);
    modal.appendChild(hint);
    modal.appendChild(form);
    backdrop.appendChild(modal);

    function syncModeUI() {
      const isUp = mode === "signup";
      tabIn.classList.toggle("active", !isUp);
      tabUp.classList.toggle("active", isUp);
      title.textContent = isUp ? "Create Account" : "Sign In";
      passInput.autocomplete = isUp ? "new-password" : "current-password";
      submitBtn.textContent = isUp ? "Create account & save progress" : "Sign in";
      hint.textContent = isUp
        ? "No email needed! Pick a name (3–24 letters/numbers, _ . -) and a password (6+ chars). Current stars will be saved automatically."
        : "Sign in to load your saved stars, calendar, and medals on any device.";
      errEl.textContent = "";
      renderTurnstileInto(tsWrap, mode, errEl);
    }

    tabIn.addEventListener("click", function () {
      if (mode !== "signin" && !submitting) { mode = "signin"; syncModeUI(); }
    });
    tabUp.addEventListener("click", function () {
      if (mode !== "signup" && !submitting) { mode = "signup"; syncModeUI(); }
    });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (submitting) return;
      errEl.textContent = "";

      const username = userInput.value.trim();
      const password = passInput.value;
      if (state.turnstileSiteKey && !activeTurnstileToken) {
        errEl.textContent = "Please wait for the verification check to finish.";
        return;
      }

      submitting = true;
      submitBtn.disabled = true;
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/signin";
      const localSnap = callbacks.getSnapshot ? callbacks.getSnapshot() : null;
      const payload = {
        username: username,
        password: password,
        "cf-turnstile-response": activeTurnstileToken,
      };
      if (mode === "signup" && hasGuestProgress(localSnap)) {
        payload.progress = localSnap;
      }

      fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            return { ok: res.ok, data: data };
          });
        })
        .then(function (out) {
          if (!out.ok) {
            errEl.textContent = out.data.error || "Something went wrong. Please try again.";
            resetTurnstileWidget();
            return;
          }

          state.user = out.data.user;
          const remoteSnap = out.data.progress || null;
          let finalSnap = remoteSnap;
          let needsPush = false;

          if (mode === "signin" && hasGuestProgress(localSnap)) {
            finalSnap = mergeProgress(localSnap, remoteSnap);
            needsPush = true;
          } else if (mode === "signup") {
            finalSnap = remoteSnap || localSnap;
          }

          if (finalSnap && callbacks.applySnapshot) {
            callbacks.applySnapshot(finalSnap);
          }

          closeModal();
          notifyChange();
          if (needsPush && finalSnap) {
            pushProgressNow(finalSnap, false);
          }
        })
        .catch(function () {
          errEl.textContent = "Network error. Please check your connection and retry.";
          resetTurnstileWidget();
        })
        .finally(function () {
          submitting = false;
          submitBtn.disabled = false;
        });
    });

    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) closeModal();
    });

    activeModalEl = backdrop;
    document.body.appendChild(backdrop);
    document.addEventListener("keydown", onModalKey);
    syncModeUI();
    setTimeout(function () { userInput.focus(); }, 30);
  }

  function signOut() {
    if (!state.available) return Promise.resolve();
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    pendingSnapshot = null;
    return fetch("/api/auth/signout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .catch(function () {})
      .finally(function () {
        state.user = null;
        state.syncStatus = "idle";
        if (callbacks.onSignedOut) callbacks.onSignedOut();
        notifyChange();
      });
  }

  function init(opts) {
    callbacks = opts || {};
    if (typeof fetch !== "function" || global.location.protocol === "file:") {
      state.initialized = true;
      state.available = false;
      return Promise.resolve(getPublicState());
    }

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushSync();
    });
    global.addEventListener("pagehide", flushSync);

    return fetch("/api/config", { cache: "no-store", credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) return null;
        return r.json();
      })
      .then(function (cfg) {
        if (!cfg || !cfg.authEnabled) {
          state.available = false;
          state.initialized = true;
          return null;
        }
        state.available = true;
        state.turnstileSiteKey = String(cfg.turnstileSiteKey || "");
        return fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" })
          .then(function (r) { return r.ok ? r.json() : null; });
      })
      .then(function (me) {
        if (me && me.authenticated && me.user) {
          state.user = me.user;
          const localSnap = callbacks.getSnapshot ? callbacks.getSnapshot() : null;
          if (me.progress) {
            const merged = hasGuestProgress(localSnap) ? mergeProgress(localSnap, me.progress) : me.progress;
            if (callbacks.applySnapshot) callbacks.applySnapshot(merged);
            if (hasGuestProgress(localSnap)) {
              const localStr = JSON.stringify(me.progress);
              const mergedStr = JSON.stringify(merged);
              if (localStr !== mergedStr) {
                pushProgressNow(merged, false);
              }
            }
          } else if (hasGuestProgress(localSnap)) {
            pushProgressNow(localSnap, false);
          }
        }
        state.initialized = true;
        notifyChange();
        return getPublicState();
      })
      .catch(function () {
        state.available = false;
        state.initialized = true;
        notifyChange();
        return getPublicState();
      });
  }

  global.LogicAuth = {
    init: init,
    isAvailable: isAvailable,
    isSignedIn: isSignedIn,
    getUser: getUser,
    getSyncStatus: getSyncStatus,
    getState: getPublicState,
    openModal: openModal,
    closeModal: closeModal,
    signOut: signOut,
    scheduleSync: scheduleSync,
    flushSync: flushSync,
    mergeProgress: mergeProgress,
  };
})(window);
