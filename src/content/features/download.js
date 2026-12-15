/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// A download button in Flow's media player, next to its gear menu. One click saves
// the version's source file (the same file as the gear menu's "View source file"
// item) to the Downloads folder, instead of opening it in a new tab.
//
// The file's address comes from Flow's own player, through src/content/page/flow-media.js,
// which also applies Flow's own download permission: users Flow doesn't let download
// media never see the button. The background script saves the file.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;

  const T = flowkitT;
  const BTN = 'flowkit-dl';
  const CONTROLS = '.sgc_review_app_player_controller_right .settings';
  // A down arrow onto a line, drawn in the text colour like Flow's own player icons.
  function icon() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    const attrs = {
      viewBox: '0 0 24 24', width: '18', height: '18', 'aria-hidden': 'true', fill: 'none',
      stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    };
    for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
    for (const d of ['M12 4v11', 'm7 10 5 5 5-5', 'M5 20h14']) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  }

  let cfg = FLOWKIT_DEFAULTS.download;
  let nextId = 0;

  // ---- Asking the page for the source file --------------------------------

  let answer = null;
  document.addEventListener('flowkit:media-answer', (e) => {
    try {
      answer = JSON.parse(e.detail);
    } catch {
      answer = null;
    }
  });

  // { allowed, url } for the player containing el. The page script answers inside
  // dispatchEvent, so this is synchronous. No answer (the page script isn't there):
  // treated as not allowed.
  function query(el) {
    const id = el.getAttribute('data-flowkit-media');
    answer = null;
    document.dispatchEvent(new CustomEvent('flowkit:media-query', { detail: JSON.stringify({ id }) }));
    const a = answer && answer.id === id ? answer : null;
    answer = null;
    if (!a || !a.allowed) return { allowed: false, url: '' };
    return { allowed: true, url: safeUrl(a.url) };
  }

  // Only web addresses: anything else in the answer is ignored.
  function safeUrl(url) {
    try {
      const u = new URL(String(url || ''), location.origin);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
    } catch {
      return '';
    }
  }

  // The name Flow gives the file: the signed link's filename, else the last part of the path.
  function fileName(url) {
    let name = '';
    try {
      const u = new URL(url);
      const disp = u.searchParams.get('response-content-disposition') || '';
      const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(disp);
      const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(disp);
      if (star) name = decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
      else if (plain) name = plain[1].trim();
      if (!name) name = decodeURIComponent(u.pathname.split('/').pop() || '');
    } catch {
      // keep it empty
    }
    // No folders, and nothing Windows or macOS refuse in a file name.
    name = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/^[.\s]+|[.\s]+$/g, '');
    return name.slice(0, 180);
  }

  // Signed S3 links stop working after a while. Flow refreshes them when the version
  // is reopened.
  function expired(url) {
    try {
      const p = new URL(url).searchParams;
      const date = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(p.get('X-Amz-Date') || '');
      const secs = Number(p.get('X-Amz-Expires'));
      if (!date || !secs) return false;
      const start = Date.UTC(date[1], date[2] - 1, date[3], date[4], date[5], date[6]);
      return Date.now() > start + secs * 1000 - 5000;
    } catch {
      return false;
    }
  }

  // ---- Saving ---------------------------------------------------------------

  async function download(el) {
    const { allowed, url } = query(el);
    if (!allowed) return;
    if (!url) {
      FK.toast(T('downloadNoSource'), 'warn');
      return;
    }
    if (expired(url)) {
      FK.toast(T('downloadExpired'), 'warn');
      return;
    }
    const filename = fileName(url);
    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'flowkit:download', url, filename });
    } catch {
      res = null;
    }
    if (res && res.ok) FK.toast(T('downloadStarted', filename || T('downloadSourceFile')), 'ok');
    else if (res && res.needsPermission) FK.toast(T('downloadNeedsPermission'), 'warn');
    else FK.toast(T('downloadFailed'), 'warn');
  }

  // ---- The button -----------------------------------------------------------

  function setState(btn) {
    const { allowed, url } = query(btn);
    if (!allowed) {
      btn.remove();
      return false;
    }
    const tip = url ? T('downloadSourceFile') : T('downloadNoSource');
    btn.classList.toggle('flowkit-dl-none', !url);
    btn.setAttribute('sg_tip', tip);
    btn.setAttribute('aria-label', tip);
    return true;
  }

  function addButtons() {
    for (const controls of document.querySelectorAll(CONTROLS)) {
      let btn = controls.querySelector(`.${BTN}`);
      if (!btn) {
        btn = document.createElement('div');
        btn.className = `playerIcon ${BTN}`;
        btn.setAttribute(FK.OWN_ATTR, 'download');
        btn.setAttribute('data-flowkit-media', `m${++nextId}`);
        btn.setAttribute('top_tip', 'true');
        btn.setAttribute('role', 'button');
        btn.tabIndex = 0;
        btn.appendChild(icon());
        // Keep the click away from Flow's own player controls.
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          download(btn);
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          download(btn);
        });
        // The version in the player can change without the controls being redrawn.
        btn.addEventListener('mouseenter', () => setState(btn));
        const gear = controls.querySelector('.player_settings');
        controls.insertBefore(btn, gear || null);
      }
      setState(btn);
    }
  }

  function removeButtons() {
    for (const btn of document.querySelectorAll(`.${BTN}`)) btn.remove();
  }

  // The player that's on screen, if it has a button.
  function visibleButton() {
    return [...document.querySelectorAll(`.${BTN}`)].find((b) => b.getClientRects().length > 0) || null;
  }

  FK.commands.register({
    id: 'download.source',
    get title() {
      return T('downloadSourceFile');
    },
    keywords: 'download save movie mov mp4 source file version media player',
    when: () => cfg.enabled && !!visibleButton(),
    run: () => {
      const btn = visibleButton();
      if (btn) download(btn);
    },
  });

  FK.onDomSettled(() => {
    if (cfg.enabled) addButtons();
  });

  FK.on('locale', () => {
    for (const btn of document.querySelectorAll(`.${BTN}`)) setState(btn);
  });

  FK.on('dead', removeButtons);

  FK.onSettings((s) => {
    cfg = s.download;
    if (cfg.enabled) addButtons();
    else removeButtons();
  });
})();
