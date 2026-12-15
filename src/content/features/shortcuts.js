/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Single-key shortcuts on grid pages. They're ignored while you're typing in a field.
//   j / k     move the row cursor down / up
//   x         select or deselect the cursor row
//   o, Enter  open the cursor row (Shift opens it in a new tab)
//   y         copy the cursor row's link
//   Shift+C   copy selected rows for spreadsheets
//   r         refresh page data
//   /         focus the page's search box
//   ?         show this list
//   Esc       clear the row cursor
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;
  const grid = FK.grid;
  const T = flowkitT;

  let cfg = FLOWKIT_DEFAULTS.shortcuts;
  let cursorKey = null; // "Type:id" of the cursor row
  let helpEl = null;

  // [keys, message key]
  const HELP = [
    ['J / K', 'helpMoveCursor'],
    ['X', 'helpSelect'],
    ['O / ↵', 'helpOpen'],
    ['Y', 'helpCopyLink'],
    ['⇧ C', 'helpCopyRows'],
    ['R', 'helpRefresh'],
    ['/', 'helpSearch'],
    ['?', 'helpShowList'],
    ['Esc', 'helpClearCursor'],
  ];
  const HELP_CSS = `
    .bd { position: fixed; inset: 0; background: rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; }
    .card { background: #1b1f24; border: 1px solid #3a414a; border-radius: 12px; padding: 18px 22px; box-shadow: 0 24px 64px rgba(0,0,0,.5); }
    h2 { margin: 0 0 10px; font-size: 14px; }
    table { border-collapse: collapse; }
    td { padding: 4px 10px 4px 0; vertical-align: top; }
    td:first-child { white-space: nowrap; }
    p { margin: 10px 0 0; color: #7d8590; font-size: 12px; }
  `;

  function cursorRow() {
    if (!cursorKey) return null;
    return grid.rows().find((r) => grid.rowInfo(r).key === cursorKey) || null;
  }

  function setCursor(row) {
    for (const r of document.querySelectorAll('.flowkit-row-cursor')) r.classList.remove('flowkit-row-cursor');
    cursorKey = row ? grid.rowInfo(row).key : null;
    if (row) {
      row.classList.add('flowkit-row-cursor');
      row.scrollIntoView({ block: 'nearest' });
    }
  }

  function move(delta) {
    const rows = grid.rows();
    if (!rows.length) return;
    const current = cursorRow();
    let i = current ? rows.indexOf(current) + delta : delta > 0 ? 0 : rows.length - 1;
    i = Math.max(0, Math.min(rows.length - 1, i));
    setCursor(rows[i]);
  }

  function toggleSelect(row) {
    const label = row.querySelector('.row_selector label, .row_selector .fake_checkbox');
    const input = row.querySelector('.row_selector input[type="checkbox"]');
    const target = label || input;
    if (!target) return;
    const r = target.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    target.dispatchEvent(new MouseEvent('mousedown', opts));
    target.dispatchEvent(new MouseEvent('mouseup', opts));
    target.dispatchEvent(new MouseEvent('click', opts));
  }

  function focusSearch() {
    // Prefer this page's own search box ("Search Versions…"), then Flow's site search.
    const visible = (sel) => [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length);
    const input = visible('input[sg_selector="input:quick_filter"]') || visible('input[sg_selector="input:global_search"]');
    if (input) {
      input.focus();
      input.select();
    }
  }

  function showHelp() {
    if (helpEl) {
      helpEl.remove();
      helpEl = null;
      return;
    }
    const root = FK.ui();
    helpEl = document.createElement('div');
    helpEl.className = 'fk';
    const paletteKey = FK.shortcutLabel(FK.settings.palette.shortcut);
    const rows = [
      ...HELP.map(([k, msg]) => [k, T(msg)]),
      [T('keyClick', FK.isMac ? '⌥' : 'Alt'), T('helpCopyCell')],
      [paletteKey, T('featurePalette')],
    ];
    const make = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const table = make('table');
    for (const [k, d] of rows) {
      const tr = make('tr');
      const keyCell = make('td');
      keyCell.append(make('kbd', null, k));
      tr.append(keyCell, make('td', null, d));
      table.append(tr);
    }
    const card = make('div', 'card');
    card.append(make('h2', null, T('helpTitle')), table, make('p', null, T('helpFooter')));
    const bd = make('div', 'bd');
    bd.append(card);
    helpEl.append(make('style', null, HELP_CSS), bd);
    root.appendChild(helpEl);
    bd.addEventListener('mousedown', () => showHelp());
  }

  window.addEventListener('keydown', (e) => {
    if (!cfg.enabled || !e.isTrusted || e.defaultPrevented) return;
    if (helpEl) {
      e.preventDefault();
      e.stopPropagation();
      showHelp();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (FK.isTypingTarget(e)) return;

    const key = e.key;
    let handled = true;
    const row = cursorRow();
    if (key === 'j') move(1);
    else if (key === 'k') move(-1);
    else if (key === 'x' && row) toggleSelect(row);
    else if ((key === 'o' || key === 'O' || key === 'Enter') && row) {
      const { url } = grid.rowInfo(row);
      if (e.shiftKey) window.open(url, '_blank', 'noopener');
      else location.href = url;
    } else if (key === 'y' && row) {
      FK.copyText(grid.rowInfo(row).url).then((ok) => FK.toast(ok ? T('copiedLink', grid.rowName(row)) : T('copyFailed'), ok ? 'ok' : 'warn'));
    } else if (key === 'C' && e.shiftKey && FK.copyRows) FK.copyRows('tsv');
    else if (key === 'r') FK.refreshNow && FK.refreshNow();
    else if (key === '/') focusSearch();
    else if (key === '?') showHelp();
    else if (key === 'Escape' && cursorKey) setCursor(null);
    else handled = false;

    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  // Flow re-renders rows on refresh; put the cursor back on the same record.
  FK.onDomSettled(() => {
    if (!cursorKey) return;
    const row = cursorRow();
    if (row && !row.classList.contains('flowkit-row-cursor')) row.classList.add('flowkit-row-cursor');
  });

  FK.onSettings((s) => {
    cfg = s.shortcuts;
    if (!cfg.enabled) setCursor(null);
  });

  FK.commands.register({
    id: 'shortcuts.help',
    get title() {
      return T('cmdShowShortcuts');
    },
    hint: '?',
    keywords: 'keys help hotkeys',
    run: () => showHelp(),
  });
})();
