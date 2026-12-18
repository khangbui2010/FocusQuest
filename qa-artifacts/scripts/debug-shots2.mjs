import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, sleep, DIST_QA } from './qa-lib.mjs';
const s = await launchQA('debug-shots2', DIST_QA, { dsf: 2 });
const TODAY = new Date().toISOString().slice(0, 10);
let p = (await openPopup(s)).page;
for (const id of ['founder-role-crafter', 'founder-confirm-btn']) {
  const l = p.locator(`[data-testid="${id}"]`);
  if (await l.count()) { await l.first().click({ timeout: 3000 }).catch(()=>{}); await sleep(400); }
}
await p.close(); await sleep(400);
const st = await getStore(s);
const civ = { ...(st.fq_civilization || {}), era: 'BRONZE_AGE', founderRole: st.fq_civilization?.founderRole || 'crafter', lastUpdated: Date.now() };
await clearStore(s);
await setStore(s, {
  fq_schema_version: 14,
  fq_profiles: st.fq_profiles || [], fq_active_profile_id: st.fq_active_profile_id || null,
  fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
  fq_economy: { focusCoins: 5700, totalXP: 0, level: 1 },
  fq_daily_stats: { [TODAY]: { date: TODAY, totalFocusMinutes: 1190, completedFocusMinutes: 1190, completedSessions: 47, abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } },
  fq_civilization: { ...civ, buildings: [{ id: 'qa-b', definitionId: 'line_hearth', position: { x: 1, y: 1 }, level: 1, placedAt: Date.now(), totalCoinsSpent: 6, metadata: {} }] },
  fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
  fq_current_session: null,
});
console.log('written', (await getStore(s)).fq_civilization?.era);
await relaunchQA(s);
console.log('after relaunch', (await getStore(s)).fq_civilization?.era);
const status = await send((await openPopup(s)).page, 'GET_ERA_ADVANCE_STATUS', {});
console.log('status', JSON.stringify(status.data?.currentEra), JSON.stringify(status.data?.checks));
await closeQA(s);
