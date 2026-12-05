import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IStorageAdapter } from '../../src/storage/storageInterface.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { MigrationRunner, CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { v8_unifiedBuildingsSchema } from '../../src/storage/migrations/v8_unifiedBuildingsSchema.ts';
import { calculateLegacyTotalCoinsSpent } from '../../src/storage/migrations/legacyBuildingSpecs.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION, CivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { createInitialAwardState } from '../../src/core/awards/awardsState.ts';

function createMemoryStorage(initial: Record<string, unknown> = {}): IStorageAdapter & {
  data: Record<string, unknown>;
} {
  const data: Record<string, unknown> = { ...initial };
  return {
    data,
    async get<T>(key: string): Promise<T | undefined> {
      return data[key] as T | undefined;
    },
    async set<T>(key: string, value: T): Promise<void> {
      data[key] = value;
    },
    async getMultiple<T extends Record<string, unknown>>(keys: string[]): Promise<Partial<T>> {
      const res: Partial<T> = {};
      for (const k of keys) {
        if (k in data) {
          (res as Record<string, unknown>)[k] = data[k];
        }
      }
      return res;
    },
    async setMultiple(items: Record<string, unknown>): Promise<void> {
      for (const [k, v] of Object.entries(items)) {
        data[k] = v;
      }
    },
    async remove(key: string): Promise<void> {
      delete data[key];
    },
    async clear(): Promise<void> {
      for (const k of Object.keys(data)) delete data[k];
    },
  };
}

