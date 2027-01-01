#!/usr/bin/env python3
"""
Alyan Webpanel — Professional Command Deck Telegram Bot (bot/alyan-bot.py)
Runs as `alyan-bot.service` (`User=_alyanpanel`), communicating with `/usr/local/bin/alyan-ctl`.
Features:
  • Smooth in-place menu navigation (`editMessageText` with safe `sendMessage` fallback)
  • Full management for SSH (/alyan), Xray (VLESS/VMess/Trojan), ZiVPN UDP, MTProto Proxy
  • 1-tap Quick Trial generator (30m / 1h / 2h / 6h) & one-tap creation presets
  • Per-user inspector (Ticket, Sub Link, Renew +30d, Reset GB, Enable/Disable, 2-step Delete)
  • Built-in Client Support Chat Inbox (read threads, mark read, inline reply from Telegram)
  • Live Server Status, Daemon Restart & Activity Log + 2FA Approval Alerts
"""
import asyncio
import base64
import html
import json
import os
import secrets
import time
import urllib.parse
from typing import Any

import httpx

CTL_BIN = "/usr/local/bin/alyan-ctl"
PAGE_SIZE = 6

# Per-chat interactive state
WIZARDS: dict[int, dict[str, Any]] = {}
# Short callback reference cache so callback_data stays well under Telegram's 64-byte limit
# chat_id -> {short_id: real_value}
REF_CACHE: dict[int, dict[str, str]] = {}
# Track which bot tokens already registered slash commands via setMyCommands
COMMANDS_SYNCED_FOR: set[str] = set()

BOT_COMMANDS = [
    {"command": "start", "description": "Open Alyan Control Deck"},
    {"command": "status", "description": "Live CPU, RAM, Network & Daemons"},
    {"command": "ssh", "description": "SSH / WS (/alyan) Accounts"},
    {"command": "xray", "description": "VLESS / VMess / Trojan Clients"},
    {"command": "zivpn", "description": "ZiVPN UDP (5667 · Hop 6000-19999)"},
    {"command": "mtproto", "description": "Telegram MTProto Proxy"},
    {"command": "trial", "description": "1-Tap Quick Trial Generator"},
    {"command": "chat", "description": "Client Support Chat Inbox"},
    {"command": "restart", "description": "Daemon Control & Restart"},
    {"command": "cancel", "description": "Cancel active input wizard"},
]


async def ctl(subcmd: list[str]) -> dict[str, Any]:
    """Execute privileged root command via alyan-ctl and decode JSON response."""
    prefix = [CTL_BIN] if os.geteuid() == 0 else ["sudo", "-n", CTL_BIN]
    proc = await asyncio.create_subprocess_exec(
        *prefix,
        "--actor",
        "telegram",
        "--client-ip",
        "telegram-bot",
        *subcmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    out_b, err_b = await asyncio.wait_for(proc.communicate(), timeout=40.0)
    txt = out_b.decode("utf-8", errors="ignore").strip()
    parsed = {}
    if txt:
        try:
            parsed = json.loads(txt.splitlines()[-1])
        except Exception:
            pass
    if proc.returncode != 0:
        raise RuntimeError(parsed.get("error") or err_b.decode("utf-8", errors="ignore").strip() or "Command failed")
    return parsed


def fmt_bytes(b: int | float) -> str:
    val = max(0.0, float(b or 0))
    if val < 1024:
        return f"{int(round(val))} B"
    if val >= 1073741824:
        return f"{val / 1073741824:.2f} GB"
    if val >= 1048576:
        return f"{val / 1048576:.2f} MB"
    return f"{val / 1024:.2f} KB"


def fmt_rate(bps: float) -> str:
    bits = max(0.0, float(bps or 0)) * 8.0
    if bits >= 1_000_000:
        return f"{bits / 1_000_000:.1f} Mbps"
    if bits >= 1_000:
        return f"{bits / 1_000:.0f} Kbps"
    return f"{bits:.0f} bps"


def fmt_speed_cap(val: Any) -> str:
    try:
        n = float(val or 0)
    except (TypeError, ValueError):
        return "Unlimited"
    if n <= 0:
        return "Unlimited"
    s = str(int(n)) if n.is_integer() else f"{n:.2f}".rstrip("0").rstrip(".")
    return f"{s} Mbps (DL)"


def fmt_ts(ts: int) -> str:
    if not ts:
        return ""
    return time.strftime("%H:%M", time.localtime(int(ts)))


def safe_html(text: str, limit: int = 3950) -> str:
    if len(text) <= limit:
        return text
    return text[: limit - 32] + "\n\n<i>…(output truncated)</i>"


def sub_link(item: dict, cfg: dict | None = None) -> str:
    tok = str(item.get("sub_token") or "").strip()
    dom = str((cfg or {}).get("domain") or "").strip()
    if not tok or not dom or dom == "localhost":
        return ""
    return f"https://{dom}/sub/{tok}"


def gen_pass(length: int = 8) -> str:
    alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(length))


def put_ref(chat_id: int, prefix: str, idx: int, real_id: str) -> str:
    """Store a full identifier in per-chat cache and return a compact callback key."""
    store = REF_CACHE.setdefault(chat_id, {})
    if len(store) > 300:
        store.clear()
    key = f"{prefix}{idx}"
    store[key] = str(real_id)
    return key


def get_ref(chat_id: int, key: str) -> str | None:
    return REF_CACHE.get(chat_id, {}).get(key)


# ─── Rich Account Cards (Forward-Ready to Clients) ──────────────────────────
def build_ssh_card_html(item: dict, cfg: dict) -> str:
    domain = str(cfg.get("domain") or cfg.get("ip") or "localhost")
    u = html.escape(item["username"])
    p = html.escape(item["password"])
    d = html.escape(domain)
    exp = html.escape(item["expiry"])
    gb = f"{item['gb_limit']} GB" if item.get("gb_limit", 0) > 0 else "Unlimited"
    used = fmt_bytes(item.get("used_bytes", 0))
    ip_cap = f"{item['ip_limit']} IP" if item.get("ip_limit", 0) > 0 else "Unlimited"
    spd_cap = fmt_speed_cap(item.get("speed_limit", 0))
    st = "🔴 DISABLED" if item.get("status") == "disabled" else f"🟢 ACTIVE ({item.get('online', 0)} live)"
    payload = f"GET /alyan HTTP/1.1[crlf]Host: {d}[crlf]Upgrade: websocket[crlf]Connection: Upgrade[crlf][crlf]"
    surl = sub_link(item, cfg)
    sub_line = f"\n🌐 <b>Client Portal:</b> {html.escape(surl)}" if surl else ""
    return (
        f"🔐 <b>ALYAN SSH / WS ACCOUNT</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"👤 <b>Username:</b> <code>{u}</code> [{st}]\n"
        f"🔑 <b>Password:</b> <code>{p}</code>\n"
        f"🌐 <b>Host / SNI:</b> <code>{d}</code>\n"
        f"📅 <b>Expires:</b> <code>{exp}</code>\n"
        f"📊 <b>Quota:</b> {used} / {gb} · <b>Limit:</b> {ip_cap}\n"
        f"⚡ <b>Speed Cap:</b> {spd_cap}{sub_line}\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🔌 <b>Direct SSH:</b> <code>22, 109, 143</code> · <b>SSL:</b> <code>443</code>\n"
        f"⚡ <b>SSH WS:</b> <code>80</code> &amp; <code>443</code> (<code>/alyan</code>)\n\n"
        f"📋 <b>HTTP Injector Payload:</b>\n"
        f"<pre>{payload}</pre>"
    )


def build_xray_card_html(item: dict, cfg: dict, show_links: bool = True) -> str:
    domain = str(cfg.get("domain") or cfg.get("ip") or "localhost")
    proto = item["proto"]
    u = item["username"]
    uid = item["uuid"]
    tag = urllib.parse.quote(f"Alyan-{u}")
    gb = f"{item['gb_limit']} GB" if item.get("gb_limit", 0) > 0 else "Unlimited"
    used = fmt_bytes(item.get("used_bytes", 0))
    ip_cap = f"{item['ip_limit']} IP" if item.get("ip_limit", 0) > 0 else "Unlimited"
    spd_cap = fmt_speed_cap(item.get("speed_limit", 0))
    st = "🔴 DISABLED" if item.get("status") == "disabled" else f"🟢 ACTIVE ({item.get('online', 0)} live)"
    surl = sub_link(item, cfg)
    sub_line = f"\n🌐 <b>Client Portal:</b> {html.escape(surl)}" if surl else ""
    lines = [
        f"⚡ <b>ALYAN {proto.upper()} CLIENT</b>",
        "━━━━━━━━━━━━━━━━━━━━━━",
        f"👤 <b>Client:</b> <code>{html.escape(u)}</code> [{st}]",
        f"🔑 <b>UUID / Key:</b> <code>{html.escape(uid)}</code>",
        f"📅 <b>Expires:</b> <code>{html.escape(item['expiry'])}</code>",
        f"📊 <b>Quota:</b> {used} / {gb} · <b>Limit:</b> {ip_cap}\n⚡ <b>Speed Cap:</b> {spd_cap}{sub_line}",
    ]
    if show_links:
        uris = []
        if proto == "vless":
            uris.append(("VLESS WS TLS (443)", f"vless://{uid}@{domain}:443?encryption=none&security=tls&sni={domain}&type=ws&host={domain}&path=%2Falyan-vless#{tag}-WS"))
            uris.append(("VLESS WS HTTP (80)", f"vless://{uid}@{domain}:80?encryption=none&security=none&type=ws&host={domain}&path=%2Falyan-vless#{tag}-80"))
            uris.append(("VLESS gRPC (443)", f"vless://{uid}@{domain}:443?encryption=none&security=tls&sni={domain}&type=grpc&serviceName=alyan-vless-grpc#{tag}-gRPC"))
            uris.append(("VLESS XHTTP (443)", f"vless://{uid}@{domain}:443?encryption=none&security=tls&sni={domain}&type=xhttp&host={domain}&path=%2Falyan-xhttp#{tag}-XHTTP"))
        elif proto == "vmess":
            for prt, tls in (("443", "tls"), ("80", "")):
                obj = {
                    "v": "2", "ps": f"Alyan-{u}-{prt}", "add": domain, "port": prt,
                    "id": uid, "aid": "0", "scy": "auto", "net": "ws", "type": "none",
                    "host": domain, "path": "/alyan-vmess", "tls": tls, "sni": domain if tls else "",
                }
                b64 = base64.b64encode(json.dumps(obj, separators=(",", ":")).encode()).decode()
                uris.append((f"VMess WS ({prt})", f"vmess://{b64}"))
        elif proto == "trojan":
            uris.append(("Trojan TCP TLS (443)", f"trojan://{uid}@{domain}:443?security=tls&sni={domain}&type=tcp#{tag}-TCP"))
            uris.append(("Trojan WS TLS (443)", f"trojan://{uid}@{domain}:443?security=tls&sni={domain}&type=ws&host={domain}&path=%2Falyan-trojan#{tag}-WS"))
            uris.append(("Trojan gRPC (443)", f"trojan://{uid}@{domain}:443?security=tls&sni={domain}&type=grpc&serviceName=alyan-trojan-grpc#{tag}-gRPC"))
        lines.append("━━━━━━━━━━━━━━━━━━━━━━")
        for label, link in uris:
            lines.append(f"<b>{html.escape(label)}:</b>\n<code>{html.escape(link)}</code>")
    return safe_html("\n\n".join(lines))


