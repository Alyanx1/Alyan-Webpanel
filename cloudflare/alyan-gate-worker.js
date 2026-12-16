/**
 * Alyan Flame WebPanel - Cloudflare License & Distribution Gate Worker
 *
 * Bindings:
 *   - ALYAN_LICENSES (KV Namespace)
 * Secrets:
 *   - ED25519_PKCS8_B64 (Base64 PKCS#8 Ed25519 private key)
 *   - GH_PAT            (GitHub token read-only to private Alyanx1/Alyan-Webpanel)
 *   - TG_BOT_TOKEN      (Telegram Bot API token)
 *   - TG_ADMIN_ID       (Numeric Telegram Admin User ID)
 *   - TG_WEBHOOK_SECRET (Secret token/path segment for Telegram webhook)
 */

const GH_REPO = "Alyanx1/Alyan-Webpanel";
const GH_RELEASE_TAG = "latest";
const ALLOWED_BUNDLES = new Set([
  "alyan-bundle-linux-amd64.tar.gz",
  "alyan-bundle-linux-amd64.tar.gz.sha256",
  "alyan-bundle-linux-arm64.tar.gz",
  "alyan-bundle-linux-arm64.tar.gz.sha256",
]);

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
  // Basic IPv4 or IPv6 sanity check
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

function formatExpiry(expiresAt) {
  if (!expiresAt || expiresAt <= 0) return "Lifetime";
  const d = new Date(expiresAt * 1000).toISOString().slice(0, 10);
  const days = Math.max(0, Math.ceil((expiresAt - Date.now() / 1000) / 86400));
  return `${d} (${days}d left)`;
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
  if (!rec || rec.status !== "active") {
    return { ok: false, reason: "revoked", record: rec };
  }
  const now = Math.floor(Date.now() / 1000);
  if (rec.expires_at && rec.expires_at > 0 && rec.expires_at <= now) {
    return { ok: false, reason: "expired", record: rec };
  }
  return { ok: true, reason: "active", record: rec };
}

