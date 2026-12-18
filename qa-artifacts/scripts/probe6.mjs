import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');
const udd = path.join(root, 'qa-artifacts', '.probe-profile6');
fs.rmSync(udd, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(udd, {
  channel: 'chrome',
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--enable-unsafe-extension-debugging', '--no-first-run'],
});
const p = await ctx.newPage();
await p.goto('chrome://version');
await new Promise(r => setTimeout(r, 1500));
console.log('CMD:', (await p.locator('#command_line').innerText()).slice(0, 2000));
await p.goto('chrome://policy');
await new Promise(r => setTimeout(r, 1500));
console.log('POLICY:', (await p.locator('body').innerText()).slice(0, 2000));
await ctx.close();
