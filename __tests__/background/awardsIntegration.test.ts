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
import { AwardsCoordinator } from '../../src/background/awardsCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';
import {
  AwardState,
  GetAwardsStateResponseData,
  MarkAwardsSeenResponseData,
} from '../../src/types/awards.ts';
import { getActiveQuestDefinitions } from '../../src/core/quests/questEngine.ts';
import { createDevBackgroundController } from '../../src/dev/devBackgroundService.ts';
import { localizeErrorMessage } from '../../src/i18n/errorTranslator.ts';
import { STONE_TO_BRONZE_ADVANCE_REQUIREMENTS } from '../../src/core/civilization/eraRules.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { getBuildingPlacementLimit } from '../../src/core/civilization/buildingUpgrade.ts';
import { getLocalizedBuildingName } from '../../src/ui/utils/buildingI18n.ts';

async function withMockedNow<T>(nowProvider: () => number, fn: () => Promise<T>): Promise<T> {
  const originalNow = Date.now;
  Date.now = nowProvider;
  try {
    return await fn();
  } finally {
    Date.now = originalNow;
  }
}

async function createAwardsHarness() {
  const adapter = new MemoryStorageAdapter();
  await new MigrationRunner(adapter).runMigrations();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const blocking = new BlockingCoordinator(new MockDNRAdapter(), new MockTabsAdapter([]));
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blocking
  );
  const civCoordinator = new CivilizationCoordinator(storage);
  const questCoordinator = new QuestCoordinator(storage);
  const awardsCoordinator = new AwardsCoordinator(storage);
  const handler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    civCoordinator,
    undefined,
    questCoordinator,
    awardsCoordinator
  );
  const devController = createDevBackgroundController({
    storageManager: storage,
    sessionCoordinator,
    civilizationCoordinator: civCoordinator,
    questCoordinator,
  });

  return {
    adapter,
    storage,
    sessionCoordinator,
    civCoordinator,
    questCoordinator,
    awardsCoordinator,
    handler,
    devController,
  };
}

test('Awards Integration: completed focus sessions unlock awards (unseen), while abandoned/short <5m sessions do NOT', async () => {
  let fakeNow = 1770000000000;
  await withMockedNow(() => fakeNow, async () => {
    const { handler, sessionCoordinator, storage } = await createAwardsHarness();
    const profiles = await storage.getProfiles();
    const profileId = profiles[0].id;

    // 1. Abandoned countdown -> must NOT unlock focus_sessions or long_haul
    await sessionCoordinator.startSession('COUNTDOWN', 30, profileId);
    fakeNow += 10 * 60 * 1000;
    await sessionCoordinator.giveUpCountdown();
    let awardsRes = await handler.handleMessage({ action: 'GET_AWARDS_STATE' });
    assert.equal(awardsRes.success, true);
    let data = awardsRes.data as GetAwardsStateResponseData;
    assert.equal(data.awardState.unlocked.focus_sessions?.[1], undefined);
    assert.equal(data.awardState.counters.longestSessionMinutes, 0);

    // 2. Short < 5m Stopwatch -> must NOT unlock focus_sessions or long_haul
    await sessionCoordinator.startSession('STOPWATCH', 0, profileId);
    fakeNow += 3 * 60 * 1000;
    await sessionCoordinator.finishStopwatch();
    awardsRes = await handler.handleMessage({ action: 'GET_AWARDS_STATE' });
    data = awardsRes.data as GetAwardsStateResponseData;
    assert.equal(data.awardState.unlocked.focus_sessions?.[1], undefined);
    assert.equal(data.awardState.counters.longestSessionMinutes, 0);

    // 3. Valid 60-minute Countdown completion -> unlocks focus_sessions I, focus_hours I, long_haul I..III (unseen)
    await sessionCoordinator.startSession('COUNTDOWN', 60, profileId);
    fakeNow += 60 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    const rawAwards = await storage.getAwards();
    assert.ok(rawAwards.unlocked.focus_sessions?.[1]);
    assert.equal(rawAwards.unlocked.focus_sessions[1].seen, false);
    assert.ok(rawAwards.unlocked.long_haul?.[3]);
    assert.equal(rawAwards.counters.longestSessionMinutes, 60);

    awardsRes = await handler.handleMessage({ action: 'GET_AWARDS_STATE' });
    data = awardsRes.data as GetAwardsStateResponseData;
    assert.ok(data.unseenCount >= 5);

    // 4. MARK_AWARDS_SEEN clears unseen count without changing unlockedAt or Coins/XP
    const econBefore = await storage.getEconomy();
    const markRes = await handler.handleMessage({ action: 'MARK_AWARDS_SEEN' });
    assert.equal(markRes.success, true);
    const markData = markRes.data as MarkAwardsSeenResponseData;
    assert.equal(markData.unseenCount, 0);
    assert.deepStrictEqual(await storage.getEconomy(), econBefore);
  });
});

