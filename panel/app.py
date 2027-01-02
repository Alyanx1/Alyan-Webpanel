#!/usr/bin/env python3
"""
Alyan Webpanel — FastAPI Backend Command Deck (panel/app.py)
Runs as unprivileged user `alyan` on 127.0.0.1:7700 behind Nginx TLS.
Executes privileged OS/tunneling mutations exclusively via `sudo -n /usr/local/bin/alyan-ctl`.
"""
import asyncio
import base64
from concurrent.futures import ThreadPoolExecutor
import hmac
import ipaddress
import json
import os
import re
import secrets
import time
import urllib.request
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

_env_dir = os.environ.get("ALYAN_PANEL_DIR")
_file_dir = Path(__file__).resolve().parent
BASE_DIR = Path(_env_dir) if _env_dir else (_file_dir if (_file_dir / "static").exists() else Path("/opt/alyan/panel"))
STATIC_DIR = BASE_DIR / "static"
SESSION_FILE = BASE_DIR / ".alyan_sessions.json"
SECRET_FILE = BASE_DIR / ".alyan_secret.key"
CTL_BIN = "/usr/local/bin/alyan-ctl"
LIVE_SNAP_FILE = Path("/run/alyan-live.json")

SESSION_TTL = 86400 * 7  # 7 days
COOKIE_NAME = "alyan_sid"

# Brute-force login rate limiter: ip -> [timestamps]
LOGIN_FAILURES: dict[str, list[float]] = {}
MAX_FAILURES = 8
FAIL_WINDOW = 300.0

# Lightweight read coalescing cache (DB list cached briefly; live telemetry always read fresh from /run/alyan-live.json)
READ_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
READ_CACHE_TTL = 2.0
OV_CACHE_TTL = 15.0
SUB_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
SUB_CACHE_TTL = 2.0
SUB_MISS_FAILURES: dict[str, list[float]] = {}
SUB_CHAT_POSTS: dict[str, list[float]] = {}
SUB_TOKEN_RE = re.compile(r"^[A-Za-z0-9]{8,40}$")
THREAD_ID_RE = re.compile(
    r"^(ssh:[A-Za-z0-9_-]{1,31}|xray:[A-Za-z0-9-]{8,64}|mtproto:[A-Za-z0-9_-]{4,40}|zivpn:[A-Za-z0-9_-]{4,40})$"
)
ISP_CACHE: dict[str, str] = {}
ISP_INFLIGHT: set[str] = set()
ISP_MAX_CACHE = 4096
GEO_CACHE_FILE = Path("/run/alyan-geo-cache.json")
GEO_CACHE: dict[str, dict[str, str]] = {}
GEO_CACHE_LOADED = False
GEO_FAIL_AT: dict[str, float] = {}
GEO_INFLIGHT_BATCH = False
PENDING_2FA: dict[str, dict[str, Any]] = {}
TWOFA_DIR = Path("/run/alyan-2fa")


def load_or_create_secret() -> bytes:
    try:
        if SECRET_FILE.exists():
            return SECRET_FILE.read_bytes().strip()
        raw = secrets.token_hex(32).encode("utf-8")
        SECRET_FILE.write_bytes(raw)
        os.chmod(SECRET_FILE, 0o600)
        return raw
    except Exception:
        return secrets.token_hex(32).encode("utf-8")


SECRET_KEY = load_or_create_secret()


def load_sessions() -> dict[str, dict[str, Any]]:
    if SESSION_FILE.exists():
        try:
            data = json.loads(SESSION_FILE.read_text(encoding="utf-8"))
            now = time.time()
            return {k: v for k, v in data.items() if v.get("exp", 0) > now}
        except Exception:
            pass
    return {}


def save_sessions(sessions: dict[str, dict[str, Any]]):
    try:
        now = time.time()
        clean = {k: v for k, v in sessions.items() if v.get("exp", 0) > now}
        tmp = SESSION_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(clean), encoding="utf-8")
        os.chmod(tmp, 0o600)
        tmp.replace(SESSION_FILE)
    except Exception:
        pass


SESSIONS: dict[str, dict[str, Any]] = load_sessions()


def sign_sid(sid: str) -> str:
    sig = hmac.new(SECRET_KEY, sid.encode("utf-8"), "sha256").hexdigest()[:32]
    return f"{sid}.{sig}"


def verify_signed_sid(cookie_val: str | None) -> str | None:
    if not cookie_val or "." not in cookie_val:
        return None
    sid, sig = cookie_val.split(".", 1)
    expected = hmac.new(SECRET_KEY, sid.encode("utf-8"), "sha256").hexdigest()[:32]
    if not hmac.compare_digest(sig, expected):
        return None
    return sid


def client_ip(request: Request) -> str:
    xff = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for") or ""
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "127.0.0.1"


async def run_ctl(
    subcmd: list[str],
    actor: str = "admin",
    ip: str = "127.0.0.1",
    timeout: float = 35.0,
) -> dict[str, Any]:
    prefix = [CTL_BIN] if os.geteuid() == 0 else ["sudo", "-n", CTL_BIN]
    cmd = [*prefix, "--actor", actor, "--client-ip", ip, *subcmd]
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout_b, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Control engine operation timed out")
    except FileNotFoundError:
        raise HTTPException(status_code=500, detail="alyan-ctl binary not installed")

    out_txt = stdout_b.decode("utf-8", errors="ignore").strip()
    err_txt = stderr_b.decode("utf-8", errors="ignore").strip()

    parsed: dict[str, Any] = {}
    if out_txt:
        try:
            parsed = json.loads(out_txt.splitlines()[-1])
        except Exception:
            pass

    if proc.returncode != 0:
        detail = parsed.get("error") or err_txt or "Operation failed"
        code = int(parsed.get("code") or 400)
        raise HTTPException(status_code=code, detail=detail)

    return parsed


def require_session(request: Request) -> dict[str, Any]:
    sid = verify_signed_sid(request.cookies.get(COOKIE_NAME))
    if not sid or sid not in SESSIONS:
        raise HTTPException(status_code=401, detail="Authentication required")
    sess = SESSIONS[sid]
    if sess.get("exp", 0) <= time.time():
        SESSIONS.pop(sid, None)
        save_sessions(SESSIONS)
        raise HTTPException(status_code=401, detail="Session expired")

    if request.method in ("POST", "PATCH", "DELETE", "PUT"):
        csrf_hdr = request.headers.get("x-csrf-token", "")
        if not csrf_hdr or not hmac.compare_digest(csrf_hdr, sess.get("csrf", "")):
            raise HTTPException(status_code=403, detail="Invalid CSRF token — refresh page")
    return sess