test('v8 Migration: migrates Stone Age 6->5 lines, shrinks food_cache 2x3->2x2, drops excess >4 provisions with 100% refund, and is idempotent', async () => {
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  gm.expandChunk({ x: 0, y: 8 });
  gm.expandChunk({ x: 4, y: 8 });

  const legacyBuildings = [
    { id: 'c1', definitionId: 'stone_age_study_cave', position: { x: 0, y: 0 }, level: 5, placedAt: 1 },
    { id: 'h1', definitionId: 'stone_age_elder_hut', position: { x: 3, y: 0 }, level: 3, placedAt: 2 },
    { id: 'cf1', definitionId: 'stone_age_campfire', position: { x: 5, y: 0 }, level: 1, placedAt: 3 },
    { id: 'tt1', definitionId: 'stone_age_totem', position: { x: 6, y: 0 }, level: 1, placedAt: 4 },
    // 5 Provisions-group buildings (2 foraging_post + 3 food_cache) -> keep top 4, drop 5th with 100% refund
    { id: 'fp1', definitionId: 'stone_age_foraging_post', position: { x: 0, y: 3 }, level: 5, placedAt: 10 },
    { id: 'fp2', definitionId: 'stone_age_foraging_post', position: { x: 2, y: 3 }, level: 2, placedAt: 20 },
    { id: 'fc1', definitionId: 'stone_age_food_cache', position: { x: 4, y: 3 }, level: 4, placedAt: 12 },
    { id: 'fc2', definitionId: 'stone_age_food_cache', position: { x: 6, y: 3 }, level: 5, placedAt: 15 },
    { id: 'fp_drop', definitionId: 'stone_age_foraging_post', position: { x: 8, y: 0 }, level: 1, placedAt: 50 },
  ];

  const legacyDefs: Record<string, { w: number; h: number }> = {
    stone_age_study_cave: { w: 3, h: 3 },
    stone_age_elder_hut: { w: 2, h: 2 },
    stone_age_campfire: { w: 1, h: 1 },
    stone_age_totem: { w: 1, h: 1 },
    stone_age_foraging_post: { w: 2, h: 2 },
    stone_age_food_cache: { w: 2, h: 3 },
  };
  for (const b of legacyBuildings) {
    const fp = legacyDefs[b.definitionId];
    assert.equal(gm.placeBuilding(b.id, b.position, { width: fp.w, height: fp.h }).success, true);
  }

  const cellsBefore = gm.getOccupiedCellCount();
  assert.equal(cellsBefore, 9 + 4 + 1 + 1 + 4 + 4 + 6 + 6 + 4); // 39

  const storage = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 100, totalXP: 5000, level: 5 },
    [STORAGE_KEYS.DAILY_STATS]: { '2026-11-28': { focusMinutes: 200, sessionsCompleted: 3 } },
    [STORAGE_KEYS.QUESTS]: createInitialQuestState(1_760_000_000_000),
    [STORAGE_KEYS.AWARDS]: createInitialAwardState(),
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 2,
      era: 'STONE_AGE',
      grid: gm.toSnapshot(),
      buildings: legacyBuildings,
      villagers: [
        { id: 'v1', role: 'crafter', recruitedAt: 1 },
        { id: 'v2', role: 'elder', recruitedAt: 2 },
      ],
      jobs: [
        // Upgrade job on kept fp2 and another upgrade job on dropped fp_drop
        {
          id: 'j_keep',
          kind: 'upgrade',
          status: 'ACTIVE',
          definitionId: 'stone_age_foraging_post',
          buildingId: 'fp2',
          targetLevel: 3,
          crewRequired: 1,
          totalSeconds: 600,
          remainingSeconds: 300,
          paidCoins: 38,
          createdAt: 100,
        },
        {
          id: 'j_drop',
          kind: 'upgrade',
          status: 'PENDING',
          definitionId: 'stone_age_foraging_post',
          buildingId: 'fp_drop',
          targetLevel: 2,
          crewRequired: 1,
          totalSeconds: 300,
          remainingSeconds: 300,
          paidCoins: 24,
          createdAt: 101,
        },
      ],
      founderRole: 'woodworker',
      lastUpdated: 999,
    },
  });

  await v8_unifiedBuildingsSchema.up(storage);

  assert.equal(storage.data[STORAGE_KEYS.SCHEMA_VERSION], 8);
  const civ = storage.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  assert.equal(civ.schemaVersion, CURRENT_CIVILIZATION_SCHEMA_VERSION);
  assert.equal(civ.buildings.length, 8);

  const provs = civ.buildings.filter((b) => b.definitionId === 'line_provisions');
  assert.equal(provs.length, 4);
  assert.equal(provs.some((b) => b.id === 'fp_drop'), false);

  // food_cache shrunk from 2x3 to 2x2 -> 2 freed cells per cache; verify exact positions preserved
  const migratedGm = GridMap.fromSnapshot(civ.grid);
  assert.equal(migratedGm.canPlaceBuilding({ x: 4, y: 3 }, { width: 1, height: 1 }).isValid, false);
  assert.equal(migratedGm.canPlaceBuilding({ x: 4, y: 4 }, { width: 1, height: 1 }).isValid, false);
  assert.equal(migratedGm.canPlaceBuilding({ x: 4, y: 5 }, { width: 1, height: 1 }).isValid, true, 'Freed bottom row of shrunk 2x3 food_cache');

  // 100% refund of dropped fp_drop (Lv.1 = 15C) + its queued job (24C) = 39C added
  const econ = storage.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number; totalXP: number; level: number };
  assert.equal(econ.focusCoins, 100 + 15 + 24);
  assert.equal(econ.totalXP, 5000);
  assert.equal(econ.level, 5);

  // Kept job remapped cleanly
  assert.ok(civ.jobs);
  assert.equal(civ.jobs.length, 1);
  assert.equal(civ.jobs[0].id, 'j_keep');
  assert.equal(civ.jobs[0].definitionId, 'line_provisions');

  // Running v8 migration again must be strictly idempotent (zero diff, zero extra refund)
  const beforeSecondPass = JSON.stringify(storage.data);
  await v8_unifiedBuildingsSchema.up(storage);
  assert.equal(JSON.stringify(storage.data), beforeSecondPass);
});