test('Awards Integration: Campfire instant place + place job completion + quest claim + perfect_day + founder + recruit update Awards', async () => {
  let fakeNow = 1770000000000;
  await withMockedNow(() => fakeNow, async () => {
    const { handler, storage, sessionCoordinator, civCoordinator } = await createAwardsHarness();
    const profiles = await storage.getProfiles();
    const profileId = profiles[0].id;

    // Seed enough Coins for Campfire + Rock Shelter and complete 1st 60m session for 50+ lifetime mins
    await storage.updateEconomy(() => ({ focusCoins: 2000, totalXP: 500, level: 3 }));
    await sessionCoordinator.startSession('COUNTDOWN', 60, profileId);
    fakeNow += 60 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    // Instant Campfire (line_hearth) build -> increments builder (totalBuildingsBuilt = 1)
    await civCoordinator.placeBuilding({
      buildingDefinitionId: 'line_hearth',
      position: { x: 0, y: 0 },
    });
    let awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 1);
    assert.ok(awards.unlocked.builder?.[1]);

    // Select founder (elder) -> tribe metric = 1 -> unlocks tribe I
    await civCoordinator.selectFounder({ role: 'elder' });
    awards = await storage.getAwards();
    assert.ok(awards.unlocked.tribe?.[1]);

    // Place Rock Shelter (line_dwelling, async 3600s place job), then finish via 60m focus session
    await civCoordinator.placeBuilding({
      buildingDefinitionId: 'line_dwelling',
      position: { x: 2, y: 0 },
    });
    // While still under construction, totalBuildingsBuilt must remain 1
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 1);

    await sessionCoordinator.startSession('COUNTDOWN', 60, profileId);
    fakeNow += 60 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 2);

    // Cancel an async place job before completion -> totalBuildingsBuilt must NOT increment
    const pendingProvisionsRes = await civCoordinator.placeBuilding({
      buildingDefinitionId: 'line_provisions',
      position: { x: 0, y: 2 },
    });
    assert.ok(pendingProvisionsRes.job);
    await civCoordinator.cancelConstructionJob({ jobId: pendingProvisionsRes.job.id });
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 2);

    // Upgrade Rock Shelter Lv.1 -> Lv.2 via focus session -> must NOT increment totalBuildingsBuilt
    const civBeforeUpgrade = await storage.getCivilizationState();
    const rockShelter = civBeforeUpgrade.buildings.find(
      (b) => b.definitionId === 'line_dwelling'
    );
    assert.ok(rockShelter);
    await civCoordinator.upgradeBuilding({
      buildingId: rockShelter.id,
      expectedLevel: rockShelter.level,
    });
    await sessionCoordinator.startSession('COUNTDOWN', 60, profileId);
    fakeNow += 60 * 60 * 1000;
    await sessionCoordinator.completeCountdown();
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 2);

    // Demolish Campfire -> totalBuildingsBuilt and builder Lv.1 must NEVER decrement/re-lock
    const civBeforeRemove = await storage.getCivilizationState();
    const campfire = civBeforeRemove.buildings.find(
      (b) => b.definitionId === 'line_hearth'
    );
    assert.ok(campfire);
    await civCoordinator.removeBuilding({ buildingInstanceId: campfire.id });
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 2);
    assert.ok(awards.unlocked.builder?.[1]);

    // Claim all 3 active daily quests -> quest_keeper + perfect_day
    const questState = await storage.getQuests(fakeNow);
    const activeDaily = getActiveQuestDefinitions('DAILY', questState);
    const updatedDaily = { ...questState.daily };
    for (const def of activeDaily) {
      updatedDaily[def.id] = {
        questId: def.id,
        period: 'DAILY',
        progress: def.target,
        target: def.target,
        completed: true,
        claimed: false,
        claimedAt: null,
      };
    }
    await storage.setQuests({ ...questState, daily: updatedDaily });

    for (const def of activeDaily) {
      const claimRes = await handler.handleMessage({
        action: 'CLAIM_QUEST_REWARD',
        payload: { period: 'DAILY', questId: def.id },
      });
      assert.equal(claimRes.success, true);
    }

    awards = await storage.getAwards();
    assert.equal(awards.counters.totalQuestsClaimed, 3);
    assert.equal(awards.counters.perfectDaysCount, 1);
    assert.ok(awards.unlocked.quest_keeper?.[1]);
    assert.ok(awards.unlocked.perfect_day?.[1]);
  });
});

