import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');
const udd = path.join(root, 'qa-artifacts', '.probe-profile7');
fs.rmSync(udd, { recursive: true, force: true });

const ctx = await chromium.launchPersistentContext(udd, {
  channel: 'chrome',
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--enable-unsafe-extension-debugging', '--no-first-run'],
  viewport: { width: 400, height: 600 },
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
try {
  const res = await cdp.send('Extensions.loadUnpacked', { path: dist });
  console.log('loadUnpacked:', JSON.stringify(res));
} catch (e) {
  console.log('loadUnpacked ERROR:', e.message.split('\n')[0]);
}
await new Promise(r => setTimeout(r, 3000));
let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 10000 }).catch(() => null);
console.log('SW:', sw ? sw.url() : 'NONE');
if (sw) {
  const id = new URL(sw.url()).host;
  console.log('id:', id);
  const p2 = await ctx.newPage();
  await p2.goto(`chrome-extension://${id}/index.html`, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 4000));
  console.log('title:', await p2.title());
  console.log('body:', (await p2.locator('body').innerText()).slice(0, 400).replace(/\n/g, ' | '));
  console.log('storage:', JSON.stringify(await sw.evaluate(async () => Object.keys(await chrome.storage.local.get(null)))));
}
await ctx.close();
