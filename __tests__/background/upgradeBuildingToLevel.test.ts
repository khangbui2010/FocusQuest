import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import {
  MockAlarmsAdapter,
  MockNotificationsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
} from '../mocks/chromeMock.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { QuestCoordinator } from '../../src/background/questCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { formatLocalDateKey } from '../../src/core/quests/questDates.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  CancelConstructionJobResponseData,
  PlaceBuildingResponseData,
  UpgradeBuildingToLevelResponseData,
} from '../../src/types/messages.ts';

function calculateMinimumXpForLevel(level: number): number {
  const safeLv = Math.max(1, Math.floor(level));
  return ((safeLv - 1) * safeLv * 100) / 2;
}

function createP75Harness() {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = new MockDNRAdapter();
  const blockingCoordinator = new BlockingCoordinator(dnr);

  const civCoordinator = new CivilizationCoordinator(storage);
  const questCoordinator = new QuestCoordinator(storage);
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blockingCoordinator,
    () => civCoordinator.getActiveCoinBonuses(),
    undefined,
    undefined,
    (civState) => {
      civCoordinator.refreshCachedBonuses(civState);
    }
  );

  const handler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    civCoordinator,
    undefined,
    questCoordinator
  );

  async function seedEraState(params?: {
    coins?: number;
    playerLevel?: number;
    focusMinutes?: number;
  }) {
    const coins = params?.coins ?? 50000;
    const playerLevel = params?.playerLevel ?? 60;
    const focusMinutes = params?.focusMinutes ?? 3000;
    const xp = calculateMinimumXpForLevel(playerLevel);

    await storage.setEconomy({
      focusCoins: coins,
      totalXP: xp,
      level: playerLevel,
    });
    const today = formatLocalDateKey(Date.now());
    await storage.setDailyStats({
      [today]: {
        date: today,
        totalFocusMinutes: focusMinutes,
        completedSessions: 20,
        abandonedSessions: 0,
        coinsEarned: 1000,
        xpEarned: xp,
      },
    });
    await storage.setQuests(createInitialQuestState(Date.now()));
    const initCiv = createInitialCivilizationState();
    const gm = GridMap.fromSnapshot(initCiv.grid);
    gm.placeBuilding('cave_seed', { x: 4, y: 4 }, { width: 3, height: 3 });
    await storage.setCivilizationState({
      ...initCiv,
      era: 'MEDIEVAL',
      grid: gm.toSnapshot(),
      buildings: [
        {
          id: 'cave_seed',
          definitionId: 'line_dwelling',
          position: { x: 4, y: 4 },
          level: 25,
          placedAt: 1,
        },
      ],
      villagers: [
        { id: 'v1', era: 'MEDIEVAL', role: 'knight', recruitedAt: 1, recruitedAtFocusMinutes: focusMinutes },
        { id: 'v2', era: 'MEDIEVAL', role: 'scribe', recruitedAt: 2, recruitedAtFocusMinutes: focusMinutes },
        { id: 'v3', era: 'MEDIEVAL', role: 'master_carpenter', recruitedAt: 3, recruitedAtFocusMinutes: focusMinutes },
      ],
      founderRole: 'crafter',
      founderRetired: true,
    });
  }

  async function runFocusMinutes(profileId: string, minutes: number) {
    await sessionCoordinator.startSession('COUNTDOWN', minutes, profileId);
    await sessionCoordinator.completeCountdown();
  }

  return {
    adapter,
    storage,
    profileManager,
    civCoordinator,
    sessionCoordinator,
    handler,
    seedEraState,
    runFocusMinutes,
  };
}

