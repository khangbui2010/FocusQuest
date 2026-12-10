import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import { v11_shopInventoryAndPathsSchema } from '../../src/storage/migrations/v11_shopInventoryAndPathsSchema.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  createInitialCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  reconcileBuildDraft,
  sanitizeBuildDraftState,
} from '../../src/core/civilization/buildDraft.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';

test('v11 Migration: upgrades v10 Bronze save to schema v11 / civ v6, defaults inventory/paths/txIds, and clears fq_build_draft', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 13);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 8);

  const adapter = new MemoryStorageAdapter();
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  assert.equal(gm.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);
  assert.equal(gm.placeBuilding('hr_1', { x: 4, y: 0 }, { width: 1, height: 1 }).success, true);

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 10,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 1850.25, totalXP: 9200, level: 11 },
    [STORAGE_KEYS.BUILD_DRAFT]: {
      schemaVersion: 1,
      era: 'BRONZE_AGE',
      selectedItemKey: 'line_hearth',
      ghosts: [],
      updatedAt: 123,
    },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 600,
        completedFocusMinutes: 600,
        completedSessions: 12,
        abandonedSessions: 0,
        coinsEarned: 1800,
        xpEarned: 3600,
      },
    },
    [STORAGE_KEYS.AWARDS]: {
      version: 1,
      unlocked: {},
      counters: { ...createInitialAwardCounters(), totalBuildingsBuilt: 2 },
    },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 5,
      era: 'BRONZE_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 7, placedAt: 100 },
        { id: 'hr_1', definitionId: 'line_hearth', position: { x: 4, y: 0 }, level: 2, placedAt: 200 },
      ],
      villagers: [
        { id: 'bv_1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 300, recruitedAtFocusMinutes: 480 },
      ],
      founderRole: 'crafter',
      founderRetired: false,
      founderLifecycle: { recruitedAtFocusMinutes: 0, graceStartedAtFocusMinutes: 450, retiresAtFocusMinutes: 750 },
      recruitedHistory: { STONE_AGE: 1, BRONZE_AGE: 1 },
      eraAdvancedAtMinutes: { BRONZE_AGE: 450 },
      recentRetirements: [],
      jobs: [],
      lastUpdated: 999,
    },
  });

  const runner = new MigrationRunner(adapter);
  const res = await runner.runMigrations(11);
  assert.equal(res.previousVersion, 10);
  assert.equal(res.currentVersion, 11);
  assert.equal(await adapter.get(STORAGE_KEYS.BUILD_DRAFT), undefined);

  const civ = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(civ.schemaVersion, 6);
  assert.equal(civ.era, 'BRONZE_AGE');
  assert.equal(civ.buildings.length, 2);
  assert.equal(civ.villagers?.length, 1);
  assert.deepStrictEqual(civ.inventory, []);
  assert.deepStrictEqual(civ.paths, []);
  assert.deepStrictEqual(civ.processedClientTxIds, []);

  const val = validateCivilizationState(civ);
  assert.equal(val.isValid, true, val.errors.join('; '));

  // Strict idempotency on second run
  const before = JSON.stringify(civ);
  const res2 = await runner.runMigrations(11);
  assert.equal(res2.previousVersion, 11);
  assert.equal(res2.currentVersion, 11);
  assert.equal(JSON.stringify(await adapter.get(STORAGE_KEYS.CIVILIZATION)), before);
});

test('v11 Migration: heals corrupt CivilizationState without crashing and preserves Economy', async () => {
  const adapter = new MemoryStorageAdapter();
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 10,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 99, totalXP: 300, level: 2 },
    [STORAGE_KEYS.CIVILIZATION]: { broken: true, era: 'UNKNOWN', grid: null },
  });

  await v11_shopInventoryAndPathsSchema.up(adapter);
  assert.equal(await adapter.get(STORAGE_KEYS.SCHEMA_VERSION), 11);

  const healed = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(healed.schemaVersion, 6);
  assert.deepStrictEqual(healed.inventory, []);
  assert.deepStrictEqual(healed.paths, []);
  assert.deepStrictEqual(healed.processedClientTxIds, []);
  assert.equal(validateCivilizationState(healed).isValid, true);

  const econ = (await adapter.get(STORAGE_KEYS.ECONOMY)) as { focusCoins: number };
  assert.equal(econ.focusCoins, 99);
});

test('BuildDraft helpers: sanitizeBuildDraftState & reconcileBuildDraft drop mismatched Era, exhausted items, and colliding ghosts', () => {
  const civ = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(civ.grid);
  assert.equal(gm.placeBuilding('b1', { x: 0, y: 0 }, { width: 1, height: 1 }).success, true);

  const populatedCiv: CivilizationState = {
    ...civ,
    grid: gm.toSnapshot(),
    buildings: [
      { id: 'b1', definitionId: 'line_hearth', position: { x: 0, y: 0 }, level: 1, placedAt: 10 },
    ],
    inventory: [
      {
        definitionId: 'line_hearth',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [8],
        lastPurchasedAt: 20,
      },
    ],
  };

  assert.equal(
    sanitizeBuildDraftState(
      { schemaVersion: 1, era: 'BRONZE_AGE', selectedItemKey: 'line_hearth', ghosts: [], updatedAt: 1 },
      'STONE_AGE'
    ),
    null
  );

  const sanitized = sanitizeBuildDraftState(
    {
      schemaVersion: 1,
      era: 'STONE_AGE',
      selectedItemKey: 'line_hearth',
      ghosts: [
        { ghostId: 'g_collide', definitionId: 'line_hearth', position: { x: 0, y: 0 }, createdAt: 1 },
        { ghostId: 'g_valid', definitionId: 'line_hearth', position: { x: 1, y: 0 }, createdAt: 2 },
        { ghostId: 'g_extra', definitionId: 'line_hearth', position: { x: 2, y: 0 }, createdAt: 3 },
      ],
      updatedAt: 5,
    },
    'STONE_AGE'
  );
  assert.ok(sanitized);

  const reconciled = reconcileBuildDraft(sanitized, populatedCiv);
  assert.equal(reconciled.droppedCount, 2);
  assert.ok(reconciled.draft);
  assert.equal(reconciled.draft.ghosts.length, 1);
  assert.equal(reconciled.draft.ghosts[0].ghostId, 'g_valid');
  // Since the 1 unit in inventory is now allocated to g_valid, selectedItemKey clears
  assert.equal(reconciled.draft.selectedItemKey, null);
});
