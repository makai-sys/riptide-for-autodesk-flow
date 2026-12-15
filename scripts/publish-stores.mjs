#!/usr/bin/env node
// Submits a built package to the Chrome Web Store or addons.mozilla.org.
//
//   node scripts/publish-stores.mjs chrome  <package.zip> <version> [check|submit]
//   node scripts/publish-stores.mjs firefox <package.xpi> <version> [check|submit]
//
// "check" (the default) only signs in and reads the item's current state, so you can
// test the credentials without submitting anything. "submit" uploads the package and
// sends it for the store's review.
//
// Supply chain: this file uses nothing but Node's built-ins (fetch, FormData, crypto),
// and only talks to the hosts below. Credentials come from environment variables and
// are never printed.
//
// Chrome:  CHROME_CLIENT_ID, CHROME_CLIENT_SECRET, CHROME_REFRESH_TOKEN,
//          CHROME_PUBLISHER_ID, CHROME_EXTENSION_ID
//          (Chrome Web Store API v2: developer.chrome.com/docs/webstore/using-api)
// Firefox: AMO_API_KEY, AMO_API_SECRET, AMO_ADDON_ID (the add-on's gecko ID)
//          (AMO API v5: mozilla.github.io/addons-server/topics/api/addons.html)
// Optional: RELEASE_NOTES (Firefox only; shown on the version's AMO page)

import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CWS = 'https://chromewebstore.googleapis.com';
const AMO = 'https://addons.mozilla.org/api/v5';

const [store, file, version, mode = 'check'] = process.argv.slice(2);
if (!['chrome', 'firefox'].includes(store) || !file || !version || !['check', 'submit'].includes(mode)) {
  console.error('Usage: node scripts/publish-stores.mjs <chrome|firefox> <package> <version> [check|submit]');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function need(...names) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) fail(`Missing settings: ${missing.join(', ')}. See README "Publishing to the stores".`);
  return names.map((n) => process.env[n]);
}

function fail(message) {
  console.log(`::error::${message}`);
  process.exit(1);
}

// fetch with a timeout, returning the parsed JSON (or text) and failing on HTTP errors.
async function call(what, url, options = {}, { okStatuses = [] } = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(120_000) });
  const text = await res.text();
  let body = text;
  try { body = text ? JSON.parse(text) : {}; } catch { /* not JSON */ }
  if (!res.ok && !okStatuses.includes(res.status)) {
    fail(`${what} failed (HTTP ${res.status}): ${typeof body === 'string' ? body.slice(0, 2000) : JSON.stringify(body).slice(0, 2000)}`);
  }
  return { status: res.status, body };
}

// ---------------------------------------------------------------- Chrome Web Store

async function chrome() {
  const [clientId, clientSecret, refreshToken, publisherId, extensionId] = need(
    'CHROME_CLIENT_ID', 'CHROME_CLIENT_SECRET', 'CHROME_REFRESH_TOKEN', 'CHROME_PUBLISHER_ID', 'CHROME_EXTENSION_ID',
  );
  for (const [name, value] of [['CHROME_PUBLISHER_ID', publisherId], ['CHROME_EXTENSION_ID', extensionId]]) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) fail(`${name} has unexpected characters.`);
  }

  const { body: token } = await call('Google sign-in', GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token',
    }),
  });
  const auth = { Authorization: `Bearer ${token.access_token}` };
  const item = `publishers/${publisherId}/items/${extensionId}`;

  const status = async () => (await call('Reading the item status', `${CWS}/v2/${item}:fetchStatus`, { headers: auth })).body;
  const before = await status();
  const live = before.publishedItemRevisionStatus?.distributionChannels?.map((c) => c.crxVersion).join(', ') || 'none';
  const pending = before.submittedItemRevisionStatus;
  console.log(`Chrome Web Store item ${extensionId}: published version ${live}.`);
  if (pending) {
    const v = pending.distributionChannels?.map((c) => c.crxVersion).join(', ') || '?';
    console.log(`A submission is already waiting (${pending.state || 'state unknown'}, version ${v}).`);
  }
  if (before.takenDown) fail('The item is taken down; fix that in the dashboard first.');
  if (mode === 'check') return console.log('Credentials work. Nothing was submitted (check mode).');
  if (pending) {
    fail('Another submission is still pending. Wait for it, or cancel it in the Developer Dashboard, then run this again.');
  }

  console.log(`Uploading ${basename(file)}...`);
  const { body: upload } = await call('Upload', `${CWS}/upload/v2/${item}:upload`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/zip' },
    body: readFileSync(file),
  });
  let state = upload.uploadState;
  let uploaded = upload.crxVersion;
  for (let i = 0; state === 'IN_PROGRESS' && i < 60; i++) {
    await sleep(5000);
    state = (await status()).lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED') fail(`Upload ended in state ${state}: ${JSON.stringify(upload)}`);
  if (uploaded && uploaded !== version) fail(`The store read version ${uploaded} from the package, expected ${version}.`);
  console.log(`Uploaded version ${uploaded || version}.`);

  const { body: published } = await call('Submitting for review', `${CWS}/v2/${item}:publish`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ publishType: 'DEFAULT_PUBLISH' }),
  });
  for (const w of published.warningInfo?.warnings || []) console.log(`::warning::Chrome Web Store: ${w.reason}: ${w.description}`);
  console.log(`Submitted. State: ${published.state}. It goes live after Google's review.`);
}

