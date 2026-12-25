import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_BUILDING_DEFINITIONS,
  CLASSICAL_AGE_BUILDING_DEFINITIONS,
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
  getClassicalVillagerBuffSummary,
  getVillagerBuffSummary,
} from '../../src/core/civilization/villagerBuffs.ts';
import {
  getCivilizationEffectSummary,
  getEffectiveUpgradeCostDiscountRate,
} from '../../src/core/civilization/civilizationBonusHelper.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  CLASSICAL_CONSISTENCY_STAT_ID,
  hasFocusFeatureUnlock,
  hasFocusStatUnlock,
} from '../../src/ui/utils/focusStatUnlock.ts';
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

test('ERA-5c-1 Chặng 1: CLASSICAL is implemented, RENAISSANCE+ remain unimplemented, and Iron -> Classical advance works', () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);
  assert.equal(isEraImplemented('STONE_AGE'), true);
  assert.equal(isEraImplemented('BRONZE_AGE'), true);
  assert.equal(isEraImplemented('IRON_AGE'), true);
  assert.equal(isEraImplemented('CLASSICAL'), true);
  assert.equal(isEraImplemented('MEDIEVAL'), true);
  assert.equal(isEraImplemented('RENAISSANCE'), true);
  assert.equal(isEraImplemented('INDUSTRIAL'), true);

  for (const futureEra of CIVILIZATION_ERAS.slice(7)) {
    assert.equal(isEraImplemented(futureEra), false, `${futureEra} must stay unimplemented`);
  }

  assert.equal(getEraUpgradeCap('CLASSICAL'), 22);
  assert.equal(getEraCoinBonusCap('CLASSICAL'), 4.75);

  const ironReq = getEraAdvanceRequirements('IRON_AGE');
  assert.ok(ironReq, 'Iron -> Classical advance requirements must be active');
  assert.equal(ironReq.fromEra, 'IRON_AGE');
  assert.equal(ironReq.nextEra, 'CLASSICAL');
  assert.equal(ironReq.feeCoins, 10400);
  assert.equal(ironReq.minTotalFocusMinutes, 2340);

  assert.equal(getEraAdvanceRequirements('CLASSICAL')?.nextEra, 'MEDIEVAL');
  assert.equal(getEraAdvanceRequirements('MEDIEVAL')?.nextEra, 'RENAISSANCE');
  assert.equal(getEraAdvanceRequirements('RENAISSANCE')?.nextEra, 'INDUSTRIAL');
  assert.equal(getEraAdvanceRequirements('INDUSTRIAL'), null);

  const base = createInitialCivilizationState();
  const ironCiv = {
    ...base,
    era: 'IRON_AGE' as const,
    founderRole: 'crafter' as const,
    founderRetired: false,
    villagers: [
      { id: 'bv1', era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 1, recruitedAtFocusMinutes: 500 },
      { id: 'iv1', era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 2, recruitedAtFocusMinutes: 1400 },
      { id: 'iv2', era: 'IRON_AGE' as const, role: 'broker' as const, recruitedAt: 3, recruitedAtFocusMinutes: 1500 },
    ],
  };

  const evalNotReady = evaluateEraAdvance({
    era: 'IRON_AGE',
    buildings: ironCiv.buildings,
    villagers: ironCiv.villagers,
    founderRole: ironCiv.founderRole,
    founderRetired: ironCiv.founderRetired,
    playerLevel: 15,
    totalFocusMinutes: 2339,
    coins: 10399,
  });
  assert.equal(evalNotReady.eligible, false);
  assert.equal(evalNotReady.nextEra, 'CLASSICAL');
  assert.equal(evalNotReady.feeCoins, 10400);

  const evalReady = evaluateEraAdvance({
    era: 'IRON_AGE',
    buildings: ironCiv.buildings,
    villagers: ironCiv.villagers,
    founderRole: ironCiv.founderRole,
    founderRetired: ironCiv.founderRetired,
    playerLevel: 15,
    totalFocusMinutes: 2340,
    coins: 10400,
  });
  assert.equal(evalReady.eligible, true);
  assert.equal(evalReady.nextEra, 'CLASSICAL');

  const classicalCiv = applyEraAdvance(ironCiv, 'IRON_AGE', 'CLASSICAL', 2340);
  assert.equal(classicalCiv.era, 'CLASSICAL');
  assert.equal(classicalCiv.eraAdvancedAtMinutes?.CLASSICAL, 2340);

  // P6.12: applyEraAdvance sets buffExpiresAtFocusMinutes (Founder LAST), Rule B.3 sets Elder retiresAtFocusMinutes
  // for >=2-Era-behind bv1 & Stone Founder, while immediate prior-Era iv1/iv2 wait for Lv.16+ Dwelling
  const iv1 = classicalCiv.villagers!.find((v) => v.id === 'iv1')!;
  const iv2 = classicalCiv.villagers!.find((v) => v.id === 'iv2')!;
  const bv1 = classicalCiv.villagers!.find((v) => v.id === 'bv1')!;
  assert.ok(typeof iv1.buffExpiresAtFocusMinutes === 'number');
  assert.ok(typeof iv2.buffExpiresAtFocusMinutes === 'number');
  assert.ok(typeof classicalCiv.founderLifecycle?.buffExpiresAtFocusMinutes === 'number');
  assert.ok(classicalCiv.founderLifecycle!.buffExpiresAtFocusMinutes! >= iv2.buffExpiresAtFocusMinutes!);
  assert.ok(typeof bv1.retiresAtFocusMinutes === 'number');
  assert.ok(typeof classicalCiv.founderLifecycle?.retiresAtFocusMinutes === 'number');
  assert.ok(classicalCiv.founderLifecycle!.retiresAtFocusMinutes! >= bv1.retiresAtFocusMinutes!);
  assert.equal(iv1.retiresAtFocusMinutes, undefined);

  const classicalLv16 = triggerDwellingElderTransitionIfReady(
    { ...classicalCiv, buildings: [makeBuilding('d1', 'line_dwelling', 16)] },
    2500
  ).state;
  const iv1After = classicalLv16.villagers!.find((v) => v.id === 'iv1')!;
  const iv2After = classicalLv16.villagers!.find((v) => v.id === 'iv2')!;
  assert.ok(typeof iv1After.retiresAtFocusMinutes === 'number');
  assert.ok(typeof iv2After.retiresAtFocusMinutes === 'number');
  assert.ok(iv2After.retiresAtFocusMinutes! >= iv1After.retiresAtFocusMinutes!);

  assert.throws(
    () => applyEraAdvance({ ...classicalCiv, era: 'INDUSTRIAL' }, 'INDUSTRIAL', 'ELECTRIC', 15000),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_TARGET_INVALID'
  );
});

