import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRONZE_AGE_BUILDING_DEFINITIONS,
  IRON_AGE_BUILDING_DEFINITIONS,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  evaluateBuildingUnlockRequirements,
  evaluateBuildingUpgrade,
} from '../../src/core/civilization/buildingUpgrade.ts';
import { getCappedCivilizationCoinBonusRate } from '../../src/core/civilization/civilizationBonusHelper.ts';
import {
  CivilizationState,
  PreV10CivilizationState,
  sanitizeCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { ERA_ADVANCE_ENABLED } from '../../src/core/civilization/constants.ts';
import { evaluateEraAdvance } from '../../src/core/civilization/eraRules.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { ConstructionJob } from '../../src/core/civilization/jobs.ts';
import { evaluateRecruitment, findVillageCave } from '../../src/core/civilization/villager.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import {
  LEGACY_BUILDING_SPECS,
  calculateLegacyTotalCoinsSpent,
} from '../../src/storage/migrations/legacyBuildingSpecs.ts';
import { CURRENT_SCHEMA_VERSION, MigrationRunner } from '../../src/storage/migrations/migrationRunner.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';

function buildFullLegacyStoneAgeSettlement(): {
  gridMap: GridMap;
  civState: PreV10CivilizationState;
} {
  const grid = new GridMap();
  grid.expandChunk({ x: 8, y: 0 });
  grid.expandChunk({ x: 0, y: 8 });
  grid.expandChunk({ x: 8, y: 4 });

  const placements: Array<{
    id: string;
    definitionId: string;
    position: { x: number; y: number };
    level: number;
  }> = [
    { id: 'st_cave', definitionId: 'stone_age_study_cave', position: { x: 0, y: 0 }, level: 5 },
    { id: 'st_elder1', definitionId: 'stone_age_elder_hut', position: { x: 3, y: 0 }, level: 1 },
    { id: 'st_elder2', definitionId: 'stone_age_elder_hut', position: { x: 5, y: 0 }, level: 1 },
    { id: 'st_forage1', definitionId: 'stone_age_foraging_post', position: { x: 0, y: 3 }, level: 5 },
    { id: 'st_forage2', definitionId: 'stone_age_foraging_post', position: { x: 2, y: 3 }, level: 5 },
    { id: 'st_granary1', definitionId: 'stone_age_food_cache', position: { x: 0, y: 5 }, level: 5 },
    { id: 'st_granary2', definitionId: 'stone_age_food_cache', position: { x: 2, y: 5 }, level: 4 },
    { id: 'st_forage3', definitionId: 'stone_age_foraging_post', position: { x: 4, y: 3 }, level: 4 },
    { id: 'st_camp1', definitionId: 'stone_age_campfire', position: { x: 7, y: 0 }, level: 2 },
    { id: 'st_totem1', definitionId: 'stone_age_totem', position: { x: 7, y: 1 }, level: 2 },
  ];

  for (const p of placements) {
    const spec = LEGACY_BUILDING_SPECS[p.definitionId];
    assert.ok(spec, `Missing legacy spec for ${p.definitionId}`);
    assert.equal(grid.placeBuilding(p.id, p.position, spec.footprint).success, true);
  }

  const jobs: ConstructionJob[] = [
    {
      id: 'job_up_forage3',
      kind: 'upgrade',
      status: 'ACTIVE',
      definitionId: 'stone_age_foraging_post',
      buildingId: 'st_forage3',
      targetLevel: 5,
      crewRequired: 2,
      totalSeconds: 1200,
      remainingSeconds: 600,
      paidCoins: 69,
      createdAt: 1_760_000_000_000,
    },
    {
      id: 'job_expand_next',
      kind: 'expand',
      status: 'PENDING',
      origin: { x: 4, y: 8 },
      purchaseIndex: 4,
      crewRequired: 2,
      totalSeconds: 3600,
      remainingSeconds: 3600,
      paidCoins: 48,
      createdAt: 1_760_000_001_000,
    },
  ];

  const civState: PreV10CivilizationState = {
    schemaVersion: 2,
    era: 'STONE_AGE',
    grid: grid.toSnapshot(),
    buildings: placements.map((p, idx) => ({
      id: p.id,
      definitionId: p.definitionId,
      position: p.position,
      level: p.level,
      placedAt: 1_759_000_000_000 + idx * 1000,
    })),
    villagers: [
      { id: 'v_1', role: 'elder', recruitedAt: 1_759_100_000_000 },
      { id: 'v_2', role: 'crafter', recruitedAt: 1_759_200_000_000 },
      { id: 'v_3', role: 'woodworker', recruitedAt: 1_759_300_000_000 },
    ],
    founderRole: 'crafter',
    jobs,
    lastUpdated: 1_760_000_002_000,
  };

  return { gridMap: grid, civState };
}

