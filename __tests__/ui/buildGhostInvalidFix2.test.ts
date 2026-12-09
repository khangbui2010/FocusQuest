import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import {
  CivilizationState,
  createInitialCivilizationState,
  getInventoryCountByDefinition,
} from '../../src/core/civilization/civilizationState.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { DraftBuildingGhost } from '../../src/core/civilization/buildingTypes.ts';
import {
  getBuildBarInventoryItems,
  getDraftCrewSummary,
  getPlacementBatchRequiredCrew,
  pickInitialBuildBarSelection,
  pickNextBuildBarSelectionAfterPlace,
  reconcileBuildDraft,
  revalidateAllDraftGhosts,
  validateDraftGhostAt,
} from '../../src/core/civilization/buildDraft.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  MapGridView,
  getPlacementPreviewLabel,
} from '../../src/ui/components/civilization/MapGridView.tsx';
import { HorizontalBuildBar } from '../../src/ui/components/civilization/HorizontalBuildBar.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { localizeErrorMessage } from '../../src/i18n/errorTranslator.ts';
import {
  confirmPlacementsClient,
  purchaseBuildingsClient,
} from '../../src/ui/services/extensionClient.ts';

function extractTagByTestId(html: string, testId: string): string | null {
  const escaped = testId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = html.match(new RegExp(`<[^>]+data-testid="${escaped}"[^>]*>`));
  return match ? match[0] : null;
}

function isHtmlElementDisabled(tag: string | null): boolean {
  if (!tag) return false;
  return /\sdisabled(?:=""|\s|>|$)/.test(tag);
}

function createIronAgeQaCrew1State(): CivilizationState {
  const base = createInitialCivilizationState();
  return {
    ...base,
    era: 'IRON_AGE',
    buildings: [],
    villagers: [],
    founderRole: 'crafter', // totalCrew = 1 (Crew 0/1)
    founderRetired: false,
    jobs: [],
    inventory: [
      {
        definitionId: 'line_council', // Iron Senate: crewRequired = 4
        purchasedEra: 'IRON_AGE',
        startLevel: 2,
        paidUnitCoins: [180],
        lastPurchasedAt: 1000,
      },
      {
        definitionId: 'line_workshop', // Iron Foundry: crewRequired = 3
        purchasedEra: 'IRON_AGE',
        startLevel: 6,
        paidUnitCoins: [55, 55],
        lastPurchasedAt: 1001,
      },
    ],
  };
}