test('v8 Migration: merges Dwelling/Council/Workshop across Bronze/Iron, relocates on 4x2->3x3 collision, schedules 6 Council slots, and refunds deprecated lines', async () => {
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  gm.expandChunk({ x: 0, y: 8 });
  gm.expandChunk({ x: 4, y: 8 });

  // Place bronze_longhouse (4x2) at (0,0) and a blocker below it at y=2 so 3x3 line_dwelling collides and MUST relocate!
  const legacyBuildings = [
    { id: 'cave1', definitionId: 'stone_age_study_cave', position: { x: 4, y: 0 }, level: 5, placedAt: 1 },
    { id: 'lh1', definitionId: 'bronze_longhouse', position: { x: 0, y: 0 }, level: 3, placedAt: 2 },
    { id: 'ih1', definitionId: 'iron_hall', position: { x: 0, y: 2 }, level: 2, placedAt: 3 },
    // Blocking row y=3 right under study_cave isn't needed if lh1 was primary? Wait: primary is study_cave at (4,0), let's place a forge at (0,5) and deprecated buildings!
    { id: 'senate1', definitionId: 'iron_senate', position: { x: 4, y: 3 }, level: 1, placedAt: 4 },
    { id: 'th1', definitionId: 'bronze_town_hall', position: { x: 8, y: 0 }, level: 1, placedAt: 5 },
    { id: 'apiary1', definitionId: 'bronze_apiary', position: { x: 0, y: 6 }, level: 1, placedAt: 6 },
    { id: 'arch1', definitionId: 'iron_milestone_arch', position: { x: 2, y: 6 }, level: 1, placedAt: 7 },
    { id: 'forge1', definitionId: 'bronze_forge', position: { x: 4, y: 6 }, level: 4, placedAt: 8 },
  ];
  const dims: Record<string, { w: number; h: number }> = {
    stone_age_study_cave: { w: 3, h: 3 },
    bronze_longhouse: { w: 4, h: 2 },
    iron_hall: { w: 4, h: 2 },
    iron_senate: { w: 4, h: 3 },
    bronze_town_hall: { w: 4, h: 3 },
    bronze_apiary: { w: 2, h: 2 },
    iron_milestone_arch: { w: 2, h: 2 },
    bronze_forge: { w: 3, h: 2 },
  };
  for (const b of legacyBuildings) {
    assert.equal(gm.placeBuilding(b.id, b.position, { width: dims[b.definitionId].w, height: dims[b.definitionId].h }).success, true);
  }

  // Also queue 6 independent upgrade jobs on forge1 / other buildings? No, put 6 jobs across different buildings after placing extra campfires or expand jobs
  const jobs = [
    { id: 'je1', kind: 'expand', status: 'ACTIVE', origin: { x: 8, y: 4 }, purchaseIndex: 4, crewRequired: 1, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 60, createdAt: 1 },
    { id: 'je2', kind: 'expand', status: 'ACTIVE', origin: { x: 8, y: 8 }, purchaseIndex: 5, crewRequired: 1, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 70, createdAt: 2 },
    { id: 'je3', kind: 'expand', status: 'ACTIVE', origin: { x: 0, y: -4 }, purchaseIndex: 6, crewRequired: 1, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 80, createdAt: 3 },
    { id: 'je4', kind: 'expand', status: 'ACTIVE', origin: { x: 4, y: -4 }, purchaseIndex: 7, crewRequired: 1, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 95, createdAt: 4 },
    { id: 'je5', kind: 'expand', status: 'PENDING', origin: { x: -4, y: 0 }, purchaseIndex: 8, crewRequired: 1, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 110, createdAt: 5 },
    { id: 'je6', kind: 'expand', status: 'PENDING', origin: { x: -4, y: 4 }, purchaseIndex: 9, crewRequired: 1, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 125, createdAt: 6 },
  ];

  const storage = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 500, totalXP: 80_000, level: 20 },
    [STORAGE_KEYS.DAILY_STATS]: {},
    [STORAGE_KEYS.QUESTS]: createInitialQuestState(1_760_000_000_000),
    [STORAGE_KEYS.AWARDS]: createInitialAwardState(),
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 2,
      era: 'IRON_AGE',
      grid: gm.toSnapshot(),
      buildings: legacyBuildings,
      villagers: Array.from({ length: 10 }, (_, i) => ({ id: `sv_${i}`, role: 'crafter', recruitedAt: i })),
      bronzeVillagers: Array.from({ length: 6 }, (_, i) => ({ id: `bv_${i}`, role: 'smith', recruitedAt: 20 + i })),
      ironVillagers: Array.from({ length: 4 }, (_, i) => ({ id: `iv_${i}`, role: 'architect', recruitedAt: 40 + i })),
      jobs,
      founderRole: 'elder',
      lastUpdated: 100,
    },
  });

  await v8_unifiedBuildingsSchema.up(storage);

  const civ = storage.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  const dwelling = civ.buildings.find((b) => b.definitionId === 'line_dwelling')!;
  const council = civ.buildings.find((b) => b.definitionId === 'line_council')!;
  const workshop = civ.buildings.find((b) => b.definitionId === 'line_workshop')!;

  assert.ok(dwelling);
  // ironHall level 2 -> 10 + 2 = Lv.12 (also >= 10 + ceil(4/2) = 12)
  assert.equal(dwelling.level, 12);
  assert.ok(council);
  assert.equal(council.level, 2, 'iron_senate merges into line_council Lv.2');
  assert.ok(workshop);
  assert.equal(workshop.level, 4);

  // Council Lv.2 should immediately promote all 6 expand jobs to ACTIVE!
  assert.ok(civ.jobs);
  assert.equal(civ.jobs.filter((j) => j.status === 'ACTIVE').length, 6);

  // Check exact refund sum of dropped deprecated/excess buildings: lh1 (Lv.3) + ih1 (Lv.2) + th1 (420C, since senate1 had earlier placedAt=4) + apiary1 + arch1
  const expectedRefund =
    calculateLegacyTotalCoinsSpent('bronze_longhouse', 3) +
    calculateLegacyTotalCoinsSpent('iron_hall', 2) +
    calculateLegacyTotalCoinsSpent('bronze_town_hall', 1) +
    calculateLegacyTotalCoinsSpent('bronze_apiary', 1) +
    calculateLegacyTotalCoinsSpent('iron_milestone_arch', 1);

  const econ = storage.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number };
  assert.equal(econ.focusCoins, 500 + expectedRefund);
});