test('Awards Integration (Builder): unstarted ACTIVE and PENDING place jobs do NOT increment on queue or cancel; Campfire (0s) increments immediately and async place increments once on completion', async () => {
  let fakeNow = 1770000000000;
  await withMockedNow(() => fakeNow, async () => {
    const { storage, sessionCoordinator, civCoordinator } = await createAwardsHarness();
    const profiles = await storage.getProfiles();
    const profileId = profiles[0].id;

    await storage.updateEconomy(() => ({ focusCoins: 2000, totalXP: 500, level: 3 }));
    await civCoordinator.selectFounder({ role: 'elder' }); // totalCrew = 1

    // Earn 60 lifetime focus minutes first (Rock Shelter requires 50 lifetime focus minutes); totalBuildingsBuilt is still 0
    await sessionCoordinator.startSession('COUNTDOWN', 60, profileId);
    fakeNow += 60 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    // 1. Place async building #1 (ACTIVE, 600s, 1 crew) -> Builder stays 0; place async building #2 (PENDING, 600s, 1 crew) -> Builder stays 0
    const firstPlace = await civCoordinator.placeBuilding({
      buildingDefinitionId: 'line_provisions',
      position: { x: 0, y: 0 },
    });
    assert.equal(firstPlace.job?.status, 'ACTIVE');

    const secondPlace = await civCoordinator.placeBuilding({
      buildingDefinitionId: 'line_provisions',
      position: { x: 4, y: 0 },
    });
    assert.equal(secondPlace.job?.status, 'PENDING');

    let awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 0);
    assert.equal(awards.unlocked.builder?.[1], undefined);

    // 2. Cancel the unstarted PENDING job -> Builder stays 0 (and badge stays locked)
    await civCoordinator.cancelConstructionJob({ jobId: secondPlace.job!.id });
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 0);
    assert.equal(awards.unlocked.builder?.[1], undefined);

    // 3. Cancel the unstarted ACTIVE job -> Builder stays 0
    await civCoordinator.cancelConstructionJob({ jobId: firstPlace.job!.id });
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 0);
    assert.equal(awards.unlocked.builder?.[1], undefined);

    // 4. Campfire (0s) increments immediately on placement (+1)
    await civCoordinator.placeBuilding({
      buildingDefinitionId: 'line_hearth',
      position: { x: 0, y: 0 },
    });
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 1);
    assert.ok(awards.unlocked.builder?.[1]);

    // 5. Place async building then complete it -> increments exactly once (1 -> 2), and another focus session keeps it at 2
    await civCoordinator.placeBuilding({
      buildingDefinitionId: 'line_provisions',
      position: { x: 4, y: 0 },
    });
    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 1);

    await sessionCoordinator.startSession('COUNTDOWN', 60, profileId);
    fakeNow += 60 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 2);

    await sessionCoordinator.startSession('COUNTDOWN', 30, profileId);
    fakeNow += 30 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    awards = await storage.getAwards();
    assert.equal(awards.counters.totalBuildingsBuilt, 2);
  });
});