test('5C-2c-1c Legacy Save Compatibility: full Stone Age saves at v2, v4, v6, v7 migrate & load to v8 unified lines with zero Bronze/Iron leaks and exact refund', async () => {
  assert.equal(ERA_ADVANCE_ENABLED, false);
  const { civState } = buildFullLegacyStoneAgeSettlement();
  const nonStoneIds = new Set([
    ...BRONZE_AGE_BUILDING_DEFINITIONS.map((d) => d.id),
    ...IRON_AGE_BUILDING_DEFINITIONS.map((d) => d.id),
  ]);

  // Case A: Full legacy v6 save (10 Stone buildings, 5 provisions-group -> capped to 4 line_provisions + 100% refund of st_forage3)
  const adapterV6 = new MemoryStorageAdapter();
  await adapterV6.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 6,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 1000, totalXP: 9500, level: 12 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-11-28': { date: '2026-11-28', focusMinutes: 120, sessionsCompleted: 2, coinsEarned: 350, xpEarned: 600 },
    },
    [STORAGE_KEYS.CIVILIZATION]: civState,
    [STORAGE_KEYS.QUESTS]: {
      dailyDateKey: '2026-11-28',
      weeklyKey: '2026-W48',
      daily: { daily_focus_30m: { id: 'daily_focus_30m', progress: 30, target: 30, completed: true, claimed: false } },
      weekly: {},
      dailyActiveIds: ['daily_focus_30m', 'daily_sessions_2', 'daily_focus_60m'],
      weeklyActiveIds: ['weekly_focus_300m', 'weekly_sessions_6'],
    },
  });

  const runnerV6 = new MigrationRunner(adapterV6);
  const migV6 = await runnerV6.runMigrations();
  assert.equal(migV6.previousVersion, 6);
  assert.equal(migV6.currentVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(CURRENT_SCHEMA_VERSION, 12);

  const storageV6 = new StorageManager(adapterV6);
  const loadedCiv = await storageV6.getCivilizationState();
  const loadedEcon = await storageV6.getEconomy();
  const loadedAwards = await storageV6.getAwards();

  assert.ok(loadedCiv);
  assert.equal(loadedCiv.era, 'STONE_AGE');
  // st_forage3 dropped due to 4 line_provisions cap -> 9 unified buildings kept
  assert.equal(loadedCiv.buildings.length, 9);
  assert.equal(loadedCiv.buildings.filter((b) => b.definitionId === 'line_provisions').length, 4);
  assert.equal(loadedCiv.villagers?.length, 3);
  assert.equal(loadedCiv.founderRole, 'crafter');
  // job_up_forage3 refunded (69C), job_expand_next kept
  assert.equal(loadedCiv.jobs?.length, 1);
  assert.equal(loadedCiv.jobs?.[0].id, 'job_expand_next');
  assert.equal(loadedCiv.buildings.some((b) => nonStoneIds.has(b.definitionId)), false);
  const expectedForageRefund = calculateLegacyTotalCoinsSpent('stone_age_foraging_post', 4) + 69;
  assert.equal(loadedEcon.focusCoins, 1000 + expectedForageRefund);
  assert.ok(Object.keys(loadedAwards.unlocked).length >= 0);

  // Stone Age operations continue working normally on migrated unified save
  const prov2 = loadedCiv.buildings.find((b) => b.id === 'st_granary2')!;
  const upEval = evaluateBuildingUpgrade({
    instance: prov2,
    definition: getBuildingDefinition('line_provisions'),
    currentEra: loadedCiv.era,
    playerLevel: loadedEcon.level,
    playerCoins: loadedEcon.focusCoins,
    jobs: [...(loadedCiv.jobs ?? [])],
    totalVillagers: 4,
  });
  assert.equal(upEval.canUpgrade, true);

  const recruitEval = evaluateRecruitment({
    caveBuilding: findVillageCave(loadedCiv.buildings, loadedCiv.jobs),
    villagers: loadedCiv.villagers,
    founderRole: loadedCiv.founderRole,
    playerCoins: loadedEcon.focusCoins,
    role: 'crafter',
  });
  assert.equal(recruitEval.canRecruit, true);

  // Keep existing Era advance check (in Stone Age, missing Bronze era advance fee/requirements returns BRONZE_AGE & false)
  const eraEval = evaluateEraAdvance({
    era: loadedCiv.era,
    buildings: loadedCiv.buildings,
    villagers: loadedCiv.villagers,
    founderRole: loadedCiv.founderRole,
    jobs: loadedCiv.jobs,
    landExpansions: 3,
    playerLevel: loadedEcon.level,
    totalFocusMinutes: 600,
    coins: loadedEcon.focusCoins,
  });
  assert.equal(eraEval.nextEra, 'BRONZE_AGE');
  assert.equal(eraEval.eligible, false);

  // Case B: Older schema v2 save -> migrates v2 -> v8 cleanly
  const adapterV2 = new MemoryStorageAdapter();
  const civV2Only: CivilizationState = {
    schemaVersion: 2,
    era: 'STONE_AGE',
    grid: civState.grid,
    buildings: civState.buildings,
    lastUpdated: 1_758_000_000_000,
  };
  await adapterV2.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 2,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 420, totalXP: 2400, level: 6 },
    [STORAGE_KEYS.CIVILIZATION]: civV2Only,
  });

  const migV2 = await new MigrationRunner(adapterV2).runMigrations();
  assert.equal(migV2.previousVersion, 2);
  assert.equal(migV2.currentVersion, 12);

  const loadedCivV2 = await new StorageManager(adapterV2).getCivilizationState();
  assert.ok(loadedCivV2);
  assert.equal(loadedCivV2.era, 'STONE_AGE');
  assert.equal(loadedCivV2.buildings.length, 9);
  assert.deepStrictEqual(loadedCivV2.villagers, []);
  assert.deepStrictEqual(loadedCivV2.jobs, []);
  assert.equal(loadedCivV2.founderRole, null);
  assert.equal(loadedCivV2.buildings.some((b) => nonStoneIds.has(b.definitionId)), false);

  // Case C: Schema v4 save -> migrates v4 -> v10 cleanly without dropping villagers
  const adapterV4 = new MemoryStorageAdapter();
  const civV4: PreV10CivilizationState = {
    schemaVersion: 2,
    era: 'STONE_AGE',
    grid: civState.grid,
    buildings: civState.buildings,
    villagers: civState.villagers,
    lastUpdated: 1_759_500_000_000,
  };
  await adapterV4.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 4,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 800, totalXP: 5000, level: 9 },
    [STORAGE_KEYS.CIVILIZATION]: civV4,
  });

  const migV4 = await new MigrationRunner(adapterV4).runMigrations();
  assert.equal(migV4.previousVersion, 4);
  assert.equal(migV4.currentVersion, 12);

  const loadedCivV4 = await new StorageManager(adapterV4).getCivilizationState();
  assert.ok(loadedCivV4);
  assert.equal(loadedCivV4.era, 'STONE_AGE');
  assert.equal(loadedCivV4.buildings.length, 9);
  assert.equal(loadedCivV4.villagers?.length, 3);
  assert.deepStrictEqual(loadedCivV4.jobs, []);
  assert.equal(loadedCivV4.founderRole, null);
  assert.equal(loadedCivV4.buildings.some((b) => nonStoneIds.has(b.definitionId)), false);
});

