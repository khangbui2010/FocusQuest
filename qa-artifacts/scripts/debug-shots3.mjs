import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, sleep, DIST_QA } from './qa-lib.mjs';
const s = await launchQA('debug-shots3', DIST_QA, { dsf: 2 });
const TODAY = new Date().toISOString().slice(0, 10);
let p = (await openPopup(s)).page;
for (const id of ['founder-role-crafter', 'founder-confirm-btn']) {
  const l = p.locator(`[data-testid="${id}"]`);
  if (await l.count()) { await l.first().click({ timeout: 3000 }).catch(()=>{}); await sleep(400); }
}
await p.close(); await sleep(400);
let st = await getStore(s);
await clearStore(s);
await setStore(s, {
  fq_schema_version: 14, fq_profiles: st.fq_profiles || [], fq_active_profile_id: st.fq_active_profile_id || null,
  fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
  fq_economy: { focusCoins: 5000, totalXP: 0, level: 1 },
  fq_daily_stats: { [TODAY]: { date: TODAY, totalFocusMinutes: 100, completedFocusMinutes: 100, completedSessions: 4, abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } },
  fq_civilization: { ...st.fq_civilization, era: 'STONE_AGE', founderRole: 'crafter' },
  fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
  fq_current_session: null,
});
await relaunchQA(s);
p = (await openPopup(s)).page;
const buy = await send(p, 'PURCHASE_BUILDINGS', { definitionId: 'line_hearth', quantity: 12, expectedEra: 'STONE_AGE', clientTxId: 'qa-shot-buy' });
const placements = Array.from({ length: 12 }, (_, i) => ({ definitionId: 'line_hearth', position: { x: i % 6 + 1, y: Math.floor(i / 6) + 2 } }));
const place = await send(p, 'CONFIRM_PLACEMENTS', { placements, expectedEra: 'STONE_AGE', clientTxId: 'qa-shot-place' });
console.log('buy', JSON.stringify(buy).slice(0, 400), 'place', JSON.stringify(place).slice(0, 200));
st = await getStore(s);
console.log('civ buildings', st.fq_civilization?.buildings?.length, 'grid', st.fq_civilization?.grid?.buildings?.length, 'era', st.fq_civilization?.era);
const template = st.fq_civilization;
// seed era BRONZE with this consistent civ
await setStore(s, { fq_civilization: { ...template, era: 'BRONZE_AGE', lastUpdated: Date.now() } });
await relaunchQA(s);
console.log('after relaunch era', (await getStore(s)).fq_civilization?.era, 'buildings', (await getStore(s)).fq_civilization?.buildings?.length);
p = (await openPopup(s)).page;
await p.locator('[data-testid="nav-tab-map"]').click().catch(()=>{}); await sleep(500);
console.log('badge', await p.locator('[data-testid="civ-era-badge-btn"]').innerText().catch(()=>'NONE'), 'DOM b', await p.locator('[data-testid^="map-building-"]').count());
await closeQA(s);
