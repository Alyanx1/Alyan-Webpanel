import hashlib
import http.client
import ipaddress
import json
import os
import socket
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.parse

GATE_URL = "https://alyan-gate.alyan-panel-gate.workers.dev"
LICENSE_PUBKEY_HEX = "b32e532d43e4d3ba81e2a29c88ee51f4b51e379979ed77a8eb8a0d11f06da6a3"
LICENSE_FILE = "/etc/alyan/license.json"
PUBIP_CACHE_FILE = "/run/alyan-pubip"
MAX_OFFLINE_GRACE_SEC = 86400  # 24 hours if Worker is unreachable due to network outage


# ---------------------------------------------------------------------------
# Pure-Python RFC 8032 Ed25519 Signature Verification (zero external deps)
# ---------------------------------------------------------------------------
_Q = (1 << 255) - 19
_L = (1 << 252) + 27742317777372353535851937790883648493
_D = (-121665 * pow(121666, _Q - 2, _Q)) % _Q
_I = pow(2, (_Q - 1) // 4, _Q)


def _xrecover(y: int) -> int:
    xx = (y * y - 1) * pow(_D * y * y + 1, _Q - 2, _Q)
    x = pow(xx, (_Q + 3) // 8, _Q)
    if (x * x - xx) % _Q != 0:
        x = (x * _I) % _Q
    if x % 2 != 0:
        x = _Q - x
    return x


_BY = (4 * pow(5, _Q - 2, _Q)) % _Q
_BX = _xrecover(_BY)
_B = (_BX % _Q, _BY % _Q, 1, (_BX * _BY) % _Q)
_IDENT = (0, 1, 1, 0)


def _ed_add(p, q):
    x1, y1, z1, t1 = p
    x2, y2, z2, t2 = q
    a = ((y1 - x1) * (y2 - x2)) % _Q
    b = ((y1 + x1) * (y2 + x2)) % _Q
    c = (2 * t1 * t2 * _D) % _Q
    d = (2 * z1 * z2) % _Q
    e = b - a
    f = d - c
    g = d + c
    h = b + a
    return (
        (e * f) % _Q,
        (g * h) % _Q,
        (f * g) % _Q,
        (e * h) % _Q,
    )


def _ed_scalarmult(p, e: int):
    if e == 0:
        return _IDENT
    acc = _IDENT
    cur = p
    while e > 0:
        if e & 1:
            acc = _ed_add(acc, cur)
        cur = _ed_add(cur, cur)
        e >>= 1
    return acc


def _ed_point_equal(p, q) -> bool:
    x1, y1, z1, _ = p
    x2, y2, z2, _ = q
    if (x1 * z2 - x2 * z1) % _Q != 0:
        return False
    if (y1 * z2 - y2 * z1) % _Q != 0:
        return False
    return True


def _decode_point(b: bytes):
    if len(b) != 32:
        raise ValueError("invalid point length")
    y = int.from_bytes(b, "little") & ((1 << 255) - 1)
    if y >= _Q:
        raise ValueError("y >= q")
    x_sign = (b[31] >> 7) & 1
    yy = (y * y) % _Q
    u = (yy - 1) % _Q
    v = (_D * yy + 1) % _Q
    if v == 0:
        raise ValueError("invalid point")
    xx = (u * pow(v, _Q - 2, _Q)) % _Q
    x = pow(xx, (_Q + 3) // 8, _Q)
    if (x * x - xx) % _Q != 0:
        x = (x * _I) % _Q
    if (x * x - xx) % _Q != 0:
        raise ValueError("point not on curve")
    if (x & 1) != x_sign:
        if x == 0 and x_sign == 1:
            raise ValueError("invalid zero sign")
        x = _Q - x
    return (x, y, 1, (x * y) % _Q)


def ed25519_verify(pub_bytes: bytes, msg_bytes: bytes, sig_bytes: bytes) -> bool:
    try:
        if len(pub_bytes) != 32 or len(sig_bytes) != 64:
            return False
        a_pt = _decode_point(pub_bytes)
        r_enc = sig_bytes[:32]
        r_pt = _decode_point(r_enc)
        s = int.from_bytes(sig_bytes[32:], "little")
        if s >= _L:
            return False
        h = int.from_bytes(hashlib.sha512(r_enc + pub_bytes + msg_bytes).digest(), "little") % _L
        lhs = _ed_scalarmult(_B, s)
        rhs = _ed_add(r_pt, _ed_scalarmult(a_pt, h))
        return _ed_point_equal(lhs, rhs)
    except Exception:
        return False


# ---------------------------------------------------------------------------
# IPv4-forced HTTP client (prevents dual-stack IPv6 mismatch against KV rules)
# ---------------------------------------------------------------------------
class _IPv4HTTPSConnection(http.client.HTTPSConnection):
    def connect(self):
        infos = socket.getaddrinfo(self.host, self.port, socket.AF_INET, socket.SOCK_STREAM)
        last_err = None
        for af, socktype, proto, _, sa in infos:
            sock = None
            try:
                sock = socket.socket(af, socktype, proto)
                sock.settimeout(self.timeout)
                sock.connect(sa)
                self.sock = self._context.wrap_socket(sock, server_hostname=self.host)
                return
            except Exception as exc:
                last_err = exc
                if sock is not None:
                    try:
                        sock.close()
                    except Exception:
                        pass
        if last_err:
            raise last_err
        raise OSError(f"No IPv4 address resolved for {self.host}")


def _http_get_ipv4(url: str, timeout: int = 8) -> tuple[int, str]:
    parsed = urllib.parse.urlparse(url)
    host = parsed.hostname
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    path = parsed.path or "/"
    if parsed.query:
        path = f"{path}?{parsed.query}"
    ctx = ssl.create_default_context()
    conn = _IPv4HTTPSConnection(host, port=port, timeout=timeout, context=ctx)
    try:
        conn.request("GET", path, headers={"User-Agent": "AlyanGuard/1.0", "Accept": "application/json"})
        resp = conn.getresponse()
        body = resp.read().decode("utf-8", errors="replace")
        return resp.status, body
    finally:
        try:
            conn.close()
        except Exception:
            pass


def _is_valid_ipv4(ip_str: str) -> bool:
    try:
        obj = ipaddress.ip_address((ip_str or "").strip())
        return obj.version == 4
    except Exception:
        return False


def _is_public_ipv4(ip_str: str) -> bool:
    try:
        obj = ipaddress.ip_address((ip_str or "").strip())
        return obj.version == 4 and not (obj.is_private or obj.is_loopback or obj.is_link_local)
    except Exception:
        return False


def _atomic_write_0644(path: str, content: str) -> None:
    if os.geteuid() != 0:
        return
    parent = os.path.dirname(path)
    os.makedirs(parent, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".alyan-", dir=parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(content)
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, path)
    finally:
        if os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except Exception:
                pass


def get_local_ipv4(allow_network: bool = False) -> str:
    # 1. Fast route probe (no packet sent) - exact on non-NAT VPSes
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("1.1.1.1", 80))
        candidate = sock.getsockname()[0]
        sock.close()
        if _is_public_ipv4(candidate):
            return candidate
    except Exception:
        pass

    # 2. Root-owned cache file (used for 1:1 NAT clouds like AWS/OCI)
    try:
        st = os.stat(PUBIP_CACHE_FILE)
        if st.st_uid == 0 and (st.st_mode & 0o022) == 0:
            cached = open(PUBIP_CACHE_FILE, "r", encoding="utf-8").read().strip()
            if _is_valid_ipv4(cached):
                if not allow_network or (time.time() - st.st_mtime) < 3600:
                    return cached
    except Exception:
        pass

    # 3. Network whoami fallback if allowed
    if allow_network:
        try:
            code, body = _http_get_ipv4(f"{GATE_URL}/gate/whoami", timeout=6)
            if code == 200:
                ip = json.loads(body).get("ip", "").strip()
                if _is_valid_ipv4(ip):
                    _atomic_write_0644(PUBIP_CACHE_FILE, ip + "\n")
                    return ip
        except Exception:
            pass
    return ""


def _verify_signed_blob(blob: dict, local_ip: str = "", check_grace: bool = True, max_grace_sec: int = MAX_OFFLINE_GRACE_SEC):
    if not isinstance(blob, dict):
        return False, "invalid_blob", None
    payload_str = blob.get("payload")
    sig_hex = blob.get("sig")
    if not isinstance(payload_str, str) or not isinstance(sig_hex, str):
        return False, "missing_fields", None

    try:
        pub_bytes = bytes.fromhex(LICENSE_PUBKEY_HEX)
        sig_bytes = bytes.fromhex(sig_hex)
    except Exception:
        return False, "bad_hex", None

    if not ed25519_verify(pub_bytes, payload_str.encode("utf-8"), sig_bytes):
        return False, "bad_signature", None

    try:
        payload = json.loads(payload_str)
    except Exception:
        return False, "bad_payload_json", None

    if payload.get("v") != 1:
        return False, "unsupported_version", None

    lic_ip = (payload.get("ip") or "").strip()
    if not _is_valid_ipv4(lic_ip):
        return False, "bad_license_ip", None
    if local_ip and lic_ip != local_ip:
        return False, f"ip_mismatch:{local_ip}!={lic_ip}", payload

    now = int(time.time())
    exp = int(payload.get("exp") or 0)
    if exp > 0 and now >= exp:
        return False, "license_expired", payload

    if check_grace:
        refresh_at = int(payload.get("refresh_at") or (int(payload.get("iat") or 0) + 3600))
        if now > refresh_at + max_grace_sec:
            return False, "license_stale", payload

    return True, "ok", payload


def verify_local_license(max_grace_sec: int = MAX_OFFLINE_GRACE_SEC):
    local_ip = get_local_ipv4(allow_network=False)
    if not local_ip:
        return False, "no_local_ip", None
    try:
        st = os.stat(LICENSE_FILE)
        if st.st_uid != 0 or (st.st_mode & 0o022) != 0:
            return False, "unsafe_license_perms", None
        with open(LICENSE_FILE, "r", encoding="utf-8") as f:
            blob = json.load(f)
    except FileNotFoundError:
        return False, "missing_license", None
    except Exception:
        return False, "corrupt_license", None

    return _verify_signed_blob(blob, local_ip=local_ip, check_grace=True, max_grace_sec=max_grace_sec)


def needs_refresh() -> bool:
    ok, _, payload = verify_local_license(max_grace_sec=MAX_OFFLINE_GRACE_SEC)
    if not ok or not payload:
        return True
    now = int(time.time())
    refresh_at = int(payload.get("refresh_at") or 0)
    return now >= refresh_at


def refresh_from_gate(timeout: int = 8):
    local_ip = get_local_ipv4(allow_network=True)
    try:
        code, body = _http_get_ipv4(f"{GATE_URL}/gate/license", timeout=timeout)
    except Exception as exc:
        return None, f"network_error:{exc}"

    if code == 403:
        if os.geteuid() == 0 and os.path.exists(LICENSE_FILE):
            try:
                os.unlink(LICENSE_FILE)
            except Exception:
                pass
        return False, "ip_not_approved_or_revoked"

    if code != 200:
        return None, f"http_{code}"

    try:
        blob = json.loads(body)
    except Exception:
        return None, "bad_gate_json"

    if not local_ip:
        local_ip = (blob.get("ip") or "").strip()

    ok, reason, payload = _verify_signed_blob(blob, local_ip=local_ip, check_grace=False)
    if not ok:
        return False, f"gate_verify_failed:{reason}"

    if os.geteuid() == 0:
        _atomic_write_0644(LICENSE_FILE, json.dumps({"payload": blob["payload"], "sig": blob["sig"], "ip": local_ip}))
        _atomic_write_0644(PUBIP_CACHE_FILE, local_ip + "\n")
    return True, "refreshed"


def enforce_license(allow_network: bool = True, force_refresh: bool = False, silent: bool = False) -> bool:
    ok, reason, _ = verify_local_license(max_grace_sec=MAX_OFFLINE_GRACE_SEC)
    if ok and not force_refresh and (not allow_network or not needs_refresh()):
        return True

    if allow_network:
        ref_res, ref_reason = refresh_from_gate(timeout=8)
        if ref_res is True:
            return True
        if ref_res is False:
            if not silent:
                ip_show = get_local_ipv4(allow_network=False) or "unknown"
                sys.stderr.write(
                    f"[Alyan License] VPS IP ({ip_show}) is NOT approved or was revoked/expired ({ref_reason}).\n"
                    f"Contact admin with IP {ip_show} to approve.\n"
                )
            return False
        # ref_res is None (temporary network/Cloudflare outage) -> fall back to 24h local grace
        if ok:
            return True

    if ok:
        return True

    if not silent:
        ip_show = get_local_ipv4(allow_network=False) or "unknown"
        sys.stderr.write(
            f"[Alyan License] License verification failed ({reason}) for VPS IP {ip_show}.\n"
        )
    return False


def lock_stack_services() -> None:
    if os.geteuid() != 0:
        return
    for svc in ("alyan-panel", "alyan-wsd", "alyan-bot", "alyan-mtproto", "alyan-zivpn", "xray", "dropbear", "alyan-sshd", "haproxy", "nginx"):
        try:
            subprocess.run(
                ["systemctl", "stop", svc],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=8,
            )
        except Exception:
            pass
