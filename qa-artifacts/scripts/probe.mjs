import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default');
const udd = path.join(root, 'qa-artifacts', '.probe-profile');

const configs = [
  { name: 'chrome-headless-new', opts: { channel: 'chrome', headless: true, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] } },
  { name: 'chrome-headed', opts: { channel: 'chrome', headless: false, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] } },
];

for (const cfg of configs) {
  fs.rmSync(udd, { recursive: true, force: true });
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(udd, cfg.opts);
    let sw = ctx.serviceWorkers()[0];
    if (!sw) {
      sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => null);
    }
    console.log(`[${cfg.name}] serviceWorker=${sw ? sw.url() : 'NONE'}`);
    if (sw) {
      const manifest = await sw.evaluate(() => chrome.runtime.getManifest());
      console.log(`[${cfg.name}] manifest=${manifest.name} v=${manifest.version} id=${(new URL(sw.url())).host}`);
      const page = await ctx.newPage();
      const id = (new URL(sw.url())).host;
      await page.goto(`chrome-extension://${id}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(4000);
      console.log(`[${cfg.name}] popup title=${await page.title()} rootLen=${(await page.locator('#root').innerHTML()).length}`);
      console.log(`[${cfg.name}] bodyText=${(await page.locator('body').innerText()).slice(0, 300).replace(/\n/g, ' | ')}`);
      const storage = await sw.evaluate(async () => await chrome.storage.local.get(null));
      console.log(`[${cfg.name}] storageKeys=${Object.keys(storage).join(',')}`);
    }
  } catch (e) {
    console.log(`[${cfg.name}] ERROR ${e.message.split('\n')[0]}`);
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}
