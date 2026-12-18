import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');
const udd = path.join(root, 'qa-artifacts', '.probe-profile3');

for (const headless of [true, false]) {
  fs.rmSync(udd, { recursive: true, force: true });
  console.log('=== headless', headless);
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(udd, {
      channel: 'chrome',
      headless,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--no-first-run', '--no-default-browser-check'],
      viewport: { width: 400, height: 600 },
    });
    await new Promise(r => setTimeout(r, 2500));
    let sw = ctx.serviceWorkers()[0];
    if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 10000 }).catch(() => null);
    console.log('serviceWorker:', sw ? sw.url() : 'NONE');
    if (sw) {
      const id = new URL(sw.url()).host;
      console.log('id:', id, 'manifest:', JSON.stringify(await sw.evaluate(() => { const m = chrome.runtime.getManifest(); return { name: m.name, version: m.version, permissions: m.permissions }; })));
      const page = await ctx.newPage();
      const errors = [];
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
      await page.goto(`chrome-extension://${id}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(5000);
      console.log('popup:', await page.title(), 'rootLen=', (await page.locator('#root').innerHTML()).length);
      console.log('body:', (await page.locator('body').innerText()).slice(0, 500).replace(/\n/g, ' | '));
      console.log('errors:', JSON.stringify(errors.slice(0, 10)));
      console.log('storageKeys:', JSON.stringify(await sw.evaluate(async () => Object.keys(await chrome.storage.local.get(null)))));
    }
  } catch (e) {
    console.log('ERROR', e.message.split('\n').slice(0, 3).join(' | '));
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}
