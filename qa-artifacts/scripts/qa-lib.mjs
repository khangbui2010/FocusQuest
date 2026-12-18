// Shared QA harness for P9.1 — read-only automation against built dist/.
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const ART = path.join(ROOT, 'qa-artifacts');
export const DIST_DEFAULT = path.join(ART, 'dist-default');
export const DIST_QA = path.join(ART, 'dist-qa');
export const EXE = path.join(ART, 'browsers', 'chromium-1259', 'chrome-win64', 'chrome.exe');
export const SHOTS = path.join(ART, 'shots');
export const PROFILES = path.join(ART, 'profiles');
export const RESULTS_FILE = path.join(ART, 'results.json');
export const RESULTS_LOG = path.join(ART, 'results.jsonl');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(PROFILES, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
export { sleep };

export async function launchQA(tag, dist = DIST_DEFAULT, opts = {}) {
  const udd = path.join(PROFILES, tag);
  if (!opts.reuse) fs.rmSync(udd, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(udd, {
    executablePath: EXE,
    headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
      `--disable-extensions-except=${dist.replace(/\\/g, '/')}`,
      `--load-extension=${dist.replace(/\\/g, '/')}`,
      '--no-first-run',
      '--no-default-browser-check',
    ],
    viewport: { width: 400, height: 600 },
    deviceScaleFactor: opts.dsf || 1,
  });
  await sleep(1800);
  let sw = ctx.serviceWorkers().find(w => w.url().endsWith('/background.js'));
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 12000 }).catch(() => null);
  if (!sw) {
    await ctx.close();
    throw new Error(`No service worker for ${tag}`);
  }
  const id = new URL(sw.url()).host;
  const session = { tag, ctx, sw, id, dist, errors: [], swLogs: [] };
  sw.on('console', m => {
    if (m.type() === 'error' || /error|uncaught|fail/i.test(m.text())) {
      session.swLogs.push(`[SW ${m.type()}] ${m.text().slice(0, 400)}`);
    }
  });
  return session;
}

export async function relaunchQA(s) {
  const udd = path.join(PROFILES, s.tag);
  for (const p of s.ctx.pages()) { try { await p.close(); } catch {} }
  await s.ctx.close().catch(() => {});
  const ctx = await chromium.launchPersistentContext(udd, {
    executablePath: EXE,
    headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
      `--disable-extensions-except=${s.dist.replace(/\\/g, '/')}`,
      `--load-extension=${s.dist.replace(/\\/g, '/')}`,
      '--no-first-run', '--no-default-browser-check',
    ],
    viewport: { width: 400, height: 600 },
  });
  await sleep(1800);
  const sw = ctx.serviceWorkers().find(w => w.url().endsWith('/background.js')) || await ctx.waitForEvent('serviceworker', { timeout: 12000 }).catch(() => null);
  if (!sw) { await ctx.close(); throw new Error(`No SW after relaunch ${s.tag}`); }
  s.ctx = ctx; s.sw = sw; s.id = new URL(sw.url()).host;
  return s;
}

export async function closeQA(s) {
  if (!s) return;
  try {
    if (s.errors.length || s.swLogs.length) {
      fs.appendFileSync(path.join(ART, 'console-errors.log'),
        `\n=== ${s.tag} ===\n` + [...s.errors, ...s.swLogs].join('\n') + '\n', 'utf8');
    }
  } catch {}
  const pages = s.ctx.pages();
  for (const p of pages) {
    try { await p.close(); } catch {}
  }
  try { await s.ctx.close(); } catch {}
}