def build_zivpn_card_html(item: dict, cfg: dict) -> str:
    zcfg = cfg.get("zivpn", {})
    host = str(item.get("host") or zcfg.get("public_host") or cfg.get("domain") or cfg.get("ip") or "localhost")
    port = item.get("port") or zcfg.get("port") or 5667
    hop = item.get("hop_range") or f"{zcfg.get('hop_start', 6000)}-{zcfg.get('hop_end', 19999)}"
    obfs = item.get("obfs") or zcfg.get("obfs") or "zivpn"
    gb = f"{item['gb_limit']} GB" if float(item.get("gb_limit") or 0) > 0 else "Unlimited"
    used = fmt_bytes(item.get("used_bytes", 0))
    ip_lim = int(item.get("ip_limit") or 0)
    ip_lbl = f"{ip_lim} Users" if ip_lim > 0 else "Unlimited"
    online_n = int(item.get("online") or 0)
    spd = fmt_rate(item.get("bps", 0))
    st = "🔴 DISABLED" if item.get("status") == "disabled" else f"🟢 ACTIVE ({online_n} live)"
    surl = sub_link(item, cfg)
    sub_line = f"\n🌐 <b>Client Portal:</b> {html.escape(surl)}" if surl else ""
    ticket = (
        f"Host / IP : {host}\n"
        f"UDP Port  : {port} (Hop {hop})\n"
        f"OBFS Pass : {obfs}\n"
        f"Password  : {item['password']}\n"
        f"Quota     : {used} / {gb}\n"
        f"Devices   : {ip_lbl}\n"
        f"Expiry    : {item['expiry']}"
    )
    return (
        f"🌐 <b>ALYAN ZIVPN UDP ACCOUNT</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"👤 <b>User:</b> <code>{html.escape(item['username'])}</code> [{st}]\n"
        f"🌍 <b>Host / IP:</b> <code>{html.escape(host)}</code>\n"
        f"🔌 <b>UDP Port:</b> <code>{port}</code> (Hop <code>{html.escape(str(hop))}</code>)\n"
        f"🛡 <b>OBFS:</b> <code>{html.escape(str(obfs))}</code>\n"
        f"🔑 <b>Password:</b> <code>{html.escape(item['password'])}</code>\n"
        f"📊 <b>Quota:</b> {used} / {gb} · ⚡ {spd}\n"
        f"📱 <b>Limit:</b> {ip_lbl} · 📅 <b>Expires:</b> <code>{html.escape(item['expiry'])}</code>{sub_line}\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"<pre>{html.escape(ticket)}</pre>"
    )


def build_mtp_card_html(item: dict, cfg: dict) -> tuple[str, str]:
    mcfg = cfg.get("mtproto", {})
    links = item.get("links") or []
    tg_uri = str(links[0].get("uri") or "") if links else ""
    https_uri = tg_uri.replace("tg://proxy?", "https://t.me/proxy?", 1) if tg_uri.startswith("tg://proxy?") else tg_uri
    gb = f"{item['gb_limit']} GB" if item.get("gb_limit", 0) > 0 else "Unlimited"
    used = fmt_bytes(item.get("used_bytes", 0))
    st = "🔴 DISABLED" if item.get("status") == "disabled" else f"🟢 ACTIVE ({item.get('online', 0)} live)"
    surl = sub_link(item, cfg)
    sub_line = f"\n🌐 <b>Client Portal:</b> {html.escape(surl)}" if surl else ""
    link_line = f"\n🔗 <b>Proxy Link:</b>\n<code>{html.escape(tg_uri)}</code>" if tg_uri else ""
    txt = (
        f"🛡 <b>ALYAN MTPROTO PROXY</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"👤 <b>Proxy Name:</b> <code>{html.escape(item['username'])}</code> [{st}]\n"
        f"📊 <b>Quota:</b> {used} / {gb}\n"
        f"📅 <b>Expires:</b> <code>{html.escape(item['expiry'])}</code> · <b>Port:</b> <code>{mcfg.get('port', 9443)}</code>"
        f"{sub_line}{link_line}"
    )
    return txt, https_uri


# ─── Telegram Transport Helpers ──────────────────────────────────────────────
async def tg_post(client: httpx.AsyncClient, token: str, method: str, payload: dict[str, Any]) -> dict[str, Any]:
    try:
        r = await client.post(f"https://api.telegram.org/bot{token}/{method}", json=payload)
        return r.json()
    except Exception:
        return {}


async def sync_bot_commands(client: httpx.AsyncClient, token: str) -> None:
    if not token or token in COMMANDS_SYNCED_FOR:
        return
    res = await tg_post(client, token, "setMyCommands", {"commands": BOT_COMMANDS})
    if res.get("ok"):
        COMMANDS_SYNCED_FOR.add(token)


async def send_msg(client: httpx.AsyncClient, token: str, chat_id: int, text: str, kb: dict | None = None) -> None:
    payload: dict[str, Any] = {
        "chat_id": chat_id,
        "text": safe_html(text),
        "parse_mode": "HTML",
        "disable_web_page_preview": True,
    }
    if kb:
        payload["reply_markup"] = kb
    await tg_post(client, token, "sendMessage", payload)


async def smart_reply(
    client: httpx.AsyncClient,
    token: str,
    chat_id: int,
    text: str,
    kb: dict | None = None,
    msg_id: int | None = None,
) -> None:
    """Update the existing bot menu card cleanly when msg_id exists, fallback to sendMessage."""
    clean_text = safe_html(text)
    if msg_id:
        payload: dict[str, Any] = {
            "chat_id": chat_id,
            "message_id": msg_id,
            "text": clean_text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }
        if kb:
            payload["reply_markup"] = kb
        res = await tg_post(client, token, "editMessageText", payload)
        if res.get("ok") or "message is not modified" in str(res.get("description", "")).lower():
            return
    await send_msg(client, token, chat_id, clean_text, kb)


async def answer_cb(client: httpx.AsyncClient, token: str, cb_id: str, text: str = "") -> None:
    payload: dict[str, Any] = {"callback_query_id": cb_id}
    if text:
        payload["text"] = text[:180]
    await tg_post(client, token, "answerCallbackQuery", payload)


def cancel_kb(back_cb: str = "m:home") -> dict:
    return {"inline_keyboard": [[{"text": "❌ Cancel", "callback_data": back_cb}]]}


# ─── Screen Renderers (Menu Builders) ────────────────────────────────────────
async def render_home_screen() -> tuple[str, dict]:
    ov, ch = await asyncio.gather(ctl(["overview"]), ctl(["chat-threads"]))
    cfg = ov["cfg"]
    svcs = ov.get("services", [])
    running_n = sum(1 for s in svcs if s.get("status") == "running")
    unr = int(ch.get("total_unread") or 0)
    dom = html.escape(cfg.get("domain") or "localhost")
    prt = cfg.get("panel_port") or 8443
    z_on = "🟢" if cfg.get("zivpn", {}).get("running") else "⚪"
    m_on = "🟢" if cfg.get("mtproto", {}).get("running") else "⚪"
    chat_lbl = f"💬 Support Chat ({unr} new)" if unr > 0 else "💬 Support Chat"

    text = (
        f"🔥 <b>ALYAN WEBPANEL — COMMAND BOT</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🌐 <b>Panel:</b> <code>https://{dom}:{prt}</code>\n"
        f"🖥 <b>Server:</b> <code>{html.escape(cfg.get('ip', ''))}</code> · SSL <b>{cfg.get('ssl_days', 0)}d</b> · Up <b>{html.escape(cfg.get('uptime', ''))}</b>\n"
        f"⚡ <b>Load:</b> CPU <b>{ov.get('cpu_pct', 0)}%</b> · RAM <b>{ov.get('ram_pct', 0)}%</b> · Disk <b>{ov.get('disk_pct', 0)}%</b>\n"
        f"📡 <b>Speed:</b> ↓ {fmt_rate(ov.get('rx_bps', 0))} · ↑ {fmt_rate(ov.get('tx_bps', 0))}\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🔐 <b>SSH:</b> {ov.get('ssh_online', 0)}/{ov.get('ssh_total', 0)} · "
        f"⚡ <b>Xray:</b> {ov.get('xray_online', 0)}/{ov.get('xray_total', 0)}\n"
        f"{z_on} <b>ZiVPN:</b> {ov.get('zivpn_total', 0)} · "
        f"{m_on} <b>MTProto:</b> {ov.get('mtproto_online', 0)}/{ov.get('mtproto_total', 0)}\n"
        f"⚙ <b>Stack:</b> <b>{running_n}/{len(svcs)}</b> daemons healthy"
    )
    kb = {
        "inline_keyboard": [
            [
                {"text": f"🔐 SSH ({ov.get('ssh_total', 0)})", "callback_data": "m:ssh:0"},
                {"text": f"⚡ Xray ({ov.get('xray_total', 0)})", "callback_data": "m:xray:all:0"},
            ],
            [
                {"text": f"🌐 ZiVPN UDP ({ov.get('zivpn_total', 0)})", "callback_data": "m:zivpn:0"},
                {"text": f"🛡 MTProto ({ov.get('mtproto_total', 0)})", "callback_data": "m:mtp:0"},
            ],
            [
                {"text": "⚡ 1-Tap Trial", "callback_data": "m:trial"},
                {"text": chat_lbl, "callback_data": "m:chat"},
            ],
            [
                {"text": "📊 Live Status", "callback_data": "m:status"},
                {"text": "⚙ Daemons", "callback_data": "m:svcs"},
            ],
            [
                {"text": "📜 Activity Log", "callback_data": "m:audit"},
                {"text": "🔄 Refresh", "callback_data": "m:home"},
            ],
        ]
    }
    return text, kb


async def render_status_screen() -> tuple[str, dict]:
    d = await ctl(["overview"])
    cfg = d["cfg"]
    svc_lines = []
    for s in d.get("services", []):
        dot = "🟢" if s["status"] == "running" else "🔴"
        svc_lines.append(f"{dot} <b>{html.escape(s['name'])}</b> — <code>{html.escape(s['status'])}</code> ({html.escape(s.get('mem', '—'))} · {html.escape(s.get('uptime', '—'))})")
    text = (
        f"📊 <b>LIVE SERVER TELEMETRY</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🌐 <b>Domain:</b> <code>{html.escape(cfg['domain'])}</code> · <b>SSL:</b> {cfg['ssl_days']}d\n"
        f"🖥 <b>Host:</b> <code>{html.escape(cfg['ip'])}</code> · {html.escape(cfg['os'])}\n"
        f"⏱ <b>Uptime:</b> {html.escape(cfg['uptime'])}\n"
        f"⚡ <b>CPU:</b> {d['cpu_pct']}% · <b>RAM:</b> {d['ram_pct']}% · <b>Disk:</b> {d['disk_pct']}%\n"
        f"📡 <b>Live Rate:</b> ↓ {fmt_rate(d.get('rx_bps', 0))} · ↑ {fmt_rate(d.get('tx_bps', 0))}\n"
        f"📦 <b>Total Net:</b> ↓ {fmt_bytes(d.get('rx_total', 0))} · ↑ {fmt_bytes(d.get('tx_total', 0))}\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        + "\n".join(svc_lines)
    )
    kb = {
        "inline_keyboard": [
            [
                {"text": "🔄 Refresh", "callback_data": "m:status"},
                {"text": "⚙ Restart Daemons", "callback_data": "m:svcs"},
            ],
            [{"text": "⬅ Main Menu", "callback_data": "m:home"}],
        ]
    }
    return text, kb


