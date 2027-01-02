#!/usr/bin/env python3
"""
Alyan Webpanel — Real-Time SSH Quota, Exact Real-IP & Multi-Device Session Enforcer (alyan-guard)
Continuously monitors SSH/Dropbear/WS-Proxy (/alyan):
  1. Correlates Dropbear (-E short-iso journal) & OpenSSH PIDs -> Username -> Exact Real Client IP.
  2. Counts real-time SSH per-user bytes into SQLite.
  3. Strictly enforces GB quotas, expiry dates, and user limits (auto-disabling violating accounts).
  4. Writes /run/alyan-live.json every 0.5s for ultra-fast Webpanel sync.
"""
import datetime as dt
import hmac
import ipaddress
import json
import os
import re
import socket
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

_core_dir = Path(__file__).resolve().parents[2] / "core"
if (_core_dir / "banner_sync.py").exists():
    sys.path.insert(0, str(_core_dir))
elif Path("/opt/alyan/core").exists():
    sys.path.insert(0, "/opt/alyan/core")
import banner_sync
import bw_guard
import geo_db
import license_guard
import qos_sync

DB_PATH = Path("/var/lib/alyan/alyan.db")
WSD_STATE = Path("/run/alyan-wsd-sessions.json")
GEO_BAN_FILE = Path("/run/alyan-geo-bans.json")
XRAY_RELAY_CTRL_URL = "http://127.0.0.1:20100/kick"
GEO_LOCK = threading.Lock()
GEO_RUNTIME_CACHE: dict = {"mtime_ns": 0, "checked_mono": 0.0, "enabled": False, "bans": {}}
GEO_BAN_HITS: dict[str, int] = {}
GEO_ALERT_SENT: dict[str, float] = {}
GEO_PREV_ACTIVE_BANS: set[str] = set()
GEO_NFT_INIT = False
HAPROXY_SOCK = Path("/run/haproxy/admin.sock")
LIVE_OUT = Path("/run/alyan-live.json")
ZIVPN_SECRET_FILE = Path("/etc/zivpn/.api_secret")
ZIVPN_AUTH_CACHE_FILE = Path("/run/alyan-zivpn-auth.json")
ZIVPN_TS_PORT = 5668
ZIVPN_AUTH_PORT = 5669
ZIVPN_LOCK = threading.Lock()
ZIVPN_AUTH_STATE: dict = {"mtime": 0, "secret": "", "users": {}}
ZIVPN_CLIENT_IPS: dict[str, dict[str, float]] = {}
ZIVPN_ONLINE_MAP: dict[str, int] = {}
ZIVPN_BPS_MAP: dict[str, int] = {}
ZIVPN_LAST_ONLINE: dict[str, int] = {}
ZIVPN_LAST_POLL_MONO: float = 0.0

MANAGED_SERVICES = [
    ("haproxy",     "HAProxy Flame Router", "Public 80 / 443 Multiplexer"),
    ("nginx",       "Nginx Router & TLS",   "ACME & Panel HTTPS"),
    ("dropbear",    "Dropbear SSH",         "Direct Tunnel Ports 109 / 143"),
    ("alyan-wsd",   "Alyan WS-Proxy",       "GET /alyan 101 + Real-IP Bridge"),
    ("xray",          "Xray-Core Multi-Engine", "VLESS · VMess · Trojan · XHTTP"),
    ("alyan-guard",   "Alyan Guard",          "GB Quota · Expiry · IP Enforcer"),
    ("alyan-bot",     "Telegram Bot",         "Full User & Server Control"),
    ("alyan-mtproto", "Telegram MTProxy",     "Fake-TLS MTProto Proxy"),
    ("alyan-zivpn",   "ZiVPN UDP Engine",     "UDP 5667 · Hop 6000-19999"),
    ("alyan-panel",   "Alyan Webpanel",       "FastAPI Command Deck"),
]

HIST = {"cpu": [], "ram": [], "rx": [], "tx": []}
LAST_CPU = None
CPU_EMA = None
LAST_NET = None
CACHED_SERVICES: list[dict] = []
CYCLE_TICK = 0

PID_AUTH_CACHE: dict[int, str] = {}
PORT_TO_USER: dict[str, str] = {}
WSD_PORT_LAST_BYTES: dict[str, int] = {}
PID_LAST_IO_BYTES: dict[int, int] = {}

SSH_IP_STRIKES: dict[str, int] = {}
SSH_LAST_FLUSH: dict[str, tuple[int, bool]] = {}
XRAY_LAST_FLUSH: dict[str, tuple[int, bool]] = {}
LAST_SPEED_TS: float = 0.0
SSH_SPEED_EMA: dict[str, float] = {}
XRAY_SPEED_EMA: dict[str, float] = {}
MTP_SPEED_EMA: dict[str, float] = {}
MTP_PREV_OCTETS: dict[str, int] = {}
MTP_INVOCATION: str = ""
MTP_METRICS_CURR: dict[str, int] = {}
MTP_METRICS_RE = re.compile(r'^mtprotoproxy_(user_connects_curr|user_octets)\{user="([^"]+)"\}\s+([0-9]+(?:\.[0-9]+)?)$')


def _poll_mtproto_metrics() -> tuple[dict[str, int], dict[str, int]]:
    global MTP_INVOCATION, MTP_METRICS_CURR
    try:
        inv = subprocess.check_output(
            ["systemctl", "show", "-p", "InvocationID", "--value", "alyan-mtproto"],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=1.5,
        ).strip()
        if inv and inv != MTP_INVOCATION:
            MTP_INVOCATION = inv
            MTP_PREV_OCTETS.clear()
        with urllib.request.urlopen("http://127.0.0.1:9785/", timeout=1.0) as resp:
            txt = resp.read().decode("utf-8", "ignore")
    except Exception:
        MTP_METRICS_CURR = {}
        return {}, {}

    curr_map: dict[str, int] = {}
    deltas: dict[str, int] = {}
    for ln in txt.splitlines():
        m = MTP_METRICS_RE.match(ln.strip())
        if not m:
            continue
        metric, uid, raw_val = m.group(1), m.group(2), int(float(m.group(3)))
        if uid == "_idle":
            continue
        if metric == "user_connects_curr":
            curr_map[uid] = raw_val
        elif metric == "user_octets":
            prev = MTP_PREV_OCTETS.get(uid)
            MTP_PREV_OCTETS[uid] = raw_val
            if prev is not None and raw_val >= prev:
                d = raw_val - prev
                if d > 0:
                    deltas[uid] = d
    MTP_METRICS_CURR = curr_map
    return curr_map, deltas


def _smooth_bps(cache: dict[str, float], key: str, delta_b: int, dt_s: float) -> int:
    inst = max(0.0, float(delta_b)) / max(0.3, dt_s)
    prev = cache.get(key, 0.0)
    ema = (0.55 * inst) + (0.45 * prev)
    if inst == 0.0 and ema < 128.0:
        ema = 0.0
    cache[key] = ema
    return int(ema)


def _track_last_online(
    conn: sqlite3.Connection,
    table: str,
    pk_col: str,
    pk_val: str,
    row: sqlite3.Row,
    is_online: bool,
    seen_ts: int,
    flush_cache: dict[str, tuple[int, bool]],
) -> int:
    """Record exact online/disconnect timestamps without per-tick SQLite write thrashing."""
    has_col = "last_online" in row.keys()
    db_ts = int(row["last_online"] or 0) if has_col else 0
    prev_ts, prev_on = flush_cache.get(pk_val, (db_ts, False))
    eff_ts = max(db_ts, prev_ts)
    flush_needed = False
    if is_online:
        eff_ts = max(eff_ts, seen_ts)
        if not prev_on or (eff_ts - prev_ts) >= 30:
            flush_needed = True
    elif prev_on:
        if seen_ts > 0:
            eff_ts = max(eff_ts, seen_ts)
        flush_needed = True
    if flush_needed and has_col:
        conn.execute(f"UPDATE {table} SET last_online = ? WHERE {pk_col} = ?", (eff_ts, pk_val))
        flush_cache[pk_val] = (eff_ts, is_online)
    elif is_online != prev_on or pk_val not in flush_cache:
        flush_cache[pk_val] = (prev_ts, is_online)
    return eff_ts

XRAY_BIN = Path("/usr/local/bin/xray")
XRAY_ACCESS_LOG = Path("/var/log/xray/access.log")
MTPROTO_CONF = Path("/etc/alyan/mtproto.json")
XRAY_LAST_OFFSET = 0
XRAY_LOG_INODE: int | None = None
XRAY_LOG_STARTED = False
_MAX_READ_BYTES = 4 * 1024 * 1024
_MAX_LINE = 2048

# email -> {ip: [last_accept, last_seen]}
XRAY_RECENT_IPS: dict[str, dict[str, list[float]]] = {}
XRAY_LAST_BYTES: dict[str, int] = {}
XRAY_IP_STRIKES: dict[str, int] = {}

ONLINE_WINDOW = 10.0      # 10s: Snappy offline detection without flapping
RETAIN_WINDOW = 600.0     # Retain newest IP up to 10m so idle tunnels recover instantly

XRAY_LINE_RE = re.compile(
    r"(?:from\s+|tcp:|udp:)?\[?(?P<ip>[0-9a-fA-F.:]+)\]?:\d+\s+accepted\s+.*email:\s*(?P<email>\S+)",
    re.IGNORECASE,
)


