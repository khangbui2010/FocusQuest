import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import {
  createInitialCivilizationState,
  CivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import {
  BuildDraftState,
  DraftBuildingGhost,
  PATH_ITEM_ID,
} from '../../src/core/civilization/buildingTypes.ts';
import {
  buildDraftGridMap,
  countDraftGhostsByDefinition,
  getBuildBarInventoryItems,
  pickInitialBuildBarSelection,
  pickNextBuildBarSelectionAfterPlace,
  readBuildDraft,
  reconcileBuildDraft,
  revalidateAllDraftGhosts,
  validateDraftGhostAt,
  writeBuildDraft,
  clearBuildDraft,
} from '../../src/core/civilization/buildDraft.ts';
import {
  reduceMapPointerPan,
  shouldLockMapPan,
} from '../../src/ui/components/civilization/mapPointerController.ts';
import {
  resolveBuildKeyAction,
} from '../../src/ui/components/civilization/buildKeyboardController.ts';
import { HorizontalBuildBar } from '../../src/ui/components/civilization/HorizontalBuildBar.tsx';
import { MapGridView, getPlacementPreviewLabel } from '../../src/ui/components/civilization/MapGridView.tsx';
import { CivilizationScreen } from '../../src/ui/components/civilization/CivilizationScreen.tsx';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';

function createRichTestCivState(): CivilizationState {
  const base = createInitialCivilizationState();
  return {
    ...base,
    founderRole: 'crafter',
    villagers: [
      { id: 'v_1', role: 'crafter', recruitedAt: 1000, era: 'STONE_AGE' } as never,
      { id: 'v_2', role: 'elder', recruitedAt: 1001, era: 'STONE_AGE' } as never,
    ],
    inventory: [
      {
        definitionId: 'line_hearth',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [6, 6],
        lastPurchasedAt: 1000,
      },
      {
        definitionId: 'line_monument',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [50],
        lastPurchasedAt: 1001,
      },
    ],
  };
}

function renderWithLocale(locale: 'en' | 'vi', element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

test('P7.8b BuildDraft helpers: inventory stock minus ghosts, auto-selection, PATH_ITEM_ID safety, and ghost-vs-ghost validation', () => {
  const base = createRichTestCivState();
  const stateWithPath: CivilizationState = {
    ...base,
    inventory: [
      ...base.inventory!,
      {
        definitionId: PATH_ITEM_ID,
        purchasedEra: 'BRONZE_AGE',
        startLevel: 1,
        paidUnitCoins: [2, 2],
        lastPurchasedAt: 1002,
      },
    ],
  };

  const ghosts: DraftBuildingGhost[] = [
    {
      ghostId: 'g_1',
      definitionId: 'line_hearth',
      position: { x: 1, y: 1 },
      createdAt: 10,
    },
  ];

  const counts = countDraftGhostsByDefinition(ghosts);
  assert.equal(counts['line_hearth'], 1);

  const items = getBuildBarInventoryItems(stateWithPath, ghosts);
  assert.equal(items.length, 2, 'must list only building items and never crash on PATH_ITEM_ID');
  assert.equal(items[0].definition.id, 'line_hearth');
  assert.equal(items[0].totalInventory, 2);
  assert.equal(items[0].draftCount, 1);
  assert.equal(items[0].remainingCount, 1);
  assert.equal(items[1].definition.id, 'line_monument');
  assert.equal(items[1].remainingCount, 1);

  // Initial selection restores valid item or picks first with remaining stock
  assert.equal(pickInitialBuildBarSelection(items, 'line_monument'), 'line_monument');
  assert.equal(pickInitialBuildBarSelection(items, null), 'line_hearth');

  // Placing the last copy of hearth advances selection to monument
  const ghostsAfterSecondHearth: DraftBuildingGhost[] = [
    ...ghosts,
    {
      ghostId: 'g_2',
      definitionId: 'line_hearth',
      position: { x: 3, y: 1 },
      createdAt: 20,
    },
  ];
  const itemsAfterSecond = getBuildBarInventoryItems(stateWithPath, ghostsAfterSecondHearth);
  assert.equal(itemsAfterSecond[0].remainingCount, 0);
  assert.equal(pickNextBuildBarSelectionAfterPlace(itemsAfterSecond, 'line_hearth'), 'line_monument');

  // Placing last copy of monument transitions to null (unlocks pan)
  const ghostsAllPlaced: DraftBuildingGhost[] = [
    ...ghostsAfterSecondHearth,
    {
      ghostId: 'g_3',
      definitionId: 'line_monument',
      position: { x: 4, y: 1 },
      createdAt: 30,
    },
  ];
  const itemsEmpty = getBuildBarInventoryItems(stateWithPath, ghostsAllPlaced);
  assert.equal(pickNextBuildBarSelectionAfterPlace(itemsEmpty, 'line_monument'), null);

  // Hover/placement validation: empty cell OK, locked cell FAIL, ghost overlap GHOST_OVERLAP
  const hearthDef = getBuildingDefinition('line_hearth')!;
  const draftMap = buildDraftGridMap(stateWithPath, ghosts);
  assert.equal(draftMap.canPlaceBuilding({ x: 1, y: 1 }, hearthDef.footprint).isValid, false);

  const overlapCheck = validateDraftGhostAt(stateWithPath, ghosts, { x: 1, y: 1 }, hearthDef);
  assert.equal(overlapCheck.isValid, false);
  assert.equal(overlapCheck.reason, 'GHOST_OVERLAP');

  const lockedCheck = validateDraftGhostAt(stateWithPath, ghosts, { x: -1, y: 0 }, hearthDef);
  assert.equal(lockedCheck.isValid, false);
  assert.equal(lockedCheck.reason, 'OUT_OF_BOUNDS');

  const validCheck = validateDraftGhostAt(stateWithPath, ghosts, { x: 5, y: 5 }, hearthDef);
  assert.equal(validCheck.isValid, true);
});

test('P7.8b BuildDraft persistence & reconciliation: survives unmount/remount, drops reduced inventory or occupied ghosts, discards on Era change', async () => {
  const prevChrome = (globalThis as Record<string, unknown>).chrome;
  const store: Record<string, unknown> = {};
  (globalThis as Record<string, unknown>).chrome = {
    storage: {
      local: {
        async get(keys: string[]) {
          const out: Record<string, unknown> = {};
          for (const k of keys) out[k] = store[k];
          return out;
        },
        async set(obj: Record<string, unknown>) {
          Object.assign(store, obj);
        },
        async remove(keys: string[]) {
          for (const k of keys) delete store[k];
        },
      },
    },
  };

  try {
    const civState = createRichTestCivState();
    const draft: BuildDraftState = {
      schemaVersion: 1,
      era: 'STONE_AGE',
      selectedItemKey: 'line_hearth',
      ghosts: [
        { ghostId: 'g_1', definitionId: 'line_hearth', position: { x: 2, y: 2 }, createdAt: 10 },
        { ghostId: 'g_2', definitionId: 'line_hearth', position: { x: 3, y: 2 }, createdAt: 11 },
      ],
      updatedAt: 100,
    };

    await writeBuildDraft(draft);
    const reloaded = await readBuildDraft('STONE_AGE');
    assert.deepStrictEqual(reloaded, draft);

    // Reconcile when inventory shrinks to 1 copy -> keeps first ghost, drops second
    const reducedCiv: CivilizationState = {
      ...civState,
      inventory: [
        {
          definitionId: 'line_hearth',
          purchasedEra: 'STONE_AGE',
          startLevel: 1,
          paidUnitCoins: [6],
          lastPurchasedAt: 1000,
        },
      ],
    };
    const reconciled = reconcileBuildDraft(reloaded, reducedCiv);
    assert.equal(reconciled.droppedCount, 1);
    assert.equal(reconciled.draft?.ghosts.length, 1);
    assert.equal(reconciled.draft?.selectedItemKey, null);

    // Era change -> clears draft cleanly
    const bronzeCiv: CivilizationState = { ...civState, era: 'BRONZE_AGE' };
    const eraReconciled = reconcileBuildDraft(reloaded, bronzeCiv);
    assert.equal(eraReconciled.draft, null);

    await clearBuildDraft();
    assert.equal(await readBuildDraft('STONE_AGE'), null);
  } finally {
    (globalThis as Record<string, unknown>).chrome = prevChrome;
  }
});

test('P7.8b Smart Pan Lock & Pointer Drag Controller: selectedItemKey !== null locks pan, null unlocks pan', () => {
  const hearthDef = getBuildingDefinition('line_hearth')!;
  assert.equal(
    shouldLockMapPan({ cameraLocked: false, selectedBuildDef: hearthDef, isPathToolActive: false }),
    true
  );
  assert.equal(
    shouldLockMapPan({ cameraLocked: false, selectedBuildDef: null, isPathToolActive: false }),
    false
  );
  assert.equal(
    shouldLockMapPan({ cameraLocked: true, selectedBuildDef: null, isPathToolActive: false }),
    true
  );

  // Drag attempt while building item is selected -> pan stays locked at (0, 0)
  const lockedStart = reduceMapPointerPan(
    { dragStart: null, hasMoved: false, isDragging: false, pan: { x: 0, y: 0 } },
    { type: 'down', button: 0, clientX: 100, clientY: 100, panLocked: true }
  );
  const lockedMove = reduceMapPointerPan(lockedStart, {
    type: 'move',
    clientX: 160,
    clientY: 150,
    panLocked: true,
  });
  assert.deepStrictEqual(lockedMove.pan, { x: 0, y: 0 });
  assert.equal(lockedMove.isDragging, false);

  // Deselect item (panLocked = false) -> pointer drag pans map smoothly
  const openStart = reduceMapPointerPan(
    { dragStart: null, hasMoved: false, isDragging: false, pan: { x: 0, y: 0 } },
    { type: 'down', button: 0, clientX: 100, clientY: 100, panLocked: false }
  );
  const openMove = reduceMapPointerPan(openStart, {
    type: 'move',
    clientX: 145,
    clientY: 80,
    panLocked: false,
  });
  assert.deepStrictEqual(openMove.pan, { x: 45, y: -20 });
  assert.equal(openMove.hasMoved, true);
  assert.equal(openMove.isDragging, true);
});

test('P7.8b Keyboard priority controller: Esc deselects then closes bar, Delete removes ghost, Enter confirms, modals take priority', () => {
  const baseCtx = {
    isEraModalOpen: false,
    isClearingModalOpen: false,
    isBuildingDetailsOpen: false,
    isCatalogOpen: false,
    isExpansionModalOpen: false,
    canCancelExpansion: false,
    isBuildBarOpen: true,
    selectedItemKey: 'line_hearth' as string | null,
    selectedGhostId: null as string | null,
    draftGhostCount: 2,
    isSubmitting: false,
    hasValidationBlocker: false,
    isTypingTarget: false,
  };

  // Esc step 1: deselects item
  assert.equal(resolveBuildKeyAction('Escape', baseCtx), 'DESELECT_BUILD_ITEM');
  // Esc step 2: closes build bar when item already null
  assert.equal(
    resolveBuildKeyAction('Escape', { ...baseCtx, selectedItemKey: null }),
    'CLOSE_BUILD_BAR'
  );
  // Modal priority: EraModal > ClearingModal > BuildingDetails > Catalog > BuildBar
  assert.equal(
    resolveBuildKeyAction('Escape', { ...baseCtx, isCatalogOpen: true }),
    'CLOSE_CATALOG'
  );
  assert.equal(
    resolveBuildKeyAction('Escape', { ...baseCtx, isEraModalOpen: true }),
    'CLOSE_ERA_MODAL'
  );
  // Delete / Backspace removes selected ghost or latest ghost
  assert.equal(
    resolveBuildKeyAction('Delete', { ...baseCtx, selectedGhostId: 'g_1' }),
    'DELETE_SELECTED_OR_LAST_GHOST'
  );
  assert.equal(
    resolveBuildKeyAction('Backspace', baseCtx),
    'DELETE_SELECTED_OR_LAST_GHOST'
  );
  // Enter confirms batch if ghosts exist & valid
  assert.equal(resolveBuildKeyAction('Enter', baseCtx), 'CONFIRM_BUILD_DRAFT');
  assert.equal(
    resolveBuildKeyAction('Enter', { ...baseCtx, draftGhostCount: 0 }),
    'NONE'
  );
  assert.equal(
    resolveBuildKeyAction('Delete', { ...baseCtx, isTypingTarget: true }),
    'NONE'
  );
});

test('P7.8b Atomic CONFIRM_PLACEMENTS + 0s Hearth + FIFO Queue + Crew/Conflict Validation', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const coordinator = new CivilizationCoordinator(storage);
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 500, totalXP: 1000, level: 5 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-09': {
        date: '2026-12-09',
        completedFocusMinutes: 30,
        totalFocusMinutes: 30,
        completedSessions: 1,
        abandonedSessions: 0,
        coinsEarned: 30,
        xpEarned: 60,
      },
    },
  });
  await coordinator.ensureInitialized();
  await coordinator.selectFounder({ role: 'crafter' });

  // Buy 2 hearths + 2 monuments into Inventory
  await coordinator.purchaseBuildings({
    definitionId: 'line_hearth',
    quantity: 2,
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_buy_h',
  });
  await coordinator.purchaseBuildings({
    definitionId: 'line_monument',
    quantity: 2,
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_buy_m',
  });

  // Invalid batch (second hearth overlaps first) -> atomic rollback
  await assert.rejects(
    () =>
      coordinator.confirmPlacements({
        placements: [
          { definitionId: 'line_hearth', position: { x: 1, y: 1 } },
          { definitionId: 'line_hearth', position: { x: 1, y: 1 } },
        ],
        expectedEra: 'STONE_AGE',
        clientTxId: 'tx_fail_overlap',
      }),
    /Batch placement conflict/
  );
  let state = await coordinator.getCivilizationState();
  assert.equal(state.inventory?.reduce((acc, s) => acc + s.paidUnitCoins.length, 0), 4);

  // Reject batch whose cumulative crew (1 + 1 = 2) exceeds totalCrew (1 crafter = 1)
  await assert.rejects(
    () =>
      coordinator.confirmPlacements({
        placements: [
          { definitionId: 'line_hearth', position: { x: 1, y: 1 } },
          { definitionId: 'line_monument', position: { x: 2, y: 1 } },
          { definitionId: 'line_monument', position: { x: 3, y: 1 } },
        ],
        expectedEra: 'STONE_AGE',
        clientTxId: 'tx_fail_crew_batch',
      }),
    /Requires at least 2 villagers/
  );

  // Batch 1: 0s Hearth + 1 Monument (1 crew <= totalCrew=1) -> Monument starts ACTIVE
  const firstBatch = await coordinator.confirmPlacements({
    placements: [
      { definitionId: 'line_hearth', position: { x: 1, y: 1 } },
      { definitionId: 'line_monument', position: { x: 2, y: 1 } },
    ],
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_confirm_ok_1',
  });
  assert.equal(firstBatch.placedBuildings.length, 2);
  assert.equal(firstBatch.createdJobs.length, 1, 'Hearth is 0s instant, 1st monument queues ACTIVE');
  assert.equal(firstBatch.createdJobs[0].status, 'ACTIVE');

  // Batch 2: 0s Hearth + 1 Monument (1 crew <= totalCrew=1) while 1 ACTIVE job is busy -> queues PENDING FIFO
  const secondBatch = await coordinator.confirmPlacements({
    placements: [
      { definitionId: 'line_hearth', position: { x: 0, y: 1 } },
      { definitionId: 'line_monument', position: { x: 3, y: 1 } },
    ],
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_confirm_ok_2',
  });
  assert.equal(secondBatch.placedBuildings.length, 2);
  assert.equal(secondBatch.createdJobs.length, 1);
  assert.equal(secondBatch.createdJobs[0].status, 'PENDING');
  assert.equal(await adapter.get(STORAGE_KEYS.BUILD_DRAFT), undefined);

  // Verify revalidateAllDraftGhosts catches conflicts on occupied cells
  state = secondBatch.civilizationState;
  const conflictCheck = revalidateAllDraftGhosts(state, [
    { ghostId: 'g_bad', definitionId: 'line_hearth', position: { x: 1, y: 1 }, createdAt: 1 },
  ]);
  assert.deepStrictEqual(conflictCheck.conflictingGhostIds, ['g_bad']);
});