async def render_ssh_hub(chat_id: int, page: int = 0, query: str = "") -> tuple[str, dict]:
    res = await ctl(["ssh-list"])
    items = res.get("items", [])
    if query:
        ql = query.lower()
        items = [u for u in items if ql in u["username"].lower()]
    total = len(items)
    total_pages = max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE)
    page = max(0, min(page, total_pages - 1))
    chunk = items[page * PAGE_SIZE : (page + 1) * PAGE_SIZE]
    online_n = sum(int(u.get("online") or 0) for u in items)

    header = (
        f"🔐 <b>SSH / WS (/alyan) ACCOUNTS</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"Total: <b>{total}</b> · Online: <b>{online_n}</b>"
        + (f" · Filter: <code>{html.escape(query)}</code>" if query else "")
        + "\nTap an account to view ticket, renew, lock or delete:"
    )
    rows: list[list[dict]] = [
        [
            {"text": "➕ Create SSH", "callback_data": "wiz:ssh"},
            {"text": "⚡ Trial SSH", "callback_data": "tr:ssh"},
            {"text": "🔍 Search" if not query else "❌ Clear Filter", "callback_data": "m:ssh:0" if query else "wiz:find:ssh"},
        ]
    ]
    for i, u in enumerate(chunk):
        dot = "🔴" if u["status"] == "disabled" else ("🟢" if u.get("online") else "⚪")
        live = f" · {u['online']} live" if u.get("online") else ""
        ref = put_ref(chat_id, "s", page * PAGE_SIZE + i, u["username"])
        rows.append([{"text": f"{dot} {u['username']}{live} · exp {u['expiry']}", "callback_data": f"si:{ref}"}])

    nav = []
    if page > 0:
        nav.append({"text": "◀ Prev", "callback_data": f"m:ssh:{page - 1}"})
    if total_pages > 1:
        nav.append({"text": f"{page + 1}/{total_pages}", "callback_data": "noop"})
    if page < total_pages - 1:
        nav.append({"text": "Next ▶", "callback_data": f"m:ssh:{page + 1}"})
    if nav:
        rows.append(nav)
    rows.append([{"text": "⬅ Main Menu", "callback_data": "m:home"}])
    return header, {"inline_keyboard": rows}


async def render_ssh_detail(chat_id: int, username: str) -> tuple[str, dict]:
    res = await ctl(["ssh-list"])
    item = next((u for u in res.get("items", []) if u["username"] == username), None)
    if not item:
        return "❌ SSH account not found.", {"inline_keyboard": [[{"text": "⬅ SSH Accounts", "callback_data": "m:ssh:0"}]]}
    ref = put_ref(chat_id, "sd", 0, username)
    is_dis = item["status"] == "disabled"
    kb = {
        "inline_keyboard": [
            [
                {"text": "🔄 Renew +30d", "callback_data": f"sa:rnw:{ref}"},
                {"text": "♻ Reset GB", "callback_data": f"sa:rst:{ref}"},
            ],
            [
                {"text": "⚡ Speed Cap", "callback_data": f"sa:spd:{ref}"},
                {"text": "▶ Enable" if is_dis else "⏸ Disable", "callback_data": f"sa:tog:{ref}"},
            ],
            [
                {"text": "🗑 Delete", "callback_data": f"sa:askdel:{ref}"},
                {"text": "🔄 Refresh", "callback_data": f"si:{ref}"},
            ],
            [
                {"text": "⬅ SSH Accounts", "callback_data": "m:ssh:0"},
            ],
        ]
    }
    return build_ssh_card_html(item, res["cfg"]), kb


async def render_xray_hub(chat_id: int, proto_filter: str = "all", page: int = 0, query: str = "") -> tuple[str, dict]:
    res = await ctl(["xray-list"])
    items = res.get("items", [])
    if proto_filter in ("vless", "vmess", "trojan"):
        items = [x for x in items if x.get("proto") == proto_filter]
    if query:
        ql = query.lower()
        items = [x for x in items if ql in x["username"].lower()]
    total = len(items)
    total_pages = max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE)
    page = max(0, min(page, total_pages - 1))
    chunk = items[page * PAGE_SIZE : (page + 1) * PAGE_SIZE]
    online_n = sum(int(x.get("online") or 0) for x in items)

    header = (
        f"⚡ <b>XRAY CLIENTS ({proto_filter.upper()})</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"Total: <b>{total}</b> · Online: <b>{online_n}</b>"
        + (f" · Filter: <code>{html.escape(query)}</code>" if query else "")
    )
    rows: list[list[dict]] = [
        [
            {"text": "➕ VLESS", "callback_data": "wiz:xray:vless"},
            {"text": "➕ VMess", "callback_data": "wiz:xray:vmess"},
            {"text": "➕ Trojan", "callback_data": "wiz:xray:trojan"},
        ],
        [
            {"text": "⚡ Trial Xray", "callback_data": "tr:vless"},
            {"text": "🔍 Search" if not query else "❌ Clear", "callback_data": f"m:xray:{proto_filter}:0" if query else "wiz:find:xray"},
        ],
    ]
    for i, x in enumerate(chunk):
        dot = "🔴" if x["status"] == "disabled" else ("🟢" if x.get("online") else "⚪")
        live = f" · {x['online']} live" if x.get("online") else ""
        ref = put_ref(chat_id, "x", page * PAGE_SIZE + i, x["uuid"])
        rows.append([{"text": f"{dot} {x['username']} ({x['proto'].upper()}){live}", "callback_data": f"xi:{ref}"}])

    nav = []
    if page > 0:
        nav.append({"text": "◀ Prev", "callback_data": f"m:xray:{proto_filter}:{page - 1}"})
    if total_pages > 1:
        nav.append({"text": f"{page + 1}/{total_pages}", "callback_data": "noop"})
    if page < total_pages - 1:
        nav.append({"text": "Next ▶", "callback_data": f"m:xray:{proto_filter}:{page + 1}"})
    if nav:
        rows.append(nav)
    rows.append([{"text": "⬅ Main Menu", "callback_data": "m:home"}])
    return header, {"inline_keyboard": rows}


async def render_xray_detail(chat_id: int, uid: str) -> tuple[str, dict]:
    res = await ctl(["xray-list"])
    item = next((x for x in res.get("items", []) if x["uuid"] == uid), None)
    if not item:
        return "❌ Xray client not found.", {"inline_keyboard": [[{"text": "⬅ Xray Clients", "callback_data": "m:xray:all:0"}]]}
    ref = put_ref(chat_id, "xd", 0, uid)
    is_dis = item["status"] == "disabled"
    kb = {
        "inline_keyboard": [
            [
                {"text": "🔄 Renew +30d", "callback_data": f"xa:rnw:{ref}"},
                {"text": "♻ Reset GB", "callback_data": f"xa:rst:{ref}"},
            ],
            [
                {"text": "⚡ Speed Cap", "callback_data": f"xa:spd:{ref}"},
                {"text": "▶ Enable" if is_dis else "⏸ Disable", "callback_data": f"xa:tog:{ref}"},
            ],
            [
                {"text": "🗑 Delete", "callback_data": f"xa:askdel:{ref}"},
                {"text": "🔄 Refresh", "callback_data": f"xi:{ref}"},
            ],
            [
                {"text": "⬅ Xray Clients", "callback_data": "m:xray:all:0"},
            ],
        ]
    }
    return build_xray_card_html(item, res["cfg"], show_links=True), kb


async def render_zivpn_hub(chat_id: int, page: int = 0) -> tuple[str, dict]:
    res = await ctl(["zivpn-list"])
    cfg = res.get("cfg", {})
    ziv = cfg.get("zivpn", {})
    items = res.get("items", [])
    total = len(items)
    total_pages = max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE)
    page = max(0, min(page, total_pages - 1))
    chunk = items[page * PAGE_SIZE : (page + 1) * PAGE_SIZE]
    host = ziv.get("public_host") or (cfg.get("domain") if cfg.get("domain") != "localhost" else cfg.get("ip")) or "localhost"
    st_lbl = "🟢 ON" if ziv.get("running") else ("🟡 STARTING" if ziv.get("enabled") else "🔴 OFF")

    header = (
        f"🌐 <b>ZIVPN UDP TUNNEL</b> [{st_lbl}]\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🌍 <b>Host:</b> <code>{html.escape(str(host))}</code> · <b>Port:</b> <code>{ziv.get('port', 5667)}</code>\n"
        f"🔀 <b>Hop:</b> <code>{ziv.get('hop_start', 6000)}-{ziv.get('hop_end', 19999)}</code> · <b>OBFS:</b> <code>{html.escape(str(ziv.get('obfs', 'zivpn')))}</code>\n"
        f"👥 <b>Total Users:</b> <b>{total}</b>"
    )
    tog_btn = {"text": "🔴 Turn OFF" if ziv.get("enabled") else "🟢 Turn ON", "callback_data": f"zsvc:{0 if ziv.get('enabled') else 1}"}
    rows: list[list[dict]] = [
        [
            {"text": "➕ Create ZiVPN", "callback_data": "wiz:zivpn"},
            {"text": "⚡ Trial ZiVPN", "callback_data": "tr:zivpn"},
        ],
        [
            tog_btn,
            {"text": "🔧 Set OBFS", "callback_data": "wiz:zobfs"},
        ],
    ]
    for i, z in enumerate(chunk):
        dot = "🔴" if z["status"] == "disabled" else "🟢"
        ref = put_ref(chat_id, "z", page * PAGE_SIZE + i, z["id"])
        rows.append([{"text": f"{dot} {z['username']} · pw:{z['password']} · exp {z['expiry']}", "callback_data": f"zi:{ref}"}])

    nav = []
    if page > 0:
        nav.append({"text": "◀ Prev", "callback_data": f"m:zivpn:{page - 1}"})
    if total_pages > 1:
        nav.append({"text": f"{page + 1}/{total_pages}", "callback_data": "noop"})
    if page < total_pages - 1:
        nav.append({"text": "Next ▶", "callback_data": f"m:zivpn:{page + 1}"})
    if nav:
        rows.append(nav)
    rows.append([{"text": "⬅ Main Menu", "callback_data": "m:home"}])
    return header, {"inline_keyboard": rows}


async def render_zivpn_detail(chat_id: int, zid: str) -> tuple[str, dict]:
    res = await ctl(["zivpn-list"])
    item = next((z for z in res.get("items", []) if z["id"] == zid), None)
    if not item:
        return "❌ ZiVPN account not found.", {"inline_keyboard": [[{"text": "⬅ ZiVPN UDP", "callback_data": "m:zivpn:0"}]]}
    ref = put_ref(chat_id, "zd", 0, zid)
    is_dis = item["status"] == "disabled"
    kb = {
        "inline_keyboard": [
            [
                {"text": "🔄 Renew +30d", "callback_data": f"za:rnw:{ref}"},
                {"text": "♻️ Reset Data", "callback_data": f"za:rst:{ref}"},
            ],
            [
                {"text": "▶ Enable" if is_dis else "⏸ Disable", "callback_data": f"za:tog:{ref}"},
                {"text": "🗑 Delete", "callback_data": f"za:askdel:{ref}"},
            ],
            [
                {"text": "⬅ ZiVPN UDP", "callback_data": "m:zivpn:0"},
            ],
        ]
    }
    return build_zivpn_card_html(item, res["cfg"]), kb


