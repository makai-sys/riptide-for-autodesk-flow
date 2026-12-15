/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Service worker: shows desktop notifications for the content scripts, opens the
// options page on request, saves files from the player's download button, and loads
// the language picked in settings.

const NOTIFY_TARGETS_KEY = 'flowkit.notifyTargets';

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'flowkit:download' && sender.tab) {
    startDownload(msg).then(sendResponse);
    return true; // answers asynchronously
  }

  if (msg.type === 'flowkit:downloadPending') {
    runPendingDownload().then(sendResponse);
    return true;
  }

  if (msg.type === 'flowkit:openOptions') {
    chrome.runtime.openOptionsPage();
    return;
  }

  if (msg.type === 'flowkit:notify' && sender.tab) {
    const id = `flowkit-${Date.now()}`;
    chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: String(msg.title || chrome.i18n.getMessage('notifyDefaultTitle')).slice(0, 120),
      message: String(msg.message || '').slice(0, 400),
      priority: 1,
    });
    // Remember which tab to bring forward when the notification is clicked.
    // Session storage survives the service worker going to sleep.
    chrome.storage.session.get(NOTIFY_TARGETS_KEY).then((r) => {
      const targets = r[NOTIFY_TARGETS_KEY] || {};
      targets[id] = { tabId: sender.tab.id, windowId: sender.tab.windowId };
      const ids = Object.keys(targets);
      for (const old of ids.slice(0, Math.max(0, ids.length - 50))) delete targets[old];
      chrome.storage.session.set({ [NOTIFY_TARGETS_KEY]: targets });
    });
  }
});

chrome.notifications.onClicked.addListener(async (id) => {
  const r = await chrome.storage.session.get(NOTIFY_TARGETS_KEY);
  const target = (r[NOTIFY_TARGETS_KEY] || {})[id];
  chrome.notifications.clear(id);
  if (!target) return;
  try {
    await chrome.tabs.update(target.tabId, { active: true });
    await chrome.windows.update(target.windowId, { focused: true });
  } catch {
    // The tab was closed.
  }
});

// ---- Download button ---------------------------------------------------------
// Saving a file needs the optional "downloads" permission, which the user grants on
// the settings page (browsers only ask from a click on an extension page). Until then
// the file waits in session storage, and the settings page saves it once allowed.

const PENDING_DOWNLOAD_KEY = 'flowkit.pendingDownload';
const PENDING_DOWNLOAD_MS = 10 * 60 * 1000;

function cleanDownload(msg) {
  let url = '';
  try {
    const u = new URL(String(msg.url || ''));
    if (u.protocol === 'https:' || u.protocol === 'http:') url = u.href;
  } catch {
    // not a web address
  }
  const filename = String(msg.filename || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 180);
  return { url, filename };
}

async function saveFile({ url, filename }) {
  const options = { url, conflictAction: 'uniquify' };
  if (filename) options.filename = filename;
  try {
    await chrome.downloads.download(options);
    return { ok: true, filename };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

async function startDownload(msg) {
  const file = cleanDownload(msg);
  if (!file.url) return { ok: false };
  if (await chrome.permissions.contains({ permissions: ['downloads'] })) return saveFile(file);
  await chrome.storage.session.set({ [PENDING_DOWNLOAD_KEY]: { ...file, at: Date.now() } });
  await chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#download') });
  return { ok: false, needsPermission: true };
}

async function runPendingDownload() {
  const r = await chrome.storage.session.get(PENDING_DOWNLOAD_KEY);
  const file = r[PENDING_DOWNLOAD_KEY];
  await chrome.storage.session.remove(PENDING_DOWNLOAD_KEY);
  if (!file || Date.now() - file.at > PENDING_DOWNLOAD_MS) return { ok: false, none: true };
  if (!(await chrome.permissions.contains({ permissions: ['downloads'] }))) return { ok: false };
  return saveFile(cleanDownload(file));
}

// ---- Language picked in settings ------------------------------------------
// Browsers always show an extension in the browser's language. When the user picks
// another one, copy its messages into local storage, where every page reads them
// (see src/shared/i18n.js). Refreshed on install and update so they match this version.

const LOCALE_KEY = 'flowkit.locale';

async function syncLocale() {
  const { general } = await chrome.storage.sync.get('general');
  const locale = general && general.language;
  if (!locale) {
    await chrome.storage.local.remove(LOCALE_KEY);
    return;
  }
  try {
    const res = await fetch(chrome.runtime.getURL(`_locales/${locale}/messages.json`));
    const messages = await res.json();
    await chrome.storage.local.set({ [LOCALE_KEY]: { locale, messages } });
  } catch {
    // Not a language this version has: follow the browser instead.
    await chrome.storage.local.remove(LOCALE_KEY);
  }
}

chrome.runtime.onInstalled.addListener(() => syncLocale());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync' || !changes.general) return;
  const before = (changes.general.oldValue || {}).language || '';
  const after = (changes.general.newValue || {}).language || '';
  if (before !== after) syncLocale();
});