def _read_new_xray_lines() -> list[str]:
    global XRAY_LAST_OFFSET, XRAY_LOG_STARTED, XRAY_LOG_INODE
    if not XRAY_ACCESS_LOG.exists():
        return []
    try:
        with open(XRAY_ACCESS_LOG, "rb") as fh:
            stat = os.fstat(fh.fileno())
            size, ino = stat.st_size, stat.st_ino
            if not XRAY_LOG_STARTED:
                XRAY_LOG_STARTED = True
                XRAY_LAST_OFFSET = size
                XRAY_LOG_INODE = ino
                return []
            if size < XRAY_LAST_OFFSET or (XRAY_LOG_INODE is not None and ino != XRAY_LOG_INODE):
                XRAY_LAST_OFFSET = 0
            XRAY_LOG_INODE = ino
            fh.seek(XRAY_LAST_OFFSET)
            raw = fh.read(_MAX_READ_BYTES)
            XRAY_LAST_OFFSET = fh.tell()
            skipped = False
            if len(raw) >= _MAX_READ_BYTES:
                fh.seek(0, os.SEEK_END)
                end = fh.tell()
                XRAY_LAST_OFFSET = end
                skipped = True
    except OSError:
        return []

    if raw and not raw.endswith(b"\n"):
        cut = raw.rfind(b"\n")
        remainder = len(raw) if cut == -1 else len(raw) - (cut + 1)
        raw = b"" if cut == -1 else raw[:cut + 1]
        if not skipped:
            XRAY_LAST_OFFSET -= remainder
    return raw.decode("utf-8", "ignore").splitlines()

DROPBEAR_AUTH_RE = re.compile(
    r"(?:dropbear\[(\d+)\]|\[(\d+)\]).*?(?:Password|Pubkey) auth succeeded for '([^']+)'",
    re.IGNORECASE,
)
SSHD_AUTH_RE = re.compile(
    r"sshd(?:-session)?\[(\d+)\]:\s+Accepted\s+\S+\s+for\s+(\S+)\s+from",
    re.IGNORECASE,
)


