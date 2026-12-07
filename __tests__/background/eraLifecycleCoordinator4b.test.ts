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
    (civState) => {
      civCoordinator.refreshCachedBonuses(civState);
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

  // 1. Advance Stone -> Bronze at 480 completed Focus minutes
  const advRes = await h.civCoordinator.advanceEra({
    fromEra: 'STONE_AGE',
    targetEra: 'BRONZE_AGE',
  });
  assert.equal(advRes.newEra, 'BRONZE_AGE');
  assert.equal(advRes.civilizationState.eraAdvancedAtMinutes?.BRONZE_AGE, 480);
  // sv_1 retires at 720, sv_2 at 740, Founder at 760
  assert.equal(advRes.civilizationState.villagers?.[0].retiresAtFocusMinutes, 720);
  assert.equal(advRes.civilizationState.villagers?.[1].retiresAtFocusMinutes, 740);
  assert.equal(advRes.civilizationState.founderLifecycle?.retiresAtFocusMinutes, 760);

  // 2. Old-Era villager recruitment blocked
  await assert.rejects(
    () => h.civCoordinator.recruitVillager({ role: 'elder' }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_VILLAGER_ERA_LOCKED'
  );

  // 3. Give Up session (20m) adds 0 completed minutes -> ZERO retirement!
  await h.sessionCoordinator.startSession('COUNTDOWN', 30, profile.id);
  await h.sessionCoordinator.giveUpCountdown();
  const afterGiveUp = await h.storage.getCivilizationState();
  assert.equal(afterGiveUp.villagers?.length, 2);
  assert.equal(afterGiveUp.founderRetired, false);

  // 4. Complete 240m Focus (lifetime reaches 720m -> sv_1 retires, sv_2 + Founder active, 0 jobs!)
  for (let i = 0; i < 2; i++) {
    await h.sessionCoordinator.startSession('COUNTDOWN', 120, profile.id);
    await h.sessionCoordinator.completeCountdown();
  }
  const after240 = await h.storage.getCivilizationState();
  assert.equal(after240.villagers?.length, 1);
  assert.equal(after240.villagers?.[0].id, 'sv_2');
  assert.equal(after240.founderRetired, false);

  // Complete 40m more (lifetime 760m -> sv_2 + Founder retire -> Pop=0!)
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

  // 5. Anti-softlock Pop=0: Can still demolish old Lv.5 dwelling and place Bronze Lv.6 dwelling with 0 crew!
  const oldDw = afterPop0.buildings.find((b) => b.definitionId === 'line_dwelling');
  assert.ok(oldDw);
  await h.civCoordinator.removeBuilding({ buildingInstanceId: oldDw.id });

  const newDwPlace = await h.civCoordinator.placeBuilding({
    buildingDefinitionId: 'line_dwelling',
    position: oldDw.position,
  });
  assert.equal(newDwPlace.building.level, 6);
  assert.equal(newDwPlace.job?.crewRequired, 0);

  // Finish Lv.6 dwelling (125m) with 0 villagers!
  await h.sessionCoordinator.startSession('COUNTDOWN', 120, profile.id);
  await h.sessionCoordinator.completeCountdown();
  await h.sessionCoordinator.startSession('COUNTDOWN', 5, profile.id);
  await h.sessionCoordinator.completeCountdown();

  // Recruit 2 Bronze villagers (60C, 74C per retuned curve) -> meets crewRequired=2 for Bronze Lv.6 placements!
  const recBronze1 = await h.civCoordinator.recruitVillager({ role: 'smith' });
  assert.equal(recBronze1.cost, 60);
  const recBronze2 = await h.civCoordinator.recruitVillager({ role: 'merchant' });
  assert.equal(recBronze2.cost, 74);

  // 6. Place Bronze-matched Hearth (Lv.6, gross 59C -> 56C w/ Smith -5% discount, 60m) and verify 50% demolish refund (28C)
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

  // 7. Awards do not regress after retirement!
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
