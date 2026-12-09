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
  buildDraftGridMap,
  getBuildBarInventoryItems,
  reconcileBuildDraft,
  revalidateAllDraftGhosts,
  validateDraftGhostAt,
} from '../../src/core/civilization/buildDraft.ts';
import { assignJobsFifo } from '../../src/core/civilization/jobs.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  CELL_SIZE,
  FOREST_MARGIN_CELLS,
  MapGridView,
  snapZoomToIntegerPixels,
} from '../../src/ui/components/civilization/MapGridView.tsx';
import {
  computeChunkCenterPan,
  computeRestoredPanFromSnapshot,
  createCameraSnapshot,
} from '../../src/ui/components/civilization/expansionCamera.ts';
import { HorizontalBuildBar } from '../../src/ui/components/civilization/HorizontalBuildBar.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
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

function createIronAgeQaReproductionState(): CivilizationState {
  const base = createInitialCivilizationState();
  return {
    ...base,
    era: 'IRON_AGE',
    buildings: [], // 0 Buildings
    villagers: [], // 0 recruited villagers
    founderRole: 'crafter', // Crew 0/1 (totalCrew = 1)
    founderRetired: false,
    jobs: [],
    inventory: [
      {
        definitionId: 'line_council', // Iron Senate (4x3, crew=4)
        purchasedEra: 'IRON_AGE',
        startLevel: 2,
        paidUnitCoins: [180],
        lastPurchasedAt: 1000,
      },
      {
        definitionId: 'line_workshop', // Iron Foundry (3x2, crew=3)
        purchasedEra: 'IRON_AGE',
        startLevel: 6,
        paidUnitCoins: [55, 55],
        lastPurchasedAt: 1001,
      },
    ],
  };
}

