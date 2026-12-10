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
import {
  PATH_CONN_E,
  PATH_CONN_N,
  PATH_CONN_S,
  PATH_CONN_W,
} from '../../src/core/civilization/pathRules.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { MAX_PATH_PURCHASE_BATCH_SIZE } from '../../src/core/civilization/inventoryAndShop.ts';
import { applyDevMeetEraRequirements } from '../../src/dev/devStateHelpers.ts';
import {
  confirmPlacementsClient,
  removePathsClient,
  seedMockCivilizationForTest,
  updatePathConnectionsClient,
} from '../../src/ui/services/extensionClient.ts';
import type { PlayerEconomy } from '../../src/types/economy.ts';
import type { DailyStatRecord } from '../../src/types/storageSchema.ts';
import type {
  AdvanceEraResponseData,
  ConfirmPlacementsResponseData,
  PurchaseBuildingsResponseData,
  RemovePathsResponseData,
  UpdatePathConnectionsResponseData,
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
    [STORAGE_KEYS.SCHEMA_VERSION]: 13,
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
        { x: 4, y: 0, conn: PATH_CONN_S }, // valid
        { x: 0, y: 0, conn: 0 }, // overlaps dw_iron -> CONFLICT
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
        { x: 4, y: 0, conn: PATH_CONN_S },
        { x: 4, y: 1, conn: PATH_CONN_N | PATH_CONN_E },
        { x: 5, y: 1, conn: PATH_CONN_W },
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
  // Decision #6: overwriting (4,0) clears conn/blocked pointing N from (4,1)
  const tile41AfterOverwrite = overwriteRes.data?.civilizationState.paths?.find(
    (p) => p.x === 4 && p.y === 1
  );
  assert.equal(tile41AfterOverwrite?.conn, PATH_CONN_E);
  assert.equal(tile41AfterOverwrite?.blocked ?? 0, 0);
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
      { x: 6, y: 0, era: 'BRONZE_AGE', placedAt: 100, paidCoins: 2, conn: PATH_CONN_S, blocked: PATH_CONN_W },
      { x: 6, y: 1, era: 'BRONZE_AGE', placedAt: 101, paidCoins: 2, conn: PATH_CONN_N },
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
  // Placed Bronze paths stay on the map with original BRONZE_AGE visual style and rail conn/blocked!
  assert.equal(advanceRes.data?.civilizationState.paths?.length, 2);
  assert.equal(advanceRes.data?.civilizationState.paths?.[0].era, 'BRONZE_AGE');
  assert.equal(advanceRes.data?.civilizationState.paths?.[0].conn, PATH_CONN_S);
  assert.equal(advanceRes.data?.civilizationState.paths?.[1].era, 'BRONZE_AGE');
  assert.equal(advanceRes.data?.civilizationState.paths?.[1].conn, PATH_CONN_N);
});

