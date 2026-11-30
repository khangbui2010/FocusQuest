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
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { formatLocalDateKey } from '../../src/core/quests/questDates.ts';
import { aggregateCoinBonus } from '../../src/core/economy/coinBonus.ts';
import {
  CancelConstructionJobResponseData,
  ExpandLandResponseData,
  PlaceBuildingResponseData,
  RecruitVillagerResponseData,
  UpgradeBuildingResponseData,
} from '../../src/types/messages.ts';
import {
  cancelConstructionJobClient,
  placeBuildingClient,
  recruitVillagerClient,
  removeBuildingClient,
  seedMockCivilizationForTest,
  upgradeBuildingClient,
} from '../../src/ui/services/extensionClient.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';

function createBronzeHarness() {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const blockingCoordinator = new BlockingCoordinator(new MockDNRAdapter());
  const civCoordinator = new CivilizationCoordinator(storage);
  const questCoordinator = new QuestCoordinator(storage);
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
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

  async function seedBronze(coins = 10000, xp = 100000, level = 25, focusMinutes = 5000) {
    await storage.setEconomy({ focusCoins: coins, totalXP: xp, level });
    const today = formatLocalDateKey(Date.now());
    await storage.setDailyStats({
      [today]: {
        date: today,
        totalFocusMinutes: focusMinutes,
        completedSessions: 20,
        abandonedSessions: 0,
        coinsEarned: 500,
        xpEarned: 1500,
      },
    });
    await storage.setQuests(createInitialQuestState(Date.now()));
    const initCiv = createInitialCivilizationState();
    // Seed Bronze Era directly with completed Study Cave Lv.5 & 5 Stone villagers so Longhouse & Bronze villagers can be tested
    const grid = GridMap.fromSnapshot(initCiv.grid);
    grid.placeBuilding('cave_seed', { x: 0, y: 0 }, { width: 3, height: 3 });
    await storage.setCivilizationState({
      ...initCiv,
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        {
          id: 'cave_seed',
          definitionId: 'stone_age_study_cave',
          position: { x: 0, y: 0 },
          level: 5,
          placedAt: 1000,
        },
      ],
      villagers: [
        { id: 'sv_1', role: 'elder', recruitedAt: 10 },
        { id: 'sv_2', role: 'elder', recruitedAt: 20 },
        { id: 'sv_3', role: 'woodworker', recruitedAt: 30 },
      ],
      founderRole: 'woodworker',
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
    seedBronze,
    runFocusMinutes,
  };
}

test('5C-2c-2 Background: Longhouse gate, Bronze recruitment independent cost curve, demolish guard & atomic storage rollback', async () => {
  const h = createBronzeHarness();
  await h.seedBronze(10000, 100000, 25, 5000);
  const profile = await h.profileManager.createProfile('Bronze Integration', []);

  // 0. Before Longhouse -> CIV_NO_BRONZE_LONGHOUSE
  const noLh = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(noLh.success, false);
  assert.equal(noLh.errorCode, 'CIV_NO_BRONZE_LONGHOUSE');

  // Place Longhouse (4x2 at (0,3), 2 crew, 7200s) -> under construction -> still CIV_NO_BRONZE_LONGHOUSE
  const placeLh = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'bronze_longhouse', position: { x: 0, y: 3 } },
  });
  assert.equal(placeLh.success, true);
  const lhId = (placeLh.data as PlaceBuildingResponseData).building.id;

  const wipLh = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(wipLh.success, false);
  assert.equal(wipLh.errorCode, 'CIV_NO_BRONZE_LONGHOUSE');

  // Finish Longhouse (120m)
  await h.runFocusMinutes(profile.id, 120);

  // Recruit 2 Bronze villagers -> cost [120, 154] independent of 3 Stone + 1 Founder
  const b1 = await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'smith' } });
  const b2 = await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'merchant' } });
  assert.equal(b1.success, true);
  assert.equal(b2.success, true);
  assert.equal((b1.data as RecruitVillagerResponseData).cost, 120);
  assert.equal((b2.data as RecruitVillagerResponseData).cost, 154);

  // 3rd blocked at Lv.1 capacity (2/2)
  const capRes = await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'mason' } });
  assert.equal(capRes.success, false);
  assert.equal(capRes.errorCode, 'CIV_BRONZE_VILLAGER_CAPACITY_REACHED');

  // Demolish occupied Longhouse blocked with CIV_LONGHOUSE_HAS_VILLAGERS
  const demolishBlocked = await h.handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: lhId },
  });
  assert.equal(demolishBlocked.success, false);
  assert.equal(demolishBlocked.errorCode, 'CIV_LONGHOUSE_HAS_VILLAGERS');
  assert.equal(demolishBlocked.errorParams?.count, 2);

  // Upgrade Longhouse Lv.1 -> Lv.2 (5m) and test storage write failure rollback on 3rd Bronze recruit
  const upLh = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: { buildingId: lhId, expectedLevel: 1 },
  });
  assert.equal(upLh.success, true);
  await h.runFocusMinutes(profile.id, 5);

  const econBeforeFail = await h.storage.getEconomy();
  const origSetMultiple = h.adapter.setMultiple.bind(h.adapter);
  let crashOnce = true;
  h.adapter.setMultiple = async (items: Record<string, unknown>) => {
    if (crashOnce && items[STORAGE_KEYS.CIVILIZATION] && items[STORAGE_KEYS.ECONOMY]) {
      crashOnce = false;
      await h.adapter.set(STORAGE_KEYS.ECONOMY, items[STORAGE_KEYS.ECONOMY]);
      throw new Error('SIMULATED_BRONZE_RECRUIT_CRASH');
    }
    return origSetMultiple(items);
  };

  const failRecruit = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'mason' },
  });
  assert.equal(failRecruit.success, false);
  assert.equal((await h.storage.getEconomy()).focusCoins, econBeforeFail.focusCoins);
  assert.equal((await h.storage.getCivilizationState()).bronzeVillagers?.length, 2);
});