export async function openPopup(s, opts = {}) {
  const page = await s.ctx.newPage();
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(20000);
  await page.setViewportSize({ width: 400, height: 600 });
  const errs = [];
  page.on('console', m => {
    if (m.type() === 'error') errs.push(`console.error: ${m.text().slice(0, 500)}`);
  });
  page.on('pageerror', e => errs.push(`pageerror: ${String(e.message).slice(0, 500)}`));
  page.on('requestfailed', r => errs.push(`requestfailed: ${r.url().slice(0, 200)} :: ${r.failure()?.errorText}`));
  await page.goto(`chrome-extension://${s.id}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (document.querySelector('#root')?.innerHTML?.length || 0) > 100, null, { timeout: 20000 }).catch(() => {});
  await sleep(1500);
  s.errors.push(...errs);
  return { page, errs };
}

export async function openPage(s, url) {
  const page = await s.ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await sleep(700);
  return page;
}

export const getStore = (s, keys = null) => s.sw.evaluate(async k => await chrome.storage.local.get(k), keys);
export const setStore = (s, patch) => s.sw.evaluate(async p => { await chrome.storage.local.set(p); }, patch);
export const clearStore = s => s.sw.evaluate(async () => await chrome.storage.local.clear());
export const removeKeys = (s, keys) => s.sw.evaluate(async k => await chrome.storage.local.remove(k), keys);

export const send = (page, action, payload) => page.evaluate(async ({ action, payload }) => {
  return await chrome.runtime.sendMessage({ action, payload });
}, { action, payload });

export const sendSW = (sw, action, payload) => sw.evaluate(async ({ action, payload }) => {
  return await chrome.runtime.sendMessage({ action, payload });
}, { action, payload });

export async function seedFresh(s, patch = {}) {
  await clearStore(s);
  const base = {
    fq_schema_version: 14,
    fq_economy: { focusCoins: 0, totalXP: 0, level: 1 },
    fq_profiles: [],
    fq_active_profile_id: null,
    fq_daily_stats: {},
    fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
    fq_current_session: null,
    ...patch,
  };
  await setStore(s, base);
  return base;
}

export async function scrollWidth(page) {
  return await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('*'));
    const textClip = all.filter(e => {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      if (e.children.length > 0) return false;
      const txt = (e.textContent || '').trim();
      if (!txt) return false;
      return e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0;
    }).slice(0, 12).map(e => ({ tag: e.tagName, id: e.id, cls: String(e.className || '').slice(0, 60), text: (e.textContent || '').trim().slice(0, 60), scrollW: e.scrollWidth, clientW: e.clientWidth }));
    const scrollers = all.filter(e => {
      const cs = getComputedStyle(e);
      return e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(cs.overflowX) && e.clientWidth > 0;
    }).slice(0, 12).map(e => ({ tag: e.tagName, id: e.id, cls: String(e.className || '').slice(0, 60), scrollW: e.scrollWidth, clientW: e.clientWidth }));
    return {
      doc: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      client: document.documentElement.clientWidth,
      textClip,
      scrollers,
    };
  });
}

export async function shot(page, name, opts = {}) {
  const file = path.join(SHOTS, name.endsWith('.png') ? name : name + '.png');
  await page.screenshot({ path: file, fullPage: false, ...opts });
  return file;
}

// ---- results accumulation ----
let results = [];
try {
  if (fs.existsSync(RESULTS_LOG)) results = fs.readFileSync(RESULTS_LOG, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  else if (fs.existsSync(RESULTS_FILE)) results = JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8')).results || [];
} catch {}
export function record(caseNo, status, steps, evidence = '', notes = '') {
  const entry = { case: caseNo, status, steps, evidence, notes, at: new Date().toISOString(), runTag: globalThis.__QA_RUN_TAG__ || 'main' };
  // Append-only line first so parallel scripts cannot lose each other's entries.
  try { fs.appendFileSync(RESULTS_LOG, JSON.stringify(entry) + '\n', 'utf8'); } catch {}
  const idx = results.findIndex(r => r.case === caseNo && r.runTag === entry.runTag);
  if (idx >= 0) results[idx] = entry; else results.push(entry);
  try {
    const disk = fs.existsSync(RESULTS_LOG)
      ? fs.readFileSync(RESULTS_LOG, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
      : results;
    fs.writeFileSync(RESULTS_FILE, JSON.stringify({ results: disk }, null, 2), 'utf8');
  } catch {}
  console.log(`[QA] Case ${caseNo}: ${status} :: ${String(steps).slice(0, 90)}`);
  return entry;
}
export function setRunTag(tag) { globalThis.__QA_RUN_TAG__ = tag; }
export function allResults() { return results; }

export function assertEq(actual, expected, label) {
  return { label, actual, expected, ok: JSON.stringify(actual) === JSON.stringify(expected) };
}
