import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');
const udd = path.join(root, 'qa-artifacts', '.probe-profile4');
console.log('dist files:', fs.readdirSync(dist).join(', '));
fs.rmSync(udd, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(udd, {
  channel: 'chrome',
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--no-first-run'],
});
const page = await ctx.newPage();
page.on('console', m => console.log('PAGE CONSOLE', m.type(), m.text().slice(0, 300)));
await page.goto('chrome://extensions');
await new Promise(r => setTimeout(r, 3000));
const dump = await page.evaluate(() => {
  const m = document.querySelector('extensions-manager');
  const out = { hasManager: !!m, shadow: !!m?.shadowRoot };
  const list = m?.shadowRoot?.querySelector('extensions-item-list');
  out.hasList = !!list;
  const items = list?.shadowRoot?.querySelectorAll('extensions-item') || [];
  out.items = Array.from(items).map(i => ({ id: i.id, html: i.shadowRoot?.innerHTML?.slice(0, 300) }));
  out.errText = m?.shadowRoot?.querySelector('#errorsButton')?.textContent;
  return out;
});
console.log(JSON.stringify(dump, null, 2).slice(0, 3000));
console.log('SW', ctx.serviceWorkers().map(s => s.url()));
await ctx.close();