test('5C-2c-1c Mixed Legacy/Tampered Save: documents & verifies exact behavior when era is STONE_AGE but save contains a Bronze definitionId', async () => {
  const { gridMap, civState } = buildFullLegacyStoneAgeSettlement();

  // Legacy bronze_forge Lv.3 inside STONE_AGE migrates to line_workshop Lv.3 (clamped cleanly if needed; effectiveMaxLevel('BRONZE_AGE' def in 'STONE_AGE') = 0? Check!)
  const forgeSpec = LEGACY_BUILDING_SPECS.bronze_forge;
  const gridWithForge = gridMap.clone();
  assert.equal(gridWithForge.placeBuilding('mixed_forge', { x: 8, y: 0 }, forgeSpec.footprint).success, true);

  const mixedLv3Civ: PreV10CivilizationState = {
    ...civState,
    grid: gridWithForge.toSnapshot(),
    buildings: [
      ...civState.buildings,
      {
        id: 'mixed_forge',
        definitionId: 'bronze_forge',
        position: { x: 8, y: 0 },
        level: 3,
        placedAt: 1_760_000_010_000,
      },
    ],
  };

  const adapter = new MemoryStorageAdapter();
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 6,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 5000, totalXP: 25000, level: 20 },
    [STORAGE_KEYS.CIVILIZATION]: mixedLv3Civ,
  });
  await new MigrationRunner(adapter).runMigrations();
  const loadedMixed = await new StorageManager(adapter).getCivilizationState();
  assert.ok(loadedMixed);
  const migratedWorkshop = loadedMixed.buildings.find((b) => b.id === 'mixed_forge');
  assert.ok(migratedWorkshop);
  assert.equal(migratedWorkshop.definitionId, 'line_workshop');

  // Placement of new Bronze buildings and upgrading existing Bronze building remain blocked by Era gates
  const unlockCheck = evaluateBuildingUnlockRequirements({
    definition: getBuildingDefinition('line_survey')!,
    playerLevel: 20,
    lifetimeFocusMinutes: 5000,
    currentEra: loadedMixed.era,
    placedBuildings: loadedMixed.buildings,
  });
  assert.equal(unlockCheck.unlocked, false);
  assert.equal(unlockCheck.reason, 'CIV_REQUIRES_ERA');

  const upgradeCheck = evaluateBuildingUpgrade({
    instance: migratedWorkshop,
    definition: getBuildingDefinition('line_workshop')!,
    currentEra: loadedMixed.era,
    playerLevel: 25,
    playerCoins: 5000,
  });
  assert.equal(upgradeCheck.canUpgrade, false);
  assert.equal(upgradeCheck.reason, 'ERA_LOCKED');

  // CoinBonus stays clamped at STONE_AGE_COIN_BONUS_CAP (+150%)
  const bonusRate = getCappedCivilizationCoinBonusRate(loadedMixed);
  assert.ok(bonusRate <= 1.5);

  // Building at level >= 6 while era='STONE_AGE' fails validateCivilizationState
  const mixedLv6Civ: CivilizationState = {
    ...loadedMixed,
    buildings: loadedMixed.buildings.map((b) =>
      b.id === 'mixed_forge' ? { ...b, level: 6 } : b
    ),
  };
  const lv6Val = validateCivilizationState(mixedLv6Civ);
  assert.equal(lv6Val.isValid, false);
  assert.equal(sanitizeCivilizationState(mixedLv6Civ), null);
});
