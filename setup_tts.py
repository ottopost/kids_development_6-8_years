#!/usr/bin/env python3
"""One-command installer & self-tester for local dual-language neural TTS.

Installs isolated runtime into `.tts_venv/` and downloads models into `.tts_models/`:
- English: Kokoro-82M ONNX (`kokoro-v1.0.onnx` + `voices-v1.0.bin`)
- Russian: Kokoro-RU 82M ONNX (`zaakirio/kokoro-ru`, studio actors
  `sveta`, `masha`, `dima` + RUAccent + acute-aware espeak-data)
"""

from __future__ import annotations

import array
import os
import shutil
import subprocess
import sys
import urllib.request
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV_DIR = ROOT / ".tts_venv"
VENV_PY = VENV_DIR / "bin" / "python"
MODELS_DIR = ROOT / ".tts_models"

KOKORO_MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx"
KOKORO_VOICES_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin"

KOKORO_RU_REPO = "zaakirio/kokoro-ru"


def _download(url: str, dest: Path, min_bytes: int = 1024) -> None:
    if dest.is_file() and dest.stat().st_size >= min_bytes:
        print(f"  [skip] {dest.relative_to(ROOT)} ({dest.stat().st_size // 1024} KB)")
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    print(f"  [down] {url}\n      -> {dest.relative_to(ROOT)}", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "LogicReadingLab-Setup/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, open(tmp, "wb") as out:
        shutil.copyfileobj(resp, out, length=256 * 1024)
    size = tmp.stat().st_size
    if size < min_bytes:
        tmp.unlink(missing_ok=True)
        raise RuntimeError(f"Downloaded file too small ({size} bytes): {url}")
    os.replace(tmp, dest)
    print(f"  [ok]   {dest.relative_to(ROOT)} ({size // 1024} KB)", flush=True)


def _run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    print(f"  [run]  {' '.join(cmd)}", flush=True)
    return subprocess.run(cmd, check=check, text=True)


def ensure_venv() -> None:
    pip_bin = VENV_DIR / "bin" / "pip"
    if not VENV_PY.is_file() or not pip_bin.is_file():
        print("\n=== 1. Creating .tts_venv ===", flush=True)
        if VENV_DIR.exists():
            shutil.rmtree(VENV_DIR)
        res = _run([sys.executable, "-m", "venv", str(VENV_DIR)], check=False)
        if res.returncode != 0 or not pip_bin.is_file():
            print("  [info] ensurepip unavailable; creating venv without pip and bootstrapping pip...", flush=True)
            if VENV_DIR.exists():
                shutil.rmtree(VENV_DIR)
            _run([sys.executable, "-m", "venv", "--without-pip", str(VENV_DIR)])
            get_pip = VENV_DIR / "get-pip.py"
            _download("https://bootstrap.pypa.io/get-pip.py", get_pip, min_bytes=100_000)
            _run([str(VENV_PY), str(get_pip)])
            get_pip.unlink(missing_ok=True)
    else:
        print("\n=== 1. Reusing existing .tts_venv ===", flush=True)


def setup_kokoro_en() -> None:
    print("\n=== 2. Installing Kokoro-82M ONNX (English) ===", flush=True)
    _run([
        str(VENV_PY), "-m", "pip", "install",
        "kokoro-onnx", "onnxruntime", "soundfile", "numpy",
        "huggingface_hub", "ruaccent", "transformers",
    ])
    kdir = MODELS_DIR / "kokoro"
    _download(KOKORO_MODEL_URL, kdir / "kokoro-v1.0.onnx", min_bytes=50_000_000)
    _download(KOKORO_VOICES_URL, kdir / "voices-v1.0.bin", min_bytes=1_000_000)


def setup_kokoro_ru() -> None:
    print("\n=== 3. Downloading Kokoro-RU 82M ONNX (Russian studio voices) ===", flush=True)
    kru_dir = MODELS_DIR / "kokoro_ru"
    kru_dir.mkdir(parents=True, exist_ok=True)
    script = f"""
from huggingface_hub import snapshot_download
snapshot_download(
    repo_id={KOKORO_RU_REPO!r},
    local_dir={str(kru_dir)!r},
    allow_patterns=[
        "config.json",
        "kokoro-config.json",
        "ru_g2p.py",
        "onnx/model.onnx",
        "onnx/model_dima.onnx",
        "voices/sveta.bin",
        "voices/masha.bin",
        "voices/dima.bin",
        "espeak-data/**",
    ],
)
print("kokoro_ru_downloaded")
"""
    _run([str(VENV_PY), "-c", script])


def check_wav_metrics(wav_path: Path) -> tuple[float, float]:
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)
        dur = nframes / float(sr) if sr else 0.0
        samples = array.array("h")
        samples.frombytes(raw)
        peak = max((abs(v) for v in samples), default=0) / 32768.0
        return dur, peak


def run_self_test() -> None:
    print("\n=== 4. Running dual-language neural TTS self-test ===", flush=True)
    import tts_server

    svc = tts_server.create_tts_service(ROOT)
    try:
        status = svc.get_status()
        print("Status:", status, flush=True)
        if status["engines"]["en"] != "kokoro" or status["engines"]["ru"] != "kokoro_ru":
            raise RuntimeError(f"Expected EN=kokoro and RU=kokoro_ru, got: {status['engines']}")

        cases = [
            ("en", "owl", "Hello! Move one stick to build a clean square."),
            ("en", "clumsy", "Oops! I think a frog flies in the sky!"),
            ("ru", "owl", "Привет! Положи красное яблоко на стол."),
            ("ru", "clear", "Звук ж — жук. Собери слово по складам."),
            ("ru", "clumsy", "Ой! На ветке ночью спит суп!"),
            ("ru", "owl", "з+амок"),
            ("ru", "owl", "зам+ок"),
        ]
        paths: dict[str, Path] = {}
        for lang, voice, text in cases:
            p = svc.synthesize_to_file(text=text, lang=lang, voice=voice)
            dur, peak = check_wav_metrics(p)
            print(f"  [{lang}/{voice}] {text!r} -> dur={dur:.2f}s peak={peak:.3f} size={p.stat().st_size}B", flush=True)
            if dur <= 0.25 or peak <= 0.02:
                raise RuntimeError(f"Invalid audio for {lang}/{voice}: dur={dur:.2f}s peak={peak:.3f}")
            paths[text] = p

        if paths["з+амок"].read_bytes() == paths["зам+ок"].read_bytes():
            raise RuntimeError("Stress homographs produced identical audio!")
    finally:
        svc.close()
    print("\nAll dual-language neural TTS self-tests passed!", flush=True)


def main() -> None:
    ensure_venv()
    setup_kokoro_en()
    setup_kokoro_ru()
    run_self_test()


if __name__ == "__main__":
    main()
