/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Makai Systems credit on the popup and settings page.

var FLOWKIT_BRAND_URL = 'https://makaisystems.com/?utm_source=riptide&utm_medium=extension';

// Fills [data-brand] elements with "Free extension by [logo] Makai Systems" in the user's
// language, the company name linking to the website, and points [data-brand-href] links
// at the website.
function flowkitBrand(root = document) {
  for (const el of root.querySelectorAll('[data-brand]')) {
    const link = document.createElement('a');
    link.className = 'brand-link';
    link.href = FLOWKIT_BRAND_URL;
    link.target = '_blank';
    link.rel = 'noopener';
    const logo = document.createElement('img');
    logo.src = '../../icons/makai-mark.png';
    logo.alt = '';
    link.append(logo, 'Makai Systems');
    const marker = '\u0001';
    const [before, after = ''] = flowkitT('freeExtensionBy', marker).split(marker);
    el.replaceChildren(before, link, after);
  }
  for (const a of root.querySelectorAll('[data-brand-href]')) {
    a.href = FLOWKIT_BRAND_URL;
    a.target = '_blank';
    a.rel = 'noopener';
  }
}
