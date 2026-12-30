#!/usr/bin/env python3
"""1-command Linux setup for zero-port local HTTPS (`https://games.local`).

Installs:
- Local Root CA + SAN server certificate inside `.tls/` (ECDSA P-256)
- System trust store entry (`/usr/local/share/ca-certificates/logic-lab-ca.crt`)
- Firefox enterprise policy (`/etc/firefox/policies/policies.json`)
- Auto-starting systemd unit (`/etc/systemd/system/logic-lab.service`) with
  `CAP_NET_BIND_SERVICE` so ports 80 and 443 run as your normal user.
"""

from __future__ import annotations

import argparse
import copy
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import play_home  # noqa: E402

SYSTEM_CA_PATH = Path("/usr/local/share/ca-certificates/logic-lab-ca.crt")
FIREFOX_POLICY_PATH = Path("/etc/firefox/policies/policies.json")
SERVICE_NAME = "logic-lab.service"
SERVICE_PATH = Path("/etc/systemd/system") / SERVICE_NAME


def merge_firefox_policy(existing: dict[str, Any] | None, ca_path: str) -> dict[str, Any]:
    """Merge a local Root CA into Firefox policies.json without clobbering existing keys."""
    data = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    policies = data.setdefault("policies", {})
    if not isinstance(policies, dict):
        policies = {}
        data["policies"] = policies
    certs = policies.setdefault("Certificates", {})
    if not isinstance(certs, dict):
        certs = {}
        policies["Certificates"] = certs

    certs["ImportEnterpriseRoots"] = True
    install = certs.get("Install")
    if not isinstance(install, list):
        install = []
    if ca_path not in install:
        install.append(ca_path)
    certs["Install"] = install
    return data


def remove_firefox_policy_entry(existing: dict[str, Any] | None, ca_path: str) -> dict[str, Any] | None:
    """Remove `ca_path` from Firefox policies.json Certificates.Install list."""
    if not isinstance(existing, dict):
        return None
    data = copy.deepcopy(existing)
    policies = data.get("policies")
    if not isinstance(policies, dict):
        return data
    certs = policies.get("Certificates")
    if not isinstance(certs, dict):
        return data
    install = certs.get("Install")
    if isinstance(install, list):
        certs["Install"] = [item for item in install if item != ca_path]
        if not certs["Install"]:
            del certs["Install"]
    if not certs:
        del policies["Certificates"]
    return data


def render_systemd_unit(
    root_dir: Path,
    python_bin: str,
    user: str,
    mdns_name: str = "games.local",
) -> str:
    """Render a systemd service unit binding ports 80 and 443 without running as root."""
    host = (mdns_name or "games.local").strip().rstrip(".") or "games.local"
    return (
        "[Unit]\n"
        "Description=Logic & Reading Lab (Local HTTPS)\n"
        "After=network-online.target avahi-daemon.service\n"
        "Wants=network-online.target avahi-daemon.service\n"
        "\n"
        "[Service]\n"
        "Type=simple\n"
        f"User={user}\n"
        f"WorkingDirectory={root_dir}\n"
        "AmbientCapabilities=CAP_NET_BIND_SERVICE\n"
        "CapabilityBoundingSet=CAP_NET_BIND_SERVICE\n"
        "NoNewPrivileges=true\n"
        f"ExecStart={python_bin} {root_dir}/play_home.py --https --port 443 --http-port 80 --mdns-name {host}\n"
        "Restart=on-failure\n"
        "RestartSec=3\n"
        "\n"
        "[Install]\n"
        "WantedBy=multi-user.target\n"
    )


def _run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, capture_output=True, text=True, check=check)


def _chown_tree(path: Path, uid: int, gid: int) -> None:
    try:
        os.chown(path, uid, gid)
    except OSError:
        return
    if path.is_dir():
        for child in path.rglob("*"):
            try:
                os.chown(child, uid, gid)
            except OSError:
                pass


def _real_user_info() -> tuple[str, int, int]:
    sudo_user = os.environ.get("SUDO_USER")
    sudo_uid = os.environ.get("SUDO_UID")
    sudo_gid = os.environ.get("SUDO_GID")
    if sudo_user and sudo_uid and sudo_gid:
        return sudo_user, int(sudo_uid), int(sudo_gid)
    return "root", os.getuid(), os.getgid()


def _allow_ufw_ports() -> None:
    if not shutil.which("ufw"):
        return
    status = _run(["ufw", "status"], check=False)
    if status.returncode != 0 or "Status: active" not in (status.stdout or ""):
        return
    for port in ("80/tcp", "443/tcp"):
        _run(["ufw", "allow", port], check=False)
    print("Updated UFW firewall rules for 80/tcp and 443/tcp.")


