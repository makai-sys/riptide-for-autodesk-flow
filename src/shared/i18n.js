/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Translations. Messages live in _locales/<language>/messages.json. Shared by the
// content scripts, the popup, and the options page.
//
//   flowkitT('saved')                     -> "Saved"
//   flowkitT('paletteHint', '⌘K')         -> "Press ⌘K in Flow"
//   flowkitPlural('rowsChanged', 3)       -> "3 rows changed"
//
// The language is the browser's, unless the user picked one in settings. The browser
// can't be told to use another language for an extension, so for a picked language
// the background script copies that language's messages into chrome.storage.local
// (LOCALE_KEY) and every page reads them from there. Call flowkitLoadLocale() before
// showing text.
//
// Plural messages have one key per CLDR plural form (rowsChanged_one, rowsChanged_few,
// rowsChanged_other, ...). The count is always the first substitution.

// Every language in _locales/, as [Chrome locale code, the language's own name].
var FLOWKIT_LANGUAGES = [
  ['en', 'English'],
  ['es', 'Español'],
  ['pt_BR', 'Português (Brasil)'],
  ['fr', 'Français'],
  ['it', 'Italiano'],
  ['de', 'Deutsch'],
  ['pl', 'Polski'],
  ['ru', 'Русский'],
  ['tr', 'Türkçe'],
  ['ja', '日本語'],
  ['ko', '한국어'],
  ['zh_CN', '简体中文'],
  ['zh_TW', '繁體中文'],
  ['hi', 'हिन्दी'],
  ['ta', 'தமிழ்'],
  ['te', 'తెలుగు'],
  ['ar', 'العربية'],
  ['th', 'ไทย'],
];
var FLOWKIT_RTL_LANGUAGES = ['ar'];
var FLOWKIT_LOCALE_KEY = 'flowkit.locale';

var flowkitLocale = null; // { locale, messages } when the user picked a language
var flowkitPluralRules = null;

// False once the extension has been reloaded or updated: scripts still running in an
// open tab then lose the extension API, and calling it throws.
function flowkitHasApi() {
  try {
    return typeof chrome !== 'undefined' && !!chrome.i18n && !!(chrome.runtime && chrome.runtime.id);
  } catch {
    return false;
  }
}

function flowkitBrowserMessage(key, subs) {
  if (!flowkitHasApi()) return '';
  try {
    return chrome.i18n.getMessage(key, subs);
  } catch {
    return '';
  }
}

// Resolves a messages.json entry the way chrome.i18n.getMessage does.
function flowkitResolve(entry, subs) {
  const placeholders = entry.placeholders && typeof entry.placeholders === 'object' ? entry.placeholders : {};
  return entry.message
    .replace(/\$([A-Za-z0-9_]+)\$/g, (m, name) => {
      const p = Object.prototype.hasOwnProperty.call(placeholders, name.toLowerCase()) && placeholders[name.toLowerCase()];
      if (!p || typeof p.content !== 'string') return m;
      return p.content.replace(/\$(\d)/g, (x, i) => (subs[i - 1] === undefined ? '' : subs[i - 1]));
    })
    .replace(/\$\$/g, '$');
}

// The picked language's entry for a key, or null. Only real messages count: a key like
// "toString" must not find Object.prototype.toString.
function flowkitEntry(key) {
  const messages = flowkitLocale && flowkitLocale.messages;
  if (!messages || typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(messages, key)) return null;
  const entry = messages[key];
  return entry && typeof entry.message === 'string' ? entry : null;
}

// The message in the current language, or '' if that language doesn't have it.
function flowkitMessage(key, subs) {
  subs = subs.map(String);
  if (flowkitLocale) {
    const entry = flowkitEntry(key);
    try {
      return entry ? flowkitResolve(entry, subs) : '';
    } catch {
      return '';
    }
  }
  return flowkitBrowserMessage(key, subs);
}

