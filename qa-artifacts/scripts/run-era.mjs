// CA 1, 5-9 — era lock & advancement, default + QA builds.
import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, record, setRunTag, sleep, shot, DIST_DEFAULT, DIST_QA } from './qa-lib.mjs';

setRunTag('era');
const TODAY = new Date().toISOString().slice(0, 10);
const ERAS = [
  ['BRONZE_AGE', 1550, 420],
  ['IRON_AGE', 4700, 1140],
  ['CLASSICAL', 10400, 2340],
  ['MEDIEVAL', 18500, 4200],
  ['RENAISSANCE', 32000, 6780],
];

function vp(page, id) { return page.locator(`[data-testid="${id}"]`); }
async function tap(page, id) {
  const l = vp(page, id);
  if (!(await l.count())) return false;
  await l.first().click({ timeout: 4000 }).catch(() => {});
  await sleep(400);
  return true;
}
function dayStats(minutes) {
  return { [TODAY]: { date: TODAY, totalFocusMinutes: minutes, completedFocusMinutes: minutes, completedSessions: Math.floor(minutes / 25), abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } };
}
async function prepare(s, era, coins, minutes) {
  // First boot: pick founder so no modal blocks later interactions.
  let { page } = await openPopup(s);
  await tap(page, 'founder-role-crafter');
  await tap(page, 'founder-confirm-btn');
  await page.close();
  await sleep(400);
  const st = await getStore(s);
  const civ = { ...(st.fq_civilization || {}), era, founderRole: st.fq_civilization?.founderRole || 'crafter', lastUpdated: Date.now() };
  await clearStore(s);
  await setStore(s, {
    fq_schema_version: 14,
    fq_profiles: st.fq_profiles || [],
    fq_active_profile_id: st.fq_active_profile_id || null,
    fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
    fq_economy: { focusCoins: coins, totalXP: 0, level: 1 },
    fq_daily_stats: dayStats(minutes),
    fq_civilization: civ,
    fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
    fq_current_session: null,
  });
  await relaunchQA(s);
  const out = (await openPopup(s)).page;
  return out;
}

// ---------- Ca 1 ----------
{
  const s = await launchQA('era-c1', DIST_DEFAULT);
  try {
    let page = await prepare(s, 'STONE_AGE', 1550, 420);
    await tap(page, 'nav-tab-map');
    await tap(page, 'civ-era-badge-btn');
    const disabledBanner = await vp(page, 'era-disabled-banner').count() > 0;
    const res = await send(page, 'ADVANCE_ERA', { fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' });
    const st = await getStore(s);
    const status = await send(page, 'GET_ERA_ADVANCE_STATUS', {});
    // load higher-era save
    const civ = { ...st.fq_civilization, era: 'RENAISSANCE', lastUpdated: Date.now() };
    await setStore(s, { fq_civilization: civ });
    await relaunchQA(s);
    page = (await openPopup(s)).page;
    await sleep(800);
    const body = (await page.locator('body').innerText()).slice(0, 200);
    const st2 = await getStore(s);
    record(1, disabledBanner && res.errorCode === 'ERA_ADVANCE_DISABLED' && st.fq_economy.focusCoins === 1550 && st.fq_civilization.era === 'STONE_AGE' && st2.fq_civilization.era === 'RENAISSANCE' ? 'PASS' : 'FAIL',
      'Default build: seed 1550C/420m at Stone; open Era modal; force ADVANCE_ERA; then seed Renaissance save and reload',
      JSON.stringify({ disabledBanner, res, status: status.data && { enabled: status.data.enabled, eligible: status.data.eligible }, coinsAfter: st.fq_economy.focusCoins, eraAfter: st.fq_civilization.era, reloadedEra: st2.fq_civilization.era, body: body.replace(/\n/g, ' | ') }),
      'Higher-era save must render without crash.');
  } catch (e) { record(1, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 5-9 ----------
for (let i = 0; i < ERAS.length; i++) {
  const [target, fee, mins] = ERAS[i];
  const from = i === 0 ? 'STONE_AGE' : ERAS[i - 1][0];
  const caseNo = 5 + i;
  const s = await launchQA(`era-c${caseNo}`, DIST_QA);
  try {
    const page = await prepare(s, from, fee + 1000, mins + 50);
    await tap(page, 'nav-tab-map');
    await tap(page, 'civ-era-badge-btn');
    const status = await send(page, 'GET_ERA_ADVANCE_STATUS', {});
    const checks = status.data?.checks || [];
    const step1 = await tap(page, 'era-advance-step1-btn');
    const panel = await vp(page, 'era-advance-confirm-panel').count() > 0;
    const confirm = await tap(page, 'era-advance-confirm-btn');
    await sleep(800);
    const st = await getStore(s);
    const successView = await vp(page, 'era-advance-success-view').count() > 0;
    const okAdvance = st.fq_civilization.era === target && st.fq_economy.focusCoins === (fee + 1000 - fee);
    const body = (await page.locator('body').innerText()).slice(0, 180);
    record(caseNo, okAdvance ? 'PASS' : 'FAIL',
      `QA build: seed ${from} with ${fee + 1000}C/${mins + 50}m → Era modal → Step 1 → confirm → verify storage`,
      JSON.stringify({ from, target, fee, mins, statusEnabled: status.data?.enabled, checks, step1, panel, confirm, successView, eraAfter: st.fq_civilization.era, coinsAfter: st.fq_economy.focusCoins, expectedCoins: 1000, daily: st.fq_daily_stats, body: body.replace(/\n/g, ' | ') }),
      'Path refund & stale-step checks covered programmatically in Ca 13 / notes.');
    if (i === ERAS.length - 1) {
      // Era 7 (INDUSTRIAL) forced rejection
      const bad = await send(page, 'ADVANCE_ERA', { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' });
      record(9.1, bad.errorCode === 'ERA_TARGET_INVALID' ? 'PASS' : 'FAIL', 'Force ADVANCE_ERA to unimplemented INDUSTRIAL', JSON.stringify({ bad }));
    }
  } catch (e) { record(caseNo, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

console.log('DONE run-era');
