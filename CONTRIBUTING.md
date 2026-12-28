# Contributing

Thanks for helping make **Logic Lab** better!

## Core Principles

All changes inside `home_app/` must stay:
1. **100% offline** — zero external URLs, CDNs, fonts, or packages (SVG namespace `http://www.w3.org/2000/svg` is the sole allowed URI).
2. **Pure global Vanilla JS** — no ES module syntax so everything works anywhere with zero build step.
3. **100% English UI** — no non-English UI strings inside `home_app/`.
4. **No spoiler hints** — keep `parent_why` / `parent_questions` / `parent_tip` for co-play guidance, but do not re-introduce hint buttons or answer hints.
5. **Theme-aware** — use CSS custom properties (`var(--...)`) defined for both `:root` (light) and `:root[data-theme="dark"]` (dark).

## Modifying Puzzles

1. Edit `build_levels.py`. Keep every loop strictly bounded and deterministic (`random.Random(42)`).
2. Regenerate and mathematically verify `home_app/levels_data.js`:
   ```bash
   python3 build_levels.py
   ```
3. Update `tests/` if you add new puzzle mechanics.

## Before Opening a Pull Request

```bash
python3 -m py_compile build_levels.py play_home.py
python3 -m unittest discover -s tests -v
```
