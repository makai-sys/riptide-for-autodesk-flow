/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Shared helpers for every Riptide feature. Loaded before the feature scripts.
(() => {
  'use strict';

  const FlowKit = (window.FlowKit = window.FlowKit || {});
  FlowKit.isTop = window === window.top;
  FlowKit.isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  FlowKit.debug = false;
  FlowKit.log = (...args) => {
    if (FlowKit.debug) console.debug('[FlowKit]', ...args);
  };

  // Every element we add to Flow's page carries this attribute, so our own DOM
  // changes can be told apart from Flow's.
  FlowKit.OWN_ATTR = 'data-flowkit';
  FlowKit.isOwnNode = (node) => {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    return !!(el && el.closest && el.closest(`[${FlowKit.OWN_ATTR}]`));
  };

  // ---- Event bus ----------------------------------------------------------

  const listeners = new Map();
  FlowKit.on = (name, fn) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
  };
  FlowKit.emit = (name, detail) => {
    for (const fn of listeners.get(name) || []) {
      try {
        fn(detail);
      } catch (err) {
        console.error('[FlowKit]', name, err);
      }
    }
  };

  // ---- Settings -----------------------------------------------------------
  // FlowKit.onSettings(cb) calls cb with the full settings once they load and again on every change.

  FlowKit.settings = flowkitMergeSettings({});
  // The language comes first: default settings (like snippets) are in the user's language.
  const localeReady = flowkitLoadLocale();
  FlowKit.loadSettings = async () => {
    await localeReady;
    return flowkitMergeSettings(await chrome.storage.sync.get(null));
  };

  let settingsLoaded = false;
  const settingsCallbacks = new Set();
  FlowKit.onSettings = (cb) => {
    settingsCallbacks.add(cb);
    if (settingsLoaded) cb(FlowKit.settings);
  };
  const publishSettings = (s) => {
    FlowKit.settings = s;
    settingsLoaded = true;
    for (const cb of settingsCallbacks) {
      try {
        cb(s);
      } catch (err) {
        console.error('[FlowKit] settings', err);
      }
    }
  };
  FlowKit.loadSettings().then(publishSettings);
  chrome.storage.onChanged.addListener(async (_changes, area) => {
    if (area === 'sync') publishSettings(await FlowKit.loadSettings());
  });
  // A new language: re-publish settings (default snippets change) and let features redraw.
  flowkitOnLocaleChange(async () => {
    if (uiRoot) uiRoot.host.dir = flowkitDir();
    publishSettings(await FlowKit.loadSettings());
    FlowKit.emit('locale');
  });

  // ---- DOM helpers --------------------------------------------------------

  // True when the element is rendered, not transparent, and at least partly on screen.
  FlowKit.isElementVisible = (el) => {
    if (!el || !el.isConnected) return false;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    return r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
  };

  // The element that really has focus, looking inside shadow roots and same-origin iframes.
  FlowKit.deepActiveElement = () => {
    let el = document.activeElement;
    for (;;) {
      if (el && el.shadowRoot && el.shadowRoot.activeElement) {
        el = el.shadowRoot.activeElement;
      } else if (el && el.tagName === 'IFRAME') {
        try {
          const inner = el.contentDocument && el.contentDocument.activeElement;
          if (!inner) return el;
          el = inner;
        } catch {
          return el; // cross-origin frame
        }
      } else {
        return el;
      }
    }
  };

  const NON_TEXT_INPUTS = new Set([
    'button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden',
  ]);

  FlowKit.isEditable = (el) => {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return tag === 'INPUT' && !NON_TEXT_INPUTS.has((el.type || 'text').toLowerCase());
  };

  // True when a key press should be left alone because the user is typing somewhere.
  FlowKit.isTypingTarget = (e) => {
    const path = e.composedPath ? e.composedPath() : [e.target];
    if (path.some((n) => n instanceof Element && FlowKit.isEditable(n))) return true;
    return FlowKit.isEditable(FlowKit.deepActiveElement());
  };

  // Parses a shortcut like 'mod+shift+k' and tests a keyboard event against it.
  FlowKit.matchesShortcut = (e, spec) => {
    const parts = spec.toLowerCase().split('+');
    const key = parts.pop();
    const want = new Set(parts);
    const mod = FlowKit.isMac ? e.metaKey : e.ctrlKey;
    if (want.has('mod') !== mod) return false;
    if (want.has('shift') !== e.shiftKey) return false;
    if (want.has('alt') !== e.altKey) return false;
    if (!want.has('mod') && (e.metaKey || e.ctrlKey)) return false;
    return (e.key || '').toLowerCase() === key || e.code === `Key${key.toUpperCase()}`;
  };

  FlowKit.shortcutLabel = (spec) =>
    spec
      .split('+')
      .map((p) => {
        if (p === 'mod') return FlowKit.isMac ? '⌘' : 'Ctrl';
        if (p === 'shift') return FlowKit.isMac ? '⇧' : 'Shift';
        if (p === 'alt') return FlowKit.isMac ? '⌥' : 'Alt';
        return p.toUpperCase();
      })
      .join(FlowKit.isMac ? '' : '+');

  // ---- Page changes -------------------------------------------------------
  // One shared observer. FlowKit.onDomSettled(cb) runs cb after Flow's DOM has been
  // quiet briefly. Our own DOM changes are ignored, so features can mark up the
  // grid inside the callback without looping.

  const settledCallbacks = new Set();
  let settleTimer = null;
  let lastDomChange = 0;
  FlowKit.onDomSettled = (cb) => settledCallbacks.add(cb);
  FlowKit.lastDomChange = () => lastDomChange;

  const runSettled = () => {
    settleTimer = null;
    for (const cb of settledCallbacks) {
      try {
        cb();
      } catch (err) {
        console.error('[FlowKit] settled', err);
      }
    }
  };
  FlowKit.requestSettle = (delay = 250) => {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(runSettled, delay);
  };

  let observer = null;
  if (FlowKit.isTop) {
    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (FlowKit.isOwnNode(m.target)) continue;
        const nodes = [...m.addedNodes, ...m.removedNodes];
        if (nodes.length && nodes.every((n) => n.nodeType === 1 && n.hasAttribute(FlowKit.OWN_ATTR))) continue;
        lastDomChange = Date.now();
        FlowKit.requestSettle();
        return;
      }
    });
    const start = () => observer.observe(document.body, { childList: true, subtree: true });
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
  }

  // ---- Extension reloaded or updated --------------------------------------
  // Chrome cuts this copy of the scripts off from the extension when the extension is
  // reloaded or updated; every extension API call then throws. Notice that, remove what
  // we added to the page, and stop. The tab's next page load runs the new version.

  FlowKit.dead = false;
  FlowKit.alive = () => {
    try {
      return !!(chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  };
  const deathWatch = setInterval(() => {
    if (FlowKit.alive()) return;
    clearInterval(deathWatch);
    FlowKit.dead = true;
    if (observer) observer.disconnect();
    clearTimeout(settleTimer);
    if (uiRoot) uiRoot.host.remove();
    FlowKit.emit('dead');
  }, 2000);

  // ---- Commands (shown in the command palette) ---------------------------

  const commands = new Map();
  FlowKit.commands = {
    register(cmd) {
      commands.set(cmd.id, cmd);
    },
    list() {
      return [...commands.values()].filter((c) => !c.when || c.when());
    },
    run(id, ...args) {
      const cmd = commands.get(id);
      if (cmd) return cmd.run(...args);
    },
  };

  // ---- Flow page data -----------------------------------------------------
  // Flow embeds a JSON blob in every full page load. We read only the fields we need
  // (never the access token it also carries).

  let bootstrapCache;
  FlowKit.bootstrap = () => {
    if (bootstrapCache !== undefined) return bootstrapCache;
    bootstrapCache = null;
    const el = document.querySelector('[id^="sg_page_"][id$="_bootstrap_data"][data-bootstrap]');
    if (!el) return null;
    try {
      const raw = JSON.parse(el.getAttribute('data-bootstrap'));
      const entity = raw.context && raw.context.entity;
      const projects = [];
      const pp = raw.permitted_projects;
      if (pp && Array.isArray(pp.columns) && Array.isArray(pp.rows)) {
        const idIdx = pp.columns.indexOf('id');
        const nameIdx = pp.columns.indexOf('name');
        const archIdx = pp.columns.indexOf('archived');
        const tmplIdx = pp.columns.indexOf('is_template');
        for (const row of pp.rows) {
          if (archIdx >= 0 && row[archIdx]) continue;
          if (tmplIdx >= 0 && row[tmplIdx]) continue;
          projects.push({ id: row[idIdx], name: row[nameIdx] });
        }
      }
      const cfg = raw.config || {};
      bootstrapCache = {
        contextEntity: entity ? { type: entity.type, id: entity.id, name: entity.name } : null,
        projects,
        page: { id: cfg.id, name: cfg.display_name || cfg.name, entityType: cfg.entity_type, projectId: cfg.project_id },
      };
    } catch (err) {
      FlowKit.log('bootstrap parse failed', err);
    }
    return bootstrapCache;
  };

  // The signed-in user's display name. On a plain /page/ URL, Flow's page context
  // is the signed-in user, so we remember it from there.
  let detectedUser = null;
  FlowKit.currentUserName = () => (FlowKit.settings.general.myName || '').trim() || (detectedUser && detectedUser.name) || '';
  if (FlowKit.isTop) {
    const userKey = `flowkit.user.${location.host}`;
    chrome.storage.local.get(userKey).then((r) => {
      if (!detectedUser && r[userKey]) detectedUser = r[userKey];
    });
    const b = FlowKit.bootstrap();
    if (b && b.contextEntity && b.contextEntity.type === 'HumanUser' && /^\/page\//.test(location.pathname)) {
      detectedUser = { id: b.contextEntity.id, name: b.contextEntity.name };
      chrome.storage.local.set({ [userKey]: detectedUser });
    }
  }

  // ---- Shadow-DOM UI host -------------------------------------------------
  // Overlays (palette, toasts, previews) live in one shadow root so Flow's CSS
  // can't restyle them and ours can't leak into Flow.

  let uiRoot = null;
  FlowKit.ui = () => {
    if (uiRoot && uiRoot.host.isConnected) return uiRoot;
    const host = document.createElement('div');
    host.setAttribute(FlowKit.OWN_ATTR, 'ui');
    host.style.cssText = 'position:fixed;inset:0;width:0;height:0;z-index:2147483600;';
    host.dir = flowkitDir();
    document.documentElement.appendChild(host);
    uiRoot = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = FlowKit.UI_CSS;
    uiRoot.appendChild(style);
    return uiRoot;
  };

  FlowKit.UI_CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .fk { font: 13px/1.4 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #e6edf3; }
    .toast-wrap { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
      display: flex; flex-direction: column; gap: 6px; align-items: center; pointer-events: none; }
    .toast { background: #1f2329; color: #e6edf3; border: 1px solid #3a414a; border-radius: 8px;
      padding: 8px 14px; box-shadow: 0 6px 24px rgba(0,0,0,.35); opacity: 0; transform: translateY(6px);
      transition: opacity .15s, transform .15s; max-width: 70vw; white-space: pre-line; }
    .toast.show { opacity: 1; transform: none; }
    .toast.ok { border-color: #2f7d4f; }
    .toast.warn { border-color: #9a7a2a; }
    kbd { font: 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; padding: 2px 5px; border-radius: 4px;
      border: 1px solid #4a525c; background: #2a3038; color: #e6edf3; }
  `;

  FlowKit.toast = (message, kind = '') => {
    const root = FlowKit.ui();
    let wrap = root.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'fk toast-wrap';
      root.appendChild(wrap);
    }
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = message;
    wrap.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 200);
    }, 2200);
  };

  FlowKit.copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for when the async clipboard API is refused.
      const ta = document.createElement('textarea');
      ta.setAttribute(FlowKit.OWN_ATTR, 'copy');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
      ta.value = text;
      document.body.appendChild(ta);
      const prev = document.activeElement;
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (prev && prev.focus) prev.focus();
      return ok;
    }
  };

  // ---- Activity relay from same-origin child frames -----------------------
  // Features run in the top frame only. Child frames forward "the user did something"
  // so activity inside an embedded frame still counts.

  const ACTIVITY_MESSAGE = '__flowkit_activity__';
  FlowKit.ACTIVITY_MESSAGE = ACTIVITY_MESSAGE;

  if (!FlowKit.isTop) {
    let lastSent = 0;
    const relay = (e) => {
      if (!e.isTrusted) return;
      const now = Date.now();
      if (now - lastSent < 500) return;
      lastSent = now;
      try {
        window.top.postMessage({ [ACTIVITY_MESSAGE]: true }, '*');
      } catch {
        /* ignore */
      }
    };
    for (const type of ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart', 'input', 'scroll']) {
      window.addEventListener(type, relay, { capture: true, passive: true });
    }
  }
})();
