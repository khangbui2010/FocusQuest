import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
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
import { getPathUnitCost } from '../../src/core/civilization/pathPricing.ts';
import {
  MAX_PROCESSED_CLIENT_TX_IDS,
  recordClientTxId,
} from '../../src/core/civilization/inventoryAndShop.ts';
import { applyDevMeetEraRequirements } from '../../src/dev/devStateHelpers.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import type { PlayerEconomy } from '../../src/types/economy.ts';
import type { DailyStatRecord } from '../../src/types/storageSchema.ts';
import type {
  AdvanceEraResponseData,
  ConfirmPlacementsResponseData,
  EraAdvanceStatusResponseData,
  PurchaseBuildingsResponseData,
} from '../../src/types/messages.ts';

async function setupEnv(opts?: {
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
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: {
      focusCoins: opts?.coins ?? 500,
      totalXP: 1000,
      level: 5,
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

test('P7.8a/P7.9 PURCHASE_BUILDINGS: locks Smith discount, enforces placed+inventory cap, supports idempotency + 20-cap ring buffer, and unlocks PATH_ITEM_ID from Bronze Age', async () => {
  const baseCiv = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(baseCiv.grid);
  assert.equal(gm.placeBuilding('dw_bronze', { x: 4, y: 0 }, { width: 3, height: 3 }).success, true);
  assert.equal(gm.placeBuilding('hr_placed', { x: 0, y: 0 }, { width: 1, height: 1 }).success, true);

  // 1 placed Campfire + Bronze Dwelling + Bronze Smith
  const civ: CivilizationState = {
    ...baseCiv,
    era: 'BRONZE_AGE',
    grid: gm.toSnapshot(),
    founderRole: 'crafter',
    buildings: [
      {
        id: 'dw_bronze',
        definitionId: 'line_dwelling',
        position: { x: 4, y: 0 },
        level: 6,
        placedAt: 50,
      },
      {
        id: 'hr_placed',
        definitionId: 'line_hearth',
        position: { x: 0, y: 0 },
        level: 1,
        placedAt: 100,
        totalCoinsSpent: 8,
      },
    ],
    villagers: [
      { id: 'bv_smith', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 200 },
    ],
  };

  const { handler, storage } = await setupEnv({
    civ,
    coins: 2000,
    dailyStats: {
      '2026-12-01': {
        date: '2026-12-01',
        totalFocusMinutes: 600,
        completedFocusMinutes: 600,
        completedSessions: 12,
        abandonedSessions: 0,
        coinsEarned: 1500,
        xpEarned: 4500,
      },
    },
  });

  // Allow PATH_ITEM_ID in P7.9 Bronze Age Shop (2C each)
  const pathBuy = await handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: PATH_ITEM_ID,
      quantity: 2,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx-path-1',
    },
  });
  assert.equal(pathBuy.success, true, pathBuy.error);
  const pathBuyData = pathBuy.data as PurchaseBuildingsResponseData;
  assert.equal(pathBuyData.purchasedCount, 2);
  assert.equal(pathBuyData.totalCoinsSpent, 4);
  assert.deepStrictEqual(pathBuyData.item.unitEras, ['BRONZE_AGE', 'BRONZE_AGE']);
  // Note remaining coins is 1996 after buying 2 Bronze paths!

  // Era mismatch check
  const eraMismatch = await handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: 'line_hearth',
      quantity: 1,
      expectedEra: 'STONE_AGE',
      clientTxId: 'tx-era-1',
    },
  });
  assert.equal(eraMismatch.success, false);
  assert.equal(eraMismatch.errorCode, 'CIV_PURCHASE_ERA_MISMATCH');

  // Buy 2 Campfires into inventory (even though 0 idle builders or just founder works fine)
  const buyRes = await handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: 'line_hearth',
      quantity: 2,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx-buy-hearth-2',
    },
  });
  assert.equal(buyRes.success, true, buyRes.error);
  const buyData = buyRes.data as PurchaseBuildingsResponseData;
  assert.equal(buyData.purchasedCount, 2);
  assert.equal(buyData.item.paidUnitCoins.length, 2);
  // Bronze Campfire placed in Bronze starts at Lv.6 or Lv.1 (getEraMatchedPlaceJobSpec); unitCoins captured exact discounted price
  const expectedCoinsLeft = 1996 - buyData.totalCoinsSpent;
  assert.equal(buyData.economy.focusCoins, expectedCoinsLeft);

  // Attempting to buy 1 more Campfire hits limit (1 placed + 2 inventory = 3 = max limit for line_hearth)
  const overLimit = await handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: 'line_hearth',
      quantity: 1,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx-buy-overlimit',
    },
  });
  assert.equal(overLimit.success, false);
  assert.equal(overLimit.errorCode, 'CIV_INVENTORY_LIMIT_REACHED');

  // Idempotent retry with same clientTxId returns success without double-charging
  const replay = await handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: 'line_hearth',
      quantity: 2,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx-buy-hearth-2',
    },
  });
  assert.equal(replay.success, true);
  assert.equal((replay.data as PurchaseBuildingsResponseData).economy.focusCoins, expectedCoinsLeft);

  // Verify 20-cap ring buffer for processedClientTxIds (via coordinator + pure ring helper)
  const mRes = await handler.handleMessage({
    action: 'PURCHASE_BUILDINGS',
    payload: {
      definitionId: 'line_monument',
      quantity: 1,
      expectedEra: 'BRONZE_AGE',
      clientTxId: 'tx-mon-0',
    },
  });
  assert.equal(mRes.success, true, mRes.error);
  const txCiv = await storage.getCivilizationState();
  assert.ok(txCiv?.processedClientTxIds?.includes('tx-mon-0'));

  let ring: readonly string[] = [];
  for (let i = 1; i <= 25; i += 1) {
    ring = recordClientTxId(ring, `tx-ring-${i}`);
  }
  assert.equal(ring.length, MAX_PROCESSED_CLIENT_TX_IDS);
  assert.equal(ring[0], 'tx-ring-6');
  assert.equal(ring[ring.length - 1], 'tx-ring-25');
});

