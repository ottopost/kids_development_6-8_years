<div align="center">

# 🦉 Logic Lab

**A calm, research-backed logic & systems-thinking playground for ages 6–8.**<br />
Endless procedurally generated puzzles · HD neural voiceover · **$0/month** infrastructure.

[![Live App](https://img.shields.io/badge/Live%20App-kids--logic--lab.workers.dev-4c6ef5?style=flat-square&logo=cloudflare&logoColor=white)](https://kids-logic-lab.ottopost.workers.dev/)
[![CI](https://github.com/ottopost/kids_development_6-8_years/actions/workflows/ci.yml/badge.svg)](https://github.com/ottopost/kids_development_6-8_years/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-2b8a3e?style=flat-square)](LICENSE)
[![Stack](https://img.shields.io/badge/Stack-Vanilla%20JS%20%C2%B7%20SVG%20%C2%B7%20Cloudflare%20Workers-f38020?style=flat-square)](#zero-cost-architecture-0month)

**[Play Live](https://kids-logic-lab.ottopost.workers.dev/)** ·
**[Modules](#5-endless-procedural-modules)** ·
**[Research & UX](#why-logic-lab)** ·
**[Architecture](#zero-cost-architecture-0month)** ·
**[Quick Start](#quick-start)**

<br />

<img src="docs/screenshots/desktop-hero.png" alt="Logic Lab desktop interface showing Matchsticks puzzle, two-row header, and single-row difficulty bar" width="100%" />

</div>

---

## Mobile-First Experience

Built to feel native on phones and tablets — zero horizontal overflow, thumb-friendly touch targets, dark & light themes, and the puzzle board always above the fold.

<table align="center">
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/mobile-scales.png" alt="Scales visual algebra on mobile" width="200" /><br />
      <sub><b>⚖️ Visual Algebra</b><br />Drag to swap or cancel</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/mobile-sudoku-light.png" alt="Sudoku light theme with matching-symbol highlight" width="200" /><br />
      <sub><b>🧩 Smart Sudoku</b><br />Light theme · matching glow</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/mobile-lightbot.png" alt="Lightbot coding course with step debugger" width="200" /><br />
      <sub><b>🤖 Lightbot</b><br />Reorder, Step & Run</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/mobile-achievements.png" alt="Rare achievements board with progress bars" width="200" /><br />
      <sub><b>🏆 Rare Medals</b><br />14 mastery badges + audio</sub>
    </td>
  </tr>
</table>

---

## Why Logic Lab?

Most kids' puzzle apps drift toward mindless tapping, noisy loot-box popups, and pay-to-play loops. **Logic Lab** is designed around developmental psychology for children ages 6–8:

- **Protégé Effect (*"Clumsy Bot"*):** Instead of only solving from scratch, the app regularly lets a goofy bot make plausible mistakes — a broken mirror reflection, a buggy Lightbot route, or loose matchsticks — so the child steps into the teacher role and spots the counterexample.
- **Anti-Guessing & Scientific Iteration:** On balance scales, the beam stays locked until the child predicts and taps **Weigh!**. When a guess tilts wrong, shapes stay on the pan alongside a **Weighing History** strip so kids adjust and test a hypothesis instead of rebuilding from zero.
- **Protecting Intrinsic Motivation:** Whole-star diminishing returns per `(module, tier)` gently reward exploring new topics over grinding easy puzzles. **14 rare mastery medals** (with live progress bars) and a spaced **milestone ladder** (`25★`, `75★`, `150★`, `300★`, `500★`) arrive as a quiet, non-blocking toast that flies straight into the `🏆` / `⭐` header icons — zero fullscreen interruption.
- **Parent Co-Play Built In:** Every puzzle ships with a collapsible **Parent Co-Play Guide** (inside `⚙️`) explaining *what cognitive skill* it builds and 2–3 Socratic questions to ask instead of giving away the answer.
- **Calm, Touch-First UI:** Two-level responsive header, unified `⚙️` settings popover (Sound, Theme, Parent Guide, Solved Log), contextual `🗣️` Read Aloud button inside the prompt card, swipe-to-paint Mirrors, and a `5`-column mobile topic bar with zero scrolling.

---

## 5 Endless Procedural Modules

Every puzzle is **procedurally generated and deterministically verified on the fly** across 5 difficulty tiers (`★`–`★★★★★`), with a **Solved Log (`📜`)** to revisit past favorites.

| Module | Modes & Mechanics | What It Trains |
| --- | --- | --- |
| **🥢 Matchsticks** | Square, 45° diagonal, and 60° triangular grids · drag-and-drop with magnetic snap · remove & move modes · over-budget chip cue | Spatial restructuring, shared walls, and hidden composite shapes |
| **🦋 Mirrors** | Vertical, horizontal (water), 4-way kaleidoscope, and diagonal axes · smooth **swipe-to-paint / swipe-to-erase** (1 stroke = 1 Undo) | Mental flipping, reflection rules, and coordinate symmetry |
| **⚖️ Scales** | 6 mechanics: **Order** (ranking), **Weigh** (locked beam + history), **Liar** (find the broken scale), **Slots** (equivalent mixes), **Algebra** (DragonBox-style gift isolation), and **Balls** (heavy-ball hunt with `✓ Mark Safe`) | Transitive reasoning, mental substitution, contradiction hunting, and information theory |
| **🧩 Sudoku** | `4×4`, `6×6`, and `9×9` · emoji pictures, letters, or numbers · unique-solution grading · tap any cell (including givens) to highlight matching symbols · completed symbols dim with `✓` | Deductive elimination, row/column/box scanning, and pattern recognition |
| **🤖 Lightbot** | BFS-verified obstacle courses (`Build` & `Fix Bot`) · drag chips to reorder · `↻ Replace / ➕ Insert before / × Delete` edit bar · **`⏭ Step`** single-step debugger · red error highlighting | Sequential planning, mental simulation, and systematic debugging |

---

## Zero-Cost Architecture ($0/month)

```mermaid
flowchart LR
  subgraph Client["Browser / Phone / Tablet"]
    UI["home_app/\nVanilla JS · CSS · SVG\n230 static Kokoro MP3s"]
  end

  subgraph CF["Cloudflare Free Tier"]
    Worker["Cloudflare Workers\nsrc/worker.js + Static Assets"]
    D1[("Cloudflare D1\nSQLite (users, sessions,\nprogress, rate_limits)")]
    TS["Cloudflare Turnstile\nBot verification"]
  end

  subgraph GH["GitHub"]
    Repo["main branch"]
    CI["GitHub Actions CI\nCompile + unittest"]
    Builds["Workers Builds\nAuto-deploy on push"]
  end

  UI -- "Static HTML/JS/CSS/MP3" --> Worker
  UI -- "Optional /api/auth/* & /api/progress" --> Worker
  Worker --> D1
  Worker --> TS
  Repo --> CI
  Repo --> Builds --> Worker
```

- **Frontend:** Pure Vanilla JS, CSS, and interactive SVG — zero frameworks, zero build step, zero runtime dependencies, unified Pointer Events drag-and-drop.
- **HD Neural Voiceover ($0 API cost):** **230** puzzle prompts, achievement explanations, and milestone lines pre-rendered locally via **Kokoro-82M** (ONNX) + `ffmpeg` into **4.20 MB** of static MP3 files served directly from `home_app/audio/` (`owl` & `clumsy` voices, seamless browser `speechSynthesis` fallback).
- **Optional Accounts & Cloud Sync:** Guests play immediately with `localStorage`. Parents can optionally create a **username-only** account (no email required) backed by **Cloudflare D1** (SQLite), Web Crypto **PBKDF2** password hashing, `HttpOnly` `SameSite=Lax` sessions, per-IP/daily rate limiting, non-destructive guest+cloud progress merging, and **Cloudflare Turnstile** bot verification.
- **CI/CD:** **GitHub Actions** compiles Python sources and runs the full test suite (including audio manifest coverage and JS bracket balance) on every commit; **Cloudflare Workers Builds** auto-deploys `main` to production.

---

## Quick Start

### 1. Run locally (or share on home Wi-Fi)

Requires Python 3.10+. No `pip install` needed:

```bash
python3 play_home.py
```

When `avahi-publish` is available on Linux, the launcher automatically publishes `http://games.local:8080` on your local network (customize with `--mdns-name` or disable with `--no-mdns`).

#### Optional: Zero-port local HTTPS (`https://games.local`)

```bash
sudo python3 setup_https.py
```

Generates a local ECDSA Root CA + SAN certificate in `.tls/` (git-ignored), installs the CA into the Linux trust store and Firefox policy, and sets up a `systemd` service with `CAP_NET_BIND_SERVICE` for ports `80` and `443` (with automatic HTTP → HTTPS redirect). Uninstall anytime with `sudo python3 setup_https.py --uninstall`.

### 2. Rebuild HD static voiceover (optional)

Only needed if you edit puzzle prompt templates or achievement descriptions:

```bash
python3 setup_tts.py              # One-time isolated .tts_venv/ + Kokoro-82M model setup
.tts_venv/bin/python build_audio.py
```

This idempotently renders only changed/missing clips into `home_app/audio/`, removes stale MP3s, and regenerates `home_app/audio_manifest.js`.

### 3. Deploy to Cloudflare Workers

Configured via [wrangler.jsonc](wrangler.jsonc) and [migrations/0001_init.sql](migrations/0001_init.sql):

```bash
npx wrangler d1 migrations apply kids-logic-lab-db --remote
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler deploy
```

> Guest play works even without optional auth bindings — when `/api/config` reports `authEnabled: false` (or is unreachable locally), the `Sign in` button hides gracefully.

---

## Project Structure

```text
.
├── home_app/                 # Static frontend served by Workers Assets or play_home.py
│   ├── index.html            # App shell (zero ES module bundling)
│   ├── style.css             # Responsive dark/light theme & mobile-first layout
│   ├── engine.js             # Deterministic analyzers & Sudoku logic grader
│   ├── generators.js         # Procedural generators for all 5 puzzle modules
│   ├── rewards.js            # 14 rare mastery medals, milestones, calendar & fly-to-trophy toast
│   ├── auth.js               # Optional Turnstile + cloud sync client (window.LogicAuth)
│   ├── app.js                # UI, SVG renderers, pointer drag-and-drop & VoiceBox
│   ├── audio_manifest.js     # Maps <voice>|<prompt> → static MP3 clip
│   └── audio/                # 230 pre-rendered Kokoro-82M MP3s (~4.2 MB)
├── src/worker.js             # Cloudflare Worker API (/api/config, /api/auth/*, /api/progress)
├── migrations/0001_init.sql  # Cloudflare D1 SQLite schema
├── wrangler.jsonc            # Workers, Assets, D1 & observability configuration
├── build_audio.py            # Idempotent Kokoro-82M static audio builder
├── build_levels.py           # Mathematical puzzle verifier & bank builder
├── play_home.py              # Zero-dependency local LAN server with mDNS & optional TLS
├── setup_tts.py              # Isolated local Kokoro TTS installer
├── setup_https.py            # Optional zero-port local HTTPS setup
├── docs/screenshots/         # Curated desktop & mobile screenshots
└── tests/                    # Automated verification & regression suite
```

---

## Verification

Run syntax compilation and the full automated test suite:

```bash
python3 -m py_compile build_levels.py build_audio.py play_home.py tts_server.py setup_tts.py setup_https.py
python3 -m unittest discover -s tests -v
```

---

## License

Licensed under the [MIT License](LICENSE).