test('P7.8b UI SSR: HorizontalBuildBar, MapGridView ghosts & lifted toolbar, CivilizationScreen closed/open states EN & VI', () => {
  const civState = createRichTestCivState();
  const hearthDef = getBuildingDefinition('line_hearth')!;
  const items = getBuildBarInventoryItems(civState, [
    { ghostId: 'g_1', definitionId: 'line_hearth', position: { x: 1, y: 1 }, createdAt: 10 },
  ]);

  // 1. HorizontalBuildBar EN & VI
  const barEn = renderWithLocale(
    'en',
    React.createElement(HorizontalBuildBar, {
      isOpen: true,
      items,
      selectedItemKey: 'line_hearth',
      draftCount: 1,
      conflictingCount: 0,
      crewInsufficientForDraft: false,
      isSubmitting: false,
      onSelectItem: () => {},
      onClearAll: () => {},
      onClose: () => {},
      onConfirm: () => {},
      onOpenShop: () => {},
    })
  );
  const barVi = renderWithLocale(
    'vi',
    React.createElement(HorizontalBuildBar, {
      isOpen: true,
      items,
      selectedItemKey: 'line_hearth',
      draftCount: 1,
      conflictingCount: 0,
      crewInsufficientForDraft: false,
      isSubmitting: false,
      onSelectItem: () => {},
      onClearAll: () => {},
      onClose: () => {},
      onConfirm: () => {},
      onOpenShop: () => {},
    })
  );
  assert.ok(barEn.includes('role="toolbar"'));
  assert.ok(barEn.includes('aria-pressed="true"'));
  assert.ok(barEn.includes('Confirm (1)'));
  assert.ok(barEn.includes('Clear All'));
  assert.ok(barVi.includes('Xác nhận (1)'));
  assert.ok(barVi.includes('Xóa hết'));

  // Empty inventory state shows Open Shop CTA
  const emptyBarEn = renderWithLocale(
    'en',
    React.createElement(HorizontalBuildBar, {
      isOpen: true,
      items: [],
      selectedItemKey: null,
      draftCount: 0,
      conflictingCount: 0,
      crewInsufficientForDraft: false,
      isSubmitting: false,
      onSelectItem: () => {},
      onClearAll: () => {},
      onClose: () => {},
      onConfirm: () => {},
      onOpenShop: () => {},
    })
  );
  assert.ok(emptyBarEn.includes('build-bar-open-shop-btn'));

  // 2. MapGridView renders draft ghosts, conflict highlight, pan-lock attribute, and lifted toolbar
  const mapOpenHtml = renderWithLocale(
    'en',
    React.createElement(MapGridView, {
      civilizationState: civState,
      placementDef: hearthDef,
      onPlaceBuilding: () => {},
      onInspectBuilding: () => {},
      isBuildBarOpen: true,
      draftGhosts: [
        { ghostId: 'g_1', definitionId: 'line_hearth', position: { x: 1, y: 1 }, createdAt: 10 },
      ],
      selectedGhostId: 'g_1',
      conflictingGhostIds: ['g_1'],
      onSelectGhost: () => {},
      onDeleteGhost: () => {},
    })
  );
  assert.ok(mapOpenHtml.includes('data-pan-locked="true"'));
  assert.ok(mapOpenHtml.includes('data-testid="draft-ghost-g_1"'));
  assert.ok(mapOpenHtml.includes('data-testid="ghost-delete-g_1"'));
  assert.ok(mapOpenHtml.includes('data-ghost-conflict="true"'));
  assert.ok(mapOpenHtml.includes('bottom-[118px]'));

  // Closed Build trigger lifts toolbar to bottom-12 so zero overlap on 400x600
  const mapClosedWithTriggerHtml = renderWithLocale(
    'en',
    React.createElement(MapGridView, {
      civilizationState: civState,
      placementDef: null,
      onPlaceBuilding: () => {},
      onInspectBuilding: () => {},
      isBuildBarOpen: false,
      hasClosedBuildTrigger: true,
    })
  );
  assert.ok(mapClosedWithTriggerHtml.includes('data-pan-locked="false"'));
  assert.ok(mapClosedWithTriggerHtml.includes('bottom-12'));

  // Preview label for GHOST_OVERLAP
  assert.ok(
    getPlacementPreviewLabel(false, 'GHOST_OVERLAP', (k) => k).includes('civ.map.placeGhostOverlap')
  );

  // 3. CivilizationScreen renders Build (N) trigger above Map tab & never renders legacy header Placing banner
  const screenEn = renderWithLocale(
    'en',
    React.createElement(CivilizationScreen, {
      initialCivState: civState,
      lifetimeFocusMinutes: 60,
    })
  );
  const screenVi = renderWithLocale(
    'vi',
    React.createElement(CivilizationScreen, {
      initialCivState: civState,
      lifetimeFocusMinutes: 60,
    })
  );
  assert.ok(screenEn.includes('data-testid="open-build-bar-btn"'));
  assert.ok(screenEn.includes('Build (3)'));
  assert.ok(screenVi.includes('Xây dựng (3)'));
});
