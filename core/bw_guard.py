#!/usr/bin/env python3
"""
Alyan Webpanel — Persistent VPS Bandwidth Pool & Safe Auto-Stop Guard
Tracks cumulative NIC RX/TX across reboots (seeded from vnstat if available),
monitors billing cycle quotas in decimal GB/TB (1 TB = 1000 GB),
emits 80%/90%/100% Telegram alerts, and safely stops tunnel daemons at 100%
while keeping SSH :22, Nginx/Webpanel :2026, and Telegram Bot online.
"""
import calendar
import datetime as dt
import json
import sqlite3
import subprocess
import time
from pathlib import Path

TUNNEL_UNITS_CORE = (
    "alyan-sshd",
    "alyan-wsd",
    "dropbear",
    "haproxy",
    "xray",
)
TUNNEL_UNITS_ALL = TUNNEL_UNITS_CORE + (
    "alyan-zivpn",
    "alyan-mtproto",
    "badvpn-udpgw",
)


def cycle_window(today: dt.date, reset_day: int) -> tuple[dt.date, dt.date, int]:
    rd = max(1, min(28, int(reset_day or 1)))
    if today.day >= rd:
        start = dt.date(today.year, today.month, rd)
        ny, nm = (today.year + 1, 1) if today.month == 12 else (today.year, today.month + 1)
    else:
        py, pm = (today.year - 1, 12) if today.month == 1 else (today.year, today.month - 1)
        last_d = calendar.monthrange(py, pm)[1]
        start = dt.date(py, pm, min(rd, last_d))
        ny, nm = today.year, today.month
    last_next = calendar.monthrange(ny, nm)[1]
    nxt = dt.date(ny, nm, min(rd, last_next))
    days_left = max(0, (nxt - today).days)
    return start, nxt, days_left


def _read_vnstat_seed(iface: str, cycle_start: dt.date) -> tuple[int, int, int, int]:
    """Read cumulative & cycle RX/TX bytes from vnstat JSON if present."""
    for args in (
        ["vnstat", "-i", iface, "--json"],
        ["vnstat", "--json"],
    ):
        try:
            raw = subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL, timeout=3.0)
            data = json.loads(raw)
            ifaces = data.get("interfaces") or []
            if not ifaces:
                continue
            entry = next((x for x in ifaces if x.get("name") == iface), ifaces[0])
            traffic = entry.get("traffic") or {}
            tot = traffic.get("total") or {}
            all_rx = int(tot.get("rx") or 0)
            all_tx = int(tot.get("tx") or 0)

            days = traffic.get("day") or []
            months = traffic.get("month") or []
            cyc_rx, cyc_tx = 0, 0
            found_day = False
            for d in days:
                dd = d.get("date") or {}
                try:
                    d_obj = dt.date(int(dd["year"]), int(dd["month"]), int(dd["day"]))
                except Exception:
                    continue
                if d_obj >= cycle_start:
                    found_day = True
                    cyc_rx += int(d.get("rx") or 0)
                    cyc_tx += int(d.get("tx") or 0)

            if not found_day and cycle_start.day == 1:
                for m in months:
                    md = m.get("date") or {}
                    if md.get("year") == cycle_start.year and md.get("month") == cycle_start.month:
                        cyc_rx = int(m.get("rx") or 0)
                        cyc_tx = int(m.get("tx") or 0)
                        break

            return cyc_rx, cyc_tx, all_rx, all_tx
        except Exception:
            continue
    return 0, 0, 0, 0


def _load_raw_state(conn: sqlite3.Connection) -> dict:
    row = conn.execute("SELECT value FROM settings WHERE key = 'vps_bw_json'").fetchone()
    raw = {}
    if row and row["value"]:
        try:
            raw = json.loads(row["value"])
        except Exception:
            raw = {}
    if not isinstance(raw, dict):
        raw = {}
    return raw


def _save_raw_state(conn: sqlite3.Connection, st: dict):
    conn.execute(
        "INSERT INTO settings (key, value) VALUES ('vps_bw_json', ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (json.dumps(st),),
    )


