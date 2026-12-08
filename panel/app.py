#!/usr/bin/env python3
"""
Alyan Webpanel — FastAPI Backend Command Deck (panel/app.py)
Runs as unprivileged user `alyan` on 127.0.0.1:7700 behind Nginx TLS.
Executes privileged OS/tunneling mutations exclusively via `sudo -n /usr/local/bin/alyan-ctl`.
"""
import asyncio
import base64
import hmac
import json
import os
import re
import secrets
import time
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent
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
READ_CACHE_TTL = 0.8
SUB_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
SUB_CACHE_TTL = 2.0
SUB_MISS_FAILURES: dict[str, list[float]] = {}
SUB_TOKEN_RE = re.compile(r"^[A-Za-z0-9]{8,40}$")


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
    data = await run_ctl(["admin-me", "--username", sess["username"]], actor=sess["username"], ip=client_ip(request))
    data["csrf"] = sess["csrf"]
    return data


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
        raise HTTPException(status_code=401, detail="Invalid username or password")

    LOGIN_FAILURES.pop(ip, None)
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
    data["csrf"] = csrf
    return data


@app.post("/api/auth/logout")
async def api_auth_logout(request: Request, response: Response):
    sid = verify_signed_sid(request.cookies.get(COOKIE_NAME))
    if sid and sid in SESSIONS:
        SESSIONS.pop(sid, None)
        save_sessions(SESSIONS)
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


async def cached_ctl_read(cache_key: str, subcmd: list[str], actor: str, ip: str) -> dict[str, Any]:
    now = time.monotonic()
    hit = READ_CACHE.get(cache_key)
    if hit and (now - hit[0]) < READ_CACHE_TTL:
        return hit[1]
    data = await run_ctl(subcmd, actor=actor, ip=ip)
    READ_CACHE[cache_key] = (time.monotonic(), data)
    return data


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


def overlay_live_items(data: dict[str, Any], snap_key: str, id_field: str, is_viewer: bool) -> dict[str, Any]:
    """Merge zero-lag live online/ips state from /run/alyan-live.json onto cached account rows."""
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
        else:
            live = live_map.get(r.get(id_field, ""), {})
            r["online"] = int(live.get("online", 0))
            r["ips"] = list(live.get("ips", []))
        items.append(r)
    return {**data, "items": items}


# ─── Core & Telemetry Routes ─────────────────────────────────────────────────
@app.get("/api/overview")
async def api_overview(request: Request, sess: dict = Depends(require_session)):
    return await cached_ctl_read(f"ov:{sess['username']}", ["overview"], sess["username"], client_ip(request))


@app.get("/api/telemetry")
async def api_telemetry(request: Request, sess: dict = Depends(require_session)):
    return await cached_ctl_read(f"ov:{sess['username']}", ["telemetry"], sess["username"], client_ip(request))


# ─── SSH Accounts Routes ─────────────────────────────────────────────────────
@app.get("/api/ssh")
async def api_ssh_list(request: Request, sess: dict = Depends(require_session)):
    data = await cached_ctl_read(f"ssh:{sess['username']}", ["ssh-list"], sess["username"], client_ip(request))
    return overlay_live_items(data, "ssh_live", "username", sess.get("role") == "viewer")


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
    data = await cached_ctl_read(f"xray:{sess['username']}", ["xray-list"], sess["username"], client_ip(request))
    return overlay_live_items(data, "xray_live", "uuid", sess.get("role") == "viewer")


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
            "--uuid", str(b.get("uuid") or ""),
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
        skey = "xray_live" if raw.get("kind") == "xray" else "ssh_live"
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


# ─── Static UI Shell Routes ──────────────────────────────────────────────────
NO_CACHE_HEADERS = {"Cache-Control": "no-cache, no-store, must-revalidate"}


@app.get("/")
async def index_page():
    return FileResponse(STATIC_DIR / "index.html", headers=NO_CACHE_HEADERS)


@app.get("/app.css")
async def app_css():
    return FileResponse(STATIC_DIR / "app.css", media_type="text/css", headers=NO_CACHE_HEADERS)


@app.get("/app.js")
async def app_js():
    return FileResponse(STATIC_DIR / "app.js", media_type="application/javascript", headers=NO_CACHE_HEADERS)


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