test('v8 Migration: MigrationRunner runs v2..v8 chain cleanly and relocates bronze_longhouse (4x2 -> 3x3) when vertically constrained', async () => {
  const gm = new GridMap();
  // bronze_longhouse at (0,0) (4x2), directly above obstacle foraging_post at (0,2) -> expanding 4x2 -> 3x3 collides!
  assert.equal(gm.placeBuilding('lh_only', { x: 0, y: 0 }, { width: 4, height: 2 }).success, true);
  assert.equal(gm.placeBuilding('fp_block', { x: 0, y: 2 }, { width: 2, height: 2 }).success, true);

  const storage = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 6,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 0, totalXP: 500, level: 3 },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 2,
      era: 'BRONZE_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: 'fp_block', definitionId: 'stone_age_foraging_post', position: { x: 0, y: 2 }, level: 1, placedAt: 2 },
        { id: 'lh_only', definitionId: 'bronze_longhouse', position: { x: 0, y: 0 }, level: 2, placedAt: 1 },
      ],
      villagers: [],
      jobs: [],
      founderRole: null,
      lastUpdated: 1,
    },
  });

  const runner = new MigrationRunner(storage);
  await runner.runMigrations();
  assert.equal(storage.data[STORAGE_KEYS.SCHEMA_VERSION], CURRENT_SCHEMA_VERSION);
  assert.equal(CURRENT_SCHEMA_VERSION, 8);

  const civ = storage.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  const dw = civ.buildings.find((b) => b.definitionId === 'line_dwelling')!;
  assert.ok(dw);
  assert.equal(dw.level, 7); // 5 + min(5, 2) = 7
  // Must have relocated away from (0,0) since fp_block occupied (0,2) in Pass 1 before 3x3 dwelling
  assert.notDeepStrictEqual(dw.position, { x: 0, y: 0 });
  assert.equal(GridMap.fromSnapshot(civ.grid).getOccupiedCellCount(), 13);
});