test('P7.8b-FIX2 QA Iron Age Crew 0/1: Senate(4) & Foundry(3) cards are crew-locked, unselectable, blocked on map, and rejected by CONFIRM_PLACEMENTS', async () => {
  const civState = createIronAgeQaCrew1State();
  const senateDef = getBuildingDefinition('line_council')!;
  const foundryDef = getBuildingDefinition('line_workshop')!;

  const crew = getDraftCrewSummary(civState, []);
  assert.deepStrictEqual(crew, { totalCrew: 1, usedCrew: 0, availableCrew: 1 });

  const items = getBuildBarInventoryItems(civState, []);
  assert.equal(items.length, 2);
  assert.equal(items[0].definition.id, 'line_council');
  assert.equal(items[0].availableCrew, 1);
  assert.equal(items[0].isCrewInsufficient, true);
  assert.equal(items[1].definition.id, 'line_workshop');
  assert.equal(items[1].availableCrew, 1);
  assert.equal(items[1].isCrewInsufficient, true);

  // Auto-selection MUST return null (unlocks pan) when every item lacks crew
  assert.equal(pickInitialBuildBarSelection(items, 'line_council'), null);
  assert.equal(pickInitialBuildBarSelection(items, null), null);

  // Map hover/click placement check blocks with CREW_INSUFFICIENT even on open tile (0,0)
  const senateHover = validateDraftGhostAt(civState, [], { x: 0, y: 0 }, senateDef);
  assert.equal(senateHover.isValid, false);
  assert.equal(senateHover.reason, 'CREW_INSUFFICIENT');

  const foundryHover = validateDraftGhostAt(civState, [], { x: 4, y: 0 }, foundryDef);
  assert.equal(foundryHover.isValid, false);
  assert.equal(foundryHover.reason, 'CREW_INSUFFICIENT');

  const previewLabel = getPlacementPreviewLabel(
    false,
    'CREW_INSUFFICIENT',
    (k, params) => `${k}:${JSON.stringify(params ?? {})}`,
    3,
    1
  );
  assert.ok(previewLabel.includes('civ.map.placeCrewInsufficient'));

  // HorizontalBuildBar SSR EN & VI shows Crew badge + locked disabled cards with crew lock badges
  const barEn = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items,
        selectedItemKey: null,
        draftCount: 0,
        conflictingCount: 0,
        availableCrew: crew.availableCrew,
        totalCrew: crew.totalCrew,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.ok(barEn.includes('data-testid="build-bar-crew-badge"'));
  assert.ok(barEn.includes('Crew left: 1/1'));
  assert.ok(barEn.includes('data-testid="build-bar-crew-lock-line_council"'));
  assert.ok(barEn.includes('Need 4 · 1 left'));
  assert.ok(barEn.includes('data-crew-locked="true"'));
  assert.equal(isHtmlElementDisabled(extractTagByTestId(barEn, 'build-bar-item-line_council')), true);
  assert.equal(isHtmlElementDisabled(extractTagByTestId(barEn, 'build-bar-item-line_workshop')), true);

  const barVi = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items,
        selectedItemKey: null,
        draftCount: 0,
        conflictingCount: 0,
        availableCrew: crew.availableCrew,
        totalCrew: crew.totalCrew,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.ok(barVi.includes('Còn thợ: 1/1'));
  assert.ok(barVi.includes('Cần 4 · còn 1'));

  // SW CONFIRM_PLACEMENTS rejects atomically with CIV_NOT_ENOUGH_VILLAGERS
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 999990000, totalXP: 50000, level: 25 },
    [STORAGE_KEYS.CIVILIZATION]: civState,
  });
  const coordinator = new CivilizationCoordinator(storage);
  await coordinator.ensureInitialized();

  let caughtErr: unknown = null;
  try {
    await coordinator.confirmPlacements({
      placements: [{ definitionId: 'line_council', position: { x: 0, y: 0 } }],
      expectedEra: 'IRON_AGE',
      clientTxId: 'tx_fix2_qa_reject',
    });
  } catch (err) {
    caughtErr = err;
  }
  assert.ok(caughtErr, 'CONFIRM_PLACEMENTS must reject when crew < required');
  assert.equal((caughtErr as { code?: string }).code, 'CIV_NOT_ENOUGH_VILLAGERS');
  const postState = await coordinator.getCivilizationState();
  assert.equal(postState.buildings.length, 0);
  assert.equal(getInventoryCountByDefinition(postState.inventory, 'line_council'), 1);

  const viErr = localizeErrorMessage('vi', undefined, 'CIV_NOT_ENOUGH_VILLAGERS', {
    requiredCrew: 4,
    totalVillagers: 1,
  });
  assert.ok(viErr.includes('4') && viErr.includes('1'));
  assert.equal(viErr.includes('CIV_NOT_ENOUGH_VILLAGERS'), false);
});

