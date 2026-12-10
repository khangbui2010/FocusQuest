import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import { v12_pathEraStyleSchema } from '../../src/storage/migrations/v12_pathEraStyleSchema.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { PATH_ITEM_ID } from '../../src/core/civilization/buildingTypes.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';

test('v12 Migration: upgrades v11 save to schema v12 / civ v7, backfills missing path Eras while preserving existing path Eras & Economy', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 12);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 7);

  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  assert.equal(gm.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  const economySnapshot = { focusCoins: 4250.5, totalXP: 14500, level: 15 };
  const dailyStatsSnapshot = {
    '2026-12-08': {
      date: '2026-12-08',
      totalFocusMinutes: 900,
      completedFocusMinutes: 900,
      completedSessions: 15,
      abandonedSessions: 0,
      coinsEarned: 2500,
      xpEarned: 5000,
    },
  };
  const awardsSnapshot = {
    version: 1,
    unlocked: {},
    counters: { ...createInitialAwardCounters(), totalBuildingsBuilt: 4 },
  };

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: economySnapshot,
    [STORAGE_KEYS.DAILY_STATS]: dailyStatsSnapshot,
    [STORAGE_KEYS.AWARDS]: awardsSnapshot,
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 6,
      era: 'IRON_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 12, placedAt: 100 },
      ],
      villagers: [
        { id: 'v_1', era: 'IRON_AGE', role: 'architect', recruitedAt: 300, recruitedAtFocusMinutes: 800 },
      ],
      founderRole: 'crafter',
      founderRetired: true,
      recruitedHistory: { STONE_AGE: 1, BRONZE_AGE: 1, IRON_AGE: 1 },
      eraAdvancedAtMinutes: { BRONZE_AGE: 420, IRON_AGE: 840 },
      recentRetirements: [],
      jobs: [],
      inventory: [
        {
          definitionId: PATH_ITEM_ID,
          purchasedEra: 'IRON_AGE',
          startLevel: 1,
          paidUnitCoins: [2, 4],
          unitEras: ['BRONZE_AGE', 'IRON_AGE'],
          lastPurchasedAt: 600,
        },
      ],
      paths: [
        // Legacy v11 entry without `era` -> should backfill to `civ.era` (`IRON_AGE`)
        { x: 4, y: 0, placedAt: 500, paidCoins: 4 },
        // Explicit earlier Era style -> must be preserved (`BRONZE_AGE`)
        { x: 5, y: 0, era: 'BRONZE_AGE', placedAt: 400, paidCoins: 2 },
      ],
      processedClientTxIds: ['tx_buy_1'],
      lastUpdated: 999,
    },
  });

  const runner = new MigrationRunner(adapter);
  const res = await runner.runMigrations(12);
  assert.equal(res.previousVersion, 11);
  assert.equal(res.currentVersion, 12);

  const migratedCiv = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(migratedCiv.schemaVersion, 7);
  assert.equal(migratedCiv.era, 'IRON_AGE');
  assert.equal(migratedCiv.paths?.length, 2);
  assert.equal(migratedCiv.paths?.[0].era, 'IRON_AGE');
  assert.equal(migratedCiv.paths?.[0].paidCoins, 4);
  assert.equal(migratedCiv.paths?.[1].era, 'BRONZE_AGE');
  assert.equal(migratedCiv.paths?.[1].paidCoins, 2);
  assert.deepStrictEqual(migratedCiv.inventory?.[0].unitEras, ['BRONZE_AGE', 'IRON_AGE']);
  assert.deepStrictEqual(migratedCiv.processedClientTxIds, ['tx_buy_1']);

  // Unrelated stores untouched
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.ECONOMY), economySnapshot);
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.DAILY_STATS), dailyStatsSnapshot);
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.AWARDS), awardsSnapshot);

  const val = validateCivilizationState(migratedCiv);
  assert.equal(val.isValid, true, val.errors.join('; '));

  // Strict idempotency on second run
  const before = JSON.stringify(migratedCiv);
  const res2 = await runner.runMigrations(12);
  assert.equal(res2.previousVersion, 12);
  assert.equal(res2.currentVersion, 12);
  assert.equal(JSON.stringify(await adapter.get(STORAGE_KEYS.CIVILIZATION)), before);
});

test('v12 Migration: heals corrupt v11 CivilizationState cleanly and falls back Stone path Era safely to BRONZE_AGE', async () => {
  const adapter = new MemoryStorageAdapter();
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 175, totalXP: 400, level: 3 },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 6,
      era: 'STONE_AGE',
      grid: null, // broken grid
      buildings: [],
      paths: [
        { x: 1, y: 1, placedAt: 10 },
        { x: 2, y: 2, era: 'STONE_AGE', placedAt: 20 },
      ],
    },
  });

  await v12_pathEraStyleSchema.up(adapter);
  assert.equal(await adapter.get(STORAGE_KEYS.SCHEMA_VERSION), 12);
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.ECONOMY), {
    focusCoins: 175,
    totalXP: 400,
    level: 3,
  });

  const healed = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(healed.schemaVersion, 7);
  assert.equal(validateCivilizationState(healed).isValid, true);
  for (const p of healed.paths ?? []) {
    assert.equal(p.era, 'BRONZE_AGE');
  }
});
