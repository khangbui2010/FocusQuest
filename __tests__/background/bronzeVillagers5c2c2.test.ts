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
import { localizeErrorMessage } from '../../src/i18n/errorTranslator.ts';
import {
  BRONZE_AGE_COIN_BONUS_CAP,
  STONE_AGE_COIN_BONUS_CAP,
} from '../../src/core/civilization/constants.ts';
import { createInitialAwardState } from '../../src/core/awards/awardsState.ts';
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

  // Demolish occupied Longhouse blocked with CIV_LONGHOUSE_HAS_VILLAGERS + EN/VI localization
  const demolishBlocked = await h.handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: lhId },
  });
  assert.equal(demolishBlocked.success, false);
  assert.equal(demolishBlocked.errorCode, 'CIV_LONGHOUSE_HAS_VILLAGERS');
  assert.equal(demolishBlocked.errorParams?.count, 2);
  const enLonghouseErr = localizeErrorMessage(
    'en',
    demolishBlocked.error,
    demolishBlocked.errorCode,
    demolishBlocked.errorParams
  );
  const viLonghouseErr = localizeErrorMessage(
    'vi',
    demolishBlocked.error,
    demolishBlocked.errorCode,
    demolishBlocked.errorParams
  );
  assert.ok(enLonghouseErr.includes('2') && enLonghouseErr.toLowerCase().includes('longhouse'));
  assert.ok(viLonghouseErr.includes('2') && viLonghouseErr.includes('Nhà Dài'));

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

  // Per-role cap = 4 enforced in coordinator and simulator, while Stone-Era lock rejects Bronze recruitment
  const hCap = createBronzeHarness();
  await hCap.seedBronze(20000, 100000, 25, 5000);
  const initState = await hCap.storage.getCivilizationState();
  const gCap = GridMap.fromSnapshot(initState.grid);
  gCap.placeBuilding('lh_cap', { x: 0, y: 3 }, { width: 4, height: 2 });
  await hCap.storage.setCivilizationState({
    ...initState,
    era: 'STONE_AGE',
    grid: gCap.toSnapshot(),
    buildings: [
      ...initState.buildings,
      { id: 'lh_cap', definitionId: 'bronze_longhouse', position: { x: 0, y: 3 }, level: 5, placedAt: 1000 },
    ],
  });
  const stoneLockedMsg = await hCap.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(stoneLockedMsg.success, false);
  assert.equal(stoneLockedMsg.errorCode, 'CIV_BRONZE_VILLAGER_ERA_LOCKED');

  await hCap.storage.setCivilizationState({
    ...(await hCap.storage.getCivilizationState()),
    era: 'BRONZE_AGE',
    bronzeVillagers: [
      { id: 's1', role: 'smith', recruitedAt: 1 },
      { id: 's2', role: 'smith', recruitedAt: 2 },
      { id: 's3', role: 'smith', recruitedAt: 3 },
      { id: 's4', role: 'smith', recruitedAt: 4 },
    ],
  });
  const fifthSmith = await hCap.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(fifthSmith.success, false);
  assert.equal(fifthSmith.errorCode, 'CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED');
  assert.equal(fifthSmith.errorParams?.role, 'smith');
  assert.equal(fifthSmith.errorParams?.count, 4);
  assert.equal(fifthSmith.errorParams?.cap, 4);

  const firstMerchant = await hCap.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'merchant' },
  });
  assert.equal(firstMerchant.success, true);

  // Simulator parity for era-lock and per-role cap
  const simCapGrid = GridMap.fromSnapshot(createInitialCivilizationState().grid);
  simCapGrid.placeBuilding('sim_lh_cap', { x: 0, y: 0 }, { width: 4, height: 2 });
  seedMockCivilizationForTest(
    {
      ...createInitialCivilizationState(),
      era: 'STONE_AGE',
      grid: simCapGrid.toSnapshot(),
      buildings: [{ id: 'sim_lh_cap', definitionId: 'bronze_longhouse', position: { x: 0, y: 0 }, level: 5, placedAt: 1 }],
    },
    { focusCoins: 10000, totalXP: 50000, level: 20 },
    3000
  );
  const simEraLocked = await recruitVillagerClient({ role: 'mason' });
  assert.equal(simEraLocked.success, false);
  assert.equal(simEraLocked.errorCode, 'CIV_BRONZE_VILLAGER_ERA_LOCKED');

  seedMockCivilizationForTest(
    {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: simCapGrid.toSnapshot(),
      buildings: [{ id: 'sim_lh_cap', definitionId: 'bronze_longhouse', position: { x: 0, y: 0 }, level: 5, placedAt: 1 }],
      bronzeVillagers: [
        { id: 'm1', role: 'smith', recruitedAt: 1 },
        { id: 'm2', role: 'smith', recruitedAt: 2 },
        { id: 'm3', role: 'smith', recruitedAt: 3 },
        { id: 'm4', role: 'smith', recruitedAt: 4 },
      ],
    },
    { focusCoins: 10000, totalXP: 50000, level: 20 },
    3000
  );
  const simRoleCap = await recruitVillagerClient({ role: 'smith' });
  assert.equal(simRoleCap.success, false);
  assert.equal(simRoleCap.errorCode, 'CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED');
  const simOtherRole = await recruitVillagerClient({ role: 'mason' });
  assert.equal(simOtherRole.success, true);
});

