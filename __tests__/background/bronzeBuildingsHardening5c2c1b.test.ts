import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { getBuildingDefinition, calculateUpgradeCost } from '../../src/core/civilization/buildingCatalog.ts';
import { ERA_ADVANCE_ENABLED } from '../../src/core/civilization/constants.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { applyCostDiscount } from '../../src/core/civilization/villagerBuffs.ts';
import { AppError } from '../../src/types/errors.ts';

function buildCrossChunkBronzeGrid(): GridMap {
  const grid = new GridMap();
  // Expands [-4,0], [0,-4], [-4,-4], [4,-4] + [8,0] so seams around (0,0), x=4/y=0, and positive chunks are unlocked
  assert.equal(grid.expandChunk({ x: -4, y: 0 }).success, true);
  assert.equal(grid.expandChunk({ x: 0, y: -4 }).success, true);
  assert.equal(grid.expandChunk({ x: -4, y: -4 }).success, true);
  assert.equal(grid.expandChunk({ x: 4, y: -4 }).success, true);
  assert.equal(grid.expandChunk({ x: 8, y: 0 }).success, true);
  return grid;
}

test('5C-2c-1b Background Migration v7 + Persistence: preserves Bronze buildings across StorageManager & MigrationRunner', async () => {
  const adapter = new MemoryStorageAdapter();
  const grid = buildCrossChunkBronzeGrid();
  const cavePos = { x: 0, y: 4 };
  const forgePos = { x: 8, y: 0 };
  const apiaryPos = { x: -2, y: 0 };
  assert.equal(grid.placeBuilding('b_cave_mig', cavePos, { width: 3, height: 3 }).success, true);
  assert.equal(grid.placeBuilding('b_forge_mig', forgePos, { width: 3, height: 2 }).success, true);
  assert.equal(grid.placeBuilding('b_apiary_mig', apiaryPos, { width: 2, height: 2 }).success, true);

  const persistedCiv = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    grid: grid.toSnapshot(),
    buildings: [
      { id: 'b_cave_mig', definitionId: 'stone_age_study_cave', level: 5, position: cavePos, placedAt: 99 },
      { id: 'b_forge_mig', definitionId: 'bronze_forge', level: 8, position: forgePos, placedAt: 100 },
      { id: 'b_apiary_mig', definitionId: 'bronze_apiary', level: 1, position: apiaryPos, placedAt: 101 },
    ],
    villagers: [{ id: 'v1', role: 'elder' as const, recruitedAt: 1 }],
    founderRole: 'crafter' as const,
    jobs: [],
  };

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 6,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 2500, totalXP: 600_000, level: 26 },
    [STORAGE_KEYS.CIVILIZATION]: persistedCiv,
  });

  const runner = new MigrationRunner(adapter);
  const migRes = await runner.runMigrations();
  assert.equal(migRes.currentVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(CURRENT_SCHEMA_VERSION, 7);

  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  await coord.ensureInitialized();
  const loadedCiv = await coord.getCivilizationState();

  assert.equal(loadedCiv.era, 'BRONZE_AGE');
  assert.equal(loadedCiv.buildings.length, 3);
  const loadedForge = loadedCiv.buildings.find((b) => b.id === 'b_forge_mig');
  assert.equal(loadedForge?.level, 8);
  assert.deepStrictEqual(loadedForge?.position, forgePos);
});

