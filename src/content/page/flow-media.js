/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Runs in the page's own JavaScript world (manifest "world": "MAIN"), because the
// player and the user's permissions only exist as Flow's JavaScript objects. It
// answers one question from the download feature: "what is the source file of the
// version in this player, and may this user download it?" It makes no requests,
// reads nothing else, and keeps nothing.
//
// Protocol (strings only, so it works the same in every browser):
//   content script -> document 'flowkit:media-query'  detail: JSON {id}
//   this script    -> document 'flowkit:media-answer' detail: JSON {id, allowed, url}
// id is the value of the data-flowkit-media attribute on an element inside the player.
(() => {
  'use strict';

  if (window.__flowkitMedia) return;
  window.__flowkitMedia = true;

  // The same checks Flow makes before showing "View source file" in the player's menu.
  function allowed() {
    try {
      const user = SG.globals.current_user;
      if (!user || !user.can_see_media_download_links) return false;
      const schema = SG.schema;
      if (schema && typeof schema.can_see_field === 'function' && !schema.can_see_field('Version', 'sg_uploaded_movie')) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  // Every live Flow component, found from the widget registry.
  function components() {
    const out = [];
    const seen = new Set();
    const walk = (c, depth) => {
      if (!c || typeof c !== 'object' || seen.has(c) || depth > 60) return;
      seen.add(c);
      out.push(c);
      for (const sub of c.__subcomponents__ || []) walk(sub, depth + 1);
    };
    try {
      const all = SG.Widget.__instances__ || {};
      for (const key of Object.keys(all)) walk(all[key], 0);
    } catch {
      // Not a page with widgets.
    }
    return out;
  }

  // The player whose controls contain el: the controller component that owns them
  // holds the player.
  function playerFor(el) {
    let fallback = null;
    for (const c of components()) {
      const dom = c.container && c.container.dom;
      if (c.player && typeof c.player.get_source_file_url === 'function' && dom && dom.contains(el)) {
        return c.player;
      }
      if (!fallback && typeof c.get_source_file_url === 'function' && dom && dom.getClientRects().length) {
        fallback = c;
      }
    }
    return fallback;
  }

  function sourceUrl(el) {
    const player = playerFor(el);
    if (!player) return '';
    try {
      const url = player.get_source_file_url();
      return url ? new URL(url, location.origin).href : '';
    } catch {
      return '';
    }
  }

  document.addEventListener('flowkit:media-query', (e) => {
    let id = '';
    try {
      id = String(JSON.parse(e.detail).id || '');
    } catch {
      return;
    }
    const el = id && document.querySelector(`[data-flowkit-media="${CSS.escape(id)}"]`);
    if (!el) return;
    const ok = allowed();
    const answer = { id, allowed: ok, url: ok ? sourceUrl(el) : '' };
    document.dispatchEvent(new CustomEvent('flowkit:media-answer', { detail: JSON.stringify(answer) }));
  });
})();
