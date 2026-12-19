import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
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
import {
  ERA_ADVANCE_ENABLED,
  resolveDefaultEraAdvanceEnabled,
} from '../../src/core/civilization/constants.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { applyEraAdvance } from '../../src/core/civilization/eraRules.ts';
import { applyDevMeetEraRequirements } from '../../src/dev/devStateHelpers.ts';
import { AppError } from '../../src/types/errors.ts';
import { MigrationRunner } from '../../src/storage/migrations/migrationRunner.ts';
import { computeAwardMetrics } from '../../src/core/awards/awardsEngine.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { withEraFlagMatrix } from '../helpers/eraFlagMatrix.ts';
import type { IStorageAdapter } from '../../src/storage/storageInterface.ts';
import type { PlayerEconomy } from '../../src/types/economy.ts';
import type { DailyStatRecord } from '../../src/types/storageSchema.ts';
import {
  getEraAdvanceStatusClient,
  advanceEraClient,
  seedMockCivilizationForTest,
} from '../../src/ui/services/extensionClient.ts';

function buildEligibleStoneFixture(coins = 1550) {
  const baseCiv = {
    ...createInitialCivilizationState(),
    founderRole: 'crafter' as const,
  };
  const seeded = applyDevMeetEraRequirements({
    civ: baseCiv,
    economy: { focusCoins: 0, totalXP: 0, level: 1 },
    dailyStats: {},
    nowMs: 1_760_000_000_000,
  });
  return {
    civ: seeded.civ,
    economy: {
      ...seeded.economy,
      focusCoins: coins,
    } satisfies PlayerEconomy,
    dailyStats: seeded.dailyStats,
  };
}

function createHarness(
  adapter: IStorageAdapter,
  options?: { allowEraAdvance?: boolean }
) {
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const blocking = new BlockingCoordinator(new MockDNRAdapter());
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    blocking
  );
  const civCoordinator = new CivilizationCoordinator(storage, options);
  const handler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    civCoordinator
  );
  return { storage, civCoordinator, handler };
}

test('5C-3 B1: ERA_ADVANCE_ENABLED defaults to true (P8.18 beta capped at CLASSICAL) and vite config exposes QA uncapped switch', () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);
  assert.equal(resolveDefaultEraAdvanceEnabled(), true);

  const viteConfig = fs.readFileSync(
    path.resolve(import.meta.dirname, '../../vite.config.ts'),
    'utf8'
  );
  assert.ok(viteConfig.includes('__FQ_ERA_ADVANCE_ENABLED__'));
  assert.ok(viteConfig.includes("process.env.VITE_ERA_ADVANCE === 'true'"));

  const manifest = JSON.parse(
    fs.readFileSync(
      path.resolve(import.meta.dirname, '../../public/manifest.json'),
      'utf8'
    )
  ) as { permissions?: string[] };
  assert.deepStrictEqual(manifest.permissions, [
    'storage',
    'alarms',
    'notifications',
    'declarativeNetRequest',
    'offscreen',
  ]);
});

