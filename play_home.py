#!/usr/bin/env python3
"""1-command launcher for the offline Logic Lab home app (laptop + iPad on Wi-Fi).

Features:
- Smart LAN IP detection skipping Docker, VPN, Tailscale, and loopback interfaces.
- Clear firewall / AP-isolation / VPN troubleshooting hints.
- Built-in `--build-single` mode producing `home_app/logic_lab_single.html`
  (one self-contained offline file you can send straight to an iPad/phone).
"""

from __future__ import annotations

import argparse
import functools
import http.server
import ipaddress
import re
import socket
import subprocess
import sys
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent / "home_app"
SINGLE_FILE = APP_DIR / "logic_lab_single.html"
OLD_SINGLE_FILE = APP_DIR / "igroteka_single.html"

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


def build_single_file(out_path: Path = SINGLE_FILE) -> Path:
    """Inline style.css, levels_data.js, engine.js, and app.js into one HTML file."""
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
    html = re.sub(
        r'<script\s+defer\s+src="levels_data\.js(?:\?[^"]*)?"\s*></script>',
        lambda _: "<script>\n" + levels_js + "\n</script>",
        html,
    )
    html = re.sub(
        r'<script\s+defer\s+src="engine\.js(?:\?[^"]*)?"\s*></script>',
        lambda _: "<script>\n" + engine_js + "\n</script>",
        html,
    )
    html = re.sub(
        r'<script\s+defer\s+src="app\.js(?:\?[^"]*)?"\s*></script>',
        lambda _: "<script>\n" + app_js + "\n</script>",
        html,
    )

    if OLD_SINGLE_FILE.exists():
        OLD_SINGLE_FILE.unlink()

    out_path.write_text(html, encoding="utf-8")
    return out_path


class NoCacheHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Serve home_app files with strict no-cache headers so edits show immediately."""

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def main() -> None:
    parser = argparse.ArgumentParser(description="Home Wi-Fi launcher for Logic Lab")
    parser.add_argument("--port", type=int, default=8080, help="Starting port (default: 8080)")
    parser.add_argument("--build-single", action="store_true", help="Build home_app/logic_lab_single.html and exit")
    args = parser.parse_args()

    if not APP_DIR.is_dir():
        print(f"Directory not found: {APP_DIR}", file=sys.stderr)
        sys.exit(1)

    if args.build_single:
        single = build_single_file()
        print(f"Built self-contained file: {single} ({single.stat().st_size} bytes)")
        return

    handler = functools.partial(NoCacheHTTPRequestHandler, directory=str(APP_DIR))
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
        print(f"Could not find a free port in {args.port}-{args.port + 14}.", file=sys.stderr)
        sys.exit(1)

    lan_ips = detect_lan_ips()
    print("\n=== Logic Lab (Ages 6-8) ===")
    print(f"On this laptop: http://localhost:{port}")
    if lan_ips:
        print("On iPad / phone (same Wi-Fi):")
        for iface, ip_str in lan_ips:
            print(f"  - http://{ip_str}:{port}  ({iface})")
    else:
        print("Warning: No local Wi-Fi IP detected. Check `ip -4 -brief addr`.")

    print("\nIf another device cannot open the page:")
    print(f"  1. Firewall (Ubuntu): check `sudo ufw status` and allow `sudo ufw allow {port}/tcp`")
    print("  2. Turn off VPN / ensure both devices are on the same main Wi-Fi (not guest network)")
    print("\nPress Ctrl+C to stop.\n", flush=True)

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
