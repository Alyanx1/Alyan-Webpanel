#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════════════════════
#  🔥 ALYAN WEBPANEL — Automated Flame Tunneling Stack & Web Dashboard Installer
#  Target OS : Ubuntu 22.04 LTS / 24.04 LTS & newer (x86_64 / arm64)
#  Stack     : HAProxy (80/443) + Nginx + Dropbear (109/143) + WS (/alyan) +
#              Xray (VLESS/VMess/Trojan) + Wire-Speed BBR + FastAPI Webpanel + Bot
#  Install   : bash <(curl -sSL https://raw.githubusercontent.com/Alyanx1/Alyan-Webpanel/main/install.sh | tr -d '\r')
#  Update    : bash <(curl -sSL https://raw.githubusercontent.com/Alyanx1/Alyan-Webpanel/main/install.sh | tr -d '\r') --update
# ═════════════════════════════════════════════════════════════════════════════
set -Eeuo pipefail

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
ALYAN_VERSION="1.0.0"
DIST_REPO="${ALYAN_DIST_REPO:-Alyanx1/Alyan-Flame-Web-Panel}"
GATE_URL="${ALYAN_GATE_URL:-https://alyan-gate.alyan-panel-gate.workers.dev}"
DIST_URL="${ALYAN_DIST_URL:-${GATE_URL}/gate/bundle}"
DIST_RAW_URL="${ALYAN_DIST_RAW:-https://raw.githubusercontent.com/${DIST_REPO}/main}"
INSTALL_DIR="/opt/alyan"
ETC_DIR="/etc/alyan"
VAR_DIR="/var/lib/alyan"
LOG_DIR="/var/log/alyan"
LOG_FILE="${LOG_DIR}/install.log"

# ─── Flame ANSI Truecolor Palette ────────────────────────────────────────────
C_RST='\033[0m'
C_BOLD='\033[1m'
C_DIM='\033[2m'
C_RED='\033[38;2;255;36;36m'
C_ORG='\033[38;2;255;106;0m'
C_AMB='\033[38;2;255;180;0m'
C_GLD='\033[38;2;255;218;110m'
C_WHT='\033[38;2;245;242;238m'
C_GRY='\033[38;2;130;125;140m'
C_OK='\033[38;2;255;190;30m'
C_ERR='\033[38;2;255;70;70m'

mkdir -p "$LOG_DIR" "$ETC_DIR/ssl" "$VAR_DIR"
: > "$LOG_FILE"

# ─── Visual Helpers ──────────────────────────────────────────────────────────
flame_banner() {
  clear || true
  echo ""
  echo -e "\033[1;38;2;255;30;30m   █████╗  ██╗   ██╗   ██╗  █████╗  ███╗   ██╗${C_RST}"
  echo -e "\033[1;38;2;255;64;16m  ██╔══██╗ ██║   ╚██╗ ██╔╝ ██╔══██╗ ████╗  ██║${C_RST}"
  echo -e "\033[1;38;2;255;106;0m  ███████║ ██║    ╚████╔╝  ███████║ ██╔██╗ ██║${C_RST}"
  echo -e "\033[1;38;2;255;150;0m  ██╔══██║ ██║     ╚██╔╝   ██╔══██║ ██║╚██╗██║${C_RST}"
  echo -e "\033[1;38;2;255;192;24m  ██║  ██║ ███████╗ ██║    ██║  ██║ ██║ ╚████║${C_RST}"
  echo -e "\033[1;38;2;255;224;110m  ╚═╝  ╚═╝ ╚══════╝ ╚═╝    ╚═╝  ╚═╝ ╚═╝  ╚═══╝${C_RST}"
  echo ""
  echo -e "${C_GLD}  🔥  A L Y A N   W E B P A N E L  ${C_GRY}v${ALYAN_VERSION} · INFERNO COMMAND DECK${C_RST}"
  echo -e "${C_GRY}  ─────────────────────────────────────────────────────────────────${C_RST}"
  echo -e "${C_WHT}  SSH · Dropbear · WS (/alyan) · SSL · HAProxy · Xray · Wire-Speed BBR${C_RST}"
  echo -e "${C_GRY}  ─────────────────────────────────────────────────────────────────${C_RST}\n"
}

section_hdr() {
  local step="$1" title="$2"
  echo -e "\n${C_RED}┏━━${C_ORG}━[${C_AMB}${C_BOLD} STEP ${step} ${C_RST}${C_ORG}]━━${C_WHT}${C_BOLD} ${title}${C_RST}"
}