test('P7.9d Rail Transactions: UPDATE_PATH_CONNECTIONS (cut/link, idempotency, atomic rollback), Confirm neighbor merge, Decision #6 clear & SW/Client parity', async () => {
  const base = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(base.grid);

  const buildInitialCiv = (): CivilizationState => ({
    ...base,
    era: 'BRONZE_AGE',
    founderRole: 'crafter',
    grid: gm.toSnapshot(),
    inventory: [
      {
        definitionId: PATH_ITEM_ID,
        purchasedEra: 'BRONZE_AGE',
        startLevel: 1,
        paidUnitCoins: [2, 2, 2],
        unitEras: ['BRONZE_AGE', 'BRONZE_AGE', 'BRONZE_AGE'],
        lastPurchasedAt: 100,
      },
    ],
    // Placed 2-tile vertical road (3,1)-(3,2) + parallel adjacent (4,1)-(4,2) cut along horizontal axis
    paths: [
      { x: 3, y: 1, era: 'BRONZE_AGE', placedAt: 10, paidCoins: 2, conn: PATH_CONN_S },
      { x: 3, y: 2, era: 'BRONZE_AGE', placedAt: 11, paidCoins: 2, conn: PATH_CONN_N },
      { x: 4, y: 1, era: 'BRONZE_AGE', placedAt: 12, paidCoins: 2, conn: PATH_CONN_S },
      { x: 4, y: 2, era: 'BRONZE_AGE', placedAt: 13, paidCoins: 2, conn: PATH_CONN_N },
    ],
  });

  const env = await setupPathTestEnv({ civ: buildInitialCiv(), coins: 500 });
  seedMockCivilizationForTest(buildInitialCiv(), { focusCoins: 500 });

  // 1. Link (3,1) <-> (4,1) via UPDATE_PATH_CONNECTIONS on SW and Client simulator (parity)
  const linkPayload = {
    edges: [{ coordA: { x: 3, y: 1 }, coordB: { x: 4, y: 1 }, connected: true }],
    expectedEra: 'BRONZE_AGE' as const,
    clientTxId: 'tx_link_31_41',
  };
  const swLink = (await env.handler.handleMessage({
    action: 'UPDATE_PATH_CONNECTIONS',
    payload: linkPayload,
  })) as { success: boolean; data?: UpdatePathConnectionsResponseData };
  const clientLink = await updatePathConnectionsClient(linkPayload);

  assert.equal(swLink.success, true);
  assert.equal(clientLink.success, true);
  assert.equal(swLink.data?.updatedEdgeCount, 1);
  assert.equal(clientLink.data?.updatedEdgeCount, 1);
  assert.equal(swLink.data?.updatedTileCount, 2);
  assert.equal(clientLink.data?.updatedTileCount, 2);
  assert.deepStrictEqual(
    swLink.data?.civilizationState.paths?.map((p) => ({ x: p.x, y: p.y, conn: p.conn, blocked: p.blocked ?? 0 })),
    clientLink.data?.civilizationState.paths?.map((p) => ({ x: p.x, y: p.y, conn: p.conn, blocked: p.blocked ?? 0 }))
  );

  // 2. Cut (3,1) <-> (4,1) sets blocked symmetrically; replay with same clientTxId is idempotent no-op
  const cutPayload = {
    edges: [{ coordA: { x: 3, y: 1 }, coordB: { x: 4, y: 1 }, connected: false }],
    expectedEra: 'BRONZE_AGE' as const,
    clientTxId: 'tx_cut_31_41',
  };
  const swCut = (await env.handler.handleMessage({
    action: 'UPDATE_PATH_CONNECTIONS',
    payload: cutPayload,
  })) as { success: boolean; data?: UpdatePathConnectionsResponseData };
  const clientCut = await updatePathConnectionsClient(cutPayload);
  assert.equal(swCut.success, true);
  assert.equal(clientCut.success, true);

  const p31 = swCut.data?.civilizationState.paths?.find((p) => p.x === 3 && p.y === 1);
  const p41 = swCut.data?.civilizationState.paths?.find((p) => p.x === 4 && p.y === 1);
  assert.equal(p31?.conn, PATH_CONN_S);
  assert.equal(p31?.blocked, PATH_CONN_E);
  assert.equal(p41?.conn, PATH_CONN_S);
  assert.equal(p41?.blocked, PATH_CONN_W);

  const replayCut = (await env.handler.handleMessage({
    action: 'UPDATE_PATH_CONNECTIONS',
    payload: cutPayload,
  })) as { success: boolean; data?: UpdatePathConnectionsResponseData };
  assert.equal(replayCut.success, true);
  assert.equal(replayCut.data?.updatedEdgeCount, 0);
  assert.equal(replayCut.data?.updatedTileCount, 0);

  // 3. Atomic rollback on missing endpoint in batch & non-adjacent edge rejection
  const missingEndpoint = await env.handler.handleMessage({
    action: 'UPDATE_PATH_CONNECTIONS',
    payload: {
      edges: [
        { coordA: { x: 3, y: 1 }, coordB: { x: 3, y: 2 }, connected: false }, // valid
        { coordA: { x: 7, y: 7 }, coordB: { x: 7, y: 6 }, connected: true }, // missing -> rollback
      ],
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx_missing_endpoint_rollback',
    },
  });
  assert.equal(missingEndpoint.success, false);
  assert.equal(missingEndpoint.errorCode, 'CIV_NO_PATHS_AT_COORDS');
  const afterRollback = await env.adapter.get<CivilizationState>(STORAGE_KEYS.CIVILIZATION);
  assert.equal(
    afterRollback?.paths?.find((p) => p.x === 3 && p.y === 1)?.conn,
    PATH_CONN_S,
    'Missing endpoint rolls back earlier valid edge in same batch'
  );

  const nonAdjacent = await env.handler.handleMessage({
    action: 'UPDATE_PATH_CONNECTIONS',
    payload: {
      edges: [{ coordA: { x: 3, y: 1 }, coordB: { x: 4, y: 2 }, connected: true }],
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx_diag_reject',
    },
  });
  assert.equal(nonAdjacent.success, false);
  assert.equal(nonAdjacent.errorCode, 'CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD');

  // 4. CONFIRM_PLACEMENTS atomically updates existing placed neighbor `conn` (and preserves cut blocked)
  const confirmExtendPayload = {
    placements: [],
    paths: [
      { x: 2, y: 1, conn: PATH_CONN_E }, // connects East into existing placed (3,1)
      { x: 2, y: 2, conn: 0 }, // parallel south of (2,1), NOT connected to (2,1) or (3,2)
    ],
    expectedEra: 'BRONZE_AGE' as const,
    clientTxId: 'tx_confirm_neighbor_merge',
  };
  const swConfirm = (await env.handler.handleMessage({
    action: 'CONFIRM_PLACEMENTS',
    payload: confirmExtendPayload,
  })) as { success: boolean; data?: ConfirmPlacementsResponseData };
  const clientConfirm = await confirmPlacementsClient(confirmExtendPayload);
  assert.equal(swConfirm.success, true);
  assert.equal(clientConfirm.success, true);
  assert.equal(
    swConfirm.data?.civilizationState.paths?.find((p) => p.x === 3 && p.y === 1)?.conn,
    PATH_CONN_S | PATH_CONN_W,
    'Existing placed (3,1) automatically gains West connection bit on commit'
  );
  assert.equal(
    swConfirm.data?.civilizationState.paths?.find((p) => p.x === 3 && p.y === 1)?.blocked,
    PATH_CONN_E,
    'Existing cut East bit on (3,1) remains intact'
  );
  assert.equal(
    swConfirm.data?.civilizationState.paths?.find((p) => p.x === 2 && p.y === 2)?.conn,
    0,
    'Unconnected parallel tile (2,2) retains conn=0'
  );
  assert.deepStrictEqual(
    swConfirm.data?.civilizationState.paths?.map((p) => ({ x: p.x, y: p.y, conn: p.conn, blocked: p.blocked ?? 0 })),
    clientConfirm.data?.civilizationState.paths?.map((p) => ({ x: p.x, y: p.y, conn: p.conn, blocked: p.blocked ?? 0 }))
  );

  // 5. Decision #6: REMOVE_PATHS on (4,1) clears BOTH `conn` (from 4,2) and `blocked` (from 3,1)
  const erasePayload = {
    coords: [{ x: 4, y: 1 }],
    expectedEra: 'BRONZE_AGE' as const,
    clientTxId: 'tx_erase_41_clears_blocked',
  };
  const swErase = (await env.handler.handleMessage({
    action: 'REMOVE_PATHS',
    payload: erasePayload,
  })) as { success: boolean; data?: RemovePathsResponseData };
  const clientErase = await removePathsClient(erasePayload);
  assert.equal(swErase.success, true);
  assert.equal(clientErase.success, true);
  const p31AfterErase = swErase.data?.civilizationState.paths?.find((p) => p.x === 3 && p.y === 1);
  const p42AfterErase = swErase.data?.civilizationState.paths?.find((p) => p.x === 4 && p.y === 2);
  assert.equal(p31AfterErase?.blocked ?? 0, 0, 'Decision #6: erasing (4,1) clears East blocked bit on (3,1)');
  assert.equal(p31AfterErase?.conn, PATH_CONN_S | PATH_CONN_W);
  assert.equal(p42AfterErase?.conn, 0, 'Decision #6: erasing (4,1) clears North conn bit on (4,2)');
  assert.deepStrictEqual(
    swErase.data?.civilizationState.paths?.map((p) => ({ x: p.x, y: p.y, conn: p.conn, blocked: p.blocked ?? 0 })),
    clientErase.data?.civilizationState.paths?.map((p) => ({ x: p.x, y: p.y, conn: p.conn, blocked: p.blocked ?? 0 }))
  );

  // Economy balance never changed (0 Coin mutations)
  const finalEcon = await env.adapter.get<PlayerEconomy>(STORAGE_KEYS.ECONOMY);
  assert.equal(finalEcon?.focusCoins, 500);
});