test('5C-3 B2: Flag matrix verifies coordinator & simulator behavior under both false and true', async () => {
  await withEraFlagMatrix(async ({ flag, createCoordinator }) => {
    const adapter = new MemoryStorageAdapter();
    const fixture = buildEligibleStoneFixture(1700);
    await adapter.setMultiple({
      [STORAGE_KEYS.CIVILIZATION]: fixture.civ,
      [STORAGE_KEYS.ECONOMY]: fixture.economy,
      [STORAGE_KEYS.DAILY_STATS]: fixture.dailyStats,
    });

    const coordinator = createCoordinator(adapter);
    const status = await coordinator.getEraAdvanceStatus();
    assert.equal(status.enabled, flag);
    assert.equal(status.currentEra, 'STONE_AGE');
    assert.equal(status.nextEra, 'BRONZE_AGE');
    assert.equal(status.eligible, true);

    if (!flag) {
      await assert.rejects(
        () => coordinator.advanceEra({ fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' }),
        (err: unknown) => err instanceof AppError && err.code === 'ERA_ADVANCE_DISABLED'
      );
      const simRes = await advanceEraClient({
        fromEra: 'STONE_AGE',
        targetEra: 'BRONZE_AGE',
      });
      assert.equal(simRes.success, false);
      assert.equal(simRes.errorCode, 'ERA_ADVANCE_DISABLED');
    } else {
      const adv = await coordinator.advanceEra({
        fromEra: 'STONE_AGE',
        targetEra: 'BRONZE_AGE',
      });
      assert.equal(adv.newEra, 'BRONZE_AGE');
      assert.equal(adv.economy.focusCoins, 150);

      seedMockCivilizationForTest(fixture.civ, fixture.economy);
      const simStatus = await getEraAdvanceStatusClient();
      assert.equal(simStatus.data?.enabled, true);
    }
  });
});

test('5C-3 B3: Concurrent advanceEra + placeBuilding are serialized via StorageMutex without double-spending Coins', async () => {
  const adapter = new MemoryStorageAdapter();
  const { storage, civCoordinator } = createHarness(adapter, { allowEraAdvance: true });
  // Give 1551.5 Coins: advancing costs 1550 -> leaves 1.5 Coins, which is < 2 (line_hearth).
  // Or if line_hearth places first (costs 2) -> leaves 1549.5 < 1550 -> advanceEra must reject!
  const fixture = buildEligibleStoneFixture(1551.5);
  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: fixture.civ,
    [STORAGE_KEYS.ECONOMY]: fixture.economy,
    [STORAGE_KEYS.DAILY_STATS]: fixture.dailyStats,
  });

  // Find a valid empty 1x1 cell inside chunk (0,0)
  const occupied = new Set<string>();
  for (const b of fixture.civ.buildings) {
    occupied.add(`${b.position.x},${b.position.y}`);
  }
  let targetPos = { x: 0, y: 0 };
  outer: for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      if (!occupied.has(`${x},${y}`)) {
        targetPos = { x, y };
        break outer;
      }
    }
  }

  const [advOutcome, placeOutcome] = await Promise.all([
    civCoordinator
      .advanceEra({ fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' })
      .then((data) => ({ ok: true as const, data }))
      .catch((err: unknown) => ({ ok: false as const, err })),
    civCoordinator
      .placeBuilding({
        buildingDefinitionId: 'line_hearth',
        position: targetPos,
      })
      .then((data) => ({ ok: true as const, data }))
      .catch((err: unknown) => ({ ok: false as const, err })),
  ]);

  // Exactly one succeeds and total balance never drops below 0
  assert.notEqual(advOutcome.ok, placeOutcome.ok);
  const finalEconomy = await storage.getEconomy();
  const finalCiv = await storage.getCivilizationState();
  assert.ok(finalEconomy.focusCoins >= 0);
  if (advOutcome.ok) {
    assert.equal(finalCiv?.era, 'BRONZE_AGE');
    assert.equal(finalEconomy.focusCoins, 1.5);
  } else {
    assert.equal(finalCiv?.era, 'STONE_AGE');
    assert.equal(finalEconomy.focusCoins, 1549.5);
  }
});