// ---------------------------------------------------------------- addons.mozilla.org

function amoAuth(key, secret) {
  // AMO wants a fresh HS256 JWT per request, valid for at most five minutes.
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: key, jti: randomUUID(), iat, exp: iat + 60 })}`;
  const sig = createHmac('sha256', secret).update(head).digest('base64url');
  return { Authorization: `JWT ${head}.${sig}` };
}

async function firefox() {
  const [key, secret, addonId] = need('AMO_API_KEY', 'AMO_API_SECRET', 'AMO_ADDON_ID');
  const addon = encodeURIComponent(addonId);

  const { body: info } = await call('Reading the add-on', `${AMO}/addons/addon/${addon}/`, { headers: amoAuth(key, secret) });
  console.log(`addons.mozilla.org: "${info.name?.['en-US'] || info.slug}", status ${info.status}, current version ${info.current_version?.version || 'none'}.`);
  if (mode === 'check') return console.log('Credentials work. Nothing was submitted (check mode).');

  console.log(`Uploading ${basename(file)} to the listed channel...`);
  const form = new FormData();
  form.append('upload', new Blob([readFileSync(file)], { type: 'application/zip' }), basename(file));
  form.append('channel', 'listed');
  let { body: upload } = await call('Upload', `${AMO}/addons/upload/`, { method: 'POST', headers: amoAuth(key, secret), body: form });

  for (let i = 0; !upload.processed && i < 120; i++) {
    await sleep(5000);
    ({ body: upload } = await call('Checking the upload', `${AMO}/addons/upload/${upload.uuid}/`, { headers: amoAuth(key, secret) }));
  }
  if (!upload.processed) fail('Mozilla did not finish validating the upload within 10 minutes.');
  const messages = upload.validation?.messages || [];
  for (const m of messages.filter((x) => x.type === 'warning')) console.log(`::warning::AMO validator: ${m.message}`);
  if (!upload.valid) {
    for (const m of messages.filter((x) => x.type === 'error')) console.log(`::error::AMO validator: ${m.message}`);
    fail('The package did not pass Mozilla\'s validation.');
  }
  if (upload.version && upload.version !== version) fail(`Mozilla read version ${upload.version} from the package, expected ${version}.`);

  const notes = process.env.RELEASE_NOTES?.trim();
  const { body: created } = await call('Creating the version', `${AMO}/addons/addon/${addon}/versions/`, {
    method: 'POST',
    headers: { ...amoAuth(key, secret), 'Content-Type': 'application/json' },
    body: JSON.stringify({ upload: upload.uuid, ...(notes ? { release_notes: { 'en-US': notes } } : {}) }),
  });
  console.log(`Submitted version ${created.version || version}. It goes live after Mozilla's review.`);
}

await (store === 'chrome' ? chrome() : firefox());