test('5C-2c-1b Background Coordinator Cross-Chunk Placement: places Bronze Longhouse (4x2) & Irrigated Field (3x3) across negative/positive seams while enforcing Town Hall role gate', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  const grid = buildCrossChunkBronzeGrid();

  // Seed Rock Shelter in [4,4] so cross-chunk area around (0,0) stays completely open
  const cavePos = { x: 4, y: 4 };
  assert.equal(grid.placeBuilding('cave_1', cavePos, { width: 3, height: 3 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'cave_1', definitionId: 'stone_age_study_cave', level: 5, position: cavePos, placedAt: 1 },
      ],
      villagers: [
        { id: 'v1', role: 'crafter', recruitedAt: 1 },
        { id: 'v2', role: 'elder', recruitedAt: 2 },
        { id: 'v3', role: 'woodworker', recruitedAt: 3 },
      ],
      founderRole: 'crafter',
      jobs: [],
    },
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 5000, totalXP: 800_000, level: 25 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-11-28': {
        date: '2026-11-28',
        totalFocusMinutes: 3000,
        completedSessions: 30,
        abandonedSessions: 0,
        coinsEarned: 5000,
        xpEarned: 800_000,
      },
    },
  });

  // Place Bronze Longhouse (4x2) at (-2, -1) crossing negative/positive chunk seam
  const lhPlace = await coord.placeBuilding({
    buildingDefinitionId: 'bronze_longhouse',
    position: { x: -2, y: -1 },
  });
  assert.deepStrictEqual(lhPlace.building.position, { x: -2, y: -1 });
  assert.equal(lhPlace.economy.focusCoins, 5000 - 120);

  // Place Bronze Irrigated Field (3x3) at (2, -2) crossing x=4 and y=0 seams
  const fieldPlace = await coord.placeBuilding({
    buildingDefinitionId: 'bronze_irrigated_field',
    position: { x: 2, y: -2 },
  });
  assert.deepStrictEqual(fieldPlace.building.position, { x: 2, y: -2 });
  assert.equal(fieldPlace.economy.focusCoins, 5000 - 120 - 100);

  // Verify Craft Workshop enforces missing Bronze 'smith' role via coordinator
  await assert.rejects(
    () =>
      coord.placeBuilding({
        buildingDefinitionId: 'bronze_craft_workshop',
        position: { x: 8, y: 0 },
      }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_REQUIRES_VILLAGER_ROLES'
  );

  // Verify Town Hall (4x3) enforces villager count gate before role gate (4 < 14)
  await assert.rejects(
    () =>
      coord.placeBuilding({
        buildingDefinitionId: 'bronze_town_hall',
        position: { x: -3, y: 2 },
      }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_REQUIRES_VILLAGERS'
  );
});

test('5C-2c-1b Background Coordinator Upgrades: rejects Stone Lv.5 BUILDING_MAX_LEVEL in BRONZE_AGE and applies Elder -30% discount on Bronze Forge', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  const grid = buildCrossChunkBronzeGrid();

  assert.equal(grid.placeBuilding('cave_stone_5', { x: 8, y: 0 }, { width: 3, height: 3 }).success, true);
  assert.equal(grid.placeBuilding('fp_stone_5', { x: 0, y: 0 }, { width: 2, height: 2 }).success, true);
  assert.equal(grid.placeBuilding('bf_1', { x: 4, y: 0 }, { width: 3, height: 2 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'cave_stone_5', definitionId: 'stone_age_study_cave', level: 5, position: { x: 8, y: 0 }, placedAt: 0 },
        { id: 'fp_stone_5', definitionId: 'stone_age_foraging_post', level: 5, position: { x: 0, y: 0 }, placedAt: 1 },
        { id: 'bf_1', definitionId: 'bronze_forge', level: 1, position: { x: 4, y: 0 }, placedAt: 2 },
      ],
      // 5 Elders -> -30% upgrade discount cap
      villagers: [
        { id: 'e1', role: 'elder', recruitedAt: 1 },
        { id: 'e2', role: 'elder', recruitedAt: 2 },
        { id: 'e3', role: 'elder', recruitedAt: 3 },
        { id: 'e4', role: 'elder', recruitedAt: 4 },
      ],
      founderRole: 'elder',
      jobs: [],
    },
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 2000, totalXP: 900_000, level: 30 },
  });

  // Stone Foraging Post Lv.5 CANNOT upgrade in BRONZE_AGE
  await assert.rejects(
    () => coord.upgradeBuilding({ buildingId: 'fp_stone_5', expectedLevel: 5 }),
    (err: unknown) => err instanceof AppError && err.code === 'BUILDING_MAX_LEVEL'
  );

  // Bronze Forge Lv.1 -> Lv.2 receives exact Elder -30% discount under StorageMutex
  const forgeDef = getBuildingDefinition('bronze_forge')!;
  const baseCost = calculateUpgradeCost(forgeDef, 1); // Math.round(190 * 1.3) = 247
  const expectedNetCost = applyCostDiscount(baseCost, 0.3); // Math.round(247 * 0.7) = 173

  const upRes = await coord.upgradeBuilding({ buildingId: 'bf_1', expectedLevel: 1 });
  assert.equal(upRes.cost, expectedNetCost);
  assert.ok(upRes.job);
  assert.equal(upRes.job.paidCoins, expectedNetCost);
  assert.equal(upRes.economy.focusCoins, 2000 - expectedNetCost);
});