run_task() {
  local pct="$1" label="$2"
  shift 2
  local frames=('🔥' '⚡' '🌋' '✨')
  local width=26
  local filled=$(( pct * width / 100 ))
  local empty=$(( width - filled ))
  local bar_f bar_e
  bar_f=$(printf '%*s' "$filled" '' | tr ' ' '█')
  bar_e=$(printf '%*s' "$empty" '' | tr ' ' '░')

  ("$@") >>"$LOG_FILE" 2>&1 &
  local pid=$!
  local i=0
  while kill -0 "$pid" 2>/dev/null; do
    printf "\r${C_ORG}┃ ${frames[$((i % 4))]} ${C_RED}%s${C_GRY}%s ${C_AMB}%3d%% ${C_WHT}%-44s${C_RST}" \
      "$bar_f" "$bar_e" "$pct" "$label"
    i=$((i + 1))
    sleep 0.14
  done
  if wait "$pid"; then
    printf "\r${C_ORG}┃ ${C_OK}✔ ${C_RED}%s${C_GRY}%s ${C_AMB}%3d%% ${C_WHT}%-46s${C_RST}\n" \
      "$bar_f" "$bar_e" "$pct" "$label"
  else
    printf "\r${C_ORG}┃ ${C_ERR}✖ ${C_RED}%s${C_GRY}%s ${C_ERR}ERR  ${C_WHT}%-46s${C_RST}\n" \
      "$bar_f" "$bar_e" "$label"
    echo -e "${C_ERR}Task failed! Last 20 lines of ${LOG_FILE}:${C_RST}"
    tail -n 20 "$LOG_FILE" || true
    exit 1
  fi
}

# ─── Pre-Flight Root & OS Check ──────────────────────────────────────────────
preflight_check() {
  if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    echo -e "${C_ERR}✖ Please run as root (sudo -i or sudo bash install.sh).${C_RST}"
    exit 1
  fi
  if [[ ! -f /etc/os-release ]]; then
    echo -e "${C_ERR}✖ Unsupported Linux distribution.${C_RST}"
    exit 1
  fi
  # shellcheck disable=SC1091
  source /etc/os-release
  if [[ "${ID:-}" != "ubuntu" && "${ID_LIKE:-}" != *"ubuntu"* && "${ID:-}" != "debian" ]]; then
    echo -e "${C_ERR}✖ Alyan Webpanel requires Ubuntu 22.04 / 24.04+ (detected: ${PRETTY_NAME:-unknown}).${C_RST}"
    exit 1
  fi
  ARCH=$(uname -m)
  case "$ARCH" in
    x86_64|amd64)  XRAY_ARCH="64"; ALYAN_ARCH="amd64" ;;
    aarch64|arm64) XRAY_ARCH="arm64-v8a"; ALYAN_ARCH="arm64" ;;
    *) echo -e "${C_ERR}✖ Unsupported CPU architecture: ${ARCH}${C_RST}"; exit 1 ;;
  esac
}

verify_vps_license() {
  mkdir -p "$ETC_DIR"
  local tmp_lic="/tmp/alyan-lic.json"
  rm -f "$tmp_lic"
  local http_code
  http_code=$(curl -4 -sS --max-time 15 -o "$tmp_lic" -w "%{http_code}" "${GATE_URL}/gate/license" || echo "000")
  if [[ "$http_code" == "200" ]] && grep -q '"sig"' "$tmp_lic" && grep -q '"payload"' "$tmp_lic"; then
    local lic_ip
    lic_ip=$(sed -n 's/.*"ip":"\([^"]*\)".*/\1/p' "$tmp_lic" | head -n1 || true)
    install -m 0644 "$tmp_lic" "${ETC_DIR}/license.json"
    if [[ -n "$lic_ip" ]]; then
      printf '%s\n' "$lic_ip" > /run/alyan-pubip
      chmod 0644 /run/alyan-pubip
    fi
    rm -f "$tmp_lic"
    echo -e "  ${C_OK}✔ License Verified:${C_RST} ${C_WHT}${lic_ip:-approved}${C_RST}"
    return 0
  fi

  local vps_ip="${PUB_IP:-}"
  if [[ -z "$vps_ip" ]]; then
    vps_ip=$(curl -4 -fsSL --max-time 6 "${GATE_URL}/gate/whoami" 2>/dev/null | sed -n 's/.*"ip":"\([^"]*\)".*/\1/p' | head -n1 || true)
  fi
  vps_ip="${vps_ip:-unknown}"
  rm -f "$tmp_lic"
  echo ""
  echo -e "${C_RED}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RST}"
  echo -e "  ${C_ERR}✖ LICENSE BLOCKED (HTTP ${http_code})${C_RST}"
  echo -e "  ${C_WHT}Your VPS IP (${C_AMB}${vps_ip}${C_WHT}) is NOT approved to install or run Alyan Webpanel.${C_RST}"
  echo -e "  ${C_GRY}Send this VPS IP (${C_AMB}${vps_ip}${C_GRY}) to the admin for approval, then re-run.${C_RST}"
  echo -e "${C_RED}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RST}"
  echo ""
  exit 1
}

