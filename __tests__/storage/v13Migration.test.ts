import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import { v13_pathRailConnSchema } from '../../src/storage/migrations/v13_pathRailConnSchema.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { BuildDraftState, PATH_ITEM_ID } from '../../src/core/civilization/buildingTypes.ts';
import {
  PATH_CONN_E,
  PATH_CONN_N,
  PATH_CONN_S,
  PATH_CONN_W,
} from '../../src/core/civilization/pathRules.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';

test('v13 Migration: upgrades v12 (and v11->v12->v13) pre-v8 paths with 4-way conn, preserves Era/Economy/Draft, and is idempotent', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 14);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);

  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  assert.equal(gm.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  const economySnapshot = { focusCoins: 5120.75, totalXP: 18500, level: 17 };
  const dailyStatsSnapshot = {
    '2026-12-09': {
      date: '2026-12-09',
      totalFocusMinutes: 720,
      completedFocusMinutes: 720,
      completedSessions: 12,
      abandonedSessions: 0,
      coinsEarned: 1900,
      xpEarned: 3800,
    },
  };
  const awardsSnapshot = {
    version: 1,
    unlocked: {},
    counters: { ...createInitialAwardCounters(), totalBuildingsBuilt: 5 },
  };

  // Pre-v8 L-shape placed paths (4,0)-(4,1)-(5,1) + isolated (7,7) + legacy fq_build_draft adjoining (5,1) -> (6,1)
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
      villagers: [{ id: 'v_1', era: 'IRON_AGE', role: 'architect', recruitedAt: 150 }],
      founderRole: 'crafter',
      jobs: [],
      inventory: [
        {
          definitionId: PATH_ITEM_ID,
          purchasedEra: 'IRON_AGE',
          startLevel: 1,
          paidUnitCoins: [2, 4],
          unitEras: ['BRONZE_AGE', 'IRON_AGE'],
          lastPurchasedAt: 200,
        },
      ],
      paths: [
        { x: 4, y: 0, era: 'BRONZE_AGE', placedAt: 300, paidCoins: 2 },
        { x: 4, y: 1, era: 'IRON_AGE', placedAt: 301, paidCoins: 4 },
        { x: 5, y: 1, placedAt: 302, paidCoins: 4 }, // v12 backfills era -> IRON_AGE, v13 computes conn
        { x: 7, y: 7, era: 'BRONZE_AGE', placedAt: 303, paidCoins: 2 },
      ],
      processedClientTxIds: ['tx_legacy_1'],
      lastUpdated: 999,
    },
    [STORAGE_KEYS.BUILD_DRAFT]: {
      schemaVersion: 1,
      era: 'IRON_AGE',
      selectedItemKey: PATH_ITEM_ID,
      ghosts: [],
      draftPaths: [
        { x: 6, y: 1, era: 'BRONZE_AGE', strokeId: 's_legacy', createdAt: 400 },
      ],
      updatedAt: 405,
    },
  });

  const runner = new MigrationRunner(adapter);
  const res = await runner.runMigrations(13);
  assert.equal(res.previousVersion, 11);
  assert.equal(res.currentVersion, 13);
  assert.equal(await adapter.get<number>(STORAGE_KEYS.SCHEMA_VERSION), 13);

  const migratedCiv = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(migratedCiv.schemaVersion, 8);
  assert.equal(migratedCiv.era, 'IRON_AGE');
  assert.equal(migratedCiv.paths?.length, 4);

  const byCoord = new Map(migratedCiv.paths!.map((p) => [`${p.x},${p.y}`, p]));
  assert.equal(byCoord.get('4,0')?.conn, PATH_CONN_S);
  assert.equal(byCoord.get('4,0')?.era, 'BRONZE_AGE');
  assert.equal(byCoord.get('4,0')?.paidCoins, 2);
  assert.equal(byCoord.get('4,1')?.conn, PATH_CONN_N | PATH_CONN_E);
  assert.equal(byCoord.get('5,1')?.conn, PATH_CONN_W);
  assert.equal(byCoord.get('5,1')?.era, 'IRON_AGE');
  assert.equal(byCoord.get('7,7')?.conn, 0);

  // Build draft `draftPaths` retains item and infers conn against placed ∪ draft (connects W into 5,1)
  const migratedDraft = (await adapter.get(STORAGE_KEYS.BUILD_DRAFT)) as BuildDraftState;
  assert.ok(migratedDraft);
  assert.equal(migratedDraft.draftPaths?.length, 1);
  assert.equal(migratedDraft.draftPaths?.[0].conn, PATH_CONN_W);

  // Economy, DailyStats, Awards, processedClientTxIds untouched
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.ECONOMY), economySnapshot);
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.DAILY_STATS), dailyStatsSnapshot);
  assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.AWARDS), awardsSnapshot);
  assert.deepStrictEqual(migratedCiv.processedClientTxIds, ['tx_legacy_1']);

  const val = validateCivilizationState(migratedCiv);
  assert.equal(val.isValid, true, val.errors.join('; '));

  // Strict idempotency on second run
  const beforeCivJson = JSON.stringify(migratedCiv);
  const beforeDraftJson = JSON.stringify(migratedDraft);
  const res2 = await runner.runMigrations(13);
  assert.equal(res2.previousVersion, 13);
  assert.equal(res2.currentVersion, 13);
  assert.equal(JSON.stringify(await adapter.get(STORAGE_KEYS.CIVILIZATION)), beforeCivJson);
  assert.equal(JSON.stringify(await adapter.get(STORAGE_KEYS.BUILD_DRAFT)), beforeDraftJson);
});

