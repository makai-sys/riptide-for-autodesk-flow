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
  // The background script loads a newly picked language; show it once it's ready.
  flowkitOnLocaleChange(() => location.reload());

  const isMac = /Mac/.test(navigator.platform);
  const settings = flowkitMergeSettings(await chrome.storage.sync.get(null));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // ---- Saving -------------------------------------------------------------

  let saveTimer;
  let savedTimer;
  function save(feature) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const payload = feature ? { [feature]: settings[feature] } : settings;
      try {
        await chrome.storage.sync.set(payload);
        flash(flowkitT('saved'));
      } catch (err) {
        flash(flowkitT('saveFailed', err.message), true);
      }
    }, 250);
  }
  function flash(text, bad) {
    const el = $('#saved');
    el.textContent = text;
    el.classList.toggle('bad', !!bad);
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (el.textContent = ''), bad ? 6000 : 1200);
  }

  // ---- Simple fields: [data-feature] [data-key] ---------------------------

  const label = (spec) =>
    spec.split('+').map((p) => ({ mod: isMac ? '⌘' : 'Ctrl', shift: isMac ? '⇧' : 'Shift', alt: isMac ? '⌥' : 'Alt' }[p] || p.toUpperCase())).join(isMac ? '' : '+');
  for (const opt of $$('#paletteShortcut option')) opt.textContent = label(opt.value);
  $('#altClickLabel').textContent = flowkitT('altClickCell', isMac ? 'Option' : 'Alt');

  for (const section of $$('[data-feature]')) {
    const feature = section.dataset.feature;
    const values = settings[feature];
    const sync = () => section.classList.toggle('off', !values.enabled);

    for (const input of $$('[data-key]', section)) {
      const key = input.dataset.key;
      const unitSelect = input.dataset.unit ? $(`[data-unit-for="${input.dataset.unit}"]`, section) : null;

      if (input.type === 'checkbox') input.checked = !!values[key];
      else if (unitSelect) {
        const minutes = values[key] >= 60 && values[key] % 60 === 0;
        unitSelect.value = minutes ? '60' : '1';
        input.value = minutes ? values[key] / 60 : values[key];
      } else input.value = values[key];

      const read = () => {
        if (input.type === 'checkbox') return input.checked;
        if (input.type === 'number') {
          const n = Number(input.value) * (unitSelect ? Number(unitSelect.value) : 1);
          return Number.isFinite(n) ? n : values[key];
        }
        return input.value;
      };
      const commit = () => {
        let v = read();
        if (feature === 'autoRefresh' && key === 'intervalSec') v = Math.max(FLOWKIT_LIMITS.autoRefresh.minIntervalSec, v);
        if (feature === 'autoRefresh' && key === 'idleSec') v = Math.max(FLOWKIT_LIMITS.autoRefresh.minIdleSec, v);
        if (key === 'trigger' && !v.trim()) return;
        values[key] = v;
        sync();
        if (key === 'trigger') renderTriggerExample();
        save(feature);
      };
      input.addEventListener(input.type === 'checkbox' || input.tagName === 'SELECT' ? 'change' : 'input', commit);
      if (unitSelect) unitSelect.addEventListener('change', commit);
    }
    sync();
  }

  // ---- Test notification ----------------------------------------------------

  $('#testNotify').addEventListener('click', async () => {
    await chrome.notifications.create(`flowkit-test-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: flowkitT('testNotifyTitle'),
      message: flowkitT('testNotifyBody'),
    });
    $('#testNotifyResult').textContent = flowkitT('testNotifySent');
  });

  // ---- Download permission --------------------------------------------------
  // Browsers only show the permission prompt from a click on an extension page, so the
  // player's download button opens this page at #download, with its file waiting in the
  // background script. Once downloads are allowed, that file is saved.

  const DOWNLOADS = { permissions: ['downloads'] };
  const allowBtn = $('#allowDownloads');
  const allowResult = $('#allowDownloadsResult');
  const startedText = (res) =>
    res.filename ? flowkitT('downloadStarted', res.filename) : flowkitT('downloadStartedGeneric');

  async function showDownloadPermission() {
    const has = await chrome.permissions.contains(DOWNLOADS);
    allowBtn.hidden = has;
    if (has) allowResult.textContent = flowkitT('downloadAllowed');
    return has;
  }

  async function savePendingDownload() {
    const res = await chrome.runtime.sendMessage({ type: 'flowkit:downloadPending' });
    if (res && res.ok) allowResult.textContent = startedText(res);
    else if (res && !res.none) allowResult.textContent = flowkitT('downloadFailed');
  }

  allowBtn.addEventListener('click', () => {
    // Requested straight from the click: Firefox refuses a request made after an await.
    chrome.permissions.request(DOWNLOADS).then(async (granted) => {
      if (!granted) {
        allowResult.textContent = flowkitT('downloadDenied');
        return;
      }
      await showDownloadPermission();
      await savePendingDownload();
    });
  });

  chrome.permissions.onAdded.addListener(showDownloadPermission);
  chrome.permissions.onRemoved.addListener(() => {
    allowBtn.hidden = false;
    allowResult.textContent = '';
  });

  showDownloadPermission().then((has) => {
    if (location.hash !== '#download') return;
    const card = $('#download');
    card.classList.add('flash');
    card.scrollIntoView({ block: 'center' });
    if (has) savePendingDownload();
    else allowResult.textContent = flowkitT('downloadWaiting');
  });

  // ---- General -------------------------------------------------------------

  const language = $('#language');
  for (const [code, name] of FLOWKIT_LANGUAGES) {
    const opt = new Option(name, code);
    opt.lang = code.replace('_', '-');
    language.add(opt);
  }
  language.value = settings.general.language || '';
  language.addEventListener('change', () => {
    settings.general.language = language.value;
    save('general');
  });

  const myName = $('#myName');
  myName.value = settings.general.myName || '';
  const detected = Object.entries(await chrome.storage.local.get(null)).find(([k]) => k.startsWith('flowkit.user.'));
  if (detected) myName.placeholder = flowkitT('myNameDetected', detected[1].name);
  myName.addEventListener('input', () => {
    settings.general.myName = myName.value.trim();
    save('general');
  });

  // ---- Row rules ----------------------------------------------------------

  const rules = settings.rowRules.rules;
  const PRESETS = {
    mine: { column: 'Artist', op: 'is_me', value: '', color: '#3b82f6', scope: 'row' },
    review: { column: 'Status', op: 'is', value: 'rev', color: '#d946ef', scope: 'row' },
    nodesc: { column: 'Description', op: 'empty', value: '', color: '#f59e0b', scope: 'cell' },
  };

  function renderRules() {
    const box = $('#rules');
    box.textContent = '';
    if (!rules.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = flowkitT('noRules');
      box.appendChild(p);
      return;
    }
    rules.forEach((rule, i) => {
      const el = $('#ruleTpl').content.firstElementChild.cloneNode(true);
      const op = $('.r-op', el);
      for (const o of FLOWKIT_RULE_OPS) op.add(new Option(flowkitT(`ruleOp_${o.id}`), o.id));
      $('.r-enabled', el).checked = rule.enabled !== false;
      $('.r-column', el).value = rule.column || '';
      op.value = rule.op || 'is';
      $('.r-value', el).value = rule.value || '';
      $('.r-color', el).value = rule.color || '#3b82f6';
      $('.r-scope', el).value = rule.scope || 'row';
      const syncValue = () => {
        const noValue = FLOWKIT_RULE_OPS.find((o) => o.id === op.value)?.noValue;
        $('.r-value', el).disabled = !!noValue;
        el.classList.toggle('disabled', !$('.r-enabled', el).checked);
      };
      syncValue();

      const commit = () => {
        Object.assign(rule, {
          enabled: $('.r-enabled', el).checked,
          column: $('.r-column', el).value.trim(),
          op: op.value,
          value: $('.r-value', el).value,
          color: $('.r-color', el).value,
          scope: $('.r-scope', el).value,
        });
        syncValue();
        save('rowRules');
      };
      for (const input of $$('input, select', el)) input.addEventListener(input.type === 'text' ? 'input' : 'change', commit);
      $('.r-del', el).addEventListener('click', () => {
        rules.splice(i, 1);
        renderRules();
        save('rowRules');
      });
      $('.r-up', el).disabled = i === 0;
      $('.r-down', el).disabled = i === rules.length - 1;
      $('.r-up', el).addEventListener('click', () => moveRule(i, -1));
      $('.r-down', el).addEventListener('click', () => moveRule(i, 1));
      box.appendChild(el);
    });
  }
  function moveRule(i, d) {
    const [r] = rules.splice(i, 1);
    rules.splice(i + d, 0, r);
    renderRules();
    save('rowRules');
  }
  $('#addRule').addEventListener('click', () => {
    rules.push({ enabled: true, column: 'Status', op: 'is', value: '', color: '#3b82f6', scope: 'row' });
    renderRules();
    save('rowRules');
    $$('#rules .r-value').pop()?.focus();
  });
  for (const btn of $$('[data-preset]')) {
    btn.addEventListener('click', () => {
      rules.push({ enabled: true, ...PRESETS[btn.dataset.preset] });
      renderRules();
      save('rowRules');
    });
  }
  renderRules();

  // ---- Snippets -----------------------------------------------------------

  const snippets = settings.snippets.items;
  function renderTriggerExample() {
    $('#triggerExample').textContent = `${settings.snippets.trigger}${snippets[0]?.key || 'ok'}`;
    for (const t of $$('.trig')) t.textContent = settings.snippets.trigger;
  }
  function renderSnippets() {
    const box = $('#snippets');
    box.textContent = '';
    snippets.forEach((item, i) => {
      const el = $('#snippetTpl').content.firstElementChild.cloneNode(true);
      $('.s-key', el).value = item.key;
      $('.s-text', el).value = item.text;
      $('.s-key', el).addEventListener('input', (e) => {
        const key = e.target.value.replace(/[^\w-]/g, '');
        if (key !== e.target.value) e.target.value = key;
        item.key = key;
        renderTriggerExample();
        save('snippets');
      });
      $('.s-text', el).addEventListener('input', (e) => {
        item.text = e.target.value;
        save('snippets');
      });
      $('.s-del', el).addEventListener('click', () => {
        snippets.splice(i, 1);
        renderSnippets();
        save('snippets');
      });
      box.appendChild(el);
    });
    renderTriggerExample();
  }
  $('#addSnippet').addEventListener('click', () => {
    snippets.push({ key: `snippet${snippets.length + 1}`, text: '' });
    renderSnippets();
    save('snippets');
    $$('#snippets .s-key').pop()?.select();
  });
  renderSnippets();
})();
