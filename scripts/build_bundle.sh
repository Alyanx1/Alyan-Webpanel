#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -n "${ALYAN_SRC_DIR:-}" ]]; then
  ROOT_DIR="$ALYAN_SRC_DIR"
elif [[ -f "${SCRIPT_ROOT}/core/banner_sync.py" ]]; then
  ROOT_DIR="$SCRIPT_ROOT"
else
  ROOT_DIR="$(pwd)"
fi
UNAME_ARCH="$(uname -m)"
case "$UNAME_ARCH" in
  x86_64|amd64) ARCH_TAG="amd64" ;;
  aarch64|arm64) ARCH_TAG="arm64" ;;
  *) echo "Unsupported build architecture: ${UNAME_ARCH}"; exit 1 ;;
esac

OUT_DIR="${1:-${ROOT_DIR}/dist}"
WORK_DIR="$(mktemp -d /tmp/alyan-build.XXXXXX)"
cleanup_work_dir() {
  chmod -R u+w "$WORK_DIR" 2>/dev/null || true
  rm -rf "$WORK_DIR"
}
trap cleanup_work_dir EXIT

mkdir -p "$OUT_DIR" "${WORK_DIR}/src" "${WORK_DIR}/pkg/runtime" "${WORK_DIR}/pkg/core" "${WORK_DIR}/pkg/bin" "${WORK_DIR}/pkg/panel/static" "${WORK_DIR}/pkg/bot" "${WORK_DIR}/pkg/cli" "${WORK_DIR}/pkg/services/systemd" "${WORK_DIR}/pkg/templates"

echo "[1/5] Preparing build Python venv + Nuitka..."
BUILD_VENV="${WORK_DIR}/bvenv"
python3 -m venv "$BUILD_VENV"
"${BUILD_VENV}/bin/pip" install --upgrade --quiet pip wheel
"${BUILD_VENV}/bin/pip" install --quiet nuitka ordered-set zstandard fastapi "uvicorn[standard]" bcrypt python-multipart httpx cryptography

echo "[2/5] Staging Python modules (no .py will ship in final bundle)..."
cp -f "${ROOT_DIR}/core/banner_sync.py" "${WORK_DIR}/src/banner_sync.py"
cp -f "${ROOT_DIR}/core/geo_db.py" "${WORK_DIR}/src/geo_db.py"
cp -f "${ROOT_DIR}/core/qos_sync.py" "${WORK_DIR}/src/qos_sync.py"
cp -f "${ROOT_DIR}/core/bw_guard.py" "${WORK_DIR}/src/bw_guard.py"
cp -f "${ROOT_DIR}/core/license_guard.py" "${WORK_DIR}/src/license_guard.py"
cp -f "${ROOT_DIR}/core/alyan-ctl" "${WORK_DIR}/src/alyan_ctl.py"
cp -f "${ROOT_DIR}/services/guard/alyan-guard.py" "${WORK_DIR}/src/alyan_guard.py"
cp -f "${ROOT_DIR}/services/wsd/alyan-wsd.py" "${WORK_DIR}/src/alyan_wsd.py"
cp -f "${ROOT_DIR}/bot/alyan-bot.py" "${WORK_DIR}/src/alyan_bot.py"
cp -f "${ROOT_DIR}/services/mtproto/mtprotoproxy_core.py" "${WORK_DIR}/src/alyan_mtproto.py"
cp -f "${ROOT_DIR}/panel/app.py" "${WORK_DIR}/src/alyan_panel.py"
cp -f "${ROOT_DIR}/core/alyan_entry.py" "${WORK_DIR}/src/alyan_entry.py"

echo "[3/5] Compiling unified native ELF runtime with Nuitka (${ARCH_TAG})..."
"${BUILD_VENV}/bin/python" -m nuitka \
  --standalone \
  --assume-yes-for-downloads \
  --python-flag=-O \
  --include-module=banner_sync \
  --include-module=geo_db \
  --include-module=qos_sync \
  --include-module=bw_guard \
  --include-module=license_guard \
  --include-module=alyan_ctl \
  --include-module=alyan_guard \
  --include-module=alyan_wsd \
  --include-module=alyan_bot \
  --include-module=alyan_mtproto \
  --include-module=alyan_panel \
  --include-package=uvicorn \
  --include-package=fastapi \
  --include-package=starlette \
  --include-package=pydantic \
  --include-package=httpx \
  --include-package=httpcore \
  --include-package=h11 \
  --include-package=anyio \
  --include-package=multipart \
  --include-package=cryptography \
  --output-dir="${WORK_DIR}/nuitka-out" \
  --output-filename="alyan-runtime.bin" \
  "${WORK_DIR}/src/alyan_entry.py"

DIST_RT="${WORK_DIR}/nuitka-out/alyan_entry.dist"
if [[ ! -x "${DIST_RT}/alyan-runtime.bin" ]]; then
  echo "Nuitka output missing!"
  exit 1
fi

cp -a "${DIST_RT}/." "${WORK_DIR}/pkg/runtime/"
find "${WORK_DIR}/pkg/runtime" -type f \( -name "*.bin" -o -name "*.so*" \) -exec strip --strip-unneeded {} + 2>/dev/null || true