test('5C-2c-2 Background: Smith place discount, Mason time discount, Guild+Merchant CoinBonus (Coins only), zero Elder/Woodworker cross-leak, refund parity', async () => {
  const h = createBronzeHarness();
  await h.seedBronze(10000, 100000, 25, 5000);
  const profile = await h.profileManager.createProfile('Bronze Buffs Integration', []);

  // Place & complete Longhouse Lv.2 (4 slots)
  const placeLh = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'bronze_longhouse', position: { x: 0, y: 3 } },
  });
  const lhId = (placeLh.data as PlaceBuildingResponseData).building.id;
  await h.runFocusMinutes(profile.id, 120);
  await h.handler.handleMessage({ action: 'UPGRADE_BUILDING', payload: { buildingId: lhId, expectedLevel: 1 } });
  await h.runFocusMinutes(profile.id, 5);

  // Recruit 2 smiths (-10% place), 1 merchant (+5%), 1 mason (-5% duration) -> Bronze Guild (+10%) active!
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'smith' } });
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'smith' } });
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'merchant' } });
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'mason' } });

  // Place Bronze Market Stall: baseCost=80, -10% Smith -> 72 Coins; baseDuration=3600s, -5% Mason -> 3420s
  const coinsBeforePlace = (await h.storage.getEconomy()).focusCoins;
  const placeStall = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'bronze_market_stall', position: { x: 4, y: 0 } },
  });
  assert.equal(placeStall.success, true);
  const stallData = placeStall.data as PlaceBuildingResponseData;
  assert.equal(stallData.job?.paidCoins, 72);
  assert.equal(stallData.job?.totalSeconds, 3420);
  assert.equal((await h.storage.getEconomy()).focusCoins, coinsBeforePlace - 72);

  // Cancel immediately (100% of paidCoins = 72 Coins refunded)
  const cancelPlace = await h.handler.handleMessage({
    action: 'CANCEL_CONSTRUCTION_JOB',
    payload: { jobId: stallData.job!.id },
  });
  assert.equal(cancelPlace.success, true);
  assert.equal((cancelPlace.data as CancelConstructionJobResponseData).refundedCoins, 72);
  assert.equal((await h.storage.getEconomy()).focusCoins, coinsBeforePlace);

  // Campfire remains 0s instant even with Mason; discount on Campfire baseCost (5 -> round(4.5)=5 ->Wait 5*0.9=4.5 -> 5 Coins)
  const placeFire = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'stone_age_campfire', position: { x: 4, y: 0 } },
  });
  assert.equal(placeFire.success, true);
  assert.equal((placeFire.data as PlaceBuildingResponseData).job, undefined);

  // Expand land stays 3600s (Mason does NOT shorten expand; Smith does NOT discount expand — only 2 Woodworkers = -10% cost applies!)
  const expandRes = await h.handler.handleMessage({
    action: 'EXPAND_LAND',
    payload: { origin: { x: 8, y: 0 } },
  });
  assert.equal(expandRes.success, true);
  const expandData = expandRes.data as ExpandLandResponseData;
  assert.ok(expandData.job);
  assert.equal(expandData.job.totalSeconds, 3600);
  assert.equal(expandData.cost, 27); // 30 * (1 - 0.10) = 27
  await h.handler.handleMessage({
    action: 'CANCEL_CONSTRUCTION_JOB',
    payload: { jobId: expandData.job.id },
  });

  // Upgrade Longhouse Lv.2 -> Lv.3: Elder discount only (base 288, 2 elders = -12% -> round(253.44)=253 Coins), Mason shortens duration 600s -> 570s
  const upLh2 = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: { buildingId: lhId, expectedLevel: 2 },
  });
  assert.equal(upLh2.success, true);
  const upLh2Data = upLh2.data as UpgradeBuildingResponseData;
  assert.equal(upLh2Data.cost, 253);
  assert.ok(upLh2Data.job);
  assert.equal(upLh2Data.job.totalSeconds, 570);

  // Complete 10m Countdown Focus session:
  // CoinBonus = 5% (1 merchant) + 10% (bronzeGuild) = +15%.
  // Base 10m = 15 Coins -> 15 * 1.15 = 17.25 Coins, XP = +50 (never boosted by Merchant/Guild!)
  const econBeforeFocus = await h.storage.getEconomy();
  await h.runFocusMinutes(profile.id, 10);
  const econAfterFocus = await h.storage.getEconomy();
  assert.ok(Math.abs(aggregateCoinBonus(h.civCoordinator.getActiveCoinBonuses()) - 0.15) < 1e-9);
  assert.ok(Math.abs(econAfterFocus.focusCoins - (econBeforeFocus.focusCoins + 17.25)) < 1e-9);
  assert.equal(econAfterFocus.totalXP, econBeforeFocus.totalXP + 50);
});

