import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_BUILDING_DEFINITIONS,
  RENAISSANCE_AGE_BUILDING_DEFINITIONS,
  UNIFIED_BUILDING_LINES,
  calculateGrossPlacementCost,
  calculateUpgradeCost,
  getBuildingDefinition,
  getBuildingDefinitionsByEra,
  getLineEffectRateAtLevel,
  getLineTotalEffectAtLevel,
  getPlacementStartLevel,
  getUnlockedFocusFeaturesAndStats,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  BuildingInstance,
  CIVILIZATION_ERAS,
  isEraAtLeast,
} from '../../src/core/civilization/buildingTypes.ts';
import {
  calculateTotalBuildingCoinsSpent,
  getBuildingPlacementLimit,
} from '../../src/core/civilization/buildingUpgrade.ts';
import {
  applyEraAdvance,
  ERA_CONFIG_TABLE,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getEraAdvanceRequirements,
  getEraCoinBonusCap,
  getEraUpgradeCap,
  isEraImplemented,
} from '../../src/core/civilization/eraRules.ts';
import {
  ERA_ADVANCE_ENABLED,
  ERA_O4_LANE_CAPS,
  MAX_ERA_MATCHED_PLACE_JOB_MINUTES,
  MAX_SINGLE_UPGRADE_JOB_MINUTES,
  PATH_PRICES_BY_ERA,
  RENAISSANCE_VILLAGER_BASE_RECRUIT_COST,
  RENAISSANCE_VILLAGER_RECRUIT_COST_RATIO,
} from '../../src/core/civilization/constants.ts';
import {
  getEffectiveMaxActiveJobs,
  getEraMatchedPlaceJobSpec,
  getPlaceJobSpec,
  getUpgradeJobSpec,
} from '../../src/core/civilization/jobs.ts';
import {
  VILLAGER_ERA_REGISTRY,
  evaluateVillagerRecruitmentForEra,
  getVillagerCapacityForEra,
  getVillagerRecruitCostForEra,
  triggerDwellingElderTransitionIfReady,
} from '../../src/core/civilization/villager.ts';
import {
  extractVillagerCoinBonuses,
  getRenaissanceVillagerBuffSummary,
  getVillagerBuffSummary,
} from '../../src/core/civilization/villagerBuffs.ts';
import {
  getCivilizationEffectSummary,
  getEffectiveUpgradeCostDiscountRate,
} from '../../src/core/civilization/civilizationBonusHelper.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { resolveActiveBuildingLights } from '../../src/core/visuals/buildingLights.ts';
import { ALL_AWARDS_CATALOG } from '../../src/core/awards/awardsCatalog.ts';
import { createInitialAwardState } from '../../src/core/awards/awardsState.ts';
import { evaluateAwards } from '../../src/core/awards/awardsEngine.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { AppError } from '../../src/types/errors.ts';

function makeBuilding(id: string, definitionId: string, level: number, x = 0, y = 0): BuildingInstance {
  return {
    id,
    definitionId,
    level,
    position: { x, y },
    placedAt: 1_760_000_000_000,
  };
}