for entry in alyan-ctl alyan-panel alyan-guard alyan-wsd alyan-bot alyan-mtproto; do
  cat > "${WORK_DIR}/wrap_${entry}.c" <<CEOF
#include <stdlib.h>
#include <unistd.h>
int main(int argc, char **argv) {
    (void)argc;
    setenv("ALYAN_ENTRYPOINT", "${entry}", 1);
    return execv("/opt/alyan/runtime/alyan-runtime.bin", argv);
}
CEOF
  gcc -O2 -s "${WORK_DIR}/wrap_${entry}.c" -o "${WORK_DIR}/pkg/runtime/${entry}"
  chmod 0755 "${WORK_DIR}/pkg/runtime/${entry}"
done

cp -f "${WORK_DIR}/pkg/runtime/alyan-ctl" "${WORK_DIR}/pkg/core/alyan-ctl"
chmod 0755 "${WORK_DIR}/pkg/core/alyan-ctl"

echo "[4/5] Obfuscating frontend JS/HTML/CSS..."
if [[ ! -d "${WORK_DIR}/node_tools/node_modules/javascript-obfuscator" ]]; then
  mkdir -p "${WORK_DIR}/node_tools"
  npm --prefix "${WORK_DIR}/node_tools" install --no-save --silent javascript-obfuscator
fi
NODE_PATH="${WORK_DIR}/node_tools/node_modules" node "${ROOT_DIR}/scripts/obfuscate_ui.cjs" "${ROOT_DIR}/panel/static" "${WORK_DIR}/pkg/panel/static"

echo "[5/5] Packaging templates, systemd units & installer (${ARCH_TAG})..."
cp -f "${ROOT_DIR}/templates/"*.tpl "${WORK_DIR}/pkg/templates/"
cp -f "${ROOT_DIR}/core/geoip.bin.gz" "${WORK_DIR}/pkg/core/geoip.bin.gz"
cp -f "${ROOT_DIR}/services/systemd/"*.service "${WORK_DIR}/pkg/services/systemd/"
cp -f "${ROOT_DIR}/cli/menu.sh" "${WORK_DIR}/pkg/cli/menu.sh"
cp -f "${ROOT_DIR}/install.sh" "${WORK_DIR}/pkg/install.sh"
chmod 0755 "${WORK_DIR}/pkg/cli/menu.sh" "${WORK_DIR}/pkg/install.sh"

ZIV_SRC="${ZIVPN_BIN_PATH:-${ROOT_DIR}/dist_zivpn/zivpn-linux-${ARCH_TAG}}"
if [[ ! -f "${ZIV_SRC}" ]]; then
  echo "[5b/5] Building patched ZiVPN engine (apernet/hysteria + Zivpnudp headers)..."
  GO_BIN="$(command -v go || true)"
  NEED_GO=1
  if [[ -n "$GO_BIN" ]]; then
    GO_VER="$("$GO_BIN" version | sed -n 's/.*go\([0-9]*\)\.\([0-9]*\).*/\1.\2/p' | head -n1)"
    if awk "BEGIN{exit !(${GO_VER:-0} >= 1.26)}"; then
      NEED_GO=0
    fi
  fi
  if [[ "$NEED_GO" -eq 1 ]]; then
    GO_URL="https://go.dev/dl/go1.26.0.linux-${ARCH_TAG}.tar.gz"
    echo "[5b/5] Downloading Go 1.26.0 (${ARCH_TAG})..."
    mkdir -p "${WORK_DIR}/go_sdk"
    curl -fsSL "$GO_URL" | tar -C "${WORK_DIR}/go_sdk" -xz
    export GOROOT="${WORK_DIR}/go_sdk/go"
    export PATH="${GOROOT}/bin:${PATH}"
  fi
  VERIFY_ARG=""
  if [[ "${ARCH_TAG}" == "amd64" ]] && command -v openssl >/dev/null 2>&1; then
    VERIFY_ARG="--verify"
  fi
  ZIV_SRC="${WORK_DIR}/zivpn-out/zivpn-linux-${ARCH_TAG}"
  GOPATH="${WORK_DIR}/gopath" GOCACHE="${WORK_DIR}/gocache" GOFLAGS="-modcacherw" \
    bash "${ROOT_DIR}/scripts/build_zivpn.sh" "${ARCH_TAG}" "${ZIV_SRC}" ${VERIFY_ARG}
fi
cp -f "${ZIV_SRC}" "${WORK_DIR}/pkg/bin/zivpn"
chmod 0755 "${WORK_DIR}/pkg/bin/zivpn"

# Safety verification: assert ZERO .py files inside package
if find "${WORK_DIR}/pkg" -name "*.py" | grep -q .; then
  echo "ERROR: .py source file leaked into binary bundle!"
  find "${WORK_DIR}/pkg" -name "*.py"
  exit 1
fi

BUNDLE_NAME="alyan-bundle-linux-${ARCH_TAG}.tar.gz"
tar -C "${WORK_DIR}/pkg" -czf "${OUT_DIR}/${BUNDLE_NAME}" .
(cd "$OUT_DIR" && sha256sum "${BUNDLE_NAME}" > "${BUNDLE_NAME}.sha256")
cp -f "${ROOT_DIR}/install.sh" "${OUT_DIR}/install.sh"
ls -lh "${OUT_DIR}/${BUNDLE_NAME}"
