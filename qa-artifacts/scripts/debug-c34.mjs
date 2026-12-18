import { launchQA, closeQA, openPopup, getStore, setStore, send, sleep } from './qa-lib.mjs';
const s = await launchQA('debug-c34');
let p = (await openPopup(s)).page;
for (const id of ['founder-role-crafter', 'founder-confirm-btn']) {
  const l = p.locator(`[data-testid="${id}"]`);
  if (await l.count()) { await l.first().click().catch(()=>{}); await sleep(400); }
}
await p.close(); await sleep(400);
const base = await getStore(s);
const civ = { ...(base.fq_civilization || {}), buildings: [], inventory: [], jobs: [] };
await setStore(s, {
  fq_economy: { focusCoins: 10, totalXP: 10000, level: 5 },
  fq_current_session: null,
  fq_civilization: civ,
  fq_tutorial: { v: 1, status: 'active', mode: 'onboarding', stepId: 'c2_finish_session', updatedAt: Date.now() },
});
for (const pg of s.ctx.pages()) await pg.close().catch(()=>{});
p = (await openPopup(s)).page;
const pr = await send(p, 'GET_PROFILES', {});
console.log('profiles', JSON.stringify(pr).slice(0, 300));
const pid = pr.data?.[0]?.id;
const started = await send(p, 'START_SESSION', { mode: 'COUNTDOWN', targetMinutes: 25, profileId: pid });
console.log('started', JSON.stringify(started).slice(0, 400));
console.log('session after start', JSON.stringify((await getStore(s)).fq_current_session)?.slice(0, 500));
await setStore(s, { fq_tutorial: { v: 1, status: 'active', mode: 'onboarding', stepId: 'c2_finish_session', updatedAt: Date.now() } });
for (const pg of s.ctx.pages()) await pg.close().catch(()=>{});
p = (await openPopup(s)).page;
await sleep(800);
console.log('session after reopen', JSON.stringify((await getStore(s)).fq_current_session)?.slice(0, 500));
console.log('tutorial after reopen', JSON.stringify((await getStore(s)).fq_tutorial));
console.log('overlay step', await p.locator('[data-testid="tutorial-overlay"]').getAttribute('data-tutorial-step').catch(()=>null));
console.log('next disabled', await p.locator('[data-testid="tutorial-next-btn"]').isDisabled().catch(()=>null));
await closeQA(s);