async def render_mtp_hub(chat_id: int, page: int = 0) -> tuple[str, dict]:
    res = await ctl(["mtproto-list"])
    cfg = res.get("cfg", {})
    mcfg = cfg.get("mtproto", {})
    items = res.get("items", [])
    total = len(items)
    total_pages = max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE)
    page = max(0, min(page, total_pages - 1))
    chunk = items[page * PAGE_SIZE : (page + 1) * PAGE_SIZE]
    host = mcfg.get("public_host") or cfg.get("domain") or cfg.get("ip") or "localhost"
    st_lbl = "🟢 ON" if mcfg.get("running") else ("🟡 STARTING" if mcfg.get("enabled") else "🔴 OFF")
    online_n = sum(int(m.get("online") or 0) for m in items)

    header = (
        f"🛡 <b>TELEGRAM MTPROTO PROXY</b> [{st_lbl}]\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🌍 <b>Host:</b> <code>{html.escape(str(host))}:{mcfg.get('port', 9443)}</code>\n"
        f"📣 <b>Sponsor:</b> {'Active' if mcfg.get('ad_tag') else 'Not set'} · <b>Users:</b> {total} ({online_n} online)"
    )
    tog_btn = {"text": "🔴 Turn OFF" if mcfg.get("enabled") else "🟢 Turn ON", "callback_data": f"msvc:{0 if mcfg.get('enabled') else 1}"}
    rows: list[list[dict]] = [
        [
            {"text": "➕ Create Proxy", "callback_data": "wiz:mtp"},
            {"text": "⚡ Trial Proxy", "callback_data": "tr:mtp"},
            tog_btn,
        ]
    ]
    for i, m in enumerate(chunk):
        dot = "🔴" if m["status"] == "disabled" else ("🟢" if m.get("online") else "⚪")
        ref = put_ref(chat_id, "m", page * PAGE_SIZE + i, m["id"])
        rows.append([{"text": f"{dot} {m['username']} · {fmt_bytes(m['used_bytes'])} · exp {m['expiry']}", "callback_data": f"mi:{ref}"}])

    nav = []
    if page > 0:
        nav.append({"text": "◀ Prev", "callback_data": f"m:mtp:{page - 1}"})
    if total_pages > 1:
        nav.append({"text": f"{page + 1}/{total_pages}", "callback_data": "noop"})
    if page < total_pages - 1:
        nav.append({"text": "Next ▶", "callback_data": f"m:mtp:{page + 1}"})
    if nav:
        rows.append(nav)
    rows.append([{"text": "⬅ Main Menu", "callback_data": "m:home"}])
    return header, {"inline_keyboard": rows}


async def render_mtp_detail(chat_id: int, mid: str) -> tuple[str, dict]:
    res = await ctl(["mtproto-list"])
    item = next((m for m in res.get("items", []) if m["id"] == mid), None)
    if not item:
        return "❌ MTProto proxy user not found.", {"inline_keyboard": [[{"text": "⬅ MTProto Proxy", "callback_data": "m:mtp:0"}]]}
    txt, https_uri = build_mtp_card_html(item, res["cfg"])
    ref = put_ref(chat_id, "md", 0, mid)
    is_dis = item["status"] == "disabled"
    rows: list[list[dict]] = []
    if https_uri and not is_dis:
        rows.append([{"text": "🚀 Connect in Telegram", "url": https_uri}])
    rows.extend([
        [
            {"text": "🔄 Renew +30d", "callback_data": f"ma:rnw:{ref}"},
            {"text": "♻ Reset GB", "callback_data": f"ma:rst:{ref}"},
        ],
        [
            {"text": "▶ Enable" if is_dis else "⏸ Disable", "callback_data": f"ma:tog:{ref}"},
            {"text": "🗑 Delete", "callback_data": f"ma:askdel:{ref}"},
        ],
        [
            {"text": "🔄 Refresh", "callback_data": f"mi:{ref}"},
            {"text": "⬅ MTProto Proxy", "callback_data": "m:mtp:0"},
        ],
    ])
    return txt, {"inline_keyboard": rows}


async def render_trial_hub(selected_kind: str = "") -> tuple[str, dict]:
    if not selected_kind:
        text = (
            "⚡ <b>1-TAP QUICK TRIAL GENERATOR</b>\n"
            "━━━━━━━━━━━━━━━━━━━━━━\n"
            "Creates an auto-expiring account with random credentials in 1 click (auto-deleted by Guard when timer ends).\n\n"
            "Select service type:"
        )
        kb = {
            "inline_keyboard": [
                [
                    {"text": "🔐 SSH (/alyan)", "callback_data": "tr:ssh"},
                    {"text": "⚡ VLESS", "callback_data": "tr:vless"},
                ],
                [
                    {"text": "⚡ VMess", "callback_data": "tr:vmess"},
                    {"text": "🔒 Trojan", "callback_data": "tr:trojan"},
                ],
                [
                    {"text": "🌐 ZiVPN UDP", "callback_data": "tr:zivpn"},
                    {"text": "🛡 MTProto", "callback_data": "tr:mtp"},
                ],
                [{"text": "⬅ Main Menu", "callback_data": "m:home"}],
            ]
        }
        return text, kb

    text = f"⚡ <b>TRIAL DURATION — {selected_kind.upper()}</b>\nSelect how long this trial should stay active:"
    kb = {
        "inline_keyboard": [
            [
                {"text": "⏱ 30 Minutes", "callback_data": f"trg:{selected_kind}:30"},
                {"text": "⏱ 1 Hour", "callback_data": f"trg:{selected_kind}:60"},
            ],
            [
                {"text": "⏱ 2 Hours", "callback_data": f"trg:{selected_kind}:120"},
                {"text": "⏱ 6 Hours", "callback_data": f"trg:{selected_kind}:360"},
            ],
            [
                {"text": "⏱ 24 Hours", "callback_data": f"trg:{selected_kind}:1440"},
            ],
            [{"text": "⬅ Back", "callback_data": "m:trial"}],
        ]
    }
    return text, kb


async def render_chat_inbox(chat_id: int) -> tuple[str, dict]:
    res = await ctl(["chat-threads"])
    threads = res.get("threads", [])
    unr = int(res.get("total_unread") or 0)
    header = (
        f"💬 <b>CLIENT SUPPORT INBOX</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━\n"
        f"Unread Messages: <b>{unr}</b> · Conversations: <b>{len(threads)}</b>\n"
        + ("Tap any thread to read &amp; reply:" if threads else "<i>No support messages yet.</i>")
    )
    rows: list[list[dict]] = []
    for i, t in enumerate(threads[:10]):
        badge = f" 🔴{t['unread']}" if t.get("unread") else ""
        ref = put_ref(chat_id, "c", i, t["thread_id"])
        preview = (t.get("last_text") or "")[:20].replace("\n", " ")
        rows.append([{"text": f"[{t['kind']}] {t['username']}{badge} — {preview}", "callback_data": f"ct:{ref}"}])
    rows.append([
        {"text": "🔄 Refresh", "callback_data": "m:chat"},
        {"text": "⬅ Main Menu", "callback_data": "m:home"},
    ])
    return header, {"inline_keyboard": rows}


async def render_chat_thread(chat_id: int, thread_id: str) -> tuple[str, dict]:
    res = await ctl(["chat-thread", "--thread-id", thread_id])
    msgs = res.get("messages", [])[-10:]
    lines = [
        f"💬 <b>{html.escape(res.get('username', 'User'))}</b> [<code>{html.escape(res.get('kind', ''))}</code>]",
        "━━━━━━━━━━━━━━━━━━━━━━",
    ]
    if not msgs:
        lines.append("<i>No messages in this thread.</i>")
    for m in msgs:
        who = "🔥 <b>Admin</b>" if m.get("sender") == "admin" else "👤 <b>User</b>"
        lines.append(f"{who} <i>({fmt_ts(m.get('ts', 0))})</i>:\n{html.escape(m.get('body', ''))}")
    ref = put_ref(chat_id, "cd", 0, thread_id)
    kb = {
        "inline_keyboard": [
            [
                {"text": "✍ Reply", "callback_data": f"crp:{ref}"},
                {"text": "🔄 Refresh", "callback_data": f"ct:{ref}"},
            ],
            [
                {"text": "🗑 Clear Chat", "callback_data": f"ccl:{ref}"},
                {"text": "⬅ Inbox", "callback_data": "m:chat"},
            ],
        ]
    }
    return safe_html("\n\n".join(lines)), kb


async def render_daemons_screen() -> tuple[str, dict]:
    eng = await ctl(["engine"])
    svcs = eng.get("services", [])
    lines = ["⚙ <b>DAEMON CONTROL CENTER</b>", "━━━━━━━━━━━━━━━━━━━━━━"]
    for s in svcs:
        dot = "🟢" if s["status"] == "running" else "🔴"
        lines.append(f"{dot} <b>{html.escape(s['name'])}</b> — <code>{html.escape(s['status'])}</code>")
    kb = {
        "inline_keyboard": [
            [{"text": "🔥 Restart Full Stack", "callback_data": "rst:all"}],
            [
                {"text": "HAProxy", "callback_data": "rst:haproxy"},
                {"text": "Nginx", "callback_data": "rst:nginx"},
                {"text": "Dropbear", "callback_data": "rst:dropbear"},
            ],
            [
                {"text": "WS-Proxy", "callback_data": "rst:alyan-wsd"},
                {"text": "Xray-Core", "callback_data": "rst:xray"},
                {"text": "Alyan Guard", "callback_data": "rst:alyan-guard"},
            ],
            [
                {"text": "ZiVPN UDP", "callback_data": "rst:alyan-zivpn"},
                {"text": "MTProto Proxy", "callback_data": "rst:alyan-mtproto"},
            ],
            [{"text": "⬅ Main Menu", "callback_data": "m:home"}],
        ]
    }
    return "\n".join(lines), kb


async def render_audit_screen() -> tuple[str, dict]:
    res = await ctl(["audit-list"])
    items = res.get("items", [])[:14]
    lines = ["📜 <b>RECENT ACTIVITY LOG</b>", "━━━━━━━━━━━━━━━━━━━━━━"]
    if not items:
        lines.append("<i>No activity recorded yet.</i>")
    for a in items:
        actor_nm = a.get("user") or a.get("actor") or ""
        lines.append(
            f"• <code>{html.escape(a.get('time', ''))}</code> <b>{html.escape(actor_nm)}</b> "
            f"[<code>{html.escape(a.get('action', ''))}</code>] {html.escape(a.get('detail', ''))}"
        )
    kb = {
        "inline_keyboard": [
            [
                {"text": "🔄 Refresh", "callback_data": "m:audit"},
                {"text": "⬅ Main Menu", "callback_data": "m:home"},
            ]
        ]
    }
    return safe_html("\n".join(lines)), kb


# ─── Creation Helpers (Wizard + Presets + 1-Tap Trial) ───────────────────────
async def create_trial_account(kind: str, minutes: int) -> tuple[str, str | None]:
    rnd = gen_pass(4).lower()
    uname = f"tr_{rnd}"
    pw = gen_pass(8)
    if kind == "ssh":
        res = await ctl(["ssh-add", "--username", uname, "--password", pw, "--days", "1", "--gb-limit", "0", "--ip-limit", "2", "--trial-minutes", str(minutes)])
        return build_ssh_card_html(res["item"], res["cfg"]), None
    if kind in ("vless", "vmess", "trojan"):
        res = await ctl(["xray-add", "--username", uname, "--proto", kind, "--days", "1", "--gb-limit", "0", "--ip-limit", "2", "--trial-minutes", str(minutes)])
        return build_xray_card_html(res["item"], res["cfg"]), None
    if kind == "zivpn":
        res = await ctl(["zivpn-add", "--username", uname, "--password", pw, "--days", "1", "--trial-minutes", str(minutes)])
        return build_zivpn_card_html(res["item"], res["cfg"]), None
    if kind == "mtp":
        res = await ctl(["mtproto-add", "--username", uname, "--days", "1", "--gb-limit", "0", "--ip-limit", "0", "--trial-minutes", str(minutes)])
        return build_mtp_card_html(res["item"], res["cfg"])
    raise ValueError(f"Unsupported trial kind: {kind}")