app = FastAPI(title="Alyan Webpanel API", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


# ─── Auth Routes ─────────────────────────────────────────────────────────────
@app.get("/api/auth/me")
async def api_auth_me(request: Request):
    sid = verify_signed_sid(request.cookies.get(COOKIE_NAME))
    if not sid or sid not in SESSIONS or SESSIONS[sid].get("exp", 0) <= time.time():
        raise HTTPException(status_code=401, detail="Not signed in")
    sess = SESSIONS[sid]
    data = await cached_ctl_read(
        f"me:{sess['username']}",
        ["admin-me", "--username", sess["username"]],
        sess["username"],
        client_ip(request),
        ttl=5.0,
    )
    return {**data, "csrf": sess["csrf"]}


def _send_tg_sync(bot_cfg: dict[str, Any], text: str, reply_markup: dict | None = None):
    token = str(bot_cfg.get("token") or "").strip()
    admin_ids = [x.strip() for x in str(bot_cfg.get("admin_id") or "").split(",") if x.strip()]
    if not token or not admin_ids or not bot_cfg.get("enabled"):
        return
    for cid in admin_ids:
        try:
            body_d: dict[str, Any] = {"chat_id": cid, "text": text, "parse_mode": "HTML"}
            if reply_markup:
                body_d["reply_markup"] = reply_markup
            req = urllib.request.Request(
                f"https://api.telegram.org/bot{token}/sendMessage",
                data=json.dumps(body_d).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            urllib.request.urlopen(req, timeout=4.0).read()
        except Exception:
            pass


def schedule_tg_security(bot_cfg: dict[str, Any], text: str, reply_markup: dict | None = None):
    if not bot_cfg or not bot_cfg.get("enabled") or not bot_cfg.get("token") or not bot_cfg.get("admin_id"):
        return
    try:
        asyncio.get_running_loop().create_task(asyncio.to_thread(_send_tg_sync, dict(bot_cfg), text, reply_markup))
    except RuntimeError:
        pass


def issue_login_session(data: dict[str, Any], request: Request, response: Response) -> dict[str, Any]:
    now = time.time()
    sid = secrets.token_urlsafe(24)
    csrf = secrets.token_hex(24)
    SESSIONS[sid] = {
        "username": data["user"]["username"],
        "role": data["user"]["role"],
        "csrf": csrf,
        "exp": now + SESSION_TTL,
    }
    save_sessions(SESSIONS)
    is_https = request.headers.get("x-forwarded-proto", "").lower() == "https" or request.url.scheme == "https"
    response.set_cookie(
        key=COOKIE_NAME,
        value=sign_sid(sid),
        max_age=SESSION_TTL,
        httponly=True,
        secure=is_https,
        samesite="lax",
        path="/",
    )
    return {**data, "csrf": csrf}


async def notify_failed_login(username: str, ip: str):
    try:
        cfg_res = await run_ctl(["bot-config"], actor="system", ip=ip)
        cfg = cfg_res.get("cfg", {})
        sec = cfg.get("security", {})
        if sec.get("login_alerts", True):
            isp_lbl = ISP_CACHE.get(ip) or await asyncio.to_thread(_fetch_isp_sync, ip)
            schedule_tg_security(
                cfg.get("bot", {}),
                f"⚠️ <b>Failed Panel Login Attempt</b>\n"
                f"👤 <b>User:</b> <code>{username}</code>\n"
                f"🌐 <b>IP:</b> <code>{ip}</code> ({isp_lbl})",
            )
    except Exception:
        pass


@app.post("/api/auth/login")
async def api_auth_login(request: Request, response: Response):
    ip = client_ip(request)
    now = time.time()
    recent = [t for t in LOGIN_FAILURES.get(ip, []) if now - t < FAIL_WINDOW]
    LOGIN_FAILURES[ip] = recent
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(status_code=429, detail="Too many failed login attempts. Wait 5 minutes.")

    body = await request.json()
    username = str(body.get("username") or "").strip()
    password = str(body.get("password") or "")
    if not username or not password:
        raise HTTPException(status_code=400, detail="Username and password are required")

    try:
        data = await run_ctl(
            ["admin-login", "--username", username, "--password", password],
            actor="root",
            ip=ip,
        )
    except HTTPException:
        LOGIN_FAILURES.setdefault(ip, []).append(now)
        asyncio.get_running_loop().create_task(notify_failed_login(username, ip))
        raise HTTPException(status_code=401, detail="Invalid username or password")

    LOGIN_FAILURES.pop(ip, None)
    cfg = data.get("cfg", {})
    sec = cfg.get("security", {})
    bot_cfg = cfg.get("bot", {})
    isp_lbl = ISP_CACHE.get(ip) or ""
    if not isp_lbl:
        schedule_isp_lookup(ip)

    if not sec.get("twofa_enabled"):
        if sec.get("login_alerts", True):
            schedule_tg_security(
                bot_cfg,
                f"✅ <b>Alyan Webpanel Login</b>\n"
                f"👤 <b>User:</b> <code>{data['user']['username']}</code> ({data['user']['role']})\n"
                f"🌐 <b>IP:</b> <code>{ip}</code>" + (f" ({isp_lbl})" if isp_lbl else ""),
            )
        return issue_login_session(data, request, response)

    # Mode 2: Telegram 2FA + Master Recovery Password
    for k in [k for k, v in PENDING_2FA.items() if v.get("exp", 0) <= now]:
        PENDING_2FA.pop(k, None)

    nonce = secrets.token_urlsafe(18).replace("-", "").replace("_", "")[:24]
    otp = f"{secrets.randbelow(900000) + 100000}"
    PENDING_2FA[nonce] = {
        "data": data,
        "otp": otp,
        "ip": ip,
        "tries": 0,
        "exp": now + 300.0,
    }
    bot_ready = bool(bot_cfg.get("enabled") and bot_cfg.get("token") and bot_cfg.get("admin_id"))
    if bot_ready:
        schedule_tg_security(
            bot_cfg,
            f"🔐 <b>ALYAN WEBPANEL — 2FA APPROVAL</b>\n"
            f"👤 <b>User:</b> <code>{data['user']['username']}</code>\n"
            f"🌐 <b>IP:</b> <code>{ip}</code>" + (f" ({isp_lbl})" if isp_lbl else "") + "\n"
            f"🔢 <b>OTP Code:</b> <code>{otp}</code>\n\n"
            f"Tap <b>Approve</b> below or enter the OTP in panel.",
            reply_markup={
                "inline_keyboard": [
                    [
                        {"text": "✅ Approve Login", "callback_data": f"2fa_ok:{nonce}"},
                        {"text": "🚫 Reject", "callback_data": f"2fa_no:{nonce}"},
                    ]
                ]
            },
        )
    return {
        "requires_2fa": True,
        "nonce": nonce,
        "has_master": bool(sec.get("has_master")),
        "bot_ready": bot_ready,
    }


@app.get("/api/auth/2fa/status")
async def api_auth_2fa_status(nonce: str, request: Request, response: Response):
    clean_n = re.sub(r"[^A-Za-z0-9]", "", (nonce or "").strip())
    chal = PENDING_2FA.get(clean_n)
    if not chal or chal.get("exp", 0) <= time.time():
        PENDING_2FA.pop(clean_n, None)
        return {"status": "expired"}

    dec_file = TWOFA_DIR / f"{clean_n}.json"
    if dec_file.exists():
        try:
            dec = json.loads(dec_file.read_text(encoding="utf-8")).get("decision")
        except Exception:
            dec = ""
        try:
            dec_file.unlink(missing_ok=True)
        except Exception:
            pass
        PENDING_2FA.pop(clean_n, None)
        if dec == "approve":
            return {"status": "approved", **issue_login_session(chal["data"], request, response)}
        return {"status": "rejected"}
    return {"status": "pending"}


@app.post("/api/auth/2fa/verify")
async def api_auth_2fa_verify(request: Request, response: Response):
    ip = client_ip(request)
    body = await request.json()
    clean_n = re.sub(r"[^A-Za-z0-9]", "", str(body.get("nonce") or "").strip())
    chal = PENDING_2FA.get(clean_n)
    if not chal or chal.get("exp", 0) <= time.time():
        PENDING_2FA.pop(clean_n, None)
        raise HTTPException(status_code=401, detail="2FA session expired — sign in again")

    master_pw = str(body.get("master_password") or "")
    otp_in = str(body.get("otp") or "").strip()
    data = chal["data"]
    bot_cfg = data.get("cfg", {}).get("bot", {})

    if master_pw:
        try:
            await run_ctl(["verify-master", "--password", master_pw], actor="root", ip=ip)
        except HTTPException:
            chal["tries"] = chal.get("tries", 0) + 1
            if chal["tries"] >= 5:
                PENDING_2FA.pop(clean_n, None)
                raise HTTPException(status_code=429, detail="Too many failed attempts — sign in again")
            raise HTTPException(status_code=401, detail="Invalid Master Recovery Password")
        PENDING_2FA.pop(clean_n, None)
        schedule_tg_security(
            bot_cfg,
            f"🔑 <b>Webpanel Login via Master Password</b>\n👤 <b>User:</b> <code>{data['user']['username']}</code>\n🌐 <b>IP:</b> <code>{ip}</code>",
        )
        return issue_login_session(data, request, response)

    if not otp_in or not hmac.compare_digest(otp_in, chal["otp"]):
        chal["tries"] = chal.get("tries", 0) + 1
        if chal["tries"] >= 5:
            PENDING_2FA.pop(clean_n, None)
            raise HTTPException(status_code=429, detail="Too many failed OTP attempts — sign in again")
        raise HTTPException(status_code=401, detail="Invalid 6-digit OTP code")

    PENDING_2FA.pop(clean_n, None)
    return issue_login_session(data, request, response)


@app.post("/api/auth/logout")
async def api_auth_logout(request: Request, response: Response):
    sid = verify_signed_sid(request.cookies.get(COOKIE_NAME))
    if sid and sid in SESSIONS:
        SESSIONS.pop(sid, None)
        save_sessions(SESSIONS)
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


async def cached_ctl_read(
    cache_key: str,
    subcmd: list[str],
    actor: str,
    ip: str,
    ttl: float = READ_CACHE_TTL,
) -> dict[str, Any]:
    now = time.monotonic()
    hit = READ_CACHE.get(cache_key)
    if hit and (now - hit[0]) < ttl:
        return hit[1]
    data = await run_ctl(subcmd, actor=actor, ip=ip)
    READ_CACHE[cache_key] = (time.monotonic(), data)
    return data


def overlay_live_overview(data: dict[str, Any], is_viewer: bool = False) -> dict[str, Any]:
    """Overlay sub-second CPU/RAM/network/services/online counters from /run/alyan-live.json."""
    snap = read_live_snap()
    if not snap:
        return data
    out = dict(data)
    for k in ("cpu_pct", "ram_pct", "rx_bps", "tx_bps", "rx_total", "tx_total", "hist", "services", "vps_bw"):
        if k in snap and snap[k] is not None:
            out[k] = snap[k]
    try:
        parts = Path("/proc/loadavg").read_text(encoding="utf-8").split()[:3]
        if len(parts) == 3:
            out["load"] = " · ".join(parts)
    except Exception:
        pass
    if not is_viewer:
        if isinstance(snap.get("ssh_live"), dict):
            out["ssh_online"] = sum(int(v.get("online", 0)) for v in snap["ssh_live"].values())
        if isinstance(snap.get("xray_live"), dict):
            out["xray_online"] = sum(int(v.get("online", 0)) for v in snap["xray_live"].values())
        if isinstance(snap.get("mtproto_live"), dict):
            out["mtproto_online"] = sum(int(v.get("online", 0)) for v in snap["mtproto_live"].values())
        if "zivpn_online" in snap and int(out.get("zivpn_total") or 0) > 0:
            out["zivpn_online"] = int(snap.get("zivpn_online") or 0)
    return out


def invalidate_read_cache():
    READ_CACHE.clear()
    SUB_CACHE.clear()


def read_live_snap() -> dict[str, Any]:
    """Read the latest /run/alyan-live.json written by alyan-guard without subprocess overhead."""
    try:
        if LIVE_SNAP_FILE.exists():
            return json.loads(LIVE_SNAP_FILE.read_text(encoding="utf-8"))
    except Exception:
        pass
    return {}


def country_flag(cc: str) -> str:
    code = (cc or "").strip().upper()
    if len(code) == 2 and "A" <= code[0] <= "Z" and "A" <= code[1] <= "Z":
        return chr(0x1F1E6 + ord(code[0]) - 65) + chr(0x1F1E6 + ord(code[1]) - 65)
    return "🌐"


def _normalize_isp(raw_isp: str, raw_org: str) -> str:
    txt = f"{raw_isp} {raw_org}".lower()
    for keys, label in (
        (("mobilink", "jazz", "pmcl"), "Jazz"),
        (("cmpak", "zong"), "Zong"),
        (("telenor",), "Telenor"),
        (("ufone", "ptml"), "Ufone"),
        (("ptcl", "pakistan telecom"), "PTCL"),
        (("stormfiber", "cybernet", "cyber internet"), "StormFiber"),
        (("nayatel",), "Nayatel"),
        (("transworld",), "Transworld"),
        (("optic", "fiberlink"), "FiberLink"),
    ):
        if any(k in txt for k in keys):
            return label
    clean = (raw_isp or raw_org or "Unknown").strip()
    return clean[:24] if len(clean) > 24 else clean


def _make_geo_entry(cc: str, country: str, raw_isp: str = "", raw_org: str = "") -> dict[str, str]:
    c_code = (cc or "").strip().upper()
    c_name = (country or "Unknown").strip() or "Unknown"
    isp = _normalize_isp(raw_isp, raw_org) if (raw_isp or raw_org) else c_name
    return {"cc": c_code, "flag": country_flag(c_code), "country": c_name, "isp": isp}


def _load_geo_cache_once():
    global GEO_CACHE_LOADED
    if GEO_CACHE_LOADED:
        return
    GEO_CACHE_LOADED = True
    try:
        if GEO_CACHE_FILE.exists():
            raw = json.loads(GEO_CACHE_FILE.read_text(encoding="utf-8", errors="ignore"))
            if isinstance(raw, dict):
                for ip, val in raw.items():
                    if isinstance(val, dict) and val.get("country"):
                        entry = {
                            "cc": str(val.get("cc") or ""),
                            "flag": str(val.get("flag") or country_flag(str(val.get("cc") or ""))),
                            "country": str(val.get("country") or "Unknown"),
                            "isp": str(val.get("isp") or val.get("country") or "Unknown"),
                        }
                        GEO_CACHE[ip] = entry
                        ISP_CACHE[ip] = f"{entry['flag']} {entry['country']}"
    except Exception:
        pass


def _save_geo_cache():
    try:
        tmp = GEO_CACHE_FILE.with_suffix(".tmp")
        valid = {k: v for k, v in GEO_CACHE.items() if v.get("country") not in ("", "Unknown")}
        if len(valid) > ISP_MAX_CACHE:
            valid = dict(list(valid.items())[-ISP_MAX_CACHE:])
        tmp.write_text(json.dumps(valid, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        os.chmod(tmp, 0o644)
        tmp.replace(GEO_CACHE_FILE)
    except Exception:
        pass


def _fetch_ipwhois_single(ip: str) -> dict[str, str] | None:
    try:
        req = urllib.request.Request(
            f"http://ipwho.is/{ip}?fields=success,country,country_code,connection",
            headers={"User-Agent": "AlyanPanel/1.0"},
        )
        with urllib.request.urlopen(req, timeout=2.5) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
        if data.get("success") and data.get("country"):
            conn = data.get("connection") or {}
            return _make_geo_entry(
                str(data.get("country_code") or ""),
                str(data.get("country") or ""),
                str(conn.get("isp") or ""),
                str(conn.get("org") or ""),
            )
    except Exception:
        pass
    return None


def _fetch_geo_batch_sync(ips: list[str]) -> dict[str, dict[str, str]]:
    out: dict[str, dict[str, str]] = {}
    global_ips: list[str] = []
    for raw_ip in ips:
        ip = str(raw_ip or "").strip()
        if not ip:
            continue
        try:
            if not ipaddress.ip_address(ip).is_global:
                out[ip] = {"cc": "", "flag": "🏠", "country": "Local Network", "isp": "Local"}
                continue
        except ValueError:
            continue
        if ip not in global_ips:
            global_ips.append(ip)

    missing_for_fallback: list[str] = []
    for idx in range(0, len(global_ips), 100):
        chunk = global_ips[idx : idx + 100]
        matched: set[str] = set()
        try:
            payload = json.dumps(chunk).encode("utf-8")
            req = urllib.request.Request(
                "http://ip-api.com/batch?fields=status,query,country,countryCode,isp,org",
                data=payload,
                headers={"User-Agent": "AlyanPanel/1.0", "Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=2.8) as resp:
                rows = json.loads(resp.read().decode("utf-8", "ignore"))
            if isinstance(rows, list):
                for row in rows:
                    if not isinstance(row, dict) or row.get("status") != "success":
                        continue
                    qip = str(row.get("query") or "").strip()
                    if not qip:
                        continue
                    out[qip] = _make_geo_entry(
                        str(row.get("countryCode") or ""),
                        str(row.get("country") or ""),
                        str(row.get("isp") or ""),
                        str(row.get("org") or ""),
                    )
                    matched.add(qip)
        except Exception:
            pass
        for qip in chunk:
            if qip not in matched:
                missing_for_fallback.append(qip)

    if missing_for_fallback:
        with ThreadPoolExecutor(max_workers=min(6, len(missing_for_fallback))) as pool:
            for qip, res in zip(missing_for_fallback, pool.map(_fetch_ipwhois_single, missing_for_fallback)):
                if res:
                    out[qip] = res
    return out


def _apply_geo_results(results: dict[str, dict[str, str]], requested: list[str]):
    now = time.time()
    if len(GEO_CACHE) >= ISP_MAX_CACHE:
        GEO_CACHE.clear()
        ISP_CACHE.clear()
    changed = False
    for ip, entry in results.items():
        GEO_CACHE[ip] = entry
        ISP_CACHE[ip] = f"{entry['flag']} {entry['country']}"
        GEO_FAIL_AT.pop(ip, None)
        changed = True
    for ip in requested:
        if ip not in results:
            GEO_FAIL_AT[ip] = now
    if changed:
        _save_geo_cache()


def _fetch_isp_sync(ip: str) -> str:
    res = _fetch_geo_batch_sync([ip])
    if ip in res:
        _apply_geo_results(res, [ip])
        e = res[ip]
        return f"{e['flag']} {e['country']}"
    return "Unknown"


async def resolve_geo_batch(ips: list[str]):
    global GEO_INFLIGHT_BATCH
    GEO_INFLIGHT_BATCH = True
    try:
        res = await asyncio.to_thread(_fetch_geo_batch_sync, ips)
        _apply_geo_results(res, ips)
    finally:
        GEO_INFLIGHT_BATCH = False
        for ip in ips:
            ISP_INFLIGHT.discard(ip)


def schedule_isp_lookup(ip: str):
    _load_geo_cache_once()
    if ip in GEO_CACHE or ip in ISP_INFLIGHT or len(ISP_INFLIGHT) >= 32:
        return
    if time.time() - GEO_FAIL_AT.get(ip, 0.0) < 30.0:
        return
    try:
        if not ipaddress.ip_address(ip).is_global:
            return
    except ValueError:
        return
    try:
        loop = asyncio.get_running_loop()
        ISP_INFLIGHT.add(ip)
        loop.create_task(resolve_geo_batch([ip]))
    except RuntimeError:
        pass


async def ensure_geo_for_snap(data: dict[str, Any], snap_key: str, id_field: str, is_viewer: bool):
    _load_geo_cache_once()
    if is_viewer:
        return
    snap = read_live_snap()
    live_map = snap.get(snap_key)
    if not isinstance(live_map, dict):
        return
    now = time.time()
    missing: list[str] = []
    seen: set[str] = set()
    for row in data.get("items", []):
        if row.get("status") == "disabled":
            continue
        live = live_map.get(row.get(id_field, ""), {})
        for ip in live.get("ips", []) or []:
            if ip in seen or ip in GEO_CACHE or ip in ISP_INFLIGHT:
                continue
            if now - GEO_FAIL_AT.get(ip, 0.0) < 30.0:
                continue
            seen.add(ip)
            missing.append(ip)
    if not missing:
        return
    for ip in missing:
        ISP_INFLIGHT.add(ip)
    try:
        task = asyncio.get_running_loop().create_task(resolve_geo_batch(missing))
        await asyncio.wait_for(asyncio.shield(task), timeout=1.6)
    except asyncio.TimeoutError:
        pass


def overlay_live_items(data: dict[str, Any], snap_key: str, id_field: str, is_viewer: bool) -> dict[str, Any]:
    """Merge zero-lag live online/ips/speed state from /run/alyan-live.json onto cached account rows."""
    _load_geo_cache_once()
    snap = read_live_snap()
    live_map = snap.get(snap_key)
    if not isinstance(live_map, dict):
        return data
    items = []
    for row in data.get("items", []):
        r = dict(row)
        if r.get("status") == "disabled" or is_viewer:
            r["online"] = 0
            r["ips"] = []
            r["ip_counts"] = {}
            r["bps"] = 0
            r["ip_isps"] = {}
            r["ip_geo"] = {}
            if not is_viewer:
                live_lo = int((live_map.get(r.get(id_field, ""), {}) or {}).get("last_online", 0) or 0)
                db_lo = int(r.get("last_online", 0) or 0)
                r["last_online"] = max(db_lo, live_lo)
        else:
            live = live_map.get(r.get(id_field, ""), {})
            ips = list(live.get("ips", []))
            raw_counts = live.get("ip_counts") or {}
            r["online"] = int(live.get("online", 0))
            r["ips"] = ips
            r["ip_counts"] = {ip: int(raw_counts[ip]) for ip in ips if raw_counts.get(ip)}
            r["bps"] = int(live.get("bps", 0))
            live_lo = int(live.get("last_online", 0) or 0)
            db_lo = int(r.get("last_online", 0) or 0)
            r["last_online"] = int(time.time()) if r["online"] > 0 else max(db_lo, live_lo)
            ip_isps: dict[str, str] = {}
            ip_geo: dict[str, dict[str, str]] = {}
            for ip in ips:
                if ip in GEO_CACHE:
                    geo = GEO_CACHE[ip]
                    ip_geo[ip] = geo
                    ip_isps[ip] = geo.get("country") or geo.get("isp") or "Unknown"
                else:
                    schedule_isp_lookup(ip)
            r["ip_isps"] = ip_isps
            r["ip_geo"] = ip_geo
        items.append(r)
    return {**data, "items": items}


# ─── Core & Telemetry Routes ─────────────────────────────────────────────────
@app.get("/api/overview")
async def api_overview(request: Request, sess: dict = Depends(require_session)):
    data = await cached_ctl_read(
        f"ov:{sess['username']}", ["overview"], sess["username"], client_ip(request), ttl=OV_CACHE_TTL
    )
    return overlay_live_overview(data, is_viewer=(sess.get("role") == "viewer"))


@app.get("/api/telemetry")
async def api_telemetry(request: Request, sess: dict = Depends(require_session)):
    data = await cached_ctl_read(
        f"ov:{sess['username']}", ["telemetry"], sess["username"], client_ip(request), ttl=OV_CACHE_TTL
    )
    return overlay_live_overview(data, is_viewer=(sess.get("role") == "viewer"))


# ─── SSH Accounts Routes ─────────────────────────────────────────────────────
@app.get("/api/ssh")
async def api_ssh_list(request: Request, sess: dict = Depends(require_session)):
    is_viewer = sess.get("role") == "viewer"
    data = await cached_ctl_read(f"ssh:{sess['username']}", ["ssh-list"], sess["username"], client_ip(request))
    await ensure_geo_for_snap(data, "ssh_live", "username", is_viewer)
    return overlay_live_items(data, "ssh_live", "username", is_viewer)


@app.post("/api/ssh")
async def api_ssh_create(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        [
            "ssh-add",
            "--username", str(b.get("username") or ""),
            "--password", str(b.get("password") or ""),
            "--days", str(int(float(b.get("days") or 30))),
            "--gb-limit", str(float(b.get("gb_limit") or 0)),
            "--ip-limit", str(int(float(b.get("ip_limit") or 0))),
            "--speed-limit", str(float(b.get("speed_limit") or 0)),
            "--trial-minutes", str(max(0, int(float(b.get("trial_minutes") or 0)))),
        ],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.patch("/api/ssh/{username}")
async def api_ssh_edit(username: str, request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        ["ssh-edit", "--username", username, "--json", json.dumps(b)],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.delete("/api/ssh/{username}")
async def api_ssh_delete(username: str, request: Request, sess: dict = Depends(require_session)):
    res = await run_ctl(["ssh-del", "--username", username], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


# ─── Xray Accounts Routes ────────────────────────────────────────────────────
@app.get("/api/xray")
async def api_xray_list(request: Request, sess: dict = Depends(require_session)):
    is_viewer = sess.get("role") == "viewer"
    data = await cached_ctl_read(f"xray:{sess['username']}", ["xray-list"], sess["username"], client_ip(request))
    await ensure_geo_for_snap(data, "xray_live", "uuid", is_viewer)
    return overlay_live_items(data, "xray_live", "uuid", is_viewer)


@app.post("/api/xray")
async def api_xray_create(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        [
            "xray-add",
            "--username", str(b.get("username") or ""),
            "--proto", str(b.get("proto") or "vless"),
            "--days", str(int(float(b.get("days") or 30))),
            "--gb-limit", str(float(b.get("gb_limit") or 0)),
            "--ip-limit", str(int(float(b.get("ip_limit") or 0))),
            "--speed-limit", str(float(b.get("speed_limit") or 0)),
            "--uuid", str(b.get("uuid") or ""),
            "--trial-minutes", str(max(0, int(float(b.get("trial_minutes") or 0)))),
        ],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.patch("/api/xray/{uuid_key}")
async def api_xray_edit(uuid_key: str, request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        ["xray-edit", "--uuid", uuid_key, "--json", json.dumps(b)],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.delete("/api/xray/{uuid_key}")
async def api_xray_delete(uuid_key: str, request: Request, sess: dict = Depends(require_session)):
    res = await run_ctl(["xray-del", "--uuid", uuid_key], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


# ─── Telegram MTProto Proxy Routes ───────────────────────────────────────────
@app.get("/api/mtproto")
async def api_mtproto_list(request: Request, sess: dict = Depends(require_session)):
    data = await cached_ctl_read(f"mtp:{sess['username']}", ["mtproto-list"], sess["username"], client_ip(request))
    return overlay_live_items(data, "mtproto_live", "id", sess.get("role") == "viewer")


@app.post("/api/mtproto")
async def api_mtproto_create(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        [
            "mtproto-add",
            "--username", str(b.get("username") or ""),
            "--days", str(int(float(b.get("days") or 30))),
            "--gb-limit", str(float(b.get("gb_limit") or 0)),
            "--ip-limit", str(int(float(b.get("ip_limit") or 0))),
            "--secret", str(b.get("secret") or ""),
            "--trial-minutes", str(max(0, int(float(b.get("trial_minutes") or 0)))),
        ],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.patch("/api/mtproto/{mtp_id}")
async def api_mtproto_edit(mtp_id: str, request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        ["mtproto-edit", "--id", mtp_id, "--json", json.dumps(b)],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.delete("/api/mtproto/{mtp_id}")
async def api_mtproto_delete(mtp_id: str, request: Request, sess: dict = Depends(require_session)):
    res = await run_ctl(["mtproto-del", "--id", mtp_id], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


# ─── ZiVPN UDP Tunnel Routes ─────────────────────────────────────────────────
@app.get("/api/zivpn")
async def api_zivpn_list(request: Request, sess: dict = Depends(require_session)):
    is_viewer = sess.get("role") == "viewer"
    data = await cached_ctl_read(f"ziv:{sess['username']}", ["zivpn-list"], sess["username"], client_ip(request))
    await ensure_geo_for_snap(data, "zivpn_live", "id", is_viewer)
    return overlay_live_items(data, "zivpn_live", "id", is_viewer)


@app.post("/api/zivpn")
async def api_zivpn_create(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        [
            "zivpn-add",
            "--username", str(b.get("username") or ""),
            "--password", str(b.get("password") or ""),
            "--days", str(int(float(b.get("days") or 30))),
            "--gb-limit", str(float(b.get("gb_limit") or 0)),
            "--ip-limit", str(int(float(b.get("ip_limit") or 0))),
            "--trial-minutes", str(max(0, int(float(b.get("trial_minutes") or 0)))),
        ],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.patch("/api/zivpn/{ziv_id}")
async def api_zivpn_edit(ziv_id: str, request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        ["zivpn-edit", "--id", ziv_id, "--json", json.dumps(b)],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.delete("/api/zivpn/{ziv_id}")
async def api_zivpn_delete(ziv_id: str, request: Request, sess: dict = Depends(require_session)):
    res = await run_ctl(["zivpn-del", "--id", ziv_id], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


# ─── Engine, Daemons & Ports Routes ──────────────────────────────────────────
@app.get("/api/engine")
async def api_engine(request: Request, sess: dict = Depends(require_session)):
    return await cached_ctl_read("engine", ["engine"], sess["username"], client_ip(request))


@app.get("/api/service/{svc_id}/logs")
async def api_service_logs(svc_id: str, request: Request, sess: dict = Depends(require_session)):
    return await run_ctl(["service", svc_id, "logs"], actor=sess["username"], ip=client_ip(request))


@app.post("/api/service/{svc_id}/{action}")
async def api_service_action(svc_id: str, action: str, request: Request, sess: dict = Depends(require_session)):
    if action not in ("start", "stop", "restart"):
        raise HTTPException(status_code=400, detail="Unsupported service action")
    res = await run_ctl(["service", svc_id, action], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


# ─── Geo Security Firewall Routes ─────────────────────────────────────────────
@app.get("/api/security")
async def api_security_get(request: Request, sess: dict = Depends(require_session)):
    if sess.get("role") == "viewer":
        raise HTTPException(status_code=403, detail="Viewer role cannot access Security settings")
    data = await run_ctl(["geo-security-get"], actor=sess["username"], ip=client_ip(request))
    snap = read_live_snap()
    ssh_live = snap.get("ssh_live") or {}
    xray_live = snap.get("xray_live") or {}
    for a in data.get("ssh_accounts") or []:
        lv = ssh_live.get(a.get("name") or "")
        a["online"] = int(lv.get("online", 0)) if isinstance(lv, dict) else 0
    for a in data.get("xray_accounts") or []:
        lv = xray_live.get(a.get("uuid") or "")
        a["online"] = int(lv.get("online", 0)) if isinstance(lv, dict) else 0
    return JSONResponse(data, headers=NO_CACHE_HEADERS)


@app.post("/api/security")
async def api_security_save(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        ["geo-security-save", "--json", json.dumps(b)],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.post("/api/security/unban")
async def api_security_unban(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        ["geo-ban-unban", "--ip", str(b.get("ip") or "")],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


@app.delete("/api/security/logs")
async def api_security_logs_clear(request: Request, mode: str = "expired", sess: dict = Depends(require_session)):
    clean_mode = "all" if mode == "all" else "expired"
    res = await run_ctl(
        ["geo-ban-clear", "--mode", clean_mode],
        actor=sess["username"],
        ip=client_ip(request),
    )
    invalidate_read_cache()
    return res


# ─── Settings, Telegram, Admins & Activity List Routes ───────────────────────
@app.post("/api/settings")
async def api_settings(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(
        ["settings", "--json", json.dumps(b)],
        actor=sess["username"],
        ip=client_ip(request),
        timeout=90.0,
    )
    if res.get("ok") and (res.get("new_username") or b.get("new_username")):
        new_u = str(res.get("new_username") or b.get("new_username")).strip()
        sess["username"] = new_u
        sid = verify_signed_sid(request.cookies.get(COOKIE_NAME))
        if sid and sid in SESSIONS:
            SESSIONS[sid]["username"] = new_u
            save_sessions(SESSIONS)
    invalidate_read_cache()
    return res


@app.post("/api/telegram/test")
async def api_telegram_test(request: Request, sess: dict = Depends(require_session)):
    return await run_ctl(["tg-test"], actor=sess["username"], ip=client_ip(request))


@app.get("/api/admins")
async def api_admins_list(request: Request, sess: dict = Depends(require_session)):
    return await cached_ctl_read(f"adm:{sess['username']}", ["admin-list"], sess["username"], client_ip(request))


@app.post("/api/admins")
async def api_admins_create(request: Request, sess: dict = Depends(require_session)):
    b = await request.json()
    res = await run_ctl(["admin-add", "--json", json.dumps(b)], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


@app.delete("/api/admins/{username}")
async def api_admins_delete(username: str, request: Request, sess: dict = Depends(require_session)):
    res = await run_ctl(["admin-del", "--username", username], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


@app.get("/api/audit")
async def api_audit(request: Request, sess: dict = Depends(require_session)):
    return await cached_ctl_read(f"aud:{sess['username']}", ["audit-list"], sess["username"], client_ip(request))


@app.delete("/api/audit")
async def api_audit_clear(request: Request, sess: dict = Depends(require_session)):
    res = await run_ctl(["audit-clear"], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


# ─── Public Port-Less Client Subscription & Self-Check Routes (/sub/<token>) ─
async def fetch_sub_data(token: str, ip: str) -> dict[str, Any]:
    now_wall = time.time()
    recent_misses = [t for t in SUB_MISS_FAILURES.get(ip, []) if (now_wall - t) < 60.0]
    if recent_misses:
        SUB_MISS_FAILURES[ip] = recent_misses
    else:
        SUB_MISS_FAILURES.pop(ip, None)
    if len(recent_misses) >= 30:
        raise HTTPException(status_code=429, detail="Too many invalid requests — try again shortly")

    tok = (token or "").strip()
    if not SUB_TOKEN_RE.match(tok):
        SUB_MISS_FAILURES.setdefault(ip, []).append(now_wall)
        raise HTTPException(status_code=404, detail="Subscription link not found")

    now_mono = time.monotonic()
    hit = SUB_CACHE.get(tok)
    if hit and (now_mono - hit[0]) < SUB_CACHE_TTL:
        raw = dict(hit[1])
    else:
        try:
            raw = await run_ctl(["sub-lookup", "--token", tok], actor="system", ip=ip)
        except HTTPException as exc:
            if exc.status_code == 404:
                SUB_MISS_FAILURES.setdefault(ip, []).append(now_wall)
            raise
        SUB_CACHE[tok] = (time.monotonic(), raw)
        raw = dict(raw)

    live_key = raw.pop("live_key", "")
    if raw.get("active") and live_key:
        snap = read_live_snap()
        kind_s = raw.get("kind")
        skey = "xray_live" if kind_s == "xray" else ("zivpn_live" if kind_s == "zivpn" else "ssh_live")
        lrow = snap.get(skey, {}).get(live_key)
        if isinstance(lrow, dict):
            raw["online"] = int(lrow.get("online", 0))
    else:
        raw["online"] = 0
    return raw


@app.get("/sub/{token}/status")
async def sub_status_json(token: str, request: Request):
    data = await fetch_sub_data(token, client_ip(request))
    return JSONResponse(data, headers=NO_CACHE_HEADERS)


@app.get("/sub/{token}")
async def sub_portal_or_feed(token: str, request: Request):
    accept = (request.headers.get("accept") or "").lower()
    ua = (request.headers.get("user-agent") or "").lower()
    force_raw = request.query_params.get("raw") == "1"
    is_proxy_app = any(
        k in ua
        for k in ("v2ray", "xray", "hiddify", "clash", "sing-box", "streisand", "shadowrocket", "nekobox", "v2box", "karing")
    )
    wants_html = ("text/html" in accept) and (not force_raw) and (not is_proxy_app)

    if wants_html:
        return FileResponse(STATIC_DIR / "sub.html", headers=NO_CACHE_HEADERS)

    data = await fetch_sub_data(token, client_ip(request))
    if data.get("kind") == "xray":
        if not data.get("active"):
            return Response(content="Account disabled or expired\n", status_code=403, media_type="text/plain; charset=utf-8", headers=NO_CACHE_HEADERS)
        uris = "\n".join(item["uri"] for item in data.get("links", []) if item.get("uri"))
        b64_body = base64.b64encode(uris.encode("utf-8")).decode("ascii")
        total_b = int(float(data.get("gb_limit") or 0) * 1073741824)
        used_b = int(data.get("used_bytes") or 0)
        exp_ts = int(data.get("expire_ts") or 0)
        hdrs = {
            **NO_CACHE_HEADERS,
            "Profile-Title": f"Alyan-{data.get('username', 'Client')}",
            "Subscription-Userinfo": f"upload=0; download={used_b}; total={total_b}; expire={exp_ts}",
        }
        return Response(content=b64_body, media_type="text/plain; charset=utf-8", headers=hdrs)

    return FileResponse(STATIC_DIR / "sub.html", headers=NO_CACHE_HEADERS)


def _check_sub_token_guard(token: str, ip: str) -> str:
    now_wall = time.time()
    recent_misses = [t for t in SUB_MISS_FAILURES.get(ip, []) if (now_wall - t) < 60.0]
    if recent_misses:
        SUB_MISS_FAILURES[ip] = recent_misses
    else:
        SUB_MISS_FAILURES.pop(ip, None)
    if len(recent_misses) >= 30:
        raise HTTPException(status_code=429, detail="Too many invalid requests — try again shortly")
    tok = (token or "").strip()
    if not SUB_TOKEN_RE.match(tok):
        SUB_MISS_FAILURES.setdefault(ip, []).append(now_wall)
        raise HTTPException(status_code=404, detail="Subscription link not found")
    return tok


@app.get("/sub/{token}/chat")
async def sub_chat_history(token: str, request: Request):
    ip = client_ip(request)
    tok = _check_sub_token_guard(token, ip)
    try:
        res = await run_ctl(["sub-chat-get", "--token", tok], actor="system", ip=ip)
    except HTTPException as exc:
        if exc.status_code == 404:
            SUB_MISS_FAILURES.setdefault(ip, []).append(time.time())
        raise
    return JSONResponse(res, headers=NO_CACHE_HEADERS)


@app.post("/sub/{token}/chat")
async def sub_chat_post(token: str, request: Request):
    ip = client_ip(request)
    tok = _check_sub_token_guard(token, ip)
    now_wall = time.time()
    recent = [t for t in SUB_CHAT_POSTS.get(ip, []) if (now_wall - t) < 60.0]
    if len(recent) >= 20:
        raise HTTPException(status_code=429, detail="Too many messages — wait a moment")
    SUB_CHAT_POSTS[ip] = recent + [now_wall]

    b = await request.json()
    if not isinstance(b, dict):
        raise HTTPException(status_code=400, detail="Invalid JSON payload")
    text = str(b.get("text") or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    res = await run_ctl(["sub-chat-send", "--token", tok, "--text", text[:1000]], actor="system", ip=ip)
    invalidate_read_cache()
    return JSONResponse(res, headers=NO_CACHE_HEADERS)


@app.post("/sub/{token}/chat/read")
async def sub_chat_mark_read(token: str, request: Request):
    ip = client_ip(request)
    tok = _check_sub_token_guard(token, ip)
    res = await run_ctl(["sub-chat-read", "--token", tok], actor="system", ip=ip)
    return JSONResponse(res, headers=NO_CACHE_HEADERS)


# ─── Admin Support Chat Inbox Routes ─────────────────────────────────────────
def _valid_thread_id(thread_id: str) -> str:
    tid = (thread_id or "").strip()
    if not THREAD_ID_RE.match(tid):
        raise HTTPException(status_code=400, detail="Invalid support thread ID")
    return tid


@app.get("/api/chat/threads")
async def api_chat_threads(request: Request, sess: dict = Depends(require_session)):
    return await cached_ctl_read(f"chat_th:{sess['username']}", ["chat-threads"], sess["username"], client_ip(request), ttl=1.5)


@app.get("/api/chat/thread/{thread_id}")
async def api_chat_thread_get(thread_id: str, request: Request, sess: dict = Depends(require_session)):
    tid = _valid_thread_id(thread_id)
    res = await run_ctl(["chat-thread", "--thread-id", tid], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


@app.post("/api/chat/thread/{thread_id}/reply")
async def api_chat_reply(thread_id: str, request: Request, sess: dict = Depends(require_session)):
    tid = _valid_thread_id(thread_id)
    b = await request.json()
    if not isinstance(b, dict):
        raise HTTPException(status_code=400, detail="Invalid JSON payload")
    text = str(b.get("text") or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Reply cannot be empty")
    res = await run_ctl(["chat-reply", "--thread-id", tid, "--text", text[:1000]], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


@app.delete("/api/chat/thread/{thread_id}")
async def api_chat_clear(thread_id: str, request: Request, sess: dict = Depends(require_session)):
    tid = _valid_thread_id(thread_id)
    res = await run_ctl(["chat-clear", "--thread-id", tid], actor=sess["username"], ip=client_ip(request))
    invalidate_read_cache()
    return res


# ─── Static UI Shell Routes ──────────────────────────────────────────────────
NO_CACHE_HEADERS = {"Cache-Control": "no-cache, no-store, must-revalidate"}


@app.get("/")
async def index_page():
    return FileResponse(STATIC_DIR / "index.html", headers=NO_CACHE_HEADERS)


@app.get("/favicon.ico")
async def favicon_svg():
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
        '<rect width="64" height="64" rx="16" fill="#0d0a10"/>'
        '<path fill="#ff5a00" d="M33 8c2 10-7 16-7 25 0 6 4 10 9 11-1-5 2-10 7-13 3 7 8 12 8 20'
        ' 0 10-8 17-18 17S14 60 14 49c0-11 8-19 19-41z"/>'
        '</svg>'
    )
    return Response(content=svg, media_type="image/svg+xml", headers=NO_CACHE_HEADERS)


@app.get("/app.css")
async def app_css():
    return FileResponse(STATIC_DIR / "app.css", media_type="text/css", headers=NO_CACHE_HEADERS)


@app.get("/app.js")
async def app_js():
    return FileResponse(STATIC_DIR / "app.js", media_type="application/javascript", headers=NO_CACHE_HEADERS)


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def run_server():
    import uvicorn
    uvicorn.run(
        app,
        host="127.0.0.1",
        port=7700,
        workers=1,
        proxy_headers=True,
        forwarded_allow_ips="127.0.0.1",
    )


if __name__ == "__main__":
    run_server()