async function putLicense(env, ip, days, note, addedBy) {
  const now = Math.floor(Date.now() / 1000);
  const numDays = Number(days) || 0;
  const expiresAt = numDays > 0 ? now + numDays * 86400 : 0;
  const rec = {
    ip,
    status: "active",
    plan: numDays > 0 ? `${numDays}d` : "lifetime",
    note: (note || "").trim(),
    created_at: now,
    updated_at: now,
    expires_at: expiresAt,
    added_by: addedBy || "admin",
  };
  await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
  return rec;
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
  if (!env.TG_BOT_TOKEN || !env.TG_ADMIN_ID) return;
  const alertKey = `alert:${ip}`;
  const seen = await env.ALYAN_LICENSES.get(alertKey);
  if (seen) return; // 5 minute cooldown per IP
  await env.ALYAN_LICENSES.put(alertKey, String(Math.floor(Date.now() / 1000)), {
    expirationTtl: 300,
  });

  const text =
    `🔥 <b>Blocked Panel Access Alert</b>\n\n` +
    `🖥 <b>VPS IP:</b> <code>${escapeHtml(ip)}</code>\n` +
    `🌍 <b>Country:</b> ${escapeHtml(country || "N/A")}\n` +
    `🚫 <b>Reason:</b> <code>${escapeHtml(reason)}</code>\n` +
    `📍 <b>Endpoint:</b> <code>${escapeHtml(path)}</code>\n\n` +
    `Tap below to approve or run:\n` +
    `<code>/approve ${escapeHtml(ip)} 30</code>`;

  await tgCall(env, "sendMessage", {
    chat_id: Number(env.TG_ADMIN_ID),
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          { text: "✅ Approve 30d", callback_data: `app:${ip}:30` },
          { text: "✅ Approve 1y", callback_data: `app:${ip}:365` },
        ],
        [
          { text: "♾ Approve Lifetime", callback_data: `app:${ip}:0` },
          { text: "🚫 Keep Blocked", callback_data: `rev:${ip}` },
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

  // Request GitHub asset API without following redirect so we strip Authorization before S3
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

async function handleTelegramUpdate(env, update) {
  const adminId = Number(env.TG_ADMIN_ID);

  if (update.callback_query) {
    const cb = update.callback_query;
    if (Number(cb.from?.id) !== adminId) {
      await tgCall(env, "answerCallbackQuery", {
        callback_query_id: cb.id,
        text: "Unauthorized",
        show_alert: true,
      });
      return jsonResp({ ok: true });
    }
    const parts = (cb.data || "").split(":");
    const action = parts[0];
    // Handle IPv6 colons cleanly if present: last element is days for app:
    if (action === "app" && parts.length >= 3) {
      const days = Number(parts[parts.length - 1]) || 0;
      const ip = parts.slice(1, -1).join(":");
      if (isValidIp(ip)) {
        const rec = await putLicense(env, ip, days, "Approved via alert button", "tg_btn");
        await tgCall(env, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: `Approved ${ip} (${formatExpiry(rec.expires_at)})`,
        });
        if (cb.message) {
          await tgCall(env, "editMessageText", {
            chat_id: cb.message.chat.id,
            message_id: cb.message.message_id,
            parse_mode: "HTML",
            text:
              `✅ <b>Approved VPS IP</b>\n\n` +
              `🖥 <b>IP:</b> <code>${escapeHtml(ip)}</code>\n` +
              `📦 <b>Plan:</b> ${escapeHtml(rec.plan)}\n` +
              `⏳ <b>Expiry:</b> ${escapeHtml(formatExpiry(rec.expires_at))}`,
          });
        }
      }
    } else if (action === "rev" && parts.length >= 2) {
      const ip = parts.slice(1).join(":");
      if (isValidIp(ip)) {
        const existing = await env.ALYAN_LICENSES.get(`lic:${ip}`);
        if (existing) {
          const rec = JSON.parse(existing);
          rec.status = "revoked";
          rec.updated_at = Math.floor(Date.now() / 1000);
          await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
        }
        await tgCall(env, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: `${ip} blocked/revoked.`,
        });
        if (cb.message) {
          await tgCall(env, "editMessageText", {
            chat_id: cb.message.chat.id,
            message_id: cb.message.message_id,
            parse_mode: "HTML",
            text: `🚫 <b>Kept Blocked / Revoked:</b> <code>${escapeHtml(ip)}</code>`,
          });
        }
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

  const reply = (html) =>
    tgCall(env, "sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML" });

  if (cmd === "/start" || cmd === "/help") {
    await reply(
      `🔥 <b>Alyan License Manager</b>\n\n` +
        `Commands:\n` +
        `• <code>/approve &lt;IP&gt; [days|lifetime] [note]</code>\n` +
        `• <code>/revoke &lt;IP&gt;</code>\n` +
        `• <code>/extend &lt;IP&gt; &lt;days&gt;</code>\n` +
        `• <code>/check &lt;IP&gt;</code>\n` +
        `• <code>/list</code>\n\n` +
        `Examples:\n` +
        `<code>/approve 1.2.3.4 30 Client Ali</code>\n` +
        `<code>/approve 1.2.3.4 lifetime VIP</code>`
    );
  } else if (cmd === "/approve") {
    const ip = tokens[1] || "";
    if (!isValidIp(ip)) {
      await reply("❌ Usage: <code>/approve &lt;IP&gt; [days|lifetime] [note]</code>");
      return jsonResp({ ok: true });
    }
    let days = 30;
    let noteStart = 2;
    const arg2 = (tokens[2] || "").toLowerCase();
    if (arg2 === "lifetime" || arg2 === "life" || arg2 === "0") {
      days = 0;
      noteStart = 3;
    } else if (/^\d+$/.test(arg2)) {
      days = Number(arg2);
      noteStart = 3;
    }
    const note = tokens.slice(noteStart).join(" ");
    const rec = await putLicense(env, ip, days, note, "tg_cmd");
    await reply(
      `✅ <b>Approved VPS</b>\n` +
        `🖥 <b>IP:</b> <code>${escapeHtml(ip)}</code>\n` +
        `⏳ <b>Expiry:</b> ${escapeHtml(formatExpiry(rec.expires_at))}\n` +
        (rec.note ? `📝 <b>Note:</b> ${escapeHtml(rec.note)}` : "")
    );
  } else if (cmd === "/revoke") {
    const ip = tokens[1] || "";
    if (!isValidIp(ip)) {
      await reply("❌ Usage: <code>/revoke &lt;IP&gt;</code>");
      return jsonResp({ ok: true });
    }
    const raw = await env.ALYAN_LICENSES.get(`lic:${ip}`);
    if (!raw) {
      await reply(`ℹ️ <code>${escapeHtml(ip)}</code> is not in database.`);
      return jsonResp({ ok: true });
    }
    const rec = JSON.parse(raw);
    rec.status = "revoked";
    rec.updated_at = Math.floor(Date.now() / 1000);
    await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
    await reply(`🚫 <b>Revoked:</b> <code>${escapeHtml(ip)}</code>`);
  } else if (cmd === "/extend") {
    const ip = tokens[1] || "";
    const addDays = Number(tokens[2] || "");
    if (!isValidIp(ip) || !Number.isFinite(addDays) || addDays <= 0) {
      await reply("❌ Usage: <code>/extend &lt;IP&gt; &lt;days&gt;</code>");
      return jsonResp({ ok: true });
    }
    const raw = await env.ALYAN_LICENSES.get(`lic:${ip}`);
    if (!raw) {
      const rec = await putLicense(env, ip, addDays, "", "tg_extend");
      await reply(
        `✅ <b>Added & Extended:</b> <code>${escapeHtml(ip)}</code> (${escapeHtml(formatExpiry(rec.expires_at))})`
      );
      return jsonResp({ ok: true });
    }
    const rec = JSON.parse(raw);
    const now = Math.floor(Date.now() / 1000);
    const base = rec.expires_at && rec.expires_at > now ? rec.expires_at : now;
    rec.status = "active";
    rec.expires_at = base + Math.floor(addDays) * 86400;
    rec.plan = "extended";
    rec.updated_at = now;
    await env.ALYAN_LICENSES.put(`lic:${ip}`, JSON.stringify(rec));
    await reply(
      `✅ <b>Extended:</b> <code>${escapeHtml(ip)}</code>\n⏳ <b>New Expiry:</b> ${escapeHtml(formatExpiry(rec.expires_at))}`
    );
  } else if (cmd === "/check") {
    const ip = tokens[1] || "";
    if (!isValidIp(ip)) {
      await reply("❌ Usage: <code>/check &lt;IP&gt;</code>");
      return jsonResp({ ok: true });
    }
    const res = await getLicense(env, ip);
    if (!res.record) {
      await reply(`❌ <code>${escapeHtml(ip)}</code> — Not found`);
    } else {
      const r = res.record;
      await reply(
        `🔍 <b>License Status:</b> <code>${escapeHtml(ip)}</code>\n` +
          `• State: <b>${res.ok ? "✅ ACTIVE" : "🚫 " + escapeHtml(res.reason.toUpperCase())}</b>\n` +
          `• Expiry: ${escapeHtml(formatExpiry(r.expires_at))}\n` +
          (r.note ? `• Note: ${escapeHtml(r.note)}` : "")
      );
    }
  } else if (cmd === "/list") {
    const listed = await env.ALYAN_LICENSES.list({ prefix: "lic:", limit: 100 });
    if (!listed.keys.length) {
      await reply("📋 No VPS licenses stored yet.");
      return jsonResp({ ok: true });
    }
    const lines = [];
    const now = Math.floor(Date.now() / 1000);
    for (const k of listed.keys.slice(0, 50)) {
      const raw = await env.ALYAN_LICENSES.get(k.name);
      if (!raw) continue;
      try {
        const r = JSON.parse(raw);
        const expired = r.expires_at && r.expires_at > 0 && r.expires_at <= now;
        const badge = r.status === "active" && !expired ? "🟢" : "🔴";
        const expStr = r.status !== "active" ? "REVOKED" : expired ? "EXPIRED" : formatExpiry(r.expires_at);
        const noteStr = r.note ? ` — ${escapeHtml(r.note)}` : "";
        lines.push(`${badge} <code>${escapeHtml(r.ip)}</code> [${escapeHtml(expStr)}]${noteStr}`);
      } catch {
        // skip
      }
    }
    await reply(`📋 <b>Approved / Stored VPS List (${lines.length})</b>\n\n` + lines.join("\n"));
  }

  return jsonResp({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const ip = (request.headers.get("CF-Connecting-IP") || "").trim();
    const country = request.headers.get("CF-IPCountry") || "";

    // Telegram webhook endpoint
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
        return jsonResp(
          { allowed: false, ip, reason: res.reason },
          403
        );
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
        refresh_at: now + 3600,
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
