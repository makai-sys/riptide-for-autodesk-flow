/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Change highlights: after any refresh (auto or manual), compares the grid with how
// it looked just before, highlights changed cells and new rows, counts unseen changes
// in the tab title, and optionally sends a desktop notification.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;
  const grid = FK.grid;
  const T = flowkitT;
  const P = flowkitPlural;

  const WATCH_MS = 20000; // how long after a refresh we keep comparing while Flow re-renders
  const TITLE_RE = /^\(\d+\)\s/;

  let cfg = FLOWKIT_DEFAULTS.changes;
  let notifyCfg = FLOWKIT_DEFAULTS.notify;
  let before = null; // snapshot taken just before the refresh
  let watchUntil = 0;
  let reported = new Set(); // change ids already counted or notified for this refresh
  // key -> { isNew, fields: Map(field -> { from, to }) }
  const changed = new Map();
  let unseen = 0;
  let lastHref = location.href;

  FK.on('refresh:before', () => {
    if (!cfg.enabled && !notifyCfg.enabled) return;
    before = grid.snapshot();
    watchUntil = Date.now() + WATCH_MS;
    reported = new Set();
  });

  FK.onDomSettled(() => {
    if (location.href !== lastHref) {
      // Flow navigated to another page: old highlights no longer apply.
      lastHref = location.href;
      changed.clear();
      before = null;
      setUnseen(0);
    }
    if (before && Date.now() < watchUntil) compare();
    applyMarks();
  });

  function compare() {
    const after = grid.snapshot();
    if (!after.size) return; // grid is mid-render
    const fresh = []; // changes not reported yet: { key, row, field?, from?, to? }

    for (const [key, row] of after) {
      const old = before.get(key);
      if (!old) {
        // Only count as new if the grid already had rows before (not a first load).
        if (!before.size) continue;
        if (!changed.has(key)) changed.set(key, { isNew: true, fields: new Map() });
        if (!reported.has(key)) {
          reported.add(key);
          fresh.push({ key, row, isNew: true });
        }
        continue;
      }
      for (const [field, fp] of row.fields) {
        if (!old.fields.has(field) || old.fields.get(field) === fp) continue;
        let entry = changed.get(key);
        if (!entry) changed.set(key, (entry = { isNew: false, fields: new Map() }));
        const from = old.display.get(field);
        const to = row.display.get(field);
        entry.fields.set(field, { from, to });
        const id = `${key}|${field}|${fp}`;
        if (!reported.has(id)) {
          reported.add(id);
          fresh.push({ key, row, field, from, to });
        }
      }
    }
    if (!fresh.length) return;

    const rowsTouched = new Set(fresh.map((c) => c.key)).size;
    if (cfg.enabled) {
      const away = document.hidden || !document.hasFocus();
      if (away) setUnseen(unseen + rowsTouched);
      else FK.toast(P('rowsChanged', rowsTouched), 'ok');
    }
    maybeNotify(fresh);
  }

  // ---- Marking the grid ---------------------------------------------------

  function applyMarks() {
    const live = cfg.enabled;
    for (const row of grid.rows()) {
      const { key } = grid.rowInfo(row);
      const entry = live ? changed.get(key) : null;
      row.classList.toggle('flowkit-row-new', !!(entry && entry.isNew));
      row.classList.toggle('flowkit-row-changed', !!(entry && !entry.isNew && entry.fields.size));
      for (const td of grid.cells(row)) {
        const field = td.getAttribute('field');
        const change = entry && entry.fields.get(field);
        td.classList.toggle('flowkit-cell-changed', !!change);
        if (change) td.setAttribute('data-flowkit-was', change.from || T('empty'));
        else td.removeAttribute('data-flowkit-was');
      }
    }
  }

  function markSeen(row) {
    hideTip();
    const { key } = grid.rowInfo(row);
    if (!changed.delete(key)) return;
    applyMarks();
  }

  FK.clearChanges = () => {
    changed.clear();
    setUnseen(0);
    applyMarks();
  };

  // ---- "Was: ..." tooltip on changed cells ---------------------------------
  // Drawn in our own overlay because Flow's grid clips anything that overflows a cell.

  let tip = null;
  function hideTip() {
    if (tip) {
      tip.remove();
      tip = null;
    }
  }
  function showTip(td) {
    hideTip();
    const r = td.getBoundingClientRect();
    tip = document.createElement('div');
    tip.className = 'fk';
    tip.innerHTML = `<style>
        .was { position: fixed; transform: translateY(-100%); max-width: 360px; padding: 4px 9px; border-radius: 6px;
          font-size: 12px; background: #1f2329; color: #e6edf3; border: 1px solid #3a414a;
          box-shadow: 0 6px 18px rgba(0,0,0,.3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
        .was b { font-weight: 600; color: #e3b341; }
      </style><div class="was"><b></b> <span></span></div>`;
    tip.querySelector('b').textContent = T('was');
    tip.querySelector('span').textContent = td.getAttribute('data-flowkit-was') || T('empty');
    const box = tip.querySelector('.was');
    box.style.left = `${Math.max(4, r.left)}px`;
    box.style.top = `${Math.max(30, r.top - 4)}px`;
    FK.ui().appendChild(tip);
  }
  document.addEventListener('mouseover', (e) => {
    if (!e.isTrusted) return;
    const td = e.target instanceof Element && e.target.closest('td.flowkit-cell-changed');
    if (td) showTip(td);
    else hideTip();
  }, true);
  for (const type of ['mousedown', 'wheel', 'keydown']) {
    window.addEventListener(type, hideTip, { capture: true, passive: true });
  }
  window.addEventListener('scroll', hideTip, { capture: true, passive: true });

  // Hovering a highlighted row marks it as seen.
  document.addEventListener('mouseover', (e) => {
    if (!cfg.clearOnHover || !e.isTrusted || !changed.size) return;
    const row = e.target instanceof Element && e.target.closest('.flowkit-row-new, .flowkit-row-changed');
    if (row) {
      clearTimeout(row._flowkitSeen);
      row._flowkitSeen = setTimeout(() => {
        if (row.matches(':hover')) markSeen(row);
      }, 600);
    }
  }, true);

  // ---- Tab title badge ----------------------------------------------------

  function setUnseen(n) {
    unseen = n;
    syncTitle();
  }

  function syncTitle() {
    const base = document.title.replace(TITLE_RE, '');
    const want = cfg.enabled && cfg.titleBadge && unseen > 0 ? `(${unseen}) ${base}` : base;
    if (document.title !== want) document.title = want;
  }

  // Once the user is back on the tab and does something, the badge has been seen.
  const clearBadge = (e) => {
    if (e.isTrusted && unseen && !document.hidden) setUnseen(0);
  };
  for (const type of ['mousemove', 'keydown', 'mousedown', 'wheel']) {
    window.addEventListener(type, clearBadge, { capture: true, passive: true });
  }
  // Flow rewrites the title when it navigates; re-apply the badge.
  setInterval(syncTitle, 2000);

  // ---- Desktop notifications ----------------------------------------------

  function maybeNotify(fresh) {
    if (!notifyCfg.enabled) return;
    if (notifyCfg.onlyWhenAway && !document.hidden && document.hasFocus()) return;

    const lines = [];
    let count = 0;
    const newRows = fresh.filter((c) => c.isNew);
    if (notifyCfg.onNewRows && newRows.length) {
      count += newRows.length;
      const names = newRows.slice(0, 3).map((c) => c.row.name).join(', ');
      const more = newRows.length > 3 ? ` ${P('notifyMore', newRows.length - 3)}` : '';
      lines.push(T('notifyNew', `${names}${more}`));
    }
    for (const c of fresh) {
      if (c.isNew) continue;
      const isStatus = /status/i.test(c.field) || grid.columnName(c.field).toLowerCase() === 'status';
      if (isStatus ? !notifyCfg.onStatus : !notifyCfg.onAnyChange) continue;
      count += 1;
      if (lines.length < 4) {
        const from = isStatus ? grid.statusParts(c.from).label : c.from;
        const to = isStatus ? grid.statusParts(c.to).label : c.to;
        lines.push(`${c.row.name}: ${grid.columnName(c.field)} ${trim(from) || '—'} → ${trim(to) || '—'}`);
      }
    }
    if (!count) return;

    const page = (document.title.replace(TITLE_RE, '').split(':')[0] || 'Flow').trim();
    chrome.runtime.sendMessage({
      type: 'flowkit:notify',
      title: P('notifyTitle', count, page),
      message: lines.join('\n'),
    }).catch(() => {});
  }

  const trim = (s) => {
    s = s || '';
    return s.length > 40 ? `${s.slice(0, 39)}…` : s;
  };

  // ---- Settings & commands ------------------------------------------------

  FK.onSettings((s) => {
    cfg = s.changes;
    notifyCfg = s.notify;
    syncTitle();
    applyMarks();
  });

  FK.commands.register({
    id: 'notify.test',
    get title() {
      return T('testNotify');
    },
    keywords: 'desktop notification alert check',
    run: () => {
      chrome.runtime.sendMessage({ type: 'flowkit:notify', title: T('testNotifyTitle'), message: T('testNotifyBody') }).catch(() => {});
      FK.toast(T('testNotifySent'));
    },
  });

  FK.commands.register({
    id: 'changes.clear',
    get title() {
      return T('cmdClearChanges');
    },
    keywords: 'seen mark read updates',
    when: () => changed.size > 0 || unseen > 0,
    run: () => FK.clearChanges(),
  });
})();
