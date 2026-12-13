import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CIVILIZATION_ERAS } from '../../src/core/civilization/buildingTypes.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { BASE_VILLAGER_CAPACITY, DWELLING_CREW_REQUIRED } from '../../src/core/civilization/constants.ts';
import { applyEraAdvance } from '../../src/core/civilization/eraRules.ts';
import {
  getEraMatchedPlaceJobSpec,
  getPlaceJobSpec,
  getUpgradeJobSpec,
} from '../../src/core/civilization/jobs.ts';
import {
  FOUNDER_VILLAGER_ID,
  VILLAGER_ERA_REGISTRY,
  evaluateVillagerRecruitmentForEra,
  getEffectiveVillagerCapacityForEra,
  resolveVillagerEra,
  triggerDwellingElderTransitionIfReady,
} from '../../src/core/civilization/villager.ts';
import { getCivilizationEffectSummary } from '../../src/core/civilization/civilizationBonusHelper.ts';

test('P6.12 Dwelling Crew = 1 across placement, era-matched placement & every upgrade band (Lv.1-39)', () => {
  assert.equal(DWELLING_CREW_REQUIRED, 1);
  const dwellingDef = getBuildingDefinition('line_dwelling');
  assert.ok(dwellingDef);

  assert.equal(getPlaceJobSpec('line_dwelling').crew, 1);
  for (const era of CIVILIZATION_ERAS.slice(0, 6)) {
    assert.equal(getEraMatchedPlaceJobSpec(dwellingDef, era).crewRequired, 1, `era-matched ${era}`);
  }
  for (let lv = 1; lv < 39; lv += 1) {
    assert.equal(getUpgradeJobSpec(lv, dwellingDef).crew, 1, `Dwelling upgrade Lv.${lv}->${lv + 1}`);
  }
});

test('P6.12 BASE_VILLAGER_CAPACITY = 1 allows recruiting 1 villager in EVERY playable Era without Dwelling', () => {
  assert.equal(BASE_VILLAGER_CAPACITY, 1);
  const activeEras = CIVILIZATION_ERAS.slice(0, 6);

  for (const era of activeEras) {
    const spec = VILLAGER_ERA_REGISTRY[era]!;
    assert.ok(spec, `Missing VILLAGER_ERA_REGISTRY entry for ${era}`);
    assert.equal(getEffectiveVillagerCapacityForEra(undefined, era, era), 1);

    const role = spec.roles[0];
    // 0 current villagers & 0 Dwelling buildings -> base slot still allows 1 recruit!
    const eval0 = evaluateVillagerRecruitmentForEra({
      role,
      currentEra: era,
      buildings: [],
      villagers: [],
      founderRole: era === 'STONE_AGE' ? 'elder' : null,
      founderRetired: era !== 'STONE_AGE',
      playerCoins: 1_000_000,
    });
    assert.equal(eval0.canRecruit, true, `${era} with 0 villagers must allow recruit`);
    assert.equal(eval0.capacity, 1);

    // 1 current villager without Dwelling -> blocks 2nd until Dwelling reaches Era minLevel
    const eval1 = evaluateVillagerRecruitmentForEra({
      role,
      currentEra: era,
      buildings: [],
      villagers: [{ id: `v_${era}_0`, era, role, recruitedAt: 100 }],
      founderRole: null,
      founderRetired: true,
      playerCoins: 1_000_000,
    });
    assert.equal(eval1.canRecruit, false, `${era} 2nd recruit blocked at base cap=1`);
    assert.equal(eval1.reason, 'CIV_VILLAGER_CAPACITY_REACHED');
  }
});

