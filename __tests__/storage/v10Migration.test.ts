import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import { v10_unifiedVillagersSchema } from '../../src/storage/migrations/v10_unifiedVillagersSchema.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  createInitialCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { getVillagersForEra } from '../../src/core/civilization/villager.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';

test('v10 Migration: Stone-only v9 save tags villagers era:STONE_AGE, drops legacy arrays, and normalizes recruitedHistory', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 13);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 8);

  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();
  assert.equal(gm.placeBuilding('dw_stone', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 9,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 420.5, totalXP: 1800, level: 5 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 300,
        completedFocusMinutes: 300,
        completedSessions: 6,
        abandonedSessions: 0,
        coinsEarned: 450,
        xpEarned: 900,
      },
    },
    [STORAGE_KEYS.AWARDS]: {
      version: 1,
      unlocked: {},
      counters: { ...createInitialAwardCounters(), totalBuildingsBuilt: 1 },
    },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 4,
      era: 'STONE_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'dw_stone', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 3, placedAt: 100 },
      ],
      villagers: [
        { id: 'sv_1', role: 'elder', recruitedAt: 200, recruitedAtFocusMinutes: 60 },
        { id: 'sv_2', role: 'crafter', recruitedAt: 300, recruitedAtFocusMinutes: 120 },
      ],
      bronzeVillagers: [],
      ironVillagers: [],
      founderRole: 'woodworker',
      founderRetired: false,
      founderLifecycle: { recruitedAtFocusMinutes: 0 },
      recruitedHistory: { stone: 3, bronze: 0, iron: 0 },
      eraAdvancedAtMinutes: {},
      recentRetirements: [],
      jobs: [],
      lastUpdated: 999,
    },
  });

  const res = await new MigrationRunner(adapter).runMigrations(10);
  assert.equal(res.previousVersion, 9);
  assert.equal(res.currentVersion, 10);

  const rawCiv = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as Record<string, unknown>;
  assert.equal(rawCiv.schemaVersion, 5);
  assert.equal('bronzeVillagers' in rawCiv, false);
  assert.equal('ironVillagers' in rawCiv, false);

  const civ = rawCiv as unknown as CivilizationState;
  assert.equal(civ.villagers?.length, 2);
  assert.equal(civ.villagers?.[0].era, 'STONE_AGE');
  assert.equal(civ.villagers?.[0].recruitedAtFocusMinutes, 60);
  assert.equal(civ.villagers?.[1].era, 'STONE_AGE');
  assert.deepStrictEqual(civ.recruitedHistory, { STONE_AGE: 3, BRONZE_AGE: 0, IRON_AGE: 0 });
  assert.equal(civ.founderRole, 'woodworker');

  const val = validateCivilizationState(civ);
  assert.equal(val.isValid, true, val.errors.join('; '));

  const econ = (await adapter.get(STORAGE_KEYS.ECONOMY)) as { focusCoins: number; totalXP: number };
  assert.equal(econ.focusCoins, 420.5);
  assert.equal(econ.totalXP, 1800);
});