test('P7.8b-FIX Repro: Iron Age 4 chunks, zoom 113% — sufficient crew (10) places 3 adjacent Senate+Foundry ghosts cleanly with 0 invalid positions', async () => {
  // With Crew 0/1 (1 crew), Senate(4) + Foundry(3) are locked; with 10 crew (4 + 3 + 3), all 3 place cleanly & stay green
  const baseQa = createIronAgeQaReproductionState();
  const civState: CivilizationState = {
    ...baseQa,
    villagers: Array.from({ length: 9 }, (_, i) => ({
      id: `v_${i + 1}`,
      era: 'STONE_AGE' as const,
      role: 'crafter' as const,
      recruitedAt: 100 + i,
    })), // founder(1) + 9 = 10 totalCrew (valid in StorageManager without requiring a dwelling)
  };
  const senateDef = getBuildingDefinition('line_council')!;
  const foundryDef = getBuildingDefinition('line_workshop')!;

  const g1: DraftBuildingGhost = {
    ghostId: 'g_senate',
    definitionId: 'line_council', // 4x3 at (0,0) -> covers x:0..3, y:0..2, crew=4
    position: { x: 0, y: 0 },
    createdAt: 100,
  };
  const g2: DraftBuildingGhost = {
    ghostId: 'g_foundry_1',
    definitionId: 'line_workshop', // 3x2 at (4,0) -> covers x:4..6, y:0..1, crew=3
    position: { x: 4, y: 0 },
    createdAt: 101,
  };
  const g3: DraftBuildingGhost = {
    ghostId: 'g_foundry_2',
    definitionId: 'line_workshop', // 3x2 at (4,2) -> covers x:4..6, y:2..3, crew=3
    position: { x: 4, y: 2 },
    createdAt: 102,
  };

  // Sequential placement checks on unlocked 8x8 map
  const v1 = validateDraftGhostAt(civState, [], g1.position, senateDef);
  assert.equal(v1.isValid, true, `g1 failed: ${v1.reason}`);
  const v2 = validateDraftGhostAt(civState, [g1], g2.position, foundryDef);
  assert.equal(v2.isValid, true, `g2 failed: ${v2.reason}`);
  const v3 = validateDraftGhostAt(civState, [g1, g2], g3.position, foundryDef);
  assert.equal(v3.isValid, true, `g3 failed: ${v3.reason}`);

  // Revalidating all 3 ghosts MUST keep positions valid (conflictingGhostIds === [])
  const reval3 = revalidateAllDraftGhosts(civState, [g1, g2, g3]);
  assert.deepStrictEqual(
    reval3.conflictingGhostIds,
    [],
    `Expected 0 invalid positions, got ${JSON.stringify(reval3)}`
  );
  assert.equal(reval3.crewInsufficient, false);

  // Deleting 1 ghost leaves remaining 2 valid and refunds 4 crew
  const reval2 = revalidateAllDraftGhosts(civState, [g2, g3]);
  assert.deepStrictEqual(reval2.conflictingGhostIds, []);

  // Single ghost after Clear All must also be valid
  const reval1 = revalidateAllDraftGhosts(civState, [g1]);
  assert.deepStrictEqual(reval1.conflictingGhostIds, []);

  // HorizontalBuildBar with valid ghosts enables Confirm (3) cleanly with 0/10 crew left badge
  const items = getBuildBarInventoryItems(civState, [g1, g2, g3]);
  const barHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items,
        selectedItemKey: null,
        draftCount: 3,
        conflictingCount: reval3.conflictingGhostIds.length,
        availableCrew: 0,
        totalCrew: 10,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.equal(
    barHtml.includes('draft position(s) invalid'),
    false,
    'Must NOT display draft position(s) invalid banner'
  );
  assert.equal(
    barHtml.includes('data-testid="build-bar-warning-banner"'),
    false,
    'Must NOT display placement error banner when all positions are valid'
  );
  assert.ok(barHtml.includes('Crew left: 0/10'));
  const confirmTag = extractTagByTestId(barHtml, 'build-bar-confirm-btn');
  assert.ok(confirmTag, 'Confirm button must be rendered');
  assert.equal(isHtmlElementDisabled(confirmTag), false);

  // Real placement conflict locks Confirm
  const barConflictHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items,
        selectedItemKey: null,
        draftCount: 3,
        conflictingCount: 2,
        availableCrew: 0,
        totalCrew: 10,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.ok(barConflictHtml.includes('2 draft position(s) invalid'));
  assert.equal(isHtmlElementDisabled(extractTagByTestId(barConflictHtml, 'build-bar-confirm-btn')), true);

  // MapGridView SSR must NOT paint red conflict on any of the 3 ghosts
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
        draftGhosts: [g1, g2, g3],
        conflictingGhostIds: reval3.conflictingGhostIds,
      })
    )
  );
  assert.equal(mapHtml.includes('data-ghost-conflict="true"'), false);

  // Reconcile draft persists cleanly
  const reconciled = reconcileBuildDraft(
    {
      schemaVersion: 1,
      era: 'IRON_AGE',
      selectedItemKey: null,
      ghosts: [g1, g2, g3],
      updatedAt: 500,
    },
    civState
  );
  assert.equal(reconciled.droppedCount, 0);
  assert.equal(reconciled.draft?.ghosts.length, 3);

  // SW CONFIRM_PLACEMENTS succeeds when totalCrew >= sum(crewRequired) and FIFO schedules by slot/crew
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 999990000, totalXP: 50000, level: 25 },
    [STORAGE_KEYS.CIVILIZATION]: civState,
  });
  const coordinator = new CivilizationCoordinator(storage);
  await coordinator.ensureInitialized();

  const confirmRes = await coordinator.confirmPlacements({
    placements: [
      { definitionId: g1.definitionId, position: g1.position },
      { definitionId: g2.definitionId, position: g2.position },
      { definitionId: g3.definitionId, position: g3.position },
    ],
    expectedEra: 'IRON_AGE',
    clientTxId: 'tx_repro_p78b_fix',
  });
  assert.equal(confirmRes.placedBuildings.length, 3);
  assert.equal(confirmRes.createdJobs.length, 3);
  assert.ok(confirmRes.createdJobs.every((j) => j.status === 'ACTIVE'));
  assert.equal(getInventoryCountByDefinition(confirmRes.civilizationState.inventory, 'line_council'), 0);
  assert.equal(getInventoryCountByDefinition(confirmRes.civilizationState.inventory, 'line_workshop'), 0);
  assert.equal((await storage.getEconomy()).focusCoins, 999990000, 'Confirm must not charge extra coins');

  // If capped to 4 crew via assignJobsFifo helper, Senate(4) stays ACTIVE while Foundries queue PENDING
  const capped = assignJobsFifo(confirmRes.createdJobs.map((j) => ({ ...j, status: 'PENDING' as const })), 4, 4);
  assert.equal(capped.jobs[0].status, 'ACTIVE');
  assert.equal(capped.jobs[1].status, 'PENDING');
  assert.equal(capped.jobs[2].status, 'PENDING');
});