test('P7.8b-FIX2 Progressive crew deduction, delete refund, green ghosts, 0-crew Hearth, and 2A busy-crew tolerance', async () => {
  const base = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(base.grid);
  assert.equal(gm.expandChunk({ x: 8, y: 0 }).success, true);

  // Use STONE_AGE where line_monument=1 crew, line_workshop=3 crew, line_hearth=0 crew.
  // Also include 1 active job already running to prove Decision 2A: busyCrew from active jobs
  // is NOT deducted from draft availableCrew (only prior ghosts in draft deduct).
  assert.equal(gm.placeBuilding('dw_active', { x: 8, y: 0 }, { width: 3, height: 3 }).success, true);

  const civState: CivilizationState = {
    ...base,
    era: 'STONE_AGE',
    grid: gm.toSnapshot(),
    founderRole: 'crafter',
    buildings: [
      {
        id: 'dw_active',
        definitionId: 'line_dwelling',
        position: { x: 8, y: 0 },
        level: 2,
        placedAt: 5,
      },
    ],
    villagers: [{ id: 'v_1', era: 'STONE_AGE', role: 'elder', recruitedAt: 10 }], // totalCrew = 2
    jobs: [
      {
        id: 'job_busy_upgrade',
        kind: 'upgrade',
        status: 'ACTIVE',
        definitionId: 'line_dwelling',
        buildingId: 'dw_active',
        targetLevel: 3,
        crewRequired: 1,
        totalSeconds: 1800,
        remainingSeconds: 1800,
        paidCoins: 40,
        createdAt: 5,
      },
    ],
    inventory: [
      {
        definitionId: 'line_monument', // crewRequired = 1
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [12, 12],
        lastPurchasedAt: 10,
      },
      {
        definitionId: 'line_wisdom', // crewRequired = 2 (open at 2 crew, locks as soon as 1st monument takes 1 crew!)
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [22],
        lastPurchasedAt: 11,
      },
      {
        definitionId: 'line_hearth', // crewRequired = 0
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [8],
        lastPurchasedAt: 12,
      },
    ],
  };

  // Start: availableCrew = 2 (NOT 1 despite 1 active job!) -> Monument(1), Wisdom(2), Hearth(0) all unlocked
  const items0 = getBuildBarInventoryItems(civState, []);
  assert.equal(items0.find((i) => i.definition.id === 'line_monument')?.isCrewInsufficient, false);
  assert.equal(items0.find((i) => i.definition.id === 'line_wisdom')?.isCrewInsufficient, false);
  assert.equal(items0.find((i) => i.definition.id === 'line_hearth')?.isCrewInsufficient, false);

  // Place 1st Monument ghost -> availableCrew drops from 2 to 1; Wisdom(2) immediately locks, Monument(1) stays open, ghost stays GREEN
  const g1: DraftBuildingGhost = {
    ghostId: 'g_m1',
    definitionId: 'line_monument',
    position: { x: 0, y: 0 },
    createdAt: 1,
  };
  assert.deepStrictEqual(getDraftCrewSummary(civState, [g1]), {
    totalCrew: 2,
    usedCrew: 1,
    availableCrew: 1,
  });
  assert.deepStrictEqual(revalidateAllDraftGhosts(civState, [g1]).conflictingGhostIds, []);
  const items1 = getBuildBarInventoryItems(civState, [g1]);
  assert.equal(items1.find((i) => i.definition.id === 'line_wisdom')?.isCrewInsufficient, true);
  assert.equal(pickNextBuildBarSelectionAfterPlace(items1, 'line_monument'), 'line_monument');

  // Place 2nd Monument ghost -> availableCrew drops to 0; BOTH ghosts stay GREEN;
  // pickNext skips locked Wisdom(2) and selects Hearth(0)!
  const g2: DraftBuildingGhost = {
    ghostId: 'g_m2',
    definitionId: 'line_monument',
    position: { x: 2, y: 0 },
    createdAt: 2,
  };
  assert.deepStrictEqual(getDraftCrewSummary(civState, [g1, g2]), {
    totalCrew: 2,
    usedCrew: 2,
    availableCrew: 0,
  });
  const reval2 = revalidateAllDraftGhosts(civState, [g1, g2]);
  assert.deepStrictEqual(reval2.conflictingGhostIds, []);
  assert.equal(reval2.crewInsufficient, false);

  const items2 = getBuildBarInventoryItems(civState, [g1, g2]);
  assert.equal(pickNextBuildBarSelectionAfterPlace(items2, 'line_monument'), 'line_hearth');
  assert.equal(
    validateDraftGhostAt(civState, [g1, g2], { x: 4, y: 0 }, getBuildingDefinition('line_hearth')!).isValid,
    true,
    '0-crew Hearth must remain placeable even at 0 remaining crew'
  );
  assert.equal(
    validateDraftGhostAt(civState, [g1, g2], { x: 4, y: 0 }, getBuildingDefinition('line_monument')!).reason,
    'CREW_INSUFFICIENT'
  );

  // Confirm bar enabled when ghosts are placed cleanly
  const barHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items: items2,
        selectedItemKey: 'line_hearth',
        draftCount: 2,
        conflictingCount: 0,
        availableCrew: 0,
        totalCrew: 2,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.ok(barHtml.includes('Crew left: 0/2'));
  assert.equal(isHtmlElementDisabled(extractTagByTestId(barHtml, 'build-bar-confirm-btn')), false);

  // Delete 1st Monument ghost -> availableCrew refunds to 1; Monument unlocks while remaining ghost stays GREEN;
  // Delete remaining Monument ghost -> availableCrew refunds to 2 and Wisdom(2) unlocks again
  const itemsAfterDelete = getBuildBarInventoryItems(civState, [g2]);
  assert.equal(getDraftCrewSummary(civState, [g2]).availableCrew, 1);
  assert.equal(itemsAfterDelete.find((i) => i.definition.id === 'line_monument')?.isCrewInsufficient, false);
  assert.equal(itemsAfterDelete.find((i) => i.definition.id === 'line_wisdom')?.isCrewInsufficient, true);
  assert.deepStrictEqual(revalidateAllDraftGhosts(civState, [g2]).conflictingGhostIds, []);
  assert.equal(getBuildBarInventoryItems(civState, []).find((i) => i.definition.id === 'line_wisdom')?.isCrewInsufficient, false);

  // Even at Crew 0/0 (retired founder, 0 villagers), Hearth(0) & Dwelling(0) remain valid & confirmable
  const zeroCrewCiv: CivilizationState = {
    ...civState,
    founderRetired: true,
    villagers: [],
    jobs: [],
  };
  assert.equal(getPlacementBatchRequiredCrew([{ definitionId: 'line_hearth' }], 'STONE_AGE'), 0);
  assert.equal(
    validateDraftGhostAt(zeroCrewCiv, [], { x: 4, y: 0 }, getBuildingDefinition('line_hearth')!).isValid,
    true
  );

  // Render MapGridView with g1 & g2: neither has data-ghost-conflict="true"
  const mapHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: civState,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        isBuildBarOpen: true,
        draftGhosts: [g1, g2],
        conflictingGhostIds: reval2.conflictingGhostIds,
      })
    )
  );
  assert.equal(mapHtml.includes('data-ghost-conflict="true"'), false);

  // Decision 2A coordinator confirmation: with 1 active job running on 2-crew civ, placing 2 monuments
  // (cumulative 2 <= totalCrew 2) succeeds: 1 starts ACTIVE, 1 queues PENDING FIFO!
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 500, totalXP: 100, level: 5 },
    [STORAGE_KEYS.CIVILIZATION]: civState,
  });
  const coordinator = new CivilizationCoordinator(storage);
  await coordinator.ensureInitialized();
  const confirmBusy = await coordinator.confirmPlacements({
    placements: [
      { definitionId: g1.definitionId, position: g1.position },
      { definitionId: g2.definitionId, position: g2.position },
      { definitionId: 'line_hearth', position: { x: 4, y: 0 } },
    ],
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_fix2_2a_busy_ok',
  });
  assert.equal(confirmBusy.placedBuildings.length, 3);
  assert.equal(confirmBusy.createdJobs.filter((j) => j.status === 'ACTIVE').length, 1);
  assert.equal(confirmBusy.createdJobs.filter((j) => j.status === 'PENDING').length, 1);
});