def _normalize_state(raw: dict, today: dt.date) -> dict:
    rd = max(1, min(28, int(raw.get("reset_day", 1) or 1)))
    cyc_start, _, _ = cycle_window(today, rd)
    mode = "both" if str(raw.get("mode") or "tx").lower() == "both" else "tx"
    limit_gb = max(0.0, float(raw.get("limit_gb") or 0.0))
    alerted = [int(x) for x in (raw.get("alerted") or []) if int(x) in (80, 90, 100)]
    return {
        "initialized": bool(raw.get("initialized", False)),
        "limit_gb": round(limit_gb, 3),
        "mode": mode,
        "reset_day": rd,
        "cycle_key": str(raw.get("cycle_key") or cyc_start.isoformat()),
        "cycle_rx": max(0, int(raw.get("cycle_rx") or 0)),
        "cycle_tx": max(0, int(raw.get("cycle_tx") or 0)),
        "all_rx": max(0, int(raw.get("all_rx") or 0)),
        "all_tx": max(0, int(raw.get("all_tx") or 0)),
        "last_nic_rx": max(0, int(raw.get("last_nic_rx") or 0)),
        "last_nic_tx": max(0, int(raw.get("last_nic_tx") or 0)),
        "last_persist_ts": int(raw.get("last_persist_ts") or 0),
        "alerted": sorted(set(alerted)),
        "capped": bool(raw.get("capped", False)),
        "capped_at": int(raw.get("capped_at") or 0),
    }


def _build_summary(st: dict, today: dt.date, boot_rx: int, boot_tx: int) -> dict:
    _, _, days_left = cycle_window(today, st["reset_day"])
    mode = st["mode"]
    used_bytes = st["cycle_tx"] if mode == "tx" else (st["cycle_rx"] + st["cycle_tx"])
    limit_gb = float(st["limit_gb"])
    limit_bytes = int(round(limit_gb * 1_000_000_000)) if limit_gb > 0 else 0
    pct = round((used_bytes / limit_bytes) * 100.0, 2) if limit_bytes > 0 else 0.0
    return {
        "limit_gb": limit_gb,
        "mode": mode,
        "reset_day": st["reset_day"],
        "days_left": days_left,
        "cycle_key": st["cycle_key"],
        "cycle_rx": st["cycle_rx"],
        "cycle_tx": st["cycle_tx"],
        "used_bytes": used_bytes,
        "limit_bytes": limit_bytes,
        "pct": pct,
        "all_rx": st["all_rx"],
        "all_tx": st["all_tx"],
        "boot_rx": max(0, int(boot_rx)),
        "boot_tx": max(0, int(boot_tx)),
        "capped": bool(st["capped"]),
        "capped_at": int(st["capped_at"]),
    }


def stop_tunnel_services():
    for unit in TUNNEL_UNITS_ALL:
        try:
            r = subprocess.run(["systemctl", "is-active", "--quiet", unit], stderr=subprocess.DEVNULL, timeout=3)
            if r.returncode == 0:
                subprocess.run(["systemctl", "stop", unit], stderr=subprocess.DEVNULL, timeout=12)
        except Exception:
            pass


def resume_tunnel_services(conn: sqlite3.Connection):
    units = list(TUNNEL_UNITS_CORE)
    for opt_unit in ("badvpn-udpgw",):
        if Path(f"/etc/systemd/system/{opt_unit}.service").exists():
            units.append(opt_unit)

    try:
        z_row = conn.execute("SELECT value FROM settings WHERE key = 'zivpn_json'").fetchone()
        if z_row and z_row["value"]:
            zj = json.loads(z_row["value"])
            if zj.get("enabled") and Path("/usr/local/bin/zivpn").exists():
                units.append("alyan-zivpn")
    except Exception:
        pass
    try:
        m_row = conn.execute("SELECT value FROM settings WHERE key = 'mtproto_json'").fetchone()
        if m_row and m_row["value"]:
            mj = json.loads(m_row["value"])
            if mj.get("enabled"):
                units.append("alyan-mtproto")
    except Exception:
        pass

    for unit in units:
        try:
            subprocess.run(["systemctl", "start", unit], stderr=subprocess.DEVNULL, timeout=12)
        except Exception:
            pass