async def finish_ssh_create(client: httpx.AsyncClient, token: str, chat_id: int, data: dict, days: int, gb: float, ip_lim: int, trial_m: int = 0, speed_lim: float = 0.0) -> None:
    res = await ctl([
        "ssh-add",
        "--username", data["username"],
        "--password", data["password"],
        "--days", str(days),
        "--gb-limit", str(gb),
        "--ip-limit", str(ip_lim),
        "--speed-limit", str(speed_lim),
        "--trial-minutes", str(trial_m),
    ])
    kb = {"inline_keyboard": [[{"text": "🔐 Open SSH Hub", "callback_data": "m:ssh:0"}, {"text": "🏠 Menu", "callback_data": "m:home"}]]}
    await send_msg(client, token, chat_id, build_ssh_card_html(res["item"], res["cfg"]), kb)


async def finish_xray_create(client: httpx.AsyncClient, token: str, chat_id: int, data: dict, days: int, gb: float, ip_lim: int, trial_m: int = 0, speed_lim: float = 0.0) -> None:
    res = await ctl([
        "xray-add",
        "--username", data["username"],
        "--proto", data["proto"],
        "--days", str(days),
        "--gb-limit", str(gb),
        "--ip-limit", str(ip_lim),
        "--speed-limit", str(speed_lim),
        "--trial-minutes", str(trial_m),
    ])
    kb = {"inline_keyboard": [[{"text": "⚡ Open Xray Hub", "callback_data": f"m:xray:{data['proto']}:0"}, {"text": "🏠 Menu", "callback_data": "m:home"}]]}
    await send_msg(client, token, chat_id, build_xray_card_html(res["item"], res["cfg"]), kb)


async def finish_zivpn_create(client: httpx.AsyncClient, token: str, chat_id: int, data: dict, days: int, gb: float = 0.0, ip_lim: int = 2, trial_m: int = 0) -> None:
    res = await ctl([
        "zivpn-add",
        "--username", data["username"],
        "--password", data.get("password", ""),
        "--days", str(days),
        "--gb-limit", str(gb),
        "--ip-limit", str(ip_lim),
        "--trial-minutes", str(trial_m),
    ])
    kb = {"inline_keyboard": [[{"text": "🌐 Open ZiVPN Hub", "callback_data": "m:zivpn:0"}, {"text": "🏠 Menu", "callback_data": "m:home"}]]}
    await send_msg(client, token, chat_id, build_zivpn_card_html(res["item"], res["cfg"]), kb)


async def finish_mtp_create(client: httpx.AsyncClient, token: str, chat_id: int, data: dict, days: int, gb: float, trial_m: int = 0) -> None:
    res = await ctl([
        "mtproto-add",
        "--username", data["username"],
        "--days", str(days),
        "--gb-limit", str(gb),
        "--ip-limit", "0",
        "--trial-minutes", str(trial_m),
    ])
    txt, https_uri = build_mtp_card_html(res["item"], res["cfg"])
    rows = []
    if https_uri:
        rows.append([{"text": "🚀 Connect in Telegram", "url": https_uri}])
    rows.append([{"text": "🛡 Open MTProto Hub", "callback_data": "m:mtp:0"}, {"text": "🏠 Menu", "callback_data": "m:home"}])
    await send_msg(client, token, chat_id, txt, {"inline_keyboard": rows})


# ─── Text Input Wizard Handler ───────────────────────────────────────────────
def ssh_limits_kb() -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "📦 30d · ∞ GB · 2 IP", "callback_data": "wp:ssh:30:0:2"},
                {"text": "📦 30d · 50GB · 2 IP", "callback_data": "wp:ssh:30:50:2"},
            ],
            [
                {"text": "📦 30d · 100GB · 3 IP", "callback_data": "wp:ssh:30:100:3"},
                {"text": "⏱ 1h Trial", "callback_data": "wp:ssh:1:0:2:60"},
            ],
            [{"text": "❌ Cancel", "callback_data": "m:ssh:0"}],
        ]
    }


def xray_limits_kb(proto: str) -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "📦 30d · ∞ GB · 2 IP", "callback_data": "wp:xray:30:0:2"},
                {"text": "📦 30d · 50GB · 2 IP", "callback_data": "wp:xray:30:50:2"},
            ],
            [
                {"text": "📦 30d · 100GB · 3 IP", "callback_data": "wp:xray:30:100:3"},
                {"text": "⏱ 1h Trial", "callback_data": "wp:xray:1:0:2:60"},
            ],
            [{"text": "❌ Cancel", "callback_data": f"m:xray:{proto}:0"}],
        ]
    }


def speed_cap_kb(prefix: str, back_cb: str) -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "🚀 Unlimited (0)", "callback_data": f"{prefix}:0"},
                {"text": "⚡ 2 Mbps", "callback_data": f"{prefix}:2"},
                {"text": "⚡ 5 Mbps", "callback_data": f"{prefix}:5"},
            ],
            [
                {"text": "⚡ 10 Mbps", "callback_data": f"{prefix}:10"},
                {"text": "⚡ 20 Mbps", "callback_data": f"{prefix}:20"},
            ],
            [{"text": "❌ Cancel", "callback_data": back_cb}],
        ]
    }


def zivpn_days_kb() -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "📦 30d · ∞ GB · 2 IP", "callback_data": "wp:zivpn:30:0:2"},
                {"text": "📦 30d · 50GB · 2 IP", "callback_data": "wp:zivpn:30:50:2"},
            ],
            [
                {"text": "📦 30d · 100GB · 3 IP", "callback_data": "wp:zivpn:30:100:3"},
                {"text": "⏱ 1h Trial", "callback_data": "wp:zivpn:1:0:2:60"},
            ],
            [{"text": "❌ Cancel", "callback_data": "m:zivpn:0"}],
        ]
    }


def mtp_limits_kb() -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "📦 30d · ∞ GB", "callback_data": "wp:mtp:30:0"},
                {"text": "📦 30d · 50GB", "callback_data": "wp:mtp:30:50"},
            ],
            [
                {"text": "📦 60d · 100GB", "callback_data": "wp:mtp:60:100"},
                {"text": "⏱ 1h Trial", "callback_data": "wp:mtp:1:0:60"},
            ],
            [{"text": "❌ Cancel", "callback_data": "m:mtp:0"}],
        ]
    }


async def handle_wizard_input(client: httpx.AsyncClient, token: str, chat_id: int, text: str) -> bool:
    wiz = WIZARDS.get(chat_id)
    if not wiz:
        return False
    if text.startswith("/"):
        WIZARDS.pop(chat_id, None)
        return False

    step = wiz["step"]
    data = wiz["data"]

    try:
        if step == "ssh_user":
            data["username"] = text.strip()
            wiz["step"] = "ssh_pass"
            kb = {"inline_keyboard": [[{"text": "🎲 Auto Password", "callback_data": "wp:ssh_autopw"}], [{"text": "❌ Cancel", "callback_data": "m:ssh:0"}]]}
            await send_msg(client, token, chat_id, f"🔑 Enter password for SSH user <code>{html.escape(data['username'])}</code> or tap <b>Auto Password</b>:", kb)
            return True
        if step == "ssh_pass":
            data["password"] = text.strip()
            wiz["step"] = "ssh_limits"
            await send_msg(client, token, chat_id, "📅 Pick a preset OR type <code>Days GB IPLimit</code> (or <code>Days GB IPLimit SpeedMbps</code>):", ssh_limits_kb())
            return True
        if step == "ssh_limits":
            parts = text.split()
            days = int(parts[0]) if len(parts) >= 1 else 30
            gb = float(parts[1]) if len(parts) >= 2 else 0.0
            ip_lim = int(parts[2]) if len(parts) >= 3 else 2
            if len(parts) >= 4:
                spd = float(parts[3])
                WIZARDS.pop(chat_id, None)
                await finish_ssh_create(client, token, chat_id, data, days, gb, ip_lim, 0, spd)
            else:
                data.update({"days": days, "gb": gb, "ip_lim": ip_lim, "trial_m": 0})
                wiz["step"] = "ssh_speed"
                await send_msg(client, token, chat_id, "⚡ Pick <b>Download Speed Cap (Mbps)</b> OR type a custom number (e.g. <code>5</code> or <code>2.5</code>, <code>0</code> = Unlimited):", speed_cap_kb("wp:wspd", "m:ssh:0"))
            return True
        if step == "ssh_speed":
            spd = max(0.0, float(text.strip().split()[0]))
            WIZARDS.pop(chat_id, None)
            await finish_ssh_create(client, token, chat_id, data, data.get("days", 30), data.get("gb", 0.0), data.get("ip_lim", 2), data.get("trial_m", 0), spd)
            return True

        if step == "xray_user":
            data["username"] = text.strip()
            wiz["step"] = "xray_limits"
            await send_msg(
                client, token, chat_id,
                f"📅 Pick a preset for {data['proto'].upper()} client <code>{html.escape(data['username'])}</code> OR type <code>Days GB IPLimit</code> (or <code>Days GB IPLimit SpeedMbps</code>):",
                xray_limits_kb(data["proto"]),
            )
            return True
        if step == "xray_limits":
            parts = text.split()
            days = int(parts[0]) if len(parts) >= 1 else 30
            gb = float(parts[1]) if len(parts) >= 2 else 0.0
            ip_lim = int(parts[2]) if len(parts) >= 3 else 2
            if len(parts) >= 4:
                spd = float(parts[3])
                WIZARDS.pop(chat_id, None)
                await finish_xray_create(client, token, chat_id, data, days, gb, ip_lim, 0, spd)
            else:
                data.update({"days": days, "gb": gb, "ip_lim": ip_lim, "trial_m": 0})
                wiz["step"] = "xray_speed"
                await send_msg(client, token, chat_id, "⚡ Pick <b>Download Speed Cap (Mbps)</b> OR type a custom number (e.g. <code>5</code> or <code>2.5</code>, <code>0</code> = Unlimited):", speed_cap_kb("wp:wspd", f"m:xray:{data['proto']}:0"))
            return True
        if step == "xray_speed":
            spd = max(0.0, float(text.strip().split()[0]))
            WIZARDS.pop(chat_id, None)
            await finish_xray_create(client, token, chat_id, data, data.get("days", 30), data.get("gb", 0.0), data.get("ip_lim", 2), data.get("trial_m", 0), spd)
            return True
        if step == "ssh_edit_speed":
            spd = max(0.0, float(text.strip().split()[0]))
            target = data["target"]
            WIZARDS.pop(chat_id, None)
            await ctl(["ssh-edit", "--username", target, "--json", json.dumps({"speed_limit": spd})])
            txt, kb = await render_ssh_detail(chat_id, target)
            await send_msg(client, token, chat_id, f"✅ Speed Cap set to <b>{fmt_speed_cap(spd)}</b>!\n\n{txt}", kb)
            return True
        if step == "xray_edit_speed":
            spd = max(0.0, float(text.strip().split()[0]))
            target = data["target"]
            WIZARDS.pop(chat_id, None)
            await ctl(["xray-edit", "--uuid", target, "--json", json.dumps({"speed_limit": spd})])
            txt, kb = await render_xray_detail(chat_id, target)
            await send_msg(client, token, chat_id, f"✅ Speed Cap set to <b>{fmt_speed_cap(spd)}</b>!\n\n{txt}", kb)
            return True

        if step == "ziv_user":
            data["username"] = text.strip()
            wiz["step"] = "ziv_pass"
            kb = {"inline_keyboard": [[{"text": "🎲 Auto Password", "callback_data": "wp:ziv_autopw"}], [{"text": "❌ Cancel", "callback_data": "m:zivpn:0"}]]}
            await send_msg(client, token, chat_id, f"🔑 Enter password for ZiVPN user <code>{html.escape(data['username'])}</code> or tap <b>Auto Password</b>:", kb)
            return True
        if step == "ziv_pass":
            data["password"] = text.strip()
            wiz["step"] = "ziv_days"
            await send_msg(client, token, chat_id, "📅 Choose plan OR type <code>Days GB IPs</code> (example: <code>30 50 2</code> or <code>30</code>):", zivpn_days_kb())
            return True
        if step == "ziv_days":
            parts = text.split()
            days = max(1, int(parts[0])) if len(parts) >= 1 else 30
            gb = float(parts[1]) if len(parts) >= 2 else 0.0
            ip_lim = int(parts[2]) if len(parts) >= 3 else 2
            WIZARDS.pop(chat_id, None)
            await finish_zivpn_create(client, token, chat_id, data, days, gb, ip_lim)
            return True

        if step == "mtp_user":
            data["username"] = text.strip()
            wiz["step"] = "mtp_limits"
            await send_msg(
                client, token, chat_id,
                f"📅 Choose preset for MTProto Proxy <code>{html.escape(data['username'])}</code> OR type <code>Days GB</code>:",
                mtp_limits_kb(),
            )
            return True
        if step == "mtp_limits":
            parts = text.split()
            days = int(parts[0]) if len(parts) >= 1 else 30
            gb = float(parts[1]) if len(parts) >= 2 else 0.0
            WIZARDS.pop(chat_id, None)
            await finish_mtp_create(client, token, chat_id, data, days, gb)
            return True

        if step == "ziv_obfs":
            WIZARDS.pop(chat_id, None)
            await ctl(["settings", "--json", json.dumps({"zivpn": {"obfs": text.strip() or "zivpn"}})])
            txt, kb = await render_zivpn_hub(chat_id, 0)
            await send_msg(client, token, chat_id, f"✅ OBFS updated to <code>{html.escape(text.strip() or 'zivpn')}</code>\n\n{txt}", kb)
            return True

        if step == "find_ssh":
            WIZARDS.pop(chat_id, None)
            txt, kb = await render_ssh_hub(chat_id, 0, text.strip())
            await send_msg(client, token, chat_id, txt, kb)
            return True
        if step == "find_xray":
            WIZARDS.pop(chat_id, None)
            txt, kb = await render_xray_hub(chat_id, "all", 0, text.strip())
            await send_msg(client, token, chat_id, txt, kb)
            return True

        if step == "chat_reply":
            tid = data["thread_id"]
            WIZARDS.pop(chat_id, None)
            await ctl(["chat-reply", "--thread-id", tid, "--text", text.strip()])
            txt, kb = await render_chat_thread(chat_id, tid)
            await send_msg(client, token, chat_id, f"✅ Reply sent!\n\n{txt}", kb)
            return True
    except Exception as exc:
        WIZARDS.pop(chat_id, None)
        _, kb = await render_home_screen()
        await send_msg(client, token, chat_id, f"❌ <b>Error:</b> {html.escape(str(exc))}", kb)
        return True

    return False