test('5C-2c-2 ExtensionClient Simulator Parity: Longhouse recruit, Smith/Mason job cost & duration, and demolish guard', async () => {
  const init = createInitialCivilizationState();
  const grid = GridMap.fromSnapshot(init.grid);
  grid.placeBuilding('sim_cave', { x: 0, y: 0 }, { width: 3, height: 3 });
  grid.placeBuilding('sim_lh', { x: 4, y: 0 }, { width: 4, height: 2 });

  seedMockCivilizationForTest(
    {
      ...init,
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'sim_cave', definitionId: 'stone_age_study_cave', position: { x: 0, y: 0 }, level: 5, placedAt: 100 },
        { id: 'sim_lh', definitionId: 'bronze_longhouse', position: { x: 4, y: 0 }, level: 2, placedAt: 100 },
      ],
      villagers: [
        { id: 'v1', role: 'elder', recruitedAt: 1 },
        { id: 'v2', role: 'crafter', recruitedAt: 2 },
      ],
    },
    { focusCoins: 5000, totalXP: 50000, level: 20 },
    3000
  );

  // Recruit smith (120) + mason (154) via client simulator
  const recSmith = await recruitVillagerClient({ role: 'smith' });
  assert.equal(recSmith.success, true);
  assert.equal(recSmith.data?.cost, 120);

  const recMason = await recruitVillagerClient({ role: 'mason' });
  assert.equal(recMason.success, true);
  assert.equal(recMason.data?.cost, 154);

  // Demolish occupied Longhouse blocked in simulator too
  const simDemolish = await removeBuildingClient({ buildingInstanceId: 'sim_lh' });
  assert.equal(simDemolish.success, false);
  assert.equal(simDemolish.errorCode, 'CIV_LONGHOUSE_HAS_VILLAGERS');

  // Place Apiary (baseCost 70, -5% Smith -> round(66.5)=67 Coins; baseDuration 3600s, -5% Mason -> 3420s)
  const placeApiary = await placeBuildingClient({
    buildingDefinitionId: 'bronze_apiary',
    position: { x: 0, y: 4 },
  });
  assert.equal(placeApiary.success, true);
  assert.equal(placeApiary.data?.job?.paidCoins, 67);
  assert.equal(placeApiary.data?.job?.totalSeconds, 3420);

  await cancelConstructionJobClient({ jobId: placeApiary.data!.job!.id });

  // Upgrade Longhouse Lv.2 -> Lv.3: base 288, 1 Elder = -6% -> round(270.72)=271 Coins; 1 Mason = -5% of 600s -> 570s
  const simUp = await upgradeBuildingClient({ buildingId: 'sim_lh', expectedLevel: 2 });
  assert.equal(simUp.success, true);
  assert.equal(simUp.data?.cost, 271);
  assert.equal(simUp.data?.job?.totalSeconds, 570);
});