def _uninstall() -> None:
    if os.geteuid() != 0:
        print("Run with: sudo python3 setup_https.py --uninstall", file=sys.stderr)
        sys.exit(1)

    if shutil.which("systemctl") and SERVICE_PATH.is_file():
        _run(["systemctl", "disable", "--now", SERVICE_NAME], check=False)
        SERVICE_PATH.unlink(missing_ok=True)
        _run(["systemctl", "daemon-reload"], check=False)
        print(f"Removed {SERVICE_PATH}.")

    if SYSTEM_CA_PATH.is_file():
        SYSTEM_CA_PATH.unlink(missing_ok=True)
        if shutil.which("update-ca-certificates"):
            _run(["update-ca-certificates", "--fresh"], check=False)
        print(f"Removed {SYSTEM_CA_PATH} and refreshed system CA store.")

    if FIREFOX_POLICY_PATH.is_file():
        try:
            existing = json.loads(FIREFOX_POLICY_PATH.read_text(encoding="utf-8"))
        except Exception:
            existing = None
        updated = remove_firefox_policy_entry(existing, str(SYSTEM_CA_PATH))
        if updated is not None:
            FIREFOX_POLICY_PATH.write_text(json.dumps(updated, indent=2) + "\n", encoding="utf-8")
            print(f"Cleaned {FIREFOX_POLICY_PATH}.")

    print("Uninstall complete.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Configure zero-port local HTTPS for Logic & Reading Lab")
    parser.add_argument("--mdns-name", type=str, default="games.local", help="mDNS hostname (default: games.local)")
    parser.add_argument("--certs-only", action="store_true", help="Only generate local TLS certs in .tls/ (no root needed)")
    parser.add_argument("--uninstall", action="store_true", help="Remove systemd service, system CA, and Firefox policy")
    args = parser.parse_args()

    if args.uninstall:
        _uninstall()
        return

    mdns_name = (args.mdns_name or "games.local").strip().rstrip(".") or "games.local"
    lan_ips = [ip for _, ip in play_home.detect_lan_ips()]

    if args.certs_only:
        ca_cert, server_cert, server_key = play_home.ensure_local_tls_certs(
            tls_dir=ROOT / ".tls",
            mdns_name=mdns_name,
            lan_ips=lan_ips,
        )
        print(f"Local TLS certificates ready:\n  CA:   {ca_cert}\n  Cert: {server_cert}\n  Key:  {server_key}")
        return

    if os.geteuid() != 0:
        print("Run with: sudo python3 setup_https.py", file=sys.stderr)
        sys.exit(1)

    user, uid, gid = _real_user_info()
    ca_cert, server_cert, server_key = play_home.ensure_local_tls_certs(
        tls_dir=ROOT / ".tls",
        mdns_name=mdns_name,
        lan_ips=lan_ips,
    )
    _chown_tree(ROOT / ".tls", uid, gid)
    print(f"Generated/verified TLS certs in {ROOT / '.tls'} (owned by {user}).")

    # 1. System trust store
    SYSTEM_CA_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ca_cert, SYSTEM_CA_PATH)
    SYSTEM_CA_PATH.chmod(0o644)
    if shutil.which("update-ca-certificates"):
        _run(["update-ca-certificates"])
    print(f"Installed local CA into {SYSTEM_CA_PATH}.")

    # 2. Firefox enterprise policy
    existing_policy: dict[str, Any] | None = None
    if FIREFOX_POLICY_PATH.is_file():
        try:
            loaded = json.loads(FIREFOX_POLICY_PATH.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                existing_policy = loaded
        except Exception:
            existing_policy = None
    merged_policy = merge_firefox_policy(existing_policy, str(SYSTEM_CA_PATH))
    FIREFOX_POLICY_PATH.parent.mkdir(parents=True, exist_ok=True)
    FIREFOX_POLICY_PATH.write_text(json.dumps(merged_policy, indent=2) + "\n", encoding="utf-8")
    FIREFOX_POLICY_PATH.chmod(0o644)
    print(f"Updated Firefox policy: {FIREFOX_POLICY_PATH}.")

    # 3. systemd service with CAP_NET_BIND_SERVICE
    python_bin = shutil.which("python3") or sys.executable
    unit_text = render_systemd_unit(ROOT, python_bin, user, mdns_name=mdns_name)
    SERVICE_PATH.write_text(unit_text, encoding="utf-8")
    SERVICE_PATH.chmod(0o644)
    if shutil.which("systemctl"):
        _run(["systemctl", "daemon-reload"])
        _run(["systemctl", "enable", SERVICE_NAME])
        _run(["systemctl", "restart", SERVICE_NAME])
    print(f"Enabled and started systemd service: {SERVICE_NAME}.")

    # 4. Firewall (only if UFW is active)
    _allow_ufw_ports()

    print("\n=== Ready! ===")
    print(f"Open: https://{mdns_name}   (no port needed, http://{mdns_name} redirects automatically)")
    print("Restart Firefox once so it picks up the new local CA policy.")
    print(f"\nOn iPad / iPhone (one-time trust):")
    print(f"  1. Open http://{mdns_name}/ca.crt in Safari and allow profile download")
    print("  2. Settings -> Profile Downloaded -> Install")
    print("  3. Settings -> General -> About -> Certificate Trust Settings -> enable Logic & Reading Lab Local CA")


if __name__ == "__main__":
    main()