test('ERA-5c-3 Chặng 1: RENAISSANCE is implemented, INDUSTRIAL+ remain unimplemented, and Medieval -> Renaissance advance works', () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);
  for (const era of CIVILIZATION_ERAS.slice(0, 7)) {
    assert.equal(isEraImplemented(era), true, `${era} must be implemented`);
  }
  for (const futureEra of CIVILIZATION_ERAS.slice(7)) {
    assert.equal(isEraImplemented(futureEra), false, `${futureEra} must stay unimplemented`);
  }

  assert.equal(ERA_CONFIG_TABLE.RENAISSANCE.implemented, true);
  assert.equal(ERA_CONFIG_TABLE.RENAISSANCE.bandWidth, 9);
  assert.equal(getEraUpgradeCap('RENAISSANCE'), 39);
  assert.equal(getEraCoinBonusCap('RENAISSANCE'), 8.0);
  assert.equal(PATH_PRICES_BY_ERA.RENAISSANCE, 10);

  const medievalReq = getEraAdvanceRequirements('MEDIEVAL');
  assert.ok(medievalReq, 'Medieval -> Renaissance advance requirements must be active');
  assert.equal(medievalReq.fromEra, 'MEDIEVAL');
  assert.equal(medievalReq.nextEra, 'RENAISSANCE');
  assert.equal(medievalReq.feeCoins, 32000);
  assert.equal(medievalReq.minTotalFocusMinutes, 6780);

  assert.equal(getEraAdvanceRequirements('RENAISSANCE')?.nextEra, 'INDUSTRIAL');
  assert.equal(getEraAdvanceRequirements('INDUSTRIAL'), null);

  const base = createInitialCivilizationState();
  const medievalCiv = {
    ...base,
    era: 'MEDIEVAL' as const,
    founderRole: 'crafter' as const,
    founderRetired: false,
    villagers: [
      { id: 'mv1', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 1, recruitedAtFocusMinutes: 5000 },
      { id: 'mv2', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 2, recruitedAtFocusMinutes: 5100 },
    ],
  };

  const evalNotReady = evaluateEraAdvance({
    era: 'MEDIEVAL',
    buildings: medievalCiv.buildings,
    villagers: medievalCiv.villagers,
    founderRole: medievalCiv.founderRole,
    founderRetired: medievalCiv.founderRetired,
    playerLevel: 26,
    totalFocusMinutes: 6779,
    coins: 31999,
  });
  assert.equal(evalNotReady.eligible, false);
  assert.equal(evalNotReady.nextEra, 'RENAISSANCE');
  assert.equal(evalNotReady.feeCoins, 32000);

  const evalReady = evaluateEraAdvance({
    era: 'MEDIEVAL',
    buildings: medievalCiv.buildings,
    villagers: medievalCiv.villagers,
    founderRole: medievalCiv.founderRole,
    founderRetired: medievalCiv.founderRetired,
    playerLevel: 26,
    totalFocusMinutes: 6780,
    coins: 32000,
  });
  assert.equal(evalReady.eligible, true);
  assert.equal(evalReady.nextEra, 'RENAISSANCE');

  const renCiv = applyEraAdvance(medievalCiv, 'MEDIEVAL', 'RENAISSANCE', 6780);
  assert.equal(renCiv.era, 'RENAISSANCE');
  assert.equal(renCiv.eraAdvancedAtMinutes?.RENAISSANCE, 6780);

  // P6.12: applyEraAdvance sets buffExpiresAtFocusMinutes (Founder LAST), Stone Founder enters Elder via Rule B.3 (6780+240),
  // while immediate prior-Era mv1/mv2 wait for Lv.31 Dwelling (6900+240/260)
  const mv1 = renCiv.villagers!.find((v) => v.id === 'mv1')!;
  const mv2 = renCiv.villagers!.find((v) => v.id === 'mv2')!;
  assert.equal(mv1.buffExpiresAtFocusMinutes, 6780 + 240);
  assert.equal(mv2.buffExpiresAtFocusMinutes, 6780 + 260);
  assert.equal(renCiv.founderLifecycle?.buffExpiresAtFocusMinutes, 6780 + 280);
  assert.equal(renCiv.founderLifecycle?.retiresAtFocusMinutes, 6780 + 240);
  assert.equal(mv1.retiresAtFocusMinutes, undefined);

  const renLv31 = triggerDwellingElderTransitionIfReady(
    { ...renCiv, buildings: [makeBuilding('d1', 'line_dwelling', 31)] },
    6900
  ).state;
  assert.equal(renLv31.villagers!.find((v) => v.id === 'mv1')!.retiresAtFocusMinutes, 6900 + 240);
  assert.equal(renLv31.villagers!.find((v) => v.id === 'mv2')!.retiresAtFocusMinutes, 6900 + 260);
  assert.equal(renLv31.founderLifecycle?.retiresAtFocusMinutes, 6780 + 240);

  assert.throws(
    () => applyEraAdvance({ ...renCiv, era: 'INDUSTRIAL' }, 'INDUSTRIAL', 'ELECTRIC', 15000),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_TARGET_INVALID'
  );
});