test('5C-2c-2b Audit Hardening: invalid role guard, Promise.all concurrency serialization, and zero stats/quests/awards mutation', async () => {
  const h = createBronzeHarness();
  await h.seedBronze(10000, 100000, 25, 5000);

  // Place & complete Longhouse Lv.1 (capacity = 2) and test invalid role payloads first
  const initState = await h.storage.getCivilizationState();
  const g = GridMap.fromSnapshot(initState.grid);
  g.placeBuilding('lh_audit', { x: 0, y: 3 }, { width: 4, height: 2 });
  await h.storage.setCivilizationState({
    ...initState,
    grid: g.toSnapshot(),
    buildings: [
      ...initState.buildings,
      { id: 'lh_audit', definitionId: 'bronze_longhouse', position: { x: 0, y: 3 }, level: 1, placedAt: 1000 },
    ],
  });

  for (const badPayload of [
    { role: 'blacksmith' },
    { role: '' },
    {},
    null,
  ]) {
    const badRes = await h.handler.handleMessage({
      action: 'RECRUIT_VILLAGER',
      payload: badPayload as unknown as { role: 'smith' },
    });
    assert.equal(badRes.success, false);
    assert.equal(badRes.errorCode, 'CIV_INVALID_VILLAGER_ROLE');
  }

  // Recruit 1st Bronze villager (smith) -> reaches Lv.1 Longhouse 1/2 slots
  const firstRecruit = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(firstRecruit.success, true);

  // Snapshot economy, stats, quests & awards BEFORE 2nd Bronze recruit (note 5+2=7 crew avoids crossing any tribe award threshold)
  const ecoBefore = await h.storage.getEconomy();
  const statsBefore = structuredClone(await h.storage.getDailyStats());
  const questsBefore = structuredClone(await h.storage.getQuests());
  const awardsBefore = structuredClone(await h.storage.getAwards());

  // Concurrent race on the 2nd (final) Longhouse slot: exactly 1 succeeds (paying 154), 1 fails cleanly with CIV_BRONZE_VILLAGER_CAPACITY_REACHED
  const [raceA, raceB] = await Promise.all([
    h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'merchant' } }),
    h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'mason' } }),
  ]);
  const raceResults = [raceA, raceB];
  const successes = raceResults.filter((r) => r.success);
  const failures = raceResults.filter((r) => !r.success);
  assert.equal(successes.length, 1);
  assert.equal(failures.length, 1);
  assert.equal((successes[0].data as RecruitVillagerResponseData).cost, 154);
  assert.equal(failures[0].errorCode, 'CIV_BRONZE_VILLAGER_CAPACITY_REACHED');

  const ecoAfter = await h.storage.getEconomy();
  assert.equal(ecoAfter.focusCoins, ecoBefore.focusCoins - 154);
  assert.equal(ecoAfter.totalXP, ecoBefore.totalXP);
  assert.equal(ecoAfter.level, ecoBefore.level);
  assert.equal((await h.storage.getCivilizationState()).bronzeVillagers?.length, 2);

  // Strict non-mutation of DailyStats, Quests, and Awards
  assert.deepStrictEqual(await h.storage.getDailyStats(), statsBefore);
  assert.deepStrictEqual(await h.storage.getQuests(), questsBefore);
  assert.deepStrictEqual(await h.storage.getAwards(), awardsBefore);

  // Concurrent race on the 4th (final) per-role slot for smith when Longhouse is Lv.5 (capacity = 10)
  const preRoleRace = await h.storage.getCivilizationState();
  await h.storage.setCivilizationState({
    ...preRoleRace,
    buildings: preRoleRace.buildings.map((b) =>
      b.id === 'lh_audit' ? { ...b, level: 5 } : b
    ),
    bronzeVillagers: [
      { id: 'rs_1', role: 'smith', recruitedAt: 1 },
      { id: 'rs_2', role: 'smith', recruitedAt: 2 },
      { id: 'rs_3', role: 'smith', recruitedAt: 3 },
    ],
  });

  const [smithRace1, smithRace2] = await Promise.all([
    h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'smith' } }),
    h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'smith' } }),
  ]);
  const smithSuccesses = [smithRace1, smithRace2].filter((r) => r.success);
  const smithFailures = [smithRace1, smithRace2].filter((r) => !r.success);
  assert.equal(smithSuccesses.length, 1);
  assert.equal(smithFailures.length, 1);
  assert.equal(smithFailures[0].errorCode, 'CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED');
  const smithCount = (await h.storage.getCivilizationState()).bronzeVillagers?.filter(
    (v) => v.role === 'smith'
  ).length;
  assert.equal(smithCount, 4);

  // Insufficient coins via MessageHandler -> CIV_VILLAGER_INSUFFICIENT_COINS + zero mutation
  await h.storage.updateEconomy((e) => ({ ...e, focusCoins: 100 }));
  const prePoorEco = await h.storage.getEconomy();
  const prePoorCiv = await h.storage.getCivilizationState();
  const poorRecruit = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'merchant' },
  });
  assert.equal(poorRecruit.success, false);
  assert.equal(poorRecruit.errorCode, 'CIV_VILLAGER_INSUFFICIENT_COINS');
  assert.deepStrictEqual(await h.storage.getEconomy(), prePoorEco);
  assert.equal(
    (await h.storage.getCivilizationState()).bronzeVillagers?.length,
    prePoorCiv.bronzeVillagers?.length
  );

  // Stone +150% vs Bronze +250% CoinBonus cap enforced cleanly at SessionCoordinator Focus settlement
  const capHarness = createBronzeHarness();
  await capHarness.seedBronze(50000, 100000, 30, 5000);
  const capProfile = await capHarness.profileManager.createProfile('Cap Check', []);
  const capInit = await capHarness.storage.getCivilizationState();
  const capGrid = GridMap.fromSnapshot(capInit.grid);
  for (const ox of [8, 12]) {
    capGrid.expandChunk({ x: ox, y: 0 });
    capGrid.expandChunk({ x: ox, y: 4 });
  }
  capGrid.expandChunk({ x: 0, y: 8 });
  capGrid.expandChunk({ x: 4, y: 8 });
  capGrid.expandChunk({ x: 8, y: 8 });

  const capBuildings = [
    ...capInit.buildings,
    { id: 'lh_cap_fx', definitionId: 'bronze_longhouse', position: { x: 0, y: 4 }, level: 5, placedAt: 10 },
    ...[0, 2, 4, 6].map((x, i) => ({
      id: `fp_c_${i}`,
      definitionId: 'stone_age_foraging_post',
      position: { x, y: 8 },
      level: 5,
      placedAt: 20 + i,
    })),
    ...[8, 10, 12, 14].map((x, i) => ({
      id: `gr_c_${i}`,
      definitionId: 'stone_age_food_cache',
      position: { x, y: 0 },
      level: 5,
      placedAt: 30 + i,
    })),
    { id: 'cw_c_1', definitionId: 'bronze_craft_workshop', position: { x: 8, y: 4 }, level: 10, placedAt: 40 },
    { id: 'cw_c_2', definitionId: 'bronze_craft_workshop', position: { x: 11, y: 4 }, level: 10, placedAt: 41 },
    { id: 'bf_c_1', definitionId: 'bronze_forge', position: { x: 8, y: 6 }, level: 10, placedAt: 42 },
    { id: 'bf_c_2', definitionId: 'bronze_forge', position: { x: 11, y: 6 }, level: 10, placedAt: 43 },
    { id: 'ms_c_1', definitionId: 'bronze_market_stall', position: { x: 4, y: 4 }, level: 10, placedAt: 44 },
    { id: 'ms_c_2', definitionId: 'bronze_market_stall', position: { x: 6, y: 4 }, level: 10, placedAt: 45 },
    { id: 'if_c_1', definitionId: 'bronze_irrigated_field', position: { x: 0, y: 10 }, level: 10, placedAt: 46 },
    { id: 'if_c_2', definitionId: 'bronze_irrigated_field', position: { x: 3, y: 10 }, level: 10, placedAt: 47 },
    { id: 'gs_c_1', definitionId: 'bronze_grain_silo', position: { x: 6, y: 10 }, level: 10, placedAt: 48 },
    { id: 'gs_c_2', definitionId: 'bronze_grain_silo', position: { x: 8, y: 10 }, level: 10, placedAt: 49 },
  ];
  for (const b of capBuildings) {
    if (b.id === 'cave_seed') continue;
    const width =
      b.definitionId === 'bronze_longhouse'
        ? 4
        : b.definitionId === 'bronze_irrigated_field'
        ? 3
        : b.definitionId.includes('workshop') || b.definitionId.includes('forge')
        ? 3
        : 2;
    const height =
      b.definitionId === 'bronze_irrigated_field' || b.definitionId === 'bronze_grain_silo'
        ? 3
        : 2;
    capGrid.placeBuilding(b.id, b.position, { width, height });
  }
  const crafters8 = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `cr_cap_${i}`, role: 'crafter' as const, recruitedAt: 100 + i })),
    { id: 'el_cap', role: 'elder' as const, recruitedAt: 200 },
    { id: 'ww_cap', role: 'woodworker' as const, recruitedAt: 201 },
  ];
  const bronzeMax = [
    ...Array.from({ length: 4 }, (_, i) => ({ id: `me_cap_${i}`, role: 'merchant' as const, recruitedAt: 300 + i })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `sm_cap_${i}`, role: 'smith' as const, recruitedAt: 310 + i })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `ma_cap_${i}`, role: 'mason' as const, recruitedAt: 320 + i })),
  ];

  // Uncapped raw CoinBonus exceeds +250% (+100% Stone +70% Bronze +40% Crafter +10% Tribe +20% Merchant +10% Guild = +250%, add 2nd stone? Wait: raw = +250%; let's test STONE_AGE caps at +150% vs BRONZE_AGE +250%!)
  await capHarness.storage.setAwards(createInitialAwardState());
  const stoneCapCiv = {
    ...capInit,
    era: 'STONE_AGE' as const,
    grid: capGrid.toSnapshot(),
    buildings: capBuildings,
    villagers: crafters8,
    bronzeVillagers: bronzeMax,
  };
  await capHarness.storage.setCivilizationState(stoneCapCiv);
  capHarness.civCoordinator.refreshCachedBonuses(stoneCapCiv);
  const stoneEcoBefore = await capHarness.storage.getEconomy();
  await capHarness.runFocusMinutes(capProfile.id, 10);
  const stoneEcoAfter = await capHarness.storage.getEconomy();
  // Base 10m Countdown = 15 Coins; +150% cap => 15 * 2.5 = 37.5 Coins; XP untouched = +50
  assert.ok(Math.abs((stoneEcoAfter.focusCoins - stoneEcoBefore.focusCoins) - 15 * (1 + STONE_AGE_COIN_BONUS_CAP)) < 1e-9);
  assert.equal(stoneEcoAfter.totalXP, stoneEcoBefore.totalXP + 50);

  const bronzeCapCiv = {
    ...stoneCapCiv,
    era: 'BRONZE_AGE' as const,
  };
  await capHarness.storage.setCivilizationState(bronzeCapCiv);
  capHarness.civCoordinator.refreshCachedBonuses(bronzeCapCiv);
  await capHarness.sessionCoordinator.resetSession();
  const bronzeEcoBefore = await capHarness.storage.getEconomy();
  await capHarness.runFocusMinutes(capProfile.id, 10);
  const bronzeEcoAfter = await capHarness.storage.getEconomy();
  // +250% Bronze cap => 15 * 3.5 = 52.5 Coins; XP untouched = +50
  assert.ok(Math.abs((bronzeEcoAfter.focusCoins - bronzeEcoBefore.focusCoins) - 15 * (1 + BRONZE_AGE_COIN_BONUS_CAP)) < 1e-9);
  assert.equal(bronzeEcoAfter.totalXP, bronzeEcoBefore.totalXP + 50);
});