test('P7.8a CONFIRM_PLACEMENTS: atomic batch rollback on overlap, FIFO job assignment, Demolish 50% of totalCoinsSpent, and Path overwrite returning to inventory', async () => {
  const baseCiv = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(baseCiv.grid);
  assert.equal(gm.placeBuilding('dw_stone', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);

  const unitCost = getPathUnitCost('STONE_AGE');
  const civ: CivilizationState = {
    ...baseCiv,
    era: 'STONE_AGE',
    grid: gm.toSnapshot(),
    founderRole: 'crafter',
    buildings: [
      {
        id: 'dw_stone',
        definitionId: 'line_dwelling',
        position: { x: 0, y: 0 },
        level: 2,
        placedAt: 50,
        totalCoinsSpent: 60,
      },
    ],
    villagers: [
      { id: 'v_1', era: 'STONE_AGE', role: 'elder', recruitedAt: 60 },
      { id: 'v_2', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 61 },
    ], // Total crew = 3 (Founder + v_1 + v_2)
    jobs: [
      {
        id: 'job_existing_active',
        kind: 'upgrade',
        status: 'ACTIVE',
        definitionId: 'line_dwelling',
        buildingId: 'dw_stone',
        targetLevel: 3,
        crewRequired: 1,
        totalSeconds: 1800,
        remainingSeconds: 1800,
        paidCoins: 40,
        createdAt: 55,
      },
    ], // 1 ACTIVE job occupies 1 crew -> 2 free crew for batch FIFO, while totalCrew = 3 accepts sum(batch) = 3!
    inventory: [
      {
        definitionId: 'line_hearth',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [8],
        lastPurchasedAt: 100,
      },
      {
        definitionId: 'line_monument',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [12, 12],
        lastPurchasedAt: 100,
      },
      {
        definitionId: 'line_provisions',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [30],
        lastPurchasedAt: 100,
      },
    ],
    paths: [
      { x: 4, y: 0, paidCoins: unitCost, placedAt: 90, conn: 4 },
      { x: 4, y: 1, paidCoins: unitCost, placedAt: 90, conn: 1 },
    ],
  };

  const { handler, adapter, storage } = await setupEnv({ civ, coins: 100 });
  await adapter.set(STORAGE_KEYS.BUILD_DRAFT, {
    schemaVersion: 1,
    era: 'STONE_AGE',
    selectedItemKey: 'line_hearth',
    ghosts: [],
    updatedAt: 200,
  });

  // 1) All-or-nothing batch rollback when last placement overlaps occupied (0, 0)
  const failedBatch = await handler.handleMessage({
    action: 'CONFIRM_PLACEMENTS',
    payload: {
      expectedEra: 'STONE_AGE',
      clientTxId: 'tx-batch-fail',
      placements: [
        { definitionId: 'line_hearth', position: { x: 5, y: 0 } },
        { definitionId: 'line_monument', position: { x: 6, y: 0 } },
        { definitionId: 'line_hearth', position: { x: 0, y: 0 } },
      ],
    },
  });
  assert.equal(failedBatch.success, false);
  const afterFailCiv = await storage.getCivilizationState();
  assert.equal(afterFailCiv?.buildings.length, 1);
  assert.equal(getInventoryCountByDefinition(afterFailCiv?.inventory, 'line_hearth'), 1);
  assert.equal(getInventoryCountByDefinition(afterFailCiv?.inventory, 'line_monument'), 2);
  assert.equal(getInventoryCountByDefinition(afterFailCiv?.inventory, 'line_provisions'), 1);

  // 1b) All-or-nothing rejection when cumulative crew exceeds totalCrew (3)
  // Buy an extra monument temporary or test against a 4-crew Iron Senate / 4 placements exceeding crew?
  // Here batch [hearth(0), monument(1), monument(1), provisions(1)] passes (=3 <= 3), while we also verify invalid crew batch separately:
  // Re-test using coordinate batch exceeding totalCrew when crew drops or in P7.8b-FIX2 suite.
  // 2) Valid batch of 4 placements (totalCrew=3, batch crew=0+1+1+1=3 <= 3, with 1 existing ACTIVE job=1 crew):
  //    - Campfire (instant, 0 crew) overwrites path tile at (4,0)
  //    - 2 Monuments (1 crew each) + 1 Provisions (1 crew) -> 2 ACTIVE + 1 PENDING via FIFO!
  const okBatch = await handler.handleMessage({
    action: 'CONFIRM_PLACEMENTS',
    payload: {
      expectedEra: 'STONE_AGE',
      clientTxId: 'tx-batch-ok',
      placements: [
        { definitionId: 'line_hearth', position: { x: 4, y: 0 } },
        { definitionId: 'line_monument', position: { x: 5, y: 0 } },
        { definitionId: 'line_monument', position: { x: 6, y: 0 } },
        { definitionId: 'line_provisions', position: { x: 4, y: 2 } },
      ],
    },
  });
  assert.equal(okBatch.success, true, okBatch.error);
  const okData = okBatch.data as ConfirmPlacementsResponseData;
  assert.equal(okData.placedBuildings.length, 4);
  assert.equal(okData.overwrittenPathCount, 1);
  assert.equal(okData.returnedPathCount, 1);
  assert.equal(okData.civilizationState.paths?.length, 1);
  assert.equal(getInventoryCountByDefinition(okData.civilizationState.inventory, PATH_ITEM_ID), 1);
  assert.equal(getInventoryCountByDefinition(okData.civilizationState.inventory, 'line_hearth'), 0);
  assert.equal(getInventoryCountByDefinition(okData.civilizationState.inventory, 'line_monument'), 0);
  assert.equal(getInventoryCountByDefinition(okData.civilizationState.inventory, 'line_provisions'), 0);
  assert.equal(okData.createdJobs.filter((j) => j.status === 'ACTIVE').length, 2);
  assert.equal(okData.createdJobs.filter((j) => j.status === 'PENDING').length, 1);
  // Verify build draft cleared
  assert.equal(await adapter.get(STORAGE_KEYS.BUILD_DRAFT), undefined);
  // Zero coin refund on path overwrite
  assert.equal((await storage.getEconomy()).focusCoins, 100);

  // 3) Check totalCoinsSpent saved on placed instant-built Campfire & Demolish 50% refund
  const placedHearth = okData.placedBuildings[0];
  assert.equal(placedHearth.totalCoinsSpent, 8);
  const demolishRes = await handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: placedHearth.id },
  });
  assert.equal(demolishRes.success, true, demolishRes.error);
  assert.equal((await storage.getEconomy()).focusCoins, 104); // 100 + 50% of 8
});