test('ERA-5c-3 Chặng 1: 16 unified lines, 30 max buildings / 148 cells in Renaissance, tapered curves & zero focus_preset_*', () => {
  assert.equal(UNIFIED_BUILDING_LINES.length, 18);
  assert.equal(ALL_BUILDING_DEFINITIONS.length, 18);
  assert.deepStrictEqual(
    RENAISSANCE_AGE_BUILDING_DEFINITIONS.map((d) => d.id),
    ['line_printing_press', 'line_observatory']
  );
  assert.deepStrictEqual(
    getBuildingDefinitionsByEra('RENAISSANCE').map((d) => d.id),
    ['line_printing_press', 'line_observatory']
  );

  let renBuildings = 0;
  let renCells = 0;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const lim = getBuildingPlacementLimit(def, 'RENAISSANCE') ?? 0;
    renBuildings += lim;
    renCells += lim * def.footprint.width * def.footprint.height;

    const maxLv = getEffectiveMaxLevel(def, 'RENAISSANCE');
    assert.equal(getEffectiveMaxLevel(def, 'INDUSTRIAL'), def.maxLevel, `${def.id} Industrial effective max should equal def.maxLevel`);

    // Zero focus_preset_* (FOCUS-PRESET-1)
    for (const fu of def.functionalUnlocks ?? []) {
      assert.equal(fu.kind, 'FOCUS_STAT_UNLOCK', `${def.id} must never add focus_preset_*`);
      assert.ok(!fu.unlockId.startsWith('focus_preset_'));
    }

    let prevCost = 0;
    for (let lv = 1; lv < maxLv; lv += 1) {
      const cost = calculateUpgradeCost(def, lv);
      assert.ok(cost > 0, `${def.id} Lv.${lv} upgrade cost must be > 0`);
      if (prevCost > 0) {
        const ratio = cost / prevCost;
        assert.ok(ratio >= 1 && ratio <= 1.5, `${def.id} Lv.${lv} step ratio ${ratio} out of bounds`);
        if (isEraAtLeast(def.skinBands?.find((b) => lv >= b.minLevel && lv <= b.maxLevel)?.era, 'CLASSICAL')) {
          assert.ok(ratio <= 1.3, `${def.id} Era 4-6 step ratio ${ratio} exceeds 1.30x`);
        }
      }
      prevCost = cost;
    }

    const totalUpCost = calculateTotalBuildingCoinsSpent(def, maxLv);
    assert.ok(totalUpCost > def.baseCost);

    const effects = def.lineEffects ?? [];
    assert.ok(effects.length >= 1, `${def.id} must have >= 1 lineEffect`);
    for (let lv = 1; lv <= maxLv; lv += 1) {
      const sumAtLv = effects.reduce((s, e) => s + getLineEffectRateAtLevel(e, lv), 0);
      assert.ok(sumAtLv > 0, `${def.id} dead level at Lv.${lv}`);
      for (const eff of effects) {
        const cur = getLineTotalEffectAtLevel(eff, lv);
        const prev = lv > 1 ? getLineTotalEffectAtLevel(eff, lv - 1) : 0;
        assert.ok(cur >= prev, `${def.id} ${eff.lane} regressed at Lv.${lv}`);
      }
    }
  }

  assert.equal(renBuildings, 30);
  assert.equal(renCells, 148);
  assert.equal(getUnlockedFocusFeaturesAndStats(ALL_BUILDING_DEFINITIONS.map((d, i) => makeBuilding(`b${i}`, d.id, d.maxLevel))).features.size, 0);
});

test('ERA-5c-3 Chặng 1: line_dwelling Renaissance [2,1,1,1,1,1,1,1,1] slots (crew 1), line_council Lv.5 (9 slots, +0.18 ALL_JOB_TIME), & Lv.1->Lv.39 multi-upgrade parity', () => {
  const dwelling = getBuildingDefinition('line_dwelling')!;
  assert.equal(dwelling.maxLevel, 50);
  assert.equal(getEffectiveMaxLevel(dwelling, 'MEDIEVAL'), 30);
  assert.equal(getEffectiveMaxLevel(dwelling, 'RENAISSANCE'), 39);

  const expectedCap = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  for (let i = 0; i < 9; i += 1) {
    const lv = 31 + i;
    assert.equal(
      getVillagerCapacityForEra(makeBuilding('d1', 'line_dwelling', lv), 'RENAISSANCE'),
      expectedCap[i],
      `Dwelling Lv.${lv} Renaissance capacity mismatch`
    );
    assert.equal(
      getUpgradeJobSpec(lv - 1, dwelling).crew,
      1,
      `Dwelling upgrade to Lv.${lv} must require 1 crew`
    );
  }
  assert.equal(getEraMatchedPlaceJobSpec(dwelling, 'RENAISSANCE').crewRequired, 1);

  // Verify Lv.1 -> Lv.39 single-step upgrade duration cap and sum
  let singleSumCost = 0;
  let singleSumDuration = 0;
  for (let lv = 1; lv < 39; lv += 1) {
    singleSumCost += calculateUpgradeCost(dwelling, lv);
    const spec = getUpgradeJobSpec(lv, dwelling);
    assert.ok(spec.durationSeconds <= MAX_SINGLE_UPGRADE_JOB_MINUTES * 60);
    singleSumDuration += spec.durationSeconds;
  }
  assert.equal(singleSumCost + dwelling.baseCost, calculateTotalBuildingCoinsSpent(dwelling, 39));
  assert.ok(singleSumDuration > 0);

  const council = getBuildingDefinition('line_council')!;
  assert.equal(council.maxLevel, 6);
  assert.equal(getEffectiveMaxLevel(council, 'MEDIEVAL'), 4);
  assert.equal(getEffectiveMaxLevel(council, 'RENAISSANCE'), 5);
  assert.equal(getEffectiveMaxActiveJobs([makeBuilding('c1', 'line_council', 5)]), 9);

  const renSummary = getCivilizationEffectSummary({
    era: 'RENAISSANCE',
    buildings: [makeBuilding('c1', 'line_council', 5)],
  });
  assert.equal(renSummary.councilJobSlots, 5);
  assert.equal(renSummary.maxActiveJobs, 9);
  assert.equal(renSummary.allJobTimeReduction, 0.18);
});

