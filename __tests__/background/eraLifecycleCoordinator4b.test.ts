import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { formatLocalDateKey } from '../../src/core/quests/questDates.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { applyDevMeetEraRequirements } from '../../src/dev/devStateHelpers.ts';
import { AppError } from '../../src/types/errors.ts';

function createLifecycleHarness() {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const blocking = new BlockingCoordinator(new MockDNRAdapter());
  const civCoordinator = new CivilizationCoordinator(storage, { allowEraAdvance: true });
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    blocking,
    () => civCoordinator.getActiveCoinBonuses(),
    undefined,
    undefined,
    (civState, completedFocusMinutes) => {
      civCoordinator.refreshCachedBonuses(civState, completedFocusMinutes);
    }
  );
  const handler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    civCoordinator
  );

  return { adapter, storage, profileManager, civCoordinator, sessionCoordinator, handler };
}

test('ERA-4b Coordinator Lifecycle: era-matched placement, Pop=0 dwelling recovery, staggered retirement + Give Up immunity + persistent awards', async () => {
  const h = createLifecycleHarness();
  const profile = await h.profileManager.createProfile('Lifecycle Test', []);
  const today = formatLocalDateKey(Date.now());

  const initialCiv = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(initialCiv.grid);
  assert.equal(gm.placeBuilding('dw_old', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  const seeded = applyDevMeetEraRequirements({
    civ: {
      ...initialCiv,
      grid: gm.toSnapshot(),
      buildings: [
        {
          id: 'dw_old',
          definitionId: 'line_dwelling',
          position: { x: 0, y: 0 },
          level: 5,
          placedAt: 50,
        },
      ],
      founderRole: 'crafter',
    },
    economy: { focusCoins: 10000, totalXP: 900_000, level: 30 },
    dailyStats: {
      [today]: {
        date: today,
        totalFocusMinutes: 480,
        completedFocusMinutes: 480,
        completedSessions: 8,
        abandonedSessions: 0,
        coinsEarned: 1000,
        xpEarned: 3000,
      },
    },
    nowMs: Date.now(),
  });

  // Ensure complete Stone tribe so tribe_complete award unlocks
  const civSeed = {
    ...seeded.civ,
    villagers: [
      { id: 'sv_1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 100, recruitedAtFocusMinutes: 100 },
      { id: 'sv_2', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 200, recruitedAtFocusMinutes: 200 },
    ],
    recruitedHistory: { STONE_AGE: 2, BRONZE_AGE: 0, IRON_AGE: 0 },
  };
  await h.adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: civSeed,
    [STORAGE_KEYS.ECONOMY]: { ...seeded.economy, focusCoins: 10000 },
    [STORAGE_KEYS.DAILY_STATS]: seeded.dailyStats,
    [STORAGE_KEYS.QUESTS]: createInitialQuestState(Date.now()),
  });

  // 1. Advance Stone -> Bronze at 480 completed Focus minutes with Lv.5 Dwelling (NOT Bronze Lv.6 yet)
  //    P6.12: Buffs expire at +240/+260/+280m, but Elder retirement does NOT start until Dwelling reaches Bronze Lv.6+!
  const advRes = await h.civCoordinator.advanceEra({
    fromEra: 'STONE_AGE',
    targetEra: 'BRONZE_AGE',
  });
  assert.equal(advRes.newEra, 'BRONZE_AGE');
  assert.equal(advRes.civilizationState.eraAdvancedAtMinutes?.BRONZE_AGE, 480);
  assert.equal(advRes.civilizationState.villagers?.[0].buffExpiresAtFocusMinutes, 720);
  assert.equal(advRes.civilizationState.villagers?.[1].buffExpiresAtFocusMinutes, 740);
  assert.equal(advRes.civilizationState.founderLifecycle?.buffExpiresAtFocusMinutes, 760);
  assert.equal(advRes.civilizationState.villagers?.[0].retiresAtFocusMinutes ?? null, null);
  assert.equal(advRes.civilizationState.villagers?.[1].retiresAtFocusMinutes ?? null, null);
  assert.equal(advRes.civilizationState.founderLifecycle?.retiresAtFocusMinutes ?? null, null);
  assert.equal(Boolean(advRes.civilizationState.elderTriggeredEras?.BRONZE_AGE), false);

  // 2. Old-Era villager recruitment blocked
  await assert.rejects(
    () => h.civCoordinator.recruitVillager({ role: 'elder' }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_VILLAGER_ERA_LOCKED'
  );

  // 3. Give Up session (20m) adds 0 completed minutes -> ZERO buff fade or retirement!
  await h.sessionCoordinator.startSession('COUNTDOWN', 30, profile.id);
  await h.sessionCoordinator.giveUpCountdown();
  const afterGiveUp = await h.storage.getCivilizationState();
  assert.equal(afterGiveUp.villagers?.length, 2);
  assert.equal(afterGiveUp.founderRetired, false);

  // 4. Complete 280m Focus (lifetime reaches 760m):
  //    - All Stone villager + Founder buffs have expired,
  //    - YET they stay active as construction crew because Dwelling is still Lv.5!
  for (let i = 0; i < 2; i++) {
    await h.sessionCoordinator.startSession('COUNTDOWN', 120, profile.id);
    await h.sessionCoordinator.completeCountdown();
  }
  await h.sessionCoordinator.startSession('COUNTDOWN', 40, profile.id);
  await h.sessionCoordinator.completeCountdown();

  const afterBuffFade = await h.storage.getCivilizationState();
  assert.equal(afterBuffFade.villagers?.length, 2);
  assert.equal(afterBuffFade.founderLifecycle?.buffExpiresAtFocusMinutes, 760);
  assert.equal(h.civCoordinator.getActiveCoinBonuses().length, 0);
  assert.equal(afterBuffFade.founderRetired, false);
  assert.equal(afterBuffFade.villagers?.[0].retiresAtFocusMinutes ?? null, null);

  // 5. Upgrade Dwelling Lv.5 -> Lv.6 (requires 1 crew per P6.12; 30m Focus = 1800s).
  //    Staying Stone crew can build it; once Lv.6 completes at 790m Focus, Elder transition triggers!
  const oldDw = afterBuffFade.buildings.find((b) => b.definitionId === 'line_dwelling');
  assert.ok(oldDw);
  const upDw = await h.civCoordinator.upgradeBuilding({
    buildingId: oldDw.id,
    expectedLevel: 5,
  });
  assert.equal(upDw.job?.crewRequired, 1);

  await h.sessionCoordinator.startSession('COUNTDOWN', 30, profile.id);
  await h.sessionCoordinator.completeCountdown();

  const afterDwellingLv6 = await h.storage.getCivilizationState();
  assert.equal(afterDwellingLv6.buildings.find((b) => b.id === oldDw.id)?.level, 6);
  assert.equal(afterDwellingLv6.elderTriggeredEras?.BRONZE_AGE, true);
  assert.equal(afterDwellingLv6.villagers?.[0].retiresAtFocusMinutes, 790 + 240);
  assert.equal(afterDwellingLv6.villagers?.[1].retiresAtFocusMinutes, 790 + 260);
  assert.equal(afterDwellingLv6.founderLifecycle?.retiresAtFocusMinutes, 790 + 280);

  // Complete 240m -> sv_1 retires, sv_2 + Founder still active
  for (let i = 0; i < 2; i++) {
    await h.sessionCoordinator.startSession('COUNTDOWN', 120, profile.id);
    await h.sessionCoordinator.completeCountdown();
  }
  const after240Elder = await h.storage.getCivilizationState();
  assert.equal(after240Elder.villagers?.length, 1);
  assert.equal(after240Elder.villagers?.[0].id, 'sv_2');
  assert.equal(after240Elder.founderRetired, false);

  // Complete 40m -> sv_2 + Founder retire -> Pop=0!
  await h.sessionCoordinator.startSession('COUNTDOWN', 40, profile.id);
  await h.sessionCoordinator.completeCountdown();
  const afterPop0 = await h.storage.getCivilizationState();
  assert.equal(afterPop0.villagers?.length, 0);
  assert.equal(afterPop0.founderRetired, true);
  assert.equal(afterPop0.founderRole, 'crafter');

  // Cannot re-select Founder after Founder retired!
  await assert.rejects(
    () => h.civCoordinator.selectFounder({ role: 'elder' }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_FOUNDER_ALREADY_SELECTED'
  );

  // 6. Anti-softlock Pop=0: demolish Lv.6 Dwelling, then EVEN WITH 0 BUILDINGS / 0 VILLAGERS,
  //    BASE_VILLAGER_CAPACITY=1 allows recruiting 1 Bronze villager (60C), who covers crew=1 for Bronze Lv.6 Dwelling!
  await h.civCoordinator.removeBuilding({ buildingInstanceId: oldDw.id });

  const recBronze1 = await h.civCoordinator.recruitVillager({ role: 'smith' });
  assert.equal(recBronze1.cost, 60);

  const newDwPlace = await h.civCoordinator.placeBuilding({
    buildingDefinitionId: 'line_dwelling',
    position: oldDw.position,
  });
  assert.equal(newDwPlace.building.level, 6);
  assert.equal(newDwPlace.job?.crewRequired, 1);

  // Finish Lv.6 dwelling (125m) using our 1 Bronze villager!
  await h.sessionCoordinator.startSession('COUNTDOWN', 120, profile.id);
  await h.sessionCoordinator.completeCountdown();
  await h.sessionCoordinator.startSession('COUNTDOWN', 5, profile.id);
  await h.sessionCoordinator.completeCountdown();

  // Recruit 2nd Bronze villager (74C) -> meets crewRequired=2 for Bronze Lv.6 placements!
  const recBronze2 = await h.civCoordinator.recruitVillager({ role: 'merchant' });
  assert.equal(recBronze2.cost, 74);

  // 7. Place Bronze-matched Hearth (Lv.6, gross 59C -> 56C w/ Smith -5% discount, 60m) and verify 50% demolish refund (28C)
  const hr2Place = await h.civCoordinator.placeBuilding({
    buildingDefinitionId: 'line_hearth',
    position: { x: 0, y: 4 },
  });
  assert.equal(hr2Place.building.level, 6);
  assert.equal(hr2Place.job?.crewRequired, 2);
  assert.equal(hr2Place.job?.paidCoins, 56);
  assert.equal(hr2Place.job?.totalSeconds, 3600);
  const remHr2 = await h.civCoordinator.removeBuilding({ buildingInstanceId: hr2Place.building.id });
  assert.equal(remHr2.refundedCoins, 28);

  // 8. Awards do not regress after retirement!
  const awardsRes = await h.handler.handleMessage({ action: 'GET_AWARDS_STATE' });
  assert.equal(awardsRes.success, true);
  const awardsData = awardsRes.data as {
    awards: Array<{ id: string; highestTierUnlocked: number; currentMetric: number }>;
  };
  const tribeAward = awardsData.awards.find((it) => it.id === 'tribe');
  const tribeCompleteAward = awardsData.awards.find((it) => it.id === 'tribe_complete');
  assert.ok(tribeAward && tribeAward.currentMetric >= 3);
  assert.equal(tribeCompleteAward?.highestTierUnlocked, 1);
});
