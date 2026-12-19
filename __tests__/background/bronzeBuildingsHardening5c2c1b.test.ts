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

test('5C-2c-1b Background Migration v8 + Persistence: migrates legacy Bronze buildings cleanly across StorageManager & MigrationRunner', async () => {
  const adapter = new MemoryStorageAdapter();
  const grid = buildCrossChunkBronzeGrid();
  const cavePos = { x: 0, y: 4 };
  const workshopPos = { x: 8, y: 0 };
  const provPos = { x: -2, y: 0 };
  assert.equal(grid.placeBuilding('b_cave_mig', cavePos, { width: 3, height: 3 }).success, true);
  assert.equal(grid.placeBuilding('b_ws_mig', workshopPos, { width: 3, height: 2 }).success, true);
  assert.equal(grid.placeBuilding('b_prov_mig', provPos, { width: 2, height: 2 }).success, true);

  const persistedCiv = {
    ...createInitialCivilizationState(),
    schemaVersion: 2,
    era: 'BRONZE_AGE' as const,
    grid: grid.toSnapshot(),
    buildings: [
      { id: 'b_cave_mig', definitionId: 'stone_age_study_cave', level: 5, position: cavePos, placedAt: 99 },
      { id: 'b_ws_mig', definitionId: 'bronze_craft_workshop', level: 8, position: workshopPos, placedAt: 100 },
      { id: 'b_prov_mig', definitionId: 'stone_age_foraging_post', level: 2, position: provPos, placedAt: 101 },
    ],
    villagers: [{ id: 'v1', role: 'elder' as const, recruitedAt: 1 }],
    founderRole: 'crafter' as const,
    jobs: [],
  };

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 2500, totalXP: 600_000, level: 26 },
    [STORAGE_KEYS.CIVILIZATION]: persistedCiv,
  });

  const runner = new MigrationRunner(adapter);
  const migRes = await runner.runMigrations();
  assert.equal(migRes.currentVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(CURRENT_SCHEMA_VERSION, 14);

  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  await coord.ensureInitialized();
  const loadedCiv = await coord.getCivilizationState();

  assert.equal(loadedCiv.era, 'BRONZE_AGE');
  assert.equal(loadedCiv.buildings.length, 3);
  const loadedWs = loadedCiv.buildings.find((b) => b.id === 'b_ws_mig');
  assert.equal(loadedWs?.definitionId, 'line_workshop');
  assert.equal(loadedWs?.level, 5); // legacy Lv.8 clamped to unified Bronze band max Lv.5 (partial refund issued)
  assert.deepStrictEqual(loadedWs?.position, workshopPos);
  const loadedProv = loadedCiv.buildings.find((b) => b.id === 'b_prov_mig');
  assert.equal(loadedProv?.definitionId, 'line_provisions');
  assert.equal(loadedProv?.level, 2);
});

test('5C-2c-1b Background Coordinator Cross-Chunk Placement: places Council Hall (4x3) & Craft Workshop (3x2) across negative/positive seams while enforcing limits', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  const grid = buildCrossChunkBronzeGrid();

  // Seed Dwelling in [4,4] so cross-chunk area around (0,0) stays completely open
  const cavePos = { x: 4, y: 4 };
  assert.equal(grid.placeBuilding('cave_1', cavePos, { width: 3, height: 3 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'cave_1', definitionId: 'line_dwelling', level: 6, position: cavePos, placedAt: 1 },
      ],
      villagers: [
        { id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 },
        { id: 'v2', era: 'STONE_AGE', role: 'elder', recruitedAt: 2 },
        { id: 'v3', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 3 },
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

  // Place Council Hall (4x3) at (-2, -1) crossing negative/positive chunk seam
  const councilPlace = await coord.placeBuilding({
    buildingDefinitionId: 'line_council',
    position: { x: -2, y: -1 },
  });
  assert.deepStrictEqual(councilPlace.building.position, { x: -2, y: -1 });
  assert.equal(councilPlace.economy.focusCoins, 5000 - 180);

  // Place Craft Workshop (3x2) at (2, -2) crossing x=4 and y=0 seams
  const wsPlace = await coord.placeBuilding({
    buildingDefinitionId: 'line_workshop',
    position: { x: 2, y: -2 },
  });
  assert.deepStrictEqual(wsPlace.building.position, { x: 2, y: -2 });
  assert.equal(wsPlace.economy.focusCoins, 5000 - 180 - 55);

  // Council Hall limit is 1/1 -> 2nd rejected cleanly
  await assert.rejects(
    () =>
      coord.placeBuilding({
        buildingDefinitionId: 'line_council',
        position: { x: 8, y: 0 },
      }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_BUILDING_PLACEMENT_LIMIT_REACHED'
  );
});

test('5C-2c-1b Background Coordinator Upgrades: enforces Stone Lv.5 cap, Bronze Lv.10 cap & Elder -30% discount on Craft Workshop', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  const grid = buildCrossChunkBronzeGrid();

  assert.equal(grid.placeBuilding('dw_5', { x: 8, y: 0 }, { width: 3, height: 3 }).success, true);
  assert.equal(grid.placeBuilding('prov_10', { x: 0, y: 0 }, { width: 2, height: 2 }).success, true);
  assert.equal(grid.placeBuilding('ws_1', { x: 4, y: 0 }, { width: 3, height: 2 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'dw_5', definitionId: 'line_dwelling', level: 5, position: { x: 8, y: 0 }, placedAt: 0 },
        { id: 'prov_10', definitionId: 'line_provisions', level: 10, position: { x: 0, y: 0 }, placedAt: 1 },
        { id: 'ws_1', definitionId: 'line_workshop', level: 1, position: { x: 4, y: 0 }, placedAt: 2 },
      ],
      // 5 Elders -> -30% upgrade discount cap
      villagers: [
        { id: 'e1', era: 'STONE_AGE', role: 'elder', recruitedAt: 1 },
        { id: 'e2', era: 'STONE_AGE', role: 'elder', recruitedAt: 2 },
        { id: 'e3', era: 'STONE_AGE', role: 'elder', recruitedAt: 3 },
        { id: 'e4', era: 'STONE_AGE', role: 'elder', recruitedAt: 4 },
      ],
      founderRole: 'elder',
      jobs: [],
    },
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 2000, totalXP: 900_000, level: 30 },
  });

  // Provisions at Lv.10 CANNOT upgrade past Bronze Lv.10 cap
  await assert.rejects(
    () => coord.upgradeBuilding({ buildingId: 'prov_10', expectedLevel: 10 }),
    (err: unknown) => err instanceof AppError && err.code === 'BUILDING_MAX_LEVEL'
  );

  // Dwelling Lv.5 -> Lv.6 CAN upgrade in BRONZE_AGE (with Elder -30% discount)
  const dwUp = await coord.upgradeBuilding({ buildingId: 'dw_5', expectedLevel: 5 });
  assert.equal(dwUp.newLevel, 6);

  // Craft Workshop Lv.1 -> Lv.2 receives exact Elder -30% discount under StorageMutex
  const wsDef = getBuildingDefinition('line_workshop')!;
  const baseCost = calculateUpgradeCost(wsDef, 1); // Math.round(55 * 1.22) = 67
  const expectedNetCost = applyCostDiscount(baseCost, 0.3); // Math.round(67 * 0.7) = 47

  const upRes = await coord.upgradeBuilding({ buildingId: 'ws_1', expectedLevel: 1 });
  assert.equal(upRes.cost, expectedNetCost);
  assert.ok(upRes.job);
  assert.equal(upRes.job.paidCoins, expectedNetCost);
});

