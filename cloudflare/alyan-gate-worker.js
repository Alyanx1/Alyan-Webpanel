/**
 * Alyan Flame WebPanel - Cloudflare License & Distribution Gate Worker
 * Interactive Flame Command Deck UI for Telegram + Ed25519 Signed Distribution Gate
 *
 * Bindings:
 *   - ALYAN_LICENSES (KV Namespace)
 * Secrets:
 *   - ED25519_PKCS8_B64 (Base64 PKCS#8 Ed25519 private key)
 *   - GH_PAT            (GitHub token read-only to private Alyanx1/Alyan-Webpanel)
 *   - TG_BOT_TOKEN      (Telegram Bot API token)
 *   - TG_ADMIN_ID       (Numeric Telegram Admin User ID)
 *   - TG_WEBHOOK_SECRET (Secret path segment for Telegram webhook)
 */

const GH_REPO = "Alyanx1/Alyan-Webpanel";
const GH_RELEASE_TAG = "latest";
const ALLOWED_BUNDLES = new Set([
  "alyan-bundle-linux-amd64.tar.gz",
  "alyan-bundle-linux-amd64.tar.gz.sha256",
  "alyan-bundle-linux-arm64.tar.gz",
  "alyan-bundle-linux-arm64.tar.gz.sha256",
]);

const RECENT_BLOCKS_KEY = "meta:recent_blocks";
const PAGE_SIZE = 6;

function jsonResp(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function isValidIp(ip) {
  if (!ip || ip.length > 64) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    return ip.split(".").every((o) => Number(o) >= 0 && Number(o) <= 255);
  }
  return /^[0-9a-fA-F:]+$/.test(ip) && ip.includes(":");
}

