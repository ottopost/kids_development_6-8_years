#!/usr/bin/env python3
"""Local dual-language neural TTS service for Logic & Reading Lab.

Pure Python stdlib at import time so CI and `play_home.py` keep zero required
dependencies. When `.tts_venv/` and `.tts_models/` are installed via
`python3 setup_tts.py`, synthesis runs inside a managed worker subprocess
using:
- English: Kokoro-82M ONNX (`af_heart`, `am_puck`, `af_bella`)
- Russian: Kokoro-RU 82M ONNX (`zaakirio/kokoro-ru`, studio actors
  `sveta`, `masha`, `dima` with RUAccent + akanye + explicit `+` stress),
  falling back automatically to Silero v4 or Piper if Kokoro-RU isn't present.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import wave
from pathlib import Path
from typing import Any

SUPPORTED_LANGS = ("en", "ru")
SUPPORTED_VOICES = ("owl", "clumsy", "clear")
MAX_TEXT_LEN = 500
MIN_SPEED = 0.65
MAX_SPEED = 1.35

DEFAULT_ROOT = Path(__file__).resolve().parent

VOICE_MAP: dict[str, dict[str, dict[str, Any]]] = {
    "en": {
        "owl": {"kokoro": "af_heart", "speed": 0.82, "label": "Owl (Warm)"},
        "clumsy": {"kokoro": "am_puck", "speed": 0.85, "label": "Clumsy Bot (Playful)"},
        "clear": {"kokoro": "af_bella", "speed": 0.76, "label": "Clear Reader (Slow)"},
    },
    "ru": {
        "owl": {
            "kokoro_ru": "sveta",
            "silero": "xenia",
            "piper": "ru_RU-irina-medium.onnx",
            "speed": 0.85,
            "label": "Сова (Света, студийный)",
        },
        "clumsy": {
            "kokoro_ru": "dima",
            "silero": "aidar",
            "piper": "ru_RU-dmitri-medium.onnx",
            "speed": 0.90,
            "label": "Неуклюжий бот (Дима, студийный)",
        },
        "clear": {
            "kokoro_ru": "masha",
            "silero": "baya",
            "piper": "ru_RU-irina-medium.onnx",
            "speed": 0.80,
            "label": "Диктор (Маша, чётко)",
        },
    },
}

_CYRILLIC_VOWELS = "аеёиоуыэюяАЕЁИОУЫЭЮЯ"

# Strip emoji, pictographs, variation selectors, ZWJ, and regional indicators.
_EMOJI_RE = re.compile(
    "["
    "\U0001F1E0-\U0001F1FF"
    "\U0001F300-\U0001F5FF"
    "\U0001F600-\U0001F64F"
    "\U0001F680-\U0001F6FF"
    "\U0001F700-\U0001F77F"
    "\U0001F780-\U0001F7FF"
    "\U0001F800-\U0001F8FF"
    "\U0001F900-\U0001F9FF"
    "\U0001FA00-\U0001FA6F"
    "\U0001FA70-\U0001FAFF"
    "\U00002600-\U000027BF"
    "\U00002300-\U000023FF"
    "\U00002B00-\U00002BFF"
    "\U0000FE0E\U0000FE0F"
    "\U0000200D"
    "\U000020E3"
    "]+",
    flags=re.UNICODE,
)

_ACUTE_VOWEL_RE = re.compile(f"([{_CYRILLIC_VOWELS}])\u0301")
_PLUS_VOWEL_RE = re.compile(f"\\+([{_CYRILLIC_VOWELS}])")
_SPACE_RE = re.compile(r"\s+")


def strip_emojis(text: str) -> str:
    """Remove emoji/pictograph glyphs and collapse whitespace."""
    cleaned = _EMOJI_RE.sub(" ", text or "")
    cleaned = cleaned.replace("\u2019", "'").replace("\u2018", "'")
    cleaned = cleaned.replace("\u201c", '"').replace("\u201d", '"')
    cleaned = cleaned.replace("…", "...")
    return _SPACE_RE.sub(" ", cleaned).strip()


def normalize_ru_stress(text: str, mode: str = "silero") -> str:
    """Convert combining acute stress marks for Silero/Kokoro-RU (`+`) or strip for Piper."""
    if mode in ("silero", "kokoro_ru"):
        out = _ACUTE_VOWEL_RE.sub(r"+\1", text)
        return out.replace("\u0301", "")
    out = _ACUTE_VOWEL_RE.sub(r"\1", text)
    out = out.replace("\u0301", "")
    out = _PLUS_VOWEL_RE.sub(r"\1", out)
    return out


def validate_request(
    text: str,
    lang: str = "en",
    voice: str = "owl",
    speed: float | None = None,
) -> tuple[str, str, str, float]:
    """Validate and normalize synthesis request parameters."""
    lang_norm = (lang or "en").strip().lower()
    if lang_norm not in SUPPORTED_LANGS:
        raise ValueError(f"Unsupported lang: {lang!r}")

    voice_norm = (voice or "owl").strip().lower()
    if voice_norm not in SUPPORTED_VOICES:
        voice_norm = "owl"

    cleaned = strip_emojis(text)
    if not cleaned:
        raise ValueError("Text is empty after removing emojis.")
    if len(cleaned) > MAX_TEXT_LEN:
        raise ValueError(f"Text exceeds maximum length of {MAX_TEXT_LEN} characters.")

    default_speed = float(VOICE_MAP[lang_norm][voice_norm]["speed"])
    if speed is None:
        spd = default_speed
    else:
        spd = max(MIN_SPEED, min(MAX_SPEED, float(speed)))
    return cleaned, lang_norm, voice_norm, round(spd, 2)


def compute_cache_key(
    engine_tag: str,
    lang: str,
    voice: str,
    speed: float,
    text: str,
) -> str:
    """Return deterministic SHA-256 hex digest for a synthesized audio clip."""
    payload = json.dumps(
        {
            "engine": engine_tag,
            "lang": lang,
            "voice": voice,
            "speed": round(float(speed), 2),
            "text": text,
        },
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _models_dir(root: Path) -> Path:
    return root / ".tts_models"


def _cache_dir(root: Path) -> Path:
    return root / ".tts_cache"


def _venv_python(root: Path) -> Path:
    return root / ".tts_venv" / "bin" / "python"


def _detect_model_files(root: Path) -> dict[str, Any]:
    """Inspect `.tts_models/` purely on disk without importing heavy libraries."""
    mdir = _models_dir(root)
    kokoro_model = mdir / "kokoro" / "kokoro-v1.0.onnx"
    kokoro_voices = mdir / "kokoro" / "voices-v1.0.bin"
    has_kokoro = kokoro_model.is_file() and kokoro_voices.is_file()

    kru_dir = mdir / "kokoro_ru"
    kru_base = kru_dir / "onnx" / "model.onnx"
    kru_dima = kru_dir / "onnx" / "model_dima.onnx"
    kru_cfg = kru_dir / "config.json"
    kru_g2p = kru_dir / "ru_g2p.py"
    kru_espeak = kru_dir / "espeak-data" / "ru_dict"
    kru_sveta = kru_dir / "voices" / "sveta.bin"
    kru_masha = kru_dir / "voices" / "masha.bin"
    kru_dima_v = kru_dir / "voices" / "dima.bin"
    has_kokoro_ru = (
        kru_base.is_file()
        and kru_cfg.is_file()
        and kru_g2p.is_file()
        and kru_espeak.is_file()
        and kru_sveta.is_file()
        and kru_masha.is_file()
    )

    silero_pt = mdir / "silero" / "v4_ru.pt"
    has_silero = silero_pt.is_file()

    piper_bin = mdir / "piper" / "piper" / "piper"
    piper_irina = mdir / "piper" / "ru_RU-irina-medium.onnx"
    piper_dmitri = mdir / "piper" / "ru_RU-dmitri-medium.onnx"
    has_piper_bin = piper_bin.is_file() and os.access(piper_bin, os.X_OK)
    has_piper_ru = piper_irina.is_file() and has_piper_bin

    en_engine = "kokoro" if has_kokoro else None
    if has_kokoro_ru:
        ru_engine: str | None = "kokoro_ru"
    elif has_silero:
        ru_engine = "silero"
    elif has_piper_ru:
        ru_engine = "piper"
    else:
        ru_engine = None

    return {
        "kokoro_model": kokoro_model,
        "kokoro_voices": kokoro_voices,
        "has_kokoro": has_kokoro,
        "kru_dir": kru_dir,
        "kru_base": kru_base,
        "kru_dima": kru_dima,
        "kru_cfg": kru_cfg,
        "kru_g2p": kru_g2p,
        "kru_espeak_dir": kru_dir / "espeak-data",
        "kru_voices": {
            "sveta": kru_sveta,
            "masha": kru_masha,
            "dima": kru_dima_v,
        },
        "has_kokoro_ru": has_kokoro_ru,
        "has_kru_dima": kru_dima.is_file() and kru_dima_v.is_file(),
        "silero_pt": silero_pt,
        "has_silero": has_silero,
        "piper_bin": piper_bin,
        "piper_irina": piper_irina,
        "piper_dmitri": piper_dmitri,
        "has_piper_ru": has_piper_ru,
        "en_engine": en_engine,
        "ru_engine": ru_engine,
    }


def _write_pcm16_wav_atomic(out_path: Path, samples: Any, sample_rate: int) -> None:
    """Write float32 [-1, 1] or int16 mono audio array atomically to WAV."""
    import numpy as np

    out_path.parent.mkdir(parents=True, exist_ok=True)
    arr = np.asarray(samples)
    if arr.ndim > 1:
        arr = arr.reshape(-1)
    if arr.dtype != np.int16:
        arr = np.clip(arr.astype(np.float32), -1.0, 1.0)
        pcm = (arr * 32767.0).astype(np.int16)
    else:
        pcm = arr

    fd, tmp_name = tempfile.mkstemp(prefix=".tts_", suffix=".wav", dir=str(out_path.parent))
    try:
        os.close(fd)
        with wave.open(tmp_name, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(int(sample_rate))
            wf.writeframes(pcm.tobytes())
        os.replace(tmp_name, out_path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _has_python_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


class _KokoroRuRuntime:
    """Pure ONNX Runtime + RUAccent + acute-aware espeak-ng frontend for kokoro-ru."""

    def __init__(self, info: dict[str, Any]) -> None:
        import espeakng_loader
        import numpy as np
        import onnxruntime as ort
        from phonemizer.backend import EspeakBackend
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
        from ruaccent import RUAccent

        self._np = np
        self._info = info
        kru_dir: Path = info["kru_dir"]
        if str(kru_dir) not in sys.path:
            sys.path.insert(0, str(kru_dir))
        import ru_g2p  # shipped directly inside .tts_models/kokoro_ru/

        self._ru_g2p = ru_g2p
        cfg = json.loads(info["kru_cfg"].read_text(encoding="utf-8"))
        self._vocab: dict[str, int] = dict(cfg["vocab"])

        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        EspeakWrapper.set_data_path(str(info["kru_espeak_dir"]))
        self._espeak = EspeakBackend(
            language="ru",
            preserve_punctuation=True,
            with_stress=True,
            tie=False,
            words_mismatch="ignore",
        )

        self._accent = RUAccent()
        self._accent.load(
            omograph_model_size="turbo3.1",
            use_dictionary=True,
            tiny_mode=False,
        )
        ru_g2p._patch_token_type_ids(self._accent)

        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = max(1, min(8, os.cpu_count() or 4))
        self._sess_base = ort.InferenceSession(
            str(info["kru_base"]),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )
        self._sess_dima: Any = None
        if info["has_kru_dima"]:
            self._sess_dima = ort.InferenceSession(
                str(info["kru_dima"]),
                sess_options=sess_opts,
                providers=["CPUExecutionProvider"],
            )

        self._styles: dict[str, Any] = {}
        for vname, vpath in info["kru_voices"].items():
            if vpath.is_file():
                self._styles[vname] = np.fromfile(str(vpath), dtype=np.float32).reshape(510, 256)

    def _phonemize(self, text: str) -> str:
        ru_g2p = self._ru_g2p
        bracketed = ru_g2p.RuG2P._brackets(text)
        # Preserve caller's explicit `+` stress markers (e.g. homographs з+амок / зам+ок)
        if _PLUS_VOWEL_RE.search(bracketed):
            marked = ru_g2p._plus_to_acute(bracketed)
        else:
            marked = ru_g2p._plus_to_acute(self._accent.process_all(bracketed))

        marked = ru_g2p.respell(marked.lower())
        ps_list = self._espeak.phonemize([marked], strip=True)
        ps = ps_list[0] if ps_list else ""
        for old, new in ru_g2p.NORMALIZE.items():
            ps = ps.replace(old, new)
        ps = ru_g2p.lengthen_sch(ru_g2p.reduce_vowels(ps))
        return ps.strip()

    def synthesize(self, text: str, voice_name: str, speed: float) -> tuple[Any, int]:
        np = self._np
        vname = voice_name if voice_name in self._styles else "sveta"
        sess = self._sess_dima if (vname == "dima" and self._sess_dima is not None) else self._sess_base
        if vname == "dima" and self._sess_dima is None:
            vname = "sveta"

        ipa = self._phonemize(text)
        ids = [self._vocab[c] for c in ipa if c in self._vocab]
        if not ids:
            raise RuntimeError(f"Kokoro-RU produced no valid phonemes for: {text!r}")

        style_pack = self._styles[vname]
        # Keep style length index strictly inside [0, 509]
        style_idx = max(0, min(len(style_pack) - 1, len(ipa) - 1))
        input_ids = np.array([[0, *ids, 0]], dtype=np.int64)
        style = style_pack[style_idx : style_idx + 1]
        spd = np.array([float(speed)], dtype=np.float32)

        inputs = {i.name for i in sess.get_inputs()}
        feed: dict[str, Any] = {
            "style": style,
            "speed": spd,
        }
        if "tokens" in inputs:
            feed["tokens"] = input_ids
        else:
            feed["input_ids"] = input_ids

        out = sess.run(None, feed)[0]
        audio = np.asarray(out, dtype=np.float32).reshape(-1)
        return audio, 24000


class LocalTTSEngine:
    """In-process neural TTS engine (runs inside `.tts_venv/` worker)."""

    def __init__(self, root: Path = DEFAULT_ROOT) -> None:
        self.root = Path(root)
        self.cache_dir = _cache_dir(self.root)
        self._lock = threading.Lock()
        self._kokoro: Any = None
        self._kokoro_ru: _KokoroRuRuntime | None = None
        self._kokoro_ru_failed = False
        self._silero: Any = None
        self._silero_failed = False

    def _active_engines(self) -> tuple[str | None, str | None, dict[str, Any]]:
        info = _detect_model_files(self.root)
        en_engine = "kokoro" if (info["has_kokoro"] and _has_python_module("kokoro_onnx")) else None
        ru_engine: str | None = None
        if (
            info["has_kokoro_ru"]
            and not self._kokoro_ru_failed
            and _has_python_module("onnxruntime")
            and _has_python_module("ruaccent")
            and _has_python_module("phonemizer")
            and _has_python_module("espeakng_loader")
        ):
            ru_engine = "kokoro_ru"
        elif info["has_silero"] and _has_python_module("torch") and not self._silero_failed:
            ru_engine = "silero"
        elif info["has_piper_ru"]:
            ru_engine = "piper"
        elif info["piper_irina"].is_file() and _has_python_module("piper"):
            ru_engine = "piper_py"
        return en_engine, ru_engine, info

    def get_status(self) -> dict[str, Any]:
        en_engine, ru_engine, info = self._active_engines()
        return {
            "available": bool(en_engine or ru_engine),
            "engines": {
                "en": en_engine,
                "ru": ru_engine,
            },
            "models_on_disk": {
                "kokoro": info["has_kokoro"],
                "kokoro_ru": info["has_kokoro_ru"],
                "silero": info["has_silero"],
                "piper_ru": info["has_piper_ru"],
            },
            "voices": {
                lang: {
                    v: {"label": cfg["label"], "default_speed": cfg["speed"]}
                    for v, cfg in voices.items()
                }
                for lang, voices in VOICE_MAP.items()
            },
        }

    def _ensure_kokoro(self, info: dict[str, Any]) -> Any:
        if self._kokoro is None:
            from kokoro_onnx import Kokoro

            self._kokoro = Kokoro(str(info["kokoro_model"]), str(info["kokoro_voices"]))
        return self._kokoro

    def _ensure_kokoro_ru(self, info: dict[str, Any]) -> _KokoroRuRuntime:
        if self._kokoro_ru is None:
            self._kokoro_ru = _KokoroRuRuntime(info)
        return self._kokoro_ru

    def _ensure_silero(self, info: dict[str, Any]) -> Any:
        if self._silero is None:
            import torch

            torch.set_num_threads(max(1, min(4, os.cpu_count() or 2)))
            importer = torch.package.PackageImporter(str(info["silero_pt"]))
            model = importer.load_pickle("tts_models", "model")
            model.to(torch.device("cpu"))
            self._silero = model
        return self._silero

    def synthesize_to_file(
        self,
        text: str,
        lang: str = "en",
        voice: str = "owl",
        speed: float | None = None,
    ) -> Path:
        cleaned, lang_norm, voice_norm, spd = validate_request(text, lang, voice, speed)
        with self._lock:
            en_engine, ru_engine, info = self._active_engines()
            engine = en_engine if lang_norm == "en" else ru_engine
            if engine is None:
                raise RuntimeError(f"No local neural TTS engine available for lang={lang_norm!r}.")

            if lang_norm == "ru":
                ru_mode = "kokoro_ru" if engine == "kokoro_ru" else ("silero" if engine == "silero" else "strip")
                norm_text = normalize_ru_stress(cleaned, ru_mode)
            else:
                norm_text = cleaned

            key = compute_cache_key(engine, lang_norm, voice_norm, spd, norm_text)
            out_path = self.cache_dir / f"{key}.wav"
            if out_path.is_file() and out_path.stat().st_size > 100:
                return out_path

            self.cache_dir.mkdir(parents=True, exist_ok=True)
            vcfg = VOICE_MAP[lang_norm][voice_norm]

            if engine == "kokoro":
                kokoro = self._ensure_kokoro(info)
                samples, sr = kokoro.create(
                    norm_text,
                    voice=vcfg["kokoro"],
                    speed=spd,
                    lang="en-us",
                )
                _write_pcm16_wav_atomic(out_path, samples, int(sr))
                return out_path

            if engine == "kokoro_ru":
                try:
                    kru = self._ensure_kokoro_ru(info)
                    samples, sr = kru.synthesize(norm_text, vcfg["kokoro_ru"], spd)
                    _write_pcm16_wav_atomic(out_path, samples, sr)
                    return out_path
                except Exception as exc:
                    sys.stderr.write(f"[tts] kokoro_ru failed, trying fallback: {exc}\n")
                    self._kokoro_ru_failed = True
                    if info["has_silero"] and _has_python_module("torch"):
                        engine = "silero"
                        norm_text = normalize_ru_stress(cleaned, "silero")
                    elif info["has_piper_ru"]:
                        engine = "piper"
                        norm_text = normalize_ru_stress(cleaned, "strip")
                    else:
                        raise

            if engine == "silero":
                try:
                    model = self._ensure_silero(info)
                    speaker = vcfg["silero"]
                    sr = 48000
                    # Use clean direct synthesis without distorting SSML <prosody rate="slow">
                    audio = model.apply_tts(
                        text=norm_text,
                        speaker=speaker,
                        sample_rate=sr,
                        put_accent=True,
                        put_yo=True,
                    )
                    samples = audio.detach().cpu().numpy() if hasattr(audio, "detach") else audio
                    _write_pcm16_wav_atomic(out_path, samples, sr)
                    return out_path
                except Exception:
                    self._silero_failed = True
                    if info["has_piper_ru"]:
                        engine = "piper"
                        norm_text = normalize_ru_stress(cleaned, "strip")
                    else:
                        raise

            if engine == "piper":
                piper_model = info["piper_dmitri"] if (voice_norm == "clumsy" and info["piper_dmitri"].is_file()) else info["piper_irina"]
                length_scale = max(0.7, min(1.5, round(1.0 / spd, 3)))
                fd, tmp_name = tempfile.mkstemp(prefix=".piper_", suffix=".wav", dir=str(self.cache_dir))
                os.close(fd)
                try:
                    proc = subprocess.run(
                        [
                            str(info["piper_bin"]),
                            "--model",
                            str(piper_model),
                            "--length_scale",
                            str(length_scale),
                            "--output_file",
                            tmp_name,
                        ],
                        input=(norm_text + "\n").encode("utf-8"),
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.PIPE,
                        timeout=30,
                        check=False,
                    )
                    if proc.returncode != 0 or not Path(tmp_name).is_file() or Path(tmp_name).stat().st_size < 100:
                        err = proc.stderr.decode("utf-8", errors="replace").strip()
                        raise RuntimeError(f"Piper synthesis failed (rc={proc.returncode}): {err}")
                    os.replace(tmp_name, out_path)
                    return out_path
                except Exception:
                    try:
                        os.unlink(tmp_name)
                    except OSError:
                        pass
                    raise

            if engine == "piper_py":
                from piper import PiperVoice

                piper_model = info["piper_dmitri"] if (voice_norm == "clumsy" and info["piper_dmitri"].is_file()) else info["piper_irina"]
                pv = PiperVoice.load(str(piper_model))
                fd, tmp_name = tempfile.mkstemp(prefix=".piper_", suffix=".wav", dir=str(self.cache_dir))
                os.close(fd)
                try:
                    with wave.open(tmp_name, "wb") as wf:
                        pv.synthesize(norm_text, wf)
                    os.replace(tmp_name, out_path)
                    return out_path
                except Exception:
                    try:
                        os.unlink(tmp_name)
                    except OSError:
                        pass
                    raise

            raise RuntimeError(f"Unhandled TTS engine: {engine!r}")

    def close(self) -> None:
        return


class TTSWorkerClient:
    """Managed subprocess client running `.tts_venv/bin/python tts_server.py --worker`."""

    def __init__(self, root: Path = DEFAULT_ROOT) -> None:
        self.root = Path(root)
        self.python_exe = _venv_python(self.root)
        self.cache_dir = _cache_dir(self.root)
        self._lock = threading.Lock()
        self._proc: subprocess.Popen[str] | None = None

    def _has_venv(self) -> bool:
        return self.python_exe.is_file() and os.access(self.python_exe, os.X_OK)

    def get_status(self) -> dict[str, Any]:
        info = _detect_model_files(self.root)
        venv_ok = self._has_venv()
        en_engine = info["en_engine"] if venv_ok else None
        ru_engine: str | None = None
        if info["has_kokoro_ru"] and venv_ok:
            ru_engine = "kokoro_ru"
        elif info["has_silero"] and venv_ok:
            ru_engine = "silero"
        elif info["has_piper_ru"]:
            ru_engine = "piper"
        return {
            "available": bool(en_engine or ru_engine),
            "engines": {
                "en": en_engine,
                "ru": ru_engine,
            },
            "models_on_disk": {
                "kokoro": info["has_kokoro"],
                "kokoro_ru": info["has_kokoro_ru"],
                "silero": info["has_silero"],
                "piper_ru": info["has_piper_ru"],
            },
            "voices": {
                lang: {
                    v: {"label": cfg["label"], "default_speed": cfg["speed"]}
                    for v, cfg in voices.items()
                }
                for lang, voices in VOICE_MAP.items()
            },
        }

    def _ensure_worker(self) -> subprocess.Popen[str]:
        if self._proc is not None and self._proc.poll() is None:
            return self._proc
        script_path = Path(__file__).resolve()
        self._proc = subprocess.Popen(
            [str(self.python_exe), str(script_path), "--worker", "--root", str(self.root)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=sys.stderr,
            text=True,
            encoding="utf-8",
            bufsize=1,
        )
        return self._proc

    def _rpc(self, payload: dict[str, Any]) -> dict[str, Any]:
        proc = self._ensure_worker()
        assert proc.stdin is not None and proc.stdout is not None
        proc.stdin.write(json.dumps(payload, ensure_ascii=False) + "\n")
        proc.stdin.flush()
        line = proc.stdout.readline()
        if not line:
            raise RuntimeError("TTS worker process exited unexpectedly.")
        return json.loads(line)

    def synthesize_to_file(
        self,
        text: str,
        lang: str = "en",
        voice: str = "owl",
        speed: float | None = None,
    ) -> Path:
        cleaned, lang_norm, voice_norm, spd = validate_request(text, lang, voice, speed)
        info = _detect_model_files(self.root)

        if lang_norm == "ru" and not ((info["has_kokoro_ru"] or info["has_silero"]) and self._has_venv()):
            if info["has_piper_ru"]:
                direct = LocalTTSEngine(self.root)
                return direct.synthesize_to_file(cleaned, lang_norm, voice_norm, spd)
            raise RuntimeError("No local neural TTS engine available for lang='ru'.")

        if not self._has_venv():
            raise RuntimeError("Local TTS venv (.tts_venv) is not installed. Run `python3 setup_tts.py`.")

        expected_engine = info["en_engine"] if lang_norm == "en" else info["ru_engine"]
        if expected_engine:
            ru_mode = "kokoro_ru" if expected_engine == "kokoro_ru" else ("silero" if expected_engine == "silero" else "strip")
            norm_text = normalize_ru_stress(cleaned, ru_mode) if lang_norm == "ru" else cleaned
            key = compute_cache_key(expected_engine, lang_norm, voice_norm, spd, norm_text)
            cached = self.cache_dir / f"{key}.wav"
            if cached.is_file() and cached.stat().st_size > 100:
                return cached

        req = {
            "cmd": "synthesize",
            "text": cleaned,
            "lang": lang_norm,
            "voice": voice_norm,
            "speed": spd,
        }
        with self._lock:
            last_err: Exception | None = None
            for _attempt in range(2):
                try:
                    resp = self._rpc(req)
                    if resp.get("ok") and resp.get("path"):
                        return Path(resp["path"])
                    raise RuntimeError(resp.get("error") or "Worker synthesis error")
                except Exception as exc:
                    last_err = exc
                    self._stop_proc_locked()
            raise RuntimeError(str(last_err))

    def _stop_proc_locked(self) -> None:
        if self._proc is None:
            return
        try:
            if self._proc.poll() is None:
                if self._proc.stdin:
                    try:
                        self._proc.stdin.write(json.dumps({"cmd": "shutdown"}) + "\n")
                        self._proc.stdin.flush()
                    except OSError:
                        pass
                self._proc.terminate()
                self._proc.wait(timeout=3)
        except Exception:
            try:
                self._proc.kill()
            except Exception:
                pass
        finally:
            self._proc = None

    def close(self) -> None:
        with self._lock:
            self._stop_proc_locked()


def create_tts_service(root: Path = DEFAULT_ROOT) -> LocalTTSEngine | TTSWorkerClient:
    """Create the best available TTS service handle for `play_home.py`."""
    root_path = Path(root)
    info = _detect_model_files(root_path)
    can_in_process = (
        (info["has_kokoro"] and _has_python_module("kokoro_onnx"))
        or (info["has_kokoro_ru"] and _has_python_module("ruaccent"))
        or (info["has_silero"] and _has_python_module("torch"))
    )
    if can_in_process:
        return LocalTTSEngine(root_path)
    return TTSWorkerClient(root_path)


def run_worker(root: Path = DEFAULT_ROOT) -> None:
    """Newline-delimited JSON RPC worker loop for isolated `.tts_venv` execution."""
    rpc_out = sys.stdout
    sys.stdout = sys.stderr
    engine = LocalTTSEngine(root)

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            cmd = req.get("cmd")
            if cmd == "ping":
                resp: dict[str, Any] = {"ok": True, "pong": True}
            elif cmd == "status":
                resp = {"ok": True, "status": engine.get_status()}
            elif cmd == "shutdown":
                rpc_out.write(json.dumps({"ok": True}) + "\n")
                rpc_out.flush()
                break
            elif cmd == "synthesize":
                wav_path = engine.synthesize_to_file(
                    text=str(req.get("text", "")),
                    lang=str(req.get("lang", "en")),
                    voice=str(req.get("voice", "owl")),
                    speed=req.get("speed"),
                )
                resp = {"ok": True, "path": str(wav_path)}
            else:
                resp = {"ok": False, "error": f"Unknown command: {cmd!r}"}
        except Exception as exc:
            resp = {"ok": False, "error": str(exc)}
        rpc_out.write(json.dumps(resp, ensure_ascii=False) + "\n")
        rpc_out.flush()


def main() -> None:
    parser = argparse.ArgumentParser(description="Local dual-language neural TTS service")
    parser.add_argument("--worker", action="store_true", help="Run JSON-line RPC worker on stdin/stdout")
    parser.add_argument("--status", action="store_true", help="Print detected TTS engine status JSON")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT, help="Project root directory")
    args = parser.parse_args()

    if args.worker:
        run_worker(args.root)
        return

    svc = create_tts_service(args.root)
    try:
        print(json.dumps(svc.get_status(), ensure_ascii=False, indent=2))
    finally:
        svc.close()


if __name__ == "__main__":
    main()