test('P7.8b-FIX2 Reconcile trims excess ghosts on crew loss (retire) with EN/VI banner, and simulator enforces cumulative crew gate vs Shop', async () => {
  const base = createInitialCivilizationState();
  const retiredCiv: CivilizationState = {
    ...base,
    era: 'STONE_AGE',
    founderRole: 'crafter',
    villagers: [{ id: 'v_1', era: 'STONE_AGE', role: 'elder', recruitedAt: 10 }], // totalCrew = 2 (was 3)
    inventory: [
      {
        definitionId: 'line_monument', // crewRequired = 1
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [12, 12, 12],
        lastPurchasedAt: 10,
      },
      {
        definitionId: 'line_hearth', // crewRequired = 0
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [8],
        lastPurchasedAt: 11,
      },
    ],
  };

  // Draft had 3 monuments (3 crew) + 1 hearth (0 crew) when totalCrew dropped from 3 to 2:
  // Keeps earliest 2 monuments (2 crew) + hearth (0 crew), drops 3rd monument cleanly!
  const reconciled = reconcileBuildDraft(
    {
      schemaVersion: 1,
      era: 'STONE_AGE',
      selectedItemKey: 'line_monument',
      ghosts: [
        { ghostId: 'g_m1', definitionId: 'line_monument', position: { x: 0, y: 0 }, createdAt: 1 },
        { ghostId: 'g_m2', definitionId: 'line_monument', position: { x: 1, y: 0 }, createdAt: 2 },
        { ghostId: 'g_m3_drop', definitionId: 'line_monument', position: { x: 2, y: 0 }, createdAt: 3 },
        { ghostId: 'g_h1_keep', definitionId: 'line_hearth', position: { x: 3, y: 0 }, createdAt: 4 },
      ],
      updatedAt: 50,
    },
    retiredCiv
  );

  assert.equal(reconciled.droppedCount, 1);
  assert.deepStrictEqual(
    reconciled.draft?.ghosts.map((g) => g.ghostId),
    ['g_m1', 'g_m2', 'g_h1_keep']
  );
  // Selected line_monument is no longer affordable (0 crew left), so selectedItemKey clears to null
  assert.equal(reconciled.draft?.selectedItemKey, null);
  assert.deepStrictEqual(revalidateAllDraftGhosts(retiredCiv, reconciled.draft!.ghosts).conflictingGhostIds, []);

  // Reconcile dropped notice SSR in EN & VI
  const droppedItems = getBuildBarInventoryItems(retiredCiv, reconciled.draft!.ghosts);
  const droppedEn = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items: droppedItems,
        selectedItemKey: null,
        draftCount: 3,
        conflictingCount: 0,
        reconcileDroppedCount: reconciled.droppedCount,
        availableCrew: 0,
        totalCrew: 2,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.ok(droppedEn.includes('data-testid="build-bar-warning-banner"'));
  assert.ok(droppedEn.includes('Adjusted draft: removed 1 outdated item(s).'));

  const droppedVi = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items: droppedItems,
        selectedItemKey: null,
        draftCount: 3,
        conflictingCount: 0,
        reconcileDroppedCount: reconciled.droppedCount,
        availableCrew: 0,
        totalCrew: 2,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.ok(droppedVi.includes('Đã cập nhật nháp: bỏ 1 mục không còn hợp lệ.'));

  // Simulator parity: Shop still buys when crew = 0, but CONFIRM_PLACEMENTS rejects monument(1) & allows hearth(0)
  const buyMon = await purchaseBuildingsClient({
    definitionId: 'line_monument',
    quantity: 2,
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_fix2_sim_buy_mon',
  });
  assert.equal(buyMon.success, true, buyMon.error);

  const buyHearth = await purchaseBuildingsClient({
    definitionId: 'line_hearth',
    quantity: 1,
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_fix2_sim_buy_hearth',
  });
  assert.equal(buyHearth.success, true, buyHearth.error);

  const rejectMon = await confirmPlacementsClient({
    placements: [{ definitionId: 'line_monument', position: { x: 2, y: 2 } }],
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_fix2_sim_reject_mon',
  });
  assert.equal(rejectMon.success, false);
  assert.equal(rejectMon.errorCode, 'CIV_NOT_ENOUGH_VILLAGERS');

  const okHearth = await confirmPlacementsClient({
    placements: [{ definitionId: 'line_hearth', position: { x: 1, y: 1 } }],
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_fix2_sim_ok_hearth',
  });
  assert.equal(okHearth.success, true, okHearth.error);
});