test('ERA-5c-3 Chặng 1: line_printing_press, line_observatory, lights, Renaissance villagers (230*1.1^n, Guild +20%) & O4 Renaissance caps', () => {
  const provisions = getBuildingDefinition('line_provisions')!;
  assert.equal(getPlacementStartLevel(provisions, 'RENAISSANCE'), 31);
  const provPlace = getEraMatchedPlaceJobSpec(provisions, 'RENAISSANCE');
  assert.equal(provPlace.startLevel, 31);
  assert.equal(provPlace.durationSeconds, MAX_ERA_MATCHED_PLACE_JOB_MINUTES * 60);
  assert.equal(calculateGrossPlacementCost(provisions, 31), 6895);

  const press = getBuildingDefinition('line_printing_press')!;
  assert.deepStrictEqual(press.footprint, { width: 2, height: 2 });
  assert.equal(press.baseCost, 280);
  assert.equal(press.maxLevel, 20);
  assert.equal(press.lightSource, undefined, 'P8.3: line_printing_press sprite has no exterior flame/lantern and stays unlit');
  assert.equal(getBuildingPlacementLimit(press, 'MEDIEVAL'), 0);
  assert.equal(getBuildingPlacementLimit(press, 'RENAISSANCE'), 2);
  assert.deepStrictEqual(getPlaceJobSpec('line_printing_press'), { crew: 2, durationSeconds: 16800 });
  assert.equal(press.unlockRequirements.minPlayerLevel, 26);
  assert.equal(press.unlockRequirements.minTotalFocusMinutes, 6780);
  assert.equal(getLineEffectRateAtLevel(press.lineEffects![0], 1), 0.1);
  assert.equal(getLineEffectRateAtLevel(press.lineEffects![1], 1), 0.01);
  assert.equal(getLineEffectRateAtLevel(press.lineEffects![2], 1), 0.01);

  const obs = getBuildingDefinition('line_observatory')!;
  assert.deepStrictEqual(obs.footprint, { width: 3, height: 3 });
  assert.equal(obs.baseCost, 340);
  assert.equal(obs.maxLevel, 20);
  assert.ok(obs.lightSource, 'line_observatory must have warm Renaissance lightSource');
  assert.equal(obs.lightSource!.activeFromPhase, 'evening');
  assert.equal(getBuildingPlacementLimit(obs, 'MEDIEVAL'), 0);
  assert.equal(getBuildingPlacementLimit(obs, 'RENAISSANCE'), 1);
  assert.deepStrictEqual(getPlaceJobSpec('line_observatory'), { crew: 3, durationSeconds: 18000 });
  assert.equal(obs.unlockRequirements.minPlayerLevel, 28);
  assert.equal(obs.unlockRequirements.minTotalFocusMinutes, 7200);
  assert.equal(getLineEffectRateAtLevel(obs.lineEffects![0], 1), 0.105);
  assert.equal(getLineEffectRateAtLevel(obs.lineEffects![1], 1), 0.01);
  assert.equal(getLineEffectRateAtLevel(obs.lineEffects![2], 1), 0.01);

  // Building lights resolver checks (P8.3: printing press unlit; observatory has 1 door + 4 window anchors from evening)
  const defaultChunks = new GridMap().toSnapshot().chunks;
  const completedLights = resolveActiveBuildingLights({
    buildings: [
      makeBuilding('pp1', 'line_printing_press', 1, 0, 0),
      makeBuilding('ob1', 'line_observatory', 1, 4, 0),
    ],
    jobs: [],
    chunks: defaultChunks,
    activeResidentsCount: 1,
    skyPhase: 'dusk',
    lightFactor: 0.8,
  });
  assert.equal(completedLights.length, 0);

  const eveningLights = resolveActiveBuildingLights({
    buildings: [
      makeBuilding('pp1', 'line_printing_press', 1, 0, 0),
      makeBuilding('ob1', 'line_observatory', 1, 4, 0),
    ],
    jobs: [],
    chunks: defaultChunks,
    activeResidentsCount: 1,
    skyPhase: 'evening',
    lightFactor: 0.9,
  });
  assert.equal(eveningLights.length, 5);
  assert.ok(eveningLights.every((l) => l.buildingId === 'ob1'));

  // Renaissance villager registry: 230 * 1.10^n -> [230..542], sum 3664
  const spec = VILLAGER_ERA_REGISTRY.RENAISSANCE;
  assert.ok(spec);
  assert.equal(RENAISSANCE_VILLAGER_BASE_RECRUIT_COST, 230);
  assert.equal(RENAISSANCE_VILLAGER_RECRUIT_COST_RATIO, 1.1);
  assert.deepStrictEqual([...spec.roles], ['banker', 'humanist', 'inventor']);
  const costs0to9 = Array.from({ length: 10 }, (_, n) => getVillagerRecruitCostForEra('RENAISSANCE', n));
  assert.deepStrictEqual(costs0to9, [230, 253, 278, 306, 337, 370, 407, 448, 493, 542]);
  assert.equal(costs0to9.reduce((a, b) => a + b, 0), 3664);

  // Solo humanist applies ONLY to RECRUIT_COST_DISCOUNT
  const soloHumanists = [
    { id: 'hu1', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 1 },
    { id: 'hu2', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 2 },
  ];
  const humSummary = getCivilizationEffectSummary({
    era: 'RENAISSANCE',
    buildings: [],
    villagers: soloHumanists,
  });
  assert.equal(humSummary.recruitCostDiscount, 0.1);
  assert.equal(humSummary.upgradeCostDiscount, 0);
  assert.equal(humSummary.buildCostDiscount, 0);
  assert.equal(humSummary.landCostDiscount, 0);

  // Solo inventor applies to ALL job time reductions
  const soloInventors = [
    { id: 'inv1', era: 'RENAISSANCE' as const, role: 'inventor' as const, recruitedAt: 3 },
    { id: 'inv2', era: 'RENAISSANCE' as const, role: 'inventor' as const, recruitedAt: 4 },
  ];
  const invSummary = getCivilizationEffectSummary({
    era: 'RENAISSANCE',
    buildings: [],
    villagers: soloInventors,
  });
  assert.equal(invSummary.buildTimeReduction, 0.1);
  assert.equal(invSummary.upgradeTimeReduction, 0.1);
  assert.equal(invSummary.expandTimeReduction, 0.1);

  const renGuildVillagers = [
    { id: 'b1', era: 'RENAISSANCE' as const, role: 'banker' as const, recruitedAt: 1 },
    { id: 'b2', era: 'RENAISSANCE' as const, role: 'banker' as const, recruitedAt: 2 },
    { id: 'h1', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 3 },
    { id: 'i1', era: 'RENAISSANCE' as const, role: 'inventor' as const, recruitedAt: 4 },
  ];
  const rVBuffs = getRenaissanceVillagerBuffSummary(renGuildVillagers);
  assert.equal(rVBuffs.bankerCoinBonus, 0.1);
  assert.equal(rVBuffs.hasRenaissanceGuild, true);
  assert.equal(rVBuffs.renaissanceGuildCoinBonus, 0.2);
  assert.equal(rVBuffs.humanistRecruitDiscountRate, 0.05);
  assert.equal(rVBuffs.inventorAllJobTimeDiscountRate, 0.05);

  const baseVSummary = getVillagerBuffSummary([]);
  assert.equal('renaissanceCounts' in baseVSummary, false);

  const coinDescriptors = extractVillagerCoinBonuses(renGuildVillagers);
  assert.ok(coinDescriptors.some((d) => d.id === 'villager:banker' && d.rate === 0.1));
  assert.ok(coinDescriptors.some((d) => d.id === 'villager:renaissanceGuild' && d.rate === 0.2));

  // Role cap enforcement (max 4 per role)
  const fourBankers = [
    { id: 'b1', era: 'RENAISSANCE' as const, role: 'banker' as const, recruitedAt: 1 },
    { id: 'b2', era: 'RENAISSANCE' as const, role: 'banker' as const, recruitedAt: 2 },
    { id: 'b3', era: 'RENAISSANCE' as const, role: 'banker' as const, recruitedAt: 3 },
    { id: 'b4', era: 'RENAISSANCE' as const, role: 'banker' as const, recruitedAt: 4 },
  ];
  const roleCapEval = evaluateVillagerRecruitmentForEra({
    role: 'banker',
    currentEra: 'RENAISSANCE',
    dwellingBuilding: makeBuilding('d1', 'line_dwelling', 39),
    villagers: fourBankers,
    playerCoins: 10000,
  });
  assert.equal(roleCapEval.canRecruit, false);
  assert.equal(roleCapEval.reason, 'CIV_VILLAGER_ROLE_CAP_REACHED');

  // O4 Renaissance Caps (+800% CoinBonus, 1.45x building sub-caps, combined 60/65/50/60/50/65%)
  assert.equal(ERA_O4_LANE_CAPS.RENAISSANCE.upgradeCostBuildingCap, 0.3625);
  assert.equal(ERA_O4_LANE_CAPS.RENAISSANCE.buildCostBuildingCap, 0.29);
  assert.equal(ERA_O4_LANE_CAPS.RENAISSANCE.recruitCostBuildingCap, 0.29);
  assert.equal(ERA_O4_LANE_CAPS.RENAISSANCE.allJobTimeBuildingCap, 0.2175);
  assert.equal(ERA_O4_LANE_CAPS.RENAISSANCE.buildTimeBuildingCap, 0.3625);
  assert.equal(ERA_O4_LANE_CAPS.RENAISSANCE.ironHeavyBuildingCap, 0.145);

  const maxRenBuildings: BuildingInstance[] = [
    makeBuilding('p1', 'line_provisions', 39, 0, 0),
    makeBuilding('p2', 'line_provisions', 39, 2, 0),
    makeBuilding('p3', 'line_provisions', 39, 4, 0),
    makeBuilding('p4', 'line_provisions', 39, 6, 0),
    makeBuilding('am1', 'line_amphitheater', 24, 0, 2),
    makeBuilding('ac1', 'line_academy', 24, 2, 2),
    makeBuilding('ac2', 'line_academy', 24, 5, 2),
    makeBuilding('wm1', 'line_windmill', 17, 8, 0),
    makeBuilding('wm2', 'line_windmill', 17, 10, 0),
    makeBuilding('kp1', 'line_keep', 17, 8, 2),
    makeBuilding('pp1', 'line_printing_press', 9, 12, 0),
    makeBuilding('pp2', 'line_printing_press', 9, 14, 0),
    makeBuilding('ob1', 'line_observatory', 9, 12, 2),
    makeBuilding('w1', 'line_wisdom', 39, 0, 5),
    makeBuilding('w2', 'line_wisdom', 39, 2, 5),
    makeBuilding('h1', 'line_hearth', 39, 4, 5),
    makeBuilding('h2', 'line_hearth', 39, 5, 5),
    makeBuilding('h3', 'line_hearth', 39, 6, 5),
    makeBuilding('m1', 'line_monument', 39, 7, 5),
    makeBuilding('m2', 'line_monument', 39, 0, 7),
    makeBuilding('m3', 'line_monument', 39, 1, 7),
    makeBuilding('s1', 'line_survey', 34, 2, 7),
    makeBuilding('s2', 'line_survey', 34, 4, 7),
    makeBuilding('ws1', 'line_workshop', 34, 6, 7),
    makeBuilding('ws2', 'line_workshop', 34, 9, 7),
    makeBuilding('aq1', 'line_aqueduct', 29, 0, 10),
    makeBuilding('aq2', 'line_aqueduct', 29, 3, 10),
    makeBuilding('g1', 'line_guildhouse', 29, 6, 10),
    makeBuilding('c1', 'line_council', 5, 0, 12),
  ];

  const maxRenSummary = getCivilizationEffectSummary({
    era: 'RENAISSANCE',
    buildings: maxRenBuildings,
    villagers: [
      ...fourBankers,
      { id: 'hu1', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 5 },
      { id: 'hu2', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 6 },
      { id: 'hu3', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 7 },
      { id: 'hu4', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 8 },
      { id: 'in1', era: 'RENAISSANCE' as const, role: 'inventor' as const, recruitedAt: 9 },
      { id: 'in2', era: 'RENAISSANCE' as const, role: 'inventor' as const, recruitedAt: 10 },
      // Add grace cohort Classical Orator & Medieval Scribe to saturate combined upgrade & build discounts
      { id: 'or1', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 11 },
      { id: 'or2', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 12 },
      { id: 'or3', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 13 },
      { id: 'or4', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 14 },
      { id: 'or5', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 15 },
      { id: 'sc1', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 16 },
      { id: 'sc2', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 17 },
      { id: 'sc3', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 18 },
      { id: 'sc4', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 19 },
      { id: 'sc5', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 20 },
    ],
  });
  assert.equal(maxRenSummary.coinBonus, 8.0);
  assert.equal(maxRenSummary.coinBonusClamped, true);
  assert.equal(maxRenSummary.upgradeCostDiscount, 0.5625); // 0.3625 + 0.20 < 0.60 cap
  assert.equal(maxRenSummary.upgradeCostDiscountWithIronHeavy, 0.65);
  assert.equal(maxRenSummary.buildCostDiscount, 0.49); // 0.29 + 0.20 < 0.50 cap
  assert.equal(maxRenSummary.recruitCostDiscount, 0.49); // 0.29 + 0.20 humanist < 0.50 cap
  assert.equal(maxRenSummary.buildTimeReduction, 0.65);
  assert.equal(maxRenSummary.upgradeTimeReduction, 0.65);
  assert.equal(maxRenSummary.expandTimeReduction, 0.65);
  assert.equal(
    getEffectiveUpgradeCostDiscountRate(maxRenSummary, 31, provisions),
    maxRenSummary.upgradeCostDiscountWithIronHeavy
  );
  const council = getBuildingDefinition('line_council')!;
  assert.equal(
    getEffectiveUpgradeCostDiscountRate(maxRenSummary, 5, council),
    maxRenSummary.upgradeCostDiscount
  );
});

