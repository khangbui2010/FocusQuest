import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../src/storage/migrations/migrationRunner.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { PATH_ITEM_ID } from '../../src/core/civilization/buildingTypes.ts';
import { PATH_CONN_E, PATH_CONN_W } from '../../src/core/civilization/pathRules.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION, validateCivilizationState } from '../../src/core/civilization/civilizationState.ts';

function buildFullV14Snapshot() {
  const gm = new GridMap();
  gm.expandChunk({ x: 4, y: 0 });
  gm.expandChunk({ x: 0, y: 4 });
  gm.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 });
  gm.placeBuilding('cn_1', { x: 4, y: 0 }, { width: 4, height: 3 });

  const economy = { focusCoins: 42500.75, totalXP: 185000, level: 34 };
  const profiles = [
    {
      id: 'prof_1',
      name: 'Deep Work',
      allowedDomains: ['wikipedia.org', 'localhost'],
      isDefault: true,
      createdAt: 1700000000000,
      updatedAt: 1700000001000,
    },
  ];
  const dailyStats = {
    '2026-12-14': {
      date: '2026-12-14',
      totalFocusMinutes: 180,
      completedFocusMinutes: 180,
      completedSessions: 3,
      abandonedSessions: 0,
      coinsEarned: 450,
      xpEarned: 540,
    },
  };
  const quests = {
    ...createInitialQuestState(1700000000000, { salt: 'deadbeef12345678' }),
    streak: { currentDays: 12, longestDays: 20, lastQualifiedDateKey: '2026-12-14' },
  };
  const awards = {
    version: 1,
    unlocked: {
      tribe_complete: { unlockedAt: 1700000000000, seen: true },
      era_renaissance: { unlockedAt: 1700000500000, seen: true },
    },
    counters: { ...createInitialAwardCounters(), totalBuildingsBuilt: 12 },
  };
  const musicState = {
    musicEnabled: true,
    volume: 0.45,
    muted: false,
    currentTrackId: 'track_1',
    queueOrder: ['track_1', 'track_2'],
    status: 'PAUSED',
    positionSec: 42,
    durationSec: 180,
    catalogUpdatedAt: 1700000000000,
    catalogSkippedCount: 0,
    lastError: null,
  };
  const settings = { soundEnabled: false, notificationsEnabled: true };
  const civilization = {
    schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'RENAISSANCE',
    grid: gm.toSnapshot(),
    buildings: [
      { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 32, placedAt: 100 },
      { id: 'cn_1', definitionId: 'line_council', position: { x: 4, y: 0 }, level: 5, placedAt: 200 },
    ],
    villagers: [
      {
        id: 'v_stone_1',
        era: 'STONE_AGE',
        role: 'crafter',
        recruitedAt: 110,
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 500,
        retiresAtFocusMinutes: 740,
        buffExpiresAtFocusMinutes: 740,
      },
      {
        id: 'v_ren_1',
        era: 'RENAISSANCE',
        role: 'banker',
        recruitedAt: 900,
        recruitedAtFocusMinutes: 6900,
        graceStartedAtFocusMinutes: null,
        retiresAtFocusMinutes: null,
        buffExpiresAtFocusMinutes: null,
      },
    ],
    founderRole: 'elder',
    founderRetired: false,
    founderLifecycle: {
      recruitedAtFocusMinutes: 0,
      graceStartedAtFocusMinutes: 500,
      retiresAtFocusMinutes: 780,
      buffExpiresAtFocusMinutes: 780,
    },
    jobs: [],
    inventory: [
      {
        definitionId: PATH_ITEM_ID,
        purchasedEra: 'RENAISSANCE',
        startLevel: 1,
        paidUnitCoins: [12, 12],
        unitEras: ['RENAISSANCE', 'RENAISSANCE'],
        lastPurchasedAt: 1700000100000,
      },
    ],
    paths: [
      { x: 0, y: 4, era: 'RENAISSANCE', placedAt: 300, paidCoins: 12, conn: PATH_CONN_E },
      { x: 1, y: 4, era: 'RENAISSANCE', placedAt: 301, paidCoins: 12, conn: PATH_CONN_W },
    ],
    processedClientTxIds: ['tx_abc_1'],
    recruitedHistory: { STONE_AGE: 1, RENAISSANCE: 1 },
    eraAdvancedAtMinutes: { BRONZE_AGE: 450, RENAISSANCE: 6800 },
    elderTriggeredEras: { BRONZE_AGE: true, RENAISSANCE: true },
    recentRetirements: [],
    lastUpdated: 1700000500000,
  };

  return {
    economy,
    profiles,
    activeProfileId: 'prof_1',
    dailyStats,
    quests,
    awards,
    musicState,
    settings,
    civilization,
  };
}