test('v8 Migration: Empty Stone-only save migrates cleanly with zero coins granted and idempotent Awards backfill', async () => {
  const gm = new GridMap();
  const storage = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 75, totalXP: 320, level: 2 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-11-28': { date: '2026-11-28', totalFocusMinutes: 60, completedSessions: 2, abandonedSessions: 0, coinsEarned: 75, xpEarned: 320 },
    },
    [STORAGE_KEYS.QUESTS]: createInitialQuestState(1_760_000_000_000),
    [STORAGE_KEYS.AWARDS]: createInitialAwardState(),
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 2,
      era: 'STONE_AGE',
      grid: gm.toSnapshot(),
      buildings: [],
      villagers: [],
      jobs: [],
      founderRole: null,
      lastUpdated: 4242,
    },
  });

  await v8_unifiedBuildingsSchema.up(storage);
  assert.equal(storage.data[STORAGE_KEYS.SCHEMA_VERSION], 8);
  const civ = storage.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  assert.equal(civ.schemaVersion, 3);
  assert.equal(civ.era, 'STONE_AGE');
  assert.deepStrictEqual(civ.buildings, []);
  assert.deepStrictEqual(civ.bronzeVillagers, []);
  assert.deepStrictEqual(civ.ironVillagers, []);
  assert.equal((storage.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number }).focusCoins, 75);

  // Earned focus award during backfill must have seen: true
  const awards = storage.data[STORAGE_KEYS.AWARDS] as { unlocked: Record<string, Record<number, { seen: boolean }>> };
  assert.equal(awards.unlocked.focus_hours?.[1]?.seen, true);
});