test('ERA-5c-3 Chặng 1: Renaissance Awards & Coordinator End-to-End', async () => {
  assert.ok(ALL_AWARDS_CATALOG.some((a) => a.id === 'renaissance_polymath' && a.availableFrom === 'RENAISSANCE'));
  assert.ok(ALL_AWARDS_CATALOG.some((a) => a.id === 'renaissance_enlightenment' && a.availableFrom === 'RENAISSANCE'));
  const focusHoursDef = ALL_AWARDS_CATALOG.find((a) => a.id === 'focus_hours')!;
  assert.ok(focusHoursDef.tiers.some((t) => t.tier === 7 && t.threshold === 120000 && t.availableFrom === 'RENAISSANCE'));

  const awardRes = evaluateAwards(createInitialAwardState(), {
    economy: { focusCoins: 100000, totalXP: 200000, level: 35 },
    dailyStats: {
      '2026-12-10': {
        date: '2026-12-10',
        totalFocusMinutes: 120000,
        completedFocusMinutes: 120000,
        completedSessions: 1200,
        abandonedSessions: 0,
        coinsEarned: 50000,
        xpEarned: 20000,
      },
    },
    quests: createInitialQuestState(1000),
    civilization: {
      ...createInitialCivilizationState(),
      era: 'RENAISSANCE',
      buildings: [
        makeBuilding('pp1', 'line_printing_press', 1, 0, 0),
        makeBuilding('ob1', 'line_observatory', 1, 2, 0),
      ],
      villagers: [
        { id: 'b1', era: 'RENAISSANCE', role: 'banker', recruitedAt: 1 },
        { id: 'h1', era: 'RENAISSANCE', role: 'humanist', recruitedAt: 2 },
        { id: 'i1', era: 'RENAISSANCE', role: 'inventor', recruitedAt: 3 },
      ],
    },
    todayDateKey: '2026-12-10',
    nowMs: 5000,
  });
  assert.equal(awardRes.levels.focus_hours.level, 7);
  assert.equal(awardRes.levels.renaissance_polymath.level, 1);
  assert.equal(awardRes.levels.renaissance_enlightenment.level, 3); // 120000 >= 30000

  // Coordinator End-to-End: advance Medieval -> Renaissance, place printing_press & observatory, upgrade dwelling, recruit banker/humanist/inventor
  const storage = new StorageManager(new MemoryStorageAdapter());
  const map = new GridMap();
  map.expandChunk({ x: 8, y: 0 });
  map.expandChunk({ x: 12, y: 0 });
  map.placeBuilding('d1', { x: 0, y: 0 }, { width: 3, height: 3 });

  await storage.setEconomy({
    focusCoins: 200000,
    totalXP: 80000,
    level: 32,
  });
  await storage.setDailyStats({
    '2026-12-10': {
      date: '2026-12-10',
      totalFocusMinutes: 8000,
      completedFocusMinutes: 8000,
      completedSessions: 150,
      abandonedSessions: 0,
      coinsEarned: 40000,
      xpEarned: 15000,
    },
  });
  await storage.setCivilizationState({
    ...createInitialCivilizationState(),
    era: 'MEDIEVAL',
    grid: map.toSnapshot(),
    buildings: [makeBuilding('d1', 'line_dwelling', 30, 0, 0)],
    villagers: [
      { id: 'mv1', era: 'MEDIEVAL', role: 'knight', recruitedAt: 1 },
      { id: 'mv2', era: 'MEDIEVAL', role: 'scribe', recruitedAt: 2 },
      { id: 'mv3', era: 'MEDIEVAL', role: 'master_carpenter', recruitedAt: 3 },
      { id: 'mv4', era: 'MEDIEVAL', role: 'knight', recruitedAt: 4 },
      { id: 'mv5', era: 'MEDIEVAL', role: 'scribe', recruitedAt: 5 },
    ],
  });

  const disabledCoordinator = new CivilizationCoordinator(storage, { allowEraAdvance: false });
  await assert.rejects(
    () => disabledCoordinator.advanceEra({ fromEra: 'MEDIEVAL', targetEra: 'RENAISSANCE' }),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_ADVANCE_DISABLED'
  );

  const coordinator = new CivilizationCoordinator(storage, { allowEraAdvance: true });
  const advRes = await coordinator.advanceEra({ fromEra: 'MEDIEVAL', targetEra: 'RENAISSANCE' });
  assert.equal(advRes.civilizationState.era, 'RENAISSANCE');

  const placePress = await coordinator.placeBuilding({
    buildingDefinitionId: 'line_printing_press',
    position: { x: 4, y: 0 },
  });
  assert.equal(placePress.building.definitionId, 'line_printing_press');
  assert.equal(placePress.building.level, 1);

  const placeObs = await coordinator.placeBuilding({
    buildingDefinitionId: 'line_observatory',
    position: { x: 8, y: 0 },
  });
  assert.equal(placeObs.building.definitionId, 'line_observatory');
  assert.equal(placeObs.building.level, 1);

  const upDwelling = await coordinator.upgradeBuilding({ buildingId: 'd1', expectedLevel: 30 });
  assert.equal(upDwelling.job?.crewRequired, 1);

  await storage.updateCivilizationState((cur) => ({
    ...cur,
    buildings: cur.buildings.map((b) => (b.id === 'd1' ? { ...b, level: 32 } : b)),
    jobs: [],
  }));

  // Completed Printing Press #1 grants -1% RECRUIT_COST_DISCOUNT immediately (round(230*0.99)=228, round(253*0.99)=250)
  const recruitBanker = await coordinator.recruitVillager({ role: 'banker' });
  assert.equal(recruitBanker.villager.era, 'RENAISSANCE');
  assert.equal(recruitBanker.villager.role, 'banker');
  assert.equal(recruitBanker.cost, Math.round(230 * (1 - 0.01)));

  const recruitHumanist = await coordinator.recruitVillager({ role: 'humanist' });
  assert.equal(recruitHumanist.villager.role, 'humanist');
  assert.equal(recruitHumanist.cost, Math.round(253 * (1 - 0.01)));

  // Humanist (-5%) + completed Printing Press #1 (-1%) = 6% recruit cost discount on 3rd recruit (gross 278 -> round(278 * 0.94) = 261)
  const recruitInventor = await coordinator.recruitVillager({ role: 'inventor' });
  assert.equal(recruitInventor.villager.role, 'inventor');
  assert.equal(recruitInventor.cost, Math.round(278 * (1 - 0.06)));

  // Place Printing Press #2 -> Inventor (-5% all job time) speeds placement duration!
  const placePress2 = await coordinator.placeBuilding({
    buildingDefinitionId: 'line_printing_press',
    position: { x: 4, y: 2 },
  });
  assert.equal(placePress2.job?.totalSeconds, Math.round(16800 * (1 - 0.05)));

  // Multi-level upgrade parity check: upgrade Dwelling Lv.32 -> Lv.39 atomically via upgradeBuildingToLevel
  await storage.setEconomy({
    focusCoins: 500_000,
    totalXP: 250_000,
    level: 45,
  });
  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  // Active observatory #1 grants 1% upgradeCostDiscount on each step
  const expectedBatchCost = Array.from({ length: 7 }, (_, idx) =>
    Math.round(calculateUpgradeCost(dwellingDef, 32 + idx) * (1 - 0.01))
  ).reduce((a, b) => a + b, 0);
  const batchUp = await coordinator.upgradeBuildingToLevel({
    buildingId: 'd1',
    expectedLevel: 32,
    targetLevel: 39,
  });
  assert.equal(batchUp.createdJobs.length, 7);
  assert.equal(batchUp.totalCost, expectedBatchCost);
});
