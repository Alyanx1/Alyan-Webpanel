#!/usr/bin/env python3
"""
Per-Account Download Speed Cap Engine (tc HTB + ifb0 + nftables conntrack marking).
- Caps ONLY Download speed (eth0 ingress -> ifb0 HTB+fq_codel), leaving eth0 root
  egress (`fq` + BBR), ZiVPN, MTProto, HAProxy/WSD loopback, and unlimited users untouched.
- SSH users are matched via `meta skuid <linux_uid>` in `table inet alyan_qos`.
- Xray users (VLESS/VMess/Trojan) with speed_limit > 0 are matched via Xray outbound
  `sockopt.mark` (`0x20000 | slot`), mirrored to `ct mark` in `output_mark`.
"""
from __future__ import annotations

import fcntl
import json
import os
import pwd
import sqlite3
import subprocess
from pathlib import Path

IFB_DEV = "ifb0"
NFT_TABLE = "alyan_qos"
QOS_MARK_BIT = 0x20000
QOS_MASK = 0x20000
SSH_SLOT_BASE = 0x0100
XRAY_SLOT_BASE = 0x5000
LOCK_FILE = Path("/run/alyan-qos.lock")
STATE_FILE = Path("/run/alyan-qos-state.json")


def parse_speed_limit(raw, default: float = 0.0) -> float:
    """Validate and normalize speed cap in Mbps (0 = Unlimited)."""
    if raw in (None, ""):
        return float(default)
    try:
        val = float(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("Speed limit must be a valid number in Mbps (0 = Unlimited)") from exc
    if val < 0 or val > 10000:
        raise ValueError("Speed limit must be between 0 and 10000 Mbps")
    if val == 0:
        return 0.0
    return round(val, 2)


def detect_iface(conn: sqlite3.Connection | None = None) -> str:
    iface = "eth0"
    if conn is not None:
        try:
            row = conn.execute("SELECT value FROM settings WHERE key = 'iface'").fetchone()
            if row and row[0]:
                iface = str(row[0]).strip() or "eth0"
        except Exception:
            pass
    if Path(f"/sys/class/net/{iface}").exists():
        return iface
    try:
        rt = subprocess.check_output(["ip", "route", "get", "1.1.1.1"], text=True, stderr=subprocess.DEVNULL, timeout=2)
        parts = rt.split()
        if "dev" in parts:
            idx = parts.index("dev")
            if idx + 1 < len(parts):
                return parts[idx + 1].strip() or iface
    except Exception:
        pass
    return iface


def _table_has_speed_col(conn: sqlite3.Connection, table: str) -> bool:
    try:
        cols = {r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        return "speed_limit" in cols
    except Exception:
        return False


def get_xray_qos_entries(conn: sqlite3.Connection) -> list[dict]:
    """Deterministic slot/mark assignment for active Xray clients with speed_limit > 0."""
    if not _table_has_speed_col(conn, "xray_users"):
        return []
    rows = conn.execute(
        "SELECT uuid, username, proto, speed_limit FROM xray_users "
        "WHERE status = 'active' AND speed_limit > 0 ORDER BY uuid ASC"
    ).fetchall()
    entries: list[dict] = []
    for idx, r in enumerate(rows):
        slot = XRAY_SLOT_BASE + idx
        if slot >= 0xFFFF:
            break
        mark = QOS_MARK_BIT | slot
        spd = parse_speed_limit(r["speed_limit"])
        if spd <= 0:
            continue
        entries.append(
            {
                "uuid": str(r["uuid"]),
                "username": str(r["username"]),
                "proto": str(r["proto"]),
                "email": f"{r['username']}@{r['proto']}",
                "slot": slot,
                "mark": mark,
                "tag": f"cap_{slot:x}",
                "speed_mbps": spd,
            }
        )
    return entries


def get_ssh_qos_entries(conn: sqlite3.Connection) -> list[dict]:
    """Deterministic slot/mark/uid assignment for active SSH users with speed_limit > 0."""
    if not _table_has_speed_col(conn, "ssh_users"):
        return []
    rows = conn.execute(
        "SELECT username, speed_limit FROM ssh_users "
        "WHERE status = 'active' AND speed_limit > 0 ORDER BY username ASC"
    ).fetchall()
    entries: list[dict] = []
    for idx, r in enumerate(rows):
        slot = SSH_SLOT_BASE + idx
        if slot >= XRAY_SLOT_BASE:
            break
        uname = str(r["username"])
        try:
            uid = pwd.getpwnam(uname).pw_uid
        except KeyError:
            continue
        spd = parse_speed_limit(r["speed_limit"])
        if spd <= 0:
            continue
        entries.append(
            {
                "username": uname,
                "uid": int(uid),
                "slot": slot,
                "mark": QOS_MARK_BIT | slot,
                "speed_mbps": spd,
            }
        )
    return entries


def _run(cmd: list[str], input_text: str | None = None, check: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        input=input_text,
        text=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE if check else subprocess.DEVNULL,
        check=check,
        timeout=5,
    )


def _kernel_qos_healthy(iface: str, active_count: int) -> bool:
    if active_count == 0:
        if Path(f"/sys/class/net/{IFB_DEV}").exists():
            return False
        res = subprocess.run(
            ["nft", "list", "table", "inet", NFT_TABLE],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=2,
        )
        return res.returncode != 0

    if not Path(f"/sys/class/net/{IFB_DEV}").exists():
        return False
    r_nft = subprocess.run(
        ["nft", "list", "table", "inet", NFT_TABLE],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        timeout=2,
    )
    if r_nft.returncode != 0:
        return False
    r_tc = subprocess.run(
        ["tc", "qdisc", "show", "dev", IFB_DEV],
        capture_output=True,
        text=True,
        timeout=2,
    )
    if r_tc.returncode != 0 or "htb" not in r_tc.stdout:
        return False
    r_ing = subprocess.run(
        ["tc", "filter", "show", "dev", iface, "parent", "ffff:"],
        capture_output=True,
        text=True,
        timeout=2,
    )
    return r_ing.returncode == 0 and "connmark" in r_ing.stdout and "continue" in r_ing.stdout and "mirred" in r_ing.stdout


def _teardown_qos(iface: str) -> None:
    _run(["nft", "delete", "table", "inet", NFT_TABLE])
    _run(["tc", "qdisc", "del", "dev", iface, "ingress"])
    _run(["tc", "qdisc", "del", "dev", IFB_DEV, "root"])
    _run(["ip", "link", "del", IFB_DEV])


def _apply_qos(iface: str, ssh_entries: list[dict], xray_entries: list[dict]) -> None:
    # 1. Ensure virtual IFB interface for ingress (Download) shaping
    _run(["modprobe", "ifb", "numifbs=1"])
    for mod in ("sch_htb", "sch_fq_codel", "act_connmark", "act_mirred", "cls_fw"):
        _run(["modprobe", mod])

    if not Path(f"/sys/class/net/{IFB_DEV}").exists():
        _run(["ip", "link", "add", IFB_DEV, "type", "ifb"], check=True)
    _run(["ip", "link", "set", "dev", IFB_DEV, "up"], check=True)
    _run(["ip", "link", "set", "dev", IFB_DEV, "txqueuelen", "4096"])

    # 2. Dedicated nftables table (never touches iptables-nft ALYAN_ZIVPN / ALYAN_SSH_GUARD)
    nft_lines = [
        f"add table inet {NFT_TABLE}",
        f"delete table inet {NFT_TABLE}",
        f"table inet {NFT_TABLE} {{",
        "    chain output_mark {",
        "        type route hook output priority mangle; policy accept;",
        f'        oifname != "{iface}" return',
        f"        meta mark & 0x{QOS_MASK:x} == 0x{QOS_MASK:x} ct mark set meta mark return",
    ]
    for e in ssh_entries:
        nft_lines.append(f"        meta skuid {e['uid']} ct mark set 0x{e['mark']:x} return")
    nft_lines.extend(["    }", "}"])
    _run(["nft", "-f", "-"], input_text="\n".join(nft_lines) + "\n", check=True)

    # 3. Redirect ONLY QoS-marked incoming traffic on iface -> ifb0 (bypass everything else)
    _run(["tc", "qdisc", "del", "dev", iface, "ingress"])
    _run(["tc", "qdisc", "add", "dev", iface, "handle", "ffff:", "ingress"], check=True)
    _run(
        ["tc", "filter", "add", "dev", iface, "parent", "ffff:", "prio", "1", "protocol", "all", "matchall", "action", "connmark", "continue"],
        check=True,
    )
    _run(
        [
            "tc", "filter", "add", "dev", iface, "parent", "ffff:", "prio", "2", "protocol", "all",
            "handle", f"0x{QOS_MARK_BIT:x}/0x{QOS_MASK:x}", "fw",
            "action", "mirred", "egress", "redirect", "dev", IFB_DEV,
        ],
        check=True,
    )

    # 4. Build HTB download tree + fq_codel leaves on ifb0
    _run(["tc", "qdisc", "del", "dev", IFB_DEV, "root"])
    _run(["tc", "qdisc", "add", "dev", IFB_DEV, "root", "handle", "1:", "htb", "default", "ffff", "r2q", "100"], check=True)
    _run(["tc", "class", "add", "dev", IFB_DEV, "parent", "1:", "classid", "1:1", "htb", "rate", "10gbit", "ceil", "10gbit", "burst", "1m"], check=True)
    _run(["tc", "class", "add", "dev", IFB_DEV, "parent", "1:1", "classid", "1:ffff", "htb", "rate", "10gbit", "ceil", "10gbit", "burst", "1m"], check=True)
    _run(["tc", "qdisc", "add", "dev", IFB_DEV, "parent", "1:ffff", "handle", "ffff:", "fq_codel", "limit", "1024", "noecn"])

    for e in [*ssh_entries, *xray_entries]:
        slot_hex = f"{e['slot']:x}"
        mark_hex = f"0x{e['mark']:x}"
        rate_kbit = max(64, int(round(float(e["speed_mbps"]) * 1000)))
        burst = max(16384, min(262144, int(rate_kbit * 125 // 20)))
        quantum = max(1514, min(60000, int(rate_kbit * 125 // 100)))
        _run(
            [
                "tc", "class", "add", "dev", IFB_DEV, "parent", "1:1", "classid", f"1:{slot_hex}",
                "htb", "rate", f"{rate_kbit}kbit", "ceil", f"{rate_kbit}kbit",
                "burst", str(burst), "cburst", str(burst), "quantum", str(quantum),
            ],
            check=True,
        )
        _run(["tc", "qdisc", "add", "dev", IFB_DEV, "parent", f"1:{slot_hex}", "handle", f"{slot_hex}:", "fq_codel", "limit", "1024", "noecn"])
        _run(["tc", "filter", "add", "dev", IFB_DEV, "parent", "1:", "protocol", "all", "prio", "10", "handle", mark_hex, "fw", "classid", f"1:{slot_hex}"], check=True)


def sync_qos(conn: sqlite3.Connection, force: bool = False) -> dict:
    """Synchronize Linux kernel download speed caps with DB state safely under flock."""
    iface = detect_iface(conn)
    ssh_entries = get_ssh_qos_entries(conn)
    xray_entries = get_xray_qos_entries(conn)
    desired = {
        "iface": iface,
        "ssh": [{"uid": e["uid"], "slot": e["slot"], "mark": e["mark"], "speed_mbps": e["speed_mbps"]} for e in ssh_entries],
        "xray": [{"uuid": e["uuid"], "slot": e["slot"], "mark": e["mark"], "speed_mbps": e["speed_mbps"]} for e in xray_entries],
    }
    desired_txt = json.dumps(desired, sort_keys=True)
    active_count = len(ssh_entries) + len(xray_entries)

    LOCK_FILE.parent.mkdir(parents=True, exist_ok=True)
    with LOCK_FILE.open("w", encoding="utf-8") as lfh:
        fcntl.flock(lfh.fileno(), fcntl.LOCK_EX)
        try:
            if not force and STATE_FILE.exists():
                try:
                    if STATE_FILE.read_text(encoding="utf-8") == desired_txt and _kernel_qos_healthy(iface, active_count):
                        return {"ok": True, "changed": False, "iface": iface, "ssh_capped": len(ssh_entries), "xray_capped": len(xray_entries)}
                except Exception:
                    pass

            if active_count == 0:
                _teardown_qos(iface)
            else:
                _apply_qos(iface, ssh_entries, xray_entries)

            tmp = STATE_FILE.with_suffix(".tmp")
            tmp.write_text(desired_txt, encoding="utf-8")
            os.chmod(tmp, 0o644)
            os.replace(tmp, STATE_FILE)
            return {"ok": True, "changed": True, "iface": iface, "ssh_capped": len(ssh_entries), "xray_capped": len(xray_entries)}
        finally:
            fcntl.flock(lfh.fileno(), fcntl.LOCK_UN)
