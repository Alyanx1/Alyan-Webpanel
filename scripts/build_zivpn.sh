#!/usr/bin/env bash
# Build wire-compatible ZiVPN UDP engine (apernet/hysteria v2 with Zivpnudp-* protocol headers + TrafficStats API)
set -Eeuo pipefail

ARCH_TAG="${1:-amd64}"
OUT_BIN="${2:?Usage: build_zivpn.sh <amd64|arm64> <output_path> [--verify]}"
VERIFY_FLAG="${3:-}"
HYSTERIA_TAG="${HYSTERIA_TAG:-app/v2.14.1}"

case "$ARCH_TAG" in
  amd64|arm64) ;;
  *) echo "Unsupported arch: $ARCH_TAG" >&2; exit 1 ;;
esac

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/zivpn-build.XXXXXX")"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "[zivpn-build] Fetching apernet/hysteria (${HYSTERIA_TAG})..."
HYST_SRC="${WORK_DIR}/hysteria"
if command -v curl >/dev/null 2>&1; then
  mkdir -p "${HYST_SRC}"
  curl -fsSL "https://github.com/apernet/hysteria/archive/refs/tags/${HYSTERIA_TAG}.tar.gz" \
    | tar -C "${HYST_SRC}" --strip-components=1 -xz
else
  git clone --depth 1 --branch "${HYSTERIA_TAG}" https://github.com/apernet/hysteria.git "${HYST_SRC}"
fi

HTTP_GO="${WORK_DIR}/hysteria/core/internal/protocol/http.go"
python3 - "$HTTP_GO" <<'PY'
import pathlib, sys

p = pathlib.Path(sys.argv[1])
src = p.read_text(encoding="utf-8")
repls = [
    ('URLHost = "hysteria"', 'URLHost = "zivpnudp"'),
    ('RequestHeaderAuth        = "Hysteria-Auth"', 'RequestHeaderAuth        = "Zivpnudp-Auth"'),
    ('ResponseHeaderUDPEnabled = "Hysteria-UDP"', 'ResponseHeaderUDPEnabled = "Zivpnudp-UDP"'),
    ('CommonHeaderCCRX         = "Hysteria-CC-RX"', 'CommonHeaderCCRX         = "Zivpnudp-CC-RX"'),
    ('CommonHeaderPadding      = "Hysteria-Padding"', 'CommonHeaderPadding      = "Zivpnudp-Padding"'),
]
for old, new in repls:
    cnt = src.count(old)
    if cnt != 1:
        raise SystemExit(f"Expected 1 occurrence of {old!r}, got {cnt}")
    src = src.replace(old, new, 1)

if "Hysteria-" in src:
    raise SystemExit("Leftover Hysteria- header found in protocol/http.go")
p.write_text(src, encoding="utf-8")
print("[zivpn-build] Patched core/internal/protocol/http.go with Zivpnudp-* headers cleanly.")
PY

mkdir -p "$(dirname "$OUT_BIN")"
OUT_ABS="$(cd "$(dirname "$OUT_BIN")" && pwd)/$(basename "$OUT_BIN")"

echo "[zivpn-build] Building static linux/${ARCH_TAG} binary..."
(
  cd "${WORK_DIR}/hysteria/app"
  CGO_ENABLED=0 GOOS=linux GOARCH="${ARCH_TAG}" go build -trimpath -ldflags="-s -w" -o "${OUT_ABS}" .
)
chmod 0755 "$OUT_ABS"
ls -lh "$OUT_ABS"

if [[ "$VERIFY_FLAG" == "--verify" ]]; then
  echo "[zivpn-build] Running live E2E server/client/trafficStats verification..."
  python3 - "$OUT_ABS" "$WORK_DIR" <<'PY'
import http.server, json, os, socketserver, subprocess, tempfile, threading, time, urllib.request, pathlib, sys

zbin = sys.argv[1]
wdir = pathlib.Path(sys.argv[2])

# 1. Generate temp self-signed TLS cert
crt = wdir / "srv.crt"
key = wdir / "srv.key"
subprocess.run([
    "openssl", "req", "-x509", "-nodes", "-newkey", "rsa:2048",
    "-days", "1", "-subj", "/CN=zivpn.local",
    "-keyout", str(key), "-out", str(crt),
], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# 2. Mock HTTP auth server & dummy target HTTP server
PAYLOAD = b"A" * 65536
class TargetHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Length", str(len(PAYLOAD)))
        self.end_headers()
        self.wfile.write(PAYLOAD)
    def log_message(self, *a): pass

class AuthHandler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        ln = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(ln).decode() or "{}")
        pw = body.get("auth")
        if pw == "Group1x1":
            resp = json.dumps({"ok": True, "id": "ziv_ci_group"}).encode()
            self.send_response(200)
        else:
            resp = json.dumps({"ok": False}).encode()
            self.send_response(403)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(resp)))
        self.end_headers()
        self.wfile.write(resp)
    def log_message(self, *a): pass

