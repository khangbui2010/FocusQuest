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

  async function seedBronze(
    coins = 10000,
    xp = 100000,
    level = 25,
    focusMinutes = 5000,
    dwellingLevel = 5,
    includeStoneVillagers = true
  ) {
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
    const grid = GridMap.fromSnapshot(initCiv.grid);
    grid.placeBuilding('dw_seed', { x: 0, y: 0 }, { width: 3, height: 3 });
    await storage.setCivilizationState({
      ...initCiv,
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        {
          id: 'dw_seed',
          definitionId: 'line_dwelling',
          position: { x: 0, y: 0 },
          level: dwellingLevel,
          placedAt: 1000,
        },
      ],
      villagers: includeStoneVillagers
        ? [
            { id: 'sv_1', era: 'STONE_AGE', role: 'elder', recruitedAt: 10 },
            { id: 'sv_2', era: 'STONE_AGE', role: 'elder', recruitedAt: 20 },
            { id: 'sv_3', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 30 },
          ]
        : [],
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

test('5C-2c-2 Background: Dwelling Lv.6+ gate, Bronze recruitment independent cost curve, demolish guard & atomic storage rollback', async () => {
  const h = createBronzeHarness();
  await h.seedBronze(10000, 100000, 25, 5000, 5, true);
  const profile = await h.profileManager.createProfile('Bronze Integration', []);

  // 0. Before Dwelling Lv.6: BASE_VILLAGER_CAPACITY = 1 allows 1st Bronze villager (60C), blocks 2nd with capacity 1
  const b1 = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(b1.success, true);
  assert.equal((b1.data as RecruitVillagerResponseData).cost, 60);

  const capBeforeLv6 = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'merchant' },
  });
  assert.equal(capBeforeLv6.success, false);
  assert.equal(capBeforeLv6.errorCode, 'CIV_VILLAGER_CAPACITY_REACHED');
  assert.equal(capBeforeLv6.errorParams?.capacity, 1);

  // Queue Dwelling Lv.5 -> Lv.6 (1800s = 30m) -> while under construction Lv.5 still has capacity 1
  const upTo6 = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: { buildingId: 'dw_seed', expectedLevel: 5 },
  });
  assert.equal(upTo6.success, true);

  const wipLh = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'merchant' },
  });
  assert.equal(wipLh.success, false);
  assert.equal(wipLh.errorCode, 'CIV_VILLAGER_CAPACITY_REACHED');

  // Finish Dwelling Lv.5 -> Lv.6 (30m)
  await h.runFocusMinutes(profile.id, 30);

  // Recruit 2nd Bronze villager -> cost 74 independent of 3 Stone + 1 Founder
  const b2 = await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'merchant' } });
  assert.equal(b2.success, true);
  assert.equal((b2.data as RecruitVillagerResponseData).cost, 74);

  // 3rd blocked at Lv.6 Bronze capacity (2/2)
  const capRes = await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'mason' } });
  assert.equal(capRes.success, false);
  assert.equal(capRes.errorCode, 'CIV_VILLAGER_CAPACITY_REACHED');

  // Clear Stone villagers so demolish guard tests Bronze occupied Dwelling -> CIV_DWELLING_HAS_VILLAGERS + EN/VI localization
  const curCiv = await h.storage.getCivilizationState();
  await h.storage.setCivilizationState({
    ...curCiv,
    villagers: (curCiv.villagers ?? []).filter((v) => v.era !== 'STONE_AGE'),
  });

  const demolishBlocked = await h.handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: 'dw_seed' },
  });
  assert.equal(demolishBlocked.success, false);
  assert.equal(demolishBlocked.errorCode, 'CIV_DWELLING_HAS_VILLAGERS');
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
  assert.ok(enLonghouseErr.includes('2') && enLonghouseErr.toLowerCase().includes('dwelling'));
  assert.ok(viLonghouseErr.includes('2') && viLonghouseErr.includes('Nhà ở'));

  // Re-add 1 Stone villager so crew >= 2 for Lv.6 -> Lv.7 (45m Focus), upgrade Dwelling, test storage crash rollback on 3rd Bronze recruit
  const preUpCiv = await h.storage.getCivilizationState();
  await h.storage.setCivilizationState({
    ...preUpCiv,
    villagers: [...(preUpCiv.villagers ?? []), { id: 'sv_1', era: 'STONE_AGE', role: 'elder', recruitedAt: 10 }],
  });
  const upLh = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: { buildingId: 'dw_seed', expectedLevel: 6 },
  });
  assert.equal(upLh.success, true);
  await h.runFocusMinutes(profile.id, 45);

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
  assert.equal(
    ((await h.storage.getCivilizationState()).villagers ?? []).filter((v) => v.era === 'BRONZE_AGE').length,
    2
  );
});