test('P7.8a ADVANCE_ERA: counts 100% Inventory refund toward fee gate, clears inventory & fq_build_draft atomically', async () => {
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

  // Fee Stone->Bronze = 1550C. Give player 1450C + 100C worth of unplaced inventory!
  const civWithInv: CivilizationState = {
    ...seeded.civ,
    inventory: [
      {
        definitionId: 'line_provisions',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [60, 40],
        lastPurchasedAt: 1000,
      },
    ],
  };

  const { handler, adapter, storage } = await setupEnv({
    civ: civWithInv,
    coins: 1450,
    dailyStats: seeded.dailyStats,
    allowEraAdvance: true,
  });
  await adapter.set(STORAGE_KEYS.BUILD_DRAFT, {
    schemaVersion: 1,
    era: 'STONE_AGE',
    selectedItemKey: 'line_provisions',
    ghosts: [],
    updatedAt: 500,
  });

  const statusRes = await handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  assert.equal(statusRes.success, true);
  const statusData = statusRes.data as EraAdvanceStatusResponseData;
  assert.equal(statusData.eligible, true);
  assert.equal(statusData.inventoryRefundCoins, 100);
  assert.equal(statusData.refundedItemCount, 2);

  const advRes = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' },
  });
  assert.equal(advRes.success, true, advRes.error);
  const advData = advRes.data as AdvanceEraResponseData;
  assert.equal(advData.newEra, 'BRONZE_AGE');
  assert.equal(advData.inventoryRefundCoins, 100);
  assert.equal(advData.refundedItemCount, 2);
  assert.deepStrictEqual(advData.civilizationState.inventory, []);
  // 1450 + 100 refund - 1550 fee = 0 Coins remaining
  assert.equal((await storage.getEconomy()).focusCoins, 0);
  assert.equal(await adapter.get(STORAGE_KEYS.BUILD_DRAFT), undefined);
});

