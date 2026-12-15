/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Auto-refresh: clicks Flow's own "Refresh this Page" button (not a browser reload)
// once the refresh interval has passed AND the user has been idle for a while.
//
// It holds off while the user is moving the mouse, scrolling, typing, has a text
// field focused, has text selected, is holding a mouse button, or has a menu or
// dialog open. A small pill next to Flow's refresh button shows what it is doing;
// clicking the pill pauses auto-refresh for this tab only.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;
  const T = flowkitT;

  const BUTTON_SELECTOR = '.refresh_button';
  const BUTTON_ICON_SELECTOR = '.icon_inbox_refresh';
  const OVERLAY_SELECTOR = [
    '.sg_menu', // Flow's dropdown menus (Sort, Group, Fields, ...)
    '.sg_dialog_mask', // Flow's modal dialogs (Add Version, ...)
    '.entity_editor', // Flow's inline cell editors
    '.x-menu',
    '.x-window',
    '.x-combo-list',
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[role="menu"]',
    '[role="listbox"]',
    '[aria-modal="true"]',
  ].join(',');
  const TICK_MS = 1000;
  const SELF_INDUCED_GRACE_MS = 3000; // ignore scrolls caused by our own refresh
  const PAUSE_KEY = 'flowkit.autoRefresh.pausedTab';

  let cfg = { ...FLOWKIT_DEFAULTS.autoRefresh };
  let notifyOn = false; // desktop notifications only help when background tabs refresh too
  let lastActivity = Date.now();
  let lastRefresh = Date.now(); // the page was just loaded
  let lastAutoRefresh = 0;
  let lastHref = location.href;
  let lastMouse = { x: NaN, y: NaN };
  let pointerHeld = false;
  let tabPaused = sessionStorage.getItem(PAUSE_KEY) === '1';
  let pill = null;
  let flashUntil = 0;

  // ---- Activity tracking --------------------------------------------------

  function markActive(e) {
    if (!e.isTrusted) return; // our own synthetic clicks don't count
    if (e.type === 'mousemove') {
      // Chrome fires mousemove without movement after layout changes; ignore those.
      if (e.clientX === lastMouse.x && e.clientY === lastMouse.y) return;
      lastMouse = { x: e.clientX, y: e.clientY };
    }
    if (e.type === 'scroll' && Date.now() - lastAutoRefresh < SELF_INDUCED_GRACE_MS) return;
    lastActivity = Date.now();
  }

  const opts = { capture: true, passive: true };
  for (const type of ['mousemove', 'mousedown', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'input', 'scroll']) {
    window.addEventListener(type, markActive, opts);
  }
  window.addEventListener('pointerdown', (e) => { if (e.isTrusted) pointerHeld = true; }, opts);
  for (const type of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(type, () => { pointerHeld = false; }, opts);
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window && e.data && e.data[FK.ACTIVITY_MESSAGE]) lastActivity = Date.now();
  });

  // If the user clicks Flow's refresh button themselves, restart the countdown.
  // Capture runs before Flow's own handler, so other features can snapshot the grid first.
  document.addEventListener('mousedown', (e) => {
    if (e.isTrusted && e.button === 0 && e.target instanceof Element && e.target.closest(BUTTON_SELECTOR)) {
      lastRefresh = Date.now();
      FK.emit('refresh:before', { auto: false });
    }
  }, true);

  // ---- Checks -------------------------------------------------------------

  function findButton() {
    const buttons = document.querySelectorAll(BUTTON_SELECTOR);
    for (const b of buttons) if (FK.isElementVisible(b)) return b;
    return null;
  }

  function openOverlay() {
    for (const el of document.querySelectorAll(OVERLAY_SELECTOR)) {
      if (FK.isElementVisible(el)) return el;
    }
    return null;
  }

  function hasTextSelection() {
    const sel = window.getSelection();
    return !!sel && !sel.isCollapsed && sel.toString().trim().length > 0;
  }

  // Returns why we can't refresh right now, or null if it's safe to.
  function blockReason(btn, now) {
    const reason = (name, ...subs) => ({ short: T(`block${name}Short`), long: T(`block${name}`, ...subs) });
    if (!btn) return reason('NoButton');
    if (/disabled/.test(btn.className)) return reason('Busy');
    if (document.hidden && !cfg.refreshHidden && !notifyOn) return reason('Hidden');
    const idleLeft = cfg.idleSec * 1000 - (now - lastActivity);
    if (idleLeft > 0) return reason('Active', Math.ceil(idleLeft / 1000));
    if (pointerHeld) return reason('Dragging');
    const focused = FK.deepActiveElement();
    if (FK.isEditable(focused) && FK.isElementVisible(focused)) return reason('Editing');
    if (hasTextSelection()) return reason('Selection');
    if (openOverlay()) return reason('Menu');
    return null;
  }

  // ---- Clicking Flow's button --------------------------------------------

  function clickLikeUser(btn) {
    const target = btn.querySelector(BUTTON_ICON_SELECTOR) || btn;
    const r = target.getBoundingClientRect();
    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2,
      button: 0,
    };
    const pointer = { ...base, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    target.dispatchEvent(new MouseEvent('mousedown', { ...base, buttons: 1 }));
    target.dispatchEvent(new PointerEvent('pointerup', { ...pointer, buttons: 0 }));
    target.dispatchEvent(new MouseEvent('mouseup', { ...base, buttons: 0 }));
    target.dispatchEvent(new MouseEvent('click', { ...base, buttons: 0 }));
  }

  function refresh(btn, auto = true) {
    const now = Date.now();
    lastRefresh = now;
    lastAutoRefresh = now;
    flashUntil = now + 2000;
    FK.log(auto ? 'auto-refresh' : 'refresh', new Date(now).toLocaleTimeString());
    FK.emit('refresh:before', { auto });
    clickLikeUser(btn);
  }

  // Used by the command palette and keyboard shortcuts.
  FK.refreshNow = () => {
    const btn = findButton();
    if (!btn) {
      FK.toast(T('noRefreshButton'), 'warn');
      return false;
    }
    refresh(btn, false);
    return true;
  };

  // ---- Status pill --------------------------------------------------------

  function ensurePill(btn) {
    if (!cfg.enabled || !cfg.showPill || !btn) {
      if (pill) pill.remove();
      return null;
    }
    if (!pill) {
      pill = document.createElement('div');
      pill.className = 'flowkit-ar-pill';
      pill.setAttribute(FK.OWN_ATTR, 'pill');
      pill.setAttribute('role', 'button');
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        setTabPaused(!tabPaused);
        tick();
      });
    }
    // Sit just left of the wrapper around Flow's refresh button.
    const anchor = btn.parentElement || btn;
    if (pill.nextElementSibling !== anchor) anchor.before(pill);
    return pill;
  }

  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(s / 60);
    return m ? `${m}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
  }

  function render(state, text, title) {
    if (!pill || !pill.isConnected) return;
    if (pill.dataset.state !== state) pill.dataset.state = state;
    if (pill.textContent !== text) pill.textContent = text;
    const fullTitle = T(tabPaused ? 'pillTitleResume' : 'pillTitlePause', title);
    if (pill.title !== fullTitle) pill.title = fullTitle;
  }

  function setTabPaused(paused) {
    tabPaused = paused;
    if (paused) sessionStorage.setItem(PAUSE_KEY, '1');
    else {
      sessionStorage.removeItem(PAUSE_KEY);
      lastRefresh = Date.now();
    }
  }

  // ---- Main loop ----------------------------------------------------------

  function tick() {
    const now = Date.now();
    if (location.href !== lastHref) {
      // Flow navigated to another page inside the app, which loads fresh data.
      lastHref = location.href;
      lastRefresh = now;
    }

    const btn = findButton();
    ensurePill(btn);
    if (!cfg.enabled) return;

    if (tabPaused) {
      render('paused', T('pillPaused'), T('statePaused'));
      return;
    }
    if (now < flashUntil) {
      render('done', T('pillRefreshed'), T('stateJustRefreshed'));
      return;
    }

    const remaining = lastRefresh + cfg.intervalSec * 1000 - now;
    if (remaining > 0) {
      render('counting', `↻ ${fmt(remaining)}`, T('stateNext', fmt(remaining)));
      return;
    }

    const reason = blockReason(btn, now);
    if (reason) {
      render('waiting', T('pillWaiting', reason.short), T('stateDue', reason.long));
      return;
    }
    refresh(btn);
    render('done', T('pillRefreshed'), T('stateJustRefreshed'));
  }

  function applySettings(settings) {
    notifyOn = !!settings.notify.enabled;
    const next = { ...settings.autoRefresh };
    const limits = FLOWKIT_LIMITS.autoRefresh;
    next.intervalSec = Math.max(limits.minIntervalSec, Number(next.intervalSec) || FLOWKIT_DEFAULTS.autoRefresh.intervalSec);
    next.idleSec = Math.max(limits.minIdleSec, Number(next.idleSec) || FLOWKIT_DEFAULTS.autoRefresh.idleSec);
    // Turning the feature on starts a fresh countdown instead of firing at once.
    if (next.enabled && !cfg.enabled) lastRefresh = Date.now();
    cfg = next;
    tick();
  }

  FK.commands.register({
    id: 'refresh',
    get title() {
      return T('helpRefresh');
    },
    hint: 'R',
    keywords: 'reload update',
    run: () => FK.refreshNow(),
  });
  FK.commands.register({
    id: 'autorefresh.toggleTab',
    get title() {
      return T(tabPaused ? 'cmdResumeTab' : 'cmdPauseTab');
    },
    keywords: 'auto refresh pause resume stop',
    when: () => cfg.enabled,
    run: () => {
      setTabPaused(!tabPaused);
      FK.toast(T(tabPaused ? 'toastPaused' : 'toastResumed'));
      tick();
    },
  });

  FK.onSettings(applySettings);
  const timer = setInterval(tick, TICK_MS);
  FK.on('dead', () => {
    clearInterval(timer);
    if (pill) pill.remove();
  });
})();
