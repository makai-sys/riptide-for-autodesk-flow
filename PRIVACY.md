# Riptide privacy policy

*Last updated: December 4, 2026*

Riptide is a browser extension made by Makai Systems LLC. It adds features to Autodesk Flow Production Tracking (ShotGrid) pages in your browser. This policy explains what the extension does with your information.

## The short version

Riptide does not collect, send, sell, or share any of your data. Everything it does happens inside your own browser. It has no servers, no analytics, and no tracking.

## What the extension reads

The extension only runs on Flow sites (`*.shotgrid.autodesk.com` and `*.shotgunstudio.com`). On those pages it reads what Flow already shows you, such as the rows and columns in a grid, thumbnails, and page titles. It does this to provide its features: highlighting changes, copying rows, previewing thumbnails, and so on. It also reads your display name and your project list from the data Flow includes in the page. These are used for "is me" highlighting rules and for jumping to projects.

The extension never reads or stores your Flow password, session cookies, or access tokens.

## What the extension stores

The extension stores the following in your browser's extension storage:

- **Your settings**, highlighting rules, and note snippets. Chrome may sync these across your own signed-in browsers through Chrome Sync.
- **A list of recently visited Flow pages** (page titles and addresses), for the command palette. You can clear it from the palette with "Clear recent pages list".
- **Your Flow display name**, for "is me" rules.

This data stays in your browser profile. Removing the extension deletes it.

## What the extension sends

Nothing. Riptide makes no network requests of its own, except to load full-size thumbnails from the Flow site you're already signed in to. Desktop notifications, if you turn them on, are shown by your own operating system and aren't sent anywhere.

## Permissions

| Permission | Why |
| --- | --- |
| Access to Flow sites | The extension's features only run on Flow pages. |
| `storage` | Saves your settings, rules, snippets, and recent pages. |
| `notifications` | Shows optional desktop alerts when a refresh finds changes. |
| `clipboardWrite` | Copies rows and cells when you ask it to. |

## Changes

If this policy changes, the new version will be posted at this address with a new date.

## Contact

Questions? Open an issue at [github.com/makai-sys/riptide-for-autodesk-flow/issues](https://github.com/makai-sys/riptide-for-autodesk-flow/issues).

Riptide is not affiliated with or endorsed by Autodesk, Inc.
