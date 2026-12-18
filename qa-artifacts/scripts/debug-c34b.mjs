import { launchQA, closeQA, openPopup, getStore, setStore, send, sleep } from './qa-lib.mjs';
const s = await launchQA('debug-c34b');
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
  return (await openPopup(s)).page;
}
for (const step of ['c1_shop_preview','c1_nav_focus','c2_start_focus','c3_reopen_shop','c3_buy_campfire']) {
  const pg = await prep(step);
  console.log(step, '->', await pg.locator('[data-testid="tutorial-overlay"]').getAttribute('data-tutorial-step').catch(()=>null));
}
p = await prep('c2_finish_session');
const pr = await send(p, 'GET_PROFILES', {});
const pid = pr.data?.[0]?.id;
console.log('pid', pid, 'profiles count', pr.data?.length);
const started = await send(p, 'START_SESSION', { mode:'COUNTDOWN', targetMinutes:25, profileId: pid });
console.log('started', started.success, started.errorCode || '');
console.log('session', (await getStore(s)).fq_current_session?.status);
await setStore(s, { fq_tutorial: { v: 1, status: 'active', mode: 'onboarding', stepId: 'c2_finish_session', updatedAt: Date.now() } });
for (const pg of s.ctx.pages()) await pg.close().catch(()=>{});
p = (await openPopup(s)).page;
await sleep(800);
console.log('FINAL step', await p.locator('[data-testid="tutorial-overlay"]').getAttribute('data-tutorial-step').catch(()=>null),
  'session', (await getStore(s)).fq_current_session?.status,
  'tutorial', JSON.stringify((await getStore(s)).fq_tutorial));
await closeQA(s);