test('P7.8b-FIX Overlapping ghosts: ONLY the 2 overlapping ghosts turn red (GHOST_OVERLAP), 3rd distant ghost stays valid, deleting 1 clears red', () => {
  const civState = createIronAgeQaReproductionState();
  const foundryDef = getBuildingDefinition('line_workshop')!;

  const gSenate: DraftBuildingGhost = {
    ghostId: 'g_senate',
    definitionId: 'line_council', // 4x3 at (0,0) -> x:0..3, y:0..2
    position: { x: 0, y: 0 },
    createdAt: 100,
  };
  const gFoundryOverlap: DraftBuildingGhost = {
    ghostId: 'g_foundry_overlap',
    definitionId: 'line_workshop', // 3x2 at (2,1) -> overlaps g_senate at x:2..3, y:1..2
    position: { x: 2, y: 1 },
    createdAt: 101,
  };
  const gFoundryDistant: DraftBuildingGhost = {
    ghostId: 'g_foundry_distant',
    definitionId: 'line_workshop', // 3x2 at (5,5) -> non-overlapping unlocked cells
    position: { x: 5, y: 5 },
    createdAt: 102,
  };

  // Placing gFoundryOverlap via hover validation returns GHOST_OVERLAP
  const overlapHover = validateDraftGhostAt(civState, [gSenate], gFoundryOverlap.position, foundryDef);
  assert.equal(overlapHover.isValid, false);
  assert.equal(overlapHover.reason, 'GHOST_OVERLAP');

  // When both overlapping ghosts exist alongside distant gFoundryDistant:
  // ONLY g_senate & g_foundry_overlap are marked conflicting; g_foundry_distant stays valid!
  const revalOverlap = revalidateAllDraftGhosts(civState, [gSenate, gFoundryOverlap, gFoundryDistant]);
  assert.deepStrictEqual(revalOverlap.conflictingGhostIds, ['g_senate', 'g_foundry_overlap']);
  assert.equal(revalOverlap.conflictingGhostIds.includes('g_foundry_distant'), false);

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
        draftGhosts: [gSenate, gFoundryOverlap, gFoundryDistant],
        conflictingGhostIds: revalOverlap.conflictingGhostIds,
      })
    )
  );
  assert.ok(extractTagByTestId(mapHtml, 'draft-ghost-g_senate')?.includes('data-ghost-conflict="true"'));
  assert.ok(extractTagByTestId(mapHtml, 'draft-ghost-g_foundry_overlap')?.includes('data-ghost-conflict="true"'));
  assert.ok(extractTagByTestId(mapHtml, 'draft-ghost-g_foundry_distant')?.includes('data-ghost-conflict="false"'));

  // Deleting 1 conflicting ghost clears red completely on remaining ghosts
  const afterDelete = revalidateAllDraftGhosts(civState, [gSenate, gFoundryDistant]);
  assert.deepStrictEqual(afterDelete.conflictingGhostIds, []);
});

