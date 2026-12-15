# Riptide for Autodesk Flow Production Tracking

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/ddlopmhpgmflfnhpkhdjdnbkmgmoagjf?logo=googlechrome&logoColor=white&label=chrome%20web%20store&color=26aab0)](https://chromewebstore.google.com/detail/riptide-for-autodesk-flow/ddlopmhpgmflfnhpkhdjdnbkmgmoagjf)
[![CI](https://github.com/makai-sys/riptide-for-autodesk-flow/actions/workflows/ci.yml/badge.svg)](https://github.com/makai-sys/riptide-for-autodesk-flow/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/makai-sys/riptide-for-autodesk-flow?color=0b345c)](https://github.com/makai-sys/riptide-for-autodesk-flow/releases/latest)
[![Dependencies: none](https://img.shields.io/badge/dependencies-none-2ea44f)](#security-and-supply-chain)
[![Languages: 18](https://img.shields.io/badge/languages-18-26aab0)](#languages)
[![License: Apache 2.0 + Commons Clause](https://img.shields.io/badge/license-Apache%202.0%20%2B%20Commons%20Clause-0b345c)](LICENSE)
[![Made by Makai Systems](https://img.shields.io/badge/made%20by-Makai%20Systems-0b345c)](https://makaisystems.com)

An unofficial Chrome extension that adds quality-of-life features to Autodesk Flow Production Tracking (ShotGrid). Every feature can be switched on or off from the toolbar popup. The full settings page is under **All settings**.

**[Install Riptide from the Chrome Web Store](https://chromewebstore.google.com/detail/riptide-for-autodesk-flow/ddlopmhpgmflfnhpkhdjdnbkmgmoagjf)**. It's free and updates automatically. Brave and Arc install from the Chrome Web Store too, and so does Edge once you allow extensions from other stores.

## Features

### Auto-refresh when idle
Clicks Flow's own **Refresh this Page** button (the browser page isn't reloaded) once the interval has passed **and** you've been idle. It holds off while you:

- move the mouse, scroll, type, or hold a mouse button
- have a text field focused, or text selected
- have a Flow menu, dialog, or inline editor open

A pill next to Flow's refresh button shows the countdown, or why a due refresh is waiting (hover it for details). Click the pill to pause that tab only.

### Change highlights
After any refresh (automatic or manual), cells that changed are tinted. Hover one to see its old value. New rows get a green edge. When you're away from the tab, the title shows how many rows changed, e.g. `(3) Versions : test`. Hovering a highlighted row marks it as seen.

### Desktop notifications
Get a system notification when a refresh finds status changes, new rows, or (optionally) any change. Click the notification to jump to the tab. While notifications are on, Flow tabs keep refreshing in the background. By default you're only notified when you're not looking at the tab; otherwise the change shows as a message on the page.

Only changes made by other people (or in another tab) show up, since your own edits are already on screen before the refresh. **Send a test notification** on the settings page (or in the palette) checks that your system lets the browser show notifications. On a Mac, see System Settings → Notifications → Google Chrome.

### Command palette — `⌘K` / `Ctrl+K`
- `shot 1240`, `v 7290`, `task 55`, `page 6267` → open that entity directly
- type part of a name → rows on the current page, recent pages, projects
- every command below, plus **Search Flow for …** (fills Flow's site search)

### Copy helpers
From the palette, copy the selected rows (or all rows if none are selected) in one of these formats:
- for spreadsheets (TSV)
- CSV
- a Markdown table
- IDs
- links
- names with links

`Shift+C` copies for spreadsheets. **Option/Alt-click** any cell to copy just that value.

### Keyboard shortcuts
On grid pages, while you're not typing in a field:

| Key | Action |
| --- | --- |
| `J` / `K` | move the row cursor down / up |
| `X` | select or deselect the cursor row |
| `O` / `Enter` | open the cursor row (`Shift` for a new tab) |
| `Y` | copy the cursor row's link |
| `Shift+C` | copy selected rows for spreadsheets |
| `R` | refresh page data |
| `/` | focus the page's search box |
| `?` | show all shortcuts |

### Row highlighting rules
Tint rows or single cells that match rules like *Status is rev* or *Artist is me*.

- The column is the name shown in the grid header.
- Status values match by name or code.
- "is me" uses your Flow name, which is detected automatically. You can override it in settings.

### Thumbnail preview
Hover a grid thumbnail to see it larger. It loads Flow's full-resolution thumbnail when one exists. Move the pointer across the thumbnail to scrub through the version, the way Flow's own grid thumbnails do. Scrubbing uses Flow's filmstrip of the movie, so frames are smaller than the still. You can turn scrubbing off in settings.

### Download button in the player
Adds a download button next to the gear in Flow's media player. One click saves the version's source file (the file the gear menu's **View source file** opens in a new tab) to your Downloads folder. It's also in the palette as **Download source file** while a player is open.

- It only appears if Flow lets your account download media. It uses Flow's own permission check, the same one that shows or hides **View source file**.
- The first time you use it, Riptide opens its settings page to ask for the browser's permission to manage downloads. The file you clicked is saved as soon as you allow it.
- Flow's file links expire after a while. If one has, reopen the version and click again.

### Note snippets
Type `;;` plus a key in any Flow text field (e.g. `;;ok`) and it expands into the snippet text. You can also insert a snippet from the palette. Placeholders: `{date}`, `{time}`, `{me}`.

## Languages

The extension follows your browser's language: English, Spanish, Portuguese (Brazil), French, Italian, German, Polish, Russian, Turkish, Japanese, Korean, Chinese (Simplified and Traditional), Hindi, Tamil, Telugu, Arabic, and Thai. Arabic pages are laid out right to left.

To use a different language from your browser's, open **All settings** and choose one from **Language** at the top of the page. The extension's own pages and everything it adds to Flow switch straight away. Chrome's extensions list and the Web Store keep showing the name and description in the browser's language, because browsers don't let an extension change those.

The translations haven't all been reviewed by native speakers yet. If something reads wrong, please open an issue or a pull request (see [Translations](#translations)).

## Install

### From the Chrome Web Store (recommended)
Open [Riptide on the Chrome Web Store](https://chromewebstore.google.com/detail/riptide-for-autodesk-flow/ddlopmhpgmflfnhpkhdjdnbkmgmoagjf) and click **Add to Chrome**. Updates install automatically. Reload any Flow tabs that are already open.

### From a release
For testing a specific version, or for Firefox. Download a build from [Releases](https://github.com/makai-sys/riptide-for-autodesk-flow/releases).

- **Chrome, Edge, Brave, Arc:**
  1. Unzip `riptide-chrome-<version>.zip`.
  2. Open `chrome://extensions` and turn on **Developer mode**.
  3. Click **Load unpacked** and choose the unzipped folder.

  Don't keep both this and the Web Store version installed: they'd both run on Flow pages.
- **Firefox** (140 or later, or 142 or later on Android): the `.xpi` isn't signed by Mozilla yet. Load it from `about:debugging` → **This Firefox** → **Load Temporary Add-on**. It stays until Firefox restarts.

Reload any Flow tabs that are already open.

### From source
1. Clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the repo folder.

After you edit the code, click the reload icon on the extension's card, then reload the Flow tab.

## Layout

```
manifest.json
_locales/<language>/messages.json every user-facing string, one file per language (English is the source)
icons/
src/shared/i18n.js                translation helpers (flowkitT, flowkitPlural, flowkitLocalize) and the language list
src/shared/defaults.js            default settings for every feature (content scripts, popup, options)
src/background.js                 service worker: desktop notifications, opening settings, loading a picked language
src/content/core.js               event bus, settings hub, DOM-settled observer, commands, toasts, shadow-DOM UI host
src/content/grid.js               reads Flow's grid: rows, columns, cell values, selection, snapshots
src/content/features/*.js         one file per feature
src/content/page/flow-media.js    runs in the page's own world: reads the player's source file for the download button
src/content/content.css           in-page styles (highlights, rules, row cursor, pill)
src/popup/                        toolbar popup: feature switches and auto-refresh timing
src/options/                      full settings page, including the rule and snippet editors
scripts/build.sh                  builds dist/ for Chrome, Edge, and Firefox (generates the Firefox manifest)
scripts/pack-crx.mjs              signs a Chrome .crx without dependencies
scripts/check-locales.mjs         checks every translation against English (run by build.sh)
.github/workflows/ci.yml          checks every push and pull request
.github/workflows/release.yml     manual release to GitHub Releases
```

To add a feature:
1. Create a file in `src/content/features/`.
2. Add its defaults to `defaults.js`.
3. List the file in `manifest.json`.
4. Register any palette commands with `FlowKit.commands.register(...)`.
5. Re-mark the grid from `FlowKit.onDomSettled(...)`.
6. Put user-facing text in `_locales/en/messages.json` and use it with `flowkitT('key')` (or `data-i18n="key"` in the popup and settings pages). Add the same keys to the other languages; `scripts/check-locales.mjs` lists any that are missing.

Debug logging: in the Flow tab's DevTools console, choose **Riptide** in the context dropdown and run `FlowKit.debug = true`.

## Notes

- Everything runs in your browser. The extension makes no API calls of its own and only reads what Flow already shows on the page.
- It reads your name and project list from the data Flow embeds in each page. It never reads or stores the access token that data also contains.
- The download button needs to ask Flow's player which file it's showing, which only Flow's own JavaScript knows. A small script (`src/content/page/flow-media.js`) runs in the page for this. It answers only that question, applies Flow's own download permission, and keeps nothing.
- It targets Flow's classic grid (`.sgw_new_grid`).

## Contributing

Issues and pull requests are welcome. When reporting a bug, please leave out anything confidential from your Flow site.

1. Load the repo unpacked (see [From source](#from-source)) and try your change on a real Flow page.
2. Start any new source file with the copyright header the other files use.
3. Run `scripts/build.sh` to check the Chrome, Edge, and Firefox builds. It needs `node`, `jq`, `zip`, and `rsync`, and writes to `dist/`. Please don't add dependencies (see [Security and supply chain](#security-and-supply-chain)).
4. Open a pull request. CI checks syntax and translations, builds all three targets, and runs Mozilla's add-on linter.

### Translations

Each language is one file, `_locales/<language>/messages.json`. To fix a translation, edit its `"message"`; the `"description"` next to it explains where the text appears. To add a language, copy `_locales/en/` to a new folder named with a [Chrome locale code](https://developer.chrome.com/docs/extensions/reference/api/i18n#locales), translate the messages, and add the language to `FLOWKIT_LANGUAGES` in `src/shared/i18n.js` so it appears in the settings page's language list.

- Keep `$NAME$` placeholders, HTML tags, `{date}`-style placeholders, and symbols like ↻ and ⇧. You can move placeholders within the sentence.
- Messages ending in `_one` and `_other` are plural forms. Add the other forms your language uses (`_zero`, `_two`, `_few`, `_many`) as extra keys. The extension picks one with the browser's plural rules and falls back to `_other`.
- `extDescription` must be 132 characters or fewer for the Chrome Web Store.
- Run `node scripts/check-locales.mjs` to check your file.

## Releasing

Set `"version"` in `manifest.json`, then run the **Build and Release** workflow from the Actions tab with the same version. (Left empty, it uses `1.<run number>`.) The workflow:

1. builds the Chrome, Edge, and Firefox packages
2. lints the Firefox build
3. creates a GitHub release named `v<version>` with the packages attached

It doesn't publish to the extension stores; **Publish to Stores** does that (below).

One optional repository secret adds a signed package:

| Secret | Adds |
| --- | --- |
| `CRX_PRIVATE_KEY` | A signed Chrome `.crx`. The key fixes the extension ID, so create it once (`openssl genrsa -out riptide.pem 2048`), store its contents as this secret, keep a copy somewhere safe, and never commit it. |

The Firefox `.xpi` in a release is always unsigned. Mozilla signs the version when it's submitted to the listing on addons.mozilla.org. (Signing it separately as "unlisted" would use up the version number, which AMO doesn't allow twice.)

To pack a `.crx` locally: `node scripts/pack-crx.mjs dist/extension-chrome-<version>.zip <key.pem> out.crx`.

## Publishing to the stores

After a release exists, run the **Publish to Stores** workflow from the Actions tab with its version (e.g. `1.11`). It downloads that release's Chrome `.zip` and Firefox `.xpi`, checks that both manifests say that version, and then:

- **Chrome Web Store:** uploads the package and submits it for review (Chrome Web Store API v2). It stops if an earlier submission is still pending.
- **addons.mozilla.org:** uploads the package to the listed channel, waits for Mozilla's validator, and creates the version, which goes into Mozilla's review (AMO API v5).

Each store goes live after its review. Pick `check` as the mode to test the credentials without submitting anything (it signs in and prints the current store versions). You can also turn either store off for a run.

The calls are in `scripts/publish-stores.mjs`, which uses only Node's built-ins: no npm packages and no third-party actions handle the credentials.

### Setup

The workflow runs in a GitHub environment called `stores` (Settings → Environments). It's limited to protected branches (`main`), and each run waits for a maintainer to approve it, so no other branch, pull request, or workflow can read these values.

| Name | Kind | Value |
| --- | --- | --- |
| `CHROME_EXTENSION_ID` | variable | `ddlopmhpgmflfnhpkhdjdnbkmgmoagjf` |
| `CHROME_PUBLISHER_ID` | variable | From the Chrome Web Store Developer Dashboard, **Account** (publisher) settings. |
| `CHROME_CLIENT_ID`, `CHROME_CLIENT_SECRET` | secrets | A Google Cloud OAuth client (type **Web application**) in a project with the **Chrome Web Store API** enabled. Add `https://developers.google.com/oauthplayground` as an authorized redirect URI. |
| `CHROME_REFRESH_TOKEN` | secret | In the [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/): gear icon → **Use your own OAuth credentials** (enter the client ID and secret, access type **Offline**), authorize the scope `https://www.googleapis.com/auth/chromewebstore` with the Google account that owns the store listing, then **Exchange authorization code for tokens**. If the OAuth consent screen is left in **Testing**, Google expires the token after 7 days, so publish the consent screen (it can stay unverified). |
| `AMO_ADDON_ID` | variable | `riptide@makaisystems.com` |
| `AMO_API_KEY`, `AMO_API_SECRET` | secrets | The JWT issuer and secret from [addons.mozilla.org/developers/addon/api/key](https://addons.mozilla.org/developers/addon/api/key/), on an account that's an author of the add-on. |

## Security and supply chain

- **No dependencies.** The extension has no libraries, packages, or frameworks, and loads no code from the network. Everything it runs is in `src/`.
- **What it reaches.** It only runs on Flow sites. Apart from its own files, it only talks to the Flow site you're already on: it clicks Flow's own refresh button and loads full-size thumbnails and filmstrips from that site. When you click the player's download button, your browser downloads the file from the address Flow gives for it. It has no servers and no analytics. See [PRIVACY.md](PRIVACY.md).
- **The packages are the source.** `scripts/build.sh` copies the repo's files into the packages as they are, with no minifier or build tool. It only edits `manifest.json` (version and per-browser settings), using `jq`. You can compare a release zip with the repo file by file.
- **CI.** The workflows pin every GitHub Action to a commit SHA, keep no token in the checkout, and give write access only to the final step that creates the release. The one npm package they use, Mozilla's `web-ext`, is pinned to an exact version, installed without install scripts, and only lints the Firefox build. Store credentials are only used by `scripts/publish-stores.mjs` (Node built-ins only) in the approval-gated `stores` environment.

Found a security problem? Please open an issue without the details and ask for a private contact, or use GitHub's private vulnerability reporting if it's enabled.

## License

Riptide is **free to use, modify, and share, but not to sell.** It's licensed under the [Apache License 2.0 with the Commons Clause](LICENSE).

- **You can** install and use it, including at work in a commercial studio. You can also read and change the code, fork it, and share your changes, as long as you keep the [LICENSE](LICENSE) and [NOTICE](NOTICE) files with it and note what you changed.
- **You can't** sell it. That means charging for the extension, or for a product or service whose value comes entirely or mostly from it. This includes paid hosting or paid support built around it.

Because of the no-selling condition, this is "source-available" software, not open source in the OSI sense.

By submitting a pull request, you agree that your contribution is licensed under these same terms.

**Name and logo.** The license covers the code only, not the "Riptide" name or icon. If you share your own version, give it a different name and icon so nobody mistakes it for this project.

Riptide is an independent project. It isn't affiliated with or endorsed by Autodesk, Inc. Autodesk, Flow, Flow Production Tracking, and ShotGrid are trademarks of Autodesk, Inc.
