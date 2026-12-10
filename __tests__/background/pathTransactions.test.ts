import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';
import {
  CivilizationState,
  createInitialCivilizationState,
  getInventoryCountByDefinition,
} from '../../src/core/civilization/civilizationState.ts';
import { PATH_ITEM_ID } from '../../src/core/civilization/buildingTypes.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { MAX_PATH_PURCHASE_BATCH_SIZE } from '../../src/core/civilization/inventoryAndShop.ts';
import { applyDevMeetEraRequirements } from '../../src/dev/devStateHelpers.ts';
import type { PlayerEconomy } from '../../src/types/economy.ts';
import type { DailyStatRecord } from '../../src/types/storageSchema.ts';
import type {
  AdvanceEraResponseData,
  ConfirmPlacementsResponseData,
  PurchaseBuildingsResponseData,
  RemovePathsResponseData,
} from '../../src/types/messages.ts';

async function setupPathTestEnv(opts?: {
  civ?: CivilizationState;
  coins?: number;
  dailyStats?: Record<string, DailyStatRecord>;
  allowEraAdvance?: boolean;
}) {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const civ = opts?.civ ?? {
    ...createInitialCivilizationState(),
    founderRole: 'crafter',
  };
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 12,
    [STORAGE_KEYS.ECONOMY]: {
      focusCoins: opts?.coins ?? 5000,
      totalXP: 25000,
      level: 20,
    } satisfies PlayerEconomy,
    [STORAGE_KEYS.CIVILIZATION]: civ,
    ...(opts?.dailyStats ? { [STORAGE_KEYS.DAILY_STATS]: opts.dailyStats } : {}),
  });

  const civCoordinator = new CivilizationCoordinator(
    storage,
    opts?.allowEraAdvance ? { allowEraAdvance: true } : undefined
  );
  await civCoordinator.ensureInitialized();

  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    new BlockingCoordinator(new MockDNRAdapter())
  );
  const handler = new MessageHandler(sessionCoordinator, profileManager, storage, civCoordinator);

  return { adapter, storage, civCoordinator, handler };
}

test('P7.9 Stone Age Path Lock & Era-scaled PURCHASE_BUILDINGS up to 200 batch limit with idempotency', async () => {
  // 1. Stone Age blocked cleanly with CIV_PATH_ERA_LOCKED
  const stoneEnv = await setupPathTestEnv({ coins: 500 });
  const stoneRes = await stoneEnv.handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: PATH_ITEM_ID,
      quantity: 5,
      expectedEra: 'STONE_AGE',
      clientTxId: 'tx_stone_path_lock',
    },
  });
  assert.equal(stoneRes.success, false);
  assert.equal(stoneRes.errorCode, 'CIV_PATH_ERA_LOCKED');
  const stoneEconomy = await stoneEnv.adapter.get<PlayerEconomy>(STORAGE_KEYS.ECONOMY);
  assert.equal(stoneEconomy?.focusCoins, 500, 'Stone Age rejection deducts 0 Coins');

  // 2. Bronze Age (2C), Iron Age (4C), Medieval (8C) + 200 max batch
  const bronzeCiv: CivilizationState = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE',
    founderRole: 'crafter',
  };
  const bronzeEnv = await setupPathTestEnv({ civ: bronzeCiv, coins: 1000 });

  // Over batch limit (> 200) fails cleanly
  const overMaxRes = await bronzeEnv.handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: PATH_ITEM_ID,
      quantity: MAX_PATH_PURCHASE_BATCH_SIZE + 1,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx_over_max_path',
    },
  });
  assert.equal(overMaxRes.success, false);
  assert.equal(overMaxRes.errorCode, 'CIV_INVALID_PURCHASE_PAYLOAD');

  // Buy exact 200 in Bronze = 400 Coins
  const maxBuyRes = (await bronzeEnv.handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: PATH_ITEM_ID,
      quantity: 200,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx_bronze_200',
    },
  })) as { success: boolean; data?: PurchaseBuildingsResponseData };
  assert.equal(maxBuyRes.success, true);
  assert.equal(maxBuyRes.data?.purchasedCount, 200);
  assert.equal(maxBuyRes.data?.totalCoinsSpent, 400);
  assert.equal(maxBuyRes.data?.economy.focusCoins, 600);
  assert.equal(maxBuyRes.data?.item.unitEras?.length, 200);
  assert.equal(maxBuyRes.data?.item.unitEras?.[0], 'BRONZE_AGE');

  // Idempotent replay with same clientTxId
  const replayRes = (await bronzeEnv.handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: PATH_ITEM_ID,
      quantity: 200,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx_bronze_200',
    },
  })) as { success: boolean; data?: PurchaseBuildingsResponseData };
  assert.equal(replayRes.success, true);
  assert.equal(replayRes.data?.purchasedCount, 0);
  assert.equal(replayRes.data?.totalCoinsSpent, 0);
  assert.equal(replayRes.data?.economy.focusCoins, 600);
});