# ─── Helper: Deploy Protected Compiled Bundle (Zero .py Source on Target) ───
FORCE_REMOTE_UPDATE="${FORCE_REMOTE_UPDATE:-0}"
deploy_project_files() {
  mkdir -p "$INSTALL_DIR"/{runtime,core,cli,bot,panel/static,services/systemd,templates}

  local stage="/tmp/alyan-pkg-stage"
  local pkg_tgz="/tmp/alyan-bundle-linux-${ALYAN_ARCH}.tar.gz"
  local pkg_sha="/tmp/alyan-bundle-linux-${ALYAN_ARCH}.tar.gz.sha256"
  rm -rf "$stage" "$pkg_tgz" "$pkg_sha"
  mkdir -p "$stage"

  local script_dir=""
  if [[ "$FORCE_REMOTE_UPDATE" != "1" && -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
    script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  fi

  if [[ -n "$script_dir" && -d "${script_dir}/runtime" && -x "${script_dir}/runtime/alyan-runtime.bin" ]]; then
    cp -a "${script_dir}/." "$stage/"
  elif [[ -n "$script_dir" && -f "${script_dir}/alyan-bundle-linux-${ALYAN_ARCH}.tar.gz" ]]; then
    tar -xzf "${script_dir}/alyan-bundle-linux-${ALYAN_ARCH}.tar.gz" -C "$stage"
  else
    curl -4fsSL "${DIST_URL}/alyan-bundle-linux-${ALYAN_ARCH}.tar.gz" -o "$pkg_tgz"
    if curl -4fsSL "${DIST_URL}/alyan-bundle-linux-${ALYAN_ARCH}.tar.gz.sha256" -o "$pkg_sha" 2>/dev/null; then
      local exp_sum act_sum
      exp_sum="$(awk '{print $1}' "$pkg_sha")"
      act_sum="$(sha256sum "$pkg_tgz" | awk '{print $1}')"
      if [[ -n "$exp_sum" && "$exp_sum" != "$act_sum" ]]; then
        echo "Checksum verification failed for ${pkg_tgz}"
        exit 1
      fi
    fi
    tar -xzf "$pkg_tgz" -C "$stage"
  fi

  # Replace runtime & static assets atomically; wipe legacy plaintext .py files & old venv
  rm -rf "${INSTALL_DIR}/runtime.new"
  cp -a "${stage}/runtime" "${INSTALL_DIR}/runtime.new"
  rm -rf "${INSTALL_DIR}/runtime"
  mv "${INSTALL_DIR}/runtime.new" "${INSTALL_DIR}/runtime"
  chown -R root:root "${INSTALL_DIR}/runtime"
  chmod -R a+rX "${INSTALL_DIR}/runtime"
  chmod 0755 "${INSTALL_DIR}/runtime/alyan-runtime.bin"

  cp -f "${stage}/core/alyan-ctl" "${INSTALL_DIR}/core/alyan-ctl"
  chmod 0755 "${INSTALL_DIR}/core/alyan-ctl"
  if [[ -f "${stage}/core/geoip.bin.gz" ]]; then
    cp -f "${stage}/core/geoip.bin.gz" "${INSTALL_DIR}/core/geoip.bin.gz"
    chmod 0644 "${INSTALL_DIR}/core/geoip.bin.gz"
  fi
  cp -f "${stage}/templates/"*.tpl "${INSTALL_DIR}/templates/"
  cp -f "${stage}/cli/menu.sh" "${INSTALL_DIR}/cli/menu.sh"
  cp -f "${stage}/install.sh" "${INSTALL_DIR}/install.sh" 2>/dev/null || true
  sed -i 's/\r$//' "${INSTALL_DIR}/cli/menu.sh" "${INSTALL_DIR}/install.sh" 2>/dev/null || true
  chmod 0755 "${INSTALL_DIR}/cli/menu.sh" "${INSTALL_DIR}/install.sh"

  cp -f "${stage}/panel/static/"* "${INSTALL_DIR}/panel/static/"
  if [[ -x "${stage}/bin/zivpn" || -f "${stage}/bin/zivpn" ]]; then
    mkdir -p /usr/local/bin
    cp -f "${stage}/bin/zivpn" "/usr/local/bin/zivpn.new"
    chmod 0755 "/usr/local/bin/zivpn.new"
    mv -f "/usr/local/bin/zivpn.new" "/usr/local/bin/zivpn"
  fi
  for unit in alyan-wsd alyan-guard alyan-panel alyan-bot alyan-mtproto alyan-zivpn; do
    cp -f "${stage}/services/systemd/${unit}.service" "/etc/systemd/system/${unit}.service"
  done

  # Purge any legacy plaintext Python files / old venv so no readable source remains
  rm -rf "${INSTALL_DIR}/venv" \
         "${INSTALL_DIR}/services/qos" \
         "${INSTALL_DIR}/core/"*.py \
         "${INSTALL_DIR}/panel/"*.py \
         "${INSTALL_DIR}/bot/"*.py \
         "${INSTALL_DIR}/services/guard/"*.py \
         "${INSTALL_DIR}/services/wsd/"*.py \
         "${INSTALL_DIR}/services/mtproto/"*.py
  find "${INSTALL_DIR}" -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
  rm -rf "$stage" "$pkg_tgz" "$pkg_sha"

  ln -sf "${INSTALL_DIR}/core/alyan-ctl" /usr/local/bin/alyan-ctl
  ln -sf "${INSTALL_DIR}/cli/menu.sh" /usr/local/bin/menu
  cat >/usr/local/bin/alyan-update <<UPDSCRIPT
#!/usr/bin/env bash
exec bash <(curl -fsSL "${DIST_RAW_URL}/install.sh?ts=\$(date +%s)" | tr -d '\r') --update
UPDSCRIPT
  chmod +x /usr/local/bin/alyan-update
}

ensure_panel_service_user() {
  id -u _alyanpanel &>/dev/null || useradd -r -s /usr/sbin/nologin -d /opt/alyan _alyanpanel
  id -u _alyanmtp &>/dev/null || useradd -r -s /usr/sbin/nologin -d /nonexistent _alyanmtp
  # Clean up legacy system user 'alyan' or unmanaged ghost user 'Alyan'/'alyan' not tracked in SQLite
  for ghost in alyan Alyan; do
    if id -u "$ghost" &>/dev/null; then
      local in_db="0"
      if [[ -f "${VAR_DIR}/alyan.db" ]]; then
        in_db=$(sqlite3 "${VAR_DIR}/alyan.db" "SELECT COUNT(*) FROM ssh_users WHERE LOWER(username)=LOWER('${ghost}');" 2>/dev/null || echo "0")
      fi
      if [[ "$in_db" == "0" ]]; then
        pkill -KILL -u "$ghost" 2>/dev/null || true
        userdel -f "$ghost" 2>/dev/null || true
      fi
    fi
  done
  chown -R _alyanpanel:_alyanpanel "${INSTALL_DIR}/panel" "${INSTALL_DIR}/bot"
  cat >/etc/sudoers.d/alyan-panel <<'SUDO'
_alyanpanel ALL=(root) NOPASSWD: /usr/local/bin/alyan-ctl, /usr/local/bin/alyan-ctl *
SUDO
  chmod 0440 /etc/sudoers.d/alyan-panel
  install_license_dropins
}

install_license_dropins() {
  for svc in xray dropbear alyan-sshd alyan-zivpn haproxy nginx; do
    mkdir -p "/etc/systemd/system/${svc}.service.d"
    cat >"/etc/systemd/system/${svc}.service.d/99-alyan-license.conf" <<'DROPIN'
[Service]
ExecStartPre=/usr/local/bin/alyan-ctl license-check
RestartPreventExitStatus=2
DROPIN
  done
}

install_zivpn_core() {
  local zbin="/usr/local/bin/zivpn"
  local zdir="/etc/zivpn"
  mkdir -p /usr/local/bin "$zdir"
  if [[ ! -x "$zbin" ]]; then
    local zasset="udp-zivpn-linux-${ALYAN_ARCH}"
    local zurl=""
    for zurl in \
      "https://github.com/zahidbd2/udp-zivpn/releases/latest/download/${zasset}" \
      "https://github.com/zahidbd2/udp-zivpn/releases/download/udp-zivpn_1.4.9/${zasset}" \
      "https://github.com/zahidbd2/udp-zivpn/releases/latest/download/${zasset#udp-}"; do
      if curl -fsSL --retry 2 --connect-timeout 10 -o "${zbin}.tmp" "$zurl" 2>/dev/null && [[ -s "${zbin}.tmp" ]]; then
        mv "${zbin}.tmp" "$zbin"
        chmod +x "$zbin"
        break
      fi
      rm -f "${zbin}.tmp"
    done
  fi
  if [[ ! -s "${zdir}/server.crt" || ! -s "${zdir}/server.key" ]]; then
    openssl req -x509 -newkey rsa:2048 -sha256 -days 3650 -nodes \
      -keyout "${zdir}/server.key" -out "${zdir}/server.crt" \
      -subj "/CN=${CUSTOM_DOMAIN:-zivpn.local}" >/dev/null 2>&1 || true
    chmod 600 "${zdir}/server.key" 2>/dev/null || true
  fi
  cat >/etc/sysctl.d/99-alyan-zivpn.conf <<'ZSYS'
# Alyan ZiVPN UDP Kernel Buffer & Conntrack Tuning (low-bufferbloat defaults preserved)
net.core.rmem_max = 33554432
net.core.wmem_max = 33554432
net.ipv4.udp_mem = 65536 131072 262144
net.ipv4.udp_rmem_min = 16384
net.ipv4.udp_wmem_min = 16384
net.ipv4.ip_forward = 1
net.netfilter.nf_conntrack_udp_timeout = 60
net.netfilter.nf_conntrack_udp_timeout_stream = 300
net.netfilter.nf_conntrack_max = 262144
ZSYS
  sysctl -p /etc/sysctl.d/99-alyan-zivpn.conf >/dev/null 2>&1 || true
}

# ─── Fast Live Hot-Update Mode (`install.sh --update`) ───────────────────────
if [[ "${1:-}" == "--update" ]]; then
  FORCE_REMOTE_UPDATE="1"
  preflight_check
  flame_banner
  verify_vps_license
  section_hdr "UPDATE" "Applying Live Alyan Webpanel Wire-Speed Hot-Update"
  systemctl stop alyan-panel alyan-bot alyan-qos 2>/dev/null || true
  systemctl disable alyan-qos 2>/dev/null || true
  rm -f /etc/systemd/system/alyan-qos.service /etc/alyan/qos.json /etc/sysctl.d/99-alyan-bbr.conf
  run_task 45 "Syncing latest Engine, Guard, WSD & UI from GitHub" deploy_project_files
  run_task 65 "Verifying service account & permissions" ensure_panel_service_user
  patch_dropbear_branding() {
    if [[ -f /usr/sbin/dropbear ]]; then
      python3 -c "
import re, shutil, os
p = '/usr/sbin/dropbear'
try:
    with open(p, 'rb') as f:
        data = f.read()
    new_b = b'SSH-2.0-Alyan_Server'
    def repl(m):
        old_b = m.group(0)
        return new_b + b'\x00' * (len(old_b) - len(new_b)) if len(new_b) <= len(old_b) else old_b
    patched, count = re.subn(rb'SSH-2\.0-(?:dropbear_[^\r\n\x00]+|ALYAN_Server)', repl, data)
    if count > 0:
        with open('/tmp/dropbear.tmp', 'wb') as f_out:
            f_out.write(patched)
        shutil.move('/tmp/dropbear.tmp', p)
        os.chmod(p, 0o755)
except Exception:
    pass
" 2>/dev/null || true
    fi
  }
  run_task 80 "Ensuring Dropbear SSH-2.0-ALYAN_Server branding" patch_dropbear_branding
  rebuild_and_restart() {
    : > /var/log/xray/access.log 2>/dev/null || true
    : > /var/log/nginx/alyan-xray.log 2>/dev/null || true
    rm -f /run/alyan-live.json /run/alyan-live.tmp /run/alyan-ssl-cache.json
    install_license_dropins
    systemctl daemon-reload
    /usr/local/bin/alyan-ctl --actor cli settings --json '{"maint":"fix_ws_ssl_stack"}' >/dev/null
    for svc in dropbear alyan-wsd xray nginx haproxy alyan-guard alyan-panel; do
      systemctl restart "$svc"
    done
    if [[ -f /etc/systemd/system/alyan-sshd.service ]]; then
      systemctl restart alyan-sshd || true
    fi
    if systemctl is-enabled --quiet alyan-bot 2>/dev/null; then
      systemctl restart alyan-bot || true
    fi
    if systemctl is-enabled --quiet alyan-mtproto 2>/dev/null; then
      systemctl restart alyan-mtproto || true
    fi
    if systemctl is-enabled --quiet alyan-zivpn 2>/dev/null; then
      systemctl restart alyan-zivpn || true
    fi
  }
  run_task 72 "Ensuring ZiVPN UDP binary & kernel buffers" install_zivpn_core
  run_task 100 "Applying Kernel BBR+FQ & restarting tunneling stack" rebuild_and_restart
  echo -e "\n  ${C_OK}✔ Live Wire-Speed Update Complete! Refresh your Webpanel tab (Ctrl+F5).${C_RST}"
  echo -e "  ${C_GRY}Tip: Next time you can also just run ${C_GLD}alyan-update${C_GRY} or ${C_GLD}menu${C_GRY} → Option 1.${C_RST}\n"
  exit 0
fi

# ═════════════════════════════════════════════════════════════════════════════
#  MAIN INSTALLATION FLOW
# ═════════════════════════════════════════════════════════════════════════════
preflight_check
flame_banner

PUB_IP=$(curl -4fsSL --max-time 6 https://api.ipify.org || curl -4fsSL --max-time 6 https://ifconfig.me || hostname -I | awk '{print $1}')
DEF_IFACE=$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="dev") print $(i+1); exit}')
DEF_IFACE="${DEF_IFACE:-eth0}"

echo -e "  ${C_GRY}Node IP   :${C_RST} ${C_WHT}${C_BOLD}${PUB_IP}${C_RST}   ${C_GRY}OS :${C_RST} ${C_WHT}${PRETTY_NAME}${C_RST}   ${C_GRY}NIC :${C_RST} ${C_AMB}${DEF_IFACE}${C_RST}"
verify_vps_license

# ─── STEP 1: Basic System Packages & Dependencies ────────────────────────────
section_hdr "1/5" "Igniting Base System & Core Dependencies"

run_task 8  "Refreshing APT package repositories" apt-get update -y
run_task 20 "Installing networking, TLS & build utilities" \
  apt-get install -y --no-install-recommends \
  git curl wget jq socat cron ca-certificates gnupg lsb-release unzip tar \
  openssl sqlite3 lsof iproute2 procps bc vnstat dnsutils
run_task 32 "Verifying Python helper runtime" \
  apt-get install -y --no-install-recommends python3

# ─── STEP 2: INTERACTIVE PAUSE (Domain & Custom Web Panel Port) ──────────────
section_hdr "2/5" "Interactive Configuration — Domain & Web Panel Port"
echo -e "${C_ORG}┃${C_RST} ${C_GRY}Point your domain's DNS A-record to ${C_AMB}${PUB_IP}${C_GRY} (DNS-only / grey cloud recommended).${C_RST}"

CUSTOM_DOMAIN="${ALYAN_DOMAIN:-}"
while [[ -z "$CUSTOM_DOMAIN" ]]; do
  printf "${C_ORG}┃ ${C_AMB}🔥 Enter your Custom Domain: ${C_WHT}"
  read -r CUSTOM_DOMAIN </dev/tty
  printf "${C_RST}"
  CUSTOM_DOMAIN=$(echo "$CUSTOM_DOMAIN" | tr '[:upper:]' '[:lower:]' | xargs)
  if [[ ! "$CUSTOM_DOMAIN" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$ ]]; then
    echo -e "${C_ORG}┃ ${C_ERR}✖ Invalid domain format. Example: panel.yourdomain.com${C_RST}"
    CUSTOM_DOMAIN=""
    continue
  fi
  RESOLVED_IP=$(dig +short A "$CUSTOM_DOMAIN" @1.1.1.1 | head -n1 || true)
  if [[ -n "$RESOLVED_IP" && "$RESOLVED_IP" != "$PUB_IP" ]]; then
    echo -e "${C_ORG}┃ ${C_AMB}⚠ DNS resolves to ${RESOLVED_IP} (VPS IP is ${PUB_IP}). Self-signed fallback will protect startup if Let's Encrypt waits.${C_RST}"
  elif [[ "$RESOLVED_IP" == "$PUB_IP" ]]; then
    echo -e "${C_ORG}┃ ${C_OK}✔ DNS verified: ${CUSTOM_DOMAIN} → ${PUB_IP}${C_RST}"
  fi
done

PANEL_PORT="${ALYAN_PORT:-}"
RESERVED_PORTS=" 22 53 80 109 143 443 2095 4443 7700 8880 8881 10001 10002 10003 10011 10012 10013 10021 10022 10023 10031 10085 "
while [[ -z "$PANEL_PORT" ]]; do
  printf "${C_ORG}┃ ${C_AMB}🔥 Enter Custom Port for Web Panel [default: 8443]: ${C_WHT}"
  read -r PANEL_PORT </dev/tty
  printf "${C_RST}"
  PANEL_PORT="${PANEL_PORT:-8443}"
  if [[ ! "$PANEL_PORT" =~ ^[0-9]+$ ]] || (( PANEL_PORT < 1024 || PANEL_PORT > 65535 )); then
    echo -e "${C_ORG}┃ ${C_ERR}✖ Port must be a number between 1024 and 65535.${C_RST}"
    PANEL_PORT=""
    continue
  fi
  if [[ "$RESERVED_PORTS" == *" ${PANEL_PORT} "* ]]; then
    echo -e "${C_ORG}┃ ${C_ERR}✖ Port ${PANEL_PORT} is reserved by internal tunneling components. Pick another (e.g. 8443, 9090, 2053).${C_RST}"
    PANEL_PORT=""
    continue
  fi
done
echo -e "${C_ORG}┗━━${C_OK}✔ Locked:${C_RST} Domain=${C_GLD}${CUSTOM_DOMAIN}${C_RST} · Webpanel Port=${C_GLD}${PANEL_PORT}${C_RST}"

# ─── STEP 3: Core Tunneling Stack, SSL, Engine & Web Panel ───────────────────
section_hdr "3/5" "Forging Tunneling Stack (Nginx · HAProxy · Dropbear · Xray · SSL · Webpanel)"

install_daemons_pkg() {
  apt-get install -y --no-install-recommends dropbear nginx haproxy
  systemctl stop nginx haproxy dropbear 2>/dev/null || true
  # Apply ALYAN_Server Dropbear banner patch
  if [[ -f /usr/sbin/dropbear ]]; then
    python3 -c "
import re, shutil, os
p = '/usr/sbin/dropbear'
try:
    with open(p, 'rb') as f:
        data = f.read()
    new_b = b'SSH-2.0-Alyan_Server'
    def repl(m):
        old_b = m.group(0)
        return new_b + b'\x00' * (len(old_b) - len(new_b)) if len(new_b) <= len(old_b) else old_b
    patched, count = re.subn(rb'SSH-2\.0-(?:dropbear_[^\r\n\x00]+|ALYAN_Server)', repl, data)
    if count > 0:
        with open('/tmp/dropbear.tmp', 'wb') as f_out:
            f_out.write(patched)
        shutil.move('/tmp/dropbear.tmp', p)
        os.chmod(p, 0o755)
except Exception:
    pass
" 2>/dev/null || true
  fi
}
run_task 44 "Installing Dropbear SSH, Nginx & HAProxy packages" install_daemons_pkg
run_task 54 "Deploying Alyan Engine, Templates & Inferno UI" deploy_project_files

install_xray_core() {
  mkdir -p /usr/local/bin /usr/local/share/xray /usr/local/etc/xray /var/log/xray
  local tmp_zip="/tmp/xray.zip"
  curl -fsSL "https://github.com/XTLS/Xray-core/releases/latest/download/Xray-linux-${XRAY_ARCH}.zip" -o "$tmp_zip"
  unzip -qo "$tmp_zip" xray geoip.dat geosite.dat -d /usr/local/bin/
  cp -f /usr/local/bin/geoip.dat /usr/local/bin/geosite.dat /usr/local/share/xray/ 2>/dev/null || true
  chmod +x /usr/local/bin/xray
  rm -f "$tmp_zip"
  cat >/etc/systemd/system/xray.service <<'UNIT'
[Unit]
Description=Alyan Xray-Core Multi-Protocol Engine
After=network.target nss-lookup.target

[Service]
User=root
ExecStart=/usr/local/bin/xray run -config /usr/local/etc/xray/config.json
Restart=on-failure
RestartSec=3
LimitNOFILE=1048576

[Install]
WantedBy=multi-user.target
UNIT
}
run_task 66 "Installing Xray-Core (VLESS · VMess · Trojan · XHTTP)" install_xray_core
run_task 72 "Installing ZiVPN UDP Engine (Port 5667 · Hop 6000-19999)" install_zivpn_core

setup_panel_runtime() {
  ensure_panel_service_user
}
run_task 78 "Configuring isolated panel service account & permissions" setup_panel_runtime

issue_ssl_and_render() {
  grep -qxF "/bin/false" /etc/shells || echo "/bin/false" >> /etc/shells
  grep -qxF "/usr/sbin/nologin" /etc/shells || echo "/usr/sbin/nologin" >> /etc/shells

  # Generate initial self-signed cert first so configs are always valid immediately
  openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \
    -days 365 -subj "/CN=${CUSTOM_DOMAIN}" \
    -keyout "${ETC_DIR}/ssl/privkey.pem" \
    -out "${ETC_DIR}/ssl/fullchain.pem"
  cat "${ETC_DIR}/ssl/fullchain.pem" "${ETC_DIR}/ssl/privkey.pem" > "${ETC_DIR}/ssl/haproxy.pem"
  chmod 600 "${ETC_DIR}/ssl/"*.pem

  # Initialize SQLite DB, generate admin password, render Dropbear/Nginx/HAProxy/Xray configs
  /usr/local/bin/alyan-ctl init --domain "$CUSTOM_DOMAIN" --panel-port "$PANEL_PORT" --iface "$DEF_IFACE" --ip "$PUB_IP"

  # Attempt live Let's Encrypt certificate via acme.sh standalone on port 80 before HAProxy binds
  if [[ ! -x "$HOME/.acme.sh/acme.sh" ]]; then
    curl -fsSL https://get.acme.sh | sh -s email="ssl@${CUSTOM_DOMAIN}" || true
  fi
  /usr/local/bin/alyan-ctl ssl-issue --standalone || true
}
run_task 90 "Issuing Let's Encrypt SSL & compiling Flame Router" issue_ssl_and_render

start_all_services() {
  install_license_dropins
  systemctl daemon-reload
  for svc in dropbear alyan-wsd xray nginx haproxy alyan-guard alyan-panel; do
    systemctl enable "$svc" >/dev/null 2>&1 || true
    systemctl restart "$svc"
  done
}
run_task 98 "Starting HAProxy, Nginx, Dropbear, WS-Proxy, Xray & Panel" start_all_services

# ─── STEP 4: Final Health & Verification Check ───────────────────────────────
section_hdr "4/5" "Final Stack Health & Socket Verification"

SERVICES_CHECK=(haproxy nginx dropbear alyan-wsd xray alyan-guard alyan-panel)
ALL_HEALTHY=1
for svc in "${SERVICES_CHECK[@]}"; do
  if systemctl is-active --quiet "$svc"; then
    printf "  ${C_OK}●${C_RST} %-16s ${C_OK}running${C_RST}\n" "$svc"
  else
    printf "  ${C_ERR}●${C_RST} %-16s ${C_ERR}failed${C_RST}\n" "$svc"
    ALL_HEALTHY=0
  fi
done

for prt in 80 443 109 143 "$PANEL_PORT"; do
  if ss -tln | awk '{print $4}' | grep -qE "(:|\\])${prt}$"; then
    printf "  ${C_AMB}⚡${C_RST} Port %-11s ${C_GLD}listening${C_RST}\n" "$prt"
  else
    printf "  ${C_ERR}✖${C_RST} Port %-11s ${C_ERR}not bound${C_RST}\n" "$prt"
    ALL_HEALTHY=0
  fi
done

# ─── STEP 5: Success Summary & CLI Instruction ───────────────────────────────
ADMIN_USER=$(/usr/local/bin/alyan-ctl get-super-admin 2>/dev/null || echo "admin")
ADMIN_PASS=$(/usr/local/bin/alyan-ctl get-initial-pass 2>/dev/null || echo "See /etc/alyan/credentials.txt")

echo -e "\n${C_RED}┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓${C_RST}"
echo -e "${C_RED}┃${C_RST}  🔥 ${C_AMB}${C_BOLD}ALYAN WEBPANEL INSTALLATION COMPLETE!${C_RST}                           ${C_RED}┃${C_RST}"
echo -e "${C_RED}┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫${C_RST}"
printf "${C_RED}┃${C_RST}  ${C_GRY}Web Panel URL  :${C_RST} ${C_GLD}${C_BOLD}https://%s:%s${C_RST}\n" "$CUSTOM_DOMAIN" "$PANEL_PORT"
printf "${C_RED}┃${C_RST}  ${C_GRY}Admin Username :${C_RST} ${C_WHT}${C_BOLD}%s${C_RST}\n" "$ADMIN_USER"
printf "${C_RED}┃${C_RST}  ${C_GRY}Admin Password :${C_RST} ${C_ORG}${C_BOLD}%s${C_RST}\n" "$ADMIN_PASS"
echo -e "${C_RED}┃${C_RST}  ${C_GRY}SSH Direct     :${C_RST} ${C_WHT}22, 109, 143${C_RST}   ${C_GRY}│  SSH WS / SSL :${C_RST} ${C_WHT}80, 443 (/alyan)${C_RST}"
echo -e "${C_RED}┃${C_RST}  ${C_GRY}WS Payload     :${C_RST} ${C_AMB}GET /alyan HTTP/1.1[crlf]Host: ${CUSTOM_DOMAIN}[crlf]User-Agent: [ua][crlf]Upgrade: websocket[crlf]Connection: Upgrade[crlf][crlf]${C_RST}"
echo -e "${C_RED}┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛${C_RST}"
if (( ALL_HEALTHY == 0 )); then
  echo -e "${C_AMB}⚠ Note: One or more checks reported a warning. Run 'menu' → Option 6 to inspect/fix.${C_RST}"
fi
echo -e "\n👉 ${C_GLD}${C_BOLD}Type 'menu' for CLI dashboard, or 'alyan-update' anytime to pull GitHub updates.${C_RST}\n"
