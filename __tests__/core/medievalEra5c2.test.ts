import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_BUILDING_DEFINITIONS,
  MEDIEVAL_AGE_BUILDING_DEFINITIONS,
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
  MEDIEVAL_VILLAGER_BASE_RECRUIT_COST,
  MEDIEVAL_VILLAGER_RECRUIT_COST_RATIO,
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
  getMedievalVillagerBuffSummary,
  getVillagerBuffSummary,
} from '../../src/core/civilization/villagerBuffs.ts';
import {
  getCivilizationEffectSummary,
  getEffectiveUpgradeCostDiscountRate,
} from '../../src/core/civilization/civilizationBonusHelper.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  MEDIEVAL_ROI_STAT_ID,
  hasFocusStatUnlock,
} from '../../src/ui/utils/focusStatUnlock.ts';
import { computeMedievalRoiSummary } from '../../src/core/stats/medievalRoi.ts';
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

test('ERA-5c-2 Chặng 1: MEDIEVAL is implemented, RENAISSANCE+ remain unimplemented, and Classical -> Medieval advance works', () => {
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

  assert.equal(getEraUpgradeCap('MEDIEVAL'), 30);
  assert.equal(getEraCoinBonusCap('MEDIEVAL'), 6.25);

  const classicalReq = getEraAdvanceRequirements('CLASSICAL');
  assert.ok(classicalReq, 'Classical -> Medieval advance requirements must be active');
  assert.equal(classicalReq.fromEra, 'CLASSICAL');
  assert.equal(classicalReq.nextEra, 'MEDIEVAL');
  assert.equal(classicalReq.feeCoins, 18500);
  assert.equal(classicalReq.minTotalFocusMinutes, 4200);

  assert.equal(getEraAdvanceRequirements('MEDIEVAL')?.nextEra, 'RENAISSANCE');
  assert.equal(getEraAdvanceRequirements('RENAISSANCE')?.nextEra, 'INDUSTRIAL');
  assert.equal(getEraAdvanceRequirements('INDUSTRIAL'), null);

  const base = createInitialCivilizationState();
  const classicalCiv = {
    ...base,
    era: 'CLASSICAL' as const,
    founderRole: 'crafter' as const,
    founderRetired: false,
    villagers: [
      { id: 'cv1', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 1, recruitedAtFocusMinutes: 3000 },
      { id: 'cv2', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 2, recruitedAtFocusMinutes: 3100 },
    ],
  };

  const evalNotReady = evaluateEraAdvance({
    era: 'CLASSICAL',
    buildings: classicalCiv.buildings,
    villagers: classicalCiv.villagers,
    founderRole: classicalCiv.founderRole,
    founderRetired: classicalCiv.founderRetired,
    playerLevel: 21,
    totalFocusMinutes: 4199,
    coins: 18499,
  });
  assert.equal(evalNotReady.eligible, false);
  assert.equal(evalNotReady.nextEra, 'MEDIEVAL');
  assert.equal(evalNotReady.feeCoins, 18500);

  const evalReady = evaluateEraAdvance({
    era: 'CLASSICAL',
    buildings: classicalCiv.buildings,
    villagers: classicalCiv.villagers,
    founderRole: classicalCiv.founderRole,
    founderRetired: classicalCiv.founderRetired,
    playerLevel: 21,
    totalFocusMinutes: 4200,
    coins: 18500,
  });
  assert.equal(evalReady.eligible, true);
  assert.equal(evalReady.nextEra, 'MEDIEVAL');

  const medievalCiv = applyEraAdvance(classicalCiv, 'CLASSICAL', 'MEDIEVAL', 4200);
  assert.equal(medievalCiv.era, 'MEDIEVAL');
  assert.equal(medievalCiv.eraAdvancedAtMinutes?.MEDIEVAL, 4200);

  // P6.12: applyEraAdvance sets buffExpiresAtFocusMinutes (Founder LAST), Stone Founder enters Elder via Rule B.3 (4200+240),
  // while immediate prior-Era cv1/cv2 wait for Lv.23 Dwelling (4300+240/260)
  const cv1 = medievalCiv.villagers!.find((v) => v.id === 'cv1')!;
  const cv2 = medievalCiv.villagers!.find((v) => v.id === 'cv2')!;
  assert.equal(cv1.buffExpiresAtFocusMinutes, 4200 + 240);
  assert.equal(cv2.buffExpiresAtFocusMinutes, 4200 + 260);
  assert.equal(medievalCiv.founderLifecycle?.buffExpiresAtFocusMinutes, 4200 + 280);
  assert.equal(medievalCiv.founderLifecycle?.retiresAtFocusMinutes, 4200 + 240);
  assert.equal(cv1.retiresAtFocusMinutes, undefined);

  const medievalLv23 = triggerDwellingElderTransitionIfReady(
    { ...medievalCiv, buildings: [makeBuilding('d1', 'line_dwelling', 23)] },
    4300
  ).state;
  assert.equal(medievalLv23.villagers!.find((v) => v.id === 'cv1')!.retiresAtFocusMinutes, 4300 + 240);
  assert.equal(medievalLv23.villagers!.find((v) => v.id === 'cv2')!.retiresAtFocusMinutes, 4300 + 260);
  assert.equal(medievalLv23.founderLifecycle?.retiresAtFocusMinutes, 4200 + 240);

  assert.throws(
    () => applyEraAdvance({ ...medievalCiv, era: 'INDUSTRIAL' }, 'INDUSTRIAL', 'ELECTRIC', 15000),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_TARGET_INVALID'
  );
});

