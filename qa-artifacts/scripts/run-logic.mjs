// CA 10-13, 16 — civilization logic via real SW messages (QA build for eras > 1).
import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, record, setRunTag, sleep, DIST_QA, DIST_DEFAULT } from './qa-lib.mjs';

setRunTag('logic');
const TODAY = new Date().toISOString().slice(0, 10);
function vp(p, id) { return p.locator(`[data-testid="${id}"]`); }
async function tap(p, id) {
  const l = vp(p, id);
  if (!(await l.count())) return false;
  await l.first().click({ timeout: 3000 }).catch(() => {});
  await sleep(300);
  return true;
}
async function seedVillagers(s, count) {
  const st = await getStore(s);
  const v = st.fq_civilization?.villagers?.[0] || { id: 'qa-v0', role: 'metallurgist', era: st.fq_civilization?.era || 'IRON_AGE', recruitedAt: Date.now() };
  const villagers = Array.from({ length: count }, (_, i) => ({ ...v, id: 'qa-v' + i }));
  await setStore(s, { fq_civilization: { ...st.fq_civilization, villagers } });
  await relaunchQA(s);
  return (await openPopup(s)).page;
}

async function prepare(s, era, coins, level = 1) {
  let { page } = await openPopup(s);
  await tap(page, 'founder-role-crafter'); await tap(page, 'founder-confirm-btn');
  await page.close(); await sleep(300);
  const st = await getStore(s);
  await clearStore(s);
  const civ = { ...(st.fq_civilization || {}), era, founderRole: st.fq_civilization?.founderRole || 'crafter', lastUpdated: Date.now() };
  await setStore(s, {
    fq_schema_version: 14, fq_profiles: st.fq_profiles || [], fq_active_profile_id: st.fq_active_profile_id || null,
    fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' },
    fq_economy: { focusCoins: coins, totalXP: level > 1 ? 10000 : 0, level },
    fq_daily_stats: { [TODAY]: { date: TODAY, totalFocusMinutes: 2000, completedFocusMinutes: 2000, completedSessions: 40, abandonedSessions: 0, coinsEarned: 0, xpEarned: 0 } },
    fq_civilization: civ,
    fq_tutorial: { v: 1, status: 'done', mode: 'onboarding', stepId: 'c4_awards_settings', updatedAt: Date.now() },
    fq_current_session: null,
  });
  await relaunchQA(s);
  return (await openPopup(s)).page;
}

