/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
(async () => {
  'use strict';

  await flowkitLoadLocale();
  flowkitLocalize();
  flowkitBrand();
  flowkitOnLocaleChange(() => location.reload());

  const $ = (id) => document.getElementById(id);
  const isMac = /Mac/.test(navigator.platform);
  const limits = FLOWKIT_LIMITS.autoRefresh;
  const settings = flowkitMergeSettings(await chrome.storage.sync.get(null));
  const ar = settings.autoRefresh;

  let savedTimer;
  async function save(feature) {
    await chrome.storage.sync.set({ [feature]: settings[feature] });
    $('saved').textContent = flowkitT('saved');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => ($('saved').textContent = ''), 1200);
  }

  // ---- Auto-refresh -------------------------------------------------------

  const useMinutes = ar.intervalSec >= 60 && ar.intervalSec % 60 === 0;
  $('intervalUnit').value = useMinutes ? '60' : '1';
  $('interval').value = useMinutes ? ar.intervalSec / 60 : ar.intervalSec;
  $('idle').value = ar.idleSec;
  $('enabled').checked = ar.enabled;
  $('refreshHidden').checked = ar.refreshHidden;
  const syncDisabled = () => ($('options').disabled = !$('enabled').checked);
  syncDisabled();

  function saveAutoRefresh() {
    const unit = Number($('intervalUnit').value);
    ar.enabled = $('enabled').checked;
    ar.intervalSec = Math.max(limits.minIntervalSec, Math.round((Number($('interval').value) || 0) * unit));
    ar.idleSec = Math.max(limits.minIdleSec, Math.round(Number($('idle').value) || 0));
    ar.refreshHidden = $('refreshHidden').checked;
    syncDisabled();
    save('autoRefresh');
  }

  // Snap inputs back to valid values when the field loses focus.
  function normalize() {
    const unit = Number($('intervalUnit').value);
    const minInUnit = Math.ceil(limits.minIntervalSec / unit);
    if (!(Number($('interval').value) >= minInUnit)) $('interval').value = minInUnit;
    if (!(Number($('idle').value) >= limits.minIdleSec)) $('idle').value = limits.minIdleSec;
  }

  for (const id of ['enabled', 'refreshHidden', 'intervalUnit']) {
    $(id).addEventListener('change', () => { normalize(); saveAutoRefresh(); });
  }
  for (const id of ['interval', 'idle']) {
    // Save while typing only once the value is valid, so a half-typed "1" isn't applied as 1 second.
    $(id).addEventListener('input', () => {
      const unit = id === 'interval' ? Number($('intervalUnit').value) : 1;
      const min = id === 'interval' ? limits.minIntervalSec : limits.minIdleSec;
      if (Number($(id).value) * unit >= min) saveAutoRefresh();
    });
    $(id).addEventListener('change', () => { normalize(); saveAutoRefresh(); });
  }

  // ---- Feature switches ---------------------------------------------------

  // [settings key, message key]: the description is the message key + "Desc".
  const FEATURES = [
    ['changes', 'featureChanges'],
    ['notify', 'featureNotify'],
    ['palette', 'featurePalette'],
    ['copy', 'featureCopy'],
    ['shortcuts', 'featureShortcuts'],
    ['rowRules', 'featureRowRules'],
    ['thumbZoom', 'featureThumbZoom'],
    ['download', 'featureDownload'],
    ['snippets', 'featureSnippets'],
  ];

  const box = $('features');
  for (const [key, msg] of FEATURES) {
    const title = flowkitT(msg);
    const desc = flowkitT(`${msg}Desc`);
    const label = document.createElement('label');
    label.className = 'feature';
    label.innerHTML = `<span class="text"><span class="name"></span><span class="desc"></span></span>
      <span class="switch"><input type="checkbox"><span class="track"></span></span>`;
    label.querySelector('.name').textContent = title;
    label.querySelector('.desc').textContent = desc;
    const input = label.querySelector('input');
    input.checked = !!settings[key].enabled;
    input.addEventListener('change', () => {
      settings[key].enabled = input.checked;
      save(key);
    });
    box.appendChild(label);
  }

  const spec = settings.palette.shortcut;
  const keyLabel = spec.split('+').map((p) => ({ mod: isMac ? '⌘' : 'Ctrl', shift: isMac ? '⇧' : 'Shift' }[p] || p.toUpperCase())).join(isMac ? '' : '+');
  $('paletteHint').textContent = settings.palette.enabled ? flowkitT('paletteHint', keyLabel) : '';

  $('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());
})();