function flowkitT(key, ...subs) {
  let text = flowkitMessage(key, subs);
  // A picked language missing a message falls back to the browser's language.
  if (!text && flowkitLocale) text = flowkitBrowserMessage(key, subs.map(String));
  return text || key;
}

function flowkitPlural(key, count, ...subs) {
  if (!flowkitPluralRules) {
    try {
      flowkitPluralRules = new Intl.PluralRules(flowkitLanguage());
    } catch {
      flowkitPluralRules = new Intl.PluralRules('en');
    }
  }
  const text = flowkitMessage(`${key}_${flowkitPluralRules.select(count)}`, [count, ...subs]);
  return text || flowkitT(`${key}_other`, count, ...subs);
}

// BCP 47 tag of the language in use, e.g. 'pt-BR'.
function flowkitLanguage() {
  if (flowkitLocale) return flowkitLocale.locale.replace('_', '-');
  try {
    if (flowkitHasApi()) return chrome.i18n.getUILanguage();
  } catch {
    // fall through
  }
  return navigator.language || 'en';
}

// Text direction of the language in use: 'rtl' for Arabic, otherwise 'ltr'.
function flowkitDir() {
  if (flowkitLocale) return FLOWKIT_RTL_LANGUAGES.includes(flowkitLocale.locale) ? 'rtl' : 'ltr';
  return flowkitBrowserMessage('@@bidi_dir', []) === 'rtl' ? 'rtl' : 'ltr';
}

function flowkitSetLocale(value) {
  const ok = value && typeof value.locale === 'string' && value.messages && typeof value.messages === 'object';
  flowkitLocale = ok ? value : null;
  flowkitPluralRules = null;
}

// Loads the language picked in settings, if any. Resolves once text can be shown.
async function flowkitLoadLocale() {
  if (typeof chrome === 'undefined' || !chrome.storage) return;
  try {
    const r = await chrome.storage.local.get(FLOWKIT_LOCALE_KEY);
    flowkitSetLocale(r[FLOWKIT_LOCALE_KEY]);
  } catch {
    flowkitSetLocale(null);
  }
}

// Calls cb after the picked language changes (the new messages are already loaded).
function flowkitOnLocaleChange(cb) {
  if (typeof chrome === 'undefined' || !chrome.storage) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[FLOWKIT_LOCALE_KEY]) return;
    flowkitSetLocale(changes[FLOWKIT_LOCALE_KEY].newValue);
    cb();
  });
}

// Puts a message into el without parsing it as HTML. Only <code>…</code> and
// <kbd>…</kbd> (optionally with id="…") become elements; everything else,
// including any other tag, stays plain text.
function flowkitSetRich(el, message) {
  el.textContent = '';
  const re = /<(code|kbd)(?: id="([\w-]+)")?>([^<]*)<\/\1>/g;
  let last = 0;
  let m;
  while ((m = re.exec(message))) {
    el.append(message.slice(last, m.index));
    const tag = document.createElement(m[1]);
    if (m[2]) tag.id = m[2];
    tag.textContent = m[3];
    el.append(tag);
    last = re.lastIndex;
  }
  el.append(message.slice(last));
}

// Fills in an extension page from data-i18n attributes:
//   data-i18n="key"              text content
//   data-i18n-html="key"         text with <code> and <kbd> tags (see flowkitSetRich)
//   data-i18n-title="key"        title attribute (also -placeholder, -aria-label)
function flowkitLocalize(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = flowkitT(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-html]')) flowkitSetRich(el, flowkitT(el.dataset.i18nHtml));
  for (const attr of ['title', 'placeholder', 'aria-label']) {
    for (const el of root.querySelectorAll(`[data-i18n-${attr}]`)) {
      el.setAttribute(attr, flowkitT(el.getAttribute(`data-i18n-${attr}`)));
    }
  }
  for (const tpl of root.querySelectorAll('template')) flowkitLocalize(tpl.content);
  if (root === document) {
    document.documentElement.lang = flowkitLanguage();
    document.documentElement.dir = flowkitDir();
  }
}
