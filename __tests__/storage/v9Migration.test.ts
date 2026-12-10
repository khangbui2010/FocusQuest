import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  createInitialCivilizationState,
  validatePreV10CivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';

test('ERA-4b Migration v8 -> v9: assigns staggered grace, preserves villagers & Pop=0 saves, backfills recruitedHistory and awards counters', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 12);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 7);

  // Case 1: BRONZE_AGE v8 save with Founder + 3 Stone villagers (all 3 roles!) + 2 Bronze villagers, NO lifecycle fields yet
  const adapter = new MemoryStorageAdapter();
  const grid = new GridMap();
  grid.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 });

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 8,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 1500, totalXP: 20000, level: 12 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 650,
        completedFocusMinutes: 600,
        completedSessions: 12,
        abandonedSessions: 1,
        coinsEarned: 1200,
        xpEarned: 3600,
      },
    },
    [STORAGE_KEYS.AWARDS]: {
      version: 1,
      unlocked: {},
      counters: {
        ...createInitialAwardCounters(),
        totalBuildingsBuilt: 4,
      },
    },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 3,
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 6, placedAt: 100 },
      ],
      founderRole: 'elder',
      villagers: [
        { id: 'sv_1', role: 'crafter', recruitedAt: 200 },
        { id: 'sv_2', role: 'woodworker', recruitedAt: 300 },
      ],
      bronzeVillagers: [
        { id: 'bv_1', role: 'smith', recruitedAt: 400 },
        { id: 'bv_2', role: 'merchant', recruitedAt: 500 },
      ],
      jobs: [],
      lastUpdated: 999,
    },
  });

  const runner = new MigrationRunner(adapter);
  const res = await runner.runMigrations(9);
  assert.equal(res.previousVersion, 8);
  assert.equal(res.currentVersion, 9);

  const civ = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as Record<string, unknown>;
  assert.equal(civ.schemaVersion, 4);
  assert.deepStrictEqual(civ.recruitedHistory, { stone: 2, bronze: 2, iron: 0 });
  assert.deepStrictEqual(civ.eraAdvancedAtMinutes, { BRONZE_AGE: 600 });

  const villagers = civ.villagers as Array<Record<string, unknown>>;
  assert.equal(villagers.length, 2);
  assert.equal(villagers[0].graceStartedAtFocusMinutes, 600);
  assert.equal(villagers[0].retiresAtFocusMinutes, 600 + 240);
  assert.equal(villagers[1].retiresAtFocusMinutes, 600 + 260);

  const founderLife = civ.founderLifecycle as Record<string, unknown>;
  assert.equal(founderLife.graceStartedAtFocusMinutes, 600);
  assert.equal(founderLife.retiresAtFocusMinutes, 600 + 280); // Founder last!
  assert.equal(civ.founderRetired, false);

  // Bronze villagers belong to current era -> null grace!
  const bronzeVillagers = civ.bronzeVillagers as Array<Record<string, unknown>>;
  assert.equal(bronzeVillagers.length, 2);
  assert.equal(bronzeVillagers[0].graceStartedAtFocusMinutes, null);
  assert.equal(bronzeVillagers[0].retiresAtFocusMinutes, null);

  // Validation passes cleanly for pre-v10 schema v4
  const validation = validatePreV10CivilizationState(civ);
  assert.equal(validation.isValid, true, validation.errors.join('; '));

  // Economy untouched (Zero coins/XP mutation)
  const econ = (await adapter.get(STORAGE_KEYS.ECONOMY)) as { focusCoins: number; totalXP: number };
  assert.equal(econ.focusCoins, 1500);
  assert.equal(econ.totalXP, 20000);

  // AwardCounters backfilled without regression
  const awards = (await adapter.get(STORAGE_KEYS.AWARDS)) as {
    counters: {
      totalVillagersRecruited: number;
      everCompletedCohort: boolean;
    };
  };
  assert.equal(awards.counters.totalVillagersRecruited, 5);
  assert.equal(awards.counters.everCompletedCohort, true);

  // Idempotent on 2nd run at target v9
  const res2 = await runner.runMigrations(9);
  assert.equal(res2.previousVersion, 9);
  assert.equal(res2.currentVersion, 9);
});

test('ERA-4b Migration v8 -> v9: handles Iron-only and Pop=0 saves cleanly without losing data', async () => {
  const adapter = new MemoryStorageAdapter();
  const base = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(base.grid);
  assert.equal(gm.placeBuilding('dw_iron', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 8,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 10, totalXP: 100, level: 2 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 2000,
        completedFocusMinutes: 2000,
        completedSessions: 20,
        abandonedSessions: 0,
        coinsEarned: 3000,
        xpEarned: 9000,
      },
    },
    [STORAGE_KEYS.CIVILIZATION]: {
      ...base,
      schemaVersion: 3,
      era: 'IRON_AGE',
      grid: gm.toSnapshot(),
      founderRole: undefined,
      villagers: [],
      bronzeVillagers: [{ id: 'bv_1', role: 'mason', recruitedAt: 100 }],
      ironVillagers: [{ id: 'iv_1', role: 'metallurgist', recruitedAt: 200 }],
      buildings: [
        { id: 'dw_iron', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 11, placedAt: 50 },
      ],
      jobs: [],
    },
  });

  const res = await new MigrationRunner(adapter).runMigrations(9);
  assert.equal(res.currentVersion, 9);
  const civ = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as {
    bronzeVillagers: Array<{ retiresAtFocusMinutes: number | null }>;
    ironVillagers: Array<{ retiresAtFocusMinutes: number | null }>;
    founderRetired?: boolean;
  };
  assert.equal(civ.bronzeVillagers[0].retiresAtFocusMinutes, 2240);
  assert.equal(civ.ironVillagers[0].retiresAtFocusMinutes, null);
  assert.equal(civ.founderRetired, false);

  // Also check pure Pop=0 current-Era save with Elder Quarters (0 dwellings on map, 1 lingering Bronze elder)
  const pop0Adapter = new MemoryStorageAdapter();
  await pop0Adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 8,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 50, totalXP: 200, level: 2 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 1800,
        completedFocusMinutes: 1800,
        completedSessions: 18,
        abandonedSessions: 0,
        coinsEarned: 2700,
        xpEarned: 8100,
      },
    },
    [STORAGE_KEYS.CIVILIZATION]: {
      ...base,
      schemaVersion: 3,
      era: 'IRON_AGE',
      founderRole: null,
      villagers: [],
      bronzeVillagers: [{ id: 'bv_elder', role: 'smith', recruitedAt: 100 }],
      ironVillagers: [],
      buildings: [],
      jobs: [],
    },
  });
  const resPop0 = await new MigrationRunner(pop0Adapter).runMigrations(9);
  assert.equal(resPop0.currentVersion, 9);
  const pop0Civ = (await pop0Adapter.get(STORAGE_KEYS.CIVILIZATION)) as {
    bronzeVillagers: Array<{ retiresAtFocusMinutes: number | null }>;
    ironVillagers: Array<{ retiresAtFocusMinutes: number | null }>;
  };
  assert.equal(pop0Civ.bronzeVillagers[0].retiresAtFocusMinutes, 2040);
  assert.equal(pop0Civ.ironVillagers.length, 0);
});
