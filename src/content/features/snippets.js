/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Note snippets: type the trigger plus a snippet key (e.g. ";;ok") in any text field
// in Flow and it expands to the snippet text. Snippets can also be inserted from the
// command palette. Placeholders: {date}, {time}, {me}.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK) return;
  const T = flowkitT;

  let cfg = FLOWKIT_DEFAULTS.snippets;
  let expanding = false;

  const pad = (n) => String(n).padStart(2, '0');

  function fill(text) {
    const now = new Date();
    return text
      .replace(/\{date\}/g, `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`)
      .replace(/\{time\}/g, `${pad(now.getHours())}:${pad(now.getMinutes())}`)
      .replace(/\{me\}/g, () => (FK.currentUserName ? FK.currentUserName() : '') || '');
  }

  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Text just before the caret in an input, textarea, or contenteditable element.
  function textBeforeCaret(el) {
    if (el.isContentEditable) {
      const sel = el.ownerDocument.getSelection();
      if (!sel.rangeCount || !sel.isCollapsed) return null;
      const range = sel.getRangeAt(0);
      const pre = range.cloneRange();
      pre.selectNodeContents(el);
      pre.setEnd(range.endContainer, range.endOffset);
      return pre.toString();
    }
    if (typeof el.selectionStart !== 'number' || el.selectionStart !== el.selectionEnd) return null;
    return el.value.slice(0, el.selectionStart);
  }

  // Replaces the `count` characters before the caret with `text`, the way typing would,
  // so Flow's editors (including React-based ones) see a normal input event.
  function replaceBeforeCaret(el, count, text) {
    const doc = el.ownerDocument;
    if (el.isContentEditable) {
      const sel = doc.getSelection();
      for (let i = 0; i < count; i++) sel.modify('extend', 'backward', 'character');
    } else {
      const end = el.selectionStart;
      el.setSelectionRange(end - count, end);
    }
    if (!doc.execCommand('insertText', false, text)) {
      // execCommand isn't available: fall back to setting the value directly.
      if (!el.isContentEditable) {
        el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }

  document.addEventListener('input', (e) => {
    if (!cfg.enabled || expanding || !e.isTrusted) return;
    if (e.inputType && !e.inputType.startsWith('insert')) return;
    const el = e.target;
    if (!(el instanceof Element) || !FK.isEditable(el) || el.tagName === 'SELECT') return;
    const before = textBeforeCaret(el);
    if (!before || !cfg.trigger) return;
    const m = new RegExp(`${escapeRe(cfg.trigger)}([\\w-]+)$`).exec(before);
    if (!m) return;
    const item = (cfg.items || []).find((s) => s.key === m[1]);
    if (!item) return;
    expanding = true;
    try {
      replaceBeforeCaret(el, m[0].length, fill(item.text));
    } finally {
      expanding = false;
    }
  }, true);

  // Inserts a snippet at the caret of the field the user was in before opening the palette.
  function insertIntoLast(item) {
    const el = FK.lastEditable;
    if (!el || !el.isConnected) {
      FK.copyText(fill(item.text)).then(() => FK.toast(T('snippetCopiedInstead'), 'ok'));
      return;
    }
    el.focus();
    if (el.isContentEditable && FK.lastRange) {
      const sel = el.ownerDocument.getSelection();
      sel.removeAllRanges();
      sel.addRange(FK.lastRange);
    }
    expanding = true;
    try {
      replaceBeforeCaret(el, 0, fill(item.text));
    } finally {
      expanding = false;
    }
  }

  FK.onSettings((s) => {
    cfg = s.snippets;
  });

  if (FK.isTop) {
    // One palette command per snippet, rebuilt from the current settings each time.
    const registered = new Set();
    FK.onSettings((s) => {
      for (const item of s.snippets.items || []) {
        const id = `snippet.${item.key}`;
        if (registered.has(id)) continue;
        registered.add(id);
        FK.commands.register({
          id,
          get title() {
            const cur = (cfg.items || []).find((x) => x.key === item.key);
            const preview = (cur ? cur.text : item.text).replace(/\s+/g, ' ').slice(0, 40);
            return T('cmdInsertSnippet', `${cfg.trigger}${item.key}`, preview);
          },
          keywords: 'snippet template note text',
          when: () => cfg.enabled && (cfg.items || []).some((x) => x.key === item.key),
          run: () => {
            const cur = (cfg.items || []).find((x) => x.key === item.key);
            if (cur) insertIntoLast(cur);
          },
        });
      }
    });
  }
})();
