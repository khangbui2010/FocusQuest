import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { MigrationRunner } from '../../src/storage/migrations/migrationRunner.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { QuestCoordinator } from '../../src/background/questCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';
import {
  BRONZE_AGE_COIN_BONUS_CAP,
  ERA_ADVANCE_ENABLED,
} from '../../src/core/civilization/constants.ts';
import { getCappedCivilizationCoinBonusRate } from '../../src/core/civilization/civilizationBonusHelper.ts';
import { getEffectiveMaxLevel } from '../../src/core/civilization/eraRules.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { createInitialCivilizationState, validateCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  applyDevCompleteAllJobs,
  applyDevMeetEraRequirements,
  applyDevPlaceFreeBuilding,
  applyDevRecruitFree,
  applyDevUnlockLand,
  getMinimumXpForLevel,
} from '../../src/dev/devStateHelpers.ts';
import { calculatePlayerLevel } from '../../src/core/economy/levelSystem.ts';
import {
  AdvanceEraResponseData,
  EraAdvanceStatusResponseData,
  PlaceBuildingResponseData,
  RecruitVillagerResponseData,
} from '../../src/types/messages.ts';
import { IStorageAdapter } from '../../src/storage/storageInterface.ts';
import { DailyStatRecord } from '../../src/types/storageSchema.ts';
import { PlayerEconomy } from '../../src/types/economy.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { createInitialAwardState } from '../../src/core/awards/awardsState.ts';
import { findFirstFreeFootprintSlot } from '../../src/dev/devStateHelpers.ts';

class SpyMemoryStorageAdapter extends MemoryStorageAdapter implements IStorageAdapter {
  public setMultipleCalls: Array<Record<string, unknown>> = [];
  public failNextSetMultiple = false;

  override async setMultiple(items: Record<string, unknown>): Promise<void> {
    this.setMultipleCalls.push(JSON.parse(JSON.stringify(items)) as Record<string, unknown>);
    if (this.failNextSetMultiple) {
      this.failNextSetMultiple = false;
      throw new Error('Simulated storage write failure');
    }
    await super.setMultiple(items);
  }
}

async function createE2eHarness(options?: { allowEraAdvance?: boolean }) {
  const adapter = new SpyMemoryStorageAdapter();
  await new MigrationRunner(adapter).runMigrations();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const blocking = new BlockingCoordinator(new MockDNRAdapter(), new MockTabsAdapter([]));
  const civCoordinator = new CivilizationCoordinator(storage, options);
  await civCoordinator.ensureInitialized();
  const questCoordinator = new QuestCoordinator(storage);

  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blocking,
    () => civCoordinator.getActiveCoinBonuses(),
    undefined,
    undefined,
    (civState) => civCoordinator.refreshCachedBonuses(civState)
  );
  await sessionCoordinator.ensureInitialized();

  const messageHandler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    civCoordinator,
    undefined,
    questCoordinator
  );

  return {
    adapter,
    storage,
    profileManager,
    sessionCoordinator,
    civCoordinator,
    questCoordinator,
    messageHandler,
  };
}

function buildReadyStoneSeed(nowMs: number, focusCoins: number) {
  const baseCiv = {
    ...createInitialCivilizationState(),
    founderRole: 'crafter' as const,
  };
  const baseEco: PlayerEconomy = {
    focusCoins: 0,
    totalXP: getMinimumXpForLevel(10),
    level: 10,
  };
  const baseStats: Record<string, DailyStatRecord> = {};
  const seeded = applyDevMeetEraRequirements({
    civ: baseCiv,
    economy: baseEco,
    dailyStats: baseStats,
    nowMs,
  });
  return {
    civ: seeded.civ,
    economy: {
      ...seeded.economy,
      focusCoins,
    },
    dailyStats: seeded.dailyStats,
  };
}