def _fmt_gb(nbytes: int) -> str:
    gb = nbytes / 1_000_000_000.0
    if gb >= 1000.0:
        return f"{gb / 1000.0:.2f} TB ({gb:.0f} GB)"
    return f"{gb:.2f} GB"


def sync_vps_bandwidth(
    conn: sqlite3.Connection,
    iface: str,
    rx_tot: int,
    tx_tot: int,
    *,
    alert_fn=None,
    persist: bool = True,
    enforce: bool = True,
    enforce_recheck: bool = False,
    force_save: bool = False,
) -> dict:
    today = dt.date.today()
    now_ts = int(time.time())
    if persist and not conn.in_transaction:
        conn.execute("BEGIN IMMEDIATE")
    st = _normalize_state(_load_raw_state(conn), today)
    cyc_start, _, _ = cycle_window(today, st["reset_day"])
    expected_key = cyc_start.isoformat()
    dirty = False

    if not st["initialized"]:
        c_rx, c_tx, a_rx, a_tx = _read_vnstat_seed(iface, cyc_start)
        st["initialized"] = True
        st["cycle_key"] = expected_key
        st["cycle_rx"] = max(c_rx, st["cycle_rx"])
        st["cycle_tx"] = max(c_tx, st["cycle_tx"])
        st["all_rx"] = max(a_rx, st["all_rx"], rx_tot)
        st["all_tx"] = max(a_tx, st["all_tx"], tx_tot)
        st["last_nic_rx"] = max(0, int(rx_tot))
        st["last_nic_tx"] = max(0, int(tx_tot))
        dirty = True
    else:
        d_rx = (rx_tot - st["last_nic_rx"]) if rx_tot >= st["last_nic_rx"] else rx_tot
        d_tx = (tx_tot - st["last_nic_tx"]) if tx_tot >= st["last_nic_tx"] else tx_tot
        if d_rx > 0 or d_tx > 0:
            st["cycle_rx"] += d_rx
            st["cycle_tx"] += d_tx
            st["all_rx"] += d_rx
            st["all_tx"] += d_tx
            dirty = True
        st["last_nic_rx"] = max(0, int(rx_tot))
        st["last_nic_tx"] = max(0, int(tx_tot))

    if st["cycle_key"] != expected_key:
        st["cycle_key"] = expected_key
        st["cycle_rx"] = 0
        st["cycle_tx"] = 0
        st["alerted"] = []
        if st["capped"]:
            st["capped"] = False
            st["capped_at"] = 0
            if enforce:
                resume_tunnel_services(conn)
                if alert_fn:
                    alert_fn("♻️ Monthly VPS Bandwidth cycle reset — tunnel services automatically resumed.")
        dirty = True

    summary = _build_summary(st, today, rx_tot, tx_tot)
    if enforce and summary["limit_bytes"] > 0:
        pct = summary["pct"]
        mode_lbl = "Outbound (TX)" if st["mode"] == "tx" else "Combined (RX+TX)"
        used_str = _fmt_gb(summary["used_bytes"])
        lim_str = _fmt_gb(summary["limit_bytes"])

        if pct >= 100.0:
            if 100 not in st["alerted"]:
                st["alerted"].append(100)
                st["alerted"] = sorted(set(st["alerted"]))
                dirty = True
                if alert_fn:
                    alert_fn(
                        f"⛔ *VPS Bandwidth Cap Reached (100%)*\n"
                        f"Usage: `{used_str}` / `{lim_str}` ({mode_lbl})\n"
                        f"Tunnel services stopped safely. SSH `:22` & Webpanel stay online."
                    )
            if not st["capped"]:
                st["capped"] = True
                st["capped_at"] = now_ts
                dirty = True
                stop_tunnel_services()
                try:
                    conn.execute(
                        "INSERT INTO audit_log (created_at, actor, action, detail, ip) VALUES (?, 'alyan-guard', 'vps_bw_cap', ?, 'local')",
                        (dt.datetime.now().strftime("%H:%M:%S"), f"Stopped tunnels at {used_str} / {lim_str}"),
                    )
                except Exception:
                    pass
            elif enforce_recheck:
                stop_tunnel_services()
        elif pct >= 90.0 and 90 not in st["alerted"]:
            st["alerted"].append(90)
            st["alerted"] = sorted(set(st["alerted"]))
            dirty = True
            if alert_fn:
                alert_fn(
                    f"🔶 *VPS Bandwidth Warning (90%)*\n"
                    f"Usage: `{used_str}` / `{lim_str}` ({mode_lbl})"
                )
        elif pct >= 80.0 and 80 not in st["alerted"]:
            st["alerted"].append(80)
            st["alerted"] = sorted(set(st["alerted"]))
            dirty = True
            if alert_fn:
                alert_fn(
                    f"⚠️ *VPS Bandwidth Notice (80%)*\n"
                    f"Usage: `{used_str}` / `{lim_str}` ({mode_lbl})"
                )

    if persist and (dirty or force_save or (now_ts - st["last_persist_ts"] >= 15)):
        st["last_persist_ts"] = now_ts
        _save_raw_state(conn, st)

    return _build_summary(st, today, rx_tot, tx_tot)