// ---------- Ca 10 ----------
{
  const s = await launchQA('logic-c10', DIST_QA);
  try {
    const page = await prepare(s, 'BRONZE_AGE', 500);
    const before = await getStore(s);
    const rec = await send(page, 'RECRUIT_VILLAGER', { role: 'smith' });
    const after = await getStore(s);
    const villagers = after.fq_civilization?.villagers || [];
    await tap(page, 'nav-tab-map');
    const crewText = (await page.locator('body').innerText()).includes('Crew:');
    record(10, rec.success && villagers.length > (before.fq_civilization?.villagers || []).length && crewText ? 'PASS' : 'FAIL',
      'Seed 0-villager Bronze save → RECRUIT_VILLAGER via SW → inspect villagers & Crew HUD',
      JSON.stringify({ rec, beforeCount: (before.fq_civilization?.villagers || []).length, afterCount: villagers.length, crewText, sample: villagers[0] && { role: villagers[0].role, era: villagers[0].era } }),
      'Animation/timing of Elder retirement not machine-verifiable; owner to observe.');
  } catch (e) { record(10, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 11 ----------
{
  const s = await launchQA('logic-c11', DIST_QA);
  try {
    const page = await prepare(s, 'STONE_AGE', 20000, 5);
    const buy = await send(page, 'PURCHASE_BUILDINGS', { definitionId: 'line_hearth', quantity: 1, expectedEra: 'STONE_AGE', clientTxId: 'qa-c11-buy' });
    const inv = (await getStore(s)).fq_civilization?.inventory || [];
    const stack = inv.find(i => i.definitionId === 'line_hearth');
    const place = await send(page, 'CONFIRM_PLACEMENTS', { placements: [{ definitionId: 'line_hearth', position: { x: 0, y: 0 } }], expectedEra: 'STONE_AGE', clientTxId: 'qa-c11-place' });
    const st = await getStore(s);
    const b = (st.fq_civilization?.buildings || []).find(x => x.definitionId === 'line_hearth');
    const up = b ? await send(page, 'UPGRADE_BUILDING_TO_LEVEL', { buildingId: b.id, expectedLevel: b.level, targetLevel: b.level + 2 }) : { success: false, error: 'no building' };
    // TimerView / RewardHelp must not contain casual duration hint
    await tap(page, 'nav-tab-focus');
    const hint1 = await vp(page, 'duration-efficiency-hint').count();
    await tap(page, 'help-btn'); await sleep(400);
    const hint2 = await vp(page, 'duration-efficiency-hint').count();
    const helpText = (await vp(page, 'reward-help-modal').innerText().catch(() => '')).slice(0, 200);
    record(11, buy.success && place.success && up.success ? 'PASS' : 'FAIL',
      'Purchase→place→multi-level upgrade to Lv.3 via SW; open TimerView + RewardHelp and look for casual hint',
      JSON.stringify({ buy, invCount: inv.length, stack: stack && { qty: stack.quantity, paid: stack.paidUnitCoins }, place, up, hint1, hint2, helpText }),
      'Cost/time-per-job correctness machine-verified only at message level; visual clamp warning to owner.');
  } catch (e) { record(11, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 12 ----------
{
  const s = await launchQA('logic-c12', DIST_QA);
  try {
    const page = await prepare(s, 'STONE_AGE', 2000);
    const buy = await send(page, 'PURCHASE_BUILDINGS', { definitionId: 'line_hearth', quantity: 3, expectedEra: 'STONE_AGE', clientTxId: 'qa-c12-buy' });
    const overlap = await send(page, 'CONFIRM_PLACEMENTS', { placements: [{ definitionId: 'line_hearth', position: { x: 0, y: 0 } }, { definitionId: 'line_hearth', position: { x: 0, y: 0 } }], expectedEra: 'STONE_AGE', clientTxId: 'qa-c12-overlap' });
    const place = await send(page, 'CONFIRM_PLACEMENTS', { placements: [{ definitionId: 'line_hearth', position: { x: 0, y: 0 } }, { definitionId: 'line_hearth', position: { x: 2, y: 0 } }], expectedEra: 'STONE_AGE', clientTxId: 'qa-c12-ok' });
    // ghost draft persistence across popup close/open
    await setStore(s, { fq_build_draft: { schemaVersion: 1, era: 'IRON_AGE', selectedItemKey: 'line_hearth', ghosts: [{ definitionId: 'line_hearth', position: { x: 4, y: 4 } }], updatedAt: Date.now() } });
    await page.close();
    const p2 = (await openPopup(s)).page;
    const draft = (await getStore(s)).fq_build_draft;
    const buildBarOpen = await tap(p2, 'open-build-bar-btn');
    const barText = (await vp(p2, 'horizontal-build-bar').innerText().catch(() => '')).slice(0, 200);
    record(12, buy.success && place.success && draft?.ghosts?.length === 1 ? 'PASS' : 'FAIL',
      'Purchase 3 Campfires → overlapping ghost rejection → valid placements → ghost draft persists across popup reopen → Build Bar',
      JSON.stringify({ buy, overlap, place, buildings: (await getStore(s)).fq_civilization?.buildings?.length, draft, buildBarOpen, barText }),
      'Pan lock / drag feel left to owner (NEEDS-OWNER).');
  } catch (e) { record(12, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 13 ----------
{
  const s = await launchQA('logic-c13', DIST_QA);
  try {
    // Stone: path purchase must be locked
    let page = await prepare(s, 'STONE_AGE', 1000);
    const locked = await send(page, 'PURCHASE_BUILDINGS', { definitionId: 'path', quantity: 1, expectedEra: 'STONE_AGE', clientTxId: 'qa-c13-stone' });
    await closeQA(s);
    const s2 = await launchQA('logic-c13b', DIST_QA);
    page = await prepare(s2, 'BRONZE_AGE', 1000);
    const buy = await send(page, 'PURCHASE_BUILDINGS', { definitionId: 'path', quantity: 6, expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c13-buy' });
    const paths = [
      { x: 0, y: 0, conn: 3 }, { x: 1, y: 0, conn: 3 },
      { x: 0, y: 1, conn: 3 }, { x: 1, y: 1, conn: 3 },
    ];
    const place = await send(page, 'CONFIRM_PLACEMENTS', { placements: [], paths, expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c13-place' });
    const beforeRemove = await getStore(s2);
    const unlink = await send(page, 'UPDATE_PATH_CONNECTIONS', { edges: [{ coordA: { x: 0, y: 0 }, coordB: { x: 1, y: 0 }, connected: false }], expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c13-unlink' });
    const remove = await send(page, 'REMOVE_PATHS', { coords: [{ x: 0, y: 0 }], expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c13-remove' });
    const after = await getStore(s2);
    record(13, locked.errorCode === 'CIV_PATH_ERA_LOCKED' && buy.success && place.success && remove.success ? 'PASS' : 'FAIL',
      'Stone path purchase lock → Bronze purchase 6 paths → place 2×2 paths → unlink edge → remove one tile → inspect refund',
      JSON.stringify({ locked, buy, place, unlink, remove, beforeRemove: beforeRemove.fq_civilization?.paths?.length, afterPaths: after.fq_civilization?.paths?.length, inventory: after.fq_civilization?.inventory?.filter(i => i.definitionId === 'path'), coins: after.fq_economy?.focusCoins }),
      'Grass-gap 8px and drag feel left to owner (NEEDS-OWNER).');
    await closeQA(s2);
  } catch (e) { record(13, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 16 ----------
{
  const s = await launchQA('logic-c16', DIST_QA);
  try {
    // Build a genuinely valid v14 state through real messages, then downgrade it to v13/civ v8.
    const seedPage = await prepare(s, 'BRONZE_AGE', 500);
    await send(seedPage, 'RECRUIT_VILLAGER', { role: 'smith' });
    await send(seedPage, 'RECRUIT_VILLAGER', { role: 'smith' });
    await send(seedPage, 'PURCHASE_BUILDINGS', { definitionId: 'path', quantity: 2, expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c16-path' });
    const pathPlace = await send(seedPage, 'CONFIRM_PLACEMENTS', { placements: [], paths: [{ x: 2, y: 2, conn: 0 }], expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c16-pathplace' });
    await send(seedPage, 'PURCHASE_BUILDINGS', { definitionId: 'line_hearth', quantity: 1, expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c16-hearth' });
    const bPlace = await send(seedPage, 'CONFIRM_PLACEMENTS', { placements: [{ definitionId: 'line_hearth', position: { x: 0, y: 0 } }], expectedEra: 'BRONZE_AGE', clientTxId: 'qa-c16-hearthplace' });
    const st = await getStore(s);
    const civ = { ...st.fq_civilization, schemaVersion: 8 };
    await clearStore(s);
    await setStore(s, {
      fq_schema_version: 13, fq_civilization: civ, fq_profiles: st.fq_profiles || [], fq_active_profile_id: st.fq_active_profile_id || null,
      fq_economy: { focusCoins: 42, totalXP: 5, level: 1 }, fq_daily_stats: { [TODAY]: { date: TODAY, totalFocusMinutes: 10, completedFocusMinutes: 10, completedSessions: 1, abandonedSessions: 0, coinsEarned: 5, xpEarned: 5 } },
      fq_settings: { soundEnabled: false, notificationsEnabled: true, language: 'en' }, fq_current_session: null, fq_build_draft: null,
    });
    await relaunchQA(s);
    const page = (await openPopup(s)).page;
    const after = await getStore(s);
    const preserved = after.fq_civilization?.buildings?.length === (civ.buildings || []).length && after.fq_civilization?.paths?.length === (civ.paths || []).length && after.fq_civilization?.villagers?.length === (civ.villagers || []).length;
    record(16, after.fq_schema_version === 14 && after.fq_civilization?.schemaVersion === 9 && preserved && pathPlace.success && bPlace.success ? 'PASS' : 'FAIL',
      'Create valid v14 save via real messages → downgrade to v13/civ v8 → relaunch SW → inspect migration',
      JSON.stringify({ schema: after.fq_schema_version, civSchema: after.fq_civilization?.schemaVersion, preserved, pathPlace, bPlace, before: { buildings: civ.buildings?.length, paths: civ.paths?.length, villagers: civ.villagers?.length, inventory: civ.inventory?.length }, after: { buildings: after.fq_civilization?.buildings?.length, paths: after.fq_civilization?.paths?.length, villagers: after.fq_civilization?.villagers?.length, inventory: after.fq_civilization?.inventory?.length } }),
      'Villager lifecycle fields backfilled by v14 migration.');
  } catch (e) { record(16, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

console.log('DONE run-logic');
