# Logic & Reading Lab (Ages 6–8)

A minimal, calm, **100% offline** interactive logic & bilingual reading playground for children ages 6–8.  
Built with pure Python stdlib + Vanilla HTML/CSS/JS — **zero ads, zero accounts, zero cloud LLM costs**.

## Highlights

- **Endless procedural logic puzzles** generated & mathematically verified on the fly across **all 5 logic modules** (`Matchsticks`, `Mirrors`, `Scales`, `Sudoku`, `Lightbot`) — play as many fresh puzzles as you want at any difficulty tier (`★`–`★★★★★`)
- **Research-backed Session Star Goal** (`⭐ X / 15` in the top corner) with whole-star diminishing returns per `(module, tier)` segment (floor `+1⭐`) to gently encourage topic variety and comfortable challenge — plus a persistent **Solved Log (`📜`)** to revisit any solved puzzle
- **Structured bilingual reading tracks** (`50` verified levels each for `Reading EN` & `Reading RU`)
- **Local Dual-Language Neural TTS** (optional 1-command install via `setup_tts.py`):
  - **English:** Kokoro-82M ONNX (`owl`, `clumsy`, `clear` voices)
  - **Russian:** Kokoro-RU 82M ONNX (`zaakirio/kokoro-ru`: studio actors `sveta`, `masha`, `dima` with RUAccent + akanye + explicit `+` stress), with automatic Silero v4 / Piper fallback
  - Seamless fallback to browser `speechSynthesis` when neural models are not installed
- **Handcrafted SVG Storybook Illustrations** (`home_app/illustrations.js`) — 80+ crisp vector drawings + 6 layered interactive story scenes
- **Two Scientifically Distinct Reading Systems**:
  - **Reading EN (`reading_en`)**: Systematic Synthetic Phonics (UFLI / Letters & Sounds) — Sound Buttons + Blending Slider, Magic E Machine, Vowel Teams & Bossy R, Heart Words, Clumsy Bot Fixes, Decodable Micro-Stories
  - **Reading RU (`reading_ru`)**: Transparent-Orthography Elkonin + Zaitsev — Letter/Sound Hunt, Syllable Train (Складовой паровозик), Decode-to-Picture Matching, Minimal-Pair Word Chains, Lexical Stress Homographs (`за́мок/замо́к`), Read-and-Do Scenes
- **Word Discovery Vault (`📚`)**: Intrinsic sticker-book collection unlocked level-by-level with neural pronunciation playback
- **Tactile drag-and-drop** via unified Pointer Events (smooth on both laptop mouse and iPad/phone touch screens)
- **Dark & Light themes** with instant toggle and zero flash on load (defaults to warm dark mode)

## Modules

| Module | Levels | What It Trains |
| --- | :---: | --- |
| **🥢 Matchsticks** | 50 | Spatial restructuring across classic square, 45° diagonal, and 60° equilateral triangular grids |
| **🦋 Mirrors** | 50 | Reflection & symmetry across vertical, horizontal, dual-axis kaleidoscope, and diagonal mirrors |
| **⚖️ Scales** | 50 | Transitive ordering, locked beams, contradiction hunting, exact slots, DragonBox algebra, and ball weighing |
| **🧩 Sudoku** | 50 | Unique-solution deduction across `4×4`, `6×6`, and `9×9` grids |
| **🤖 Lightbot** | 50 | Sequential planning & debugging with BFS-verified obstacle courses |
| **🔤 Reading EN** | 50 | Synthetic Phonics: CVC/digraph blending slider, Magic E, vowel teams, Bossy R, Heart Words, and Act-It-Out stories |
| **📖 Reading RU** | 50 | Elkonin/Zaitsev reading: tricky Cyrillic letters, syllable trains, minimal pairs, stress homographs, and Reading-to-Do scenes |

## Quick Start

Requires Python 3.10+. Core app needs no `pip install`:

```bash
python3 play_home.py
```

### Enable HD Local Neural Voices (EN + RU)

```bash
python3 setup_tts.py
```

This creates an isolated `.tts_venv/` and downloads local models into `.tts_models/` (all git-ignored), then verifies English and Russian audio synthesis. Restart `python3 play_home.py` afterwards and a green dot will appear on the `🗣️` speaker button.

## Development & Verification

Regenerate and verify all 350 levels in `home_app/levels_data.js`:

```bash
python3 build_levels.py
```

Run syntax checks and the automated test suite:

```bash
python3 -m py_compile build_levels.py build_reading_levels.py play_home.py tts_server.py setup_tts.py
python3 -m unittest discover -s tests -v
```

## License

Licensed under the [MIT License](LICENSE).
