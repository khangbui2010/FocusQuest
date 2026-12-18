import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');
const exe = path.join(root, 'qa-artifacts', 'browsers', 'chromium-1259', 'chrome-win64', 'chrome.exe');
const udd = path.join(root, 'qa-artifacts', '.probe-profile9');
fs.rmSync(udd, { recursive: true, force: true });

const ctx = await chromium.launchPersistentContext(udd, {
  executablePath: exe,
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--no-first-run'],
  viewport: { width: 400, height: 600 },
});
await new Promise(r => setTimeout(r, 2500));
let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 10000 }).catch(() => null);
console.log('SW:', ctx.serviceWorkers().map(s => s.url()));
if (sw) {
  const id = new URL(sw.url()).host;
  console.log('id:', id, 'manifest:', JSON.stringify(await sw.evaluate(() => { const m = chrome.runtime.getManifest(); return { name: m.name, version: m.version }; })));
  const p = await ctx.newPage();
  await p.setViewportSize({ width: 400, height: 600 });
  const errors = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  p.on('pageerror', e => errors.push('PAGEERROR ' + e.message.slice(0, 200)));
  await p.goto(`chrome-extension://${id}/index.html`, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 5000));
  console.log('title:', await p.title());
  console.log('body:', (await p.locator('body').innerText()).slice(0, 600).replace(/\n/g, ' | '));
  console.log('errors:', JSON.stringify(errors.slice(0, 8)));
  console.log('storage:', JSON.stringify(await sw.evaluate(async () => Object.keys(await chrome.storage.local.get(null)))));
}
await ctx.close();
