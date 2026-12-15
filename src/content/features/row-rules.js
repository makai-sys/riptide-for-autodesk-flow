/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Row highlighting rules, e.g. "Status is rev → pink" or "Artist is me → blue".
// The first matching rule wins for each row (or each cell, for cell-scoped rules).
// This only changes how rows look in your browser, not anything stored in Flow.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;
  const grid = FK.grid;

  let cfg = FLOWKIT_DEFAULTS.rowRules;

  const norm = (s) => (s || '').toLowerCase().trim();

  // Values a cell can be compared against. Status cells match on their label or code.
  function candidates(td, field) {
    const value = grid.cellValue(td);
    const out = [value];
    if (td && td.getAttribute('data_type') === 'status_list') {
      const { label, code } = grid.statusParts(value);
      out.push(label, code);
    }
    if (td && /entity/.test(td.getAttribute('data_type') || '')) {
      out.push(...value.split(',').map((s) => s.trim()));
    }
    return { value, all: out.map(norm), field };
  }

  function matches(rule, td) {
    const { value, all } = candidates(td);
    const want = norm(rule.value);
    switch (rule.op) {
      case 'is': return all.includes(want);
      case 'is_not': return !all.includes(want);
      case 'contains': return norm(value).includes(want);
      case 'not_contains': return !norm(value).includes(want);
      case 'empty': return !value;
      case 'not_empty': return !!value;
      case 'is_me': {
        const me = norm(FK.currentUserName());
        return !!me && all.includes(me);
      }
      default: return false;
    }
  }

  function clear(row) {
    row.classList.remove('flowkit-rule-row');
    row.style.removeProperty('--flowkit-rule-color');
    for (const td of row.querySelectorAll('.flowkit-rule-cell')) {
      td.classList.remove('flowkit-rule-cell');
      td.style.removeProperty('--flowkit-rule-color');
    }
  }

  function apply() {
    const rules = cfg.enabled ? (cfg.rules || []).filter((r) => r.enabled !== false && r.column) : [];
    for (const g of grid.grids()) {
      // Resolve each rule's column against this grid's headers once.
      const resolved = rules.map((r) => ({ ...r, field: grid.findField(g, r.column) }));
      for (const row of grid.rows(g)) {
        clear(row);
        let rowDone = false;
        const cellDone = new Set();
        for (const rule of resolved) {
          const td = grid.cell(row, rule.field);
          if (!td) continue;
          if (!matches(rule, td)) continue;
          if (rule.scope === 'cell') {
            if (cellDone.has(rule.field)) continue;
            cellDone.add(rule.field);
            td.classList.add('flowkit-rule-cell');
            td.style.setProperty('--flowkit-rule-color', rule.color || '#3b82f6');
          } else if (!rowDone) {
            rowDone = true;
            row.classList.add('flowkit-rule-row');
            row.style.setProperty('--flowkit-rule-color', rule.color || '#3b82f6');
          }
        }
      }
    }
  }

  FK.onDomSettled(apply);
  FK.onSettings((s) => {
    cfg = s.rowRules;
    apply();
  });
})();
