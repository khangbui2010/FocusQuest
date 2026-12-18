import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');
const udd = path.join(root, 'qa-artifacts', '.probe-profile8');
fs.rmSync(udd, { recursive: true, force: true });

const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const child = spawn(chrome, [
  '--remote-debugging-port=9333',
  `--user-data-dir=${udd}`,
  '--enable-unsafe-extension-debugging',
  '--no-first-run',
  '--no-default-browser-check',
  '--headless=new',
  'about:blank',
], { detached: true, stdio: 'ignore' });

let browser;
try {
  for (let i = 0; i < 30; i++) {
    try {
      browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
      break;
    } catch { await new Promise(r => setTimeout(r, 500)); }
  }
  if (!browser) throw new Error('CDP connect failed');
  const session = await browser.newBrowserCDPSession();
  try {
    const res = await session.send('Extensions.loadUnpacked', { path: dist });
    console.log('loadUnpacked:', JSON.stringify(res));
  } catch (e) {
    console.log('loadUnpacked ERROR:', e.message.split('\n')[0]);
  }
  await new Promise(r => setTimeout(r, 2500));
  const ctx = browser.contexts()[0];
  console.log('SW:', ctx.serviceWorkers().map(s => s.url()));
  const sw = ctx.serviceWorkers()[0];
  if (sw) {
    const id = new URL(sw.url()).host;
    const p = await ctx.newPage();
    await p.setViewportSize({ width: 400, height: 600 });
    await p.goto(`chrome-extension://${id}/index.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 4000));
    console.log('title:', await p.title());
    console.log('body:', (await p.locator('body').innerText()).slice(0, 500).replace(/\n/g, ' | '));
    console.log('storage:', JSON.stringify(await sw.evaluate(async () => Object.keys(await chrome.storage.local.get(null)))));
  }
} catch (e) {
  console.log('ERROR', e.message.split('\n').slice(0, 3).join(' | '));
} finally {
  if (browser) await browser.close().catch(() => {});
  try { process.kill(-child.pid); } catch {}
}