test('Awards Integration: validates MARK_AWARDS_SEEN payload and rolls back Awards on storage failure', async () => {
  const { handler, adapter, storage } = await createAwardsHarness();

  const badRes = await handler.handleMessage({
    action: 'MARK_AWARDS_SEEN',
    payload: { awardIds: [''] },
  });
  assert.equal(badRes.success, false);
  assert.equal(badRes.errorCode, 'INVALID_AWARDS_PAYLOAD');

  // Rollback check on executeCivilizationTransaction when adapter.setMultiple fails
  const beforeAwards = await storage.getAwards();
  await storage.updateEconomy(() => ({ focusCoins: 500, totalXP: 100, level: 2 }));
  const origSetMultiple = adapter.setMultiple.bind(adapter);
  adapter.setMultiple = async (items) => {
    if (STORAGE_KEYS.AWARDS in items && STORAGE_KEYS.CIVILIZATION in items) {
      throw new Error('Injected write failure');
    }
    return origSetMultiple(items);
  };

  await assert.rejects(
    () =>
      storage.executeCivilizationTransaction((ctx) => ({
        result: null,
        nextEconomy: { focusCoins: 450, totalXP: 100, level: 2 },
        nextCivilization: {
          ...ctx.civilization,
          lastUpdated: Date.now(),
        },
        awardCountersDelta: { buildingsBuilt: 1 },
      })),
    /Injected write failure/
  );
  adapter.setMultiple = origSetMultiple;
  assert.deepStrictEqual(await storage.getAwards(), beforeAwards);
});

test('Dev God Mode: DEV_UNLOCK_ALL_AWARDS and DEV_RESET_AWARDS mutate fq_awards without touching Coins/XP', async () => {
  const { devController, storage } = await createAwardsHarness();
  const econBefore = await storage.getEconomy();

  const unlockRes = await devController.handleMessage({ action: 'DEV_UNLOCK_ALL_AWARDS' });
  assert.ok(unlockRes && unlockRes.success);
  const unlockedAwards = await storage.getAwards();
  assert.ok(unlockedAwards.unlocked.focus_hours?.[5]);
  assert.ok(unlockedAwards.unlocked.era_ready?.[1]);
  assert.deepStrictEqual(await storage.getEconomy(), econBefore);

  const resetRes = await devController.handleMessage({ action: 'DEV_RESET_AWARDS' });
  assert.ok(resetRes && resetRes.success);
  const resetAwards: AwardState = await storage.getAwards();
  assert.deepStrictEqual(resetAwards.unlocked, {});
  assert.deepStrictEqual(await storage.getEconomy(), econBefore);
});

