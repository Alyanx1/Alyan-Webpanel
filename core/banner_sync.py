#!/usr/bin/env python3
"""
Shared Per-User Dynamic SSH Handshake Banner Engine for Alyan Webpanel.
Used by both core/alyan-ctl (on config/account changes) and
services/guard/alyan-guard.py (in-memory tmpfs refresh with zero sshd reloads).
"""
from __future__ import annotations

import datetime as dt
import os
import re
import sqlite3
import subprocess
from pathlib import Path

ETC_DIR = Path("/etc/alyan")
BANNER_FILE = ETC_DIR / "banner.txt"
BANNER_STATIC_FILE = ETC_DIR / "banner-static.txt"
SSHD_BANNERS_CONF = ETC_DIR / "sshd-banners.conf"
SSHD_PERF_CONF = Path("/etc/ssh/sshd_config.d/98-alyan-perf.conf")
SSHD_MAIN_CONF = Path("/etc/ssh/sshd_config")
ALYAN_SSHD_SRC = Path("/usr/sbin/sshd")
ALYAN_SSHD_BIN = Path("/usr/local/sbin/alyan-sshd")
ALYAN_SSHD_CONF = ETC_DIR / "alyan_sshd_config"
ALYAN_SSHD_UNIT = Path("/etc/systemd/system/alyan-sshd.service")
TUNNEL_SHELL = Path("/usr/local/bin/alyan-tunnel-shell")
RUN_BANNER_DIR = Path("/run/alyan-banners")
BANNER_MODE_FILE = Path("/run/alyan-banner-mode")
TMPFILES_CONF = Path("/etc/tmpfiles.d/alyan-banners.conf")

OLD_STATIC_DEFAULT_BANNER = (
    "<font color='#ff2d2d'><b>⚡ ALYAN FLAME NETWORK ⚡</b></font><br>"
    "<font color='#ffb000'>Ultra-Low Latency SSH · WS (/alyan) · TLS 1.3</font><br>"
    "<font color='#9a94a6'>No Torrent · No Spam · Multi-Login Monitored</font>"
)

DEFAULT_DYNAMIC_BANNER = (
    '<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font><br>\n'
    '<font color="#ff2d2d">🔥 <b>ALYAN FLAME NETWORK</b> 🔥</font><br>\n'
    '<font color="#ffc400">👑 <b>PREMIUM HIGH-SPEED SERVER</b> 👑</font><br>\n'
    '<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font><br>\n'
    '<font color="#a8a2b0">👤 Account :</font> <font color="#ffffff"><b>{{USERNAME}}</b></font> <font color="#22c55e">[{{STATUS}}]</font><br>\n'
    '<font color="#a8a2b0">📦 Data Left :</font> <font color="#ffc400"><b>{{DATA_LEFT}}</b></font> <font color="#6e6977">(Used: {{DATA_USED}})</font><br>\n'
    '<font color="#a8a2b0">⏳ Remaining :</font> <font color="#22c55e"><b>{{TIME_LEFT}}</b></font><br>\n'
    '<font color="#a8a2b0">📅 Expiry :</font> <font color="#38bdf8">{{EXPIRY_DATE}}</font><br>\n'
    '<font color="#a8a2b0">📱 Devices :</font> <font color="#ff7a00"><b>{{DEVICES}}</b></font><br>\n'
    '<font color="#a8a2b0">🌍 Location :</font> <font color="#ffffff">{{SERVER_LOC}}</font><br>\n'
    '<font color="#ff5a00">─────── ⚠️ RULES ⚠️ ───────</font><br>\n'
    '<font color="#ff4d4d">🚫 No Torrent · No DDoS · No Carding</font><br>\n'
    '<font color="#ff4d4d">🚫 Max Device Limit Strictly Enforced</font><br>\n'
    '<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font>'
)

_LAST_USER_BANNERS: dict[str, str] = {}
_LAST_FALLBACK_TEXT: str | None = None
_LAST_MODE: str | None = None


def fmt_banner_bytes(num: int) -> str:
    val = max(0.0, float(num or 0))
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if val < 1024.0 or unit == "TB":
            if unit in ("B", "KB"):
                return f"{int(round(val))} {unit}"
            return f"{val:.2f} {unit}"
        val /= 1024.0
    return "0 B"


def _write_if_changed(path: Path, content: str, mode: int = 0o644) -> bool:
    try:
        if path.exists() and path.read_text(encoding="utf-8", errors="ignore") == content:
            return False
    except Exception:
        pass
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(content, encoding="utf-8")
    os.chmod(tmp, mode)
    os.replace(tmp, path)
    return True