test('ERA-5c-1 Chặng 1: Classical 12 unlocked lines, 24 max buildings / 114 cells in Classical, tapered curves & zero dead levels', () => {
  assert.equal(UNIFIED_BUILDING_LINES.length, 18);
  assert.equal(ALL_BUILDING_DEFINITIONS.length, 18);
  assert.deepStrictEqual(
    CLASSICAL_AGE_BUILDING_DEFINITIONS.map((d) => d.id),
    ['line_amphitheater', 'line_academy']
  );
  assert.deepStrictEqual(
    getBuildingDefinitionsByEra('CLASSICAL').map((d) => d.id),
    ['line_amphitheater', 'line_academy']
  );

  let classicalBuildings = 0;
  let classicalCells = 0;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const lim = getBuildingPlacementLimit(def, 'CLASSICAL') ?? 0;
    classicalBuildings += lim;
    classicalCells += lim * def.footprint.width * def.footprint.height;

    const maxLv = getEffectiveMaxLevel(def, 'CLASSICAL');
    if (lim > 0) {
      assert.equal(getEffectiveMaxLevel(def, 'INDUSTRIAL'), def.maxLevel, `${def.id} Industrial effective max should equal def.maxLevel`);
    }

    // Verify zero dead levels and strictly monotonic effects & step costs
    let prevCost = 0;
    for (let lv = 1; lv < maxLv; lv += 1) {
      const cost = calculateUpgradeCost(def, lv);
      assert.ok(cost > 0, `${def.id} Lv.${lv} upgrade cost must be > 0`);
      if (prevCost > 0) {
        const ratio = cost / prevCost;
        assert.ok(ratio >= 1 && ratio <= 1.5, `${def.id} Lv.${lv} step ratio ${ratio} out of bounds`);
        if (isEraAtLeast(def.skinBands?.find((b) => lv >= b.minLevel && lv <= b.maxLevel)?.era, 'CLASSICAL')) {
          assert.ok(ratio <= 1.25, `${def.id} Classical step ratio ${ratio} exceeds 1.25x`);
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

  assert.equal(classicalBuildings, 24);
  assert.equal(classicalCells, 114);
});

test('ERA-5c-1 Chặng 1: line_dwelling Classical [2,2,2,1,1,1,1] slots (crew 1) & line_council Lv.3 (+1 slot + 6% ALL_JOB_TIME)', () => {
  const dwelling = getBuildingDefinition('line_dwelling')!;
  assert.equal(dwelling.maxLevel, 50);
  assert.equal(getEffectiveMaxLevel(dwelling, 'CLASSICAL'), 22);

  const expectedCap = [2, 4, 6, 7, 8, 9, 10];
  for (let i = 0; i < 7; i += 1) {
    const lv = 16 + i;
    assert.equal(
      getVillagerCapacityForEra(makeBuilding('d1', 'line_dwelling', lv), 'CLASSICAL'),
      expectedCap[i],
      `Dwelling Lv.${lv} Classical capacity mismatch`
    );
    assert.equal(
      getUpgradeJobSpec(lv - 1, dwelling).crew,
      1,
      `Dwelling upgrade to Lv.${lv} must require 1 crew`
    );
  }
  assert.equal(getEraMatchedPlaceJobSpec(dwelling, 'CLASSICAL').crewRequired, 1);

  const council = getBuildingDefinition('line_council')!;
  assert.equal(council.maxLevel, 6);
  assert.equal(getEffectiveMaxLevel(council, 'IRON_AGE'), 2);
  assert.equal(getEffectiveMaxLevel(council, 'CLASSICAL'), 3);
  assert.equal(getEffectiveMaxActiveJobs([makeBuilding('c1', 'line_council', 3)]), 7);

  // Iron Lv.2 keeps 0 ALL_JOB_TIME_REDUCTION (Golden parity), Classical Lv.3 adds 0.06
  const ironSummary = getCivilizationEffectSummary({
    era: 'IRON_AGE',
    buildings: [makeBuilding('c1', 'line_council', 2)],
  });
  assert.equal(ironSummary.allJobTimeReduction, 0);

  const classicalSummary = getCivilizationEffectSummary({
    era: 'CLASSICAL',
    buildings: [makeBuilding('c1', 'line_council', 3)],
  });
  assert.equal(classicalSummary.councilJobSlots, 3);
  assert.equal(classicalSummary.maxActiveJobs, 7);
  assert.equal(classicalSummary.allJobTimeReduction, 0.06);
});

test('ERA-5c-1 Chặng 1: Classical placement caps (480m), upgrade cap (360m), villagers, Guild (+15%) & O4 Classical caps', () => {
  const provisions = getBuildingDefinition('line_provisions')!;
  assert.equal(getPlacementStartLevel(provisions, 'CLASSICAL'), 16);
  const provPlace = getEraMatchedPlaceJobSpec(provisions, 'CLASSICAL');
  assert.equal(provPlace.startLevel, 16);
  assert.equal(provPlace.durationSeconds, MAX_ERA_MATCHED_PLACE_JOB_MINUTES * 60);
  assert.equal(calculateGrossPlacementCost(provisions, 16), 1008);

  const dwelling = getBuildingDefinition('line_dwelling')!;
  const dw21Spec = getUpgradeJobSpec(21, dwelling);
  assert.equal(dw21Spec.durationSeconds, 16200);
  assert.ok(dw21Spec.durationSeconds <= MAX_SINGLE_UPGRADE_JOB_MINUTES * 60);

  const amph = getBuildingDefinition('line_amphitheater')!;
  assert.deepStrictEqual(amph.footprint, { width: 2, height: 3 });
  assert.equal(amph.baseCost, 180);
  assert.equal(getBuildingPlacementLimit(amph, 'IRON_AGE'), 0);
  assert.equal(getBuildingPlacementLimit(amph, 'CLASSICAL'), 1);
  assert.deepStrictEqual(getPlaceJobSpec('line_amphitheater'), { crew: 2, durationSeconds: 10800 });

  const academy = getBuildingDefinition('line_academy')!;
  assert.deepStrictEqual(academy.footprint, { width: 3, height: 2 });
  assert.equal(academy.baseCost, 150);
  assert.equal(getBuildingPlacementLimit(academy, 'CLASSICAL'), 2);
  assert.deepStrictEqual(getPlaceJobSpec('line_academy'), { crew: 2, durationSeconds: 10800 });

  // Classical villager registry: 140 * 1.14^n
  const spec = VILLAGER_ERA_REGISTRY.CLASSICAL;
  assert.ok(spec);
  assert.deepStrictEqual([...spec.roles], ['philosopher', 'orator', 'legion_engineer']);
  assert.equal(getVillagerRecruitCostForEra('CLASSICAL', 0), 140);
  assert.equal(getVillagerRecruitCostForEra('CLASSICAL', 9), 455);

  const classicalVillagers = [
    { id: 'c1', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 1 },
    { id: 'c2', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 2 },
    { id: 'c3', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 3 },
    { id: 'c4', era: 'CLASSICAL' as const, role: 'legion_engineer' as const, recruitedAt: 4 },
  ];
  const classicalVBuffs = getClassicalVillagerBuffSummary(classicalVillagers);
  assert.equal(classicalVBuffs.philosopherCoinBonus, 0.1);
  assert.equal(classicalVBuffs.hasClassicalGuild, true);
  assert.equal(classicalVBuffs.classicalGuildCoinBonus, 0.15);
  assert.equal(classicalVBuffs.oratorUpgradeDiscountRate, 0.05);
  assert.equal(classicalVBuffs.legionAllJobTimeDiscountRate, 0.05);

  // Base VillagerBuffSummary preserves exact keys without Classical pollution
  const baseVSummary = getVillagerBuffSummary([]);
  assert.equal('classicalCounts' in baseVSummary, false);

  const coinDescriptors = extractVillagerCoinBonuses(classicalVillagers);
  assert.ok(coinDescriptors.some((d) => d.id === 'villager:philosopher' && d.rate === 0.1));
  assert.ok(coinDescriptors.some((d) => d.id === 'villager:classicalGuild' && d.rate === 0.15));

  // Role cap enforcement (max 4 per role)
  const fourPhilosophers = [
    { id: 'p1', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 1 },
    { id: 'p2', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 2 },
    { id: 'p3', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 3 },
    { id: 'p4', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 4 },
  ];
  const roleCapEval = evaluateVillagerRecruitmentForEra({
    role: 'philosopher',
    currentEra: 'CLASSICAL',
    dwellingBuilding: makeBuilding('d1', 'line_dwelling', 22),
    villagers: fourPhilosophers,
    playerCoins: 1000,
  });
  assert.equal(roleCapEval.canRecruit, false);
  assert.equal(roleCapEval.reason, 'CIV_VILLAGER_ROLE_CAP_REACHED');

  // O4 Classical Caps (+475% CoinBonus, scaled building sub-caps 1.15x, combined 50/55/40/50/40/55%)
  assert.equal(ERA_O4_LANE_CAPS.CLASSICAL.allJobTimeBuildingCap, 0.1725);
  assert.equal(ERA_O4_LANE_CAPS.CLASSICAL.buildTimeBuildingCap, 0.2875);
  assert.equal(ERA_O4_LANE_CAPS.CLASSICAL.ironHeavyBuildingCap, 0.115);

  const maxClassicalBuildings: BuildingInstance[] = [
    makeBuilding('p1', 'line_provisions', 22, 0, 0),
    makeBuilding('p2', 'line_provisions', 22, 2, 0),
    makeBuilding('p3', 'line_provisions', 22, 4, 0),
    makeBuilding('p4', 'line_provisions', 22, 6, 0),
    makeBuilding('am1', 'line_amphitheater', 7, 0, 2),
    makeBuilding('ac1', 'line_academy', 7, 2, 2),
    makeBuilding('ac2', 'line_academy', 7, 5, 2),
    makeBuilding('w1', 'line_wisdom', 22, 0, 5),
    makeBuilding('w2', 'line_wisdom', 22, 2, 5),
    makeBuilding('h1', 'line_hearth', 22, 4, 5),
    makeBuilding('h2', 'line_hearth', 22, 5, 5),
    makeBuilding('h3', 'line_hearth', 22, 6, 5),
    makeBuilding('m1', 'line_monument', 22, 7, 5),
    makeBuilding('m2', 'line_monument', 22, 0, 7),
    makeBuilding('m3', 'line_monument', 22, 1, 7),
    makeBuilding('s1', 'line_survey', 17, 2, 7),
    makeBuilding('s2', 'line_survey', 17, 4, 7),
    makeBuilding('ws1', 'line_workshop', 17, 6, 7),
    makeBuilding('ws2', 'line_workshop', 17, 9, 7),
    makeBuilding('aq1', 'line_aqueduct', 12, 0, 10),
    makeBuilding('aq2', 'line_aqueduct', 12, 3, 10),
    makeBuilding('g1', 'line_guildhouse', 12, 6, 10),
    makeBuilding('c1', 'line_council', 3, 0, 12),
  ];
  const fullOratorsAndEngineers = [
    ...fourPhilosophers,
    { id: 'o1', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 5 },
    { id: 'o2', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 6 },
    { id: 'o3', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 7 },
    { id: 'o4', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 8 },
    { id: 'le1', era: 'CLASSICAL' as const, role: 'legion_engineer' as const, recruitedAt: 9 },
    { id: 'le2', era: 'CLASSICAL' as const, role: 'legion_engineer' as const, recruitedAt: 10 },
  ];
  const maxClassSummaryOnly = getCivilizationEffectSummary({
    era: 'CLASSICAL',
    buildings: maxClassicalBuildings,
    villagers: fullOratorsAndEngineers,
  });
  assert.equal(maxClassSummaryOnly.coinBonus, 4.75);
  assert.equal(maxClassSummaryOnly.coinBonusClamped, true);
  assert.equal(maxClassSummaryOnly.upgradeCostDiscount, 0.4875);
  assert.equal(maxClassSummaryOnly.upgradeCostDiscountWithIronHeavy, 0.55);
  assert.equal(maxClassSummaryOnly.buildCostDiscount, 0.23);
  assert.equal(maxClassSummaryOnly.landCostDiscount, 0.2875);
  assert.equal(maxClassSummaryOnly.recruitCostDiscount, 0.23);
  assert.equal(maxClassSummaryOnly.buildTimeReduction, 0.55);
  assert.equal(maxClassSummaryOnly.upgradeTimeReduction, 0.55);
  assert.equal(maxClassSummaryOnly.expandTimeReduction, 0.55);
  assert.equal(maxClassSummaryOnly.lanes.BUILD_TIME_REDUCTION.buildingEffective, 0.2875);
  assert.equal(maxClassSummaryOnly.lanes.ALL_JOB_TIME_REDUCTION.buildingEffective, 0.1725);
  assert.equal(maxClassSummaryOnly.lanes.IRON_HEAVY_UPGRADE_DISCOUNT.buildingEffective, 0.115);

  const maxClassWithGraceCohort = getCivilizationEffectSummary({
    era: 'CLASSICAL',
    buildings: maxClassicalBuildings,
    villagers: [
      ...fullOratorsAndEngineers,
      { id: 'se1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 11 },
      { id: 'sw1', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 12 },
      { id: 'sw2', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 13 },
      { id: 'sw3', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 14 },
      { id: 'sw4', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 15 },
      { id: 'sw5', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 16 },
      { id: 'bs1', era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 17 },
      { id: 'bs2', era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 18 },
      { id: 'bs3', era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 19 },
      { id: 'bs4', era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 20 },
      { id: 'im1', era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 21 },
      { id: 'im2', era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 22 },
      { id: 'im3', era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 23 },
      { id: 'im4', era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 24 },
    ],
  });
  assert.equal(maxClassWithGraceCohort.upgradeCostDiscount, 0.5);
  assert.equal(maxClassWithGraceCohort.upgradeCostDiscountWithIronHeavy, 0.55);
  assert.equal(maxClassWithGraceCohort.buildCostDiscount, 0.4);
  assert.equal(maxClassWithGraceCohort.landCostDiscount, 0.5);
  assert.equal(maxClassWithGraceCohort.recruitCostDiscount, 0.4);
  assert.equal(maxClassWithGraceCohort.buildTimeReduction, 0.55);
  assert.equal(maxClassWithGraceCohort.upgradeTimeReduction, 0.55);
  assert.equal(maxClassWithGraceCohort.expandTimeReduction, 0.55);

  // Council Lv.3 is NOT treated as heavy band
  const council = getBuildingDefinition('line_council')!;
  assert.equal(
    getEffectiveUpgradeCostDiscountRate(maxClassWithGraceCohort, 3, council),
    maxClassWithGraceCohort.upgradeCostDiscount
  );
  // Provisions Lv.16 IS heavy band
  assert.equal(
    getEffectiveUpgradeCostDiscountRate(maxClassWithGraceCohort, 16, provisions),
    maxClassWithGraceCohort.upgradeCostDiscountWithIronHeavy
  );
});

test('ERA-5c-1 Chặng 1: Classical Functional Unlocks, Awards & Coordinator Transactions', async () => {
  assert.equal(CLASSICAL_CONSISTENCY_STAT_ID, 'focus_metric_classical_consistency');

  const completedClassical = [
    makeBuilding('am1', 'line_amphitheater', 1, 0, 0),
    makeBuilding('ac1', 'line_academy', 1, 2, 0),
  ];
  assert.equal(hasFocusFeatureUnlock(completedClassical, 'focus_preset_classical_marathon'), false);
  assert.equal(hasFocusStatUnlock(completedClassical, CLASSICAL_CONSISTENCY_STAT_ID), true);

  const unlocks = getUnlockedFocusFeaturesAndStats(completedClassical);
  assert.equal(unlocks.features.has('focus_preset_classical_marathon'), false);
  assert.equal(unlocks.stats.has('focus_metric_classical_consistency'), true);

  // Under-construction buildings grant 0 unlocks & 0 awards progress
  const underConstJob = [
    {
      id: 'j1',
      kind: 'place' as const,
      status: 'ACTIVE' as const,
      definitionId: 'line_academy',
      buildingId: 'ac1',
      crewRequired: 2,
      totalSeconds: 10800,
      remainingSeconds: 10800,
      paidCoins: 150,
      createdAt: 1000,
    },
  ];
  assert.equal(hasFocusStatUnlock(completedClassical, CLASSICAL_CONSISTENCY_STAT_ID, underConstJob), false);

  // Classical awards in catalog
  assert.ok(ALL_AWARDS_CATALOG.some((a) => a.id === 'classical_patron' && a.availableFrom === 'CLASSICAL'));
  assert.ok(ALL_AWARDS_CATALOG.some((a) => a.id === 'classical_scribe_master' && a.availableFrom === 'CLASSICAL'));
  const focusHoursDef = ALL_AWARDS_CATALOG.find((a) => a.id === 'focus_hours')!;
  const focusSessionsDef = ALL_AWARDS_CATALOG.find((a) => a.id === 'focus_sessions')!;
  assert.ok(focusHoursDef.tiers.some((t) => t.tier === 6 && t.threshold === 60000 && t.availableFrom === 'CLASSICAL'));
  assert.ok(focusSessionsDef.tiers.some((t) => t.tier === 6 && t.threshold === 1000 && t.availableFrom === 'CLASSICAL'));

  const awardRes = evaluateAwards(createInitialAwardState(), {
    economy: { focusCoins: 50000, totalXP: 50000, level: 25 },
    dailyStats: {
      '2026-12-07': {
        date: '2026-12-07',
        totalFocusMinutes: 60000,
        completedFocusMinutes: 60000,
        completedSessions: 1000,
        abandonedSessions: 0,
        coinsEarned: 1000,
        xpEarned: 1000,
      },
    },
    quests: createInitialQuestState(1000),
    civilization: {
      ...createInitialCivilizationState(),
      era: 'CLASSICAL',
      buildings: [
        makeBuilding('p1', 'line_provisions', 22, 0, 0),
        makeBuilding('p2', 'line_provisions', 22, 2, 0),
        makeBuilding('p3', 'line_provisions', 22, 4, 0),
        makeBuilding('p4', 'line_provisions', 22, 6, 0),
        makeBuilding('am1', 'line_amphitheater', 7, 0, 2),
        makeBuilding('ac1', 'line_academy', 7, 2, 2),
        makeBuilding('d1', 'line_dwelling', 22, 0, 4),
      ],
      villagers: [
        { id: 'c1', era: 'CLASSICAL', role: 'philosopher', recruitedAt: 1 },
      ],
    },
    todayDateKey: '2026-12-07',
    nowMs: 5000,
  });
  assert.equal(awardRes.levels.focus_hours.level, 6);
  assert.equal(awardRes.levels.focus_sessions.level, 6);
  assert.equal(awardRes.levels.classical_patron.level, 1);
  assert.equal(awardRes.levels.classical_scribe_master.level, 2); // 22*4 + 7 + 7 + 22 = 124 >= 120

  // Coordinator transaction test: advance Iron -> Classical, place line_amphitheater, recruit philosopher
  const storage = new StorageManager(new MemoryStorageAdapter());
  const map = new GridMap();
  map.expandChunk({ x: 8, y: 0 });
  map.placeBuilding('d1', { x: 0, y: 0 }, { width: 3, height: 3 });

  await storage.setEconomy({
    focusCoins: 50000,
    totalXP: 25000,
    level: 20,
  });
  await storage.setDailyStats({
    '2026-12-07': {
      date: '2026-12-07',
      totalFocusMinutes: 3000,
      completedFocusMinutes: 3000,
      completedSessions: 60,
      abandonedSessions: 0,
      coinsEarned: 5000,
      xpEarned: 2000,
    },
  });
  await storage.setCivilizationState({
    ...createInitialCivilizationState(),
    era: 'IRON_AGE',
    grid: map.toSnapshot(),
    buildings: [makeBuilding('d1', 'line_dwelling', 15, 0, 0)],
    villagers: [
      { id: 'iv1', era: 'IRON_AGE', role: 'metallurgist', recruitedAt: 1 },
      { id: 'iv2', era: 'IRON_AGE', role: 'broker', recruitedAt: 2 },
    ],
  });

  const disabledCoordinator = new CivilizationCoordinator(storage, { allowEraAdvance: false });
  await assert.rejects(
    () => disabledCoordinator.advanceEra({ fromEra: 'IRON_AGE', targetEra: 'CLASSICAL' }),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_ADVANCE_DISABLED'
  );

  const coordinator = new CivilizationCoordinator(storage, { allowEraAdvance: true });
  const advRes = await coordinator.advanceEra({ fromEra: 'IRON_AGE', targetEra: 'CLASSICAL' });
  assert.equal(advRes.civilizationState.era, 'CLASSICAL');

  const placeRes = await coordinator.placeBuilding({
    buildingDefinitionId: 'line_amphitheater',
    position: { x: 4, y: 0 },
  });
  assert.equal(placeRes.building.definitionId, 'line_amphitheater');
  assert.equal(placeRes.building.level, 1);

  const upDwelling = await coordinator.upgradeBuilding({ buildingId: 'd1', expectedLevel: 15 });
  assert.equal(upDwelling.job?.crewRequired, 1);
  await storage.updateCivilizationState((cur) => ({
    ...cur,
    buildings: cur.buildings.map((b) => (b.id === 'd1' ? { ...b, level: 16 } : b)),
    jobs: [],
  }));

  const recruitRes = await coordinator.recruitVillager({ role: 'philosopher' });
  assert.equal(recruitRes.villager.era, 'CLASSICAL');
  assert.equal(recruitRes.villager.role, 'philosopher');
});