test('5C-2c-2 Background: Smith place discount, Mason time discount, Guild+Merchant CoinBonus (Coins only), zero Elder/Woodworker cross-leak, refund parity', async () => {
  const h = createBronzeHarness();
  await h.seedBronze(10000, 100000, 25, 5000, 7, true);
  const profile = await h.profileManager.createProfile('Bronze Buffs Integration', []);

  // Recruit 2 smiths (-10% place), 1 merchant (+5%), 1 mason (-5% duration) -> Bronze Guild (+10%) active!
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'smith' } });
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'smith' } });
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'merchant' } });
  await h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'mason' } });

  // Place Bronze Scribe Hall (line_survey): baseCost=25, -10% Smith -> round(22.5)=23 Coins; baseDuration=5400s, -5% Mason -> 5130s
  const coinsBeforePlace = (await h.storage.getEconomy()).focusCoins;
  const placeSurvey = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'line_survey', position: { x: 4, y: 0 } },
  });
  assert.equal(placeSurvey.success, true);
  const surveyData = placeSurvey.data as PlaceBuildingResponseData;
  assert.equal(surveyData.job?.paidCoins, 23);
  assert.equal(surveyData.job?.totalSeconds, 5130);
  assert.equal((await h.storage.getEconomy()).focusCoins, coinsBeforePlace - 23);

  // Cancel immediately (100% of paidCoins = 23 Coins refunded)
  const cancelPlace = await h.handler.handleMessage({
    action: 'CANCEL_CONSTRUCTION_JOB',
    payload: { jobId: surveyData.job!.id },
  });
  assert.equal(cancelPlace.success, true);
  assert.equal((cancelPlace.data as CancelConstructionJobResponseData).refundedCoins, 23);
  assert.equal((await h.storage.getEconomy()).focusCoins, coinsBeforePlace);

  // Hearth placed in BRONZE_AGE starts Era-matched at Lv.6 (gross 59C, -10% Smith -> 53C; base 3600s, -5% Mason -> 3420s)
  const placeHearth = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'line_hearth', position: { x: 4, y: 0 } },
  });
  assert.equal(placeHearth.success, true);
  const hearthData = placeHearth.data as PlaceBuildingResponseData;
  assert.equal(hearthData.building.level, 6);
  assert.equal(hearthData.job?.paidCoins, 53);
  assert.equal(hearthData.job?.totalSeconds, 3420);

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

  // Upgrade Dwelling Lv.7 -> Lv.8: Elder discount only (base round(12*1.32^7)=84, 2 elders = -12% -> round(73.92)=74 Coins), Mason shortens duration 3600s -> 3420s
  const upDw = await h.handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: { buildingId: 'dw_seed', expectedLevel: 7 },
  });
  assert.equal(upDw.success, true);
  const upDwData = upDw.data as UpgradeBuildingResponseData;
  assert.equal(upDwData.cost, 74);
  assert.ok(upDwData.job);
  assert.equal(upDwData.job.totalSeconds, 3420);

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

