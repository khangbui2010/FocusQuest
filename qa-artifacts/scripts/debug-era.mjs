import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, sleep, DIST_QA } from './qa-lib.mjs';
const s = await launchQA('debug-era', DIST_QA);
const { page } = await openPopup(s);
await page.close();
await clearStore(s);
await setStore(s, {
  fq_schema_version: 14,
  fq_economy: { focusCoins: 2550, totalXP: 0, level: 1 },
  fq_daily_stats: { '2026-12-17': { date: '2026-12-17', totalFocusMinutes: 470, completedFocusMinutes: 470, completedSessions: 18, abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } },
  fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
});
await relaunchQA(s);
const p = (await openPopup(s)).page;
const st = await getStore(s);
console.log('STORAGE daily', JSON.stringify(st.fq_daily_stats), 'era', st.fq_civilization?.era, 'schema', st.fq_schema_version);
const full = await send(p, 'GET_SESSION_STATE', {});
console.log('FULL lifetime', full.data?.lifetimeFocusMinutes, 'coins', full.data?.economy?.focusCoins);
const status = await send(p, 'GET_ERA_ADVANCE_STATUS', {});
console.log('STATUS', JSON.stringify(status, null, 2));
await p.locator('[data-testid="nav-tab-map"]').click(); await sleep(400);
await p.locator('[data-testid="civ-era-badge-btn"]').click(); await sleep(500);
console.log('MODAL', (await p.locator('[data-testid="era-advance-modal"]').innerText().catch(()=>'NONE')).slice(0,900));
console.log('BTNS', await p.evaluate(() => Array.from(document.querySelectorAll('[data-testid]')).map(e=>e.dataset.testid).filter(t=>t.startsWith('era-')).join(', ')));
await closeQA(s);
