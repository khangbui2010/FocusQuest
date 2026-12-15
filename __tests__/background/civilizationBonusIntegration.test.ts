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
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { getLocalDateKey } from '../../src/core/utils/dateUtils.ts';

const EPSILON = 1e-9;

function createCivilizationBonusHarness() {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = new MockDNRAdapter();
  const blockingCoordinator = new BlockingCoordinator(dnr);

  const civilizationCoordinator = new CivilizationCoordinator(storage);

  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blockingCoordinator,
    () => civilizationCoordinator.getActiveCoinBonuses(),
    undefined,
    undefined,
    (civState) => {
      civilizationCoordinator.refreshCachedBonuses(civState);
    }
  );

  const handler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    civilizationCoordinator
  );

  return {
    adapter,
    storage,
    profileManager,
    sessionCoordinator,
    civilizationCoordinator,
    handler,
    async setupPlayerWithCoinsAndMinutes(
      coins = 500,
      minutes = 200,
      level = 3,
      initialXP = 500,
      seedCrew = true
    ) {
      await storage.setEconomy({
        focusCoins: coins,
        totalXP: initialXP,
        level,
      });
      const today = getLocalDateKey();
      await storage.setDailyStats({
        [today]: {
          date: today,
          totalFocusMinutes: minutes,
          completedSessions: 2,
          abandonedSessions: 0,
          coinsEarned: 100,
          xpEarned: 200,
        },
      });
      if (seedCrew) {
        const initCiv = createInitialCivilizationState();
        const gm = GridMap.fromSnapshot(initCiv.grid);
        gm.placeBuilding('cave_seed', { x: 5, y: 0 }, { width: 3, height: 3 });
        await storage.setCivilizationState({
          ...initCiv,
          grid: gm.toSnapshot(),
          buildings: [
            {
              id: 'cave_seed',
              definitionId: 'line_dwelling',
              position: { x: 5, y: 0 },
              level: 1,
              placedAt: 1,
            },
          ],
          villagers: [{ id: 'v_seed', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 1 }],
          founderRole: 'woodworker',
        });
      }
    },
  };
}

test('Civilization Bonus Integration: Base session produces standard rewards with zero buildings', async () => {
  const h = createCivilizationBonusHarness();
  await h.setupPlayerWithCoinsAndMinutes(0, 0, 1, 0);
  const profile = await h.profileManager.createProfile('Test Profile', []);

  await h.sessionCoordinator.startSession('COUNTDOWN', 25, profile.id);
  await h.sessionCoordinator.completeCountdown();

  // 25 mins * 1.5 rate = 37.5 Coins, XP: 25 * 5 = 125
  const economy = await h.storage.getEconomy();
  assert.ok(Math.abs(economy.focusCoins - 37.5) < EPSILON, `expected 37.5, got ${economy.focusCoins}`);
  assert.strictEqual(economy.totalXP, 125);
});

test('Civilization Bonus Integration: Active economy building boosts session coin rewards additively after completion', async () => {
  const h = createCivilizationBonusHarness();
  await h.setupPlayerWithCoinsAndMinutes(200, 200, 2);
  const profile = await h.profileManager.createProfile('Test Profile', []);

  // Construct Provisions (+6.5% additive coins at Lv.1, 10m build, costs 8)
  const placeResp = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: {
      buildingDefinitionId: 'line_provisions', // costs 8
      position: { x: 2, y: 2 },
    },
  });
  assert.strictEqual(placeResp.success, true);

  // Under construction -> 0 CoinBonus until construction completes
  assert.strictEqual(h.civilizationCoordinator.getActiveCoinBonuses().length, 0);
  const economyBefore = await h.storage.getEconomy();
  assert.strictEqual(economyBefore.focusCoins, 192);

  // Complete a 60-minute Focus session to finish construction
  await h.sessionCoordinator.startSession('COUNTDOWN', 60, profile.id);
  await h.sessionCoordinator.completeCountdown();
  await h.sessionCoordinator.resetSession();

  assert.strictEqual(h.civilizationCoordinator.getActiveCoinBonuses().length, 1);
  const economyReady = await h.storage.getEconomy();
  const coinsReady = economyReady.focusCoins;
  const xpBefore = economyReady.totalXP;

  // Run 25-minute countdown session with active Provisions (+6.5%)
  // 25 * 1.5 * 1.065 = 39.9375 Coins, +125 XP
  await h.sessionCoordinator.startSession('COUNTDOWN', 25, profile.id);
  await h.sessionCoordinator.completeCountdown();

  const economyAfter = await h.storage.getEconomy();
  assert.ok(
    Math.abs(economyAfter.focusCoins - (coinsReady + 39.9375)) < EPSILON,
    `expected ${coinsReady + 39.9375}, got ${economyAfter.focusCoins}`
  );
  assert.strictEqual(economyAfter.totalXP - xpBefore, 125);
});