test('B2 (AUD-028): corrupt or missing fq_schema_version preserves full v14 dataset 100% verbatim across all 9 edge values', async () => {
  const corruptMarkers: Array<{ label: string; value: unknown; deleteKey?: boolean }> = [
    { label: 'string "corrupt"', value: 'corrupt' },
    { label: 'Number.NaN', value: Number.NaN },
    { label: 'negative -3', value: -3 },
    { label: 'float 1.5', value: 1.5 },
    { label: 'array [14]', value: [14] },
    { label: 'string "14"', value: '14' },
    { label: 'null', value: null },
    { label: 'empty string ""', value: '' },
    { label: 'missing/deleted key', value: undefined, deleteKey: true },
  ];

  const sample = buildFullV14Snapshot();
  assert.equal(validateCivilizationState(sample.civilization).isValid, true, 'fixture must satisfy validateCivilizationState');

  for (const marker of corruptMarkers) {
    const adapter = new MemoryStorageAdapter();
    const snap = buildFullV14Snapshot();
    await adapter.setMultiple({
      [STORAGE_KEYS.ECONOMY]: structuredClone(snap.economy),
      [STORAGE_KEYS.PROFILES]: structuredClone(snap.profiles),
      [STORAGE_KEYS.ACTIVE_PROFILE_ID]: snap.activeProfileId,
      [STORAGE_KEYS.DAILY_STATS]: structuredClone(snap.dailyStats),
      [STORAGE_KEYS.QUESTS]: structuredClone(snap.quests),
      [STORAGE_KEYS.AWARDS]: structuredClone(snap.awards),
      [STORAGE_KEYS.MUSIC_STATE]: structuredClone(snap.musicState),
      [STORAGE_KEYS.SETTINGS]: structuredClone(snap.settings),
      [STORAGE_KEYS.CIVILIZATION]: structuredClone(snap.civilization),
      [STORAGE_KEYS.CURRENT_SESSION]: null,
    });

    if (!marker.deleteKey) {
      await adapter.set(STORAGE_KEYS.SCHEMA_VERSION, marker.value);
    }

    const runner = new MigrationRunner(adapter);
    const result = await runner.runMigrations();

    assert.equal(result.currentVersion, CURRENT_SCHEMA_VERSION, `${marker.label}: currentVersion`);
    assert.equal(await adapter.get(STORAGE_KEYS.SCHEMA_VERSION), CURRENT_SCHEMA_VERSION, `${marker.label}: repaired version`);

    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.ECONOMY), snap.economy, `${marker.label}: economy`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.CIVILIZATION), snap.civilization, `${marker.label}: civilization`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.PROFILES), snap.profiles, `${marker.label}: profiles`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.ACTIVE_PROFILE_ID), snap.activeProfileId, `${marker.label}: activeProfileId`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.DAILY_STATS), snap.dailyStats, `${marker.label}: dailyStats`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.QUESTS), snap.quests, `${marker.label}: quests`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.AWARDS), snap.awards, `${marker.label}: awards`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.MUSIC_STATE), snap.musicState, `${marker.label}: musicState`);
    assert.deepStrictEqual(await adapter.get(STORAGE_KEYS.SETTINGS), snap.settings, `${marker.label}: settings`);
  }
});

test('B2 (AUD-028): genuine v13 save with corrupt fq_schema_version infers v13 and runs v14 migration cleanly without wiping buildings/villagers', async () => {
  const adapter = new MemoryStorageAdapter();
  const snap = buildFullV14Snapshot();
  const { elderTriggeredEras: _ignoredElder, ...civWithoutV14 } = snap.civilization;
  const v13Civ = {
    ...civWithoutV14,
    schemaVersion: 8,
    founderLifecycle: {
      recruitedAtFocusMinutes: snap.civilization.founderLifecycle.recruitedAtFocusMinutes,
      graceStartedAtFocusMinutes: snap.civilization.founderLifecycle.graceStartedAtFocusMinutes,
      retiresAtFocusMinutes: snap.civilization.founderLifecycle.retiresAtFocusMinutes,
    },
    villagers: snap.civilization.villagers.map((v) => ({
      id: v.id,
      era: v.era,
      role: v.role,
      recruitedAt: v.recruitedAt,
      recruitedAtFocusMinutes: v.recruitedAtFocusMinutes,
      graceStartedAtFocusMinutes: v.graceStartedAtFocusMinutes,
      retiresAtFocusMinutes: v.retiresAtFocusMinutes,
    })),
  };

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 'corrupt',
    [STORAGE_KEYS.ECONOMY]: structuredClone(snap.economy),
    [STORAGE_KEYS.PROFILES]: structuredClone(snap.profiles),
    [STORAGE_KEYS.ACTIVE_PROFILE_ID]: snap.activeProfileId,
    [STORAGE_KEYS.DAILY_STATS]: structuredClone(snap.dailyStats),
    [STORAGE_KEYS.QUESTS]: structuredClone(snap.quests),
    [STORAGE_KEYS.AWARDS]: structuredClone(snap.awards),
    [STORAGE_KEYS.MUSIC_STATE]: structuredClone(snap.musicState),
    [STORAGE_KEYS.SETTINGS]: structuredClone(snap.settings),
    [STORAGE_KEYS.CIVILIZATION]: v13Civ,
    [STORAGE_KEYS.CURRENT_SESSION]: null,
  });

  const runner = new MigrationRunner(adapter);
  const result = await runner.runMigrations();

  assert.equal(result.previousVersion, 13);
  assert.equal(result.currentVersion, CURRENT_SCHEMA_VERSION);

  const migratedCiv = await adapter.get<typeof snap.civilization>(STORAGE_KEYS.CIVILIZATION);
  assert.ok(migratedCiv);
  assert.equal(validateCivilizationState(migratedCiv).isValid, true);
  assert.equal(migratedCiv.schemaVersion, CURRENT_CIVILIZATION_SCHEMA_VERSION);
  assert.equal(migratedCiv.villagers[0].buffExpiresAtFocusMinutes, 740);
  assert.equal(migratedCiv.buildings.length, 2);
  assert.equal(migratedCiv.villagers.length, 2);
  assert.equal(migratedCiv.paths.length, 2);
  assert.equal(migratedCiv.paths[0].conn, PATH_CONN_E);
  assert.equal(migratedCiv.paths[1].conn, PATH_CONN_W);
});