test('5C-2c-1b Background Coordinator Cancel & Remove: 100% vs 50% cancel refunds and slot release on removeBuilding', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage);
  const grid = buildCrossChunkBronzeGrid();

  assert.equal(grid.placeBuilding('dw_1', { x: 4, y: 4 }, { width: 3, height: 3 }).success, true);
  assert.equal(grid.placeBuilding('cn_done', { x: 0, y: 0 }, { width: 4, height: 3 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'dw_1', definitionId: 'line_dwelling', level: 6, position: { x: 4, y: 4 }, placedAt: 1 },
        { id: 'cn_done', definitionId: 'line_council', level: 1, position: { x: 0, y: 0 }, placedAt: 2 },
      ],
      villagers: [
        { id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 },
        { id: 'v2', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 2 },
        { id: 'v3', era: 'STONE_AGE', role: 'elder', recruitedAt: 3 },
      ],
      founderRole: 'crafter', // 4 crew total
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

  // 1. Place Bronze Craft Workshop (55C, unstarted) -> cancel gives 100% (55C) refund
  const wsRes = await coord.placeBuilding({
    buildingDefinitionId: 'line_workshop',
    position: { x: -4, y: 0 },
  });
  assert.equal(wsRes.economy.focusCoins, 945);
  const cancelUnstarted = await coord.cancelConstructionJob({ jobId: wsRes.job!.id });
  assert.equal(cancelUnstarted.refundedCoins, 55);
  assert.equal(cancelUnstarted.economy.focusCoins, 1000);
  assert.equal(
    cancelUnstarted.civilizationState.buildings.some((b) => b.id === wsRes.building.id),
    false
  );

  // 2. Place again & simulate partial work (remainingSeconds < totalSeconds) -> cancel gives 50% (27.5C) refund
  const wsRes2 = await coord.placeBuilding({
    buildingDefinitionId: 'line_workshop',
    position: { x: -4, y: 0 },
  });
  const civWithProgress = {
    ...wsRes2.civilizationState,
    jobs: wsRes2.civilizationState.jobs!.map((j) =>
      j.id === wsRes2.job!.id ? { ...j, remainingSeconds: j.totalSeconds - 600 } : j
    ),
  };
  await adapter.setMultiple({ [STORAGE_KEYS.CIVILIZATION]: civWithProgress });

  const cancelStarted = await coord.cancelConstructionJob({ jobId: wsRes2.job!.id });
  assert.equal(cancelStarted.refundedCoins, 27.5);
  assert.equal(cancelStarted.economy.focusCoins, 972.5);

  // 3. Remove Council Hall -> refunds 50% of 180C (90C) & frees placement limit (0/1)
  const remCn = await coord.removeBuilding({ buildingInstanceId: 'cn_done' });
  assert.equal(remCn.refundedCoins, 90);
  assert.ok(remCn.economy);
  assert.equal(remCn.economy.focusCoins, 1062.5);

  // Can rebuild Council Hall right away because 1/1 slot was freed
  const rebuildCn = await coord.placeBuilding({
    buildingDefinitionId: 'line_council',
    position: { x: 0, y: 0 },
  });
  assert.equal(rebuildCn.building.definitionId, 'line_council');
});

test('5C-2c-1b Background Kill Switch Guard: explicit allowEraAdvance:false blocks advanceEra', async () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coord = new CivilizationCoordinator(storage, { allowEraAdvance: false });
  await coord.ensureInitialized();

  await assert.rejects(
    () => coord.advanceEra({ fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' }),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_ADVANCE_DISABLED'
  );
});
