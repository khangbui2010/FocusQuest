import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  ALL_BUILDING_DEFINITIONS,
  buildEraBands,
  calculateGrossPlacementCost,
  calculateUpgradeCost,
  getBuildingDefinition,
  getLineEffectRateAtLevel,
  getLineTotalEffectAtLevel,
  getPlacementStartLevel,
  UNIFIED_BUILDING_LINES,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  CIVILIZATION_ERAS,
  CivilizationEra,
  getEraIndex,
  isEraAtLeast,
  isEraUnlocked,
} from '../../src/core/civilization/buildingTypes.ts';
import { getBuildingPlacementLimit } from '../../src/core/civilization/buildingUpgrade.ts';
import {
  BASE_ACTIVE_CONSTRUCTION_JOBS,
  ERA_O4_LANE_CAPS,
  MAX_ACTIVE_CONSTRUCTION_JOBS_CAP,
  MAX_ERA_MATCHED_PLACE_JOB_MINUTES,
  MAX_SINGLE_UPGRADE_JOB_MINUTES,
} from '../../src/core/civilization/constants.ts';
import {
  applyEraAdvance,
  ERA_ADVANCE_FEE_DATA,
  ERA_CONFIG_TABLE,
  ERA_LEVEL_RULES,
  getEffectiveMaxLevel,
  getEraAdvanceRequirements,
  getEraCoinBonusCap,
  getEraUpgradeCap,
  isEraImplemented,
} from '../../src/core/civilization/eraRules.ts';
import {
  getEffectiveMaxActiveJobs,
  getEraMatchedPlaceJobSpec,
  getUpgradeJobSpec,
  getUpgradeJobSpecForBand,
  UPGRADE_JOB_BAND_RULES,
} from '../../src/core/civilization/jobs.ts';
import {
  getExpansionCost,
  getExpansionRequiredLevel,
} from '../../src/core/civilization/landExpansion.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { getCivilizationEffectSummary } from '../../src/core/civilization/civilizationBonusHelper.ts';
import {
  getBronzeVillagerCapacity,
  getBronzeVillagerRecruitCost,
  getIronVillagerCapacity,
  getIronVillagerRecruitCost,
  getVillagerCapacity,
  getVillagerCapacityForEra,
  getVillagerRecruitCost,
  getVillagerRecruitCostForEra,
  Villager,
} from '../../src/core/civilization/villager.ts';
import { getVillagerBuffSummary } from '../../src/core/civilization/villagerBuffs.ts';
import { formatCoins } from '../../src/ui/utils/formatters.ts';
import { AppError } from '../../src/types/errors.ts';

interface GoldenBaseline {
  eraRules: Record<string, {
    upgradeCap: number;
    coinBonusCap: number;
    advanceRequirements: unknown;
  }>;
  buildings: Array<{
    id: string;
    footprint: { width: number; height: number };
    baseCost: number;
    maxLevel: number;
    upgrades: Array<{
      fromLevel: number;
      toLevel: number;
      cost: number;
      job: { crew: number; durationSeconds: number };
    }>;
    effectsByLevel: Array<{
      level: number;
      lanes: Record<string, { marginal: number; cumulative: number }>;
    }>;
    byEra: Record<string, {
      placementLimit: number | null;
      effectiveMaxLevel: number;
      placementStartLevel: number;
      grossPlacementCost: number;
      eraMatchedPlaceJob: { crewRequired: number; durationSeconds: number; startLevel: number };
    }>;
  }>;
  villagerRecruitment: {
    stoneCost_0to9: number[];
    stoneCost_1to10_withFounder: number[];
    bronzeCost_0to9: number[];
    ironCost_0to9: number[];
    dwellingCapacityByLevel_1to15: Array<{
      level: number;
      stone: number;
      bronze: number;
      iron: number;
    }>;
  };
  sampleVillagerSummary: Record<string, unknown>;
  sampleMaxIronSummary: Record<string, unknown>;
  councilSlots: {
    noCouncil: number;
    councilLv1: number;
    councilLv2: number;
  };
  landExpansions: Array<{
    purchaseIndex: number;
    grossCost: number;
    requiredLevel: number;
  }>;
}