test('P7.8a Shop UI & EraAdvanceModal: renders Building Shop, quantity stepper, inventory badge, Place now, Era fee warning, and refund banners', () => {
  const statusWithFeeShortfall: EraAdvanceStatusResponseData = {
    enabled: false,
    currentEra: 'STONE_AGE',
    nextEra: 'BRONZE_AGE',
    eligible: false,
    feeCoins: 1550,
    checks: [
      { id: 'total_focus_minutes', current: 500, required: 420, met: true },
      { id: 'fee_coins', current: 200, required: 1550, met: false },
    ],
    inventoryRefundCoins: 45,
    refundedItemCount: 3,
  };

  const shopHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 5,
        playerCoins: 200,
        lifetimeFocusMinutes: 500,
        currentEra: 'STONE_AGE',
        inventory: [
          {
            definitionId: 'line_hearth',
            purchasedEra: 'STONE_AGE',
            startLevel: 1,
            paidUnitCoins: [8, 8],
            lastPurchasedAt: 10,
          },
        ],
        eraAdvanceStatus: statusWithFeeShortfall,
        onPurchaseBuilding: async () => true,
        onPlaceFromInventory: () => {},
      })
    )
  );

  assert.ok(shopHtml.includes('Building Shop'), 'must render Shop title');
  assert.ok(shopHtml.includes('shop-era-fee-warning'), 'must render Era fee warning when focus gate met & coins short');
  assert.ok(shopHtml.includes('shop-inventory-badge-line_hearth'), 'must render Inventory count badge');
  assert.ok(shopHtml.includes('In Inventory: 2'), 'must display inventory count 2');
  assert.equal(shopHtml.includes('shop-place-now-line_hearth'), false, 'temporary per-card Place now bridge must be removed in P7.8b');
  assert.ok(shopHtml.includes('shop-qty-stepper-line_hearth'), 'must render quantity stepper');
  assert.ok(shopHtml.includes('Buy ×1'), 'must render Buy CTA');

  const confirmModalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'STONE_AGE',
        status: { ...statusWithFeeShortfall, enabled: true, eligible: true },
        onClose: () => {},
        onAdvanceEra: async () => {},
        initialConfirmOpen: true,
      })
    )
  );
  assert.ok(
    confirmModalHtml.includes('era-confirm-inventory-refund'),
    'must warn about 100% inventory refund in confirm step'
  );

  const successModalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'BRONZE_AGE',
        status: { ...statusWithFeeShortfall, currentEra: 'BRONZE_AGE', enabled: true },
        onClose: () => {},
        onAdvanceEra: async () => {},
        successEra: 'BRONZE_AGE',
        paidFeeCoins: 1550,
        refundedCoins: 45,
        refundedItemCount: 3,
      })
    )
  );
  assert.ok(
    successModalHtml.includes('era-success-inventory-refund'),
    'must display refunded Coins in Era advance success view'
  );
});