test('P7.8b-FIX Zoom (100%, 113%, 150%) & Pan stage coordinate invariance', () => {
  assert.equal(snapZoomToIntegerPixels(1.0), 1.0);
  assert.equal(snapZoomToIntegerPixels(1.13), 1.125);
  assert.equal(Math.round(snapZoomToIntegerPixels(1.13) * 100), 113);
  assert.equal(snapZoomToIntegerPixels(1.5), 1.5);
  assert.equal(CELL_SIZE * snapZoomToIntegerPixels(1.13), 36, 'Exact integer rendered cell pixels at 113%');

  const civState = createIronAgeQaReproductionState();
  const gm = GridMap.fromSnapshot(civState.grid);
  const bbox = gm.getBoundingBox();
  const renderBox = {
    minX: bbox.minX - FOREST_MARGIN_CELLS,
    minY: bbox.minY - FOREST_MARGIN_CELLS,
    width: bbox.width + FOREST_MARGIN_CELLS * 2,
    height: bbox.height + FOREST_MARGIN_CELLS * 2,
  };
  const mapWidthPx = renderBox.width * CELL_SIZE;
  const mapHeightPx = renderBox.height * CELL_SIZE;

  // Non-zero pan stability at 100%, 113% (1.125), 150%
  for (const z of [1.0, snapZoomToIntegerPixels(1.13), 1.5]) {
    const panForChunk = computeChunkCenterPan(
      { x: 4, y: 0 },
      renderBox.minX,
      renderBox.minY,
      mapWidthPx,
      mapHeightPx,
      z
    );
    assert.ok(panForChunk.x !== 0 || panForChunk.y !== 0);
    const snapshot = createCameraSnapshot(panForChunk, z, { width: 420, height: 520 }, renderBox);
    const restored = computeRestoredPanFromSnapshot(snapshot, renderBox, CELL_SIZE);
    assert.equal(restored.x, Math.round(panForChunk.x));
    assert.equal(restored.y, Math.round(panForChunk.y));
  }

  // Rendered MapGridView ghost coordinates match stage-space GridCell positions 1:1
  const g1: DraftBuildingGhost = {
    ghostId: 'g_senate',
    definitionId: 'line_council',
    position: { x: 0, y: 0 },
    createdAt: 100,
  };
  const g2: DraftBuildingGhost = {
    ghostId: 'g_foundry_1',
    definitionId: 'line_workshop',
    position: { x: 4, y: 0 },
    createdAt: 101,
  };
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
        conflictingGhostIds: [],
      })
    )
  );
  const senateTag = extractTagByTestId(mapHtml, 'draft-ghost-g_senate');
  const foundryTag = extractTagByTestId(mapHtml, 'draft-ghost-g_foundry_1');
  const senateLeft = (0 - renderBox.minX) * CELL_SIZE;
  const senateTop = (0 - renderBox.minY) * CELL_SIZE;
  const foundryLeft = (4 - renderBox.minX) * CELL_SIZE;
  assert.ok(senateTag?.includes(`left:${senateLeft}px;top:${senateTop}px;width:${4 * CELL_SIZE}px;height:${3 * CELL_SIZE}px`));
  assert.ok(foundryTag?.includes(`left:${foundryLeft}px;top:${senateTop}px;width:${3 * CELL_SIZE}px;height:${2 * CELL_SIZE}px`));
});

