#!/usr/bin/env python3
"""1-command launcher for the offline Logic & Reading Lab home app (laptop + iPad on Wi-Fi).

Features:
- Smart LAN IP detection skipping Docker, VPN, Tailscale, and loopback interfaces.
- Optional dual-language local neural TTS endpoints (`/api/tts/status`, `/api/tts`)
  powered by Kokoro-82M (EN) + Silero TTS v4 / Piper (RU) with disk caching.
- Graceful fallback to browser speech synthesis when neural models are not installed.
- Built-in `--build-single` mode producing `home_app/logic_lab_single.html`.
"""

from __future__ import annotations

import argparse
import functools
import http.server
import ipaddress
import json
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.parse
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
APP_DIR = ROOT / "home_app"
SINGLE_FILE = APP_DIR / "logic_lab_single.html"
OLD_SINGLE_FILE = APP_DIR / "igroteka_single.html"

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import tts_server  # noqa: E402

_SKIP_IFACE_PREFIXES = (
    "lo",
    "docker",
    "br-",
    "veth",
    "virbr",
    "cni",
    "podman",
    "tun",
    "tap",
    "wg",
    "tailscale",
    "zt",
)


def _is_cgnat(ip_str: str) -> bool:
    """Return True for Tailscale / RFC 6598 100.64.0.0/10 addresses."""
    try:
        ip = ipaddress.IPv4Address(ip_str)
        return ip in ipaddress.IPv4Network("100.64.0.0/10")
    except ValueError:
        return False


def _is_private_lan(ip_str: str) -> bool:
    try:
        ip = ipaddress.IPv4Address(ip_str)
        return ip.is_private and not ip.is_loopback and not ip.is_link_local and not _is_cgnat(ip_str)
    except ValueError:
        return False


def parse_ip_brief_output(text: str) -> list[tuple[str, str]]:
    """Parse `ip -4 -brief addr` output into ranked `(iface, ipv4)` LAN candidates."""
    candidates: list[tuple[int, str, str]] = []
    for raw_line in text.splitlines():
        parts = raw_line.split()
        if len(parts) < 3:
            continue
        iface = parts[0].split("@", 1)[0]
        if parts[1].upper() != "UP":
            continue
        if any(iface == p or iface.startswith(p) for p in _SKIP_IFACE_PREFIXES):
            continue

        for token in parts[2:]:
            ip_str = token.split("/", 1)[0]
            if not re.fullmatch(r"\d{1,3}(?:\.\d{1,3}){3}", ip_str):
                continue
            if not _is_private_lan(ip_str):
                continue

            is_wifi = iface.startswith(("wl", "wlan"))
            is_eth = iface.startswith(("en", "eth"))
            is_192 = ip_str.startswith("192.168.")
            is_10 = ip_str.startswith("10.")

            score = 50
            if is_wifi and is_192:
                score = 0
            elif is_wifi:
                score = 5
            elif is_192 and is_eth:
                score = 10
            elif is_192:
                score = 15
            elif is_eth and is_10:
                score = 20
            elif is_eth:
                score = 25
            elif is_10:
                score = 35
            candidates.append((score, iface, ip_str))

    candidates.sort(key=lambda item: (item[0], item[1], item[2]))
    return [(iface, ip) for _, iface, ip in candidates]


def _udp_probe_ip(target: str) -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect((target, 1))
            ip_str = str(s.getsockname()[0])
            if _is_private_lan(ip_str):
                return ip_str
    except OSError:
        pass
    return None