test('P7.5 Equivalence: UPGRADE_BUILDING_TO_LEVEL (+N) produces exact identical wallet, level, jobs, and completion timing as N sequential single UPGRADE_BUILDING calls', async () => {
  const hSingle = createP75Harness();
  const hBatch = createP75Harness();

  await hSingle.seedEraState({ coins: 25000, playerLevel: 40 });
  await hBatch.seedEraState({ coins: 25000, playerLevel: 40 });

  const profileSingle = await hSingle.profileManager.createProfile('Single Profile', []);
  const profileBatch = await hBatch.profileManager.createProfile('Batch Profile', []);

  // Place Hearth (0m instant place in Stone/Medieval? Wait: line_hearth placed at Lv.1? Let's place line_provisions at fixed coords)
  const pSingle = await hSingle.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'line_hearth', position: { x: 0, y: 0 } },
  });
  const pBatch = await hBatch.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'line_hearth', position: { x: 0, y: 0 } },
  });
  assert.equal(pSingle.success, true);
  assert.equal(pBatch.success, true);

  const bSingleId = (pSingle.data as PlaceBuildingResponseData).building.id;
  const bBatchId = (pBatch.data as PlaceBuildingResponseData).building.id;

  // Finish place jobs if any (line_hearth in MEDIEVAL uses era-matched place job -> run 480m to finish place cleanly)
  await hSingle.runFocusMinutes(profileSingle.id, 480);
  await hBatch.runFocusMinutes(profileBatch.id, 480);

  const civBeforeSingle = await hSingle.storage.getCivilizationState();
  const civBeforeBatch = await hBatch.storage.getCivilizationState();
  const startLv = civBeforeSingle.buildings.find((b) => b.id === bSingleId)!.level;
  assert.equal(civBeforeBatch.buildings.find((b) => b.id === bBatchId)!.level, startLv);

  const econBeforeSingle = await hSingle.storage.getEconomy();
  const econBeforeBatch = await hBatch.storage.getEconomy();
  assert.equal(econBeforeSingle.focusCoins, econBeforeBatch.focusCoins);

  // Target: upgrade 6 levels (from startLv -> startLv + 6)
  const targetLv = Math.min(30, startLv + 6);
  const stepsCount = targetLv - startLv;
  assert.ok(stepsCount >= 3);

  // 1) Run N sequential UPGRADE_BUILDING calls
  for (let lv = startLv; lv < targetLv; lv += 1) {
    const stepRes = await hSingle.handler.handleMessage({
      action: 'UPGRADE_BUILDING',
      payload: { buildingId: bSingleId, expectedLevel: lv },
    });
    assert.equal(stepRes.success, true, `Single step ${lv}->${lv + 1} failed: ${stepRes.error}`);
  }

  // 2) Run 1 atomic UPGRADE_BUILDING_TO_LEVEL call
  const batchRes = await hBatch.handler.handleMessage({
    action: 'UPGRADE_BUILDING_TO_LEVEL',
    payload: {
      buildingId: bBatchId,
      expectedLevel: startLv,
      targetLevel: targetLv,
    },
  });
  assert.equal(batchRes.success, true, `Batch upgrade failed: ${batchRes.error}`);
  const batchData = batchRes.data as UpgradeBuildingToLevelResponseData;
  assert.equal(batchData.fromLevel, startLv);
  assert.equal(batchData.targetLevel, targetLv);
  assert.equal(batchData.createdJobs.length, stepsCount);

  const econAfterSingle = await hSingle.storage.getEconomy();
  const econAfterBatch = await hBatch.storage.getEconomy();
  assert.equal(econAfterBatch.focusCoins, econAfterSingle.focusCoins, 'Wallet Coins MUST match exactly');
  assert.equal(
    econBeforeBatch.focusCoins - econAfterBatch.focusCoins,
    batchData.totalCost,
    'totalCost must equal exact Coins deducted'
  );

  const jobsSingle = (await hSingle.storage.getCivilizationState()).jobs ?? [];
  const jobsBatch = (await hBatch.storage.getCivilizationState()).jobs ?? [];
  assert.equal(jobsBatch.length, jobsSingle.length);

  for (let i = 0; i < jobsSingle.length; i += 1) {
    assert.equal(jobsBatch[i].kind, jobsSingle[i].kind);
    assert.equal(jobsBatch[i].status, jobsSingle[i].status);
    assert.equal(jobsBatch[i].targetLevel, jobsSingle[i].targetLevel);
    assert.equal(jobsBatch[i].paidCoins, jobsSingle[i].paidCoins);
    assert.equal(jobsBatch[i].totalSeconds, jobsSingle[i].totalSeconds);
    assert.equal(jobsBatch[i].remainingSeconds, jobsSingle[i].remainingSeconds);
    assert.equal(jobsBatch[i].crewRequired, jobsSingle[i].crewRequired);
  }

  // 3) Advance partial Focus time -> exact identical intermediate level & remaining job queue
  const firstJobMinutes = Math.ceil(jobsSingle[0].totalSeconds / 60) + 5;
  await hSingle.runFocusMinutes(profileSingle.id, firstJobMinutes);
  await hBatch.runFocusMinutes(profileBatch.id, firstJobMinutes);

  const midSingle = await hSingle.storage.getCivilizationState();
  const midBatch = await hBatch.storage.getCivilizationState();
  assert.equal(
    midBatch.buildings.find((b) => b.id === bBatchId)!.level,
    midSingle.buildings.find((b) => b.id === bSingleId)!.level
  );
  assert.equal((midBatch.jobs ?? []).length, (midSingle.jobs ?? []).length);
  assert.equal(
    (await hBatch.storage.getEconomy()).focusCoins,
    (await hSingle.storage.getEconomy()).focusCoins
  );
});

