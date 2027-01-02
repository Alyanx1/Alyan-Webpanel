/* ═══════════════════════════════════════════════════════════════════════
   ALYAN WEBPANEL — Frontend Engine (app.js)
   Left 50% Live Fire Sidebar · 9 Animated SVG Logos · Flame Launcher
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ─── 9 Custom Animated Sidebar Logos ─── */
  const NAV_ICONS = {
    // 1. Core: Outer dots grow while center circle shrinks -> center circle grows while outer dots shrink
    core: `<svg viewBox="0 0 24 24" class="ico-core" fill="currentColor">
      <circle class="c-inner" cx="12" cy="12" r="3.7"/>
      <circle class="c-dot" cx="12" cy="3.2" r="1.45"/>
      <circle class="c-dot" cx="18.2" cy="5.8" r="1.35"/>
      <circle class="c-dot" cx="20.8" cy="12" r="1.45"/>
      <circle class="c-dot" cx="18.2" cy="18.2" r="1.35"/>
      <circle class="c-dot" cx="12" cy="20.8" r="1.45"/>
      <circle class="c-dot" cx="5.8" cy="18.2" r="1.35"/>
      <circle class="c-dot" cx="3.2" cy="12" r="1.45"/>
      <circle class="c-dot" cx="5.8" cy="5.8" r="1.35"/>
    </svg>`,

    // 2. SSH Accounts: Animated SSH Console (> sliding + _ blinking + tunnel arc pulsing)
    ssh: `<svg viewBox="0 0 24 24" class="ico-ssh" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <rect class="ssh-wave" x="2.5" y="4" width="19" height="16" rx="3.5"/>
      <path class="ssh-chev" d="M6.8 9.5l3.2 2.5-3.2 2.5"/>
      <line class="ssh-cur" x1="12.2" y1="14.5" x2="16.8" y2="14.5"/>
    </svg>`,

    // 3. Xray: Electric Lightning Bolt with flash & spark arcs
    xray: `<svg viewBox="0 0 24 24" class="ico-xray" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path class="bolt-main" fill="currentColor" fill-opacity=".22" d="M13.2 2.2L4.8 13.4h6.3l-1.1 8.4 9.2-11.2h-6.3l.3-8.4z"/>
      <path class="bolt-arc" d="M3 7l2-1.5M20.5 16.5L18.5 18"/>
    </svg>`,

    // 4. Engine: Rotating 8-tooth precision gear + pulsing inner hub
    engine: `<svg viewBox="0 0 24 24" class="ico-engine" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
      <g class="eng-gear">
        <path d="M12 2.3v2.1M12 19.6v2.1M2.3 12h2.1M19.6 12h2.1M5.1 5.1l1.5 1.5M17.4 17.4l1.5 1.5M18.9 5.1l-1.5 1.5M6.6 17.4l-1.5 1.5"/>
        <circle cx="12" cy="12" r="6.8"/>
      </g>
      <circle class="eng-hub" cx="12" cy="12" r="2.5" fill="currentColor"/>
    </svg>`,

    // 5. VPS Info: Live flowing ECG wave inside server monitor + beacon
    vps: `<svg viewBox="0 0 24 24" class="ico-vps" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2.5" y="3.5" width="19" height="14" rx="2.8"/>
      <path class="vps-wave" d="M5.5 11h3l2-3.8 2.8 7.2 2.1-3.4h3.1"/>
      <line x1="8.5" y1="20.5" x2="15.5" y2="20.5"/>
      <circle class="vps-dot" cx="18.5" cy="6.5" r="1.1" fill="currentColor" stroke="none"/>
    </svg>`,

    // 6. Settings: 3 vertical rails with animated gliding slider knobs
    settings: `<svg viewBox="0 0 24 24" class="ico-settings" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
      <line x1="5" y1="3.5" x2="5" y2="20.5"/>
      <line x1="12" y1="3.5" x2="12" y2="20.5"/>
      <line x1="19" y1="3.5" x2="19" y2="20.5"/>
      <circle class="sl-k1" cx="5" cy="12" r="2.3" fill="#0f0d12"/>
      <circle class="sl-k2" cx="12" cy="12" r="2.3" fill="#0f0d12"/>
      <circle class="sl-k3" cx="19" cy="12" r="2.3" fill="#0f0d12"/>
    </svg>`,

    // 7. Admins: Breathing armor shield + glowing check crest
    admins: `<svg viewBox="0 0 24 24" class="ico-admins" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path class="adm-shield" d="M12 2.4l7.8 3.6v5.8c0 5.2-3.3 8.9-7.8 9.8-4.5-.9-7.8-4.6-7.8-9.8V6L12 2.4z"/>
      <path class="adm-check" d="M8.8 12.2l2.2 2.2 4.4-4.5"/>
    </svg>`,

    // 8. Telegram: Official paper-plane logo gliding in flight + trail
    telegram: `<svg viewBox="0 0 24 24" class="ico-tg" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
      <g class="tg-plane">
        <path fill="currentColor" fill-opacity=".2" d="M21.4 3.6L2.7 10.9l6.2 2.3 2.4 6.3 3.4-3.9 4.5 3.3 2.2-15.3z"/>
        <path d="M8.9 13.2l12.5-9.6-7.3 11.7"/>
      </g>
      <path class="tg-trail" d="M2.5 17.5l3-1.2M4.5 20.5l2.4-1"/>
    </svg>`,

    // 9. List: Sequential 1-2-3 cascading bullet + bar rows
    list: `<svg viewBox="0 0 24 24" class="ico-list" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <g class="l-r1"><circle cx="4.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/><line x1="8.5" y1="6.5" x2="20" y2="6.5"/></g>
      <g class="l-r2"><circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none"/><line x1="8.5" y1="12" x2="20" y2="12"/></g>
      <g class="l-r3"><circle cx="4.5" cy="17.5" r="1.2" fill="currentColor" stroke="none"/><line x1="8.5" y1="17.5" x2="20" y2="17.5"/></g>
    </svg>`,

    // 10. Chat Support: Flame-style speech bubble with 3 waving support dots
    chat: `<svg viewBox="0 0 24 24" class="ico-chat" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path fill="currentColor" fill-opacity=".18" d="M12 3.5c-5.2 0-9.4 3.6-9.4 8 0 2.2 1 4.2 2.7 5.7L4 21l4.4-1.6c1.1.4 2.3.6 3.6.6 5.2 0 9.4-3.6 9.4-8s-4.2-8.5-9.4-8.5z"/>
      <circle class="cd-1" cx="8.6" cy="11.6" r="1.15" fill="currentColor" stroke="none"/>
      <circle class="cd-2" cx="12" cy="11.6" r="1.15" fill="currentColor" stroke="none"/>
      <circle class="cd-3" cx="15.4" cy="11.6" r="1.15" fill="currentColor" stroke="none"/>
    </svg>`,

    // 11. ZiVPN UDP: High-speed UDP pulse rings & tunnel core
    zivpn: `<svg viewBox="0 0 24 24" class="ico-zivpn" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4.8 18.2A9.5 9.5 0 0 1 4.8 5.8M19.2 5.8a9.5 9.5 0 0 1 0 12.4"/>
      <path d="M8.1 15.2a5.2 5.2 0 0 1 0-6.4M15.9 8.8a5.2 5.2 0 0 1 0 6.4"/>
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>
    </svg>`,

    // 12. Security: Animated Geo-Firewall shield & radar lock
    security: `<svg viewBox="0 0 24 24" class="ico-sec" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path fill="currentColor" fill-opacity=".14" d="M12 2.4l7.6 3.5v5.6c0 5.1-3.2 8.8-7.6 9.9-4.4-1.1-7.6-4.8-7.6-9.9V5.9L12 2.4z"/>
      <circle class="sec-ring" cx="12" cy="11.5" r="3.4"/>
      <circle cx="12" cy="11.5" r="1.2" fill="currentColor" stroke="none"/>
    </svg>`,

    // 13. Banner: Animated SSH Handshake Banner card
    banner: `<svg viewBox="0 0 24 24" class="ico-banner" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <rect fill="currentColor" fill-opacity=".14" x="2.5" y="4" width="19" height="16" rx="3"/>
      <path class="bn-ln1" d="M6.5 9h7"/>
      <path class="bn-ln2" d="M6.5 13.5h11"/>
      <circle class="bn-dot" cx="17.5" cy="9" r="1.4" fill="currentColor" stroke="none"/>
    </svg>`
  };

  /* ─── General UI Action Icons ─── */
  const ICONS = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    core: NAV_ICONS.core,
    tunnel: NAV_ICONS.ssh,
    bolt: NAV_ICONS.xray,
    engine: NAV_ICONS.engine,
    chart: NAV_ICONS.vps,
    sliders: NAV_ICONS.settings,
    shield: NAV_ICONS.admins,
    send: NAV_ICONS.telegram,
    list: NAV_ICONS.list,
    chat: NAV_ICONS.chat,
    zivpn: NAV_ICONS.zivpn,
    security: NAV_ICONS.security,
    banner: NAV_ICONS.banner,
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 5v14M5 12h14"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.7 4.4A9 9 0 0 0 20.5 15"/></svg>',
    terminal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M21 2l-2 2m-7.6 7.6a6.5 6.5 0 1 1-5.3-5.3L15 2h6v6l-3.9 3.9z"/></svg>',
    power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'
  };
  const ic = (k) => ICONS[k] || ICONS.core;

  /* ─── Pure SVG 6-Corner Hexagon Avatar (100% immune to square CSS glitch) ─── */
  function hexAvatar(label, active = true) {
    return `<div class="hexav ${active ? '' : 'ash'}" aria-hidden="true">
      <svg viewBox="0 0 46 50" class="hexav-svg">
        <polygon points="23,2 43,13.5 43,36.5 23,48 3,36.5 3,13.5"
          fill="${active ? 'url(#gFlame)' : '#25232d'}"
          stroke="${active ? 'rgba(255,196,60,.65)' : 'rgba(255,255,255,.14)'}"
          stroke-width="1.8" stroke-linejoin="round"/>
        <text x="23" y="25.5" text-anchor="middle" dominant-baseline="central"
          fill="${active ? '#1a0500' : '#a8a2b0'}" font-weight="800" font-size="15.5">${esc(label)}</text>
      </svg>
    </div>`;
  }

  /* ─── Nano-Particle Disintegration & Fade Effect on User Delete ─── */
  function nanoDisintegrate(cardEl) {
    return new Promise((resolve) => {
      if (!cardEl || cardEl.dataset.disintegrating) { resolve(); return; }
      cardEl.dataset.disintegrating = '1';
      cardEl.classList.add('is-disintegrating');

      const rect = cardEl.getBoundingClientRect();
      const pad = 95;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = rect.width + pad * 2;
      const ch = rect.height + pad * 2;

      const cv = document.createElement('canvas');
      cv.className = 'nano-fx-canvas';
      cv.style.left = `${rect.left - pad}px`;
      cv.style.top = `${rect.top - pad}px`;
      cv.style.width = `${cw}px`;
      cv.style.height = `${ch}px`;
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
      document.body.appendChild(cv);

      const ctx = cv.getContext('2d');
      ctx.scale(dpr, dpr);

      const palette = ['#ff2d2d', '#ff5a00', '#ffb000', '#ffd36b', '#fff1d0', '#dcd6e6', '#8a8396'];
      const count = 480;
      const parts = [];
      for (let i = 0; i < count; i++) {
        const rx = Math.random() * rect.width;
        const ry = Math.random() * rect.height;
        const delay = Math.min(0.84, (rx / Math.max(1, rect.width)) * 0.48 + (ry / Math.max(1, rect.height)) * 0.22 + Math.random() * 0.14);
        parts.push({
          x0: pad + rx,
          y0: pad + ry,
          vx: 30 + Math.random() * 76,
          vy: -(24 + Math.random() * 74),
          r: 0.9 + Math.random() * 1.85,
          delay,
          life: 0.34 + Math.random() * 0.24,
          phase: Math.random() * Math.PI * 2,
          amp: 6 + Math.random() * 13,
          color: palette[(Math.random() * palette.length) | 0],
          glow: Math.random() < 0.28
        });
      }

      const cardDuration = 680;
      const totalDuration = 1080;
      const t0 = performance.now();
      let resolved = false;

      const frame = (now) => {
        const elapsed = now - t0;
        const cardProg = Math.min(1, elapsed / cardDuration);
        const totalProg = Math.min(1, elapsed / totalDuration);

        // Erode card along a sweeping diagonal wavefront as nano-particles detach
        if (cardProg < 1) {
          const edge = -26 + cardProg * 154;
          const mask = `linear-gradient(118deg, transparent ${edge - 18}%, rgba(0,0,0,0.35) ${edge}%, #000 ${edge + 18}%)`;
          cardEl.style.webkitMaskImage = mask;
          cardEl.style.maskImage = mask;
          cardEl.style.transform = `translate3d(${(cardProg * 7).toFixed(1)}px, ${(-cardProg * 5).toFixed(1)}px, 0) scale(${(1 - cardProg * 0.025).toFixed(3)})`;
          cardEl.style.opacity = String(Math.max(0, 1 - Math.pow(cardProg, 2.4)));
        } else if (!resolved) {
          cardEl.style.opacity = '0';
          resolved = true;
          resolve();
        }

        ctx.clearRect(0, 0, cw, ch);
        for (let i = 0; i < count; i++) {
          const p = parts[i];
          if (totalProg < p.delay) continue;
          const u = (totalProg - p.delay) / p.life;
          if (u >= 1) continue;
          const ease = 1 - Math.pow(1 - u, 2);
          const x = p.x0 + p.vx * ease + Math.sin(u * 6.5 + p.phase) * p.amp * u;
          const y = p.y0 + p.vy * ease + Math.cos(u * 5.2 + p.phase) * (p.amp * 0.55) * u;
          const alpha = u < 0.16 ? (u / 0.16) : Math.pow(1 - (u - 0.16) / 0.84, 1.55);
          const radius = p.r * (1 - u * 0.35);

          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          if (p.glow) {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
            ctx.globalAlpha *= 0.24;
            ctx.fill();
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          }
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (elapsed < totalDuration) {
          requestAnimationFrame(frame);
        } else {
          if (!resolved) resolve();
          cv.remove();
        }
      };

      requestAnimationFrame(frame);
    });
  }

  /* ─── Real Procedural Moving Fire Engine (for Sidebar 50% Fire & Flame Launcher) ─── */
  const FIRE_PAL = (() => {
    const p = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      if (i > 12) {
        r = Math.min(255, (i - 12) * 3.1);
        g = i > 78 ? Math.min(255, (i - 78) * 2.25) : 0;
        b = i > 195 ? Math.min(255, (i - 195) * 3.8) : 0;
        a = Math.min(255, i * 2.1);
      }
      p[i * 4] = r; p[i * 4 + 1] = g; p[i * 4 + 2] = b; p[i * 4 + 3] = a;
    }
    return p;
  })();

  function attachRealFire(canvas, opts = {}) {
    if (!canvas) return () => {};
    if (canvas._stopFire) canvas._stopFire();
    const W = opts.w || 68;
    const H = opts.h || 150;
    const coolMax = opts.cool || 3.4;
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const octx = off.getContext('2d');
    const img = octx.createImageData(W, H);
    const heat = new Float32Array(W * H);
    const ctx = canvas.getContext('2d');
    let raf = 0, t = 0, lastFrame = 0;

    const tick = (now = 0) => {
      if (!canvas.isConnected) return;
      raf = requestAnimationFrame(tick);
      if (document.hidden || (now - lastFrame) < 32) return;
      lastFrame = now;
      t += 0.13;
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = Math.max(32, canvas.clientWidth);
        canvas.height = Math.max(24, canvas.clientHeight);
      }
      // Seed bottom 2 rows with turbulent flame fuel
      for (let x = 0; x < W; x++) {
        const wave = Math.sin(x * 0.32 + t * 2.1) * 28 + Math.cos(x * 0.7 - t * 3.2) * 22;
        const val = Math.max(120, Math.min(255, 222 + wave + (Math.random() * 44 - 22)));
        heat[(H - 1) * W + x] = val;
        heat[(H - 2) * W + x] = val * 0.96;
      }
      // Convect heat upward with flickering wind & cooling
      for (let y = 0; y < H - 2; y++) {
        for (let x = 0; x < W; x++) {
          const xl = x > 0 ? x - 1 : 0;
          const xr = x < W - 1 ? x + 1 : W - 1;
          const y1 = (y + 1) * W, y2 = Math.min(H - 1, y + 2) * W;
          const avg = (heat[y1 + xl] + heat[y1 + x] * 2 + heat[y1 + xr] + heat[y2 + x]) * 0.2;
          const decay = Math.random() * coolMax + (y < H * 0.35 ? 1.1 : 0.25);
          heat[y * W + x] = Math.max(0, avg - decay);
        }
      }
      const d = img.data;
      for (let i = 0; i < W * H; i++) {
        const c = (heat[i] | 0) * 4;
        const p = i * 4;
        d[p] = FIRE_PAL[c]; d[p + 1] = FIRE_PAL[c + 1]; d[p + 2] = FIRE_PAL[c + 2]; d[p + 3] = FIRE_PAL[c + 3];
      }
      octx.putImageData(img, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
    };
    raf = requestAnimationFrame(tick);
    canvas._stopFire = () => cancelAnimationFrame(raf);
    return canvas._stopFire;
  }

  /* ─── GPU WebGL Blue-Core Torch Blaze + Rising Ember Sparks (Sidebar Menu) ─── */
  function attachRealisticSidebarFire(glCanvas, sparkCanvas) {
    if (!glCanvas) return () => {};
    if (glCanvas._stopFire) glCanvas._stopFire();

    const gl = glCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) {
      return attachRealFire(glCanvas, { w: 68, h: 150, cool: 3.3 });
    }

    const vsSrc = `
      attribute vec2 a_pos;
      varying vec2 v_uv;
      void main() {
        v_uv = a_pos * 0.5 + 0.5;
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;
    const fsSrc = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      varying vec2 v_uv;
      uniform float u_time;
      uniform vec2 u_res;

      vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

      // Isotropic 2D Simplex noise: eliminates mobile float-precision & axis-aligned horizontal lines
      float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod289(i);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
        m = m * m;
        m = m * m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
        vec3 g;
        g.x = a0.x * x0.x + h.x * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 0.5 + 0.5 * (130.0 * dot(m, g));
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.50;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        p = rot * p;
        for (int i = 0; i < 5; i++) {
          v += amp * snoise(p);
          p = rot * p * 2.03 + vec2(3.1, 7.7);
          amp *= 0.5;
        }
        return clamp(v, 0.0, 1.0);
      }

      void main() {
        vec2 uv = v_uv;
        float aspect = u_res.x / max(1.0, u_res.y);
        float x = (uv.x - 0.5) * aspect * 4.2;
        float y = uv.y;
        float t = u_time * 1.48;

        // Multi-scale isotropic warps + 2D swirl (zero horizontal bands)
        vec2 q = vec2(fbm(vec2(x * 1.15, y * 2.15 - t * 0.88)),
                      fbm(vec2(x * 1.35 + 4.1, y * 2.45 - t * 1.18)));
        float swirl = sin(y * 7.2 - t * 3.1 + x * 2.6 + q.x * 5.2) * 0.13 * smoothstep(0.05, 0.75, y);
        vec2 warp = vec2(x + swirl + (q.x - 0.5) * 1.45, y * 2.85 - t * 1.48 + q.y * 1.25);

        float turb = fbm(warp * vec2(1.55, 1.05));
        float licks = fbm(vec2(x * 3.4 + q.y * 2.25 + swirl * 1.4, y * 5.0 - t * 2.20));
        float fineRaw = fbm(vec2(x * 6.4 - q.x * 2.7, y * 8.4 - t * 3.05));
        float veins = pow(1.0 - abs(fineRaw * 2.0 - 1.0), 1.65);
        float wisps = fbm(vec2(x * 9.8 + fineRaw * 2.0, y * 12.2 - t * 3.7));

        float flameNoise = turb * 0.45 + licks * 0.33 + veins * 0.14 + wisps * 0.08;

        float env = smoothstep(0.99, 0.02, y);
        float edgeFade = 1.0 - smoothstep(0.32, 1.05, abs(uv.x - 0.5) * (1.2 + y * 0.8));
        float intensity = (flameNoise * 1.42 + 0.19 * (1.0 - y)) * env * mix(0.75, 1.14, edgeFade);
        intensity -= (1.0 - licks) * 0.09 * smoothstep(0.18, 0.85, y);

        float heat = smoothstep(0.14, 0.90, intensity);
        vec3 deep = vec3(0.92, 0.06, 0.02);
        vec3 mid  = vec3(1.00, 0.46, 0.05);
        vec3 gold = vec3(1.00, 0.92, 0.44);
        vec3 hotWhite = vec3(1.00, 0.98, 0.86);
        vec3 blueCore = vec3(0.35, 0.74, 1.00);
        vec3 blueHot  = vec3(0.75, 0.94, 1.00);

        vec3 col = mix(deep, mid, smoothstep(0.10, 0.50, heat));
        col = mix(col, gold, smoothstep(0.44, 0.82, heat));
        float coreRibbons = smoothstep(0.66, 0.95, heat + veins * 0.18 - 0.08);
        col = mix(col, hotWhite, coreRibbons * 0.55);

        float blueZone = smoothstep(0.25, 0.0, y) * smoothstep(0.40, 0.88, heat);
        vec3 blueTint = mix(blueCore, blueHot, smoothstep(0.45, 0.92, veins + heat * 0.35));
        col = mix(col, blueTint, blueZone * 0.80);

        // Mobile-safe R2 sub-pixel dither + strict premultiplied alpha invariant (rgb <= alpha)
        float dither = (fract(dot(floor(gl_FragCoord.xy), vec2(0.754877666, 0.56984029))) - 0.5) * 0.008;
        float alpha = clamp(heat * 0.90 + dither * heat, 0.0, 1.0);
        col = clamp(col * 1.18, 0.0, 1.0);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `;

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      return attachRealFire(glCanvas, { w: 68, h: 150, cool: 3.3 });
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const locPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uRes = gl.getUniformLocation(prog, 'u_res');

    const sctx = sparkCanvas ? sparkCanvas.getContext('2d') : null;
    const sparks = Array.from({ length: 34 }, () => ({
      x: 0.10 + Math.random() * 0.80,
      y: 0.28 + Math.random() * 0.68,
      vx: (Math.random() - 0.5) * 0.0022,
      vy: 0.002 + Math.random() * 0.0046,
      r: 0.65 + Math.random() * 1.5,
      phase: Math.random() * 6.28,
      a: 0.34 + Math.random() * 0.56
    }));

    const resize = () => {
      const w = glCanvas.clientWidth || 256;
      const h = glCanvas.clientHeight || 720;
      const scale = 0.52;
      const gw = Math.max(132, Math.round(w * scale));
      const gh = Math.max(300, Math.round(h * scale));
      if (glCanvas.width !== gw) glCanvas.width = gw;
      if (glCanvas.height !== gh) glCanvas.height = gh;
      if (sparkCanvas) {
        if (sparkCanvas.width !== w) sparkCanvas.width = w;
        if (sparkCanvas.height !== h) sparkCanvas.height = h;
      }
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });
    let ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(resize);
      ro.observe(glCanvas);
    }

    let raf = 0;
    let lastSp = 0;
    let lastGl = 0;
    const t0 = performance.now();
    const sbEl = glCanvas.closest('.sidebar');

    const frame = (now) => {
      if (!glCanvas.isConnected) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden || (now - lastGl) < 33) return;
      if (sbEl && window.innerWidth <= 920 && !sbEl.classList.contains('open')) return;
      lastGl = now;

      const t = (now - t0) * 0.001;
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (sctx && sparkCanvas && (now - lastSp) >= 24) {
        lastSp = now;
        sctx.clearRect(0, 0, sparkCanvas.width, sparkCanvas.height);
        for (const p of sparks) {
          p.y -= p.vy;
          p.x += p.vx + Math.sin(t * 3.5 + p.phase) * 0.0011;
          if (p.y < 0.06) { p.y = 0.96; p.x = 0.14 + Math.random() * 0.72; }
          const fade = Math.min(1, p.y * 2.2) * Math.min(1, (1.0 - p.y) * 5.0 + 0.3);
          const sx = p.x * sparkCanvas.width;
          const sy = p.y * sparkCanvas.height;
          const tail = Math.min(10, p.vy * 1650);
          const col = p.r > 1.65 ? '#fff3c4' : (p.r > 1.15 ? '#ffe082' : '#ff7a18');

          sctx.globalAlpha = p.a * fade * 0.28;
          sctx.fillStyle = '#ff6a00';
          sctx.beginPath();
          sctx.arc(sx, sy, p.r * 2.2, 0, Math.PI * 2);
          sctx.fill();

          sctx.globalAlpha = p.a * fade * 0.55;
          sctx.strokeStyle = col;
          sctx.lineWidth = Math.max(0.8, p.r * 0.85);
          sctx.beginPath();
          sctx.moveTo(sx, sy);
          sctx.lineTo(sx - p.vx * 1400, sy + tail);
          sctx.stroke();

          sctx.globalAlpha = p.a * fade * 0.90;
          sctx.fillStyle = col;
          sctx.beginPath();
          sctx.arc(sx, sy, p.r, 0, Math.PI * 2);
          sctx.fill();
        }
        sctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(frame);
    glCanvas._stopFire = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      if (ro) ro.disconnect();
    };
    return glCanvas._stopFire;
  }

  /* ─── Formatting & QR Helpers ─── */
  const fmtBytes = (b) => {
    const n = Math.max(0, Number(b) || 0);
    if (n < 1024) return Math.round(n) + ' B';
    const u = ['KB', 'MB', 'GB', 'TB'];
    let i = -1, v = n;
    do { v /= 1024; i++; } while (v >= 1024 && i < u.length - 1);
    return v.toFixed(2) + ' ' + u[i];
  };
  const fmtDecBytes = (b) => {
    const n = Math.max(0, Number(b) || 0);
    if (n < 1000) return Math.round(n) + ' B';
    const u = ['KB', 'MB', 'GB', 'TB'];
    let i = -1, v = n;
    do { v /= 1000; i++; } while (v >= 1000 && i < u.length - 1);
    return (i >= 2 ? v.toFixed(2) : v.toFixed(1)) + ' ' + u[i];
  };
  const fmtDecNumUnit = (b) => {
    const n = Math.max(0, Number(b) || 0);
    if (n < 1000000000) return { val: (n / 1000000).toFixed(1), unit: 'MB' };
    if (n < 1000000000000) return { val: (n / 1000000000).toFixed(1), unit: 'GB' };
    return { val: (n / 1000000000000).toFixed(2), unit: 'TB' };
  };
  const fmtCapStr = (gb) => {
    const v = Math.max(0, Number(gb) || 0);
    if (v <= 0) return 'Unlim';
    if (v >= 1000) return +(v / 1000).toFixed(2) + ' TB';
    return +v.toFixed(1) + ' GB';
  };
  const extractBwMeta = (d) => {
    const bw = (d && (d.vps_bw || (d.cfg && d.cfg.vps_bw))) || {};
    const limitGb = Math.max(0, Number(bw.limit_gb) || 0);
    const limitBytes = limitGb > 0 ? Math.round(limitGb * 1000000000) : 0;
    const mode = bw.mode === 'both' ? 'both' : 'tx';
    const cycleRx = Number(bw.cycle_rx ?? d?.rx_total ?? 0);
    const cycleTx = Number(bw.cycle_tx ?? d?.tx_total ?? 0);
    const usedBytes = Number(bw.used_bytes ?? (mode === 'tx' ? cycleTx : (cycleRx + cycleTx)));
    const pct = limitBytes > 0 ? Math.min(999, (usedBytes / limitBytes) * 100) : 0;
    const remBytes = limitBytes > 0 ? Math.max(0, limitBytes - usedBytes) : 0;
    const allTotal = Number(bw.all_rx || 0) + Number(bw.all_tx || 0);
    const bootTotal = Number(bw.boot_rx ?? d?.rx_total ?? 0) + Number(bw.boot_tx ?? d?.tx_total ?? 0);
    return {
      limitGb, limitBytes, mode,
      resetDay: Number(bw.reset_day || 1),
      daysLeft: Number(bw.days_left ?? 30),
      cycleRx, cycleTx, usedBytes, pct, remBytes,
      allTotal: allTotal > 0 ? allTotal : (cycleRx + cycleTx),
      bootTotal,
      capped: Boolean(bw.capped),
    };
  };
  const fmtRate = (bps) => fmtBytes(bps) + '/s';
  const fmtSpeed = (bps) => {
    const n = Math.max(0, Number(bps) || 0);
    if (n <= 0) return '—';
    const mbps = (n * 8) / 1000000;
    if (mbps >= 1) return mbps.toFixed(1) + ' Mbps';
    return Math.max(1, Math.round(n / 1024)) + ' KB/s';
  };
  const randHex = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const makeUuid = () => `${randHex(8)}-${randHex(4)}-4${randHex(3)}-${['8','9','a','b'][Math.floor(Math.random()*4)]}${randHex(3)}-${randHex(12)}`;
  const daysFromNow = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const daysLeft = (iso) => Math.max(0, Math.ceil((new Date(iso + 'T23:59:59').getTime() - Date.now()) / 86400000));
  const fmtTrialLeft = (trialExp) => {
    const sec = Math.max(0, Number(trialExp || 0) - Math.floor(Date.now() / 1000));
    if (sec <= 0) return 'expiring';
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m`;
    return `${sec}s`;
  };
  const fmtLastOnline = (ts) => {
    const t = Number(ts || 0);
    if (!t || t <= 0) return 'Never';
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - t);
    if (diff < 10) return 'just now';
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };
  const lastOnlineHtml = (ts, onlineCnt, isDis) => {
    const liveNow = !isDis && onlineCnt > 0;
    const t = Number(ts || 0);
    if (liveNow) {
      return `<div class="acc-last is-live" title="Currently active"><i class="dot lit"></i><span>Online <b>now</b></span></div>`;
    }
    if (!t || t <= 0) {
      return `<div class="acc-last is-never" title="No connection recorded yet"><i class="dot"></i><span>Last online <b>Never</b></span></div>`;
    }
    const exactTitle = new Date(t * 1000).toLocaleString();
    return `<div class="acc-last" title="Last seen: ${esc(exactTitle)}"><i class="dot"></i><span>Last online <b>${esc(fmtLastOnline(t))}</b></span></div>`;
  };
  const fmtCapMbps = (v) => {
    const n = Number(v || 0);
    if (!n || n <= 0) return 'Unlimited';
    return `${Number.isInteger(n) ? n : Number(n.toFixed(2))}Mbps`;
  };
  const speedCapBadgeHtml = (u) => {
    const n = Number(u && u.speed_limit ? u.speed_limit : 0);
    return n > 0 ? `<span class="pill cap" title="Download Speed Cap">Cap:${fmtCapMbps(n)}</span>` : '';
  };

  function renderQrSvg(text) {
    const N = 29;
    const m = Array.from({ length: N }, () => Array(N).fill(null));
    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
        const on = (r >= 0 && r <= 6 && c >= 0 && c <= 6) && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        m[rr][cc] = on ? 1 : 0;
      }
    };
    finder(0, 0); finder(0, N - 7); finder(N - 7, 0);
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) m[N - 7 + r][N - 7 + c] = (Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0)) ? 1 : 0;
    for (let i = 8; i < N - 8; i++) { m[6][i] = (i % 2 === 0) ? 1 : 0; m[i][6] = (i % 2 === 0) ? 1 : 0; }
    let h = 2166136261 >>> 0;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    let s = h || 1337, k = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (m[r][c] === null) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      m[r][c] = ((s >>> 0) ^ ((text.charCodeAt(k % text.length) || 65) >> (k % 7))) & 1; k++;
    }
    let paths = '';
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (m[r][c]) paths += `M${c + 2},${r + 2}h1v1h-1z`;
    return `<svg viewBox="0 0 ${N + 4} ${N + 4}" shape-rendering="crispEdges"><rect width="${N + 4}" height="${N + 4}" fill="#fff"/><path d="${paths}" fill="#0c0b10"/></svg>`;
  }

  function buildSubUrl(u, cfg) {
    if (!u || !u.sub_token) return '';
    const d = (cfg && cfg.domain) || location.hostname;
    return `https://${d}/sub/${u.sub_token}`;
  }
  function showSubSheet(u, protoLabel) {
    const subUrl = buildSubUrl(u, STATE.cfg);
    if (!subUrl) return;
    openSheet(u.username, `${protoLabel} · SUBSCRIPTION LINK`, `
      <div class="stack">
        <div class="link-row" style="border-color:rgba(255,106,0,.38);background:rgba(255,90,0,.07)">
          <div style="min-width:0">
            <b>${esc(u.username)} <span class="muted tiny">(${esc(protoLabel)})</span></b>
            <code>${esc(subUrl)}</code>
          </div>
          <a class="icon-btn sm" title="Open Status Page" href="${esc(subUrl)}" target="_blank" rel="noopener">${ic('globe')}</a>
          <button class="icon-btn sm" type="button" title="Copy Full Subscription Link" id="subCopyIcon">${ic('copy')}</button>
        </div>
        <div class="foot">
          <button type="button" class="btn" id="subCloseBtn">Close</button>
          <button type="button" class="btn btn-flame" id="subCopyFullBtn">${ic('copy')}<span>Copy Subscription Link</span></button>
        </div>
      </div>`);
    $('#subCloseBtn').onclick = closeSheet;
    $('#subCopyIcon').onclick = () => copyText(subUrl, 'Full subscription link copied');
    $('#subCopyFullBtn').onclick = () => copyText(subUrl, 'Full subscription link copied');
  }
  function openTrialForm(kind = 'ssh', proto = 'vless', onCreated = null) {
    if (STATE.me && STATE.me.role === 'viewer') return;
    const isSsh = kind === 'ssh';
    const isMtp = kind === 'mtproto';
    const isZiv = kind === 'zivpn';
    const randTag = randHex(4);
    const defUser = `trial_${randTag}`;
    const defPass = randHex(6);
    const presets = [
      { label: '5 min', val: 5, unit: 'min' },
      { label: '15 min', val: 15, unit: 'min' },
      { label: '30 min', val: 30, unit: 'min' },
      { label: '1 hr', val: 1, unit: 'hr' },
      { label: '3 hr', val: 3, unit: 'hr' },
      { label: '10 hr', val: 10, unit: 'hr' },
      { label: '24 hr', val: 24, unit: 'hr' }
    ];
    openSheet(
      isSsh ? 'Create SSH Quick Trial' : (isMtp ? 'Create MTProto Quick Trial' : (isZiv ? 'Create ZiVPN Quick Trial' : `Create ${proto.toUpperCase()} Quick Trial`)),
      'AUTO-DELETE TRIAL GENERATOR',
      `
      <form class="stack" id="trialForm" autocomplete="off">
        <div class="${isMtp ? 'stack' : 'row2'}">
          <label class="field"><span>Trial Username</span><input name="username" required pattern="[A-Za-z0-9_-]{1,31}" value="${defUser}" /></label>
          ${(isSsh || isZiv)
            ? `<label class="field"><span>Password</span><input name="password" required value="${defPass}" /></label>`
            : (isMtp ? '' : `<label class="field"><span>Protocol</span>
                <select name="proto">
                  <option value="vless" ${proto === 'vless' ? 'selected' : ''}>VLESS</option>
                  <option value="vmess" ${proto === 'vmess' ? 'selected' : ''}>VMess</option>
                  <option value="trojan" ${proto === 'trojan' ? 'selected' : ''}>Trojan</option>
                </select>
              </label>`)}
        </div>
        <div class="row2">
          <label class="field">
            <span>Duration Value (Custom)</span>
            <div class="stepper"><button type="button">−</button><input id="trDurVal" type="number" min="1" value="30" data-step="5" required /><button type="button">+</button></div>
          </label>
          <label class="field">
            <span>Unit</span>
            <select id="trDurUnit">
              <option value="min" selected>Minutes</option>
              <option value="hr">Hours</option>
            </select>
          </label>
        </div>
        <div class="chip-row" id="trPresetRow">
          ${presets.map(p => `<button type="button" class="chip-btn ${p.val === 30 && p.unit === 'min' ? 'on' : ''}" data-pv="${p.val}" data-pu="${p.unit}">${p.label}</button>`).join('')}
        </div>
        <div class="reset-banner" id="trPreviewBanner">${ic('bolt')}<span id="trPreviewTxt">Auto-deletes after 30 minutes</span></div>
        <div class="row2">
          <label class="field"><span>GB Limit (0=∞)</span><div class="stepper"><button type="button">−</button><input name="gb_limit" type="number" min="0" step="any" value="1" data-step="1"/><button type="button">+</button></div></label>
          <label class="field"><span>User Limit (0=∞)</span><div class="stepper"><button type="button">−</button><input name="ip_limit" type="number" min="0" value="1" data-step="1"/><button type="button">+</button></div></label>
        </div>
        <div class="foot">
          <button type="button" class="btn" id="trCancel">Cancel</button>
          <button type="submit" class="btn btn-flame" id="trSubmit">${ic('bolt')}<span>Create Trial</span></button>
        </div>
      </form>`
    );
    const sh = $('#sheet');
    bindSteppers(sh);
    const valInp = $('#trDurVal', sh);
    const unitSel = $('#trDurUnit', sh);
    const prevTxt = $('#trPreviewTxt', sh);

    const calcMinutes = () => {
      const v = Math.max(1, Math.round(Number(valInp.value || 1)));
      return unitSel.value === 'hr' ? v * 60 : v;
    };
    const syncPreview = () => {
      const mins = calcMinutes();
      const v = Math.max(1, Math.round(Number(valInp.value || 1)));
      const expAt = new Date(Date.now() + mins * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      prevTxt.innerHTML = `Auto-deletes after <b>${mins} min</b> (${v} ${unitSel.value === 'hr' ? 'hr' : 'min'}) · at <b>${expAt}</b>`;
      $$('.chip-btn', sh).forEach(c => {
        c.classList.toggle('on', Number(c.dataset.pv) === v && c.dataset.pu === unitSel.value);
      });
    };
    valInp.oninput = syncPreview;
    unitSel.onchange = syncPreview;
    $$('.stepper button', sh).forEach(b => b.addEventListener('click', () => setTimeout(syncPreview, 0)));
    $$('.chip-btn', sh).forEach(c => {
      c.onclick = () => {
        valInp.value = c.dataset.pv;
        unitSel.value = c.dataset.pu;
        syncPreview();
      };
    });
    syncPreview();
    $('#trCancel', sh).onclick = closeSheet;
    $('#trialForm', sh).onsubmit = async (e) => {
      e.preventDefault();
      const subBtn = $('#trSubmit', sh);
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.trial_minutes = calcMinutes();
      fd.days = 1;
      subBtn.disabled = true;
      subBtn.textContent = 'Creating...';
      try {
        if (isSsh) {
          const r = await api('/ssh', { method: 'POST', body: fd });
          toast(`Trial SSH ${r.item.username} created (${fd.trial_minutes}m)`);
          if (onCreated) onCreated();
          showSshTicket(r.item);
        } else if (isMtp) {
          const r = await api('/mtproto', { method: 'POST', body: fd });
          toast(`Trial MTProto ${r.item.username} created (${fd.trial_minutes}m)`);
          if (onCreated) onCreated();
          showMtprotoLinks(r.item);
        } else if (isZiv) {
          const r = await api('/zivpn', { method: 'POST', body: fd });
          toast(`Trial ZiVPN ${r.item.username} created (${fd.trial_minutes}m)`);
          if (onCreated) onCreated();
          showZivpnTicket(r.item, r.cfg && r.cfg.zivpn);
        } else {
          const r = await api('/xray', { method: 'POST', body: fd });
          STATE.xrayProto = r.item.proto;
          toast(`Trial ${r.item.proto.toUpperCase()} ${r.item.username} created (${fd.trial_minutes}m)`);
          if (onCreated) onCreated();
          showXrayLinks(r.item);
        }
      } catch (err) {
        toast(err.message, 'err');
        subBtn.disabled = false;
        subBtn.innerHTML = `${ic('bolt')}<span>Create Trial</span>`;
      }
    };
  }
  function buildSshPayload(domain) {
    return `GET /alyan HTTP/1.1[crlf]Host: ${domain}[crlf]Upgrade: websocket[crlf]Connection: Upgrade[crlf][crlf]`;
  }
  function buildSshShareText(u, cfg) {
    const subUrl = buildSubUrl(u, cfg);
    return [
      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
      ' 🔥 ALYAN WEBPANEL — SSH ACCOUNT',
      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
      `👤 Username   : ${u.username}`,
      `🔑 Password   : ${u.password || '(hidden)'}`,
      `🌐 Host       : ${cfg.domain}`,
      `🛡️ SNI        : ${cfg.domain}`,
      `📅 Expiry     : ${u.expiry} (${daysLeft(u.expiry)}d)`,
      `📊 Data Limit : ${u.gb_limit > 0 ? u.gb_limit + ' GB' : 'Unlimited'}`,
      `📱 IP Limit   : ${u.ip_limit > 0 ? u.ip_limit : 'Unlimited'}`,
      `⚡ Speed Cap  : ${u.speed_limit > 0 ? fmtCapMbps(u.speed_limit) + ' (DL)' : 'Unlimited'}`,
      ...(subUrl ? [`🔗 Sub Page   : ${subUrl}`] : []),
      '────────── PORTS ───────────',
      '🖥️ SSH Direct : 22, 109, 143',
      '🔒 SSH SSL    : 443',
      '🌍 SSH WS     : 80  -> /alyan',
      '🔐 SSH WS SSL : 443 -> /alyan',
      '───────── LOCATION ─────────',
      `🏙️ Location   : ${cfg.location || 'Singapore'}`,
      '───────── PAYLOAD ──────────',
      buildSshPayload(cfg.domain),
      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
      `(Owner: ${u.owner || 'admin'})`
    ].join('\n');
  }

  function buildXrayLinks(u, cfg) {
    const d = cfg.domain, tag = encodeURIComponent(u.username);
    if (u.proto === 'vmess') {
      const mk = (port, tls, net, path) => 'vmess://' + btoa(JSON.stringify({ v: '2', ps: `Alyan-${u.username}-${tls ? 'TLS' : 'NTLS'}-${net.toUpperCase()}`, add: d, port: String(port), id: u.uuid, aid: '0', scy: 'auto', net, type: 'none', host: d, path, tls: tls ? 'tls' : '', sni: tls ? d : '' }));
      return [
        { name: 'VMess WS TLS (443)', uri: mk(443, true, 'ws', '/alyan-vmess') },
        { name: 'VMess WS HTTP (80)', uri: mk(80, false, 'ws', '/alyan-vmess') },
        { name: 'VMess gRPC TLS (443)', uri: mk(443, true, 'grpc', 'alyan-vmess-grpc') }
      ];
    }
    if (u.proto === 'trojan') return [
      { name: 'Trojan WS TLS (443)', uri: `trojan://${u.uuid}@${d}:443?path=%2Falyan-trojan&security=tls&host=${d}&type=ws&sni=${d}#Alyan-${tag}-WS-TLS` },
      { name: 'Trojan TCP TLS (443)', uri: `trojan://${u.uuid}@${d}:443?security=tls&type=tcp&sni=${d}#Alyan-${tag}-TCP` },
      { name: 'Trojan gRPC TLS (443)', uri: `trojan://${u.uuid}@${d}:443?mode=gun&security=tls&type=grpc&serviceName=alyan-trojan-grpc&sni=${d}#Alyan-${tag}-gRPC` }
    ];
    return [
      { name: 'VLESS WS Mux TLS (443) [Recommended]', uri: `vless://${u.uuid}@${d}:443?path=%2Falyan-vless&security=tls&encryption=none&host=${d}&type=ws&sni=${d}&mux=1#Alyan-${tag}-WS-MUX` },
      { name: 'VLESS WS TLS (443)', uri: `vless://${u.uuid}@${d}:443?path=%2Falyan-vless&security=tls&encryption=none&host=${d}&type=ws&sni=${d}#Alyan-${tag}-WS-TLS` },
      { name: 'VLESS WS HTTP (80)', uri: `vless://${u.uuid}@${d}:80?path=%2Falyan-vless&security=none&encryption=none&host=${d}&type=ws#Alyan-${tag}-WS-80` },
      { name: 'VLESS XHTTP TLS (443)', uri: `vless://${u.uuid}@${d}:443?path=%2Falyan-xhttp&security=tls&encryption=none&host=${d}&type=xhttp&sni=${d}#Alyan-${tag}-XHTTP` },
      { name: 'VLESS gRPC TLS (443)', uri: `vless://${u.uuid}@${d}:443?mode=gun&security=tls&encryption=none&type=grpc&serviceName=alyan-vless-grpc&sni=${d}#Alyan-${tag}-gRPC` }
    ];
  }

    /* ─── Demo State (used automatically when /api is offline) ─── */
  const DEMO = {
    active: false,
    me: { username: 'admin', role: 'super', max_accounts: 0, scope: 'all' },
    cfg: {
      domain: 'panel.alyan08.com',
      panel_port: 8443,
      ssl_days: 89,
      ip: '104.64.221.142',
      location: 'Singapore, SG',
      provider: 'Akamai Connected Cloud',
      os: 'Ubuntu 24.04.5 LTS',
      kernel: '6.8.0-51-generic (x86_64)',
      cpu_model: 'AMD EPYC 7713 64-Core · 2 vCPU',
      uptime: '6d 19h 42m',
      ws_path: '/alyan',
      banner: '<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font><br>\n<font color="#ff2d2d">🔥 <b>ALYAN FLAME NETWORK</b> 🔥</font><br>\n<font color="#ffc400">👑 <b>PREMIUM HIGH-SPEED SERVER</b> 👑</font><br>\n<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font><br>\n<font color="#a8a2b0">👤 Account :</font> <font color="#ffffff"><b>{{USERNAME}}</b></font> <font color="#22c55e">[{{STATUS}}]</font><br>\n<font color="#a8a2b0">📦 Data Left :</font> <font color="#ffc400"><b>{{DATA_LEFT}}</b></font> <font color="#6e6977">(Used: {{DATA_USED}})</font><br>\n<font color="#a8a2b0">⏳ Remaining :</font> <font color="#22c55e"><b>{{TIME_LEFT}}</b></font><br>\n<font color="#a8a2b0">📅 Expiry :</font> <font color="#38bdf8">{{EXPIRY_DATE}}</font><br>\n<font color="#a8a2b0">📱 Devices :</font> <font color="#ff7a00"><b>{{DEVICES}}</b></font><br>\n<font color="#a8a2b0">🌍 Location :</font> <font color="#ffffff">{{SERVER_LOC}}</font><br>\n<font color="#ff5a00">─────── ⚠️ RULES ⚠️ ───────</font><br>\n<font color="#ff4d4d">🚫 No Torrent · No DDoS · No Carding</font><br>\n<font color="#ff4d4d">🚫 Max Device Limit Strictly Enforced</font><br>\n<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font>',
      banner_static: "<font color='#ff2d2d'><b>⚡ ALYAN FLAME NETWORK ⚡</b></font><br><font color='#ffb000'>Ultra-Low Latency SSH · WS (/alyan) · TLS 1.3</font><br><font color='#9a94a6'>No Torrent · No Spam · Multi-Login Monitored</font>",
      banner_dynamic: true,
      bot: { enabled: true, token: '781204****:AAH9f_alyan_bot_secret', admin_id: '591031001', alerts: true }
    },
    ssh: [
      { username: 'Alyan', password: '1234', used_bytes: 19864223744, gb_limit: 50, ip_limit: 2, online: 2, ips: ['59.103.100.171', '39.42.88.19'], expiry: daysFromNow(29), status: 'active', owner: 'admin', dynamic_banner: true },
      { username: 'Basit', password: '5678', used_bytes: 227960422, gb_limit: 0, ip_limit: 0, online: 0, ips: [], expiry: daysFromNow(29), status: 'active', owner: 'admin', dynamic_banner: false },
      { username: 'ZainGaming', password: '9900', used_bytes: 8412009100, gb_limit: 20, ip_limit: 1, online: 1, ips: ['119.160.64.11'], expiry: daysFromNow(14), status: 'active', owner: 'reseller1', dynamic_banner: false }
    ],
    xray: [
      { username: 'AlyanVIP', proto: 'vless', uuid: '6fc812d1-2561-4b9e-9a44-89ef210a44c1', used_bytes: 1868310937, gb_limit: 100, ip_limit: 3, online: 1, ips: ['59.103.100.171'], expiry: daysFromNow(29), status: 'active', owner: 'admin' },
      { username: 'HamzaStream', proto: 'vmess', uuid: 'a91f44e0-7712-49d1-8112-30bc91a200e8', used_bytes: 5412008960, gb_limit: 0, ip_limit: 2, online: 0, ips: [], expiry: daysFromNow(21), status: 'active', owner: 'admin' },
      { username: 'TrojanPro', proto: 'trojan', uuid: 'd42e9911-62c0-4a80-b122-9f00bc1120aa', used_bytes: 912001024, gb_limit: 30, ip_limit: 1, online: 1, ips: ['182.185.12.44'], expiry: daysFromNow(10), status: 'active', owner: 'admin' }
    ],
    services: [
      { id: 'haproxy', name: 'HAProxy Flame Router', desc: 'Public 80 / 443 Multiplexer', status: 'running', boot: 'enabled', uptime: '6d 19h', mem: '18.4 MB', pid: 67966 },
      { id: 'nginx', name: 'Nginx Router & TLS', desc: 'ACME & Panel HTTPS', status: 'running', boot: 'enabled', uptime: '6d 19h', mem: '7.2 MB', pid: 67507 },
      { id: 'dropbear', name: 'Dropbear SSH', desc: 'Direct Tunnel Ports 109 / 143', status: 'running', boot: 'enabled', uptime: '6d 19h', mem: '1.1 MB', pid: 67060 },
      { id: 'alyan-wsd', name: 'Alyan WS-Proxy', desc: 'GET /alyan 101 + Real-IP Bridge', status: 'running', boot: 'enabled', uptime: '6d 19h', mem: '9.8 MB', pid: 67297 },
      { id: 'alyan-guard', name: 'Alyan Guard', desc: 'GB Quota · Expiry · IP Enforcer', status: 'running', boot: 'enabled', uptime: '6d 19h', mem: '11.2 MB', pid: 68115 },
      { id: 'alyan-bot', name: 'Telegram Bot', desc: 'Full User & Server Control', status: 'running', boot: 'enabled', uptime: '2d 11h', mem: '16.5 MB', pid: 69102 },
      { id: 'alyan-panel', name: 'Alyan Webpanel', desc: 'FastAPI Command Deck', status: 'running', boot: 'enabled', uptime: '6d 19h', mem: '28.1 MB', pid: 69447 }
    ],
    ports: [
      { port: 22, addr: '0.0.0.0', proc: 'sshd', scope: 'public', note: 'Admin & Direct SSH' },
      { port: 80, addr: '0.0.0.0', proc: 'haproxy', scope: 'public', note: 'Flame Router HTTP / WS' },
      { port: 443, addr: '0.0.0.0', proc: 'haproxy', scope: 'public', note: 'Flame Router TLS / Multiplex' },
      { port: 109, addr: '0.0.0.0', proc: 'dropbear', scope: 'public', note: 'Dropbear Direct SSH' },
      { port: 143, addr: '0.0.0.0', proc: 'dropbear', scope: 'public', note: 'Dropbear Direct SSH' },
      { port: 8443, addr: '0.0.0.0', proc: 'nginx', scope: 'public', note: 'Alyan Webpanel HTTPS' },
      { port: 2095, addr: '127.0.0.1', proc: 'alyan-wsd', scope: 'local', note: 'SSH-WS /alyan Bridge' },
      { port: 8880, addr: '127.0.0.1', proc: 'nginx', scope: 'local', note: 'Nginx ACME & Landing' },
      { port: 7700, addr: '127.0.0.1', proc: 'uvicorn', scope: 'local', note: 'Panel FastAPI Core' }
    ],
    admins: [
      { username: 'admin', role: 'super', max_accounts: 0, scope: 'all', accounts: 2, status: 'active', last_login: 'Just now · 59.103.100.171', created: '2026-10-24' },
      { username: 'reseller1', role: 'admin', max_accounts: 25, scope: 'own', accounts: 1, status: 'active', last_login: '3h ago · 119.160.64.11', created: '2026-10-27' },
      { username: 'monitor_view', role: 'viewer', max_accounts: 0, scope: 'all', accounts: 0, status: 'active', last_login: '1d ago · 39.42.88.19', created: '2026-10-28' }
    ],
    audit: [
      { time: '03:41:08', user: 'admin', action: 'ssh_create', detail: 'user=Alyan days=30 gb=50 ip=2 path=/alyan', ip: '59.103.100.171' },
      { time: '03:28:49', user: 'reseller1', action: 'ssh_create', detail: 'user=ZainGaming days=14 gb=20 ip=1', ip: '119.160.64.11' },
      { time: '03:15:02', user: 'admin', action: 'stack_repair', detail: 'Wire-Speed BBR+FQ + SSH-WS + SSL + HAProxy tuned', ip: '59.103.100.171' },
      { time: '02:59:30', user: 'admin', action: 'ssl_issue', detail: 'domain=panel.alyan08.com valid=89d', ip: 'local' }
    ],
    hist: {
      cpu: [11, 14, 12, 19, 24, 18, 15, 22, 17, 13, 16, 21, 19, 14, 18, 25, 20, 16, 15, 18],
      ram: [22, 22, 23, 23, 24, 24, 23, 25, 24, 24, 25, 25, 24, 24, 25, 26, 25, 25, 24, 25],
      rx:  [1.2, 2.4, 3.8, 5.1, 4.2, 6.8, 8.4, 7.1, 5.5, 9.2, 11.4, 8.0, 6.2, 7.9, 10.3, 12.6, 9.4, 8.1, 11.2, 9.8],
      tx:  [0.9, 1.8, 2.9, 4.4, 3.9, 5.2, 6.1, 5.8, 4.9, 7.4, 8.8, 6.5, 5.1, 6.4, 8.2, 9.7, 7.8, 6.9, 8.9, 7.6]
    }
  };

  function logDemo(action, detail) {
    DEMO.audit.unshift({ time: new Date().toTimeString().slice(0, 8), user: DEMO.me.username, action, detail, ip: 'preview' });
  }

  function demoOverview() {
    const cpu = Math.max(4, Math.min(92, Math.round((DEMO.hist.cpu.at(-1) || 18) + (Math.random() * 10 - 5))));
    const ram = Math.max(14, Math.min(88, Math.round((DEMO.hist.ram.at(-1) || 25) + (Math.random() * 2 - 1))));
    const rx = +(Math.max(0.4, (DEMO.hist.rx.at(-1) || 8) + (Math.random() * 4 - 2))).toFixed(2);
    const tx = +(Math.max(0.3, (DEMO.hist.tx.at(-1) || 6) + (Math.random() * 3 - 1.5))).toFixed(2);
    DEMO.hist.cpu.push(cpu); DEMO.hist.cpu.shift();
    DEMO.hist.ram.push(ram); DEMO.hist.ram.shift();
    DEMO.hist.rx.push(rx); DEMO.hist.rx.shift();
    DEMO.hist.tx.push(tx); DEMO.hist.tx.shift();
    return {
      cpu_pct: cpu, load: '0.18 · 0.24 · 0.19',
      ram_pct: ram, ram_used: 980 * 1048576, ram_total: 3910 * 1048576,
      disk_pct: 14, disk_used: 11.2 * 1073741824, disk_total: 80 * 1073741824,
      rx_bps: rx * 1048576 / 8, tx_bps: tx * 1048576 / 8,
      rx_total: 148.6 * 1073741824, tx_total: 139.2 * 1073741824,
      ssh_total: DEMO.ssh.length, ssh_online: DEMO.ssh.reduce((a, u) => a + (u.status === 'disabled' ? 0 : u.online), 0),
      xray_total: DEMO.xray.length, xray_online: 0, zivpn_total: 0, zivpn_online: 0,
      vps_bw: {
        limit_gb: 4000, mode: 'tx', reset_day: 1, days_left: 29,
        cycle_rx: 168430000000, cycle_tx: 164720000000,
        used_bytes: 164720000000, limit_bytes: 4000000000000, pct: 4.12,
        all_rx: 1180000000000, all_tx: 1170000000000,
        boot_rx: 25000000000, boot_tx: 24000000000, capped: false
      },
      services: DEMO.services, cfg: DEMO.cfg, hist: DEMO.hist
    };
  }

  let csrfToken = '';
  async function api(path, opts = {}) {
    const useDemo = Boolean(window.ALYAN_FORCE_DEMO || location.protocol === 'file:');
    if (!useDemo) {
      const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
      if (csrfToken && opts.method && opts.method !== 'GET') headers['X-CSRF-Token'] = csrfToken;
      const res = await fetch('/api' + path, {
        method: opts.method || 'GET',
        headers,
        cache: 'no-store',
        signal: opts.signal || undefined,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        credentials: 'same-origin'
      });
      if (res.status === 401 && path !== '/auth/login') {
        showLogin();
        const uerr = new Error('Session expired');
        uerr.httpStatus = 401;
        throw uerr;
      }
      const data = await res.json();
      if (!res.ok) {
        const herr = new Error(data.detail || data.error || 'Request failed');
        herr.httpStatus = res.status;
        throw herr;
      }
      if (data.csrf) csrfToken = data.csrf;
      return data;
    }
    DEMO.active = true;
    const b = opts.body || {};
    if (path === '/auth/me') return { user: DEMO.me, cfg: DEMO.cfg, demo: true };
    if (path === '/auth/login') { DEMO.me.username = b.username || 'admin'; logDemo('login', 'Interactive session'); return { user: DEMO.me, cfg: DEMO.cfg }; }
    if (path === '/auth/logout') return { ok: true };
    if (path === '/overview') return demoOverview();
    if (path === '/ssh' && (!opts.method || opts.method === 'GET')) return { items: DEMO.ssh, cfg: DEMO.cfg };
    if (path === '/ssh' && opts.method === 'POST') {
      if (DEMO.me.role === 'viewer') throw new Error('Viewer role is read-only');
      if (DEMO.ssh.some(u => u.username.toLowerCase() === b.username.toLowerCase())) throw new Error('Username already exists');
      const item = { username: b.username, password: b.password, used_bytes: 0, gb_limit: +b.gb_limit || 0, ip_limit: +b.ip_limit || 0, online: 0, ips: [], expiry: daysFromNow(+b.days || 30), status: 'active', owner: DEMO.me.username };
      DEMO.ssh.unshift(item); logDemo('ssh_create', `user=${item.username} days=${b.days} gb=${item.gb_limit} ip=${item.ip_limit}`);
      return { item, cfg: DEMO.cfg };
    }
    if (path.startsWith('/ssh/') && opts.method === 'PATCH') {
      const name = decodeURIComponent(path.slice(5));
      const u = DEMO.ssh.find(x => x.username === name);
      if (!u) throw new Error('Not found');
      if (b.days) u.expiry = daysFromNow(+b.days);
      if (b.gb_limit !== undefined) u.gb_limit = +b.gb_limit;
      if (b.ip_limit !== undefined) u.ip_limit = +b.ip_limit;
      if (b.reset_quota) u.used_bytes = 0;
      if (b.password) u.password = b.password;
      if (b.status) {
        u.status = b.status;
        if (b.status === 'disabled') { u.online = 0; u.ips = []; }
      }
      logDemo(b.status ? `ssh_${b.status}` : 'ssh_edit', `user=${name}`);
      return { item: u };
    }
    if (path.startsWith('/ssh/') && opts.method === 'DELETE') {
      const name = decodeURIComponent(path.slice(5));
      DEMO.ssh = DEMO.ssh.filter(x => x.username !== name);
      logDemo('ssh_delete', `user=${name}`);
      return { ok: true };
    }
    if (path === '/engine') return { services: DEMO.services, ports: DEMO.ports };
    if (path.startsWith('/service/')) {
      const [, , id, act] = path.split('/');
      const s = DEMO.services.find(x => x.id === id);
      if (act === 'logs') return { logs: `[${new Date().toISOString()}] systemd[1]: ${id}.service — Alyan Flame Engine active\n[${new Date().toISOString()}] ${id}: listening healthy · 0 errors · PROXY-v2 ready\n[${new Date().toISOString()}] ${id}: accepted 142 tunnel handshakes (path=/alyan)` };
      if (s) { s.status = act === 'stop' ? 'stopped' : 'running'; logDemo(`svc_${act}`, id); }
      if (id === 'all') DEMO.services.forEach(x => { x.status = 'running'; });
      return { ok: true, services: DEMO.services };
    }
    if (path === '/telemetry') return demoOverview();
    if (path === '/settings' && opts.method === 'POST') {
      if (b.domain) { DEMO.cfg.domain = b.domain.trim(); logDemo('domain_set', DEMO.cfg.domain); }
      if (b.panel_port) { DEMO.cfg.panel_port = +b.panel_port; const p = DEMO.ports.find(x => x.note.includes('Webpanel')); if (p) p.port = DEMO.cfg.panel_port; logDemo('port_set', `port=${DEMO.cfg.panel_port}`); }
      if (b.ssl_renew) { DEMO.cfg.ssl_days = 90; logDemo('ssl_renew', DEMO.cfg.domain); }
      if (b.banner !== undefined) { DEMO.cfg.banner = b.banner; logDemo('banner_set', `${b.banner.length} bytes`); }
      if (b.banner_dynamic !== undefined) { DEMO.cfg.banner_dynamic = Boolean(b.banner_dynamic); }
      if (b.bot) { Object.assign(DEMO.cfg.bot, b.bot); logDemo('bot_config', `enabled=${DEMO.cfg.bot.enabled}`); }
      if (b.new_username) { DEMO.me.username = b.new_username.trim(); logDemo('username_change', `user=${DEMO.me.username}`); }
      if (b.new_password) logDemo('password_change', `user=${DEMO.me.username}`);
      if (b.maint) logDemo('maintenance', b.maint);
      return { ok: true, cfg: DEMO.cfg };
    }
    if (path === '/admins' && (!opts.method || opts.method === 'GET')) return { items: DEMO.admins };
    if (path === '/admins' && opts.method === 'POST') {
      DEMO.admins.push({ username: b.username, role: b.role, max_accounts: +b.max_accounts || 0, scope: b.scope || 'own', accounts: 0, status: 'active', last_login: 'Never', created: new Date().toISOString().slice(0, 10) });
      logDemo('admin_create', `user=${b.username} role=${b.role}`);
      return { ok: true };
    }
    if (path.startsWith('/admins/') && opts.method === 'DELETE') {
      const u = decodeURIComponent(path.slice(8));
      if (u === 'admin') throw new Error('Primary Super Admin cannot be removed');
      DEMO.admins = DEMO.admins.filter(x => x.username !== u);
      logDemo('admin_delete', `user=${u}`);
      return { ok: true };
    }
    if (path === '/audit') return { items: DEMO.audit };
    return { ok: true };
  }

  /* ─── UI Shell & Helpers ─── */
  const STATE = {
    bay: 'core', me: null, cfg: null, searchSsh: '', searchXray: '', searchMtp: '', searchZivpn: '', searchAudit: '',
    xrayProto: 'vless', ipGeoFilter: {}, timer: null, secTimer: null, navToken: 0, navAbort: null,
    isAlive: (tok, bay) => tok === STATE.navToken && bay === STATE.bay
  };

  function toast(msg, kind = 'ok') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = `${ic(kind === 'ok' ? 'check' : 'alert')}<div>${esc(msg)}</div>`;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }
  async function copyText(txt, label = 'Copied to clipboard') {
    try { await navigator.clipboard.writeText(txt); }
    catch { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast(label, 'ok');
  }
  function openSheet(title, subtitle, bodyHtml) {
    const wrap = $('#sheetWrap'), sh = $('#sheet');
    sh.innerHTML = `<div class="sheet-h"><div><small>${esc(subtitle || 'ALYAN COMMAND')}</small><h3>${esc(title)}</h3></div><button class="icon-btn sm" id="sheetClose" type="button">${ic('x')}</button></div><div class="sheet-body">${bodyHtml}</div>`;
    wrap.hidden = false;
    $('#sheetClose', sh).onclick = closeSheet;
    sh.onclick = (e) => {
      const fbtn = e.target.closest('.ip-geo-fbtn[data-gk][data-cc]');
      if (!fbtn || fbtn.classList.contains('static')) return;
      const gk = fbtn.dataset.gk, cc = fbtn.dataset.cc;
      STATE.ipGeoFilter[gk] = cc;
      const grp = fbtn.closest('.ip-geo-group');
      if (!grp) return;
      $$('.ip-geo-fbtn', grp).forEach(b => b.classList.toggle('on', b.dataset.cc === cc));
      $$('.ip-geo-chip', grp).forEach(el => { el.hidden = (cc !== 'ALL' && el.dataset.cc !== cc); });
      const liveBody = grp.closest('#sshLiveSheetBody, #xrayLiveSheetBody, #zivLiveSheetBody');
      if (liveBody) liveBody._lastHtmlKey = null;
    };
    wrap.onclick = (e) => { if (e.target === wrap) closeSheet(); };
  }
  function closeSheet() { $('#sheetWrap').hidden = true; $('#sheet').innerHTML = ''; }
  function patchHtmlKeepScroll(container, nextHtml, renderKey) {
    if (!container) return false;
    if (renderKey !== undefined && container._lastHtmlKey === renderKey) return false;
    if (renderKey !== undefined) container._lastHtmlKey = renderKey;
    const saved = $$('.tbl-wrap, .chat-list', container).map(el => ({ l: el.scrollLeft, t: el.scrollTop }));
    const selfL = container.scrollLeft, selfT = container.scrollTop;
    const sh = $('#sheet');
    const shT = sh ? sh.scrollTop : 0;
    container.innerHTML = nextHtml;
    $$('.tbl-wrap, .chat-list', container).forEach((el, i) => {
      if (saved[i]) { el.scrollLeft = saved[i].l; el.scrollTop = saved[i].t; }
    });
    container.scrollLeft = selfL;
    container.scrollTop = selfT;
    if (sh) sh.scrollTop = shT;
    return true;
  }

  function geoKeyOf(g) {
    return `${g.proto || 'ssh'}:${g.user}`;
  }

  function itemCountryMeta(r) {
    const flag = (r.geo && r.geo.flag) ? r.geo.flag : '🌐';
    const country = (r.geo && r.geo.country) ? r.geo.country : (r.isp || 'Resolving…');
    const cc = (r.geo && r.geo.cc) ? r.geo.cc : country;
    return { flag, country, cc };
  }

  function liveIpGroupsKey(groups) {
    return groups.map(g => {
      const sel = (STATE.ipGeoFilter && STATE.ipGeoFilter[geoKeyOf(g)]) || 'ALL';
      return `${g.user}|${g.proto || ''}|${sel}|${g.items.map(r => `${r.ip}:${r.sessions || 1}:${r.geo && r.geo.cc || ''}:${r.geo && r.geo.country || ''}`).join(',')}`;
    }).join(';');
  }

  function connectedIpsSheetHtml(groups, emptyMsg) {
    if (!groups.length) return `<div class="empty"><p>${esc(emptyMsg)}</p></div>`;
    return `<div class="ip-geo-groups">${groups.map(g => {
      const gk = geoKeyOf(g);
      const ccMap = new Map();
      const rows = g.items.map(r => {
        const m = itemCountryMeta(r);
        const prev = ccMap.get(m.cc);
        if (prev) prev.count += 1;
        else ccMap.set(m.cc, { cc: m.cc, flag: m.flag, country: m.country, count: 1 });
        return { ip: r.ip, sessions: Number(r.sessions) || 1, ...m };
      });
      const countries = Array.from(ccMap.values()).sort((a, b) => (b.count - a.count) || a.country.localeCompare(b.country));
      let activeCc = (STATE.ipGeoFilter && STATE.ipGeoFilter[gk]) || 'ALL';
      if (activeCc !== 'ALL' && !ccMap.has(activeCc)) {
        activeCc = 'ALL';
        if (STATE.ipGeoFilter) STATE.ipGeoFilter[gk] = 'ALL';
      }
      const filterHtml = countries.length > 1
        ? `<button type="button" class="ip-geo-fbtn ${activeCc === 'ALL' ? 'on' : ''}" data-gk="${esc(gk)}" data-cc="ALL">All (${rows.length})</button>${countries.map(c => `<button type="button" class="ip-geo-fbtn ${activeCc === c.cc ? 'on' : ''}" data-gk="${esc(gk)}" data-cc="${esc(c.cc)}">${esc(c.flag)} ${esc(c.country)} (${c.count})</button>`).join('')}`
        : countries.map(c => `<span class="ip-geo-fbtn static on">${esc(c.flag)} ${esc(c.country)} (${c.count})</span>`).join('');
      return `
      <div class="ip-geo-group">
        <div class="ip-geo-head">
          <div class="ip-geo-user">
            <b>${esc(g.user)}</b>${g.proto ? `<span class="ip-geo-proto">${esc(g.proto)}</span>` : ''}
          </div>
          <span class="ip-geo-cnt">${rows.length} ${rows.length === 1 ? 'IP' : 'IPs'}</span>
        </div>
        <div class="ip-geo-filter">${filterHtml}</div>
        <div class="ip-geo-wrap">${rows.map(r => `<span class="ip-geo-chip" data-cc="${esc(r.cc)}"${activeCc !== 'ALL' && activeCc !== r.cc ? ' hidden' : ''}><span class="ip-flag">${esc(r.flag)}</span><span class="ip-addr">${esc(r.ip)}</span><span class="ip-co">${esc(r.country)}</span>${r.sessions > 1 ? `<span class="ip-sess">x${r.sessions}</span>` : ''}</span>`).join('')}</div>
      </div>`;
    }).join('')}</div>`;
  }
  function bindSteppers(root) {
    $$('.stepper', root).forEach(st => {
      const inp = $('input', st), [dec, inc] = $$('button', st), step = +(inp.dataset.step || 1);
      dec.onclick = () => { inp.value = Math.max(+(inp.min || 0), (+inp.value || 0) - step); };
      inc.onclick = () => { inp.value = (+inp.value || 0) + step; };
    });
  }
  function sortAccountsOnlineFirst(arr) {
    const rank = (u) => {
      if (!u || u.status === 'disabled') return 2;
      const ipsLen = Array.isArray(u.ips) ? u.ips.length : 0;
      const cnt = u.online != null ? Number(u.online) : ipsLen;
      return (cnt > 0 || ipsLen > 0) ? 0 : 1;
    };
    return arr.slice().sort((a, b) => rank(a) - rank(b));
  }
  function speedCapFieldHtml(existing = null) {
    const curSpd = existing && existing.speed_limit ? Number(existing.speed_limit) : 0;
    const presets = [0, 2, 5, 10, 20];
    return `
      <label class="field">
        <span>Download Speed Cap (Mbps · 0=∞)</span>
        <div class="stepper"><button type="button">−</button><input name="speed_limit" id="spdCapInp" type="number" min="0" step="any" value="${curSpd}" data-step="1" placeholder="0"/><button type="button">+</button></div>
        <div class="chip-row" style="margin-top:6px">
          ${presets.map(v => `<button type="button" class="chip-btn ${v === curSpd ? 'on' : ''}" data-spd="${v}">${v === 0 ? 'Unlimited (0)' : v + ' Mbps'}</button>`).join('')}
        </div>
      </label>`;
  }
  function bindSpeedCapField(root) {
    const inp = $('#spdCapInp', root);
    if (!inp) return;
    const chips = $$('[data-spd]', root);
    const syncChips = () => {
      const cur = Number(inp.value || 0);
      chips.forEach(c => c.classList.toggle('on', Number(c.dataset.spd) === cur));
    };
    chips.forEach(c => {
      c.onclick = () => {
        inp.value = c.dataset.spd;
        syncChips();
      };
    });
    inp.addEventListener('input', syncChips);
  }
  function dataResetBoxHtml(existing) {
    if (!existing) return '';
    const limTxt = existing.gb_limit > 0 ? `${existing.gb_limit} GB` : 'Unlimited';
    return `
      <div class="data-reset-box">
        <div class="dr-meta">
          <small>Current Data Usage</small>
          <b>${fmtBytes(existing.used_bytes || 0)} / ${limTxt}</b>
        </div>
        <button type="button" class="btn btn-danger sm" id="btnResetData">${ic('refresh')}<span>Reset Data</span></button>
      </div>`;
  }
  function openNewDataLimitSheet({ existing, patchUrl, onDone }) {
    const curLim = Number(existing.gb_limit || 0);
    const keepLbl = curLim > 0 ? `${curLim} GB` : 'Unlimited';
    const presets = [0, 10, 25, 50, 100, 200];
    openSheet('Set New Data Limit', `${existing.username.toUpperCase()} · DATA RESET TO 0`, `
      <form class="stack" id="newLimitForm" autocomplete="off">
        <div class="reset-banner">${ic('check')}<span>Used data for <b>${esc(existing.username)}</b> has been reset to <b>0 B</b>. Enter a new data limit below.</span></div>
        <label class="field">
          <span>New Data Limit (GB · 0 = Unlimited)</span>
          <div class="stepper"><button type="button">−</button><input name="gb_limit" id="newGbInput" type="number" min="0" step="any" value="${curLim}" data-step="10" required /><button type="button">+</button></div>
        </label>
        <div class="chip-row">
          ${presets.map(v => `<button type="button" class="chip-btn ${v === curLim ? 'on' : ''}" data-gb="${v}">${v === 0 ? 'Unlimited (0)' : v + ' GB'}</button>`).join('')}
        </div>
        <div class="foot">
          <button type="button" class="btn" id="nlKeep">Keep (${keepLbl})</button>
          <button type="submit" class="btn btn-flame" id="nlApply">Apply New Limit</button>
        </div>
      </form>`);
    const sh = $('#sheet');
    bindSteppers(sh);
    const inp = $('#newGbInput', sh);
    const syncChips = () => {
      const val = Number(inp.value);
      $$('.chip-btn', sh).forEach(c => c.classList.toggle('on', Number(c.dataset.gb) === val));
    };
    inp.oninput = syncChips;
    $$('.chip-btn', sh).forEach(c => {
      c.onclick = () => { inp.value = c.dataset.gb; syncChips(); inp.focus(); };
    });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    $('#nlKeep', sh).onclick = closeSheet;
    $('#newLimitForm', sh).onsubmit = async (e) => {
      e.preventDefault();
      const applyBtn = $('#nlApply', sh);
      const newGb = Math.max(0, Number(inp.value || 0));
      applyBtn.disabled = true;
      applyBtn.textContent = 'Applying...';
      try {
        await api(patchUrl, { method: 'PATCH', body: { gb_limit: newGb } });
        toast(`Data limit updated to ${newGb > 0 ? newGb + ' GB' : 'Unlimited'} for ${existing.username}`);
        closeSheet();
        if (onDone) onDone();
      } catch (err) {
        toast(err.message, 'err');
        applyBtn.disabled = false;
        applyBtn.textContent = 'Apply New Limit';
      }
    };
  }
  function bindDataResetFlow({ root, existing, patchUrl, onDone }) {
    const btn = $('#btnResetData', root);
    if (!btn || !existing) return;
    btn.onclick = async () => {
      btn.disabled = true;
      btn.innerHTML = `${ic('refresh')}<span>Resetting...</span>`;
      try {
        await api(patchUrl, { method: 'PATCH', body: { reset_quota: true } });
        toast(`Data usage reset to 0 B for ${existing.username}`);
        if (onDone) onDone();
        openNewDataLimitSheet({ existing, patchUrl, onDone });
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
        btn.innerHTML = `${ic('refresh')}<span>Reset Data</span>`;
      }
    };
  }
  function sparkPath(arr, w = 360, h = 110, maxOverride = 0) {
    if (!arr || !arr.length) return { line: '', area: '' };
    const max = Math.max(maxOverride || 10, ...arr) * 1.12;
    const pts = arr.map((v, i) => [(i / Math.max(1, arr.length - 1)) * w, h - 8 - ((v / max) * (h - 20))]);
    const line = 'M' + pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L');
    return { line, area: `${line} L${w},${h} L0,${h} Z` };
  }

  function initEmbers() {
    const cv = $('#embers'); if (!cv) return;
    const ctx = cv.getContext('2d'); let w = 0, h = 0, lastDraw = 0;
    const resize = () => {
      const nw = window.innerWidth, nh = window.innerHeight;
      if (w !== nw) w = cv.width = nw;
      if (h !== nh) h = cv.height = nh;
    };
    resize(); window.addEventListener('resize', resize, { passive: true });
    const sparks = Array.from({ length: 20 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.9 + Math.random() * 1.8, vy: 0.4 + Math.random() * 0.9, vx: (Math.random() - 0.5) * 0.4, a: 0.22 + Math.random() * 0.45, hue: 12 + Math.random() * 32 }));
    const draw = (now = 0) => {
      requestAnimationFrame(draw);
      if (document.hidden || (now - lastDraw) < 33) return;
      lastDraw = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of sparks) {
        p.y -= p.vy; p.x += p.vx;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        ctx.beginPath(); ctx.fillStyle = `hsla(${p.hue},100%,58%,${p.a})`; ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    };
    requestAnimationFrame(draw);
  }

  function toggleMobileSidebar(open) {
    const sb = $('#sidebar'), bd = $('#sbBackdrop');
    sb.classList.toggle('open', open);
    bd.hidden = !open;
  }

  function syncHud() {
    if (!STATE.me) return;
    $('#meName').textContent = STATE.me.username;
    $('#meAv').textContent = (STATE.me.username[0] || 'A').toUpperCase();
    const roleEl = $('#meRole');
    roleEl.textContent = STATE.me.role.toUpperCase();
    roleEl.className = `role ${STATE.me.role}`;
    const secNav = $('#sbNav .sb-item[data-go="security"]');
    if (secNav) secNav.hidden = STATE.me.role === 'viewer';
  }

  function setBayHead(kicker, title, desc, actionsHtml = '') {
    $('#bayHead').innerHTML = `
      <div class="bay-title"><small>${esc(kicker)}</small><h2>${esc(title)}</h2><p>${esc(desc)}</p></div>
      <div class="bay-actions">${actionsHtml}</div>`;
  }

  function mountViewHtml(html) {
    const v = $('#view');
    if (!v) return;
    v.classList.remove('is-entering');
    v.innerHTML = html;
    void v.offsetWidth;
    v.classList.add('is-entering');
  }

  const VALID_BAYS = new Set(['core', 'tunnels', 'xray', 'zivpn', 'engine', 'telemetry', 'forge', 'banner', 'security', 'admins', 'signals', 'audit', 'chat']);
  function resolveSavedBay() {
    let b = (location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (!VALID_BAYS.has(b)) {
      try { b = (sessionStorage.getItem('alyan_bay') || '').trim().toLowerCase(); } catch {}
    }
    if (!VALID_BAYS.has(b)) return 'core';
    if (b === 'security' && STATE.me && STATE.me.role === 'viewer') return 'core';
    return b;
  }

  function go(bay) {
    if (!VALID_BAYS.has(bay)) bay = 'core';
    if (bay === 'security' && STATE.me && STATE.me.role === 'viewer') bay = 'core';
    const tok = ++STATE.navToken;
    if (STATE.navAbort) { try { STATE.navAbort.abort(); } catch {} }
    const ctrl = new AbortController();
    STATE.navAbort = ctrl;
    STATE.bay = bay;
    try { sessionStorage.setItem('alyan_bay', bay); } catch {}
    try {
      const targetHash = `#${bay}`;
      if (location.hash !== targetHash) history.replaceState(null, '', targetHash);
    } catch {}
    clearInterval(STATE.timer);
    STATE.timer = null;
    clearInterval(STATE.secTimer);
    STATE.secTimer = null;
    const lf = $('#launcherFire');
    if (lf && lf._stopFire) { try { lf._stopFire(); } catch {} }
    toggleMobileSidebar(false);
    $$('#sbNav .sb-item[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === bay));
    const viewEl = $('#view');
    if (viewEl) {
      viewEl.innerHTML = `<div class="bay-loading"><div class="bay-spinner"></div><span>Loading ${esc(bay.toUpperCase())}…</span></div>`;
    }
    const fn = {
      core: renderCore,
      tunnels: renderTunnels,
      xray: renderXray,
      zivpn: renderZivpn,
      engine: renderEngine,
      telemetry: renderTelemetry,
      forge: renderForge,
      banner: renderBanner,
      security: renderSecurity,
      admins: renderAdmins,
      signals: renderSignals,
      audit: renderAudit,
      chat: renderChat
    }[bay] || renderCore;
    Promise.resolve(fn(tok, ctrl.signal)).catch((err) => {
      if (!err || err.name === 'AbortError' || !STATE.isAlive(tok, bay)) return;
      if (err.httpStatus === 401) return;
      const v = $('#view');
      if (v) {
        v.innerHTML = `<section class="mod"><div class="empty"><p>Failed to load ${esc(bay)}: ${esc(err.message || 'Network error')}</p><button class="btn btn-flame sm" id="btnBayRetry" style="margin-top:10px">${ic('refresh')}<span>Retry</span></button></div></section>`;
        const rb = $('#btnBayRetry');
        if (rb) rb.onclick = () => go(bay);
      }
    });
  }

  /* ═════════════════════ 1. CORE (Flame Launcher + Centered % Core) ═════════════════════ */
  async function renderCore(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    setBayHead(
      'COMMAND DECK · LIVE TELEMETRY',
      'Core',
      'Real-time reactor load, multiplexed 80/443 health & interactive service tiles',
      `<button class="btn sm" id="btnCoreRefresh">${ic('refresh')}<span>Sync</span></button>` +
      (isViewer ? '' : `
       <button class="btn-flame-launcher" id="btnFlameLauncher" type="button">
         <canvas class="btn-fire-cv" id="launcherFire"></canvas>
         <svg viewBox="0 0 64 64" class="flame-svg"><use href="#flame"/></svg>
         <span>Flame Launcher</span>
       </button>`)
    );
    if (!isViewer && $('#launcherFire')) {
      attachRealFire($('#launcherFire'), { w: 56, h: 32, cool: 4.1 });
    }
    if (!isViewer && $('#btnFlameLauncher')) {
      $('#btnFlameLauncher').onclick = openQuickSheet;
    }

    let coreMounted = false;
    const setRing = (id, r, pct) => {
      const el = $(id);
      if (!el) return;
      const c = 2 * Math.PI * r;
      const off = c * (1 - Math.min(100, Math.max(2, pct)) / 100);
      el.setAttribute('stroke-dasharray', c.toFixed(1));
      el.setAttribute('stroke-dashoffset', off.toFixed(1));
    };
    const setTxt = (id, txt) => { const el = $(id); if (el && el.textContent !== String(txt)) el.textContent = String(txt); };

    const draw = async (useSig) => {
      const d = await api('/overview', useSig ? { signal: useSig } : {});
      if (!STATE.isAlive(tok, 'core')) return;
      STATE.cfg = d.cfg; syncHud();
      const ring = (id, r, pct, color) => {
        const c = 2 * Math.PI * r;
        const off = c * (1 - Math.min(100, Math.max(2, pct)) / 100);
        return `<circle class="trk" cx="120" cy="120" r="${r}" stroke-width="9.5"/>
                <circle id="${id}" class="arc" cx="120" cy="120" r="${r}" stroke="${color}" stroke-width="9.5" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>`;
      };
      const netPct = Math.min(100, Math.round(((d.rx_bps + d.tx_bps) / (125 * 1048576)) * 100) + 8);
      const runCount = d.services.filter(s => s.status === 'running').length;
      const bw = extractBwMeta(d);
      const bwNum = fmtDecNumUnit(bw.usedBytes);
      const bwSubTxt = bw.limitBytes > 0
        ? `<span><i class="dot ${bw.capped ? 'fire' : 'lit'}"></i> <b>${bw.pct.toFixed(1)}%</b> ${bw.capped ? 'CAPPED' : 'used'}</span><span>${bw.mode === 'both' ? 'RX+TX' : 'TX'} · ${bw.daysLeft}d</span>`
        : `<span><i class="dot lit"></i> <b>${bw.mode === 'both' ? 'RX+TX' : 'TX'}</b></span><span>cycle · ${bw.daysLeft}d</span>`;
      const xzTotal = (d.xray_total || 0) + (d.zivpn_total || 0);
      const xzOnline = (d.xray_online || 0) + (d.zivpn_online || 0);
      const spRx = sparkPath(d.hist.rx, 460, 110);
      const spTx = sparkPath(d.hist.tx, 460, 110);

      if (!coreMounted || !$('#coreEmberGrid')) {
        coreMounted = true;
        mountViewHtml(`
          <div class="core-top">
            <section class="mod hot reactor-mod">
              <div class="reactor">
                <svg viewBox="0 0 240 240">
                  <circle class="orbit" cx="120" cy="120" r="113" stroke-width="1"/>
                  ${ring('coreArcCpu', 100, d.cpu_pct, '#ff2d2d')}
                  ${ring('coreArcRam', 83, d.ram_pct, '#ff6a00')}
                  ${ring('coreArcDisk', 66, d.disk_pct, '#ffb000')}
                  ${ring('coreArcNet', 49, netPct, '#ffd36b')}
                </svg>
                <div class="reactor-center">
                  <span class="core-glow"></span>
                  <div class="temp" id="coreTemp">${d.cpu_pct}<small>%</small></div>
                  <div class="state" id="coreState">${d.cpu_pct > 75 ? 'OVERDRIVE' : 'OPTIMAL'}</div>
                </div>
              </div>
              <div class="reactor-legend">
                <div class="lg"><i style="background:#ff2d2d"></i><b>CPU CORE</b><span class="v" id="coreValCpu">${d.cpu_pct}%</span><div class="s" id="coreSubCpu">load ${esc(d.load)}</div></div>
                <div class="lg"><i style="background:#ff6a00"></i><b>MEMORY</b><span class="v" id="coreValRam">${d.ram_pct}%</span><div class="s" id="coreSubRam">${fmtBytes(d.ram_used)} / ${fmtBytes(d.ram_total)}</div></div>
                <div class="lg"><i style="background:#ffb000"></i><b>STORAGE</b><span class="v" id="coreValDisk">${d.disk_pct}%</span><div class="s" id="coreSubDisk">${fmtBytes(d.disk_used)} / ${fmtBytes(d.disk_total)}</div></div>
                <div class="lg"><i style="background:#ffd36b"></i><b>THROUGHPUT</b><span class="v" id="coreValNet">↓ ${fmtRate(d.rx_bps)}</span><div class="s" id="coreSubNet">↑ ${fmtRate(d.tx_bps)} · total ${fmtDecBytes(bw.cycleRx + bw.cycleTx)}</div></div>
              </div>
            </section>

            <div class="kpis">
              <div class="mod kpi" style="cursor:pointer" data-nav="tunnels">
                <div class="k">${ic('tunnel')} SSH ACCOUNTS</div>
                <div class="v"><span id="coreSshTot">${d.ssh_total}</span> <small>accounts</small></div>
                <div class="s"><span><i class="dot lit"></i> <b id="coreSshLive">${d.ssh_online}</b> live</span><span>path <b>/alyan</b></span></div>
              </div>
              <div class="mod kpi" style="cursor:pointer" data-nav="forge">
                <div class="k">${ic('lock')} SSL &amp; DOMAIN</div>
                <div class="v"><span id="coreSslDays">${d.cfg.ssl_days}</span> <small>days valid</small></div>
                <div class="s"><span><i class="dot lit"></i> <b id="coreSslDom">${esc(d.cfg.domain)}</b></span></div>
              </div>
              <div class="mod kpi" style="cursor:pointer" data-nav="engine">
                <div class="k">${ic('engine')} FLAME STACK</div>
                <div class="v"><span id="coreStackAct">${runCount}</span> <small>/ <span id="coreStackTot">${d.services.length}</span> active</small></div>
                <div class="s"><span>80 · 443 · 109 · 143</span></div>
              </div>
              <div class="mod kpi" style="cursor:pointer" data-nav="telemetry">
                <div class="k">${ic('chart')} VPS INFO</div>
                <div class="v"><small id="coreVpsIp">${esc(d.cfg.ip)}</small></div>
                <div class="s"><span><b id="coreVpsOs">${esc(d.cfg.os)}</b></span><span id="coreVpsUp">up ${esc(d.cfg.uptime)}</span></div>
              </div>
              <div class="mod kpi" style="cursor:pointer" data-nav="telemetry">
                <div class="k">${ic('bolt')} VPS BANDWIDTH</div>
                <div class="v" id="coreBwVal">${bwNum.val} <small>${bwNum.unit}${bw.limitBytes > 0 ? ' / ' + esc(fmtCapStr(bw.limitGb)) : ' · Unlim'}</small></div>
                <div class="s" id="coreBwSub">${bwSubTxt}</div>
              </div>
              <div class="mod kpi" style="cursor:pointer" data-nav="xray">
                <div class="k">${ic('zivpn')} XRAY &amp; ZIVPN</div>
                <div class="v"><span id="coreXzTot">${xzTotal}</span> <small>accounts</small></div>
                <div class="s"><span><i class="dot lit"></i> <b id="coreXzLive">${xzOnline}</b> live</span><span>VLESS · UDP</span></div>
              </div>
            </div>
          </div>

          <section class="mod" style="margin-top:14px">
            <div class="mod-h">
              <h3>${ic('chart')} Live Flame Stream</h3>
              <span class="sub" id="coreStreamSub">↓ ${fmtRate(d.rx_bps)} &nbsp;·&nbsp; ↑ ${fmtRate(d.tx_bps)}</span>
            </div>
            <svg viewBox="0 0 460 110" preserveAspectRatio="none" class="spark">
              <defs>
                <linearGradient id="spFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#ff3b1f" stop-opacity=".42"/><stop offset="1" stop-color="#ff3b1f" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <path id="coreSpRxArea" d="${spRx.area}" fill="url(#spFill)"/>
              <path id="coreSpRxLine" d="${spRx.line}" fill="none" stroke="#ff3b1f" stroke-width="2.2"/>
              <path id="coreSpTxLine" d="${spTx.line}" fill="none" stroke="#ffb000" stroke-width="1.8" stroke-dasharray="4 3"/>
            </svg>
          </section>

          <section class="mod" style="margin-top:14px">
            <div class="mod-h">
              <h3>${ic('engine')} Ember Service Matrix</h3>
              <span class="sub">${isViewer ? 'Active service health & status' : 'Click any tile to flip for Start / Restart / Stop / Logs'}</span>
            </div>
            <div class="ember-grid" id="coreEmberGrid">
              ${d.services.map(s => `
                <div class="ember ${s.status === 'running' ? 'on' : 'bad'}" data-svc="${esc(s.id)}">
                  <div class="ember-in">
                    <div class="ember-f">
                      <span class="ember-ic">${ic(s.id.includes('xray') ? 'bolt' : s.id.includes('bot') ? 'send' : 'engine')}</span>
                      <div>
                        <div class="ember-n">${esc(s.name)}</div>
                        <div class="ember-d">${esc(s.desc)}</div>
                      </div>
                      <div class="ember-s">
                        <span data-svst><i class="dot ${s.status === 'running' ? 'lit' : 'fire'}"></i> ${esc(s.status)}</span>
                        <span data-svmem>${esc(s.mem)}</span>
                      </div>
                    </div>
                    <div class="ember-b">
                      <button class="ember-x" type="button" data-unflip>×</button>
                      <div class="ember-n" style="font-size:12px">${esc(s.name)}</div>
                      <div class="btns">
                        <button class="btn sm btn-flame" data-sact="restart" data-sid="${esc(s.id)}">Restart</button>
                        <button class="btn sm ${s.status === 'running' ? 'btn-danger' : ''}" data-svtog="${esc(s.id)}" data-sact="${s.status === 'running' ? 'stop' : 'start'}" data-sid="${esc(s.id)}">${s.status === 'running' ? 'Stop' : 'Start'}</button>
                        <button class="btn sm" style="grid-column:span 2" data-sact="logs" data-sid="${esc(s.id)}">Logs</button>
                      </div>
                    </div>
                  </div>
                </div>`).join('')}
            </div>
          </section>`);

        $$('[data-nav]', $('#view')).forEach(el => { el.onclick = () => go(el.dataset.nav); });
        $$('.ember', $('#view')).forEach(tile => {
          tile.onclick = (e) => {
            if (isViewer) return;
            if (e.target.closest('[data-unflip]')) { tile.classList.remove('flip'); return; }
            if (e.target.closest('[data-sact]')) return;
            tile.classList.toggle('flip');
          };
        });
        $$('[data-sact]', $('#view')).forEach(btn => {
          btn.onclick = async (e) => {
            e.stopPropagation();
            const sid = btn.dataset.sid;
            const sact = btn.dataset.sact;
            try {
              if (sact === 'logs') {
                const r = await api(`/service/${sid}/logs`);
                openSheet(`${sid} · Journal`, 'SYSTEMD LOGS', `<pre class="term">${esc(r.logs)}</pre>`);
                return;
              }
              await api(`/service/${sid}/${sact}`, { method: 'POST' });
              toast(`${sid}: ${sact} executed`);
              draw();
            } catch (err) { toast(err.message || 'Action failed', 'err'); }
          };
        });
        return;
      }

      // Fast surgical DOM patch on refresh ticks (zero innerHTML rebuild!)
      setRing('#coreArcCpu', 100, d.cpu_pct);
      setRing('#coreArcRam', 83, d.ram_pct);
      setRing('#coreArcDisk', 66, d.disk_pct);
      setRing('#coreArcNet', 49, netPct);
      const ct = $('#coreTemp');
      if (ct) ct.innerHTML = `${d.cpu_pct}<small>%</small>`;
      setTxt('#coreState', d.cpu_pct > 75 ? 'OVERDRIVE' : 'OPTIMAL');
      setTxt('#coreValCpu', `${d.cpu_pct}%`);
      setTxt('#coreSubCpu', `load ${d.load}`);
      setTxt('#coreValRam', `${d.ram_pct}%`);
      setTxt('#coreSubRam', `${fmtBytes(d.ram_used)} / ${fmtBytes(d.ram_total)}`);
      setTxt('#coreValDisk', `${d.disk_pct}%`);
      setTxt('#coreSubDisk', `${fmtBytes(d.disk_used)} / ${fmtBytes(d.disk_total)}`);
      setTxt('#coreValNet', `↓ ${fmtRate(d.rx_bps)}`);
      setTxt('#coreSubNet', `↑ ${fmtRate(d.tx_bps)} · total ${fmtDecBytes(bw.cycleRx + bw.cycleTx)}`);
      setTxt('#coreSshTot', d.ssh_total);
      setTxt('#coreSshLive', d.ssh_online);
      setTxt('#coreSslDays', d.cfg.ssl_days);
      setTxt('#coreSslDom', d.cfg.domain);
      setTxt('#coreStackAct', runCount);
      setTxt('#coreStackTot', d.services.length);
      setTxt('#coreVpsIp', d.cfg.ip);
      setTxt('#coreVpsOs', d.cfg.os);
      setTxt('#coreVpsUp', `up ${d.cfg.uptime}`);
      const bwValEl = $('#coreBwVal');
      const bwNextHtml = `${bwNum.val} <small>${bwNum.unit}${bw.limitBytes > 0 ? ' / ' + esc(fmtCapStr(bw.limitGb)) : ' · Unlim'}</small>`;
      if (bwValEl && bwValEl.innerHTML !== bwNextHtml) bwValEl.innerHTML = bwNextHtml;
      const bwSubEl = $('#coreBwSub');
      if (bwSubEl && bwSubEl.innerHTML !== bwSubTxt) bwSubEl.innerHTML = bwSubTxt;
      setTxt('#coreXzTot', xzTotal);
      setTxt('#coreXzLive', xzOnline);
      setTxt('#coreStreamSub', `↓ ${fmtRate(d.rx_bps)} · ↑ ${fmtRate(d.tx_bps)}`);
      if ($('#coreSpRxArea')) $('#coreSpRxArea').setAttribute('d', spRx.area);
      if ($('#coreSpRxLine')) $('#coreSpRxLine').setAttribute('d', spRx.line);
      if ($('#coreSpTxLine')) $('#coreSpTxLine').setAttribute('d', spTx.line);

      for (const s of d.services) {
        const tile = $(`.ember[data-svc="${CSS.escape(s.id)}"]`, $('#coreEmberGrid'));
        if (!tile) continue;
        const isRun = s.status === 'running';
        tile.classList.toggle('on', isRun);
        tile.classList.toggle('bad', !isRun);
        const stEl = $('[data-svst]', tile);
        if (stEl) stEl.innerHTML = `<i class="dot ${isRun ? 'lit' : 'fire'}"></i> ${esc(s.status)}`;
        const memEl = $('[data-svmem]', tile);
        if (memEl && memEl.textContent !== s.mem) memEl.textContent = s.mem;
        const togBtn = $('[data-svtog]', tile);
        if (togBtn) {
          togBtn.dataset.sact = isRun ? 'stop' : 'start';
          togBtn.textContent = isRun ? 'Stop' : 'Start';
          togBtn.classList.toggle('btn-danger', isRun);
        }
      }
    };

    $('#btnCoreRefresh').onclick = () => draw();
    let coreBusy = false;
    await draw(sig);
    if (!STATE.isAlive(tok, 'core')) return;
    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'core') || document.hidden || coreBusy || $('.ember.flip')) return;
      coreBusy = true;
      try { await draw(sig); } catch {} finally { coreBusy = false; }
    }, 1500);
  }

  /* ═════════════════════ 2. SSH ACCOUNTS (6-Corner SVG + 2s Real-Time Sync) ═════════════════════ */
  async function renderTunnels(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    let items = [];
    let sshBusy = false;
    const isViewer = STATE.me && STATE.me.role === 'viewer';

    const sshSheetHtml = (groups) => connectedIpsSheetHtml(groups, 'No active SSH-WS, SSL or Dropbear sessions right now.');

    const initData = await api('/ssh', sig ? { signal: sig } : {});
    if (!STATE.isAlive(tok, 'tunnels')) return;
    items = initData.items || [];
    STATE.cfg = initData.cfg; syncHud();

    const getLiveIpGroups = () => items
      .filter(u => u.status !== 'disabled' && u.ips && u.ips.length > 0)
      .map(u => ({
        user: u.username,
        items: u.ips.map(ip => ({
          ip,
          sessions: (u.ip_counts && Number(u.ip_counts[ip])) || 1,
          geo: (u.ip_geo && u.ip_geo[ip]) || null,
          isp: (u.ip_isps && u.ip_isps[ip]) || '',
        })),
      }));
    const countLiveIps = (groups) => groups.reduce((acc, g) => acc + g.items.length, 0);
    const getLiveUsersTotal = () => items.reduce((acc, u) => acc + (u.status === 'disabled' ? 0 : (u.online || (u.ips || []).length || 0)), 0);
    const getLiveUsersList = () => items
      .filter(u => u.status !== 'disabled' && (u.online > 0 || (u.ips && u.ips.length > 0)))
      .map(u => ({
        user: u.username,
        online: u.online || (u.ips || []).length || 0,
        limit: u.ip_limit > 0 ? `${u.ip_limit} Users` : 'Unlimited'
      }));

    const sshUsersSheetHtml = (usersList) => usersList.length
      ? `<div class="tbl-wrap"><table><thead><tr><th>Account</th><th>Live Users (Active Sessions)</th><th>User Limit</th></tr></thead><tbody>${usersList.map(r => `<tr><td><b>${esc(r.user)}</b></td><td><span class="pill lit"><i class="dot lit"></i>${r.online} Active</span></td><td>${r.limit}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty"><p>No active SSH user sessions right now.</p></div>`;

    setBayHead(
      'SSH · WS · SSL',
      'SSH Accounts',
      `Direct (22, 109, 143) · SSL (443) · WebSocket (80/443 → ${STATE.cfg.ws_path || '/alyan'})`,
      isViewer ? '' : `
       <button class="btn sm" id="btnLiveIps">${ic('wifi')}<span id="btnLiveIpsTxt">Connected IPs (${countLiveIps(getLiveIpGroups())})</span></button>
       <button class="btn sm" id="btnLiveUsers">${ic('user')}<span id="btnLiveUsersTxt">Live Users (${getLiveUsersTotal()})</span></button>
       <button class="btn sm" id="btnSshTrial">${ic('bolt')}<span>Quick Trial</span></button>
       <button class="btn btn-flame sm" id="btnAddSsh">${ic('plus')}<span>Create SSH Account</span></button>`
    );
    if (!isViewer) {
      const btnAdd = $('#btnAddSsh'); if (btnAdd) btnAdd.onclick = () => openSshForm();
      const btnTr = $('#btnSshTrial'); if (btnTr) btnTr.onclick = () => openTrialForm('ssh', 'ssh', renderTunnels);
      const btnLive = $('#btnLiveIps'); if (btnLive) btnLive.onclick = () => openSheet('Live Connected SSH IPs', 'REAL-IP GEO CORRELATOR · LIVE', `<div id="sshLiveSheetBody">${sshSheetHtml(getLiveIpGroups())}</div>`);
      const btnUsers = $('#btnLiveUsers'); if (btnUsers) btnUsers.onclick = () => openSheet('Live Connected SSH Users', 'REAL-TIME ACTIVE SESSIONS · LIVE', `<div id="sshUsersSheetBody">${sshUsersSheetHtml(getLiveUsersList())}</div>`);
    }

    $('#view').innerHTML = `
      <div class="toolbar">
        <div class="search">${ic('search')}<input id="sshSearch" placeholder="Search SSH account…" value="${esc(STATE.searchSsh)}"/></div>
        <span class="live" id="sshLiveMeta"><i class="dot lit"></i> ${items.length} accounts · live</span>
      </div>
      <div id="sshCardsHost"></div>`;

    const paintCards = () => {
      const host = $('#sshCardsHost');
      if (!host || $('.acc.is-disintegrating', host)) return;
      const liveGroups = getLiveIpGroups();
      const liveBtnTxt = $('#btnLiveIpsTxt');
      if (liveBtnTxt) liveBtnTxt.textContent = `Connected IPs (${countLiveIps(liveGroups)})`;
      const liveUsersTxt = $('#btnLiveUsersTxt');
      if (liveUsersTxt) liveUsersTxt.textContent = `Live Users (${getLiveUsersTotal()})`;
      const liveMeta = $('#sshLiveMeta');
      if (liveMeta) liveMeta.innerHTML = `<i class="dot lit"></i> ${items.length} accounts · live`;
      const openModalBody = $('#sshLiveSheetBody');
      if (openModalBody) {
        patchHtmlKeepScroll(openModalBody, sshSheetHtml(liveGroups), liveIpGroupsKey(liveGroups));
      }
      const openUsersModalBody = $('#sshUsersSheetBody');
      if (openUsersModalBody) {
        const liveUsers = getLiveUsersList();
        const uKey = liveUsers.map(r => `${r.user}|${r.online}|${r.limit}`).join(';');
        patchHtmlKeepScroll(openUsersModalBody, sshUsersSheetHtml(liveUsers), uKey);
      }

      const filtered = sortAccountsOnlineFirst(
        items.filter(u => u.username.toLowerCase().includes(STATE.searchSsh.toLowerCase()))
      );
      const timeBucket = Math.floor(Date.now() / 15000);
      const renderKey = timeBucket + '|' + filtered.map(u => `${u.username}:${u.status}:${u.online}:${u.used_bytes}:${u.bps||0}:${u.last_online||0}:${u.speed_limit||0}:${(u.ips||[]).join(',')}`).join('|');
      if (host._lastRenderKey === renderKey) return;
      host._lastRenderKey = renderKey;

      host.innerHTML = filtered.length ? `<div class="cards">${filtered.map(u => {
        const isDis = u.status === 'disabled';
        const pct = u.gb_limit > 0 ? Math.min(100, (u.used_bytes / (u.gb_limit * 1073741824)) * 100) : 100;
        if (isViewer) {
          return `
          <article class="mod acc ${isDis ? 'acc-disabled' : ''}">
            <div class="acc-top">
              ${hexAvatar(u.username[0].toUpperCase(), false)}
              <div>
                <div class="acc-n">${esc(u.username)}</div>
                <div class="acc-m">SSH Account</div>
              </div>
            </div>
            <div class="meter">
              <div class="meter-h"><span>DATA QUOTA</span><b>${fmtBytes(u.used_bytes)} / ${u.gb_limit > 0 ? u.gb_limit + ' GB' : '∞'}</b></div>
              <div class="bar ${u.gb_limit > 0 ? '' : 'inf'}"><i style="width:${pct.toFixed(1)}%"></i></div>
            </div>
          </article>`;
        }
        const ipList = isDis ? [] : (u.ips || []);
        const onlineCnt = isDis ? 0 : (u.online || ipList.length || 0);
        const badgeHtml = isDis
          ? `<span class="pill is-disabled"><i class="dot fire"></i>disable</span>`
          : `<span class="pill ${onlineCnt ? 'lit' : ''}"><i class="dot ${onlineCnt ? 'lit' : ''}"></i>${onlineCnt ? onlineCnt + ' online' : 'offline'}</span>`;
        return `
        <article class="mod acc ${isDis ? 'acc-disabled' : ''}">
          <div class="acc-top">
            ${hexAvatar(u.username[0].toUpperCase(), !isDis && onlineCnt > 0)}
            <div>
              <div class="acc-n">${esc(u.username)} ${badgeHtml} ${speedCapBadgeHtml(u)} ${u.trial_exp > 0 ? `<span class="pill lit">TRIAL · ${fmtTrialLeft(u.trial_exp)}</span>` : ''}</div>
              <div class="acc-m">owner <b>${esc(u.owner)}</b> · ${u.trial_exp > 0 ? `auto-del in <b>${fmtTrialLeft(u.trial_exp)}</b>` : `exp <b>${esc(u.expiry)}</b> (${daysLeft(u.expiry)}d)`}</div>
              ${lastOnlineHtml(u.last_online, onlineCnt, isDis)}
            </div>
          </div>
          <div class="meter">
            <div class="meter-h"><span>DATA QUOTA</span><b>${fmtBytes(u.used_bytes)} / ${u.gb_limit > 0 ? u.gb_limit + ' GB' : '∞'}</b></div>
            <div class="bar ${u.gb_limit > 0 ? '' : 'inf'}"><i style="width:${pct.toFixed(1)}%"></i></div>
          </div>
          <div class="acc-stats">
            <div class="st"><span>USER LIMIT</span><b>${u.ip_limit > 0 ? u.ip_limit + ' Users' : 'Unlimited'}</b></div>
            <div class="st" title="${onlineCnt} Active Users"><span>LIVE USERS</span><b>${onlineCnt}</b></div>
            <div class="st"><span>LIVE SPEED</span><b>${fmtSpeed(!isDis && onlineCnt > 0 ? u.bps : 0)}</b></div>
          </div>
          <div class="acc-act">
            <button class="btn sm btn-flame" data-ticket="${esc(u.username)}"><span>Info</span></button>
            ${u.sub_token ? `<button class="btn sm" title="Copy SSH Subscription Link" data-sub="${esc(u.username)}">${ic('globe')}<span>Sub</span></button>` : ''}
            <button class="btn sm ${isDis ? 'btn-toggle-on' : 'btn-toggle-off'}" title="${isDis ? 'Enable account' : 'Disable account'}" data-toggle="${esc(u.username)}" data-dis="${isDis ? '1' : '0'}">${ic(isDis ? 'check' : 'power')}<span>${isDis ? 'Enable' : 'Disable'}</span></button>
            <button class="icon-btn sm" title="Edit limits" data-edit="${esc(u.username)}">${ic('edit')}</button>
            <button class="icon-btn sm danger" title="Delete" data-del="${esc(u.username)}">${ic('trash')}</button>
          </div>
        </article>`;
      }).join('')}</div>` : `<div class="mod empty">${ic('tunnel')}<p>No matching SSH accounts found.</p></div>`;

      if (!isViewer) {
        $$('[data-ticket]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.username === b.dataset.ticket); if (u) showSshTicket(u); }; });
        $$('[data-sub]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.username === b.dataset.sub); if (u) showSubSheet(u, 'SSH'); }; });
        $$('[data-toggle]', host).forEach(b => {
          b.onclick = async () => {
            const nextStatus = b.dataset.dis === '1' ? 'active' : 'disabled';
            try {
              await api(`/ssh/${encodeURIComponent(b.dataset.toggle)}`, { method: 'PATCH', body: { status: nextStatus } });
              toast(`SSH account ${b.dataset.toggle} ${nextStatus === 'disabled' ? 'disabled' : 'enabled'}`);
              const fresh = await api('/ssh');
              items = fresh.items || [];
              paintCards();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
        $$('[data-edit]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.username === b.dataset.edit); if (u) openSshForm(u); }; });
        $$('[data-del]', host).forEach(b => {
          b.onclick = async () => {
            const card = b.closest('.acc');
            try {
              await api(`/ssh/${encodeURIComponent(b.dataset.del)}`, { method: 'DELETE' });
              toast(`Deleted SSH account ${b.dataset.del}`);
              await nanoDisintegrate(card);
              items = items.filter(x => x.username !== b.dataset.del);
              paintCards();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
      }
    };

    $('#sshSearch').oninput = (e) => { STATE.searchSsh = e.target.value; paintCards(); };
    paintCards();

    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'tunnels') || document.hidden || sshBusy || $('.acc.is-disintegrating')) return;
      sshBusy = true;
      try {
        const res = await api('/ssh', sig ? { signal: sig } : {});
        if (!STATE.isAlive(tok, 'tunnels')) return;
        items = res.items || [];
        STATE.cfg = res.cfg;
        paintCards();
      } catch {} finally { sshBusy = false; }
    }, 1200);
  }

  function showSshTicket(u) {
    const payload = buildSshPayload(STATE.cfg.domain);
    const fullTxt = buildSshShareText(u, STATE.cfg);
    const subUrl = buildSubUrl(u, STATE.cfg);
    openSheet(`SSH Account: ${u.username}`, 'ACCOUNT INFO', `
      <div class="ticket">
        <div class="ticket-h"><b>${esc(u.username)}</b><span>SSH · WS · SSL</span></div>
        <div class="ticket-b">
          <div class="tk-row"><span>Username</span><b>${esc(u.username)}</b><button class="icon-btn sm" data-cp="${esc(u.username)}">${ic('copy')}</button></div>
          <div class="tk-row"><span>Password</span><b>${esc(u.password || '••••')}</b><button class="icon-btn sm" data-cp="${esc(u.password || '')}">${ic('copy')}</button></div>
          <div class="tk-row"><span>Host / SNI</span><b>${esc(STATE.cfg.domain)}</b><button class="icon-btn sm" data-cp="${esc(STATE.cfg.domain)}">${ic('copy')}</button></div>
          <div class="tk-row"><span>Expiry</span><b>${esc(u.expiry)} (${daysLeft(u.expiry)}d)</b><span></span></div>
          <div class="tk-row"><span>Limits</span><b>${u.gb_limit > 0 ? u.gb_limit + ' GB' : 'Unlimited'} · ${u.ip_limit > 0 ? u.ip_limit + ' Users' : 'Unlimited Users'} · ${u.speed_limit > 0 ? fmtCapMbps(u.speed_limit) + ' DL' : 'No Speed Cap'}</b><span></span></div>
          ${subUrl ? `
          <div class="tk-sec"></div>
          <div class="tk-label">CLIENT SUBSCRIPTION / STATUS LINK</div>
          <div class="link-row">
            <div style="min-width:0"><b>SSH Status Portal</b><code>${esc(subUrl)}</code></div>
            <a class="icon-btn sm" title="Open Status Page" href="${esc(subUrl)}" target="_blank" rel="noopener">${ic('globe')}</a>
            <button class="icon-btn sm" title="Copy Sub Link" data-cp="${esc(subUrl)}">${ic('copy')}</button>
          </div>` : ''}
          <div class="tk-sec"></div>
          <div class="tk-label">PORTS &amp; ROUTING</div>
          <div class="tk-row"><span>SSH Direct</span><b>22, 109, 143</b><span></span></div>
          <div class="tk-row"><span>SSH SSL</span><b>443</b><span></span></div>
          <div class="tk-row"><span>SSH WS</span><b>80 → /alyan</b><span></span></div>
          <div class="tk-row"><span>SSH WS SSL</span><b>443 → /alyan</b><span></span></div>
          <div class="tk-sec"></div>
          <div class="tk-label">HTTP INJECTOR / CUSTOM PAYLOAD</div>
          <div class="payload">${esc(payload)}</div>
        </div>
      </div>
      <div class="foot">
        <button class="btn" id="cpPayloadOnly">${ic('copy')}<span>Copy Payload</span></button>
        <button class="btn btn-flame" id="cpFullCard">${ic('copy')}<span>Copy Full Account</span></button>
      </div>`);
    $$('[data-cp]', $('#sheet')).forEach(b => { b.onclick = () => copyText(b.dataset.cp); });
    $('#cpPayloadOnly').onclick = () => copyText(payload, 'Payload copied');
    $('#cpFullCard').onclick = () => copyText(fullTxt, 'Full SSH account copied');
  }

  function openSshForm(existing = null) {
    if (STATE.me && STATE.me.role === 'viewer') return;
    openSheet(existing ? `Edit ${existing.username}` : 'Create SSH Account', 'SSH PROVISIONER', `
      <form class="stack" id="sshForm" autocomplete="off">
        ${existing ? '' : `<label class="field"><span>Username</span><input name="username" required pattern="[A-Za-z0-9_-]{1,31}" placeholder="Enter username" autocomplete="off" /><small>a-z, A-Z, 0-9, _ - (max 31 chars)</small></label>`}
        <label class="field"><span>${existing ? 'New Password (blank = keep)' : 'Password'}</span><input name="password" ${existing ? '' : 'required'} placeholder="Enter password" autocomplete="new-password" /></label>
        <div class="row3">
          <label class="field"><span>Days</span><div class="stepper"><button type="button">−</button><input name="days" type="number" min="1" value="${existing ? Math.max(1, daysLeft(existing.expiry)) : 30}" data-step="5"/><button type="button">+</button></div></label>
          <label class="field"><span>GB (0=∞)</span><div class="stepper"><button type="button">−</button><input name="gb_limit" type="number" min="0" step="any" value="${existing ? existing.gb_limit : 0}" data-step="10"/><button type="button">+</button></div></label>
          <label class="field"><span>User Limit (0=∞)</span><div class="stepper"><button type="button">−</button><input name="ip_limit" type="number" min="0" value="${existing ? existing.ip_limit : 2}" data-step="1"/><button type="button">+</button></div></label>
        </div>
        ${speedCapFieldHtml(existing)}
        ${dataResetBoxHtml(existing)}
        <div class="foot">
          <button type="button" class="btn" id="sshCancel">Cancel</button>
          <button type="submit" class="btn btn-flame">${existing ? 'Save Changes' : 'Create SSH Account'}</button>
        </div>
      </form>`);
    bindSteppers($('#sheet'));
    bindSpeedCapField($('#sheet'));
    if (existing) {
      bindDataResetFlow({
        root: $('#sheet'),
        existing,
        patchUrl: `/ssh/${encodeURIComponent(existing.username)}`,
        onDone: renderTunnels
      });
    }
    $('#sshCancel').onclick = closeSheet;
    $('#sshForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        if (existing) { await api(`/ssh/${encodeURIComponent(existing.username)}`, { method: 'PATCH', body: fd }); toast(`Updated ${existing.username}`); closeSheet(); renderTunnels(); }
        else { const r = await api('/ssh', { method: 'POST', body: fd }); toast(`Created ${r.item.username}`); renderTunnels(); showSshTicket(r.item); }
      } catch (err) { toast(err.message, 'err'); }
    };
  }

/* ═════════════════════ 3. XRAY (6-Corner SVG Hexagon + 2s Real-Time Sync) ═════════════════════ */
  async function renderXray(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    let items = [];
    let xrayBusy = false;
    const protos = ['vless', 'vmess', 'trojan'];
    if (!STATE.xrayProto || !protos.includes(STATE.xrayProto)) {
      STATE.xrayProto = 'vless';
    }
    if (typeof STATE.searchXray !== 'string') {
      STATE.searchXray = '';
    }
    const isViewer = STATE.me && STATE.me.role === 'viewer';

    const xraySheetHtml = (groups) => connectedIpsSheetHtml(groups, 'No active VLESS, VMess or Trojan sessions right now.');

    const initData = await api('/xray', sig ? { signal: sig } : {});
    if (!STATE.isAlive(tok, 'xray')) return;
    items = initData.items || [];
    if (initData.cfg) {
      STATE.cfg = initData.cfg;
      syncHud();
    }

    const getLiveIpGroups = () => items
      .filter(u => u.status !== 'disabled' && u.proto === (STATE.xrayProto || 'vless') && u.ips && u.ips.length > 0)
      .map(u => ({
        user: u.username,
        proto: (u.proto || 'vless').toUpperCase(),
        items: u.ips.map(ip => ({
          ip,
          geo: (u.ip_geo && u.ip_geo[ip]) || null,
          isp: (u.ip_isps && u.ip_isps[ip]) || '',
        })),
      }));
    const countLiveIps = (groups) => groups.reduce((acc, g) => acc + g.items.length, 0);

    const getXrayLiveUsersTotal = () => items
      .filter(u => u.proto === (STATE.xrayProto || 'vless'))
      .reduce((acc, u) => acc + (u.status === 'disabled' ? 0 : (u.online != null ? Number(u.online) : (u.ips || []).length)), 0);
    const getXrayLiveUsersList = () => items
      .filter(u => u.status !== 'disabled' && u.proto === (STATE.xrayProto || 'vless') && ((u.online != null ? Number(u.online) : 0) > 0 || (u.ips && u.ips.length > 0)))
      .map(u => ({
        user: u.username,
        proto: (u.proto || 'vless').toUpperCase(),
        online: (u.online != null ? Number(u.online) : (u.ips || []).length),
        limit: u.ip_limit > 0 ? `${u.ip_limit} Users` : 'Unlimited'
      }));

    const xrayUsersSheetHtml = (usersList) => usersList.length
      ? `<div class="tbl-wrap"><table><thead><tr><th>Client</th><th>Protocol</th><th>Live Users (Active Sessions)</th><th>User Limit</th></tr></thead><tbody>${usersList.map(r => `<tr><td><b>${esc(r.user)}</b></td><td><b>${esc(r.proto)}</b></td><td><span class="pill lit"><i class="dot lit"></i>${r.online} Active</span></td><td>${r.limit}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty"><p>No active ${(STATE.xrayProto || 'vless').toUpperCase()} user sessions right now.</p></div>`;

    const syncBayHeader = () => {
      const curP = (STATE.xrayProto || 'vless').toUpperCase();
      setBayHead(
        'XRAY CORE',
        'Xray Accounts',
        'Zero-downtime VLESS · VMess · Trojan over WS, gRPC & XHTTP on 80 / 443',
        isViewer ? '' : `
         <button class="btn sm" id="btnXrayLiveIps">${ic('wifi')}<span id="btnXrayLiveIpsTxt">Connected IPs (${countLiveIps(getLiveIpGroups())})</span></button>
         <button class="btn sm" id="btnXrayLiveUsers">${ic('user')}<span id="btnXrayLiveUsersTxt">Live Users (${getXrayLiveUsersTotal()})</span></button>
         <button class="btn sm" id="btnXrayTrial">${ic('bolt')}<span>Quick Trial</span></button>
         <button class="btn btn-flame sm" id="btnAddXray">${ic('plus')}<span>Create ${curP}</span></button>`
      );
      if (!isViewer) {
        const btnAdd = $('#btnAddXray'); if (btnAdd) btnAdd.onclick = () => openXrayForm(STATE.xrayProto || 'vless');
        const btnTr = $('#btnXrayTrial'); if (btnTr) btnTr.onclick = () => openTrialForm('xray', STATE.xrayProto || 'vless', renderXray);
        const btnLive = $('#btnXrayLiveIps'); if (btnLive) btnLive.onclick = () => openSheet('Live Connected Xray IPs', 'REAL-IP GEO CORRELATOR · LIVE', `<div id="xrayLiveSheetBody">${xraySheetHtml(getLiveIpGroups())}</div>`);
        const btnXUsers = $('#btnXrayLiveUsers'); if (btnXUsers) btnXUsers.onclick = () => openSheet(`Live Connected ${curP} Users`, 'REAL-TIME ACTIVE SESSIONS · LIVE', `<div id="xrayUsersSheetBody">${xrayUsersSheetHtml(getXrayLiveUsersList())}</div>`);
      }
    };
    syncBayHeader();

    const curP = (STATE.xrayProto || 'vless').toUpperCase();
    const pIdxInit = Math.max(0, protos.indexOf(STATE.xrayProto || 'vless'));
    $('#view').innerHTML = `
      <div class="toolbar">
        <div class="seg" id="xraySeg">
          <span class="seg-ind" id="xraySegInd" style="left:calc(${pIdxInit * 33.333}% + 4px);width:calc(33.333% - 8px)"></span>
          ${protos.map(p => `<button type="button" class="${p === (STATE.xrayProto || 'vless') ? 'on' : ''}" data-xp="${p}">${p.toUpperCase()}</button>`).join('')}
        </div>
        <div class="search">${ic('search')}<input id="xraySearch" placeholder="Search ${curP} client…" value="${esc(STATE.searchXray || '')}"/></div>
        <span class="live" id="xrayLiveMeta"><i class="dot lit"></i> 0 clients · live</span>
      </div>
      <div id="xrayCardsHost"></div>`;

    const paintXrayCards = () => {
      const host = $('#xrayCardsHost');
      if (!host || $('.acc.is-disintegrating', host)) return;
      const liveGroups = getLiveIpGroups();
      const liveBtnTxt = $('#btnXrayLiveIpsTxt');
      if (liveBtnTxt) liveBtnTxt.textContent = `Connected IPs (${countLiveIps(liveGroups)})`;
      const liveUsersTxt = $('#btnXrayLiveUsersTxt');
      if (liveUsersTxt) liveUsersTxt.textContent = `Live Users (${getXrayLiveUsersTotal()})`;
      const openModalBody = $('#xrayLiveSheetBody');
      if (openModalBody) {
        patchHtmlKeepScroll(openModalBody, xraySheetHtml(liveGroups), liveIpGroupsKey(liveGroups));
      }
      const openXrayUsersModalBody = $('#xrayUsersSheetBody');
      if (openXrayUsersModalBody) {
        const xUsers = getXrayLiveUsersList();
        const uKey = xUsers.map(r => `${r.user}|${r.proto}|${r.online}|${r.limit}`).join(';');
        patchHtmlKeepScroll(openXrayUsersModalBody, xrayUsersSheetHtml(xUsers), uKey);
      }

      const curP = (STATE.xrayProto || 'vless').toUpperCase();
      const protoAll = items.filter(u => u.proto === (STATE.xrayProto || 'vless'));
      const liveMeta = $('#xrayLiveMeta');
      if (liveMeta) liveMeta.innerHTML = `<i class="dot lit"></i> ${protoAll.length} clients · live`;

      const q = (STATE.searchXray || '').toLowerCase();
      const list = sortAccountsOnlineFirst(
        protoAll.filter(u => (u.username || '').toLowerCase().includes(q))
      );
      const timeBucket = Math.floor(Date.now() / 15000);
      const renderKey = timeBucket + '|' + list.map(u => `${u.uuid}:${u.status}:${u.online}:${u.used_bytes}:${u.bps||0}:${u.last_online||0}:${u.speed_limit||0}:${(u.ips||[]).join(',')}`).join('|');
      if (host._lastRenderKey === renderKey) return;
      host._lastRenderKey = renderKey;

      host.innerHTML = list.length ? `<div class="cards">${list.map(u => {
        const isDis = u.status === 'disabled';
        const pct = u.gb_limit > 0 ? Math.min(100, (u.used_bytes / (u.gb_limit * 1073741824)) * 100) : 100;
        if (isViewer) {
          return `
          <article class="mod acc ${isDis ? 'acc-disabled' : ''}">
            <div class="acc-top">
              ${hexAvatar(u.username[0].toUpperCase(), false)}
              <div>
                <div class="acc-n">${esc(u.username)}</div>
                <div class="acc-m"><b>${esc(u.proto.toUpperCase())}</b> · Client</div>
              </div>
            </div>
            <div class="meter">
              <div class="meter-h"><span>TRAFFIC</span><b>${fmtBytes(u.used_bytes)} / ${u.gb_limit > 0 ? u.gb_limit + ' GB' : '∞'}</b></div>
              <div class="bar ${u.gb_limit > 0 ? '' : 'inf'}"><i style="width:${pct.toFixed(1)}%"></i></div>
            </div>
          </article>`;
        }
        const ipList = isDis ? [] : (u.ips || []);
        const onlineCnt = isDis ? 0 : (u.online != null ? Number(u.online) : (ipList.length || 0));
        const badgeHtml = isDis
          ? `<span class="pill is-disabled"><i class="dot fire"></i>disable</span>`
          : `<span class="pill ${onlineCnt ? 'lit' : ''}"><i class="dot ${onlineCnt ? 'lit' : ''}"></i>${onlineCnt ? onlineCnt + ' online' : 'offline'}</span>`;
        const wsPath = `/alyan-${u.proto}`;
        return `
        <article class="mod acc ${isDis ? 'acc-disabled' : ''}">
          <div class="acc-top">
            ${hexAvatar(u.username[0].toUpperCase(), !isDis && onlineCnt > 0)}
            <div>
              <div class="acc-n">${esc(u.username)} ${badgeHtml} ${speedCapBadgeHtml(u)} ${u.trial_exp > 0 ? `<span class="pill lit">TRIAL</span>` : ''}</div>
              <div class="acc-m"><b>${esc(u.proto.toUpperCase())}</b> · cap <b>${u.ip_limit > 0 ? u.ip_limit + ' Users' : 'Unlimited'}</b> · ${u.trial_exp > 0 ? 'auto-del' : `exp <b>${esc(u.expiry)}</b>`}</div>
              ${lastOnlineHtml(u.last_online, onlineCnt, isDis)}
              <div class="uuid" data-cpuuid="${esc(u.uuid)}">${esc(u.uuid.slice(0, 18))}… ${ic('copy')}</div>
            </div>
          </div>
          <div class="meter">
            <div class="meter-h"><span>TRAFFIC</span><b>${fmtBytes(u.used_bytes)} / ${u.gb_limit > 0 ? u.gb_limit + ' GB' : '∞'}</b></div>
            <div class="bar ${u.gb_limit > 0 ? '' : 'inf'}"><i style="width:${pct.toFixed(1)}%"></i></div>
          </div>
          <div class="acc-stats">
            <div class="st" title="${onlineCnt} Active Users"><span>LIVE USERS</span><b>${onlineCnt}</b></div>
            <div class="st" title="Live Speed · ${esc(wsPath)}"><span>LIVE SPEED</span><b>${fmtSpeed(!isDis && onlineCnt > 0 ? u.bps : 0)}</b></div>
            <div class="st"><span>${u.trial_exp > 0 ? 'TRIAL LEFT' : 'EXPIRY'}</span><b>${u.trial_exp > 0 ? fmtTrialLeft(u.trial_exp) : `${daysLeft(u.expiry)}d`}</b></div>
          </div>
          <div class="acc-act">
            <button class="btn sm btn-flame" data-xlinks="${esc(u.uuid)}">${ic('qr')}<span>Links &amp; QR</span></button>
            ${u.sub_token ? `<button class="btn sm" title="Copy ${esc(u.proto.toUpperCase())} Subscription Link" data-xsub="${esc(u.uuid)}">${ic('globe')}<span>Sub</span></button>` : ''}
            <button class="btn sm ${isDis ? 'btn-toggle-on' : 'btn-toggle-off'}" title="${isDis ? 'Enable client' : 'Disable client'}" data-xtoggle="${esc(u.uuid)}" data-dis="${isDis ? '1' : '0'}">${ic(isDis ? 'check' : 'power')}<span>${isDis ? 'Enable' : 'Disable'}</span></button>
            <button class="icon-btn sm" title="Edit client" data-xedit="${esc(u.uuid)}">${ic('edit')}</button>
            <button class="icon-btn sm danger" title="Delete" data-xdel="${esc(u.uuid)}">${ic('trash')}</button>
          </div>
        </article>`;
      }).join('')}</div>` : `<div class="mod empty">${ic('bolt')}<p>No ${curP} accounts yet. Click Create above.</p></div>`;

      if (!isViewer) {
        $$('[data-cpuuid]', host).forEach(el => { el.onclick = () => copyText(el.dataset.cpuuid, 'UUID copied'); });
        $$('[data-xlinks]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.uuid === b.dataset.xlinks); if (u) showXrayLinks(u); }; });
        $$('[data-xsub]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.uuid === b.dataset.xsub); if (u) showSubSheet(u, (u.proto || 'VLESS').toUpperCase()); }; });
        $$('[data-xtoggle]', host).forEach(b => {
          b.onclick = async () => {
            const nextStatus = b.dataset.dis === '1' ? 'active' : 'disabled';
            try {
              const target = items.find(x => x.uuid === b.dataset.xtoggle);
              await api(`/xray/${encodeURIComponent(b.dataset.xtoggle)}`, { method: 'PATCH', body: { status: nextStatus } });
              toast(`${target ? target.username : 'Xray client'} ${nextStatus === 'disabled' ? 'disabled' : 'enabled'}`);
              const fresh = await api('/xray');
              items = fresh.items || [];
              paintXrayCards();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
        $$('[data-xedit]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.uuid === b.dataset.xedit); if (u) openXrayForm(u.proto, u); }; });
        $$('[data-xdel]', host).forEach(b => {
          b.onclick = async () => {
            const card = b.closest('.acc');
            try {
              await api(`/xray/${encodeURIComponent(b.dataset.xdel)}`, { method: 'DELETE' });
              toast('Xray client removed');
              await nanoDisintegrate(card);
              items = items.filter(x => x.uuid !== b.dataset.xdel);
              paintXrayCards();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
      }
    };

    $$('[data-xp]', $('#xraySeg')).forEach(b => {
      b.onclick = () => {
        STATE.xrayProto = b.dataset.xp;
        const idx = protos.indexOf(STATE.xrayProto);
        const ind = $('#xraySegInd');
        if (ind) ind.style.left = `calc(${idx * 33.333}% + 4px)`;
        $$('[data-xp]', $('#xraySeg')).forEach(x => x.classList.toggle('on', x.dataset.xp === STATE.xrayProto));
        const inp = $('#xraySearch');
        if (inp) inp.placeholder = `Search ${STATE.xrayProto.toUpperCase()} client…`;
        syncBayHeader();
        paintXrayCards();
      };
    });
    $('#xraySearch').oninput = (e) => { STATE.searchXray = e.target.value; paintXrayCards(); };
    paintXrayCards();

    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'xray') || document.hidden || xrayBusy || $('.acc.is-disintegrating')) return;
      xrayBusy = true;
      try {
        const res = await api('/xray', sig ? { signal: sig } : {});
        if (!STATE.isAlive(tok, 'xray')) return;
        items = res.items || [];
        STATE.cfg = res.cfg;
        paintXrayCards();
      } catch {} finally { xrayBusy = false; }
    }, 1200);
  }

  function showXrayLinks(u) {
    const links = buildXrayLinks(u, STATE.cfg);
    const subUrl = buildSubUrl(u, STATE.cfg);
    openSheet(`${u.username} · ${u.proto.toUpperCase()}`, 'XRAY URIS & QR', `
      <div class="stack">
        <div class="qr-box" id="qrTarget">${renderQrSvg(subUrl || links[0].uri)}</div>
        <div class="tiny dim center" id="qrCaption">${esc(subUrl ? `${u.proto.toUpperCase()} Subscription Link` : links[0].name)}</div>
        ${subUrl ? `
        <div class="link-row" style="border-color:rgba(255,106,0,.38);background:rgba(255,90,0,.07)">
          <div style="min-width:0"><b>${esc(u.proto.toUpperCase())} Subscription / Status Link</b><code>${esc(subUrl)}</code></div>
          <a class="icon-btn sm" title="Open Subscription Page" href="${esc(subUrl)}" target="_blank" rel="noopener">${ic('globe')}</a>
          <button class="icon-btn sm" title="Copy Subscription URL" data-cpuri="${esc(subUrl)}">${ic('copy')}</button>
        </div>` : ''}
        ${links.map((l, idx) => `
          <div class="link-row">
            <div style="min-width:0"><b>${esc(l.name)}</b><code>${esc(l.uri)}</code></div>
            <button class="icon-btn sm" title="Show QR" data-qri="${idx}">${ic('qr')}</button>
            <button class="icon-btn sm" title="Copy URI" data-cpuri="${esc(l.uri)}">${ic('copy')}</button>
          </div>`).join('')}
        <button class="btn btn-flame wide" id="cpAllXray">${ic('copy')}<span>Copy All ${links.length} Config Links</span></button>
      </div>`);
    $$('[data-qri]', $('#sheet')).forEach(b => {
      b.onclick = () => { const l = links[+b.dataset.qri]; $('#qrTarget').innerHTML = renderQrSvg(l.uri); $('#qrCaption').textContent = l.name; };
    });
    $$('[data-cpuri]', $('#sheet')).forEach(b => { b.onclick = () => copyText(b.dataset.cpuri, 'Link copied'); });
    $('#cpAllXray').onclick = () => copyText(links.map(l => l.uri).join('\n'), 'All Xray links copied');
  }

  function openXrayForm(proto = 'vless', existing = null) {
    if (STATE.me && STATE.me.role === 'viewer') return;
    const curProto = existing ? existing.proto : proto;
    openSheet(existing ? `Edit ${existing.username} (${curProto.toUpperCase()})` : `Create ${curProto.toUpperCase()} Client`, existing ? 'EDIT XRAY CLIENT' : 'XRAY HOT-PROVISION', `
      <form class="stack" id="xrayForm" autocomplete="off">
        <div class="row2">
          <label class="field"><span>Username</span><input name="username" required pattern="[A-Za-z0-9_-]{1,31}" value="${existing ? esc(existing.username) : ''}" placeholder="Enter username" autocomplete="off"/></label>
          <label class="field"><span>Protocol</span>
            <select name="proto">
              <option value="vless" ${curProto==='vless'?'selected':''}>VLESS</option>
              <option value="vmess" ${curProto==='vmess'?'selected':''}>VMess</option>
              <option value="trojan" ${curProto==='trojan'?'selected':''}>Trojan</option>
            </select>
          </label>
        </div>
        ${existing ? `<label class="field"><span>UUID / Trojan Key</span><input name="new_uuid" required class="mono" value="${esc(existing.uuid)}"/></label>` : ''}
        <div class="row3">
          <label class="field"><span>Days</span><div class="stepper"><button type="button">−</button><input name="days" type="number" min="1" value="${existing ? Math.max(1, daysLeft(existing.expiry)) : 30}" data-step="5"/><button type="button">+</button></div></label>
          <label class="field"><span>GB (0=∞)</span><div class="stepper"><button type="button">−</button><input name="gb_limit" type="number" min="0" step="any" value="${existing ? existing.gb_limit : 0}" data-step="10"/><button type="button">+</button></div></label>
          <label class="field"><span>User Limit (0=∞)</span><div class="stepper"><button type="button">−</button><input name="ip_limit" type="number" min="0" value="${existing ? existing.ip_limit : 2}" data-step="1"/><button type="button">+</button></div></label>
        </div>
        ${speedCapFieldHtml(existing)}
        ${dataResetBoxHtml(existing)}
        <div class="foot">
          <button type="button" class="btn" id="xCancel">Cancel</button>
          <button type="submit" class="btn btn-flame">${existing ? 'Save Changes' : 'Create Client'}</button>
        </div>
      </form>`);
    bindSteppers($('#sheet'));
    bindSpeedCapField($('#sheet'));
    if (existing) {
      bindDataResetFlow({
        root: $('#sheet'),
        existing,
        patchUrl: `/xray/${encodeURIComponent(existing.uuid)}`,
        onDone: renderXray
      });
    }
    $('#xCancel').onclick = closeSheet;
    $('#xrayForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        if (existing) {
          const r = await api(`/xray/${encodeURIComponent(existing.uuid)}`, { method: 'PATCH', body: fd });
          STATE.xrayProto = r.item.proto;
          toast(`Updated ${r.item.username}`);
          closeSheet();
          renderXray();
        } else {
          const r = await api('/xray', { method: 'POST', body: fd });
          STATE.xrayProto = r.item.proto;
          toast(`Created ${r.item.username}`);
          renderXray();
          showXrayLinks(r.item);
        }
      } catch (err) { toast(err.message, 'err'); }
    };
  }


  

  /* ═════════════════════ 3. ENGINE (Services & Listening Ports · 2s Sync) ═════════════════════ */
  async function renderEngine(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    let engBusy = false;
    let lastSvcKey = '';
    let lastPortKey = '';
    let engMounted = false;
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    setBayHead(
      'DAEMONS & PORTS',
      'Engine',
      'HAProxy · Nginx · Dropbear · WS-Proxy · Alyan Guard · Bot · Panel',
      isViewer ? '' : `
       <button class="btn sm" id="btnRefreshEng">${ic('refresh')}<span>Refresh</span></button>
       <button class="btn btn-flame sm" id="btnRestartAll">${ic('bolt')}<span>Restart Full Stack</span></button>`
    );

    const bindSvcActions = (svcHost) => {
      if (isViewer || !svcHost) return;
      $$('[data-svctog]', svcHost).forEach(b => {
        b.onclick = async () => {
          const act = b.dataset.run === '1' ? 'stop' : 'start';
          try {
            await api(`/service/${b.dataset.svctog}/${act}`, { method: 'POST' });
            toast(`${b.dataset.svctog}: ${act}`);
            drawEngine(true);
          } catch (err) { toast(err.message || 'Service action failed', 'err'); }
        };
      });
      $$('[data-svcrst]', svcHost).forEach(b => {
        b.onclick = async () => {
          try {
            await api(`/service/${b.dataset.svcrst}/restart`, { method: 'POST' });
            toast(`${b.dataset.svcrst}: restarted`);
            drawEngine(true);
          } catch (err) { toast(err.message || 'Restart failed', 'err'); }
        };
      });
      $$('[data-svclog]', svcHost).forEach(b => {
        b.onclick = async () => {
          try {
            const r = await api(`/service/${b.dataset.svclog}/logs`);
            openSheet(`${b.dataset.svclog} · Logs`, 'JOURNAL STREAM', `<pre class="term">${esc(r.logs)}</pre>`);
          } catch (err) { toast(err.message || 'Failed to load logs', 'err'); }
        };
      });
    };

    const drawEngine = async (force = false) => {
      const { services, ports } = await api('/engine', sig ? { signal: sig } : {});
      if (!STATE.isAlive(tok, 'engine')) return;

      if (!engMounted || !$('#engSvcHost')) {
        engMounted = true;
        mountViewHtml(`
          <div class="grid ${isViewer ? 'g1' : 'g2'}">
            <section class="mod" style="padding:18px 18px 8px">
              <div class="mod-h">
                <h3>${ic('engine')} System Daemons</h3>
                <span class="sub" id="engSvcMeta">0/0 running · live</span>
              </div>
              <div id="engSvcHost"></div>
            </section>
            ${isViewer ? '' : `
            <section class="mod">
              <div class="mod-h">
                <h3>${ic('globe')} Live Listening TCP Ports</h3>
                <span class="sub" id="engPortMeta">0 bound sockets</span>
              </div>
              <div class="port-groups" id="engPortHost"></div>
            </section>`}
          </div>`);
      }

      const svcMeta = $('#engSvcMeta');
      if (svcMeta) svcMeta.textContent = `${services.filter(s => s.status === 'running').length}/${services.length} running · live`;
      const svcKey = services.map(s => `${s.id}:${s.status}:${s.mem}:${s.uptime}`).join('|');
      if (force || svcKey !== lastSvcKey) {
        lastSvcKey = svcKey;
        const svcHost = $('#engSvcHost');
        const svcHtml = services.map(s => `
          <div class="svc ${s.status === 'running' ? 'on' : ''}">
            <div class="svc-ic">${ic(s.id.includes('xray') ? 'bolt' : s.id.includes('bot') ? 'send' : s.id.includes('mtproto') ? 'shield' : s.id.includes('zivpn') ? 'zivpn' : 'engine')}</div>
            <div>
              <div class="svc-n">${esc(s.name)} <span class="pill ${s.status === 'running' ? 'lit' : 'fire'}">${esc(s.status)}</span></div>
              <div class="svc-m"><span>${esc(s.desc)}</span><span>mem ${esc(s.mem)}</span><span>up ${esc(s.uptime)}</span></div>
            </div>
            ${isViewer ? '' : `
            <div class="svc-a">
              <button class="switch ${s.status === 'running' ? 'on' : ''}" title="${s.status === 'running' ? 'Stop' : 'Start'}" data-svctog="${esc(s.id)}" data-run="${s.status === 'running' ? '1' : '0'}"></button>
              <button class="icon-btn sm" title="Restart" data-svcrst="${esc(s.id)}">${ic('refresh')}</button>
              <button class="icon-btn sm" title="Logs" data-svclog="${esc(s.id)}">${ic('terminal')}</button>
            </div>`}
          </div>`).join('');
        patchHtmlKeepScroll(svcHost, svcHtml, force ? `f:${Date.now()}` : svcKey);
        bindSvcActions(svcHost);
      }

      if (!isViewer) {
        const portMeta = $('#engPortMeta');
        if (portMeta) portMeta.textContent = `${(ports || []).length} bound sockets`;
        const portKey = (ports || []).map(p => `${p.port}:${p.addr}:${p.proc}`).join('|');
        if (force || portKey !== lastPortKey) {
          lastPortKey = portKey;
          const pubPorts = (ports || []).filter(p => p.scope === 'public');
          const locPorts = (ports || []).filter(p => p.scope !== 'public');
          const portHtml = `
            <div class="pg">
              <h4>Public Internet · 0.0.0.0</h4>
              <div class="port-chips">
                ${pubPorts.map(p => `<div class="pc pub"><b>:${p.port}</b><span>${esc(p.note)}</span><em>${esc(p.proc)}</em></div>`).join('')}
              </div>
            </div>
            <div class="pg">
              <h4>Internal Loopback · 127.0.0.1</h4>
              <div class="port-chips">
                ${locPorts.map(p => `<div class="pc"><b>:${p.port}</b><span>${esc(p.note)}</span><em>${esc(p.proc)}</em></div>`).join('')}
              </div>
            </div>
            <div class="tbl-wrap">
              <table>
                <thead><tr><th>Port</th><th>Bind</th><th>Daemon</th><th>Role</th></tr></thead>
                <tbody>
                  ${ports.map(p => `<tr><td><b>${p.port}</b></td><td>${esc(p.addr)}</td><td>${esc(p.proc)}</td><td>${esc(p.note)}</td></tr>`).join('')}
                </tbody>
              </table>
            </div>`;
          patchHtmlKeepScroll($('#engPortHost'), portHtml, force ? `f:${Date.now()}` : portKey);
        }
      }
    };

    if (!isViewer) {
      const btnRef = $('#btnRefreshEng'); if (btnRef) btnRef.onclick = () => drawEngine(true);
      const btnRst = $('#btnRestartAll'); if (btnRst) btnRst.onclick = async () => {
        await api('/service/all/restart', { method: 'POST' });
        toast('Full tunneling stack restarted cleanly');
        drawEngine(true);
      };
    }
    await drawEngine(true);
    if (!STATE.isAlive(tok, 'engine')) return;
    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'engine') || document.hidden || engBusy) return;
      engBusy = true;
      try { await drawEngine(false); } catch {} finally { engBusy = false; }
    }, 2000);
  }

  /* ═════════════════════ 5. VPS INFO (Hardware, Wire-Speed Throughput & Bandwidth Pool · 1.5s Sync) ═════════════════════ */
  async function renderTelemetry(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    let telBusy = false;
    let telMounted = false;
    setBayHead(
      'SERVER SPECS & LIVE TRAFFIC',
      'VPS Info',
      'Hardware profile, persistent VPS bandwidth pool, kernel BBR + FQ & live NIC throughput'
    );
    const setTxt = (id, txt) => { const el = $(id); if (el && el.textContent !== String(txt)) el.textContent = String(txt); };

    const drawTel = async () => {
      const d = await api('/telemetry', sig ? { signal: sig } : {});
      if (!STATE.isAlive(tok, 'telemetry')) return;
      STATE.cfg = d.cfg; syncHud();
      const spRx = sparkPath(d.hist.rx, 460, 118);
      const spTx = sparkPath(d.hist.tx, 460, 118);
      const bw = extractBwMeta(d);
      const barPct = bw.limitBytes > 0 ? Math.min(100, Math.max(bw.usedBytes > 0 ? 1.5 : 0, bw.pct)) : 0;
      const bwStateCls = bw.capped ? 'crit' : (bw.pct >= 80 && bw.limitBytes > 0 ? 'warn' : 'hot');
      const bwPillCls = bw.capped ? 'fire' : (bw.pct >= 80 && bw.limitBytes > 0 ? 'ember' : 'lit');
      const bwPillTxt = bw.capped
        ? 'EXCEEDED · STOPPED'
        : (bw.limitBytes > 0 ? `${bw.pct.toFixed(1)}% · ${bw.pct >= 80 ? 'WARNING' : 'SAFE'}` : 'UNLIMITED');
      const bwHeadline = bw.limitBytes > 0
        ? `${fmtDecBytes(bw.usedBytes)} <small>/ ${bw.limitGb.toLocaleString()} GB (${esc(fmtCapStr(bw.limitGb))})</small>`
        : `${fmtDecBytes(bw.usedBytes)} <small>used · Unlimited Cap</small>`;
      const bwRemTxt = bw.limitBytes > 0
        ? `${fmtDecBytes(bw.remBytes)} left · Reset in ${bw.daysLeft}d`
        : `Cycle reset in ${bw.daysLeft}d`;

      if (!telMounted || !$('#telRxPath')) {
        telMounted = true;
        mountViewHtml(`
          <div class="grid g2">
            <section class="mod">
              <div class="mod-h"><h3>${ic('chart')} VPS Hardware &amp; Network Profile</h3><span class="pill lit">${esc(d.cfg.os)}</span></div>
              <dl class="kv">
                <dt>Domain / SNI</dt><dd>${esc(d.cfg.domain)}</dd>
                <dt>Public IPv4</dt><dd>${esc(d.cfg.ip)}</dd>
                <dt>Datacenter</dt><dd>${esc(d.cfg.location)} · ${esc(d.cfg.provider)}</dd>
                <dt>CPU Model</dt><dd>${esc(d.cfg.cpu_model)}</dd>
                <dt>Kernel</dt><dd>${esc(d.cfg.kernel)}</dd>
                <dt>System Uptime</dt><dd id="telUptime">${esc(d.cfg.uptime)}</dd>
                <dt>Memory</dt><dd id="telMem">${fmtBytes(d.ram_used)} / ${fmtBytes(d.ram_total)} (${d.ram_pct}%)</dd>
                <dt>Disk Volume</dt><dd id="telDisk">${fmtBytes(d.disk_used)} / ${fmtBytes(d.disk_total)} (${d.disk_pct}%)</dd>
                <dt>Cycle Traffic</dt><dd id="telTraffic">↓ ${fmtDecBytes(bw.cycleRx)} · ↑ ${fmtDecBytes(bw.cycleTx)}</dd>
              </dl>
            </section>

            <section class="mod hot">
              <div class="mod-h"><h3>${ic('bolt')} Live Wire-Speed Throughput</h3><span class="pill lit">BBR + FQ · Unthrottled</span></div>
              <div class="st-res" style="margin-bottom:14px">
                <div class="st"><span>DOWNLOAD RATE</span><b id="telRx">↓ ${fmtRate(d.rx_bps)}</b></div>
                <div class="st"><span>UPLOAD RATE</span><b id="telTx">↑ ${fmtRate(d.tx_bps)}</b></div>
                <div class="st"><span>LIVE TUNNELS</span><b id="telOnline">${d.ssh_online || 0} online</b></div>
              </div>
              <svg viewBox="0 0 460 118" preserveAspectRatio="none" class="spark">
                <defs>
                  <linearGradient id="telRxFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#ff3b1f" stop-opacity=".42"/><stop offset="1" stop-color="#ff3b1f" stop-opacity="0"/>
                  </linearGradient>
                </defs>
                <path id="telRxArea" d="${spRx.area}" fill="url(#telRxFill)"/>
                <path id="telRxPath" d="${spRx.line}" fill="none" stroke="#ff3b1f" stroke-width="2.2"/>
                <path id="telTxPath" d="${spTx.line}" fill="none" stroke="#ffb000" stroke-width="1.8" stroke-dasharray="4 3"/>
              </svg>
              <dl class="kv" style="margin-top:12px">
                <dt>Congestion Engine</dt><dd>TCP BBR + Fair Queue (FQ Pacing)</dd>
                <dt>Socket Mode</dt><dd>TCP_NODELAY · Zero Proxy Buffering · Zero Speed Cap</dd>
                <dt>CPU Load Avg</dt><dd id="telLoad">${esc(d.load)} (${d.cpu_pct}%)</dd>
              </dl>
            </section>

            <section class="mod span2 ${bwStateCls}" id="telBwCard">
              <div class="mod-h">
                <h3>${ic('bolt')} VPS Bandwidth Pool</h3>
                <div class="chips">
                  <span class="pill lit" id="telBwMode">${bw.mode === 'both' ? 'COMBINED (RX+TX)' : 'OUTBOUND (TX)'}</span>
                  <span class="pill ${bwPillCls}" id="telBwPill">${bwPillTxt}</span>
                </div>
              </div>
              <div class="bw-cap-alert" id="telBwAlert" ${bw.capped ? '' : 'hidden'}>
                Bandwidth cap reached. Tunnel daemons stopped safely to prevent overage — SSH :22 &amp; Webpanel remain online. Go to Settings to adjust limit or resume.
              </div>
              <div class="bw-top">
                <div class="bw-val" id="telBwVal">${bwHeadline}</div>
                <div class="bw-rem" id="telBwRem">${bwRemTxt}</div>
              </div>
              <div class="bw-bar-wrap" ${bw.limitBytes > 0 ? '' : 'hidden'} id="telBwBarWrap">
                <div class="bw-bar-fill ${bw.capped ? 'crit' : ''}" id="telBwBar" style="width:${barPct}%"></div>
              </div>
              <div class="st-res bw-st-grid">
                <div class="st"><span>OUTBOUND (TX)</span><b id="telBwTx">${fmtDecBytes(bw.cycleTx)}</b></div>
                <div class="st"><span>INBOUND (RX)</span><b id="telBwRx">${fmtDecBytes(bw.cycleRx)}</b></div>
                <div class="st"><span>ALL-TIME</span><b id="telBwAll">${fmtDecBytes(bw.allTotal)}</b></div>
                <div class="st"><span>SINCE REBOOT</span><b id="telBwBoot">${fmtDecBytes(bw.bootTotal)}</b></div>
              </div>
            </section>
          </div>`);
        return;
      }

      setTxt('#telUptime', d.cfg.uptime);
      setTxt('#telMem', `${fmtBytes(d.ram_used)} / ${fmtBytes(d.ram_total)} (${d.ram_pct}%)`);
      setTxt('#telDisk', `${fmtBytes(d.disk_used)} / ${fmtBytes(d.disk_total)} (${d.disk_pct}%)`);
      setTxt('#telTraffic', `↓ ${fmtDecBytes(bw.cycleRx)} · ↑ ${fmtDecBytes(bw.cycleTx)}`);
      setTxt('#telRx', `↓ ${fmtRate(d.rx_bps)}`);
      setTxt('#telTx', `↑ ${fmtRate(d.tx_bps)}`);
      setTxt('#telOnline', `${d.ssh_online || 0} online`);
      setTxt('#telLoad', `${d.load} (${d.cpu_pct}%)`);
      if ($('#telRxArea')) $('#telRxArea').setAttribute('d', spRx.area);
      if ($('#telRxPath')) $('#telRxPath').setAttribute('d', spRx.line);
      if ($('#telTxPath')) $('#telTxPath').setAttribute('d', spTx.line);
      const bwCard = $('#telBwCard');
      if (bwCard) bwCard.className = `mod span2 ${bwStateCls}`;
      setTxt('#telBwMode', bw.mode === 'both' ? 'COMBINED (RX+TX)' : 'OUTBOUND (TX)');
      const pillEl = $('#telBwPill');
      if (pillEl) {
        pillEl.className = `pill ${bwPillCls}`;
        if (pillEl.textContent !== bwPillTxt) pillEl.textContent = bwPillTxt;
      }
      if ($('#telBwAlert')) $('#telBwAlert').hidden = !bw.capped;
      const valEl = $('#telBwVal');
      if (valEl && valEl.innerHTML !== bwHeadline) valEl.innerHTML = bwHeadline;
      setTxt('#telBwRem', bwRemTxt);
      if ($('#telBwBarWrap')) $('#telBwBarWrap').hidden = !(bw.limitBytes > 0);
      if ($('#telBwBar')) {
        $('#telBwBar').style.width = `${barPct}%`;
        $('#telBwBar').classList.toggle('crit', bw.capped);
      }
      setTxt('#telBwTx', fmtDecBytes(bw.cycleTx));
      setTxt('#telBwRx', fmtDecBytes(bw.cycleRx));
      setTxt('#telBwAll', fmtDecBytes(bw.allTotal));
      setTxt('#telBwBoot', fmtDecBytes(bw.bootTotal));
    };

    await drawTel();
    if (!STATE.isAlive(tok, 'telemetry')) return;
    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'telemetry') || document.hidden || telBusy) return;
      telBusy = true;
      try { await drawTel(); } catch {} finally { telBusy = false; }
    }, 1500);
  }

  const OLD_STATIC_BANNER_DEFAULT = [
    "<font color='#ff2d2d'><b>⚡ ALYAN FLAME NETWORK ⚡</b></font><br>",
    "<font color='#ffb000'>Ultra-Low Latency SSH · WS (/alyan) · TLS 1.3</font><br>",
    "<font color='#9a94a6'>No Torrent · No Spam · Multi-Login Monitored</font>"
  ].join('');

  const BANNER_PRESETS = {
    flame_vip: [
      '<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font><br>',
      '<font color="#ff2d2d">🔥 <b>ALYAN FLAME NETWORK</b> 🔥</font><br>',
      '<font color="#ffc400">👑 <b>PREMIUM HIGH-SPEED SERVER</b> 👑</font><br>',
      '<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font><br>',
      '<font color="#a8a2b0">👤 Account :</font> <font color="#ffffff"><b>{{USERNAME}}</b></font> <font color="#22c55e">[{{STATUS}}]</font><br>',
      '<font color="#a8a2b0">📦 Data Left :</font> <font color="#ffc400"><b>{{DATA_LEFT}}</b></font> <font color="#6e6977">(Used: {{DATA_USED}})</font><br>',
      '<font color="#a8a2b0">⏳ Remaining :</font> <font color="#22c55e"><b>{{TIME_LEFT}}</b></font><br>',
      '<font color="#a8a2b0">📅 Expiry :</font> <font color="#38bdf8">{{EXPIRY_DATE}}</font><br>',
      '<font color="#a8a2b0">📱 Devices :</font> <font color="#ff7a00"><b>{{DEVICES}}</b></font><br>',
      '<font color="#a8a2b0">🌍 Location :</font> <font color="#ffffff">{{SERVER_LOC}}</font><br>',
      '<font color="#ff5a00">─────── ⚠️ RULES ⚠️ ───────</font><br>',
      '<font color="#ff4d4d">🚫 No Torrent · No DDoS · No Carding</font><br>',
      '<font color="#ff4d4d">🚫 Max Device Limit Strictly Enforced</font><br>',
      '<font color="#ff5a00">━━━━━━━━━━━━━━━━━━━━━━</font>'
    ].join('\n'),
    cyber_gold: [
      '<font color="#ffc400">╔══════════════════════╗</font><br>',
      '<font color="#ffc400">   ⚡ <b>ALYAN VIP TUNNEL</b> ⚡</font><br>',
      '<font color="#ff7a00">   🚀 Wire-Speed Low-Ping BBR</font><br>',
      '<font color="#ffc400">╚══════════════════════╝</font><br>',
      '<font color="#ffd36b">▸ User :</font> <font color="#ffffff"><b>{{USERNAME}}</b></font><br>',
      '<font color="#ffd36b">▸ Quota :</font> <font color="#22c55e"><b>{{DATA_LEFT}}</b></font> / <font color="#a8a2b0">{{DATA_LIMIT}}</font><br>',
      '<font color="#ffd36b">▸ Validity :</font> <font color="#38bdf8"><b>{{TIME_LEFT}}</b></font> ({{EXPIRY_DATE}})<br>',
      '<font color="#ffd36b">▸ Multi-Login :</font> <font color="#ff7a00"><b>{{DEVICES}} Devices</b></font><br>',
      '<font color="#6e6977">──────────────────────</font><br>',
      '<font color="#ff4d4d">⚠️ Torrent &amp; File Sharing = Auto Suspend</font>'
    ].join('\n'),
    neon_pulse: [
      '<font color="#38bdf8">──────────────────────</font><br>',
      '<font color="#f43f5e">⚡ <b>ALYAN</b> ⚡</font> <font color="#ffc400"><b>PREMIUM SERVER</b> 👑</font><br>',
      '<font color="#38bdf8">──────────────────────</font><br>',
      '<font color="#fbbf24">👤 User :</font> <font color="#22c55e"><b>{{USERNAME}}</b></font><br>',
      '<font color="#fbbf24">📊 Data Left :</font> <font color="#22c55e"><b>{{DATA_LEFT}}</b></font><br>',
      '<font color="#fbbf24">📅 Expiry :</font> <font color="#22c55e"><b>{{TIME_LEFT}} ({{EXPIRY_DATE}})</b></font><br>',
      '<font color="#fbbf24">📱 Limit :</font> <font color="#38bdf8"><b>{{DEVICES}}</b></font><br>',
      '<font color="#fbbf24">🚀 Speed :</font> <font color="#22c55e"><b>High Speed &amp; Gaming Ping</b></font><br>',
      '<font color="#f43f5e">──── ⚠️ RULES ⚠️ ────</font><br>',
      '<font color="#ef4444">🚫 No Spam / No Torrent / No Sharing</font>'
    ].join('\n'),
    minimal_clean: [
      '<font color="#ff5a00"><b>🔥 ALYAN NETWORK · {{SERVER_LOC}}</b></font><br>',
      '<font color="#6e6977">──────────────────────</font><br>',
      '<font color="#ffffff">User: <b>{{USERNAME}}</b> · {{STATUS}}</font><br>',
      '<font color="#ffc400">Data: <b>{{DATA_LEFT}}</b> left (of {{DATA_LIMIT}})</font><br>',
      '<font color="#22c55e">Time: <b>{{TIME_LEFT}}</b> · Devices: <b>{{DEVICES}}</b></font><br>',
      '<font color="#6e6977">──────────────────────</font><br>',
      '<font color="#a8a2b0">Low-Ping BBR Engine · No Torrent Allowed</font>'
    ].join('\n')
  };

  function bannerVarsForAccount(u, cfg) {
    const usedB = Math.max(0, Number(u.used_bytes || 0));
    const gbLim = Number(u.gb_limit || 0);
    const ipLim = Math.max(0, Number(u.ip_limit || 0));
    const online = Math.max(0, Number(u.online || 0));
    const trialExp = Number(u.trial_exp || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    let statusLbl = (u.status || 'active').toLowerCase() === 'active' ? (trialExp > 0 ? 'QUICK TRIAL' : 'ACTIVE') : 'DISABLED';
    const dataLeft = gbLim > 0 ? fmtBytes(Math.max(0, gbLim * 1073741824 - usedB)) : 'Unlimited';
    const dataLim = gbLim > 0 ? `${gbLim % 1 ? gbLim.toFixed(2) : gbLim} GB` : 'Unlimited';
    let timeLeft = 'Active';
    let expDisp = u.expiry || 'Unlimited';
    if (trialExp > 0) {
      const rem = Math.max(0, trialExp - nowSec);
      const mins = Math.max(1, Math.ceil(rem / 60));
      timeLeft = rem <= 0 ? 'Expired' : (mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h ${mins % 60}m`);
      expDisp = new Date(trialExp * 1000).toTimeString().slice(0, 5);
    } else if (u.expiry) {
      const d = Math.round((new Date(u.expiry + 'T00:00:00') - new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00')) / 86400000);
      timeLeft = d < 0 ? 'Expired' : (d === 0 ? 'Expires Today' : (d === 1 ? '1 Day' : `${d} Days`));
    }
    return {
      USERNAME: u.username || 'Member',
      STATUS: statusLbl,
      DATA_LEFT: dataLeft,
      DATA_USED: fmtBytes(usedB),
      DATA_LIMIT: dataLim,
      TIME_LEFT: timeLeft,
      EXPIRY_DATE: expDisp,
      DEVICES: ipLim > 0 ? `${online} / ${ipLim}` : `${online} / Unlimited`,
      SERVER_DOMAIN: (cfg && cfg.domain) || 'localhost',
      SERVER_LOC: (cfg && cfg.location) || 'Cloud Edge'
    };
  }

  function renderBannerPreviewHtml(rawTpl, vars, dynamicOn) {
    let safe = String(rawTpl || '');
    if (dynamicOn && vars) {
      Object.keys(vars).forEach(k => {
        safe = safe.split(`{{${k}}}`).join(esc(vars[k]));
      });
    }
    // Strip scripts/event attrs while keeping safe banner formatting tags (<font>, <b>, <i>, <u>, <br>, <center>, <h4>)
    safe = safe
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
      .replace(/<font\s+color\s*=\s*['"]?([#a-zA-Z0-9(),.\s]+)['"]?\s*>/gi, (_, c) => `<span style="color:${esc(c.trim())}">`)
      .replace(/<\/font>/gi, '</span>');
    return safe;
  }

  /* ═════════════════════ 6. SETTINGS (Domain, SSL, Port, Admin Security) ═════════════════════ */
  async function renderForge(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const { cfg } = await api('/auth/me', sig ? { signal: sig } : {});
    if (!STATE.isAlive(tok, 'forge')) return;
    STATE.cfg = cfg; syncHud();
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    const isSuper = STATE.me && STATE.me.role === 'super';
    setBayHead(
      'SYSTEM CONFIGURATION',
      'Settings',
      'Domain & SSL · Webpanel Port · Admin Security & Stack Repair · VPS Bandwidth · 2FA'
    );

    mountViewHtml(`
      <div class="grid g2">
        <!-- Domain, SSL & Panel Port -->
        <section class="mod ${isViewer ? 'span2' : ''}">
          <div class="mod-h"><h3>${ic('globe')} Domain, SSL &amp; Panel Port</h3><span class="pill lit">SSL valid · ${cfg.ssl_days}d</span></div>
          <form class="stack" id="domForm" autocomplete="off">
            <div class="row2">
              <label class="field"><span>Custom Tunnel Domain</span><input name="domain" required value="${esc(cfg.domain)}" ${!isSuper ? 'readonly disabled' : ''}/></label>
              <label class="field"><span>Web Panel HTTPS Port</span><input name="panel_port" type="number" min="1024" max="65535" required value="${cfg.panel_port}" ${!isSuper ? 'readonly disabled' : ''}/></label>
            </div>
            <p class="note">${isSuper ? 'Changing domain automatically issues a fresh Let\'s Encrypt EC-256 certificate, rebuilds the HAProxy PEM bundle, and reloads Nginx without dropping active sessions.' : 'Global domain &amp; panel port can only be changed by a Super Admin.'}</p>
            ${!isSuper ? '' : `
            <div class="chips">
              <button type="submit" class="btn btn-flame sm">${ic('check')}<span>Apply Domain &amp; Port</span></button>
              <button type="button" class="btn sm" id="btnRenewSsl">${ic('lock')}<span>Issue / Renew SSL</span></button>
            </div>`}
          </form>
        </section>

        <!-- Admin Security & Stack Repair -->
        ${isViewer ? '' : `
        <section class="mod">
          <div class="mod-h"><h3>${ic('key')} Admin Security${isSuper ? ' &amp; Stack Repair' : ''}</h3><span class="sub">${isSuper ? 'Username, Password &amp; Stack Tune' : 'Username &amp; Password'}</span></div>
          <form class="stack" id="pwForm" autocomplete="off">
            <label class="field"><span>Change Admin Username</span><input name="new_username" pattern="[A-Za-z0-9_-]{3,24}" value="${esc(STATE.me.username)}" placeholder="Enter username" autocomplete="off"/><small>a-z, A-Z, 0-9, _ - (3-24 chars)</small></label>
            <div class="row2">
              <label class="field"><span>New Password</span><input name="new_password" type="password" minlength="6" placeholder="Enter new password (blank = keep)" autocomplete="new-password"/></label>
              <label class="field"><span>Confirm Password</span><input name="confirm_password" type="password" minlength="6" placeholder="Confirm password" autocomplete="new-password"/></label>
            </div>
            ${isSuper ? '<p class="note">One-click Stack Repair re-applies unthrottled Kernel BBR + FQ pacing, clears any NIC traffic shapers, and syncs HAProxy, Nginx, OpenSSH &amp; Dropbear.</p>' : ''}
            <div class="chips">
              <button type="submit" class="btn btn-flame sm">${ic('lock')}<span>Save Credentials</span></button>
              ${isSuper ? `<button type="button" class="btn sm" id="btnFixStack">${ic('refresh')}<span>Fix &amp; Optimize Stack</span></button>` : ''}
            </div>
          </form>
        </section>`}

        ${STATE.me && STATE.me.role === 'super' ? (() => {
          const bw = extractBwMeta({ cfg });
          const initUnit = bw.limitGb >= 1000 || bw.limitGb === 0 ? 'TB' : 'GB';
          const initNum = bw.limitGb === 0 ? 0 : (initUnit === 'TB' ? +(bw.limitGb / 1000).toFixed(3) : +bw.limitGb.toFixed(1));
          const bwPillCls = bw.capped ? 'fire' : (bw.limitGb > 0 ? 'lit' : '');
          const bwPillTxt = bw.capped ? 'CAPPED · STOPPED' : (bw.limitGb > 0 ? `ACTIVE · ${fmtCapStr(bw.limitGb)}` : 'UNLIMITED');
          return `
        <!-- VPS Bandwidth Cap & Guard -->
        <section class="mod span2">
          <div class="mod-h">
            <h3>${ic('bolt')} VPS Bandwidth Cap &amp; Guard</h3>
            <span class="pill ${bwPillCls}" id="bwSetPill">${bwPillTxt}</span>
          </div>
          <form class="stack" id="vpsBwForm" autocomplete="off">
            <div class="bw-presets" id="bwPresets">
              ${[0, 3000, 3500, 4000, 4500, 5000].map(g => `<button type="button" class="bw-preset ${Math.round(bw.limitGb) === g ? 'on' : ''}" data-gb="${g}">${g === 0 ? 'Unlim' : (g / 1000) + ' TB'}</button>`).join('')}
            </div>
            <div class="bw-cfg-row">
              <label class="field">
                <span>Custom Bandwidth Limit (0 = Unlimited)</span>
                <div class="bw-inp-pair">
                  <input id="bwLimVal" name="limit_val" type="number" min="0" step="0.1" value="${initNum}" required/>
                  <select id="bwLimUnit" name="limit_unit">
                    <option value="TB" ${initUnit === 'TB' ? 'selected' : ''}>TB</option>
                    <option value="GB" ${initUnit === 'GB' ? 'selected' : ''}>GB</option>
                  </select>
                </div>
              </label>
              <label class="field">
                <span>Traffic Count Mode</span>
                <select id="bwModeSel" name="mode">
                  <option value="tx" ${bw.mode === 'tx' ? 'selected' : ''}>Outbound Only (TX)</option>
                  <option value="both" ${bw.mode === 'both' ? 'selected' : ''}>Combined (RX + TX)</option>
                </select>
              </label>
              <label class="field">
                <span>Cycle Reset Day (1-28)</span>
                <input id="bwResetDay" name="reset_day" type="number" min="1" max="28" value="${bw.resetDay}" required/>
              </label>
            </div>
            <p class="note">Current cycle usage: <b>${fmtDecBytes(bw.usedBytes)}</b> (${bw.mode === 'both' ? 'RX+TX' : 'Outbound TX'}) · Cycle resets every month on day <b>${bw.resetDay}</b> (${bw.daysLeft}d left). Telegram alerts fire at <b>80%</b>, <b>90%</b> &amp; <b>100%</b>; at <b>100%</b> tunnel services stop safely while SSH :22, Webpanel &amp; Telegram Bot remain online.</p>
            <div class="bw-cap-alert" id="bwConfirmWarn" hidden>
              Current cycle usage (${fmtDecBytes(bw.usedBytes)}) already meets or exceeds this limit — saving will stop tunnel services immediately. Click <b>Save Bandwidth Cap</b> again to confirm.
            </div>
            <div class="chips">
              <button type="submit" class="btn btn-flame sm">${ic('check')}<span>Save Bandwidth Cap</span></button>
              <button type="button" class="btn sm" id="btnBwReset">${ic('refresh')}<span>Reset Cycle Usage</span></button>
              ${bw.capped ? `<button type="button" class="btn btn-danger sm" id="btnBwResume">${ic('power')}<span>Resume All Tunnels</span></button>` : ''}
            </div>
          </form>
        </section>`;
        })() : ''}

        ${STATE.me && STATE.me.role === 'super' ? (() => {
          const sec = cfg.security || {};
          return `
        <!-- Login Security & 2FA -->
        <section class="mod span2">
          <div class="mod-h">
            <h3>${ic('shield')} Login Security &amp; Telegram 2FA</h3>
            <span class="pill ${sec.twofa_enabled ? 'lit' : ''}">${sec.twofa_enabled ? '2FA ACTIVE' : '2FA OFF'}</span>
          </div>
          <form class="stack" id="secForm" autocomplete="off">
            <div class="row2">
              <div class="data-reset-box">
                <div class="dr-meta">
                  <small>Mode 3 · Login Alerts</small>
                  <b>Telegram Alert on Login &amp; Failed Attempts</b>
                </div>
                <button type="button" id="togAlerts" class="switch ${sec.login_alerts !== false ? 'on' : ''}" data-val="${sec.login_alerts !== false ? '1' : '0'}"></button>
              </div>
              <div class="data-reset-box">
                <div class="dr-meta">
                  <small>Mode 2 · 2FA Approval</small>
                  <b>Require Telegram Approve / OTP on Every Login</b>
                </div>
                <button type="button" id="togTwofa" class="switch ${sec.twofa_enabled ? 'on' : ''}" data-val="${sec.twofa_enabled ? '1' : '0'}"></button>
              </div>
            </div>
            <label class="field">
              <span>Master Recovery Password (Emergency Bypass when Telegram Bot is down)</span>
              <input name="master_password" type="password" minlength="6" placeholder="${sec.has_master ? 'Master password is set (enter new to change)' : 'Set emergency master password (min 6 chars)'}" autocomplete="new-password"/>
              <small>${sec.has_master ? '✓ Master Recovery Password configured' : '⚠ Not set yet — recommended before turning on 2FA'}</small>
            </label>
            <div>
              <button type="submit" class="btn btn-flame sm">${ic('lock')}<span>Save Security Settings</span></button>
            </div>
          </form>
        </section>`;
        })() : ''}
      </div>`);

    if (!isViewer) {
      if (isSuper && $('#domForm')) {
        $('#domForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            await api('/settings', { method: 'POST', body: { domain: fd.domain, panel_port: +fd.panel_port } });
            toast('Domain & Panel port updated');
            renderForge();
          } catch (err) { toast(err.message || 'Failed to update domain/port', 'err'); }
        };
      }
      if (isSuper && $('#btnRenewSsl')) {
        $('#btnRenewSsl').onclick = async () => {
          try {
            await api('/settings', { method: 'POST', body: { ssl_renew: true } });
            toast('SSL certificate renewed & HAProxy bundle synced');
            renderForge();
          } catch (err) { toast(err.message || 'SSL renewal failed', 'err'); }
        };
      }
      $('#pwForm').onsubmit = async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const body = {};
        const trimmedU = (fd.new_username || '').trim();
        if (trimmedU && trimmedU !== STATE.me.username) {
          body.new_username = trimmedU;
        }
        if (fd.new_password) {
          if (fd.new_password !== fd.confirm_password) {
            toast('Passwords do not match', 'err');
            return;
          }
          body.new_password = fd.new_password;
        }
        if (!body.new_username && !body.new_password) {
          toast('No changes submitted', 'err');
          return;
        }
        try {
          await api('/settings', { method: 'POST', body });
          if (body.new_username) {
            STATE.me.username = body.new_username;
            syncHud();
          }
          toast('Admin credentials updated successfully');
          renderForge();
        } catch (err) {
          toast(err.message, 'err');
        }
      };
      if (isSuper && $('#btnFixStack')) {
        $('#btnFixStack').onclick = async () => {
          try {
            await api('/settings', { method: 'POST', body: { maint: 'fix_ws_ssl_stack' } });
            await api('/service/all/restart', { method: 'POST' });
            toast('Wire-Speed BBR+FQ + SSH-WS + SSL stack optimized & restarted');
          } catch (err) { toast(err.message || 'Stack optimization failed', 'err'); }
        };
      }
      if ($('#vpsBwForm')) {
        const bwMeta = extractBwMeta({ cfg });
        const limInp = $('#bwLimVal');
        const unitSel = $('#bwLimUnit');
        const warnBox = $('#bwConfirmWarn');
        let bwWarnArmed = false;
        const syncPresetActive = () => {
          const curGb = unitSel.value === 'TB' ? (Number(limInp.value) || 0) * 1000 : (Number(limInp.value) || 0);
          $$('#bwPresets .bw-preset').forEach(b => b.classList.toggle('on', Math.abs(Number(b.dataset.gb) - curGb) < 0.05));
          bwWarnArmed = false;
          if (warnBox) warnBox.hidden = true;
        };
        $$('#bwPresets .bw-preset').forEach(b => {
          b.onclick = () => {
            const g = Number(b.dataset.gb) || 0;
            if (g === 0) {
              limInp.value = 0; unitSel.value = 'TB';
            } else {
              unitSel.value = 'TB'; limInp.value = +(g / 1000).toFixed(2);
            }
            syncPresetActive();
          };
        });
        limInp.addEventListener('input', syncPresetActive);
        unitSel.addEventListener('change', syncPresetActive);
        $('#vpsBwForm').onsubmit = async (e) => {
          e.preventDefault();
          const rawVal = Math.max(0, Number(limInp.value) || 0);
          const limitGb = unitSel.value === 'TB' ? +(rawVal * 1000).toFixed(3) : +rawVal.toFixed(3);
          const modeVal = $('#bwModeSel').value === 'both' ? 'both' : 'tx';
          const resetDay = Math.max(1, Math.min(28, parseInt($('#bwResetDay').value, 10) || 1));
          const curUsed = modeVal === 'both' ? (bwMeta.cycleRx + bwMeta.cycleTx) : bwMeta.cycleTx;
          if (limitGb > 0 && curUsed >= limitGb * 1000000000 && !bwWarnArmed) {
            bwWarnArmed = true;
            if (warnBox) warnBox.hidden = false;
            return;
          }
          try {
            const r = await api('/settings', { method: 'POST', body: { vps_bw: { limit_gb: limitGb, mode: modeVal, reset_day: resetDay } } });
            if (r.cfg) STATE.cfg = r.cfg;
            toast(limitGb > 0 ? `VPS bandwidth cap set to ${fmtCapStr(limitGb)} (${modeVal === 'both' ? 'RX+TX' : 'Outbound TX'})` : 'VPS bandwidth cap set to Unlimited');
            renderForge();
          } catch (err) { toast(err.message, 'err'); }
        };
        if ($('#btnBwReset')) {
          $('#btnBwReset').onclick = async () => {
            try {
              const r = await api('/settings', { method: 'POST', body: { vps_bw: { action: 'reset' } } });
              if (r.cfg) STATE.cfg = r.cfg;
              toast('VPS bandwidth cycle usage reset to 0');
              renderForge();
            } catch (err) { toast(err.message, 'err'); }
          };
        }
        if ($('#btnBwResume')) {
          $('#btnBwResume').onclick = async () => {
            try {
              const r = await api('/settings', { method: 'POST', body: { vps_bw: { action: 'resume' } } });
              if (r.cfg) STATE.cfg = r.cfg;
              toast('All tunnel services resumed');
              renderForge();
            } catch (err) { toast(err.message, 'err'); }
          };
        }
      }
      if ($('#secForm')) {
        const bindTog = (id) => {
          const el = $(id);
          if (!el) return;
          el.onclick = () => {
            const nxt = el.dataset.val === '1' ? '0' : '1';
            el.dataset.val = nxt;
            el.classList.toggle('on', nxt === '1');
          };
        };
        bindTog('#togAlerts');
        bindTog('#togTwofa');
        $('#secForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          const secBody = {
            login_alerts: $('#togAlerts').dataset.val === '1',
            twofa_enabled: $('#togTwofa').dataset.val === '1',
          };
          if (fd.master_password && fd.master_password.trim()) {
            secBody.master_password = fd.master_password.trim();
          }
          try {
            const r = await api('/settings', { method: 'POST', body: { security: secBody } });
            if (r.cfg) STATE.cfg = r.cfg;
            toast('Login Security & 2FA settings saved');
            renderForge();
          } catch (err) { toast(err.message, 'err'); }
        };
      }
    }
  }

  /* ═════════════════════ 6B. BANNER (Dynamic SSH Handshake Banner Studio) ═════════════════════ */
  async function renderBanner(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const [{ cfg }, sshRes] = await Promise.all([
      api('/auth/me', sig ? { signal: sig } : {}),
      api('/ssh', sig ? { signal: sig } : {}).catch(() => ({ items: [] }))
    ]);
    if (!STATE.isAlive(tok, 'banner')) return;
    STATE.cfg = cfg; syncHud();
    const isViewer = !(STATE.me && STATE.me.role === 'super');
    const allSshUsers = (sshRes && Array.isArray(sshRes.items)) ? sshRes.items : [];
    const sshPreviewUsers = allSshUsers.length
      ? allSshUsers
      : [{ username: 'Alyan', status: 'active', used_bytes: 1245184000, gb_limit: 50, ip_limit: 2, online: 1, expiry: daysFromNow(29), trial_exp: 0, dynamic_banner: true }];
    const selectedDynSet = new Set(allSshUsers.filter(u => u.dynamic_banner).map(u => u.username));
    const defaultPrevIdx = Math.max(0, sshPreviewUsers.findIndex(u => selectedDynSet.has(u.username) || u.dynamic_banner));
    const dynOnInit = cfg.banner_dynamic !== false;
    const staticBannerInit = cfg.banner_static || OLD_STATIC_BANNER_DEFAULT;
    setBayHead(
      'SSH HANDSHAKE STUDIO',
      'Banner',
      'Dynamic per-user SSH banners · Ready Flame presets · Old static fallback & Live client preview'
    );

    mountViewHtml(`
      <section class="mod bn-mod">
        <div class="mod-h">
          <h3>${ic('banner')} Dynamic SSH Handshake Banner Studio</h3>
          <div class="chips">
            <span class="pill ${dynOnInit ? 'lit' : ''}" id="dynBannerPill">${dynOnInit ? 'SELECTED USERS DYNAMIC' : 'STATIC MODE'}</span>
            ${isViewer ? '' : `<button type="button" id="togDynBanner" class="switch ${dynOnInit ? 'on' : ''}" data-val="${dynOnInit ? '1' : '0'}" title="Toggle Selected-User Dynamic SSH Banners"></button>`}
          </div>
        </div>
        <form class="bn-studio" id="bannerForm" autocomplete="off">
          <div class="bn-ed-col">
            <div class="bn-subhead"><span>1. Ready Flame Presets</span><small>1-Click Styles</small></div>
            <div class="bn-presets" id="bnPresets">
              <button type="button" class="bn-preset" data-preset="flame_vip" ${isViewer ? 'disabled' : ''}><b>🔥 Flame VIP</b><small>Alyan Signature</small></button>
              <button type="button" class="bn-preset" data-preset="cyber_gold" ${isViewer ? 'disabled' : ''}><b>👑 Royal Gold</b><small>Premium Card</small></button>
              <button type="button" class="bn-preset" data-preset="neon_pulse" ${isViewer ? 'disabled' : ''}><b>⚡ Neon Pulse</b><small>DarkTunnel Pro</small></button>
              <button type="button" class="bn-preset" data-preset="minimal_clean" ${isViewer ? 'disabled' : ''}><b>🛡️ Minimal Box</b><small>Compact &amp; Clean</small></button>
            </div>

            <div class="bn-subhead">
              <span>2. Select Dynamic Banner Users</span>
              <div class="chips">
                <small id="bnDynCount">${selectedDynSet.size} / ${allSshUsers.length} Selected</small>
                ${isViewer ? '' : `
                <button type="button" class="bn-mini-btn" id="bnSelAll">All</button>
                <button type="button" class="bn-mini-btn" id="bnSelNone">None</button>`}
              </div>
            </div>
            <div class="bn-users" id="bnUsers">
              ${allSshUsers.length
                ? allSshUsers.map(u => {
                    const chk = selectedDynSet.has(u.username);
                    return `<label class="bn-uchip ${chk ? 'on' : ''}"><input type="checkbox" value="${esc(u.username)}" ${chk ? 'checked' : ''} ${isViewer ? 'disabled' : ''}/><span>${esc(u.username)}</span></label>`;
                  }).join('')
                : '<small class="muted">Create an SSH user first — unselected users receive the Old Static Banner.</small>'}
            </div>

            <div class="bn-subhead">
              <span>3. Dynamic Banner HTML / Text Template</span>
              <div class="bn-colors" id="bnColors">
                <button type="button" class="bn-col" style="color:#ff3b1f" data-col="#ff3b1f" ${isViewer ? 'disabled' : ''}>Red</button>
                <button type="button" class="bn-col" style="color:#ff7a00" data-col="#ff7a00" ${isViewer ? 'disabled' : ''}>Orange</button>
                <button type="button" class="bn-col" style="color:#ffc400" data-col="#ffc400" ${isViewer ? 'disabled' : ''}>Gold</button>
                <button type="button" class="bn-col" style="color:#22c55e" data-col="#22c55e" ${isViewer ? 'disabled' : ''}>Green</button>
                <button type="button" class="bn-col" style="color:#38bdf8" data-col="#38bdf8" ${isViewer ? 'disabled' : ''}>Cyan</button>
              </div>
            </div>
            <label class="field">
              <textarea class="bn-textarea" id="bannerEditor" name="banner" ${isViewer ? 'readonly disabled' : ''}>${esc(cfg.banner || BANNER_PRESETS.flame_vip)}</textarea>
              <small>Shown ONLY to checked users above when Dynamic Mode is ON · Pure SSH-2.0-Alyan_Server ident.</small>
            </label>

            <div class="bn-subhead">
              <span>4. Old / Static Banner (Other Users &amp; Static Mode)</span>
              ${isViewer ? '' : `<button type="button" class="bn-mini-btn" id="btnRestoreStaticBanner">Reset Old Default</button>`}
            </div>
            <label class="field">
              <textarea class="bn-textarea-sm" id="bannerStaticEditor" name="banner_static" ${isViewer ? 'readonly disabled' : ''}>${esc(staticBannerInit)}</textarea>
              <small>Unchecked users (and all users when Dynamic Mode is OFF) see this banner automatically.</small>
            </label>

            ${isViewer ? '' : `
            <div class="chips">
              <button type="submit" class="btn btn-flame sm">${ic('check')}<span>Save &amp; Apply Banner</span></button>
              <button type="button" class="btn sm" id="btnRestoreBanner">${ic('refresh')}<span>Load Flame VIP Default</span></button>
            </div>`}
          </div>

          <div class="bn-prev-col">
            <div class="bn-subhead"><span>Live Client Preview</span><span class="bn-mode-badge" id="bnPreviewBadge">DYNAMIC USER</span></div>
            <div class="row2">
              <label class="field"><span>Preview User</span>
                <select id="bnUserSel">
                  ${sshPreviewUsers.map((u, idx) => `<option value="${idx}" ${idx === defaultPrevIdx ? 'selected' : ''}>${esc(u.username)} (${u.gb_limit > 0 ? fmtBytes(Math.max(0, u.gb_limit * 1073741824 - (u.used_bytes || 0))) : 'Unlim'})</option>`).join('')}
                </select>
              </label>
              <label class="field"><span>App View</span>
                <select id="bnAppSel">
                  <option value="dt">DarkTunnel Log</option>
                  <option value="hc">HTTP Custom Popup</option>
                </select>
              </label>
            </div>
            <div class="bn-phone">
              <div class="bn-phone-bar"><span>4:49 · 42 KB/s</span><span class="bn-phone-notch"></span><span>4G+</span></div>
              <div class="bn-dt-box" id="bnDtView">
                <div class="bn-dt-top"><span>DarkTunnel</span><span class="bn-dt-badge">Connected</span></div>
                <div class="bn-dt-log">
                  <div class="dim-ln">[16:49:18] Response: HTTP/1.1 101 Switching Protocols</div>
                  <div class="srv-ln">[16:49:18] SSH-2.0-Alyan_Server</div>
                  <div class="dim-ln">[16:49:19] Server Message:</div>
                  <div class="bn-render" id="bnPreviewDt"></div>
                  <div class="ok-ln">[16:49:19] Connected · Wire-Speed BBR</div>
                </div>
              </div>
              <div class="bn-dt-box" id="bnHcView" hidden>
                <div class="bn-dt-top"><span>HTTP Custom</span><span class="bn-dt-badge">SSH READY</span></div>
                <div class="bn-hc-box">
                  <div class="bn-render" id="bnPreviewHc"></div>
                </div>
              </div>
            </div>
          </div>
        </form>
      </section>`);

    const bnEd = $('#bannerEditor');
    const bnStaticEd = $('#bannerStaticEditor');
    const bnUserSel = $('#bnUserSel');
    const bnAppSel = $('#bnAppSel');
    const bnDynBtn = $('#togDynBanner');
    const bnDynPill = $('#dynBannerPill');
    const bnPreviewBadge = $('#bnPreviewBadge');
    const bnDynCount = $('#bnDynCount');
    const getSelectedBannerUsers = () => $$('#bnUsers input[type="checkbox"]:checked').map(c => c.value);
    const syncDynCount = () => {
      const sel = getSelectedBannerUsers();
      $$('#bnUsers .bn-uchip').forEach(lbl => {
        const cb = $('input', lbl);
        lbl.classList.toggle('on', Boolean(cb && cb.checked));
      });
      if (bnDynCount) bnDynCount.textContent = `${sel.length} / ${allSshUsers.length} Selected`;
    };
    const updateBannerPreview = () => {
      if (!bnEd) return;
      const uObj = sshPreviewUsers[+(bnUserSel ? bnUserSel.value : defaultPrevIdx)] || sshPreviewUsers[0];
      const dyn = bnDynBtn ? bnDynBtn.dataset.val === '1' : dynOnInit;
      const selSet = new Set(getSelectedBannerUsers());
      const userChecked = allSshUsers.length ? selSet.has(uObj.username) : Boolean(uObj.dynamic_banner);
      const tpl = dyn ? bnEd.value : ((bnStaticEd && bnStaticEd.value) || OLD_STATIC_BANNER_DEFAULT);
      const html = renderBannerPreviewHtml(tpl, bannerVarsForAccount(uObj, cfg), dyn);
      if ($('#bnPreviewDt')) $('#bnPreviewDt').innerHTML = html;
      if ($('#bnPreviewHc')) $('#bnPreviewHc').innerHTML = html;
      if (bnPreviewBadge) {
        bnPreviewBadge.textContent = !dyn
          ? 'OLD STATIC BANNER'
          : (userChecked ? 'SELECTED · DYNAMIC' : 'DYNAMIC PREVIEW');
        bnPreviewBadge.classList.toggle('old', !dyn);
      }
    };
    if (bnEd) {
      if (bnUserSel) bnUserSel.addEventListener('change', updateBannerPreview);
      if (bnAppSel) bnAppSel.addEventListener('change', () => {
        const isDt = bnAppSel.value === 'dt';
        $('#bnDtView').hidden = !isDt;
        $('#bnHcView').hidden = isDt;
      });
      $$('#bnPresets .bn-preset').forEach(x => {
        if (BANNER_PRESETS[x.dataset.preset] && bnEd.value.trim() === BANNER_PRESETS[x.dataset.preset].trim()) {
          x.classList.add('on');
        }
      });
      updateBannerPreview();
    }

    if (!isViewer) {
      if (bnEd) {
        bnEd.addEventListener('input', updateBannerPreview);
        if (bnStaticEd) bnStaticEd.addEventListener('input', updateBannerPreview);
        $$('#bnUsers input[type="checkbox"]').forEach(cb => {
          cb.addEventListener('change', () => { syncDynCount(); updateBannerPreview(); });
        });
        if ($('#bnSelAll')) {
          $('#bnSelAll').onclick = () => {
            $$('#bnUsers input[type="checkbox"]').forEach(cb => { cb.checked = true; });
            syncDynCount(); updateBannerPreview();
          };
        }
        if ($('#bnSelNone')) {
          $('#bnSelNone').onclick = () => {
            $$('#bnUsers input[type="checkbox"]').forEach(cb => { cb.checked = false; });
            syncDynCount(); updateBannerPreview();
          };
        }
        if (bnDynBtn) {
          bnDynBtn.onclick = () => {
            const nxt = bnDynBtn.dataset.val === '1' ? '0' : '1';
            bnDynBtn.dataset.val = nxt;
            bnDynBtn.classList.toggle('on', nxt === '1');
            if (bnDynPill) {
              bnDynPill.textContent = nxt === '1' ? 'SELECTED USERS DYNAMIC' : 'STATIC MODE';
              bnDynPill.classList.toggle('lit', nxt === '1');
            }
            updateBannerPreview();
          };
        }
        $$('#bnPresets .bn-preset').forEach(b => {
          b.onclick = () => {
            $$('#bnPresets .bn-preset').forEach(x => x.classList.remove('on'));
            b.classList.add('on');
            const p = BANNER_PRESETS[b.dataset.preset];
            if (p) { bnEd.value = p; updateBannerPreview(); }
          };
        });
        $$('#bnColors .bn-col').forEach(b => {
          b.onclick = () => {
            const c = b.dataset.col || '#ff5a00';
            const st = bnEd.selectionStart ?? bnEd.value.length;
            const en = bnEd.selectionEnd ?? bnEd.value.length;
            const sel = bnEd.value.slice(st, en) || 'Text';
            const rep = `<font color="${c}"><b>${sel}</b></font>`;
            bnEd.value = bnEd.value.slice(0, st) + rep + bnEd.value.slice(en);
            bnEd.focus();
            updateBannerPreview();
          };
        });
        if ($('#btnRestoreBanner')) {
          $('#btnRestoreBanner').onclick = () => {
            bnEd.value = BANNER_PRESETS.flame_vip;
            $$('#bnPresets .bn-preset').forEach(x => x.classList.toggle('on', x.dataset.preset === 'flame_vip'));
            updateBannerPreview();
          };
        }
        if ($('#btnRestoreStaticBanner')) {
          $('#btnRestoreStaticBanner').onclick = () => {
            if (bnStaticEd) bnStaticEd.value = OLD_STATIC_BANNER_DEFAULT;
            updateBannerPreview();
          };
        }
      }
      $('#bannerForm').onsubmit = async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const dyn = bnDynBtn ? bnDynBtn.dataset.val === '1' : true;
        const selectedUsers = getSelectedBannerUsers();
        try {
          const r = await api('/settings', {
            method: 'POST',
            body: {
              banner: fd.banner,
              banner_static: fd.banner_static ?? OLD_STATIC_BANNER_DEFAULT,
              banner_dynamic: dyn,
              banner_dynamic_users: selectedUsers
            }
          });
          if (r && r.cfg) STATE.cfg = r.cfg;
          toast(dyn ? `Dynamic banner applied to ${selectedUsers.length} user(s); others use Old Static Banner` : 'Old Static SSH banner applied for all users');
        } catch (err) { toast(err.message || 'Failed to save banner', 'err'); }
      };
    }
  }

  /* ═════════════════════ 7. ADMINS (Super Admin / Reseller / Viewer RBAC) ═════════════════════ */
  async function renderAdmins(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const { items } = await api('/admins', sig ? { signal: sig } : {});
    if (!STATE.isAlive(tok, 'admins')) return;
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    setBayHead(
      'ROLE-BASED ACCESS CONTROL',
      'Admins',
      'Manage Super Admins, Reseller Admins with account quotas & read-only Viewers',
      isViewer ? '' : `<button class="btn btn-flame sm" id="btnNewAdmin">${ic('plus')}<span>Add Panel Admin</span></button>`
    );
    if (!isViewer) {
      $('#btnNewAdmin').onclick = openAdminForm;
    }

    mountViewHtml(`
      <div class="cards">
        ${items.map(a => `
          <article class="mod acc">
            <div class="acc-top">
              ${hexAvatar(a.username[0].toUpperCase(), a.status === 'active')}
              <div>
                <div class="acc-n">${esc(a.username)} <span class="pill ${a.role === 'super' ? 'fire' : a.role === 'admin' ? 'lit' : ''}">${esc(a.role.toUpperCase())}</span></div>
                <div class="acc-m">last login <b>${esc(a.last_login)}</b></div>
              </div>
            </div>
            <div class="acc-stats">
              <div class="st"><span>CREATED</span><b>${a.accounts}</b></div>
              <div class="st"><span>QUOTA</span><b>${a.max_accounts > 0 ? a.max_accounts : 'Unlimited'}</b></div>
              <div class="st"><span>SCOPE</span><b>${esc(a.scope.toUpperCase())}</b></div>
            </div>
            <div class="acc-act">
              ${isViewer ? '' : ((a.role === 'super' && items.filter(x => x.role === 'super').length <= 1) || a.username === STATE.me.username ? `<span class="pill lit">${a.role === 'super' ? 'Primary Root Owner' : 'Current Session'}</span>` : `<button class="btn btn-danger sm" data-adel="${esc(a.username)}">${ic('trash')}<span>Revoke</span></button>`)}
            </div>
          </article>`).join('')}
      </div>`);

    if (!isViewer) {
      $$('[data-adel]', $('#view')).forEach(b => {
        b.onclick = async () => {
          const card = b.closest('.acc');
          try {
            await api(`/admins/${encodeURIComponent(b.dataset.adel)}`, { method: 'DELETE' });
            toast(`Admin ${b.dataset.adel} removed`);
            await nanoDisintegrate(card);
            renderAdmins();
          } catch (err) { toast(err.message, 'err'); }
        };
      });
    }
  }

  function openAdminForm() {
    if (STATE.me && STATE.me.role === 'viewer') return;
    openSheet('Create Panel Admin / Reseller', 'ADMIN RBAC', `
      <form class="stack" id="admForm" autocomplete="off">
        <div class="row2">
          <label class="field"><span>Username</span><input name="username" required pattern="[A-Za-z0-9_-]{3,24}" placeholder="Enter username" autocomplete="off"/></label>
          <label class="field"><span>Password</span><input name="password" type="password" required minlength="6" placeholder="Enter password" autocomplete="new-password"/></label>
        </div>
        <div class="row3">
          <label class="field"><span>Role</span>
            <select name="role">
              <option value="admin">Admin / Reseller</option>
              <option value="super">Super Admin</option>
              <option value="viewer">Viewer (Read-Only)</option>
            </select>
          </label>
          <label class="field"><span>Max Accounts (0=∞)</span><input name="max_accounts" type="number" min="0" value="25"/></label>
          <label class="field"><span>Visibility</span>
            <select name="scope">
              <option value="own">Own Accounts Only</option>
              <option value="all">All Accounts</option>
            </select>
          </label>
        </div>
        <div class="foot">
          <button type="button" class="btn" id="admCancel">Cancel</button>
          <button type="submit" class="btn btn-flame">Create Admin</button>
        </div>
      </form>`);
    $('#admCancel').onclick = closeSheet;
    const roleSel = $('select[name="role"]', $('#admForm'));
    const scopeSel = $('select[name="scope"]', $('#admForm'));
    if (roleSel && scopeSel) {
      roleSel.onchange = () => {
        if (roleSel.value === 'viewer' || roleSel.value === 'super') {
          scopeSel.value = 'all';
        }
      };
    }
    $('#admForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        await api('/admins', { method: 'POST', body: fd });
        closeSheet();
        toast(`Admin ${fd.username} created`);
        renderAdmins();
      } catch (err) { toast(err.message || 'Failed to create admin', 'err'); }
    };
  }

  /* ═════════════════════ 8. TELEGRAM (Bot + Simple MTProto Proxy) ═════════════════════ */
  function showMtprotoLinks(u) {
    const links = u.links || [];
    const primary = links[0] || {};
    const tgUri = primary.uri || '';
    openSheet(`${u.username} · Proxy Ready`, 'TELEGRAM MTPROTO PROXY', `
      <div class="stack">
        <div class="link-row" style="grid-template-columns:1fr auto;border-color:rgba(255,106,0,.35);background:rgba(255,90,0,.06)">
          <div style="min-width:0">
            <b>Proxy Link</b>
            <code>${esc(tgUri)}</code>
          </div>
          <button type="button" class="btn sm" id="cpMtpMain">${ic('copy')}<span>Copy</span></button>
        </div>
        ${tgUri ? `
        <a class="btn btn-flame wide" href="${esc(tgUri)}" id="btnConnectTgModal">${ic('send')}<span>Connect to Telegram</span></a>` : ''}
      </div>`);
    const cpBtn = $('#cpMtpMain', $('#sheet'));
    if (cpBtn) cpBtn.onclick = () => copyText(tgUri, 'Proxy link copied');
  }

  function openMtprotoBranding(mtp, cfg, mtpItems, onSaved = null) {
    if (!STATE.me || STATE.me.role !== 'super') return;
    const sampleSec = (mtpItems && mtpItems[0] && mtpItems[0].secret) || '';
    const vpsEndpoint = `${cfg.ip || '127.0.0.1'}:${mtp.port || 9443}`;
    openSheet('Host & Telegram Sponsor', 'ALYAN PROXY SERVICE', `
      <form class="stack" id="mtpBrandForm" autocomplete="off">
        <label class="field">
          <span>Proxy Domain (Hides VPS IP)</span>
          <input name="public_host" value="${esc(mtp.public_host || '')}" placeholder="e.g. proxy.alyan08.com (blank = ${esc(cfg.domain || '')})"/>
          <small>Point this subdomain in Cloudflare as <b>DNS-Only (Grey Cloud)</b> A-record to your server. Blank uses <code>${esc(cfg.domain || 'panel domain')}</code>.</small>
        </label>
        <label class="field">
          <span>Telegram Sponsor Ad Tag (@MTProxybot · 32-Hex)</span>
          <input name="ad_tag" maxlength="32" value="${esc(mtp.ad_tag || '')}" placeholder="Paste 32-hex tag from @MTProxybot"/>
          <small>Shows your Telegram Channel (e.g. <b>Alyan Proxy Service</b> + Logo) at top of Telegram Chats for connected users.</small>
        </label>
        <div class="mod" style="padding:12px;background:rgba(255,90,0,.05);border-color:rgba(255,106,0,.25)">
          <div style="font:700 11px var(--f-display);letter-spacing:.12em;color:var(--amber);margin-bottom:6px">HOW TO GET SPONSOR TAG FROM @MTProxybot</div>
          <div class="tiny dim" style="line-height:1.55">
            1. Telegram par Channel banayein (Naam: <b>Alyan Proxy Service</b> + apna Logo).<br/>
            2. <b>@MTProxybot</b> ko <code>/newproxy</code> bhej kar niche diya Server &amp; Secret dein.<br/>
            3. Phir <code>/myproxies</code> &rarr; <b>Set promotion</b> par apna <code>@channel</code> dein aur jo 32-hex Tag mile woh upar paste karein.
          </div>
          <div class="link-row" style="grid-template-columns:1fr auto;margin-top:8px">
            <div style="min-width:0"><b>@MTProxybot Server : Port</b><code>${esc(vpsEndpoint)}</code></div>
            <button type="button" class="icon-btn sm" data-cpb="${esc(vpsEndpoint)}">${ic('copy')}</button>
          </div>
          ${sampleSec ? `
          <div class="link-row" style="grid-template-columns:1fr auto;margin-top:6px">
            <div style="min-width:0"><b>@MTProxybot Secret (32-hex)</b><code>${esc(sampleSec)}</code></div>
            <button type="button" class="icon-btn sm" data-cpb="${esc(sampleSec)}">${ic('copy')}</button>
          </div>` : `<div class="tiny dim" style="margin-top:8px">Tip: Pehle ek proxy user create karein taaki yahan 32-hex Secret copy ho sake.</div>`}
        </div>
        <div class="foot">
          <button type="button" class="btn" id="mtpBrandCancel">Cancel</button>
          <button type="submit" class="btn btn-flame" id="mtpBrandSave">${ic('check')}<span>Save &amp; Apply</span></button>
        </div>
      </form>`);
    const sh = $('#sheet');
    $$('[data-cpb]', sh).forEach(b => { b.onclick = () => copyText(b.dataset.cpb, 'Copied'); });
    $('#mtpBrandCancel', sh).onclick = closeSheet;
    $('#mtpBrandForm', sh).onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const btn = $('#mtpBrandSave', sh);
      btn.disabled = true;
      try {
        await api('/settings', {
          method: 'POST',
          body: {
            mtproto: {
              public_host: String(fd.public_host || '').trim().toLowerCase(),
              ad_tag: String(fd.ad_tag || '').trim().toLowerCase()
            }
          }
        });
        toast('Proxy Host & Sponsor saved');
        closeSheet();
        if (onSaved) await onSaved();
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
      }
    };
  }

  function openMtprotoForm(existing = null, onSaved = null) {
    if (STATE.me && STATE.me.role === 'viewer') return;
    const isEdit = !!existing;
    openSheet(isEdit ? `Edit Proxy · ${existing.username}` : 'Create Proxy', 'TELEGRAM MTPROTO PROXY', `
      <form class="stack" id="mtpUserForm" autocomplete="off">
        <label class="field">
          <span>Name</span>
          <input name="username" required pattern="[A-Za-z0-9_-]{1,31}" value="${esc(isEdit ? existing.username : '')}" placeholder="Enter proxy name" autocomplete="off"/>
        </label>
        <div class="row2">
          <label class="field">
            <span>Data Limit (GB · 0 = Unlimited)</span>
            <div class="stepper"><button type="button">−</button><input name="gb_limit" type="number" min="0" step="any" value="${isEdit ? existing.gb_limit : 0}" data-step="5"/><button type="button">+</button></div>
          </label>
          <label class="field">
            <span>${isEdit ? 'Reset Expiry (Days · optional)' : 'Expiry (Days)'}</span>
            <div class="stepper"><button type="button">−</button><input name="days" type="number" min="1" value="${isEdit ? '' : 30}" placeholder="${isEdit ? 'Keep (' + esc(existing.expiry) + ')' : '30'}" data-step="5"/><button type="button">+</button></div>
          </label>
        </div>
        ${dataResetBoxHtml(existing)}
        <div class="foot">
          <button type="button" class="btn" id="mtpCancel">Cancel</button>
          <button type="submit" class="btn btn-flame" id="mtpSubmit">${ic(isEdit ? 'check' : 'plus')}<span>${isEdit ? 'Save Changes' : 'Create Proxy'}</span></button>
        </div>
      </form>`);
    const sh = $('#sheet');
    bindSteppers(sh);
    if (existing) {
      bindDataResetFlow({
        root: sh,
        existing,
        patchUrl: `/mtproto/${encodeURIComponent(existing.id)}`,
        onDone: onSaved
      });
    }
    $('#mtpCancel', sh).onclick = closeSheet;
    $('#mtpUserForm', sh).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#mtpSubmit', sh);
      const fd = Object.fromEntries(new FormData(e.target).entries());
      btn.disabled = true;
      try {
        if (isEdit) {
          const body = {
            username: fd.username,
            gb_limit: Number(fd.gb_limit || 0)
          };
          if (String(fd.days || '').trim()) body.days = Math.max(1, Number(fd.days));
          const r = await api(`/mtproto/${encodeURIComponent(existing.id)}`, { method: 'PATCH', body });
          toast(`Proxy ${r.item.username} updated`);
          closeSheet();
          if (onSaved) await onSaved();
        } else {
          const r = await api('/mtproto', {
            method: 'POST',
            body: {
              username: fd.username,
              gb_limit: Number(fd.gb_limit || 0),
              days: Math.max(1, Number(fd.days || 30)),
              ip_limit: 0
            }
          });
          toast(`Proxy ${r.item.username} created`);
          closeSheet();
          if (onSaved) await onSaved();
          showMtprotoLinks(r.item);
        }
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
      }
    };
  }

  async function renderSignals(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const [meRes, mtpRes] = await Promise.all([
      api('/auth/me', sig ? { signal: sig } : {}),
      api('/mtproto', sig ? { signal: sig } : {})
    ]);
    if (!STATE.isAlive(tok, 'signals')) return;
    const cfg = mtpRes.cfg || meRes.cfg || {};
    STATE.cfg = cfg;
    const bot = cfg.bot || { enabled: false, token: '', admin_id: '', alerts: true };
    let mtp = cfg.mtproto || { enabled: false, running: false, port: 9443, tls_domain: 'www.google.com' };
    let mtpItems = mtpRes.items || [];
    let mtpBusy = false;
    const isSuper = STATE.me && STATE.me.role === 'super';
    const isViewer = STATE.me && STATE.me.role === 'viewer';

    setBayHead(
      'REMOTE TELEGRAM ENGINE',
      'Telegram',
      'Manage your Telegram Bot & high-speed MTProto Proxy'
    );

    const isRunning = !!mtp.running;
    const proxyHost = mtp.public_host || cfg.domain || 'localhost';

    mountViewHtml(`
      <div class="grid g2">
        <section class="mod hot">
          <div class="mod-h">
            <h3>${ic('send')} Bot Credentials &amp; Daemon</h3>
            <span class="pill ${bot.enabled ? 'lit' : ''}">${bot.enabled ? 'BOT ONLINE' : 'STOPPED'}</span>
          </div>
          <form class="stack" id="botForm">
            <label class="field"><span>BotFather API Token</span><input name="token" required value="${esc(bot.token)}" placeholder="123456789:AAH..."/></label>
            <label class="field"><span>Authorized Telegram Admin ID(s)</span><input name="admin_id" required value="${esc(bot.admin_id)}" placeholder="591031001"/></label>
            <div class="tg-row">
              <div><b>Enable Telegram Bot Service</b><small>Runs <code>alyan-bot.service</code> with inline keyboard menus</small></div>
              <button type="button" class="switch ${bot.enabled ? 'on' : ''}" id="swBotOn"></button>
            </div>
            <div class="tg-row">
              <div><b>Quota &amp; Expiry Push Alerts</b><small>Notify when users hit GB quota or SSL nears renewal</small></div>
              <button type="button" class="switch ${bot.alerts ? 'on' : ''}" id="swBotAlerts"></button>
            </div>
            <div class="chips">
              <button type="submit" class="btn btn-flame sm">${ic('check')}<span>Save &amp; Restart Bot</span></button>
              <button type="button" class="btn sm" id="btnTestTg">${ic('send')}<span>Send Test Ping</span></button>
            </div>
          </form>
        </section>

        <section class="mod">
          <div class="mod-h"><h3>${ic('terminal')} Interactive Bot Commands</h3><span class="sub">Full Command Deck</span></div>
          <div class="cmd-list">
            <div><code>/start</code><span>Open main Alyan Command Deck (SSH · Xray · ZiVPN · MTProto · Chat)</span></div>
            <div><code>/trial</code><span>1-Tap quick trial generator (30m · 1h · 2h · 6h) for all protocols</span></div>
            <div><code>/ssh</code><span>SSH / WS accounts: preset create, search, renew, reset GB &amp; ticket</span></div>
            <div><code>/xray</code><span>VLESS / VMess / Trojan clients: manage, toggle, renew &amp; links</span></div>
            <div><code>/zivpn</code><span>ZiVPN UDP accounts, ON/OFF service toggle &amp; OBFS config</span></div>
            <div><code>/mtproto</code><span>MTProto proxies with direct Connect-in-Telegram button</span></div>
            <div><code>/chat</code><span>Read &amp; reply to client Support Chat messages from Telegram</span></div>
            <div><code>/status</code><span>Live CPU, RAM, network speed, SSL &amp; all 10 daemon metrics</span></div>
          </div>
        </section>
      </div>

      <section class="mod hot" style="margin-top:16px">
        <div class="mod-h">
          <div class="chips">
            <h3>${ic('shield')} MTProto Proxy</h3>
            <span class="pill ${isRunning ? 'lit' : 'fire'}" id="mtpStatePill">${isRunning ? 'ON' : (mtp.enabled ? 'STARTING' : 'OFF')}</span>
          </div>
          <div class="chips">
            ${isSuper ? `<button type="button" class="switch ${mtp.enabled ? 'on' : ''}" id="swMtpHeader" title="Turn MTProto Proxy ON / OFF"></button>` : ''}
            ${isSuper ? `<button type="button" class="btn sm" id="btnMtpBranding">${ic('sliders')}<span>Host &amp; Sponsor</span></button>` : ''}
            ${isViewer ? '' : `<button type="button" class="btn btn-flame sm" id="btnMtpAdd">${ic('plus')}<span>Create Proxy</span></button>`}
          </div>
        </div>
        <div class="sub" style="margin-bottom:14px">
          Alyan Proxy Service · Host <code id="mtpHostBadge">${esc(proxyHost)}:${esc(mtp.port || 9443)}</code> · Sponsor: <b id="mtpSponsorBadge">${mtp.ad_tag ? 'Active' : 'Not set'}</b> · Users: <b id="mtpUserCount">${mtpItems.length}</b>
        </div>
        <div id="mtpCardHost"></div>
      </section>`);

    let enabled = !!bot.enabled, alerts = !!bot.alerts;
    $('#swBotOn').onclick = (e) => { enabled = !enabled; e.currentTarget.classList.toggle('on', enabled); };
    $('#swBotAlerts').onclick = (e) => { alerts = !alerts; e.currentTarget.classList.toggle('on', alerts); };
    $('#botForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      await api('/settings', { method: 'POST', body: { bot: { token: fd.token, admin_id: fd.admin_id, enabled, alerts } } });
      toast('Telegram Bot saved & synced');
      renderSignals();
    };
    $('#btnTestTg').onclick = async () => {
      try {
        await api('/telegram/test', { method: 'POST' });
        toast('Test message dispatched to Telegram Admin ID');
      } catch (err) { toast(err.message, 'err'); }
    };

    let mtpEnabled = !!mtp.enabled;

    const refreshMtproto = async () => {
      const fresh = await api('/mtproto');
      if (!STATE.isAlive(tok, 'signals')) return;
      mtpItems = fresh.items || [];
      if (fresh.cfg) {
        STATE.cfg = fresh.cfg;
        cfg.ip = fresh.cfg.ip;
        cfg.domain = fresh.cfg.domain;
        if (fresh.cfg.mtproto) mtp = fresh.cfg.mtproto;
      }
      mtpEnabled = !!mtp.enabled;
      const runNow = !!mtp.running;
      const pill = $('#mtpStatePill');
      if (pill) {
        pill.className = `pill ${runNow ? 'lit' : 'fire'}`;
        pill.textContent = runNow ? 'ON' : (mtp.enabled ? 'STARTING' : 'OFF');
      }
      const swHdr = $('#swMtpHeader');
      if (swHdr) swHdr.classList.toggle('on', mtpEnabled);
      const cntEl = $('#mtpUserCount');
      if (cntEl) cntEl.textContent = String(mtpItems.length);
      const hEl = $('#mtpHostBadge');
      if (hEl) hEl.textContent = `${mtp.public_host || cfg.domain || 'localhost'}:${mtp.port || 9443}`;
      const spEl = $('#mtpSponsorBadge');
      if (spEl) spEl.textContent = mtp.ad_tag ? 'Active' : 'Not set';
      paintMtpCards();
    };

    const paintMtpCards = () => {
      const host = $('#mtpCardHost');
      if (!host) return;
      const renderKey = `${mtp.port}:${mtp.tls_domain}:${mtp.public_host || ''}:${mtp.ad_tag || ''}|` + mtpItems.map(u => `${u.id}:${u.status}:${u.used_bytes}:${u.gb_limit}:${u.expiry}`).join('|');
      if (host._lastRenderKey === renderKey) return;
      host._lastRenderKey = renderKey;

      host.innerHTML = mtpItems.length ? `<div class="cards">${mtpItems.map(u => {
        const isDis = u.status === 'disabled';
        const pct = u.gb_limit > 0 ? Math.min(100, (u.used_bytes / (u.gb_limit * 1073741824)) * 100) : 100;
        const primary = (u.links && u.links[0]) || {};
        const tgUri = primary.uri || '';
        return `
        <article class="mod acc ${isDis ? 'acc-disabled' : ''}" style="background:rgba(255,255,255,.02)">
          <div class="acc-top">
            ${hexAvatar((u.username || 'M')[0].toUpperCase(), !isDis)}
            <div>
              <div class="acc-n">${esc(u.username)} ${isDis ? `<span class="pill is-disabled">disabled</span>` : `<span class="pill lit">active</span>`}</div>
              <div class="acc-m">Data: <b>${fmtBytes(u.used_bytes)} / ${u.gb_limit > 0 ? u.gb_limit + ' GB' : 'Unlimited'}</b> · Expiry: <b>${daysLeft(u.expiry)}d</b> (${esc(u.expiry)})</div>
            </div>
          </div>
          <div class="meter">
            <div class="meter-h"><span>DATA USAGE</span><b>${fmtBytes(u.used_bytes)} / ${u.gb_limit > 0 ? u.gb_limit + ' GB' : '∞'}</b></div>
            <div class="bar ${u.gb_limit > 0 ? '' : 'inf'}"><i style="width:${pct.toFixed(1)}%"></i></div>
          </div>
          ${tgUri && !isViewer ? `
          <div class="link-row" style="grid-template-columns:1fr auto;margin-top:8px">
            <div style="min-width:0"><code>${esc(tgUri)}</code></div>
            <button type="button" class="icon-btn sm" title="Copy Proxy Link" data-cpmtp="${esc(tgUri)}">${ic('copy')}</button>
          </div>` : ''}
          ${isViewer ? '' : `
          <div class="acc-act" style="margin-top:10px">
            ${tgUri && !isDis ? `<a class="btn sm btn-flame" href="${esc(tgUri)}">${ic('send')}<span>Connect to Telegram</span></a>` : ''}
            <button type="button" class="btn sm" title="Reset Data Usage to 0 B" data-mreset="${esc(u.id)}">${ic('refresh')}<span>Reset Data</span></button>
            <button type="button" class="btn sm ${isDis ? 'btn-toggle-on' : 'btn-toggle-off'}" data-mtoggle="${esc(u.id)}" data-dis="${isDis ? '1' : '0'}">${ic(isDis ? 'check' : 'power')}<span>${isDis ? 'Enable' : 'Disable'}</span></button>
            <button type="button" class="icon-btn sm" title="Edit Proxy / Limit" data-medit="${esc(u.id)}">${ic('edit')}</button>
            <button type="button" class="icon-btn sm danger" title="Delete Proxy" data-mdel="${esc(u.id)}">${ic('trash')}</button>
          </div>`}
        </article>`;
      }).join('')}</div>` : `<div class="empty"><p>No proxy users yet. Click <b>Create Proxy</b> to make a fast Telegram proxy.</p></div>`;

      if (!isViewer) {
        $$('[data-cpmtp]', host).forEach(b => { b.onclick = () => copyText(b.dataset.cpmtp, 'Proxy link copied'); });
        $$('[data-mreset]', host).forEach(b => {
          b.onclick = async () => {
            b.disabled = true;
            try {
              const target = mtpItems.find(x => x.id === b.dataset.mreset);
              await api(`/mtproto/${encodeURIComponent(b.dataset.mreset)}`, { method: 'PATCH', body: { reset_quota: true } });
              toast(`${target ? target.username : 'Proxy'} data reset to 0 B & enabled`);
              await refreshMtproto();
            } catch (err) {
              toast(err.message, 'err');
              b.disabled = false;
            }
          };
        });
        $$('[data-medit]', host).forEach(b => {
          b.onclick = () => {
            const target = mtpItems.find(x => x.id === b.dataset.medit);
            if (target) openMtprotoForm(target, refreshMtproto);
          };
        });
        $$('[data-mtoggle]', host).forEach(b => {
          b.onclick = async () => {
            const nextStatus = b.dataset.dis === '1' ? 'active' : 'disabled';
            try {
              const target = mtpItems.find(x => x.id === b.dataset.mtoggle);
              await api(`/mtproto/${encodeURIComponent(b.dataset.mtoggle)}`, { method: 'PATCH', body: { status: nextStatus } });
              toast(`${target ? target.username : 'Proxy'} ${nextStatus === 'disabled' ? 'disabled' : 'enabled'}`);
              await refreshMtproto();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
        $$('[data-mdel]', host).forEach(b => {
          b.onclick = async () => {
            const card = b.closest('.acc');
            try {
              await api(`/mtproto/${encodeURIComponent(b.dataset.mdel)}`, { method: 'DELETE' });
              toast('Proxy deleted');
              await nanoDisintegrate(card);
              mtpItems = mtpItems.filter(x => x.id !== b.dataset.mdel);
              paintMtpCards();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
      }
    };

    if (isSuper) {
      const swHdr = $('#swMtpHeader');
      if (swHdr) {
        swHdr.onclick = async () => {
          const wantOn = !mtpEnabled;
          swHdr.disabled = true;
          try {
            const res = await api('/settings', { method: 'POST', body: { mtproto: { enabled: wantOn } } });
            if (res.cfg && res.cfg.mtproto) mtp = res.cfg.mtproto;
            mtpEnabled = !!mtp.enabled;
            toast(mtpEnabled ? 'MTProto Proxy ON' : 'MTProto Proxy OFF');
            await refreshMtproto();
          } catch (err) { toast(err.message, 'err'); }
          finally { swHdr.disabled = false; }
        };
      }
    }

    if (!isViewer && $('#btnMtpAdd')) {
      $('#btnMtpAdd').onclick = () => openMtprotoForm(null, refreshMtproto);
    }
    if (isSuper && $('#btnMtpBranding')) {
      $('#btnMtpBranding').onclick = () => openMtprotoBranding(mtp, cfg, mtpItems, refreshMtproto);
    }

    paintMtpCards();

    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'signals') || document.hidden || mtpBusy || $('.acc.is-disintegrating')) return;
      mtpBusy = true;
      try { await refreshMtproto(); } catch {} finally { mtpBusy = false; }
    }, 3000);
  }

  /* ═════════════════════ 7B. ZIVPN UDP (High-Speed UDP Tunnel · Accurate GB + Geo) ═════════════════════ */
  function buildZivpnTicketText(u, zivCfg, cfg) {
    const host = (u && u.host) || (zivCfg && zivCfg.public_host) || (cfg && cfg.domain && cfg.domain !== 'localhost' ? cfg.domain : (cfg && cfg.ip)) || 'localhost';
    const port = (u && u.port) || (zivCfg && zivCfg.port) || 5667;
    const hop = (u && u.hop_range) || ((zivCfg && zivCfg.hop_start && zivCfg.hop_end) ? `${zivCfg.hop_start}-${zivCfg.hop_end}` : '6000-19999');
    const obfs = (u && u.obfs) || (zivCfg && zivCfg.obfs) || 'zivpn';
    const subUrl = buildSubUrl(u, cfg || STATE.cfg);
    const lines = [
      '=== ALYAN ZIVPN UDP ===',
      `User      : ${u.username}`,
      `Host / IP : ${host}`,
      `UDP Port  : ${port}`,
      `Port Hop  : ${hop}`,
      `OBFS Pass : ${obfs}`,
      `Password  : ${u.password}`,
      `Data Limit: ${u.gb_limit > 0 ? u.gb_limit + ' GB' : 'Unlimited'}`,
      `User Limit: ${u.ip_limit > 0 ? u.ip_limit + ' Users' : 'Unlimited'}`,
      `Expiry    : ${u.expiry}`
    ];
    if (subUrl) lines.push(`Sub Link  : ${subUrl}`);
    return lines.join('\n');
  }

  function showZivpnTicket(u, zivCfg = null) {
    const ziv = zivCfg || (STATE.cfg && STATE.cfg.zivpn) || {};
    const txt = buildZivpnTicketText(u, ziv, STATE.cfg || {});
    const host = u.host || ziv.public_host || (STATE.cfg && (STATE.cfg.domain !== 'localhost' ? STATE.cfg.domain : STATE.cfg.ip)) || 'localhost';
    const port = u.port || ziv.port || 5667;
    const hop = u.hop_range || `${ziv.hop_start || 6000}-${ziv.hop_end || 19999}`;
    const obfs = u.obfs || ziv.obfs || 'zivpn';
    const subUrl = buildSubUrl(u, STATE.cfg);
    openSheet(`ZiVPN Account: ${u.username}`, 'ZIVPN UDP TICKET', `
      <div class="ticket">
        <div class="ticket-h"><b>${esc(u.username)}</b><span>ZIVPN · UDP ${esc(port)}</span></div>
        <div class="ticket-b">
          <div class="tk-row"><span>Host / IP</span><b>${esc(host)}</b><button type="button" class="icon-btn sm" data-zcp="${esc(host)}">${ic('copy')}</button></div>
          <div class="tk-row"><span>UDP Port</span><b>${esc(port)} (Hop ${esc(hop)})</b><button type="button" class="icon-btn sm" data-zcp="${esc(port)}">${ic('copy')}</button></div>
          <div class="tk-row"><span>OBFS Pass</span><b>${esc(obfs)}</b><button type="button" class="icon-btn sm" data-zcp="${esc(obfs)}">${ic('copy')}</button></div>
          <div class="tk-row"><span>Password</span><b>${esc(u.password)}</b><button type="button" class="icon-btn sm" data-zcp="${esc(u.password)}">${ic('copy')}</button></div>
          <div class="tk-row"><span>Data Quota</span><b>${fmtBytes(u.used_bytes || 0)} / ${u.gb_limit > 0 ? esc(u.gb_limit) + ' GB' : 'Unlimited'}</b><span></span></div>
          <div class="tk-row"><span>User Limit</span><b>${u.ip_limit > 0 ? esc(u.ip_limit) + ' Users' : 'Unlimited'}</b><span></span></div>
          <div class="tk-row"><span>Expiry</span><b>${esc(u.expiry)} (${daysLeft(u.expiry)}d)</b><span></span></div>
          ${subUrl ? `
          <div class="tk-sec"></div>
          <div class="tk-label">CLIENT SUBSCRIPTION / STATUS LINK</div>
          <div class="link-row">
            <div style="min-width:0"><b>ZiVPN Status Portal</b><code>${esc(subUrl)}</code></div>
            <a class="icon-btn sm" title="Open Status Page" href="${esc(subUrl)}" target="_blank" rel="noopener">${ic('globe')}</a>
            <button type="button" class="icon-btn sm" title="Copy Sub Link" data-zcp="${esc(subUrl)}">${ic('copy')}</button>
          </div>` : ''}
          <div class="tk-sec"></div>
          <div class="tk-label">CONFIG TICKET SUMMARY</div>
          <div class="payload">${esc(txt)}</div>
        </div>
      </div>
      <div class="foot">
        <button type="button" class="btn" id="zivTkClose">Close</button>
        <button type="button" class="btn btn-flame" id="zivTkCopy">${ic('copy')}<span>Copy Config Ticket</span></button>
      </div>`);
    const sh = $('#sheet');
    $$('[data-zcp]', sh).forEach(b => { b.onclick = () => copyText(b.dataset.zcp); });
    $('#zivTkClose', sh).onclick = closeSheet;
    $('#zivTkCopy', sh).onclick = () => copyText(txt, 'ZiVPN config ticket copied');
  }

  function openZivpnSettings(ziv, cfg, onSaved = null) {
    if (!STATE.me || STATE.me.role !== 'super') return;
    const defHost = (cfg && cfg.domain && cfg.domain !== 'localhost') ? cfg.domain : ((cfg && cfg.ip) || 'localhost');
    openSheet('ZiVPN Server Settings', 'OBFS & PROXY HOST', `
      <form class="stack" id="zivCfgForm" autocomplete="off">
        <label class="field">
          <span>Proxy Host / Domain (Optional)</span>
          <input name="public_host" value="${esc(ziv.public_host || '')}" placeholder="Leave blank for ${esc(defHost)}"/>
          <small style="color:var(--mut);font-size:.76rem">Enter a custom subdomain or VPS IP shown inside user config tickets.</small>
        </label>
        <label class="field">
          <span>OBFS Password</span>
          <input name="obfs" required value="${esc(ziv.obfs || 'zivpn')}" placeholder="zivpn"/>
          <small style="color:var(--mut);font-size:.76rem">Must match the OBFS field in the ZiVPN client app (default: <code>zivpn</code>).</small>
        </label>
        <div class="foot">
          <button type="button" class="btn" id="zivCfgCancel">Cancel</button>
          <button type="submit" class="btn btn-flame" id="zivCfgSave">${ic('check')}<span>Save &amp; Apply</span></button>
        </div>
      </form>`);
    const sh = $('#sheet');
    $('#zivCfgCancel', sh).onclick = closeSheet;
    $('#zivCfgForm', sh).onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const btn = $('#zivCfgSave', sh);
      btn.disabled = true;
      try {
        await api('/settings', {
          method: 'POST',
          body: {
            zivpn: {
              public_host: String(fd.public_host || '').trim().toLowerCase(),
              obfs: String(fd.obfs || '').trim() || 'zivpn'
            }
          }
        });
        toast('ZiVPN settings updated');
        closeSheet();
        if (onSaved) await onSaved();
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
      }
    };
  }

  function openZivpnForm(existing = null, onSaved = null) {
    if (STATE.me && STATE.me.role === 'viewer') return;
    const isEdit = !!existing;
    openSheet(isEdit ? `Edit ZiVPN · ${existing.username}` : 'Create ZiVPN User', 'ZIVPN UDP TUNNEL', `
      <form class="stack" id="zivUserForm" autocomplete="off">
        <div class="row2">
          <label class="field">
            <span>Name</span>
            <input name="username" required pattern="[A-Za-z0-9_-]{1,31}" value="${esc(isEdit ? existing.username : '')}" placeholder="e.g. ali_udp" autocomplete="off"/>
          </label>
          <label class="field">
            <span>Password ${isEdit ? '(blank = keep)' : '(blank = auto)'}</span>
            <input name="password" value="${esc(isEdit ? existing.password : '')}" placeholder="Auto or custom password" autocomplete="off"/>
          </label>
        </div>
        <div class="row2">
          <label class="field">
            <span>Data Limit (GB · 0 = Unlimited)</span>
            <div class="stepper"><button type="button">−</button><input name="gb_limit" type="number" min="0" step="any" value="${isEdit ? Number(existing.gb_limit || 0) : 0}" data-step="10"/><button type="button">+</button></div>
          </label>
          <label class="field">
            <span>User Limit (0 = Unlimited)</span>
            <div class="stepper"><button type="button">−</button><input name="ip_limit" type="number" min="0" value="${isEdit ? Number(existing.ip_limit || 0) : 2}" data-step="1"/><button type="button">+</button></div>
          </label>
        </div>
        <label class="field">
          <span>${isEdit ? 'Reset Expiry (Days from today · optional)' : 'Expiry (Days)'}</span>
          <div class="stepper"><button type="button">−</button><input name="days" type="number" min="1" value="${isEdit ? '' : '30'}" placeholder="${isEdit ? 'Keep current (' + esc(existing.expiry) + ')' : '30'}" data-step="5"/><button type="button">+</button></div>
        </label>
        ${dataResetBoxHtml(existing)}
        <div class="foot">
          <button type="button" class="btn" id="zivCancel">Cancel</button>
          <button type="submit" class="btn btn-flame" id="zivSubmit">${ic(isEdit ? 'check' : 'plus')}<span>${isEdit ? 'Save Changes' : 'Create User'}</span></button>
        </div>
      </form>`);
    const sh = $('#sheet');
    bindSteppers(sh);
    if (existing) {
      bindDataResetFlow({
        root: sh,
        existing,
        patchUrl: `/zivpn/${encodeURIComponent(existing.id)}`,
        onDone: () => { if (onSaved) onSaved(); }
      });
    }
    $('#zivCancel', sh).onclick = closeSheet;
    $('#zivUserForm', sh).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#zivSubmit', sh);
      const fd = Object.fromEntries(new FormData(e.target).entries());
      btn.disabled = true;
      try {
        if (isEdit) {
          const body = {
            username: fd.username,
            gb_limit: Math.max(0, Number(fd.gb_limit || 0)),
            ip_limit: Math.max(0, Number(fd.ip_limit || 0))
          };
          if (String(fd.password || '').trim()) body.password = String(fd.password).trim();
          if (String(fd.days || '').trim()) body.days = Math.max(1, Number(fd.days));
          const r = await api(`/zivpn/${encodeURIComponent(existing.id)}`, { method: 'PATCH', body });
          toast(`ZiVPN user ${r.item.username} updated`);
          closeSheet();
          if (onSaved) await onSaved();
        } else {
          const r = await api('/zivpn', {
            method: 'POST',
            body: {
              username: fd.username,
              password: String(fd.password || '').trim(),
              gb_limit: Math.max(0, Number(fd.gb_limit || 0)),
              ip_limit: Math.max(0, Number(fd.ip_limit || 0)),
              days: Math.max(1, Number(fd.days || 30))
            }
          });
          toast(`ZiVPN user ${r.item.username} created`);
          closeSheet();
          if (onSaved) await onSaved();
          showZivpnTicket(r.item, r.cfg && r.cfg.zivpn);
        }
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
      }
    };
  }

  async function renderZivpn(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const res = await api('/zivpn', sig ? { signal: sig } : {});
    if (!STATE.isAlive(tok, 'zivpn')) return;
    let items = res.items || [];
    let cfg = res.cfg || STATE.cfg || {};
    STATE.cfg = cfg;
    let ziv = cfg.zivpn || { enabled: false, running: false, installed: false, port: 5667, hop_start: 6000, hop_end: 19999, obfs: 'zivpn', public_host: '' };
    const isSuper = STATE.me && STATE.me.role === 'super';
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    let zivBusy = false;

    const zivSheetHtml = (groups) => connectedIpsSheetHtml(groups, 'No active ZiVPN UDP sessions right now.');
    const getLiveIpGroups = () => items
      .filter(u => u.status !== 'disabled' && u.ips && u.ips.length > 0)
      .map(u => ({
        user: u.username,
        items: u.ips.map(ip => ({
          ip,
          geo: (u.ip_geo && u.ip_geo[ip]) || null,
          isp: (u.ip_isps && u.ip_isps[ip]) || ''
        }))
      }));
    const countLiveIps = (groups) => groups.reduce((acc, g) => acc + g.items.length, 0);
    const getLiveUsersTotal = () => items.reduce((acc, u) => acc + (u.status === 'disabled' ? 0 : (Number(u.online || 0) || (u.ips || []).length || 0)), 0);
    const getLiveUsersList = () => items
      .filter(u => u.status !== 'disabled' && (Number(u.online || 0) > 0 || (u.ips && u.ips.length > 0)))
      .map(u => ({
        user: u.username,
        online: Number(u.online || 0) || (u.ips || []).length || 0,
        limit: u.ip_limit > 0 ? `${u.ip_limit} Users` : 'Unlimited'
      }));
    const zivUsersSheetHtml = (usersList) => usersList.length
      ? `<div class="tbl-wrap"><table><thead><tr><th>Account</th><th>Live Users (Active Sessions)</th><th>User Limit</th></tr></thead><tbody>${usersList.map(r => `<tr><td><b>${esc(r.user)}</b></td><td><span class="pill lit"><i class="dot lit"></i>${r.online} Active</span></td><td>${r.limit}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty"><p>No active ZiVPN UDP user sessions right now.</p></div>`;

    setBayHead(
      'UDP ACCELERATION ENGINE',
      'ZiVPN UDP',
      'UDP Port 5667 · Hopping 6000–19999 · Live GB Quota & Real-IP Correlator',
      isViewer ? '' : `
        <button class="btn sm" id="btnZivLiveIps">${ic('wifi')}<span id="btnZivLiveIpsTxt">Connected IPs (${countLiveIps(getLiveIpGroups())})</span></button>
        <button class="btn sm" id="btnZivLiveUsers">${ic('user')}<span id="btnZivLiveUsersTxt">Live Users (${getLiveUsersTotal()})</span></button>
        <button class="btn sm" id="btnZivTrial">${ic('bolt')}<span>Quick Trial</span></button>
        <button class="btn btn-flame sm" id="btnZivAdd">${ic('plus')}<span>Create ZiVPN User</span></button>`
    );

    const hostLabel = () => ziv.public_host || (cfg.domain && cfg.domain !== 'localhost' ? cfg.domain : cfg.ip) || 'localhost';

    mountViewHtml(`
      <section class="mod hot" style="margin-bottom:14px">
        <div class="mod-h">
          <div class="chips">
            <h3>${ic('zivpn')} ZiVPN UDP Core</h3>
            <span class="pill ${ziv.running ? 'lit' : 'fire'}" id="zivStatePill">${ziv.running ? 'ON' : (ziv.enabled ? 'STARTING' : 'OFF')}</span>
            ${ziv.installed === false ? `<span class="pill fire">BINARY PENDING (run alyan-update)</span>` : ''}
          </div>
          <div class="chips">
            ${isSuper ? `<button type="button" class="switch ${ziv.enabled ? 'on' : ''}" id="swZivHeader" title="Turn ZiVPN UDP ON / OFF"></button>` : ''}
            ${isSuper ? `<button type="button" class="btn sm" id="btnZivCfg">${ic('sliders')}<span>Host &amp; OBFS</span></button>` : ''}
          </div>
        </div>
        <div class="sub">
          Endpoint: <code id="zivHostBadge">${esc(hostLabel())}:${esc(ziv.port || 5667)}</code> ·
          Hop: <b id="zivHopBadge">${esc(ziv.hop_start || 6000)}-${esc(ziv.hop_end || 19999)} UDP</b> ·
          OBFS: <code id="zivObfsBadge">${esc(ziv.obfs || 'zivpn')}</code> ·
          Users: <b id="zivUserCount">${items.length}</b>
        </div>
      </section>

      <div class="toolbar">
        <div class="search">${ic('search')}<input id="zivSearch" placeholder="Filter ZiVPN accounts by name or expiry…" value="${esc(STATE.searchZivpn)}"/></div>
        <div class="chips"><span class="pill" id="zivCountPill">${items.length} shown</span></div>
      </div>

      <div id="zivCardHost"></div>`);

    const refreshZivpn = async () => {
      const fresh = await api('/zivpn');
      if (!STATE.isAlive(tok, 'zivpn')) return;
      items = fresh.items || [];
      if (fresh.cfg) {
        cfg = fresh.cfg;
        STATE.cfg = cfg;
        if (cfg.zivpn) ziv = cfg.zivpn;
      }
      const pill = $('#zivStatePill');
      if (pill) {
        pill.className = `pill ${ziv.running ? 'lit' : 'fire'}`;
        pill.textContent = ziv.running ? 'ON' : (ziv.enabled ? 'STARTING' : 'OFF');
      }
      const swHdr = $('#swZivHeader');
      if (swHdr) swHdr.classList.toggle('on', !!ziv.enabled);
      const hEl = $('#zivHostBadge');
      if (hEl) hEl.textContent = `${hostLabel()}:${ziv.port || 5667}`;
      const oEl = $('#zivObfsBadge');
      if (oEl) oEl.textContent = ziv.obfs || 'zivpn';
      const uEl = $('#zivUserCount');
      if (uEl) uEl.textContent = String(items.length);
      const liveGroups = getLiveIpGroups();
      const liveBtnTxt = $('#btnZivLiveIpsTxt');
      if (liveBtnTxt) liveBtnTxt.textContent = `Connected IPs (${countLiveIps(liveGroups)})`;
      const liveUsersTxt = $('#btnZivLiveUsersTxt');
      if (liveUsersTxt) liveUsersTxt.textContent = `Live Users (${getLiveUsersTotal()})`;
      const openModalBody = $('#zivLiveSheetBody');
      if (openModalBody) {
        patchHtmlKeepScroll(openModalBody, zivSheetHtml(liveGroups), liveIpGroupsKey(liveGroups));
      }
      const openUsersModalBody = $('#zivUsersSheetBody');
      if (openUsersModalBody) {
        const liveUsers = getLiveUsersList();
        const uKey = liveUsers.map(r => `${r.user}|${r.online}|${r.limit}`).join(';');
        patchHtmlKeepScroll(openUsersModalBody, zivUsersSheetHtml(liveUsers), uKey);
      }
      paintZivCards();
    };

    const paintZivCards = () => {
      const host = $('#zivCardHost');
      if (!host) return;
      const q = (STATE.searchZivpn || '').trim().toLowerCase();
      const filtered = items.filter(u => !q || u.username.toLowerCase().includes(q) || (u.expiry || '').includes(q));
      const cp = $('#zivCountPill');
      if (cp) cp.textContent = `${filtered.length} shown`;

      const renderKey = `${ziv.port}:${ziv.obfs}:${ziv.public_host || ''}:${q}|` + filtered.map(u => `${u.id}:${u.username}:${u.password}:${u.status}:${u.expiry}:${u.used_bytes}:${u.gb_limit}:${u.ip_limit}:${u.online}:${u.bps}:${u.last_online}:${u.trial_exp}:${(u.ips || []).join(',')}`).join('|');
      if (host._lastRenderKey === renderKey) return;
      host._lastRenderKey = renderKey;

      host.innerHTML = filtered.length ? `<div class="cards">${filtered.map(u => {
        const isDis = u.status === 'disabled';
        const onlineCnt = !isDis ? Number(u.online || (u.ips ? u.ips.length : 0) || 0) : 0;
        const pct = u.gb_limit > 0 ? Math.min(100, (Number(u.used_bytes || 0) / (u.gb_limit * 1024 * 1024 * 1024)) * 100) : 0;
        const hasTrial = Number(u.trial_exp || 0) > 0;
        const badgeHtml = isDis
          ? `<span class="pill is-disabled">disabled</span>`
          : `<span class="pill ${onlineCnt > 0 ? 'lit' : 'off'}"><i class="dot ${onlineCnt > 0 ? 'lit' : ''}"></i>${onlineCnt > 0 ? 'online' : 'offline'}</span>`;
        return `
        <article class="mod acc ${isDis ? 'acc-disabled' : ''}">
          <div class="acc-top">
            ${hexAvatar((u.username || 'Z')[0].toUpperCase(), !isDis && onlineCnt > 0)}
            <div>
              <div class="acc-n">${esc(u.username)} ${badgeHtml} ${hasTrial ? `<span class="pill lit">TRIAL · ${fmtTrialLeft(u.trial_exp)}</span>` : ''}</div>
              <div class="acc-m">OBFS <b>${esc(u.obfs || ziv.obfs || 'zivpn')}</b> · port <b>${esc(u.port || 5667)}</b> · ${hasTrial ? `auto-del in <b>${fmtTrialLeft(u.trial_exp)}</b>` : `exp <b>${esc(u.expiry)}</b> (${daysLeft(u.expiry)}d)`}</div>
              ${lastOnlineHtml(u.last_online, onlineCnt, isDis)}
              <div class="uuid" data-zpass="${esc(u.password)}" title="Copy ZiVPN password">pass: <b>${esc(u.password)}</b> ${ic('copy')}</div>
            </div>
          </div>
          <div class="meter">
            <div class="meter-h"><span>DATA QUOTA</span><b>${fmtBytes(u.used_bytes)} / ${u.gb_limit > 0 ? u.gb_limit + ' GB' : '∞'}</b></div>
            <div class="bar ${u.gb_limit > 0 ? '' : 'inf'}"><i style="width:${pct.toFixed(1)}%"></i></div>
          </div>
          <div class="acc-stats">
            <div class="st"><span>USER LIMIT</span><b>${u.ip_limit > 0 ? u.ip_limit + ' Users' : 'Unlimited'}</b></div>
            <div class="st" title="${onlineCnt} Active Users"><span>LIVE USERS</span><b>${onlineCnt}</b></div>
            <div class="st"><span>LIVE SPEED</span><b>${fmtSpeed(!isDis && onlineCnt > 0 ? u.bps : 0)}</b></div>
          </div>
          ${isViewer ? '' : `
          <div class="acc-act">
            <button type="button" class="btn sm btn-flame" data-zticket="${esc(u.id)}"><span>Ticket</span></button>
            ${u.sub_token ? `<button type="button" class="btn sm" title="Copy ZiVPN Subscription Link" data-zsub="${esc(u.id)}">${ic('globe')}<span>Sub</span></button>` : ''}
            <button type="button" class="btn sm ${isDis ? 'btn-toggle-on' : 'btn-toggle-off'}" data-ztoggle="${esc(u.id)}" data-dis="${isDis ? '1' : '0'}">${ic(isDis ? 'check' : 'power')}<span>${isDis ? 'Enable' : 'Disable'}</span></button>
            <button type="button" class="icon-btn sm" title="Edit user" data-zedit="${esc(u.id)}">${ic('edit')}</button>
            <button type="button" class="icon-btn sm danger" title="Delete user" data-zdel="${esc(u.id)}">${ic('trash')}</button>
          </div>`}
        </article>`;
      }).join('')}</div>` : `<div class="mod empty">${ic('zivpn')}<p>No ZiVPN UDP users yet. Click <b>Create ZiVPN User</b> to add one.</p></div>`;

      $$('[data-zpass]', host).forEach(el => { el.onclick = () => copyText(el.dataset.zpass, 'Password copied'); });
      if (!isViewer) {
        $$('[data-zticket]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.id === b.dataset.zticket); if (u) showZivpnTicket(u, ziv); }; });
        $$('[data-zsub]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.id === b.dataset.zsub); if (u) showSubSheet(u, 'ZIVPN'); }; });
        $$('[data-ztoggle]', host).forEach(b => {
          b.onclick = async () => {
            const nextStatus = b.dataset.dis === '1' ? 'active' : 'disabled';
            try {
              const target = items.find(x => x.id === b.dataset.ztoggle);
              await api(`/zivpn/${encodeURIComponent(b.dataset.ztoggle)}`, { method: 'PATCH', body: { status: nextStatus } });
              toast(`${target ? target.username : 'ZiVPN user'} ${nextStatus === 'disabled' ? 'disabled' : 'enabled'}`);
              await refreshZivpn();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
        $$('[data-zedit]', host).forEach(b => { b.onclick = () => { const u = items.find(x => x.id === b.dataset.zedit); if (u) openZivpnForm(u, refreshZivpn); }; });
        $$('[data-zdel]', host).forEach(b => {
          b.onclick = async () => {
            const card = b.closest('.acc');
            try {
              await api(`/zivpn/${encodeURIComponent(b.dataset.zdel)}`, { method: 'DELETE' });
              toast('ZiVPN user deleted');
              await nanoDisintegrate(card);
              items = items.filter(x => x.id !== b.dataset.zdel);
              paintZivCards();
            } catch (err) { toast(err.message, 'err'); }
          };
        });
      }
    };

    if (isSuper && $('#swZivHeader')) {
      $('#swZivHeader').onclick = async () => {
        const sw = $('#swZivHeader');
        const wantOn = !ziv.enabled;
        sw.disabled = true;
        try {
          const r = await api('/settings', { method: 'POST', body: { zivpn: { enabled: wantOn } } });
          if (r.cfg && r.cfg.zivpn) ziv = r.cfg.zivpn;
          toast(ziv.enabled ? 'ZiVPN UDP ON' : 'ZiVPN UDP OFF');
          await refreshZivpn();
        } catch (err) { toast(err.message, 'err'); }
        finally { sw.disabled = false; }
      };
    }
    if (isSuper && $('#btnZivCfg')) {
      $('#btnZivCfg').onclick = () => openZivpnSettings(ziv, cfg, refreshZivpn);
    }
    if (!isViewer) {
      if ($('#btnZivLiveIps')) $('#btnZivLiveIps').onclick = () => openSheet('Live Connected ZiVPN IPs', 'REAL-IP GEO CORRELATOR · LIVE', `<div id="zivLiveSheetBody">${zivSheetHtml(getLiveIpGroups())}</div>`);
      if ($('#btnZivLiveUsers')) $('#btnZivLiveUsers').onclick = () => openSheet('Live Connected ZiVPN Users', 'REAL-TIME ACTIVE SESSIONS · LIVE', `<div id="zivUsersSheetBody">${zivUsersSheetHtml(getLiveUsersList())}</div>`);
      if ($('#btnZivTrial')) $('#btnZivTrial').onclick = () => openTrialForm('zivpn', 'zivpn', renderZivpn);
      if ($('#btnZivAdd')) $('#btnZivAdd').onclick = () => openZivpnForm(null, refreshZivpn);
    }
    if ($('#zivSearch')) {
      $('#zivSearch').oninput = (e) => { STATE.searchZivpn = e.target.value; paintZivCards(); };
    }

    paintZivCards();

    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'zivpn') || document.hidden || zivBusy || $('.acc.is-disintegrating')) return;
      zivBusy = true;
      try { await refreshZivpn(); } catch {} finally { zivBusy = false; }
    }, 3000);
  }

  /* ═════════════════════ 8. LIST (Activity & Event List · 2s Sync) ═════════════════════ */
  async function renderAudit(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    let items = ((await api('/audit', sig ? { signal: sig } : {})).items) || [];
    if (!STATE.isAlive(tok, 'audit')) return;
    let auditBusy = false;
    let lastAuditKey = '';
    let shownCount = 10;
    const isViewer = STATE.me && STATE.me.role === 'viewer';

    setBayHead(
      'ACTIVITY STREAM',
      'List',
      'Chronological list of all account provisions, service actions, SSL updates & logins',
      isViewer ? '' : `<button class="btn btn-danger sm" id="btnClearAudit">${ic('trash')}<span>Clear List</span></button>`
    );

    mountViewHtml(`
      <div class="toolbar">
        <div class="search">${ic('search')}<input id="auditSearch" placeholder="Filter list by user, action or IP…" value="${esc(STATE.searchAudit)}"/></div>
        <span class="live" id="auditLiveMeta"><i class="dot lit"></i> 0 records · live</span>
      </div>
      <section class="mod" id="auditListHost"></section>`);

    const syncClearBtn = () => {
      const cb = $('#btnClearAudit');
      if (cb) cb.disabled = items.length === 0;
    };

    const paintAudit = () => {
      const host = $('#auditListHost');
      if (!host) return;
      syncClearBtn();
      const q = STATE.searchAudit.toLowerCase();
      const list = items.filter(a => !q || `${a.user} ${a.action} ${a.detail} ${a.ip}`.toLowerCase().includes(q));
      const visCount = Math.min(shownCount, list.length);
      const ak = q + '|' + visCount + '|' + list.length + '|' + (list[0] ? `${list[0].time}:${list[0].action}:${list[0].detail}` : '');
      if (ak === lastAuditKey) return;
      lastAuditKey = ak;

      const meta = $('#auditLiveMeta');
      if (meta) {
        meta.innerHTML = `<i class="dot lit"></i> ${visCount} / ${list.length} records · live`;
      }
      if (!list.length) {
        host.innerHTML = `<div class="empty"><p>No matching entries in list.</p></div>`;
        return;
      }

      const visible = list.slice(0, visCount);
      const rem = list.length - visible.length;
      const rowsHtml = visible.map(a => `
        <div class="log-item">
          <div class="log-ic">${ic(a.action.includes('ssh') ? 'tunnel' : 'list')}</div>
          <div class="log-t"><b>${esc(a.action)}</b> &nbsp;<span>${esc(a.detail)}</span></div>
          <div class="log-r"><div>${esc(a.user)} · ${esc(a.ip)}</div><div>${esc(a.time)}</div></div>
        </div>`).join('');

      const footerBtns = [];
      if (rem > 0) {
        const nextStep = Math.min(10, rem);
        footerBtns.push(`<button type="button" class="btn btn-flame sm" id="btnAuditMore">${ic('plus')}<span>View More (+${nextStep} · ${rem} left)</span></button>`);
        footerBtns.push(`<button type="button" class="btn sm" id="btnAuditAll"><span>Show All (${list.length})</span></button>`);
      } else if (shownCount > 10 && list.length > 10) {
        footerBtns.push(`<button type="button" class="btn sm" id="btnAuditLess"><span>Show Latest 10</span></button>`);
      }

      host.innerHTML = rowsHtml + (footerBtns.length
        ? `<div class="chips" style="justify-content:center;padding-top:14px;margin-top:6px;border-top:1px solid var(--line)">${footerBtns.join('')}</div>`
        : '');

      if ($('#btnAuditMore')) $('#btnAuditMore').onclick = () => { shownCount += 10; paintAudit(); };
      if ($('#btnAuditAll')) $('#btnAuditAll').onclick = () => { shownCount = list.length; paintAudit(); };
      if ($('#btnAuditLess')) $('#btnAuditLess').onclick = () => { shownCount = 10; paintAudit(); };
    };

    if (!isViewer && $('#btnClearAudit')) {
      $('#btnClearAudit').onclick = () => {
        if (!items.length) return;
        openSheet('Clear Activity List', 'CONFIRM ACTION', `
          <div class="stack">
            <p class="muted" style="margin:0">Permanently clear all <b>${items.length}</b> recorded entries from the activity list? This cannot be undone.</p>
            <div class="foot">
              <button type="button" class="btn" id="audClrCancel">Cancel</button>
              <button type="button" class="btn btn-danger" id="audClrOk">${ic('trash')}<span>Clear All Records</span></button>
            </div>
          </div>`);
        $('#audClrCancel').onclick = closeSheet;
        $('#audClrOk').onclick = async () => {
          const btn = $('#audClrOk');
          if (btn) btn.disabled = true;
          try {
            await api('/audit', { method: 'DELETE' });
            items = [];
            shownCount = 10;
            lastAuditKey = '';
            closeSheet();
            paintAudit();
            toast('Activity list cleared');
          } catch (err) {
            if (btn) btn.disabled = false;
            toast(err.message || 'Failed to clear list', 'err');
          }
        };
      };
    }

    $('#auditSearch').oninput = (e) => { STATE.searchAudit = e.target.value; shownCount = 10; paintAudit(); };
    paintAudit();

    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'audit') || document.hidden || auditBusy) return;
      auditBusy = true;
      try {
        const res = await api('/audit', sig ? { signal: sig } : {});
        if (!STATE.isAlive(tok, 'audit')) return;
        items = res.items || [];
        paintAudit();
      } catch {} finally { auditBusy = false; }
    }, 2000);
  }

  /* ═════════════════════ 9b. SECURITY (Geo-Country Lock · 30m Ban Firewall) ═════════════════════ */
  async function renderSecurity(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    const isSuper = STATE.me && STATE.me.role === 'super';
    if (isViewer) {
      setBayHead('FIREWALL · GEO-LOCK GUARD', 'Security', 'Restricted to Admin accounts');
      mountViewHtml(`<section class="mod"><div class="empty"><p>Viewer accounts cannot access Security firewall settings.</p></div></section>`);
      return;
    }

    let data = await api('/security', sig ? { signal: sig } : {});
    if (!STATE.isAlive(tok, 'security')) return;

    let countries = data.countries || [];
    const countryMap = new Map(countries.map(c => [c.cc, c]));
    let cfg = data.cfg || { enabled: false, allowed_countries: ['PK'], ssh_accounts: [], xray_uuids: [] };
    let bans = data.bans || [];
    let sshAccts = data.ssh_accounts || [];
    let xrayAccts = data.xray_accounts || [];

    const draftCountries = new Set(cfg.allowed_countries || ['PK']);
    const draftSsh = new Set(cfg.ssh_accounts || []);
    const draftXray = new Set(cfg.xray_uuids || []);
    let countryFilter = 'all';
    let showAllCountries = false;
    let countryQuery = '';
    let acctQuery = '';
    let secBusy = false;
    let secTouching = false;
    let touchTimer = null;

    setBayHead(
      'FIREWALL · GEO-LOCK GUARD',
      'Security',
      'Out-of-country auto-kick (1–2s), 30m edge ban logs & per-account SSH/Xray lock',
      `<div class="sec-stats-bar" id="secSumPills"></div>`
    );

    mountViewHtml(`
      <div class="sec-guard-bar" id="secGuardBar">
        <div class="sec-guard-l">
          <div class="sec-guard-ic">${ic('security')}</div>
          <div>
            <b>Geo-Country Auto-Kick Guard <span class="pill" id="secGuardPill"></span></b>
            <span class="sec-desc">Protected SSH &amp; Xray accounts kick foreign IPs in 1–2s + 30m ban (0 disruption to allowed users)</span>
          </div>
        </div>
        <div class="sec-guard-r">
          <span class="pill">Ban: 30 min</span>
          <button class="switch ${cfg.enabled ? 'on' : ''}" id="secMasterToggle" type="button" ${isSuper ? '' : 'disabled'}></button>
        </div>
      </div>

      <section class="mod" style="margin-bottom:14px">
        <div class="mod-h">
          <div class="mod-h-txt">
            <h3>${ic('globe')}<span>Allowed Countries (Whitelist)</span></h3>
            <span class="sub">Ticked = Allowed · Unticked = Auto-Blocked</span>
          </div>
        </div>
        <div class="sec-sel-strip" id="secSelStrip"></div>
        <div class="sec-toolbar">
          <label class="search">
            ${ic('search')}
            <input id="secCountrySearch" placeholder="Search country name or code (Pakistan, PK, Morocco, Saudi…)" autocomplete="off" />
          </label>
          <div class="sec-toolbar-btns">
            <div class="chips">
              <button class="chip-btn on" id="secFilterAll" type="button">All</button>
              <button class="chip-btn" id="secFilterSel" type="button">Ticked Only</button>
            </div>
            <button class="btn sm btn-flame" id="btnSecSaveCountries" type="button" ${isSuper ? '' : 'disabled'}>${ic('check')}<span>Save Countries</span></button>
          </div>
        </div>
        <div id="secCountryHost"></div>
      </section>

      <section class="mod" style="margin-bottom:14px">
        <div class="mod-h">
          <div class="mod-h-txt">
            <h3>${ic('alert')}<span>Blocked IPs &amp; 30-Min Ban Logs</span></h3>
          </div>
          <div class="chips">
            <button class="btn sm" id="btnSecClearExp" type="button" ${isSuper ? '' : 'disabled'}>Clear Expired</button>
            <button class="btn sm btn-danger" id="btnSecClearAll" type="button" ${isSuper ? '' : 'disabled'}>Clear Logs</button>
          </div>
        </div>
        <div id="secBanHost"></div>
      </section>

      <section class="mod">
        <div class="mod-h">
          <div class="mod-h-txt">
            <h3>${ic('lock')}<span>Protected Accounts (Apply Geo-Lock)</span></h3>
            <span class="sub">Sirf selected SSH/Xray accounts par Geo-Lock apply hoga</span>
          </div>
          <button class="btn sm btn-flame" id="btnSecSaveAccts" type="button" ${isSuper ? '' : 'disabled'}>${ic('check')}<span>Save Accounts</span></button>
        </div>
        <div class="sec-toolbar" style="margin-bottom:10px">
          <label class="search">
            ${ic('search')}
            <input id="secAcctSearch" placeholder="Search SSH or Xray account name…" autocomplete="off" />
          </label>
        </div>
        <div id="secAcctHost"></div>
      </section>
    `);

    const fmtRem = (untilTs) => {
      const rem = Math.max(0, Number(untilTs || 0) - Math.floor(Date.now() / 1000));
      if (rem <= 0) return 'Expired';
      const m = Math.floor(rem / 60), s = rem % 60;
      return `${m}m ${String(s).padStart(2, '0')}s left`;
    };

    const paintHeader = () => {
      const activeBans = bans.filter(b => b.active && b.banned_until > Math.floor(Date.now() / 1000)).length;
      const pills = $('#secSumPills');
      if (pills) {
        pills.innerHTML = `
          <span class="pill lit">Allowed: ${draftCountries.size}</span>
          <span class="pill ember">Protected: ${draftSsh.size + draftXray.size}</span>
          <span class="pill fire">Bans: ${activeBans}</span>`;
      }
      const sw = $('#secMasterToggle'), gp = $('#secGuardPill');
      if (sw) sw.classList.toggle('on', !!cfg.enabled);
      if (gp) {
        gp.className = `pill ${cfg.enabled ? 'lit' : 'fire'}`;
        gp.innerHTML = `<span class="dot ${cfg.enabled ? 'lit' : 'fire'}"></span>${cfg.enabled ? 'ACTIVE' : 'PAUSED'}`;
      }
    };

    const paintCountries = () => {
      const strip = $('#secSelStrip');
      if (strip) {
        strip.innerHTML = draftCountries.size
          ? [...draftCountries].map(cc => {
              const info = countryMap.get(cc) || { flag: '🌐', name: cc };
              return `<span class="sec-sel-tag">${esc(info.flag)} ${esc(info.name)} (${esc(cc)}) <button type="button" data-unpick="${esc(cc)}">×</button></span>`;
            }).join('')
          : `<span class="pill fire">Select at least 1 country</span>`;
        $$('[data-unpick]', strip).forEach(b => {
          b.onclick = () => {
            if (!isSuper) return toast('Only Super Admins can modify countries', 'err');
            if (draftCountries.size <= 1) return toast('Kam az kam 1 country allowed rakhna zaroori ha', 'err');
            draftCountries.delete(b.dataset.unpick);
            paintCountries();
            paintHeader();
          };
        });
      }

      const q = countryQuery.trim().toLowerCase();
      const sorted = countries
        .filter(c => {
          if (countryFilter === 'selected' && !draftCountries.has(c.cc)) return false;
          if (!q) return true;
          return c.name.toLowerCase().includes(q) || c.cc.toLowerCase().includes(q);
        })
        .sort((a, b) => (draftCountries.has(b.cc) - draftCountries.has(a.cc)) || a.name.localeCompare(b.name));

      const shouldSlice = !q && countryFilter === 'all' && !showAllCountries && sorted.length > 24;
      const visible = shouldSlice ? sorted.slice(0, 24) : sorted;
      const gridHtml = visible.length
        ? `<div class="sec-country-grid">${visible.map(c => {
            const on = draftCountries.has(c.cc);
            return `<button type="button" class="sec-c-item ${on ? 'on' : ''}" data-sec-cc="${esc(c.cc)}">
              <span class="sec-chk">${on ? '✓' : ''}</span>
              <span class="sec-c-flag">${esc(c.flag)}</span>
              <span class="sec-c-meta"><span class="sec-c-name">${esc(c.name)}</span><span class="sec-c-code">${esc(c.cc)} · ${on ? 'ALLOW' : 'BLOCK'}</span></span>
            </button>`;
          }).join('')}</div>` +
          (sorted.length > 24 && !q && countryFilter === 'all'
            ? `<div class="chips" style="justify-content:center;padding-top:10px"><button type="button" class="btn sm" id="btnSecMoreCountries">${showAllCountries ? 'Show Compact (24)' : `Show All (${sorted.length} Countries)`}</button></div>`
            : '')
        : `<div class="empty" style="padding:14px"><p>No country matched "${esc(q)}"</p></div>`;

      const host = $('#secCountryHost');
      const cKey = `${q}|${countryFilter}|${showAllCountries}|${[...draftCountries].sort().join(',')}`;
      if (patchHtmlKeepScroll(host, gridHtml, cKey)) {
        $$('[data-sec-cc]', host).forEach(b => {
          b.onclick = () => {
            if (!isSuper) return toast('Only Super Admins can modify countries', 'err');
            const cc = b.dataset.secCc;
            if (draftCountries.has(cc)) {
              if (draftCountries.size <= 1) return toast('Kam az kam 1 country allowed honi chahiye', 'err');
              draftCountries.delete(cc);
            } else {
              draftCountries.add(cc);
            }
            paintCountries();
            paintHeader();
          };
        });
        const moreBtn = $('#btnSecMoreCountries', host);
        if (moreBtn) moreBtn.onclick = () => { showAllCountries = !showAllCountries; paintCountries(); };
      }
    };

    const paintBans = () => {
      const host = $('#secBanHost');
      if (!host) return;
      const nowSec = Math.floor(Date.now() / 1000);
      const bKey = bans.map(b => `${b.ip}:${b.hits}:${b.status}:${b.banned_until}:${b.account}:${b.at}`).join('|');
      let html;
      if (!bans.length) {
        html = `<div class="empty" style="padding:18px"><p>No blocked foreign IPs yet — allowed traffic is clean.</p></div>`;
      } else {
        const cardsHtml = `<div class="sec-ban-cards">${bans.map(b => {
          const live = b.active && b.banned_until > nowSec;
          return `<div class="sec-ban-card ${live ? 'live' : ''}">
            <div class="sec-ban-top">
              <div class="sec-ban-who"><span>${esc(b.flag)}</span><span class="sec-ban-co">${esc(b.country)}</span><b>${esc(b.ip)}</b></div>
              ${live && isSuper ? `<button class="btn sm" data-unban="${esc(b.ip)}" type="button">Unban</button>` : `<span class="pill">${live ? 'Banned' : esc(b.status)}</span>`}
            </div>
            <div class="sec-ban-mid">
              <span class="pill ${b.proto === 'SSH' ? 'lit' : 'ember'}">${esc(b.proto)} · ${esc(b.account)}</span>
              ${live ? `<span class="pill fire"><span class="dot fire"></span><span class="sec-rem" data-until="${b.banned_until}">${fmtRem(b.banned_until)}</span></span>` : `<span class="pill">${b.status === 'unbanned' ? 'Unbanned' : 'Expired'}</span>`}
            </div>
            <div class="sec-ban-bot"><span>At: ${esc(b.at)}</span><span>Hits: ${b.hits}×</span></div>
          </div>`;
        }).join('')}</div>`;

        const tblHtml = `<div class="tbl-wrap sec-tbl-wrap"><table>
          <thead><tr><th>Country</th><th>Blocked IP</th><th>Account</th><th>Hits</th><th>Ban Status</th><th>Blocked At</th><th>Action</th></tr></thead>
          <tbody>${bans.map(b => {
            const live = b.active && b.banned_until > nowSec;
            return `<tr>
              <td>${esc(b.flag)} ${esc(b.country)}</td>
              <td>${esc(b.ip)}</td>
              <td><span class="pill ${b.proto === 'SSH' ? 'lit' : 'ember'}">${esc(b.proto)} · ${esc(b.account)}</span></td>
              <td>${b.hits}×</td>
              <td>${live ? `<span class="pill fire"><span class="dot fire"></span>30m Ban · <span class="sec-rem" data-until="${b.banned_until}">${fmtRem(b.banned_until)}</span></span>` : `<span class="pill">${b.status === 'unbanned' ? 'Unbanned' : 'Expired'}</span>`}</td>
              <td class="dim">${esc(b.at)}</td>
              <td>${live && isSuper ? `<button class="btn sm" data-unban="${esc(b.ip)}" type="button">Unban</button>` : '<span class="dim">—</span>'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`;
        html = cardsHtml + tblHtml;
      }

      if (patchHtmlKeepScroll(host, html, bKey)) {
        $$('[data-unban]', host).forEach(btn => {
          btn.onclick = async () => {
            btn.disabled = true;
            try {
              const res = await api('/security/unban', { method: 'POST', body: { ip: btn.dataset.unban } });
              bans = res.bans || [];
              toast(`Unbanned ${btn.dataset.unban}`);
              paintBans();
              paintHeader();
            } catch (err) {
              toast(err.message || 'Unban failed', 'err');
              btn.disabled = false;
            }
          };
        });
      }
      paintHeader();
    };

    const paintAccts = () => {
      const host = $('#secAcctHost');
      if (!host) return;
      const q = acctQuery.trim().toLowerCase();
      const sVis = sshAccts.filter(a => !q || a.name.toLowerCase().includes(q));
      const xVis = xrayAccts.filter(a => !q || a.name.toLowerCase().includes(q) || a.proto.toLowerCase().includes(q));
      const aKey = `${q}|${sshAccts.map(a => `${a.name}:${a.online}`).join(',')}|${xrayAccts.map(a => `${a.uuid}:${a.online}`).join(',')}|${[...draftSsh].sort().join(',')}|${[...draftXray].sort().join(',')}`;

      const html = `<div class="sec-acct-cols">
        <div class="sec-acct-box">
          <div class="sec-acct-h">
            <b>SSH Accounts <span class="pill lit">${draftSsh.size}/${sshAccts.length}</span></b>
            <div class="chips">
              <button class="chip-btn" id="secSshAll" type="button" ${isSuper ? '' : 'disabled'}>All</button>
              <button class="chip-btn" id="secSshNone" type="button" ${isSuper ? '' : 'disabled'}>None</button>
            </div>
          </div>
          <div class="sec-acct-list">${sVis.length ? sVis.map(a => {
            const on = draftSsh.has(a.name);
            return `<button type="button" class="sec-acct-row ${on ? 'on' : ''}" data-sec-ssh="${esc(a.name)}">
              <span class="sec-acct-l">
                <span class="sec-chk">${on ? '✓' : ''}</span>
                <span><span class="sec-acct-name">${esc(a.name)}</span><span class="sec-acct-sub">${a.online || 0} live · ${esc(a.status)}</span></span>
              </span>
              <span class="pill ${on ? 'lit' : ''}">${on ? 'Protected' : 'Open'}</span>
            </button>`;
          }).join('') : `<div class="dim tiny" style="padding:10px">No matching SSH account</div>`}</div>
        </div>

        <div class="sec-acct-box">
          <div class="sec-acct-h">
            <b>Xray Accounts <span class="pill ember">${draftXray.size}/${xrayAccts.length}</span></b>
            <div class="chips">
              <button class="chip-btn" id="secXrayAll" type="button" ${isSuper ? '' : 'disabled'}>All</button>
              <button class="chip-btn" id="secXrayNone" type="button" ${isSuper ? '' : 'disabled'}>None</button>
            </div>
          </div>
          <div class="sec-acct-list">${xVis.length ? xVis.map(a => {
            const on = draftXray.has(a.uuid);
            return `<button type="button" class="sec-acct-row ${on ? 'on' : ''}" data-sec-xray="${esc(a.uuid)}">
              <span class="sec-acct-l">
                <span class="sec-chk">${on ? '✓' : ''}</span>
                <span><span class="sec-acct-name">${esc(a.name)}</span><span class="sec-acct-sub">${esc(a.proto)} · ${a.online || 0} live</span></span>
              </span>
              <span class="pill ${on ? 'ember' : ''}">${on ? 'Protected' : 'Open'}</span>
            </button>`;
          }).join('') : `<div class="dim tiny" style="padding:10px">No matching Xray account</div>`}</div>
        </div>
      </div>`;

      if (patchHtmlKeepScroll(host, html, aKey)) {
        $$('[data-sec-ssh]', host).forEach(b => {
          b.onclick = () => {
            if (!isSuper) return toast('Only Super Admins can modify protected accounts', 'err');
            const u = b.dataset.secSsh;
            if (draftSsh.has(u)) draftSsh.delete(u); else draftSsh.add(u);
            paintAccts();
            paintHeader();
          };
        });
        $$('[data-sec-xray]', host).forEach(b => {
          b.onclick = () => {
            if (!isSuper) return toast('Only Super Admins can modify protected accounts', 'err');
            const id = b.dataset.secXray;
            if (draftXray.has(id)) draftXray.delete(id); else draftXray.add(id);
            paintAccts();
            paintHeader();
          };
        });
        if ($('#secSshAll', host)) $('#secSshAll', host).onclick = () => { sshAccts.forEach(a => draftSsh.add(a.name)); paintAccts(); paintHeader(); };
        if ($('#secSshNone', host)) $('#secSshNone', host).onclick = () => { draftSsh.clear(); paintAccts(); paintHeader(); };
        if ($('#secXrayAll', host)) $('#secXrayAll', host).onclick = () => { xrayAccts.forEach(a => draftXray.add(a.uuid)); paintAccts(); paintHeader(); };
        if ($('#secXrayNone', host)) $('#secXrayNone', host).onclick = () => { draftXray.clear(); paintAccts(); paintHeader(); };
      }
    };

    const saveSec = async (body, btn, okMsg) => {
      if (btn) btn.disabled = true;
      try {
        const res = await api('/security', { method: 'POST', body });
        if (!STATE.isAlive(tok, 'security')) return;
        cfg = res.cfg || cfg;
        bans = res.bans || bans;
        toast(okMsg);
        paintHeader();
      } catch (err) {
        toast(err.message || 'Save failed', 'err');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    $('#secCountrySearch').oninput = (e) => { countryQuery = e.target.value; paintCountries(); };
    $('#secAcctSearch').oninput = (e) => { acctQuery = e.target.value; paintAccts(); };
    $('#secFilterAll').onclick = () => { countryFilter = 'all'; $('#secFilterAll').classList.add('on'); $('#secFilterSel').classList.remove('on'); paintCountries(); };
    $('#secFilterSel').onclick = () => { countryFilter = 'selected'; $('#secFilterSel').classList.add('on'); $('#secFilterAll').classList.remove('on'); paintCountries(); };

    $('#secMasterToggle').onclick = async () => {
      if (!isSuper) return toast('Only Super Admins can toggle Geo Guard', 'err');
      const next = !cfg.enabled;
      cfg.enabled = next;
      paintHeader();
      await saveSec(
        {
          enabled: next,
          allowed_countries: [...draftCountries],
          ssh_accounts: [...draftSsh],
          xray_uuids: [...draftXray]
        },
        null,
        next ? 'Geo-Country Guard Enabled' : 'Geo-Country Guard Paused'
      );
    };

    $('#btnSecSaveCountries').onclick = () => saveSec(
      { allowed_countries: [...draftCountries] },
      $('#btnSecSaveCountries'),
      `Saved ${draftCountries.size} allowed countr${draftCountries.size === 1 ? 'y' : 'ies'}`
    );
    $('#btnSecSaveAccts').onclick = () => saveSec(
      { ssh_accounts: [...draftSsh], xray_uuids: [...draftXray], enabled: cfg.enabled || (draftSsh.size + draftXray.size > 0), allowed_countries: [...draftCountries] },
      $('#btnSecSaveAccts'),
      `Saved ${draftSsh.size + draftXray.size} protected account(s)`
    );

    const clearLogs = async (mode, btn) => {
      if (btn) btn.disabled = true;
      try {
        const res = await api(`/security/logs?mode=${mode}`, { method: 'DELETE' });
        if (!STATE.isAlive(tok, 'security')) return;
        bans = res.bans || [];
        paintBans();
        toast(mode === 'all' ? 'All ban logs cleared' : 'Expired logs cleared');
      } catch (err) {
        toast(err.message || 'Clear failed', 'err');
      } finally {
        if (btn) btn.disabled = false;
      }
    };
    $('#btnSecClearExp').onclick = () => clearLogs('expired', $('#btnSecClearExp'));
    $('#btnSecClearAll').onclick = () => clearLogs('all', $('#btnSecClearAll'));

    const banHostEl = $('#secBanHost');
    if (banHostEl) {
      const holdTouch = () => {
        secTouching = true;
        clearTimeout(touchTimer);
        touchTimer = setTimeout(() => { secTouching = false; }, 1200);
      };
      banHostEl.addEventListener('touchstart', holdTouch, { passive: true });
      banHostEl.addEventListener('pointerdown', holdTouch, { passive: true });
      banHostEl.addEventListener('scroll', holdTouch, { passive: true, capture: true });
    }

    paintHeader();
    paintCountries();
    paintBans();
    paintAccts();

    // Lightweight 1s in-place countdown text update (zero DOM rebuild, zero jitter!)
    STATE.secTimer = setInterval(() => {
      if (!STATE.isAlive(tok, 'security') || document.hidden) return;
      $$('#secBanHost .sec-rem[data-until]').forEach(el => {
        el.textContent = fmtRem(el.dataset.until);
      });
    }, 1000);

    // 3s live Ban Logs & Online count sync (skips DOM mutation during active touch/slide)
    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'security') || document.hidden || secBusy || secTouching) return;
      secBusy = true;
      try {
        const res = await api('/security', sig ? { signal: sig } : {});
        if (!STATE.isAlive(tok, 'security') || secTouching) return;
        bans = res.bans || [];
        sshAccts = res.ssh_accounts || sshAccts;
        xrayAccts = res.xray_accounts || xrayAccts;
        paintBans();
        paintAccts();
      } catch {} finally { secBusy = false; }
    }, 3000);
  }

  /* ═════════════════════ 10. CHAT SUPPORT (Team Inbox) ═════════════════════ */
  function setChatUnreadBadge(n) {
    const val = Math.max(0, Number(n || 0));
    const has = val > 0;
    const b = $('#sbChatBadge');
    const d = $('#sbChatDot');
    const navBtn = $('#sbNav .sb-item[data-go="chat"]');
    const mobBtn = $('#btnMobMenu');
    if (d) d.hidden = !has;
    if (b) { b.textContent = String(val); b.hidden = !has; }
    if (navBtn) navBtn.classList.toggle('has-unread', has);
    if (mobBtn) mobBtn.classList.toggle('has-unread', has);
  }

  async function refreshChatBadge(sig) {
    if ($('#app').hidden || document.hidden) return;
    try {
      const res = await api('/chat/threads', sig ? { signal: sig } : {});
      setChatUnreadBadge(res.total_unread || 0);
    } catch {}
  }

  async function renderChat(tok = STATE.navToken, sig = STATE.navAbort ? STATE.navAbort.signal : undefined) {
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    setBayHead('TEAM SUPPORT · LIVE INBOX', 'Chat Support', 'Direct messages from subscription portal users');
    const initRes = await api('/chat/threads', sig ? { signal: sig } : {});
    if (!STATE.isAlive(tok, 'chat')) return;

    let threads = initRes.threads || [];
    setChatUnreadBadge(initRes.total_unread || 0);
    let activeTid = STATE.activeChatTid && threads.some(t => t.thread_id === STATE.activeChatTid)
      ? STATE.activeChatTid
      : (threads[0] ? threads[0].thread_id : '');
    let activeMsgs = [];
    let activeMeta = null;
    let searchQ = '';
    let lastListSig = '';
    let lastMsgsSig = '';
    let busy = false;

    mountViewHtml(`
      <section class="mod chat-shell">
        <div class="chat-side">
          <div class="chat-side-head">
            <input class="chat-search" id="chatSearch" placeholder="Search username..." autocomplete="off" />
          </div>
          <div class="chat-list" id="chatList"></div>
        </div>
        <div class="chat-main">
          <div class="chat-head">
            <div class="chat-head-id">
              <b id="chatHeadUser">No active chat</b>
              <span class="proto-pill" id="chatHeadProto" hidden>SSH</span>
            </div>
            ${!isViewer ? `<button type="button" class="btn sm" id="btnChatClear" hidden>${ic('trash')}<span>Clear</span></button>` : ''}
          </div>
          <div class="chat-stream" id="chatStream"></div>
          ${!isViewer ? `
            <form class="chat-compose" id="chatReplyForm" hidden>
              <input id="chatReplyIn" maxlength="1000" placeholder="Write a reply..." autocomplete="off" />
              <button type="submit" class="btn btn-flame sm" id="chatReplyBtn"><span>Send</span></button>
            </form>` : ''}
        </div>
      </section>`);

    const fmtChatTime = (ts) => {
      if (!ts) return '';
      const d = new Date(Number(ts) * 1000);
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    };

    const paintList = (force = false) => {
      const box = $('#chatList');
      if (!box) return;
      const q = searchQ.trim().toLowerCase();
      const filtered = threads.filter(t => !q || (t.username || '').toLowerCase().includes(q) || (t.kind || '').toLowerCase().includes(q));
      const lsig = q + '|' + activeTid + '|' + filtered.map(t => `${t.thread_id}:${t.last_ts}:${t.unread}:${t.last_text}`).join(';');
      if (!force && lsig === lastListSig) return;
      lastListSig = lsig;

      if (!filtered.length) {
        box.innerHTML = `<div class="empty" style="padding:26px 12px"><p style="margin:0;font-size:12.5px">No messages yet.</p></div>`;
        return;
      }
      const scTop = box.scrollTop;
      box.innerHTML = filtered.map(t => {
        const isXray = (t.kind || '').toUpperCase() !== 'SSH';
        return `
          <button type="button" class="chat-item ${t.thread_id === activeTid ? 'on' : ''}" data-tid="${esc(t.thread_id)}">
            <div class="chat-av">${esc((t.username || 'U')[0].toUpperCase())}</div>
            <div class="chat-meta">
              <div class="chat-top">
                <span class="chat-name">${esc(t.username)}</span>
                <span class="proto-pill ${isXray ? 'xray' : ''}">${esc(t.kind)}</span>
              </div>
              <div class="chat-prev">${t.last_sender === 'admin' ? 'You: ' : ''}${esc(t.last_text)}</div>
            </div>
            ${t.unread > 0 ? `<span class="chat-unr">${t.unread}</span>` : ''}
          </button>`;
      }).join('');
      box.scrollTop = scTop;

      $$('[data-tid]', box).forEach(btn => {
        btn.onclick = () => {
          activeTid = btn.dataset.tid;
          STATE.activeChatTid = activeTid;
          lastMsgsSig = '';
          loadThread(activeTid, true);
        };
      });
    };

    const paintThread = (force = false) => {
      const headUser = $('#chatHeadUser');
      const headProto = $('#chatHeadProto');
      const clearBtn = $('#btnChatClear');
      const form = $('#chatReplyForm');
      const stream = $('#chatStream');
      if (!headUser || !stream) return;

      if (!activeTid || !activeMeta) {
        headUser.textContent = threads.length ? 'Select a user chat' : 'No user messages yet';
        if (headProto) headProto.hidden = true;
        if (clearBtn) clearBtn.hidden = true;
        if (form) form.hidden = true;
        stream.innerHTML = `<div class="empty" style="margin:auto"><p>User messages sent from any subscription link appear here with their SSH or VLESS username.</p></div>`;
        return;
      }

      const isXray = (activeMeta.kind || '').toUpperCase() !== 'SSH';
      headUser.textContent = activeMeta.username;
      if (headProto) {
        headProto.textContent = activeMeta.kind;
        headProto.className = `proto-pill ${isXray ? 'xray' : ''}`;
        headProto.hidden = false;
      }
      if (clearBtn) clearBtn.hidden = false;
      if (form) form.hidden = false;
      const inp = $('#chatReplyIn');
      if (inp) inp.placeholder = `Reply to ${activeMeta.username}...`;

      const msig = activeTid + '|' + activeMsgs.map(m => `${m.id}:${m.ts}`).join(',');
      if (!force && msig === lastMsgsSig) return;
      lastMsgsSig = msig;

      stream.innerHTML = activeMsgs.length ? activeMsgs.map(m => `
        <div class="chat-bub ${m.sender === 'admin' ? 'out' : 'in'}">
          <div>${esc(m.body)}</div>
          <div class="chat-tm">${m.sender === 'admin' ? `You · ${esc(fmtChatTime(m.ts))}` : `${esc(activeMeta.username)} (${esc(activeMeta.kind)}) · ${esc(fmtChatTime(m.ts))}`}</div>
        </div>`).join('')
        : `<div class="empty" style="margin:auto"><p>Conversation cleared.</p></div>`;
      stream.scrollTop = stream.scrollHeight;
    };

    async function loadThread(tid, focusInput = false) {
      if (!tid || !STATE.isAlive(tok, 'chat')) { paintThread(true); return; }
      try {
        const res = await api(`/chat/thread/${encodeURIComponent(tid)}`, sig ? { signal: sig } : {});
        if (!STATE.isAlive(tok, 'chat') || tid !== activeTid) return;
        activeMeta = { username: res.username, kind: res.kind };
        activeMsgs = res.messages || [];
        const th = threads.find(t => t.thread_id === tid);
        if (th && th.unread > 0 && !isViewer) {
          th.unread = 0;
          setChatUnreadBadge(threads.reduce((acc, x) => acc + (x.unread || 0), 0));
        }
        paintList(false);
        paintThread();
        if (focusInput && $('#chatReplyIn')) setTimeout(() => $('#chatReplyIn').focus(), 20);
      } catch {}
    }

    $('#chatSearch').oninput = (e) => { searchQ = e.target.value; paintList(true); };

    if (!isViewer && $('#chatReplyForm')) {
      $('#chatReplyForm').onsubmit = async (e) => {
        e.preventDefault();
        const inp = $('#chatReplyIn');
        const btn = $('#chatReplyBtn');
        const txt = inp ? inp.value.trim() : '';
        if (!txt || !activeTid || (btn && btn.disabled)) return;
        if (btn) btn.disabled = true;
        try {
          await api(`/chat/thread/${encodeURIComponent(activeTid)}/reply`, {
            method: 'POST',
            body: { text: txt }
          });
          inp.value = '';
          lastMsgsSig = '';
          await loadThread(activeTid, false);
          const listRes = await api('/chat/threads', sig ? { signal: sig } : {});
          if (STATE.isAlive(tok, 'chat')) {
            threads = listRes.threads || [];
            setChatUnreadBadge(listRes.total_unread || 0);
            paintList(false);
          }
        } catch (err) {
          toast(err.message || 'Failed to send reply', 'err');
        } finally {
          if (btn) btn.disabled = false;
        }
      };
    }

    if (!isViewer && $('#btnChatClear')) {
      $('#btnChatClear').onclick = () => {
        if (!activeTid || !activeMeta) return;
        openSheet('Clear Support Chat', 'CONFIRM ACTION', `
          <div class="stack">
            <p class="muted" style="margin:0">Clear all messages with <b>${esc(activeMeta.username)}</b> (${esc(activeMeta.kind)})?</p>
            <div class="foot">
              <button type="button" class="btn" id="ccCancel">Cancel</button>
              <button type="button" class="btn btn-danger" id="ccOk">${ic('trash')}<span>Clear Chat</span></button>
            </div>
          </div>`);
        $('#ccCancel').onclick = closeSheet;
        $('#ccOk').onclick = async () => {
          const btn = $('#ccOk');
          if (btn) btn.disabled = true;
          try {
            await api(`/chat/thread/${encodeURIComponent(activeTid)}`, { method: 'DELETE' });
            closeSheet();
            activeMsgs = [];
            activeMeta = null;
            threads = threads.filter(t => t.thread_id !== activeTid);
            activeTid = threads[0] ? threads[0].thread_id : '';
            STATE.activeChatTid = activeTid;
            setChatUnreadBadge(threads.reduce((acc, x) => acc + (x.unread || 0), 0));
            lastListSig = '';
            lastMsgsSig = '';
            paintList(false);
            await loadThread(activeTid, false);
            toast('Chat cleared');
          } catch (err) {
            if (btn) btn.disabled = false;
            toast(err.message || 'Failed to clear chat', 'err');
          }
        };
      };
    }

    paintList(true);
    await loadThread(activeTid, false);

    STATE.timer = setInterval(async () => {
      if (!STATE.isAlive(tok, 'chat') || document.hidden || busy) return;
      busy = true;
      try {
        const res = await api('/chat/threads', sig ? { signal: sig } : {});
        if (!STATE.isAlive(tok, 'chat')) return;
        threads = res.threads || [];
        setChatUnreadBadge(res.total_unread || 0);
        if (!activeTid && threads.length) {
          activeTid = threads[0].thread_id;
          STATE.activeChatTid = activeTid;
        }
        paintList();
        if (activeTid) await loadThread(activeTid, false);
      } catch {} finally { busy = false; }
    }, 2500);
  }

  /* ═════════════════════ FLAME LAUNCHER & COMMAND PALETTE ═════════════════════ */
  function openQuickSheet() {
    if (STATE.me && STATE.me.role === 'viewer') return;
    openSheet('Flame Launcher', 'QUICK PROVISION', `
      <div class="qc-grid">
        <button class="qc" data-qa="ssh">${ic('tunnel')}<b>New SSH Account</b><span>Direct · SSL · WS /alyan</span></button>
        <button class="qc" data-qa="vless">${ic('bolt')}<b>New VLESS Client</b><span>WS · gRPC · XHTTP on 443</span></button>
        <button class="qc" data-qa="zivpn">${ic('zivpn')}<b>New ZiVPN UDP User</b><span>UDP 5667 · Hop 6000-19999</span></button>
        <button class="qc" data-qa="vmess">${ic('bolt')}<b>New VMess Client</b><span>TLS 443 &amp; HTTP 80</span></button>
        <button class="qc" data-qa="trojan">${ic('lock')}<b>New Trojan Client</b><span>TLS 443 WS · TCP · gRPC</span></button>
        <button class="qc" data-qa="engine">${ic('engine')}<b>System Daemons</b><span>HAProxy · Nginx · Dropbear · WS</span></button>
        <button class="qc" data-qa="forge">${ic('sliders')}<b>Domain &amp; SSL</b><span>Custom Domain · HTTPS Port · Security</span></button>
        <button class="qc" data-qa="admins">${ic('shield')}<b>Manage Admins</b><span>Super Admin · Reseller · Viewer</span></button>
      </div>`);
    $$('[data-qa]', $('#sheet')).forEach(b => {
      b.onclick = () => {
        const qa = b.dataset.qa;
        closeSheet();
        if (qa === 'ssh') { go('tunnels'); setTimeout(() => openSshForm(), 40); }
        else if (qa === 'zivpn') { go('zivpn'); setTimeout(() => openZivpnForm(null, null), 40); }
        else if (['vless', 'vmess', 'trojan'].includes(qa)) { STATE.xrayProto = qa; go('xray'); setTimeout(() => openXrayForm(qa), 40); }
        else { go(qa); }
      };
    });
  }

  function openPalette() {
    const wrap = $('#paletteWrap'), inp = $('#paletteInput'), ul = $('#paletteList');
    const isViewer = STATE.me && STATE.me.role === 'viewer';
    const cmds = [
      { label: 'Go to Core', icon: 'core', run: () => go('core'), key: 'G C' },
      ...(isViewer ? [] : [
        { label: 'Create SSH Account (/alyan)', icon: 'plus', run: () => { go('tunnels'); setTimeout(() => openSshForm(), 40); }, key: 'N S' }
      ]),
      { label: 'Open SSH Accounts', icon: 'tunnel', run: () => go('tunnels') },
      { label: 'Open ZiVPN UDP', icon: 'zivpn', run: () => go('zivpn') },
      { label: 'Open Engine (Services & Ports)', icon: 'engine', run: () => go('engine') },
      { label: 'Open VPS Info', icon: 'chart', run: () => go('telemetry') },
      { label: 'Open Settings', icon: 'sliders', run: () => go('forge') },
      { label: 'Open Banner Studio (SSH)', icon: 'banner', run: () => go('banner') },
      ...(isViewer ? [] : [{ label: 'Open Security (Geo Firewall)', icon: 'security', run: () => go('security') }]),
      { label: 'Open Admins (RBAC)', icon: 'shield', run: () => go('admins') },
      { label: 'Open Telegram Bot', icon: 'send', run: () => go('signals') },
      { label: 'Open List', icon: 'list', run: () => go('audit') },
      { label: 'Open Chat Support', icon: 'chat', run: () => go('chat') }
    ];
    let idx = 0, filtered = cmds;
    const draw = () => {
      const q = inp.value.trim().toLowerCase();
      filtered = cmds.filter(c => !q || c.label.toLowerCase().includes(q));
      idx = Math.min(idx, Math.max(0, filtered.length - 1));
      ul.innerHTML = filtered.map((c, i) => `<li class="${i === idx ? 'on' : ''}" data-pi="${i}">${ic(c.icon)}<span>${esc(c.label)}</span>${c.key ? `<kbd>${c.key}</kbd>` : ''}</li>`).join('');
      $$('li', ul).forEach(li => { li.onclick = () => { const c = filtered[+li.dataset.pi]; closePal(); c && c.run(); }; });
    };
    const closePal = () => { wrap.hidden = true; inp.value = ''; };
    wrap.hidden = false;
    draw();
    inp.focus();
    inp.oninput = () => { idx = 0; draw(); };
    inp.onkeydown = (e) => {
      if (e.key === 'Escape') closePal();
      else if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(filtered.length - 1, idx + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); draw(); }
      else if (e.key === 'Enter' && filtered[idx]) { e.preventDefault(); const c = filtered[idx]; closePal(); c.run(); }
    };
    wrap.onclick = (e) => { if (e.target === wrap) closePal(); };
  }

  /* ═════════════════════ AUTH & BOOTSTRAP ═════════════════════ */
  function showLogin() {
    clearInterval(STATE.timer);
    clearInterval(STATE.secTimer);
    clearInterval(STATE.badgeTimer);
    STATE.badgeTimer = null;
    $('#app').hidden = true;
    $('#login').hidden = false;
  }

  function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    syncHud();
    // Ignite realistic 60 FPS GPU Blue-Core Torch Blaze inside the Left Sidebar!
    attachRealisticSidebarFire($('#sidebarFire'), $('#sidebarSparks'));
    clearInterval(STATE.badgeTimer);
    refreshChatBadge();
    STATE.badgeTimer = setInterval(() => {
      if (STATE.bay !== 'chat') refreshChatBadge();
    }, 2500);
    go(resolveSavedBay());
  }

  async function boot() {
    // Hydrate animated sidebar icons & static action icons
    $$('[data-nav-i]').forEach(el => { el.innerHTML = NAV_ICONS[el.dataset.navI] || NAV_ICONS.core; });
    $$('[data-i]').forEach(el => { el.innerHTML = ic(el.dataset.i); });
    initEmbers();

    // Live HUD clock
    const tickClock = () => { const c = $('#hudClock'); if (c) c.textContent = new Date().toTimeString().slice(0, 8); };
    tickClock();
    setInterval(tickClock, 1000);

    // Sidebar navigation & mobile drawer
    $$('#sbNav .sb-item[data-go]').forEach(btn => {
      btn.onclick = () => go(btn.dataset.go);
    });
    $('#btnMobMenu').onclick = () => toggleMobileSidebar(true);
    $('#sbClose').onclick = () => toggleMobileSidebar(false);
    $('#sbBackdrop').onclick = () => toggleMobileSidebar(false);

    // Palette & Account menu
    $('#btnPalette').onclick = openPalette;
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
    });
    window.addEventListener('hashchange', () => {
      if (!STATE.me || $('#app').hidden) return;
      const hb = resolveSavedBay();
      if (hb && hb !== STATE.bay) go(hb);
    });
    $('#btnMe').onclick = () => {
      openSheet(`Signed in as ${STATE.me.username}`, 'SESSION PROFILE', `
        <div class="stack">
          <div class="tk-row"><span>Username</span><b>${esc(STATE.me.username)}</b><span></span></div>
          <div class="tk-row"><span>Role</span><b>${esc(STATE.me.role.toUpperCase())}</b><span></span></div>
          <div class="tk-row"><span>Scope</span><b>${esc(STATE.me.scope || 'all')}</b><span></span></div>
          <div class="foot">
            <button class="btn" id="meSettings">${ic('sliders')}<span>Settings</span></button>
            <button class="btn btn-danger" id="meLogout">${ic('logout')}<span>Sign Out</span></button>
          </div>
        </div>`);
      $('#meSettings').onclick = () => { closeSheet(); go('forge'); };
      $('#meLogout').onclick = async () => {
        try { await api('/auth/logout', { method: 'POST' }); } catch {}
        closeSheet();
        showLogin();
      };
    };

    let active2faNonce = '';
    let active2faPoll = null;
    let useMasterMode = false;

    const reset2faUi = () => {
      if (active2faPoll) { clearInterval(active2faPoll); active2faPoll = null; }
      active2faNonce = '';
      useMasterMode = false;
      $('#loginForm').hidden = false;
      $('#twofaForm').hidden = true;
      $('#twofaErr').textContent = '';
      $('#twofaOtp').value = '';
      $('#twofaMaster').value = '';
      $('#otpWrap').hidden = false;
      $('#masterWrap').hidden = true;
      $('#twofaToggleMode').textContent = 'Use Master Password';
    };

    const start2faStep = (r) => {
      active2faNonce = r.nonce;
      useMasterMode = !r.bot_ready && r.has_master;
      $('#loginForm').hidden = true;
      $('#twofaForm').hidden = false;
      $('#twofaErr').textContent = '';
      $('#otpWrap').hidden = useMasterMode;
      $('#masterWrap').hidden = !useMasterMode;
      $('#twofaToggleMode').textContent = useMasterMode ? 'Use Telegram OTP' : 'Use Master Password';
      $('#twofaHint').textContent = r.bot_ready
        ? 'Enter the 6-digit OTP sent to Telegram, or tap Approve in your Bot.'
        : 'Telegram Bot is offline/unconfigured — unlock with your Master Recovery Password.';
      $('#twofaPollNote').textContent = r.bot_ready ? 'Waiting for Telegram approval or OTP…' : 'Emergency Master Password mode';
      setTimeout(() => (useMasterMode ? $('#twofaMaster') : $('#twofaOtp')).focus(), 40);

      if (active2faPoll) clearInterval(active2faPoll);
      if (r.bot_ready) {
        active2faPoll = setInterval(async () => {
          if (!active2faNonce || $('#twofaForm').hidden) return;
          try {
            const st = await api(`/auth/2fa/status?nonce=${encodeURIComponent(active2faNonce)}`);
            if (st.status === 'approved') {
              reset2faUi();
              STATE.me = st.user; STATE.cfg = st.cfg;
              showApp();
            } else if (st.status === 'rejected') {
              reset2faUi();
              $('#loginErr').textContent = 'Login rejected via Telegram Bot';
            } else if (st.status === 'expired') {
              reset2faUi();
              $('#loginErr').textContent = '2FA request expired — sign in again';
            }
          } catch {}
        }, 1500);
      }
    };

    $('#twofaToggleMode').onclick = () => {
      useMasterMode = !useMasterMode;
      $('#twofaErr').textContent = '';
      $('#otpWrap').hidden = useMasterMode;
      $('#masterWrap').hidden = !useMasterMode;
      $('#twofaToggleMode').textContent = useMasterMode ? 'Use Telegram OTP' : 'Use Master Password';
      setTimeout(() => (useMasterMode ? $('#twofaMaster') : $('#twofaOtp')).focus(), 30);
    };
    $('#twofaBack').onclick = reset2faUi;

    $('#twofaForm').onsubmit = async (e) => {
      e.preventDefault();
      $('#twofaErr').textContent = '';
      const payload = { nonce: active2faNonce };
      if (useMasterMode) payload.master_password = $('#twofaMaster').value;
      else payload.otp = $('#twofaOtp').value.trim();
      try {
        const r = await api('/auth/2fa/verify', { method: 'POST', body: payload });
        reset2faUi();
        STATE.me = r.user; STATE.cfg = r.cfg;
        showApp();
      } catch (err) { $('#twofaErr').textContent = err.message; }
    };

    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault();
      $('#loginErr').textContent = '';
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        const r = await api('/auth/login', { method: 'POST', body: fd });
        if (r.requires_2fa) {
          start2faStep(r);
          return;
        }
        STATE.me = r.user; STATE.cfg = r.cfg;
        showApp();
      } catch (err) { $('#loginErr').textContent = err.message; }
    };

    try {
      const r = await api('/auth/me');
      STATE.me = r.user; STATE.cfg = r.cfg;
      showApp();
    } catch { showLogin(); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