def db_conn():
    conn = sqlite3.connect(str(DB_PATH), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


def clean_public_ip(raw_token: str) -> str | None:
    """Extract and validate a clean IP address (without :port), ignoring loopback/unspecified."""
    s = (raw_token or "").strip()
    if not s:
        return None
    if s.startswith("["):
        end = s.find("]")
        if end == -1:
            return None
        cand = s[1:end]
    elif s.count(":") == 1:
        cand = s.split(":", 1)[0]
    else:
        cand = s
        try:
            ipaddress.ip_address(cand)
        except ValueError:
            if ":" in cand:
                cand = cand.rsplit(":", 1)[0]
    if cand.lower().startswith("::ffff:"):
        cand = cand[7:]
    try:
        ip_obj = ipaddress.ip_address(cand)
        if ip_obj.is_loopback or ip_obj.is_unspecified or ip_obj.is_link_local:
            return None
        return str(ip_obj)
    except ValueError:
        return None


def read_cpu_pct() -> int:
    global LAST_CPU, CPU_EMA
    try:
        parts = [int(x) for x in Path("/proc/stat").read_text().splitlines()[0].split()[1:9]]
        idle = parts[3] + parts[4]
        total = sum(parts)
        if LAST_CPU is None:
            LAST_CPU = (idle, total)
            CPU_EMA = 6.0
            return 6
        d_idle = idle - LAST_CPU[0]
        d_tot = max(1, total - LAST_CPU[1])
        LAST_CPU = (idle, total)
        raw = max(1.0, min(99.0, (1.0 - d_idle / d_tot) * 100.0))
        if CPU_EMA is None:
            CPU_EMA = raw
        else:
            # 0.5s ticks: alpha = 0.25 gives a smooth ~2s moving average (prevents 100ms spikes)
            CPU_EMA = (0.25 * raw) + (0.75 * CPU_EMA)
        return max(1, min(99, int(round(CPU_EMA))))
    except Exception:
        return 5


def read_ram_pct() -> int:
    try:
        vals = {}
        for ln in Path("/proc/meminfo").read_text().splitlines():
            if ":" in ln:
                k, v = ln.split(":", 1)
                vals[k.strip()] = int(v.strip().split()[0])
        tot = max(1, vals.get("MemTotal", 1))
        avail = vals.get("MemAvailable", vals.get("MemFree", 0))
        return max(1, min(99, int(round(((tot - avail) / tot) * 100))))
    except Exception:
        return 18


def read_net_rates(iface: str):
    global LAST_NET
    now = time.monotonic()
    rx_tot, tx_tot = 0, 0
    try:
        for ln in Path("/proc/net/dev").read_text().splitlines()[2:]:
            if ":" not in ln:
                continue
            name, rest = ln.split(":", 1)
            name = name.strip()
            if name == "lo":
                continue
            cols = rest.split()
            if name == iface or rx_tot == 0:
                rx_tot = int(cols[0])
                tx_tot = int(cols[8])
                if name == iface:
                    break
    except Exception:
        pass
    if LAST_NET is None:
        LAST_NET = (now, rx_tot, tx_tot)
        return 0.0, 0.0, rx_tot, tx_tot
    dt_s = max(0.35, now - LAST_NET[0])
    rx_bps = max(0.0, (rx_tot - LAST_NET[1]) / dt_s)
    tx_bps = max(0.0, (tx_tot - LAST_NET[2]) / dt_s)
    LAST_NET = (now, rx_tot, tx_tot)
    return rx_bps, tx_bps, rx_tot, tx_tot


def fmt_mem(mem_bytes: int) -> str:
    if mem_bytes <= 0 or mem_bytes >= (1 << 60):
        return "—"
    mb = mem_bytes / 1048576.0
    return f"{mb / 1024.0:.2f} GB" if mb >= 1024 else f"{mb:.2f} MB"


def fmt_mono_uptime(enter_usec: int) -> str:
    if enter_usec <= 0:
        return "—"
    try:
        secs = max(0, (int(time.monotonic() * 1_000_000) - enter_usec) // 1_000_000)
        d, rem = divmod(secs, 86400)
        h, rem = divmod(rem, 3600)
        m, _ = divmod(rem, 60)
        if d > 0:
            return f"{d}d {h}h"
        if h > 0:
            return f"{h}h {m}m"
        return f"{m}m"
    except Exception:
        return "—"


def collect_services_fast() -> list[dict]:
    units = [f"{u}.service" for u, _, _ in MANAGED_SERVICES]
    props: dict[str, dict[str, str]] = {u: {} for u, _, _ in MANAGED_SERVICES}
    try:
        out = subprocess.check_output(
            [
                "systemctl",
                "show",
                *units,
                "--property=Id,ActiveState,MemoryCurrent,ActiveEnterTimestampMonotonic",
            ],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=3.0,
        )
        for block in out.strip().split("\n\n"):
            kv = {}
            for ln in block.splitlines():
                if "=" in ln:
                    k, v = ln.split("=", 1)
                    kv[k] = v
            raw_id = kv.get("Id", "")
            if raw_id.endswith(".service"):
                cur_id = raw_id[:-8]
                if cur_id in props:
                    props[cur_id] = kv
    except Exception:
        pass

    result = []
    for unit_id, name, desc in MANAGED_SERVICES:
        kv = props.get(unit_id, {})
        active = kv.get("ActiveState", "") == "active"
        mem_raw = kv.get("MemoryCurrent", "0")
        enter_raw = kv.get("ActiveEnterTimestampMonotonic", "0")
        try:
            mem_b = int(mem_raw) if mem_raw.isdigit() else 0
        except ValueError:
            mem_b = 0
        try:
            enter_u = int(enter_raw) if enter_raw.isdigit() else 0
        except ValueError:
            enter_u = 0
        result.append(
            {
                "id": unit_id,
                "name": name,
                "desc": desc,
                "status": "running" if active else "stopped",
                "mem": fmt_mem(mem_b) if active else "—",
                "uptime": fmt_mono_uptime(enter_u) if active else "—",
            }
        )
    return result


def query_haproxy_sessions() -> dict[str, str]:
    loop_port_to_ip: dict[str, str] = {}

    if not HAPROXY_SOCK.exists():
        return loop_port_to_ip

    try:
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.settimeout(1.5)
        s.connect(str(HAPROXY_SOCK))
        s.sendall(b"show sess all\n")
        chunks = []
        while True:
            data = s.recv(65536)
            if not data:
                break
            chunks.append(data)
        s.close()
        raw = b"".join(chunks).decode("utf-8", errors="ignore")

        blocks = re.split(r"(?=^0x[0-9a-fA-F]+:)", raw, flags=re.MULTILINE)
        parsed_blocks: list[tuple[str, str, str, list[str]]] = []
        tls_loop_map: dict[str, str] = {}

        for blk in blocks:
            if not blk.strip():
                continue
            m_src = re.search(r"\b(?:source|src)=([^\s]+)", blk)
            m_be = re.search(r"\b(?:backend|be)=([^\s\(]+)", blk)
            if not m_src or not m_be:
                continue
            src_tok = m_src.group(1).strip()
            be_name = m_be.group(1).strip()
            lports = [
                m.group(1)
                for m in re.finditer(r"127\.0\.0\.1:(\d+)", blk)
                if m.group(1) not in ("109", "143", "22", "2222", "2095", "4443", "8880", "8884", "8443")
            ]
            src_port = src_tok.rsplit(":", 1)[-1] if ":" in src_tok else ""
            c_ip = clean_public_ip(src_tok)
            if be_name == "be_tls_loop" and c_ip:
                for lp in lports:
                    tls_loop_map[lp] = c_ip
            parsed_blocks.append((src_tok, src_port, be_name, lports))

        for src_tok, src_port, be_name, lports in parsed_blocks:
            client_ip = clean_public_ip(src_tok)
            if not client_ip and src_tok.startswith("127.0.0.1:") and src_port in tls_loop_map:
                client_ip = tls_loop_map[src_port]
            if not client_ip:
                continue

            if be_name == "be_tls_loop":
                for lp in lports:
                    tls_loop_map[lp] = client_ip

            if be_name in ("be_ssh_dropbear", "be_ssh_openssh", "be_dropbear"):
                for lp in lports:
                    loop_port_to_ip[lp] = client_ip
                if not lports:
                    loop_port_to_ip[f" fallback_{client_ip}"] = client_ip
    except Exception:
        pass

    return loop_port_to_ip


def refresh_ssh_auth_cache():
    try:
        out = subprocess.check_output(
            [
                "journalctl",
                "-u", "dropbear",
                "-u", "ssh",
                "-u", "sshd",
                "-u", "alyan-sshd",
                "--since", "1 hour ago",
                "-n", "200",
                "--no-pager",
                "-o", "cat",
            ],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=2.5,
        )
        for ln in out.splitlines():
            m = DROPBEAR_AUTH_RE.search(ln)
            if m:
                pid_str = m.group(1) or m.group(2)
                if pid_str:
                    PID_AUTH_CACHE[int(pid_str)] = m.group(3)
                continue
            m2 = SSHD_AUTH_RE.search(ln)
            if m2:
                PID_AUTH_CACHE[int(m2.group(1))] = m2.group(2)
    except Exception:
        pass


def resolve_sshd_proc_user(pid: int, managed_users: set[str]) -> str | None:
    for check_pid in (pid,):
        try:
            cmdline = Path(f"/proc/{check_pid}/cmdline").read_bytes().replace(b"\x00", b" ").decode("utf-8", errors="ignore")
            m = re.search(r"sshd(?:-session)?:\s*([a-zA-Z0-9_\-\.]+)", cmdline)
            if m and m.group(1) in managed_users:
                return m.group(1)
        except Exception:
            pass
    try:
        status_txt = Path(f"/proc/{pid}/status").read_text(encoding="utf-8", errors="ignore")
        for ln in status_txt.splitlines():
            if ln.startswith("PPid:"):
                ppid = int(ln.split(":", 1)[1].strip())
                if ppid > 1:
                    if ppid in PID_AUTH_CACHE and PID_AUTH_CACHE[ppid] in managed_users:
                        return PID_AUTH_CACHE[ppid]
                    cmdline = Path(f"/proc/{ppid}/cmdline").read_bytes().replace(b"\x00", b" ").decode("utf-8", errors="ignore")
                    m = re.search(r"sshd(?:-session)?:\s*([a-zA-Z0-9_\-\.]+)", cmdline)
                    if m and m.group(1) in managed_users:
                        return m.group(1)
    except Exception:
        pass
    return None


def read_pid_io_bytes(pid: int) -> int:
    total = 0
    pids_to_scan = [pid]
    try:
        children = Path(f"/proc/{pid}/task/{pid}/children").read_text().split()
        pids_to_scan.extend(int(c) for c in children if c.isdigit())
    except Exception:
        pass
    for p in pids_to_scan:
        try:
            for ln in Path(f"/proc/{p}/io").read_text().splitlines():
                if ln.startswith(("rchar:", "wchar:")):
                    total += int(ln.split(":", 1)[1].strip())
        except Exception:
            pass
    return total


def scan_ssh_sessions(managed_users: set[str], hap_loop_ips: dict[str, str]):
    auth_refreshed = False
    if CYCLE_TICK == 1 or (CYCLE_TICK % 6 == 0):
        refresh_ssh_auth_cache()
        auth_refreshed = True

    wsd_map: dict[str, dict] = {}
    if WSD_STATE.exists():
        try:
            raw_wsd = json.loads(WSD_STATE.read_text(encoding="utf-8"))
            if isinstance(raw_wsd, dict):
                wsd_map = raw_wsd.get("sessions", raw_wsd) if isinstance(raw_wsd.get("sessions"), dict) else raw_wsd
        except Exception:
            wsd_map = {}

    sessions_by_user: dict[str, list[dict]] = {u: [] for u in managed_users}
    deltas: dict[str, int] = {u: 0 for u in managed_users}
    active_pids: set[int] = set()

    try:
        ss_out = subprocess.check_output(["ss", "-tnp"], text=True, stderr=subprocess.DEVNULL, timeout=2.0)
    except Exception:
        ss_out = ""

    seen_pid_port: set[tuple[int, str]] = set()
    for ln in ss_out.splitlines():
        if "ESTAB" not in ln:
            continue
        if "dropbear" not in ln and "sshd" not in ln:
            continue

        cols = ln.split()
        if len(cols) < 5:
            continue
        local_addr, peer_addr = cols[3], cols[4]
        lport = local_addr.rsplit(":", 1)[-1]
        if lport not in ("109", "143", "22", "2222"):
            continue

        peer_ip_raw, peer_port = peer_addr.rsplit(":", 1)
        peer_ip = clean_public_ip(peer_ip_raw) or "127.0.0.1"

        pids = [int(m.group(1)) for m in re.finditer(r"pid=(\d+)", ln)]
        if not pids:
            continue

        username = None
        target_pid = pids[0]
        for pid in pids:
            if pid in PID_AUTH_CACHE and PID_AUTH_CACHE[pid] in managed_users:
                username = PID_AUTH_CACHE[pid]
                target_pid = pid
                break
            u_proc = resolve_sshd_proc_user(pid, managed_users)
            if u_proc:
                username = u_proc
                target_pid = pid
                break

        if not username and not auth_refreshed:
            refresh_ssh_auth_cache()
            auth_refreshed = True
            for pid in pids:
                if pid in PID_AUTH_CACHE and PID_AUTH_CACHE[pid] in managed_users:
                    username = PID_AUTH_CACHE[pid]
                    target_pid = pid
                    break

        if not username:
            continue

        key = (target_pid, peer_port)
        if key in seen_pid_port:
            continue
        seen_pid_port.add(key)

        active_pids.add(target_pid)
        real_ip = clean_public_ip(peer_ip)

        if peer_ip == "127.0.0.1" and peer_port in wsd_map:
            PORT_TO_USER[peer_port] = username
            real_ip = clean_public_ip(wsd_map[peer_port].get("ip", "")) or "127.0.0.1"
        elif peer_ip == "127.0.0.1" and peer_port in hap_loop_ips:
            real_ip = hap_loop_ips[peer_port]
            cur_io = read_pid_io_bytes(target_pid)
            prev_io = PID_LAST_IO_BYTES.get(target_pid, 0)
            if cur_io > prev_io:
                deltas[username] += (cur_io - prev_io)
            PID_LAST_IO_BYTES[target_pid] = cur_io
        else:
            if peer_ip == "127.0.0.1" and hap_loop_ips:
                real_ip = next(iter(hap_loop_ips.values()))
            cur_io = read_pid_io_bytes(target_pid)
            prev_io = PID_LAST_IO_BYTES.get(target_pid, 0)
            if cur_io > prev_io:
                deltas[username] += (cur_io - prev_io)
            PID_LAST_IO_BYTES[target_pid] = cur_io

        sessions_by_user[username].append(
            {"pid": target_pid, "ip": real_ip or "127.0.0.1", "dev": str(real_ip or target_pid)}
        )

    for port, info in wsd_map.items():
        uname = PORT_TO_USER.get(port)
        if not uname or uname not in deltas:
            continue
        cur_b = int(info.get("bytes", 0))
        prev_b = WSD_PORT_LAST_BYTES.get(port, 0)
        if cur_b > prev_b:
            deltas[uname] += (cur_b - prev_b)
        WSD_PORT_LAST_BYTES[port] = cur_b

    for stale_port in list(WSD_PORT_LAST_BYTES.keys()):
        if stale_port not in wsd_map:
            WSD_PORT_LAST_BYTES.pop(stale_port, None)
            PORT_TO_USER.pop(stale_port, None)

    for stale_pid in list(PID_LAST_IO_BYTES.keys()):
        if stale_pid not in active_pids:
            PID_LAST_IO_BYTES.pop(stale_pid, None)

    return sessions_by_user, deltas


def _parse_geo_cfg(settings_rows: dict[str, str]) -> dict:
    raw = {}
    try:
        raw = json.loads(settings_rows.get("geo_security_json", "{}"))
    except Exception:
        raw = {}
    if not isinstance(raw, dict):
        raw = {}
    allowed = {
        str(x).strip().upper()
        for x in (raw.get("allowed_countries") if isinstance(raw.get("allowed_countries"), list) else ["PK"])
        if str(x).strip().upper() in geo_db.COUNTRY_NAMES
    }
    return {
        "enabled": bool(raw.get("enabled", False)),
        "ban_minutes": 30,
        "allowed_countries": allowed,
        "ssh_accounts": {str(x).strip() for x in (raw.get("ssh_accounts") or []) if str(x).strip()},
        "xray_uuids": {str(x).strip() for x in (raw.get("xray_uuids") or []) if str(x).strip()},
    }


def _load_geo_bans_fast() -> tuple[bool, dict[str, int]]:
    now_mono = time.monotonic()
    with GEO_LOCK:
        if now_mono - GEO_RUNTIME_CACHE["checked_mono"] >= 0.4:
            GEO_RUNTIME_CACHE["checked_mono"] = now_mono
            try:
                st = GEO_BAN_FILE.stat()
                if st.st_mtime_ns != GEO_RUNTIME_CACHE["mtime_ns"]:
                    raw = json.loads(GEO_BAN_FILE.read_text(encoding="utf-8"))
                    GEO_RUNTIME_CACHE["mtime_ns"] = st.st_mtime_ns
                    GEO_RUNTIME_CACHE["enabled"] = bool(raw.get("enabled", False))
                    GEO_RUNTIME_CACHE["bans"] = raw.get("bans") or {}
            except FileNotFoundError:
                GEO_RUNTIME_CACHE["enabled"] = False
                GEO_RUNTIME_CACHE["bans"] = {}
            except Exception:
                pass
        return bool(GEO_RUNTIME_CACHE["enabled"]), dict(GEO_RUNTIME_CACHE["bans"])


def _sync_geo_ban_nft(ip_str: str, timeout_sec: int = 1800) -> None:
    global GEO_NFT_INIT
    if geo_db.is_trusted_cdn_ip(ip_str):
        return
    try:
        lines = []
        if not GEO_NFT_INIT:
            lines.extend([
                "add table inet alyan_geo",
                "add set inet alyan_geo ban_v4 { type ipv4_addr; flags timeout; }",
                "add set inet alyan_geo ban_v6 { type ipv6_addr; flags timeout; }",
                "add chain inet alyan_geo input { type filter hook input priority -150; policy accept; }",
                "flush chain inet alyan_geo input",
                "add rule inet alyan_geo input ip saddr @ban_v4 drop",
                "add rule inet alyan_geo input ip6 saddr @ban_v6 drop",
            ])
            GEO_NFT_INIT = True
        set_name = "ban_v6" if ":" in ip_str else "ban_v4"
        lines.append(f"add element inet alyan_geo {set_name} {{ {ip_str} timeout {max(60, int(timeout_sec))}s }}")
        subprocess.run(["nft", "-f", "-"], input="\n".join(lines) + "\n", text=True, stderr=subprocess.DEVNULL, timeout=2.5)
    except Exception:
        pass


def _write_geo_runtime_json(conn: sqlite3.Connection, geo_cfg: dict, now_wall: int) -> set[str]:
    try:
        rows = conn.execute(
            "SELECT ip, banned_until FROM geo_ban_logs WHERE status = 'active' AND banned_until > ?",
            (now_wall,),
        ).fetchall()
        bans = {str(r["ip"]): int(r["banned_until"]) for r in rows if str(r["ip"])} if geo_cfg["enabled"] else {}
        payload = {
            "enabled": bool(geo_cfg["enabled"]),
            "ban_minutes": 30,
            "allowed_countries": sorted(geo_cfg["allowed_countries"]),
            "ssh_accounts": sorted(geo_cfg["ssh_accounts"]),
            "xray_uuids": sorted(geo_cfg["xray_uuids"]),
            "bans": bans,
            "updated_at": now_wall,
        }
        tmp = GEO_BAN_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
        os.chmod(tmp, 0o644)
        tmp.replace(GEO_BAN_FILE)
        return set(bans.keys())
    except Exception:
        return set()


def _record_geo_ban(conn: sqlite3.Connection, ip_str: str, cc: str, country: str, account: str, proto: str, now_wall: int, bot_cfg: dict) -> None:
    banned_until = now_wall + 1800
    try:
        conn.execute(
            """
            INSERT INTO geo_ban_logs (ip, cc, country, account, proto, hits, created_at, banned_until, status)
            VALUES (?, ?, ?, ?, ?, 1, ?, ?, 'active')
            ON CONFLICT(ip) DO UPDATE SET
                cc = excluded.cc,
                country = excluded.country,
                account = excluded.account,
                proto = excluded.proto,
                hits = geo_ban_logs.hits + 1,
                created_at = excluded.created_at,
                banned_until = excluded.banned_until,
                status = 'active'
            """,
            (ip_str, cc, country, account, proto, now_wall, banned_until),
        )
    except Exception:
        pass
    _sync_geo_ban_nft(ip_str, 1800)
    if (now_wall - GEO_ALERT_SENT.get(ip_str, 0)) >= 1800:
        GEO_ALERT_SENT[ip_str] = float(now_wall)
        flag = geo_db.country_flag(cc)
        send_telegram_alert(
            bot_cfg,
            f"🛡️ Geo-Block: {flag} *{country}* (`{ip_str}`) kicked from `{proto} · {account}` (30m ban)",
        )


def _kick_xray_relay_ips(ips: list[str]) -> None:
    if not ips:
        return
    try:
        req = urllib.request.Request(
            XRAY_RELAY_CTRL_URL,
            data=json.dumps({"ips": ips}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=1.0):
            pass
    except Exception:
        pass


def send_telegram_alert(bot_cfg: dict, message: str):
    if not bot_cfg.get("enabled") or not bot_cfg.get("alerts"):
        return
    token = (bot_cfg.get("token") or "").strip()
    admin_ids = [x.strip() for x in str(bot_cfg.get("admin_id") or "").split(",") if x.strip()]
    if not token or "*" in token or not admin_ids:
        return
    for chat_id in admin_ids:
        try:
            payload = json.dumps({"chat_id": chat_id, "text": f"🔥 *Alyan Guard Alert*\n{message}", "parse_mode": "Markdown"}).encode()
            req = urllib.request.Request(
                f"https://api.telegram.org/bot{token}/sendMessage",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            urllib.request.urlopen(req, timeout=4).read()
        except Exception:
            pass


def enforce_cycle():
    global CYCLE_TICK, CACHED_SERVICES
    if not DB_PATH.exists():
        return

    CYCLE_TICK += 1
    global LAST_SPEED_TS
    now_mono_spd = time.monotonic()
    dt_spd = (now_mono_spd - LAST_SPEED_TS) if LAST_SPEED_TS > 0 else 0.5
    LAST_SPEED_TS = now_mono_spd
    hap_loop_ips = query_haproxy_sessions()

    conn = db_conn()
    try:
        settings_rows = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM settings").fetchall()}
        iface = settings_rows.get("iface", "eth0")
        bot_cfg = json.loads(settings_rows.get("bot_json", "{}"))
        geo_cfg = _parse_geo_cfg(settings_rows)
        geo_dirty = (CYCLE_TICK == 1) or (not GEO_BAN_FILE.exists())

        with GEO_LOCK:
            pending_hits = dict(GEO_BAN_HITS)
            GEO_BAN_HITS.clear()
        for hip, hcnt in pending_hits.items():
            if hcnt > 0:
                try:
                    conn.execute("UPDATE geo_ban_logs SET hits = hits + ? WHERE ip = ?", (int(hcnt), hip))
                except Exception:
                    pass

        ssh_rows = conn.execute("SELECT * FROM ssh_users").fetchall()

        today = dt.date.today().isoformat()
        now_wall = int(time.time())
        managed_ssh = {r["username"] for r in ssh_rows}
        ssh_sessions, ssh_deltas = scan_ssh_sessions(managed_ssh, hap_loop_ips)
        ssh_bps: dict[str, int] = {}
        ssh_last_online: dict[str, int] = {}
        ssh_qos_resync = False

        # ─── 1. Enforce SSH Geo-Lock (Per-IP Kick BEFORE IP-Limit/Online), Quotas & Expiry ───
        for r in ssh_rows:
            uname = r["username"]
            trial_exp = int(r["trial_exp"] or 0) if "trial_exp" in r.keys() else 0
            if trial_exp > 0 and now_wall >= trial_exp:
                SSH_IP_STRIKES.pop(uname, None)
                SSH_LAST_FLUSH.pop(uname, None)
                for s in ssh_sessions.get(uname, []):
                    if s.get("pid"):
                        subprocess.run(["kill", "-9", str(s["pid"])], stderr=subprocess.DEVNULL)
                ssh_sessions[uname] = []
                subprocess.run(["userdel", "-f", uname], stderr=subprocess.DEVNULL)
                conn.execute("DELETE FROM ssh_users WHERE username = ?", (uname,))
                conn.execute(
                    "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'ssh_trial_del', ?, 'local')",
                    (dt.datetime.now().strftime("%H:%M:%S"), f"Trial SSH `{uname}` expired & auto-deleted"),
                )
                ssh_qos_resync = True
                continue

            if r["status"] == "active" and geo_cfg["enabled"] and geo_cfg["allowed_countries"] and uname in geo_cfg["ssh_accounts"]:
                conns_raw = ssh_sessions.get(uname, [])
                if conns_raw:
                    kept_conns = []
                    for s in conns_raw:
                        sip = str(s.get("ip") or "")
                        if sip and not geo_db.is_trusted_cdn_ip(sip):
                            ginfo = geo_db.country_info(sip)
                            gcc = ginfo.get("cc", "")
                            if gcc and gcc not in geo_cfg["allowed_countries"]:
                                if s.get("pid"):
                                    subprocess.run(["kill", "-9", str(s["pid"])], stderr=subprocess.DEVNULL)
                                _record_geo_ban(conn, sip, gcc, ginfo["country"], uname, "SSH", now_wall, bot_cfg)
                                geo_dirty = True
                                continue
                        kept_conns.append(s)
                    ssh_sessions[uname] = kept_conns

            delta_b = int(ssh_deltas.get(uname, 0))
            ssh_bps[uname] = _smooth_bps(SSH_SPEED_EMA, uname, delta_b, dt_spd) if r["status"] == "active" and ssh_sessions.get(uname) else 0
            used = int(r["used_bytes"]) + delta_b
            if delta_b > 0:
                conn.execute("UPDATE ssh_users SET used_bytes = ? WHERE username = ?", (used, uname))

            if r["status"] != "active":
                SSH_IP_STRIKES.pop(uname, None)
                for s in ssh_sessions.get(uname, []):
                    if s.get("pid"):
                        subprocess.run(["kill", "-9", str(s["pid"])], stderr=subprocess.DEVNULL)
                ssh_sessions[uname] = []
                ssh_last_online[uname] = _track_last_online(conn, "ssh_users", "username", uname, r, False, now_wall, SSH_LAST_FLUSH)
                continue

            gb_lim = float(r["gb_limit"] or 0)
            user_lim = int(r["ip_limit"] or 0)
            conns = ssh_sessions.get(uname, [])
            session_count = len(conns)
            ssh_last_online[uname] = _track_last_online(conn, "ssh_users", "username", uname, r, session_count > 0, now_wall, SSH_LAST_FLUSH)

            reason = None
            if r["expiry"] and r["expiry"] < today:
                reason = f"SSH user `{uname}` expired ({r['expiry']})"
            elif gb_lim > 0 and used >= int(gb_lim * 1073741824):
                reason = f"SSH user `{uname}` reached {gb_lim} GB quota"
            elif user_lim > 0 and session_count > user_lim:
                SSH_IP_STRIKES[uname] = SSH_IP_STRIKES.get(uname, 0) + 1
                if SSH_IP_STRIKES[uname] >= 2:
                    reason = f"SSH user `{uname}` exceeded user limit ({session_count}/{user_lim} Users) — auto-disabled"
                else:
                    excess = conns[user_lim:]
                    for s in excess:
                        if s.get("pid"):
                            subprocess.run(["kill", "-9", str(s["pid"])], stderr=subprocess.DEVNULL)
                    ssh_sessions[uname] = conns[:user_lim]
            else:
                SSH_IP_STRIKES.pop(uname, None)

            if reason:
                SSH_IP_STRIKES.pop(uname, None)
                conn.execute("UPDATE ssh_users SET status = 'disabled' WHERE username = ?", (uname,))
                conn.execute(
                    "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'auto_disable', ?, 'local')",
                    (dt.datetime.now().strftime("%H:%M:%S"), reason),
                )
                subprocess.run(["usermod", "-L", uname], stderr=subprocess.DEVNULL)
                subprocess.run(["pkill", "-KILL", "-u", uname], stderr=subprocess.DEVNULL)
                for s in ssh_sessions.get(uname, []):
                    if s.get("pid"):
                        subprocess.run(["kill", "-9", str(s["pid"])], stderr=subprocess.DEVNULL)
                ssh_sessions[uname] = []
                ssh_last_online[uname] = _track_last_online(conn, "ssh_users", "username", uname, r, False, now_wall, SSH_LAST_FLUSH)
                ssh_qos_resync = True
                send_telegram_alert(bot_cfg, reason)

        # ─── 2. Scan Xray Live Sessions & Byte Counters (Dual-Timestamp Engine) ───
        xray_rows = conn.execute("SELECT * FROM xray_users").fetchall()
        xray_resync_needed = False
        xray_live: dict[str, dict] = {}

        if xray_rows and XRAY_BIN.exists():
            now_ts = time.time()
            keep_start = now_ts - ONLINE_WINDOW
            retain_start = now_ts - RETAIN_WINDOW
            email_to_xrow = {f"{xr['username']}@{xr['proto']}".lower(): xr for xr in xray_rows}
            xray_kick_ips: set[str] = set()

            # 2a. Read newly-appended Xray access.log records (bounded tail)
            lines = _read_new_xray_lines()
            for line in lines:
                if len(line) > _MAX_LINE:
                    continue
                m = XRAY_LINE_RE.search(line)
                if not m:
                    continue
                raw_ip = m.group("ip")
                cip = clean_public_ip(raw_ip)
                if not cip:
                    continue
                email = m.group("email").strip().lower()

                if geo_cfg["enabled"] and geo_cfg["allowed_countries"]:
                    xr_match = email_to_xrow.get(email)
                    if xr_match and xr_match["status"] == "active" and xr_match["uuid"] in geo_cfg["xray_uuids"] and not geo_db.is_trusted_cdn_ip(cip):
                        ginfo = geo_db.country_info(cip)
                        gcc = ginfo.get("cc", "")
                        if gcc and gcc not in geo_cfg["allowed_countries"]:
                            XRAY_RECENT_IPS.get(email, {}).pop(cip, None)
                            _record_geo_ban(conn, cip, gcc, ginfo["country"], xr_match["username"], str(xr_match["proto"]).upper(), now_wall, bot_cfg)
                            xray_kick_ips.add(cip)
                            geo_dirty = True
                            continue

                email_ips = XRAY_RECENT_IPS.setdefault(email, {})

                # Mobile/ISP CGNAT pools (e.g. 119.155.x.x /16) rotate public IPv4s across
                # parallel WebSocket connections from the same phone. Collapse global /16
                # siblings to the newest IP so one mobile device never shows as 2+ devices.
                if ":" not in cip:
                    try:
                        if ipaddress.IPv4Address(cip).is_global:
                            prefix16 = ".".join(cip.split(".")[:2]) + "."
                            for old_ip in [k for k in email_ips if k != cip and ":" not in k and k.startswith(prefix16)]:
                                email_ips.pop(old_ip, None)
                    except Exception:
                        pass

                # Record [last_accept, last_seen]
                email_ips[cip] = [now_ts, now_ts]

            # 2b. Cumulative Byte Counters via statsquery & Smart Active-Refresh
            active_emails: set[str] = set()
            if CYCLE_TICK == 1 or (CYCLE_TICK % 2 == 0):
                try:
                    sq_out = subprocess.check_output(
                        [str(XRAY_BIN), "api", "statsquery", "--server=127.0.0.1:10085"],
                        text=True, stderr=subprocess.DEVNULL, timeout=1.5
                    )
                    stats_list = json.loads(sq_out).get("stat", [])
                    user_totals: dict[str, int] = {}
                    for st in stats_list:
                        s_name = st.get("name", "")
                        m_stat = re.match(r"user>>>(.+?)>>>traffic>>>(uplink|downlink)", s_name)
                        if m_stat:
                            em = m_stat.group(1).lower()
                            user_totals[em] = user_totals.get(em, 0) + int(st.get("value", 0))

                    xray_deltas: dict[str, int] = {}
                    for em, total_b in user_totals.items():
                        prev_b = XRAY_LAST_BYTES.get(em, total_b)
                        delta_x = total_b - prev_b
                        XRAY_LAST_BYTES[em] = total_b
                        if delta_x > 0:
                            xray_deltas[em] = delta_x
                            active_emails.add(em)
                            if "@" in em:
                                x_user, x_proto = em.split("@", 1)
                                conn.execute(
                                    "UPDATE xray_users SET used_bytes = used_bytes + ? WHERE LOWER(username) = LOWER(?) AND proto = ?",
                                    (delta_x, x_user, x_proto),
                                )
                except Exception:
                    pass

            # 2c. Session Refresh: Refresh ONLY newest IP or actively-connecting IPs!
            # Disconnected IPs whose last_accept is older than keep_start DO NOT get refreshed!
            for email in active_emails:
                ips = XRAY_RECENT_IPS.get(email)
                if not ips:
                    continue
                newest = max(ips, key=lambda i: ips[i][0])
                for ip, ts in ips.items():
                    if ip == newest or ts[0] >= keep_start:
                        ts[1] = now_ts  # refresh last_seen (badge) only, NOT last_accept

            # 2d. Prune expired IPs
            for email in list(XRAY_RECENT_IPS.keys()):
                ips = XRAY_RECENT_IPS[email]
                newest_ip = max(ips, key=lambda i: ips[i][0]) if ips else None
                for ip in [
                    ip for ip, ts in ips.items()
                    if (ts[1] < retain_start if ip == newest_ip else ts[1] < keep_start)
                ]:
                    del ips[ip]
                if not ips:
                    del XRAY_RECENT_IPS[email]

            # 2e. Enforce Expiry, Quota & IP Limits with Deterministic Sibling Grouping
            for xr in xray_rows:
                x_uuid = xr["uuid"]
                x_uname = xr["username"]
                x_proto = xr["proto"]
                x_email = f"{x_uname}@{x_proto}".lower()
                x_used = int(xr["used_bytes"])
                x_gb = float(xr["gb_limit"] or 0)
                x_iplim = int(xr["ip_limit"] or 0)
                x_trial_exp = int(xr["trial_exp"] or 0) if "trial_exp" in xr.keys() else 0

                if x_trial_exp > 0 and now_wall >= x_trial_exp:
                    XRAY_IP_STRIKES.pop(x_uuid, None)
                    XRAY_LAST_FLUSH.pop(x_uuid, None)
                    XRAY_RECENT_IPS.pop(x_email, None)
                    xray_live.pop(x_uuid, None)
                    conn.execute("DELETE FROM xray_users WHERE uuid = ?", (x_uuid,))
                    conn.execute(
                        "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'xray_trial_del', ?, 'local')",
                        (dt.datetime.now().strftime("%H:%M:%S"), f"Trial {x_proto.upper()} `{x_uname}` expired & auto-deleted"),
                    )
                    xray_resync_needed = True
                    continue

                email_ips = XRAY_RECENT_IPS.get(x_email, {})
                if xr["status"] == "active" and geo_cfg["enabled"] and geo_cfg["allowed_countries"] and x_uuid in geo_cfg["xray_uuids"]:
                    for existing_ip in list(email_ips.keys()):
                        if not geo_db.is_trusted_cdn_ip(existing_ip):
                            ginfo = geo_db.country_info(existing_ip)
                            gcc = ginfo.get("cc", "")
                            if gcc and gcc not in geo_cfg["allowed_countries"]:
                                email_ips.pop(existing_ip, None)
                                _record_geo_ban(conn, existing_ip, gcc, ginfo["country"], x_uname, str(x_proto).upper(), now_wall, bot_cfg)
                                xray_kick_ips.add(existing_ip)
                                geo_dirty = True
                active = {ip: ts[1] for ip, ts in email_ips.items() if ts[1] >= keep_start}

                # Sibling collapse & sorting (Subnet /16 deduplication)
                by_prefix: dict[str, tuple[str, float]] = {}
                kept: list[str] = []
                for ip, seen in active.items():
                    if ":" not in ip:
                        try:
                            if ipaddress.IPv4Address(ip).is_global:
                                p16 = ".".join(ip.split(".")[:2]) + "."
                                prev = by_prefix.get(p16)
                                if prev is None or seen >= prev[1]:
                                    by_prefix[p16] = (ip, seen)
                                continue
                        except Exception:
                            pass
                    kept.append(ip)
                kept.extend(ip for ip, _ in by_prefix.values())

                # Dual-stack IPv4/IPv6 pairing on mobile
                v4 = sorted(ip for ip in kept if ":" not in ip)
                v6 = sorted(ip for ip in kept if ":" in ip)
                if len(v4) == 1 and len(v6) == 1:
                    clean_user_ips = v4
                else:
                    clean_user_ips = sorted(kept)

                active_count = len(clean_user_ips)
                is_active = (xr["status"] == "active")
                dx = xray_deltas.get(x_email, 0) if "xray_deltas" in locals() else 0
                xbps = _smooth_bps(XRAY_SPEED_EMA, x_uuid, dx, dt_spd) if (is_active and active_count > 0) else 0
                x_online_now = is_active and (active_count > 0 or dx > 0)
                x_seen_ts = int(max(active.values())) if active else (now_wall if x_online_now else 0)
                x_lo_ts = _track_last_online(conn, "xray_users", "uuid", x_uuid, xr, x_online_now, x_seen_ts, XRAY_LAST_FLUSH)

                xray_live[x_uuid] = {
                    "online": active_count if is_active else 0,
                    "ips": clean_user_ips if is_active else [],
                    "bps": xbps,
                    "last_online": x_lo_ts,
                }

                if not is_active:
                    XRAY_IP_STRIKES.pop(x_uuid, None)
                    continue

                x_reason = None
                if xr["expiry"] and xr["expiry"] < today:
                    x_reason = f"Xray client `{x_uname}` ({x_proto.upper()}) expired ({xr['expiry']})"
                elif x_gb > 0 and x_used >= int(x_gb * 1073741824):
                    x_reason = f"Xray client `{x_uname}` ({x_proto.upper()}) reached {x_gb} GB quota"
                elif x_iplim > 0 and active_count > x_iplim:
                    XRAY_IP_STRIKES[x_uuid] = XRAY_IP_STRIKES.get(x_uuid, 0) + 1
                    if XRAY_IP_STRIKES[x_uuid] >= 3:
                        x_reason = f"Xray client `{x_uname}` ({x_proto.upper()}) exceeded user limit ({active_count}/{x_iplim} Users) — auto-disabled"
                else:
                    XRAY_IP_STRIKES.pop(x_uuid, None)

                if x_reason:
                    XRAY_IP_STRIKES.pop(x_uuid, None)
                    x_lo_ts = _track_last_online(conn, "xray_users", "uuid", x_uuid, xr, False, x_seen_ts, XRAY_LAST_FLUSH)
                    conn.execute("UPDATE xray_users SET status = 'disabled' WHERE uuid = ?", (x_uuid,))
                    conn.execute(
                        "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'xray_disable', ?, 'local')",
                        (dt.datetime.now().strftime("%H:%M:%S"), x_reason),
                    )
                    xray_live[x_uuid] = {"online": 0, "ips": [], "bps": 0, "last_online": x_lo_ts}
                    XRAY_RECENT_IPS.pop(x_email, None)
                    xray_resync_needed = True
                    send_telegram_alert(bot_cfg, x_reason)

            if xray_kick_ips:
                _kick_xray_relay_ips(sorted(xray_kick_ips))

            if xray_resync_needed:
                conn.commit()
                subprocess.run(["/usr/local/bin/alyan-ctl", "--actor", "cli", "xray-sync"], stderr=subprocess.DEVNULL)

        global GEO_PREV_ACTIVE_BANS
        if geo_dirty or (CYCLE_TICK % 10 == 0):
            cur_bans = _write_geo_runtime_json(conn, geo_cfg, now_wall)
            if cur_bans != GEO_PREV_ACTIVE_BANS:
                GEO_PREV_ACTIVE_BANS = cur_bans
                if not geo_dirty:
                    _write_geo_runtime_json(conn, geo_cfg, now_wall)

        # ─── 3. Scan Telegram MTProto Proxy Sessions & Quotas ────────────────
        mtp_live: dict[str, dict] = {}
        try:
            mtp_rows = conn.execute("SELECT * FROM mtproto_users").fetchall()
        except sqlite3.OperationalError:
            mtp_rows = []

        if mtp_rows:
            mtp_cfg = {}
            try:
                mtp_cfg = json.loads(settings_rows.get("mtproto_json", "{}"))
            except Exception:
                mtp_cfg = {}
            mtp_enabled = bool(mtp_cfg.get("enabled"))
            curr_map, mtp_deltas = _poll_mtproto_metrics() if mtp_enabled else ({}, {})
            mtp_resync_needed = False
            now_wall_m = int(time.time())
            expected_mtp_ids: set[str] = set()

            for mr in mtp_rows:
                mid = mr["id"]
                muname = mr["username"]
                m_used = int(mr["used_bytes"])
                m_gb = float(mr["gb_limit"] or 0)
                m_trial_exp = int(mr["trial_exp"] or 0) if "trial_exp" in mr.keys() else 0

                if m_trial_exp > 0 and now_wall_m >= m_trial_exp:
                    MTP_PREV_OCTETS.pop(mid, None)
                    MTP_SPEED_EMA.pop(mid, None)
                    conn.execute("DELETE FROM mtproto_users WHERE id = ?", (mid,))
                    conn.execute(
                        "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'mtproto_trial_del', ?, 'local')",
                        (dt.datetime.now().strftime("%H:%M:%S"), f"Trial MTProto `{muname}` expired & auto-deleted"),
                    )
                    mtp_resync_needed = True
                    continue

                dm = mtp_deltas.get(mid, 0)
                if dm > 0 and mr["status"] == "active":
                    m_used += dm
                    conn.execute("UPDATE mtproto_users SET used_bytes = used_bytes + ? WHERE id = ?", (dm, mid))

                is_act = (mr["status"] == "active")
                online_c = curr_map.get(mid, 0) if (is_act and mtp_enabled) else 0
                mbps = _smooth_bps(MTP_SPEED_EMA, mid, dm, dt_spd) if (is_act and online_c > 0) else 0
                mtp_live[mid] = {"online": online_c, "ips": [], "bps": mbps}

                if not is_act:
                    continue

                m_reason = None
                if mr["expiry"] and mr["expiry"] < today:
                    m_reason = f"MTProto proxy `{muname}` expired ({mr['expiry']})"
                elif m_gb > 0 and m_used >= int(m_gb * 1073741824):
                    m_reason = f"MTProto proxy `{muname}` reached {m_gb} GB quota"

                if m_reason:
                    conn.execute("UPDATE mtproto_users SET status = 'disabled' WHERE id = ?", (mid,))
                    conn.execute(
                        "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'mtproto_disable', ?, 'local')",
                        (dt.datetime.now().strftime("%H:%M:%S"), m_reason),
                    )
                    mtp_live[mid] = {"online": 0, "ips": [], "bps": 0}
                    mtp_resync_needed = True
                    send_telegram_alert(bot_cfg, m_reason)
                else:
                    expected_mtp_ids.add(mid)

            if mtp_enabled and not mtp_resync_needed and (CYCLE_TICK == 1 or (CYCLE_TICK % 20 == 0)):
                try:
                    conf_u = json.loads(MTPROTO_CONF.read_text(encoding="utf-8")).get("USERS", {}) if MTPROTO_CONF.exists() else {}
                    conf_ids = {k for k in conf_u.keys() if k != "_idle"}
                    if conf_ids != expected_mtp_ids:
                        mtp_resync_needed = True
                except Exception:
                    pass

            if mtp_resync_needed:
                conn.commit()
                subprocess.run(["/usr/local/bin/alyan-ctl", "--actor", "cli", "mtproto-sync"], stderr=subprocess.DEVNULL)

        # 4. Scan ZiVPN UDP Accounts (Hysteria2 TrafficStats, Quota, Device Limit & Live IPs)
        ziv_cfg = {}
        try:
            ziv_cfg = json.loads(settings_rows.get("zivpn_json", "{}") or "{}")
        except Exception:
            ziv_cfg = {}
        ziv_enabled = bool(ziv_cfg.get("enabled", False))
        ziv_resync_needed = False
        ziv_kick_ids: list[str] = []
        ziv_online_cnt = 0
        ziv_live: dict[str, dict] = {}
        ziv_rows = conn.execute("SELECT * FROM zivpn_users").fetchall() if conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='zivpn_users'"
        ).fetchone() else []

        now_wall_z = int(time.time())
        ziv_traffic: dict[str, dict] = {}
        now_mono_z = time.monotonic()
        global ZIVPN_LAST_POLL_MONO
        if ziv_enabled and (CYCLE_TICK == 1 or (now_mono_z - ZIVPN_LAST_POLL_MONO) >= 0.9):
            dt_z = max(0.5, now_mono_z - ZIVPN_LAST_POLL_MONO) if ZIVPN_LAST_POLL_MONO > 0 else 1.0
            ZIVPN_LAST_POLL_MONO = now_mono_z
            z_sec = _read_zivpn_secret()
            if z_sec:
                tr_data = _zivpn_ts_get(f"http://127.0.0.1:{ZIVPN_TS_PORT}/traffic?clear=1", z_sec)
                on_data = _zivpn_ts_get(f"http://127.0.0.1:{ZIVPN_TS_PORT}/online", z_sec)
                if isinstance(tr_data, dict):
                    ziv_traffic = tr_data
                    with ZIVPN_LOCK:
                        for k_id in list(ZIVPN_BPS_MAP.keys()):
                            if k_id not in ziv_traffic:
                                ZIVPN_BPS_MAP[k_id] = 0
                        for k_id, st in ziv_traffic.items():
                            if isinstance(st, dict):
                                dbytes = max(0, int(st.get("tx", 0) or 0)) + max(0, int(st.get("rx", 0) or 0))
                                ZIVPN_BPS_MAP[k_id] = int(round(dbytes / dt_z))
                                if dbytes > 0:
                                    ZIVPN_LAST_ONLINE[k_id] = now_wall_z
                if isinstance(on_data, dict):
                    with ZIVPN_LOCK:
                        ZIVPN_ONLINE_MAP.clear()
                        for k_id, cnt in on_data.items():
                            c_int = max(0, int(cnt or 0))
                            if c_int > 0:
                                ZIVPN_ONLINE_MAP[k_id] = c_int
                                ZIVPN_LAST_ONLINE[k_id] = now_wall_z

        if ziv_rows:
            for zr in ziv_rows:
                zid = zr["id"]
                zuname = zr["username"]
                zkeys = zr.keys()
                z_trial_exp = int(zr["trial_exp"] or 0) if "trial_exp" in zkeys else 0
                if z_trial_exp > 0 and now_wall_z >= z_trial_exp:
                    conn.execute("DELETE FROM zivpn_users WHERE id = ?", (zid,))
                    conn.execute(
                        "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'zivpn_trial_del', ?, 'local')",
                        (dt.datetime.now().strftime("%H:%M:%S"), f"Trial ZiVPN `{zuname}` expired & auto-deleted"),
                    )
                    ziv_kick_ids.append(zid)
                    ziv_resync_needed = True
                    continue

                tr_entry = ziv_traffic.get(zid)
                delta_b = 0
                if isinstance(tr_entry, dict):
                    delta_b = max(0, int(tr_entry.get("tx", 0) or 0)) + max(0, int(tr_entry.get("rx", 0) or 0))
                cur_used = (int(zr["used_bytes"] or 0) if "used_bytes" in zkeys else 0) + delta_b
                db_lo = int(zr["last_online"] or 0) if "last_online" in zkeys else 0
                with ZIVPN_LOCK:
                    z_online = int(ZIVPN_ONLINE_MAP.get(zid, 0)) if ziv_enabled else 0
                    z_bps = int(ZIVPN_BPS_MAP.get(zid, 0)) if ziv_enabled else 0
                    mem_lo = int(ZIVPN_LAST_ONLINE.get(zid, 0))
                    if z_online == 0:
                        ZIVPN_CLIENT_IPS.pop(zid, None)
                        z_ips = []
                    else:
                        ip_map = ZIVPN_CLIENT_IPS.get(zid, {})
                        ip_map = {ip_k: ts_v for ip_k, ts_v in ip_map.items() if (now_wall_z - ts_v) < 1800}
                        ZIVPN_CLIENT_IPS[zid] = ip_map
                        z_ips = sorted(ip_map.keys())
                new_lo = now_wall_z if (z_online > 0 or delta_b > 0) else max(db_lo, mem_lo)
                if delta_b > 0 or (new_lo > db_lo and (new_lo - db_lo) >= 15):
                    conn.execute(
                        "UPDATE zivpn_users SET used_bytes = ?, last_online = ? WHERE id = ?",
                        (cur_used, new_lo, zid),
                    )
                    if delta_b > 0:
                        ziv_resync_needed = True

                if zr["status"] != "active":
                    if z_online > 0:
                        ziv_kick_ids.append(zid)
                    continue

                gb_lim = float(zr["gb_limit"] or 0) if "gb_limit" in zkeys else 0.0
                z_reason = ""
                if zr["expiry"] and zr["expiry"] < today:
                    z_reason = f"ZiVPN user `{zuname}` expired ({zr['expiry']})"
                elif gb_lim > 0 and cur_used >= int(gb_lim * 1073741824):
                    z_reason = f"ZiVPN user `{zuname}` reached {gb_lim} GB quota"

                if z_reason:
                    conn.execute("UPDATE zivpn_users SET status = 'disabled' WHERE id = ?", (zid,))
                    conn.execute(
                        "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'zivpn_disable', ?, 'local')",
                        (dt.datetime.now().strftime("%H:%M:%S"), z_reason),
                    )
                    ziv_kick_ids.append(zid)
                    ziv_resync_needed = True
                    send_telegram_alert(bot_cfg, z_reason)
                else:
                    # ZiVPN Android opens ~4 parallel QUIC tunnels per device; report unique device count
                    z_users_live = len(z_ips) if z_ips else (1 if z_online > 0 else 0)
                    ziv_online_cnt += z_users_live
                    ziv_live[zid] = {
                        "online": z_users_live,
                        "ips": z_ips,
                        "bps": z_bps,
                        "last_online": new_lo,
                    }

            if ziv_kick_ids:
                _zivpn_kick(ziv_kick_ids)
            if ziv_resync_needed:
                conn.commit()
                _refresh_zivpn_auth_file(conn)

        conn.commit()
        rx_bps, tx_bps, rx_tot, tx_tot = read_net_rates(iface)
        vps_bw_sum = bw_guard.sync_vps_bandwidth(
            conn,
            iface,
            rx_tot,
            tx_tot,
            alert_fn=lambda msg: send_telegram_alert(bot_cfg, msg),
            enforce=True,
            enforce_recheck=(CYCLE_TICK % 20 == 0),
        )

        conn.commit()
        if ssh_qos_resync or CYCLE_TICK == 1 or (CYCLE_TICK % 20 == 0):
            try:
                qos_sync.sync_qos(conn)
            except Exception:
                pass
        if CYCLE_TICK == 1 or (CYCLE_TICK % 20 == 0):
            try:
                cur_ssh_rows = conn.execute("SELECT * FROM ssh_users").fetchall()
                ssh_live_preview = {
                    uname: {"online": len(conns)}
                    for uname, conns in ssh_sessions.items()
                }
                banner_sync.sync_dynamic_banners(
                    cur_ssh_rows,
                    settings_rows,
                    ssh_live=ssh_live_preview,
                    write_sshd_conf=(CYCLE_TICK == 1),
                    reload_sshd_on_change=(CYCLE_TICK == 1),
                )
            except Exception:
                pass
    finally:
        conn.close()

    # ─── 2. Record Rolling Telemetry & Fast Snapshot ─────────────────────────
    cpu_pct = read_cpu_pct()
    ram_pct = read_ram_pct()

    HIST["cpu"] = (HIST["cpu"] + [cpu_pct])[-20:]
    HIST["ram"] = (HIST["ram"] + [ram_pct])[-20:]
    HIST["rx"] = (HIST["rx"] + [round((rx_bps * 8) / 1048576.0, 2)])[-20:]
    HIST["tx"] = (HIST["tx"] + [round((tx_bps * 8) / 1048576.0, 2)])[-20:]

    if not CACHED_SERVICES or (CYCLE_TICK % 20 == 0):
        CACHED_SERVICES = collect_services_fast()

    ssh_live = {}
    for uname, conns in ssh_sessions.items():
        ip_counts: dict[str, int] = {}
        for c in conns:
            cip = c.get("ip")
            if cip:
                ip_counts[cip] = ip_counts.get(cip, 0) + 1
        ips = sorted(ip_counts.keys())
        ssh_live[uname] = {
            "online": len(conns),
            "ips": ips,
            "ip_counts": ip_counts,
            "bps": ssh_bps.get(uname, 0),
            "last_online": ssh_last_online.get(uname, 0),
        }

    now_int = int(time.time())
    snapshot = {
        "updated_at": now_int,
        "ts": now_int,
        "cpu_pct": cpu_pct,
        "ram_pct": ram_pct,
        "rx_bps": rx_bps,
        "tx_bps": tx_bps,
        "rx_total": rx_tot,
        "tx_total": tx_tot,
        "hist": HIST,
        "services": CACHED_SERVICES,
        "ssh_live": ssh_live,
        "xray_live": xray_live,
        "mtproto_live": mtp_live,
        "zivpn_live": ziv_live,
        "zivpn_online": ziv_online_cnt,
        "vps_bw": vps_bw_sum,
    }
    tmp = LIVE_OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(snapshot), encoding="utf-8")
    os.chmod(tmp, 0o644)
    tmp.replace(LIVE_OUT)


def _read_zivpn_secret() -> str:
    try:
        if ZIVPN_SECRET_FILE.exists():
            return ZIVPN_SECRET_FILE.read_text(encoding="utf-8", errors="ignore").strip()
    except Exception:
        pass
    return ""


def _zivpn_ts_get(url: str, secret: str) -> dict | None:
    try:
        req = urllib.request.Request(url, headers={"Authorization": secret})
        with urllib.request.urlopen(req, timeout=0.7) as r:
            return json.loads(r.read().decode("utf-8", "ignore"))
    except Exception:
        return None


def _zivpn_kick(ziv_ids: list[str]) -> None:
    sec = _read_zivpn_secret()
    if not sec or not ziv_ids:
        return
    try:
        req = urllib.request.Request(
            f"http://127.0.0.1:{ZIVPN_TS_PORT}/kick",
            data=json.dumps(ziv_ids).encode("utf-8"),
            headers={"Authorization": sec, "Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=0.8):
            pass
    except Exception:
        pass


def _refresh_zivpn_auth_file(conn: sqlite3.Connection) -> None:
    try:
        sec = _read_zivpn_secret()
        today_s = dt.date.today().isoformat()
        now_ts = int(time.time())
        rows = conn.execute("SELECT * FROM zivpn_users WHERE status = 'active' ORDER BY rowid ASC").fetchall()
        users: dict[str, dict] = {}
        for r in rows:
            exp = str(r["expiry"] or "")
            t_exp = int(r["trial_exp"] or 0) if "trial_exp" in r.keys() else 0
            if exp and exp < today_s:
                continue
            if t_exp > 0 and now_ts >= t_exp:
                continue
            used_b = int(r["used_bytes"] or 0) if "used_bytes" in r.keys() else 0
            gb_lim = float(r["gb_limit"] or 0) if "gb_limit" in r.keys() else 0.0
            ip_lim = int(r["ip_limit"] or 0) if "ip_limit" in r.keys() else 0
            if gb_lim > 0 and used_b >= int(gb_lim * 1073741824):
                continue
            pw = str(r["password"] or "")
            if pw:
                users[pw] = {
                    "id": r["id"],
                    "username": r["username"],
                    "ip_limit": ip_lim,
                    "gb_limit": gb_lim,
                    "used_bytes": used_b,
                    "expiry": exp,
                    "trial_exp": t_exp,
                }
        payload = {"secret": sec, "ts_port": ZIVPN_TS_PORT, "users": users, "updated_at": now_ts}
        tmp = ZIVPN_AUTH_CACHE_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
        os.chmod(tmp, 0o600)
        tmp.replace(ZIVPN_AUTH_CACHE_FILE)
        with ZIVPN_LOCK:
            ZIVPN_AUTH_STATE["mtime"] = ZIVPN_AUTH_CACHE_FILE.stat().st_mtime_ns
            ZIVPN_AUTH_STATE["secret"] = sec
            ZIVPN_AUTH_STATE["users"] = users
    except Exception:
        pass


def _load_zivpn_auth_state() -> tuple[str, dict]:
    try:
        if ZIVPN_AUTH_CACHE_FILE.exists():
            mt = ZIVPN_AUTH_CACHE_FILE.stat().st_mtime_ns
            with ZIVPN_LOCK:
                if ZIVPN_AUTH_STATE["mtime"] == mt and ZIVPN_AUTH_STATE["users"]:
                    return ZIVPN_AUTH_STATE["secret"], ZIVPN_AUTH_STATE["users"]
            data = json.loads(ZIVPN_AUTH_CACHE_FILE.read_text(encoding="utf-8", errors="ignore"))
            if isinstance(data, dict):
                sec = str(data.get("secret") or _read_zivpn_secret())
                usrs = data.get("users") if isinstance(data.get("users"), dict) else {}
                with ZIVPN_LOCK:
                    ZIVPN_AUTH_STATE["mtime"] = mt
                    ZIVPN_AUTH_STATE["secret"] = sec
                    ZIVPN_AUTH_STATE["users"] = usrs
                return sec, usrs
    except Exception:
        pass
    # Fallback read from SQLite if cache file hasn't been created yet
    try:
        c = get_db()
        try:
            _refresh_zivpn_auth_file(c)
        finally:
            c.close()
        with ZIVPN_LOCK:
            return ZIVPN_AUTH_STATE["secret"], ZIVPN_AUTH_STATE["users"]
    except Exception:
        return _read_zivpn_secret(), {}


class _ZiVPNAuthHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _handle_geo_check(self, head_only: bool = False):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/geo-check":
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        raw_ip = (self.headers.get("X-Real-IP") or "").split(",")[0].strip()
        cip = clean_public_ip(raw_ip) or geo_db.normalize_ip(raw_ip) or ""
        blocked = False
        if cip and not geo_db.is_trusted_cdn_ip(cip):
            enabled, bans = _load_geo_bans_fast()
            if enabled:
                until = bans.get(cip)
                if until and float(until) > time.time():
                    blocked = True
                    with GEO_LOCK:
                        GEO_BAN_HITS[cip] = GEO_BAN_HITS.get(cip, 0) + 1
        self.send_response(403 if blocked else 200)
        self.send_header("Content-Length", "0")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def do_GET(self):
        self._handle_geo_check(head_only=False)

    def do_HEAD(self):
        self._handle_geo_check(head_only=True)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/auth":
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        qs = urllib.parse.parse_qs(parsed.query)
        req_sec = (qs.get("secret") or [""])[0]
        sec, users = _load_zivpn_auth_state()
        if sec and (not req_sec or not hmac.compare_digest(req_sec, sec)):
            body = b'{"ok":false}'
            self.send_response(403)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        ln = int(self.headers.get("Content-Length") or 0)
        raw_b = self.rfile.read(min(ln, 8192)) if ln > 0 else b"{}"
        try:
            req_j = json.loads(raw_b.decode("utf-8", "ignore"))
        except Exception:
            req_j = {}

        pw = str(req_j.get("auth") or "")
        addr = str(req_j.get("addr") or "")
        cip = clean_public_ip(addr) or (addr.rsplit(":", 1)[0].strip("[]") if ":" in addr else addr)
        row = users.get(pw)
        now_ts = int(time.time())
        today_s = dt.date.today().isoformat()
        allowed = False
        ziv_id = ""
        if isinstance(row, dict):
            exp = str(row.get("expiry") or "")
            t_exp = int(row.get("trial_exp") or 0)
            gb_lim = float(row.get("gb_limit") or 0)
            used_b = int(row.get("used_bytes") or 0)
            if (not exp or exp >= today_s) and (t_exp == 0 or now_ts < t_exp):
                if gb_lim <= 0 or used_b < int(gb_lim * 1073741824):
                    ziv_id = str(row.get("id") or "")
                    ip_lim = int(row.get("ip_limit") or 0)
                    with ZIVPN_LOCK:
                        active_map = ZIVPN_CLIENT_IPS.setdefault(ziv_id, {})
                        active_map = {k: v for k, v in active_map.items() if (now_ts - v) < 600}
                        ZIVPN_CLIENT_IPS[ziv_id] = active_map
                        online_now = int(ZIVPN_ONLINE_MAP.get(ziv_id, 0))
                        other_ips = {k for k in active_map if k != cip}
                        if ip_lim > 0 and online_now > 0 and cip and (cip not in active_map) and len(other_ips) >= ip_lim:
                            allowed = False
                        else:
                            allowed = True
                            if cip:
                                active_map[cip] = float(now_ts)
                            ZIVPN_LAST_ONLINE[ziv_id] = now_ts

        if allowed and ziv_id:
            resp_b = json.dumps({"ok": True, "id": ziv_id}).encode("utf-8")
            self.send_response(200)
        else:
            resp_b = b'{"ok":false}'
            self.send_response(403)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(resp_b)))
        self.end_headers()
        self.wfile.write(resp_b)

    def log_message(self, *args):
        return


def _start_zivpn_auth_server():
    class _ReuseHTTPServer(ThreadingHTTPServer):
        allow_reuse_address = True
        daemon_threads = True

    srv = _ReuseHTTPServer(("127.0.0.1", ZIVPN_AUTH_PORT), _ZiVPNAuthHandler)
    t = threading.Thread(target=srv.serve_forever, name="zivpn-auth-http", daemon=True)
    t.start()
    return srv


def main():
    _start_zivpn_auth_server()
    last_lic_check = time.monotonic()
    last_local_check = time.monotonic()
    while True:
        try:
            now_mono = time.monotonic()
            if now_mono - last_lic_check >= 60:
                last_lic_check = now_mono
                last_local_check = now_mono
                if not license_guard.enforce_license(allow_network=True, force_refresh=True, silent=False):
                    license_guard.lock_stack_services()
                    sys.exit(2)
            elif now_mono - last_local_check >= 10:
                last_local_check = now_mono
                ok_loc, _, _ = license_guard.verify_local_license()
                if not ok_loc:
                    if not license_guard.enforce_license(allow_network=True, force_refresh=True, silent=False):
                        license_guard.lock_stack_services()
                        sys.exit(2)
            enforce_cycle()
        except SystemExit:
            raise
        except Exception:
            pass
        time.sleep(0.5)


if __name__ == "__main__":
    main()
