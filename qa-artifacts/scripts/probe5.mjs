import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'qa-artifacts', 'dist-default').replace(/\\/g, '/');

const flagSets = [
  ['--enable-unsafe-extension-debugging'],
  ['--enable-unsafe-extension-debugging', '--disable-features=DisableLoadExtensionCommandLineSwitch'],
  ['--disable-features=ExtensionDisableUnsupportedDeveloperMode'],
];

for (let i = 0; i < flagSets.length; i++) {
  const udd = path.join(root, 'qa-artifacts', '.probe-profile5-' + i);
  fs.rmSync(udd, { recursive: true, force: true });
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(udd, {
      channel: 'chrome',
      headless: true,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, ...flagSets[i], '--no-first-run'],
    });
    await new Promise(r => setTimeout(r, 2000));
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 6000 }).catch(() => null);
    console.log(`[set ${i}] ${flagSets[i].join(' ')} => SW ${sw ? sw.url() : 'NONE'}`);
  } catch (e) {
    console.log(`[set ${i}] ERROR ${e.message.split('\n')[0]}`);
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}
