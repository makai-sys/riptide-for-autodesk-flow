#!/usr/bin/env bash
# Riptide
# Copyright 2026 Makai Systems LLC (https://makaisystems.com)
# Authored by Michael Oliver
# Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
#
# Builds store-ready zips for Chrome, Edge, and Firefox.
#
#   scripts/build.sh [version] [--no-minify]
#
# Output:
#   dist/chrome/ dist/edge/ dist/firefox/          unpacked builds (load these to test)
#   dist/extension-{chrome,edge,firefox}-VERSION.zip
#
# The version defaults to the one in manifest.json. CI passes 1.<run number>.
set -euo pipefail

cd "$(dirname "$0")/.."

VERSION=""
MINIFY=1
for arg in "$@"; do
  if [[ "$arg" == "--no-minify" ]]; then
    MINIFY=0
  else
    VERSION="$arg"
  fi
done
VERSION="${VERSION:-$(jq -r .version manifest.json)}"

# Everything the extension ships. Anything not listed here stays out of the zips.
SHIP=(manifest.json _locales icons src LICENSE NOTICE)

# Firefox-only manifest settings. The rest of the manifest is shared with Chrome.
GECKO_ID="riptide@makaisystems.com"
GECKO_MIN_VERSION="128.0"

# Translations: every language has every message, and the name and description
# fit the Chrome Web Store limits (uploads fail otherwise).
node scripts/check-locales.mjs

rm -rf dist
mkdir -p dist/chrome dist/edge dist/firefox

for target in chrome edge firefox; do
  rsync -a --exclude .DS_Store "${SHIP[@]}" "dist/$target/"
done

if [[ "$MINIFY" == 1 ]]; then
  UGLIFY="uglifyjs"
  command -v uglifyjs >/dev/null || UGLIFY="npx --yes uglify-js"
  # Top-level names are left alone: the content scripts share globals across files.
  # --comments keeps the /*! copyright header at the top of each file and drops other comments.
  find dist -name '*.js' -print0 | while IFS= read -r -d '' f; do
    $UGLIFY --compress --mangle --comments '/^!/' -o "$f" -- "$f"
  done
fi

edit_manifest() { # file, jq filter, extra jq args...
  local file="$1" filter="$2"
  shift 2
  local tmp
  tmp="$(mktemp)"
  jq "$@" "$filter" "$file" > "$tmp" && mv "$tmp" "$file"
}

# Chrome
edit_manifest dist/chrome/manifest.json '.version = $v' --arg v "$VERSION"

# Edge: Chrome's manifest, without the Chrome Web Store "key" (Edge rejects it).
edit_manifest dist/edge/manifest.json 'del(.key) | .version = $v' --arg v "$VERSION"

# Firefox: background page instead of a service worker, options_ui instead of
# options_page, and the add-on ID.
edit_manifest dist/firefox/manifest.json '
  del(.key)
  | .version = $v
  | .background = { scripts: [.background.service_worker] }
  | .options_ui = { page: .options_page, open_in_tab: true }
  | del(.options_page)
  | .browser_specific_settings = {
      gecko: {
        id: $id,
        strict_min_version: $min,
        data_collection_permissions: { required: ["none"] }
      }
    }
' --arg v "$VERSION" --arg id "$GECKO_ID" --arg min "$GECKO_MIN_VERSION"

for target in chrome edge firefox; do
  (cd "dist/$target" && zip -r -q -X "../extension-$target-$VERSION.zip" .)
done

echo "Built version $VERSION:"
ls -1 dist/*.zip