test('v13 Migration: preserves explicit rail conn/blocked & heals corrupted/asymmetric/overlapping masks cleanly', async () => {
  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 12,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 200, totalXP: 300, level: 2 },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 7,
      era: 'BRONZE_AGE',
      grid: gm.toSnapshot(),
      buildings: [],
      villagers: [],
      founderRole: 'crafter',
      jobs: [],
      paths: [
        // Explicit conn=0 (separated parallel row!), PLUS one-sided dangling N bit & overlapping conn/blocked on (4,1)
        { x: 4, y: 1, era: 'BRONZE_AGE', placedAt: 10, paidCoins: 2, conn: PATH_CONN_N | PATH_CONN_S, blocked: PATH_CONN_S | PATH_CONN_E },
        { x: 4, y: 2, era: 'BRONZE_AGE', placedAt: 11, paidCoins: 2, conn: PATH_CONN_S },
        // Valid separated parallel tile to the East: blocked W by neighbor
        { x: 5, y: 1, era: 'BRONZE_AGE', placedAt: 12, paidCoins: 2, conn: 0 },
      ],
    },
  });

  await v13_pathRailConnSchema.up(adapter);
  assert.equal(await adapter.get(STORAGE_KEYS.SCHEMA_VERSION), 13);

  const healed = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(healed.schemaVersion, 8);
  const val = validateCivilizationState(healed);
  assert.equal(val.isValid, true, val.errors.join('; '));

  const byCoord = new Map(healed.paths!.map((p) => [`${p.x},${p.y}`, p]));
  // (4,1) had missing N neighbor & blocked S (so S conn stripped, blocked S unioned onto 4,2, blocked E unioned onto 5,1)
  assert.equal(byCoord.get('4,1')?.conn, 0);
  assert.equal(byCoord.get('4,1')?.blocked, PATH_CONN_S | PATH_CONN_E);
  assert.equal(byCoord.get('4,2')?.conn, 0);
  assert.equal(byCoord.get('4,2')?.blocked, PATH_CONN_N);
  assert.equal(byCoord.get('5,1')?.conn, 0);
  assert.equal(byCoord.get('5,1')?.blocked, PATH_CONN_W);
});
