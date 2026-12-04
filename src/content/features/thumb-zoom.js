/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Hover a thumbnail in the grid to see it bigger. Shows the grid's own thumbnail
// right away, then swaps in Flow's full-size thumbnail once it loads.
(() => {
  'use strict';

  const FK = window.FlowKit;
  if (!FK || !FK.isTop) return;

  let cfg = FLOWKIT_DEFAULTS.thumbZoom;
  let timer = null;
  let current = null; // the cell being previewed
  let panel = null;
  let lastPoint = { x: 0, y: 0 };
  const fullCache = new Map(); // "Type/id" -> full-size URL that loaded, or false

  const CSS = `
    .zoom { position: fixed; pointer-events: none; background: #111; border: 1px solid #3a414a; border-radius: 8px;
      box-shadow: 0 16px 48px rgba(0,0,0,.55); overflow: hidden; opacity: 0; transition: opacity .12s; }
    .zoom.show { opacity: 1; }
    /* Always fill the preview width, so tiny thumbnails are scaled up too. */
    .zoom img { display: block; width: 100%; height: auto; max-height: inherit; object-fit: contain; background: #000; }
    .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 4px 8px; font-size: 11px; color: #c9d1d9;
      background: linear-gradient(transparent, rgba(0,0,0,.75)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  `;

  function thumbCell(target) {
    if (!(target instanceof Element)) return null;
    const td = target.closest('td.sg_cell[data_type="image"]');
    if (!td || !td.querySelector('img')) return null;
    return td;
  }

  function hide() {
    clearTimeout(timer);
    timer = null;
    current = null;
    if (panel) {
      panel.remove();
      panel = null;
    }
  }

  // Keeps the preview beside the cursor and inside the window.
  function placePanel() {
    const box = panel && panel.querySelector('.zoom');
    if (!box) return;
    const size = cfg.size;
    const pad = 16;
    let x = lastPoint.x + 24;
    if (x + size > window.innerWidth - pad) x = lastPoint.x - size - 24;
    const y = Math.min(window.innerHeight - pad - size * 0.75, lastPoint.y - size / 3);
    box.style.left = `${Math.max(pad, x)}px`;
    box.style.top = `${Math.max(pad, y)}px`;
  }

  function show(td) {
    const img = td.querySelector('img');
    if (!img || !img.src) return;
    const type = td.getAttribute('record_type');
    const id = td.getAttribute('record_id');
    const row = td.closest('.row');

    const root = FK.ui();
    panel = document.createElement('div');
    panel.className = 'fk';
    panel.innerHTML = `<style>${CSS}</style><div class="zoom"><img alt=""><div class="cap"></div></div>`;
    const box = panel.querySelector('.zoom');
    box.style.width = `${cfg.size}px`;
    box.style.maxHeight = `${Math.round(cfg.size * 0.75)}px`;
    const big = panel.querySelector('img');
    big.src = img.src;
    panel.querySelector('.cap').textContent = row ? FK.grid.rowName(row) : '';
    root.appendChild(panel);
    placePanel();
    requestAnimationFrame(() => box.classList.add('show'));

    // Try the full-resolution thumbnail.
    const key = `${type}/${id}`;
    if (type && id && fullCache.get(key) !== false) {
      const url = fullCache.get(key) || `${location.origin}/thumbnail/full/${type}/${id}`;
      const probe = new Image();
      probe.onload = () => {
        if (probe.naturalWidth > 1) {
          fullCache.set(key, url);
          if (current === td) big.src = url;
        } else {
          fullCache.set(key, false);
        }
      };
      probe.onerror = () => fullCache.set(key, false);
      probe.src = url;
    }
  }

  document.addEventListener('mouseover', (e) => {
    if (!cfg.enabled || !e.isTrusted) return;
    const td = thumbCell(e.target);
    if (td === current) return;
    hide();
    if (!td) return;
    current = td;
    lastPoint = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      if (current === td && td.matches(':hover')) show(td);
    }, cfg.delayMs);
  }, true);

  document.addEventListener('mousemove', (e) => {
    if (!current) return;
    lastPoint = { x: e.clientX, y: e.clientY };
    placePanel();
  }, { capture: true, passive: true });

  // Leaving the page entirely (e.g. straight out of the window) fires no mouseover.
  document.addEventListener('mouseout', (e) => {
    if (current && !e.relatedTarget) hide();
  }, true);

  for (const type of ['mousedown', 'wheel', 'keydown', 'blur']) {
    window.addEventListener(type, hide, { capture: true, passive: true });
  }
  window.addEventListener('scroll', hide, { capture: true, passive: true });

  // Remove the panel if the hovered row is re-rendered away.
  FK.onDomSettled(() => {
    if (current && !current.isConnected) hide();
  });

  FK.onSettings((s) => {
    cfg = s.thumbZoom;
    if (!cfg.enabled) hide();
  });
})();
