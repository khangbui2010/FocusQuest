#!/usr/bin/env node
/**
 * Generate an RSA-2048 key pair locally for a stable unpacked Chrome Extension ID (P8.18 Part C).
 * Uses Node.js built-in `node:crypto` only — zero external dependencies.
 *
 * SECURITY:
 * - Saves the private key ONLY into `keys/extension-key.pem` (gitignored).
 * - NEVER commit `keys/` or `*.pem`.
 * - For Chrome Web Store submission later, REMOVE `key` from `manifest.json`.
 *
 * Usage:
 *   node scripts/generate-extension-key.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Derives the 32-character Chrome extension ID (`a`–`p`) from a DER-encoded SPKI public key.
 */
export function deriveExtensionIdFromDerPublicKey(spkiDerBuffer) {
  const hashHex = crypto.createHash('sha256').update(spkiDerBuffer).digest('hex').slice(0, 32);
  let id = '';
  for (const ch of hashHex) {
    const nibble = Number.parseInt(ch, 16);
    id += String.fromCharCode('a'.charCodeAt(0) + nibble);
  }
  return id;
}

export function generateExtensionKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicExponent: 0x10001,
  });

  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const pkcs8Pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const publicKeyBase64 = spkiDer.toString('base64');
  const extensionId = deriveExtensionIdFromDerPublicKey(spkiDer);

  return { publicKeyBase64, extensionId, pkcs8Pem };
}

function main() {
  const keysDir = path.resolve(process.cwd(), 'keys');
  const privateKeyPath = path.join(keysDir, 'extension-key.pem');

  if (fs.existsSync(privateKeyPath) && !process.argv.includes('--force')) {
    console.error(
      `Refusing to overwrite existing private key at ${privateKeyPath}. Pass --force if you intentionally want a new ID.`
    );
    process.exit(1);
  }

  const { publicKeyBase64, extensionId, pkcs8Pem } = generateExtensionKeyPair();
  fs.mkdirSync(keysDir, { recursive: true });
  fs.writeFileSync(privateKeyPath, pkcs8Pem, { encoding: 'utf8', mode: 0o600 });

  console.log('=== Focus Quest Extension Key Generated ===');
  console.log(`Private key saved to: ${privateKeyPath} (GITIGNORED — DO NOT COMMIT)`);
  console.log('');
  console.log('Derived Chrome Extension ID:');
  console.log(extensionId);
  console.log('');
  console.log('Manifest "key" (base64 DER public key — save to public/extension-key.pub or FQ_EXTENSION_KEY):');
  console.log(publicKeyBase64);
  console.log('');
  console.log('IMPORTANT ORDER FOR EXISTING BETA SAVES:');
  console.log('  1. Export your current save first via Settings -> Backup & Restore.');
  console.log('  2. Put the base64 public key into public/extension-key.pub (or env FQ_EXTENSION_KEY), rebuild, reload.');
  console.log('     Your extension ID will change ONCE to the stable ID above.');
  console.log('  3. Import your exported save back into the extension.');
  console.log('NOTE: Remove "key" from manifest.json before uploading to Chrome Web Store.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main();
}
