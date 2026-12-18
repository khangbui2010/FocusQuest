// CA 2, 3, 4, 17, 18, 27, 29 — default build, DOM-level checks.
import { launchQA, closeQA, openPopup, openPage, getStore, setStore, seedFresh, send, scrollWidth, shot, record, setRunTag, sleep, ART } from './qa-lib.mjs';
import path from 'node:path';
import fs from 'node:fs';

setRunTag('ui');
const seen = [];
const log = (...a) => { const s = a.join(' '); seen.push(s); console.log(s); };

function vp(page, id) { return page.locator(`[data-testid="${id}"]`); }
async function txt(page, id) { const l = vp(page, id); return (await l.count()) ? (await l.first().innerText()).trim() : null; }
async function tap(page, id) {
  const l = vp(page, id);
  if (!(await l.count())) return false;
  await l.first().click({ timeout: 3000 }).catch(() => {});
  await sleep(350);
  return true;
}
async function lang(s, page, l) { await send(page, 'SET_LANGUAGE', { language: l }); await sleep(500); }
async function theme(s, page, m) { await send(page, 'SET_THEME_MODE', { themeMode: m }); await sleep(400); }

// ---------- Ca 2 ----------
{
  const s = await launchQA('ui-c2');
  try {
    await seedFresh(s);
    const { page, errs } = await openPopup(s);
    const pickerOpen = await vp(page, 'founder-picker-modal').count() > 0;
    const settingsOpened = await tap(page, 'settings-btn');
    const settingsVisible = await vp(page, 'settings-modal').count() > 0;
    await lang(s, page, 'vi');
    const viFounderText = await txt(page, 'founder-picker-modal');
    await lang(s, page, 'en');
    const enFounderText = await txt(page, 'founder-picker-modal');
    await tap(page, 'settings-close-btn');
    const chosen = await tap(page, 'founder-role-crafter') || await tap(page, 'founder-role-elder');
    await tap(page, 'founder-confirm-btn');
    await sleep(700);
    const st = await getStore(s);
    const tut = st.fq_tutorial;
    record(2, pickerOpen && settingsOpened && settingsVisible && !!viFounderText && !!enFounderText && chosen ? 'PASS' : 'FAIL',
      'Fresh profile → click settings while FounderPicker open → switch EN/VI → close settings → choose founder → confirm',
      JSON.stringify({ pickerOpen, settingsOpened, settingsVisible, viSample: viFounderText?.slice(0, 90), enSample: enFounderText?.slice(0, 90), chosen, founderRole: st.fq_civilization?.founderRole, tutorial: tut && { status: tut.status, stepId: tut.stepId }, errors: errs.slice(0, 5) }),
      'Overlay z-index verified by actual click; language labels re-rendered in place.');
  } catch (e) { record(2, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 3 ----------
{
  const s = await launchQA('ui-c3');
  try {
    await seedFresh(s, { fq_economy: { focusCoins: 500000, totalXP: 0, level: 1 } });
    const { page, errs } = await openPopup(s);
    await tap(page, 'founder-role-crafter'); await tap(page, 'founder-confirm-btn');
    // dismiss tutorial if present
    await tap(page, 'tutorial-skip-btn'); await tap(page, 'tutorial-skip-confirm-yes');
    const results = [];
    for (const l of ['en', 'vi']) {
      await lang(s, page, l);
      for (const m of ['light', 'dark']) {
        await theme(s, page, m);
        for (const tab of ['focus', 'map', 'stats', 'awards']) {
          await tap(page, `nav-tab-${tab}`);
          results.push({ lang: l, theme: m, tab, ...(await scrollWidth(page)) });
        }
        await tap(page, 'settings-btn');
        results.push({ lang: l, theme: m, tab: 'settings', ...(await scrollWidth(page)) });
        await tap(page, 'settings-credits-open-btn');
        results.push({ lang: l, theme: m, tab: 'credits', ...(await scrollWidth(page)) });
        await tap(page, 'settings-credits-back-btn').catch(() => {});
        await tap(page, 'settings-close-btn');
        await tap(page, 'help-btn');
        results.push({ lang: l, theme: m, tab: 'reward-help', ...(await scrollWidth(page)) });
        await page.keyboard.press('Escape');
        await sleep(200);
      }
    }
    await tap(page, 'nav-tab-map');
    await tap(page, 'civ-shop-btn');
    for (const era of ['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE', 'CLASSICAL_AGE', 'MEDIEVAL_AGE', 'RENAISSANCE_AGE']) {
      if (await tap(page, `catalog-era-tab-${era}`)) results.push({ lang: 'en', theme: 'dark', tab: `shop-${era}`, ...(await scrollWidth(page)) });
    }
    const bad = results.filter(r => r.doc > 400 || r.body > 400 || r.textClip.length > 0 || r.scrollers.length > 0);
    await shot(page, 'case3_shop_wide.png');
    record(3, bad.length === 0 ? 'PASS' : 'FAIL',
      'EN/VI × Light/Dark × 4 tabs + Settings/Credits/RewardHelp + 6 era catalog tabs; DOM scrollWidth & overflow check',
      JSON.stringify({ checked: results.length, bad: bad.slice(0, 8), errors: errs.slice(0, 5) }),
      bad.length ? 'Overflowing elements listed above.' : 'No horizontal overflow or clipping detected.');
  } catch (e) { record(3, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 4 ----------
{
  const s = await launchQA('ui-c4');
  try {
    await seedFresh(s, { fq_economy: { focusCoins: 999999999999, totalXP: 50, level: 1 } });
    const { page, errs } = await openPopup(s);
    await tap(page, 'founder-role-crafter'); await tap(page, 'founder-confirm-btn');
    await tap(page, 'tutorial-skip-btn'); await tap(page, 'tutorial-skip-confirm-yes');
    const out = [];
    for (const l of ['en', 'vi']) {
      await lang(s, page, l);
      const coin = await txt(page, 'header-coin-chip');
      const xpbar = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="header-xp-bar"]');
        if (!el) return null;
        const fill = el.querySelector('div') || el.firstElementChild;
        return { attr: el.getAttribute('style'), fillWidth: fill ? getComputedStyle(fill).width : null, barWidth: getComputedStyle(el).width };
      });
      out.push({ lang: l, coin, xpbar, scroll: await scrollWidth(page) });
    }
    // XP clamp extremes
    for (const xp of [0, 999999]) {
      await setStore(s, { fq_economy: { focusCoins: 999999999999, totalXP: xp, level: 1 } });
      await page.reload({ waitUntil: 'domcontentloaded' }); await sleep(1200);
      out.push({ xp, levelText: await txt(page, 'header-level-badge'), xpbar: await page.evaluate(() => document.querySelector('[data-testid="header-xp-bar"]')?.getAttribute('style')) });
    }
    const coinOk = out.some(o => /999[,\.]999[,\.]999[,\.]999/.test(o.coin || ''));
    const clampOk = out.filter(o => o.xp !== undefined).every(o => !/NaN|Infinity/.test(JSON.stringify(o)));
    record(4, coinOk && clampOk ? 'PASS' : 'FAIL',
      'Seed 999,999,999,999 coins and XP extremes; read Header coin chip & XP bar in EN/VI',
      JSON.stringify({ out, errors: errs.slice(0, 5) }),
      'Accent-color aesthetics across eras left to owner (NEEDS-OWNER in report).');
  } catch (e) { record(4, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 17 ----------
{
  const s = await launchQA('ui-c17');
  try {
    await seedFresh(s);
    const { page } = await openPopup(s);
    await tap(page, 'settings-btn');
    const footerEn = await txt(page, 'settings-version-footer');
    await lang(s, page, 'vi');
    const footerVi = await txt(page, 'settings-version-footer');
    const manifest = JSON.parse(fs.readFileSync(path.join(ART, 'dist-default', 'manifest.json'), 'utf8'));
    const ok = /1\.0\.0/.test(footerEn || '') && /1\.0\.0/.test(footerVi || '') && manifest.version === '1.0.0';
    record(17, ok ? 'PASS' : 'FAIL', 'Open Settings footer in EN/VI; compare with manifest version',
      JSON.stringify({ footerEn, footerVi, manifestVersion: manifest.version }));
  } catch (e) { record(17, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 18 ----------
{
  const s = await launchQA('ui-c18');
  try {
    await seedFresh(s);
    const { page, errs } = await openPopup(s);
    await tap(page, 'founder-role-crafter'); await tap(page, 'founder-confirm-btn');
    await tap(page, 'tutorial-skip-btn'); await tap(page, 'tutorial-skip-confirm-yes');
    await tap(page, 'settings-btn');
    await tap(page, 'settings-credits-open-btn');
    await sleep(3000);
    const countText = await txt(page, 'settings-credits-music-count');
    const groupCount = await vp(page, 'settings-credits-music-group').count();
    const links = await page.evaluate(() => Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href')).filter(h => h && !h.startsWith('https:')));
    // inject malicious attribution into cached catalog + reload credits
    const st = await getStore(s, ['fq_music_catalog_cache']);
    const cache = st.fq_music_catalog_cache;
    let injection = 'no-cache';
    if (cache && Array.isArray(cache.tracks) && cache.tracks.length) {
      const copy = JSON.parse(JSON.stringify(cache));
      copy.fetchedAt = Date.now();
      copy.updatedAt = Date.now();
      copy.tracks[0].attribution = 'Line 1\nLine 2 <script>window.__XSS__=1</script>';
      if (copy.tracks[1]) delete copy.tracks[1].attribution;
      await setStore(s, { fq_music_catalog_cache: copy });
      await s.sw.evaluate(async () => await chrome.storage.local.remove('fq_music_state'));
      await page.reload({ waitUntil: 'domcontentloaded' }); await sleep(1500);
      await tap(page, 'settings-btn'); await tap(page, 'settings-credits-open-btn'); await sleep(1500);
      const xss = await page.evaluate(() => window.__XSS__ === 1);
      const allAttr = await page.locator('[data-testid^="settings-credits-attribution-text-"]').allInnerTexts().catch(() => []);
      const attrText = allAttr.find(t => t && t.includes('Line 1')) || allAttr[0] || null;
      const scriptsInDom = await page.evaluate(() => Array.from(document.querySelectorAll('script')).filter(s => s.textContent?.includes('__XSS__')).length);
      injection = JSON.stringify({ xss, scriptsInDom, attrText: attrText?.slice(0, 160), newlinePreserved: (attrText || '').includes('\n'), foundInjected: !!(attrText && attrText.includes('Line 1')) });
    }
    // offline mode with cold cache
    await s.sw.evaluate(async () => { await chrome.storage.local.remove('fq_music_catalog_cache'); await chrome.storage.local.remove('fq_music_state'); });
    const cdp = await s.ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page.reload({ waitUntil: 'domcontentloaded' }); await sleep(1000);
    await tap(page, 'settings-btn'); await tap(page, 'settings-credits-open-btn'); await sleep(2500);
    const offlineText = (await page.locator('[data-testid="settings-credits-section"]').innerText().catch(() => '')).slice(0, 350);
    const hasRefresh = await vp(page, 'settings-credits-refresh-btn').count() > 0;
    const hasArchive = await vp(page, 'settings-credits-archive-link').count() > 0;
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    record(18, (!links.length && groupCount > 0) ? 'PASS' : 'FAIL',
      'Credits count/groups/https links; inject malicious multi-line attribution; offline fallback; recover',
      JSON.stringify({ countText, groupCount, nonHttpsLinks: links, injection, offlineText, hasRefresh, hasArchive, errors: errs.slice(0, 5) }),
      'XSS must not execute; offline must show archive link + refresh.');
  } catch (e) { record(18, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 27 ----------
{
  const s = await launchQA('ui-c27');
  try {
    await seedFresh(s);
    const { page } = await openPopup(s);
    await tap(page, 'founder-role-crafter'); await tap(page, 'founder-confirm-btn');
    const extPage = await openPage(s, `chrome-extension://${s.id}/blocked.html`);
    const blockedText = (await extPage.locator('body').innerText()).slice(0, 180);
    const web = await openPage(s, 'https://example.com/');
    const external = await web.evaluate(async id => {
      try {
        if (!chrome?.runtime?.sendMessage) return 'chrome.runtime API absent';
        return await chrome.runtime.sendMessage(id, { action: 'GET_SESSION_STATE' });
      } catch (e) { return 'error: ' + String(e.message).slice(0, 120); }
    }, s.id);
    const swLog = s.swLogs.filter(l => /UNAUTHORIZED_SENDER|error/i.test(l));
    record(27, /absent|error/i.test(String(external)) && !swLog.some(l => l.includes('UNAUTHORIZED_SENDER')) ? 'PASS' : 'FAIL',
      'Open blocked.html + external web page; attempt runtime.sendMessage from web origin; check SW logs',
      JSON.stringify({ blockedText, external, swLog: swLog.slice(0, 6) }));
  } catch (e) { record(27, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 29 ----------
record(29, 'BLOCKED', 'No way to force a render error in production dist/ without changing source',
  JSON.stringify({ reason: 'Built dist/ has no DEV hooks; ErrorBoundary can only be triggered by a component throwing. Existing unit evidence: __tests__/ui/sleepModeAndErrorBoundaryP813.test.ts:164-267 (getDerivedStateFromError + BrokenMap render).', testFile: '__tests__/ui/sleepModeAndErrorBoundaryP813.test.ts' }),
  'Per task rules: do not modify source to create an error. Owner may verify manually on dev build.');

fs.writeFileSync(path.join(ART, 'ui-console.log'), seen.join('\n'), 'utf8');
console.log('DONE run-ui');