test('5C-2c-3 E2E Guard: default kill-switch blocks ADVANCE_ERA & Stone Age blocks Bronze villager recruitment', async () => {
  assert.strictEqual(ERA_ADVANCE_ENABLED, false);
  const { adapter, messageHandler } = await createE2eHarness();
  const now = 1_765_000_000_000;
  const seeded = buildReadyStoneSeed(now, 2500);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: seeded.civ,
    [STORAGE_KEYS.ECONOMY]: seeded.economy,
    [STORAGE_KEYS.DAILY_STATS]: seeded.dailyStats,
  });

  const statusRes = await messageHandler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  assert.strictEqual(statusRes.success, true);
  assert.strictEqual((statusRes.data as EraAdvanceStatusResponseData).enabled, false);

  const blockedAdv = await messageHandler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' },
  });
  assert.strictEqual(blockedAdv.success, false);
  assert.strictEqual(blockedAdv.errorCode, 'ERA_ADVANCE_DISABLED');

  // Cannot recruit Bronze villager while still in STONE_AGE
  const blockedBronzeRecruit = await messageHandler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'smith' },
  });
  assert.strictEqual(blockedBronzeRecruit.success, false);
  assert.strictEqual(blockedBronzeRecruit.errorCode, 'CIV_BRONZE_VILLAGER_ERA_LOCKED');
});

