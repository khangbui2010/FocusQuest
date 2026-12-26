#!/usr/bin/env node
/**
 * Verifies hosted Tier B ambience assets against ambience.json (P9.2).
 * Uses only Node.js >= 22 built-ins. Zero external dependencies.
 *
 * Usage:
 *   npm run verify:ambience
 *   node scripts/verify-ambience-assets.mjs --base https://example.com/ambience/v1/
 */

import { createHash } from 'node:crypto';

const DEFAULT_BASE_URL =
  'https://khangbui2010.github.io/FocusQuest-LOFI-archive/ambience/v1/';
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_ASSET_BYTES = 2 * 1024 * 1024;
const MAX_DECODED_SECONDS = 120;
const SAFE_RELATIVE_OGG_RE = /^[a-z0-9._-]+\.ogg$/;
const SHA256_RE = /^[0-9a-f]{64}$/i;

function parseArgs(argv) {
  let baseUrl = DEFAULT_BASE_URL;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) {
      baseUrl = argv[i + 1];
      i++;
    } else if (arg.startsWith('--base=')) {
      baseUrl = arg.slice('--base='.length);
    }
  }
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function fmtBytes(bytes) {
  return `${bytes} B (${(bytes / 1024).toFixed(1)} KiB)`;
}

async function main() {
  const baseUrl = parseArgs(process.argv.slice(2));
  const manifestUrl = `${baseUrl}ambience.json`;

  console.log(`Verifying ambience manifest: ${manifestUrl}`);
  let manifestRes;
  try {
    manifestRes = await fetch(manifestUrl, { cache: 'no-store' });
  } catch (err) {
    console.error(`FAIL manifest fetch: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
  if (!manifestRes.ok) {
    console.error(`FAIL manifest HTTP ${manifestRes.status} ${manifestRes.statusText}`);
    process.exit(1);
  }

  const manifestBuf = Buffer.from(await manifestRes.arrayBuffer());
  if (manifestBuf.byteLength > MAX_MANIFEST_BYTES) {
    console.error(`FAIL manifest too large: ${fmtBytes(manifestBuf.byteLength)} > ${MAX_MANIFEST_BYTES} B`);
    process.exit(1);
  }

  let manifest;
  try {
    manifest = JSON.parse(manifestBuf.toString('utf8'));
  } catch (err) {
    console.error(`FAIL manifest JSON parse: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  if (manifest?.schemaVersion !== 1 || typeof manifest?.assetVersion !== 'string' || !Array.isArray(manifest?.channels)) {
    console.error('FAIL manifest schema invalid (expected schemaVersion: 1, assetVersion, channels[])');
    process.exit(1);
  }

  console.log(`Manifest OK — schemaVersion=1 assetVersion=${manifest.assetVersion} channels=${manifest.channels.length}\n`);
  console.log('Channel       | File                 | Status | Expected Size | Actual Size   | Note');
  console.log('--------------+----------------------+--------+---------------+---------------+-------------------------');

  let failures = 0;

  for (const ch of manifest.channels) {
    const id = String(ch?.id ?? '?').padEnd(13);
    const file = String(ch?.file ?? '?');
    const fileCol = file.padEnd(20);
    const expectedBytes = Number(ch?.bytes ?? 0);
    const expectedHash = String(ch?.sha256 ?? '').toLowerCase();

    if (!SAFE_RELATIVE_OGG_RE.test(file) || file.includes('..')) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | unsafe filename`);
      failures++;
      continue;
    }
    if (ch?.codec !== 'ogg-opus') {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | unsupported codec`);
      failures++;
      continue;
    }
    if (expectedBytes <= 0 || expectedBytes > MAX_ASSET_BYTES) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | bytes out of range`);
      failures++;
      continue;
    }
    if (!SHA256_RE.test(expectedHash)) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | invalid sha256 format`);
      failures++;
      continue;
    }
    if (Number(ch?.fileDurationSec ?? 0) > MAX_DECODED_SECONDS) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | duration > ${MAX_DECODED_SECONDS}s`);
      failures++;
      continue;
    }
    if (Array.isArray(ch?.layers) && ch.layers.length >= 2) {
      const loopDur = Number(ch.loopEndSec) - Number(ch.loopStartSec);
      if (loopDur < 30) {
        const rateSet = new Set(ch.layers.map((l) => Math.round(Number(l.rate) * 10000)));
        if (rateSet.size < ch.layers.length) {
          console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | duplicate layer rates (<30s)`);
          failures++;
          continue;
        }
      }
    }

    const assetUrl = `${baseUrl}${file}`;
    let res;
    try {
      res = await fetch(assetUrl, { cache: 'no-store' });
    } catch (err) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | fetch error`);
      failures++;
      continue;
    }
    if (!res.ok) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | -             | HTTP ${res.status}`);
      failures++;
      continue;
    }

    const buf = Buffer.from(await res.arrayBuffer());
    const actualBytes = buf.byteLength;
    const actualHash = sha256Hex(buf);

    if (actualBytes !== expectedBytes) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | ${String(actualBytes).padEnd(13)} | byte mismatch`);
      failures++;
      continue;
    }
    if (actualHash !== expectedHash) {
      console.log(`${id} | ${fileCol} | FAIL   | ${String(expectedBytes).padEnd(13)} | ${String(actualBytes).padEnd(13)} | sha256 mismatch`);
      failures++;
      continue;
    }

    console.log(`${id} | ${fileCol} | OK     | ${String(expectedBytes).padEnd(13)} | ${String(actualBytes).padEnd(13)} | sha256 verified`);
  }

  console.log('');
  if (failures > 0) {
    console.error(`FAIL: ${failures} asset(s) failed verification.`);
    process.exit(1);
  }
  console.log(`PASS: All ${manifest.channels.length} asset(s) verified successfully.`);
}

main().catch((err) => {
  console.error('FAIL unexpected error:', err);
  process.exit(1);
});