def get_summary(conn: sqlite3.Connection, iface: str, rx_tot: int, tx_tot: int) -> dict:
    return sync_vps_bandwidth(conn, iface, rx_tot, tx_tot, persist=False, enforce=False, force_save=False)


def update_vps_bw_settings(
    conn: sqlite3.Connection,
    iface: str,
    rx_tot: int,
    tx_tot: int,
    payload_bw: dict,
) -> tuple[dict, str]:
    today = dt.date.today()
    if not conn.in_transaction:
        conn.execute("BEGIN IMMEDIATE")
    st = _normalize_state(_load_raw_state(conn), today)
    if not st["initialized"]:
        sync_vps_bandwidth(conn, iface, rx_tot, tx_tot, enforce=False, force_save=True)
        st = _normalize_state(_load_raw_state(conn), today)

    action = str(payload_bw.get("action") or "").strip().lower()
    if "mode" in payload_bw:
        m = str(payload_bw.get("mode") or "tx").strip().lower()
        if m not in ("tx", "both"):
            raise ValueError("Count mode must be 'tx' or 'both'")
        st["mode"] = m

    if "reset_day" in payload_bw and payload_bw.get("reset_day") not in (None, ""):
        rd = int(payload_bw["reset_day"])
        if rd < 1 or rd > 28:
            raise ValueError("Cycle reset day must be between 1 and 28")
        st["reset_day"] = rd
        cyc_start, _, _ = cycle_window(today, rd)
        st["cycle_key"] = cyc_start.isoformat()

    if "limit_gb" in payload_bw and payload_bw.get("limit_gb") not in (None, ""):
        lgb = float(payload_bw["limit_gb"])
        if lgb < 0 or lgb > 1_000_000:
            raise ValueError("Bandwidth limit must be 0 (Unlimited) or positive GB")
        st["limit_gb"] = round(lgb, 3)

    if action == "reset":
        st["cycle_rx"] = 0
        st["cycle_tx"] = 0
        st["last_nic_rx"] = max(0, int(rx_tot))
        st["last_nic_tx"] = max(0, int(tx_tot))
        st["alerted"] = []
        cyc_start, _, _ = cycle_window(today, st["reset_day"])
        st["cycle_key"] = cyc_start.isoformat()

    summary = _build_summary(st, today, rx_tot, tx_tot)
    if summary["limit_bytes"] <= 0 or summary["pct"] < 100.0:
        if summary["limit_bytes"] <= 0:
            st["alerted"] = []
        else:
            st["alerted"] = [t for t in st["alerted"] if t <= int(summary["pct"]) and t < 100]
        was_capped = bool(st["capped"])
        st["capped"] = False
        st["capped_at"] = 0
        if was_capped or action in ("reset", "resume"):
            resume_tunnel_services(conn)
    elif action == "resume":
        raise ValueError("Current bandwidth usage still exceeds limit — increase limit or reset usage first")

    st["last_persist_ts"] = int(time.time())
    _save_raw_state(conn, st)
    final_sum = _build_summary(st, today, rx_tot, tx_tot)
    detail = (
        f"limit_gb={final_sum['limit_gb']} mode={final_sum['mode']} "
        f"reset_day={final_sum['reset_day']} action={action or 'save'}"
    )
    return final_sum, detail