function base64ToBytes(b64) {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToHex(buf) {
  const bytes = new Uint8Array(buf);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function countryFlag(code) {
  const cc = (code || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return "🌐";
  return String.fromCodePoint(
    0x1f1e6 + cc.charCodeAt(0) - 65,
    0x1f1e6 + cc.charCodeAt(1) - 65
  );
}

/**
 * Parse durations like:
 *   "5min", "5m", "6 min", "1hr", "2h", "1d", "30days", "30", "lifetime", "=5min"
 * Returns { ok, seconds, label, exact }
 */
function parseDurationSpec(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return { ok: false };
  if (s === "lifetime" || s === "life" || s === "0") {
    return { ok: true, seconds: 0, label: "lifetime", exact: true };
  }
  const m = s.match(/^([+=]?)\s*(\d+)\s*(min|mins|minute|minutes|m|hr|hrs|hour|hours|h|d|day|days)?$/);
  if (!m) return { ok: false };
  const prefix = m[1];
  const val = Number(m[2]);
  const unit = m[3] || "d";
  if (!Number.isFinite(val) || val < 0) return { ok: false };
  if (val === 0) return { ok: true, seconds: 0, label: "lifetime", exact: true };

  let mult = 86400;
  let shortUnit = "d";
  if (unit.startsWith("m")) {
    mult = 60;
    shortUnit = "m";
  } else if (unit.startsWith("h")) {
    mult = 3600;
    shortUnit = "h";
  }
  const seconds = Math.floor(val * mult);
  return {
    ok: seconds > 0,
    seconds,
    label: `${val}${shortUnit}`,
    exact: prefix === "=",
  };
}

function formatRemaining(remSec) {
  if (remSec <= 0) return "Expired";
  if (remSec < 60) return `${remSec}s`;
  if (remSec < 3600) return `${Math.ceil(remSec / 60)}m`;
  if (remSec < 86400) {
    const h = Math.floor(remSec / 3600);
    const m = Math.floor((remSec % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(remSec / 86400);
  const h = Math.floor((remSec % 86400) / 3600);
  return h > 0 ? `${d}d ${h}h` : `${d}d`;
}

function formatExpiry(expiresAt) {
  if (!expiresAt || expiresAt <= 0) return "♾ Lifetime";
  const rem = Math.floor(expiresAt - Date.now() / 1000);
  const iso = new Date(expiresAt * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  return `${iso} (${formatRemaining(rem)} left)`;
}

function formatShortExpiry(expiresAt) {
  if (!expiresAt || expiresAt <= 0) return "♾ Life";
  const rem = Math.floor(expiresAt - Date.now() / 1000);
  if (rem <= 0) return "Exp";
  if (rem < 3600) return `${Math.ceil(rem / 60)}m`;
  if (rem < 86400) return `${Math.ceil(rem / 3600)}h`;
  return `${Math.ceil(rem / 86400)}d`;
}

function timeAgo(ts) {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(ts || 0));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function utcClock() {
  return new Date().toISOString().slice(11, 19) + " UTC";
}

function isRecordActive(rec, nowSec = Math.floor(Date.now() / 1000)) {
  if (!rec || rec.status !== "active") return false;
  if (rec.expires_at && rec.expires_at > 0 && rec.expires_at <= nowSec) return false;
  return true;
}

function recordStateTag(rec, nowSec = Math.floor(Date.now() / 1000)) {
  if (!rec) return { icon: "⚪", label: "UNKNOWN", key: "other" };
  if (rec.status === "disabled") return { icon: "⛔", label: "DISABLED", key: "disabled" };
  if (rec.status !== "active") return { icon: "🔴", label: "REVOKED", key: "revoked" };
  if (rec.expires_at && rec.expires_at > 0 && rec.expires_at <= nowSec) {
    return { icon: "🟠", label: "EXPIRED", key: "expired" };
  }
  return { icon: "🟢", label: "ACTIVE", key: "active" };
}

async function signPayload(payloadStr, pkcs8B64) {
  const key = await crypto.subtle.importKey(
    "pkcs8",
    base64ToBytes(pkcs8B64),
    { name: "Ed25519" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign(
    "Ed25519",
    key,
    new TextEncoder().encode(payloadStr)
  );
  return bytesToHex(sigBuf);
}

async function getLicense(env, ip) {
  const raw = await env.ALYAN_LICENSES.get(`lic:${ip}`);
  if (!raw) return { ok: false, reason: "unapproved", record: null };
  let rec = null;
  try {
    rec = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "corrupt", record: null };
  }
  if (!rec || rec.status === "disabled") {
    return { ok: false, reason: "disabled", record: rec };
  }
  if (rec.status !== "active") {
    return { ok: false, reason: "revoked", record: rec };
  }
  const now = Math.floor(Date.now() / 1000);
  if (rec.expires_at && rec.expires_at > 0 && rec.expires_at <= now) {
    return { ok: false, reason: "expired", record: rec };
  }
  return { ok: true, reason: "active", record: rec };
}

async function putLicenseSeconds(env, ip, seconds, planLabel, note, addedBy, extendExisting = false) {
  const now = Math.floor(Date.now() / 1000);
  let existing = null;
  try {
    const rawOld = await env.ALYAN_LICENSES.get(`lic:${ip}`);
    if (rawOld) existing = JSON.parse(rawOld);
  } catch {
    existing = null;
  }

  let expiresAt = 0;
  if (seconds > 0) {
    const canExtend =
      extendExisting &&
      existing &&
      existing.status === "active" &&
      existing.expires_at &&
      existing.expires_at > now;
    const base = canExtend ? existing.expires_at : now;
    expiresAt = base + Math.floor(seconds);
  }

  const cleanNote =
    note !== undefined && note !== null ? String(note).trim() : (existing?.note || "");
  const rec = {
    ip,
    status: "active",
    plan: planLabel || (expiresAt > 0 ? formatShortExpiry(expiresAt) : "lifetime"),
    note: cleanNote,
    created_at: existing?.created_at || now,
    updated_at: now,
    expires_at: expiresAt,
    added_by: addedBy || "admin",
  };
  await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
  await removeRecentBlock(env, ip);
  return rec;
}

async function listAllLicenses(env) {
  const listed = await env.ALYAN_LICENSES.list({ prefix: "lic:", limit: 150 });
  if (!listed.keys.length) return [];
  const rawVals = await Promise.all(
    listed.keys.map((k) => env.ALYAN_LICENSES.get(k.name))
  );
  const out = [];
  for (const raw of rawVals) {
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.ip) out.push(parsed);
    } catch {
      // skip invalid
    }
  }
  const now = Math.floor(Date.now() / 1000);
  out.sort((a, b) => {
    const aAct = isRecordActive(a, now) ? 0 : 1;
    const bAct = isRecordActive(b, now) ? 0 : 1;
    if (aAct !== bAct) return aAct - bAct;
    return Number(b.updated_at || b.created_at || 0) - Number(a.updated_at || a.created_at || 0);
  });
  return out;
}

async function getRecentBlocks(env) {
  try {
    const raw = await env.ALYAN_LICENSES.get(RECENT_BLOCKS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function recordRecentBlock(env, ip, reason, path, country) {
  try {
    const now = Math.floor(Date.now() / 1000);
    const list = await getRecentBlocks(env);
    const filtered = list.filter((x) => x && x.ip !== ip);
    filtered.unshift({ ip, reason, path, country: country || "XX", ts: now });
    await env.ALYAN_LICENSES.put(
      RECENT_BLOCKS_KEY,
      JSON.stringify(filtered.slice(0, 20))
    );
  } catch {
    // ignore tracking error
  }
}

async function removeRecentBlock(env, ip) {
  try {
    const list = await getRecentBlocks(env);
    const filtered = list.filter((x) => x && x.ip !== ip);
    if (filtered.length !== list.length) {
      await env.ALYAN_LICENSES.put(RECENT_BLOCKS_KEY, JSON.stringify(filtered));
    }
  } catch {
    // ignore
  }
}

async function tgCall(env, method, body) {
  if (!env.TG_BOT_TOKEN) return null;
  const resp = await fetch(
    `https://api.telegram.org/bot${env.TG_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  try {
    return await resp.json();
  } catch {
    return null;
  }
}

async function notifyUnapprovedAttempt(env, ip, reason, path, country) {
  // Only alert admin for unknown/unapproved IPs (avoid alert spam when admin disables/revokes a VPS)
  if (reason !== "unapproved") return;
  await recordRecentBlock(env, ip, reason, path, country);
  if (!env.TG_BOT_TOKEN || !env.TG_ADMIN_ID) return;

  const alertKey = `alert:${ip}`;
  const seen = await env.ALYAN_LICENSES.get(alertKey);
  if (seen) return; // 5-min alert cooldown per IP
  await env.ALYAN_LICENSES.put(alertKey, String(Math.floor(Date.now() / 1000)), {
    expirationTtl: 300,
  });

  const flag = countryFlag(country);
  const text =
    `🚨 <b>INTRUSION · UNAUTHORIZED INSTALL BLOCKED</b>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `🖥 <b>VPS IP   :</b> <code>${escapeHtml(ip)}</code>\n` +
    `${flag} <b>Region   :</b> <code>${escapeHtml(country || "N/A")}</code>\n` +
    `🛡 <b>Reason   :</b> <code>${escapeHtml(reason.toUpperCase())}</code>\n` +
    `📍 <b>Endpoint :</b> <code>${escapeHtml(path)}</code>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `<i>Select an instant action below or open Command Deck:</i>`;

  await tgCall(env, "sendMessage", {
    chat_id: Number(env.TG_ADMIN_ID),
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          { text: "⚡ 30 Days", callback_data: `act:app:30d:${ip}` },
          { text: "⚡ 1 Year", callback_data: `act:app:365d:${ip}` },
          { text: "♾ Lifetime", callback_data: `act:app:0:${ip}` },
        ],
        [
          { text: "⏱ Custom Time", callback_data: `wiz:time:${ip}` },
          { text: "🔥 Open Deck", callback_data: "nav:home" },
        ],
      ],
    },
  });
}

async function streamPrivateBundle(env, filename) {
  if (!ALLOWED_BUNDLES.has(filename)) {
    return jsonResp({ error: "not_found" }, 404);
  }
  const ghHeaders = {
    Authorization: `Bearer ${env.GH_PAT}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "Alyan-Gate-Worker/1.0",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const relResp = await fetch(
    `https://api.github.com/repos/${GH_REPO}/releases/tags/${GH_RELEASE_TAG}`,
    { headers: ghHeaders }
  );
  if (!relResp.ok) {
    return jsonResp({ error: "release_lookup_failed", status: relResp.status }, 502);
  }
  const relData = await relResp.json();
  const asset = (relData.assets || []).find((a) => a.name === filename);
  if (!asset) {
    return jsonResp({ error: "asset_not_found", filename }, 404);
  }

  const apiAssetResp = await fetch(asset.url, {
    headers: {
      Authorization: `Bearer ${env.GH_PAT}`,
      Accept: "application/octet-stream",
      "User-Agent": "Alyan-Gate-Worker/1.0",
    },
    redirect: "manual",
  });

  let finalResp = apiAssetResp;
  if (apiAssetResp.status >= 300 && apiAssetResp.status < 400) {
    const loc = apiAssetResp.headers.get("Location");
    if (!loc) return jsonResp({ error: "missing_redirect" }, 502);
    finalResp = await fetch(loc, {
      headers: { "User-Agent": "Alyan-Gate-Worker/1.0" },
    });
  }

  if (!finalResp.ok) {
    return jsonResp({ error: "asset_fetch_failed", status: finalResp.status }, 502);
  }

  const outHeaders = new Headers();
  outHeaders.set(
    "Content-Type",
    filename.endsWith(".sha256") ? "text/plain; charset=utf-8" : "application/gzip"
  );
  outHeaders.set("Cache-Control", "no-store");
  const cl = finalResp.headers.get("Content-Length");
  if (cl) outHeaders.set("Content-Length", cl);
  outHeaders.set("Content-Disposition", `attachment; filename="${filename}"`);

  return new Response(finalResp.body, { status: 200, headers: outHeaders });
}

// ---------------------------------------------------------------------------
// Interactive Flame Command Deck Views
// ---------------------------------------------------------------------------

async function buildHomeView(env) {
  const [all, blocks] = await Promise.all([
    listAllLicenses(env),
    getRecentBlocks(env),
  ]);
  const now = Math.floor(Date.now() / 1000);
  let active = 0;
  let lifetime = 0;
  let timed = 0;
  let blocked = 0;

  for (const r of all) {
    if (isRecordActive(r, now)) {
      active++;
      if (!r.expires_at || r.expires_at <= 0) lifetime++;
      else timed++;
    } else {
      blocked++;
    }
  }

  const text =
    `🔥 <b>ALYAN FLAME · LICENSE COMMAND DECK</b>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `🛰 <b>Edge Gate :</b> <code>ONLINE · Ed25519 Signed</code>\n` +
    `🔒 <b>Source    :</b> <code>Private Vault Protected</code>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `🟢 <b>Active VPS    :</b> <code>${String(active).padStart(2, "0")}</code>  <i>(♾ ${lifetime} · ⏳ ${timed})</i>\n` +
    `⛔ <b>Disabled/Exp  :</b> <code>${String(blocked).padStart(2, "0")}</code>\n` +
    `🚨 <b>Blocked Hits  :</b> <code>${String(blocks.length).padStart(2, "0")}</code>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `💡 <i>Tip: Directly send any VPS IP (e.g. <code>1.2.3.4</code>) to open its instant control card!</i>\n` +
    `🕒 <i>Synced: ${utcClock()}</i>`;

  const keyboard = [
    [
      { text: "➕ Approve New VPS", callback_data: "wiz:start" },
      { text: `📋 Licenses (${all.length})`, callback_data: "nav:list:a:0" },
    ],
    [
      { text: `🟢 Active (${active})`, callback_data: "nav:list:g:0" },
      { text: `⛔ Disabled/Exp (${blocked})`, callback_data: "nav:list:r:0" },
    ],
    [
      { text: `🚨 Alerts (${blocks.length})`, callback_data: "nav:blocks:0" },
      { text: "🔍 Lookup IP", callback_data: "wiz:lookup" },
    ],
    [
      { text: "⚡ Commands", callback_data: "nav:help" },
      { text: "🔄 Refresh", callback_data: "nav:home" },
    ],
  ];

  return { text, reply_markup: { inline_keyboard: keyboard } };
}

async function buildListView(env, filter = "a", page = 0) {
  const all = await listAllLicenses(env);
  const now = Math.floor(Date.now() / 1000);

  let items = all;
  if (filter === "g") items = all.filter((r) => isRecordActive(r, now));
  else if (filter === "r") items = all.filter((r) => !isRecordActive(r, now));

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(Number(page) || 0, totalPages - 1));
  const slice = items.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const titles = { a: "ALL VPS LICENSES", g: "ACTIVE VPS LICENSES", r: "DISABLED / EXPIRED" };
  let body = "";
  if (!slice.length) {
    body = `<i>No VPS entries found in this filter.</i>\n`;
  } else {
    body = slice
      .map((r) => {
        const st = recordStateTag(r, now);
        const note = r.note ? ` · ${escapeHtml(r.note.slice(0, 18))}` : "";
        return `${st.icon} <code>${escapeHtml(r.ip)}</code>  <b>[${escapeHtml(st.key === "active" ? formatShortExpiry(r.expires_at) : st.label)}]</b>${note}`;
      })
      .join("\n");
  }

  const text =
    `📋 <b>${titles[filter] || "LICENSES"}</b>  <i>(${items.length} total · Page ${safePage + 1}/${totalPages})</i>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `${body}\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `<i>Tap any IP button below to manage, set custom time, or disable:</i>`;

  const keyboard = [
    [
      { text: filter === "a" ? "• All •" : "All", callback_data: "nav:list:a:0" },
      { text: filter === "g" ? "• 🟢 Active •" : "🟢 Active", callback_data: "nav:list:g:0" },
      { text: filter === "r" ? "• ⛔ Off •" : "⛔ Off", callback_data: "nav:list:r:0" },
    ],
  ];

  for (const r of slice) {
    const st = recordStateTag(r, now);
    const labelNote = r.note ? ` · ${r.note.slice(0, 14)}` : "";
    keyboard.push([
      {
        text: `${st.icon} ${r.ip} (${st.key === "active" ? formatShortExpiry(r.expires_at) : st.label})${labelNote}`,
        callback_data: `card:${r.ip}`,
      },
    ]);
  }

  const navRow = [];
  if (safePage > 0) navRow.push({ text: "◀️ Prev", callback_data: `nav:list:${filter}:${safePage - 1}` });
  navRow.push({ text: "🏠 Home", callback_data: "nav:home" });
  if (safePage + 1 < totalPages) navRow.push({ text: "Next ▶️", callback_data: `nav:list:${filter}:${safePage + 1}` });
  keyboard.push(navRow);

  return { text, reply_markup: { inline_keyboard: keyboard } };
}

async function buildBlocksView(env, page = 0) {
  const blocks = await getRecentBlocks(env);
  const totalPages = Math.max(1, Math.ceil(blocks.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(Number(page) || 0, totalPages - 1));
  const slice = blocks.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  let body = "";
  if (!slice.length) {
    body = `✅ <i>No unapproved install attempts logged right now.</i>\n`;
  } else {
    body = slice
      .map((b) => {
        return `${countryFlag(b.country)} <code>${escapeHtml(b.ip)}</code> · <code>${escapeHtml(b.reason)}</code> · <i>${timeAgo(b.ts)}</i>`;
      })
      .join("\n");
  }

  const text =
    `🚨 <b>UNAPPROVED INSTALL ATTEMPTS</b>  <i>(${blocks.length})</i>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `${body}\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `<i>Tap any IP to inspect or approve it:</i>`;

  const keyboard = [];
  for (const b of slice) {
    keyboard.push([
      {
        text: `${countryFlag(b.country)} ${b.ip} · ${timeAgo(b.ts)}`,
        callback_data: `card:${b.ip}`,
      },
      {
        text: "🗑",
        callback_data: `act:clrblk:${b.ip}`,
      },
    ]);
  }

  const navRow = [];
  if (safePage > 0) navRow.push({ text: "◀️ Prev", callback_data: `nav:blocks:${safePage - 1}` });
  navRow.push({ text: "🏠 Home", callback_data: "nav:home" });
  if (safePage + 1 < totalPages) navRow.push({ text: "Next ▶️", callback_data: `nav:blocks:${safePage + 1}` });
  keyboard.push(navRow);

  return { text, reply_markup: { inline_keyboard: keyboard } };
}

async function buildIpCardView(env, ip) {
  const res = await getLicense(env, ip);
  const rec = res.record;
  const now = Math.floor(Date.now() / 1000);

  if (!rec) {
    const text =
      `🖥 <b>VPS CONTROL CARD · UNREGISTERED</b>\n` +
      `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
      `🌐 <b>IP Address :</b> <code>${escapeHtml(ip)}</code>\n` +
      `🛡 <b>Status     :</b> ⚪ <b>NOT IN DATABASE</b>\n` +
      `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
      `<i>Choose preset or Custom Time (e.g. 5min, 1hr, 1d):</i>`;

    return {
      text,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "✅ 1 Day", callback_data: `act:app:1d:${ip}` },
            { text: "✅ 30 Days", callback_data: `act:app:30d:${ip}` },
          ],
          [
            { text: "♾ Lifetime", callback_data: `act:app:0:${ip}` },
            { text: "⏱ Custom Time", callback_data: `wiz:time:${ip}` },
          ],
          [
            { text: "📋 All Licenses", callback_data: "nav:list:a:0" },
            { text: "🏠 Home", callback_data: "nav:home" },
          ],
        ],
      },
    };
  }

  const st = recordStateTag(rec, now);
  const updatedStr = rec.updated_at ? timeAgo(rec.updated_at) : "N/A";
  const text =
    `🖥 <b>VPS LICENSE CONTROL CARD</b>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `🌐 <b>IP Address :</b> <code>${escapeHtml(rec.ip)}</code>\n` +
    `🛡 <b>State      :</b> ${st.icon} <b>${st.label}</b>\n` +
    `📦 <b>Plan       :</b> <code>${escapeHtml(rec.plan || "standard")}</code>\n` +
    `⏳ <b>Expiry     :</b> <code>${escapeHtml(formatExpiry(rec.expires_at))}</code>\n` +
    `📝 <b>Note       :</b> ${rec.note ? escapeHtml(rec.note) : "<i>None</i>"}\n` +
    `🕒 <b>Updated    :</b> <i>${updatedStr}</i>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>`;

  const keyboard = [];
  if (st.key === "active") {
    keyboard.push([
      { text: "➕ 30d", callback_data: `act:ext:30d:${ip}` },
      { text: "➕ 1hr", callback_data: `act:ext:1h:${ip}` },
      { text: "⏱ Custom Time", callback_data: `wiz:time:${ip}` },
    ]);
    keyboard.push([
      { text: "♾ Lifetime", callback_data: `act:app:0:${ip}` },
      { text: "📝 Edit Note", callback_data: `wiz:note:${ip}` },
    ]);
    keyboard.push([
      { text: "⛔ Disable VPS", callback_data: `act:dis:${ip}` },
      { text: "🗑 Delete", callback_data: `act:del:${ip}` },
    ]);
  } else {
    keyboard.push([
      { text: "✅ Enable VPS", callback_data: `act:enb:${ip}` },
      { text: "⏱ Custom Time", callback_data: `wiz:time:${ip}` },
    ]);
    keyboard.push([
      { text: "♻️ 30 Days", callback_data: `act:app:30d:${ip}` },
      { text: "♾ Lifetime", callback_data: `act:app:0:${ip}` },
    ]);
    keyboard.push([
      { text: "📝 Edit Note", callback_data: `wiz:note:${ip}` },
      { text: "🗑 Delete Entry", callback_data: `act:del:${ip}` },
    ]);
  }
  keyboard.push([
    { text: "📋 Back to List", callback_data: "nav:list:a:0" },
    { text: "🏠 Home", callback_data: "nav:home" },
  ]);

  return { text, reply_markup: { inline_keyboard: keyboard } };
}

function buildHelpView() {
  const text =
    `⚡ <b>FLAME BOT QUICK COMMANDS</b>\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
    `• <b>Instant Card:</b> Send any IP (e.g. <code>1.2.3.4</code>)\n` +
    `• <code>/start</code> — Open Command Deck\n` +
    `• <code>/list</code> — Interactive VPS Directory\n` +
    `• <code>/approve &lt;IP&gt; [5min|1hr|30d|lifetime] [note]</code>\n` +
    `• <code>/extend &lt;IP&gt; &lt;5min|1hr|30d&gt;</code>\n` +
    `• <code>/revoke &lt;IP&gt;</code> — Disable VPS access\n` +
    `• <code>/check &lt;IP&gt;</code> — Open VPS Control Card\n` +
    `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>`;
  return {
    text,
    reply_markup: {
      inline_keyboard: [[{ text: "🏠 Back to Command Deck", callback_data: "nav:home" }]],
    },
  };
}

async function editOrSendView(env, chatId, messageId, view) {
  if (messageId) {
    const res = await tgCall(env, "editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: view.text,
      parse_mode: "HTML",
      reply_markup: view.reply_markup,
    });
    if (res && res.ok) return res;
    if (res && String(res.description || "").includes("message is not modified")) {
      return res;
    }
  }
  return tgCall(env, "sendMessage", {
    chat_id: chatId,
    text: view.text,
    parse_mode: "HTML",
    reply_markup: view.reply_markup,
  });
}

async function setWizard(env, chatId, obj) {
  await env.ALYAN_LICENSES.put(`wiz:${chatId}`, JSON.stringify(obj), {
    expirationTtl: 300,
  });
}

async function getWizard(env, chatId) {
  try {
    const raw = await env.ALYAN_LICENSES.get(`wiz:${chatId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function clearWizard(env, chatId) {
  await env.ALYAN_LICENSES.delete(`wiz:${chatId}`);
}

async function handleTelegramUpdate(env, update) {
  const adminId = Number(env.TG_ADMIN_ID);

  if (update.callback_query) {
    const cb = update.callback_query;
    if (Number(cb.from?.id) !== adminId) {
      await tgCall(env, "answerCallbackQuery", {
        callback_query_id: cb.id,
        text: "🚫 Unauthorized",
        show_alert: true,
      });
      return jsonResp({ ok: true });
    }

    const chatId = cb.message?.chat?.id || adminId;
    const msgId = cb.message?.message_id;
    const data = cb.data || "";
    const parts = data.split(":");
    const ns = parts[0];

    if (ns === "nav") {
      await clearWizard(env, chatId);
      const dest = parts[1];
      if (dest === "home") {
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "🔥 Refreshed" });
        await editOrSendView(env, chatId, msgId, await buildHomeView(env));
      } else if (dest === "list") {
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id });
        await editOrSendView(env, chatId, msgId, await buildListView(env, parts[2] || "a", parts[3] || 0));
      } else if (dest === "blocks") {
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id });
        await editOrSendView(env, chatId, msgId, await buildBlocksView(env, parts[2] || 0));
      } else if (dest === "help") {
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id });
        await editOrSendView(env, chatId, msgId, buildHelpView());
      }
      return jsonResp({ ok: true });
    }

    if (ns === "card") {
      const ip = parts.slice(1).join(":");
      await clearWizard(env, chatId);
      await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id });
      if (isValidIp(ip)) {
        await editOrSendView(env, chatId, msgId, await buildIpCardView(env, ip));
      }
      return jsonResp({ ok: true });
    }

    if (ns === "wiz") {
      const step = parts[1];
      if (step === "cancel") {
        await clearWizard(env, chatId);
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "Cancelled" });
        await editOrSendView(env, chatId, msgId, await buildHomeView(env));
      } else if (step === "start" || step === "lookup") {
        const mode = step === "start" ? "await_approve_ip" : "await_lookup_ip";
        await setWizard(env, chatId, { mode, msgId });
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id });
        const title = step === "start" ? "➕ <b>APPROVE NEW VPS</b>" : "🔍 <b>LOOKUP / MANAGE VPS</b>";
        await editOrSendView(env, chatId, msgId, {
          text:
            `${title}\n` +
            `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
            `Send the VPS IPv4 address now (e.g. <code>203.0.113.10</code>):`,
          reply_markup: {
            inline_keyboard: [[{ text: "❌ Cancel", callback_data: "wiz:cancel" }]],
          },
        });
      } else if (step === "note") {
        const ip = parts.slice(2).join(":");
        if (isValidIp(ip)) {
          await setWizard(env, chatId, { mode: "await_note", ip, msgId });
          await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id });
          await editOrSendView(env, chatId, msgId, {
            text:
              `📝 <b>SET NOTE FOR</b> <code>${escapeHtml(ip)}</code>\n` +
              `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
              `Type the client name or label now (e.g. <code>Client Ali SG</code>):`,
            reply_markup: {
              inline_keyboard: [[{ text: "❌ Cancel", callback_data: `card:${ip}` }]],
            },
          });
        }
      } else if (step === "time") {
        const ip = parts.slice(2).join(":");
        if (isValidIp(ip)) {
          await setWizard(env, chatId, { mode: "await_custom_time", ip, msgId });
          await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id });
          await editOrSendView(env, chatId, msgId, {
            text:
              `⏱ <b>CUSTOM TIME FOR</b> <code>${escapeHtml(ip)}</code>\n` +
              `<code>━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</code>\n` +
              `Send time to add (or prefix <code>=</code> to set fresh from now):\n\n` +
              `• <b>Minutes:</b> <code>5min</code>, <code>6min</code>, <code>30min</code>\n` +
              `• <b>Hours:</b>   <code>1hr</code>, <code>6hr</code>, <code>12hr</code>\n` +
              `• <b>Days:</b>    <code>1d</code>, <code>7d</code>, <code>30d</code>\n` +
              `• <b>Reset:</b>   <code>=5min</code> or <code>lifetime</code>`,
            reply_markup: {
              inline_keyboard: [[{ text: "❌ Cancel", callback_data: `card:${ip}` }]],
            },
          });
        }
      }
      return jsonResp({ ok: true });
    }

    if (ns === "act") {
      const action = parts[1];
      if ((action === "app" || action === "ext") && parts.length >= 4) {
        const dur = parseDurationSpec(parts[2]);
        const ip = parts.slice(3).join(":");
        if (isValidIp(ip) && dur.ok) {
          const rec = await putLicenseSeconds(
            env,
            ip,
            dur.seconds,
            dur.label,
            undefined,
            "tg_ui",
            action === "ext"
          );
          await tgCall(env, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: `✅ ${action === "ext" ? "Updated" : "Approved"} ${ip} (${formatShortExpiry(rec.expires_at)})`,
          });
          await editOrSendView(env, chatId, msgId, await buildIpCardView(env, ip));
        }
      } else if ((action === "dis" || action === "rev") && parts.length >= 3) {
        const ip = parts.slice(2).join(":");
        if (isValidIp(ip)) {
          const newStatus = action === "dis" ? "disabled" : "revoked";
          const raw = await env.ALYAN_LICENSES.get(`lic:${ip}`);
          if (raw) {
            const rec = JSON.parse(raw);
            rec.status = newStatus;
            rec.updated_at = Math.floor(Date.now() / 1000);
            await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
          }
          await tgCall(env, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: `⛔ ${ip} Disabled — Panel & VPN stop within ~60s`,
          });
          await editOrSendView(env, chatId, msgId, await buildIpCardView(env, ip));
        }
      } else if (action === "enb" && parts.length >= 3) {
        const ip = parts.slice(2).join(":");
        if (isValidIp(ip)) {
          const raw = await env.ALYAN_LICENSES.get(`lic:${ip}`);
          const now = Math.floor(Date.now() / 1000);
          if (!raw) {
            await putLicenseSeconds(env, ip, 30 * 86400, "30d", undefined, "tg_enable", false);
          } else {
            const rec = JSON.parse(raw);
            rec.status = "active";
            if (rec.expires_at && rec.expires_at > 0 && rec.expires_at <= now) {
              rec.expires_at = now + 30 * 86400;
              rec.plan = "30d";
            }
            rec.updated_at = now;
            await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
          }
          await tgCall(env, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: `✅ Enabled ${ip}`,
          });
          await editOrSendView(env, chatId, msgId, await buildIpCardView(env, ip));
        }
      } else if (action === "del" && parts.length >= 3) {
        const ip = parts.slice(2).join(":");
        if (isValidIp(ip)) {
          await env.ALYAN_LICENSES.delete(`lic:${ip}`);
          await tgCall(env, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: `🗑 Deleted ${ip}`,
          });
          await editOrSendView(env, chatId, msgId, await buildListView(env, "a", 0));
        }
      } else if (action === "clrblk" && parts.length >= 3) {
        const ip = parts.slice(2).join(":");
        await removeRecentBlock(env, ip);
        await tgCall(env, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: `Cleared ${ip}`,
        });
        await editOrSendView(env, chatId, msgId, await buildBlocksView(env, 0));
      }
      return jsonResp({ ok: true });
    }

    // Backwards-compatible support for any older alert buttons (app:<ip>:<days> / rev:<ip>)
    if (ns === "app" && parts.length >= 3) {
      const dur = parseDurationSpec(parts[parts.length - 1]);
      const ip = parts.slice(1, -1).join(":");
      if (isValidIp(ip) && dur.ok) {
        await putLicenseSeconds(env, ip, dur.seconds, dur.label, undefined, "tg_btn", false);
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id, text: `Approved ${ip}` });
        await editOrSendView(env, chatId, msgId, await buildIpCardView(env, ip));
      }
    } else if (ns === "rev" && parts.length >= 2) {
      const ip = parts.slice(1).join(":");
      if (isValidIp(ip)) {
        const raw = await env.ALYAN_LICENSES.get(`lic:${ip}`);
        if (raw) {
          const rec = JSON.parse(raw);
          rec.status = "disabled";
          rec.updated_at = Math.floor(Date.now() / 1000);
          await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
        }
        await tgCall(env, "answerCallbackQuery", { callback_query_id: cb.id, text: `Disabled ${ip}` });
        await editOrSendView(env, chatId, msgId, await buildIpCardView(env, ip));
      }
    }

    return jsonResp({ ok: true });
  }

  const msg = update.message;
  if (!msg || !msg.text) return jsonResp({ ok: true });
  if (Number(msg.from?.id) !== adminId) return jsonResp({ ok: true });

  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const tokens = text.split(/\s+/);
  const cmd = tokens[0].split("@")[0].toLowerCase();

  if (!text.startsWith("/")) {
    const wiz = await getWizard(env, chatId);
    if (wiz && (wiz.mode === "await_approve_ip" || wiz.mode === "await_lookup_ip")) {
      if (!isValidIp(text)) {
        await tgCall(env, "sendMessage", {
          chat_id: chatId,
          text: "❌ Invalid IP format. Please send a valid IPv4 like <code>1.2.3.4</code> or tap Cancel.",
          parse_mode: "HTML",
        });
        return jsonResp({ ok: true });
      }
      await clearWizard(env, chatId);
      await editOrSendView(env, chatId, null, await buildIpCardView(env, text));
      return jsonResp({ ok: true });
    }
    if (wiz && wiz.mode === "await_note" && wiz.ip) {
      await clearWizard(env, chatId);
      const raw = await env.ALYAN_LICENSES.get(`lic:${wiz.ip}`);
      if (raw) {
        const rec = JSON.parse(raw);
        rec.note = text.slice(0, 60);
        rec.updated_at = Math.floor(Date.now() / 1000);
        await env.ALYAN_LICENSES.put(`lic:${wiz.ip}`, JSON.stringify(rec));
      }
      await editOrSendView(env, chatId, null, await buildIpCardView(env, wiz.ip));
      return jsonResp({ ok: true });
    }
    if (wiz && wiz.mode === "await_custom_time" && wiz.ip) {
      const dur = parseDurationSpec(text);
      if (!dur.ok) {
        await tgCall(env, "sendMessage", {
          chat_id: chatId,
          text: "❌ Invalid time format. Examples: <code>5min</code>, <code>6min</code>, <code>1hr</code>, <code>1d</code>, <code>=5min</code>, or <code>lifetime</code>.",
          parse_mode: "HTML",
        });
        return jsonResp({ ok: true });
      }
      await clearWizard(env, chatId);
      await putLicenseSeconds(
        env,
        wiz.ip,
        dur.seconds,
        dur.label,
        undefined,
        "tg_custom_time",
        !dur.exact
      );
      await editOrSendView(env, chatId, null, await buildIpCardView(env, wiz.ip));
      return jsonResp({ ok: true });
    }
    if (isValidIp(text)) {
      await editOrSendView(env, chatId, null, await buildIpCardView(env, text));
      return jsonResp({ ok: true });
    }
    await editOrSendView(env, chatId, null, await buildHomeView(env));
    return jsonResp({ ok: true });
  }

  await clearWizard(env, chatId);

  if (cmd === "/start" || cmd === "/menu" || cmd === "/deck") {
    await editOrSendView(env, chatId, null, await buildHomeView(env));
  } else if (cmd === "/help") {
    await editOrSendView(env, chatId, null, buildHelpView());
  } else if (cmd === "/list") {
    await editOrSendView(env, chatId, null, await buildListView(env, "a", 0));
  } else if (cmd === "/blocks") {
    await editOrSendView(env, chatId, null, await buildBlocksView(env, 0));
  } else if (cmd === "/check") {
    const ip = tokens[1] || "";
    if (!isValidIp(ip)) {
      await tgCall(env, "sendMessage", {
        chat_id: chatId,
        text: "❌ Usage: <code>/check &lt;IP&gt;</code>",
        parse_mode: "HTML",
      });
      return jsonResp({ ok: true });
    }
    await editOrSendView(env, chatId, null, await buildIpCardView(env, ip));
  } else if (cmd === "/approve") {
    const ip = tokens[1] || "";
    if (!isValidIp(ip)) {
      await tgCall(env, "sendMessage", {
        chat_id: chatId,
        text: "❌ Usage: <code>/approve &lt;IP&gt; [5min|1hr|30d|lifetime] [note]</code>",
        parse_mode: "HTML",
      });
      return jsonResp({ ok: true });
    }
    let dur = { ok: true, seconds: 30 * 86400, label: "30d" };
    let noteStart = 2;
    if (tokens[2]) {
      const parsed = parseDurationSpec(tokens[2]);
      if (parsed.ok) {
        dur = parsed;
        noteStart = 3;
      }
    }
    const note = tokens.slice(noteStart).join(" ");
    await putLicenseSeconds(env, ip, dur.seconds, dur.label, note || undefined, "tg_cmd", false);
    await editOrSendView(env, chatId, null, await buildIpCardView(env, ip));
  } else if (cmd === "/revoke" || cmd === "/disable") {
    const ip = tokens[1] || "";
    if (!isValidIp(ip)) {
      await tgCall(env, "sendMessage", {
        chat_id: chatId,
        text: "❌ Usage: <code>/revoke &lt;IP&gt;</code>",
        parse_mode: "HTML",
      });
      return jsonResp({ ok: true });
    }
    const raw = await env.ALYAN_LICENSES.get(`lic:${ip}`);
    if (raw) {
      const rec = JSON.parse(raw);
      rec.status = "disabled";
      rec.updated_at = Math.floor(Date.now() / 1000);
      await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
    }
    await editOrSendView(env, chatId, null, await buildIpCardView(env, ip));
  } else if (cmd === "/extend") {
    const ip = tokens[1] || "";
    const dur = parseDurationSpec(tokens[2] || "");
    if (!isValidIp(ip) || !dur.ok || dur.seconds <= 0) {
      await tgCall(env, "sendMessage", {
        chat_id: chatId,
        text: "❌ Usage: <code>/extend &lt;IP&gt; &lt;5min|1hr|30d&gt;</code>",
        parse_mode: "HTML",
      });
      return jsonResp({ ok: true });
    }
    await putLicenseSeconds(env, ip, dur.seconds, dur.label, undefined, "tg_extend", !dur.exact);
    await editOrSendView(env, chatId, null, await buildIpCardView(env, ip));
  }

  return jsonResp({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const ip = (request.headers.get("CF-Connecting-IP") || "").trim();
    const country = (request.cf && request.cf.country) || request.headers.get("CF-IPCountry") || "";

    if (request.method === "POST" && env.TG_WEBHOOK_SECRET && path === `/tg-webhook/${env.TG_WEBHOOK_SECRET}`) {
      let update;
      try {
        update = await request.json();
      } catch {
        return jsonResp({ error: "bad_json" }, 400);
      }
      return handleTelegramUpdate(env, update);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResp({ error: "method_not_allowed" }, 405);
    }

    if (path === "/gate/whoami") {
      return jsonResp({ ip });
    }

    if (path === "/gate/check" || path === "/gate/license") {
      if (!isValidIp(ip)) return jsonResp({ allowed: false, error: "invalid_ip" }, 400);
      const res = await getLicense(env, ip);
      if (!res.ok) {
        ctx.waitUntil(notifyUnapprovedAttempt(env, ip, res.reason, path, country));
        return jsonResp({ allowed: false, ip, reason: res.reason }, 403);
      }
      if (path === "/gate/check") {
        return jsonResp({
          allowed: true,
          ip,
          plan: res.record.plan,
          expires_at: res.record.expires_at || 0,
        });
      }
      const now = Math.floor(Date.now() / 1000);
      const payloadStr = JSON.stringify({
        v: 1,
        ip,
        plan: res.record.plan || "standard",
        iat: now,
        exp: res.record.expires_at || 0,
        refresh_at: now + 300,
      });
      const sig = await signPayload(payloadStr, env.ED25519_PKCS8_B64);
      return jsonResp({ payload: payloadStr, sig, ip });
    }

    if (path.startsWith("/gate/bundle/")) {
      if (!isValidIp(ip)) return jsonResp({ error: "invalid_ip" }, 400);
      const filename = path.slice("/gate/bundle/".length);
      if (!ALLOWED_BUNDLES.has(filename)) {
        return jsonResp({ error: "not_found" }, 404);
      }
      const res = await getLicense(env, ip);
      if (!res.ok) {
        ctx.waitUntil(notifyUnapprovedAttempt(env, ip, res.reason, path, country));
        return jsonResp({ allowed: false, ip, reason: res.reason }, 403);
      }
      return streamPrivateBundle(env, filename);
    }

    return jsonResp({ service: "alyan-gate", status: "ok" }, 200);
  },
};
