import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, sleep } from './qa-lib.mjs';
const s = await launchQA('debug-c37');
let p = (await openPopup(s)).page;
for (const id of ['founder-role-crafter', 'founder-confirm-btn']) {
  const l = p.locator(`[data-testid="${id}"]`);
  if (await l.count()) { await l.first().click().catch(()=>{}); await sleep(400); }
}
await p.close();
let ci = await getStore(s);
const civ = ci.fq_civilization;
const gridBuildings = [];
const fillBuildings = [];
const maxY = civ.grid?.chunks?.reduce((m, c) => Math.max(m, c.origin.y + c.dimensions.height - 1), 0) ?? 3;
const maxX = civ.grid?.chunks?.reduce((m, c) => Math.max(m, c.origin.x + c.dimensions.width - 1), 0) ?? 7;
console.log('grid bounds', maxX, maxY);
for (let y = 0; y <= maxY; y++) for (let x = 0; x <= maxX; x++) {
  const id = `qa-fill-${x}-${y}`;
  // line_monument is also 1x1, and is NOT a campfire, so hasCampfirePlaced stays false.
  fillBuildings.push({ id, definitionId: 'line_monument', position: { x, y }, level: 1, placedAt: Date.now(), totalCoinsSpent: 6, metadata: {} });
  gridBuildings.push({ buildingInstanceId: id, anchor: { x, y }, footprint: { width: 1, height: 1 } });
}
const testCiv = {
  ...civ,
  buildings: fillBuildings,
  inventory: [{ definitionId: 'line_hearth', purchasedEra: 'STONE_AGE', startLevel: 1, paidUnitCoins: [6], lastPurchasedAt: Date.now() }],
  grid: { ...civ.grid, buildings: gridBuildings },
};
const fs = await import('node:fs');
fs.writeFileSync('qa-artifacts/debug-civ.json', JSON.stringify(testCiv, null, 2));
console.log('written civ keys', Object.keys(testCiv).join(','));
await setStore(s, {
  fq_civilization: testCiv,
  fq_economy: { focusCoins: 7.88, totalXP: 0, level: 1 },
  fq_tutorial: { v: 1, status: 'active', mode: 'onboarding', stepId: 'c3_buy_campfire', updatedAt: Date.now() },
  fq_current_session: null,
});
for (const pg of s.ctx.pages()) await pg.close().catch(()=>{});
p = (await openPopup(s)).page;
await sleep(1200);
const ov = p.locator('[data-testid="tutorial-overlay"]');
console.log('overlay count', await ov.count(), 'step', await ov.getAttribute('data-tutorial-step').catch(()=>null));
console.log('card', (await p.locator('[data-testid="tutorial-tooltip-card"]').innerText().catch(()=>'NONE')).slice(0, 500));
console.log('next disabled', await p.locator('[data-testid="tutorial-next-btn"]').isDisabled().catch(()=>null));
const after = await getStore(s);
console.log('civ era', after.fq_civilization?.era, 'grid b', after.fq_civilization?.grid?.buildings?.length, 'inv', JSON.stringify(after.fq_civilization?.inventory));
console.log('tutorial', JSON.stringify(after.fq_tutorial));
await closeQA(s);
