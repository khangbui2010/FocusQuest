import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, sleep, DIST_QA } from './qa-lib.mjs';
const s = await launchQA('debug-shots', DIST_QA, { dsf: 2 });
let p = (await openPopup(s)).page;
console.log('founder count', await p.locator('[data-testid="founder-confirm-btn"]').count());
await p.locator('[data-testid="founder-role-crafter"]').click().catch(()=>{});
await p.locator('[data-testid="founder-confirm-btn"]').click().catch(()=>{});
await sleep(600);
await p.close();
const base = await getStore(s);
console.log('base civ?', !!base.fq_civilization, base.fq_civilization?.era, base.fq_civilization?.schemaVersion);
await clearStore(s);
await setStore(s, {
  fq_schema_version: 14,
  fq_civilization: { ...(base.fq_civilization || {}), era: 'BRONZE_AGE', founderRole: 'crafter', buildings: [{ id: 'qa-b', definitionId: 'line_hearth', position: { x: 1, y: 1 }, level: 1, placedAt: Date.now() }], lastUpdated: Date.now() },
  fq_profiles: base.fq_profiles || [], fq_active_profile_id: base.fq_active_profile_id || null,
  fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
  fq_economy: { focusCoins: 1000, totalXP: 0, level: 1 }, fq_current_session: null,
  fq_daily_stats: { '2026-12-17': { date: '2026-12-17', totalFocusMinutes: 2000, completedFocusMinutes: 2000, completedSessions: 40, abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } },
  fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
});
console.log('written civ', (await getStore(s)).fq_civilization?.era, (await getStore(s)).fq_civilization?.schemaVersion);
await relaunchQA(s);
const st = await getStore(s);
console.log('after relaunch storage', st.fq_civilization?.era, st.fq_civilization?.schemaVersion, st.fq_civilization?.buildings?.length);
p = (await openPopup(s)).page;
await sleep(700);
console.log('badge', await p.locator('[data-testid="civ-era-badge-btn"]').innerText().catch(()=>'NONE'));
await p.locator('[data-testid="nav-tab-map"]').click().catch(()=>{});
await sleep(500);
console.log('badge2', await p.locator('[data-testid="civ-era-badge-btn"]').innerText().catch(()=>'NONE'));
console.log('buildings DOM', await p.locator('[data-testid^="map-building-"]').count());
await closeQA(s);