test('P7.9 Atomic CONFIRM_PLACEMENTS for Paths & Buildings, Overwrite Return (0 Coin Refund), and REMOVE_PATHS', async () => {
  const base = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(base.grid);
  assert.equal(gm.placeBuilding('dw_iron', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  // Mixed FIFO inventory stack: 2 Bronze paths (2C each) + 2 Iron paths (4C each), plus 1 Hearth
  const civ: CivilizationState = {
    ...base,
    era: 'IRON_AGE',
    grid: gm.toSnapshot(),
    founderRole: 'crafter',
    buildings: [
      {
        id: 'dw_iron',
        definitionId: 'line_dwelling',
        position: { x: 0, y: 0 },
        level: 15,
        placedAt: 100,
      },
    ],
    villagers: [
      { id: 'iv_1', era: 'IRON_AGE', role: 'architect', recruitedAt: 200 },
      { id: 'iv_2', era: 'IRON_AGE', role: 'metallurgist', recruitedAt: 201 },
      { id: 'iv_3', era: 'IRON_AGE', role: 'broker', recruitedAt: 202 },
      { id: 'bv_4', era: 'BRONZE_AGE', role: 'merchant', recruitedAt: 203 },
    ],
    inventory: [
      {
        definitionId: PATH_ITEM_ID,
        purchasedEra: 'IRON_AGE',
        startLevel: 1,
        paidUnitCoins: [2, 2, 4, 4],
        unitEras: ['BRONZE_AGE', 'BRONZE_AGE', 'IRON_AGE', 'IRON_AGE'],
        lastPurchasedAt: 300,
      },
      {
        definitionId: 'line_hearth',
        purchasedEra: 'IRON_AGE',
        startLevel: 1,
        paidUnitCoins: [6],
        lastPurchasedAt: 300,
      },
    ],
  };

  const env = await setupPathTestEnv({ civ, coins: 900 });

  // 1. Atomic rollback test: if 1 path in batch hits building/locked cell, entire batch aborts
  const conflictRes = await env.handler.handleMessage({
    action: 'CONFIRM_PLACEMENTS',
    payload: {
      placements: [{ definitionId: 'line_hearth', position: { x: 5, y: 0 } }],
      paths: [
        { x: 4, y: 0 }, // valid
        { x: 0, y: 0 }, // overlaps dw_iron -> CONFLICT
      ],
      expectedEra: 'IRON_AGE',
      clientTxId: 'tx_confirm_fail_atomic',
    },
  });
  assert.equal(conflictRes.success, false);
  assert.equal(conflictRes.errorCode, 'CIV_BATCH_PLACEMENT_CONFLICT');
  const afterFailCiv = await env.adapter.get<CivilizationState>(STORAGE_KEYS.CIVILIZATION);
  assert.equal(afterFailCiv?.buildings.length, 1);
  assert.equal(afterFailCiv?.paths?.length, 0);
  assert.equal(getInventoryCountByDefinition(afterFailCiv?.inventory, PATH_ITEM_ID), 4);
  assert.equal(getInventoryCountByDefinition(afterFailCiv?.inventory, 'line_hearth'), 1);

  // 2. Confirm 3 Paths -> pops FIFO [BRONZE_AGE@2, BRONZE_AGE@2, IRON_AGE@4], 0s, 0 jobs
  const confirmPathsRes = (await env.handler.handleMessage({
    action: 'CONFIRM_PLACEMENTS',
    payload: {
      placements: [],
      paths: [
        { x: 4, y: 0 },
        { x: 4, y: 1 },
        { x: 5, y: 1 },
      ],
      expectedEra: 'IRON_AGE',
      clientTxId: 'tx_confirm_paths_only',
    },
  })) as { success: boolean; data?: ConfirmPlacementsResponseData };
  assert.equal(confirmPathsRes.success, true);
  assert.equal(confirmPathsRes.data?.placedPathsCount, 3);
  assert.equal(confirmPathsRes.data?.createdJobs.length, 0);
  assert.equal(confirmPathsRes.data?.civilizationState.paths?.length, 3);
  assert.equal(confirmPathsRes.data?.civilizationState.paths?.[0].era, 'BRONZE_AGE');
  assert.equal(confirmPathsRes.data?.civilizationState.paths?.[0].paidCoins, 2);
  assert.equal(confirmPathsRes.data?.civilizationState.paths?.[2].era, 'IRON_AGE');
  assert.equal(confirmPathsRes.data?.civilizationState.paths?.[2].paidCoins, 4);
  assert.equal(
    getInventoryCountByDefinition(confirmPathsRes.data?.civilizationState.inventory, PATH_ITEM_ID),
    1
  );

  // 3. Overwrite (4,0) [BRONZE_AGE@2] by placing Hearth over it -> returned to inventory with 0 Coin refund!
  const overwriteRes = (await env.handler.handleMessage({
    action: 'CONFIRM_PLACEMENTS',
    payload: {
      placements: [{ definitionId: 'line_hearth', position: { x: 4, y: 0 } }],
      expectedEra: 'IRON_AGE',
      clientTxId: 'tx_overwrite_path_with_building',
    },
  })) as { success: boolean; data?: ConfirmPlacementsResponseData };
  assert.equal(overwriteRes.success, true);
  assert.equal(overwriteRes.data?.overwrittenPathCount, 1);
  assert.equal(overwriteRes.data?.returnedPathCount, 1);
  assert.equal(overwriteRes.data?.civilizationState.paths?.length, 2);
  assert.equal(
    getInventoryCountByDefinition(overwriteRes.data?.civilizationState.inventory, PATH_ITEM_ID),
    2,
    'Overwritten path returns to Inventory'
  );
  const pathStackAfterOverwrite = overwriteRes.data?.civilizationState.inventory?.find(
    (s) => s.definitionId === PATH_ITEM_ID
  );
  assert.deepStrictEqual(pathStackAfterOverwrite?.paidUnitCoins, [4, 2]);
  assert.deepStrictEqual(pathStackAfterOverwrite?.unitEras, ['IRON_AGE', 'BRONZE_AGE']);
  const econAfterOverwrite = await env.adapter.get<PlayerEconomy>(STORAGE_KEYS.ECONOMY);
  assert.equal(econAfterOverwrite?.focusCoins, 900, 'Overwriting path gives 0 Coin refund');

  // 4. REMOVE_PATHS erases (4,1) & (5,1), returns 2 to Inventory with original Era & paidCoins, 0 Coin refund, supports idempotency
  const removeRes = (await env.handler.handleMessage({
    action: 'REMOVE_PATHS',
    payload: {
      coords: [
        { x: 4, y: 1 },
        { x: 5, y: 1 },
      ],
      expectedEra: 'IRON_AGE',
      clientTxId: 'tx_remove_two_paths',
    },
  })) as { success: boolean; data?: RemovePathsResponseData };
  assert.equal(removeRes.success, true);
  assert.equal(removeRes.data?.removedCount, 2);
  assert.equal(removeRes.data?.returnedPathCount, 2);
  assert.equal(removeRes.data?.civilizationState.paths?.length, 0);
  assert.equal(
    getInventoryCountByDefinition(removeRes.data?.civilizationState.inventory, PATH_ITEM_ID),
    4
  );
  const econAfterRemove = await env.adapter.get<PlayerEconomy>(STORAGE_KEYS.ECONOMY);
  assert.equal(econAfterRemove?.focusCoins, 900, 'REMOVE_PATHS gives 0 Coin refund');

  // Idempotent replay of REMOVE_PATHS
  const removeReplay = (await env.handler.handleMessage({
    action: 'REMOVE_PATHS',
    payload: {
      coords: [{ x: 4, y: 1 }],
      expectedEra: 'IRON_AGE',
      clientTxId: 'tx_remove_two_paths',
    },
  })) as { success: boolean; data?: RemovePathsResponseData };
  assert.equal(removeReplay.success, true);
  assert.equal(removeReplay.data?.removedCount, 0);
  assert.equal(
    getInventoryCountByDefinition(removeReplay.data?.civilizationState.inventory, PATH_ITEM_ID),
    4
  );
});

test('P7.9 Era Advance: unplaced Path inventory receives 100% Coin refund while placed Paths retain purchase Era style', async () => {
  const bronzeBase: CivilizationState = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE',
    founderRole: 'crafter',
  };
  const seeded = applyDevMeetEraRequirements({
    civ: bronzeBase,
    economy: { focusCoins: 50000, totalXP: 25000, level: 20 },
    dailyStats: {},
    targetEra: 'IRON_AGE',
    nowMs: 1_760_000_000_000,
  });
  const gm = GridMap.fromSnapshot(seeded.civ.grid);

  const civ: CivilizationState = {
    ...seeded.civ,
    grid: gm.toSnapshot(),
    paths: [
      { x: 6, y: 0, era: 'BRONZE_AGE', placedAt: 100, paidCoins: 2 },
      { x: 6, y: 1, era: 'BRONZE_AGE', placedAt: 101, paidCoins: 2 },
    ],
    inventory: [
      {
        definitionId: PATH_ITEM_ID,
        purchasedEra: 'BRONZE_AGE',
        startLevel: 1,
        paidUnitCoins: [2, 2, 2], // 6 Coins unplaced
        unitEras: ['BRONZE_AGE', 'BRONZE_AGE', 'BRONZE_AGE'],
        lastPurchasedAt: 200,
      },
    ],
  };

  const env = await setupPathTestEnv({
    civ,
    coins: 50000,
    dailyStats: seeded.dailyStats,
    allowEraAdvance: true,
  });

  const advanceRes = (await env.handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: {
      fromEra: 'BRONZE_AGE',
      targetEra: 'IRON_AGE',
    },
  })) as { success: boolean; data?: AdvanceEraResponseData };

  assert.equal(advanceRes.success, true);
  assert.equal(advanceRes.data?.newEra, 'IRON_AGE');
  assert.equal(advanceRes.data?.inventoryRefundCoins, 6, 'Unplaced Path stack refunded 100% (3 x 2C)');
  assert.equal(advanceRes.data?.refundedItemCount, 3);
  assert.equal(
    getInventoryCountByDefinition(advanceRes.data?.civilizationState.inventory, PATH_ITEM_ID),
    0
  );
  // Placed Bronze paths stay on the map with original BRONZE_AGE visual style!
  assert.equal(advanceRes.data?.civilizationState.paths?.length, 2);
  assert.equal(advanceRes.data?.civilizationState.paths?.[0].era, 'BRONZE_AGE');
  assert.equal(advanceRes.data?.civilizationState.paths?.[1].era, 'BRONZE_AGE');
});