def ensure_tunnel_shell() -> str:
    shell_script = (
        "#!/bin/sh\n"
        "# Safe tunnel-only SSH hold shell (no interactive bash command execution)\n"
        'if [ "${1:-}" = "-c" ]; then\n'
        '  echo "Tunnel-only SSH account (command execution disabled)."\n'
        "  exit 1\n"
        "fi\n"
        "trap 'exit 0' TERM INT HUP QUIT PIPE\n"
        "while :; do\n"
        "  sleep 3600 &\n"
        "  wait $!\n"
        "done\n"
        "exit 0\n"
    )
    _write_if_changed(TUNNEL_SHELL, shell_script, 0o755)
    shells_file = Path("/etc/shells")
    if shells_file.exists():
        cur = shells_file.read_text(encoding="utf-8", errors="ignore")
        add_lines = []
        for s in (str(TUNNEL_SHELL), "/bin/false"):
            if s not in cur.splitlines():
                add_lines.append(s)
        if add_lines:
            with shells_file.open("a", encoding="utf-8") as fh:
                fh.write("\n" + "\n".join(add_lines) + "\n")
    return str(TUNNEL_SHELL)


def _format_user_vars(
    row: dict | sqlite3.Row,
    online: int,
    server_domain: str,
    server_loc: str,
) -> dict[str, str]:
    r = dict(row)
    uname = str(r.get("username") or "")
    status_raw = str(r.get("status") or "active").lower()
    used_b = max(0, int(r.get("used_bytes") or 0))
    gb_lim = float(r.get("gb_limit") or 0)
    ip_lim = max(0, int(r.get("ip_limit") or 0))
    trial_exp = int(r.get("trial_exp") or 0)
    expiry_str = str(r.get("expiry") or "")
    now_wall = int(dt.datetime.now(dt.timezone.utc).timestamp())

    if status_raw != "active":
        status_label = "DISABLED"
    elif trial_exp > 0:
        status_label = "QUICK TRIAL"
    else:
        status_label = "ACTIVE"

    if gb_lim > 0:
        lim_b = int(round(gb_lim * 1073741824))
        left_b = max(0, lim_b - used_b)
        data_left = fmt_banner_bytes(left_b)
        data_limit = f"{gb_lim:.2f} GB" if gb_lim % 1 else f"{int(gb_lim)} GB"
    else:
        data_left = "Unlimited"
        data_limit = "Unlimited"

    data_used = fmt_banner_bytes(used_b)

    if trial_exp > 0:
        rem_sec = max(0, trial_exp - now_wall)
        if rem_sec <= 0:
            time_left = "Expired"
        elif rem_sec < 3600:
            mins = max(1, (rem_sec + 59) // 60)
            time_left = f"{mins} Minute" + ("s" if mins != 1 else "")
        else:
            hrs, rem_m = divmod((rem_sec + 59) // 60, 60)
            time_left = f"{hrs}h {rem_m}m" if rem_m else f"{hrs} Hour" + ("s" if hrs != 1 else "")
        exp_dt = dt.datetime.fromtimestamp(trial_exp)
        exp_display = f"Today {exp_dt.strftime('%H:%M')}" if exp_dt.date() == dt.date.today() else exp_dt.strftime("%Y-%m-%d %H:%M")
    else:
        exp_display = expiry_str or "Unlimited"
        try:
            days_left = (dt.date.fromisoformat(expiry_str) - dt.date.today()).days
            if days_left < 0:
                time_left = "Expired"
            elif days_left == 0:
                time_left = "Expires Today"
            elif days_left == 1:
                time_left = "1 Day"
            else:
                time_left = f"{days_left} Days"
        except Exception:
            time_left = "Active"

    devices = f"{max(0, int(online))} / {ip_lim}" if ip_lim > 0 else f"{max(0, int(online))} / Unlimited"

    return {
        "{{USERNAME}}": uname,
        "{{STATUS}}": status_label,
        "{{DATA_LEFT}}": data_left,
        "{{DATA_USED}}": data_used,
        "{{DATA_LIMIT}}": data_limit,
        "{{TIME_LEFT}}": time_left,
        "{{EXPIRY_DATE}}": exp_display,
        "{{DEVICES}}": devices,
        "{{SERVER_DOMAIN}}": server_domain or "localhost",
        "{{SERVER_LOC}}": server_loc or "Cloud Edge",
    }


def render_banner_for_user(
    template: str,
    row: dict | sqlite3.Row,
    online: int,
    server_domain: str,
    server_loc: str,
    dynamic_enabled: bool = True,
) -> str:
    txt = str(template or "").replace("\r\n", "\n")
    if dynamic_enabled:
        vars_map = _format_user_vars(row, online, server_domain, server_loc)
        for k, v in vars_map.items():
            txt = txt.replace(k, v)
    return txt


def render_fallback_banner(template: str, server_domain: str, server_loc: str) -> str:
    txt = str(template or "").replace("\r\n", "\n")
    fallbacks = {
        "{{USERNAME}}": "Member",
        "{{STATUS}}": "ACTIVE",
        "{{DATA_LEFT}}": "VIP Quota",
        "{{DATA_USED}}": "Live",
        "{{DATA_LIMIT}}": "Active",
        "{{TIME_LEFT}}": "Valid",
        "{{EXPIRY_DATE}}": "Active",
        "{{DEVICES}}": "Monitored",
        "{{SERVER_DOMAIN}}": server_domain or "localhost",
        "{{SERVER_LOC}}": server_loc or "Cloud Edge",
    }
    for k, v in fallbacks.items():
        txt = txt.replace(k, v)
    return txt


def patch_dropbear_ident() -> bool:
    """Brand Dropbear binary to emit exact SSH-2.0-Alyan_Server identification."""
    db_path = Path("/usr/sbin/dropbear")
    if not db_path.exists():
        return False
    try:
        raw = db_path.read_bytes()
        target = b"SSH-2.0-Alyan_Server"
        def _repl(m):
            old = m.group(0)
            return target + b"\x00" * (len(old) - len(target)) if len(target) <= len(old) else old
        patched, cnt = re.subn(rb"SSH-2\.0-(?:dropbear_[^\r\n\x00]+|ALYAN_Server)", _repl, raw)
        if cnt > 0 and patched != raw:
            tmp = db_path.with_suffix(".tmp")
            tmp.write_bytes(patched)
            os.chmod(tmp, 0o755)
            os.replace(tmp, db_path)
            return True
    except Exception:
        pass
    return False


def ensure_patched_alyan_sshd() -> bool:
    """Create dedicated /usr/local/sbin/alyan-sshd emitting pure SSH-2.0-Alyan_Server."""
    if not ALYAN_SSHD_SRC.exists():
        return False
    src_raw = ALYAN_SSHD_SRC.read_bytes()
    brand = b"Alyan_Server"
    def _repl(m):
        old = m.group(0)
        return brand + b"\x00" * (len(old) - len(brand)) if len(brand) <= len(old) else old
    patched, _ = re.subn(rb"OpenSSH_\d+\.[0-9A-Za-z._-]+(?: [^\r\n\x00]+)?(?=\x00)", _repl, src_raw)
    if ALYAN_SSHD_BIN.exists():
        try:
            if ALYAN_SSHD_BIN.read_bytes() == patched:
                return False
        except Exception:
            pass
    ALYAN_SSHD_BIN.parent.mkdir(parents=True, exist_ok=True)
    tmp = ALYAN_SSHD_BIN.with_suffix(".tmp")
    tmp.write_bytes(patched)
    os.chmod(tmp, 0o755)
    os.replace(tmp, ALYAN_SSHD_BIN)
    return True


def ensure_openssh_banner_infra() -> bool:
    """Install high-concurrency sshd + dedicated alyan-sshd (127.0.0.1:2222) + Match User blocks."""
    changed = False
    _write_if_changed(
        TMPFILES_CONF,
        "d /run/alyan-banners 0755 root root -\n",
        0o644,
    )
    RUN_BANNER_DIR.mkdir(parents=True, exist_ok=True)
    os.chmod(RUN_BANNER_DIR, 0o755)

    patch_dropbear_ident()
    bin_changed = ensure_patched_alyan_sshd()
    if bin_changed:
        changed = True

    perf_cfg = (
        "# Managed by Alyan Webpanel — OpenSSH Wire-Speed Tunnel Tuning\n"
        "MaxStartups 500:30:1000\n"
        "MaxSessions 200\n"
        "Compression no\n"
        "UseDNS no\n"
        "GSSAPIAuthentication no\n"
        "AllowTcpForwarding yes\n"
        "PermitTunnel yes\n"
        "TCPKeepAlive yes\n"
        "ClientAliveInterval 10\n"
        "ClientAliveCountMax 2\n"
    )
    if _write_if_changed(SSHD_PERF_CONF, perf_cfg, 0o644):
        changed = True

    if SSHD_MAIN_CONF.exists():
        raw = SSHD_MAIN_CONF.read_text(encoding="utf-8", errors="ignore")
        cleaned_lines = [
            ln for ln in raw.splitlines()
            if not re.match(r"^\s*#?\s*Banner\s+", ln)
            and "/etc/alyan/sshd-banners.conf" not in ln
        ]
        desired = (
            "\n".join(cleaned_lines).rstrip()
            + "\nBanner /etc/alyan/banner-static.txt\nInclude /etc/alyan/sshd-banners.conf\n"
        )
        if raw != desired:
            backup = Path("/etc/ssh/sshd_config.alyan-bak")
            if not backup.exists():
                backup.write_text(raw, encoding="utf-8")
            SSHD_MAIN_CONF.write_text(desired, encoding="utf-8")
            changed = True

    # Dedicated local tunnel OpenSSH instance (127.0.0.1:2222 -> pure SSH-2.0-Alyan_Server)
    host_keys = [
        k for k in (
            "/etc/ssh/ssh_host_ed25519_key",
            "/etc/ssh/ssh_host_ecdsa_key",
            "/etc/ssh/ssh_host_rsa_key",
        )
        if Path(k).exists()
    ]
    hk_lines = "\n".join(f"HostKey {k}" for k in host_keys)
    alyan_sshd_cfg = (
        "# Auto-generated by Alyan Webpanel — Dedicated Tunnel OpenSSH (SSH-2.0-Alyan_Server)\n"
        "Port 2222\n"
        "ListenAddress 127.0.0.1\n"
        f"{hk_lines}\n"
        "PermitRootLogin no\n"
        "UsePAM yes\n"
        "PasswordAuthentication yes\n"
        "KbdInteractiveAuthentication no\n"
        "AllowTcpForwarding yes\n"
        "PermitTunnel yes\n"
        "X11Forwarding no\n"
        "LoginGraceTime 20\n"
        "MaxStartups 500:30:1000\n"
        "MaxSessions 200\n"
        "Compression no\n"
        "UseDNS no\n"
        "GSSAPIAuthentication no\n"
        "TCPKeepAlive yes\n"
        "ClientAliveInterval 10\n"
        "ClientAliveCountMax 2\n"
        "PrintMotd no\n"
        "PrintLastLog no\n"
        "Banner /etc/alyan/banner-static.txt\n"
        "Include /etc/alyan/sshd-banners.conf\n"
    )
    if _write_if_changed(ALYAN_SSHD_CONF, alyan_sshd_cfg, 0o644):
        changed = True

    unit_txt = (
        "[Unit]\n"
        "Description=Alyan Dedicated Tunnel SSHD (SSH-2.0-Alyan_Server + Per-User Banners)\n"
        "After=network.target ssh.service\n"
        "\n"
        "[Service]\n"
        "ExecStartPre=/usr/local/sbin/alyan-sshd -t -f /etc/alyan/alyan_sshd_config\n"
        "ExecStart=/usr/local/sbin/alyan-sshd -D -f /etc/alyan/alyan_sshd_config\n"
        "ExecReload=/bin/kill -HUP $MAINPID\n"
        "Restart=always\n"
        "RestartSec=1\n"
        "LimitNOFILE=1048576\n"
        "\n"
        "[Install]\n"
        "WantedBy=multi-user.target\n"
    )
    unit_changed = _write_if_changed(ALYAN_SSHD_UNIT, unit_txt, 0o644)
    if unit_changed:
        changed = True
        subprocess.run(["systemctl", "daemon-reload"], stderr=subprocess.DEVNULL)
        subprocess.run(["systemctl", "enable", "alyan-sshd"], stderr=subprocess.DEVNULL)

    return changed


def sync_dynamic_banners(
    rows: list[dict | sqlite3.Row],
    settings_map: dict[str, str],
    ssh_live: dict | None = None,
    write_sshd_conf: bool = True,
    reload_sshd_on_change: bool = True,
) -> None:
    """
    Sync:
      - /etc/alyan/banner-static.txt & /etc/alyan/banner.txt (old/static fallback banner)
      - /run/alyan-banners/<user>.txt (only for selected users when dynamic mode is ON)
      - /run/alyan-banner-mode ('dynamic' if enabled and >=1 user selected, else 'static')
      - /etc/alyan/sshd-banners.conf (Match User blocks ONLY for selected dynamic users)
    """
    global _LAST_FALLBACK_TEXT, _LAST_MODE

    ETC_DIR.mkdir(parents=True, exist_ok=True)
    RUN_BANNER_DIR.mkdir(parents=True, exist_ok=True)

    template = settings_map.get("banner") or DEFAULT_DYNAMIC_BANNER
    static_tpl = settings_map.get("banner_static") or OLD_STATIC_DEFAULT_BANNER
    dynamic_enabled = str(settings_map.get("banner_dynamic", "1")).strip() != "0"
    server_domain = str(settings_map.get("domain", "localhost") or "localhost")
    server_loc = str(settings_map.get("location", "Cloud Edge") or "Cloud Edge")

    static_txt = str(static_tpl).replace("\r\n", "\n")
    if _LAST_FALLBACK_TEXT != static_txt or not BANNER_STATIC_FILE.exists() or not BANNER_FILE.exists():
        _write_if_changed(BANNER_STATIC_FILE, static_txt, 0o644)
        _write_if_changed(BANNER_FILE, static_txt, 0o644)
        _LAST_FALLBACK_TEXT = static_txt

    valid_usernames: set[str] = set()
    live_map = ssh_live or {}
    if dynamic_enabled:
        for row in rows:
            rd = dict(row)
            uname = str(rd.get("username") or "").strip()
            if not uname or not re.match(r"^[A-Za-z0-9_-]{1,32}$", uname):
                continue
            if not int(rd.get("dynamic_banner") or 0):
                continue
            valid_usernames.add(uname)
            online = int((live_map.get(uname) or {}).get("online", 0))
            rendered = render_banner_for_user(
                template, rd, online, server_domain, server_loc, dynamic_enabled=True
            )
            if _LAST_USER_BANNERS.get(uname) != rendered or not (RUN_BANNER_DIR / f"{uname}.txt").exists():
                _write_if_changed(RUN_BANNER_DIR / f"{uname}.txt", rendered, 0o644)
                _LAST_USER_BANNERS[uname] = rendered

    mode_val = "dynamic" if (dynamic_enabled and bool(valid_usernames)) else "static"
    if _LAST_MODE != mode_val or not BANNER_MODE_FILE.exists():
        _write_if_changed(BANNER_MODE_FILE, mode_val + "\n", 0o644)
        _LAST_MODE = mode_val

    # Remove stale files for deleted/unselected users or disabled dynamic mode
    try:
        for p in RUN_BANNER_DIR.glob("*.txt"):
            if p.stem not in valid_usernames:
                p.unlink(missing_ok=True)
                _LAST_USER_BANNERS.pop(p.stem, None)
    except Exception:
        pass

    if write_sshd_conf:
        infra_changed = ensure_openssh_banner_infra()
        if dynamic_enabled and valid_usernames:
            lines = [
                "# Auto-generated by Alyan Dynamic SSH Banner Engine. Do not edit by hand.",
            ]
            for uname in sorted(valid_usernames):
                lines.append(f"Match User {uname}")
                lines.append(f"    Banner {RUN_BANNER_DIR / f'{uname}.txt'}")
            conf_txt = "\n".join(lines) + "\n"
        else:
            conf_txt = "# Dynamic per-user SSH banners disabled or 0 users selected (using static banner)\n"

        conf_changed = _write_if_changed(SSHD_BANNERS_CONF, conf_txt, 0o644)
        need_ensure_running = (
            mode_val == "dynamic"
            and ALYAN_SSHD_BIN.exists()
            and ALYAN_SSHD_CONF.exists()
            and subprocess.run(["systemctl", "is-active", "--quiet", "alyan-sshd"]).returncode != 0
        )
        if reload_sshd_on_change and (infra_changed or conf_changed or need_ensure_running):
            test = subprocess.run(["sshd", "-t"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if test.returncode == 0:
                subprocess.run(["systemctl", "reload", "ssh"], stderr=subprocess.DEVNULL)
                subprocess.run(["systemctl", "reload", "sshd"], stderr=subprocess.DEVNULL)
            if ALYAN_SSHD_BIN.exists() and ALYAN_SSHD_CONF.exists():
                t2 = subprocess.run(
                    [str(ALYAN_SSHD_BIN), "-t", "-f", str(ALYAN_SSHD_CONF)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                if t2.returncode == 0:
                    if subprocess.run(["systemctl", "is-active", "--quiet", "alyan-sshd"]).returncode == 0 and not infra_changed:
                        subprocess.run(["systemctl", "reload", "alyan-sshd"], stderr=subprocess.DEVNULL)
                    else:
                        subprocess.run(["systemctl", "restart", "alyan-sshd"], stderr=subprocess.DEVNULL)
