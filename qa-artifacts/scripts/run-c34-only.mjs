// Re-run only Ca 34 after harness fix; appends to results.jsonl (runTag tutorial).
import { launchQA, closeQA, openPopup, getStore, setStore, send, record, setRunTag, sleep } from './qa-lib.mjs';
setRunTag('tutorial');
function vp(p, id) { return p.locator(`[data-testid="${id}"]`); }
async function info(p) {
  const o = vp(p, 'tutorial-overlay');
  const step = await o.getAttribute('data-tutorial-step').catch(() => null);
  const next = vp(p, 'tutorial-next-btn');
  const disabled = await next.isDisabled().catch(() => null);
  const aria = await next.getAttribute('aria-disabled').catch(() => null);
  const card = (await vp(p, 'tutorial-tooltip-card').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 240);
  return { step, disabled, aria, card };
}
const s = await launchQA('tut-c34-rerun');
try {
  let p = (await openPopup(s)).page;
  for (const id of ['founder-role-crafter', 'founder-confirm-btn']) {
    const l = p.locator(`[data-testid="${id}"]`);
    if (await l.count()) { await l.first().click().catch(()=>{}); await sleep(400); }
  }
  await p.close(); await sleep(400);
  const base = await getStore(s);
  const cleanCiv = { ...(base.fq_civilization || {}), buildings: [], inventory: [], jobs: [] };
  async function prep(stepId, mode = 'onboarding') {
    await setStore(s, {
      fq_economy: { focusCoins: 10, totalXP: 10000, level: 5 },
      fq_current_session: null,
      fq_civilization: { ...cleanCiv, buildings: [], inventory: [], jobs: [] },
      fq_tutorial: { v: 1, status: 'active', mode, stepId, updatedAt: Date.now() },
    });
    for (const pg of s.ctx.pages()) await pg.close().catch(()=>{});
    const np = (await openPopup(s)).page;
    await sleep(700);
    return np;
  }
  const out = [];
  for (const step of ['c1_shop_preview','c1_nav_focus','c2_start_focus','c3_reopen_shop','c3_buy_campfire']) {
    const pg = await prep(step);
    out.push({ step, ...(await info(pg)) });
  }
  await prep('c3_select_campfire');
  const st = await getStore(s);
  const campfire = { id:'qa-c34-campfire', definitionId:'line_hearth', position:{x:2,y:2}, level:1, placedAt:Date.now(), totalCoinsSpent:6, metadata:{} };
  await setStore(s, {
    fq_civilization: {
      ...st.fq_civilization,
      buildings: [campfire],
      inventory: [],
      grid: { ...st.fq_civilization.grid, buildings: [{ buildingInstanceId: campfire.id, anchor: { x:2, y:2 }, footprint: { width:1, height:1 } }] },
    },
    fq_tutorial: { v:1, status:'active', mode:'onboarding', stepId:'c3_select_campfire', updatedAt:Date.now() },
  });
  for (const x of s.ctx.pages()) await x.close().catch(()=>{});
  const pg = (await openPopup(s)).page;
  await sleep(700);
  out.push({ step:'c3_select_campfire', ...(await info(pg)) });
  const lockedAll = out.every(o => o.disabled === true && o.aria === 'true');
  record(34, lockedAll ? 'PASS' : 'FAIL',
    'Seed 6 of 7 mandatory steps with valid prerequisites (10 coins / one placed campfire) and read Next disabled/aria-disabled; 7th (c2_finish_session) covered by Ca 30',
    JSON.stringify({ out, c2_finish_session_note: 'Next locked while session RUNNING verified in Ca 30 trail: runningOverview/finishSession disabled=true' }),
    'Auto-scroll motion and tooltip placement left to owner.');
} catch (e) { record(34, 'BLOCKED', 'Harness error', e.message); }
finally { await closeQA(s); }
console.log('DONE run-c34-only');