test('5C-3 B4 ("Duong lui"): Turning flag OFF while save is already BRONZE_AGE preserves all unlocked content and blocks only new advances', async () => {
  const adapter = new MemoryStorageAdapter();
  const { storage, civCoordinator, handler } = createHarness(adapter, {
    allowEraAdvance: false,
  });

  const stoneFixture = buildEligibleStoneFixture(2500);
  const bronzeCiv = applyEraAdvance(stoneFixture.civ, 'STONE_AGE', 'BRONZE_AGE');
  const firstStatKey = Object.keys(stoneFixture.dailyStats)[0];
  const bronzeDailyStats = {
    ...stoneFixture.dailyStats,
    [firstStatKey]: {
      ...stoneFixture.dailyStats[firstStatKey],
      totalFocusMinutes: 600,
      completedFocusMinutes: 600,
    },
  };

  const { GridMap } = await import('../../src/core/civilization/gridMap.ts');
  const tempGrid = GridMap.fromSnapshot(bronzeCiv.grid);
  const bBounds = tempGrid.getBoundingBox();
  let dwellingPos = { x: 0, y: 0 };
  outerDwelling: for (let y = bBounds.minY; y <= bBounds.maxY - 2; y += 1) {
    for (let x = bBounds.minX; x <= bBounds.maxX - 2; x += 1) {
      if (tempGrid.canPlaceBuilding({ x, y }, { width: 3, height: 3 }).isValid) {
        dwellingPos = { x, y };
        break outerDwelling;
      }
    }
  }
  const dwellingId = 'bld_bronze_dwelling_rollback';
  tempGrid.placeBuilding(dwellingId, dwellingPos, { width: 3, height: 3 });

  let provPos = { x: 0, y: 0 };
  outerMarket: for (let y = bBounds.minY; y <= bBounds.maxY - 1; y += 1) {
    for (let x = bBounds.minX; x <= bBounds.maxX - 1; x += 1) {
      if (tempGrid.canPlaceBuilding({ x, y }, { width: 2, height: 2 }).isValid) {
        provPos = { x, y };
        break outerMarket;
      }
    }
  }
  const provId = 'bld_bronze_prov_rollback';
  tempGrid.placeBuilding(provId, provPos, { width: 2, height: 2 });
  const bronzeCivWithProv = {
    ...bronzeCiv,
    // Ensure 3 crew (1 founder + 2 Stone villagers sheltered in line_dwelling) so Bronze 3-crew Workshop can be placed
    villagers: [
      ...(bronzeCiv.villagers ?? []),
      { id: 'sv_rb_1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 10 },
      { id: 'sv_rb_2', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 11 },
    ],
    grid: tempGrid.toSnapshot(),
    buildings: [
      ...bronzeCiv.buildings,
      {
        id: dwellingId,
        definitionId: 'line_dwelling',
        position: dwellingPos,
        level: 1,
        placedAt: 1_759_999_999_000,
      },
      {
        id: provId,
        definitionId: 'line_provisions',
        position: provPos,
        level: 6,
        placedAt: 1_760_000_000_000,
      },
    ],
  };

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: bronzeCivWithProv,
    [STORAGE_KEYS.ECONOMY]: {
      ...stoneFixture.economy,
      totalXP: Math.max(stoneFixture.economy.totalXP, 10_000),
      level: 12,
      focusCoins: 2000,
    },
    [STORAGE_KEYS.DAILY_STATS]: bronzeDailyStats,
  });

  // 1. State loads intact at BRONZE_AGE
  const loaded = await civCoordinator.getCivilizationState();
  assert.equal(loaded.era, 'BRONZE_AGE');

  // 2. Can place Bronze buildings while flag is OFF (find valid unlocked 3x2 slot via GridMap)
  const gridMap = GridMap.fromSnapshot(loaded.grid);
  const bounds = gridMap.getBoundingBox();
  let workshopPos = { x: 0, y: 0 };
  outerWorkshop: for (let y = bounds.minY; y <= bounds.maxY - 1; y += 1) {
    for (let x = bounds.minX; x <= bounds.maxX - 2; x += 1) {
      if (gridMap.canPlaceBuilding({ x, y }, { width: 3, height: 2 }).isValid) {
        workshopPos = { x, y };
        break outerWorkshop;
      }
    }
  }
  const bronzePlace = await handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: {
      buildingDefinitionId: 'line_workshop',
      position: workshopPos,
    },
  });
  assert.equal(bronzePlace.success, true, bronzePlace.error);

  // 3. Can upgrade Bronze Provisions Lv.6 -> Lv.7 while flag is OFF
  const upgradeRes = await handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: {
      buildingId: provId,
      expectedLevel: 6,
    },
  });
  assert.equal(upgradeRes.success, true, upgradeRes.error);

  // 4. Era status reports enabled=false cleanly without crashing
  const eraStatus = await handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  assert.equal(eraStatus.success, true);
  assert.equal((eraStatus.data as { enabled: boolean; currentEra: string }).enabled, false);
  assert.equal((eraStatus.data as { currentEra: string }).currentEra, 'BRONZE_AGE');

  // 5. Only a new ADVANCE_ERA attempt is blocked
  const blockedAdvance = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'BRONZE_AGE', targetEra: 'IRON_AGE' },
  });
  assert.equal(blockedAdvance.success, false);
  assert.equal(blockedAdvance.errorCode, 'ERA_ADVANCE_DISABLED');

  const persistedCiv = await storage.getCivilizationState();
  assert.equal(persistedCiv?.era, 'BRONZE_AGE');
});

test('5C-3 B3: Legacy v1 -> v7 migration preserves Stone save and awardsEngine reads bronzeVillagers cleanly', async () => {
  const adapter = new MemoryStorageAdapter();
  const legacyStoneSave = {
    schemaVersion: 1,
    focusCoins: 180,
    totalXP: 400,
    level: 4,
    profiles: [
      {
        id: 'default',
        name: 'Deep Work',
        blockedDomains: ['youtube.com'],
        isDefault: true,
        createdAt: 1700000000000,
      },
    ],
    activeProfileId: 'default',
    dailyStats: {
      '2025-10-01': {
        date: '2025-10-01',
        totalFocusMinutes: 600,
        completedSessions: 10,
        abandonedSessions: 0,
        coinsEarned: 180,
        xpEarned: 400,
      },
    },
  };
  await adapter.setMultiple(legacyStoneSave);
  await new MigrationRunner(adapter).runMigrations();

  const migratedCiv = (await adapter.get(STORAGE_KEYS.CIVILIZATION)) as
    | ReturnType<typeof createInitialCivilizationState>
    | undefined;
  assert.ok(migratedCiv);
  assert.equal(migratedCiv.era, 'STONE_AGE');

  const metrics = computeAwardMetrics(
    {
      economy: { focusCoins: 180, totalXP: 400, level: 4 },
      dailyStats: legacyStoneSave.dailyStats,
      quests: createInitialQuestState(1_760_000_000_000),
      civilization: {
        ...migratedCiv,
        villagers: [
          ...(migratedCiv.villagers ?? []),
          { id: 'bv_1', era: 'BRONZE_AGE', role: 'merchant', recruitedAt: 1_760_000_000_000 },
        ],
      },
      todayDateKey: '2025-10-01',
      nowMs: 1_760_000_000_000,
    },
    createInitialAwardCounters()
  );
  // Tribe counts founder (if any) + unified villagers
  assert.equal(metrics.tribe, 1);
});
