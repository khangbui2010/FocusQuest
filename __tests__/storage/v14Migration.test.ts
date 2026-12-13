import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import { v14_p612DwellingLifecycleSchema } from '../../src/storage/migrations/v14_p612DwellingLifecycleSchema.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { PATH_ITEM_ID } from '../../src/core/civilization/buildingTypes.ts';
import { PATH_CONN_E, PATH_CONN_W } from '../../src/core/civilization/pathRules.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';

test('v14 Migration: upgrades v13 to schema v14 / civ v9, backfills buffExpiresAtFocusMinutes & elderTriggeredEras, preserves state, and is idempotent', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 14);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);

  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  assert.equal(gm.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  const economySnapshot = { focusCoins: 4250.5, totalXP: 24500, level: 20 };
  const dailyStatsSnapshot = {
    '2026-12-11': {
      date: '2026-12-11',
      totalFocusMinutes: 900,
      completedFocusMinutes: 900,
      completedSessions: 15,
      abandonedSessions: 0,
      coinsEarned: 2400,
      xpEarned: 4500,
    },
  };
  const awardsSnapshot = {
    version: 1,
    unlocked: { tribe_complete: { unlockedAt: 1700000000000 } },
    counters: { ...createInitialAwardCounters(), totalBuildingsBuilt: 7 },
  };

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 13,
    [STORAGE_KEYS.ECONOMY]: economySnapshot,
    [STORAGE_KEYS.DAILY_STATS]: dailyStatsSnapshot,
    [STORAGE_KEYS.AWARDS]: awardsSnapshot,
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 8,
      era: 'BRONZE_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 6, placedAt: 100 },
      ],
      villagers: [
        {
          id: 'v_stone_1',
          era: 'STONE_AGE',
          role: 'crafter',
          recruitedAt: 110,
          graceStartedAtFocusMinutes: 500,
          retiresAtFocusMinutes: 740,
        },
        {
          id: 'v_bronze_1',
          era: 'BRONZE_AGE',
          role: 'merchant',
          recruitedAt: 210,
        },
      ],
      founderRole: 'elder',
      founderRetired: false,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 500,
        retiresAtFocusMinutes: 780,
      },
      jobs: [],
      inventory: [
        {
          definitionId: PATH_ITEM_ID,
          purchasedEra: 'BRONZE_AGE',
          startLevel: 1,
          paidUnitCoins: [2],
          unitEras: ['BRONZE_AGE'],
          lastPurchasedAt: 250,
        },
      ],
      paths: [
        { x: 4, y: 0, era: 'BRONZE_AGE', placedAt: 300, paidCoins: 2, conn: PATH_CONN_E },
        { x: 5, y: 0, era: 'BRONZE_AGE', placedAt: 301, paidCoins: 2, conn: PATH_CONN_W },
      ],
      lastUpdated: 999,
    },
  });

  const runner = new MigrationRunner(adapter);
  const res = await runner.runMigrations();
  assert.equal(res.previousVersion, 13);
  assert.equal(res.currentVersion, 14);
  assert.equal(await adapter.get<number>(STORAGE_KEYS.SCHEMA_VERSION), 14);

  const migratedCiv = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(migratedCiv.schemaVersion, 9);
  assert.equal(migratedCiv.era, 'BRONZE_AGE');
  // Completed Bronze Dwelling (Lv.6) sets elderTriggeredEras.BRONZE_AGE = true cleanly
  assert.equal(migratedCiv.elderTriggeredEras?.BRONZE_AGE, true);

  // Backfills buffExpiresAtFocusMinutes from retirees without deleting retirement timers
  const stoneV = migratedCiv.villagers?.find((v) => v.id === 'v_stone_1');
  const bronzeV = migratedCiv.villagers?.find((v) => v.id === 'v_bronze_1');
  assert.equal(stoneV?.graceStartedAtFocusMinutes, 500);
  assert.equal(stoneV?.retiresAtFocusMinutes, 740);
  assert.equal(stoneV?.buffExpiresAtFocusMinutes, 740);
  assert.equal(bronzeV?.buffExpiresAtFocusMinutes ?? null, null);
  assert.equal(migratedCiv.founderLifecycle?.retiresAtFocusMinutes, 780);
  assert.equal(migratedCiv.founderLifecycle?.buffExpiresAtFocusMinutes, 780);

  // Non-civilization keys preserved verbatim
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.ECONOMY), economySnapshot);
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.DAILY_STATS), dailyStatsSnapshot);
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.AWARDS), awardsSnapshot);
  assert.equal(migratedCiv.paths?.length, 2);

  const validation = validateCivilizationState(migratedCiv);
  assert.equal(validation.isValid, true, validation.errors.join('; '));

  // Strict idempotency on second run & direct up() call
  const beforeJson = JSON.stringify(migratedCiv);
  const res2 = await runner.runMigrations();
  assert.equal(res2.previousVersion, 14);
  assert.equal(res2.currentVersion, 14);
  await v14_p612DwellingLifecycleSchema.up(adapter);
  assert.equal(JSON.stringify(await adapter.get(STORAGE_KEYS.CIVILIZATION)), beforeJson);
});

test('v14 Migration: leaves elderTriggeredEras unset when current-Era Dwelling is not yet upgraded to Era tier', async () => {
  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();
  assert.equal(gm.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 13,
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 8,
      era: 'IRON_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 10, placedAt: 100 },
      ],
      villagers: [
        { id: 'v_bronze_1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 120 },
      ],
      founderRole: 'crafter',
      jobs: [],
    },
  });

  await v14_p612DwellingLifecycleSchema.up(adapter);
  const civ = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(civ.schemaVersion, 9);
  assert.equal(civ.elderTriggeredEras?.IRON_AGE, undefined);
});
