import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, sleep, DIST_QA } from './qa-lib.mjs';
const s = await launchQA('debug-era2', DIST_QA);
let { page } = await openPopup(s);
await page.close();
const initial = await getStore(s);
await clearStore(s);
const civ = { ...initial.fq_civilization, era: 'STONE_AGE', lastUpdated: Date.now() };
await setStore(s, {
  fq_schema_version: 14, fq_civilization: civ,
  fq_profiles: initial.fq_profiles, fq_active_profile_id: initial.fq_active_profile_id,
  fq_economy: { focusCoins: 2550, totalXP: 0, level: 1 },
  fq_daily_stats: { '2026-12-17': { date: '2026-12-17', totalFocusMinutes: 470, completedFocusMinutes: 470, completedSessions: 18, abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } },
  fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
});
await relaunchQA(s);
page = (await openPopup(s)).page;
for (const id of ['founder-role-crafter', 'founder-confirm-btn', 'tutorial-skip-btn', 'tutorial-skip-confirm-yes']) {
  const l = page.locator(`[data-testid="${id}"]`);
  console.log(id, 'count', await l.count());
  if (await l.count()) { await l.first().click({ timeout: 3000 }).catch(e=>console.log('click fail',e.message.slice(0,80))); await sleep(400); }
}
console.log('founder still?', await page.locator('[data-testid="founder-picker-modal"]').count());
const status = await send(page, 'GET_ERA_ADVANCE_STATUS', {});
console.log('STATUS', JSON.stringify(status.data?.checks));
await page.locator('[data-testid="nav-tab-map"]').click(); await sleep(400);
await page.locator('[data-testid="civ-era-badge-btn"]').click({ timeout: 4000 }).catch(e=>console.log('era click fail', e.message.slice(0,100))); await sleep(500);
console.log('MODAL', (await page.locator('[data-testid="era-advance-modal"]').innerText().catch(()=>'NONE')).slice(0,1000));
console.log('ERA TESTIDS', await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid]')).map(e=>e.dataset.testid).filter(t=>t.startsWith('era-')).join(', ')));
const step1 = page.locator('[data-testid="era-advance-step1-btn"]');
if (await step1.count()) { await step1.first().click().catch(()=>{}); await sleep(600); }
console.log('AFTER STEP1', (await page.locator('[data-testid="era-advance-modal"]').innerText().catch(()=>'NONE')).slice(0,1200));
console.log('ERA TESTIDS2', await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid]')).map(e=>e.dataset.testid).filter(t=>t.startsWith('era-')).join(', ')));
await closeQA(s);
