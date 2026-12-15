/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Copy helpers: copy selected rows (or every row, if none are selected) as TSV for
// spreadsheets, CSV, a Markdown table, IDs, or links. Alt/Option-click any cell to
// copy just that value.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;
  const grid = FK.grid;
  const T = flowkitT;
  const P = flowkitPlural;

  let cfg = FLOWKIT_DEFAULTS.copy;

  // Columns worth copying: everything except thumbnails (their URLs expire).
  function copyColumns(rows) {
    const g = rows.length ? grid.gridOf(rows[0]) : grid.grids()[0];
    return grid.columns(g).filter((c) => c.field !== 'image');
  }

  function targetRows() {
    const selected = grid.selectedRows();
    if (selected.length) return { rows: selected, all: false };
    return { rows: grid.rows(), all: true };
  }

  function table(rows) {
    const cols = copyColumns(rows);
    const body = rows.map((row) => cols.map((c) => grid.cellValue(grid.cell(row, c.field))));
    return { header: cols.map((c) => c.name), body };
  }

  const tsvCell = (v) => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const csvCell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const mdCell = (v) => v.replace(/\|/g, '\\|').replace(/\n/g, ' ');

  const FORMATS = {
    tsv: {
      label: 'formatTsv',
      build(rows) {
        const { header, body } = table(rows);
        const lines = cfg.includeHeader ? [header, ...body] : body;
        return lines.map((r) => r.map(tsvCell).join('\t')).join('\n');
      },
    },
    csv: {
      label: 'formatCsv',
      build(rows) {
        const { header, body } = table(rows);
        const lines = cfg.includeHeader ? [header, ...body] : body;
        return lines.map((r) => r.map(csvCell).join(',')).join('\n');
      },
    },
    markdown: {
      label: 'formatMarkdown',
      build(rows) {
        const { header, body } = table(rows);
        return [
          `| ${header.map(mdCell).join(' | ')} |`,
          `| ${header.map(() => '---').join(' | ')} |`,
          ...body.map((r) => `| ${r.map(mdCell).join(' | ')} |`),
        ].join('\n');
      },
    },
    ids: {
      label: 'formatIds',
      build: (rows) => rows.map((r) => grid.rowInfo(r).id).join(', '),
    },
    links: {
      label: 'formatLinks',
      build: (rows) => rows.map((r) => grid.rowInfo(r).url).join('\n'),
    },
    namedLinks: {
      label: 'formatNamedLinks',
      build: (rows) => rows.map((r) => `- [${grid.rowName(r)}](${grid.rowInfo(r).url})`).join('\n'),
    },
  };

  FK.copyRows = async (format, rows) => {
    let all = false;
    if (!rows) ({ rows, all } = targetRows());
    if (!rows.length) {
      FK.toast(T('noRowsToCopy'), 'warn');
      return;
    }
    const text = FORMATS[format].build(rows);
    const ok = await FK.copyText(text);
    const n = rows.length;
    const copied = P('copiedRows', n, T(FORMATS[format].label));
    FK.toast(ok ? (all ? `${copied}\n${T('copiedAllNote')}` : copied) : T('copyFailed'), ok ? 'ok' : 'warn');
  };

  for (const [id, f] of Object.entries(FORMATS)) {
    FK.commands.register({
      id: `copy.${id}`,
      get title() {
        const n = grid.selectedRows().length;
        return n ? P('cmdCopySelected', n, T(f.label)) : T('cmdCopyAll', T(f.label));
      },
      hint: id === 'tsv' ? '⇧C' : undefined,
      keywords: 'clipboard export copy rows selection',
      when: () => cfg.enabled && grid.rows().length > 0,
      run: () => FK.copyRows(id),
    });
  }

  // ---- Alt/Option-click a cell to copy its value --------------------------

  function cellFromEvent(e) {
    if (!cfg.enabled || !cfg.altClickCell || !e.altKey || !e.isTrusted || e.button !== 0) return null;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return null;
    return e.target instanceof Element ? e.target.closest(grid.CELL) : null;
  }

  // Swallow the whole click so Flow doesn't start editing and Chrome doesn't download links.
  for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup']) {
    window.addEventListener(type, (e) => {
      if (cellFromEvent(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }
  window.addEventListener('click', async (e) => {
    const td = cellFromEvent(e);
    if (!td) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const value = grid.cellValue(td);
    if (!value) {
      FK.toast(T('cellEmpty'));
      return;
    }
    td.classList.add('flowkit-cell-copied');
    setTimeout(() => td.classList.remove('flowkit-cell-copied'), 600);
    const ok = await FK.copyText(value);
    FK.toast(ok ? T('copiedValue', value.length > 60 ? `${value.slice(0, 59)}…` : value) : T('copyFailed'), ok ? 'ok' : 'warn');
  }, true);

  FK.onSettings((s) => {
    cfg = s.copy;
  });
})();
