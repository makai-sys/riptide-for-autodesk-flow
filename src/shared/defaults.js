/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Default settings, shared by the content scripts, the popup, and the options page.
// Load after i18n.js: the default snippets are in the user's language, worked out
// each time settings are merged so they follow a change of language.
// Each feature keeps its settings under its own key in chrome.storage.sync.
var FLOWKIT_DEFAULTS = {
  general: {
    myName: '', // overrides the auto-detected Flow user name used by "is me" rules and {me}
    language: '', // a Chrome locale code from FLOWKIT_LANGUAGES, or '' to follow the browser
  },
  autoRefresh: {
    enabled: true,
    intervalSec: 120, // refresh at most this often
    idleSec: 20, // only after the user has been inactive this long
    refreshHidden: false, // also refresh tabs that are in the background
    showPill: true, // show the status pill next to Flow's refresh button
  },
  changes: {
    enabled: true, // highlight cells and rows that changed after a refresh
    titleBadge: true, // prefix the tab title with the number of unseen changes
    clearOnHover: true, // hovering a changed row marks it as seen
  },
  notify: {
    enabled: false,
    onStatus: true, // a status field changed
    onNewRows: true, // new rows appeared
    onAnyChange: false, // any other field changed
    onlyWhenAway: true, // only when the tab is hidden or the window isn't focused
  },
  palette: {
    enabled: true,
    shortcut: 'mod+k', // 'mod+k' | 'mod+shift+k' | 'mod+shift+p'
  },
  copy: {
    enabled: true,
    altClickCell: true, // Alt/Option-click a cell to copy its value
    includeHeader: true,
  },
  shortcuts: {
    enabled: true,
  },
  rowRules: {
    enabled: true,
    rules: [
      // { enabled, column, op, value, color, scope: 'row' | 'cell' }
    ],
  },
  thumbZoom: {
    enabled: true,
    delayMs: 350,
    size: 480,
    scrub: true, // moving across the thumbnail scrubs through the version's filmstrip
  },
  download: {
    enabled: true, // download button in Flow's media player
  },
  snippets: {
    enabled: true,
    trigger: ';;',
    get items() {
      return [
        { key: 'ok', text: flowkitT('snippetDefaultOk') },
        { key: 'notes', text: flowkitT('snippetDefaultNotes') },
        { key: 'wip', text: flowkitT('snippetDefaultWip') },
      ];
    },
  },
};

var FLOWKIT_LIMITS = {
  autoRefresh: {
    minIntervalSec: 10,
    minIdleSec: 3,
  },
};

var FLOWKIT_RULE_OPS = [
  { id: 'is' },
  { id: 'is_not' },
  { id: 'contains' },
  { id: 'not_contains' },
  { id: 'empty', noValue: true },
  { id: 'not_empty', noValue: true },
  { id: 'is_me', noValue: true },
]; // labels: the ruleOp_<id> messages

function flowkitMergeSettings(stored) {
  const out = {};
  for (const [key, defaults] of Object.entries(FLOWKIT_DEFAULTS)) {
    out[key] = { ...defaults, ...((stored && stored[key]) || {}) };
  }
  return out;
}
