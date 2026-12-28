# Logic Lab (Ages 6–8)

A minimal, calm, **100% offline** interactive logic playground for children ages 6–8.  
Built with pure Python stdlib + Vanilla HTML/CSS/JS — **zero external dependencies, zero ads, zero accounts, zero LLM costs**.

## Highlights

- **250 mathematically verified puzzles** across 5 modules and 5 difficulty tiers (10 levels per tier)
- **Tactile drag-and-drop** via unified Pointer Events (works smoothly on both laptop mouse and iPad/phone touch screens)
- **Dark & Light themes** with instant toggle and zero flash on load (defaults to warm dark mode)
- **Playful procedural audio & animations** (Web Audio API sound effects, confetti, springy transitions, respects `prefers-reduced-motion`)
- **Anti-guessing design** — especially in Scales, where locked beams, unique orders, lying scales, exact-slot constraints, DragonBox-style algebra, and ball-weighing logs replace mindless `+1` clicking
- **Parent co-play guide** (`👨‍👧`) with guiding questions for each level (no spoiler hints!)
- **Home Wi-Fi ready** — one command starts a local server for your laptop and tablet

## Modules

| Module | Levels | What It Trains |
| --- | :---: | --- |
| **🥢 Matchsticks** | 50 | Spatial restructuring across classic square, 45° diagonal, and 60° equilateral triangular grids (remove & move modes with live slot snapping) |
| **🦋 Mirrors** | 50 | Reflection & symmetry across vertical, horizontal, dual-axis kaleidoscope, and diagonal mirrors |
| **⚖️ Scales** | 50 | Transitive ordering (`order`), predict-before-weigh locked beams with 1/2/3 weight packs (`locked_weigh`), contradiction hunting (`broken_scale`), constrained composition (`exact_slots`), DragonBox-style variable isolation (`transform`), and information-theory ball weighing (`find_heavy`) |
| **🧩 Sudoku** | 50 | Unique-solution deduction across `4×4`, `6×6`, and `9×9` grids with picture themes, letters (`A–I`), and numbers (`1–9`) |
| **🤖 Lightbot** | 50 | Sequential planning & debugging with BFS-verified obstacle courses |

## Quick Start

Requires Python 3.10+. No `pip install` needed.

```bash
python3 play_home.py
```

- On your laptop: open `http://localhost:8080`
- On an iPad / phone on the same Wi-Fi: open the `http://192.168.x.x:8080` URL printed in the terminal
- If another device can't connect on Ubuntu, allow the port in UFW:
  ```bash
  sudo ufw allow 8080/tcp
  ```

## Development & Verification

Regenerate and mathematically verify all 250 puzzles in `home_app/levels_data.js`:

```bash
python3 build_levels.py
```

Run syntax checks and the automated test suite:

```bash
python3 -m py_compile build_levels.py play_home.py
python3 -m unittest discover -s tests -v
```

To build a single self-contained HTML file manually:

```bash
python3 play_home.py --build-single
```

## Project Structure

```text
.
├── build_levels.py          # Deterministic generator & verifier for all 250 levels
├── play_home.py             # Zero-dependency LAN HTTP server (with no-cache headers)
├── home_app/
│   ├── index.html           # Entry point (dark-theme boot guard, cache-busted assets)
│   ├── style.css            # Light & Dark Montessori themes, drag-and-drop & animations
│   ├── engine.js            # Pure JS puzzle analyzers (no ES modules)
│   ├── app.js               # UI controller, Pointer-Events drag engine, Web Audio SFX
│   └── levels_data.js       # Auto-generated bank of 250 verified levels
├── tests/
│   ├── test_home_app.py     # Offline/English/JS-balance/250-level/HTTP tests
│   └── test_evolvement_board.py
├── docs/                    # Design notes and MVP rationale
└── .agents/plugins/         # Optional zero-dependency Antigravity MCP prototype
```

## License

Licensed under the [MIT License](LICENSE).
