#!/usr/bin/env node
/*!
 * Riptide
 * Copyright 2026 Makai Systems LLC (https://makaisystems.com)
 * Authored by Michael Oliver
 * Licensed under the Apache License 2.0 with the Commons Clause. See LICENSE.
 */
// Packs an extension zip into a signed Chrome .crx (CRX3 format). No dependencies.
//
//   node scripts/pack-crx.mjs <extension.zip> <private-key.pem> <out.crx>
//
// The private key fixes the extension ID, so always sign with the same key.
// Create one with:  openssl genrsa -out riptide.pem 2048
//
// Format (see Chromium components/crx_file/crx3.proto):
//   "Cr24" | uint32le 3 | uint32le header length | CrxFileHeader | zip
//   CrxFileHeader {
//     repeated AsymmetricKeyProof sha256_with_rsa = 2;  // { bytes public_key = 1; bytes signature = 2; }
//     bytes signed_header_data = 10000;                  // SignedData { bytes crx_id = 1; }
//   }
//   signature = RSA-SHA256("CRX3 SignedData\0" | uint32le len(signed_header_data) | signed_header_data | zip)
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [zipPath, keyPath, outPath] = process.argv.slice(2);
if (!zipPath || !keyPath || !outPath) {
  console.error('usage: node scripts/pack-crx.mjs <extension.zip> <private-key.pem> <out.crx>');
  process.exit(2);
}

// Protobuf helpers: only varints and length-delimited fields are needed.
function varint(n) {
  const out = [];
  while (n > 0x7f) {
    out.push((n & 0x7f) | 0x80);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return Buffer.from(out);
}
const field = (number, bytes) => Buffer.concat([varint((number << 3) | 2), varint(bytes.length), bytes]);
const uint32le = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};

const zip = readFileSync(zipPath);
const privateKey = createPrivateKey(readFileSync(keyPath));
const publicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'der' });

const crxId = createHash('sha256').update(publicKey).digest().subarray(0, 16);
const signedHeaderData = field(1, crxId);

const signature = sign(
  'sha256',
  Buffer.concat([Buffer.from('CRX3 SignedData\x00', 'binary'), uint32le(signedHeaderData.length), signedHeaderData, zip]),
  privateKey,
);

const header = Buffer.concat([
  field(2, Buffer.concat([field(1, publicKey), field(2, signature)])),
  field(10000, signedHeaderData),
]);

writeFileSync(outPath, Buffer.concat([Buffer.from('Cr24'), uint32le(3), uint32le(header.length), header, zip]));

// Chrome shows the ID as the hex of crx_id written with the letters a-p.
const extensionId = [...crxId.toString('hex')].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
console.log(`Wrote ${outPath} (extension ID ${extensionId})`);