def detect_lan_ips() -> list[tuple[str, str]]:
    """Return ranked `(iface, ipv4)` list of reachable local Wi-Fi / LAN addresses."""
    try:
        proc = subprocess.run(
            ["ip", "-4", "-brief", "addr"],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout:
            ranked = parse_ip_brief_output(proc.stdout)
            if ranked:
                return ranked
    except (OSError, subprocess.SubprocessError):
        pass

    seen: list[tuple[str, str]] = []
    for target in ("192.168.1.1", "8.8.8.8"):
        ip_str = _udp_probe_ip(target)
        if ip_str and all(existing != ip_str for _, existing in seen):
            seen.append(("auto", ip_str))
    return seen


def detect_lan_ip() -> str | None:
    ips = detect_lan_ips()
    return ips[0][1] if ips else None


def format_mdns_url(mdns_name: str, port: int) -> str:
    """Return a clean URL for an mDNS hostname, omitting port 80."""
    host = mdns_name.strip().rstrip(".")
    return f"http://{host}" if port == 80 else f"http://{host}:{port}"


def start_mdns_publisher(mdns_name: str, ip_str: str) -> subprocess.Popen[bytes] | None:
    """Publish `mdns_name -> ip_str` over local mDNS using avahi-publish if available."""
    avahi_bin = shutil.which("avahi-publish")
    if not avahi_bin or not mdns_name or not ip_str:
        return None
    try:
        proc = subprocess.Popen(
            [avahi_bin, "-a", "-R", mdns_name, ip_str],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
    except OSError:
        return None

    time.sleep(0.25)
    if proc.poll() is not None:
        if proc.stderr is not None:
            try:
                proc.stderr.close()
            except OSError:
                pass
        return None
    return proc


def stop_mdns_publisher(proc: subprocess.Popen[bytes] | None) -> None:
    """Stop a running avahi-publish background process cleanly."""
    if proc is None:
        return
    try:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=1)
    except OSError:
        pass
    finally:
        if proc.stderr is not None:
            try:
                proc.stderr.close()
            except OSError:
                pass


def build_single_file(out_path: Path = SINGLE_FILE) -> Path:
    """Inline CSS and JS assets into one self-contained HTML file."""
    html = (APP_DIR / "index.html").read_text(encoding="utf-8")
    css = (APP_DIR / "style.css").read_text(encoding="utf-8")
    levels_js = (APP_DIR / "levels_data.js").read_text(encoding="utf-8")
    engine_js = (APP_DIR / "engine.js").read_text(encoding="utf-8")
    app_js = (APP_DIR / "app.js").read_text(encoding="utf-8")

    html = re.sub(
        r'<link\s+rel="stylesheet"\s+href="style\.css(?:\?[^"]*)?"\s*/?>',
        lambda _: "<style>\n" + css + "\n</style>",
        html,
    )
    for fname in ("levels_data.js", "illustrations.js", "engine.js", "generators.js", "rewards.js", "reading_ui.js", "app.js"):
        fpath = APP_DIR / fname
        if not fpath.is_file():
            continue
        js = fpath.read_text(encoding="utf-8")
        pattern = r'<script\s+defer\s+src="' + re.escape(fname) + r'(?:\?[^"]*)?"\s*></script>'
        html = re.sub(
            pattern,
            lambda _m, body=js: "<script>\n" + body + "\n</script>",
            html,
        )

    # Keep compatibility if older tests pass files without optional modules
    _ = (levels_js, engine_js, app_js)

    if OLD_SINGLE_FILE.exists():
        OLD_SINGLE_FILE.unlink()

    out_path.write_text(html, encoding="utf-8")
    return out_path


class NoCacheHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Serve home_app files with strict no-cache headers plus local `/api/tts` routes."""

    tts_service: Any = None
    _is_api_audio: bool = False

    def end_headers(self) -> None:
        if not getattr(self, "_is_api_audio", False):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
            self.send_header("Pragma", "no-cache")
            self.send_header("Expires", "0")
        super().end_headers()

    def _send_json(self, code: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._is_api_audio = False
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_tts_status(self) -> None:
        svc = self.tts_service
        if svc is None:
            self._send_json(
                200,
                {
                    "available": False,
                    "engines": {"en": None, "ru": None},
                    "models_on_disk": {"kokoro": False, "silero": False, "piper_ru": False},
                    "voices": {},
                },
            )
            return
        self._send_json(200, svc.get_status())

    def _handle_tts_voices(self) -> None:
        svc = self.tts_service
        if svc is None:
            self._send_json(200, {"voices": tts_server.VOICE_MAP})
            return
        st = svc.get_status()
        self._send_json(200, {"voices": st.get("voices", {}), "engines": st.get("engines", {})})

    def _handle_tts_synth(
        self,
        text: str,
        lang: str = "en",
        voice: str = "owl",
        speed: float | None = None,
    ) -> None:
        svc = self.tts_service
        if svc is None:
            self._send_json(503, {"error": "Local TTS service is not enabled."})
            return
        st = svc.get_status()
        lang_norm = (lang or "en").strip().lower()
        if lang_norm not in tts_server.SUPPORTED_LANGS:
            self._send_json(400, {"error": f"Unsupported lang: {lang!r}"})
            return
        if not st.get("engines", {}).get(lang_norm):
            self._send_json(
                503,
                {"error": f"Neural TTS engine for '{lang_norm}' is not installed. Run python3 setup_tts.py."},
            )
            return
        try:
            wav_path = svc.synthesize_to_file(text=text, lang=lang_norm, voice=voice, speed=speed)
            audio_bytes = wav_path.read_bytes()
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return
        except Exception as exc:
            self._send_json(503, {"error": str(exc)})
            return

        self._is_api_audio = True
        try:
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(audio_bytes)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(audio_bytes)
        finally:
            self._is_api_audio = False

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/tts/status":
            self._handle_tts_status()
            return
        if parsed.path == "/api/tts/voices":
            self._handle_tts_voices()
            return
        if parsed.path == "/api/tts":
            qs = urllib.parse.parse_qs(parsed.query)
            text = (qs.get("text") or [""])[0]
            lang = (qs.get("lang") or ["en"])[0]
            voice = (qs.get("voice") or ["owl"])[0]
            raw_speed = (qs.get("speed") or [None])[0]
            speed: float | None = None
            if raw_speed not in (None, ""):
                try:
                    speed = float(raw_speed)
                except ValueError:
                    self._send_json(400, {"error": "Invalid speed value."})
                    return
            self._handle_tts_synth(text=text, lang=lang, voice=voice, speed=speed)
            return
        super().do_GET()

    def do_POST(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/api/tts":
            self._send_json(404, {"error": "Not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length."})
            return
        if length <= 0 or length > 8192:
            self._send_json(400, {"error": "Invalid request body size."})
            return
        try:
            raw = self.rfile.read(length)
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body."})
            return

        speed: float | None = None
        if body.get("speed") is not None:
            try:
                speed = float(body["speed"])
            except (TypeError, ValueError):
                self._send_json(400, {"error": "Invalid speed value."})
                return
        self._handle_tts_synth(
            text=str(body.get("text", "")),
            lang=str(body.get("lang", "en")),
            voice=str(body.get("voice", "owl")),
            speed=speed,
        )


def make_handler(tts_service: Any = None, directory: Path = APP_DIR) -> Any:
    """Create a configured HTTP request handler class bound to `tts_service`."""

    class BoundHandler(NoCacheHTTPRequestHandler):
        pass

    BoundHandler.tts_service = tts_service
    return functools.partial(BoundHandler, directory=str(directory))


def main() -> None:
    parser = argparse.ArgumentParser(description="Home Wi-Fi launcher for Logic & Reading Lab")
    parser.add_argument("--port", type=int, default=8080, help="Starting port (default: 8080)")
    parser.add_argument("--mdns-name", type=str, default="games.local", help="mDNS hostname to publish on LAN (default: games.local)")
    parser.add_argument("--no-mdns", action="store_true", help="Disable mDNS hostname publishing")
    parser.add_argument("--build-single", action="store_true", help="Build home_app/logic_lab_single.html and exit")
    args = parser.parse_args()

    if not APP_DIR.is_dir():
        print(f"Directory not found: {APP_DIR}", file=sys.stderr)
        sys.exit(1)

    if args.build_single:
        single = build_single_file()
        print(f"Built self-contained file: {single} ({single.stat().st_size} bytes)")
        return

    tts_service = tts_server.create_tts_service(ROOT)
    tts_status = tts_service.get_status()
    handler = make_handler(tts_service=tts_service, directory=APP_DIR)

    port = args.port
    httpd = None
    for candidate in range(args.port, args.port + 15):
        try:
            httpd = http.server.ThreadingHTTPServer(("0.0.0.0", candidate), handler)
            port = candidate
            break
        except OSError:
            continue

    if httpd is None:
        tts_service.close()
        print(f"Could not find a free port in {args.port}-{args.port + 14}.", file=sys.stderr)
        sys.exit(1)

    lan_ips = detect_lan_ips()
    mdns_proc: subprocess.Popen[bytes] | None = None
    mdns_url: str | None = None
    if not args.no_mdns and args.mdns_name and lan_ips:
        mdns_proc = start_mdns_publisher(args.mdns_name, lan_ips[0][1])
        if mdns_proc is not None:
            mdns_url = format_mdns_url(args.mdns_name, port)

    print("\n=== Logic & Reading Lab (Ages 6-8) ===")
    print(f"On this laptop: http://localhost:{port}")
    if mdns_url:
        print(f"Friendly LAN URL: {mdns_url}  (mDNS -> {lan_ips[0][1]})")
    elif not args.no_mdns and args.mdns_name and lan_ips:
        print(f"Note: Could not publish {args.mdns_name} (Avahi daemon unavailable or name taken).")
    if lan_ips:
        print("On iPad / phone (same Wi-Fi):")
        for iface, ip_str in lan_ips:
            print(f"  - http://{ip_str}:{port}  ({iface})")
    else:
        print("Warning: No local Wi-Fi IP detected. Check `ip -4 -brief addr`.")

    en_eng = tts_status["engines"].get("en") or "not installed (browser fallback)"
    ru_eng = tts_status["engines"].get("ru") or "not installed (browser fallback)"
    print(f"\nNeural TTS Voices:\n  - EN: {en_eng}\n  - RU: {ru_eng}")
    if not (tts_status["engines"].get("en") and tts_status["engines"].get("ru")):
        print("  Tip: Run 'python3 setup_tts.py' to enable HD Neural Voices.")

    print("\nIf another device cannot open the page:")
    print(f"  1. Firewall (Ubuntu): check `sudo ufw status` and allow `sudo ufw allow {port}/tcp`")
    print("  2. Turn off VPN / ensure both devices are on the same main Wi-Fi (not guest network)")
    print("\nPress Ctrl+C to stop.\n", flush=True)

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        stop_mdns_publisher(mdns_proc)
        httpd.server_close()
        tts_service.close()


if __name__ == "__main__":
    main()