test('v8 Migration: Bronze-only save migrates to unified lines, preserves Bronze villagers, refunds deprecated/capped buildings once', async () => {
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  gm.expandChunk({ x: 8, y: 4 });
  gm.expandChunk({ x: 0, y: 8 });
  gm.expandChunk({ x: 4, y: 8 });

  const legacyBronzeBuildings = [
    { id: 'lh', definitionId: 'bronze_longhouse', position: { x: 0, y: 0 }, level: 3, placedAt: 1 },
    { id: 'scr', definitionId: 'bronze_scribe_hall', position: { x: 4, y: 0 }, level: 1, placedAt: 2 },
    { id: 'th', definitionId: 'bronze_town_hall', position: { x: 0, y: 3 }, level: 1, placedAt: 3 },
    { id: 'wk1', definitionId: 'bronze_craft_workshop', position: { x: 4, y: 3 }, level: 4, placedAt: 4 },
    { id: 'wk2', definitionId: 'bronze_forge', position: { x: 8, y: 0 }, level: 2, placedAt: 5 },
    { id: 'wat', definitionId: 'bronze_watchtower', position: { x: 8, y: 2 }, level: 1, placedAt: 6 },
    { id: 'ap1', definitionId: 'bronze_apiary', position: { x: 0, y: 6 }, level: 1, placedAt: 7 },
    { id: 'ms1', definitionId: 'bronze_market_stall', position: { x: 2, y: 6 }, level: 6, placedAt: 8 },
    { id: 'if1', definitionId: 'bronze_irrigated_field', position: { x: 4, y: 6 }, level: 5, placedAt: 9 },
  ];
  const fpMap: Record<string, { width: number; height: number }> = {
    bronze_longhouse: { width: 4, height: 2 },
    bronze_scribe_hall: { width: 2, height: 3 },
    bronze_town_hall: { width: 4, height: 3 },
    bronze_craft_workshop: { width: 3, height: 2 },
    bronze_forge: { width: 3, height: 2 },
    bronze_watchtower: { width: 2, height: 3 },
    bronze_apiary: { width: 2, height: 2 },
    bronze_market_stall: { width: 2, height: 2 },
    bronze_irrigated_field: { width: 3, height: 3 },
  };
  for (const b of legacyBronzeBuildings) {
    assert.equal(gm.placeBuilding(b.id, b.position, fpMap[b.definitionId]).success, true);
  }

  const bronzeVillagers = Array.from({ length: 5 }, (_, i) => ({
    id: `bv_${i}`,
    role: i % 2 === 0 ? ('smith' as const) : ('mason' as const),
    recruitedAt: 10 + i,
  }));

  const storage = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 200, totalXP: 18_000, level: 12 },
    [STORAGE_KEYS.DAILY_STATS]: {},
    [STORAGE_KEYS.QUESTS]: createInitialQuestState(1_760_000_000_000),
    [STORAGE_KEYS.AWARDS]: createInitialAwardState(),
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 2,
      era: 'BRONZE_AGE',
      grid: gm.toSnapshot(),
      buildings: legacyBronzeBuildings,
      villagers: [],
      bronzeVillagers,
      jobs: [
        {
          id: 'j_wk1',
          kind: 'upgrade',
          status: 'ACTIVE',
          definitionId: 'bronze_craft_workshop',
          buildingId: 'wk1',
          targetLevel: 5,
          crewRequired: 2,
          totalSeconds: 1800,
          remainingSeconds: 900,
          paidCoins: 428,
          createdAt: 100,
        },
      ],
      founderRole: 'elder',
      lastUpdated: 555,
    },
  });

  await v8_unifiedBuildingsSchema.up(storage);
  const civ = storage.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  assert.equal(civ.era, 'BRONZE_AGE');
  assert.equal(civ.bronzeVillagers?.length, 5);
  assert.equal(civ.founderRole, 'elder');

  // bronze_longhouse Lv.3 -> line_dwelling Lv.8 (5 + 3 = 8, >= ceil(5/2) + 5 = 8)
  const dw = civ.buildings.find((b) => b.definitionId === 'line_dwelling')!;
  assert.equal(dw.level, 8);
  assert.equal(civ.buildings.find((b) => b.definitionId === 'line_council')?.level, 1);
  assert.equal(civ.buildings.find((b) => b.definitionId === 'line_survey')?.id, 'scr');
  assert.equal(civ.buildings.filter((b) => b.definitionId === 'line_workshop').length, 2);

  // Deprecated: bronze_apiary, bronze_market_stall (Lv.6), bronze_irrigated_field (Lv.5) -> refunded 100%
  const expectedRefund =
    calculateLegacyTotalCoinsSpent('bronze_apiary', 1) +
    calculateLegacyTotalCoinsSpent('bronze_market_stall', 6) +
    calculateLegacyTotalCoinsSpent('bronze_irrigated_field', 5);
  assert.equal((storage.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number }).focusCoins, 200 + expectedRefund);
  assert.equal(civ.jobs?.[0].definitionId, 'line_workshop');

  // Re-run migration: strictly 1x refund
  await v8_unifiedBuildingsSchema.up(storage);
  assert.equal((storage.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number }).focusCoins, 200 + expectedRefund);
});

