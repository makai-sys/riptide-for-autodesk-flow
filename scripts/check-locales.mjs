#!/usr/bin/env node
/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Checks the translations in _locales/ against the English source.
//
//   node scripts/check-locales.mjs
//
// For every locale it checks that:
//   - messages.json is valid JSON with exactly the English keys
//     (plus extra plural forms such as _few or _many where the language needs them)
//   - placeholders match English, and every $NAME$ in a message is declared
//   - HTML tags, {placeholders}, and symbols like ↻ and ⇧ are kept
//   - the name and description fit the Chrome Web Store limits
// It also checks that every message key the code uses exists in English.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCALES = join(ROOT, '_locales');
const PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];
const LIMITS = { extName: 75, extShortName: 12, extDescription: 132 };
const SYMBOLS = ['↻', '⇧', '⌘', '⌥', '↵', '→', '—'];

const errors = [];
const err = (locale, msg) => errors.push(`${locale}: ${msg}`);

const load = (locale) => JSON.parse(readFileSync(join(LOCALES, locale, 'messages.json'), 'utf8'));
const en = load('en');

const tags = (s) => (s.match(/<[^>]+>/g) || []).sort().join(' ');
const braces = (s) => (s.match(/\{[a-z]+\}/g) || []).sort().join(' ');
const tokens = (s) => [...s.matchAll(/\$([A-Za-z0-9_]+)\$/g)].map((m) => m[1].toLowerCase());
const pluralBase = (key) => {
  const m = /^(.*)_(zero|one|two|few|many|other)$/.exec(key);
  return m && en[`${m[1]}_other`] ? m[1] : null;
};

for (const locale of readdirSync(LOCALES).filter((d) => statSync(join(LOCALES, d)).isDirectory()).sort()) {
  let msgs;
  try {
    msgs = load(locale);
  } catch (e) {
    err(locale, `messages.json is not valid JSON: ${e.message}`);
    continue;
  }

  for (const key of Object.keys(en)) if (!msgs[key]) err(locale, `missing "${key}"`);

  for (const [key, entry] of Object.entries(msgs)) {
    const base = pluralBase(key);
    const source = en[key] || (base && en[`${base}_other`]);
    if (!source) {
      err(locale, `unknown key "${key}"`);
      continue;
    }
    const text = entry && entry.message;
    if (typeof text !== 'string' || !text.trim()) {
      err(locale, `"${key}" has no message`);
      continue;
    }

    // Placeholders: same declarations as English; every $NAME$ declared.
    const want = JSON.stringify(source.placeholders || {});
    if (JSON.stringify(entry.placeholders || {}) !== want) err(locale, `"${key}" placeholders differ from English`);
    const declared = Object.keys(entry.placeholders || {});
    for (const t of tokens(text)) if (!declared.includes(t)) err(locale, `"${key}" uses undeclared $${t.toUpperCase()}$`);
    // A plural "one" form may spell out the number ("one row"); everything else must use each placeholder.
    const mayDrop = /_(zero|one|two)$/.test(key) ? ['count'] : [];
    for (const p of declared) if (!tokens(text).includes(p) && !mayDrop.includes(p)) err(locale, `"${key}" doesn't use $${p.toUpperCase()}$`);
    if (/\$(?![A-Za-z0-9_]+\$|\$)/.test(text.replace(/\$[A-Za-z0-9_]+\$/g, '').replace(/\$\$/g, ''))) {
      err(locale, `"${key}" has a stray "$" (write "$$" for a literal dollar sign)`);
    }

    if (tags(text) !== tags(source.message)) err(locale, `"${key}" HTML tags differ from English`);
    if (braces(text) !== braces(source.message)) err(locale, `"${key}" {placeholders} differ from English`);
    for (const sym of SYMBOLS) {
      if (source.message.includes(sym) && !text.includes(sym)) err(locale, `"${key}" is missing "${sym}"`);
    }
    if ((text.match(/\n/g) || []).length !== (source.message.match(/\n/g) || []).length) {
      err(locale, `"${key}" has a different number of line breaks`);
    }
    if (LIMITS[key] && [...text].length > LIMITS[key]) {
      err(locale, `"${key}" is ${[...text].length} characters; the Chrome Web Store allows ${LIMITS[key]}`);
    }
  }
  // The product name stays in English everywhere.
  if (msgs.extName && msgs.extName.message !== en.extName.message) err(locale, `extName must stay "${en.extName.message}"`);
  if (msgs.extShortName && msgs.extShortName.message !== en.extShortName.message) err(locale, `extShortName must stay "${en.extShortName.message}"`);
}

// Every key the code asks for must exist in English.
const used = new Map();
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|html)$/.test(name) && name !== 'i18n.js') {
      const src = readFileSync(p, 'utf8');
      for (const m of src.matchAll(/data-(?:i18n(?:-[a-z-]+)?|t)="([A-Za-z0-9_]+)"/g)) used.set(m[1], p);
      for (const m of src.matchAll(/getMessage\(\s*'([A-Za-z0-9_]+)'/g)) used.set(m[1], p);
      for (const m of src.matchAll(/label: '(format[A-Za-z]+)'/g)) used.set(m[1], p);
      for (const m of src.matchAll(/\bT\(\s*'([A-Za-z0-9_]+)'/g)) used.set(m[1], p);
      for (const m of src.matchAll(/flowkitT\(\s*'([A-Za-z0-9_]+)'/g)) used.set(m[1], p);
      for (const m of src.matchAll(/\bP\(\s*'([A-Za-z0-9_]+)'/g)) used.set(`${m[1]}_other`, p);
      for (const m of src.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) used.set(m[1], p);
    }
  }
};
walk(join(ROOT, 'src'));
for (const m of readFileSync(join(ROOT, 'manifest.json'), 'utf8').matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) used.set(m[1], 'manifest.json');
for (const [key, file] of used) if (!en[key]) errors.push(`en: "${key}" is used in ${file.replace(`${ROOT}/`, '')} but not defined`);

// The settings page's language list must match the folders in _locales/.
const listed = [...readFileSync(join(ROOT, 'src/shared/i18n.js'), 'utf8').matchAll(/^\s*\['([A-Za-z_]+)', '/gm)].map((m) => m[1]).sort();
const folders = readdirSync(LOCALES).filter((d) => statSync(join(LOCALES, d)).isDirectory()).sort();
if (listed.join() !== folders.join()) {
  errors.push(`FLOWKIT_LANGUAGES in src/shared/i18n.js (${listed.join(', ')}) doesn't match _locales/ (${folders.join(', ')})`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem(s) in _locales/.`);
  process.exit(1);
}
console.log(`Locales OK: ${readdirSync(LOCALES).length} languages, ${Object.keys(en).length} messages.`);