test('v10 Migration: Bronze & Iron v9 saves merge, preserve staggered grace, deduplicate IDs, keep FIFO jobs, and support Pop=0', async () => {
  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  assert.equal(gm.placeBuilding('dw_iron', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);
  assert.equal(gm.placeBuilding('wk_1', { x: 4, y: 0 }, { width: 3, height: 2 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 9,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 999, totalXP: 25000, level: 22 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 1600,
        completedFocusMinutes: 1600,
        completedSessions: 20,
        abandonedSessions: 0,
        coinsEarned: 2400,
        xpEarned: 7200,
      },
    },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 4,
      era: 'IRON_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'dw_iron', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 12, placedAt: 10 },
        { id: 'wk_1', definitionId: 'line_workshop', position: { x: 4, y: 0 }, level: 8, placedAt: 20 },
      ],
      villagers: [
        {
          id: 'sv_1',
          role: 'crafter',
          recruitedAt: 100,
          recruitedAtFocusMinutes: 50,
          graceStartedAtFocusMinutes: 480,
          retiresAtFocusMinutes: 720,
        },
      ],
      bronzeVillagers: [
        {
          id: 'bv_1',
          role: 'smith',
          recruitedAt: 200,
          recruitedAtFocusMinutes: 600,
          graceStartedAtFocusMinutes: 1380,
          retiresAtFocusMinutes: 1620,
        },
        {
          id: 'bv_2',
          role: 'merchant',
          recruitedAt: 210,
          recruitedAtFocusMinutes: 650,
          graceStartedAtFocusMinutes: 1380,
          retiresAtFocusMinutes: 1640,
        },
      ],
      ironVillagers: [
        {
          id: 'iv_1',
          role: 'architect',
          recruitedAt: 300,
          recruitedAtFocusMinutes: 1450,
          graceStartedAtFocusMinutes: null,
          retiresAtFocusMinutes: null,
        },
      ],
      founderRole: 'elder',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 760,
      },
      recruitedHistory: { stone: 2, bronze: 2, iron: 1 },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480, IRON_AGE: 1380 },
      recentRetirements: [
        { id: 'founder_villager', role: 'elder', era: 'STONE_AGE', isFounder: true, retiredAtFocusMinutes: 760 },
      ],
      jobs: [
        {
          id: 'j_up',
          kind: 'upgrade',
          status: 'ACTIVE',
          definitionId: 'line_workshop',
          buildingId: 'wk_1',
          targetLevel: 9,
          crewRequired: 2,
          totalSeconds: 4500,
          remainingSeconds: 2000,
          paidCoins: 200,
          createdAt: 400,
        },
      ],
      lastUpdated: 500,
    },
  });

  const runner = new MigrationRunner(adapter);
  const res = await runner.runMigrations(10);
  assert.equal(res.previousVersion, 9);
  assert.equal(res.currentVersion, 10);

  const civ = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(civ.schemaVersion, 5);
  assert.equal(civ.villagers?.length, 4);
  assert.equal(getVillagersForEra(civ.villagers, 'STONE_AGE').length, 1);
  assert.equal(getVillagersForEra(civ.villagers, 'BRONZE_AGE').length, 2);
  assert.equal(getVillagersForEra(civ.villagers, 'IRON_AGE').length, 1);

  assert.equal(civ.villagers?.[1].id, 'bv_1');
  assert.equal(civ.villagers?.[1].era, 'BRONZE_AGE');
  assert.equal(civ.villagers?.[1].graceStartedAtFocusMinutes, 1380);
  assert.equal(civ.villagers?.[1].retiresAtFocusMinutes, 1620);
  assert.equal(civ.villagers?.[2].id, 'bv_2');
  assert.equal(civ.villagers?.[2].era, 'BRONZE_AGE');
  assert.equal(civ.villagers?.[3].era, 'IRON_AGE');
  assert.equal(civ.villagers?.[3].retiresAtFocusMinutes, null);

  assert.deepStrictEqual(civ.recruitedHistory, { STONE_AGE: 2, BRONZE_AGE: 2, IRON_AGE: 1 });
  assert.equal(civ.jobs?.length, 1);
  assert.equal(civ.jobs?.[0].status, 'ACTIVE');
  assert.equal(civ.founderRetired, true);
  assert.equal(civ.recentRetirements?.length, 1);

  const val = validateCivilizationState(civ);
  assert.equal(val.isValid, true, val.errors.join('; '));

  // Idempotent on second run at v10
  const before = JSON.stringify(await adapter.get(STORAGE_KEYS.CIVILIZATION));
  const res2 = await runner.runMigrations(10);
  assert.equal(res2.previousVersion, 10);
  assert.equal(res2.currentVersion, 10);
  assert.equal(JSON.stringify(await adapter.get(STORAGE_KEYS.CIVILIZATION)), before);

  // Pop=0 save with lingering Bronze Elder Quarters survives cleanly
  const pop0Adapter = new MemoryStorageAdapter();
  const pop0Base = createInitialCivilizationState();
  await pop0Adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 9,
    [STORAGE_KEYS.CIVILIZATION]: {
      ...pop0Base,
      schemaVersion: 4,
      era: 'IRON_AGE',
      villagers: [],
      bronzeVillagers: [
        {
          id: 'bv_elder',
          role: 'mason',
          recruitedAt: 100,
          graceStartedAtFocusMinutes: 1380,
          retiresAtFocusMinutes: 1620,
        },
      ],
      ironVillagers: [],
      buildings: [],
      jobs: [],
    },
  });
  await new MigrationRunner(pop0Adapter).runMigrations();
  const pop0Civ = (await pop0Adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(pop0Civ.villagers?.length, 1);
  assert.equal(pop0Civ.villagers?.[0].era, 'BRONZE_AGE');
  assert.equal(validateCivilizationState(pop0Civ).isValid, true);
});

test('v10 Migration: heals corrupt/missing CivilizationState without crashing and stays idempotent', async () => {
  const adapter = new MemoryStorageAdapter();
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 9,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 77, totalXP: 250, level: 2 },
    [STORAGE_KEYS.CIVILIZATION]: { broken: true, era: 'UNKNOWN', grid: null },
  });

  await v10_unifiedVillagersSchema.up(adapter);
  assert.equal(await adapter.get(STORAGE_KEYS.SCHEMA_VERSION), 10);
  const healed = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(healed.schemaVersion, 5);
  assert.equal(healed.era, 'STONE_AGE');
  assert.deepStrictEqual(healed.villagers, []);
  assert.equal(validateCivilizationState(healed).isValid, true);

  const econ = (await adapter.get(STORAGE_KEYS.ECONOMY)) as { focusCoins: number };
  assert.equal(econ.focusCoins, 77);
});