# ─── Slash Command Handler ───────────────────────────────────────────────────
async def handle_command(client: httpx.AsyncClient, token: str, chat_id: int, text: str) -> None:
    parts = text.strip().split()
    cmd = parts[0].lower().split("@")[0]

    if cmd == "/cancel":
        WIZARDS.pop(chat_id, None)
        txt, kb = await render_home_screen()
        await send_msg(client, token, chat_id, f"❎ Cancelled.\n\n{txt}", kb)
        return

    if cmd in ("/start", "/menu", "/help"):
        txt, kb = await render_home_screen()
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/status":
        txt, kb = await render_status_screen()
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/ssh":
        txt, kb = await render_ssh_hub(chat_id, 0)
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/xray":
        txt, kb = await render_xray_hub(chat_id, "all", 0)
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/zivpn":
        txt, kb = await render_zivpn_hub(chat_id, 0)
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/mtproto":
        txt, kb = await render_mtp_hub(chat_id, 0)
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/trial":
        txt, kb = await render_trial_hub("")
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/chat":
        txt, kb = await render_chat_inbox(chat_id)
        await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/users":
        s_data, x_data, z_data, m_data = await asyncio.gather(
            ctl(["ssh-list"]), ctl(["xray-list"]), ctl(["zivpn-list"]), ctl(["mtproto-list"])
        )
        lines = [
            f"👥 <b>ALL ACCOUNTS SUMMARY</b>",
            "━━━━━━━━━━━━━━━━━━━━━━",
            f"🔐 <b>SSH:</b> {len(s_data['items'])} · ⚡ <b>Xray:</b> {len(x_data['items'])}",
            f"🌐 <b>ZiVPN:</b> {len(z_data['items'])} · 🛡 <b>MTProto:</b> {len(m_data['items'])}",
        ]
        _, kb = await render_home_screen()
        await send_msg(client, token, chat_id, "\n".join(lines), kb)
        return

    if cmd == "/addssh":
        if len(parts) >= 3:
            u, p = parts[1], parts[2]
            d = parts[3] if len(parts) >= 4 else "30"
            g = parts[4] if len(parts) >= 5 else "0"
            i = parts[5] if len(parts) >= 6 else "2"
            s = parts[6] if len(parts) >= 7 else "0"
            res = await ctl(["ssh-add", "--username", u, "--password", p, "--days", d, "--gb-limit", g, "--ip-limit", i, "--speed-limit", s])
            _, kb = await render_home_screen()
            await send_msg(client, token, chat_id, build_ssh_card_html(res["item"], res["cfg"]), kb)
        else:
            WIZARDS[chat_id] = {"step": "ssh_user", "data": {}}
            await send_msg(client, token, chat_id, "👤 Enter new <b>SSH Username</b>:", cancel_kb("m:ssh:0"))
        return

    if cmd == "/delssh":
        if len(parts) >= 2:
            await ctl(["ssh-del", "--username", parts[1]])
            _, kb = await render_home_screen()
            await send_msg(client, token, chat_id, f"✅ Deleted SSH account <code>{html.escape(parts[1])}</code>.", kb)
        else:
            txt, kb = await render_ssh_hub(chat_id, 0)
            await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/renewssh":
        if len(parts) >= 2:
            u = parts[1]
            d = int(parts[2]) if len(parts) >= 3 else 30
            await ctl(["ssh-edit", "--username", u, "--json", json.dumps({"days": d, "reset_quota": True, "status": "active"})])
            _, kb = await render_home_screen()
            await send_msg(client, token, chat_id, f"🔄 Renewed <code>{html.escape(u)}</code> for <b>{d} days</b>.", kb)
        else:
            txt, kb = await render_ssh_hub(chat_id, 0)
            await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/addxray":
        if len(parts) >= 3:
            pr, u = parts[1].lower(), parts[2]
            d = parts[3] if len(parts) >= 4 else "30"
            g = parts[4] if len(parts) >= 5 else "0"
            i = parts[5] if len(parts) >= 6 else "2"
            s = parts[6] if len(parts) >= 7 else "0"
            res = await ctl(["xray-add", "--username", u, "--proto", pr, "--days", d, "--gb-limit", g, "--ip-limit", i, "--speed-limit", s])
            _, kb = await render_home_screen()
            await send_msg(client, token, chat_id, build_xray_card_html(res["item"], res["cfg"]), kb)
        else:
            WIZARDS[chat_id] = {"step": "xray_user", "data": {"proto": "vless"}}
            await send_msg(client, token, chat_id, "⚡ Enter new <b>VLESS Client Username</b>:", cancel_kb("m:xray:all:0"))
        return

    if cmd == "/delxray":
        if len(parts) >= 2:
            target = parts[1]
            x_data = await ctl(["xray-list"])
            match = next((x["uuid"] for x in x_data["items"] if x["uuid"] == target or x["username"].lower() == target.lower()), target)
            await ctl(["xray-del", "--uuid", match])
            _, kb = await render_home_screen()
            await send_msg(client, token, chat_id, f"✅ Removed Xray client <code>{html.escape(target)}</code>.", kb)
        else:
            txt, kb = await render_xray_hub(chat_id, "all", 0)
            await send_msg(client, token, chat_id, txt, kb)
        return

    if cmd == "/addzivpn":
        if len(parts) >= 2:
            u = parts[1]
            pw = parts[2] if len(parts) >= 3 else ""
            d = parts[3] if len(parts) >= 4 else "30"
            res = await ctl(["zivpn-add", "--username", u, "--password", pw, "--days", d])
            _, kb = await render_home_screen()
            await send_msg(client, token, chat_id, build_zivpn_card_html(res["item"], res["cfg"]), kb)
        else:
            WIZARDS[chat_id] = {"step": "ziv_user", "data": {}}
            await send_msg(client, token, chat_id, "🌐 Enter new <b>ZiVPN Username</b>:", cancel_kb("m:zivpn:0"))
        return

    if cmd == "/addmtp":
        if len(parts) >= 2:
            u = parts[1]
            d = parts[2] if len(parts) >= 3 else "30"
            g = parts[3] if len(parts) >= 4 else "0"
            res = await ctl(["mtproto-add", "--username", u, "--days", d, "--gb-limit", g])
            txt, https_uri = build_mtp_card_html(res["item"], res["cfg"])
            rows = [[{"text": "🚀 Connect in Telegram", "url": https_uri}]] if https_uri else []
            rows.append([{"text": "🏠 Menu", "callback_data": "m:home"}])
            await send_msg(client, token, chat_id, txt, {"inline_keyboard": rows})
        else:
            WIZARDS[chat_id] = {"step": "mtp_user", "data": {}}
            await send_msg(client, token, chat_id, "🛡 Enter new <b>MTProto Proxy Name</b>:", cancel_kb("m:mtp:0"))
        return

    if cmd == "/restart":
        if len(parts) >= 2:
            svc = parts[1]
            await ctl(["service", svc, "restart"])
            txt, kb = await render_daemons_screen()
            await send_msg(client, token, chat_id, f"♻ Restarted <code>{html.escape(svc)}</code>!\n\n{txt}", kb)
        else:
            txt, kb = await render_daemons_screen()
            await send_msg(client, token, chat_id, txt, kb)
        return

    txt, kb = await render_home_screen()
    await send_msg(client, token, chat_id, txt, kb)


