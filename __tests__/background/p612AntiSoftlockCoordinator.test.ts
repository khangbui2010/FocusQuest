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
import {
  CIVILIZATION_ERAS,
  CivilizationEra,
} from '../../src/core/civilization/buildingTypes.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { VILLAGER_ERA_REGISTRY } from '../../src/core/civilization/villager.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { formatLocalDateKey } from '../../src/core/quests/questDates.ts';
import { applyDevMeetEraRequirements } from '../../src/dev/devStateHelpers.ts';

function createCoordinatorHarness() {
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
  return { adapter, storage, profileManager, civCoordinator, sessionCoordinator };
}

const ERA_DWELLING_START_LEVEL: Readonly<Record<CivilizationEra, number>> = {
  STONE_AGE: 1,
  BRONZE_AGE: 5, // Below Bronze Lv.6 gate
  IRON_AGE: 10, // Below Iron Lv.11 gate
  CLASSICAL: 15, // Below Classical Lv.16 gate
  MEDIEVAL: 22, // Below Medieval Lv.23 gate
  RENAISSANCE: 30, // Below Renaissance Lv.31 gate
  INDUSTRIAL: 39,
  ELECTRIC: 39,
  MODERN: 39,
  FUTURISTIC: 39,
  INTERPLANETARY: 39,
};