test('5C-2c-1b Background Coordinator Cancel & Remove: 100% vs 50% cancel refunds, slot release on removeBuilding, and prerequisite re-locking', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  const grid = buildCrossChunkBronzeGrid();

  assert.equal(grid.placeBuilding('cave_1', { x: 4, y: 4 }, { width: 3, height: 3 }).success, true);
  assert.equal(grid.placeBuilding('lh_done', { x: 0, y: 0 }, { width: 4, height: 2 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'cave_1', definitionId: 'stone_age_study_cave', level: 5, position: { x: 4, y: 4 }, placedAt: 1 },
        { id: 'lh_done', definitionId: 'bronze_longhouse', level: 1, position: { x: 0, y: 0 }, placedAt: 2 },
      ],
      villagers: [
        { id: 'v1', role: 'crafter', recruitedAt: 1 },
        { id: 'v2', role: 'woodworker', recruitedAt: 2 },
      ],
      founderRole: 'crafter', // 3 crew total
      jobs: [],
    },
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 1000, totalXP: 800_000, level: 25 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-11-28': {
        date: '2026-11-28',
        totalFocusMinutes: 2000,
        completedSessions: 20,
        abandonedSessions: 0,
        coinsEarned: 1000,
        xpEarned: 800_000,
      },
    },
  });

  // 1. Place Bronze Irrigated Field (100C, unstarted) -> cancel gives 100% (100C) refund
  const fieldRes = await coord.placeBuilding({
    buildingDefinitionId: 'bronze_irrigated_field',
    position: { x: -4, y: 0 },
  });
  assert.equal(fieldRes.economy.focusCoins, 900);
  const cancelUnstarted = await coord.cancelConstructionJob({ jobId: fieldRes.job!.id });
  assert.equal(cancelUnstarted.refundedCoins, 100);
  assert.equal(cancelUnstarted.economy.focusCoins, 1000);
  assert.equal(
    cancelUnstarted.civilizationState.buildings.some((b) => b.id === fieldRes.building.id),
    false
  );

  // 2. Place again & simulate partial work (remainingSeconds < totalSeconds) -> cancel gives 50% (50C) refund
  const fieldRes2 = await coord.placeBuilding({
    buildingDefinitionId: 'bronze_irrigated_field',
    position: { x: -4, y: 0 },
  });
  const civWithProgress = {
    ...fieldRes2.civilizationState,
    jobs: fieldRes2.civilizationState.jobs!.map((j) =>
      j.id === fieldRes2.job!.id ? { ...j, remainingSeconds: j.totalSeconds - 600 } : j
    ),
  };
  await adapter.setMultiple({ [STORAGE_KEYS.CIVILIZATION]: civWithProgress });

  const cancelStarted = await coord.cancelConstructionJob({ jobId: fieldRes2.job!.id });
  assert.equal(cancelStarted.refundedCoins, 50);
  assert.equal(cancelStarted.economy.focusCoins, 950);

  // 3. Remove Longhouse -> refunds 50% of 120C (60C), frees placement limit, AND re-locks Market Stall prerequisite
  const remLh = await coord.removeBuilding({ buildingInstanceId: 'lh_done' });
  assert.equal(remLh.refundedCoins, 60);
  assert.ok(remLh.economy);
  assert.equal(remLh.economy.focusCoins, 1010);

  await assert.rejects(
    () =>
      coord.placeBuilding({
        buildingDefinitionId: 'bronze_market_stall',
        position: { x: 8, y: 0 },
      }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_REQUIRES_PREREQUISITE_BUILDING'
  );

  // Can rebuild Longhouse right away because slot was freed
  const rebuildLh = await coord.placeBuilding({
    buildingDefinitionId: 'bronze_longhouse',
    position: { x: 0, y: 0 },
  });
  assert.equal(rebuildLh.building.definitionId, 'bronze_longhouse');
});

test('5C-2c-1b Background Kill Switch Guard: ERA_ADVANCE_ENABLED defaults to false and blocks advanceEra', async () => {
  assert.equal(ERA_ADVANCE_ENABLED, false);
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  await coord.ensureInitialized();

  await assert.rejects(
    () => coord.advanceEra({ fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' }),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_ADVANCE_DISABLED'
  );
});