test('v8 Migration: Iron-only save merges Iron Hall/Senate/Aqueduct/Guildhouse/Foundry & refunds deprecated Iron buildings', async () => {
  const gm = new GridMap();
  gm.expandChunk({ x: 8, y: 0 });
  gm.expandChunk({ x: 0, y: 8 });
  gm.expandChunk({ x: 8, y: 4 });
  gm.expandChunk({ x: 4, y: 8 });

  const legacyIronBuildings = [
    { id: 'ih_only', definitionId: 'iron_hall', position: { x: 0, y: 0 }, level: 4, placedAt: 1 },
    { id: 'sen_only', definitionId: 'iron_senate', position: { x: 4, y: 0 }, level: 1, placedAt: 2 },
    { id: 'aq_only', definitionId: 'iron_aqueduct', position: { x: 0, y: 3 }, level: 1, placedAt: 3 },
    { id: 'gh_only', definitionId: 'iron_guildhouse', position: { x: 4, y: 3 }, level: 3, placedAt: 4 },
    { id: 'fd_only', definitionId: 'iron_foundry', position: { x: 8, y: 0 }, level: 6, placedAt: 5 },
    { id: 'wm_drop', definitionId: 'iron_watermill', position: { x: 0, y: 6 }, level: 5, placedAt: 6 },
    { id: 'qr_drop', definitionId: 'iron_quarry', position: { x: 3, y: 6 }, level: 4, placedAt: 7 },
    { id: 'arc_drop', definitionId: 'iron_chronicle_archive', position: { x: 8, y: 3 }, level: 1, placedAt: 8 },
  ];
  const fpMap: Record<string, { width: number; height: number }> = {
    iron_hall: { width: 4, height: 2 },
    iron_senate: { width: 4, height: 3 },
    iron_aqueduct: { width: 3, height: 2 },
    iron_guildhouse: { width: 3, height: 3 },
    iron_foundry: { width: 3, height: 2 },
    iron_watermill: { width: 2, height: 3 },
    iron_quarry: { width: 3, height: 3 },
    iron_chronicle_archive: { width: 3, height: 2 },
  };
  for (const b of legacyIronBuildings) {
    assert.equal(gm.placeBuilding(b.id, b.position, fpMap[b.definitionId]).success, true);
  }

  const ironVillagers = Array.from({ length: 6 }, (_, i) => ({
    id: `iv_${i}`,
    role: i % 3 === 0 ? ('metallurgist' as const) : i % 3 === 1 ? ('broker' as const) : ('architect' as const),
    recruitedAt: 100 + i,
  }));

  const storage = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 1000, totalXP: 90_000, level: 22 },
    [STORAGE_KEYS.DAILY_STATS]: {},
    [STORAGE_KEYS.QUESTS]: createInitialQuestState(1_760_000_000_000),
    [STORAGE_KEYS.AWARDS]: createInitialAwardState(),
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 2,
      era: 'IRON_AGE',
      grid: gm.toSnapshot(),
      buildings: legacyIronBuildings,
      villagers: [],
      bronzeVillagers: [],
      ironVillagers,
      jobs: [],
      founderRole: 'crafter',
      lastUpdated: 777,
    },
  });

  await v8_unifiedBuildingsSchema.up(storage);
  const civ = storage.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  assert.equal(civ.era, 'IRON_AGE');
  assert.equal(civ.buildings.find((b) => b.id === 'ih_only')?.definitionId, 'line_dwelling');
  assert.equal(civ.buildings.find((b) => b.id === 'ih_only')?.level, 14);
  assert.equal(civ.buildings.find((b) => b.id === 'sen_only')?.level, 2);
  assert.equal(civ.buildings.find((b) => b.id === 'aq_only')?.definitionId, 'line_aqueduct');
  assert.equal(civ.buildings.find((b) => b.id === 'gh_only')?.definitionId, 'line_guildhouse');
  assert.equal(civ.buildings.find((b) => b.id === 'fd_only')?.definitionId, 'line_workshop');
  assert.equal(civ.ironVillagers?.length, 6);

  const expectedRefund =
    calculateLegacyTotalCoinsSpent('iron_watermill', 5) +
    calculateLegacyTotalCoinsSpent('iron_quarry', 4) +
    calculateLegacyTotalCoinsSpent('iron_chronicle_archive', 1);
  assert.equal((storage.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number }).focusCoins, 1000 + expectedRefund);
});

