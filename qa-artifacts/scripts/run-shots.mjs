// CA 14-15 — systematic screenshots only; no aesthetic judgement.
// Buildings are created through real SW messages so GridMap/building arrays stay consistent.
import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, record, setRunTag, sleep, shot, ART, DIST_QA } from './qa-lib.mjs';
import path from 'node:path';
import fs from 'node:fs';

setRunTag('shots');
const ERAS = ['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE', 'CLASSICAL', 'MEDIEVAL', 'RENAISSANCE'];
const DAY_MS = 12 * 60 * 1000;
const NIGHT_MS = 23 * 60 * 1000;
const TODAY = new Date().toISOString().slice(0, 10);

function vp(p, id) { return p.locator(`[data-testid="${id}"]`); }
async function tap(p, id) { const l = vp(p, id); if (!(await l.count())) return false; await l.first().click({ timeout: 3000 }).catch(() => {}); await sleep(300); return true; }
function dayStats() { return { [TODAY]: { date: TODAY, totalFocusMinutes: 2000, completedFocusMinutes: 2000, completedSessions: 40, abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } }; }

const s = await launchQA('shots-all', DIST_QA, { dsf: 2 });
try {
  // 1) Fresh boot + founder, then seed a clean Stone save (same proven path as Ca 5-9).
  let p = (await openPopup(s)).page;
  await tap(p, 'founder-role-crafter'); await tap(p, 'founder-confirm-btn');
  await p.close(); await sleep(400);
  let st = await getStore(s);
  await clearStore(s);
  await setStore(s, {
    fq_schema_version: 14, fq_profiles: st.fq_profiles || [], fq_active_profile_id: st.fq_active_profile_id || null,
    fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
    fq_economy: { focusCoins: 50000, totalXP: 0, level: 1 },
    fq_daily_stats: dayStats(),
    fq_civilization: { ...st.fq_civilization, era: 'STONE_AGE', founderRole: 'crafter' },
    fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
    fq_current_session: null,
  });
  await relaunchQA(s);
  p = (await openPopup(s)).page;

  // 2) Recruit a real villager shape, clone it (avoids Dwelling capacity), place 3 Campfires.
  const rec = await send(p, 'RECRUIT_VILLAGER', { role: 'elder' });
  st = await getStore(s);
  const proto = st.fq_civilization?.villagers?.[0];
  if (proto) {
    const villagers = Array.from({ length: 8 }, (_, i) => ({ ...proto, id: 'qa-villager-' + i }));
    await setStore(s, { fq_civilization: { ...st.fq_civilization, villagers } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
  }
  const buy = await send(p, 'PURCHASE_BUILDINGS', { definitionId: 'line_hearth', quantity: 3, expectedEra: 'STONE_AGE', clientTxId: 'qa-shot-buy' });
  const place = await send(p, 'CONFIRM_PLACEMENTS', { placements: [{ definitionId: 'line_hearth', position: { x: 1, y: 1 } }, { definitionId: 'line_hearth', position: { x: 3, y: 1 } }, { definitionId: 'line_hearth', position: { x: 5, y: 1 } }], expectedEra: 'STONE_AGE', clientTxId: 'qa-shot-place' });
  st = await getStore(s);
  const template = st.fq_civilization;
  const builtOk = buy.success && place.success && template?.buildings?.length === 3;

  const out = [];
  for (const era of ERAS) {
    for (const [mode, clock] of [['day', DAY_MS], ['night', NIGHT_MS]]) {
      await clearStore(s);
      await setStore(s, {
        fq_schema_version: 14,
        fq_civilization: { ...template, era, founderRole: 'crafter', lastUpdated: Date.now() },
        fq_profiles: st.fq_profiles || [], fq_active_profile_id: st.fq_active_profile_id || null,
        fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
        fq_economy: { focusCoins: 1000, totalXP: 0, level: 1 },
        fq_daily_stats: dayStats(), fq_current_session: null,
        fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
        fq_sky_clock: { version: 2, accumulatedMs: clock, lastReconciledAt: Date.now(), lastSeenAt: Date.now() },
      });
      await relaunchQA(s);
      p = (await openPopup(s)).page;
      await tap(p, 'nav-tab-map');
      await p.waitForFunction(() => !!document.querySelector('[data-testid="map-sky-hud"]') && document.querySelectorAll('[data-tutorial-target="map-building-campfire"], [data-tutorial-target="map-placed-building"]').length > 0, null, { timeout: 15000 }).catch(() => {});
      await sleep(600);
      const name = `era${ERAS.indexOf(era) + 1}_${mode}.png`;
      const file = await shot(p, name);
      const data = await p.evaluate(() => ({
        lit: document.querySelectorAll('[data-lit="true"]').length,
        dark: document.querySelectorAll('[data-lit="false"]').length,
        eraBadge: document.querySelector('[data-testid="civ-era-badge-btn"]')?.textContent?.trim() || null,
        skyHud: document.querySelector('[data-testid="map-sky-hud"]')?.textContent?.trim() || null,
        buildings: document.querySelectorAll('[data-tutorial-target="map-building-campfire"], [data-tutorial-target="map-placed-building"]').length,
      }));
      const expectedBadge = { STONE_AGE: 'Stone Age', BRONZE_AGE: 'Bronze Age', IRON_AGE: 'Iron Age', CLASSICAL: 'Classical', MEDIEVAL: 'Medieval', RENAISSANCE: 'Renaissance' }[era];
      out.push({ era, mode, file: path.relative(ART, file), size: fs.statSync(file).size, ...data, badgeOk: data.eraBadge === expectedBadge, errors: s.errors.slice(-2) });
    }
  }
  const fullFile = await shot(p, 'map_all_eras_day.png');
  const crashErrors = s.errors.filter(e => /PAGEERROR|Uncaught|TypeError|ReferenceError/.test(e));
  const machineOk = builtOk && out.every(x => x.size > 1000 && x.buildings > 0 && x.badgeOk) && !crashErrors.length;
  record(14, machineOk ? 'PASS' : 'FAIL', 'Create valid 3-building map via SW messages; seed 6 eras × day/night; capture deviceScaleFactor 2 screenshots',
    JSON.stringify({ builtOk, buy, place, out, full: path.relative(ART, fullFile), crashErrors }),
    'Sprite fidelity / pixel art beauty left to owner (NEEDS-OWNER).');
  record(15, out.every(x => x.mode !== 'night' || x.lit > 0) && out.every(x => x.mode !== 'day' || x.lit === 0) ? 'PASS' : 'FAIL',
    'Compare [data-lit="true"] counts at 12:00 vs 23:00 for all 6 eras',
    JSON.stringify(out.map(x => ({ era: x.era, mode: x.mode, lit: x.lit, dark: x.dark, sky: x.skyHud }))),
    'Exact per-building torch rules and brightness aesthetics left to owner (NEEDS-OWNER).');
} catch (e) {
  record(14, 'BLOCKED', 'Harness error', e.message);
  record(15, 'BLOCKED', 'Harness error', e.message);
} finally { await closeQA(s); }
console.log('DONE run-shots');