test('P7.8b-FIX Real errors still fail: CELL_LOCKED, OUT_OF_BOUNDS, CELL_OCCUPIED, unrevealed chunk, exhausted stock, Era mismatch', async () => {
  const civState = createIronAgeQaReproductionState();
  const senateDef = getBuildingDefinition('line_council')!;
  const foundryDef = getBuildingDefinition('line_workshop')!;

  // 1. CELL_LOCKED inside expanded L-shaped bounding envelope (unlock (8,0) -> (8,4) is locked within 12x8 envelope)
  const lGrid = GridMap.fromSnapshot(civState.grid);
  assert.equal(lGrid.expandChunk({ x: 8, y: 0 }).success, true);
  const lCiv: CivilizationState = { ...civState, grid: lGrid.toSnapshot() };
  const lockedCheck = validateDraftGhostAt(lCiv, [], { x: 8, y: 4 }, foundryDef);
  assert.equal(lockedCheck.isValid, false);
  assert.equal(lockedCheck.reason, 'CELL_LOCKED');

  // 2. Unrevealed chunk reveal mask blocks ghost placement with CELL_LOCKED
  const unrevealedCheck = validateDraftGhostAt(civState, [], { x: 4, y: 0 }, foundryDef, { x: 4, y: 0 });
  assert.equal(unrevealedCheck.isValid, false);
  assert.equal(unrevealedCheck.reason, 'CELL_LOCKED');

  // 3. OUT_OF_BOUNDS outside 8x8 envelope
  const oobCheck = validateDraftGhostAt(civState, [], { x: 6, y: 6 }, foundryDef);
  assert.equal(oobCheck.isValid, false);
  assert.equal(oobCheck.reason, 'OUT_OF_BOUNDS');

  // 4. CELL_OCCUPIED against existing placed building
  const gm = GridMap.fromSnapshot(civState.grid);
  assert.equal(gm.placeBuilding('existing_1', { x: 0, y: 0 }, { width: 2, height: 2 }).success, true);
  const occupiedCiv: CivilizationState = {
    ...civState,
    grid: gm.toSnapshot(),
    buildings: [
      {
        id: 'existing_1',
        definitionId: 'line_monument',
        position: { x: 0, y: 0 },
        level: 1,
        placedAt: 10,
      },
    ],
  };
  const occupiedCheck = validateDraftGhostAt(occupiedCiv, [], { x: 0, y: 0 }, senateDef);
  assert.equal(occupiedCheck.isValid, false);
  assert.equal(occupiedCheck.reason, 'CELL_OCCUPIED');
  const mapWithOccupied = buildDraftGridMap(occupiedCiv, []);
  assert.equal(mapWithOccupied.getOccupyingBuilding(0, 0), 'existing_1');

  // 5. Exhausted inventory stock (stock = 1 line_council, 2 ghosts -> 2nd ghost invalid)
  const stockReval = revalidateAllDraftGhosts(civState, [
    { ghostId: 's1', definitionId: 'line_council', position: { x: 0, y: 0 }, createdAt: 1 },
    { ghostId: 's2', definitionId: 'line_council', position: { x: 4, y: 4 }, createdAt: 2 },
  ]);
  assert.deepStrictEqual(stockReval.conflictingGhostIds, ['s2']);

  // 6. Stale Era draft cleared by reconcileBuildDraft
  const staleDraft = reconcileBuildDraft(
    {
      schemaVersion: 1,
      era: 'BRONZE_AGE',
      selectedItemKey: 'line_council',
      ghosts: [{ ghostId: 'g_old', definitionId: 'line_council', position: { x: 0, y: 0 }, createdAt: 1 }],
      updatedAt: 10,
    },
    civState
  );
  assert.equal(staleDraft.draft, null);
  assert.equal(staleDraft.droppedCount, 1);

  // 7. SW CONFIRM_PLACEMENTS rejects Era mismatch atomically
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 11,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 1000, totalXP: 100, level: 5 },
    [STORAGE_KEYS.CIVILIZATION]: civState,
  });
  const coordinator = new CivilizationCoordinator(storage);
  await coordinator.ensureInitialized();
  await assert.rejects(
    () =>
      coordinator.confirmPlacements({
        placements: [{ definitionId: 'line_council', position: { x: 0, y: 0 } }],
        expectedEra: 'BRONZE_AGE',
        clientTxId: 'tx_era_mismatch',
      }),
    /Era changed/
  );
});

test('P7.8b-FIX extensionClient simulator parity: cumulative CONFIRM_PLACEMENTS enforces CIV_NOT_ENOUGH_VILLAGERS while 0-crew Hearth succeeds', async () => {
  // In fresh browser preview simulator, Stone Age starts with founderRole=null (0 crew) and 120 Coins
  // Buy 1x line_monument (crewRequired=1) and 1x line_hearth (crewRequired=0):
  // Monument fails with CIV_NOT_ENOUGH_VILLAGERS & rolls back, while Hearth succeeds even at 0 crew!
  const buyRes = await purchaseBuildingsClient({
    definitionId: 'line_monument',
    quantity: 1,
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_sim_buy_mon_p78b_fix',
  });
  assert.equal(buyRes.success, true, buyRes.error);

  const buyHearth = await purchaseBuildingsClient({
    definitionId: 'line_hearth',
    quantity: 1,
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_sim_buy_hearth_p78b_fix',
  });
  assert.equal(buyHearth.success, true, buyHearth.error);

  const rejectRes = await confirmPlacementsClient({
    placements: [{ definitionId: 'line_monument', position: { x: 2, y: 2 } }],
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_sim_reject_mon_p78b_fix',
  });
  assert.equal(rejectRes.success, false);
  assert.equal(rejectRes.errorCode, 'CIV_NOT_ENOUGH_VILLAGERS');

  const okHearthRes = await confirmPlacementsClient({
    placements: [{ definitionId: 'line_hearth', position: { x: 1, y: 1 } }],
    expectedEra: 'STONE_AGE',
    clientTxId: 'tx_sim_ok_hearth_p78b_fix',
  });
  assert.equal(okHearthRes.success, true, okHearthRes.error);
  assert.equal(okHearthRes.data?.placedBuildings.length, 1);
  assert.equal(okHearthRes.data?.createdJobs.length, 0);
});