test('Awards Integration (Builder Cap & Placement Limits): blocks Hearth (>3), Monument (>3), Wisdom (>2) with structured EN/VI error and hits Builder Lv.5 cleanly', async () => {
  let fakeNow = 1770000000000;
  await withMockedNow(() => fakeNow, async () => {
    const { handler, storage, sessionCoordinator, civCoordinator } = await createAwardsHarness();
    const profiles = await storage.getProfiles();
    const profileId = profiles[0].id;

    // Seed level >= 5, plenty of Coins, and extra unlocked chunks so all unified Stone buildings fit easily
    await storage.updateEconomy(() => ({ focusCoins: 5000, totalXP: 2000, level: 5 }));
    await civCoordinator.selectFounder({ role: 'elder' });
    const baseCiv = await storage.getCivilizationState();
    const gm = GridMap.fromSnapshot(baseCiv.grid);
    assert.equal(gm.expandChunk({ x: 8, y: 0 }).success, true);
    assert.equal(gm.expandChunk({ x: 8, y: 4 }).success, true);
    assert.equal(gm.expandChunk({ x: 12, y: 0 }).success, true);
    assert.equal(gm.expandChunk({ x: 12, y: 4 }).success, true);
    await storage.setCivilizationState({
      ...baseCiv,
      grid: gm.toSnapshot(),
    });

    // Complete 1 x 120m Focus session to clear Stone Age focus-minute unlock gates (>= 120m)
    await sessionCoordinator.startSession('COUNTDOWN', 120, profileId);
    fakeNow += 120 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    // Place and complete Rock Shelter (1 crew = Founder) so we can recruit a 2nd villager for 2-crew buildings
    const caveRes = await handler.handleMessage({
      action: 'PLACE_BUILDING',
      payload: { buildingDefinitionId: 'line_dwelling', position: { x: 4, y: 2 } },
    });
    assert.equal(caveRes.success, true, `Dwelling failed: ${caveRes.error}`);
    await sessionCoordinator.startSession('COUNTDOWN', 60, profileId);
    fakeNow += 60 * 60 * 1000;
    await sessionCoordinator.completeCountdown();

    const recruitRes = await handler.handleMessage({
      action: 'RECRUIT_VILLAGER',
      payload: { role: 'crafter' },
    });
    assert.equal(recruitRes.success, true, `Recruit failed: ${recruitRes.error}`);

    assert.equal(STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.buildingRequirements.length, 0);
    assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_hearth')!, 'STONE_AGE'), 3);
    assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_monument')!, 'STONE_AGE'), 3);
    assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_wisdom')!, 'STONE_AGE'), 2);

    // 1. Hearth (Campfire): 3 allowed, 4th rejected with CIV_BUILDING_PLACEMENT_LIMIT_REACHED
    const hearthIds: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await handler.handleMessage({
        action: 'PLACE_BUILDING',
        payload: { buildingDefinitionId: 'line_hearth', position: { x: i, y: 0 } },
      });
      assert.equal(res.success, true, `Hearth #${i + 1} failed: ${res.error}`);
      hearthIds.push((res.data as { building: { id: string } }).building.id);
    }
    const fourthCampfire = await handler.handleMessage({
      action: 'PLACE_BUILDING',
      payload: { buildingDefinitionId: 'line_hearth', position: { x: 3, y: 0 } },
    });
    assert.equal(fourthCampfire.success, false);
    assert.equal(fourthCampfire.errorCode, 'CIV_BUILDING_PLACEMENT_LIMIT_REACHED');
    assert.deepStrictEqual(fourthCampfire.errorParams, {
      buildingName: getBuildingDefinition('line_hearth')!.name,
      limit: 3,
      currentCount: 3,
    });
    assert.equal(
      localizeErrorMessage('en', fourthCampfire.error, fourthCampfire.errorCode, fourthCampfire.errorParams),
      `Placement limit reached for "${getLocalizedBuildingName('en', 'line_hearth')}" (3/3 placed).`
    );
    assert.ok(
      localizeErrorMessage('vi', fourthCampfire.error, fourthCampfire.errorCode, fourthCampfire.errorParams).includes(
        getLocalizedBuildingName('vi', 'line_hearth')
      )
    );

    // 2. Monument (Standing Stone): 3 allowed, 4th rejected
    for (let i = 0; i < 3; i += 1) {
      const res = await handler.handleMessage({
        action: 'PLACE_BUILDING',
        payload: { buildingDefinitionId: 'line_monument', position: { x: 4 + i, y: 0 } },
      });
      assert.equal(res.success, true, `Monument #${i + 1} failed: ${res.error}`);
    }
    const fourthTotem = await handler.handleMessage({
      action: 'PLACE_BUILDING',
      payload: { buildingDefinitionId: 'line_monument', position: { x: 7, y: 0 } },
    });
    assert.equal(fourthTotem.success, false);
    assert.equal(fourthTotem.errorCode, 'CIV_BUILDING_PLACEMENT_LIMIT_REACHED');
    assert.deepStrictEqual(fourthTotem.errorParams, {
      buildingName: getBuildingDefinition('line_monument')!.name,
      limit: 3,
      currentCount: 3,
    });
    assert.ok(
      localizeErrorMessage('vi', fourthTotem.error, fourthTotem.errorCode, fourthTotem.errorParams).includes(
        getLocalizedBuildingName('vi', 'line_monument')
      )
    );

    // 3. Wisdom (Elder's Hut): 2 allowed, 3rd rejected
    for (let i = 0; i < 2; i += 1) {
      const res = await handler.handleMessage({
        action: 'PLACE_BUILDING',
        payload: { buildingDefinitionId: 'line_wisdom', position: { x: i * 2, y: 2 } },
      });
      assert.equal(res.success, true, `Wisdom #${i + 1} failed: ${res.error}`);
    }
    const thirdElderHut = await handler.handleMessage({
      action: 'PLACE_BUILDING',
      payload: { buildingDefinitionId: 'line_wisdom', position: { x: 8, y: 2 } },
    });
    assert.equal(thirdElderHut.success, false);
    assert.equal(thirdElderHut.errorCode, 'CIV_BUILDING_PLACEMENT_LIMIT_REACHED');
    assert.deepStrictEqual(thirdElderHut.errorParams, {
      buildingName: getBuildingDefinition('line_wisdom')!.name,
      limit: 2,
      currentCount: 2,
    });
    assert.ok(
      localizeErrorMessage('vi', thirdElderHut.error, thirdElderHut.errorCode, thirdElderHut.errorParams).includes(
        getLocalizedBuildingName('vi', 'line_wisdom')
      )
    );

    // 4. Place 4 unified Provisions (reaching simultaneous Stone Age cap = 13: 1 dwelling + 3 hearth + 3 monument + 2 wisdom + 4 provisions)
    const remainingPlacements = [
      { id: 'line_provisions', pos: { x: 0, y: 4 } },
      { id: 'line_provisions', pos: { x: 2, y: 4 } },
      { id: 'line_provisions', pos: { x: 0, y: 6 } },
      { id: 'line_provisions', pos: { x: 2, y: 6 } },
    ];
    for (const item of remainingPlacements) {
      const res = await handler.handleMessage({
        action: 'PLACE_BUILDING',
        payload: { buildingDefinitionId: item.id, position: item.pos },
      });
      assert.equal(res.success, true, `Placing ${item.id} failed: ${res.error}`);
    }

    // Complete all queued build jobs via real Focus sessions (max 120m each)
    for (let round = 0; round < 12; round += 1) {
      const civNow = await storage.getCivilizationState();
      if ((civNow.jobs?.length ?? 0) === 0) break;
      await sessionCoordinator.startSession('COUNTDOWN', 120, profileId);
      fakeNow += 120 * 60 * 1000;
      await sessionCoordinator.completeCountdown();
    }

    const finalCiv = await storage.getCivilizationState();
    assert.equal(finalCiv.jobs?.length ?? 0, 0);
    assert.equal(finalCiv.buildings.length, 13);

    // Demolish & rebuild 2 instant hearths to reach 15 cumulative totalBuildingsBuilt -> Builder Lv.5
    for (let i = 0; i < 2; i += 1) {
      const rem = await handler.handleMessage({
        action: 'REMOVE_BUILDING',
        payload: { buildingInstanceId: hearthIds[i] },
      });
      assert.equal(rem.success, true);
      const reb = await handler.handleMessage({
        action: 'PLACE_BUILDING',
        payload: { buildingDefinitionId: 'line_hearth', position: { x: i, y: 0 } },
      });
      assert.equal(reb.success, true);
    }

    const finalAwardsRes = await handler.handleMessage({ action: 'GET_AWARDS_STATE' });
    assert.equal(finalAwardsRes.success, true);
    const finalAwardsData = finalAwardsRes.data as GetAwardsStateResponseData;
    assert.equal(finalAwardsData.awardState.counters.totalBuildingsBuilt, 15);
    const builderVm = finalAwardsData.awards.find((a) => a.id === 'builder');
    assert.ok(builderVm);
    assert.equal(builderVm.level, 5);
    assert.equal(builderVm.isMaxed, true);
    assert.equal(builderVm.nextThreshold, null);
  });
});