# ─── Inline Callback Router ──────────────────────────────────────────────────
async def _handle_wizard_presets(client: httpx.AsyncClient, token: str, chat_id: int, msg_id: int, cb_id: str, data: str) -> None:
    wiz = WIZARDS.get(chat_id)
    if not wiz:
        await answer_cb(client, token, cb_id, "Session expired — start again")
        txt, kb = await render_home_screen()
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data == "wp:ssh_autopw":
        wiz["data"]["password"] = gen_pass(8)
        wiz["step"] = "ssh_limits"
        await answer_cb(client, token, cb_id, "Generated random password")
        await smart_reply(
            client, token, chat_id,
            f"🔑 Password set to <code>{wiz['data']['password']}</code>\n\n📅 Pick preset OR type <code>Days GB IPLimit</code>:",
            ssh_limits_kb(), msg_id,
        )
        return

    if data == "wp:ziv_autopw":
        wiz["data"]["password"] = gen_pass(8)
        wiz["step"] = "ziv_days"
        await answer_cb(client, token, cb_id, "Generated random password")
        await smart_reply(
            client, token, chat_id,
            f"🔑 Password set to <code>{wiz['data']['password']}</code>\n\n📅 Choose expiry days OR type a number:",
            zivpn_days_kb(), msg_id,
        )
        return

    parts = data.split(":")
    kind = parts[1]
    wdata = wiz["data"]
    if kind == "wspd":
        spd = max(0.0, float(parts[2]))
        step = wiz.get("step", "")
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id, "Creating account...")
        if step == "ssh_speed":
            await finish_ssh_create(client, token, chat_id, wdata, wdata.get("days", 30), wdata.get("gb", 0.0), wdata.get("ip_lim", 2), wdata.get("trial_m", 0), spd)
        else:
            await finish_xray_create(client, token, chat_id, wdata, wdata.get("days", 30), wdata.get("gb", 0.0), wdata.get("ip_lim", 2), wdata.get("trial_m", 0), spd)
        return
    if kind == "espd":
        ekind = parts[2]
        spd = max(0.0, float(parts[3]))
        target = wdata["target"]
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id, f"Speed Cap -> {fmt_speed_cap(spd)}")
        if ekind == "ssh":
            await ctl(["ssh-edit", "--username", target, "--json", json.dumps({"speed_limit": spd})])
            txt, kb = await render_ssh_detail(chat_id, target)
        else:
            await ctl(["xray-edit", "--uuid", target, "--json", json.dumps({"speed_limit": spd})])
            txt, kb = await render_xray_detail(chat_id, target)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return
    if kind == "ssh":
        days, gb, ipl = int(parts[2]), float(parts[3]), int(parts[4])
        tm = int(parts[5]) if len(parts) > 5 else 0
        wdata.update({"days": days, "gb": gb, "ip_lim": ipl, "trial_m": tm})
        wiz["step"] = "ssh_speed"
        await answer_cb(client, token, cb_id)
        await smart_reply(
            client, token, chat_id,
            "⚡ Pick <b>Download Speed Cap (Mbps)</b> OR type a custom number (e.g. <code>5</code> or <code>2.5</code>, <code>0</code> = Unlimited):",
            speed_cap_kb("wp:wspd", "m:ssh:0"), msg_id,
        )
    elif kind == "xray":
        days, gb, ipl = int(parts[2]), float(parts[3]), int(parts[4])
        tm = int(parts[5]) if len(parts) > 5 else 0
        wdata.update({"days": days, "gb": gb, "ip_lim": ipl, "trial_m": tm})
        wiz["step"] = "xray_speed"
        await answer_cb(client, token, cb_id)
        await smart_reply(
            client, token, chat_id,
            "⚡ Pick <b>Download Speed Cap (Mbps)</b> OR type a custom number (e.g. <code>5</code> or <code>2.5</code>, <code>0</code> = Unlimited):",
            speed_cap_kb("wp:wspd", f"m:xray:{wdata.get('proto', 'vless')}:0"), msg_id,
        )
    elif kind == "zivpn":
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id, "Creating account...")
        days = int(parts[2])
        if len(parts) >= 5:
            gb = float(parts[3])
            ipl = int(parts[4])
            tm = int(parts[5]) if len(parts) > 5 else 0
            await finish_zivpn_create(client, token, chat_id, wdata, days, gb, ipl, tm)
        else:
            tm = int(parts[3]) if len(parts) > 3 else 0
            await finish_zivpn_create(client, token, chat_id, wdata, days, 0.0, 2, tm)
    elif kind == "mtp":
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id, "Creating account...")
        days, gb = int(parts[2]), float(parts[3])
        tm = int(parts[4]) if len(parts) > 4 else 0
        await finish_mtp_create(client, token, chat_id, wdata, days, gb, tm)