function loadGoldenBaseline(): GoldenBaseline {
  const filePath = path.resolve(process.cwd(), '__tests__/fixtures/era1to3GoldenBaseline.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as GoldenBaseline;
}

test('ERA-5b Chặng 1: Canonical 11-Era order, band widths [5,5,5,7,8,9,11,12,14,16,18], Lv.110 cap & helpers', () => {
  assert.deepStrictEqual(CIVILIZATION_ERAS, [
    'STONE_AGE',
    'BRONZE_AGE',
    'IRON_AGE',
    'CLASSICAL',
    'MEDIEVAL',
    'RENAISSANCE',
    'INDUSTRIAL',
    'ELECTRIC',
    'MODERN',
    'FUTURISTIC',
    'INTERPLANETARY',
  ]);
  assert.equal(CIVILIZATION_ERAS.length, 11);

  assert.equal(getEraIndex('STONE_AGE'), 0);
  assert.equal(getEraIndex('CLASSICAL'), 3);
  assert.equal(getEraIndex('MEDIEVAL'), 4);
  assert.equal(getEraIndex('RENAISSANCE'), 5);
  assert.equal(getEraIndex('INDUSTRIAL'), 6);
  assert.equal(getEraIndex('INTERPLANETARY'), 10);

  assert.equal(isEraAtLeast('CLASSICAL', 'IRON_AGE'), true);
  assert.equal(isEraAtLeast('IRON_AGE', 'CLASSICAL'), false);
  assert.equal(isEraUnlocked('RENAISSANCE', 'MEDIEVAL'), true);

  // Band widths sum to 110 at Era 11
  const expectedCumulativeCaps = [5, 10, 15, 22, 30, 39, 50, 62, 76, 92, 110];
  CIVILIZATION_ERAS.forEach((era, idx) => {
    assert.equal(getEraUpgradeCap(era), expectedCumulativeCaps[idx], `${era} upgradeCap mismatch`);
    assert.equal(ERA_LEVEL_RULES[era].upgradeCap, expectedCumulativeCaps[idx]);
    assert.equal(ERA_CONFIG_TABLE[era].upgradeCap, expectedCumulativeCaps[idx]);
  });

  // Implementation flags: Era 1-7 implemented, Era 8-11 unimplemented in P-Era7-1
  assert.equal(isEraImplemented('STONE_AGE'), true);
  assert.equal(isEraImplemented('BRONZE_AGE'), true);
  assert.equal(isEraImplemented('IRON_AGE'), true);
  assert.equal(isEraImplemented('CLASSICAL'), true);
  assert.equal(isEraImplemented('MEDIEVAL'), true);
  assert.equal(isEraImplemented('RENAISSANCE'), true);
  assert.equal(isEraImplemented('INDUSTRIAL'), true);
  for (const era of CIVILIZATION_ERAS.slice(7)) {
    assert.equal(isEraImplemented(era), false, `${era} must stay unimplemented in P-Era7-1`);
  }
});

test('ERA-5b Chặng 1: Data-driven CoinBonus caps, O4 caps, and Era Advance fee data (never silently falling back to Iron)', () => {
  const expectedCoinBonusCaps: Record<CivilizationEra, number> = {
    STONE_AGE: 1.5,
    BRONZE_AGE: 2.5,
    IRON_AGE: 3.5,
    CLASSICAL: 4.75,
    MEDIEVAL: 6.25,
    RENAISSANCE: 8.0,
    INDUSTRIAL: 10.0,
    ELECTRIC: 12.5,
    MODERN: 15.5,
    FUTURISTIC: 19.0,
    INTERPLANETARY: 23.0,
  };
  for (const era of CIVILIZATION_ERAS) {
    assert.equal(getEraCoinBonusCap(era), expectedCoinBonusCaps[era]);
    assert.ok(ERA_O4_LANE_CAPS[era], `Missing ERA_O4_LANE_CAPS for ${era}`);
  }

  // Fee data for Era 4-10 transitions is registered in data table (PACE-2b)
  assert.deepStrictEqual(ERA_ADVANCE_FEE_DATA.IRON_AGE, {
    fromEra: 'IRON_AGE',
    nextEra: 'CLASSICAL',
    feeCoins: 10400,
    minTotalFocusMinutes: 2340,
  });
  assert.deepStrictEqual(ERA_ADVANCE_FEE_DATA.CLASSICAL, {
    fromEra: 'CLASSICAL',
    nextEra: 'MEDIEVAL',
    feeCoins: 18500,
    minTotalFocusMinutes: 4200,
  });
  assert.deepStrictEqual(ERA_ADVANCE_FEE_DATA.MEDIEVAL, {
    fromEra: 'MEDIEVAL',
    nextEra: 'RENAISSANCE',
    feeCoins: 32000,
    minTotalFocusMinutes: 6780,
  });
  assert.deepStrictEqual(ERA_ADVANCE_FEE_DATA.RENAISSANCE, {
    fromEra: 'RENAISSANCE',
    nextEra: 'INDUSTRIAL',
    feeCoins: 58000,
    minTotalFocusMinutes: 10200,
  });

  // Medieval -> Renaissance is now enabled; advancing from Renaissance to unimplemented Industrial remains blocked
  assert.deepStrictEqual(getEraAdvanceRequirements('MEDIEVAL'), {
    ...ERA_ADVANCE_FEE_DATA.MEDIEVAL!,
    minPlayerLevel: 1,
    minLandExpansions: 0,
    buildingRequirements: [],
    villagerRequirements: [],
  });
  // Renaissance -> Industrial is now implemented; advancing from Industrial to unimplemented Electric remains blocked
  assert.deepStrictEqual(getEraAdvanceRequirements('RENAISSANCE'), {
    ...ERA_ADVANCE_FEE_DATA.RENAISSANCE!,
    minPlayerLevel: 1,
    minLandExpansions: 0,
    buildingRequirements: [],
    villagerRequirements: [],
  });
  assert.equal(getEraAdvanceRequirements('INDUSTRIAL'), null);
  const industrialCiv = { ...createInitialCivilizationState(), era: 'INDUSTRIAL' as const };
  assert.throws(
    () => applyEraAdvance(industrialCiv, 'INDUSTRIAL', 'ELECTRIC', 15000),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_TARGET_INVALID'
  );
});

test('ERA-5b Chặng 1: Golden Baseline 100% parity for Era 1-3 buildings, costs, durations, effects, limits & land expansions', () => {
  const golden = loadGoldenBaseline();
  const era1to3Lines = UNIFIED_BUILDING_LINES.filter((def) => isEraUnlocked('IRON_AGE', def.unlockEra ?? def.era));
  assert.equal(era1to3Lines.length, golden.buildings.length);

  for (const era of ['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE'] as const) {
    assert.equal(getEraUpgradeCap(era), golden.eraRules[era].upgradeCap);
    assert.equal(getEraCoinBonusCap(era), golden.eraRules[era].coinBonusCap);
    if (era === 'IRON_AGE') {
      assert.equal(golden.eraRules.IRON_AGE.advanceRequirements, null);
      assert.deepStrictEqual(getEraAdvanceRequirements('IRON_AGE'), {
        ...ERA_ADVANCE_FEE_DATA.IRON_AGE!,
        minPlayerLevel: 1,
        minLandExpansions: 0,
        buildingRequirements: [],
        villagerRequirements: [],
      });
    } else {
      assert.deepStrictEqual(getEraAdvanceRequirements(era), golden.eraRules[era].advanceRequirements);
    }
  }

  for (const gb of golden.buildings) {
    const def = getBuildingDefinition(gb.id);
    if (!def) {
      assert.fail(`Missing building ${gb.id}`);
    }
    assert.deepStrictEqual(def.footprint, gb.footprint);
    assert.equal(def.baseCost, gb.baseCost);
    assert.equal(getEffectiveMaxLevel(def, 'IRON_AGE'), gb.maxLevel);
    assert.equal(def.maxLevel, gb.maxLevel + (gb.id === 'line_council' ? 4 : 35));

    for (const up of gb.upgrades) {
      assert.equal(calculateUpgradeCost(def, up.fromLevel), up.cost, `${gb.id} cost Lv.${up.fromLevel}`);
      // P6.12: line_dwelling now requires crew=1 (DWELLING_CREW_REQUIRED=1) instead of historical 0.
      const expectedJob: { crew: number; durationSeconds: number } =
        def.id === 'line_dwelling' ? { ...up.job, crew: 1 } : up.job;
      assert.deepStrictEqual(getUpgradeJobSpec(up.fromLevel, def), expectedJob, `${gb.id} job Lv.${up.fromLevel}`);
    }

    const lineEffects = def.lineEffects ?? [];
    for (const effEntry of gb.effectsByLevel) {
      for (const [lane, vals] of Object.entries(effEntry.lanes)) {
        const foundCurve = lineEffects.find((e) => e.lane === lane);
        if (!foundCurve) {
          assert.fail(`${gb.id} missing lane ${lane}`);
        }
        assert.equal(getLineEffectRateAtLevel(foundCurve, effEntry.level), vals.marginal);
        assert.equal(getLineTotalEffectAtLevel(foundCurve, effEntry.level), vals.cumulative);
      }
    }

    for (const era of ['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE'] as const) {
      const expectedEra = gb.byEra[era];
      assert.equal(getBuildingPlacementLimit(def, era), expectedEra.placementLimit);
      assert.equal(getEffectiveMaxLevel(def, era), expectedEra.effectiveMaxLevel);
      const startLv = getPlacementStartLevel(def, era);
      assert.equal(startLv, expectedEra.placementStartLevel);
      assert.equal(calculateGrossPlacementCost(def, startLv), expectedEra.grossPlacementCost);
      const expectedPlaceJob: { startLevel: number; durationSeconds: number; crewRequired: number } =
        def.id === 'line_dwelling'
          ? { ...expectedEra.eraMatchedPlaceJob, crewRequired: 1 }
          : expectedEra.eraMatchedPlaceJob;
      assert.deepStrictEqual(getEraMatchedPlaceJobSpec(def, era), expectedPlaceJob);
    }
  }

  assert.equal(getEffectiveMaxActiveJobs([]), golden.councilSlots.noCouncil);
  assert.equal(
    getEffectiveMaxActiveJobs([{ id: 'c1', definitionId: 'line_council', level: 1 }]),
    golden.councilSlots.councilLv1
  );
  assert.equal(
    getEffectiveMaxActiveJobs([{ id: 'c1', definitionId: 'line_council', level: 2 }]),
    golden.councilSlots.councilLv2
  );

  for (const exp of golden.landExpansions) {
    assert.equal(getExpansionCost(exp.purchaseIndex), exp.grossCost);
    assert.equal(getExpansionRequiredLevel(exp.purchaseIndex), exp.requiredLevel);
  }
});

test('ERA-5b Chặng 1: Job duration caps (360m upgrade / 480m place) from Era 4+ & Council dynamic slots (4->14)', () => {
  assert.equal(MAX_SINGLE_UPGRADE_JOB_MINUTES, 360);
  assert.equal(MAX_ERA_MATCHED_PLACE_JOB_MINUTES, 480);
  assert.equal(BASE_ACTIVE_CONSTRUCTION_JOBS, 4);
  assert.equal(MAX_ACTIVE_CONSTRUCTION_JOBS_CAP, 14);

  // All 11 eras exist in UPGRADE_JOB_BAND_RULES
  for (const era of CIVILIZATION_ERAS) {
    assert.ok(UPGRADE_JOB_BAND_RULES[era], `Missing UPGRADE_JOB_BAND_RULES[${era}]`);
  }

  // Era 4+ upgrade job duration is capped at 360 minutes (21600s) even at Lv.18 of band
  assert.equal(getUpgradeJobSpecForBand('CLASSICAL', 1).durationSeconds, 180 * 60);
  assert.equal(getUpgradeJobSpecForBand('CLASSICAL', 7).durationSeconds, 270 * 60);
  assert.equal(getUpgradeJobSpecForBand('MEDIEVAL', 1).durationSeconds, 240 * 60);
  assert.equal(getUpgradeJobSpecForBand('MEDIEVAL', 8).durationSeconds, 345 * 60);
  assert.equal(getUpgradeJobSpecForBand('RENAISSANCE', 1).durationSeconds, 280 * 60);
  assert.equal(getUpgradeJobSpecForBand('RENAISSANCE', 9).durationSeconds, 360 * 60);
  assert.equal(getUpgradeJobSpecForBand('INTERPLANETARY', 18).durationSeconds, 360 * 60);

  // Synthetic 11-era tapered band check: no overflow up to Lv.110 & 480m cap on Era-matched placement
  const widths = [5, 5, 5, 7, 8, 9, 11, 12, 14, 16, 18];
  const mults = [1.32, 1.32, 1.32, 1.07, 1.05, 1.04, 1.03, 1.025, 1.02, 1.015, 1.012];
  let cursor = 1;
  const bandInputs = CIVILIZATION_ERAS.map((era, idx) => {
    const minLevel = cursor;
    const maxLevel = cursor + widths[idx] - 1;
    cursor = maxLevel + 1;
    // Also verify visualSkinId supports 2-Era / 1-skin pooling for Era 7-11
    const visualSkinId =
      idx >= 6 && idx <= 7 ? 'INDUSTRIAL_PAIR' : idx >= 8 && idx <= 9 ? 'MODERN_PAIR' : era;
    return {
      bandId: era,
      visualSkinId,
      era,
      minLevel,
      maxLevel,
      costMultiplier: mults[idx],
      nameKey: `test.${era}.name`,
      descKey: `test.${era}.desc`,
      spriteId: `test_${visualSkinId}`,
    };
  });
  const bands = buildEraBands(12, [], bandInputs);
  assert.equal(bands[10].maxLevel, 110);
  assert.equal(bands[6].visualSkinId, bands[7].visualSkinId);

  const syntheticDef = {
    ...ALL_BUILDING_DEFINITIONS[1],
    id: 'synthetic_dwelling_11',
    maxLevel: 110,
    skinBands: bands,
  };
  const lv109Cost = calculateUpgradeCost(syntheticDef, 109);
  assert.ok(lv109Cost > 0 && lv109Cost < 50_000 && Number.isSafeInteger(lv109Cost));

  const placeAtInterplanetary = getEraMatchedPlaceJobSpec(syntheticDef, 'INTERPLANETARY');
  assert.equal(placeAtInterplanetary.startLevel, 93);
  assert.equal(placeAtInterplanetary.durationSeconds, 480 * 60);

  // Council scales dynamically up to 14 (4 base + 10 Council levels)
  assert.equal(
    getEffectiveMaxActiveJobs([{ id: 'c1', definitionId: 'line_council', level: 5 }]),
    9
  );
  assert.equal(
    getEffectiveMaxActiveJobs([{ id: 'c1', definitionId: 'line_council', level: 10 }]),
    14
  );
});

test('ERA-5b Chặng 1: formatCoins supports 12-digit and trillion figures cleanly without K/M/B/T suffix', () => {
  assert.equal(formatCoins(999_999_999_999, 'en'), '999,999,999,999');
  assert.equal(formatCoins(999_999_999_999, 'vi'), '999.999.999.999');
  assert.equal(formatCoins(1_550_000_000_000, 'en'), '1,550,000,000,000');
  assert.equal(formatCoins(-2_500_000_000_000, 'en'), '-2,500,000,000,000');
});

test('ERA-5b Chặng 2: Golden Baseline 100% parity for unified villager recruitment, sampleVillagerSummary & sampleMaxIronSummary', () => {
  const golden = loadGoldenBaseline();
  const vr = golden.villagerRecruitment;

  assert.deepStrictEqual(
    Array.from({ length: 10 }, (_, n) => getVillagerRecruitCostForEra('STONE_AGE', n)),
    vr.stoneCost_0to9
  );
  assert.deepStrictEqual(
    Array.from({ length: 10 }, (_, n) => getVillagerRecruitCost(n + 1)),
    vr.stoneCost_1to10_withFounder
  );
  assert.deepStrictEqual(
    Array.from({ length: 10 }, (_, n) => getBronzeVillagerRecruitCost(n)),
    vr.bronzeCost_0to9
  );
  assert.deepStrictEqual(
    Array.from({ length: 10 }, (_, n) => getIronVillagerRecruitCost(n)),
    vr.ironCost_0to9
  );

  for (const row of vr.dwellingCapacityByLevel_1to15) {
    const dw = { level: row.level };
    assert.equal(getVillagerCapacity(dw), row.stone);
    assert.equal(getVillagerCapacityForEra(dw, 'STONE_AGE'), row.stone);
    assert.equal(getBronzeVillagerCapacity(dw), row.bronze);
    assert.equal(getVillagerCapacityForEra(dw, 'BRONZE_AGE'), row.bronze);
    assert.equal(getIronVillagerCapacity(dw), row.iron);
    assert.equal(getVillagerCapacityForEra(dw, 'IRON_AGE'), row.iron);
  }

  const sampleVillagers: Villager[] = [
    { id: 'sv1', era: 'STONE_AGE', role: 'elder', recruitedAt: 1 },
    { id: 'sv2', era: 'STONE_AGE', role: 'crafter', recruitedAt: 2 },
    { id: 'sv3', era: 'STONE_AGE', role: 'crafter', recruitedAt: 3 },
    { id: 'sv4', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 4 },
    { id: 'bv1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 5 },
    { id: 'bv2', era: 'BRONZE_AGE', role: 'merchant', recruitedAt: 6 },
    { id: 'bv3', era: 'BRONZE_AGE', role: 'mason', recruitedAt: 7 },
    { id: 'iv1', era: 'IRON_AGE', role: 'metallurgist', recruitedAt: 8 },
    { id: 'iv2', era: 'IRON_AGE', role: 'broker', recruitedAt: 9 },
    { id: 'iv3', era: 'IRON_AGE', role: 'architect', recruitedAt: 10 },
  ];
  const sampleSummary = getVillagerBuffSummary(sampleVillagers, 'crafter', false);
  assert.deepStrictEqual(sampleSummary, golden.sampleVillagerSummary);

  const maxIronBuildings = [
    { id: 'dw', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 15, placedAt: 1 },
    ...Array.from({ length: 4 }, (_, i) => ({
      id: `pv_${i}`,
      definitionId: 'line_provisions',
      position: { x: i * 2, y: 4 },
      level: 15,
      placedAt: 2 + i,
    })),
    { id: 'ws1', definitionId: 'line_workshop', position: { x: 0, y: 6 }, level: 10, placedAt: 10 },
    { id: 'ws2', definitionId: 'line_workshop', position: { x: 2, y: 6 }, level: 10, placedAt: 11 },
    { id: 'sv1', definitionId: 'line_survey', position: { x: 4, y: 6 }, level: 10, placedAt: 12 },
    { id: 'sv2', definitionId: 'line_survey', position: { x: 6, y: 6 }, level: 10, placedAt: 13 },
    ...Array.from({ length: 2 }, (_, i) => ({
      id: `wd_${i}`,
      definitionId: 'line_wisdom',
      position: { x: i * 2, y: 8 },
      level: 15,
      placedAt: 14 + i,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      id: `hr_${i}`,
      definitionId: 'line_hearth',
      position: { x: 4 + i, y: 8 },
      level: 15,
      placedAt: 16 + i,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      id: `mn_${i}`,
      definitionId: 'line_monument',
      position: { x: 7 + i, y: 8 },
      level: 15,
      placedAt: 19 + i,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      id: `gr_${i}`,
      definitionId: 'line_garden',
      position: { x: 10 + i, y: 8 },
      level: 10,
      placedAt: 22 + i,
    })),
    { id: 'aq1', definitionId: 'line_aqueduct', position: { x: 0, y: 10 }, level: 5, placedAt: 25 },
    { id: 'aq2', definitionId: 'line_aqueduct', position: { x: 3, y: 10 }, level: 5, placedAt: 26 },
    { id: 'cn1', definitionId: 'line_council', position: { x: 6, y: 10 }, level: 2, placedAt: 27 },
    { id: 'gh1', definitionId: 'line_guildhouse', position: { x: 8, y: 10 }, level: 5, placedAt: 28 },
  ];
  const maxSummary = getCivilizationEffectSummary({
    era: 'IRON_AGE',
    buildings: maxIronBuildings,
    villagers: sampleVillagers,
    founderRole: null,
    founderRetired: false,
  });
  assert.deepStrictEqual(maxSummary, golden.sampleMaxIronSummary);
});