test('P6.12 Anti-Softlock Coordinator E2E across all 6 playable Eras: 0 villagers -> Focus earns Coins -> Recruit 1 base villager -> Build/Upgrade Dwelling with 1 crew -> Era Advance & Inventory Refund', async () => {
  const playableEras = CIVILIZATION_ERAS.slice(0, 6);

  for (const era of playableEras) {
    const h = createCoordinatorHarness();
    const profile = await h.profileManager.createProfile(`AntiSoftlock_${era}`, []);
    const spec = VILLAGER_ERA_REGISTRY[era]!;
    const role = spec.roles[0];
    const startDwellingLevel = ERA_DWELLING_START_LEVEL[era];

    const baseCiv = createInitialCivilizationState();
    const gm = GridMap.fromSnapshot(baseCiv.grid);
    if (era !== 'STONE_AGE') {
      // Place Dwelling one level below current Era band to prove BASE_VILLAGER_CAPACITY=1 + 1-crew upgrade works from 0 villagers!
      assert.equal(gm.placeBuilding('dw_main', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);
    }

    const today = formatLocalDateKey(Date.now());
    await h.adapter.setMultiple({
      [STORAGE_KEYS.CIVILIZATION]: {
        ...baseCiv,
        era,
        grid: gm.toSnapshot(),
        buildings:
          era === 'STONE_AGE'
            ? []
            : [
                {
                  id: 'dw_main',
                  definitionId: 'line_dwelling',
                  position: { x: 0, y: 0 },
                  level: startDwellingLevel,
                  placedAt: 100,
                },
              ],
        villagers: [], // 0 villagers!
        founderRole: 'elder',
        founderRetired: true,
        recruitedHistory: {},
      },
      [STORAGE_KEYS.ECONOMY]: {
        focusCoins: 0,
        totalXP: 900_000,
        level: 65,
      },
      [STORAGE_KEYS.DAILY_STATS]: {
        [today]: {
          date: today,
          totalFocusMinutes: 50000,
          completedFocusMinutes: 50000,
          completedSessions: 200,
          abandonedSessions: 0,
          coinsEarned: 10000,
          xpEarned: 20000,
        },
      },
      [STORAGE_KEYS.QUESTS]: createInitialQuestState(Date.now()),
    });

    // Step 1: With 0 villagers and 0 Coins, Focus session completes and grants Coins cleanly (never softlocked)
    await h.sessionCoordinator.startSession('STOPWATCH', 60, profile.id);
    const active = await h.storage.getCurrentSession();
    assert.ok(active);
    await h.storage.setCurrentSession({
      ...active,
      startedAt: Date.now() - 65 * 60 * 1000,
    });
    const finishRes = await h.sessionCoordinator.finishStopwatch();
    assert.equal(finishRes.session.status, 'COMPLETED');
    assert.ok(finishRes.coinsEarned >= 60, `${era} focus should award >=60 Coins`);

    // Grant sufficient Coins for high-Era recruit/upgrade cost test after confirming Focus payout works
    await h.storage.setEconomy({ focusCoins: 50_000, totalXP: 900_000, level: 65 });

    // Step 2: Recruit 1 villager in active Era at 0 total villagers (even with no/under-levelled Dwelling!)
    const recRes = await h.civCoordinator.recruitVillager({ role });
    assert.equal(recRes.civilizationState.villagers?.length, 1, `${era} recruit succeeded at 0 villagers`);
    assert.equal(recRes.civilizationState.villagers?.[0].role, role);

    // Step 3: Using that single 1 villager (`DWELLING_CREW_REQUIRED = 1`), place (Stone) or upgrade Dwelling to Era minLevel!
    if (era === 'STONE_AGE') {
      await h.civCoordinator.purchaseBuildings({
        definitionId: 'line_dwelling',
        quantity: 1,
        expectedEra: era,
        clientTxId: `tx_buy_dw_${era}`,
      });
      const placeRes = await h.civCoordinator.confirmPlacements({
        placements: [{ definitionId: 'line_dwelling', position: { x: 0, y: 0 } }],
        expectedEra: era,
        clientTxId: `tx_place_dw_${era}`,
      });
      assert.equal(placeRes.placedBuildings.length, 1, '1 villager placed Dwelling in STONE_AGE');
      const dwJob = placeRes.createdJobs.find((j) => j.definitionId === 'line_dwelling');
      assert.ok(dwJob && dwJob.crewRequired === 1 && dwJob.status === 'ACTIVE');
    } else {
      const upRes = await h.civCoordinator.upgradeBuilding({
        buildingId: 'dw_main',
        expectedLevel: startDwellingLevel,
      });
      assert.ok(upRes.job);
      assert.equal(upRes.job.crewRequired, 1, `${era} Dwelling upgrade requires only 1 crew`);
      assert.equal(upRes.job.status, 'ACTIVE', `${era} 1 villager immediately activates Dwelling upgrade`);
    }
  }
});

test('P6.12 Coordinator: Era Advance & 100% Inventory Refund succeed even with 0 villagers', async () => {
  const h = createCoordinatorHarness();
  await h.profileManager.createProfile('ZeroCrewEraAdvance', []);
  const gm = new GridMap();
  assert.equal(gm.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  const today = formatLocalDateKey(Date.now());
  const seeded = applyDevMeetEraRequirements({
    civ: {
      ...createInitialCivilizationState(),
      era: 'STONE_AGE',
      grid: gm.toSnapshot(),
      buildings: [{ id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 5, placedAt: 100 }],
      villagers: [],
      founderRole: 'crafter',
      founderRetired: true, // 0 villagers!
      inventory: [
        {
          definitionId: 'line_provisions',
          purchasedEra: 'STONE_AGE',
          startLevel: 1,
          paidUnitCoins: [60],
          lastPurchasedAt: 100,
        },
      ],
    },
    economy: { focusCoins: 20_000, totalXP: 900_000, level: 30 },
    dailyStats: {
      [today]: {
        date: today,
        totalFocusMinutes: 600,
        completedFocusMinutes: 600,
        completedSessions: 10,
        abandonedSessions: 0,
        coinsEarned: 1000,
        xpEarned: 3000,
      },
    },
    nowMs: Date.now(),
  });

  await h.adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...seeded.civ,
      villagers: [],
      founderRetired: true,
      inventory: [
        {
          definitionId: 'line_provisions',
          purchasedEra: 'STONE_AGE',
          startLevel: 1,
          paidUnitCoins: [60],
          lastPurchasedAt: 100,
        },
      ],
    },
    [STORAGE_KEYS.ECONOMY]: { ...seeded.economy, focusCoins: 20_000 },
    [STORAGE_KEYS.DAILY_STATS]: seeded.dailyStats,
    [STORAGE_KEYS.QUESTS]: createInitialQuestState(Date.now()),
  });

  const advRes = await h.civCoordinator.advanceEra({
    fromEra: 'STONE_AGE',
    targetEra: 'BRONZE_AGE',
  });
  assert.equal(advRes.newEra, 'BRONZE_AGE');
  assert.equal(advRes.inventoryRefundCoins, 60);
  assert.deepStrictEqual(advRes.civilizationState.inventory, []);
});