test('5C-2c-3 E2E Lifecycle: Stone -> Bronze advance, Longhouse + 3 Bronze villagers, Town Hall unlock, Focus reward CoinBonus cap & XP independence, rollback & data isolation', async () => {
  const { adapter, storage, profileManager, sessionCoordinator, civCoordinator, messageHandler } =
    await createE2eHarness({ allowEraAdvance: true });
  const now = 1_765_100_000_000;

  // Prepare complete Stone-to-Bronze ready settlement (with Elder Hut Lv.1 & Cave Lv.5) + Lv.18 + 1850m + 5000.375 Coins
  const seeded = buildReadyStoneSeed(now, 5000.375);
  let civ = seeded.civ;
  // Ensure extra space for Bronze buildings and verify Option A (Elder Hut stays Lv.1 across ADVANCE_ERA)
  civ = applyDevUnlockLand(civ, 2, now + 5);
  while ((civ.villagers ?? []).length < 10) {
    civ = applyDevRecruitFree(civ, 'crafter', now + 10 + (civ.villagers ?? []).length);
  }
  const elderHutBefore = civ.buildings.find((b) => b.definitionId === 'stone_age_elder_hut')?.level;
  assert.strictEqual(elderHutBefore, 1);

  const level18Xp = getMinimumXpForLevel(18);
  const initialDailyStats: Record<string, DailyStatRecord> = {
    '2025-11-29': {
      date: '2025-11-29',
      totalFocusMinutes: 1850,
      completedSessions: 37,
      abandonedSessions: 0,
      coinsEarned: 1500,
      xpEarned: level18Xp,
    },
  };
  const initialQuests = createInitialQuestState(now);
  const initialAwards = createInitialAwardState();
  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: civ,
    [STORAGE_KEYS.ECONOMY]: {
      focusCoins: 5000.375,
      totalXP: level18Xp,
      level: calculatePlayerLevel(level18Xp),
    },
    [STORAGE_KEYS.DAILY_STATS]: initialDailyStats,
    [STORAGE_KEYS.QUESTS]: initialQuests,
    [STORAGE_KEYS.AWARDS]: initialAwards,
  });

  // 1. Simulate storage failure rollback during ADVANCE_ERA
  adapter.failNextSetMultiple = true;
  const rollbackRes = await messageHandler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' },
  });
  assert.strictEqual(rollbackRes.success, false);
  assert.strictEqual((await storage.getCivilizationState())?.era, 'STONE_AGE');
  assert.strictEqual((await storage.getEconomy()).focusCoins, 5000.375);

  // 2. Real ADVANCE_ERA succeeds -> 500 Coins exact deduction, Stone levels intact (Option A), stats, quests & awards untouched
  const beforeStatsJson = JSON.stringify(await adapter.get(STORAGE_KEYS.DAILY_STATS));
  const beforeQuestsJson = JSON.stringify(await adapter.get(STORAGE_KEYS.QUESTS));
  const beforeAwardsJson = JSON.stringify(await adapter.get(STORAGE_KEYS.AWARDS));
  const stoneCaveLevelBefore = (await storage.getCivilizationState())?.buildings.find(
    (b) => b.definitionId === 'stone_age_study_cave'
  )?.level;

  adapter.setMultipleCalls = [];
  const advanceRes = await messageHandler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' },
  });
  assert.strictEqual(advanceRes.success, true, `ADVANCE_ERA failed: ${advanceRes.error}`);
  const advData = advanceRes.data as AdvanceEraResponseData;
  assert.strictEqual(advData.previousEra, 'STONE_AGE');
  assert.strictEqual(advData.newEra, 'BRONZE_AGE');
  assert.strictEqual(advData.cost, 500);
  assert.strictEqual(advData.economy.focusCoins, 4500.375);
  assert.strictEqual(advData.civilizationState.era, 'BRONZE_AGE');
  assert.strictEqual(
    advData.civilizationState.buildings.find((b) => b.definitionId === 'stone_age_study_cave')?.level,
    stoneCaveLevelBefore
  );
  assert.strictEqual(
    advData.civilizationState.buildings.find((b) => b.definitionId === 'stone_age_elder_hut')?.level,
    elderHutBefore
  );
  assert.strictEqual(JSON.stringify(await adapter.get(STORAGE_KEYS.DAILY_STATS)), beforeStatsJson);
  assert.strictEqual(JSON.stringify(await adapter.get(STORAGE_KEYS.QUESTS)), beforeQuestsJson);
  assert.strictEqual(JSON.stringify(await adapter.get(STORAGE_KEYS.AWARDS)), beforeAwardsJson);

  // 3. Double advance rejects cleanly with ERA_ALREADY_ADVANCED
  const secondAdvance = await messageHandler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' },
  });
  assert.strictEqual(secondAdvance.success, false);
  assert.strictEqual(secondAdvance.errorCode, 'ERA_ALREADY_ADVANCED');

  // 4. Build Bronze Longhouse -> complete construction -> upgrade Lv.2 -> recruit smith, merchant, mason
  const currentCiv = (await storage.getCivilizationState())!;
  const longhouseDef = getBuildingDefinition('bronze_longhouse')!;
  const longhousePos = findFirstFreeFootprintSlot(
    GridMap.fromSnapshot(currentCiv.grid),
    longhouseDef.footprint
  )!;
  assert.ok(longhousePos, 'Need space for bronze_longhouse');

  const placeLonghouse = await messageHandler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'bronze_longhouse', position: longhousePos },
  });
  assert.strictEqual(placeLonghouse.success, true);
  const longhouseId = (placeLonghouse.data as PlaceBuildingResponseData).building.id;

  // Complete construction jobs via pure dev helper so Longhouse becomes active & Lv.2 (capacity 4)
  let workingCiv = applyDevCompleteAllJobs((await storage.getCivilizationState())!, now + 1000);
  workingCiv = {
    ...workingCiv,
    buildings: workingCiv.buildings.map((b) =>
      b.id === longhouseId ? { ...b, level: 2 } : b
    ),
  };
  await storage.setCivilizationState(workingCiv);
  civCoordinator.refreshCachedBonuses(workingCiv);

  for (const role of ['smith', 'merchant', 'mason'] as const) {
    const recRes = await messageHandler.handleMessage({
      action: 'RECRUIT_VILLAGER',
      payload: { role },
    });
    assert.strictEqual(recRes.success, true, `Recruit ${role} failed: ${recRes.error}`);
    assert.strictEqual((recRes.data as RecruitVillagerResponseData).villager.role, role);
  }

  // 5. Place Scribe Hall -> complete -> unlock & place Town Hall + Bronze Economy buildings
  const afterRecruitCiv = (await storage.getCivilizationState())!;
  const scribeDef = getBuildingDefinition('bronze_scribe_hall')!;
  const scribePos = findFirstFreeFootprintSlot(
    GridMap.fromSnapshot(afterRecruitCiv.grid),
    scribeDef.footprint
  )!;
  const placeScribe = await messageHandler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'bronze_scribe_hall', position: scribePos },
  });
  assert.strictEqual(placeScribe.success, true);

  let afterScribeCiv = applyDevCompleteAllJobs(
    (await storage.getCivilizationState())!,
    now + 2000
  );
  afterScribeCiv = applyDevUnlockLand(afterScribeCiv, 2, now + 2100);
  await storage.setCivilizationState(afterScribeCiv);

  const townHallDef = getBuildingDefinition('bronze_town_hall')!;
  const townHallPos = findFirstFreeFootprintSlot(
    GridMap.fromSnapshot(afterScribeCiv.grid),
    townHallDef.footprint
  )!;
  const placeTownHall = await messageHandler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'bronze_town_hall', position: townHallPos },
  });
  assert.strictEqual(placeTownHall.success, true, `Town Hall failed: ${placeTownHall.error}`);

  // Also test CoinBonus cap <= +250% in Bronze Age with max legal Bronze economy buildings & Lv.10 upgrades
  let heavyCiv = applyDevCompleteAllJobs((await storage.getCivilizationState())!, now + 3000);
  heavyCiv = applyDevUnlockLand(heavyCiv, 6, now + 3100);
  for (const bronzeEconId of [
    'bronze_market_stall',
    'bronze_irrigated_field',
    'bronze_grain_silo',
    'bronze_craft_workshop',
    'bronze_forge',
  ] as const) {
    heavyCiv = applyDevPlaceFreeBuilding(heavyCiv, bronzeEconId, now + 3200);
    heavyCiv = applyDevPlaceFreeBuilding(heavyCiv, bronzeEconId, now + 3201);
  }
  heavyCiv = {
    ...heavyCiv,
    buildings: heavyCiv.buildings.map((b) => {
      const def = getBuildingDefinition(b.definitionId);
      return { ...b, level: getEffectiveMaxLevel(def, 'BRONZE_AGE') };
    }),
  };
  assert.strictEqual(validateCivilizationState(heavyCiv).isValid, true);
  assert.strictEqual(BRONZE_AGE_COIN_BONUS_CAP, 2.5);
  assert.ok(getCappedCivilizationCoinBonusRate(heavyCiv) <= BRONZE_AGE_COIN_BONUS_CAP);
  assert.ok(getCappedCivilizationCoinBonusRate(heavyCiv) >= 2.0);
  await storage.setCivilizationState(heavyCiv);
  civCoordinator.refreshCachedBonuses(heavyCiv);

  // 6. Real Focus session completion: CoinBonus applies (capped <= +250%) while XP receives ZERO building bonus
  const baselineAdapter = new MemoryStorageAdapter();
  await new MigrationRunner(baselineAdapter).runMigrations();
  const baselineStorage = new StorageManager(baselineAdapter);
  const baselineProfileMgr = new ProfileManager(baselineStorage);
  const baselineSession = new SessionCoordinator(
    baselineStorage,
    baselineProfileMgr,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    new BlockingCoordinator(new MockDNRAdapter(), new MockTabsAdapter([])),
    () => []
  );
  await baselineSession.ensureInitialized();
  await baselineAdapter.set(STORAGE_KEYS.ECONOMY, {
    focusCoins: 0,
    totalXP: level18Xp,
    level: calculatePlayerLevel(level18Xp),
  });

  const realDateNow = Date.now;
  let fakeNow = 1_765_200_000_000;
  Date.now = () => fakeNow;
  try {
    const profile = await profileManager.getActiveProfile();
    const baseProfile = await baselineProfileMgr.getActiveProfile();

    const ecoBefore = await storage.getEconomy();
    await sessionCoordinator.startSession('COUNTDOWN', 25, profile.id);
    await baselineSession.startSession('COUNTDOWN', 25, baseProfile.id);

    fakeNow += 25 * 60 * 1000 + 1000;
    await sessionCoordinator.completeCountdown();
    await baselineSession.completeCountdown();

    const ecoAfter = await storage.getEconomy();
    const baseEcoAfter = await baselineStorage.getEconomy();

    const earnedCoinsBoosted = ecoAfter.focusCoins - ecoBefore.focusCoins;
    const earnedCoinsBaseline = baseEcoAfter.focusCoins;
    const earnedXpBoosted = ecoAfter.totalXP - ecoBefore.totalXP;
    const earnedXpBaseline = baseEcoAfter.totalXP - level18Xp;

    // CoinBonus boosted Coins strictly higher (capped at +250%)
    assert.ok(earnedCoinsBoosted > earnedCoinsBaseline);
    assert.ok(earnedCoinsBoosted <= earnedCoinsBaseline * (1 + BRONZE_AGE_COIN_BONUS_CAP) + 0.01);
    // XP is strictly identical between Bronze maxed settlement and 0-building baseline!
    assert.strictEqual(earnedXpBoosted, earnedXpBaseline);
  } finally {
    Date.now = realDateNow;
  }
});
