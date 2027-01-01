#!/usr/bin/env python3
"""Pre-render static HD English neural voiceover MP3 files for Logic Lab.

Uses the local Kokoro-82M ONNX service (`tts_server.py` + `.tts_venv/` +
`.tts_models/kokoro/`) and `ffmpeg` to synthesize compact mono MP3 clips into
`home_app/audio/` and write `home_app/audio_manifest.js`.

Idempotent: already-rendered MP3 files are skipped unless `--force` is passed.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
APP_DIR = ROOT / "home_app"
LEVELS_JS = APP_DIR / "levels_data.js"
REWARDS_JS = APP_DIR / "rewards.js"
EXAMPLES_JS = APP_DIR / "examples.js"
AUDIO_DIR = APP_DIR / "audio"
MANIFEST_JS = APP_DIR / "audio_manifest.js"

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import tts_server  # noqa: E402


def normalize_text(text: str) -> str:
    """Normalize text identically to VoiceBox.normalizeSpeechText on the client."""
    return tts_server.strip_emojis(text or "")


def clip_id(voice: str, text: str) -> str:
    return hashlib.sha256(f"{voice}|{text}".encode("utf-8")).hexdigest()[:12]


def _plural(n: int, singular: str, plural: str | None = None) -> str:
    return singular if n == 1 else (plural or singular + "s")


def collect_level_phrases() -> set[tuple[str, str]]:
    """Collect all unique (voice, clean_text) prompts from the 250 static levels."""
    raw = LEVELS_JS.read_text(encoding="utf-8")
    m = re.search(r"window\.HOME_LEVELS\s*=\s*(\{.*\})\s*;", raw, re.DOTALL)
    if m is None:
        raise RuntimeError(f"Could not parse window.HOME_LEVELS in {LEVELS_JS}")
    data: dict[str, list[dict[str, Any]]] = json.loads(m.group(1))
    phrases: set[tuple[str, str]] = set()
    for mod, levels in data.items():
        if mod.startswith("reading"):
            continue
        for lvl in levels:
            txt = normalize_text(str(lvl.get("prompt_text", "")))
            if not txt:
                continue
            voice = "clumsy" if lvl.get("bot_role") == "clumsy" else "owl"
            phrases.add((voice, txt))
    return phrases


def collect_generator_phrases() -> set[tuple[str, str]]:
    """Collect dynamic prompt_text variants producible by generators.js and engine.js."""
    phrases: set[tuple[str, str]] = set()

    # Symmetry
    for mode in ("vertical mirror", "water mirror", "double-mirror kaleidoscope", "diagonal mirror"):
        phrases.add(("owl", f"Build the exact reflection across the {mode}!"))
        for bugs in range(1, 5):
            phrases.add((
                "clumsy",
                f"Clumsy Bot tried the {mode} and made {bugs} {_plural(bugs, 'mistake')}! Spot and fix them all.",
            ))

    # Scales
    phrases.add(("owl", "Look at the tilted scales! Line the shapes up from lightest to heaviest."))
    phrases.add(("owl", "The beam is locked! Count in your head, place circles, then press Weigh!"))
    phrases.add(("owl", "Read the clues from top to bottom! Place your circles, then press Weigh!"))
    phrases.add(("owl", "Two scales below tell the truth, and ONE is broken! Tap the lying scale."))
    for slots in range(2, 5):
        phrases.add(("owl", f"Fill all {slots} slots with a DIFFERENT mix that weighs the same as the left pan!"))
    phrases.add(("owl", "Leave the Gift Box all alone with only circles on the right! Drag to Swap or Cancel."))
    for balls, max_w in (
        (3, 1), (4, 2), (5, 2), (6, 2), (7, 2),
        (8, 2), (9, 2), (10, 3), (11, 3), (12, 3),
    ):
        phrases.add(("owl", f"One of the {balls} balls is heavier! Find it in at most {max_w} {_plural(max_w, 'weighing')}."))

    # Sudoku
    for box_r, box_c in ((2, 2), (2, 3), (3, 3)):
        for kind_word in ("picture", "letter", "number"):
            phrases.add((
                "owl",
                f"Fill every empty spot so each row, column, and {box_r}×{box_c} box has one of each {kind_word}!",
            ))

    # Lightbot
    phrases.add(("clumsy", "Clumsy Bot wrote a buggy program! Find the mistake and light every star."))
    phrases.add(("clumsy", "Clumsy Bot stopped one step early! Add the missing step."))
    phrases.add(("owl", "Guide the robot straight ahead and light up the star!"))
    for stars in range(1, 5):
        phrases.add(("owl", f"Guide the robot around the rocks and light up all {stars} {_plural(stars, 'star')}!"))

    # Matchsticks — square remove
    for rem_k in range(1, 7):
        s_word = _plural(rem_k, "stick")
        for sq in range(1, 8):
            sq_word = _plural(sq, "square")
            phrases.add((
                "owl",
                f"Remove {rem_k} {s_word} so you keep exactly {sq} {sq_word} and 0 loose sticks!",
            ))
            phrases.add((
                "owl",
                f"Remove {rem_k} {s_word} to leave exactly {sq} equal-size squares and 0 loose sticks!",
            ))
            phrases.add((
                "owl",
                f"Remove {rem_k} {s_word} to leave exactly {sq} {sq_word}, including a big one, with 0 loose sticks!",
            ))
    # Matchsticks — tri remove (large cuts)
    for rem_k in range(2, 7):
        s_word = _plural(rem_k, "stick")
        for tr in range(1, 9):
            tr_word = _plural(tr, "triangle")
            phrases.add((
                "owl",
                f"Remove {rem_k} {s_word} so you keep exactly {tr} {tr_word} and 0 loose sticks!",
            ))
            phrases.add((
                "owl",
                f"Remove {rem_k} {s_word} to leave exactly {tr} {tr_word}, including a big one, with 0 loose sticks!",
            ))
    # Matchsticks — square & tri clean-to-clean restructuring
    for move_k in (1, 2, 3):
        s_word = _plural(move_k, "stick")
        for sq in range(1, 8):
            sq_word = _plural(sq, "square")
            phrases.add((
                "owl",
                f"Move {move_k} {s_word} to turn this into exactly {sq} {sq_word} with 0 loose sticks!",
            ))
        for tr in range(1, 9):
            tr_word = _plural(tr, "triangle")
            phrases.add((
                "owl",
                f"Move {move_k} {s_word} to turn this into exactly {tr} {tr_word} with 0 loose sticks!",
            ))
    # Matchsticks — Olympiad brainteasers
    phrases.add(("owl", "Move 2 sticks so the exact same cup shape stays, and the star is outside!"))
    phrases.add(("owl", "Move 2 sticks so 2 clean triangles stay, and the star is outside!"))
    phrases.add(("owl", "Move 2 sticks to flip this shape upside down!"))
    phrases.add(("owl", "Move 3 sticks to flip this shape upside down!"))
    # Matchsticks — 7-segment arithmetic
    phrases.add(("owl", "Move 1 stick to make the math equation true!"))
    phrases.add(("owl", "Move 2 sticks to make the math equation true!"))
    phrases.add(("owl", "Remove 1 stick to make the math equation true!"))
    # Matchsticks — square move
    for move_k in range(1, 4):
        for sq in range(1, 7):
            phrases.add((
                "owl",
                f"Move {move_k} {_plural(move_k, 'stick')} to build exactly {sq} {_plural(sq, 'square')} with 0 loose sticks!",
            ))
    # Matchsticks — diagonal move
    for move_k in (1, 2):
        s_word = _plural(move_k, "stick")
        for sq in range(1, 3):
            phrases.add((
                "owl",
                f"Sticks can slant! Move {move_k} {s_word} to build {sq} {_plural(sq, 'square')} with 0 loose sticks!",
            ))
        for tr in range(1, 5):
            phrases.add((
                "owl",
                f"Sticks can slant! Move {move_k} {s_word} to build {tr} {_plural(tr, 'triangle')} with 0 loose sticks!",
            ))
        for sq in range(1, 3):
            for tr in range(1, 5):
                phrases.add((
                    "owl",
                    f"Sticks can slant! Move {move_k} {s_word} to build {sq} {_plural(sq, 'square')} and {tr} {_plural(tr, 'triangle')} with 0 loose sticks!",
                ))
    # Matchsticks — triangular move
    for move_k in (1, 2):
        s_word = _plural(move_k, "stick")
        for tr in range(1, 9):
            phrases.add((
                "owl",
                f"Move {move_k} slanted {s_word} to build exactly {tr} {_plural(tr, 'triangle')} with 0 loose sticks!",
            ))
    # Matchsticks — fallback
    phrases.add(("owl", "Move 1 stick so you have 1 clean square and 0 loose sticks!"))

    # Spatial — Tangrams (polyomino)
    for n in range(2, 6):
        phrases.add(("owl", f"Drag or tap the {n} blocks — and rotate them — to fill the glowing cutout with zero gaps!"))
    phrases.add(("clumsy", "Clumsy Bot jammed the blocks in sideways! Turn and slide them to fill the cutout cleanly."))

    # Spatial — Clock-Face Rotation (CW & CCW, no degrees)
    for dir_word in ("clockwise", "counter-clockwise"):
        for hour in (3, 6, 9):
            phrases.add(("owl", f"Turn the blue shape {dir_word} from 12 to {hour}! Which one matches without flipping it?"))
            phrases.add(("clumsy", f"Clumsy Bot flipped the shape instead of turning it {dir_word} from 12 to {hour}! Find the true match."))

    # Spatial — 3D Cubes & Shadow Maps
    phrases.add(("owl", "Count all the blocks in the tower — remember the hidden support blocks underneath!"))
    phrases.add(("clumsy", "Clumsy Bot forgot the hidden support blocks underneath! How many blocks are really in this tower?"))
    phrases.add(("owl", "Imagine looking straight down from the helicopter! Paint every square that has at least one block."))
    for vlabel in ("FRONT", "SIDE"):
        phrases.add(("owl", f"Look straight along the big {vlabel} arrow! Match the green and orange dots to paint the flat shadow."))

    # Spatial — Cube Nets
    phrases.add(("owl", "Only one of these six-square cutouts folds cleanly into a closed cube! Tap it."))
    phrases.add(("clumsy", "Clumsy Bot claims all of these fold into a cube, but one overlaps and leaves a hole! Tap the broken one."))
    phrases.add(("owl", "Fold this paper pattern into a cube in your mind! Tap the square opposite the star."))

    return {(v, normalize_text(t)) for v, t in phrases if normalize_text(t)}


def collect_example_phrases() -> set[tuple[str, str]]:
    """Collect all English Worked Example narration lines directly from home_app/examples.js."""
    src = EXAMPLES_JS.read_text(encoding="utf-8")
    lines = re.findall(r'speak:\s*"([^"]+)"', src)
    if len(lines) < 72:
        raise RuntimeError(f"Expected >= 72 example narration lines in {EXAMPLES_JS}, found {len(lines)}")
    return {("owl", normalize_text(line)) for line in lines if normalize_text(line)}


def collect_reward_phrases() -> set[tuple[str, str]]:
    """Collect English achievement voice lines, locked hints, and fixed milestone lines."""
    src = REWARDS_JS.read_text(encoding="utf-8")
    phrases: set[tuple[str, str]] = set()

    # Extract each achievement's title, desc, and speak_en
    blocks = re.findall(r'\{\s*id:\s*"([^"]+)",(.*?)\n\s*progress:', src, re.DOTALL)
    if len(blocks) < 14:
        raise RuntimeError(f"Expected >= 14 achievement blocks in {REWARDS_JS}, found {len(blocks)}")

    for _aid, body in blocks:
        m_title = re.search(r'title:\s*"([^"]+)"', body)
        m_desc = re.search(r'desc:\s*"([^"]+)"', body)
        m_speak = re.search(r'speak_en:\s*"([^"]+)"', body)
        if m_speak:
            phrases.add(("owl", normalize_text(m_speak.group(1))))
        if m_title and m_desc:
            phrases.add(("owl", normalize_text(f"{m_title.group(1)}. {m_desc.group(1)}")))

    # Extract fixed milestone ladder entries
    m_ladder = re.search(r"const\s+MILESTONE_LADDER\s*=\s*\[(.*?)\];", src, re.DOTALL)
    if not m_ladder:
        raise RuntimeError(f"Could not find MILESTONE_LADDER in {REWARDS_JS}")
    milestones = re.findall(r"target:\s*(\d+)\s*,\s*bonus:\s*(\d+)", m_ladder.group(1))
    for target, bonus in milestones:
        txt = f"Milestone reached! {target} stars! You earned a bonus of {bonus} extra stars!"
        phrases.add(("owl", normalize_text(txt)))

    return phrases


def collect_all_phrases() -> list[tuple[str, str]]:
    all_set = (
        collect_level_phrases()
        | collect_generator_phrases()
        | collect_reward_phrases()
        | collect_example_phrases()
    )
    return sorted(all_set, key=lambda item: (item[0], item[1]))


def encode_mp3(ffmpeg_bin: str, wav_path: Path, mp3_path: Path) -> None:
    tmp_path = mp3_path.with_suffix(".tmp.mp3")
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-ac",
            "1",
            "-ar",
            "24000",
            "-b:a",
            "32k",
            str(tmp_path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or not tmp_path.is_file() or tmp_path.stat().st_size == 0:
        if tmp_path.exists():
            tmp_path.unlink()
        raise RuntimeError(f"ffmpeg failed for {mp3_path.name}: {proc.stderr.strip()}")
    tmp_path.replace(mp3_path)


def write_manifest(manifest: dict[str, str]) -> None:
    ordered = {k: manifest[k] for k in sorted(manifest.keys())}
    header = (
        "/* Auto-generated by build_audio.py — static Kokoro-82M voiceover manifest.\n"
        " * Maps `<voice>|<normalized_text>` to `audio/<hash>.mp3`.\n"
        " */\n"
    )
    body = "window.AUDIO_MANIFEST = " + json.dumps(ordered, ensure_ascii=False, indent=2) + ";\n"
    MANIFEST_JS.write_text(header + body, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Pre-render static Kokoro-82M English voiceover MP3s")
    parser.add_argument("--force", action="store_true", help="Re-render existing MP3 files")
    parser.add_argument("--dry-run", action="store_true", help="List phrase count without synthesizing")
    args = parser.parse_args()

    phrases = collect_all_phrases()
    print(f"Collected {len(phrases)} unique (voice, text) English clips.")
    if args.dry_run:
        return

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise SystemExit("ffmpeg not found in PATH.")

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    manifest: dict[str, str] = {}
    needed: list[tuple[str, str, str, Path]] = []
    for voice, text in phrases:
        cid = clip_id(voice, text)
        rel = f"audio/{cid}.mp3"
        mp3_path = AUDIO_DIR / f"{cid}.mp3"
        manifest[f"{voice}|{text}"] = rel
        if args.force or not mp3_path.is_file() or mp3_path.stat().st_size == 0:
            needed.append((voice, text, cid, mp3_path))

    print(f"Already cached: {len(phrases) - len(needed)}, to render: {len(needed)}")

    if needed:
        tts_service = tts_server.create_tts_service(ROOT)
        try:
            st = tts_service.get_status()
            if not st.get("engines", {}).get("en"):
                raise SystemExit(
                    "Local English Kokoro TTS is not available. Run python3 setup_tts.py first."
                )
            for idx, (voice, text, cid, mp3_path) in enumerate(needed, start=1):
                wav_path = tts_service.synthesize_to_file(text=text, lang="en", voice=voice)
                encode_mp3(ffmpeg_bin, wav_path, mp3_path)
                if idx == 1 or idx % 20 == 0 or idx == len(needed):
                    print(f"  [{idx}/{len(needed)}] rendered {mp3_path.name} ({voice}, {mp3_path.stat().st_size} bytes)", flush=True)
        finally:
            tts_service.close()

    # Remove stale orphaned MP3 files not in the manifest
    keep_names = {Path(v).name for v in manifest.values()}
    removed = 0
    for mp3 in AUDIO_DIR.glob("*.mp3"):
        if mp3.name not in keep_names:
            mp3.unlink()
            removed += 1

    write_manifest(manifest)

    total_bytes = sum(p.stat().st_size for p in AUDIO_DIR.glob("*.mp3"))
    print(
        f"Wrote {MANIFEST_JS} ({len(manifest)} entries). "
        f"Audio dir: {len(keep_names)} MP3 files, {total_bytes / (1024 * 1024):.2f} MB total."
        + (f" Removed {removed} stale files." if removed else "")
    )


if __name__ == "__main__":
    main()
