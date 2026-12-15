/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Hover a thumbnail in the grid to see it bigger. Shows the grid's own thumbnail
// right away, then swaps in Flow's full-size thumbnail once it loads. Moving across
// the thumbnail scrubs through the version, like Flow's own grid thumbnails: Flow keeps
// a "filmstrip" for each movie, one image holding a row of frames 240px wide.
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
  const filmCache = new Map(); // "Type/id" -> { url, frames, frameH } for a filmstrip that loaded, or false
  const FILM_FRAME_W = 240; // width of one frame in Flow's filmstrips
  let film = null; // the hovered thumbnail's filmstrip once loaded
  let scrubbing = false; // the pointer has moved across the thumbnail since the preview opened
  let startX = 0; // pointer position when the preview opened

  const CSS = `
    .zoom { position: fixed; pointer-events: none; background: #111; border: 1px solid #3a414a; border-radius: 8px;
      box-shadow: 0 16px 48px rgba(0,0,0,.55); overflow: hidden; opacity: 0; transition: opacity .12s; }
    .zoom.show { opacity: 1; }
    /* Always fill the preview width, so tiny thumbnails are scaled up too. */
    .zoom img { display: block; width: 100%; height: auto; max-height: inherit; object-fit: contain; background: #000; }
    .film { display: none; margin: 0 auto; background-color: #000; background-repeat: no-repeat; }
    .zoom.scrub img { display: none; }
    .zoom.scrub .film { display: block; }
    .bar { position: absolute; left: 0; right: 0; top: 0; height: 3px; background: rgba(255,255,255,.15); display: none; }
    .zoom.scrub .bar { display: block; }
    .bar i { display: block; height: 100%; width: 0; background: #26aab0; }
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
    film = null;
    scrubbing = false;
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
    const style = document.createElement('style');
    style.textContent = CSS;
    const box = document.createElement('div');
    box.className = 'zoom';
    const imgEl = document.createElement('img');
    imgEl.alt = '';
    const filmEl = document.createElement('div');
    filmEl.className = 'film';
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.append(document.createElement('i'));
    const cap = document.createElement('div');
    cap.className = 'cap';
    box.append(imgEl, filmEl, bar, cap);
    panel.append(style, box);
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

    // Scrubbing starts once the pointer moves after the preview has opened.
    scrubbing = false;
    startX = lastPoint.x;
    if (cfg.scrub && type && id) loadFilm(td, key);
  }

  // ---- Scrubbing ------------------------------------------------------------

  function loadFilm(td, key) {
    const cached = filmCache.get(key);
    if (cached === false) return;
    if (cached) {
      film = cached;
      return;
    }
    const url = `${location.origin}/thumbnail/filmstrip/${key}`;
    const probe = new Image();
    probe.onload = () => {
      const frames = Math.round(probe.naturalWidth / FILM_FRAME_W);
      // One frame is no movie to scrub through.
      const info = frames > 1 && probe.naturalHeight > 1 ? { url, frames, frameH: probe.naturalHeight } : false;
      filmCache.set(key, info);
      if (current !== td || !info) return;
      film = info;
      if (scrubbing) scrubTo(lastPoint.x);
    };
    probe.onerror = () => filmCache.set(key, false);
    probe.src = url;
  }

  // Shows the frame at the pointer's position across the thumbnail cell.
  function scrubTo(clientX) {
    const box = panel && panel.querySelector('.zoom');
    if (!box || !film || !current) return;
    const rect = current.getBoundingClientRect();
    const fraction = rect.width ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0;
    const frame = Math.min(film.frames - 1, Math.floor(fraction * film.frames));

    const strip = box.querySelector('.film');
    if (!box.classList.contains('scrub')) {
      // Fit one frame inside the preview, keeping its shape.
      const maxH = Math.round(cfg.size * 0.75);
      let w = cfg.size;
      let h = Math.round((w * film.frameH) / FILM_FRAME_W);
      if (h > maxH) {
        h = maxH;
        w = Math.round((h * FILM_FRAME_W) / film.frameH);
      }
      strip.style.width = `${w}px`;
      strip.style.height = `${h}px`;
      strip.style.backgroundImage = `url("${film.url}")`;
      strip.style.backgroundSize = `${film.frames * 100}% 100%`;
      box.classList.add('scrub');
    }
    strip.style.backgroundPosition = `${(frame / (film.frames - 1)) * 100}% 0`;
    box.querySelector('.bar i').style.width = `${((frame + 1) / film.frames) * 100}%`;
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
    // The full-size still stays up until the pointer moves across the thumbnail.
    if (!scrubbing && panel && Math.abs(e.clientX - startX) > 6) scrubbing = true;
    if (scrubbing && film) scrubTo(e.clientX);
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