test('Civilization Bonus Integration: Decorative and Focus Support buildings do not affect coin rewards', async () => {
  const h = createCivilizationBonusHarness();
  await h.setupPlayerWithCoinsAndMinutes(300, 200, 2, 500, false);
  const profile = await h.profileManager.createProfile('Test Profile', []);
  await h.storage.updateCivilizationState((c) => ({ ...c, founderRole: 'woodworker' }));

  // Place Hearth & Dwelling
  await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: {
      buildingDefinitionId: 'line_hearth',
      position: { x: 0, y: 0 },
    },
  });
  await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: {
      buildingDefinitionId: 'line_dwelling',
      position: { x: 5, y: 5 },
    },
  });

  // Finish Cave construction (60m)
  await h.sessionCoordinator.startSession('COUNTDOWN', 60, profile.id);
  await h.sessionCoordinator.completeCountdown();
  await h.sessionCoordinator.resetSession();

  const econBefore = await h.storage.getEconomy();
  const coinsBefore = econBefore.focusCoins;

  // Run 20-min session: 20 * 1.5 = 30.0 Coins
  await h.sessionCoordinator.startSession('COUNTDOWN', 20, profile.id);
  await h.sessionCoordinator.completeCountdown();

  const econAfter = await h.storage.getEconomy();
  const earnedCoins = econAfter.focusCoins - coinsBefore;
  assert.ok(Math.abs(earnedCoins - 30.0) < EPSILON, `expected 30.0, got ${earnedCoins}`);
});

test('Civilization Bonus Integration: Multiple economy buildings stack additively', async () => {
  const h = createCivilizationBonusHarness();
  await h.setupPlayerWithCoinsAndMinutes(500, 300, 3);
  const profile = await h.profileManager.createProfile('Test Profile', []);

  // Place 2 Provisions (+6.5% + +6.5% = +13%, 10m each)
  await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: {
      buildingDefinitionId: 'line_provisions',
      position: { x: 0, y: 0 },
    },
  });
  await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: {
      buildingDefinitionId: 'line_provisions',
      position: { x: 4, y: 4 },
    },
  });

  // Complete 25m session to finish both queued 10m constructions
  await h.sessionCoordinator.startSession('COUNTDOWN', 25, profile.id);
  await h.sessionCoordinator.completeCountdown();
  await h.sessionCoordinator.resetSession();

  const econBefore = await h.storage.getEconomy();
  const coinsBefore = econBefore.focusCoins;

  // Run 25-min session:
  // Base: 25 * 1.5 = 37.5
  // Multiplier: 1.0 + 0.065 + 0.065 = 1.13
  // Earned: 37.5 * 1.13 = 42.375 Coins
  await h.sessionCoordinator.startSession('COUNTDOWN', 25, profile.id);
  await h.sessionCoordinator.completeCountdown();

  const econAfter = await h.storage.getEconomy();
  const earnedCoins = econAfter.focusCoins - coinsBefore;
  assert.ok(Math.abs(earnedCoins - 42.375) < EPSILON, `expected 42.375, got ${earnedCoins}`);
});

test('Civilization Bonus Integration: Removing building immediately revokes its CoinBonus', async () => {
  const h = createCivilizationBonusHarness();
  await h.setupPlayerWithCoinsAndMinutes(200, 200, 2);
  const profile = await h.profileManager.createProfile('Test Profile', []);

  // Place Provisions (+6.5%, 10m) and complete 15m Focus session to finish it
  const placeResp = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: {
      buildingDefinitionId: 'line_provisions',
      position: { x: 0, y: 0 },
    },
  });
  const buildingId = (placeResp.data as { building: { id: string } }).building.id;
  assert.strictEqual(h.civilizationCoordinator.getActiveCoinBonuses().length, 0);

  await h.sessionCoordinator.startSession('COUNTDOWN', 15, profile.id);
  await h.sessionCoordinator.completeCountdown();
  await h.sessionCoordinator.resetSession();

  // Verify provider has bonus once construction finished
  assert.strictEqual(h.civilizationCoordinator.getActiveCoinBonuses().length, 1);

  // Remove building
  await h.handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: buildingId },
  });

  // Verify provider has 0 bonuses
  assert.strictEqual(h.civilizationCoordinator.getActiveCoinBonuses().length, 0);

  const econBefore = await h.storage.getEconomy();
  const coinsBefore = econBefore.focusCoins;

  // Run 25-min session -> Standard 37.5 Coins without bonus
  await h.sessionCoordinator.startSession('COUNTDOWN', 25, profile.id);
  await h.sessionCoordinator.completeCountdown();

  const econAfter = await h.storage.getEconomy();
  const earned = econAfter.focusCoins - coinsBefore;
  assert.ok(Math.abs(earned - 37.5) < EPSILON, `expected 37.5, got ${earned}`);
});