async def handle_callback(client: httpx.AsyncClient, token: str, chat_id: int, msg_id: int, cb_id: str, data: str) -> None:
    if data == "noop":
        await answer_cb(client, token, cb_id)
        return

    # Navigation menus
    if data in ("m:home", "back:main"):
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id)
        txt, kb = await render_home_screen()
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data in ("m:status", "act:status"):
        await answer_cb(client, token, cb_id)
        txt, kb = await render_status_screen()
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data == "m:svcs":
        await answer_cb(client, token, cb_id)
        txt, kb = await render_daemons_screen()
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data == "m:audit":
        await answer_cb(client, token, cb_id)
        txt, kb = await render_audit_screen()
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("m:ssh:"):
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id)
        page = int(data.split(":")[2])
        txt, kb = await render_ssh_hub(chat_id, page)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("m:xray:"):
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id)
        _, _, pf, pg = data.split(":", 3)
        txt, kb = await render_xray_hub(chat_id, pf, int(pg))
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("m:zivpn:"):
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id)
        page = int(data.split(":")[2])
        txt, kb = await render_zivpn_hub(chat_id, page)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("m:mtp:"):
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id)
        page = int(data.split(":")[2])
        txt, kb = await render_mtp_hub(chat_id, page)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data == "m:trial":
        await answer_cb(client, token, cb_id)
        txt, kb = await render_trial_hub("")
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data == "m:chat":
        WIZARDS.pop(chat_id, None)
        await answer_cb(client, token, cb_id)
        txt, kb = await render_chat_inbox(chat_id)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    # 1-Tap Quick Trials
    if data.startswith("tr:"):
        await answer_cb(client, token, cb_id)
        kind = data.split(":", 1)[1]
        txt, kb = await render_trial_hub(kind)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("trg:"):
        _, kind, mins_s = data.split(":", 2)
        mins = int(mins_s)
        await answer_cb(client, token, cb_id, f"Creating {mins}m {kind.upper()} trial...")
        card_html, https_uri = await create_trial_account(kind, mins)
        rows: list[list[dict]] = []
        if https_uri:
            rows.append([{"text": "🚀 Connect in Telegram", "url": https_uri}])
        rows.append([{"text": "⚡ Another Trial", "callback_data": "m:trial"}, {"text": "🏠 Menu", "callback_data": "m:home"}])
        await send_msg(client, token, chat_id, f"⏱ <b>{mins}m QUICK TRIAL READY</b>\n\n{card_html}", {"inline_keyboard": rows})
        return

    # Wizards & Presets
    if data.startswith("wp:"):
        await _handle_wizard_presets(client, token, chat_id, msg_id, cb_id, data)
        return

    if data == "wiz:ssh":
        await answer_cb(client, token, cb_id)
        WIZARDS[chat_id] = {"step": "ssh_user", "data": {}}
        await send_msg(client, token, chat_id, "👤 Enter new <b>SSH Username</b>:", cancel_kb("m:ssh:0"))
        return

    if data.startswith("wiz:xray:"):
        await answer_cb(client, token, cb_id)
        proto = data.split(":")[2]
        WIZARDS[chat_id] = {"step": "xray_user", "data": {"proto": proto}}
        await send_msg(client, token, chat_id, f"⚡ Enter new <b>{proto.upper()} Client Username</b>:", cancel_kb(f"m:xray:{proto}:0"))
        return

    if data == "wiz:zivpn":
        await answer_cb(client, token, cb_id)
        WIZARDS[chat_id] = {"step": "ziv_user", "data": {}}
        await send_msg(client, token, chat_id, "🌐 Enter new <b>ZiVPN Username</b>:", cancel_kb("m:zivpn:0"))
        return

    if data == "wiz:mtp":
        await answer_cb(client, token, cb_id)
        WIZARDS[chat_id] = {"step": "mtp_user", "data": {}}
        await send_msg(client, token, chat_id, "🛡 Enter new <b>MTProto Proxy Name</b>:", cancel_kb("m:mtp:0"))
        return

    if data == "wiz:zobfs":
        await answer_cb(client, token, cb_id)
        WIZARDS[chat_id] = {"step": "ziv_obfs", "data": {}}
        await send_msg(client, token, chat_id, "🛡 Enter new <b>ZiVPN OBFS Password</b> (default: <code>zivpn</code>):", cancel_kb("m:zivpn:0"))
        return

    if data.startswith("wiz:find:"):
        await answer_cb(client, token, cb_id)
        target = data.split(":")[2]
        WIZARDS[chat_id] = {"step": f"find_{target}", "data": {}}
        await send_msg(client, token, chat_id, f"🔍 Type username filter for <b>{target.upper()}</b>:", cancel_kb(f"m:{target}:0" if target == "ssh" else "m:xray:all:0"))
        return

    # Service ON/OFF toggles for ZiVPN & MTProto
    if data.startswith("zsvc:"):
        want = data.split(":")[1] == "1"
        await answer_cb(client, token, cb_id, "Starting ZiVPN..." if want else "Stopping ZiVPN...")
        await ctl(["settings", "--json", json.dumps({"zivpn": {"enabled": want}})])
        txt, kb = await render_zivpn_hub(chat_id, 0)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("msvc:"):
        want = data.split(":")[1] == "1"
        await answer_cb(client, token, cb_id, "Starting MTProto..." if want else "Stopping MTProto...")
        await ctl(["settings", "--json", json.dumps({"mtproto": {"enabled": want}})])
        txt, kb = await render_mtp_hub(chat_id, 0)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    # Account Inspectors (short cached refs)
    if data.startswith("si:"):
        uname = get_ref(chat_id, data.split(":", 1)[1])
        if not uname:
            await answer_cb(client, token, cb_id, "List refreshed")
            txt, kb = await render_ssh_hub(chat_id, 0)
        else:
            await answer_cb(client, token, cb_id)
            txt, kb = await render_ssh_detail(chat_id, uname)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("xi:"):
        uid = get_ref(chat_id, data.split(":", 1)[1])
        if not uid:
            await answer_cb(client, token, cb_id, "List refreshed")
            txt, kb = await render_xray_hub(chat_id, "all", 0)
        else:
            await answer_cb(client, token, cb_id)
            txt, kb = await render_xray_detail(chat_id, uid)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("zi:"):
        zid = get_ref(chat_id, data.split(":", 1)[1])
        if not zid:
            await answer_cb(client, token, cb_id, "List refreshed")
            txt, kb = await render_zivpn_hub(chat_id, 0)
        else:
            await answer_cb(client, token, cb_id)
            txt, kb = await render_zivpn_detail(chat_id, zid)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("mi:"):
        mid = get_ref(chat_id, data.split(":", 1)[1])
        if not mid:
            await answer_cb(client, token, cb_id, "List refreshed")
            txt, kb = await render_mtp_hub(chat_id, 0)
        else:
            await answer_cb(client, token, cb_id)
            txt, kb = await render_mtp_detail(chat_id, mid)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    # Account Actions: sa / xa / za / ma
    if data.startswith(("sa:", "xa:", "za:", "ma:")):
        kind_pfx, act, ref = data.split(":", 2)
        target_id = get_ref(chat_id, ref)
        if not target_id:
            await answer_cb(client, token, cb_id, "Session refreshed")
            txt, kb = await render_home_screen()
            await smart_reply(client, token, chat_id, txt, kb, msg_id)
            return

        if act == "askdel":
            await answer_cb(client, token, cb_id)
            back_map = {"sa": f"si:{ref}", "xa": f"xi:{ref}", "za": f"zi:{ref}", "ma": f"mi:{ref}"}
            kb = {
                "inline_keyboard": [
                    [{"text": "⚠ YES, DELETE PERMANENTLY", "callback_data": f"{kind_pfx}:del:{ref}"}],
                    [{"text": "⬅ Cancel", "callback_data": back_map[kind_pfx]}],
                ]
            }
            await smart_reply(client, token, chat_id, "⚠ <b>Confirm Deletion?</b>\nThis account and its subscription link will be permanently removed.", kb, msg_id)
            return

        if kind_pfx == "sa":
            if act == "rnw":
                await ctl(["ssh-edit", "--username", target_id, "--json", json.dumps({"days": 30, "reset_quota": True, "status": "active"})])
                await answer_cb(client, token, cb_id, "Renewed +30d & quota reset")
                txt, kb = await render_ssh_detail(chat_id, target_id)
            elif act == "rst":
                await ctl(["ssh-edit", "--username", target_id, "--json", json.dumps({"reset_quota": True})])
                await answer_cb(client, token, cb_id, "Data quota reset")
                txt, kb = await render_ssh_detail(chat_id, target_id)
            elif act == "spd":
                WIZARDS[chat_id] = {"step": "ssh_edit_speed", "data": {"target": target_id}}
                await answer_cb(client, token, cb_id)
                await smart_reply(
                    client, token, chat_id,
                    f"⚡ Select new <b>Download Speed Cap (Mbps)</b> for <code>{html.escape(target_id)}</code> OR type custom Mbps (<code>0</code> = Unlimited):",
                    speed_cap_kb("wp:espd:ssh", f"si:{ref}"), msg_id,
                )
                return
            elif act == "tog":
                cur = next((u for u in (await ctl(["ssh-list"]))["items"] if u["username"] == target_id), None)
                nxt = "active" if (cur and cur["status"] == "disabled") else "disabled"
                await ctl(["ssh-edit", "--username", target_id, "--json", json.dumps({"status": nxt})])
                await answer_cb(client, token, cb_id, f"Account {nxt}")
                txt, kb = await render_ssh_detail(chat_id, target_id)
            elif act == "del":
                await ctl(["ssh-del", "--username", target_id])
                await answer_cb(client, token, cb_id, "SSH user deleted")
                txt, kb = await render_ssh_hub(chat_id, 0)
            await smart_reply(client, token, chat_id, txt, kb, msg_id)
            return

        if kind_pfx == "xa":
            if act == "rnw":
                await ctl(["xray-edit", "--uuid", target_id, "--json", json.dumps({"days": 30, "reset_quota": True, "status": "active"})])
                await answer_cb(client, token, cb_id, "Renewed +30d & quota reset")
                txt, kb = await render_xray_detail(chat_id, target_id)
            elif act == "rst":
                await ctl(["xray-edit", "--uuid", target_id, "--json", json.dumps({"reset_quota": True})])
                await answer_cb(client, token, cb_id, "Data quota reset")
                txt, kb = await render_xray_detail(chat_id, target_id)
            elif act == "spd":
                WIZARDS[chat_id] = {"step": "xray_edit_speed", "data": {"target": target_id}}
                await answer_cb(client, token, cb_id)
                await smart_reply(
                    client, token, chat_id,
                    "⚡ Select new <b>Download Speed Cap (Mbps)</b> OR type custom Mbps (<code>0</code> = Unlimited):",
                    speed_cap_kb("wp:espd:xray", f"xi:{ref}"), msg_id,
                )
                return
            elif act == "tog":
                cur = next((x for x in (await ctl(["xray-list"]))["items"] if x["uuid"] == target_id), None)
                nxt = "active" if (cur and cur["status"] == "disabled") else "disabled"
                await ctl(["xray-edit", "--uuid", target_id, "--json", json.dumps({"status": nxt})])
                await answer_cb(client, token, cb_id, f"Client {nxt}")
                txt, kb = await render_xray_detail(chat_id, target_id)
            elif act == "del":
                await ctl(["xray-del", "--uuid", target_id])
                await answer_cb(client, token, cb_id, "Xray client deleted")
                txt, kb = await render_xray_hub(chat_id, "all", 0)
            await smart_reply(client, token, chat_id, txt, kb, msg_id)
            return

        if kind_pfx == "za":
            if act == "rnw":
                await ctl(["zivpn-edit", "--id", target_id, "--json", json.dumps({"days": 30, "status": "active"})])
                await answer_cb(client, token, cb_id, "Renewed +30d")
                txt, kb = await render_zivpn_detail(chat_id, target_id)
            elif act == "rst":
                await ctl(["zivpn-edit", "--id", target_id, "--json", json.dumps({"reset_quota": True})])
                await answer_cb(client, token, cb_id, "Data quota reset")
                txt, kb = await render_zivpn_detail(chat_id, target_id)
            elif act == "tog":
                cur = next((z for z in (await ctl(["zivpn-list"]))["items"] if z["id"] == target_id), None)
                nxt = "active" if (cur and cur["status"] == "disabled") else "disabled"
                await ctl(["zivpn-edit", "--id", target_id, "--json", json.dumps({"status": nxt})])
                await answer_cb(client, token, cb_id, f"ZiVPN user {nxt}")
                txt, kb = await render_zivpn_detail(chat_id, target_id)
            elif act == "del":
                await ctl(["zivpn-del", "--id", target_id])
                await answer_cb(client, token, cb_id, "ZiVPN user deleted")
                txt, kb = await render_zivpn_hub(chat_id, 0)
            await smart_reply(client, token, chat_id, txt, kb, msg_id)
            return

        if kind_pfx == "ma":
            if act == "rnw":
                await ctl(["mtproto-edit", "--id", target_id, "--json", json.dumps({"days": 30, "reset_quota": True, "status": "active"})])
                await answer_cb(client, token, cb_id, "Renewed +30d")
                txt, kb = await render_mtp_detail(chat_id, target_id)
            elif act == "rst":
                await ctl(["mtproto-edit", "--id", target_id, "--json", json.dumps({"reset_quota": True})])
                await answer_cb(client, token, cb_id, "Data quota reset")
                txt, kb = await render_mtp_detail(chat_id, target_id)
            elif act == "tog":
                cur = next((m for m in (await ctl(["mtproto-list"]))["items"] if m["id"] == target_id), None)
                nxt = "active" if (cur and cur["status"] == "disabled") else "disabled"
                await ctl(["mtproto-edit", "--id", target_id, "--json", json.dumps({"status": nxt})])
                await answer_cb(client, token, cb_id, f"Proxy {nxt}")
                txt, kb = await render_mtp_detail(chat_id, target_id)
            elif act == "del":
                await ctl(["mtproto-del", "--id", target_id])
                await answer_cb(client, token, cb_id, "MTProto proxy deleted")
                txt, kb = await render_mtp_hub(chat_id, 0)
            await smart_reply(client, token, chat_id, txt, kb, msg_id)
            return

    # Support Chat Inbox Callbacks
    if data.startswith("ct:"):
        tid = get_ref(chat_id, data.split(":", 1)[1])
        if not tid:
            await answer_cb(client, token, cb_id, "Inbox refreshed")
            txt, kb = await render_chat_inbox(chat_id)
        else:
            await answer_cb(client, token, cb_id)
            txt, kb = await render_chat_thread(chat_id, tid)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    if data.startswith("crp:"):
        tid = get_ref(chat_id, data.split(":", 1)[1])
        if not tid:
            await answer_cb(client, token, cb_id, "Session expired")
            return
        await answer_cb(client, token, cb_id)
        WIZARDS[chat_id] = {"step": "chat_reply", "data": {"thread_id": tid}}
        await send_msg(client, token, chat_id, "✍ Type your reply message for this user (it will appear as <b>Admin</b> on their subscription page):", cancel_kb("m:chat"))
        return

    if data.startswith("ccl:"):
        tid = get_ref(chat_id, data.split(":", 1)[1])
        if tid:
            await ctl(["chat-clear", "--thread-id", tid])
            await answer_cb(client, token, cb_id, "Chat thread cleared")
        txt, kb = await render_chat_inbox(chat_id)
        await smart_reply(client, token, chat_id, txt, kb, msg_id)
        return

    # Webpanel 2FA Alerts
    if data.startswith("2fa_ok:") or data.startswith("2fa_no:"):
        decision = "approve" if data.startswith("2fa_ok:") else "reject"
        nonce = data.split(":", 1)[1]
        await ctl(["2fa-decide", "--nonce", nonce, "--decision", decision])
        await answer_cb(client, token, cb_id, "Approved" if decision == "approve" else "Rejected")
        msg_txt = "✅ <b>Webpanel login approved!</b>" if decision == "approve" else "🚫 <b>Webpanel login rejected!</b>"
        _, kb = await render_home_screen()
        await send_msg(client, token, chat_id, msg_txt, kb)
        return

    # Daemon Restart
    if data.startswith("rst:"):
        svc = data.split(":", 1)[1]
        await answer_cb(client, token, cb_id, f"Restarting {svc}...")
        await ctl(["service", svc, "restart"])
        txt, kb = await render_daemons_screen()
        await smart_reply(client, token, chat_id, f"♻ Restarted <code>{html.escape(svc)}</code>!\n\n{txt}", kb, msg_id)
        return


# ─── Long-Polling Loop ───────────────────────────────────────────────────────
async def main():
    offset = 0
    async with httpx.AsyncClient(timeout=35.0) as client:
        while True:
            try:
                cfg_wrap = await ctl(["bot-config"])
                bot = cfg_wrap.get("cfg", {}).get("bot", {})
                token = str(bot.get("token") or "").strip()
                allowed = {
                    int(x.strip())
                    for x in str(bot.get("admin_id") or "").split(",")
                    if x.strip().lstrip("-").isdigit()
                }
                if not bot.get("enabled") or not token or not allowed:
                    await asyncio.sleep(10.0)
                    continue

                await sync_bot_commands(client, token)

                resp = await client.get(
                    f"https://api.telegram.org/bot{token}/getUpdates",
                    params={"offset": offset, "timeout": 25},
                )
                payload = resp.json()
                if not payload.get("ok"):
                    await asyncio.sleep(5.0)
                    continue

                for upd in payload.get("result", []):
                    offset = upd["update_id"] + 1
                    if "callback_query" in upd:
                        cb = upd["callback_query"]
                        uid = cb.get("from", {}).get("id")
                        msg_obj = cb.get("message") or {}
                        cid = msg_obj.get("chat", {}).get("id", uid)
                        mid = msg_obj.get("message_id")
                        if uid not in allowed and cid not in allowed:
                            continue
                        try:
                            await handle_callback(client, token, cid, mid, cb["id"], cb.get("data", ""))
                        except Exception as exc:
                            await answer_cb(client, token, cb["id"], str(exc))
                            await send_msg(client, token, cid, f"❌ {html.escape(str(exc))}")
                    elif "message" in upd:
                        msg = upd["message"]
                        uid = msg.get("from", {}).get("id")
                        cid = msg.get("chat", {}).get("id", uid)
                        if uid not in allowed and cid not in allowed:
                            continue
                        text = (msg.get("text") or "").strip()
                        if not text:
                            continue
                        if await handle_wizard_input(client, token, cid, text):
                            continue
                        try:
                            await handle_command(client, token, cid, text)
                        except Exception as exc:
                            await send_msg(client, token, cid, f"❌ {html.escape(str(exc))}")
            except Exception:
                await asyncio.sleep(5.0)


if __name__ == "__main__":
    asyncio.run(main())