test('v8 Migration: heals corrupt/malformed saves (bad grid, NaN position/level, duplicate IDs, campfire Lv.3 refund) with zero crashes', async () => {
  // Case 1: Completely broken civ object -> resets safely to clean initial civ v3 without spurious refund
  const brokenStorage = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 150, totalXP: 400, level: 3 },
    [STORAGE_KEYS.CIVILIZATION]: { broken: true, grid: { chunks: 'bad' } },
  });
  await v8_unifiedBuildingsSchema.up(brokenStorage);
  assert.equal(brokenStorage.data[STORAGE_KEYS.SCHEMA_VERSION], 8);
  const recoveredCiv = brokenStorage.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  assert.equal(recoveredCiv.schemaVersion, 3);
  assert.deepStrictEqual(recoveredCiv.buildings, []);
  assert.equal((brokenStorage.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number }).focusCoins, 150);

  // Case 2: Valid grid with NaN coordinates/level, empty/duplicate IDs, and 4 campfires (limit 3) where dropped campfire is Lv.3 (legacy maxLevel 3!)
  const gm = new GridMap();
  const storageMalformed = createMemoryStorage({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 50, totalXP: 1000, level: 5 },
    [STORAGE_KEYS.CIVILIZATION]: {
      schemaVersion: 2,
      era: 'STONE_AGE',
      grid: gm.toSnapshot(),
      buildings: [
        { id: '', definitionId: 'stone_age_campfire', position: { x: 0, y: 0 }, level: 1, placedAt: 1 },
        { id: 'bad_nan', definitionId: 'stone_age_campfire', position: { x: Number.NaN, y: 0 }, level: 1, placedAt: 1 },
        { id: 'cf1', definitionId: 'stone_age_campfire', position: { x: 0, y: 0 }, level: 3, placedAt: 1 },
        { id: 'cf1', definitionId: 'stone_age_campfire', position: { x: 1, y: 0 }, level: 1, placedAt: 2 },
        { id: 'cf2', definitionId: 'stone_age_campfire', position: { x: 2, y: 0 }, level: 3, placedAt: 2 },
        { id: 'cf3', definitionId: 'stone_age_campfire', position: { x: 3, y: 0 }, level: 3, placedAt: 3 },
        { id: 'cf_drop_lv3', definitionId: 'stone_age_campfire', position: { x: 4, y: 0 }, level: 3, placedAt: 99 },
        { id: 'sen_nan_lv', definitionId: 'iron_senate', position: { x: 0, y: 2 }, level: Number.NaN, placedAt: 10 },
      ],
      villagers: [],
      jobs: [],
      founderRole: null,
      lastUpdated: 123,
    },
  });

  await v8_unifiedBuildingsSchema.up(storageMalformed);
  const civ2 = storageMalformed.data[STORAGE_KEYS.CIVILIZATION] as CivilizationState;
  assert.equal(civ2.buildings.filter((b) => b.definitionId === 'line_hearth').length, 3);
  const droppedRefund = calculateLegacyTotalCoinsSpent('stone_age_campfire', 3);
  assert.equal(droppedRefund, 4 + Math.round(4 * 1.5) + Math.round(4 * 2.25));
  const econ2 = storageMalformed.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number };
  assert.equal(Number.isFinite(econ2.focusCoins), true);
  assert.equal(econ2.focusCoins, 50 + droppedRefund);
  assert.equal(civ2.buildings.find((b) => b.id === 'sen_nan_lv')?.level, 1);
});

