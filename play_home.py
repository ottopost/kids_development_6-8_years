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
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
APP_DIR = ROOT / "home_app"
TLS_DIR = ROOT / ".tls"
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


def format_mdns_url(mdns_name: str, port: int, https: bool = False) -> str:
    """Return a clean URL for an mDNS hostname, omitting default port (80 or 443)."""
    host = mdns_name.strip().rstrip(".")
    scheme = "https" if https else "http"
    default_port = 443 if https else 80
    return f"{scheme}://{host}" if port == default_port else f"{scheme}://{host}:{port}"


def _build_san_list(mdns_name: str, lan_ips: list[str] | None = None) -> list[str]:
    sans: set[str] = {"DNS:localhost", "IP:127.0.0.1"}
    host = (mdns_name or "").strip().rstrip(".")
    if host:
        sans.add(f"DNS:{host}")
    for raw_ip in lan_ips or []:
        ip_str = str(raw_ip).strip()
        try:
            ipaddress.IPv4Address(ip_str)
            sans.add(f"IP:{ip_str}")
        except ValueError:
            continue
    return sorted(sans)


def ensure_local_tls_certs(
    tls_dir: Path = TLS_DIR,
    mdns_name: str = "games.local",
    lan_ips: list[str] | None = None,
) -> tuple[Path, Path, Path]:
    """Ensure a local Root CA and SAN leaf cert exist inside `tls_dir`.

    Returns `(ca_cert, server_cert, server_key)`. Regenerates the leaf cert only
    if missing or if the desired SAN list changed.
    """
    openssl_bin = shutil.which("openssl")
    if not openssl_bin:
        raise RuntimeError("OpenSSL is required to generate local HTTPS certificates.")

    tls_dir.mkdir(parents=True, exist_ok=True)
    try:
        tls_dir.chmod(0o700)
    except OSError:
        pass

    ca_key = tls_dir / "ca.key"
    ca_cert = tls_dir / "ca.crt"
    server_key = tls_dir / "server.key"
    server_cert = tls_dir / "server.crt"
    san_meta = tls_dir / "san.json"

    host = (mdns_name or "games.local").strip().rstrip(".") or "games.local"
    desired_sans = _build_san_list(host, lan_ips)

    def _run_ssl(args: list[str]) -> None:
        proc = subprocess.run(
            [openssl_bin, *args],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
        if proc.returncode != 0:
            detail = (proc.stderr or proc.stdout or "").strip()
            raise RuntimeError(f"OpenSSL failed ({' '.join(args[:3])}): {detail}")

    if not ca_key.is_file() or not ca_cert.is_file():
        _run_ssl(["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", str(ca_key)])
        _run_ssl([
            "req", "-x509", "-new", "-sha256",
            "-key", str(ca_key),
            "-days", "3650",
            "-subj", "/CN=Logic & Reading Lab Local CA",
            "-addext", "basicConstraints=critical,CA:TRUE",
            "-addext", "keyUsage=critical,keyCertSign,cRLSign",
            "-addext", "subjectKeyIdentifier=hash",
            "-out", str(ca_cert),
        ])
        try:
            ca_key.chmod(0o600)
            ca_cert.chmod(0o644)
        except OSError:
            pass

    existing_sans: list[str] | None = None
    if san_meta.is_file():
        try:
            loaded = json.loads(san_meta.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                existing_sans = [str(x) for x in loaded]
        except Exception:
            existing_sans = None

    if not server_key.is_file() or not server_cert.is_file() or existing_sans != desired_sans:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            csr_path = tmp_path / "server.csr"
            ext_path = tmp_path / "ext.cnf"
            srl_path = tmp_path / "ca.srl"
            ext_lines = [
                "basicConstraints=critical,CA:FALSE",
                "keyUsage=critical,digitalSignature,keyEncipherment",
                "extendedKeyUsage=serverAuth",
                "subjectKeyIdentifier=hash",
                "authorityKeyIdentifier=keyid,issuer",
                "subjectAltName=" + ",".join(desired_sans),
                "",
            ]
            ext_path.write_text("\n".join(ext_lines), encoding="utf-8")

            if not server_key.is_file():
                _run_ssl(["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", str(server_key)])
            _run_ssl([
                "req", "-new",
                "-key", str(server_key),
                "-subj", f"/CN={host}",
                "-out", str(csr_path),
            ])
            _run_ssl([
                "x509", "-req",
                "-in", str(csr_path),
                "-CA", str(ca_cert),
                "-CAkey", str(ca_key),
                "-CAserial", str(srl_path),
                "-CAcreateserial",
                "-out", str(server_cert),
                "-days", "825",
                "-sha256",
                "-extfile", str(ext_path),
            ])
        try:
            server_key.chmod(0o600)
            server_cert.chmod(0o644)
        except OSError:
            pass
        san_meta.write_text(json.dumps(desired_sans, indent=2), encoding="utf-8")

    return ca_cert, server_cert, server_key


def create_ssl_context(cert_path: Path, key_path: Path) -> ssl.SSLContext:
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(certfile=str(cert_path), keyfile=str(key_path))
    return ctx


class ThreadingHTTPSServer(http.server.ThreadingHTTPServer):
    """ThreadingHTTPServer that performs TLS handshakes inside worker threads."""

    def __init__(self, server_address: tuple[str, int], RequestHandlerClass: Any, ssl_context: ssl.SSLContext) -> None:
        self.ssl_context = ssl_context
        super().__init__(server_address, RequestHandlerClass)

    def process_request_thread(self, request: Any, client_address: Any) -> None:
        try:
            request.settimeout(15.0)
            tls_sock = self.ssl_context.wrap_socket(request, server_side=True)
            tls_sock.settimeout(None)
        except (ssl.SSLError, OSError):
            try:
                request.close()
            except OSError:
                pass
            return
        super().process_request_thread(tls_sock, client_address)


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
    for fname in ("levels_data.js", "audio_manifest.js", "engine.js", "generators.js", "rewards.js", "auth.js", "app.js"):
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
    """Serve home_app files with strict no-cache headers plus local `/api/tts` and `/ca.crt` routes."""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
        ".svg": "image/svg+xml",
    }

    tts_service: Any = None
    ca_cert_path: Path | None = None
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
        if parsed.path == "/ca.crt":
            ca_path = self.ca_cert_path
            if ca_path is None or not Path(ca_path).is_file():
                self._send_json(404, {"error": "Local CA certificate is not available."})
                return
            data = Path(ca_path).read_bytes()
            self._is_api_audio = True
            try:
                self.send_response(200)
                self.send_header("Content-Type", "application/x-x509-ca-cert")
                self.send_header("Content-Disposition", 'attachment; filename="logic-lab-ca.crt"')
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(data)
            finally:
                self._is_api_audio = False
            return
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


def make_handler(
    tts_service: Any = None,
    directory: Path = APP_DIR,
    ca_cert_path: Path | None = None,
) -> Any:
    """Create a configured HTTP request handler class bound to `tts_service` and optional `ca_cert_path`."""

    class BoundHandler(NoCacheHTTPRequestHandler):
        pass

    BoundHandler.tts_service = tts_service
    BoundHandler.ca_cert_path = ca_cert_path
    return functools.partial(BoundHandler, directory=str(directory))


def make_http_redirect_handler(
    https_port: int,
    default_host: str = "games.local",
    ca_cert_path: Path | None = None,
) -> Any:
    """Create an HTTP handler that serves `/ca.crt` directly and 301-redirects everything else to HTTPS."""

    fallback_host = (default_host or "games.local").strip().rstrip(".") or "games.local"

    class RedirectHandler(http.server.BaseHTTPRequestHandler):
        def _target_host(self) -> str:
            raw = (self.headers.get("Host") or "").strip()
            if not raw:
                return fallback_host
            if raw.startswith("["):
                end = raw.find("]")
                return raw[: end + 1] if end >= 0 else fallback_host
            host = raw.split(":", 1)[0].strip()
            return host or fallback_host

        def _send_ca(self, head_only: bool = False) -> None:
            if ca_cert_path is None or not Path(ca_cert_path).is_file():
                body = b"Local CA certificate not found.\n"
                self.send_response(404)
                self.send_header("Content-Type", "text/plain; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if not head_only:
                    self.wfile.write(body)
                return
            data = Path(ca_cert_path).read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/x-x509-ca-cert")
            self.send_header("Content-Disposition", 'attachment; filename="logic-lab-ca.crt"')
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if not head_only:
                self.wfile.write(data)

        def _redirect(self) -> None:
            host = self._target_host()
            base = f"https://{host}" if https_port == 443 else f"https://{host}:{https_port}"
            location = base + (self.path if self.path.startswith("/") else "/" + self.path)
            self.send_response(301)
            self.send_header("Location", location)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/ca.crt":
                self._send_ca(head_only=False)
                return
            self._redirect()

        def do_HEAD(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/ca.crt":
                self._send_ca(head_only=True)
                return
            self._redirect()

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

    return RedirectHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="Home Wi-Fi launcher for Logic & Reading Lab")
    parser.add_argument("--port", type=int, default=None, help="Port to bind (default: 443 with --https, else 8080)")
    parser.add_argument("--https", action="store_true", help="Serve HTTPS using local CA & SAN certificates in --tls-dir")
    parser.add_argument("--http-port", type=int, default=80, help="HTTP->HTTPS redirect port when --https is set (default: 80)")
    parser.add_argument("--no-http-redirect", action="store_true", help="Disable HTTP->HTTPS redirect server in --https mode")
    parser.add_argument("--tls-dir", type=Path, default=TLS_DIR, help="Directory for local CA and server TLS certs (default: .tls)")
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

    use_https = bool(args.https)
    requested_port = args.port if args.port is not None else (443 if use_https else 8080)

    lan_ips = detect_lan_ips()
    ca_cert_path: Path | None = None
    ssl_context: ssl.SSLContext | None = None
    if use_https:
        try:
            ca_cert_path, server_cert_path, server_key_path = ensure_local_tls_certs(
                tls_dir=args.tls_dir,
                mdns_name=args.mdns_name,
                lan_ips=[ip for _, ip in lan_ips],
            )
            ssl_context = create_ssl_context(server_cert_path, server_key_path)
        except Exception as exc:
            print(f"Failed to prepare local HTTPS certificates: {exc}", file=sys.stderr)
            sys.exit(1)

    tts_service = tts_server.create_tts_service(ROOT)
    tts_status = tts_service.get_status()
    handler = make_handler(tts_service=tts_service, directory=APP_DIR, ca_cert_path=ca_cert_path)

    port = requested_port
    httpd: http.server.ThreadingHTTPServer | None = None
    if use_https and ssl_context is not None:
        if requested_port < 1024:
            try:
                httpd = ThreadingHTTPSServer(("0.0.0.0", requested_port), handler, ssl_context=ssl_context)
            except PermissionError:
                tts_service.close()
                print(
                    f"Permission denied binding port {requested_port}. Run: sudo python3 setup_https.py",
                    file=sys.stderr,
                )
                sys.exit(1)
            except OSError as exc:
                tts_service.close()
                print(f"Could not bind HTTPS port {requested_port}: {exc}", file=sys.stderr)
                sys.exit(1)
        else:
            for candidate in range(requested_port, requested_port + 15):
                try:
                    httpd = ThreadingHTTPSServer(("0.0.0.0", candidate), handler, ssl_context=ssl_context)
                    port = candidate
                    break
                except OSError:
                    continue
    else:
        for candidate in range(requested_port, requested_port + 15):
            try:
                httpd = http.server.ThreadingHTTPServer(("0.0.0.0", candidate), handler)
                port = candidate
                break
            except OSError:
                continue

    if httpd is None:
        tts_service.close()
        print(f"Could not find a free port in {requested_port}-{requested_port + 14}.", file=sys.stderr)
        sys.exit(1)

    redirect_httpd: http.server.ThreadingHTTPServer | None = None
    redirect_thread: threading.Thread | None = None
    if use_https and not args.no_http_redirect:
        redirect_handler = make_http_redirect_handler(
            https_port=port,
            default_host=args.mdns_name,
            ca_cert_path=ca_cert_path,
        )
        try:
            redirect_httpd = http.server.ThreadingHTTPServer(("0.0.0.0", args.http_port), redirect_handler)
            redirect_thread = threading.Thread(target=redirect_httpd.serve_forever, daemon=True)
            redirect_thread.start()
        except OSError as exc:
            print(f"Note: HTTP->HTTPS redirect on port {args.http_port} not started ({exc}).")

    mdns_proc: subprocess.Popen[bytes] | None = None
    mdns_url: str | None = None
    if not args.no_mdns and args.mdns_name and lan_ips:
        mdns_proc = start_mdns_publisher(args.mdns_name, lan_ips[0][1])
        if mdns_proc is not None:
            mdns_url = format_mdns_url(args.mdns_name, port, https=use_https)

    scheme = "https" if use_https else "http"
    default_port = 443 if use_https else 80
    host_local = f"{scheme}://localhost" if port == default_port else f"{scheme}://localhost:{port}"

    print("\n=== Logic & Reading Lab (Ages 6-8) ===")
    print(f"On this laptop: {host_local}")
    if mdns_url:
        print(f"Friendly LAN URL: {mdns_url}  (mDNS -> {lan_ips[0][1]})")
    elif not args.no_mdns and args.mdns_name and lan_ips:
        print(f"Note: Could not publish {args.mdns_name} (Avahi daemon unavailable or name taken).")
    if use_https and redirect_httpd is not None:
        ca_host = (args.mdns_name or "games.local").strip().rstrip(".") or "games.local"
        redir_base = f"http://{ca_host}" if args.http_port == 80 else f"http://{ca_host}:{args.http_port}"
        print(f"HTTP redirect:    {redir_base} -> {format_mdns_url(ca_host, port, https=True)}")
        print(f"Local CA (iPad):  {redir_base}/ca.crt")
    if lan_ips:
        print("On iPad / phone (same Wi-Fi):")
        for iface, ip_str in lan_ips:
            ip_url = f"{scheme}://{ip_str}" if port == default_port else f"{scheme}://{ip_str}:{port}"
            print(f"  - {ip_url}  ({iface})")
    else:
        print("Warning: No local Wi-Fi IP detected. Check `ip -4 -brief addr`.")

    en_eng = tts_status["engines"].get("en") or "not installed (browser fallback)"
    ru_eng = tts_status["engines"].get("ru") or "not installed (browser fallback)"
    print(f"\nNeural TTS Voices:\n  - EN: {en_eng}\n  - RU: {ru_eng}")
    if not (tts_status["engines"].get("en") and tts_status["engines"].get("ru")):
        print("  Tip: Run 'python3 setup_tts.py' to enable HD Neural Voices.")

    print("\nIf another device cannot open the page:")
    if use_https:
        print(f"  1. Firewall (Ubuntu): check `sudo ufw status` and allow `sudo ufw allow {port}/tcp`")
        if redirect_httpd is not None:
            print(f"     and `sudo ufw allow {args.http_port}/tcp`")
    else:
        print(f"  1. Firewall (Ubuntu): check `sudo ufw status` and allow `sudo ufw allow {port}/tcp`")
    print("  2. Turn off VPN / ensure both devices are on the same main Wi-Fi (not guest network)")
    print("\nPress Ctrl+C to stop.\n", flush=True)

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        stop_mdns_publisher(mdns_proc)
        if redirect_httpd is not None:
            redirect_httpd.shutdown()
            redirect_httpd.server_close()
        if redirect_thread is not None:
            redirect_thread.join(timeout=2)
        httpd.server_close()
        tts_service.close()


if __name__ == "__main__":
    main()
