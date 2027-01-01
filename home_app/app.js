/* Logic Lab Home App UI Controller (Pure Vanilla JS, 100% English, 100% offline) */
(function () {
  "use strict";

  const E = window.HomeEngine;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const STORAGE_KEY = "logic_lab_done_v3";

  const TIER_NAMES = {
    1: "Tier 1 · Warmup",
    2: "Tier 2 · Explorer",
    3: "Tier 3 · Thinker",
    4: "Tier 4 · Challenger",
    5: "Tier 5 · Master",
  };

  // -------------------------------------------------------------------
  // Theme manager (Dark by default, instant Light/Dark toggle)
  // -------------------------------------------------------------------
  const THEME_KEY = "logic_lab_theme_v1";
  function getTheme() {
    if (document.documentElement.dataset.theme) return document.documentElement.dataset.theme;
    try {
      return localStorage.getItem(THEME_KEY) || "dark";
    } catch (_) {
      return "dark";
    }
  }
  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    const meta = document.getElementById("theme-color-meta");
    if (meta) meta.setAttribute("content", next === "light" ? "#faf8f4" : "#13161f");
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {}
  }
  applyTheme(getTheme());

  // -------------------------------------------------------------------
  // PWA controller (Service Worker, install prompt, offline voiceover)
  // -------------------------------------------------------------------
  const PWA = {
    AUDIO_CACHE_NAME: "logic-lab-audio-v1",
    deferredPrompt: null,
    installed: false,
    swReady: false,
    audioTotal: 0,
    audioCached: 0,
    audioCaching: false,
    installModalEl: null,
    isStandalone: function () {
      if (this.installed) return true;
      try {
        if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
      } catch (_) {}
      return window.navigator && window.navigator.standalone === true;
    },
    isIOS: function () {
      const nav = window.navigator || {};
      const ua = String(nav.userAgent || "");
      if (/iPad|iPhone|iPod/.test(ua)) return true;
      return nav.platform === "MacIntel" && (nav.maxTouchPoints || 0) > 1;
    },
    getAudioUrls: function () {
      const manifest = window.AUDIO_MANIFEST;
      if (!manifest || typeof manifest !== "object") return [];
      const seen = new Set();
      Object.keys(manifest).forEach(function (k) {
        const rel = manifest[k];
        if (typeof rel === "string" && rel.length > 0) seen.add(rel);
      });
      return Array.from(seen);
    },
    canCacheAudio: function () {
      return !!(
        window.isSecureContext &&
        "serviceWorker" in navigator &&
        "caches" in window &&
        this.audioTotal > 0
      );
    },
    isAudioReady: function () {
      return this.audioTotal > 0 && this.audioCached >= this.audioTotal;
    },
    refreshAudioStatus: function () {
      if (!this.canCacheAudio()) return Promise.resolve();
      const urls = this.getAudioUrls();
      this.audioTotal = urls.length;
      return window.caches.open(this.AUDIO_CACHE_NAME)
        .then(function (cache) {
          return cache.keys().then(function (keys) {
            const cachedPaths = new Set();
            keys.forEach(function (req) {
              try {
                cachedPaths.add(new URL(req.url).pathname);
              } catch (_) {}
            });
            let count = 0;
            urls.forEach(function (rel) {
              try {
                if (cachedPaths.has(new URL(rel, window.location.href).pathname)) count++;
              } catch (_) {}
            });
            PWA.audioCached = count;
            if (state.activePanel === "menu") updateAudioCacheInPlace();
          });
        })
        .catch(function () {});
    },
    init: function () {
      this.audioTotal = this.getAudioUrls().length;

      window.addEventListener("beforeinstallprompt", function (ev) {
        ev.preventDefault();
        PWA.deferredPrompt = ev;
        if (state.activePanel === "menu") render();
      });

      window.addEventListener("appinstalled", function () {
        PWA.deferredPrompt = null;
        PWA.installed = true;
        PWA.closeInstallGuide();
        if (state.activePanel === "menu") render();
      });

      if (!window.isSecureContext || !("serviceWorker" in navigator)) return;

      navigator.serviceWorker.addEventListener("message", function (ev) {
        const data = ev.data;
        if (!data || data.type !== "AUDIO_CACHE_PROGRESS") return;
        PWA.audioCached = Number(data.cached) || 0;
        PWA.audioTotal = Number(data.total) || PWA.audioTotal;
        PWA.audioCaching = !data.done;
        if (state.activePanel === "menu") updateAudioCacheInPlace();
      });

      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
        .then(function () {
          PWA.swReady = true;
          return PWA.refreshAudioStatus();
        })
        .catch(function () {});
    },
    closeInstallGuide: function () {
      document.removeEventListener("keydown", this._onGuideKey);
      if (this.installModalEl && this.installModalEl.parentNode) {
        this.installModalEl.parentNode.removeChild(this.installModalEl);
      }
      this.installModalEl = null;
    },
    _onGuideKey: function (ev) {
      if (ev.key === "Escape") PWA.closeInstallGuide();
    },
    openInstallGuide: function () {
      this.closeInstallGuide();
      const ios = this.isIOS();
      const backdrop = document.createElement("div");
      backdrop.className = "auth-modal-backdrop";
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");

      const modal = document.createElement("div");
      modal.className = "auth-modal pwa-install-modal";

      const head = document.createElement("div");
      head.className = "auth-modal-head";
      const title = document.createElement("h2");
      title.className = "auth-modal-title";
      title.textContent = "Install Logic Lab";
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "auth-close-btn";
      closeBtn.setAttribute("aria-label", "Close");
      closeBtn.textContent = "✕";
      closeBtn.addEventListener("click", function () { PWA.closeInstallGuide(); });
      head.appendChild(title);
      head.appendChild(closeBtn);

      const hint = document.createElement("p");
      hint.className = "auth-hint";
      hint.textContent = ios
        ? "Add Logic Lab to your Home Screen for full-screen, offline play — free forever."
        : "Install Logic Lab from your browser menu for full-screen, offline play — free forever.";

      const steps = document.createElement("div");
      steps.className = "pwa-steps";
      const list = ios
        ? [
            "Open this page in Safari on your iPhone or iPad.",
            "Tap the Share button (square with an arrow pointing up).",
            "Scroll down and tap Add to Home Screen, then tap Add.",
          ]
        : [
            "Open your browser menu (⋮ or ⋯).",
            "Choose Install app or Add to Home screen.",
            "Launch Logic Lab straight from your home screen.",
          ];
      list.forEach(function (txt, idx) {
        const row = document.createElement("div");
        row.className = "pwa-step";
        const num = document.createElement("span");
        num.className = "pwa-step-num";
        num.textContent = String(idx + 1);
        const label = document.createElement("span");
        label.textContent = txt;
        row.appendChild(num);
        row.appendChild(label);
        steps.appendChild(row);
      });

      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "auth-submit-btn";
      okBtn.textContent = "Got it";
      okBtn.addEventListener("click", function () { PWA.closeInstallGuide(); });

      modal.appendChild(head);
      modal.appendChild(hint);
      modal.appendChild(steps);
      modal.appendChild(okBtn);
      backdrop.appendChild(modal);
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) PWA.closeInstallGuide();
      });

      this.installModalEl = backdrop;
      document.body.appendChild(backdrop);
      document.addEventListener("keydown", this._onGuideKey);
    },
    promptInstall: function () {
      const ev = this.deferredPrompt;
      if (ev && typeof ev.prompt === "function") {
        this.deferredPrompt = null;
        try {
          ev.prompt();
          if (ev.userChoice && typeof ev.userChoice.then === "function") {
            ev.userChoice
              .then(function (choice) {
                if (choice && choice.outcome === "accepted") PWA.installed = true;
                render();
              })
              .catch(function () { render(); });
          }
        } catch (_) {
          this.openInstallGuide();
        }
        return;
      }
      this.openInstallGuide();
    },
    cacheAllAudio: function () {
      if (!this.canCacheAudio() || this.audioCaching) return;
      const urls = this.getAudioUrls();
      if (!urls.length) return;
      this.audioTotal = urls.length;
      this.audioCaching = true;
      render();
      navigator.serviceWorker.ready
        .then(function (reg) {
          const target = reg.active || navigator.serviceWorker.controller;
          if (!target) {
            PWA.audioCaching = false;
            render();
            return;
          }
          target.postMessage({ type: "CACHE_AUDIO", urls: urls });
        })
        .catch(function () {
          PWA.audioCaching = false;
          render();
        });
    },
  };

  function getSyncLabel(syncSt) {
    if (syncSt === "saving") return "Saving progress…";
    if (syncSt === "saved") return "Progress synced";
    if (syncSt === "error") return "Sync error (saved locally)";
    return "Cloud sync active";
  }

  function updateSyncStatusInPlace(syncSt) {
    const dot = document.querySelector("[data-sync-dot='1']");
    const txt = document.querySelector("[data-sync-text='1']");
    if (dot) dot.className = "auth-sync-dot " + (syncSt || "idle");
    if (txt) txt.textContent = getSyncLabel(syncSt || "idle");
  }

  function updateAudioCacheInPlace() {
    const btn = document.querySelector("[data-audio-cache-btn='1']");
    const badge = document.querySelector("[data-audio-cache-badge='1']");
    if (!btn || !badge) {
      if (state.activePanel === "menu") render();
      return;
    }
    const ready = PWA.isAudioReady();
    btn.disabled = ready || PWA.audioCaching;
    if (ready) {
      badge.className = "pop-toggle ready";
      badge.textContent = "Ready ✓";
    } else if (PWA.audioCaching || PWA.audioCached > 0) {
      badge.className = "pop-count";
      badge.textContent = PWA.audioCached + "/" + PWA.audioTotal;
    } else {
      badge.className = "pop-toggle";
      badge.textContent = "Save";
    }
  }

  // -------------------------------------------------------------------
  // Warm Montessori tactile sound synthesizer (Web Audio API, offline)
  // -------------------------------------------------------------------
  const SOUND_KEY = "logic_lab_sound_v1";
  let initialSound = true;
  try {
    const storedSound = localStorage.getItem(SOUND_KEY);
    if (storedSound === "0") initialSound = false;
  } catch (_) {}

  const SoundFX = {
    enabled: initialSound,
    ctx: null,
    noiseBuf: null,
    setEnabled: function (on) {
      this.enabled = !!on;
      try {
        localStorage.setItem(SOUND_KEY, this.enabled ? "1" : "0");
      } catch (_) {}
    },
    ensure: function () {
      if (!this.enabled) return null;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(function () {});
        }
        return this.ctx;
      } catch (_) {
        return null;
      }
    },
    getNoiseBuffer: function (ctx) {
      if (this.noiseBuf) return this.noiseBuf;
      const len = Math.floor(ctx.sampleRate * 0.12);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = buf;
      return buf;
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
        if (endFreq && endFreq > 0) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
        }
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.08), now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.025);
      } catch (_) {}
    },
    noise: function (dur, freq, vol, delay) {
      const ctx = this.ensure();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + (delay || 0);
        const src = ctx.createBufferSource();
        src.buffer = this.getNoiseBuffer(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(freq || 1200, now);
        filter.Q.setValueAtTime(2.2, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.04), now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + dur + 0.02);
      } catch (_) {}
    },
    click: function () {
      const f = 460 + Math.random() * 40;
      this.tone(f, 0.055, "triangle", 0.05, 0, f * 0.85);
      this.noise(0.022, 1600, 0.022, 0);
    },
    select: function () {
      this.tone(520, 0.05, "sine", 0.04, 0, 560);
    },
    place: function () {
      this.tone(220, 0.08, "triangle", 0.075, 0, 170);
      this.tone(560, 0.09, "sine", 0.06, 0.01, 610);
    },
    stickPlace: function () {
      this.tone(220, 0.075, "triangle", 0.08, 0, 165);
      this.tone(560, 0.085, "sine", 0.06, 0.008, 620);
      this.noise(0.025, 1300, 0.028, 0);
    },
    remove: function () {
      this.tone(430, 0.09, "sine", 0.055, 0, 260);
    },
    stickRemove: function () {
      this.tone(430, 0.085, "triangle", 0.055, 0, 250);
      this.noise(0.024, 950, 0.02, 0);
    },
    stickPick: function () {
      this.tone(370, 0.075, "triangle", 0.055, 0, 540);
      this.noise(0.018, 1800, 0.018, 0);
    },
    tileOn: function () {
      this.tone(520, 0.095, "sine", 0.065, 0, 760);
      this.tone(780, 0.07, "triangle", 0.025, 0.02, 920);
    },
    tileOff: function () {
      this.tone(400, 0.085, "sine", 0.05, 0, 250);
    },
    nav: function () {
      this.tone(440, 0.065, "triangle", 0.045, 0, 480);
      this.tone(554, 0.085, "sine", 0.045, 0.045, 587);
    },
    drawer: function () {
      this.tone(340, 0.085, "sine", 0.045, 0, 460);
    },
    undo: function () {
      this.tone(520, 0.1, "sine", 0.05, 0, 350);
    },
    reset: function () {
      this.tone(494, 0.07, "triangle", 0.045, 0, 440);
      this.tone(415, 0.07, "triangle", 0.04, 0.055, 370);
      this.tone(330, 0.095, "sine", 0.045, 0.11, 290);
    },
    scaleWeigh: function () {
      this.noise(0.032, 1100, 0.035, 0);
      this.tone(250, 0.14, "triangle", 0.065, 0.02, 340);
      this.tone(520, 0.08, "sine", 0.035, 0.06, 560);
    },
    scaleBalance: function () {
      this.noise(0.028, 1200, 0.028, 0);
      this.tone(523.25, 0.14, "sine", 0.065, 0.02, 523.25);
      this.tone(659.25, 0.18, "triangle", 0.06, 0.08, 659.25);
    },
    scaleTiltWrong: function () {
      this.tone(330, 0.18, "triangle", 0.06, 0.18, 220);
      this.tone(262, 0.2, "sine", 0.05, 0.29, 190);
    },
    scaleSwap: function () {
      this.tone(587.33, 0.11, "sine", 0.065, 0);
      this.tone(739.99, 0.12, "sine", 0.065, 0.055);
      this.tone(880, 0.16, "triangle", 0.06, 0.11);
    },
    scaleCancel: function () {
      this.noise(0.04, 2400, 0.038, 0);
      this.noise(0.035, 2900, 0.03, 0.05);
      this.tone(680, 0.11, "triangle", 0.055, 0.02, 520);
    },
    robotStep: function () {
      this.tone(320, 0.075, "sine", 0.055, 0, 390);
      this.noise(0.02, 900, 0.018, 0);
    },
    robotTurn: function () {
      this.tone(460, 0.07, "triangle", 0.045, 0, 580);
    },
    lit: function () {
      this.tone(659.25, 0.15, "sine", 0.075, 0);
      this.tone(880, 0.18, "sine", 0.07, 0.055);
      this.tone(1318.5, 0.24, "triangle", 0.055, 0.11);
    },
    bonk: function () {
      this.tone(195, 0.18, "triangle", 0.085, 0, 120);
      this.tone(140, 0.12, "sine", 0.04, 0.04, 105);
    },
    win: function () {
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((n, idx) => {
        this.tone(n, 0.3, "triangle", 0.075, idx * 0.078);
        if (idx === notes.length - 1) {
          this.tone(n * 0.5, 0.38, "sine", 0.045, idx * 0.078);
          this.tone(783.99, 0.34, "sine", 0.04, idx * 0.078);
        }
      });
    },
    achievement: function () {
      const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      fanfare.forEach((n, idx) => {
        const d = idx * 0.085;
        this.tone(n, 0.36, "triangle", 0.08, d);
        this.tone(n * 0.5, 0.32, "sine", 0.04, d);
      });
      this.tone(1567.98, 0.55, "sine", 0.055, 0.44);
      this.tone(1046.5, 0.55, "triangle", 0.05, 0.44);
    },
  };

  // -------------------------------------------------------------------
  // VoiceBox: Static pre-rendered Kokoro-82M MP3s + optional local TTS fallback
  // -------------------------------------------------------------------
  function normalizeSpeechText(text) {
    if (!text) return "";
    return String(text)
      .replace(/[\u2019\u2018]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/…/g, "...")
      .replace(/[\u{1F1E0}-\u{1F1FF}\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\uFE0E\uFE0F\u200D\u20E3]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function lookupStaticAudio(text, voice) {
    const manifest = window.AUDIO_MANIFEST;
    if (!manifest || typeof manifest !== "object") return null;
    const norm = normalizeSpeechText(text);
    if (!norm) return null;
    const role = voice || "owl";
    return manifest[role + "|" + norm] || manifest["owl|" + norm] || null;
  }

  function hasStaticAudioManifest() {
    const manifest = window.AUDIO_MANIFEST;
    return !!(manifest && typeof manifest === "object" && Object.keys(manifest).length > 0);
  }

  const VoiceBox = {
    status: { available: false, engines: { en: null, ru: null } },
    audio: null,
    audioEl: null,
    seq: 0,
    activeEl: null,
    checkDone: false,
    init: function () {
      if (this.checkDone) return;
      this.checkDone = true;
      // Static pre-rendered MP3s already cover EN voiceover — skip /api/tts/status to avoid 404 on static/Workers hosting
      if (hasStaticAudioManifest()) return;
      if (typeof fetch !== "function" || location.protocol === "file:") return;
      fetch("/api/tts/status", { cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (st) {
          if (st && st.engines) {
            VoiceBox.status = st;
            render();
          }
        })
        .catch(function () {});
    },
    isNeuralReady: function (lang) {
      const l = lang || "en";
      if (l === "en" && hasStaticAudioManifest()) return true;
      return !!(this.status && this.status.engines && this.status.engines[l]);
    },
    stop: function () {
      this.seq++;
      if (this.audio) {
        this.audio.onended = null;
        this.audio.onerror = null;
        try {
          this.audio.pause();
          this.audio.currentTime = 0;
        } catch (_) {}
        this.audio = null;
      }
      if (this.activeEl) {
        this.activeEl.classList.remove("speaking");
        this.activeEl = null;
      }
    },
    speak: function (text, opts) {
      const o = opts || {};
      const onEnd = typeof o.onEnd === "function" ? o.onEnd : null;
      if (!text) {
        if (onEnd) onEnd();
        return;
      }
      const lang = o.lang || "en";
      const voice = o.voice || "owl";
      const elRef = o.el || null;
      this.stop();
      const token = this.seq;
      let ended = false;
      const notifyEnd = function () {
        if (ended || VoiceBox.seq !== token) return;
        ended = true;
        if (onEnd) onEnd();
      };

      const staticUrl = lang === "en" ? lookupStaticAudio(text, voice) : null;
      const localUrl = (!staticUrl && this.status && this.status.engines && this.status.engines[lang])
        ? ("/api/tts?" + new URLSearchParams({ lang: lang, voice: voice, text: text }).toString())
        : null;
      const audioUrl = staticUrl || localUrl;

      if (!audioUrl || typeof Audio === "undefined") {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[VoiceBox] Missing audio clip:", voice + "|" + normalizeSpeechText(text));
        }
        notifyEnd();
        return;
      }

      const audio = this.audioEl || (this.audioEl = new Audio());
      this.audio = audio;
      if (elRef) {
        this.activeEl = elRef;
        elRef.classList.add("speaking");
      }
      const clearActive = function () {
        if (elRef) elRef.classList.remove("speaking");
        if (VoiceBox.activeEl === elRef) VoiceBox.activeEl = null;
        if (VoiceBox.audio === audio) VoiceBox.audio = null;
      };
      audio.onended = function () {
        if (VoiceBox.seq !== token) return;
        clearActive();
        notifyEnd();
      };
      audio.onerror = function () {
        if (VoiceBox.seq !== token) return;
        clearActive();
        notifyEnd();
      };
      try {
        if (audio.getAttribute("src") !== audioUrl || audio.error || audio.readyState === 0) {
          audio.src = audioUrl;
        } else {
          audio.currentTime = 0;
        }
      } catch (_) {
        audio.src = audioUrl;
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(function () {
          if (VoiceBox.seq !== token) return;
          clearActive();
          notifyEnd();
        });
      }
    },
  };

  function speakText(text, lang, voice, elRef, onEnd) {
    VoiceBox.speak(text, { lang: lang || "en", voice: voice || "owl", el: elRef || null, onEnd: onEnd || null });
  }

  // -------------------------------------------------------------------
  // App state
  // -------------------------------------------------------------------
  let doneSet = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(saved)) doneSet = new Set(saved);
  } catch (_) {}

  const LA = window.LogicAuth;
  let suppressCloudSync = false;

  function notifyCloudSync() {
    if (suppressCloudSync) return;
    if (LA && LA.isSignedIn && LA.isSignedIn()) {
      LA.scheduleSync(exportProgressSnapshot());
    }
  }

  function saveDone() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(doneSet)));
    } catch (_) {}
    notifyCloudSync();
  }

  const PG = window.PuzzleGen;
  const SE = window.StarEconomy;
  const RW = window.Rewards;

  // Kept for seamless one-time migration of prior star totals & segment freshness
  const SESSION_KEY = "logic_lab_session_v1";
  const SOLVED_LOG_KEY = "logic_lab_solved_log_v1";
  const MAX_LOG_ENTRIES = 200;

  function todayISO() {
    if (RW && RW.todayISO) return RW.todayISO();
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function readLegacySession() {
    const today = todayISO();
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (!saved || typeof saved !== "object") return { totalStars: 0, segmentCounts: {} };
      return {
        totalStars: Number(saved.totalStars) || 0,
        segmentCounts: saved.date === today && saved.segmentCounts && typeof saved.segmentCounts === "object"
          ? saved.segmentCounts
          : {},
      };
    } catch (_) {
      return { totalStars: 0, segmentCounts: {} };
    }
  }

  function loadSolvedLog() {
    try {
      const arr = JSON.parse(localStorage.getItem(SOLVED_LOG_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveSolvedLog() {
    try {
      localStorage.setItem(SOLVED_LOG_KEY, JSON.stringify(solvedLog.slice(0, MAX_LOG_ENTRIES)));
    } catch (_) {}
    notifyCloudSync();
  }

  let solvedLog = loadSolvedLog();
  const legacySession = readLegacySession();
  let rewards = RW
    ? RW.loadRewards({
        legacyTotalStars: legacySession.totalStars,
        legacySegmentCounts: legacySession.segmentCounts,
        solvedLog: solvedLog,
      })
    : {
        achVersion: 2,
        totalStars: legacySession.totalStars || 0,
        dailyStars: {},
        claimedMilestones: [],
        unlockedAchievements: {},
        unseenAchCount: 0,
        segmentCounts: legacySession.segmentCounts || {},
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

  function persistRewards() {
    if (RW && RW.saveRewards) RW.saveRewards(rewards);
    notifyCloudSync();
  }

  function exportProgressSnapshot() {
    return {
      v: 1,
      doneIds: Array.from(doneSet),
      solvedLog: solvedLog.slice(0, MAX_LOG_ENTRIES),
      rewards: clone(rewards),
      prefs: {
        theme: getTheme(),
        sound: !!SoundFX.enabled,
      },
    };
  }

  function applyProgressSnapshot(snap) {
    if (!snap || typeof snap !== "object") return;
    suppressCloudSync = true;
    try {
      doneSet = new Set(Array.isArray(snap.doneIds) ? snap.doneIds : []);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(doneSet)));
      solvedLog = Array.isArray(snap.solvedLog) ? snap.solvedLog.slice(0, MAX_LOG_ENTRIES) : [];
      localStorage.setItem(SOLVED_LOG_KEY, JSON.stringify(solvedLog));
      if (snap.rewards && typeof snap.rewards === "object") {
        rewards = Object.assign(
          RW && RW.loadRewards ? RW.loadRewards({ solvedLog: [] }) : {},
          clone(snap.rewards),
        );
        if (RW && RW.saveRewards) RW.saveRewards(rewards);
      }
      if (snap.prefs && typeof snap.prefs === "object") {
        if (snap.prefs.theme === "light" || snap.prefs.theme === "dark") applyTheme(snap.prefs.theme);
        if (typeof snap.prefs.sound === "boolean") SoundFX.setEnabled(snap.prefs.sound);
      }
    } catch (_) {}
    finally {
      suppressCloudSync = false;
    }
    render();
  }

  function resetGuestProgress() {
    suppressCloudSync = true;
    try {
      doneSet = new Set();
      solvedLog = [];
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(SOLVED_LOG_KEY);
      localStorage.removeItem(SESSION_KEY);
      if (RW && RW.STORAGE_KEY) localStorage.removeItem(RW.STORAGE_KEY);
      rewards = RW && RW.loadRewards
        ? RW.loadRewards({ legacyTotalStars: 0, legacySegmentCounts: {}, solvedLog: [] })
        : {
            achVersion: 2,
            totalStars: 0,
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
    } catch (_) {}
    finally {
      suppressCloudSync = false;
    }
    render();
  }

  function ensureFreshSegmentDate() {
    const today = todayISO();
    if (rewards.segmentDate !== today) {
      rewards.segmentDate = today;
      rewards.segmentCounts = {};
      persistRewards();
    }
  }

  function getNextStarReward(moduleId, tier) {
    ensureFreshSegmentDate();
    if (SE && SE.getNextStarReward) return SE.getNextStarReward(moduleId, tier, rewards.segmentCounts);
    const base = ({ 1: 2, 2: 3, 3: 4, 4: 5, 5: 6 })[tier] || 2;
    const cnt = (rewards.segmentCounts && rewards.segmentCounts[moduleId + ":" + tier]) || 0;
    return Math.max(1, base - cnt);
  }

  function isAlreadyInLog(levelId) {
    return solvedLog.some(function (e) { return e.id === levelId; });
  }

  function resetTodayFreshness() {
    rewards.segmentDate = todayISO();
    rewards.segmentCounts = {};
    persistRewards();
    SoundFX.nav();
    render();
  }

  function awardStars(level) {
    if (!level) {
      return { earned: 0, events: [] };
    }
    if (state.replayingFromLog) return { earned: 0, events: [] };
    if (level.procedural && isAlreadyInLog(level.id)) return { earned: 0, events: [] };
    if (!level.procedural && doneSet.has(level.id)) return { earned: 0, events: [] };

    const today = todayISO();
    const earned = getNextStarReward(level.module, level.difficulty);
    const segKey = level.module + ":" + level.difficulty;
    rewards.segmentCounts[segKey] = (rewards.segmentCounts[segKey] || 0) + 1;

    let events = [];
    if (RW && RW.recordSolveAndEvaluate) {
      events = RW.recordSolveAndEvaluate(rewards, level, earned, today) || [];
    } else {
      rewards.totalStars = (Number(rewards.totalStars) || 0) + earned;
    }
    persistRewards();

    const entry = {
      id: level.id,
      module: level.module,
      title: level.title,
      difficulty: level.difficulty,
      starsEarned: earned,
      solvedAt: new Date().toISOString(),
      sessionDate: today,
    };
    if (level.procedural) {
      entry.level = clone(level);
    } else {
      entry.staticLevelId = level.id;
    }
    solvedLog.unshift(entry);
    if (solvedLog.length > MAX_LOG_ENTRIES) solvedLog.length = MAX_LOG_ENTRIES;
    saveSolvedLog();
    triggerAnim("star_pop");
    return { earned: earned, events: events };
  }

  const state = {
    view: "hub", // "hub" | "play"
    moduleId: "matchsticks",
    lastLogicModuleId: "matchsticks",
    levelId: "m01",
    customLevel: null,
    savedLevels: {},
    replayingFromLog: false,
    lastEarnedStars: 0,
    activePanel: null, // null | "puzzle" | "stars" | "ach" | "parent" | "log" | "map" | "menu"
    filtersOpen: false,
    achFilter: "all",
    calMonth: RW && RW.currentMonthKey ? RW.currentMonthKey() : todayISO().slice(0, 7),
    selectedCalDate: todayISO(),
    logFilter: "module",
    rewardTimer: null,
    modGen: {
      matchsticks: { tier: 1, opt: "auto" },
      symmetry: { tier: 1, opt: "auto" },
      scales: { tier: 1, opt: "auto" },
      sudoku: { tier: 1, opt: "auto", opt2: "auto" },
      robot: { tier: 1, opt: "auto" },
      spatial: { tier: 1, opt: "auto" },
    },
    data: null,
    history: [],
    selectedStick: null,
    selectedCmdIdx: null,
    robotInsertBefore: false,
    selectedSudokuCell: null,
    selectedTransform: null,
    selectedBall: null,
    selectedSpatialPiece: null,
    cubeSliceZ: null,
    bpPainting: null,
    weighTimer: null,
    confettiTimer: null,
    activeDrag: null,
    anim: null,
    replayActive: false,
    replayTimer: null,
    robotTimer: null,
    robotRunning: false,
    robotVisual: null,
    lastSolvedLevelId: null,
  };

  function triggerAnim(type, key, extra) {
    state.anim = { type: type, key: key !== undefined && key !== null ? String(key) : null, extra: extra || null };
  }

  function ensureFxLayer() {
    let layer = document.getElementById("fx-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "fx-layer";
      layer.className = "fx-layer";
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    return layer;
  }

  function clearConfetti() {
    if (state.confettiTimer) {
      clearTimeout(state.confettiTimer);
      state.confettiTimer = null;
    }
    const layer = document.getElementById("fx-layer");
    if (layer) layer.innerHTML = "";
  }

  // -------------------------------------------------------------------
  // Unified Pointer-Events Drag Controller (mouse + touch)
  // -------------------------------------------------------------------
  function ensureDragLayer() {
    let layer = document.getElementById("drag-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "drag-layer";
      layer.className = "drag-layer";
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    return layer;
  }

  function clientToSvg(svg, clientX, clientY) {
    const ctm = svg && svg.getScreenCTM ? svg.getScreenCTM() : null;
    if (!ctm) return { x: 0, y: 0 };
    const inv = ctm.inverse();
    return {
      x: inv.a * clientX + inv.c * clientY + inv.e,
      y: inv.b * clientX + inv.d * clientY + inv.f,
    };
  }

  function pointToSegDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 < 0.0001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function hitTestRect(clientX, clientY, rect, pad) {
    if (!rect) return false;
    const p = pad || 0;
    return clientX >= rect.left - p && clientX <= rect.right + p && clientY >= rect.top - p && clientY <= rect.bottom + p;
  }

  function cancelActiveDrag() {
    if (state.activeDrag) {
      const cleanup = state.activeDrag.cleanup;
      state.activeDrag = null;
      if (cleanup) cleanup(true);
    }
    const layer = document.getElementById("drag-layer");
    if (layer) layer.innerHTML = "";
    document.body.classList.remove("dragging");
  }

  function makeShapeGhost(shape, count) {
    const n = count || 1;
    const pill = document.createElement("div");
    pill.className = "drag-ghost drag-ghost-pill";
    const sSvg = el("svg", { viewBox: "0 0 " + (n * 30 + 4) + " 34", width: n * 30 + 4, height: 34 });
    for (let i = 0; i < n; i++) {
      drawShape(sSvg, shape, 17 + i * 30, 17, 26, false);
    }
    pill.appendChild(sSvg);
    return pill;
  }

  function makeBallGhost(ballIdx) {
    const g = document.createElement("div");
    g.className = "drag-ghost drag-ghost-ball";
    g.textContent = String(ballIdx + 1);
    return g;
  }

  function makeStickGhost(lenPx, angleDeg) {
    const w = Math.max(56, Math.round(lenPx || 78));
    const wrap = document.createElement("div");
    wrap.className = "drag-ghost drag-ghost-stick";
    const svg = el("svg", { viewBox: "0 0 " + w + " 24", width: w, height: 24 });
    el("line", { x1: 8, y1: 12, x2: w - 10, y2: 12, stroke: "#d49b57", "stroke-width": 10.5, "stroke-linecap": "round" }, svg);
    el("line", { x1: 8, y1: 12, x2: w - 10, y2: 12, stroke: "#edd0a4", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.72 }, svg);
    el("circle", { cx: w - 10, cy: 12, r: 7.4, fill: "#e03131", stroke: "#fff", "stroke-width": 1.8 }, svg);
    wrap.appendChild(svg);
    wrap.dataset.angle = String(angleDeg || 0);
    return wrap;
  }

  function attachDrag(targetEl, cfg) {
    if (!targetEl) return;
    targetEl.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
    targetEl.addEventListener("pointerdown", function (ev) {
      if (cfg.disabled) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault();
      cancelActiveDrag();

      const pointerId = ev.pointerId;
      try { targetEl.setPointerCapture(pointerId); } catch (_) {}
      const startX = ev.clientX;
      const startY = ev.clientY;
      let started = false;
      let ghost = null;
      let ghostW = 0;
      let ghostH = 0;
      let ghostRot = 0;

      function positionGhost(x, y, rotDeg) {
        if (!ghost) return;
        if (rotDeg !== undefined) ghostRot = rotDeg;
        const rx = Math.round(x - ghostW / 2);
        const ry = Math.round(y - ghostH / 2);
        ghost.style.transform = "translate3d(" + rx + "px," + ry + "px,0)" + (ghostRot ? " rotate(" + ghostRot.toFixed(1) + "deg)" : "");
      }

      function preventTouchScroll(tev) {
        if (tev.cancelable) tev.preventDefault();
      }

      function detachListeners() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("touchmove", preventTouchScroll);
      }

      function cleanup(silent) {
        detachListeners();
        try { targetEl.releasePointerCapture(pointerId); } catch (_) {}
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        ghost = null;
        document.body.classList.remove("dragging");
        if (silent && started && cfg.onCancel) cfg.onCancel();
      }

      function onMove(mev) {
        if (mev.pointerId !== pointerId) return;
        const dist = Math.hypot(mev.clientX - startX, mev.clientY - startY);
        if (!started) {
          if (dist < 5) return;
          started = true;
          document.body.classList.add("dragging");
          const layer = ensureDragLayer();
          ghost = cfg.makeGhost ? cfg.makeGhost(mev) : null;
          if (ghost) {
            layer.appendChild(ghost);
            const gr = ghost.getBoundingClientRect();
            ghostW = gr.width || 40;
            ghostH = gr.height || 40;
            ghostRot = parseFloat(ghost.dataset.angle || "0") || 0;
            positionGhost(mev.clientX, mev.clientY, ghostRot);
          }
          if (cfg.onDragStart) cfg.onDragStart(mev, ghost);
        }
        if (mev.cancelable) mev.preventDefault();
        positionGhost(mev.clientX, mev.clientY);
        if (cfg.onDragMove) cfg.onDragMove(mev, ghost, function (rotDeg) {
          positionGhost(mev.clientX, mev.clientY, rotDeg);
        });
      }

      function finish(uev, cancelled) {
        if (uev.pointerId !== pointerId) return;
        const wasStarted = started;
        state.activeDrag = null;
        cleanup(false);
        if (cancelled) {
          if (wasStarted && cfg.onCancel) cfg.onCancel();
          return;
        }
        if (!wasStarted) {
          if (cfg.onTap) cfg.onTap(uev);
        } else {
          if (cfg.onDrop) cfg.onDrop(uev);
        }
      }

      function onUp(uev) { finish(uev, false); }
      function onCancel(cev) { finish(cev, true); }

      state.activeDrag = { cleanup: cleanup };
      window.addEventListener("touchmove", preventTouchScroll, { passive: false });
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    });
  }

  function spawnConfetti(palette) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const layer = ensureFxLayer();
    clearConfetti();
    const isGold = palette === "gold";
    const colors = isGold
      ? ["#ffd43b", "#fab005", "#fd7e14", "#fff3bf", "#ffe066", "#fcc419", "#ffffff"]
      : ["#4c6ef5", "#2b8a3e", "#fab005", "#e64980", "#0c8599", "#7950f2", "#fd7e14"];
    const total = isGold ? 42 : 28;
    for (let i = 0; i < total; i++) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      const cx = (8 + Math.random() * 84).toFixed(1) + "%";
      const drift = (Math.random() * 160 - 80).toFixed(0) + "px";
      const rot = (Math.random() * 720 - 360).toFixed(0) + "deg";
      const delay = (Math.random() * 0.25).toFixed(2) + "s";
      const dur = (1.2 + Math.random() * 0.85).toFixed(2) + "s";
      const bg = colors[i % colors.length];
      piece.style.setProperty("--cx", cx);
      piece.style.setProperty("--drift", drift);
      piece.style.setProperty("--rot", rot);
      piece.style.setProperty("--delay", delay);
      piece.style.setProperty("--dur", dur);
      piece.style.setProperty("--bg", bg);
      if (i % 3 === 0) piece.classList.add("round");
      layer.appendChild(piece);
    }
    state.confettiTimer = setTimeout(function () {
      state.confettiTimer = null;
      const cur = document.getElementById("fx-layer");
      if (cur) cur.innerHTML = "";
    }, 2350);
  }

  function stopTimers() {
    cancelActiveDrag();
    if (state.rewardTimer) {
      clearTimeout(state.rewardTimer);
      state.rewardTimer = null;
    }
    if (state.replayTimer) {
      clearInterval(state.replayTimer);
      state.replayTimer = null;
    }
    state.replayActive = false;
    if (state.robotTimer) {
      clearInterval(state.robotTimer);
      state.robotTimer = null;
    }
    state.robotRunning = false;
    if (state.weighTimer) {
      clearTimeout(state.weighTimer);
      state.weighTimer = null;
    }
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function getActiveLevel() {
    return state.customLevel || E.getLevelById(state.levelId);
  }

  function closeTransientPanels(closeMap) {
    const p = state.activePanel;
    if (p === "log" || p === "menu" || p === "account" || p === "puzzle" || p === "parent" || (closeMap && p === "map")) {
      state.activePanel = null;
    }
  }

  function hasUnfinishedSaved(moduleId) {
    const saved = state.savedLevels && state.savedLevels[moduleId];
    return !!(saved && saved.data && saved.lastSolvedLevelId !== saved.levelId);
  }

  function saveCurrentLevelIfUnfinished() {
    if (state.view !== "play" || !state.data) return;
    const isSolved = !!(state.lastSolvedLevelId && state.lastSolvedLevelId === state.levelId);
    const hasMoves = !!(state.history && state.history.length > 1);
    if (isSolved || !hasMoves) {
      state.savedLevels[state.moduleId] = null;
      return;
    }
    state.savedLevels[state.moduleId] = {
      customLevel: state.customLevel ? clone(state.customLevel) : null,
      levelId: state.levelId,
      data: clone(state.data),
      history: clone(state.history || []),
      lastSolvedLevelId: state.lastSolvedLevelId,
      replayingFromLog: !!state.replayingFromLog,
      selectedSpatialPiece: state.selectedSpatialPiece,
    };
  }

  function enterModule(moduleId) {
    stopTimers();
    clearConfetti();
    VoiceBox.stop();
    if (state.view === "play" && state.moduleId !== moduleId) {
      saveCurrentLevelIfUnfinished();
    }
    const saved = state.savedLevels && state.savedLevels[moduleId];
    if (saved && saved.data && saved.lastSolvedLevelId !== saved.levelId) {
      state.moduleId = moduleId;
      state.lastLogicModuleId = moduleId;
      state.customLevel = saved.customLevel ? clone(saved.customLevel) : null;
      state.levelId = saved.levelId;
      state.data = clone(saved.data);
      state.history = Array.isArray(saved.history) && saved.history.length ? clone(saved.history) : [clone(state.data)];
      state.lastSolvedLevelId = saved.lastSolvedLevelId || null;
      state.replayingFromLog = !!saved.replayingFromLog;
      state.lastEarnedStars = 0;
      state.selectedStick = null;
      state.selectedCmdIdx = null;
      state.robotInsertBefore = false;
      state.selectedSudokuCell = null;
      state.selectedTransform = null;
      state.selectedBall = null;
      state.selectedSpatialPiece = saved.selectedSpatialPiece || null;
      state.cubeSliceZ = null;
      state.robotVisual = null;
      state.activePanel = null;
      state.view = "play";
      SoundFX.nav();
      triggerAnim("level_enter");
      render();
      return;
    }
    if (PG && PG.isProceduralModule(moduleId)) {
      startProcedural(moduleId);
    } else {
      const list = E.getLevelsForModule(moduleId);
      if (!list.length) return;
      SoundFX.nav();
      const nextUnsolved = list.find(function (l) { return !doneSet.has(l.id); });
      loadLevel((nextUnsolved || list[0]).id, true);
    }
  }

  function goHub() {
    stopTimers();
    clearConfetti();
    VoiceBox.stop();
    saveCurrentLevelIfUnfinished();
    state.view = "hub";
    state.activePanel = null;
    SoundFX.nav();
    render();
  }

  function togglePanel(name, animKey) {
    const opening = state.activePanel !== name;
    state.activePanel = opening ? name : null;
    if (opening && name === "ach" && rewards.unseenAchCount > 0) {
      rewards.unseenAchCount = 0;
      persistRewards();
    }
    if (name === "menu" || name === "account") {
      SoundFX.click();
      if (opening && name === "menu") triggerAnim("drawer_open", "menu");
    } else {
      SoundFX.drawer();
      if (opening && animKey) triggerAnim("drawer_open", animKey);
    }
    render();
  }

  function loadLevel(levelId, closeMap) {
    stopTimers();
    clearConfetti();
    const lvl = E.getLevelById(levelId);
    if (!lvl) return;
    const switchedMod = state.moduleId !== lvl.module;
    state.customLevel = null;
    state.replayingFromLog = false;
    state.lastEarnedStars = 0;
    state.moduleId = lvl.module;
    state.lastLogicModuleId = lvl.module;
    state.savedLevels[lvl.module] = null;
    state.view = "play";
    if (switchedMod) state.filtersOpen = false;
    state.levelId = lvl.id;
    state.data = E.createInitialData(lvl);
    state.history = [clone(state.data)];
    closeTransientPanels(!!closeMap);
    state.selectedStick = null;
    state.selectedCmdIdx = null;
    state.robotInsertBefore = false;
    state.selectedSudokuCell = null;
    state.selectedTransform = null;
    state.selectedBall = null;
    state.selectedSpatialPiece = null;
    state.cubeSliceZ = null;
    state.robotVisual = null;
    state.lastSolvedLevelId = null;
    triggerAnim("level_enter");
    render();
  }

  function startProcedural(moduleId, overrides, opts) {
    if (!PG || !PG.isProceduralModule(moduleId)) return;
    const o = opts || {};
    stopTimers();
    clearConfetti();
    const switchedMod = state.moduleId !== moduleId;
    const cfg = state.modGen[moduleId] || { tier: 1, opt: "auto", opt2: "auto" };
    if (overrides) {
      if (overrides.tier !== undefined) cfg.tier = overrides.tier;
      if (overrides.opt !== undefined) cfg.opt = overrides.opt;
      if (overrides.opt2 !== undefined) cfg.opt2 = overrides.opt2;
    }
    state.modGen[moduleId] = cfg;

    const genOpts = { tier: cfg.tier };
    if (moduleId === "matchsticks") genOpts.gridMode = cfg.opt || "auto";
    else if (moduleId === "symmetry") genOpts.axes = cfg.opt || "auto";
    else if (moduleId === "scales") genOpts.kind = cfg.opt || "auto";
    else if (moduleId === "sudoku") {
      genOpts.size = cfg.opt === "auto" ? "auto" : Number(cfg.opt);
      genOpts.symbolKind = cfg.opt2 || "auto";
      genOpts.avoidTheme = state.customLevel && state.customLevel.procedural ? state.customLevel.theme_name : "";
    } else if (moduleId === "robot") {
      genOpts.bugMode = cfg.opt === "build" ? false : (cfg.opt === "fix" ? true : "auto");
    } else if (moduleId === "spatial") {
      genOpts.mode = cfg.opt || "auto";
    }

    const lvl = PG.generate(moduleId, genOpts);
    if (!lvl) return;
    state.moduleId = moduleId;
    state.lastLogicModuleId = moduleId;
    state.savedLevels[moduleId] = null;
    if (!o.stayHub) state.view = "play";
    if (switchedMod) state.filtersOpen = false;
    state.customLevel = lvl;
    state.replayingFromLog = false;
    state.lastEarnedStars = 0;
    state.levelId = lvl.id;
    state.data = E.createInitialData(lvl);
    state.history = [clone(state.data)];
    closeTransientPanels(true);
    state.selectedStick = null;
    state.selectedCmdIdx = null;
    state.robotInsertBefore = false;
    state.selectedSudokuCell = null;
    state.selectedTransform = null;
    state.selectedBall = null;
    state.selectedSpatialPiece = (lvl.family === "spatial" && lvl.mode === "polyomino" && lvl.pieces && lvl.pieces.length) ? lvl.pieces[0].id : null;
    state.cubeSliceZ = null;
    state.robotVisual = null;
    state.lastSolvedLevelId = null;
    if (!o.silent) SoundFX.nav();
    triggerAnim("level_enter");
    render();
  }

  function openFromLog(entry) {
    if (!entry) return;
    if (entry.staticLevelId) {
      closeTransientPanels(true);
      loadLevel(entry.staticLevelId, true);
      state.replayingFromLog = true;
      render();
      return;
    }
    if (!entry.level) return;
    stopTimers();
    clearConfetti();
    const lvl = clone(entry.level);
    const switchedMod = state.moduleId !== lvl.module;
    state.moduleId = lvl.module;
    state.lastLogicModuleId = lvl.module;
    state.view = "play";
    if (switchedMod) state.filtersOpen = false;
    state.customLevel = lvl;
    state.replayingFromLog = true;
    state.lastEarnedStars = 0;
    state.levelId = lvl.id;
    state.data = E.createInitialData(lvl);
    state.history = [clone(state.data)];
    closeTransientPanels(true);
    state.selectedStick = null;
    state.selectedCmdIdx = null;
    state.robotInsertBefore = false;
    state.selectedSudokuCell = null;
    state.selectedTransform = null;
    state.selectedBall = null;
    state.robotVisual = null;
    state.lastSolvedLevelId = null;
    SoundFX.nav();
    triggerAnim("level_enter");
    render();
  }

  function pushHistory() {
    const snap = clone(state.data);
    const last = state.history[state.history.length - 1];
    if (!last || JSON.stringify(last) !== JSON.stringify(snap)) {
      state.history.push(snap);
      if (state.history.length > 60) state.history.shift();
    }
  }

  function maybeCelebrate(level, facts) {
    if (facts.solved && state.lastSolvedLevelId !== level.id) {
      state.lastSolvedLevelId = level.id;
      const res = awardStars(level);
      state.lastEarnedStars = res.earned;
      if (!level.procedural) {
        doneSet.add(level.id);
        saveDone();
      }
      SoundFX.win();
      spawnConfetti();

      if (res.events && res.events.length && RW && RW.showCelebrationQueue) {
        const queueLang = level.lang === "ru" ? "ru" : "en";
        if (state.rewardTimer) clearTimeout(state.rewardTimer);
        state.rewardTimer = setTimeout(function () {
          state.rewardTimer = null;
          RW.showCelebrationQueue(res.events, {
            lang: queueLang,
            onCelebrate: function () {
              SoundFX.achievement();
            },
            onDone: function () {
              render();
            },
          });
        }, 380);
      }
    }
    if (!facts.solved && state.lastSolvedLevelId === level.id) {
      state.lastSolvedLevelId = null;
    }
  }

  function neighborLevelId(currentLevel, delta) {
    const list = E.getLevelsForModule(currentLevel.module);
    const idx = list.findIndex(function (l) { return l.id === currentLevel.id; });
    if (idx < 0) return null;
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < list.length) return list[nextIdx].id;
    return null;
  }

  // -------------------------------------------------------------------
  // SVG helpers
  // -------------------------------------------------------------------
  function el(tag, attrs, parent) {
    const n = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) n.setAttribute(k, String(attrs[k]));
    }
    if (parent) parent.appendChild(n);
    return n;
  }

  function parseEdge(eid) {
    const parts = eid.split(":");
    const xy = parts[1].split(",").map(Number);
    return { orient: parts[0], x: xy[0], y: xy[1] };
  }

  // -------------------------------------------------------------------
  // Spatial Renderer (Tangram Cutout, Rotate, 3D Cubes, Cube Nets)
  // -------------------------------------------------------------------
  function getSpatialPieceRot(data, pieceId) {
    const pl = data.placements && data.placements[pieceId];
    if (pl) return pl.rot || 0;
    return (data.trayRots && data.trayRots[pieceId]) || 0;
  }

  function rotateSelectedSpatialPiece() {
    const level = getActiveLevel();
    if (!level || level.family !== "spatial" || level.mode !== "polyomino" || !state.selectedSpatialPiece) return;
    const pid = state.selectedSpatialPiece;
    const pl = state.data.placements[pid];
    if (pl) {
      pl.rot = ((pl.rot || 0) + 1) % 4;
      const piece = level.pieces.find(function (p) { return p.id === pid; });
      const bb = E.getBoundingBox(E.rotateCellsCW(piece.base_cells, pl.rot));
      pl.x = Math.max(0, Math.min(level.cols - bb.w, pl.x));
      pl.y = Math.max(0, Math.min(level.rows - bb.h, pl.y));
    } else {
      state.data.trayRots[pid] = ((state.data.trayRots[pid] || 0) + 1) % 4;
    }
    pushHistory();
    SoundFX.click();
    render();
  }

  function drawSpatialPolyCells(svg, cells, color, cellPx, pad, opts) {
    const o = opts || {};
    cells.forEach(function (c) {
      const rx = pad + c[0] * cellPx;
      const ry = pad + c[1] * cellPx;
      el("rect", {
        x: rx + 2,
        y: ry + 2,
        width: cellPx - 4,
        height: cellPx - 4,
        rx: Math.max(4, Math.round(cellPx * 0.18)),
        fill: color,
        opacity: o.opacity !== undefined ? o.opacity : 1,
        stroke: o.stroke || "rgba(255,255,255,0.6)",
        "stroke-width": o.strokeWidth || 1.8,
      }, svg);
    });
  }

  function renderSpatialPolyomino(level, data, facts) {
    const wrap = document.createElement("div");
    wrap.className = "poly-wrap";
    const cellPx = 56;
    const pad = 16;
    const svg = el("svg", {
      viewBox: "0 0 " + (level.cols * cellPx + pad * 2) + " " + (level.rows * cellPx + pad * 2),
      class: "poly-board-svg",
      "aria-label": "Tangram cutout grid",
    });
    const targetSet = new Set(level.target_cells.map(function (c) { return E.cellKey(c[0], c[1]); }));
    const overlapSet = new Set((facts.overlaps || []).map(function (c) { return E.cellKey(c[0], c[1]); }));
    const oobSet = new Set((facts.outOfBounds || []).map(function (c) { return E.cellKey(c[0], c[1]); }));

    // 1. Background grid + recessed cutout mold fill
    for (let y = 0; y < level.rows; y++) {
      for (let x = 0; x < level.cols; x++) {
        const k = E.cellKey(x, y);
        const isTarget = targetSet.has(k);
        const cellRect = el("rect", {
          x: pad + x * cellPx + (isTarget ? 0.5 : 3),
          y: pad + y * cellPx + (isTarget ? 0.5 : 3),
          width: cellPx - (isTarget ? 1 : 6),
          height: cellPx - (isTarget ? 1 : 6),
          rx: isTarget ? 3 : 9,
          fill: isTarget ? (facts.solved ? "var(--ok-soft)" : "var(--accent-soft)") : "var(--svg-tile)",
          stroke: isTarget ? "var(--border)" : "var(--svg-tile-stroke)",
          "stroke-width": isTarget ? 0.9 : 1,
          opacity: isTarget ? 1 : 0.55,
          class: "hit",
        }, svg);
        cellRect.addEventListener("click", function () {
          if (facts.solved || !state.selectedSpatialPiece) return;
          const pid = state.selectedSpatialPiece;
          const piece = level.pieces.find(function (p) { return p.id === pid; });
          const rot = getSpatialPieceRot(data, pid);
          const bb = E.getBoundingBox(E.rotateCellsCW(piece.base_cells, rot));
          const ox = Math.max(0, Math.min(level.cols - bb.w, x));
          const oy = Math.max(0, Math.min(level.rows - bb.h, y));
          data.placements[pid] = { x: ox, y: oy, rot: rot };
          pushHistory();
          SoundFX.place();
          render();
        });
      }
    }

    // 2. Unified bold outer cutout frame perimeter (no disjoint inner dashed boxes!)
    const frameColor = facts.solved ? "var(--ok)" : "var(--accent)";
    level.target_cells.forEach(function (c) {
      const x = c[0];
      const y = c[1];
      const x0 = pad + x * cellPx;
      const y0 = pad + y * cellPx;
      const segs = [
        { k: E.cellKey(x, y - 1), x1: x0, y1: y0, x2: x0 + cellPx, y2: y0 },
        { k: E.cellKey(x, y + 1), x1: x0, y1: y0 + cellPx, x2: x0 + cellPx, y2: y0 + cellPx },
        { k: E.cellKey(x - 1, y), x1: x0, y1: y0, x2: x0, y2: y0 + cellPx },
        { k: E.cellKey(x + 1, y), x1: x0 + cellPx, y1: y0, x2: x0 + cellPx, y2: y0 + cellPx },
      ];
      segs.forEach(function (sg) {
        if (!targetSet.has(sg.k)) {
          el("line", {
            x1: sg.x1, y1: sg.y1, x2: sg.x2, y2: sg.y2,
            stroke: frameColor, "stroke-width": 4.2, "stroke-linecap": "round", "pointer-events": "none",
          }, svg);
        }
      });
    });

    const previewG = el("g", { "pointer-events": "none" }, svg);

    function startPieceDrag(ev, piece, fromBoard) {
      if (facts.solved) return;
      ev.preventDefault();
      cancelActiveDrag();
      state.selectedSpatialPiece = piece.id;
      const startX = ev.clientX;
      const startY = ev.clientY;
      const rot = getSpatialPieceRot(data, piece.id);
      const rCells = E.rotateCellsCW(piece.base_cells, rot);
      const bb = E.getBoundingBox(rCells);
      let moved = false;
      let ghost = null;

      function computeSnap(clientX, clientY) {
        const rect = svg.getBoundingClientRect();
        if (clientX < rect.left - 18 || clientX > rect.right + 18 || clientY < rect.top - 18 || clientY > rect.bottom + 18) return null;
        const pt = clientToSvg(svg, clientX, clientY);
        const ox = Math.max(0, Math.min(level.cols - bb.w, Math.round((pt.x - pad - (bb.w * cellPx) / 2) / cellPx)));
        const oy = Math.max(0, Math.min(level.rows - bb.h, Math.round((pt.y - pad - (bb.h * cellPx) / 2) / cellPx)));
        return { x: ox, y: oy };
      }

      function previewFits(snap) {
        const otherOcc = new Set();
        level.pieces.forEach(function (p) {
          if (p.id === piece.id || !data.placements[p.id]) return;
          E.placePieceCells(p, data.placements[p.id].rot || 0, data.placements[p.id].x, data.placements[p.id].y).forEach(function (c) {
            otherOcc.add(E.cellKey(c[0], c[1]));
          });
        });
        return rCells.every(function (c) {
          const k = E.cellKey(snap.x + c[0], snap.y + c[1]);
          return targetSet.has(k) && !otherOcc.has(k);
        });
      }

      function cleanup() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        previewG.innerHTML = "";
        document.body.classList.remove("dragging");
      }

      function onMove(mev) {
        if (Math.hypot(mev.clientX - startX, mev.clientY - startY) < 6 && !moved) return;
        if (!moved) {
          moved = true;
          document.body.classList.add("dragging");
          const layer = ensureDragLayer();
          ghost = document.createElement("div");
          ghost.className = "drag-ghost";
          const gCell = 36;
          const gSvg = el("svg", { viewBox: "0 0 " + (bb.w * gCell + 8) + " " + (bb.h * gCell + 8), width: bb.w * gCell + 8, height: bb.h * gCell + 8 });
          drawSpatialPolyCells(gSvg, rCells, piece.color, gCell, 4);
          ghost.appendChild(gSvg);
          layer.appendChild(ghost);
        }
        const gw = bb.w * 36 + 8;
        const gh = bb.h * 36 + 8;
        ghost.style.transform = "translate3d(" + Math.round(mev.clientX - gw / 2) + "px," + Math.round(mev.clientY - gh / 2) + "px,0)";
        previewG.innerHTML = "";
        const snap = computeSnap(mev.clientX, mev.clientY);
        if (snap) {
          const fits = previewFits(snap);
          drawSpatialPolyCells(previewG, rCells.map(function (c) { return [snap.x + c[0], snap.y + c[1]]; }), fits ? "#2b8a3e" : "#c92a2a", cellPx, pad, { opacity: 0.42, stroke: fits ? "#51cf66" : "#ff6b6b", strokeWidth: 2.5 });
        }
      }

      function onUp(uev) {
        state.activeDrag = null;
        cleanup();
        if (!moved) {
          if (fromBoard && state.selectedSpatialPiece === piece.id) rotateSelectedSpatialPiece();
          else { state.selectedSpatialPiece = piece.id; SoundFX.select(); render(); }
          return;
        }
        const snap = computeSnap(uev.clientX, uev.clientY);
        if (snap) { data.placements[piece.id] = { x: snap.x, y: snap.y, rot: rot }; SoundFX.place(); }
        else { data.placements[piece.id] = null; data.trayRots[piece.id] = rot; SoundFX.click(); }
        pushHistory();
        render();
      }

      state.activeDrag = { cleanup: cleanup };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    }

    // 3. Placed pieces
    level.pieces.forEach(function (piece) {
      const pl = data.placements[piece.id];
      if (!pl) return;
      const abs = (facts.pieceCellsMap && facts.pieceCellsMap[piece.id]) || E.placePieceCells(piece, pl.rot || 0, pl.x, pl.y);
      const isSel = state.selectedSpatialPiece === piece.id;
      const g = el("g", { class: "hit" }, svg);
      abs.forEach(function (c) {
        const k = E.cellKey(c[0], c[1]);
        const isBad = overlapSet.has(k) || oobSet.has(k);
        el("rect", {
          x: pad + c[0] * cellPx + 3, y: pad + c[1] * cellPx + 3, width: cellPx - 6, height: cellPx - 6, rx: 10,
          fill: piece.color, opacity: isBad ? 0.74 : 0.96,
          stroke: isBad ? "var(--bad)" : (isSel ? "#ffffff" : "rgba(255,255,255,0.45)"),
          "stroke-width": isBad ? 4 : (isSel ? 3.5 : 1.5),
        }, g);
        if (isBad) {
          el("text", { x: pad + c[0] * cellPx + cellPx / 2, y: pad + c[1] * cellPx + cellPx / 2 + 6, "text-anchor": "middle", "font-size": 18, "font-weight": 900, fill: "#fff" }, g).textContent = "!";
        }
      });
      if (isSel && abs.length && !facts.solved) {
        el("text", { x: pad + abs[0][0] * cellPx + cellPx / 2, y: pad + abs[0][1] * cellPx + cellPx / 2 + 5, "text-anchor": "middle", "font-size": 16, "font-weight": 900, fill: "#fff", "pointer-events": "none" }, g).textContent = "↻";
      }
      g.addEventListener("pointerdown", function (ev) { startPieceDrag(ev, piece, true); });
    });
    wrap.appendChild(svg);

    const toolbar = document.createElement("div");
    toolbar.className = "poly-toolbar";
    const rotBtn = document.createElement("button");
    rotBtn.type = "button";
    rotBtn.className = "big-pill-btn";
    rotBtn.disabled = facts.solved || !state.selectedSpatialPiece;
    rotBtn.textContent = "↻ Rotate 90°";
    rotBtn.addEventListener("click", rotateSelectedSpatialPiece);
    toolbar.appendChild(rotBtn);

    const trayBtn = document.createElement("button");
    trayBtn.type = "button";
    trayBtn.className = "big-pill-btn";
    trayBtn.disabled = facts.solved || !(state.selectedSpatialPiece && data.placements[state.selectedSpatialPiece]);
    trayBtn.textContent = "↩ To Tray";
    trayBtn.addEventListener("click", function () {
      const pid = state.selectedSpatialPiece;
      if (!pid || !data.placements[pid]) return;
      data.trayRots[pid] = data.placements[pid].rot || 0;
      data.placements[pid] = null;
      pushHistory();
      SoundFX.click();
      render();
    });
    toolbar.appendChild(trayBtn);
    wrap.appendChild(toolbar);

    const tray = document.createElement("div");
    tray.className = "poly-tray";
    level.pieces.forEach(function (piece) {
      const placed = !!data.placements[piece.id];
      const isClumsy = (level.clumsy_ids || []).indexOf(piece.id) >= 0;
      const rot = getSpatialPieceRot(data, piece.id);
      const rCells = E.rotateCellsCW(piece.base_cells, rot);
      const bb = E.getBoundingBox(rCells);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "poly-piece-btn" + (state.selectedSpatialPiece === piece.id ? " selected" : "") + (placed ? (isClumsy && !facts.solved ? " clumsy-placed" : " placed") : "");
      const mCell = 14;
      const pSvg = el("svg", { viewBox: "0 0 " + (bb.w * mCell + 8) + " " + (bb.h * mCell + 8), width: bb.w * mCell + 8, height: bb.h * mCell + 8 });
      drawSpatialPolyCells(pSvg, rCells, piece.color, mCell, 4, { strokeWidth: 1 });
      b.appendChild(pSvg);
      const tag = document.createElement("span");
      tag.className = "poly-piece-tag";
      tag.textContent = placed ? (piece.label + " ✓") : ("Shape " + piece.label);
      b.appendChild(tag);
      b.addEventListener("pointerdown", function (ev) { startPieceDrag(ev, piece, false); });
      tray.appendChild(b);
    });
    wrap.appendChild(tray);
    return wrap;
  }

  function makeSpatialShapeThumb(cells, anchor, color, sizePx) {
    const bb = E.getBoundingBox(cells);
    const maxDim = Math.max(bb.w, bb.h, 3);
    const pad = 10;
    const cell = (sizePx - pad * 2) / maxDim;
    const ox = pad + ((maxDim - bb.w) * cell) / 2;
    const oy = pad + ((maxDim - bb.h) * cell) / 2;
    const svg = el("svg", { viewBox: "0 0 " + sizePx + " " + sizePx });
    el("rect", { x: 2, y: 2, width: sizePx - 4, height: sizePx - 4, rx: 14, fill: "var(--svg-tile)", stroke: "var(--svg-tile-stroke)", "stroke-width": 1.2 }, svg);
    cells.forEach(function (c) {
      const isA = anchor && anchor[0] === c[0] && anchor[1] === c[1];
      el("rect", {
        x: ox + c[0] * cell + 1.5, y: oy + c[1] * cell + 1.5, width: cell - 3, height: cell - 3,
        rx: Math.max(4, Math.round(cell * 0.2)), fill: isA ? "#fab005" : color, stroke: "var(--svg-shape-stroke)", "stroke-width": 1.8,
      }, svg);
      if (isA) el("circle", { cx: ox + c[0] * cell + cell / 2, cy: oy + c[1] * cell + cell / 2, r: Math.max(3, cell * 0.16), fill: "#fff" }, svg);
    });
    return svg;
  }

  function buildClockArcPath(cx, cy, r, startDeg, endDeg, isCCW) {
    // Angles in degrees where 0 = 3 o'clock, -90 = 12 o'clock (standard SVG screen coords)
    function pt(deg) {
      const rad = deg * Math.PI / 180;
      return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
    }
    const p1 = pt(startDeg);
    const p2 = pt(endDeg);
    let span = isCCW ? (startDeg - endDeg) : (endDeg - startDeg);
    while (span < 0) span += 360;
    while (span > 360) span -= 360;
    const largeArc = span > 180 ? 1 : 0;
    const sweep = isCCW ? 0 : 1;
    // Arrowhead tangent direction at endDeg
    const tangRad = (endDeg + (isCCW ? -90 : 90)) * Math.PI / 180;
    return {
      d: "M " + p1.x.toFixed(1) + " " + p1.y.toFixed(1) + " A " + r + " " + r + " 0 " + largeArc + " " + sweep + " " + p2.x.toFixed(1) + " " + p2.y.toFixed(1),
      endX: p2.x,
      endY: p2.y,
      tangX: Math.cos(tangRad),
      tangY: Math.sin(tangRad),
    };
  }

  function renderSpatialRotation(level, data, facts) {
    const wrap = document.createElement("div");
    wrap.className = "rot-wrap";
    const isCCW = level.turn_dir === "ccw";
    const targetHour = level.target_hour || (level.angle_deg === 90 ? 3 : (level.angle_deg === 180 ? 6 : 9));
    const animDeg = level.anim_deg !== undefined ? level.anim_deg : (level.angle_deg || 90);
    const dirLabel = isCCW ? "Counter-Clockwise ↺" : "Clockwise ↻";
    const accentCol = isCCW ? "#d9480f" : "#3b5bdb";
    const arcSoft = isCCW ? "rgba(217, 72, 15, 0.16)" : "rgba(59, 91, 219, 0.16)";

    // Distinct upper Clock Stage Panel
    const stagePanel = document.createElement("div");
    stagePanel.className = "rot-stage-panel " + (isCCW ? "dir-ccw" : "dir-cw");

    const stageHead = document.createElement("div");
    stageHead.className = "rot-stage-head";
    stageHead.textContent = facts.solved
      ? ("Turned to " + targetHour + " o'clock! ✓")
      : ("Start at 12 · Turn " + dirLabel + " to " + targetHour);
    stagePanel.appendChild(stageHead);

    // Inline SVG Clock Dial (236x236) with centered rotatable shape
    const dialWrap = document.createElement("div");
    dialWrap.className = "rot-dial-wrap";
    const dialSize = 236;
    const cx = dialSize / 2;
    const cy = dialSize / 2;
    const dialSvg = el("svg", {
      viewBox: "0 0 " + dialSize + " " + dialSize,
      class: "rot-dial-svg",
      "aria-label": "Clock dial turning from 12 to " + targetHour + " " + (isCCW ? "counter-clockwise" : "clockwise"),
    });

    // Outer & inner clock rings
    el("circle", { cx: cx, cy: cy, r: 102, fill: "var(--surface)", stroke: accentCol, "stroke-width": 2.5, opacity: 0.96 }, dialSvg);
    el("circle", { cx: cx, cy: cy, r: 66, fill: arcSoft, stroke: "var(--border)", "stroke-width": 1.2, "stroke-dasharray": "4 4" }, dialSvg);

    // 12 clock ticks
    for (let h = 0; h < 12; h++) {
      const a = (-90 + h * 30) * Math.PI / 180;
      const isMajor = h % 3 === 0;
      const rIn = isMajor ? 82 : 89;
      const rOut = 96;
      el("line", {
        x1: (cx + rIn * Math.cos(a)).toFixed(1),
        y1: (cy + rIn * Math.sin(a)).toFixed(1),
        x2: (cx + rOut * Math.cos(a)).toFixed(1),
        y2: (cy + rOut * Math.sin(a)).toFixed(1),
        stroke: isMajor ? accentCol : "var(--text-muted)",
        "stroke-width": isMajor ? 2.6 : 1.5,
        "stroke-linecap": "round",
        opacity: isMajor ? 0.75 : 0.4,
      }, dialSvg);
    }

    // Thick directional arc along rim from 12 toward targetHour
    const hourDegMap = { 12: -90, 3: 0, 6: 90, 9: 180 };
    const startDeg = -90 + (isCCW ? -18 : 18);
    const endDeg = hourDegMap[targetHour] + (isCCW ? 21 : -21);
    const arc = buildClockArcPath(cx, cy, 80, startDeg, endDeg, isCCW);
    el("path", {
      d: arc.d,
      fill: "none",
      stroke: accentCol,
      "stroke-width": 6.5,
      "stroke-linecap": "round",
    }, dialSvg);
    // Filled solid arrowhead at end of arc
    const ax = arc.endX;
    const ay = arc.endY;
    const tx = arc.tangX;
    const ty = arc.tangY;
    const nx = -ty;
    const ny = tx;
    const tip = [ax + tx * 9, ay + ty * 9];
    const left = [ax - tx * 6 + nx * 8, ay - ty * 6 + ny * 8];
    const right = [ax - tx * 6 - nx * 8, ay - ty * 6 - ny * 8];
    el("polygon", {
      points: tip[0].toFixed(1) + "," + tip[1].toFixed(1) + " " + left[0].toFixed(1) + "," + left[1].toFixed(1) + " " + right[0].toFixed(1) + "," + right[1].toFixed(1),
      fill: accentCol,
    }, dialSvg);

    // 12, 3, 6, 9 number badges
    const majorHours = [
      { h: 12, x: cx, y: 17 },
      { h: 3, x: dialSize - 18, y: cy + 1 },
      { h: 6, x: cx, y: dialSize - 17 },
      { h: 9, x: 18, y: cy + 1 },
    ];
    majorHours.forEach(function (mh) {
      const isStart = mh.h === 12;
      const isTarget = mh.h === targetHour;
      const bg = isTarget ? accentCol : (isStart ? "var(--surface)" : "transparent");
      const strokeC = (isStart || isTarget) ? accentCol : "none";
      const txtC = isTarget ? "#fff" : (isStart ? accentCol : "var(--text-muted)");
      if (isStart || isTarget) {
        el("circle", {
          cx: mh.x, cy: mh.y, r: isTarget ? 15 : 13.5,
          fill: bg, stroke: strokeC, "stroke-width": 2.4,
          class: isTarget && !facts.solved ? "clock-target-pulse" : "",
        }, dialSvg);
      }
      const t = el("text", {
        x: mh.x, y: mh.y + 5.5,
        "text-anchor": "middle",
        "font-size": (isStart || isTarget) ? 14 : 13,
        "font-weight": 900,
        fill: txtC,
      }, dialSvg);
      t.textContent = String(mh.h);
    });

    dialWrap.appendChild(dialSvg);

    // Shape centered inside the clock dial (rotates smoothly when solved!)
    const centerBox = document.createElement("div");
    centerBox.className = "rot-dial-center";
    const tSvg = makeSpatialShapeThumb(level.base_cells, level.anchor_cell, "#4c6ef5", 98);
    tSvg.classList.add("rot-target-svg");
    if (facts.solved) tSvg.style.transform = "rotate(" + animDeg + "deg)";
    centerBox.appendChild(tSvg);
    dialWrap.appendChild(centerBox);

    stagePanel.appendChild(dialWrap);
    wrap.appendChild(stagePanel);

    // Clear visual separator between target stage and choices
    const divider = document.createElement("div");
    divider.className = "rot-divider";
    divider.innerHTML = "<span class='rot-divider-pill'>👇 Pick the matching shape below</span>";
    wrap.appendChild(divider);

    const grid = document.createElement("div");
    grid.className = "rot-options-grid";
    const wrongSet = new Set(data.wrong_ids || []);
    level.options.forEach(function (opt) {
      const isWrong = wrongSet.has(opt.id);
      const isBot = level.bot_wrong_id === opt.id;
      const isRight = facts.solved && opt.is_correct;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rot-opt-card" + (isRight ? " correct" : (isWrong ? " wrong" : (isBot ? " bot-wrong" : "")));
      btn.disabled = facts.solved || isWrong;
      if (isBot && !isWrong) {
        const tag = document.createElement("span");
        tag.className = "bot-tag";
        tag.textContent = "🤪 Bot";
        btn.appendChild(tag);
      }
      btn.appendChild(makeSpatialShapeThumb(opt.cells, opt.anchor, isRight ? "#2b8a3e" : (isWrong ? "#c92a2a" : "#748ffc"), 104));
      const lbl = document.createElement("span");
      lbl.className = "rot-opt-lbl";
      lbl.textContent = isRight ? ("Option " + opt.id + " ✓") : (isWrong ? (opt.kind === "mirrored" ? "Flipped!" : "Not a match") : ("Option " + opt.id));
      btn.appendChild(lbl);
      btn.addEventListener("click", function () {
        if (facts.solved || isWrong) return;
        data.picked_id = opt.id;
        if (opt.is_correct) SoundFX.place();
        else { if (data.wrong_ids.indexOf(opt.id) < 0) data.wrong_ids.push(opt.id); SoundFX.bonk(); }
        pushHistory();
        render();
      });
      grid.appendChild(btn);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  function renderSpatialCubes(level, data, facts) {
    const wrap = document.createElement("div");
    wrap.className = "cubes-wrap";
    const stage = document.createElement("div");
    stage.className = "cubes-stage";
    const isoCard = document.createElement("div");
    isoCard.className = "cubes-iso-card";

    const isBp = level.subkind === "blueprint";
    const gs = level.grid_size;
    const dx = 26;
    const dy = 15;
    const dz = 30;
    const vbW = isBp ? 304 : 260;
    const vbH = isBp ? 276 : 232;
    const cx0 = vbW / 2;
    const cy0 = isBp ? 148 : 132;
    const baseYOff = cy0 - (gs - 1) * dy + 24;
    const isoPt = function (gx, gy) {
      return {
        x: cx0 + (gx - gy) * dx,
        y: baseYOff + (gx + gy) * dy,
      };
    };

    const svg = el("svg", { viewBox: "0 0 " + vbW + " " + vbH, class: "cubes-iso-svg", "aria-label": "3D cube tower" });

    // Base grid tiles
    for (let x = 0; x < gs; x++) {
      for (let y = 0; y < gs; y++) {
        const px = cx0 + (x - y) * dx;
        const py = baseYOff + (x + y) * dy;
        el("polygon", {
          points: [[px, py - dy], [px + dx, py], [px, py + dy], [px - dx, py]].map(function (p) { return p.join(","); }).join(" "),
          fill: "var(--svg-tile)", stroke: "var(--border)", "stroke-width": 1.2,
        }, svg);
      }
    }

    // Highlighted viewed base edge (behind/under cubes)
    if (isBp) {
      const pBL = isoPt(-0.5, gs - 0.5);   // Left corner of base plate (x=0, y=gs)
      const pBM = isoPt(gs - 0.5, gs - 0.5); // Bottom-front corner (x=gs, y=gs)
      const pBR = isoPt(gs - 0.5, -0.5);   // Right corner (x=gs, y=0)
      const edgeLine = level.view === "side"
        ? [pBM, pBR]
        : [pBL, pBM];
      el("line", {
        x1: edgeLine[0].x, y1: edgeLine[0].y, x2: edgeLine[1].x, y2: edgeLine[1].y,
        stroke: "var(--accent)", "stroke-width": 7, "stroke-linecap": "round", opacity: 0.35,
      }, svg);
      el("line", {
        x1: edgeLine[0].x, y1: edgeLine[0].y, x2: edgeLine[1].x, y2: edgeLine[1].y,
        stroke: "var(--accent)", "stroke-width": 4, "stroke-linecap": "round",
      }, svg);
    }

    const colors = [
      { top: "#748ffc", left: "#5c7cfa", right: "#3b5bdb" },
      { top: "#ffd43b", left: "#fcc419", right: "#e67700" },
      { top: "#63e6be", left: "#38d9a9", right: "#099268" },
      { top: "#ffa8a8", left: "#ff8787", right: "#e03131" },
    ];
    level.cubes.filter(function (c) { return state.cubeSliceZ === null || c[2] <= state.cubeSliceZ; })
      .slice().sort(function (a, b) { return (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]) || a[0] - b[0] || a[1] - b[1]; })
      .forEach(function (c) {
        const px = cx0 + (c[0] - c[1]) * dx;
        const py = baseYOff + (c[0] + c[1]) * dy - c[2] * dz;
        const col = colors[c[2] % colors.length];
        function poly(pts, fill) {
          el("polygon", { points: pts.map(function (p) { return p.join(","); }).join(" "), fill: fill, stroke: "rgba(18,22,33,0.5)", "stroke-width": 1.3, "stroke-linejoin": "round" }, svg);
        }
        poly([[px - dx, py - dz], [px, py + dy - dz], [px, py + dy], [px - dx, py]], col.left);
        poly([[px, py + dy - dz], [px + dx, py - dz], [px + dx, py], [px, py + dy]], col.right);
        poly([[px, py - dy - dz], [px + dx, py - dz], [px, py + dy - dz], [px - dx, py - dz]], col.top);
      });

    // Big bold directional arrow + icon badge + paired green (L) / orange (R) edge markers
    if (isBp) {
      const pBL = isoPt(-0.5, gs - 0.5);
      const pBM = isoPt(gs - 0.5, gs - 0.5);
      const pBR = isoPt(gs - 0.5, -0.5);

      function drawBigArrow(x1, y1, x2, y2, color) {
        const adx = x2 - x1;
        const ady = y2 - y1;
        const len = Math.hypot(adx, ady) || 1;
        const ux = adx / len;
        const uy = ady / len;
        const nx = -uy;
        const ny = ux;
        const sx2 = x2 - ux * 12;
        const sy2 = y2 - uy * 12;
        el("line", { x1: x1, y1: y1, x2: sx2, y2: sy2, stroke: "#fff", "stroke-width": 10.5, "stroke-linecap": "round" }, svg);
        el("line", { x1: x1, y1: y1, x2: sx2, y2: sy2, stroke: color, "stroke-width": 6.5, "stroke-linecap": "round" }, svg);
        const pts = [
          [x2, y2],
          [x2 - ux * 16 + nx * 10, y2 - uy * 16 + ny * 10],
          [x2 - ux * 16 - nx * 10, y2 - uy * 16 - ny * 10],
        ].map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
        el("polygon", { points: pts, fill: color, stroke: "#fff", "stroke-width": 2, "stroke-linejoin": "round" }, svg);
      }

      function drawBadgePill(bx, by, txt, col) {
        const g = el("g", {}, svg);
        el("rect", { x: bx - 52, y: by - 13, width: 104, height: 26, rx: 13, fill: col, stroke: "#fff", "stroke-width": 2 }, g);
        const t = el("text", { x: bx, y: by + 4.5, "text-anchor": "middle", "font-size": 12, "font-weight": 900, fill: "#fff" }, g);
        t.textContent = txt;
      }

      function drawEdgeMarker(pt, fill, lbl) {
        el("circle", { cx: pt.x, cy: pt.y, r: 9.5, fill: fill, stroke: "#fff", "stroke-width": 2.2 }, svg);
        const t = el("text", { x: pt.x, y: pt.y + 4, "text-anchor": "middle", "font-size": 10, "font-weight": 900, fill: "#fff" }, svg);
        t.textContent = lbl;
      }

      if (level.view === "top") {
        drawBadgePill(cx0, 18, "🚁 TOP VIEW", "#3b5bdb");
        drawBigArrow(cx0, 34, cx0, 74, "#3b5bdb");
        drawEdgeMarker({ x: pBL.x - 10, y: pBL.y + 4 }, "#2b8a3e", "L");
        drawEdgeMarker({ x: pBM.x, y: pBM.y + 12 }, "#f08c00", "R");
      } else if (level.view === "front") {
        const mx = (pBL.x + pBM.x) / 2;
        const my = (pBL.y + pBM.y) / 2;
        drawBigArrow(mx - 44, my + 40, mx - 6, my + 7, "#3b5bdb");
        drawBadgePill(64, vbH - 18, "👀 FRONT", "#3b5bdb");
        drawEdgeMarker({ x: pBL.x - 11, y: pBL.y + 2 }, "#2b8a3e", "L");
        drawEdgeMarker({ x: pBM.x + 2, y: pBM.y + 12 }, "#f08c00", "R");
      } else {
        const mx = (pBM.x + pBR.x) / 2;
        const my = (pBM.y + pBR.y) / 2;
        drawBigArrow(mx + 44, my + 40, mx + 6, my + 7, "#3b5bdb");
        drawBadgePill(vbW - 64, vbH - 18, "👀 SIDE", "#3b5bdb");
        drawEdgeMarker({ x: pBM.x - 2, y: pBM.y + 12 }, "#2b8a3e", "L");
        drawEdgeMarker({ x: pBR.x + 11, y: pBR.y + 2 }, "#f08c00", "R");
      }
    }
    isoCard.appendChild(svg);

    const maxZ = level.cubes.reduce(function (m, c) { return Math.max(m, c[2]); }, 0);
    if (maxZ >= 1 && (facts.solved || level.subkind === "blueprint")) {
      const sBar = document.createElement("div");
      sBar.className = "slice-bar";
      const allBtn = document.createElement("button");
      allBtn.type = "button";
      allBtn.className = "gen-pill mini" + (state.cubeSliceZ === null ? " selected" : "");
      allBtn.textContent = "All";
      allBtn.addEventListener("click", function () { state.cubeSliceZ = null; SoundFX.click(); render(); });
      sBar.appendChild(allBtn);
      for (let z = 0; z <= maxZ; z++) {
        const zb = document.createElement("button");
        zb.type = "button";
        zb.className = "gen-pill mini" + (state.cubeSliceZ === z ? " selected" : "");
        zb.textContent = "Floor " + (z + 1);
        zb.addEventListener("click", function () { state.cubeSliceZ = z; SoundFX.click(); render(); });
        sBar.appendChild(zb);
      }
      isoCard.appendChild(sBar);
    }
    stage.appendChild(isoCard);

    if (level.subkind === "blueprint") {
      const bpCard = document.createElement("div");
      bpCard.className = "blueprint-card";
      const bpTitle = document.createElement("div");
      bpTitle.className = "blueprint-title";
      bpTitle.textContent = level.view_label + " Shadow Map";
      bpCard.appendChild(bpTitle);
      const grid = document.createElement("div");
      grid.className = "blueprint-grid";
      grid.style.gridTemplateColumns = "repeat(" + level.proj_cols + ", 1fr)";
      const userSet = new Set(data.user_grid || []);
      for (let r = 0; r < level.proj_rows; r++) {
        for (let c = 0; c < level.proj_cols; c++) {
          const k = E.cellKey(c, r);
          const on = userSet.has(k);
          const cell = document.createElement("button");
          cell.type = "button";
          cell.className = "bp-cell" + (on ? (facts.solved ? " solved-on" : " on") : "");
          cell.addEventListener("click", function () {
            if (facts.solved) return;
            const next = new Set(data.user_grid || []);
            if (next.has(k)) next.delete(k);
            else next.add(k);
            data.user_grid = Array.from(next).sort();
            pushHistory();
            SoundFX.click();
            render();
          });
          grid.appendChild(cell);
        }
      }
      bpCard.appendChild(grid);
      // Matching colored Left (green) / Right (orange) alignment bar
      const lrBar = document.createElement("div");
      lrBar.className = "bp-lr-bar";
      lrBar.innerHTML = "<span class='bp-dot left'>L</span><span class='bp-lr-line'></span><span class='bp-dot right'>R</span>";
      bpCard.appendChild(lrBar);
      const cap = document.createElement("div");
      cap.className = "bp-axis-caption";
      cap.textContent = level.view === "top" ? "Back row on top · Front edge below" : "Floor row on bottom · Roof on top";
      bpCard.appendChild(cap);
      stage.appendChild(bpCard);
      wrap.appendChild(stage);
      return wrap;
    }

    wrap.appendChild(stage);
    const numRow = document.createElement("div");
    numRow.className = "cubes-count-row";
    const wrongSet = new Set(data.wrong_guesses || []);
    (level.choices || []).forEach(function (n) {
      const isWrong = wrongSet.has(n);
      const isRight = facts.solved && n === facts.total;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cube-num-btn" + (isRight ? " correct" : (isWrong ? " wrong" : ""));
      b.disabled = facts.solved || isWrong;
      b.textContent = level.bot_guess === n && !isWrong ? (n + " 🤪") : String(n);
      b.addEventListener("click", function () {
        if (facts.solved || isWrong) return;
        data.guess = n;
        if (n === facts.total) SoundFX.place();
        else { if (data.wrong_guesses.indexOf(n) < 0) data.wrong_guesses.push(n); SoundFX.bonk(); }
        pushHistory();
        render();
      });
      numRow.appendChild(b);
    });
    wrap.appendChild(numRow);
    return wrap;
  }

  function drawSpatialNetSvg(cells, sizePx, opts) {
    const o = opts || {};
    const norm = E.normalizeCells(cells);
    const bb = E.getBoundingBox(norm);
    const maxDim = Math.max(bb.w, bb.h, 3);
    const pad = 10;
    const cell = (sizePx - pad * 2) / maxDim;
    const ox = pad + ((maxDim - bb.w) * cell) / 2;
    const oy = pad + ((maxDim - bb.h) * cell) / 2;
    const svg = el("svg", { viewBox: "0 0 " + sizePx + " " + sizePx });
    const cellSet = new Set(norm.map(function (c) { return E.cellKey(c[0], c[1]); }));
    norm.forEach(function (c) {
      const k = E.cellKey(c[0], c[1]);
      const isStar = o.starKey === k;
      const isOpp = o.oppKey === k;
      const isWrong = o.wrongSet && o.wrongSet.has(k);
      const g = el("g", { class: o.onCellClick ? "net-cell-hit" : "" }, svg);
      el("rect", { x: ox + c[0] * cell + 1, y: oy + c[1] * cell + 1, width: cell - 2, height: cell - 2, rx: 4, fill: isOpp ? "#2b8a3e" : (isStar ? "#fab005" : (isWrong ? "#fa5252" : (o.fill || "#5c7cfa"))), opacity: isWrong ? 0.55 : 0.95, stroke: "rgba(255,255,255,0.85)", "stroke-width": 1.6 }, g);
      if (cellSet.has(E.cellKey(c[0] + 1, c[1]))) el("line", { x1: ox + (c[0] + 1) * cell, y1: oy + c[1] * cell + 3, x2: ox + (c[0] + 1) * cell, y2: oy + (c[1] + 1) * cell - 3, stroke: "#fff", "stroke-width": 1.5, "stroke-dasharray": "3 3" }, g);
      if (cellSet.has(E.cellKey(c[0], c[1] + 1))) el("line", { x1: ox + c[0] * cell + 3, y1: oy + (c[1] + 1) * cell, x2: ox + (c[0] + 1) * cell - 3, y2: oy + (c[1] + 1) * cell, stroke: "#fff", "stroke-width": 1.5, "stroke-dasharray": "3 3" }, g);
      if (isStar) el("text", { x: ox + c[0] * cell + cell / 2, y: oy + c[1] * cell + cell / 2 + Math.round(cell * 0.16), "text-anchor": "middle", "font-size": Math.round(cell * 0.48) }, g).textContent = "⭐";
      else if (o.faceLabels && o.faceLabels[k]) el("text", { x: ox + c[0] * cell + cell / 2, y: oy + c[1] * cell + cell / 2 + 4, "text-anchor": "middle", "font-size": Math.max(9, Math.round(cell * 0.2)), "font-weight": 900, fill: "#fff" }, g).textContent = o.faceLabels[k].label.slice(0, 3).toUpperCase();
      if (o.onCellClick) g.addEventListener("click", function () { o.onCellClick(k); });
    });
    return svg;
  }

  function renderSpatialNets(level, data, facts) {
    const wrap = document.createElement("div");
    wrap.className = "nets-wrap";
    if (level.bonus_age) {
      const badge = document.createElement("div");
      badge.className = "bonus-age-pill";
      badge.textContent = "⭐ " + level.bonus_age + " Bonus Challenge";
      wrap.appendChild(badge);
    }
    if (level.subkind === "opposite_face") {
      const wrongSet = new Set(data.wrong_cells || []);
      const starKey = E.cellKey(level.star_cell[0], level.star_cell[1]);
      const svg = drawSpatialNetSvg(level.cells, 260, {
        starKey: starKey, oppKey: facts.solved ? facts.oppositeKey : null, wrongSet: wrongSet, faceLabels: facts.solved ? facts.faceMap : null,
        onCellClick: function (k) {
          if (facts.solved || k === starKey || wrongSet.has(k)) return;
          data.picked_cell = k;
          if (k === facts.oppositeKey) SoundFX.place();
          else { data.wrong_cells.push(k); SoundFX.bonk(); }
          pushHistory();
          render();
        },
      });
      svg.classList.add("net-single-svg");
      wrap.appendChild(svg);
      return wrap;
    }
    const grid = document.createElement("div");
    grid.className = "nets-grid";
    const wrongSet = new Set(data.wrong_ids || []);
    level.options.forEach(function (opt) {
      const isWrong = wrongSet.has(opt.id);
      const isRight = facts.solved && opt.is_correct;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "net-card" + (isRight ? " correct" : (isWrong ? " wrong" : ""));
      card.disabled = facts.solved || isWrong;
      const folded = facts.solved && isRight && opt.folds_ok ? E.simulateCubeNet(opt.cells) : null;
      card.appendChild(drawSpatialNetSvg(opt.cells, 118, { fill: isRight ? (level.subkind === "pick_broken" ? "#c2255c" : "#2b8a3e") : (isWrong ? "#c92a2a" : "#4c6ef5"), faceLabels: folded ? folded.faceMap : null }));
      const lbl = document.createElement("span");
      lbl.className = "rot-opt-lbl";
      lbl.textContent = isRight ? (level.subkind === "pick_broken" ? "Overlaps! ✓" : "Valid Cube! ✓") : (isWrong ? (opt.folds_ok ? "Actually works!" : "Overlaps!") : ("Net " + opt.id));
      card.appendChild(lbl);
      card.addEventListener("click", function () {
        if (facts.solved || isWrong) return;
        data.picked_id = opt.id;
        if (opt.is_correct) SoundFX.place();
        else { if (data.wrong_ids.indexOf(opt.id) < 0) data.wrong_ids.push(opt.id); SoundFX.bonk(); }
        pushHistory();
        render();
      });
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  function renderSpatial(level, data, facts) {
    if (level.mode === "rotation") return renderSpatialRotation(level, data, facts);
    if (level.mode === "cubes") return renderSpatialCubes(level, data, facts);
    if (level.mode === "nets") return renderSpatialNets(level, data, facts);
    return renderSpatialPolyomino(level, data, facts);
  }

  // -------------------------------------------------------------------
  // Module renderers
  // -------------------------------------------------------------------
  function renderMatchsticks(level, data, facts, anim) {
    const isTri = level.grid_type === "tri";
    const isEq = level.grid_type === "equation";
    const allowDiag = !!level.allow_diag;
    const edgeSet = new Set(data.edges || []);
    const sharedSet = new Set(facts.shared_edges || []);
    const looseSet = new Set(facts.loose_sticks || []);
    const isMove = level.mode === "move" || level.mode === "move_or_remove";
    const validEdges = E.getValidMatchEdges(level);
    const initSet = new Set(level.initial_edges || []);

    if (isEq) {
      const width = 540;
      const height = 186;
      const segW = 66;
      const segH = 60;
      const topY = 32;
      const midY = topY + segH;
      const botY = midY + segH;
      const digitX = { d0: 28, d1: 194, d2: 392 };
      const opCx = 144;
      const eqCx = 324;

      const eqCoords = function (eid) {
        const parts = eid.split(":");
        const prefix = parts[0];
        const seg = parts[1];
        if (prefix === "op") {
          if (seg === "h") return { x1: opCx - 24, y1: midY, x2: opCx + 24, y2: midY };
          return { x1: opCx, y1: midY - 24, x2: opCx, y2: midY + 24 };
        }
        const x0 = digitX[prefix] || 0;
        const x1 = x0 + segW;
        if (seg === "t") return { x1: x0, y1: topY, x2: x1, y2: topY };
        if (seg === "m") return { x1: x0, y1: midY, x2: x1, y2: midY };
        if (seg === "b") return { x1: x0, y1: botY, x2: x1, y2: botY };
        if (seg === "tl") return { x1: x0, y1: topY, x2: x0, y2: midY };
        if (seg === "tr") return { x1: x1, y1: topY, x2: x1, y2: midY };
        if (seg === "bl") return { x1: x0, y1: midY, x2: x0, y2: botY };
        return { x1: x1, y1: midY, x2: x1, y2: botY };
      };

      const verts = [];
      ["d0", "d1", "d2"].forEach(function (p) {
        const x0 = digitX[p];
        [topY, midY, botY].forEach(function (yv) {
          verts.push({ x: x0, y: yv });
          verts.push({ x: x0 + segW, y: yv });
        });
      });

      const svg = el("svg", {
        class: "board-svg eq-board-svg",
        viewBox: "0 0 " + width + " " + height,
        role: "img",
        "aria-label": level.title,
      });

      // Subtle slot backgrounds for digits and operator
      ["d0", "d1", "d2"].forEach(function (p) {
        el("rect", {
          x: digitX[p] - 12, y: topY - 14, width: segW + 24, height: segH * 2 + 28,
          rx: 14, fill: "var(--svg-tile)", opacity: 0.45, "pointer-events": "none",
        }, svg);
      });
      // Fixed "=" sign (non-editable muted metal sticks)
      [midY - 12, midY + 12].forEach(function (yy) {
        el("line", {
          x1: eqCx - 22, y1: yy, x2: eqCx + 22, y2: yy,
          stroke: "var(--text-muted)", "stroke-width": 8, "stroke-linecap": "round", opacity: 0.55,
          "pointer-events": "none",
        }, svg);
      });

      const matchWrap = document.createElement("div");
      matchWrap.className = "match-wrap";
      const trashEl = document.createElement("div");
      trashEl.className = "drag-trash-zone";
      trashEl.textContent = "🗑️ Drop here to remove";
      drawMatchEdgesAndVerts(svg, validEdges, data.edges || [], eqCoords, verts, {
        level: level, data: data, edgeSet: edgeSet,
        sharedSet: sharedSet, looseSet: looseSet, initSet: initSet, isMove: isMove,
        allowDiag: false, anim: anim, trashEl: trashEl,
      });
      matchWrap.appendChild(svg);
      if (level.mode === "remove" || level.mode === "move_or_remove") matchWrap.appendChild(trashEl);
      return matchWrap;
    }

    let coords;
    let width;
    let height;
    let vertices = [];

    if (isTri) {
      const SQRT3_H = Math.sqrt(3) / 2;
      const L = 90;
      const rawVerts = new Map();
      validEdges.forEach(function (eid) {
        E.triEdgeEndpoints(eid).forEach(function (pt) {
          rawVerts.set(pt[0] + "," + pt[1], pt);
        });
      });

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      rawVerts.forEach(function (pt) {
        const sx = (pt[0] + 0.5 * pt[1]) * L;
        const sy = pt[1] * L * SQRT3_H;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      });
      if (!isFinite(minX)) { minX = 0; maxX = L; minY = 0; maxY = L; }

      const pad = 42;
      const offX = pad - minX;
      const offY = pad - minY;
      width = (maxX - minX) + pad * 2;
      height = (maxY - minY) + pad * 2;

      const projTri = function (q, r) {
        return { x: (q + 0.5 * r) * L + offX, y: r * L * SQRT3_H + offY };
      };
      rawVerts.forEach(function (pt) { vertices.push(projTri(pt[0], pt[1])); });
      coords = function (eid) {
        const eps = E.triEdgeEndpoints(eid);
        const p1 = projTri(eps[0][0], eps[0][1]);
        const p2 = projTri(eps[1][0], eps[1][1]);
        return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
      };

      const svg = el("svg", {
        class: "board-svg",
        viewBox: "0 0 " + width.toFixed(1) + " " + height.toFixed(1),
        role: "img",
        "aria-label": level.title,
      });

      // Soft fills for completed equilateral triangles (small green, big indigo)
      (facts.triangles || []).forEach(function (tr) {
        const pts = tr.pts.map(function (p) {
          const pp = projTri(p[0], p[1]);
          return pp.x.toFixed(1) + "," + pp.y.toFixed(1);
        }).join(" ");
        el("polygon", {
          points: pts,
          class: "shape-fill-in",
          fill: tr.size > 1 ? "rgba(76, 110, 245, 0.11)" : "rgba(43, 138, 62, 0.14)",
          stroke: tr.size > 1 ? "rgba(76, 110, 245, 0.38)" : "none",
          "stroke-width": tr.size > 1 ? 2.2 : 0,
          "pointer-events": "none",
        }, svg);
      });

      const matchWrap = document.createElement("div");
      matchWrap.className = "match-wrap";
      if (level.flip_label) {
        const fb = document.createElement("div");
        fb.className = "match-goal-banner";
        fb.textContent = level.flip_label;
        matchWrap.appendChild(fb);
      }
      if (level.star_cell && !Array.isArray(level.star_cell) && level.star_cell.kind) {
        const sc = level.star_cell;
        const p1 = projTri(sc.q, sc.r);
        const p2 = sc.kind === "d" ? projTri(sc.q + 1, sc.r) : projTri(sc.q - 1, sc.r + 1);
        const p3 = sc.kind === "d" ? projTri(sc.q, sc.r + 1) : projTri(sc.q, sc.r + 1);
        const sx = (p1.x + p2.x + p3.x) / 3;
        const sy = (p1.y + p2.y + p3.y) / 3;
        el("circle", { cx: sx.toFixed(1), cy: sy.toFixed(1), r: 19, fill: "rgba(250, 176, 5, 0.25)", stroke: "#fab005", "stroke-width": 2, class: "star-goal-pulse", "pointer-events": "none" }, svg);
        const st = el("text", { x: sx.toFixed(1), y: (sy + 8).toFixed(1), "text-anchor": "middle", "font-size": 24, "pointer-events": "none" }, svg);
        st.textContent = "⭐";
      }
      const trashEl = document.createElement("div");
      trashEl.className = "drag-trash-zone";
      trashEl.textContent = "🗑️ Drop here to remove";
      drawMatchEdgesAndVerts(svg, validEdges, data.edges || [], coords, vertices, {
        level: level, data: data, edgeSet: edgeSet,
        sharedSet: sharedSet, looseSet: looseSet, initSet: initSet, isMove: isMove,
        allowDiag: false, anim: anim, trashEl: trashEl,
      });
      matchWrap.appendChild(svg);
      if (level.mode === "remove" || level.mode === "move_or_remove") matchWrap.appendChild(trashEl);
      return matchWrap;
    }

    // Square grid (with optional 45-degree diagonals!)
    const cols = level.cols;
    const rows = level.rows;
    const cell = cols <= 2 ? 116 : cols === 3 ? 90 : cols === 4 ? 82 : 70;
    const pad = 38;
    width = cols * cell + pad * 2;
    height = rows * cell + pad * 2;

    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        vertices.push({ x: pad + x * cell, y: pad + y * cell });
      }
    }

    coords = function (eid) {
      const p = parseEdge(eid);
      if (p.orient === "h") {
        return { x1: pad + p.x * cell, y1: pad + p.y * cell, x2: pad + (p.x + 1) * cell, y2: pad + p.y * cell };
      }
      if (p.orient === "v") {
        return { x1: pad + p.x * cell, y1: pad + p.y * cell, x2: pad + p.x * cell, y2: pad + (p.y + 1) * cell };
      }
      if (p.orient === "d1") {
        return { x1: pad + p.x * cell, y1: pad + p.y * cell, x2: pad + (p.x + 1) * cell, y2: pad + (p.y + 1) * cell };
      }
      return { x1: pad + (p.x + 1) * cell, y1: pad + p.y * cell, x2: pad + p.x * cell, y2: pad + (p.y + 1) * cell };
    };

    const svg = el("svg", {
      class: "board-svg",
      viewBox: "0 0 " + width + " " + height,
      role: "img",
      "aria-label": level.title,
    });

    // Fills for completed squares & tilted diamonds
    (facts.squares || []).forEach(function (sq) {
      if (sq.kind === "diamond" && sq.pts) {
        const pts = sq.pts.map(function (p) {
          return (pad + p[0] * cell) + "," + (pad + p[1] * cell);
        }).join(" ");
        el("polygon", {
          points: pts,
          class: "shape-fill-in",
          fill: "rgba(214, 51, 108, 0.12)",
          stroke: "rgba(214, 51, 108, 0.4)",
          "stroke-width": 2,
          "pointer-events": "none",
        }, svg);
      } else {
        el("rect", {
          x: pad + sq.x * cell + 5,
          y: pad + sq.y * cell + 5,
          width: sq.size * cell - 10,
          height: sq.size * cell - 10,
          rx: 10,
          class: "shape-fill-in",
          fill: sq.size > 1 ? "rgba(76, 110, 245, 0.11)" : "rgba(43, 138, 62, 0.13)",
          stroke: sq.size > 1 ? "rgba(76, 110, 245, 0.4)" : "none",
          "stroke-width": sq.size > 1 ? 2 : 0,
          "pointer-events": "none",
        }, svg);
      }
    });

    // Fills for right triangles when diagonals are enabled
    (facts.triangles || []).forEach(function (tr) {
      if (!tr.pts) return;
      const pts = tr.pts.map(function (p) {
        return (pad + p[0] * cell) + "," + (pad + p[1] * cell);
      }).join(" ");
      el("polygon", {
        points: pts,
        class: "shape-fill-in",
        fill: "rgba(12, 133, 153, 0.12)",
        "pointer-events": "none",
      }, svg);
    });

    const matchWrap = document.createElement("div");
    matchWrap.className = "match-wrap";
    if (level.flip_label) {
      const fb = document.createElement("div");
      fb.className = "match-goal-banner";
      fb.textContent = level.flip_label;
      matchWrap.appendChild(fb);
    }
    if (Array.isArray(level.star_cell)) {
      const sx = pad + (level.star_cell[0] + 0.5) * cell;
      const sy = pad + (level.star_cell[1] + 0.5) * cell;
      el("circle", { cx: sx, cy: sy, r: 24, fill: "rgba(250, 176, 5, 0.25)", stroke: "#fab005", "stroke-width": 2.4, class: "star-goal-pulse", "pointer-events": "none" }, svg);
      const st = el("text", { x: sx, y: sy + 10, "text-anchor": "middle", "font-size": 28, "pointer-events": "none" }, svg);
      st.textContent = "⭐";
    }
    const trashEl = document.createElement("div");
    trashEl.className = "drag-trash-zone";
    trashEl.textContent = "🗑️ Drop here to remove";
    drawMatchEdgesAndVerts(svg, validEdges, data.edges || [], coords, vertices, {
      level: level, data: data, edgeSet: edgeSet,
      sharedSet: sharedSet, looseSet: looseSet, initSet: initSet, isMove: isMove,
      allowDiag: allowDiag, anim: anim, trashEl: trashEl,
    });
    matchWrap.appendChild(svg);
    if (level.mode === "remove" || level.mode === "move_or_remove") matchWrap.appendChild(trashEl);
    return matchWrap;
  }

  function drawMatchEdgesAndVerts(svg, validEdges, activeEdges, coords, vertices, ctx) {
    const level = ctx.level;
    const data = ctx.data;
    const edgeSet = ctx.edgeSet;
    const sharedSet = ctx.sharedSet;
    const looseSet = ctx.looseSet;
    const initSet = ctx.initSet;
    const isMove = ctx.isMove;
    const allowDiag = ctx.allowDiag;
    const anim = ctx.anim;
    const trashEl = ctx.trashEl;
    const canRemove = level.mode === "remove" || level.mode === "move_or_remove";

    const eligibleSlots = [];
    const slotLines = [];

    // Empty slots (suppress crossing diagonal slot in square+diag mode)
    validEdges.forEach(function (eid) {
      if (edgeSet.has(eid)) return;
      if (allowDiag) {
        if (eid.indexOf("d1:") === 0 && edgeSet.has("d2:" + eid.slice(3))) return;
        if (eid.indexOf("d2:") === 0 && edgeSet.has("d1:" + eid.slice(3))) return;
      }
      const c = coords(eid);
      const angleDeg = Math.atan2(c.y2 - c.y1, c.x2 - c.x1) * 180 / Math.PI;
      eligibleSlots.push({ eid: eid, c: c, angleDeg: angleDeg });
      const isDiagSlot = eid.indexOf("d1:") === 0 || eid.indexOf("d2:") === 0;
      const isRemovedSlot = !isDiagSlot && level.mode === "remove" && initSet.has(eid);
      const showSlotPulse = !state.replayActive && isMove && !!state.selectedStick;
      const sLine = el("line", {
        x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2,
        class: (showSlotPulse ? "slot-pulse " : "") + (isRemovedSlot ? "removed-slot" : ""),
        stroke: isRemovedSlot
          ? "rgba(76, 110, 245, 0.36)"
          : (isDiagSlot ? "rgba(12, 133, 153, 0.22)" : (showSlotPulse ? "rgba(76, 110, 245, 0.45)" : "rgba(108, 100, 90, 0.25)")),
        "stroke-width": isRemovedSlot ? 4.5 : (isDiagSlot ? 2.5 : (showSlotPulse ? 4.5 : 4)),
        "stroke-linecap": "round",
        "stroke-dasharray": isRemovedSlot ? "5 7" : (isDiagSlot ? "4 10" : "3 9"),
      }, svg);
      slotLines.push(sLine);

      if (!state.replayActive && isMove && state.selectedStick) {
        const hit = el("line", {
          x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2,
          stroke: "transparent", "stroke-width": isDiagSlot ? 20 : 26, class: "hit",
        }, svg);
        hit.addEventListener("click", function () {
          const from = state.selectedStick;
          state.selectedStick = null;
          data.edges = data.edges.filter(function (e) { return e !== from; }).concat([eid]).sort();
          pushHistory();
          SoundFX.stickPlace();
          triggerAnim("stick_place", eid);
          render();
        });
      } else if (!state.replayActive && level.mode === "move_or_remove" && !state.selectedStick) {
        const hit = el("line", {
          x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2,
          stroke: "transparent", "stroke-width": isDiagSlot ? 18 : 22, class: "hit",
        }, svg);
        hit.addEventListener("click", function () {
          data.edges = data.edges.concat([eid]).sort();
          pushHistory();
          SoundFX.stickPlace();
          triggerAnim("stick_place", eid);
          render();
        });
      } else if (!state.replayActive && level.mode === "remove" && initSet.has(eid)) {
        const hit = el("line", {
          x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2,
          stroke: "transparent", "stroke-width": 24, class: "hit",
        }, svg);
        hit.addEventListener("click", function () {
          data.edges = data.edges.concat([eid]).sort();
          pushHistory();
          SoundFX.stickPlace();
          triggerAnim("stick_place", eid);
          render();
        });
      }
    });

    const snapLayer = el("g", { class: "drag-snap-layer", "pointer-events": "none" }, svg);

    // Active wooden sticks
    activeEdges.forEach(function (eid) {
      const c = coords(eid);
      const isSel = state.selectedStick === eid;
      const isShared = sharedSet.has(eid);
      const isLoose = looseSet.has(eid);
      const justPlaced = !!(anim && anim.type === "stick_place" && anim.key === eid);

      const dx = c.x2 - c.x1;
      const dy = c.y2 - c.y1;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const ux = dx / len;
      const uy = dy / len;
      const inset = 10;
      const x1 = c.x1 + ux * inset;
      const y1 = c.y1 + uy * inset;
      const x2 = c.x2 - ux * inset;
      const y2 = c.y2 - uy * inset;
      const stickAngle = Math.atan2(dy, dx) * 180 / Math.PI;

      const stickG = el("g", justPlaced ? { class: "svg-pop", "pointer-events": "none" } : { "pointer-events": "none" }, svg);

      if (isSel) {
        el("line", {
          x1: x1, y1: y1, x2: x2, y2: y2,
          class: "pulse",
          stroke: "#f59e0b",
          "stroke-width": 20, "stroke-linecap": "round", opacity: 0.5,
        }, stickG);
      } else if (isShared) {
        el("line", {
          x1: x1, y1: y1, x2: x2, y2: y2,
          stroke: "#2b8a3e", "stroke-width": 18, "stroke-linecap": "round", opacity: 0.28,
        }, stickG);
      } else if (isLoose) {
        el("line", {
          x1: x1, y1: y1, x2: x2, y2: y2,
          stroke: "#e03131", "stroke-width": 17, "stroke-linecap": "round", opacity: 0.24,
        }, stickG);
      }

      el("line", {
        x1: x1, y1: y1, x2: x2, y2: y2,
        stroke: isSel ? "#f59e0b" : "#d49b57",
        "stroke-width": 10.5, "stroke-linecap": "round",
      }, stickG);
      el("line", {
        x1: x1, y1: y1, x2: x2, y2: y2,
        stroke: isSel ? "#fff3bf" : "#edd0a4",
        "stroke-width": 3, "stroke-linecap": "round", opacity: 0.72,
      }, stickG);
      el("circle", {
        cx: x2, cy: y2, r: 7.4,
        fill: isLoose ? "#c92a2a" : "#e03131",
        stroke: "#fff", "stroke-width": 1.8,
      }, stickG);

      if (!state.replayActive) {
        const hit = el("line", {
          x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2,
          stroke: "transparent", "stroke-width": 30, "pointer-events": "stroke", class: "hit draggable",
        }, svg);

        let snappedEid = null;
        let removeHot = false;

        function clearDragVisuals() {
          stickG.setAttribute("opacity", "1");
          snapLayer.innerHTML = "";
          slotLines.forEach(function (sl) { sl.classList.remove("slot-pulse"); });
          if (trashEl) {
            trashEl.classList.remove("visible");
            trashEl.classList.remove("hot");
          }
        }

        function findNearestSlot(clientX, clientY) {
          if (!isMove) return null;
          const pt = clientToSvg(svg, clientX, clientY);
          let best = null;
          let bestDist = 36;
          eligibleSlots.forEach(function (sl) {
            const d = pointToSegDist(pt.x, pt.y, sl.c.x1, sl.c.y1, sl.c.x2, sl.c.y2);
            if (d < bestDist) {
              bestDist = d;
              best = sl;
            }
          });
          return best;
        }

        attachDrag(hit, {
          makeGhost: function () {
            const svgRect = svg.getBoundingClientRect();
            const scale = svg.viewBox.baseVal && svg.viewBox.baseVal.width
              ? svgRect.width / svg.viewBox.baseVal.width
              : 1;
            return makeStickGhost(Math.max(52, len * scale), stickAngle);
          },
          onTap: function () {
            if (level.mode === "remove") {
              data.edges = data.edges.filter(function (e) { return e !== eid; });
              pushHistory();
              SoundFX.stickRemove();
              render();
            } else if (level.mode === "move_or_remove") {
              if (state.selectedStick === eid) {
                state.selectedStick = null;
                data.edges = data.edges.filter(function (e) { return e !== eid; });
                pushHistory();
                SoundFX.stickRemove();
                render();
              } else {
                state.selectedStick = eid;
                SoundFX.stickPick();
                render();
              }
            } else {
              const picking = state.selectedStick !== eid;
              state.selectedStick = picking ? eid : null;
              if (picking) SoundFX.stickPick();
              else SoundFX.select();
              render();
            }
          },
          onDragStart: function () {
            snappedEid = null;
            removeHot = false;
            SoundFX.stickPick();
            stickG.setAttribute("opacity", "0.25");
            if (isMove) slotLines.forEach(function (sl) { sl.classList.add("slot-pulse"); });
            if (canRemove && trashEl) trashEl.classList.add("visible");
          },
          onDragMove: function (mev, _ghost, setRot) {
            snapLayer.innerHTML = "";
            const best = findNearestSlot(mev.clientX, mev.clientY);
            if (best) {
              snappedEid = best.eid;
              removeHot = false;
              if (trashEl) trashEl.classList.remove("hot");
              el("line", {
                x1: best.c.x1, y1: best.c.y1, x2: best.c.x2, y2: best.c.y2,
                stroke: "#4c6ef5", "stroke-width": 12, "stroke-linecap": "round", opacity: 0.45,
              }, snapLayer);
              if (setRot) setRot(best.angleDeg);
            } else {
              snappedEid = null;
              if (setRot) setRot(stickAngle);
              if (canRemove) {
                const svgRect = svg.getBoundingClientRect();
                const trashRect = trashEl ? trashEl.getBoundingClientRect() : null;
                const outside = !hitTestRect(mev.clientX, mev.clientY, svgRect, 14);
                const overTrash = trashRect && hitTestRect(mev.clientX, mev.clientY, trashRect, 8);
                removeHot = outside || overTrash;
                if (trashEl) trashEl.classList.toggle("hot", removeHot);
              }
            }
          },
          onDrop: function () {
            const target = snappedEid;
            const doRemove = removeHot;
            clearDragVisuals();
            if (target && isMove) {
              state.selectedStick = null;
              data.edges = data.edges.filter(function (e) { return e !== eid; }).concat([target]).sort();
              pushHistory();
              SoundFX.stickPlace();
              triggerAnim("stick_place", target);
              render();
            } else if (doRemove && canRemove) {
              state.selectedStick = null;
              data.edges = data.edges.filter(function (e) { return e !== eid; });
              pushHistory();
              SoundFX.stickRemove();
              render();
            } else {
              SoundFX.select();
            }
          },
          onCancel: clearDragVisuals,
        });
      }
    });

    // Pegboard vertex dots
    vertices.forEach(function (v) {
      el("circle", {
        cx: v.x, cy: v.y, r: 4,
        fill: "var(--svg-peg)", opacity: 0.5, "pointer-events": "none",
      }, svg);
    });
  }

  function renderSymmetry(level, data, facts, anim) {
    const cols = level.cols;
    const rows = level.rows;
    const axes = level.axes || ["v"];
    const isDiag = axes.length === 1 && axes[0] === "d";
    const hasV = axes.indexOf("v") >= 0;
    const hasH = axes.indexOf("h") >= 0;
    const cell = cols <= 4 ? 76 : cols <= 6 ? 58 : 44;
    const pad = 30;
    const W = cols * cell;
    const H = rows * cell;

    const svg = el("svg", {
      class: "board-svg sym-board-svg",
      viewBox: "0 0 " + (W + pad * 2) + " " + (H + pad * 2),
      role: "img",
      "aria-label": level.title,
    });

    const sourceSet = new Set((level.source_cells || []).map(function (c) { return c[0] + "," + c[1]; }));
    const userSet = new Set((data.user_cells || []).map(function (c) { return c[0] + "," + c[1]; }));

    // Soft highlight around the locked source region
    if (isDiag) {
      el("polygon", {
        points: pad + "," + pad + " " + (pad + W) + "," + pad + " " + (pad + W) + "," + (pad + H),
        fill: "rgba(92, 124, 250, 0.08)", "pointer-events": "none",
      }, svg);
    } else {
      const srcW = (hasV ? cols / 2 : cols) * cell;
      const srcH = (hasH ? rows / 2 : rows) * cell;
      el("rect", {
        x: pad - 2, y: pad - 2, width: srcW + 4, height: srcH + 4,
        rx: 14, fill: "rgba(92, 124, 250, 0.08)", stroke: "rgba(92, 124, 250, 0.25)",
        "stroke-width": 1.5, "pointer-events": "none",
      }, svg);
    }

    const symRects = {};

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const key = x + "," + y;
        const isSrc = E.isSourceCell(x, y, axes, cols, rows);
        const active = isSrc ? sourceSet.has(key) : userSet.has(key);

        let fill = isSrc ? "var(--svg-tile-src)" : "var(--svg-tile)";
        if (active) fill = isSrc ? "#5c7cfa" : (facts.solved ? "#2b8a3e" : "#d6336c");

        const clsList = [];
        if (!isSrc && !state.replayActive) clsList.push("hit", "sym-cell");
        if (anim && anim.type === "sym_tile" && anim.key === key) clsList.push("svg-tile-pop");
        else if (facts.solved && !isSrc && active && !state.replayActive) clsList.push("svg-win-tile");

        const rAttrs = {
          x: pad + x * cell + 2.5,
          y: pad + y * cell + 2.5,
          width: cell - 5,
          height: cell - 5,
          rx: cols >= 8 ? 7 : 10,
          fill: fill,
          stroke: isSrc ? "var(--svg-tile-src-stroke)" : "var(--svg-tile-stroke)",
          "stroke-width": 1.3,
          class: clsList.join(" "),
        };
        if (!isSrc) {
          rAttrs["data-sym-x"] = String(x);
          rAttrs["data-sym-y"] = String(y);
        }
        if (facts.solved && !isSrc && active && !state.replayActive) {
          rAttrs.style = "animation-delay: " + ((x + y) * 24) + "ms";
        }
        const r = el("rect", rAttrs, svg);
        if (!isSrc) symRects[key] = r;
      }
    }

    // Smooth pointer drag-to-paint / drag-to-erase across symmetry tiles (1 stroke = 1 Undo step)
    if (!state.replayActive) {
      let painting = false;
      let paintMode = "paint"; // "paint" | "erase"
      let lastKey = null;
      let strokeChanged = false;
      let activePid = null;

      function applySymCell(cx, cy) {
        const key = cx + "," + cy;
        if (key === lastKey) return;
        lastKey = key;
        const exists = (data.user_cells || []).some(function (c) { return c[0] === cx && c[1] === cy; });
        const rect = symRects[key];
        if (paintMode === "paint" && !exists) {
          data.user_cells = (data.user_cells || []).concat([[cx, cy]]);
          if (rect) rect.setAttribute("fill", "#d6336c");
          SoundFX.tileOn();
          strokeChanged = true;
        } else if (paintMode === "erase" && exists) {
          data.user_cells = (data.user_cells || []).filter(function (c) { return !(c[0] === cx && c[1] === cy); });
          if (rect) rect.setAttribute("fill", "var(--svg-tile)");
          SoundFX.tileOff();
          strokeChanged = true;
        }
      }

      function hitSymCell(targetEl) {
        if (!targetEl || !targetEl.getAttribute) return null;
        const sx = targetEl.getAttribute("data-sym-x");
        const sy = targetEl.getAttribute("data-sym-y");
        if (sx === null || sy === null) return null;
        return { x: Number(sx), y: Number(sy) };
      }

      svg.addEventListener("pointerdown", function (ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        const hit = hitSymCell(ev.target);
        if (!hit) return;
        ev.preventDefault();
        painting = true;
        strokeChanged = false;
        lastKey = null;
        activePid = ev.pointerId;
        const exists = (data.user_cells || []).some(function (c) { return c[0] === hit.x && c[1] === hit.y; });
        paintMode = exists ? "erase" : "paint";
        try { svg.setPointerCapture(ev.pointerId); } catch (_) {}
        applySymCell(hit.x, hit.y);
      });

      svg.addEventListener("pointermove", function (ev) {
        if (!painting || ev.pointerId !== activePid) return;
        const elAtPt = document.elementFromPoint(ev.clientX, ev.clientY);
        const hit = hitSymCell(elAtPt);
        if (hit) applySymCell(hit.x, hit.y);
      });

      function endSymStroke(ev) {
        if (!painting || (ev && activePid !== null && ev.pointerId !== activePid)) return;
        painting = false;
        try { if (activePid !== null) svg.releasePointerCapture(activePid); } catch (_) {}
        activePid = null;
        lastKey = null;
        if (strokeChanged) {
          strokeChanged = false;
          pushHistory();
          render();
        }
      }
      svg.addEventListener("pointerup", endSymStroke);
      svg.addEventListener("pointercancel", endSymStroke);
    }

    if (isDiag) {
      el("line", {
        x1: pad - 8, y1: pad - 8, x2: pad + W + 8, y2: pad + H + 8,
        class: "mirror-shimmer",
        stroke: "#0c8599", "stroke-width": 4.2, "stroke-dasharray": "9 6",
        "stroke-linecap": "round", "pointer-events": "none",
      }, svg);
      const dLbl = el("text", {
        x: pad + W - 2, y: pad - 12, "text-anchor": "end", "font-size": 11, "font-weight": 800, fill: "#0c8599",
      }, svg);
      dLbl.textContent = "DIAGONAL MIRROR";
    } else {
      if (hasV) {
        const mx = pad + W / 2;
        el("line", {
          x1: mx, y1: pad - 12, x2: mx, y2: pad + H + 12,
          class: "mirror-shimmer",
          stroke: "#0c8599", "stroke-width": 4.2, "stroke-dasharray": "8 6",
          "stroke-linecap": "round", "pointer-events": "none",
        }, svg);
        const lbl = el("text", {
          x: mx, y: pad - 16, "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: "#0c8599",
        }, svg);
        lbl.textContent = hasH ? "MIRROR 1" : "MIRROR";
      }

      if (hasH) {
        const my = pad + H / 2;
        el("line", {
          x1: pad - 12, y1: my, x2: pad + W + 12, y2: my,
          class: "mirror-shimmer",
          stroke: "#1098ad", "stroke-width": 4.2, "stroke-dasharray": "8 6",
          "stroke-linecap": "round", "pointer-events": "none",
        }, svg);
        const hLbl = el("text", {
          x: pad + W - 2, y: my - 8, "text-anchor": "end", "font-size": 11, "font-weight": 800, fill: "#1098ad",
        }, svg);
        hLbl.textContent = hasV ? "MIRROR 2" : "WATER";
      }

      if (hasV && hasH) {
        const cx = pad + W / 2;
        const cy = pad + H / 2;
        el("circle", { cx: cx, cy: cy, r: 10, fill: "#0c8599", stroke: "#fff", "stroke-width": 2, "pointer-events": "none" }, svg);
        const gem = el("text", { x: cx, y: cy + 4, "text-anchor": "middle", "font-size": 11, fill: "#fff", "pointer-events": "none" }, svg);
        gem.textContent = "✦";
      }
    }

    return svg;
  }

  function shapeEmojiText(shape) {
    if (shape === "circle") return "●";
    if (shape === "triangle") return "▲";
    if (shape === "square") return "■";
    if (shape === "star") return "★";
    if (shape === "gift") return "🎁";
    return shape;
  }

  function drawGiftBox(parent, cx, cy, size, extraClass) {
    const half = size * 0.46;
    const g = el("g", extraClass ? { class: extraClass } : {}, parent);
    el("rect", {
      x: cx - half, y: cy - half + 2, width: half * 2, height: half * 2 - 2,
      rx: 6, fill: "#ffd43b", stroke: "#b45309", "stroke-width": 2.4,
    }, g);
    el("rect", { x: cx - 3.5, y: cy - half + 2, width: 7, height: half * 2 - 2, fill: "#e03131" }, g);
    el("rect", { x: cx - half, y: cy - 2, width: half * 2, height: 6.5, fill: "#e03131" }, g);
    el("circle", { cx: cx - 5, cy: cy - half, r: 4.5, fill: "#e03131", stroke: "#b45309", "stroke-width": 1.2 }, g);
    el("circle", { cx: cx + 5, cy: cy - half, r: 4.5, fill: "#e03131", stroke: "#b45309", "stroke-width": 1.2 }, g);
    return g;
  }

  function drawShape(parent, shape, cx, cy, size, locked, onClick, selected, extraClass) {
    if (shape === "gift") {
      return drawGiftBox(parent, cx, cy, size * 1.15, extraClass);
    }
    const target = extraClass ? el("g", { class: extraClass }, parent) : parent;
    let node;
    const stroke = selected ? "#4c6ef5" : (locked ? "var(--svg-shape-locked-stroke)" : "var(--svg-shape-stroke)");
    const sw = selected ? 3.5 : (locked ? 2.2 : 2);
    if (selected) {
      el("circle", {
        cx: cx, cy: cy, r: size * 0.62,
        fill: "rgba(76, 110, 245, 0.16)", stroke: "#4c6ef5", "stroke-width": 2.5,
      }, target);
    }
    if (shape === "circle") {
      node = el("circle", { cx: cx, cy: cy, r: size * 0.44, fill: "#339af0", stroke: stroke, "stroke-width": sw }, target);
    } else if (shape === "triangle") {
      const h = size * 0.86;
      const pts = cx + "," + (cy - h / 2) + " " + (cx - size * 0.48) + "," + (cy + h / 2) + " " + (cx + size * 0.48) + "," + (cy + h / 2);
      node = el("polygon", { points: pts, fill: "#fab005", stroke: stroke, "stroke-width": sw, "stroke-linejoin": "round" }, target);
    } else if (shape === "square") {
      node = el("rect", {
        x: cx - size * 0.42, y: cy - size * 0.42, width: size * 0.84, height: size * 0.84,
        rx: 5, fill: "#e64980", stroke: stroke, "stroke-width": sw,
      }, target);
    } else {
      const outer = size * 0.48;
      const inner = size * 0.22;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? outer : inner;
        pts.push((cx + Math.cos(a) * r).toFixed(1) + "," + (cy + Math.sin(a) * r).toFixed(1));
      }
      node = el("polygon", { points: pts.join(" "), fill: "#7950f2", stroke: stroke, "stroke-width": sw, "stroke-linejoin": "round" }, target);
    }
      if (onClick) {
        node.setAttribute("class", "hit");
        node.addEventListener("click", onClick);
      }
      return node;
    }

  function drawMiniScaleSvg(leftItems, rightItems, tilt, width, height, badgeText, badgeColor) {
    const w = width || 160;
    const h = height || 86;
    const svg = el("svg", { viewBox: "0 0 " + w + " " + h, class: "mini-scale-svg" });
    const cx = w / 2;
    const pivotY = h * 0.48;
    const angle = tilt === "left" ? -10 : tilt === "right" ? 10 : 0;

    el("polygon", { points: cx + "," + pivotY + " " + (cx - 12) + "," + (h - 14) + " " + (cx + 12) + "," + (h - 14), fill: "var(--svg-stand)" }, svg);
    el("rect", { x: cx - 22, y: h - 14, width: 44, height: 6, rx: 3, fill: "var(--svg-base)" }, svg);

    const beam = el("g", {
      style: "transform-origin: " + cx + "px " + pivotY + "px; transform: rotate(" + angle + "deg);",
    }, svg);
    const halfSpan = w * 0.32;
    el("line", { x1: cx - halfSpan, y1: pivotY, x2: cx + halfSpan, y2: pivotY, stroke: badgeColor || "var(--svg-beam)", "stroke-width": 4.5, "stroke-linecap": "round" }, beam);
    el("circle", { cx: cx, cy: pivotY, r: 4.5, fill: badgeColor || "var(--accent)" }, beam);

    const panW = w * 0.16;
    const lx = cx - halfSpan + 4;
    const rx = cx + halfSpan - 4;
    el("line", { x1: lx - panW, y1: pivotY + 12, x2: lx + panW, y2: pivotY + 12, stroke: "var(--svg-beam)", "stroke-width": 3.5, "stroke-linecap": "round" }, beam);
    el("line", { x1: lx, y1: pivotY, x2: lx, y2: pivotY + 12, stroke: "var(--svg-rod)", "stroke-width": 2 }, beam);
    el("line", { x1: rx - panW, y1: pivotY + 12, x2: rx + panW, y2: pivotY + 12, stroke: "var(--svg-beam)", "stroke-width": 3.5, "stroke-linecap": "round" }, beam);
    el("line", { x1: rx, y1: pivotY, x2: rx, y2: pivotY + 12, stroke: "var(--svg-rod)", "stroke-width": 2 }, beam);

    function paintPan(items, centerX) {
      const n = items.length;
      const sz = n >= 4 ? 13 : n === 3 ? 16 : 20;
      const step = n >= 4 ? 12 : n === 3 ? 15 : 19;
      items.forEach(function (sh, idx) {
        const col = n >= 4 ? idx % 3 : idx;
        const row = n >= 4 ? Math.floor(idx / 3) : 0;
        const inRow = n >= 4 ? Math.min(3, n - row * 3) : n;
        const px = centerX - ((inRow - 1) * step) / 2 + col * step;
        drawShape(beam, sh, px, pivotY + 2 - row * 13, sz, false);
      });
    }
    paintPan(leftItems, lx);
    paintPan(rightItems, rx);

    if (badgeText) {
      const tx = el("text", { x: cx, y: 12, "text-anchor": "middle", "font-size": 10.5, "font-weight": 800, fill: badgeColor || "var(--text-muted)" }, svg);
      tx.textContent = badgeText;
    }
    return svg;
  }

  function renderClueRowSvg(svg, clues) {
    const cCount = clues.length;
    if (!cCount) return;
    const boxW = cCount === 1 ? 210 : cCount === 2 ? 182 : 124;
    const gap = 8;
    const totalW = cCount * boxW + (cCount - 1) * gap;
    const startBX = (400 - totalW) / 2;

    clues.forEach(function (clue, i) {
      const bx = startBX + i * (boxW + gap);
      const rectAttrs = {
        x: bx, y: 6, width: boxW, height: 42, rx: 11,
        fill: "var(--svg-clue-bg)", stroke: "var(--ok)", "stroke-width": 1.6,
        class: "clue-box-drop",
      };
      if (clue.left && clue.left.length === 1) {
        rectAttrs["data-clue-shape"] = clue.left[0];
      }
      el("rect", rectAttrs, svg);
      const ck = el("text", { x: bx + 9, y: 18, "font-size": 10, "font-weight": 900, fill: "var(--ok)" }, svg);
      ck.textContent = "✓";
      const eqX = bx + boxW * 0.34;
      clue.left.forEach(function (sh, k) {
        drawShape(svg, sh, bx + 24 + k * 20, 27, 18, false);
      });
      const eq = el("text", {
        x: eqX + 4, y: 32, "text-anchor": "middle", "font-size": 15, "font-weight": 800, fill: "var(--text)",
      }, svg);
      eq.textContent = "=";
      const rLen = clue.right.length;
      const avail = boxW - (eqX + 4 - bx) - 18;
      const rStep = Math.min(20, avail / Math.max(1, rLen));
      clue.right.forEach(function (sh, k) {
        drawShape(svg, sh, eqX + 20 + k * rStep, 27, rLen >= 4 ? 14 : 17, false);
      });
    });
  }

  function renderScaleOrder(level, data, facts, anim) {
    const wrap = document.createElement("div");
    wrap.className = "scale-mode-wrap";

    // Comparison mini-scales row
    const compRow = document.createElement("div");
    compRow.className = "order-comps";
    const justPlacedOrder = !!(anim && anim.type === "order_slot");
    (level.comparisons || []).forEach(function (comp, i) {
      const card = document.createElement("div");
      const status = (facts.comp_status || [])[i];
      card.className = "order-comp-card"
        + (status === true ? " match" : status === false ? " mismatch" : "")
        + (justPlacedOrder && status === true ? " pop-spring" : "")
        + (justPlacedOrder && status === false ? " bonk" : "");
      const badge = status === true ? "✓ Matches!" : status === false ? "✗ Check!" : "";
      const color = status === true ? "var(--ok)" : status === false ? "var(--bad)" : "var(--svg-beam)";
      card.appendChild(drawMiniScaleSvg(comp.left, comp.right, comp.tilt, 148, 86, badge, color));
      compRow.appendChild(card);
    });
    wrap.appendChild(compRow);

    // Ranking slots: Lightest -> Heaviest
    const slotArea = document.createElement("div");
    slotArea.className = "order-slots-area";
    const lblRow = document.createElement("div");
    lblRow.className = "order-axis-labels";
    lblRow.innerHTML = "<span>🪶 Lightest</span><span>Heaviest 🪨</span>";
    slotArea.appendChild(lblRow);

    const slotsRow = document.createElement("div");
    slotsRow.className = "order-slots-row";
    const order = data.order || [];
    const slotEls = [];

    function findHoveredOrderSlot(cx, cy) {
      let best = -1;
      for (let k = 0; k < slotEls.length; k++) {
        if (hitTestRect(cx, cy, slotEls[k].getBoundingClientRect(), 8)) {
          best = k;
          break;
        }
      }
      return best;
    }
    function clearOrderHover() {
      slotEls.forEach(function (se) { se.classList.remove("drop-hover"); });
    }

    order.forEach(function (sh, i) {
      const slot = document.createElement("button");
      const slotAnim = justPlacedOrder && anim.key === String(i);
      slot.className = "order-slot" + (sh ? " filled draggable" : "") + (facts.solved ? " solved-slot" : "") + (slotAnim ? " pop-spring" : "");
      slot.dataset.slotIdx = String(i);
      slot.disabled = state.replayActive;
      const num = document.createElement("span");
      num.className = "order-slot-num";
      num.textContent = String(i + 1);
      slot.appendChild(num);

      if (sh) {
        const sSvg = el("svg", { viewBox: "0 0 44 44", width: 42, height: 42 });
        drawShape(sSvg, sh, 22, 22, 34, false);
        slot.appendChild(sSvg);
        attachDrag(slot, {
          disabled: state.replayActive,
          makeGhost: function () { return makeShapeGhost(sh, 1); },
          onTap: function () {
            data.order[i] = null;
            pushHistory();
            SoundFX.tileOff();
            render();
          },
          onDragStart: function () {
            SoundFX.select();
            slot.style.opacity = "0.35";
          },
          onDragMove: function (mev) {
            clearOrderHover();
            const hIdx = findHoveredOrderSlot(mev.clientX, mev.clientY);
            if (hIdx >= 0 && hIdx !== i) slotEls[hIdx].classList.add("drop-hover");
          },
          onDrop: function (uev) {
            clearOrderHover();
            slot.style.opacity = "";
            const hIdx = findHoveredOrderSlot(uev.clientX, uev.clientY);
            if (hIdx >= 0 && hIdx !== i) {
              const tmp = data.order[hIdx];
              data.order[hIdx] = data.order[i];
              data.order[i] = tmp;
              pushHistory();
              SoundFX.tileOn();
              triggerAnim("order_slot", String(hIdx));
              render();
            } else if (!hitTestRect(uev.clientX, uev.clientY, slotArea.getBoundingClientRect(), 18)) {
              data.order[i] = null;
              pushHistory();
              SoundFX.tileOff();
              render();
            }
          },
          onCancel: function () {
            clearOrderHover();
            slot.style.opacity = "";
          },
        });
      } else {
        const dot = document.createElement("span");
        dot.className = "order-slot-q";
        dot.textContent = "?";
        slot.appendChild(dot);
      }
      slotEls.push(slot);
      slotsRow.appendChild(slot);
      if (i < order.length - 1) {
        const arr = document.createElement("span");
        arr.className = "order-lt";
        arr.textContent = "<";
        slotsRow.appendChild(arr);
      }
    });
    slotArea.appendChild(slotsRow);
    wrap.appendChild(slotArea);

    // Remaining shapes tray (draggable onto any slot!)
    const placedSet = new Set(order.filter(Boolean));
    const tray = document.createElement("div");
    tray.className = "scale-palette";
    // Visible drag affordance grip indicator for draggable tray buttons
    (level.shapes || []).forEach(function (sh) {
      const used = placedSet.has(sh);
      const btn = document.createElement("button");
      btn.className = "shape-pick-btn" + (used ? "" : " draggable");
      btn.disabled = used || state.replayActive;
      const grip = document.createElement("span");
      grip.className = "drag-grip";
      grip.setAttribute("aria-hidden", "true");
      grip.textContent = "⋮⋮";
      btn.appendChild(grip);
      const sSvg = el("svg", { viewBox: "0 0 36 36", width: 30, height: 30 });
      drawShape(sSvg, sh, 18, 18, 28, false);
      btn.appendChild(sSvg);
      const tx = document.createElement("span");
      tx.textContent = E.SHAPE_LABELS[sh] || sh;
      btn.appendChild(tx);
      attachDrag(btn, {
        disabled: used || state.replayActive,
        makeGhost: function () { return makeShapeGhost(sh, 1); },
        onTap: function () {
          const emptyIdx = data.order.indexOf(null);
          if (emptyIdx < 0) return;
          data.order[emptyIdx] = sh;
          pushHistory();
          SoundFX.tileOn();
          triggerAnim("order_slot", String(emptyIdx));
          render();
        },
        onDragStart: function () {
          SoundFX.select();
          slotEls.forEach(function (se) { if (!se.classList.contains("filled")) se.classList.add("drop-hover"); });
        },
        onDragMove: function (mev) {
          clearOrderHover();
          const hIdx = findHoveredOrderSlot(mev.clientX, mev.clientY);
          if (hIdx >= 0) slotEls[hIdx].classList.add("drop-hover");
        },
        onDrop: function (uev) {
          clearOrderHover();
          const hIdx = findHoveredOrderSlot(uev.clientX, uev.clientY);
          if (hIdx >= 0) {
            data.order[hIdx] = sh;
            pushHistory();
            SoundFX.tileOn();
            triggerAnim("order_slot", String(hIdx));
            render();
          }
        },
        onCancel: clearOrderHover,
      });
      tray.appendChild(btn);
    });
    wrap.appendChild(tray);

    return wrap;
  }

  function renderScaleLocked(level, data, facts, anim) {
    const isExact = level.kind === "exact_slots";
    const wrap = document.createElement("div");
    wrap.className = "scale-mode-wrap";
    if (!Array.isArray(data.history)) data.history = [];

    function unlockForEdit() {
      data.checked = false;
      data.last_tilt = null;
      data.notice = "";
    }

    const clues = level.clues || [];
    const clueTop = clues.length >= 3 ? 62 : 52;
    const svg = el("svg", {
      class: "board-svg",
      viewBox: "0 0 400 " + (175 + clueTop),
      role: "img",
      "aria-label": level.title,
    });
    renderClueRowSvg(svg, clues);

    const shiftY = clueTop - 52;
    const baseG = el("g", { transform: "translate(0," + shiftY + ")" }, svg);

    el("polygon", { points: "200,92 174,178 226,178", fill: "var(--svg-stand)" }, baseG);
    el("rect", { x: 145, y: 178, width: 110, height: 11, rx: 5.5, fill: "var(--svg-base)" }, baseG);

    const lockedBeam = !facts.checked;
    const angle = lockedBeam ? 0 : (facts.tilt === "left" ? -11 : facts.tilt === "right" ? 11 : 0);
    const beamAttrs = {
      id: "scale-beam",
      style: "transform: rotate(" + angle + "deg)",
    };
    if (anim && anim.type === "scale_tilt" && anim.extra) {
      beamAttrs.class = "beam-swing";
      beamAttrs.style = "--tilt-from: " + anim.extra.from + "deg; --tilt-to: " + anim.extra.to + "deg; transform: rotate(" + anim.extra.to + "deg)";
    }
    const beam = el("g", beamAttrs, baseG);

    el("line", {
      x1: 68, y1: 92, x2: 332, y2: 92,
      stroke: facts.solved ? "var(--ok)" : (lockedBeam ? "var(--svg-beam)" : "var(--bad)"),
      "stroke-width": 8, "stroke-linecap": "round",
    }, beam);
    el("circle", {
      cx: 200, cy: 92, r: 9,
      fill: facts.solved ? "var(--ok)" : (lockedBeam ? "var(--accent)" : "var(--bad)"),
      stroke: "#fff", "stroke-width": 2,
    }, beam);

    el("line", { x1: 30, y1: 116, x2: 118, y2: 116, stroke: "var(--svg-beam)", "stroke-width": 6, "stroke-linecap": "round" }, beam);
    el("line", { x1: 74, y1: 92, x2: 74, y2: 116, stroke: "var(--svg-rod)", "stroke-width": 3 }, beam);

    el("line", { x1: 282, y1: 116, x2: 370, y2: 116, stroke: "var(--svg-beam)", "stroke-width": 6, "stroke-linecap": "round" }, beam);
    el("line", { x1: 326, y1: 92, x2: 326, y2: 116, stroke: "var(--svg-rod)", "stroke-width": 3 }, beam);

    // Visible lock blocks under beam ends when locked
    if (lockedBeam) {
      [74, 326].forEach(function (bx) {
        el("rect", { x: bx - 14, y: 119, width: 28, height: 59, rx: 6, fill: "var(--svg-lock-bg)", stroke: "var(--svg-lock-stroke)", "stroke-width": 1.6, "stroke-dasharray": "4 3" }, baseG);
        const lk = el("text", { x: bx, y: 152, "text-anchor": "middle", "font-size": 15 }, baseG);
        lk.textContent = "🔒";
      });
    }

    const leftPan = level.left_pan || [];
    leftPan.forEach(function (sh, i) {
      const step = leftPan.length >= 3 ? 26 : 32;
      const sx = 74 - ((leftPan.length - 1) * step) / 2;
      drawShape(beam, sh, sx + i * step, 98, leftPan.length >= 3 ? 23 : 27, false);
    });

    const locked = level.right_locked || [];
    const added = data.right_pan || [];
    const maxLen = isExact ? level.slot_limit : 10;

    // Visible SVG right-pan drop target
    const showIdlePanHint = !isExact && added.length === 0 && !facts.checked && !state.replayActive;
    const rightDropZone = el("rect", {
      x: 266, y: 36, width: 120, height: 92, rx: 14,
      class: "pan-drop-zone" + (showIdlePanHint ? " hint-idle" : ""),
    }, baseG);
    if (showIdlePanHint) {
      const dh = el("text", {
        x: 326, y: 68, "text-anchor": "middle", "font-size": 11, "font-weight": 800,
        fill: "#4c6ef5", opacity: 0.72, "pointer-events": "none",
      }, baseG);
      dh.textContent = "Drop here";
    }

    const exactSlotRects = [];
    const isPanAdd = !!(anim && anim.type === "pan_add" && anim.extra);

    if (isExact) {
      const slots = level.slot_limit || 2;
      const step = slots === 3 ? 28 : 34;
      const sx = 326 - ((slots - 1) * step) / 2;
      for (let i = 0; i < slots; i++) {
        const px = sx + i * step;
        const slotRect = el("rect", {
          x: px - 12, y: 86, width: 24, height: 24, rx: 6,
          "data-exact-slot": String(i),
          fill: added[i] ? "rgba(76,110,245,0.08)" : "var(--svg-slot-bg)",
          stroke: added[i] ? "var(--svg-lock-stroke)" : "var(--accent)",
          "stroke-width": added[i] ? 1 : 1.8,
          "stroke-dasharray": added[i] ? "none" : "4 3",
        }, beam);
        exactSlotRects.push(slotRect);
        if (added[i]) {
          (function (idx) {
            const isNew = isPanAdd && idx >= anim.extra.start && idx < anim.extra.start + anim.extra.count;
            const canDragPan = !state.replayActive && !facts.solved;
            const grabG = canDragPan ? el("g", { class: "hit draggable" }, beam) : beam;
            if (canDragPan) {
              el("circle", { cx: px, cy: 98, r: 18, fill: "transparent" }, grabG);
            }
            const shNode = drawShape(grabG, added[idx], px, 98, 22, false, null, false, isNew ? "svg-pop" : "");
            if (canDragPan && shNode) {
              shNode.setAttribute("pointer-events", "none");
              attachDrag(grabG, {
                makeGhost: function () { return makeShapeGhost(added[idx], 1); },
                onTap: function () {
                  data.right_pan.splice(idx, 1);
                  unlockForEdit();
                  SoundFX.remove();
                  render();
                },
                onDragStart: function () {
                  grabG.setAttribute("opacity", "0.28");
                  SoundFX.select();
                },
                onDrop: function (uev) {
                  grabG.setAttribute("opacity", "1");
                  if (!hitTestRect(uev.clientX, uev.clientY, rightDropZone.getBoundingClientRect(), 16)) {
                    data.right_pan.splice(idx, 1);
                    unlockForEdit();
                    SoundFX.remove();
                    render();
                  }
                },
                onCancel: function () { grabG.setAttribute("opacity", "1"); },
              });
            }
          })(i);
        }
      }
    } else {
      const totalRight = locked.length + added.length;
      locked.forEach(function (sh, i) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const inRow = Math.min(3, totalRight - row * 3);
        const sx = 326 - ((inRow - 1) * 26) / 2;
        drawShape(beam, sh, sx + col * 26, 99 - row * 24, 24, true);
      });
      added.forEach(function (sh, i) {
        const pos = locked.length + i;
        const col = pos % 3;
        const row = Math.floor(pos / 3);
        const inRow = Math.min(3, totalRight - row * 3);
        const sx = 326 - ((inRow - 1) * 26) / 2;
        const px = sx + col * 26;
        const py = 99 - row * 24;
        const isNew = isPanAdd && i >= anim.extra.start && i < anim.extra.start + anim.extra.count;
        const canDragPan = !state.replayActive && !facts.solved;
        const grabG = canDragPan ? el("g", { class: "hit draggable" }, beam) : beam;
        if (canDragPan) {
          el("circle", { cx: px, cy: py, r: 18, fill: "transparent" }, grabG);
        }
        const shNode = drawShape(grabG, sh, px, py, 21, false, null, false, isNew ? "svg-pop" : "");
        if (canDragPan && shNode) {
          shNode.setAttribute("pointer-events", "none");
          attachDrag(grabG, {
            makeGhost: function () { return makeShapeGhost(sh, 1); },
            onTap: function () {
              data.right_pan.splice(i, 1);
              unlockForEdit();
              SoundFX.remove();
              render();
            },
            onDragStart: function () {
              grabG.setAttribute("opacity", "0.28");
              SoundFX.select();
            },
            onDrop: function (uev) {
              grabG.setAttribute("opacity", "1");
              if (!hitTestRect(uev.clientX, uev.clientY, rightDropZone.getBoundingClientRect(), 16)) {
                data.right_pan.splice(i, 1);
                unlockForEdit();
                SoundFX.remove();
                render();
              }
            },
            onCancel: function () { grabG.setAttribute("opacity", "1"); },
          });
        }
      });
    }

    const cap = el("text", {
      x: 200, y: 208, "text-anchor": "middle", "font-size": 14, "font-weight": 800,
      fill: facts.solved ? "var(--ok)" : (lockedBeam ? "var(--accent)" : "var(--bad)"),
    }, baseG);
    cap.textContent = facts.solved
      ? "BALANCED!"
      : lockedBeam
        ? "LOCKED — ready to weigh!"
        : (facts.tilt === "left" ? "Left was heavier!" : "Right was heavier!");

    wrap.appendChild(svg);

    if (data.notice) {
      const n = document.createElement("div");
      n.className = "scale-notice warn " + (anim && anim.type === "scale_warn" ? "bonk" : "notice-pop");
      n.textContent = data.notice;
      wrap.appendChild(n);
    }

    // Palette + Weigh button
    const pal = document.createElement("div");
    pal.className = "scale-palette";

    if (isExact) {
      const paletteShapes = level.palette || ["circle", "triangle", "square", "star"];
      function findExactSlotHover(cx, cy) {
        for (let k = 0; k < exactSlotRects.length; k++) {
          if (hitTestRect(cx, cy, exactSlotRects[k].getBoundingClientRect(), 6)) return k;
        }
        return -1;
      }
      paletteShapes.forEach(function (sh) {
        const canDragPal = !state.replayActive && !facts.solved;
        const btn = document.createElement("button");
        btn.className = "shape-pick-btn" + (canDragPal ? " draggable" : "");
        btn.disabled = !canDragPal;
        const grip = document.createElement("span");
        grip.className = "drag-grip";
        grip.setAttribute("aria-hidden", "true");
        grip.textContent = "⋮⋮";
        btn.appendChild(grip);
        const sSvg = el("svg", { viewBox: "0 0 36 36", width: 26, height: 26 });
        drawShape(sSvg, sh, 18, 18, 26, false);
        btn.appendChild(sSvg);
        const tx = document.createElement("span");
        tx.textContent = E.SHAPE_LABELS[sh] || sh;
        btn.appendChild(tx);
        attachDrag(btn, {
          disabled: !canDragPal,
          makeGhost: function () { return makeShapeGhost(sh, 1); },
          onTap: function () {
            if (added.length >= maxLen) return;
            const start = data.right_pan.length;
            data.right_pan.push(sh);
            unlockForEdit();
            SoundFX.place();
            triggerAnim("pan_add", "right", { start: start, count: 1 });
            render();
          },
          onDragStart: function () {
            SoundFX.select();
            rightDropZone.classList.add("active");
          },
          onDragMove: function (mev) {
            const overPan = hitTestRect(mev.clientX, mev.clientY, rightDropZone.getBoundingClientRect(), 18);
            rightDropZone.classList.toggle("hot", overPan);
          },
          onDrop: function (uev) {
            rightDropZone.classList.remove("active", "hot");
            const sIdx = findExactSlotHover(uev.clientX, uev.clientY);
            if (sIdx >= 0) {
              if (sIdx < data.right_pan.length) {
                data.right_pan[sIdx] = sh;
                triggerAnim("pan_add", "right", { start: sIdx, count: 1 });
              } else if (data.right_pan.length < maxLen) {
                const start = data.right_pan.length;
                data.right_pan.push(sh);
                triggerAnim("pan_add", "right", { start: start, count: 1 });
              }
              unlockForEdit();
              SoundFX.place();
              render();
            } else if (hitTestRect(uev.clientX, uev.clientY, rightDropZone.getBoundingClientRect(), 18) && data.right_pan.length < maxLen) {
              const start = data.right_pan.length;
              data.right_pan.push(sh);
              unlockForEdit();
              SoundFX.place();
              triggerAnim("pan_add", "right", { start: start, count: 1 });
              render();
            }
          },
          onCancel: function () { rightDropZone.classList.remove("active", "hot"); },
        });
        pal.appendChild(btn);
      });
    } else {
      // Draggable Montessori weight packs (1, 2, 3 circles)
      [1, 2, 3].forEach(function (cnt) {
        const disabledPack = state.replayActive || facts.solved || (added.length + cnt > maxLen);
        const btn = document.createElement("button");
        btn.className = "weight-pack-btn" + (disabledPack ? "" : " draggable");
        btn.disabled = disabledPack;
        btn.title = "Drag " + cnt + " onto the right pan";
        const grip = document.createElement("span");
        grip.className = "drag-grip";
        grip.setAttribute("aria-hidden", "true");
        grip.textContent = "⋮⋮";
        const dots = document.createElement("span");
        dots.className = "weight-pack-dots";
        for (let k = 0; k < cnt; k++) {
          const d = document.createElement("span");
          d.className = "weight-pack-dot";
          dots.appendChild(d);
        }
        const num = document.createElement("span");
        num.className = "weight-pack-num";
        num.textContent = String(cnt);
        btn.appendChild(grip);
        btn.appendChild(dots);
        btn.appendChild(num);

        function addPack() {
          if (data.right_pan.length + cnt > maxLen) return;
          const start = data.right_pan.length;
          for (let k = 0; k < cnt; k++) data.right_pan.push("circle");
          unlockForEdit();
          SoundFX.place();
          triggerAnim("pan_add", "right", { start: start, count: cnt });
          render();
        }

        attachDrag(btn, {
          disabled: disabledPack,
          makeGhost: function () { return makeShapeGhost("circle", cnt); },
          onTap: addPack,
          onDragStart: function () {
            SoundFX.select();
            rightDropZone.classList.add("active");
          },
          onDragMove: function (mev) {
            const overPan = hitTestRect(mev.clientX, mev.clientY, rightDropZone.getBoundingClientRect(), 20);
            rightDropZone.classList.toggle("hot", overPan);
          },
          onDrop: function (uev) {
            rightDropZone.classList.remove("active", "hot");
            if (hitTestRect(uev.clientX, uev.clientY, rightDropZone.getBoundingClientRect(), 20)) {
              addPack();
            }
          },
          onCancel: function () { rightDropZone.classList.remove("active", "hot"); },
        });
        pal.appendChild(btn);
      });
    }

    const clrB = document.createElement("button");
    clrB.className = "big-pill-btn";
    clrB.textContent = "🧹 Clear";
    clrB.disabled = state.replayActive || facts.solved || !added.length;
    clrB.addEventListener("click", function () {
      data.right_pan = [];
      unlockForEdit();
      SoundFX.reset();
      render();
    });
    pal.appendChild(clrB);

    const weighB = document.createElement("button");
    weighB.className = "big-pill-btn weigh-btn";
    weighB.textContent = "⚖️ Weigh!";
    weighB.disabled = state.replayActive || facts.checked || facts.solved || (isExact ? added.length !== level.slot_limit : added.length === 0);
    weighB.addEventListener("click", function () {
      if (isExact && level.forbid_same_as_left && E.sameMultiset(data.right_pan, level.left_pan)) {
        data.notice = "Pick a DIFFERENT mix than the left pan!";
        SoundFX.bonk();
        triggerAnim("scale_warn");
        render();
        return;
      }
      data.checked = true;
      data.attempts = (data.attempts || 0) + 1;
      data.notice = "";
      const after = E.analyze(level, data);
      if (after.solved) {
        data.last_tilt = "balanced";
        SoundFX.scaleBalance();
        triggerAnim("scale_tilt", "0");
        pushHistory();
        render();
      } else {
        // Keep beam tilted & keep shapes on pan so child adjusts directly without rebuilding!
        data.last_tilt = after.actual_tilt;
        const summary = isExact
          ? data.right_pan.map(shapeEmojiText).join(" ")
          : (data.right_pan.length + " " + (data.right_pan.length === 1 ? "circle" : "circles"));
        data.last_note = { summary: summary, tilt: after.actual_tilt };
        data.history.push({ summary: summary, tilt: after.actual_tilt });
        if (data.history.length > 6) data.history.shift();
        SoundFX.scaleWeigh();
        SoundFX.scaleTiltWrong();
        triggerAnim("scale_tilt", after.actual_tilt, { from: 0, to: after.actual_tilt === "left" ? -11 : 11 });
        render();
      }
    });
    pal.appendChild(weighB);

    wrap.appendChild(pal);

    // Compact attempt history strip
    if (data.history.length > 0) {
      const hBox = document.createElement("div");
      hBox.className = "weigh-log";
      const hTitle = document.createElement("div");
      hTitle.className = "weigh-log-title";
      hTitle.textContent = "Weighing History";
      hBox.appendChild(hTitle);
      data.history.forEach(function (entry, idx) {
        const row = document.createElement("div");
        const isLatest = anim && anim.type === "scale_tilt" && idx === data.history.length - 1;
        row.className = "weigh-log-row" + (isLatest ? " log-slide" : "");
        const dirTxt = entry.tilt === "left" ? "Left heavier (add more!)" : "Right heavier (too much!)";
        row.textContent = "#" + (idx + 1) + ":  " + entry.summary + "  →  " + dirTxt;
        hBox.appendChild(row);
      });
      wrap.appendChild(hBox);
    }

    return wrap;
  }

  function renderScaleBroken(level, data, facts, anim) {
    const wrap = document.createElement("div");
    wrap.className = "scale-mode-wrap";

    const clueSvg = el("svg", { class: "board-svg", viewBox: "0 0 400 56" });
    renderClueRowSvg(clueSvg, level.clues || []);
    wrap.appendChild(clueSvg);

    const grid = document.createElement("div");
    grid.className = "broken-grid";
    const wrongSet = new Set(data.wrong_picks || []);

    (level.candidates || []).forEach(function (cand, idx) {
      const isRightPick = facts.solved && data.picked === idx;
      const isWrong = wrongSet.has(idx);
      const justWon = !!(anim && anim.type === "broken_win" && anim.key === String(idx));
      const justWrong = !!(anim && anim.type === "broken_wrong" && anim.key === String(idx));
      const btn = document.createElement("button");
      btn.className = "broken-card"
        + (isRightPick ? " liar-found" : "")
        + (isWrong ? " truth-picked" : "")
        + (justWon ? " pop-spring" : "")
        + (justWrong ? " bonk" : "");
      btn.disabled = state.replayActive || facts.solved || isWrong;

      const label = isRightPick
        ? "BROKEN! (Caught it)"
        : (isWrong ? "✓ Tells the truth" : "Scale #" + (idx + 1));
      const color = isRightPick ? "var(--ok)" : (isWrong ? "var(--text-muted)" : "var(--svg-beam)");
      btn.appendChild(drawMiniScaleSvg(cand.left, cand.right, cand.tilt, 168, 96, label, color));

      btn.addEventListener("click", function () {
        if (facts.solved) return;
        if (idx === level.solution.broken_index) {
          data.picked = idx;
          triggerAnim("broken_win", String(idx));
          pushHistory();
          render();
        } else {
          if (data.wrong_picks.indexOf(idx) < 0) data.wrong_picks.push(idx);
          data.picked = idx;
          SoundFX.bonk();
          triggerAnim("broken_wrong", String(idx));
          pushHistory();
          render();
        }
      });
      grid.appendChild(btn);
    });
    wrap.appendChild(grid);

    if (wrongSet.size > 0 && !facts.solved) {
      const n = document.createElement("div");
      n.className = "scale-notice warn notice-pop";
      n.textContent = "That scale matches the clues! Check the remaining ones.";
      wrap.appendChild(n);
    }

    return wrap;
  }

  function renderScaleTransform(level, data, facts, anim) {
    const wrap = document.createElement("div");
    wrap.className = "scale-mode-wrap";

    const clues = level.clues || [];
    const clueTop = clues.length >= 3 ? 62 : 52;
    const svg = el("svg", {
      class: "board-svg",
      viewBox: "0 0 400 " + (175 + clueTop),
      role: "img",
      "aria-label": level.title,
    });
    renderClueRowSvg(svg, clues);

    const shiftY = clueTop - 52;
    const baseG = el("g", { transform: "translate(0," + shiftY + ")" }, svg);

    el("polygon", { points: "200,92 174,178 226,178", fill: "var(--svg-stand)" }, baseG);
    el("rect", { x: 145, y: 178, width: 110, height: 11, rx: 5.5, fill: "var(--svg-base)" }, baseG);

    const beam = el("g", { id: "scale-beam", style: "transform: rotate(0deg)" }, baseG);
    el("line", {
      x1: 58, y1: 92, x2: 342, y2: 92,
      stroke: facts.solved ? "var(--ok)" : "var(--svg-beam)",
      "stroke-width": 8, "stroke-linecap": "round",
    }, beam);
    el("circle", {
      cx: 200, cy: 92, r: 9,
      fill: facts.solved ? "var(--ok)" : "var(--accent)", stroke: "#fff", "stroke-width": 2,
    }, beam);

    el("line", { x1: 20, y1: 118, x2: 132, y2: 118, stroke: "var(--svg-beam)", "stroke-width": 6, "stroke-linecap": "round" }, beam);
    el("line", { x1: 76, y1: 92, x2: 76, y2: 118, stroke: "var(--svg-rod)", "stroke-width": 3 }, beam);

    el("line", { x1: 268, y1: 118, x2: 380, y2: 118, stroke: "var(--svg-beam)", "stroke-width": 6, "stroke-linecap": "round" }, beam);
    el("line", { x1: 324, y1: 92, x2: 324, y2: 118, stroke: "var(--svg-rod)", "stroke-width": 3 }, beam);

    const leftDropZone = el("rect", { x: 16, y: 34, width: 120, height: 96, rx: 14, class: "pan-drop-zone" }, baseG);
    const rightDropZone = el("rect", { x: 264, y: 34, width: 120, height: 96, rx: 14, class: "pan-drop-zone" }, baseG);
    const panNodes = { left: [], right: [] };

    function drawPanItems(items, centerX, side) {
      const n = items.length;
      const perRow = n > 6 ? 4 : 3;
      const step = n > 6 ? 25 : 30;
      const sz = n > 6 ? 21 : 25;
      const isSwappedSide = !!(anim && anim.type === "transform_swap" && anim.key === side && anim.extra);
      const oppSide = side === "left" ? "right" : "left";
      const oppZone = side === "left" ? rightDropZone : leftDropZone;

      items.forEach(function (sh, i) {
        const col = i % perRow;
        const row = Math.floor(i / perRow);
        const inRow = Math.min(perRow, n - row * perRow);
        const sx = centerX - ((inRow - 1) * step) / 2;
        const isSel = !!(state.selectedTransform && state.selectedTransform.side === side && state.selectedTransform.index === i);
        const isNew = isSwappedSide && i >= anim.extra.start && i < anim.extra.start + anim.extra.count;
        const extraClass = (sh === "gift" && facts.solved)
          ? "svg-gift-win"
          : (isNew ? "svg-pop" : "");
        const px = sx + col * step;
        const py = 100 - row * 26;
        const canDragItem = sh !== "gift" && !state.replayActive && !facts.solved;
        const grabG = canDragItem ? el("g", { class: "hit draggable" }, beam) : beam;
        if (canDragItem) {
          el("circle", { cx: px, cy: py, r: 18, fill: "transparent" }, grabG);
        }
        const node = drawShape(grabG, sh, px, py, sz, false, null, isSel, extraClass);
        panNodes[side].push({ shape: sh, node: node });

        if (canDragItem && node) {
          node.setAttribute("pointer-events", "none");
          const rule = E.getTransformRule(level, sh);
          const oppArr = oppSide === "left" ? data.left_pan : data.right_pan;
          const panArr = side === "left" ? data.left_pan : data.right_pan;
          const canCancel = oppArr.indexOf(sh) >= 0;

          function getMatchingClue() {
            return svg.querySelector('.clue-box-drop[data-clue-shape="' + sh + '"]');
          }
          function clearTransformHighlights() {
            grabG.setAttribute("opacity", "1");
            oppZone.classList.remove("active", "hot");
            panNodes[oppSide].forEach(function (item) {
              if (item.node) item.node.classList.remove("twin-target");
            });
            const cl = getMatchingClue();
            if (cl) cl.classList.remove("active", "hot");
          }

          attachDrag(grabG, {
            makeGhost: function () { return makeShapeGhost(sh, 1); },
            onTap: function () {
              if (isSel) state.selectedTransform = null;
              else state.selectedTransform = { side: side, index: i };
              SoundFX.select();
              render();
            },
            onDragStart: function () {
              SoundFX.select();
              grabG.setAttribute("opacity", "0.28");
              if (canCancel) {
                oppZone.classList.add("active");
                panNodes[oppSide].forEach(function (item) {
                  if (item.shape === sh && item.node) item.node.classList.add("twin-target");
                });
              }
              const cl = rule ? getMatchingClue() : null;
              if (cl) cl.classList.add("active");
            },
            onDragMove: function (mev) {
              const overOpp = canCancel && hitTestRect(mev.clientX, mev.clientY, oppZone.getBoundingClientRect(), 14);
              oppZone.classList.toggle("hot", overOpp);
              const cl = rule ? getMatchingClue() : null;
              if (cl) {
                const overClue = hitTestRect(mev.clientX, mev.clientY, cl.getBoundingClientRect(), 8);
                cl.classList.toggle("hot", overClue);
              }
            },
            onDrop: function (uev) {
              const overOpp = canCancel && hitTestRect(uev.clientX, uev.clientY, oppZone.getBoundingClientRect(), 14);
              const cl = rule ? getMatchingClue() : null;
              const overClue = !!(cl && hitTestRect(uev.clientX, uev.clientY, cl.getBoundingClientRect(), 8));
              clearTransformHighlights();
              if (overOpp && canCancel) {
                const oppIdx = oppArr.indexOf(sh);
                if (oppIdx >= 0) {
                  panArr.splice(i, 1);
                  oppArr.splice(oppIdx, 1);
                  data.steps = (data.steps || 0) + 1;
                  state.selectedTransform = null;
                  pushHistory();
                  SoundFX.scaleCancel();
                  triggerAnim("transform_cancel");
                  render();
                }
              } else if (overClue && rule) {
                panArr.splice.apply(panArr, [i, 1].concat(rule));
                data.steps = (data.steps || 0) + 1;
                state.selectedTransform = null;
                pushHistory();
                SoundFX.scaleSwap();
                triggerAnim("transform_swap", side, { start: i, count: rule.length });
                render();
              } else {
                SoundFX.select();
              }
            },
            onCancel: clearTransformHighlights,
          });
        }
      });
    }

    drawPanItems(data.left_pan || [], 76, "left");
    drawPanItems(data.right_pan || [], 324, "right");

    // Highlight linked rule card when a shape is selected by tap
    if (state.selectedTransform && !facts.solved) {
      const selArr = state.selectedTransform.side === "left" ? data.left_pan : data.right_pan;
      const selShape = selArr && selArr[state.selectedTransform.index];
      if (selShape && selShape !== "gift") {
        const linkedClue = svg.querySelector('.clue-box-drop[data-clue-shape="' + selShape + '"]');
        if (linkedClue) linkedClue.classList.add("active");
      }
    }

    const cap = el("text", {
      x: 200, y: 208, "text-anchor": "middle", "font-size": 14, "font-weight": 800,
      fill: facts.solved ? "var(--ok)" : "var(--text-muted)",
    }, baseG);
    cap.textContent = facts.solved
      ? "🎁 GIFT = " + level.gift_weight + " CIRCLES!"
      : "ALWAYS BALANCED — tap any shape to transform!";

    wrap.appendChild(svg);

    // At most 2 action buttons for the selected shape
    const sel = state.selectedTransform;
    if (sel && !facts.solved) {
      const panArr = sel.side === "left" ? data.left_pan : data.right_pan;
      const oppArr = sel.side === "left" ? data.right_pan : data.left_pan;
      const shape = panArr[sel.index];
      if (shape && shape !== "gift") {
        const rule = E.getTransformRule(level, shape);
        const canCancel = oppArr.indexOf(shape) >= 0;

        const actRow = document.createElement("div");
        actRow.className = "scale-palette";

        const swapBtn = document.createElement("button");
        swapBtn.className = "big-pill-btn swap-btn";
        swapBtn.disabled = !rule || state.replayActive;
        swapBtn.textContent = rule
          ? "✨ Swap (" + shapeEmojiText(shape) + " → " + rule.map(shapeEmojiText).join("") + ")"
          : "✨ Swap (smallest)";
        swapBtn.addEventListener("click", function () {
          if (!rule) return;
          const startIdx = sel.index;
          const sideKey = sel.side;
          panArr.splice.apply(panArr, [sel.index, 1].concat(rule));
          data.steps = (data.steps || 0) + 1;
          state.selectedTransform = null;
          pushHistory();
          SoundFX.scaleSwap();
          triggerAnim("transform_swap", sideKey, { start: startIdx, count: rule.length });
          render();
        });
        actRow.appendChild(swapBtn);

        const cancelBtn = document.createElement("button");
        cancelBtn.className = "big-pill-btn cancel-btn";
        cancelBtn.disabled = !canCancel || state.replayActive;
        cancelBtn.textContent = canCancel
          ? "✂️ Cancel Pair (" + shapeEmojiText(shape) + ")"
          : "✂️ No twin on other side";
        cancelBtn.addEventListener("click", function () {
          const oppIdx = oppArr.indexOf(shape);
          if (oppIdx < 0) return;
          panArr.splice(sel.index, 1);
          oppArr.splice(oppIdx, 1);
          data.steps = (data.steps || 0) + 1;
          state.selectedTransform = null;
          pushHistory();
          SoundFX.scaleCancel();
          triggerAnim("transform_cancel");
          render();
        });
        actRow.appendChild(cancelBtn);

        wrap.appendChild(actRow);
      }
    }

    return wrap;
  }

  function renderScaleFindHeavy(level, data, facts, anim) {
    const wrap = document.createElement("div");
    wrap.className = "scale-mode-wrap" + (anim && anim.type === "heavy_wrong" ? " bonk" : "");

    const maxW = level.max_weighings || 1;
    const used = data.weighings_used || 0;
    if (!Array.isArray(data.safe_balls)) data.safe_balls = [];
    const safeSet = new Set(data.safe_balls);
    const leftSet = new Set(data.left_balls || []);
    const rightSet = new Set(data.right_balls || []);

    function prepareNextWeighingIfNeeded() {
      if (data.last_tilt && used < maxW) {
        data.left_balls = [];
        data.right_balls = [];
        data.last_tilt = null;
      }
    }

    const svg = el("svg", {
      class: "board-svg",
      viewBox: "0 0 400 184",
      role: "img",
      "aria-label": level.title,
    });
    el("polygon", { points: "200,72 174,148 226,148", fill: "var(--svg-stand)" }, svg);
    el("rect", { x: 145, y: 148, width: 110, height: 10, rx: 5, fill: "var(--svg-base)" }, svg);

    const angle = facts.tilt === "left" ? -11 : facts.tilt === "right" ? 11 : 0;
    const beamAttrs = {
      id: "scale-beam",
      style: "transform-origin: 200px 72px; transform: rotate(" + angle + "deg);",
    };
    if (anim && anim.type === "scale_tilt" && anim.extra) {
      beamAttrs.class = "beam-swing";
      beamAttrs.style = "transform-origin: 200px 72px; --tilt-from: " + anim.extra.from + "deg; --tilt-to: " + anim.extra.to + "deg; transform: rotate(" + anim.extra.to + "deg);";
    }
    const beam = el("g", beamAttrs, svg);

    el("line", {
      x1: 68, y1: 72, x2: 332, y2: 72,
      stroke: facts.solved ? "var(--ok)" : "var(--svg-beam)",
      "stroke-width": 8, "stroke-linecap": "round",
    }, beam);
    el("circle", {
      cx: 200, cy: 72, r: 9,
      fill: facts.solved ? "var(--ok)" : "var(--accent)", stroke: "#fff", "stroke-width": 2,
    }, beam);

    el("line", { x1: 24, y1: 96, x2: 124, y2: 96, stroke: "var(--svg-beam)", "stroke-width": 6, "stroke-linecap": "round" }, beam);
    el("line", { x1: 74, y1: 72, x2: 74, y2: 96, stroke: "var(--svg-rod)", "stroke-width": 3 }, beam);

    el("line", { x1: 276, y1: 96, x2: 376, y2: 96, stroke: "var(--svg-beam)", "stroke-width": 6, "stroke-linecap": "round" }, beam);
    el("line", { x1: 326, y1: 72, x2: 326, y2: 96, stroke: "var(--svg-rod)", "stroke-width": 3 }, beam);

    const canTapPan = state.selectedBall !== null && used < maxW && !facts.solved;
    const showHeavyIdle = (!data.left_balls.length && !data.right_balls.length && !data.last_tilt && !facts.solved) || canTapPan;
    const leftPanDrop = el("rect", {
      x: 18, y: 18, width: 112, height: 86, rx: 14,
      class: "pan-drop-zone" + (showHeavyIdle ? " hint-idle" : "") + (canTapPan ? " active hit" : ""),
      "data-pan": "left",
    }, svg);
    const rightPanDrop = el("rect", {
      x: 270, y: 18, width: 112, height: 86, rx: 14,
      class: "pan-drop-zone" + (showHeavyIdle ? " hint-idle" : "") + (canTapPan ? " active hit" : ""),
      "data-pan": "right",
    }, svg);
    if (showHeavyIdle) {
      const lLbl = el("text", { x: 74, y: 54, "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: "#4c6ef5", opacity: canTapPan ? 0.92 : 0.72, "pointer-events": "none" }, svg);
      lLbl.textContent = canTapPan ? "Tap Left" : "Left";
      const rLbl = el("text", { x: 326, y: 54, "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: "#4c6ef5", opacity: canTapPan ? 0.92 : 0.72, "pointer-events": "none" }, svg);
      rLbl.textContent = canTapPan ? "Tap Right" : "Right";
    }
    if (canTapPan) {
      leftPanDrop.addEventListener("click", function () {
        prepareNextWeighingIfNeeded();
        assignBallToPan(state.selectedBall, "left");
      });
      rightPanDrop.addEventListener("click", function () {
        prepareNextWeighingIfNeeded();
        assignBallToPan(state.selectedBall, "right");
      });
    }

    const heavyDropZone = document.createElement("div");
    heavyDropZone.className = "heavy-drop-zone" + (state.selectedBall !== null && !facts.solved ? " active hit" : "");
    heavyDropZone.textContent = state.selectedBall !== null && !facts.solved
      ? "🏆 Tap here if #" + (state.selectedBall + 1) + " is heavy!"
      : "🏆 Drop the heavy ball here!";
    if (state.selectedBall !== null && !facts.solved) {
      heavyDropZone.addEventListener("click", function () {
        submitHeavyGuess(state.selectedBall);
      });
    }

    function assignBallToPan(ballIdx, panSide) {
      if (used >= maxW || facts.solved) return;
      prepareNextWeighingIfNeeded();
      data.left_balls = data.left_balls.filter(function (x) { return x !== ballIdx; });
      data.right_balls = data.right_balls.filter(function (x) { return x !== ballIdx; });
      if (panSide === "left") data.left_balls.push(ballIdx);
      else if (panSide === "right") data.right_balls.push(ballIdx);
      state.selectedBall = null;
      data.notice = "";
      SoundFX.place();
      render();
    }

    function submitHeavyGuess(g) {
      if (facts.solved || g === null || g === undefined) return;
      if (g === data.heavy_index) {
        data.guess = g;
        data.notice = "";
        state.selectedBall = null;
        render();
      } else {
        // Re-randomize heavy ball to prevent brute-force guessing!
        let nextHeavy = Math.floor(Math.random() * level.ball_count);
        if (level.ball_count > 1 && nextHeavy === g) nextHeavy = (nextHeavy + 1) % level.ball_count;
        data.heavy_index = nextHeavy;
        data.left_balls = [];
        data.right_balls = [];
        data.safe_balls = [];
        data.weighings_used = 0;
        data.log = [];
        data.last_tilt = null;
        data.guess = null;
        data.notice = "Not ball #" + (g + 1) + "! The heavy ball moved — try again!";
        state.selectedBall = null;
        SoundFX.scaleTiltWrong();
        triggerAnim("heavy_wrong");
        render();
      }
    }

    function makeBallDraggable(elNode, ballIdx, onPanSide, panArrIdx) {
      const canWeighDrag = used < maxW && !facts.solved;
      function clearZones() {
        leftPanDrop.classList.remove("active", "hot");
        rightPanDrop.classList.remove("active", "hot");
        heavyDropZone.classList.remove("active", "hot");
      }
      attachDrag(elNode, {
        disabled: facts.solved,
        makeGhost: function () { return makeBallGhost(ballIdx); },
        onTap: function () {
          if (facts.solved) return;
          if (onPanSide && !data.last_tilt) {
            if (onPanSide === "left") data.left_balls.splice(panArrIdx, 1);
            else data.right_balls.splice(panArrIdx, 1);
            state.selectedBall = null;
            SoundFX.remove();
            render();
            return;
          }
          state.selectedBall = (state.selectedBall === ballIdx) ? null : ballIdx;
          SoundFX.select();
          render();
        },
        onDragStart: function () {
          SoundFX.select();
          if (canWeighDrag) {
            leftPanDrop.classList.add("active");
            rightPanDrop.classList.add("active");
          }
          heavyDropZone.classList.add("active");
        },
        onDragMove: function (mev) {
          if (canWeighDrag) {
            leftPanDrop.classList.toggle("hot", hitTestRect(mev.clientX, mev.clientY, leftPanDrop.getBoundingClientRect(), 14));
            rightPanDrop.classList.toggle("hot", hitTestRect(mev.clientX, mev.clientY, rightPanDrop.getBoundingClientRect(), 14));
          }
          heavyDropZone.classList.toggle("hot", hitTestRect(mev.clientX, mev.clientY, heavyDropZone.getBoundingClientRect(), 10));
        },
        onDrop: function (uev) {
          const onHeavy = hitTestRect(uev.clientX, uev.clientY, heavyDropZone.getBoundingClientRect(), 10);
          const onL = canWeighDrag && hitTestRect(uev.clientX, uev.clientY, leftPanDrop.getBoundingClientRect(), 14);
          const onR = canWeighDrag && hitTestRect(uev.clientX, uev.clientY, rightPanDrop.getBoundingClientRect(), 14);
          clearZones();
          if (onHeavy) {
            submitHeavyGuess(ballIdx);
          } else if (onL) {
            assignBallToPan(ballIdx, "left");
          } else if (onR) {
            assignBallToPan(ballIdx, "right");
          } else if (onPanSide && canWeighDrag && !data.last_tilt) {
            if (onPanSide === "left") data.left_balls.splice(panArrIdx, 1);
            else data.right_balls.splice(panArrIdx, 1);
            state.selectedBall = null;
            SoundFX.remove();
            render();
          }
        },
        onCancel: clearZones,
      });
    }

    function drawBallsOnPan(arr, centerX, side) {
      arr.forEach(function (ballIdx, i) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const inRow = Math.min(3, arr.length - row * 3);
        const px = centerX - ((inRow - 1) * 26) / 2 + col * 26;
        const py = 80 - row * 24;
        const isSel = state.selectedBall === ballIdx;
        const g = el("g", { class: "hit draggable" }, beam);
        el("circle", {
          cx: px, cy: py, r: 12,
          fill: isSel ? "#4c6ef5" : "#495057",
          stroke: isSel ? "#ffd43b" : "#fff",
          "stroke-width": isSel ? 2.8 : 2,
        }, g);
        const t = el("text", { x: px, y: py + 4, "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: "#fff" }, g);
        t.textContent = String(ballIdx + 1);
        makeBallDraggable(g, ballIdx, side, i);
      });
    }
    drawBallsOnPan(data.left_balls || [], 74, "left");
    drawBallsOnPan(data.right_balls || [], 326, "right");

    const cap = el("text", { x: 200, y: 176, "text-anchor": "middle", "font-size": 13, "font-weight": 800, fill: facts.solved ? "var(--ok)" : "var(--text-muted)" }, svg);
    if (facts.solved) cap.textContent = "BALL #" + (data.guess + 1) + " IS HEAVY!";
    else if (data.last_tilt === "left") cap.textContent = "LEFT PAN IS HEAVIER!";
    else if (data.last_tilt === "right") cap.textContent = "RIGHT PAN IS HEAVIER!";
    else if (data.last_tilt === "balanced") cap.textContent = "BALANCED! Heavy ball is off the scale!";
    else cap.textContent = "Drag balls onto both pans, then press Weigh!";

    wrap.appendChild(svg);

    if (data.notice && !facts.solved) {
      const n = document.createElement("div");
      n.className = "scale-notice warn notice-pop";
      n.textContent = data.notice;
      wrap.appendChild(n);
    }

    // Ball tray (draggable + safe markings!)
    const tray = document.createElement("div");
    tray.className = "ball-tray";
    for (let i = 0; i < level.ball_count; i++) {
      const onLeft = leftSet.has(i);
      const onRight = rightSet.has(i);
      const isSafe = safeSet.has(i);
      const isSel = state.selectedBall === i;
      const isWon = facts.solved && data.guess === i;
      const btn = document.createElement("button");
      btn.className = "ball-btn" + (facts.solved ? "" : " draggable") + (isSel ? " selected" : "") + (isWon ? " won pop-spring" : "") + (onLeft ? " on-left" : "") + (onRight ? " on-right" : "") + (isSafe && !isWon ? " safe" : "");
      btn.textContent = String(i + 1);
      btn.title = isSafe ? ("Ball #" + (i + 1) + " marked safe") : ("Ball #" + (i + 1));
      btn.disabled = facts.solved;
      makeBallDraggable(btn, i, null, -1);
      tray.appendChild(btn);
    }
    wrap.appendChild(tray);
    if (!facts.solved) wrap.appendChild(heavyDropZone);

    // Clean controls (tap pans directly or drag; only Weigh + Pick Heavy + contextual Mark Safe)
    const ctrl = document.createElement("div");
    ctrl.className = "scale-palette";

    if (state.selectedBall !== null && !facts.solved) {
      const selBallIdx = state.selectedBall;
      const isSelSafe = safeSet.has(selBallIdx);
      const safeBtn = document.createElement("button");
      safeBtn.className = "big-pill-btn safe-toggle-btn";
      safeBtn.textContent = isSelSafe ? ("↩ Unmark #" + (selBallIdx + 1)) : ("✓ Mark #" + (selBallIdx + 1) + " Safe");
      safeBtn.addEventListener("click", function () {
        if (isSelSafe) data.safe_balls = data.safe_balls.filter(function (x) { return x !== selBallIdx; });
        else data.safe_balls.push(selBallIdx);
        SoundFX.click();
        render();
      });
      ctrl.appendChild(safeBtn);
    }

    if (data.last_tilt && used < maxW && !facts.solved) {
      const clrBtn = document.createElement("button");
      clrBtn.className = "big-pill-btn";
      clrBtn.textContent = "🧹 Next Weighing";
      clrBtn.addEventListener("click", function () {
        data.left_balls = [];
        data.right_balls = [];
        data.last_tilt = null;
        SoundFX.reset();
        render();
      });
      ctrl.appendChild(clrBtn);
    } else {
      const weighB = document.createElement("button");
      weighB.className = "big-pill-btn weigh-btn";
      weighB.textContent = "⚖️ Weigh! (" + (maxW - used) + " left)";
      weighB.disabled = facts.solved || used >= maxW || !!data.last_tilt || !data.left_balls.length || !data.right_balls.length;
      weighB.addEventListener("click", function () {
        const after = E.analyze(level, data);
        data.last_tilt = after.computed_tilt;
        data.weighings_used = used + 1;
        data.log.push({
          left: data.left_balls.slice().sort(function (a, b) { return a - b; }),
          right: data.right_balls.slice().sort(function (a, b) { return a - b; }),
          tilt: after.computed_tilt,
        });
        data.notice = "";
        SoundFX.scaleWeigh();
        triggerAnim("scale_tilt", after.computed_tilt, { from: 0, to: after.computed_tilt === "left" ? -11 : after.computed_tilt === "right" ? 11 : 0 });
        render();
      });
      ctrl.appendChild(weighB);
    }

    const pickBtn = document.createElement("button");
    pickBtn.className = "big-pill-btn pick-heavy-btn";
    pickBtn.textContent = state.selectedBall !== null ? "🏆 Pick #" + (state.selectedBall + 1) + " Heavy" : "🏆 Pick Heavy";
    pickBtn.disabled = facts.solved || state.selectedBall === null;
    pickBtn.addEventListener("click", function () {
      submitHeavyGuess(state.selectedBall);
    });
    ctrl.appendChild(pickBtn);

    wrap.appendChild(ctrl);

    // Persistent visual Weighing Log
    if (data.log && data.log.length) {
      const logBox = document.createElement("div");
      logBox.className = "weigh-log";
      const title = document.createElement("div");
      title.className = "weigh-log-title";
      title.textContent = "Weighing Log";
      logBox.appendChild(title);
      data.log.forEach(function (entry, idx) {
        const row = document.createElement("div");
        const isLatest = anim && anim.type === "scale_tilt" && idx === data.log.length - 1;
        row.className = "weigh-log-row" + (isLatest ? " log-slide" : "");
        const lTxt = "[" + entry.left.map(function (b) { return b + 1; }).join(", ") + "]";
        const rTxt = "[" + entry.right.map(function (b) { return b + 1; }).join(", ") + "]";
        const sym = entry.tilt === "left" ? "⬇ heavier · > ·" : entry.tilt === "right" ? "· < · heavier ⬇" : "= BALANCED =";
        row.textContent = "#" + (idx + 1) + ":  " + lTxt + "  " + sym + "  " + rTxt;
        logBox.appendChild(row);
      });
      wrap.appendChild(logBox);
    }

    return wrap;
  }

  function renderScales(level, data, facts, anim) {
    const kind = level.kind || "locked_weigh";
    if (kind === "order") return renderScaleOrder(level, data, facts, anim);
    if (kind === "broken_scale") return renderScaleBroken(level, data, facts, anim);
    if (kind === "transform") return renderScaleTransform(level, data, facts, anim);
    if (kind === "find_heavy") return renderScaleFindHeavy(level, data, facts, anim);
    return renderScaleLocked(level, data, facts, anim);
  }

  function placeSudokuSymbol(level, symIdx) {
    if (!state.selectedSudokuCell || state.replayActive) return;
    const r = state.selectedSudokuCell[0];
    const c = state.selectedSudokuCell[1];
    if (level.given[r][c] >= 0) return;
    const cur = state.data.grid[r][c];
    const nextVal = (symIdx === cur) ? -1 : symIdx;
    state.data.grid[r][c] = nextVal;
    pushHistory();
    const after = E.analyze(level, state.data);
    if (nextVal < 0) SoundFX.tileOff();
    else if (after.conflicts && after.conflicts.indexOf(r + "," + c) >= 0) {
      SoundFX.bonk();
      triggerAnim("sudoku_conflict", r + "," + c);
    } else {
      SoundFX.tileOn();
      triggerAnim("sudoku_pop", r + "," + c);
    }
    render();
  }

  function renderSudoku(level, data, facts, anim) {
    const size = level.size;
    const boxR = level.box_r;
    const boxC = level.box_c;
    const symbols = level.symbols || [];
    const grid = data.grid || level.given;
    const conflictSet = new Set(facts.conflicts || []);
    const sel = state.selectedSudokuCell;
    const selR = sel ? sel[0] : -1;
    const selC = sel ? sel[1] : -1;
    const selBR = sel ? Math.floor(selR / boxR) : -1;
    const selBC = sel ? Math.floor(selC / boxC) : -1;
    const selSym = (sel !== null && grid[selR][selC] >= 0) ? grid[selR][selC] : -1;

    // Count symbol occurrences & conflict flags so completed symbols dim in the palette
    const symCounts = new Array(symbols.length).fill(0);
    const symConflicts = new Array(symbols.length).fill(false);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const v = grid[r][c];
        if (v >= 0 && v < symbols.length) {
          symCounts[v]++;
          if (conflictSet.has(r + "," + c)) symConflicts[v] = true;
        }
      }
    }

    const wrap = document.createElement("div");
    wrap.className = "sudoku-wrap";

    const board = document.createElement("div");
    board.className = "sudoku-grid su-size-" + size;
    board.style.gridTemplateColumns = "repeat(" + size + ", auto)";

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const val = grid[r][c];
        const isGiven = level.given[r][c] >= 0;
        const isSel = r === selR && c === selC;
        const isSameSym = !isSel && selSym >= 0 && val === selSym;
        const isPeer = !isSel && sel !== null && (
          r === selR ||
          c === selC ||
          (Math.floor(r / boxR) === selBR && Math.floor(c / boxC) === selBC)
        );
        const isConflict = conflictSet.has(r + "," + c);

        const cell = document.createElement("button");
        const cls = ["su-cell"];
        if (isGiven) cls.push("given");
        if (isPeer) cls.push("peer");
        if (isSameSym) cls.push("same-sym");
        if (isSel) cls.push("selected");
        if (isConflict) cls.push("conflict");
        if (facts.solved && !isGiven && !state.replayActive) cls.push("solved-cell");
        if (anim && anim.type === "sudoku_pop" && anim.key === (r + "," + c)) cls.push("su-pop");
        if (anim && anim.type === "sudoku_conflict" && anim.key === (r + "," + c)) cls.push("bonk");
        if (facts.solved && !isGiven && !state.replayActive) cls.push("su-win-wave");
        if (c === size - 1) cls.push("edge-right");
        else if ((c + 1) % boxC === 0) cls.push("box-right");
        if (r === size - 1) cls.push("edge-bottom");
        else if ((r + 1) % boxR === 0) cls.push("box-bottom");

        cell.className = cls.join(" ");
        if (facts.solved && !isGiven && !state.replayActive) {
          cell.style.animationDelay = ((r + c) * 22) + "ms";
        }
        cell.textContent = val >= 0 ? (symbols[val] || "") : "";
        cell.disabled = state.replayActive;
        cell.addEventListener("click", function () {
          // Selecting a given cell highlights all matching symbols without allowing edits
          state.selectedSudokuCell = isSel ? null : [r, c];
          SoundFX.click();
          render();
        });
        board.appendChild(cell);
      }
    }
    wrap.appendChild(board);

    const pal = document.createElement("div");
    pal.className = "su-palette";
    const canEdit = !state.replayActive && sel !== null && level.given[selR][selC] < 0;

    symbols.forEach(function (sym, idx) {
      const btn = document.createElement("button");
      const isDoneSym = symCounts[idx] >= size && !symConflicts[idx];
      btn.className = "su-sym-btn" + (isDoneSym ? " sym-done" : "");
      btn.textContent = sym;
      btn.disabled = !canEdit;
      if (isDoneSym) btn.title = "All placed!";
      btn.addEventListener("click", function () {
        placeSudokuSymbol(level, idx);
      });
      pal.appendChild(btn);
    });

    const clr = document.createElement("button");
    clr.className = "su-sym-btn clear-btn";
    clr.textContent = "⌫ Clear";
    clr.disabled = !canEdit || (sel !== null && grid[selR][selC] < 0);
    clr.addEventListener("click", function () {
      placeSudokuSymbol(level, -1);
    });
    pal.appendChild(clr);

    wrap.appendChild(pal);
    return wrap;
  }

  function renderRobotSvg(level, visual) {
    const cols = level.cols;
    const rows = level.rows;
    const cell = cols >= 6 ? 58 : cols >= 5 ? 68 : 80;
    const pad = 20;
    const svg = el("svg", {
      class: "board-svg robot-board-svg",
      viewBox: "0 0 " + (cols * cell + pad * 2) + " " + (rows * cell + pad * 2),
      role: "img",
      "aria-label": level.title,
    });

    const rockSet = new Set((level.rocks || []).map(function (c) { return c[0] + "," + c[1]; }));
    const starSet = new Set((level.stars || []).map(function (c) { return c[0] + "," + c[1]; }));
    const litSet = new Set(visual ? visual.lit : []);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const key = x + "," + y;
        const isStar = starSet.has(key);
        const isLit = litSet.has(key);
        const isRock = rockSet.has(key);

        el("rect", {
          x: pad + x * cell + 3,
          y: pad + y * cell + 3,
          width: cell - 6,
          height: cell - 6,
          rx: cols >= 6 ? 11 : 14,
          fill: isLit ? "var(--svg-robot-lit-bg)" : isStar ? "var(--svg-robot-star-bg)" : isRock ? "var(--svg-robot-rock-bg)" : "var(--svg-robot-tile)",
          stroke: isLit ? "#fab005" : isStar ? "var(--svg-robot-star-stroke)" : "var(--border)",
          "stroke-width": isLit ? 3 : 1.5,
        }, svg);

        const cx = pad + x * cell + cell / 2;
        const cy = pad + y * cell + cell / 2;
        const emSize = cols >= 6 ? 26 : 32;

        if (isRock) {
          const t = el("text", { x: cx, y: cy + emSize * 0.36, "text-anchor": "middle", "font-size": emSize }, svg);
          t.textContent = "🪨";
        } else if (isStar) {
          const justLit = !!(visual && visual.justLitKey === key);
          const starAttrs = { x: cx, y: cy + emSize * 0.36, "text-anchor": "middle", "font-size": emSize, opacity: isLit ? 1 : 0.48 };
          if (justLit) starAttrs.class = "svg-star-pop";
          const t = el("text", starAttrs, svg);
          t.textContent = isLit ? "🌟" : "⭐";
        }
      }
    }

    const rx = visual ? visual.x : level.start.x;
    const ry = visual ? visual.y : level.start.y;
    const rdir = visual ? visual.dir : level.start.dir;
    const rcx = pad + rx * cell + cell / 2;
    const rcy = pad + ry * cell + cell / 2;
    const rotDeg = rdir * 90;
    const scaleR = cols >= 6 ? 0.78 : 1;

    const gWrap = el("g", { class: visual && visual.bonk ? "bonk" : "" }, svg);
    const rg = el("g", { transform: "translate(" + rcx + "," + rcy + ") rotate(" + rotDeg + ") scale(" + scaleR + ")" }, gWrap);
    let innerClass = "";
    if (visual && visual.lastEvent !== "bonk") {
      if (visual.lastCmd === "F") innerClass = "robot-hop";
      else if (visual.lastCmd === "L" || visual.lastCmd === "R") innerClass = "robot-turn";
    }
    const rInner = el("g", innerClass ? { class: innerClass } : {}, rg);

    el("polygon", {
      points: "0,-28 -10,-12 10,-12",
      fill: "#4c6ef5", stroke: "#fff", "stroke-width": 2,
    }, rInner);
    el("circle", {
      cx: 0, cy: 2, r: 19,
      fill: level.bot_role === "clumsy" ? "#d6336c" : "#4c6ef5",
      stroke: "#fff", "stroke-width": 2.5,
    }, rInner);
    el("circle", { cx: -6, cy: -3, r: 3.2, fill: "#fff" }, rInner);
    el("circle", { cx: 6, cy: -3, r: 3.2, fill: "#fff" }, rInner);
    el("circle", { cx: -6, cy: -4, r: 1.4, fill: "#27231e" }, rInner);
    el("circle", { cx: 6, cy: -4, r: 1.4, fill: "#27231e" }, rInner);

    return svg;
  }

  // -------------------------------------------------------------------
  // Robot runner
  // -------------------------------------------------------------------
  function runRobot() {
    if (state.robotRunning) return;
    const level = getActiveLevel();
    if (!level) return;
    const prog = state.data.program || [];
    const sim = E.simulateRobot(level, prog);

    if (!sim.frames.length) {
      SoundFX.bonk();
      return;
    }

    state.robotRunning = true;
    state.selectedCmdIdx = null;
    state.robotInsertBefore = false;
    const errSteps = [];
    state.robotVisual = {
      x: level.start.x, y: level.start.y, dir: level.start.dir, lit: [], activeStep: -1, bonk: false,
      lastEvent: null, lastCmd: null, justLitKey: null, errorSteps: [],
    };
    render();

    let idx = 0;
    state.robotTimer = setInterval(function () {
      if (idx >= sim.frames.length) {
        clearInterval(state.robotTimer);
        state.robotTimer = null;
        state.robotRunning = false;
        if (sim.solved) {
          maybeCelebrate(level, { solved: true });
        }
        render();
        return;
      }
      const f = sim.frames[idx];
      if (f.event === "bonk" || f.event === "miss") errSteps.push(idx);
      state.robotVisual = {
        x: f.x, y: f.y, dir: f.dir, lit: f.lit, activeStep: idx, bonk: f.event === "bonk",
        lastEvent: f.event, lastCmd: f.cmd, justLitKey: f.event === "lit" ? (f.x + "," + f.y) : null,
        errorSteps: errSteps.slice(),
      };
      if (f.event === "lit") SoundFX.lit();
      else if (f.event === "bonk" || f.event === "miss") SoundFX.bonk();
      else if (f.cmd === "F") SoundFX.robotStep();
      else if (f.cmd === "L" || f.cmd === "R") SoundFX.robotTurn();
      else SoundFX.click();
      idx++;
      render();
    }, 390);
  }

  function stepRobot() {
    if (state.robotRunning) return;
    const level = getActiveLevel();
    if (!level) return;
    const prog = state.data.program || [];
    const sim = E.simulateRobot(level, prog);
    if (!sim.frames.length) {
      SoundFX.bonk();
      return;
    }
    const curStep = (state.robotVisual && typeof state.robotVisual.activeStep === "number")
      ? state.robotVisual.activeStep
      : -1;
    const nextIdx = curStep + 1;
    if (nextIdx >= sim.frames.length) {
      state.robotVisual = null;
      SoundFX.reset();
      render();
      return;
    }
    const errSteps = [];
    for (let i = 0; i <= nextIdx; i++) {
      if (sim.frames[i].event === "bonk" || sim.frames[i].event === "miss") errSteps.push(i);
    }
    const f = sim.frames[nextIdx];
    state.selectedCmdIdx = null;
    state.robotInsertBefore = false;
    state.robotVisual = {
      x: f.x, y: f.y, dir: f.dir, lit: f.lit, activeStep: nextIdx, bonk: f.event === "bonk",
      lastEvent: f.event, lastCmd: f.cmd, justLitKey: f.event === "lit" ? (f.x + "," + f.y) : null,
      errorSteps: errSteps,
    };
    if (f.event === "lit") SoundFX.lit();
    else if (f.event === "bonk" || f.event === "miss") SoundFX.bonk();
    else if (f.cmd === "F") SoundFX.robotStep();
    else if (f.cmd === "L" || f.cmd === "R") SoundFX.robotTurn();
    else SoundFX.click();
    if (nextIdx === sim.frames.length - 1 && sim.solved) {
      maybeCelebrate(level, { solved: true });
    }
    render();
  }

  // -------------------------------------------------------------------
  // 5-second Move Replay
  // -------------------------------------------------------------------
  function startReplay() {
    if (state.history.length <= 1 || state.replayActive) return;
    stopTimers();
    state.replayActive = true;
    const saved = clone(state.data);
    let idx = 0;
    const stepMs = Math.max(250, Math.min(850, Math.floor(4200 / state.history.length)));
    state.data = clone(state.history[0]);
    render();
    state.replayTimer = setInterval(function () {
      idx++;
      if (idx >= state.history.length) {
        stopTimers();
        state.data = saved;
        render();
        return;
      }
      state.data = clone(state.history[idx]);
      render();
    }, stepMs);
  }

  // -------------------------------------------------------------------
  // Main render
  // -------------------------------------------------------------------
  function getModuleIcon(modId) {
    const found = E.MODULES.find(function (m) { return m.id === modId; });
    return found ? found.icon : "🎲";
  }

  function formatLogTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch (_) {
      return "";
    }
  }

  const MODULE_SHORT_LABELS = {
    matchsticks: "Match",
    symmetry: "Mirrors",
    scales: "Scales",
    sudoku: "Sudoku",
    robot: "Lightbot",
    spatial: "Spatial",
  };

  const MODULE_META = {
    matchsticks: { sub: "Move & build", tint: "#f59f00" },
    symmetry: { sub: "Mirror art", tint: "#22b8cf" },
    scales: { sub: "Balance clues", tint: "#4c6ef5" },
    sudoku: { sub: "Picture grid", tint: "#40c057" },
    robot: { sub: "Code a path", tint: "#f06595" },
    spatial: { sub: "Shapes & 3D", tint: "#845ef7" },
  };

  function hasModuleFilterActive(moduleId) {
    const cfg = state.modGen[moduleId];
    if (!cfg) return false;
    return !!(
      (cfg.opt && cfg.opt !== "auto") ||
      (moduleId === "sudoku" && cfg.opt2 && cfg.opt2 !== "auto")
    );
  }

  function renderGenBar(moduleId, level) {
    const cfg = state.modGen[moduleId] || { tier: 1, opt: "auto", opt2: "auto" };
    const bar = document.createElement("div");
    bar.className = "gen-bar sheet-gen-bar";

    const diffLbl = document.createElement("div");
    diffLbl.className = "sheet-section-lbl";
    diffLbl.textContent = "Difficulty";
    bar.appendChild(diffLbl);

    // Difficulty tier pills with live whole-star novelty bonus
    const tierGrp = document.createElement("div");
    tierGrp.className = "gen-tiers sheet-tiers";
    [1, 2, 3, 4, 5].forEach(function (t) {
      const b = document.createElement("button");
      b.type = "button";
      const reward = getNextStarReward(moduleId, t);
      const base = (SE && SE.STAR_BASE[t]) || (t + 1);
      const isActive = cfg.tier === t && !state.replayingFromLog;
      const isWarmed = reward === 1 && base > 1;
      b.className = "gen-pill" + (isActive ? " active" : "") + (isWarmed ? " warmed" : " fresh");
      b.innerHTML =
        "<span class='gp-tier-num'>" + t + "★</span>" +
        "<span class='gp-rew'>+" + reward + "⭐</span>";
      b.title = "Generate " + (TIER_NAMES[t] || ("Tier " + t)) + " (+" + reward + " stars)";
      b.addEventListener("click", function () {
        startProcedural(moduleId, { tier: t });
      });
      tierGrp.appendChild(b);
    });
    bar.appendChild(tierGrp);

    const filterLbl = document.createElement("div");
    filterLbl.className = "sheet-section-lbl";
    filterLbl.textContent = "Mode & Filters";
    bar.appendChild(filterLbl);

    const filtersPanel = document.createElement("div");
    filtersPanel.className = "gen-filters-panel sheet-filters-panel";
    const optsDef = {
      matchsticks: [
        { val: "auto", label: "Mix" },
        { val: "square", label: "Square" },
        { val: "diag", label: "45° Diag" },
        { val: "tri", label: "60° Tri" },
        { val: "olympiad", label: "Brainteaser" },
        { val: "math", label: "Math" },
      ],
      symmetry: [
        { val: "auto", label: "Mix" },
        { val: "v", label: "Vertical" },
        { val: "h", label: "Water" },
        { val: "vh", label: "4-Way" },
        { val: "d", label: "Diagonal" },
      ],
      scales: [
        { val: "auto", label: "Mix" },
        { val: "order", label: "Order" },
        { val: "locked_weigh", label: "Weigh" },
        { val: "broken_scale", label: "Liar" },
        { val: "exact_slots", label: "Slots" },
        { val: "transform", label: "Algebra" },
        { val: "find_heavy", label: "Balls" },
      ],
      sudoku: [
        { val: "auto", label: "Auto size" },
        { val: "4", label: "4×4" },
        { val: "6", label: "6×6" },
        { val: "9", label: "9×9" },
      ],
      robot: [
        { val: "auto", label: "Mix" },
        { val: "build", label: "Build" },
        { val: "fix", label: "Fix Bot" },
      ],
      spatial: [
        { val: "auto", label: "Mix" },
        { val: "polyomino", label: "Tangrams" },
        { val: "rotation", label: "Rotate" },
        { val: "3d", label: "3D" },
        { val: "nets", label: "Nets (8+)" },
      ],
    };

    const g1 = document.createElement("div");
    g1.className = "gen-group";
    (optsDef[moduleId] || []).forEach(function (item) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gen-pill mini" + (String(cfg.opt) === item.val ? " selected" : "");
      b.textContent = item.label;
      b.addEventListener("click", function () {
        startProcedural(moduleId, { opt: item.val });
      });
      g1.appendChild(b);
    });
    filtersPanel.appendChild(g1);

    if (moduleId === "sudoku") {
      const g2 = document.createElement("div");
      g2.className = "gen-group";
      [
        { val: "auto", label: "Mix" },
        { val: "emoji", label: "🦋" },
        { val: "letter", label: "ABC" },
        { val: "number", label: "123" },
      ].forEach(function (item) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "gen-pill mini" + ((cfg.opt2 || "auto") === item.val ? " selected" : "");
        b.textContent = item.label;
        b.addEventListener("click", function () {
          startProcedural(moduleId, { opt2: item.val });
        });
        g2.appendChild(b);
      });
      filtersPanel.appendChild(g2);

      if (level && level.procedural && level.blanks) {
        const meta = document.createElement("span");
        meta.className = "gen-meta";
        meta.textContent = level.blanks + " blanks · " + (level.logic_label || "Unique");
        filtersPanel.appendChild(meta);
      }
    }

    bar.appendChild(filtersPanel);

    const footer = document.createElement("div");
    footer.className = "sheet-puzzle-footer";

    const genBtn = document.createElement("button");
    genBtn.type = "button";
    genBtn.className = "gen-btn sheet-new-btn";
    genBtn.textContent = "🎲 New Puzzle";
    genBtn.addEventListener("click", function () {
      startProcedural(moduleId);
    });
    footer.appendChild(genBtn);

    const parentItem = document.createElement("button");
    parentItem.type = "button";
    parentItem.className = "pop-item sheet-parent-link";
    parentItem.innerHTML = "<span class='pop-item-lbl'>👨‍👧 Parent Co-Play Guide</span><span class='pop-arrow'>›</span>";
    parentItem.addEventListener("click", function () {
      state.activePanel = "parent";
      SoundFX.drawer();
      triggerAnim("drawer_open", "parent");
      render();
    });
    footer.appendChild(parentItem);

    bar.appendChild(footer);
    return bar;
  }

  function renderStarsDrawer(anim) {
    if (RW && RW.renderStarsCalendarDrawer) {
      return RW.renderStarsCalendarDrawer(rewards, {
        animate: !!(anim && anim.type === "drawer_open" && anim.key === "stars"),
        calState: { monthKey: state.calMonth, selectedDate: state.selectedCalDate },
        onCalChange: function (patch) {
          if (patch.monthKey) state.calMonth = patch.monthKey;
          if (patch.selectedDate) state.selectedCalDate = patch.selectedDate;
          SoundFX.click();
          render();
        },
        onResetFreshness: resetTodayFreshness,
      });
    }
    const card = document.createElement("div");
    card.className = "stars-drawer";
    card.textContent = "⭐ Total Stars: " + (Number(rewards.totalStars) || 0);
    return card;
  }

  function renderAchievementsDrawer(anim, lang) {
    if (RW && RW.renderAchievementsBoard) {
      return RW.renderAchievementsBoard(rewards, {
        animate: !!(anim && anim.type === "drawer_open" && anim.key === "ach"),
        lang: lang,
        filter: state.achFilter,
        onFilterChange: function (f) {
          state.achFilter = f;
          SoundFX.click();
          render();
        },
        speak: function (txt, o) { VoiceBox.speak(txt, o); },
      });
    }
    const card = document.createElement("div");
    card.className = "ach-board";
    return card;
  }

  function renderLogDrawer(anim) {
    const card = document.createElement("div");
    card.className = "log-drawer" + (anim && anim.type === "drawer_open" && anim.key === "log" ? " drawer-enter" : "");

    const head = document.createElement("div");
    head.className = "log-head";
    const hTitle = document.createElement("strong");
    hTitle.textContent = "📜 Solved Log (" + solvedLog.length + ")";
    head.appendChild(hTitle);

    const headRight = document.createElement("div");
    headRight.className = "drawer-head-right";

    const filterGrp = document.createElement("div");
    filterGrp.className = "gen-group";
    [
      { val: "module", label: "This Topic" },
      { val: "session", label: "Today" },
      { val: "all", label: "All" },
    ].forEach(function (f) {
      const fb = document.createElement("button");
      fb.type = "button";
      fb.className = "gen-pill mini" + (state.logFilter === f.val ? " selected" : "");
      fb.textContent = f.label;
      fb.addEventListener("click", function () {
        state.logFilter = f.val;
        SoundFX.click();
        render();
      });
      filterGrp.appendChild(fb);
    });
    headRight.appendChild(filterGrp);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "drawer-close-btn";
    closeBtn.setAttribute("aria-label", "Close solved log");
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", function () {
      state.activePanel = null;
      SoundFX.drawer();
      render();
    });
    headRight.appendChild(closeBtn);

    head.appendChild(headRight);
    card.appendChild(head);

    const todayStr = todayISO();
    const filtered = solvedLog.filter(function (entry) {
      if (state.logFilter === "module") return entry.module === state.moduleId;
      if (state.logFilter === "session") return entry.sessionDate === todayStr;
      return true;
    });

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "log-empty";
      empty.textContent = "No solved puzzles here yet — solve one to save it to your log!";
      card.appendChild(empty);
      return card;
    }

    const list = document.createElement("div");
    list.className = "log-list";
    filtered.forEach(function (entry) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "log-item" + (entry.id === state.levelId ? " active" : "");
      row.innerHTML =
        "<span class='log-ico'>" + getModuleIcon(entry.module) + "</span>" +
        "<span class='log-info'><span class='log-title'>" + entry.title + "</span>" +
        "<span class='log-sub'>" + "★".repeat(entry.difficulty || 1) + " · " + formatLogTime(entry.solvedAt) + "</span></span>" +
        "<span class='log-stars'>+" + (entry.starsEarned || 1) + "⭐</span>";
      row.addEventListener("click", function () { openFromLog(entry); });
      list.appendChild(row);
    });
    card.appendChild(list);
    return card;
  }

  function renderBottomSheet(title, bodyEl, sheetClass, animate) {
    const backdrop = document.createElement("div");
    backdrop.className = "sheet-backdrop" + (animate ? " sheet-enter" : "");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) {
        state.activePanel = null;
        SoundFX.drawer();
        render();
      }
    });

    const sheet = document.createElement("div");
    sheet.className = "bottom-sheet" + (sheetClass ? " " + sheetClass : "") + (animate ? " sheet-enter" : "");

    const handle = document.createElement("div");
    handle.className = "sheet-handle";
    handle.setAttribute("aria-hidden", "true");
    sheet.appendChild(handle);

    const head = document.createElement("div");
    head.className = "sheet-head";
    const hTitle = document.createElement("h2");
    hTitle.className = "sheet-title";
    hTitle.textContent = title;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "drawer-close-btn";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", function () {
      state.activePanel = null;
      SoundFX.drawer();
      render();
    });
    head.appendChild(hTitle);
    head.appendChild(closeBtn);
    sheet.appendChild(head);

    const body = document.createElement("div");
    body.className = "bottom-sheet-body";
    body.appendChild(bodyEl);
    sheet.appendChild(body);

    backdrop.appendChild(sheet);
    return backdrop;
  }

  function renderSettingsSheet() {
    const isDark = getTheme() === "dark";
    const wrap = document.createElement("div");
    wrap.className = "settings-sheet-list";

    if (LA && LA.isAvailable && LA.isAvailable()) {
      const accSec = document.createElement("div");
      accSec.className = "auth-controls sheet-account-row";
      const curUser = LA.getUser();
      if (curUser) {
        const syncSt = LA.getSyncStatus ? LA.getSyncStatus() : "idle";
        const syncLabel = getSyncLabel(syncSt);

        const info = document.createElement("div");
        info.className = "sheet-account-info";
        const accName = document.createElement("div");
        accName.className = "pop-account-name";
        accName.textContent = "👤 " + curUser.username;
        const accSync = document.createElement("div");
        accSync.className = "pop-account-sync";
        const sDot = document.createElement("span");
        sDot.className = "auth-sync-dot " + syncSt;
        sDot.setAttribute("data-sync-dot", "1");
        const sTxt = document.createElement("span");
        sTxt.setAttribute("data-sync-text", "1");
        sTxt.textContent = syncLabel;
        accSync.appendChild(sDot);
        accSync.appendChild(sTxt);
        info.appendChild(accName);
        info.appendChild(accSync);

        const outBtn = document.createElement("button");
        outBtn.type = "button";
        outBtn.className = "sheet-signout-btn";
        outBtn.textContent = "Sign out";
        outBtn.addEventListener("click", function () {
          state.activePanel = null;
          SoundFX.click();
          LA.signOut();
        });
        accSec.appendChild(info);
        accSec.appendChild(outBtn);
      } else {
        const info = document.createElement("div");
        info.className = "sheet-account-info";
        const lbl = document.createElement("div");
        lbl.className = "pop-account-name";
        lbl.textContent = "☁️ Cloud Sync";
        const sub = document.createElement("div");
        sub.className = "pop-account-sync";
        sub.textContent = "Save stars across devices";
        info.appendChild(lbl);
        info.appendChild(sub);

        const inBtn = document.createElement("button");
        inBtn.type = "button";
        inBtn.className = "auth-btn auth-btn-primary";
        inBtn.textContent = "Sign in";
        inBtn.addEventListener("click", function () {
          state.activePanel = null;
          SoundFX.click();
          render();
          LA.openModal("signin");
        });
        accSec.appendChild(info);
        accSec.appendChild(inBtn);
      }
      wrap.appendChild(accSec);

      const dAcc = document.createElement("div");
      dAcc.className = "pop-divider";
      wrap.appendChild(dAcc);
    }

    const soundItem = document.createElement("button");
    soundItem.type = "button";
    soundItem.className = "pop-item";
    soundItem.setAttribute("role", "menuitemcheckbox");
    soundItem.setAttribute("aria-checked", SoundFX.enabled ? "true" : "false");
    soundItem.innerHTML =
      "<span class='pop-item-lbl'>" + (SoundFX.enabled ? "🔊" : "🔇") + " Sound Effects</span>" +
      "<span class='pop-toggle" + (SoundFX.enabled ? " on" : "") + "'>" + (SoundFX.enabled ? "On" : "Off") + "</span>";
    soundItem.addEventListener("click", function () {
      SoundFX.setEnabled(!SoundFX.enabled);
      if (SoundFX.enabled) SoundFX.click();
      state.activePanel = "menu";
      render();
    });
    wrap.appendChild(soundItem);

    const themeItem = document.createElement("button");
    themeItem.type = "button";
    themeItem.className = "pop-item";
    themeItem.setAttribute("role", "menuitemcheckbox");
    themeItem.setAttribute("aria-checked", isDark ? "true" : "false");
    themeItem.innerHTML =
      "<span class='pop-item-lbl'>" + (isDark ? "🌙 Dark Theme" : "☀️ Light Theme") + "</span>" +
      "<span class='pop-toggle" + (isDark ? " on" : "") + "'>" + (isDark ? "Dark" : "Light") + "</span>";
    themeItem.addEventListener("click", function () {
      applyTheme(isDark ? "light" : "dark");
      SoundFX.click();
      state.activePanel = "menu";
      render();
    });
    wrap.appendChild(themeItem);

    const divider = document.createElement("div");
    divider.className = "pop-divider";
    wrap.appendChild(divider);

    if (state.view === "play") {
      const parentItem = document.createElement("button");
      parentItem.type = "button";
      parentItem.className = "pop-item";
      parentItem.innerHTML = "<span class='pop-item-lbl'>👨‍👧 Parent Co-Play Guide</span><span class='pop-arrow'>›</span>";
      parentItem.addEventListener("click", function () {
        state.activePanel = "parent";
        SoundFX.drawer();
        triggerAnim("drawer_open", "parent");
        render();
      });
      wrap.appendChild(parentItem);
    }

    const unseenAch = Number(rewards.unseenAchCount) || 0;
    const achItem = document.createElement("button");
    achItem.type = "button";
    achItem.className = "pop-item";
    achItem.innerHTML =
      "<span class='pop-item-lbl'>🏆 Achievements Board</span>" +
      (unseenAch > 0
        ? "<span class='pop-toggle on'>+" + unseenAch + " new</span>"
        : "<span class='pop-arrow'>›</span>");
    achItem.addEventListener("click", function () {
      state.activePanel = "ach";
      if (rewards.unseenAchCount > 0) {
        rewards.unseenAchCount = 0;
        persistRewards();
      }
      SoundFX.drawer();
      triggerAnim("drawer_open", "ach");
      render();
    });
    wrap.appendChild(achItem);

    const logItem = document.createElement("button");
    logItem.type = "button";
    logItem.className = "pop-item";
    logItem.innerHTML = "<span class='pop-item-lbl'>📜 Solved Log</span><span class='pop-count'>" + solvedLog.length + "</span>";
    logItem.addEventListener("click", function () {
      state.activePanel = "log";
      SoundFX.drawer();
      triggerAnim("drawer_open", "log");
      render();
    });
    wrap.appendChild(logItem);

    const showInstallItem = !PWA.isStandalone();
    const showOfflineAudio = PWA.canCacheAudio();
    if (showInstallItem || showOfflineAudio) {
      const pwaDivider = document.createElement("div");
      pwaDivider.className = "pop-divider";
      wrap.appendChild(pwaDivider);
    }

    if (showInstallItem) {
      const installItem = document.createElement("button");
      installItem.type = "button";
      installItem.className = "pop-item";
      installItem.innerHTML =
        "<span class='pop-item-lbl'>📲 Install App</span>" +
        (PWA.deferredPrompt
          ? "<span class='pop-toggle on'>Install</span>"
          : "<span class='pop-arrow'>›</span>");
      installItem.addEventListener("click", function () {
        state.activePanel = null;
        SoundFX.click();
        render();
        PWA.promptInstall();
      });
      wrap.appendChild(installItem);
    }

    if (showOfflineAudio) {
      const audioItem = document.createElement("button");
      audioItem.type = "button";
      audioItem.className = "pop-item";
      audioItem.setAttribute("data-audio-cache-btn", "1");
      const audioReady = PWA.isAudioReady();
      audioItem.disabled = audioReady || PWA.audioCaching;
      let audioBadgeClass = "pop-toggle";
      let audioBadgeText = "Save";
      if (audioReady) {
        audioBadgeClass = "pop-toggle ready";
        audioBadgeText = "Ready ✓";
      } else if (PWA.audioCaching || PWA.audioCached > 0) {
        audioBadgeClass = "pop-count";
        audioBadgeText = PWA.audioCached + "/" + PWA.audioTotal;
      }
      audioItem.innerHTML =
        "<span class='pop-item-lbl'>📥 Offline Voiceover</span>" +
        "<span class='" + audioBadgeClass + "' data-audio-cache-badge='1'>" + audioBadgeText + "</span>";
      audioItem.addEventListener("click", function () {
        SoundFX.click();
        PWA.cacheAllAudio();
      });
      wrap.appendChild(audioItem);
    }

    return wrap;
  }

  function renderParentContent(level) {
    const pCard = document.createElement("div");
    pCard.className = "parent-card";
    const pH = document.createElement("h3");
    pH.textContent = level.parent_why;
    pCard.appendChild(pH);
    const pUl = document.createElement("ul");
    (level.parent_questions || []).forEach(function (q) {
      const li = document.createElement("li");
      li.textContent = "\"" + q + "\"";
      pUl.appendChild(li);
    });
    pCard.appendChild(pUl);
    const pTip = document.createElement("div");
    pTip.className = "parent-tip";
    pTip.textContent = "💡 " + level.parent_tip;
    pCard.appendChild(pTip);
    return pCard;
  }

  function renderHub(root, anim) {
    const totalStars = Math.max(0, Number(rewards.totalStars) || 0);
    const msInfo = (RW && RW.getNextMilestone)
      ? RW.getNextMilestone(totalStars, rewards.claimedMilestones)
      : { target: 10, bonus: 3, pct: Math.min(100, Math.round((totalStars / 10) * 100)) };
    const todayBucket = rewards.dailyStars && rewards.dailyStars[todayISO()];
    const todayStars = todayBucket ? (Number(todayBucket.stars) || 0) : 0;

    // 1. Clean Hub header (brand + stars + trophy + settings; no Sign in clutter)
    const header = document.createElement("header");
    header.className = "app-header hub-header";

    const topbar = document.createElement("div");
    topbar.className = "topbar";

    const brand = document.createElement("div");
    brand.className = "brand-mark";
    brand.innerHTML = "<span class='brand-ico'>🦉</span><span class='brand-name'>Logic Lab</span>";
    topbar.appendChild(brand);

    const utils = document.createElement("div");
    utils.className = "util-icons";

    const starBtn = document.createElement("button");
    starBtn.type = "button";
    starBtn.className = "star-pill" + (state.activePanel === "stars" ? " on" : "") + (anim && anim.type === "star_pop" ? " star-pop" : "");
    starBtn.title = "Total stars, next milestone (+" + msInfo.bonus + "★ bonus) & Star Calendar";
    starBtn.innerHTML = "<span class='sp-txt'>⭐ " + totalStars + " <span class='sp-next'>→ " + msInfo.target + "</span></span>" +
      "<span class='sp-bar'><span class='sp-fill' style='width:" + msInfo.pct + "%'></span></span>";
    starBtn.addEventListener("click", function () {
      togglePanel("stars", "stars");
    });
    utils.appendChild(starBtn);

    const unseenAch = Number(rewards.unseenAchCount) || 0;
    const achBtn = document.createElement("button");
    achBtn.type = "button";
    achBtn.className = "icon-btn ach-btn" + (state.activePanel === "ach" ? " on" : "") + (unseenAch > 0 ? " has-badge" : "");
    achBtn.title = "Achievements Board";
    achBtn.setAttribute("aria-label", "Achievements Board");
    achBtn.textContent = "🏆";
    if (unseenAch > 0) {
      const dot = document.createElement("span");
      dot.className = "badge-dot";
      dot.textContent = unseenAch > 9 ? "9+" : String(unseenAch);
      achBtn.appendChild(dot);
    }
    achBtn.addEventListener("click", function () {
      togglePanel("ach", "ach");
    });
    utils.appendChild(achBtn);

    const menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.className = "icon-btn menu-btn" + (state.activePanel === "menu" ? " on" : "");
    menuBtn.setAttribute("aria-label", "Settings and menu");
    menuBtn.title = "Settings, Account & Solved Log";
    menuBtn.textContent = "⚙️";
    menuBtn.addEventListener("click", function () {
      togglePanel("menu");
    });
    utils.appendChild(menuBtn);

    topbar.appendChild(utils);
    header.appendChild(topbar);
    root.appendChild(header);

    // 2. Concise Hub Welcome Banner
    const hero = document.createElement("section");
    hero.className = "hub-hero";
    const hTitle = document.createElement("h1");
    hTitle.className = "hub-title";
    hTitle.textContent = "Pick a puzzle!";
    const hSub = document.createElement("p");
    hSub.className = "hub-sub";
    hSub.textContent = todayStars > 0
      ? ("Today: +" + todayStars + " ⭐ earned")
      : "Choose a game to start playing";
    hero.appendChild(hTitle);
    hero.appendChild(hSub);
    root.appendChild(hero);

    // 3. Large 2x3 (mobile) / 3x2 (desktop) Game Cards Grid
    const grid = document.createElement("nav");
    grid.className = "hub-grid";
    grid.setAttribute("aria-label", "Puzzle games");
    E.MODULES.forEach(function (m) {
      const cfg = state.modGen[m.id] || { tier: 1, opt: "auto" };
      const meta = MODULE_META[m.id] || { sub: "Logic puzzle", tint: "#4c6ef5" };
      const reward = getNextStarReward(m.id, cfg.tier);
      const isResume = hasUnfinishedSaved(m.id);

      const card = document.createElement("button");
      card.type = "button";
      card.className = "hub-card" + (isResume ? " has-resume" : "");
      card.dataset.mod = m.id;
      card.style.setProperty("--mod-tint", meta.tint);

      card.innerHTML =
        "<span class='hub-card-top'>" +
          "<span class='hub-card-ico'>" + m.icon + "</span>" +
          (isResume ? "<span class='hub-resume-tag'>Resume</span>" : "") +
        "</span>" +
        "<span class='hub-card-title'>" + m.title + "</span>" +
        "<span class='hub-card-sub'>" + meta.sub + "</span>" +
        "<span class='hub-card-meta'>" +
          "<span class='hub-tier-pill'>" + cfg.tier + "★</span>" +
          "<span class='hub-rew-pill'>+" + reward + "⭐</span>" +
        "</span>";
      card.addEventListener("click", function () {
        enterModule(m.id);
      });
      grid.appendChild(card);
    });
    root.appendChild(grid);
  }

  let prevRenderedPanel = null;

  function appendActiveSheet(root, level, anim) {
    if (!state.activePanel) return;
    const animate = !!(anim && anim.type === "drawer_open");
    if (state.activePanel === "stars") {
      root.appendChild(renderBottomSheet("⭐ Stars & Calendar", renderStarsDrawer(anim), "", animate));
    } else if (state.activePanel === "ach") {
      root.appendChild(renderBottomSheet("🏆 Achievements", renderAchievementsDrawer(anim, "en"), "sheet-wide", animate));
    } else if (state.activePanel === "log") {
      root.appendChild(renderBottomSheet("📜 Solved Log (" + solvedLog.length + ")", renderLogDrawer(anim), "", animate));
    } else if (state.activePanel === "menu") {
      root.appendChild(renderBottomSheet("⚙️ Settings", renderSettingsSheet(), "", animate));
    } else if (state.activePanel === "puzzle" && level) {
      const mMeta = E.MODULES.find(function (m) { return m.id === state.moduleId; });
      const pTitle = (mMeta ? (mMeta.icon + " " + mMeta.title) : "Puzzle") + " Options";
      root.appendChild(renderBottomSheet(pTitle, renderGenBar(state.moduleId, level), "", animate));
    } else if (state.activePanel === "parent" && level) {
      root.appendChild(renderBottomSheet("👨‍👧 For Parents", renderParentContent(level), "", animate));
    }
  }

  function render() {
    const root = document.getElementById("app");
    const anim = state.anim;
    state.anim = null;

    let savedSheetScroll = null;
    if (state.activePanel && state.activePanel === prevRenderedPanel) {
      const prevBody = root.querySelector(".bottom-sheet-body");
      if (prevBody) savedSheetScroll = prevBody.scrollTop;
    }

    root.innerHTML = "";

    if (state.view === "hub") {
      renderHub(root, anim);
      appendActiveSheet(root, getActiveLevel(), anim);
      if (savedSheetScroll !== null) {
        const nextBody = root.querySelector(".bottom-sheet-body");
        if (nextBody) nextBody.scrollTop = savedSheetScroll;
      }
      prevRenderedPanel = state.activePanel;
      return;
    }

    const level = getActiveLevel();
    if (!level) {
      root.innerHTML = "<div style='padding:32px;text-align:center'>Missing level data (levels_data.js).</div>";
      return;
    }

    const isProcMod = !!(PG && PG.isProceduralModule(state.moduleId));
    const modLevels = E.getLevelsForModule(state.moduleId);
    const modIdx = modLevels.findIndex(function (l) { return l.id === level.id; });
    const doneInMod = modLevels.filter(function (l) { return doneSet.has(l.id); }).length;

    const facts = E.analyze(level, state.data);

    if (level.family !== "robot" && !state.replayActive) {
      maybeCelebrate(level, facts);
    }

    // 1. Single-row Focus Mode Play Header (~46px)
    const header = document.createElement("header");
    header.className = "app-header play-header";

    const playBar = document.createElement("div");
    playBar.className = "play-bar";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "play-back-btn";
    backBtn.setAttribute("aria-label", "Back to games");
    backBtn.title = "Back to games";
    backBtn.innerHTML = "<span class='play-back-arrow'>←</span><span class='play-back-lbl'>Games</span>";
    backBtn.addEventListener("click", goHub);
    playBar.appendChild(backBtn);

    const modInfo = E.MODULES.find(function (m) { return m.id === state.moduleId; }) || { icon: "🧩", title: "Puzzle" };
    const shortLbl = MODULE_SHORT_LABELS[state.moduleId] || modInfo.title;
    const activeTier = (state.modGen[state.moduleId] && state.modGen[state.moduleId].tier) || level.difficulty || 1;
    const hasFilter = isProcMod && hasModuleFilterActive(state.moduleId);

    const pillBtn = document.createElement("button");
    pillBtn.type = "button";
    pillBtn.className = "play-pill" + (state.activePanel === "puzzle" ? " on" : "") + (hasFilter ? " has-active" : "");
    pillBtn.setAttribute("aria-haspopup", "dialog");
    pillBtn.setAttribute("aria-expanded", state.activePanel === "puzzle" ? "true" : "false");
    pillBtn.title = "Change difficulty or filters";
    pillBtn.innerHTML =
      "<span class='play-pill-ico'>" + modInfo.icon + "</span>" +
      "<span class='play-pill-name'>" + shortLbl + "</span>" +
      "<span class='play-pill-sep'>·</span>" +
      "<span class='play-pill-tier'>" + activeTier + "★</span>" +
      "<span class='play-pill-caret'>▾</span>";
    pillBtn.addEventListener("click", function () {
      if (isProcMod) {
        togglePanel("puzzle", "puzzle");
      } else {
        togglePanel("map", "map");
      }
    });
    playBar.appendChild(pillBtn);

    const utils = document.createElement("div");
    utils.className = "util-icons";

    const totalStars = Math.max(0, Number(rewards.totalStars) || 0);
    const msInfo = (RW && RW.getNextMilestone)
      ? RW.getNextMilestone(totalStars, rewards.claimedMilestones)
      : { target: 10, bonus: 3, pct: Math.min(100, Math.round((totalStars / 10) * 100)) };
    const starBtn = document.createElement("button");
    starBtn.type = "button";
    starBtn.className = "star-pill compact" + (state.activePanel === "stars" ? " on" : "") + (anim && anim.type === "star_pop" ? " star-pop" : "");
    starBtn.title = "Total stars & calendar";
    starBtn.innerHTML = "<span class='sp-txt'>⭐ " + totalStars + "</span>" +
      "<span class='sp-bar'><span class='sp-fill' style='width:" + msInfo.pct + "%'></span></span>";
    starBtn.addEventListener("click", function () {
      togglePanel("stars", "stars");
    });
    utils.appendChild(starBtn);

    const menuBtn = document.createElement("button");
    menuBtn.type = "button";
    const menuActive = state.activePanel === "menu" || state.activePanel === "parent" || state.activePanel === "log" || state.activePanel === "ach";
    menuBtn.className = "icon-btn menu-btn" + (menuActive ? " on" : "");
    menuBtn.setAttribute("aria-label", "Settings and menu");
    menuBtn.title = "Settings, Achievements, Parent Guide & Log";
    menuBtn.textContent = "⚙️";
    menuBtn.addEventListener("click", function () {
      togglePanel("menu");
    });
    utils.appendChild(menuBtn);

    playBar.appendChild(utils);
    header.appendChild(playBar);
    root.appendChild(header);

    // 2. Navigator bar (static non-procedural fallback only)
    if (!isProcMod) {
      const navRow = document.createElement("div");
      navRow.className = "nav-row";
      const navCtrl = document.createElement("div");
      navCtrl.className = "nav-controls";

      const prevId = neighborLevelId(level, -1);
      const prevBtn = document.createElement("button");
      prevBtn.className = "nav-arrow";
      prevBtn.textContent = "◀";
      prevBtn.disabled = !prevId;
      prevBtn.title = "Previous level";
      prevBtn.addEventListener("click", function () {
        if (prevId) { SoundFX.nav(); loadLevel(prevId); }
      });

      const mapBtn = document.createElement("button");
      mapBtn.className = "nav-pill" + (state.activePanel === "map" ? " open" : "");
      mapBtn.textContent = "Level " + (modIdx + 1) + " / " + modLevels.length + " · " + "★".repeat(level.difficulty) + (state.activePanel === "map" ? " ▲" : " ▼");
      mapBtn.title = "Open level map";
      mapBtn.addEventListener("click", function () {
        togglePanel("map", "map");
      });

      const nextIdTop = neighborLevelId(level, 1);
      const nextBtnTop = document.createElement("button");
      nextBtnTop.className = "nav-arrow";
      nextBtnTop.textContent = "▶";
      nextBtnTop.disabled = !nextIdTop;
      nextBtnTop.title = "Next level";
      nextBtnTop.addEventListener("click", function () {
        if (nextIdTop) { SoundFX.nav(); loadLevel(nextIdTop); }
      });

      navCtrl.appendChild(prevBtn);
      navCtrl.appendChild(mapBtn);
      navCtrl.appendChild(nextBtnTop);
      navRow.appendChild(navCtrl);

      const navBadges = document.createElement("div");
      navBadges.className = "nav-badges";

      const progBadge = document.createElement("div");
      progBadge.className = "progress-badge";
      progBadge.textContent = "✓ " + doneInMod + " / " + modLevels.length;
      navBadges.appendChild(progBadge);

      navRow.appendChild(navBadges);
      root.appendChild(navRow);

      const mapCard = document.createElement("div");
      mapCard.className = "level-map" + (anim && anim.type === "drawer_open" && anim.key === "map" ? " drawer-enter" : "");
      mapCard.hidden = state.activePanel !== "map";
      [1, 2, 3, 4, 5].forEach(function (tier) {
        const tierLevels = modLevels.filter(function (l) { return l.difficulty === tier; });
        if (!tierLevels.length) return;
        const tRow = document.createElement("div");
        tRow.className = "tier-row";
        const tLbl = document.createElement("div");
        tLbl.className = "tier-label";
        tLbl.textContent = "★".repeat(tier) + "  " + TIER_NAMES[tier];
        tRow.appendChild(tLbl);

        const grid = document.createElement("div");
        grid.className = "tier-grid";
        tierLevels.forEach(function (l) {
          const tile = document.createElement("button");
          const isDone = doneSet.has(l.id);
          tile.className = "map-tile" + (l.id === level.id ? " active" : isDone ? " done" : "");
          tile.textContent = isDone && l.id !== level.id ? "✓" + l.short_title : l.short_title;
          tile.title = l.title;
          tile.addEventListener("click", function () {
            SoundFX.nav();
            loadLevel(l.id, true);
          });
          grid.appendChild(tile);
        });
        tRow.appendChild(grid);
        mapCard.appendChild(tRow);
      });
      root.appendChild(mapCard);
    }

    // 3. Compact Prompt bubble (tap Owl/Bot OR Speak button to read aloud)
    const isClumsy = level.bot_role === "clumsy";
    const isLevelEnter = !!(anim && anim.type === "level_enter");
    const prompt = document.createElement("div");
    prompt.className = "prompt-card play-prompt" + (isClumsy ? " clumsy" : "") + (isLevelEnter ? " level-enter" : "");
    const av = document.createElement("button");
    av.type = "button";
    av.className = "prompt-avatar prompt-avatar-btn" + (isLevelEnter ? (isClumsy ? " avatar-wiggle" : " avatar-bounce") : "");
    av.setAttribute("aria-label", "Read aloud");
    av.title = "Tap to hear the puzzle";
    av.textContent = isClumsy ? "🤪" : "🦉";
    const pBody = document.createElement("div");
    pBody.className = "prompt-body";

    const pTitle = document.createElement("div");
    pTitle.className = "prompt-title";
    const tSpan = document.createElement("span");
    tSpan.textContent = level.title;
    const dPill = document.createElement("span");
    dPill.className = "diff-pill";
    dPill.textContent = "★".repeat(level.difficulty);
    pTitle.appendChild(tSpan);
    pTitle.appendChild(dPill);
    if (state.replayingFromLog) {
      const pracPill = document.createElement("span");
      pracPill.className = "practice-pill";
      pracPill.textContent = "📜 Practice";
      pTitle.appendChild(pracPill);
      if (isProcMod) {
        const exitBtn = document.createElement("button");
        exitBtn.type = "button";
        exitBtn.className = "practice-exit-btn";
        exitBtn.textContent = "🎲 New";
        exitBtn.addEventListener("click", function () {
          startProcedural(state.moduleId);
        });
        pTitle.appendChild(exitBtn);
      }
    }

    const pText = document.createElement("p");
    pText.className = "prompt-text";
    pText.textContent = level.prompt_text;
    pBody.appendChild(pTitle);
    pBody.appendChild(pText);

    const hdReady = VoiceBox.isNeuralReady("en");
    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "icon-btn prompt-speak-btn" + (hdReady ? " hd-voice" : "");
    speakBtn.setAttribute("aria-label", "Read aloud");
    speakBtn.title = "Read aloud" + (hdReady ? " (HD Neural)" : "");
    speakBtn.textContent = "🗣️";
    const triggerSpeak = function () {
      const voiceRole = level.bot_role === "clumsy" ? "clumsy" : "owl";
      speakText(level.prompt_text, "en", voiceRole, speakBtn);
    };
    av.addEventListener("click", triggerSpeak);
    speakBtn.addEventListener("click", triggerSpeak);

    prompt.appendChild(av);
    prompt.appendChild(pBody);
    prompt.appendChild(speakBtn);
    root.appendChild(prompt);

    // 4. Main interactive SVG board
    const showSolved = level.family === "robot"
      ? (facts.solved && !state.robotRunning && state.lastSolvedLevelId === level.id)
      : (facts.solved && !state.replayActive);

    const bCard = document.createElement("div");
    bCard.className = "board-card" + (showSolved ? " solved" : "") + (isLevelEnter ? " level-enter" : "");

    const wrap = document.createElement("div");
    wrap.className = "svg-wrap";

    let contentEl;
    if (level.family === "matchsticks") contentEl = renderMatchsticks(level, state.data, facts, anim);
    else if (level.family === "symmetry") contentEl = renderSymmetry(level, state.data, facts, anim);
    else if (level.family === "scales") contentEl = renderScales(level, state.data, facts, anim);
    else if (level.family === "sudoku") contentEl = renderSudoku(level, state.data, facts, anim);
    else if (level.family === "robot") contentEl = renderRobotSvg(level, state.robotVisual);
    else if (level.family === "spatial") contentEl = renderSpatial(level, state.data, facts, anim);

    if (contentEl) wrap.appendChild(contentEl);
    bCard.appendChild(wrap);

    // Helper line
    const helper = document.createElement("div");
    helper.className = "helper-line";
    if (state.replayActive) helper.textContent = "⏱ Replaying your moves…";
    else if (level.family === "matchsticks") {
      if (level.mode === "remove") helper.textContent = "Drag a stick off the board (or tap it) to remove it.";
      else if (level.mode === "move_or_remove") {
        helper.textContent = state.selectedStick
          ? "Tap a dotted slot to move it there, or tap the same stick again to remove it."
          : "Drag a stick to a dotted slot or trash pill (or tap to pick it up).";
      } else {
        helper.textContent = state.selectedStick
          ? "Now tap any empty dotted slot to place the stick."
          : "Drag a stick straight to a dotted slot (or tap to move it).";
      }
    } else if (level.family === "symmetry") {
      const axes = level.axes || ["v"];
      if (axes.length === 1 && axes[0] === "d") helper.textContent = "Tap or swipe across the lower-left squares to mirror the blue pattern!";
      else if (axes.length === 2) helper.textContent = "Tap or swipe to reflect the blue corner into the other 3 corners!";
      else if (axes[0] === "h") helper.textContent = "Tap or swipe the bottom squares to mirror the top pattern in the water!";
      else helper.textContent = "Tap or swipe across the right squares to match the mirror image!";
    } else if (level.family === "scales") {
      const kind = level.kind || "locked_weigh";
      if (kind === "order") helper.textContent = "Drag shapes into the slots from lightest to heaviest (drag to swap or take back).";
      else if (kind === "broken_scale") helper.textContent = "Compare all 3 scales against the green check-mark rules — tap the ONE that lies!";
      else if (kind === "exact_slots") helper.textContent = "Drag " + level.slot_limit + " shapes onto the right pan slots for a different balanced mix!";
      else if (kind === "transform") helper.textContent = state.selectedTransform ? "Choose Swap or Cancel Pair below (or drag onto a twin / rule box)!" : "Drag a shape onto its twin to cancel, or up onto a rule box to swap!";
      else if (kind === "find_heavy") helper.textContent = state.selectedBall !== null ? "Tap a pan (or the trophy) for ball #" + (state.selectedBall + 1) + " — or mark it Safe!" : "Drag balls onto pans (or tap a ball then tap a pan).";
      else helper.textContent = "Drag weight packs (1, 2, or 3) onto the right pan, then press Weigh!";
    } else if (level.family === "sudoku") {
      helper.textContent = state.selectedSudokuCell
        ? "Matching symbols glow! Tap a symbol below (or press a key) to fill a white box."
        : "Tap any square to highlight matching symbols, then fill white boxes below!";
    } else if (level.family === "robot") {
      helper.textContent = state.selectedCmdIdx !== null
        ? (state.robotInsertBefore
          ? "Tap a command below to insert it before #" + (state.selectedCmdIdx + 1) + "!"
          : "Tap a command to replace #" + (state.selectedCmdIdx + 1) + ", or choose Insert / Delete.")
        : "Build steps, drag to reorder, and use Step or Run to test!";
    } else if (level.family === "spatial") {
      const exUnseen = window.WorkedExamples && !window.WorkedExamples.hasSeen(window.WorkedExamples.getKeyForLevel(level));
      if (level.mode === "polyomino") helper.textContent = exUnseen ? "New here? Tap 👀 Example to watch how blocks fit!" : "Drag blocks into the cutout mold, or tap a block and Rotate (R).";
      else if (level.mode === "rotation") helper.textContent = "Trace the arrow around the clock from 12 to " + (level.target_hour || 3) + " — mirror flips do NOT count!";
      else if (level.mode === "cubes") helper.textContent = level.subkind === "blueprint" ? "Match the green (L) and orange (R) dots along the arrow to paint the flat shadow!" : "Every hidden block holds up a taller block above it.";
      else helper.textContent = (level.bonus_age ? level.bonus_age + " Bonus · " : "") + (level.subkind === "opposite_face" ? "Fold mentally along the dashed white creases." : "Count all 6 faces and watch for two flaps colliding!");
    }
    bCard.appendChild(helper);

    // Robot tray
    if (level.family === "robot") {
      const rPanel = document.createElement("div");
      rPanel.className = "robot-panel";

      const tray = document.createElement("div");
      tray.className = "prog-tray";
      const prog = state.data.program || [];
      const iconMap = { F: "⬆️", L: "↩️", R: "↪️", LIT: "💡" };
      const errSet = new Set((state.robotVisual && Array.isArray(state.robotVisual.errorSteps)) ? state.robotVisual.errorSteps : []);
      const chipEls = [];

      function clearChipHover() {
        chipEls.forEach(function (ce) { ce.classList.remove("chip-drop-target"); });
      }
      function findChipHover(cx, cy) {
        for (let k = 0; k < chipEls.length; k++) {
          if (hitTestRect(cx, cy, chipEls[k].getBoundingClientRect(), 4)) return k;
        }
        return -1;
      }

      if (!prog.length) {
        const em = document.createElement("span");
        em.className = "prog-empty";
        em.textContent = "Tap command buttons below to plan the route…";
        tray.appendChild(em);
      } else {
        prog.forEach(function (cmd, idx) {
          const chip = document.createElement("button");
          chip.type = "button";
          const isActive = state.robotVisual && state.robotVisual.activeStep === idx;
          const isErr = errSet.has(idx);
          const isSel = state.selectedCmdIdx === idx;
          const justAdded = !!(anim && anim.type === "cmd_add" && anim.key === String(idx));
          chip.className = "cmd-chip"
            + (isActive ? " active-step" : "")
            + (isErr ? " error-step" : "")
            + (justAdded ? " chip-pop" : "")
            + (state.robotRunning ? "" : " draggable");
          if (isSel) chip.style.borderColor = "#4c6ef5";
          chip.innerHTML = "<span class='cmd-idx'>" + (idx + 1) + "</span>" + (iconMap[cmd] || cmd);
          chip.disabled = state.robotRunning;
          attachDrag(chip, {
            disabled: state.robotRunning,
            makeGhost: function () {
              const g = document.createElement("div");
              g.className = "drag-ghost drag-ghost-pill";
              g.style.fontSize = "22px";
              g.style.padding = "6px 10px";
              g.textContent = iconMap[cmd] || cmd;
              return g;
            },
            onTap: function () {
              if (state.selectedCmdIdx === idx) {
                state.selectedCmdIdx = null;
                state.robotInsertBefore = false;
              } else {
                state.selectedCmdIdx = idx;
                state.robotInsertBefore = false;
              }
              SoundFX.select();
              render();
            },
            onDragStart: function () {
              chip.style.opacity = "0.3";
              SoundFX.select();
            },
            onDragMove: function (mev) {
              clearChipHover();
              const hIdx = findChipHover(mev.clientX, mev.clientY);
              if (hIdx >= 0 && hIdx !== idx) chipEls[hIdx].classList.add("chip-drop-target");
            },
            onDrop: function (uev) {
              clearChipHover();
              chip.style.opacity = "";
              const hIdx = findChipHover(uev.clientX, uev.clientY);
              if (hIdx >= 0 && hIdx !== idx) {
                const moved = state.data.program.splice(idx, 1)[0];
                state.data.program.splice(hIdx, 0, moved);
                state.selectedCmdIdx = null;
                state.robotInsertBefore = false;
                state.robotVisual = null;
                pushHistory();
                SoundFX.place();
                triggerAnim("cmd_add", String(hIdx));
                render();
              }
            },
            onCancel: function () {
              clearChipHover();
              chip.style.opacity = "";
            },
          });
          chipEls.push(chip);
          tray.appendChild(chip);
        });
      }
      rPanel.appendChild(tray);

      if (state.selectedCmdIdx !== null && !state.robotRunning) {
        const selIdx = state.selectedCmdIdx;
        const editBar = document.createElement("div");
        editBar.className = "chip-edit-bar";

        const repModeBtn = document.createElement("button");
        repModeBtn.type = "button";
        repModeBtn.className = "chip-edit-btn" + (!state.robotInsertBefore ? " active" : "");
        repModeBtn.textContent = "↻ Replace #" + (selIdx + 1);
        repModeBtn.addEventListener("click", function () {
          state.robotInsertBefore = false;
          SoundFX.click();
          render();
        });

        const insModeBtn = document.createElement("button");
        insModeBtn.type = "button";
        insModeBtn.className = "chip-edit-btn" + (state.robotInsertBefore ? " active" : "");
        insModeBtn.textContent = "➕ Insert before #" + (selIdx + 1);
        insModeBtn.disabled = prog.length >= level.max_cmds;
        insModeBtn.addEventListener("click", function () {
          state.robotInsertBefore = true;
          SoundFX.click();
          render();
        });

        const delB = document.createElement("button");
        delB.type = "button";
        delB.className = "chip-edit-btn danger";
        delB.textContent = "× Delete";
        delB.addEventListener("click", function () {
          state.data.program.splice(selIdx, 1);
          state.selectedCmdIdx = null;
          state.robotInsertBefore = false;
          state.robotVisual = null;
          pushHistory();
          SoundFX.remove();
          render();
        });

        editBar.appendChild(repModeBtn);
        editBar.appendChild(insModeBtn);
        editBar.appendChild(delB);
        rPanel.appendChild(editBar);
      }

      const pad = document.createElement("div");
      pad.className = "cmd-pad";
      [
        { code: "F", label: "⬆️ Step" },
        { code: "L", label: "↩️ Left" },
        { code: "R", label: "↪️ Right" },
        { code: "LIT", label: "💡 Light" },
      ].forEach(function (item) {
        const cb = document.createElement("button");
        cb.type = "button";
        cb.className = "cmd-add";
        cb.textContent = item.label;
        const replacing = state.selectedCmdIdx !== null && !state.robotInsertBefore;
        cb.disabled = state.robotRunning || (!replacing && prog.length >= level.max_cmds);
        cb.addEventListener("click", function () {
          let targetIdx;
          if (state.selectedCmdIdx !== null && state.robotInsertBefore) {
            targetIdx = state.selectedCmdIdx;
            state.data.program.splice(targetIdx, 0, item.code);
            state.selectedCmdIdx = null;
            state.robotInsertBefore = false;
          } else if (state.selectedCmdIdx !== null) {
            targetIdx = state.selectedCmdIdx;
            state.data.program[state.selectedCmdIdx] = item.code;
            state.selectedCmdIdx = null;
            state.robotInsertBefore = false;
          } else {
            targetIdx = state.data.program.length;
            state.data.program.push(item.code);
          }
          state.robotVisual = null;
          pushHistory();
          SoundFX.place();
          triggerAnim("cmd_add", String(targetIdx));
          render();
        });
        pad.appendChild(cb);
      });

      const stepBtn = document.createElement("button");
      stepBtn.type = "button";
      stepBtn.className = "cmd-add step-btn";
      stepBtn.textContent = "⏭ Step";
      stepBtn.title = "Run one command at a time";
      stepBtn.disabled = state.robotRunning || !prog.length;
      stepBtn.addEventListener("click", stepRobot);
      pad.appendChild(stepBtn);

      const runBtn = document.createElement("button");
      runBtn.type = "button";
      runBtn.className = "cmd-add run";
      runBtn.textContent = state.robotRunning ? "⏳ Running…" : "▶ Run";
      runBtn.disabled = state.robotRunning || !prog.length;
      runBtn.addEventListener("click", runRobot);
      pad.appendChild(runBtn);

      rPanel.appendChild(pad);
      bCard.appendChild(rPanel);
    }

    // Solved banner
    if (showSolved) {
      const sb = document.createElement("div");
      sb.className = "solved-banner";
      const sLeft = document.createElement("div");
      sLeft.className = "sb-left";
      const sTxt = document.createElement("span");
      sTxt.textContent = "🎉 " + facts.reason;
      sLeft.appendChild(sTxt);

      if (state.lastEarnedStars > 0) {
        const ePill = document.createElement("span");
        ePill.className = "earned-pill";
        ePill.textContent = "+" + state.lastEarnedStars + " ⭐";
        sLeft.appendChild(ePill);
      } else if (state.replayingFromLog) {
        const rPill = document.createElement("span");
        rPill.className = "earned-pill replay";
        rPill.textContent = "✓ Practice";
        sLeft.appendChild(rPill);
      }
      sb.appendChild(sLeft);

      const sBtns = document.createElement("div");
      sBtns.className = "sb-btns";
      if (isProcMod) {
        const sameRew = getNextStarReward(state.moduleId, level.difficulty);
        const anotherBtn = document.createElement("button");
        anotherBtn.className = "next-btn next-pulse";
        anotherBtn.textContent = "🎲 Another! (+" + sameRew + "⭐)";
        anotherBtn.addEventListener("click", function () {
          startProcedural(state.moduleId);
        });
        sBtns.appendChild(anotherBtn);

        if (level.difficulty < 5) {
          const nextT = Math.min(5, level.difficulty + 1);
          const hardRew = getNextStarReward(state.moduleId, nextT);
          const harderBtn = document.createElement("button");
          harderBtn.className = "next-btn harder-btn";
          harderBtn.textContent = "⬆ " + "★".repeat(nextT) + " (+" + hardRew + "⭐)";
          harderBtn.addEventListener("click", function () {
            startProcedural(state.moduleId, { tier: nextT });
          });
          sBtns.appendChild(harderBtn);
        }
      } else {
        const nId = neighborLevelId(level, 1);
        if (nId) {
          const nBtn = document.createElement("button");
          nBtn.className = "next-btn next-pulse";
          nBtn.textContent = "Next →";
          nBtn.addEventListener("click", function () {
            SoundFX.nav();
            loadLevel(nId);
          });
          sBtns.appendChild(nBtn);
        }
      }
      sb.appendChild(sBtns);
      bCard.appendChild(sb);
    }

    // Bottom status chips + controls
    const botBar = document.createElement("div");
    botBar.className = "bottom-bar";

    const chips = document.createElement("div");
    chips.className = "chips";
    (facts.checks || []).forEach(function (ch) {
      const sp = document.createElement("span");
      sp.className = "chip " + (ch.ok ? "ok" : (ch.over ? "over" : "warn"));
      sp.textContent = (ch.ok ? "✓ " : "• ") + ch.label;
      chips.appendChild(sp);
    });
    botBar.appendChild(chips);

    const actions = document.createElement("div");
    actions.className = "action-row";

    if (window.WorkedExamples) {
      const exKey = window.WorkedExamples.getKeyForLevel(level);
      const exBtn = document.createElement("button");
      exBtn.type = "button";
      exBtn.className = "ctrl-btn ex-btn" + (window.WorkedExamples.hasSeen(exKey) ? "" : " ex-nudge");
      exBtn.textContent = "👀 Example";
      exBtn.title = "Watch a quick step-by-step example";
      exBtn.addEventListener("click", function () {
        VoiceBox.stop();
        SoundFX.drawer();
        window.WorkedExamples.open(exKey, {
          soundEnabled: SoundFX.enabled,
          speak: function (txt, elRef, onEnd) { speakText(txt, "en", "owl", elRef, onEnd); },
          stopSpeak: function () { VoiceBox.stop(); },
          onClose: function () { VoiceBox.stop(); render(); },
        });
      });
      actions.appendChild(exBtn);
    }

    const undoBtn = document.createElement("button");
    undoBtn.className = "ctrl-btn";
    undoBtn.textContent = "↩";
    undoBtn.title = "Undo";
    undoBtn.disabled = state.history.length <= 1 || state.replayActive || state.robotRunning;
    undoBtn.addEventListener("click", function () {
      stopTimers();
      state.history.pop();
      state.data = clone(state.history[state.history.length - 1]);
      state.selectedStick = null;
      state.selectedCmdIdx = null;
      state.selectedSudokuCell = null;
      state.selectedTransform = null;
      state.selectedBall = null;
      state.selectedSpatialPiece = null;
      state.cubeSliceZ = null;
      state.robotVisual = null;
      SoundFX.undo();
      render();
    });
    actions.appendChild(undoBtn);

    if (level.family !== "robot" && !(level.family === "scales" && (level.kind === "find_heavy" || level.kind === "locked_weigh" || level.kind === "exact_slots"))) {
      const repBtn = document.createElement("button");
      repBtn.type = "button";
      repBtn.className = "ctrl-btn replay-btn";
      repBtn.innerHTML = "▶<span class='replay-lbl'> Replay</span>";
      repBtn.title = "Replay your moves";
      repBtn.setAttribute("aria-label", "Replay your moves");
      repBtn.disabled = state.history.length <= 1 || state.replayActive;
      repBtn.addEventListener("click", startReplay);
      actions.appendChild(repBtn);
    }

    const resBtn = document.createElement("button");
    resBtn.type = "button";
    resBtn.className = "ctrl-btn";
    resBtn.textContent = "↺";
    resBtn.title = "Reset level";
    resBtn.setAttribute("aria-label", "Reset level");
    resBtn.disabled = state.replayActive;
    resBtn.addEventListener("click", function () {
      SoundFX.reset();
      if (!showSolved && !state.replayingFromLog) {
        rewards.noResetStreak = 0;
        persistRewards();
      }
      if (level.procedural) {
        stopTimers();
        clearConfetti();
        state.data = E.createInitialData(level);
        state.history = [clone(state.data)];
        state.selectedSudokuCell = null;
        state.lastSolvedLevelId = null;
        triggerAnim("level_enter");
        render();
      } else {
        loadLevel(level.id);
      }
    });
    actions.appendChild(resBtn);

    if (isProcMod) {
      const skipBtn = document.createElement("button");
      skipBtn.type = "button";
      skipBtn.className = "ctrl-btn new-puzzle-btn";
      skipBtn.textContent = "🎲";
      skipBtn.title = "New puzzle";
      skipBtn.setAttribute("aria-label", "New puzzle");
      skipBtn.disabled = state.replayActive || state.robotRunning;
      skipBtn.addEventListener("click", function () {
        startProcedural(state.moduleId);
      });
      actions.appendChild(skipBtn);
    }

    botBar.appendChild(actions);
    bCard.appendChild(botBar);
    root.appendChild(bCard);

    appendActiveSheet(root, level, anim);
    if (savedSheetScroll !== null) {
      const nextBody = root.querySelector(".bottom-sheet-body");
      if (nextBody) nextBody.scrollTop = savedSheetScroll;
    }
    prevRenderedPanel = state.activePanel;
  }

  // Escape closes open example modal or active bottom sheet; R rotates Tangram piece; keyboard input for Sudoku
  window.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && window.WorkedExamples && window.WorkedExamples.isOpen()) {
      window.WorkedExamples.close();
      return;
    }
    if (ev.key === "Escape" && state.activePanel) {
      state.activePanel = null;
      render();
      return;
    }
    if (state.view !== "play") return;
    const level = getActiveLevel();
    if (level && level.family === "spatial" && level.mode === "polyomino" && (ev.key === "r" || ev.key === "R")) {
      rotateSelectedSpatialPiece();
      return;
    }
    if (!level || level.family !== "sudoku" || !state.selectedSudokuCell || state.replayActive) return;
    if (ev.key === "Backspace" || ev.key === "Delete") {
      ev.preventDefault();
      placeSudokuSymbol(level, -1);
      return;
    }
    const upper = ev.key.toUpperCase();
    const idx = (level.symbols || []).indexOf(upper);
    if (idx >= 0) {
      ev.preventDefault();
      placeSudokuSymbol(level, idx);
      return;
    }
    if (/^[1-9]$/.test(ev.key)) {
      const nIdx = parseInt(ev.key, 10) - 1;
      if (nIdx >= 0 && nIdx < level.size) {
        ev.preventDefault();
        placeSudokuSymbol(level, nIdx);
      }
    }
  });

  // Boot directly into the clean Game Hub, check audio & optional accounts
  VoiceBox.init();
  PWA.init();
  let lastAuthKey = "";
  if (LA && LA.init) {
    LA.init({
      getSnapshot: exportProgressSnapshot,
      applySnapshot: applyProgressSnapshot,
      onSignedOut: resetGuestProgress,
      onStateChange: function (st) {
        const key = (st && st.available ? "1" : "0") + "|" + (st && st.user ? st.user.id : "");
        if (key !== lastAuthKey) {
          lastAuthKey = key;
          render();
        } else {
          updateSyncStatusInPlace((st && st.syncStatus) || "idle");
        }
      },
    });
  }
  render();
})();