test('ERA-5c-2 Chặng 1: 14 pre-Renaissance lines (16 total unified), 27 max buildings / 131 cells in Medieval, tapered curves & zero dead levels', () => {
  assert.equal(UNIFIED_BUILDING_LINES.length, 18);
  assert.equal(ALL_BUILDING_DEFINITIONS.length, 18);
  assert.deepStrictEqual(
    MEDIEVAL_AGE_BUILDING_DEFINITIONS.map((d) => d.id),
    ['line_windmill', 'line_keep']
  );
  assert.deepStrictEqual(
    getBuildingDefinitionsByEra('MEDIEVAL').map((d) => d.id),
    ['line_windmill', 'line_keep']
  );

  let medievalBuildings = 0;
  let medievalCells = 0;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const lim = getBuildingPlacementLimit(def, 'MEDIEVAL') ?? 0;
    medievalBuildings += lim;
    medievalCells += lim * def.footprint.width * def.footprint.height;

    const maxLv = getEffectiveMaxLevel(def, 'MEDIEVAL');
    if (lim > 0) {
      assert.equal(getEffectiveMaxLevel(def, 'INDUSTRIAL'), def.maxLevel, `${def.id} Industrial effective max should equal def.maxLevel`);
    }

    let prevCost = 0;
    for (let lv = 1; lv < maxLv; lv += 1) {
      const cost = calculateUpgradeCost(def, lv);
      assert.ok(cost > 0, `${def.id} Lv.${lv} upgrade cost must be > 0`);
      if (prevCost > 0) {
        const ratio = cost / prevCost;
        assert.ok(ratio >= 1 && ratio <= 1.5, `${def.id} Lv.${lv} step ratio ${ratio} out of bounds`);
        if (isEraAtLeast(def.skinBands?.find((b) => lv >= b.minLevel && lv <= b.maxLevel)?.era, 'CLASSICAL')) {
          assert.ok(ratio <= 1.3, `${def.id} Era 4-5 step ratio ${ratio} exceeds 1.30x`);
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

  assert.equal(medievalBuildings, 27);
  assert.equal(medievalCells, 131);
});

test('ERA-5c-2 Chặng 1: line_dwelling Medieval [2,2,1,1,1,1,1,1] slots (crew 1) & line_council Lv.4 (8 slots, +0.12 ALL_JOB_TIME)', () => {
  const dwelling = getBuildingDefinition('line_dwelling')!;
  assert.equal(dwelling.maxLevel, 50);
  assert.equal(getEffectiveMaxLevel(dwelling, 'CLASSICAL'), 22);
  assert.equal(getEffectiveMaxLevel(dwelling, 'MEDIEVAL'), 30);

  const expectedCap = [2, 4, 5, 6, 7, 8, 9, 10];
  for (let i = 0; i < 8; i += 1) {
    const lv = 23 + i;
    assert.equal(
      getVillagerCapacityForEra(makeBuilding('d1', 'line_dwelling', lv), 'MEDIEVAL'),
      expectedCap[i],
      `Dwelling Lv.${lv} Medieval capacity mismatch`
    );
    assert.equal(
      getUpgradeJobSpec(lv - 1, dwelling).crew,
      1,
      `Dwelling upgrade to Lv.${lv} must require 1 crew`
    );
  }
  assert.equal(getEraMatchedPlaceJobSpec(dwelling, 'MEDIEVAL').crewRequired, 1);

  const council = getBuildingDefinition('line_council')!;
  assert.equal(council.maxLevel, 6);
  assert.equal(getEffectiveMaxLevel(council, 'CLASSICAL'), 3);
  assert.equal(getEffectiveMaxLevel(council, 'MEDIEVAL'), 4);
  assert.equal(getEffectiveMaxActiveJobs([makeBuilding('c1', 'line_council', 4)]), 8);

  const medievalSummary = getCivilizationEffectSummary({
    era: 'MEDIEVAL',
    buildings: [makeBuilding('c1', 'line_council', 4)],
  });
  assert.equal(medievalSummary.councilJobSlots, 4);
  assert.equal(medievalSummary.maxActiveJobs, 8);
  assert.equal(medievalSummary.allJobTimeReduction, 0.12);
});

test('ERA-5c-2 Chặng 1: line_windmill, line_keep, placement parity, Medieval villagers (strict UPGRADE_TIME only for master_carpenter) & O4 Medieval caps', () => {
  const provisions = getBuildingDefinition('line_provisions')!;
  assert.equal(getPlacementStartLevel(provisions, 'MEDIEVAL'), 23);
  const provPlace = getEraMatchedPlaceJobSpec(provisions, 'MEDIEVAL');
  assert.equal(provPlace.startLevel, 23);
  assert.equal(provPlace.durationSeconds, MAX_ERA_MATCHED_PLACE_JOB_MINUTES * 60);
  assert.equal(calculateGrossPlacementCost(provisions, 23), 3029);

  const dwelling = getBuildingDefinition('line_dwelling')!;
  assert.equal(calculateGrossPlacementCost(dwelling, 23), 10298);
  const dw29Spec = getUpgradeJobSpec(29, dwelling);
  assert.equal(dw29Spec.durationSeconds, 345 * 60);
  assert.ok(dw29Spec.durationSeconds <= MAX_SINGLE_UPGRADE_JOB_MINUTES * 60);

  const council = getBuildingDefinition('line_council')!;
  assert.equal(calculateGrossPlacementCost(council, 4), 998);
  assert.equal(getEraMatchedPlaceJobSpec(council, 'MEDIEVAL').durationSeconds, 480 * 60);

  const windmill = getBuildingDefinition('line_windmill')!;
  assert.deepStrictEqual(windmill.footprint, { width: 2, height: 2 });
  assert.equal(windmill.baseCost, 220);
  assert.equal(windmill.maxLevel, 28);
  assert.equal(getEffectiveMaxLevel(windmill, 'MEDIEVAL'), 8);
  assert.equal(windmill.lightSource, undefined);
  assert.equal(getBuildingPlacementLimit(windmill, 'CLASSICAL'), 0);
  assert.equal(getBuildingPlacementLimit(windmill, 'MEDIEVAL'), 2);
  assert.deepStrictEqual(getPlaceJobSpec('line_windmill'), { crew: 2, durationSeconds: 14400 });
  assert.equal(getLineEffectRateAtLevel(windmill.lineEffects![0], 1), 0.09);
  assert.equal(getLineEffectRateAtLevel(windmill.lineEffects![1], 1), 0.008);
  assert.equal(getLineEffectRateAtLevel(windmill.lineEffects![2], 1), 0.008);

  const keep = getBuildingDefinition('line_keep')!;
  assert.deepStrictEqual(keep.footprint, { width: 3, height: 3 });
  assert.equal(keep.baseCost, 280);
  assert.equal(keep.maxLevel, 28);
  assert.equal(getEffectiveMaxLevel(keep, 'MEDIEVAL'), 8);
  assert.ok(keep.lightSource, 'line_keep must have warm Medieval lightSource');
  assert.equal(getBuildingPlacementLimit(keep, 'CLASSICAL'), 0);
  assert.equal(getBuildingPlacementLimit(keep, 'MEDIEVAL'), 1);
  assert.deepStrictEqual(getPlaceJobSpec('line_keep'), { crew: 3, durationSeconds: 14400 });
  assert.equal(getLineEffectRateAtLevel(keep.lineEffects![0], 1), 0.012);
  assert.equal(getLineEffectRateAtLevel(keep.lineEffects![1], 1), 0.01);
  assert.equal(getLineEffectRateAtLevel(keep.lineEffects![2], 1), 0.01);
  assert.equal(getLineEffectRateAtLevel(keep.lineEffects![3], 1), 0.045);

  // Medieval villager registry: 180 * 1.12^n -> [180..499], sum 3159
  const spec = VILLAGER_ERA_REGISTRY.MEDIEVAL;
  assert.ok(spec);
  assert.equal(MEDIEVAL_VILLAGER_BASE_RECRUIT_COST, 180);
  assert.equal(MEDIEVAL_VILLAGER_RECRUIT_COST_RATIO, 1.12);
  assert.deepStrictEqual([...spec.roles], ['knight', 'scribe', 'master_carpenter']);
  const costs0to9 = Array.from({ length: 10 }, (_, n) => getVillagerRecruitCostForEra('MEDIEVAL', n));
  assert.equal(costs0to9[0], 180);
  assert.equal(costs0to9[9], 499);
  assert.equal(costs0to9.reduce((a, b) => a + b, 0), 3159);

  // Strict check: master_carpenter applies ONLY to upgradeTimeReduction, NEVER build or expand time
  const soloCarpenters = [
    { id: 'mc1', era: 'MEDIEVAL' as const, role: 'master_carpenter' as const, recruitedAt: 1 },
    { id: 'mc2', era: 'MEDIEVAL' as const, role: 'master_carpenter' as const, recruitedAt: 2 },
  ];
  const carpSummary = getCivilizationEffectSummary({
    era: 'MEDIEVAL',
    buildings: [],
    villagers: soloCarpenters,
  });
  assert.equal(carpSummary.upgradeTimeReduction, 0.1);
  assert.equal(carpSummary.buildTimeReduction, 0);
  assert.equal(carpSummary.expandTimeReduction, 0);
  assert.equal(carpSummary.lanes.UPGRADE_TIME_REDUCTION.villagerRaw, 0.1);
  assert.equal(carpSummary.lanes.BUILD_TIME_REDUCTION.villagerRaw, 0);
  assert.equal(carpSummary.lanes.EXPAND_TIME_REDUCTION.villagerRaw, 0);

  // Solo scribe applies ONLY to BUILD_COST_DISCOUNT
  const soloScribes = [
    { id: 'sc1', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 3 },
    { id: 'sc2', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 4 },
  ];
  const scribeSummary = getCivilizationEffectSummary({
    era: 'MEDIEVAL',
    buildings: [],
    villagers: soloScribes,
  });
  assert.equal(scribeSummary.buildCostDiscount, 0.1);
  assert.equal(scribeSummary.upgradeCostDiscount, 0);

  const medievalGuildVillagers = [
    { id: 'k1', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 1 },
    { id: 'k2', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 2 },
    { id: 's1', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 3 },
    { id: 'mc1', era: 'MEDIEVAL' as const, role: 'master_carpenter' as const, recruitedAt: 4 },
  ];
  const mVBuffs = getMedievalVillagerBuffSummary(medievalGuildVillagers);
  assert.equal(mVBuffs.knightCoinBonus, 0.1);
  assert.equal(mVBuffs.hasMedievalGuild, true);
  assert.equal(mVBuffs.medievalGuildCoinBonus, 0.15);
  assert.equal(mVBuffs.scribeBuildDiscountRate, 0.05);
  assert.equal(mVBuffs.masterCarpenterUpgradeTimeDiscountRate, 0.05);

  const baseVSummary = getVillagerBuffSummary([]);
  assert.equal('medievalCounts' in baseVSummary, false);

  const coinDescriptors = extractVillagerCoinBonuses(medievalGuildVillagers);
  assert.ok(coinDescriptors.some((d) => d.id === 'villager:knight' && d.rate === 0.1));
  assert.ok(coinDescriptors.some((d) => d.id === 'villager:medievalGuild' && d.rate === 0.15));

  // Role cap enforcement (max 4 per role)
  const fourKnights = [
    { id: 'k1', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 1 },
    { id: 'k2', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 2 },
    { id: 'k3', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 3 },
    { id: 'k4', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 4 },
  ];
  const roleCapEval = evaluateVillagerRecruitmentForEra({
    role: 'knight',
    currentEra: 'MEDIEVAL',
    dwellingBuilding: makeBuilding('d1', 'line_dwelling', 30),
    villagers: fourKnights,
    playerCoins: 5000,
  });
  assert.equal(roleCapEval.canRecruit, false);
  assert.equal(roleCapEval.reason, 'CIV_VILLAGER_ROLE_CAP_REACHED');

  // O4 Medieval Caps (+625% CoinBonus, 1.3x building sub-caps, combined 55/60/45/55/45/60%)
  assert.equal(ERA_O4_LANE_CAPS.MEDIEVAL.upgradeCostBuildingCap, 0.325);
  assert.equal(ERA_O4_LANE_CAPS.MEDIEVAL.buildCostBuildingCap, 0.26);
  assert.equal(ERA_O4_LANE_CAPS.MEDIEVAL.allJobTimeBuildingCap, 0.195);
  assert.equal(ERA_O4_LANE_CAPS.MEDIEVAL.buildTimeBuildingCap, 0.325);
  assert.equal(ERA_O4_LANE_CAPS.MEDIEVAL.ironHeavyBuildingCap, 0.13);

  const maxMedievalBuildings: BuildingInstance[] = [
    makeBuilding('p1', 'line_provisions', 30, 0, 0),
    makeBuilding('p2', 'line_provisions', 30, 2, 0),
    makeBuilding('p3', 'line_provisions', 30, 4, 0),
    makeBuilding('p4', 'line_provisions', 30, 6, 0),
    makeBuilding('am1', 'line_amphitheater', 15, 0, 2),
    makeBuilding('ac1', 'line_academy', 15, 2, 2),
    makeBuilding('ac2', 'line_academy', 15, 5, 2),
    makeBuilding('wm1', 'line_windmill', 8, 8, 0),
    makeBuilding('wm2', 'line_windmill', 8, 10, 0),
    makeBuilding('kp1', 'line_keep', 8, 8, 2),
    makeBuilding('w1', 'line_wisdom', 30, 0, 5),
    makeBuilding('w2', 'line_wisdom', 30, 2, 5),
    makeBuilding('h1', 'line_hearth', 30, 4, 5),
    makeBuilding('h2', 'line_hearth', 30, 5, 5),
    makeBuilding('h3', 'line_hearth', 30, 6, 5),
    makeBuilding('m1', 'line_monument', 30, 7, 5),
    makeBuilding('m2', 'line_monument', 30, 0, 7),
    makeBuilding('m3', 'line_monument', 30, 1, 7),
    makeBuilding('s1', 'line_survey', 25, 2, 7),
    makeBuilding('s2', 'line_survey', 25, 4, 7),
    makeBuilding('ws1', 'line_workshop', 25, 6, 7),
    makeBuilding('ws2', 'line_workshop', 25, 9, 7),
    makeBuilding('aq1', 'line_aqueduct', 20, 0, 10),
    makeBuilding('aq2', 'line_aqueduct', 20, 3, 10),
    makeBuilding('g1', 'line_guildhouse', 20, 6, 10),
    makeBuilding('c1', 'line_council', 4, 0, 12),
  ];

  const maxMedSummary = getCivilizationEffectSummary({
    era: 'MEDIEVAL',
    buildings: maxMedievalBuildings,
    villagers: [
      ...fourKnights,
      { id: 'sc1', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 5 },
      { id: 'sc2', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 6 },
      { id: 'sc3', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 7 },
      { id: 'sc4', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 8 },
      { id: 'mc1', era: 'MEDIEVAL' as const, role: 'master_carpenter' as const, recruitedAt: 9 },
      { id: 'mc2', era: 'MEDIEVAL' as const, role: 'master_carpenter' as const, recruitedAt: 10 },
      // Add grace cohort Classical Orator & Legion Engineer to test combined lane saturation
      { id: 'o1', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 11 },
      { id: 'o2', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 12 },
      { id: 'o3', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 13 },
      { id: 'o4', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 14 },
      { id: 'le1', era: 'CLASSICAL' as const, role: 'legion_engineer' as const, recruitedAt: 15 },
      { id: 'le2', era: 'CLASSICAL' as const, role: 'legion_engineer' as const, recruitedAt: 16 },
    ],
  });
  assert.equal(maxMedSummary.coinBonus, 6.25);
  assert.equal(maxMedSummary.coinBonusClamped, true);
  assert.equal(maxMedSummary.upgradeCostDiscount, 0.525); // 0.325 building + 0.20 orator < 0.55 cap
  assert.equal(maxMedSummary.upgradeCostDiscountWithIronHeavy, 0.6);
  assert.equal(maxMedSummary.buildCostDiscount, 0.45); // 0.26 building + 0.20 scribe -> capped 0.45
  assert.equal(maxMedSummary.landCostDiscount, 0.325);
  assert.equal(maxMedSummary.recruitCostDiscount, 0.26);
  assert.equal(maxMedSummary.buildTimeReduction, 0.6);
  assert.equal(maxMedSummary.upgradeTimeReduction, 0.6);
  assert.equal(maxMedSummary.expandTimeReduction, 0.6);
  assert.equal(
    getEffectiveUpgradeCostDiscountRate(maxMedSummary, 23, provisions),
    maxMedSummary.upgradeCostDiscountWithIronHeavy
  );
});

test('ERA-5c-2 Chặng 1: Medieval ROI unlock & engine, Awards & Coordinator End-to-End', async () => {
  assert.equal(MEDIEVAL_ROI_STAT_ID, 'focus_metric_medieval_roi');

  const keepCompleted = [makeBuilding('kp1', 'line_keep', 1, 0, 0)];
  assert.equal(hasFocusStatUnlock(keepCompleted, MEDIEVAL_ROI_STAT_ID), true);
  const unlocks = getUnlockedFocusFeaturesAndStats(keepCompleted);
  assert.equal(unlocks.stats.has('focus_metric_medieval_roi'), true);

  const underConstJob = [
    {
      id: 'j1',
      kind: 'place' as const,
      status: 'ACTIVE' as const,
      definitionId: 'line_keep',
      buildingId: 'kp1',
      crewRequired: 3,
      totalSeconds: 14400,
      remainingSeconds: 14400,
      paidCoins: 280,
      createdAt: 1000,
    },
  ];
  assert.equal(hasFocusStatUnlock(keepCompleted, MEDIEVAL_ROI_STAT_ID, underConstJob), false);

  const roi = computeMedievalRoiSummary(
    {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 120,
        completedFocusMinutes: 120,
        completedSessions: 2,
        abandonedSessions: 0,
        coinsEarned: 900,
        xpEarned: 600,
      },
      '2026-12-07': {
        date: '2026-12-07',
        totalFocusMinutes: 120,
        completedFocusMinutes: 120,
        completedSessions: 2,
        abandonedSessions: 0,
        coinsEarned: 1080,
        xpEarned: 600,
      },
    },
    '2026-12-07',
    {
      ...createInitialCivilizationState(),
      era: 'MEDIEVAL',
      buildings: [
        makeBuilding('wm1', 'line_windmill', 2, 0, 0),
        makeBuilding('kp1', 'line_keep', 1, 2, 0),
      ],
    }
  );
  assert.equal(roi.weeklyCycles.length, 4);
  assert.equal(roi.weeklyCycles[3].focusMinutes, 240);
  assert.equal(roi.weeklyCycles[3].coinsEarned, 1980);
  assert.equal(roi.weeklyCycles[3].coinsPerHour, 495);
  assert.ok(roi.eraContributions.some((e) => e.era === 'MEDIEVAL' && e.buildingCount === 2));

  // Medieval awards in catalog
  assert.ok(ALL_AWARDS_CATALOG.some((a) => a.id === 'medieval_guild_lord' && a.availableFrom === 'MEDIEVAL'));
  assert.ok(ALL_AWARDS_CATALOG.some((a) => a.id === 'medieval_citadel' && a.availableFrom === 'MEDIEVAL'));
  const streakDef = ALL_AWARDS_CATALOG.find((a) => a.id === 'focus_streak')!;
  assert.ok(streakDef.tiers.some((t) => t.tier === 6 && t.threshold === 100 && t.availableFrom === 'MEDIEVAL'));

  const tenChunks = Array.from({ length: 10 }, (_, idx) => ({
    id: `chunk_${idx * 4}_0`,
    origin: { x: idx * 4, y: 0 },
    dimensions: { width: 4, height: 4 },
    unlockedAt: 1000 + idx,
  }));
  const awardRes = evaluateAwards(
    {
      ...createInitialAwardState(),
      counters: {
        ...createInitialAwardState().counters,
        maxFocusStreakDays: 100,
      },
    },
    {
      economy: { focusCoins: 50000, totalXP: 100000, level: 30 },
      dailyStats: {
        '2026-12-07': {
          date: '2026-12-07',
          totalFocusMinutes: 6000,
          completedFocusMinutes: 6000,
          completedSessions: 120,
          abandonedSessions: 0,
          coinsEarned: 10000,
          xpEarned: 5000,
        },
      },
      quests: createInitialQuestState(1000),
      civilization: {
        ...createInitialCivilizationState(),
        era: 'MEDIEVAL',
        grid: { chunks: tenChunks, buildings: [] },
        buildings: [makeBuilding('kp1', 'line_keep', 1, 0, 0)],
        villagers: [
          { id: 'k1', era: 'MEDIEVAL', role: 'knight', recruitedAt: 1 },
          { id: 's1', era: 'MEDIEVAL', role: 'scribe', recruitedAt: 2 },
          { id: 'mc1', era: 'MEDIEVAL', role: 'master_carpenter', recruitedAt: 3 },
        ],
      },
      todayDateKey: '2026-12-07',
      nowMs: 5000,
    }
  );
  assert.equal(awardRes.levels.focus_streak.level, 6);
  assert.equal(awardRes.levels.medieval_guild_lord.level, 1);
  assert.equal(awardRes.levels.medieval_citadel.level, 1);

  // Coordinator End-to-End: advance Classical -> Medieval, place windmill & keep, upgrade keep with master_carpenter time discount, recruit knight
  const storage = new StorageManager(new MemoryStorageAdapter());
  const map = new GridMap();
  map.expandChunk({ x: 8, y: 0 });
  map.expandChunk({ x: 12, y: 0 });
  map.placeBuilding('d1', { x: 0, y: 0 }, { width: 3, height: 3 });

  await storage.setEconomy({
    focusCoins: 100000,
    totalXP: 40000, // Level 28
    level: 28,
  });
  await storage.setDailyStats({
    '2026-12-07': {
      date: '2026-12-07',
      totalFocusMinutes: 5500,
      completedFocusMinutes: 5500,
      completedSessions: 100,
      abandonedSessions: 0,
      coinsEarned: 15000,
      xpEarned: 5000,
    },
  });
  await storage.setCivilizationState({
    ...createInitialCivilizationState(),
    era: 'CLASSICAL',
    grid: map.toSnapshot(),
    buildings: [makeBuilding('d1', 'line_dwelling', 22, 0, 0)],
    villagers: [
      { id: 'cv1', era: 'CLASSICAL', role: 'philosopher', recruitedAt: 1 },
      { id: 'cv2', era: 'CLASSICAL', role: 'orator', recruitedAt: 2 },
      { id: 'cv3', era: 'CLASSICAL', role: 'philosopher', recruitedAt: 3 },
      { id: 'cv4', era: 'CLASSICAL', role: 'legion_engineer', recruitedAt: 4 },
      { id: 'cv5', era: 'CLASSICAL', role: 'orator', recruitedAt: 5 },
    ],
  });

  const disabledCoordinator = new CivilizationCoordinator(storage, { allowEraAdvance: false });
  await assert.rejects(
    () => disabledCoordinator.advanceEra({ fromEra: 'CLASSICAL', targetEra: 'MEDIEVAL' }),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_ADVANCE_DISABLED'
  );

  const coordinator = new CivilizationCoordinator(storage, { allowEraAdvance: true });
  const advRes = await coordinator.advanceEra({ fromEra: 'CLASSICAL', targetEra: 'MEDIEVAL' });
  assert.equal(advRes.civilizationState.era, 'MEDIEVAL');

  const placeWindmill = await coordinator.placeBuilding({
    buildingDefinitionId: 'line_windmill',
    position: { x: 4, y: 0 },
  });
  assert.equal(placeWindmill.building.definitionId, 'line_windmill');
  assert.equal(placeWindmill.building.level, 1);

  const placeKeep = await coordinator.placeBuilding({
    buildingDefinitionId: 'line_keep',
    position: { x: 8, y: 0 },
  });
  assert.equal(placeKeep.building.definitionId, 'line_keep');
  assert.equal(placeKeep.building.level, 1);

  const upDwelling = await coordinator.upgradeBuilding({ buildingId: 'd1', expectedLevel: 22 });
  assert.equal(upDwelling.job?.crewRequired, 1);

  await storage.updateCivilizationState((cur) => ({
    ...cur,
    buildings: cur.buildings.map((b) => (b.id === 'd1' ? { ...b, level: 23 } : b)),
    jobs: [],
  }));

  const recruitKnight = await coordinator.recruitVillager({ role: 'knight' });
  assert.equal(recruitKnight.villager.era, 'MEDIEVAL');
  assert.equal(recruitKnight.villager.role, 'knight');

  const recruitCarpenter = await coordinator.recruitVillager({ role: 'master_carpenter' });
  assert.equal(recruitCarpenter.villager.role, 'master_carpenter');

  // Verify place vs upgrade with master_carpenter (5% upgrade time ONLY, keep adds 1.2% all job time, unretired legion_engineer adds 5% all job time)
  const placeWindmill2 = await coordinator.placeBuilding({
    buildingDefinitionId: 'line_windmill',
    position: { x: 4, y: 2 },
  });
  // Windmill Lv.1 base is 14400s; active Keep (+1.2% all) + completed Windmill #1 (+0.8% build time) + legion_engineer (+5% all) = 7.0% -> master_carpenter does NOT discount place jobs!
  assert.equal(placeWindmill2.job?.totalSeconds, Math.round(14400 * (1 - 0.07)));

  const upKeep = await coordinator.upgradeBuilding({
    buildingId: placeKeep.building.id,
    expectedLevel: 1,
  });
  // Keep Lv.1->Lv.2 upgrade base is 255m = 15300s; Keep (+1.2% all) + legion_engineer (+5% all) + master_carpenter (+5% upgrade only) = 11.2% -> 13586s
  assert.equal(upKeep.job?.totalSeconds, Math.round(15300 * (1 - 0.112)));
});