test('P6.12 Full Model: Buff decay vs Dwelling-gated Elder, Rule B.3 consecutive advance, Founder last & idempotency', () => {
  const initial = createInitialCivilizationState();
  const baseState = {
    ...initial,
    founderRole: 'crafter' as const,
    founderRetired: false,
    founderLifecycle: { recruitedAtFocusMinutes: 0 },
    buildings: [
      { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 5, placedAt: 1 },
    ],
    villagers: [
      { id: 'sv_1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 10, recruitedAtFocusMinutes: 10 },
      { id: 'sv_2', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 20, recruitedAtFocusMinutes: 20 },
    ],
  };

  // Advance Stone -> Bronze at 500m with Dwelling Lv.5 (NOT Lv.6 yet)
  const bronzeState = applyEraAdvance(baseState, 'STONE_AGE', 'BRONZE_AGE', 500);

  // Staggered buff expiry: sv_1 (+240=740), sv_2 (+260=760), Founder ALWAYS last (+280=780)
  assert.equal(bronzeState.villagers?.[0].buffExpiresAtFocusMinutes, 740);
  assert.equal(bronzeState.villagers?.[1].buffExpiresAtFocusMinutes, 760);
  assert.equal(bronzeState.founderLifecycle?.buffExpiresAtFocusMinutes, 780);
  // Elder retirement has NOT triggered yet (Dwelling is still Lv.5)
  assert.equal(bronzeState.villagers?.[0].retiresAtFocusMinutes ?? null, null);
  assert.equal(bronzeState.founderLifecycle?.retiresAtFocusMinutes ?? null, null);
  assert.equal(bronzeState.elderTriggeredEras?.BRONZE_AGE, false);

  // At 500m: Stone buffs still active (+8% from Crafter founder + Tribe synergy +10%...)
  const summaryAt500 = getCivilizationEffectSummary({ ...bronzeState, completedFocusMinutes: 500 });
  // At 780m (all buff windows expired): villager buffs drop to 0, yet ALL 3 stay working crew until Dwelling Lv.6!
  const summaryAt780 = getCivilizationEffectSummary({ ...bronzeState, completedFocusMinutes: 780 });
  assert.ok(summaryAt500.coinBonus > summaryAt780.coinBonus, 'Buffs expire once focus crosses buffExpiresAtFocusMinutes');
  assert.equal(summaryAt780.coinBonus, 0);

  // Trigger while Dwelling is STILL Lv.5 -> no-op
  const noopRes = triggerDwellingElderTransitionIfReady(bronzeState, 800);
  assert.equal(noopRes.triggeredCount, 0);
  assert.equal(noopRes.state, bronzeState);

  // Recruit 1 Bronze villager at Lv.5 via BASE_VILLAGER_CAPACITY=1, then simulate upgrading Dwelling to Lv.6 at 900m
  const withBronzeDwelling = {
    ...bronzeState,
    buildings: [{ id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 6, placedAt: 1 }],
    villagers: [
      ...(bronzeState.villagers ?? []),
      { id: 'bv_1', era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 850 },
    ],
  };

  const triggeredBronzeRes = triggerDwellingElderTransitionIfReady(withBronzeDwelling, 900);
  assert.equal(triggeredBronzeRes.triggeredCount, 3);
  const triggeredBronze = triggeredBronzeRes.state;
  assert.equal(triggeredBronze.elderTriggeredEras?.BRONZE_AGE, true);
  assert.equal(triggeredBronze.villagers?.find((v) => v.id === 'sv_1')?.retiresAtFocusMinutes, 1140);
  assert.equal(triggeredBronze.villagers?.find((v) => v.id === 'sv_2')?.retiresAtFocusMinutes, 1160);
  assert.equal(triggeredBronze.founderLifecycle?.retiresAtFocusMinutes, 1180); // Founder last
  // Current Bronze villager untouched
  assert.equal(triggeredBronze.villagers?.find((v) => v.id === 'bv_1')?.retiresAtFocusMinutes ?? null, null);

  // Idempotent on repeat calls
  const againRes = triggerDwellingElderTransitionIfReady(triggeredBronze, 950);
  assert.equal(againRes.triggeredCount, 0);
  assert.equal(againRes.state, triggeredBronze);

  // Consecutive advance BEFORE Iron Dwelling finishes (Rule B.3):
  // Skip completing Iron Dwelling: advance BRONZE_AGE -> IRON_AGE at 950m (Stone already retiring, Bronze enters waiting)
  // Then advance IRON_AGE -> CLASSICAL at 1000m (Rule B.3 moves Bronze & tightens active Stone timers!).
  const ironAdv = applyEraAdvance(
    {
      ...triggeredBronze,
      buildings: [{ id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 6, placedAt: 1 }],
    },
    'BRONZE_AGE',
    'IRON_AGE',
    950
  );

  // At IRON_AGE (before Iron Dwelling Lv.11), bv_1 is immediate prior-Era (waiting), sv_1/sv_2/Founder are already retiring
  assert.equal(ironAdv.villagers?.find((v) => v.id === 'bv_1')?.retiresAtFocusMinutes ?? null, null);
  assert.equal(ironAdv.villagers?.find((v) => v.id === 'bv_1')?.buffExpiresAtFocusMinutes, 1230); // 950 + 280 (sortedIdx 2)

  // Advance to CLASSICAL at 1000m before Iron Dwelling finished -> Rule B.3 forces <= BRONZE_AGE cohorts into Elder!
  const classicalAdv = applyEraAdvance(
    {
      ...ironAdv,
      villagers: [
        ...(ironAdv.villagers ?? []),
        { id: 'iv_1', era: 'IRON_AGE' as const, role: 'broker' as const, recruitedAt: 960 },
      ],
    },
    'IRON_AGE',
    'CLASSICAL',
    1000
  );

  // Bronze cohort (eraIdx = 1 = CLASSICAL(3) - 2): MUST enter Elder immediately!
  const bvClassical = classicalAdv.villagers?.find((v) => v.id === 'bv_1');
  assert.ok(typeof bvClassical?.retiresAtFocusMinutes === 'number', 'Rule B.3 moves <= eraIdx-2 cohort into Elder');
  assert.ok((bvClassical?.retiresAtFocusMinutes ?? 0) >= 1240);

  // Immediate prior-Era cohort (IRON_AGE) remains waiting for Classical Lv.16 Dwelling -> max 2 active non-Elder cohorts preserved!
  const ivClassical = classicalAdv.villagers?.find((v) => v.id === 'iv_1');
  assert.equal(ivClassical?.retiresAtFocusMinutes ?? null, null);

  // Confirm active non-retiring generations are strictly <= 2 (CLASSICAL + IRON_AGE only)
  const workingEras = new Set(
    (classicalAdv.villagers ?? [])
      .filter((v) => v.retiresAtFocusMinutes == null)
      .map((v) => resolveVillagerEra(v))
  );
  for (const wEra of workingEras) {
    assert.ok(wEra === 'CLASSICAL' || wEra === 'IRON_AGE', `Unexpected working cohort ${wEra}`);
  }
});