test('P7.5 Safety & Atomicity: cascading 100%/50% cancel refund, concurrent double-click lock, gate rejection, and storage crash rollback', async () => {
  const h = createP75Harness();
  await h.seedEraState({ coins: 5000, playerLevel: 10 });
  const profile = await h.profileManager.createProfile('Safety Profile', []);

  // Switch civ to STONE_AGE so building starts at Lv.1 cleanly with maxLevel 5
  const baseCiv = await h.storage.getCivilizationState();
  const stoneGrid = GridMap.fromSnapshot(baseCiv.grid);
  stoneGrid.placeBuilding('b_prov_stone', { x: 0, y: 0 }, { width: 2, height: 2 });
  await h.storage.setCivilizationState({
    ...baseCiv,
    era: 'STONE_AGE',
    grid: stoneGrid.toSnapshot(),
    buildings: [
      {
        id: 'cave_seed',
        definitionId: 'line_dwelling',
        position: { x: 4, y: 4 },
        level: 5,
        placedAt: 1,
      },
      {
        id: 'b_prov_stone',
        definitionId: 'line_provisions',
        position: { x: 0, y: 0 },
        level: 1,
        placedAt: 1,
      },
    ],
    villagers: [
      { id: 'vs1', era: 'STONE_AGE', role: 'elder', recruitedAt: 1 },
      { id: 'vs2', era: 'STONE_AGE', role: 'crafter', recruitedAt: 2 },
    ],
    founderRole: 'crafter',
    founderRetired: false,
    jobs: [],
  });

  // Invalid payloads rejected before storage touch
  const invalidPayloads = [
    undefined,
    {},
    { buildingId: '', expectedLevel: 1, targetLevel: 3 },
    { buildingId: 'b_prov_stone', expectedLevel: 2, targetLevel: 2 },
    { buildingId: 'b_prov_stone', expectedLevel: 1, targetLevel: 1 },
    { buildingId: 'b_prov_stone', expectedLevel: 1, targetLevel: 3.5 },
  ];
  for (const payload of invalidPayloads) {
    const res = await h.handler.handleMessage({
      action: 'UPGRADE_BUILDING_TO_LEVEL',
      payload,
    });
    assert.equal(res.success, false);
    assert.equal(res.errorCode, 'CIV_INVALID_UPGRADE_PAYLOAD');
  }

  // Exceeding effectiveMaxLevel (Stone Age max Lv.5) -> CIV_UPGRADE_TARGET_EXCEEDS_MAX
  const overMaxRes = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING_TO_LEVEL',
    payload: { buildingId: 'b_prov_stone', expectedLevel: 1, targetLevel: 6 },
  });
  assert.equal(overMaxRes.success, false);
  assert.equal(overMaxRes.errorCode, 'CIV_UPGRADE_TARGET_EXCEEDS_MAX');

  // Gate: playerLevel=3 allows 1->2 (req 2), 2->3 (req 3), blocks 3->4 (req 4)
  await h.storage.setEconomy({
    focusCoins: 5000,
    totalXP: calculateMinimumXpForLevel(3),
    level: 3,
  });
  const levelFailRes = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING_TO_LEVEL',
    payload: { buildingId: 'b_prov_stone', expectedLevel: 1, targetLevel: 5 },
  });
  assert.equal(levelFailRes.success, false);
  assert.equal(levelFailRes.errorCode, 'UPGRADE_PLAYER_LEVEL_REQUIRED');
  assert.equal((await h.storage.getEconomy()).focusCoins, 5000, 'Coins untouched on gate fail');

  // Unlock playerLevel 10, test double-click / two popups race (only 1 succeeds)
  await h.storage.setEconomy({
    focusCoins: 5000,
    totalXP: calculateMinimumXpForLevel(10),
    level: 10,
  });
  const [race1, race2] = await Promise.all([
    h.handler.handleMessage({
      action: 'UPGRADE_BUILDING_TO_LEVEL',
      payload: { buildingId: 'b_prov_stone', expectedLevel: 1, targetLevel: 4 },
    }),
    h.handler.handleMessage({
      action: 'UPGRADE_BUILDING_TO_LEVEL',
      payload: { buildingId: 'b_prov_stone', expectedLevel: 1, targetLevel: 4 },
    }),
  ]);
  const okCount = [race1, race2].filter((r) => r.success).length;
  const failCount = [race1, race2].filter((r) => !r.success).length;
  assert.equal(okCount, 1);
  assert.equal(failCount, 1);
  const failedRace = [race1, race2].find((r) => !r.success)!;
  assert.equal(failedRace.errorCode, 'BUILDING_LEVEL_MISMATCH');

  const okData = ([race1, race2].find((r) => r.success)!.data) as UpgradeBuildingToLevelResponseData;
  const jobsAfterQueue = (await h.storage.getCivilizationState()).jobs ?? [];
  assert.equal(jobsAfterQueue.length, 3); // Lv.2, Lv.3, Lv.4
  assert.equal(jobsAfterQueue[0].status, 'ACTIVE');
  assert.equal(jobsAfterQueue[1].status, 'PENDING');
  assert.equal(jobsAfterQueue[2].status, 'PENDING');

  // Run 2 minutes so first job (Lv.1->2) has partial progress (>0s elapsed, <5m total)
  await h.runFocusMinutes(profile.id, 2);

  // Cancel job #1 (Lv.2) -> cascade cancels Lv.2 (50% refund) + Lv.3 (100% refund) + Lv.4 (100% refund)
  const firstJob = okData.createdJobs[0];
  const expectedRefund =
    okData.createdJobs[0].paidCoins * 0.5 +
    okData.createdJobs[1].paidCoins +
    okData.createdJobs[2].paidCoins;
  const econBeforeCancel = await h.storage.getEconomy();
  const cancelRes = await h.handler.handleMessage({
    action: 'CANCEL_CONSTRUCTION_JOB',
    payload: { jobId: firstJob.id },
  });
  assert.equal(cancelRes.success, true);
  const cancelData = cancelRes.data as CancelConstructionJobResponseData;
  assert.equal(cancelData.cancelledJobIds.length, 3);
  assert.equal(cancelData.refundedCoins, expectedRefund);
  assert.equal(cancelData.economy.focusCoins, econBeforeCancel.focusCoins + expectedRefund);
  assert.equal((cancelData.civilizationState.jobs ?? []).length, 0);

  // Storage failure mid-write during batch upgrade rolls back completely
  const econPreCrash = await h.storage.getEconomy();
  const originalSetMultiple = h.adapter.setMultiple.bind(h.adapter);
  let crashOnce = true;
  h.adapter.setMultiple = async (items: Record<string, unknown>) => {
    if (crashOnce && items[STORAGE_KEYS.CIVILIZATION] && items[STORAGE_KEYS.ECONOMY]) {
      crashOnce = false;
      await h.adapter.set(STORAGE_KEYS.ECONOMY, items[STORAGE_KEYS.ECONOMY]);
      throw new Error('SIMULATED_SW_MID_WRITE_CRASH');
    }
    return originalSetMultiple(items);
  };

  const crashRes = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING_TO_LEVEL',
    payload: { buildingId: 'b_prov_stone', expectedLevel: 1, targetLevel: 5 },
  });
  assert.equal(crashRes.success, false);
  assert.equal((await h.storage.getEconomy()).focusCoins, econPreCrash.focusCoins);
  assert.equal(((await h.storage.getCivilizationState()).jobs ?? []).length, 0);
});
