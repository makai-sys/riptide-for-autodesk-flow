/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Reads Flow's classic entity grid. Shared by change highlights, copy, row rules,
// keyboard shortcuts, and the command palette.
//
// Structure (classic grid):
//   .sgw_new_grid
//     .sgw_new_grid_header  td.heading[field] > .display_name
//     .body
//       .row[record_id]  .row_selector input  table.row_table td.sg_cell[field][record_type][record_id][data_type][sg_tip]
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK) return;

  const GRID = '.sgw_new_grid';
  const ROW = '.row[record_id]';
  const CELL = 'td.sg_cell[field]';

  const clean = (s) => (s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

  // Drops the query string (signed S3 URLs change on every load) so a thumbnail
  // only counts as changed when the image itself changes.
  const stripQuery = (url) => (url || '').split('?')[0];

  const grid = {
    GRID,
    ROW,
    CELL,

    grids() {
      return [...document.querySelectorAll(GRID)].filter((g) => g.getClientRects().length > 0);
    },

    rows(scope) {
      const roots = scope ? [scope] : grid.grids();
      return roots.flatMap((g) => [...g.querySelectorAll(ROW)]);
    },

    // [{ field, name }] for the grid's visible columns, in order.
    columns(gridEl) {
      const g = gridEl || grid.grids()[0];
      if (!g) return [];
      return [...g.querySelectorAll('.sgw_new_grid_header td.heading[field]')].map((td) => ({
        field: td.getAttribute('field'),
        name: clean((td.querySelector('.display_name') || td).textContent),
      }));
    },

    // Looks up a column by display name or field code, case-insensitively.
    findField(gridEl, nameOrField) {
      const want = clean(nameOrField).toLowerCase();
      const col = grid.columns(gridEl).find((c) => c.name.toLowerCase() === want || c.field.toLowerCase() === want);
      return col ? col.field : nameOrField;
    },

    cells(row) {
      return [...row.querySelectorAll(CELL)];
    },

    cell(row, field) {
      return row.querySelector(`${CELL.replace('[field]', '')}[field="${CSS.escape(field)}"]`);
    },

    gridOf(row) {
      return row.closest(GRID);
    },

    // Human-readable value of a cell, as you'd want it copied.
    cellValue(td) {
      if (!td) return '';
      const type = td.getAttribute('data_type');
      if (type === 'image') {
        const img = td.querySelector('img');
        return stripQuery(td.getAttribute('sg_tip') || (img && img.src) || '');
      }
      if (type === 'entity' || type === 'multi_entity') {
        const links = [...td.querySelectorAll('a')].map((a) => clean(a.textContent)).filter(Boolean);
        if (links.length) return links.join(', ');
      }
      if (type === 'status_list') return clean(td.getAttribute('sg_tip'));
      const tip = td.getAttribute('sg_tip');
      if (tip != null && tip !== '') return clean(tip);
      const content = td.querySelector('.sg_cell_content') || td;
      return clean(content.textContent);
    },

    // Value used to detect changes between refreshes.
    cellFingerprint(td) {
      if (td.getAttribute('data_type') === 'image') {
        const img = td.querySelector('img');
        return `${stripQuery(td.getAttribute('sg_tip'))}|${stripQuery(img && img.getAttribute('src'))}`;
      }
      return grid.cellValue(td);
    },

    // "Pending Review (rev)" -> { label: 'Pending Review', code: 'rev' }
    statusParts(value) {
      const m = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(value || '');
      return m ? { label: m[1], code: m[2] } : { label: value || '', code: value || '' };
    },

    rowInfo(row) {
      const td = row.querySelector('td[record_type]');
      const type = td ? td.getAttribute('record_type') : '';
      const id = row.getAttribute('record_id');
      return { type, id, key: `${type}:${id}`, url: `${location.origin}/detail/${type}/${id}` };
    },

    rowName(row) {
      for (const field of ['code', 'name', 'content', 'title', 'subject', 'login']) {
        const v = grid.cellValue(grid.cell(row, field));
        if (v) return v;
      }
      const { type, id } = grid.rowInfo(row);
      return `${type} ${id}`;
    },

    isSelected(row) {
      const input = row.querySelector('.row_selector input[type="checkbox"]');
      return !!(input && input.checked) || /\b(selected|row_selected|sg_selected)\b/.test(row.className);
    },

    selectedRows() {
      return grid.rows().filter(grid.isSelected);
    },

    // Map key -> { name, fields: Map(field -> fingerprint), display: Map(field -> value) }
    snapshot() {
      const snap = new Map();
      for (const row of grid.rows()) {
        const info = grid.rowInfo(row);
        const fields = new Map();
        const display = new Map();
        for (const td of grid.cells(row)) {
          const field = td.getAttribute('field');
          fields.set(field, grid.cellFingerprint(td));
          display.set(field, grid.cellValue(td));
        }
        snap.set(info.key, { type: info.type, id: info.id, name: grid.rowName(row), fields, display });
      }
      return snap;
    },

    columnName(field) {
      for (const g of grid.grids()) {
        const col = grid.columns(g).find((c) => c.field === field);
        if (col) return col.name;
      }
      return field;
    },
  };

  FK.grid = grid;
})();
