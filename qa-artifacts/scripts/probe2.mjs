import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');
const udd = path.join(root, 'qa-artifacts', '.probe-profile2');

for (const headless of [true, false]) {
  fs.rmSync(udd, { recursive: true, force: true });
  console.log('=== headless', headless, 'dist', dist);
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(udd, {
      channel: 'chrome',
      headless,
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--no-first-run', '--no-default-browser-check'],
    });
    const page = await ctx.newPage();
    await page.goto('chrome://extensions');
    await page.waitForTimeout(3000);
    const items = await page.evaluate(() => {
      const m = document.querySelector('extensions-manager');
      if (!m) return 'no manager';
      const list = m.shadowRoot?.querySelector('extensions-item-list');
      const items = list?.shadowRoot?.querySelectorAll('extensions-item') || [];
      return Array.from(items).map(i => ({ id: i.id, name: i.shadowRoot?.querySelector('#name')?.textContent?.trim(), enabled: i.shadowRoot?.querySelector('#enable-toggle')?.checked }));
    });
    console.log('extensions:', JSON.stringify(items));
    console.log('serviceWorkers:', ctx.serviceWorkers().map(w => w.url()));
  } catch (e) {
    console.log('ERROR', e.message.split('\n').slice(0, 4).join(' | '));
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}