test('5C-2c-2 ExtensionClient Simulator Parity: Dwelling Lv.7 recruit, Smith/Mason job cost & duration, and demolish guard', async () => {
  const init = createInitialCivilizationState();
  const grid = GridMap.fromSnapshot(init.grid);
  grid.placeBuilding('sim_dw', { x: 0, y: 0 }, { width: 3, height: 3 });

  seedMockCivilizationForTest(
    {
      ...init,
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [
        { id: 'sim_dw', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 7, placedAt: 100 },
      ],
      villagers: [
        { id: 'v1', era: 'STONE_AGE', role: 'elder', recruitedAt: 1 },
        { id: 'v2', era: 'STONE_AGE', role: 'crafter', recruitedAt: 2 },
      ],
    },
    { focusCoins: 5000, totalXP: 50000, level: 20 },
    3000
  );

  // Recruit smith (60) + mason (74) via client simulator
  const recSmith = await recruitVillagerClient({ role: 'smith' });
  assert.equal(recSmith.success, true);
  assert.equal(recSmith.data?.cost, 60);

  const recMason = await recruitVillagerClient({ role: 'mason' });
  assert.equal(recMason.success, true);
  assert.equal(recMason.data?.cost, 74);

  // Demolish occupied Dwelling in BRONZE_AGE ignores Stone elders and blocks on Bronze villagers
  const simDemolish = await removeBuildingClient({ buildingInstanceId: 'sim_dw' });
  assert.equal(simDemolish.success, false);
  assert.equal(simDemolish.errorCode, 'CIV_DWELLING_HAS_VILLAGERS');

  // Place Workshop (line_workshop: baseCost 55, -5% Smith -> round(52.25)=52 Coins; baseDuration 9000s, -5% Mason -> 8550s)
  const placeWs = await placeBuildingClient({
    buildingDefinitionId: 'line_workshop',
    position: { x: 4, y: 0 },
  });
  assert.equal(placeWs.success, true);
  assert.equal(placeWs.data?.job?.paidCoins, 52);
  assert.equal(placeWs.data?.job?.totalSeconds, 8550);

  await cancelConstructionJobClient({ jobId: placeWs.data!.job!.id });

  // Upgrade Dwelling Lv.7 -> Lv.8: base 84, 1 Elder = -6% -> round(78.96)=79 Coins; 1 Mason = -5% of 3600s -> 3420s
  const simUp = await upgradeBuildingClient({ buildingId: 'sim_dw', expectedLevel: 7 });
  assert.equal(simUp.success, true);
  assert.equal(simUp.data?.cost, 79);
  assert.equal(simUp.data?.job?.totalSeconds, 3420);

  // Per-role cap = 4 enforced in coordinator and simulator, while Stone-Era lock rejects Bronze recruitment
  const hCap = createBronzeHarness();
  await hCap.seedBronze(20000, 100000, 25, 5000, 10, true);
  const initState = await hCap.storage.getCivilizationState();
  await hCap.storage.setCivilizationState({
    ...initState,
    era: 'STONE_AGE',
  });
  const stoneLockedMsg = await hCap.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(stoneLockedMsg.success, false);
  assert.equal(stoneLockedMsg.errorCode, 'CIV_VILLAGER_ERA_LOCKED');

  const curCapCiv = await hCap.storage.getCivilizationState();
  await hCap.storage.setCivilizationState({
    ...curCapCiv,
    era: 'BRONZE_AGE',
    villagers: [
      ...(curCapCiv.villagers ?? []).filter((v) => v.era !== 'BRONZE_AGE'),
      { id: 's1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 1 },
      { id: 's2', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 2 },
      { id: 's3', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 3 },
      { id: 's4', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 4 },
    ],
  });
  const fifthSmith = await hCap.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(fifthSmith.success, false);
  assert.equal(fifthSmith.errorCode, 'CIV_VILLAGER_ROLE_CAP_REACHED');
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
  simCapGrid.placeBuilding('sim_dw_cap', { x: 0, y: 0 }, { width: 3, height: 3 });
  seedMockCivilizationForTest(
    {
      ...createInitialCivilizationState(),
      era: 'STONE_AGE',
      grid: simCapGrid.toSnapshot(),
      buildings: [{ id: 'sim_dw_cap', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 10, placedAt: 1 }],
    },
    { focusCoins: 10000, totalXP: 50000, level: 20 },
    3000
  );
  const simEraLocked = await recruitVillagerClient({ role: 'mason' });
  assert.equal(simEraLocked.success, false);
  assert.equal(simEraLocked.errorCode, 'CIV_VILLAGER_ERA_LOCKED');

  seedMockCivilizationForTest(
    {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: simCapGrid.toSnapshot(),
      buildings: [{ id: 'sim_dw_cap', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 10, placedAt: 1 }],
      villagers: [
        { id: 'm1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 1 },
        { id: 'm2', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 2 },
        { id: 'm3', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 3 },
        { id: 'm4', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 4 },
      ],
    },
    { focusCoins: 10000, totalXP: 50000, level: 20 },
    3000
  );
  const simRoleCap = await recruitVillagerClient({ role: 'smith' });
  assert.equal(simRoleCap.success, false);
  assert.equal(simRoleCap.errorCode, 'CIV_VILLAGER_ROLE_CAP_REACHED');
  const simOtherRole = await recruitVillagerClient({ role: 'mason' });
  assert.equal(simOtherRole.success, true);
});

test('5C-2c-2b Audit Hardening: invalid role guard, Promise.all concurrency serialization, and zero stats/quests/awards mutation', async () => {
  const h = createBronzeHarness();
  await h.seedBronze(10000, 100000, 25, 5000, 6, true);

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

  // Recruit 1st Bronze villager (smith) -> reaches Lv.6 Dwelling Bronze 1/2 slots
  const firstRecruit = await h.handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.equal(firstRecruit.success, true);

  // Snapshot economy, stats, quests & awards BEFORE 2nd Bronze recruit (note 4+2=6 crew avoids crossing any award threshold)
  const ecoBefore = await h.storage.getEconomy();
  const statsBefore = structuredClone(await h.storage.getDailyStats());
  const questsBefore = structuredClone(await h.storage.getQuests());
  const awardsBefore = structuredClone(await h.storage.getAwards());

  // Concurrent race on the 2nd (final) Lv.6 Bronze slot: exactly 1 succeeds (paying 74), 1 fails cleanly with CIV_VILLAGER_CAPACITY_REACHED
  const [raceA, raceB] = await Promise.all([
    h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'merchant' } }),
    h.handler.handleMessage({ action: 'RECRUIT_VILLAGER', payload: { role: 'mason' } }),
  ]);
  const raceResults = [raceA, raceB];
  const successes = raceResults.filter((r) => r.success);
  const failures = raceResults.filter((r) => !r.success);
  assert.equal(successes.length, 1);
  assert.equal(failures.length, 1);
  assert.equal((successes[0].data as RecruitVillagerResponseData).cost, 74);
  assert.equal(failures[0].errorCode, 'CIV_VILLAGER_CAPACITY_REACHED');

  const ecoAfter = await h.storage.getEconomy();
  assert.equal(ecoAfter.focusCoins, ecoBefore.focusCoins - 74);
  assert.equal(ecoAfter.totalXP, ecoBefore.totalXP);
  assert.equal(ecoAfter.level, ecoBefore.level);
  assert.equal(
    ((await h.storage.getCivilizationState()).villagers ?? []).filter((v) => v.era === 'BRONZE_AGE').length,
    2
  );

  // Strict non-mutation of DailyStats, Quests, and unlocked Awards (only monotonic totalVillagersRecruited increments by 1)
  assert.deepStrictEqual(await h.storage.getDailyStats(), statsBefore);
  assert.deepStrictEqual(await h.storage.getQuests(), questsBefore);
  const awardsAfter = await h.storage.getAwards();
  assert.deepStrictEqual(awardsAfter.unlocked, awardsBefore.unlocked);
  assert.equal(awardsAfter.counters.totalVillagersRecruited, awardsBefore.counters.totalVillagersRecruited + 1);

  // Concurrent race on the 4th (final) per-role slot for smith when Dwelling is Lv.10 (Bronze capacity = 10)
  const preRoleRace = await h.storage.getCivilizationState();
  await h.storage.setCivilizationState({
    ...preRoleRace,
    buildings: preRoleRace.buildings.map((b) =>
      b.id === 'dw_seed' ? { ...b, level: 10 } : b
    ),
    villagers: [
      ...(preRoleRace.villagers ?? []).filter((v) => v.era !== 'BRONZE_AGE'),
      { id: 'rs_1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 1 },
      { id: 'rs_2', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 2 },
      { id: 'rs_3', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 3 },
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
  assert.equal(smithFailures[0].errorCode, 'CIV_VILLAGER_ROLE_CAP_REACHED');
  const smithCount = ((await h.storage.getCivilizationState()).villagers ?? []).filter(
    (v) => v.era === 'BRONZE_AGE' && v.role === 'smith'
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
    ((await h.storage.getCivilizationState()).villagers ?? []).filter((v) => v.era === 'BRONZE_AGE').length,
    (prePoorCiv.villagers ?? []).filter((v) => v.era === 'BRONZE_AGE').length
  );

  // Stone +150% vs Bronze +250% CoinBonus cap enforced cleanly at SessionCoordinator Focus settlement
  const capHarness = createBronzeHarness();
  await capHarness.seedBronze(50000, 100000, 30, 5000, 10, true);
  const capProfile = await capHarness.profileManager.createProfile('Cap Check', []);
  const capInit = await capHarness.storage.getCivilizationState();
  const capGrid = GridMap.fromSnapshot(capInit.grid);
  capGrid.expandChunk({ x: 8, y: 0 });
  capGrid.expandChunk({ x: 8, y: 4 });

  const capBuildings = [
    ...capInit.buildings,
    ...[
      { x: 4, y: 0 },
      { x: 6, y: 0 },
      { x: 4, y: 2 },
      { x: 6, y: 2 },
    ].map((pos, i) => ({
      id: `prov_c_${i}`,
      definitionId: 'line_provisions',
      position: pos,
      level: 10, // 4 x +74.5% = +298% raw (>250%)
      placedAt: 20 + i,
    })),
  ];
  for (const b of capBuildings) {
    if (b.id === 'dw_seed') continue;
    capGrid.placeBuilding(b.id, b.position, { width: 2, height: 2 });
  }
  const crafters8 = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `cr_cap_${i}`, era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 100 + i })),
    { id: 'el_cap', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 200 },
    { id: 'ww_cap', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 201 },
  ];
  const bronzeMax = [
    ...Array.from({ length: 4 }, (_, i) => ({ id: `me_cap_${i}`, era: 'BRONZE_AGE' as const, role: 'merchant' as const, recruitedAt: 300 + i })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `sm_cap_${i}`, era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 310 + i })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `ma_cap_${i}`, era: 'BRONZE_AGE' as const, role: 'mason' as const, recruitedAt: 320 + i })),
  ];

  await capHarness.storage.setAwards(createInitialAwardState());
  const stoneCapCiv = {
    ...capInit,
    era: 'STONE_AGE' as const,
    grid: capGrid.toSnapshot(),
    buildings: capBuildings,
    villagers: [...crafters8, ...bronzeMax],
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