target_srv = socketserver.TCPServer(("127.0.0.1", 0), TargetHandler)
target_port = target_srv.server_address[1]
threading.Thread(target=target_srv.serve_forever, daemon=True).start()

auth_srv = socketserver.TCPServer(("127.0.0.1", 0), AuthHandler)
auth_port = auth_srv.server_address[1]
threading.Thread(target=auth_srv.serve_forever, daemon=True).start()

srv_port = 25667
ts_port = 25668
s5_port = 25669
secret = "ci_test_secret_123"

srv_cfg = wdir / "srv.json"
srv_cfg.write_text(json.dumps({
    "listen": f"127.0.0.1:{srv_port}",
    "tls": {"cert": str(crt), "key": str(key), "sniGuard": "disable"},
    "obfs": {"type": "salamander", "salamander": {"password": "zivpn"}},
    "auth": {"type": "http", "http": {"url": f"http://127.0.0.1:{auth_port}/auth"}},
    "trafficStats": {"listen": f"127.0.0.1:{ts_port}", "secret": secret},
}))

cli_cfg = wdir / "cli.json"
cli_cfg.write_text(json.dumps({
    "server": f"127.0.0.1:{srv_port}",
    "auth": "Group1x1",
    "obfs": {"type": "salamander", "salamander": {"password": "zivpn"}},
    "tls": {"insecure": True, "sni": "a.alyan08.com"},
    "socks5": {"listen": f"127.0.0.1:{s5_port}"},
}))

srv_p = subprocess.Popen([zbin, "server", "-c", str(srv_cfg)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
time.sleep(0.8)
cli_p = subprocess.Popen([zbin, "client", "-c", str(cli_cfg)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
try:
    for _ in range(30):
        out = subprocess.run(
            ["curl", "-fsS", "--max-time", "3", "-x", f"socks5h://127.0.0.1:{s5_port}", f"http://127.0.0.1:{target_port}/"],
            capture_output=True,
        )
        if out.returncode == 0 and len(out.stdout) == len(PAYLOAD):
            break
        time.sleep(0.3)
    else:
        raise SystemExit(f"Tunnel fetch failed: rc={out.returncode} stderr={out.stderr!r}")

    online = json.loads(urllib.request.urlopen(urllib.request.Request(
        f"http://127.0.0.1:{ts_port}/online", headers={"Authorization": secret}
    ), timeout=3).read().decode())
    assert online.get("ziv_ci_group", 0) >= 1, f"Expected online >= 1, got {online}"

    traffic = json.loads(urllib.request.urlopen(urllib.request.Request(
        f"http://127.0.0.1:{ts_port}/traffic?clear=1", headers={"Authorization": secret}
    ), timeout=3).read().decode())
    entry = traffic.get("ziv_ci_group") or {}
    assert entry.get("tx", 0) > 0 and entry.get("rx", 0) >= len(PAYLOAD), f"Unexpected traffic: {traffic}"

    kick_req = urllib.request.Request(
        f"http://127.0.0.1:{ts_port}/kick",
        data=json.dumps(["ziv_ci_group"]).encode(),
        headers={"Authorization": secret, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(kick_req, timeout=3) as r:
        assert r.status == 200

    # Verify wrong password fails auth
    cli_bad = wdir / "cli_bad.json"
    cli_bad.write_text(json.dumps({
        "server": f"127.0.0.1:{srv_port}",
        "auth": "WrongPass",
        "obfs": {"type": "salamander", "salamander": {"password": "zivpn"}},
        "tls": {"insecure": True},
        "socks5": {"listen": f"127.0.0.1:{s5_port + 1}"},
    }))
    bad_p = subprocess.Popen([zbin, "client", "-c", str(cli_bad)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    time.sleep(1.2)
    bad_out = subprocess.run(
        ["curl", "-fsS", "--max-time", "2", "-x", f"socks5h://127.0.0.1:{s5_port + 1}", f"http://127.0.0.1:{target_port}/"],
        capture_output=True,
    )
    assert bad_out.returncode != 0, "Wrong password unexpectedly succeeded!"
    bad_p.terminate()
    bad_p.wait(timeout=3)
    print(f"[zivpn-build] VERIFIED E2E OK: online={online} traffic={traffic}")
finally:
    cli_p.terminate()
    srv_p.terminate()
    try: cli_p.wait(timeout=3)
    except Exception: cli_p.kill()
    try: srv_p.wait(timeout=3)
    except Exception: srv_p.kill()
PY
fi
