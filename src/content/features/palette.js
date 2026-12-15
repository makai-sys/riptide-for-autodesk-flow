/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Command palette (⌘K / Ctrl+K): jump to any entity by type and ID, to rows on the
// current page, to recently visited pages and projects, run Riptide commands,
// or search the whole site.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;
  const grid = FK.grid;
  const T = flowkitT;

  const RECENT_KEY = `flowkit.recent.${location.host}`;
  const RECENT_MAX = 60;
  const MAX_RESULTS = 60;

  const TYPE_ALIASES = {
    v: 'Version', ver: 'Version', version: 'Version', versions: 'Version',
    s: 'Shot', shot: 'Shot', shots: 'Shot',
    a: 'Asset', asset: 'Asset', assets: 'Asset',
    t: 'Task', task: 'Task', tasks: 'Task',
    n: 'Note', note: 'Note', notes: 'Note',
    seq: 'Sequence', sequence: 'Sequence',
    ep: 'Episode', episode: 'Episode',
    p: 'Project', proj: 'Project', project: 'Project',
    pl: 'Playlist', playlist: 'Playlist',
    pf: 'PublishedFile', publish: 'PublishedFile', publishedfile: 'PublishedFile',
    u: 'HumanUser', user: 'HumanUser', person: 'HumanUser',
    tk: 'Ticket', ticket: 'Ticket',
    page: 'page',
  };

  let cfg = FLOWKIT_DEFAULTS.palette;
  let recent = [];
  let state = null; // open palette state

  // ---- Recent pages -------------------------------------------------------

  chrome.storage.local.get(RECENT_KEY).then((r) => {
    recent = r[RECENT_KEY] || [];
    recordVisit();
  });

  let lastRecorded = '';
  function recordVisit() {
    const url = location.href.split('#')[0];
    if (url === lastRecorded) return;
    const m = /^\/(?:detail\/([A-Za-z]+)\/(\d+)|page\/(\d+))/.exec(location.pathname);
    if (!m) return;
    lastRecorded = url;
    // Flow sets the title after rendering; wait a moment before reading it.
    setTimeout(() => {
      const title = document.title.replace(/^\(\d+\)\s/, '').trim() || url;
      const item = { url, title, type: m[1] || 'Page', id: m[2] || m[3], at: Date.now() };
      recent = [item, ...recent.filter((r) => r.url !== url)].slice(0, RECENT_MAX);
      chrome.storage.local.set({ [RECENT_KEY]: recent });
    }, 2500);
  }
  FK.onDomSettled(recordVisit);

  // ---- Matching -----------------------------------------------------------

  // Scores how well `query` matches `text`: contiguous and word-start matches rank higher.
  function score(query, text) {
    if (!query) return 1;
    const q = query.toLowerCase();
    const t = text.toLowerCase();
    const idx = t.indexOf(q);
    if (idx === 0) return 1000 - t.length;
    if (idx > 0) return (/\W|_/.test(t[idx - 1]) ? 800 : 600) - idx - t.length / 10;
    // Every word of the query appears somewhere.
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every((w) => t.includes(w))) return 400 - t.length / 10;
    // Subsequence match.
    let ti = 0;
    let gaps = 0;
    for (const ch of q) {
      const found = t.indexOf(ch, ti);
      if (found < 0) return -1;
      gaps += found - ti;
      ti = found + 1;
    }
    return 200 - gaps - t.length / 10;
  }

  function idItems(query) {
    const items = [];
    const m = /^([a-z]+)?\s*#?\s*(\d+)$/i.exec(query.trim());
    if (!m) return items;
    const id = m[2];
    let types = [];
    if (m[1]) {
      const t = TYPE_ALIASES[m[1].toLowerCase()] || (/^[A-Z]/.test(m[1]) ? m[1] : null);
      if (t) types = [t];
    } else {
      const b = FK.bootstrap();
      const rowTypes = [...new Set(grid.rows().map((r) => grid.rowInfo(r).type).filter(Boolean))];
      types = [...new Set([...(b && b.page.entityType ? [b.page.entityType] : []), ...rowTypes, 'Shot', 'Version', 'Asset', 'Task'])];
    }
    for (const t of types.slice(0, 5)) {
      if (t === 'page') {
        items.push({ group: T('groupGoTo'), title: T('pageNumber', id), url: `${location.origin}/page/${id}`, boost: 2000 });
      } else {
        items.push({ group: T('groupGoTo'), title: `${t} ${id}`, sub: T('openDetailPage'), url: `${location.origin}/detail/${t}/${id}`, boost: 2000 });
      }
    }
    return items;
  }

  function buildItems(query) {
    const q = query.trim();
    const out = [];
    const add = (item, text) => {
      const s = score(q, text || item.title);
      if (s >= 0) out.push({ ...item, score: s + (item.boost || 0) });
    };

    for (const item of idItems(q)) out.push({ ...item, score: item.boost });

    for (const cmd of FK.commands.list()) {
      add({ group: T('groupCommands'), title: cmd.title, hint: cmd.hint, run: cmd.run, boost: q ? 0 : 300 }, `${cmd.title} ${cmd.keywords || ''}`);
    }

    const seen = new Set();
    for (const row of grid.rows()) {
      const info = grid.rowInfo(row);
      if (seen.has(info.key)) continue;
      seen.add(info.key);
      const name = grid.rowName(row);
      add({ group: T('groupOnPage'), title: name, sub: `${info.type} ${info.id}`, url: info.url, row, boost: q ? 50 : 200 }, `${name} ${info.type} ${info.id}`);
    }

    for (const r of recent) {
      if (r.url === location.href.split('#')[0]) continue;
      add({ group: T('groupRecent'), title: r.title, sub: r.type === 'Page' ? T('pageNumber', r.id) : `${r.type} ${r.id}`, url: r.url, boost: q ? 30 : 100 }, `${r.title} ${r.type} ${r.id}`);
    }

    const b = FK.bootstrap();
    if (b && q) {
      for (const p of b.projects) {
        add({ group: T('groupProjects'), title: p.name, sub: T('projectNumber', p.id), url: `${location.origin}/detail/Project/${p.id}` }, `${p.name} project`);
      }
    }

    out.sort((a, b2) => b2.score - a.score);
    const results = out.slice(0, MAX_RESULTS);
    if (q) {
      results.push({ group: T('groupSearch'), title: T('searchFlowFor', q), run: () => searchSite(q), score: -1 });
    }
    return results;
  }

  // Types into Flow's own "Search Site…" box so its results dropdown opens.
  function searchSite(q) {
    const input = document.querySelector('input[sg_selector="input:global_search"]');
    if (!input) {
      FK.toast(T('noSearchBox'), 'warn');
      return;
    }
    input.focus();
    input.value = q;
    for (const type of ['input', 'keydown', 'keyup']) {
      const ev = type === 'input' ? new Event('input', { bubbles: true }) : new KeyboardEvent(type, { bubbles: true, key: q.slice(-1) });
      input.dispatchEvent(ev);
    }
  }

  // ---- UI -----------------------------------------------------------------

  const CSS = `
    .backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.35); display: flex; justify-content: center; align-items: flex-start; padding-top: 12vh; }
    .panel { width: min(640px, 92vw); max-height: 70vh; display: flex; flex-direction: column; background: #1b1f24;
      border: 1px solid #3a414a; border-radius: 12px; box-shadow: 0 24px 64px rgba(0,0,0,.5); overflow: hidden; }
    .input { all: unset; display: block; padding: 14px 16px; font-size: 16px; color: #e6edf3; border-bottom: 1px solid #30363d; }
    .input::placeholder { color: #7d8590; }
    .list { overflow-y: auto; padding: 6px 0; }
    .group { padding: 8px 16px 4px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #7d8590; }
    .item { display: flex; align-items: center; gap: 10px; padding: 7px 16px; cursor: pointer; }
    .item .title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .item .sub { color: #7d8590; font-size: 12px; white-space: nowrap; }
    .item.active { background: #2a3442; }
    .empty { padding: 18px 16px; color: #7d8590; }
    .foot { display: flex; gap: 14px; padding: 8px 16px; border-top: 1px solid #30363d; color: #7d8590; font-size: 11px; }
  `;

  function open() {
    if (state) return;
    // Remember where the user was typing, so snippet commands can insert there.
    const active = FK.deepActiveElement();
    FK.lastEditable = FK.isEditable(active) ? active : null;
    const sel = window.getSelection();
    FK.lastRange = FK.lastEditable && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;

    const root = FK.ui();
    const wrap = document.createElement('div');
    wrap.className = 'fk';
    const make = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const backdrop = make('div', 'backdrop');
    const panelEl = make('div', 'panel');
    panelEl.setAttribute('role', 'dialog');
    panelEl.setAttribute('aria-label', T('paletteLabel'));
    const input = make('input', 'input');
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.placeholder = T('palettePlaceholder');
    const list = make('div', 'list');
    list.setAttribute('role', 'listbox');
    const foot = make('div', 'foot');
    for (const [keys, msg] of [
      [['↑', '↓'], 'footMove'],
      [['↵'], 'footOpen'],
      [[FK.isMac ? '⌘' : 'Ctrl', '↵'], 'footNewTab'],
      [['esc'], 'footClose'],
    ]) {
      const span = make('span');
      for (const k of keys) span.append(make('kbd', null, k), ' ');
      span.append(make('span', null, T(msg)));
      foot.append(span);
    }
    panelEl.append(input, list, foot);
    backdrop.append(panelEl);
    wrap.append(make('style', null, CSS), backdrop);
    root.appendChild(wrap);
    state = { wrap, input, list, items: [], active: 0 };

    wrap.querySelector('.backdrop').addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('backdrop')) close();
    });
    input.addEventListener('input', render);
    input.addEventListener('keydown', onKey);
    // Keep Flow's own key handlers from reacting while the palette is open.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      wrap.addEventListener(type, (e) => e.stopPropagation());
    }
    render();
    input.focus();
  }

  function close() {
    if (!state) return;
    state.wrap.remove();
    state = null;
  }

  function render() {
    const items = buildItems(state.input.value);
    state.items = items;
    state.active = 0;
    const list = state.list;
    list.textContent = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = T('noMatches');
      list.appendChild(empty);
      return;
    }
    // Keep groups together, in order of their best result.
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.group)) groups.set(item.group, []);
      groups.get(item.group).push(item);
    }
    state.items = [...groups.values()].flat();
    let i = 0;
    for (const [name, groupItems] of groups) {
      const g = document.createElement('div');
      g.className = 'group';
      g.textContent = name;
      list.appendChild(g);
      for (const item of groupItems) {
        const el = document.createElement('div');
        el.className = 'item';
        el.setAttribute('role', 'option');
        el.dataset.index = String(i++);
        const title = document.createElement('span');
        title.className = 'title';
        title.textContent = item.title;
        el.appendChild(title);
        if (item.sub || item.hint) {
          const sub = document.createElement('span');
          sub.className = 'sub';
          if (item.hint) {
            const kbd = document.createElement('kbd');
            kbd.textContent = item.hint;
            sub.append(kbd);
          } else {
            sub.textContent = item.sub;
          }
          el.appendChild(sub);
        }
        el.addEventListener('mousemove', () => setActive(Number(el.dataset.index)));
        el.addEventListener('click', (e) => choose(Number(el.dataset.index), e.metaKey || e.ctrlKey));
        list.appendChild(el);
      }
    }
    setActive(0);
  }

  function setActive(i) {
    if (!state || !state.items.length) return;
    state.active = (i + state.items.length) % state.items.length;
    const els = state.list.querySelectorAll('.item');
    els.forEach((el, idx) => el.classList.toggle('active', idx === state.active));
    const el = els[state.active];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }

  function onKey(e) {
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault();
      setActive(state.active + 1);
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault();
      setActive(state.active - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(state.active, e.metaKey || e.ctrlKey);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
      if (FK.lastEditable) FK.lastEditable.focus();
    }
  }

  function choose(i, newTab) {
    const item = state && state.items[i];
    if (!item) return;
    close();
    if (item.run) {
      Promise.resolve(item.run()).catch((err) => console.error('[FlowKit]', err));
    } else if (item.url) {
      if (newTab) window.open(item.url, '_blank', 'noopener');
      else location.href = item.url;
    }
  }

  FK.openPalette = open;

  window.addEventListener('keydown', (e) => {
    if (!cfg.enabled || !e.isTrusted || FK.dead) return;
    if (FK.matchesShortcut(e, cfg.shortcut)) {
      e.preventDefault();
      e.stopPropagation();
      if (state) close();
      else open();
    }
  }, true);

  FK.onSettings((s) => {
    cfg = s.palette;
    if (!cfg.enabled) close();
  });

  FK.commands.register({
    id: 'settings.open',
    get title() {
      return T('cmdOpenSettings');
    },
    keywords: 'options preferences config',
    run: () => chrome.runtime.sendMessage({ type: 'flowkit:openOptions' }),
  });
  FK.commands.register({
    id: 'recent.clear',
    get title() {
      return T('cmdClearRecent');
    },
    keywords: 'history forget',
    when: () => recent.length > 0,
    run: () => {
      recent = [];
      chrome.storage.local.remove(RECENT_KEY);
      FK.toast(T('toastRecentCleared'));
    },
  });
})();
