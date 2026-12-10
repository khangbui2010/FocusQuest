import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PATH_ITEM_ID,
  CivilizationEra,
  DraftPathTile,
} from '../../src/core/civilization/buildingTypes.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import {
  PATH_UNIT_COST_BY_ERA,
  getPathUnitCost,
  isPathEraUnlocked,
} from '../../src/core/civilization/pathPricing.ts';
import {
  PATH_BIT_E,
  PATH_BIT_N,
  PATH_BIT_S,
  PATH_BIT_W,
  PATH_BITMASK_VARIANTS,
  computePathBitmask,
  computePathBitmaskMap,
  getNextPathBrushEra,
  interpolateManhattanPath,
  snapPathTargetCardinal,
  validatePathPlacementOnGrid,
} from '../../src/core/civilization/pathRules.ts';
import {
  countTotalDraftItems,
  getPathDraftSummary,
  pickInitialBuildBarSelection,
  pickNextBuildBarSelectionAfterPlace,
  reconcileBuildDraft,
  removeDraftPathsUnderFootprint,
  sanitizeBuildDraftState,
  undoLastDraftPathStroke,
} from '../../src/core/civilization/buildDraft.ts';
import {
  CivilizationState,
  createInitialCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { getCivilizationEffectSummary } from '../../src/core/civilization/civilizationBonusHelper.ts';
import { getEraMatchedPlaceJobSpec } from '../../src/core/civilization/jobs.ts';
import { shouldLockMapPan } from '../../src/ui/components/civilization/mapPointerController.ts';
import { buildWanderWorld } from '../../src/core/civilization/villagerWander.ts';

test('P7.9 Path Pricing & Era Lock: Stone locked (0), Eras 2-6 scale 2/4/6/8/10 Coins', () => {
  assert.equal(isPathEraUnlocked('STONE_AGE'), false);
  assert.equal(getPathUnitCost('STONE_AGE'), 0);
  assert.equal(getPathUnitCost('UNKNOWN_ERA'), 0);

  const expectedByEra: Array<[CivilizationEra, number]> = [
    ['BRONZE_AGE', 2],
    ['IRON_AGE', 4],
    ['CLASSICAL', 6],
    ['MEDIEVAL', 8],
    ['RENAISSANCE', 10],
    ['INDUSTRIAL', 14],
    ['ELECTRIC', 18],
    ['MODERN', 24],
    ['FUTURISTIC', 30],
    ['INTERPLANETARY', 40],
  ];

  for (const [era, expectedCost] of expectedByEra) {
    assert.equal(isPathEraUnlocked(era), true);
    assert.equal(PATH_UNIT_COST_BY_ERA[era], expectedCost);
    assert.equal(getPathUnitCost(era), expectedCost);
  }
});

test('P7.9 4-bit Auto-Tiling Bitmask Truth Table (0..15) & dynamic neighbor updates', () => {
  assert.equal(PATH_BIT_N, 1);
  assert.equal(PATH_BIT_E, 2);
  assert.equal(PATH_BIT_S, 4);
  assert.equal(PATH_BIT_W, 8);
  assert.equal(PATH_BITMASK_VARIANTS.length, 16);

  // Verify 4x4 spritesheet grid coordinates cover 0..15 uniquely
  const sheetCoords = new Set<string>();
  PATH_BITMASK_VARIANTS.forEach((v, idx) => {
    assert.equal(v.bitmask, idx);
    assert.ok(v.gridCol >= 0 && v.gridCol <= 3);
    assert.ok(v.gridRow >= 0 && v.gridRow <= 3);
    sheetCoords.add(`${v.gridCol},${v.gridRow}`);
  });
  assert.equal(sheetCoords.size, 16);

  // Exhaustively verify all 16 cardinal neighbor combinations around (5,5)
  const neighborSpecs: Array<{ bit: number; dx: number; dy: number }> = [
    { bit: PATH_BIT_N, dx: 0, dy: -1 },
    { bit: PATH_BIT_E, dx: 1, dy: 0 },
    { bit: PATH_BIT_S, dx: 0, dy: 1 },
    { bit: PATH_BIT_W, dx: -1, dy: 0 },
  ];

  for (let mask = 0; mask < 16; mask += 1) {
    const occupied = new Set<string>(['5,5']);
    for (const n of neighborSpecs) {
      if ((mask & n.bit) !== 0) {
        occupied.add(`${5 + n.dx},${5 + n.dy}`);
      }
    }
    assert.equal(computePathBitmask({ x: 5, y: 5 }, occupied), mask);
  }

  // Dynamic recalculation as tiles are added/removed
  const single = computePathBitmaskMap([{ x: 2, y: 2 }]);
  assert.equal(single.get('2,2'), 0);

  const pair = computePathBitmaskMap([
    { x: 2, y: 2 },
    { x: 3, y: 2 },
  ]);
  assert.equal(pair.get('2,2'), PATH_BIT_E);
  assert.equal(pair.get('3,2'), PATH_BIT_W);

  const cross = computePathBitmaskMap([
    { x: 2, y: 2 },
    { x: 2, y: 1 },
    { x: 3, y: 2 },
    { x: 2, y: 3 },
    { x: 1, y: 2 },
  ]);
  assert.equal(cross.get('2,2'), 15);
  assert.equal(cross.get('2,1'), PATH_BIT_S);
  assert.equal(cross.get('3,2'), PATH_BIT_W);
  assert.equal(cross.get('2,3'), PATH_BIT_N);
  assert.equal(cross.get('1,2'), PATH_BIT_E);
});

test('P7.9 Manhattan 4-connected stroke interpolation & Shift cardinal lock', () => {
  const tap = interpolateManhattanPath({ x: 3, y: 4 }, { x: 3, y: 4 });
  assert.deepStrictEqual(tap, [{ x: 3, y: 4 }]);

  const diag = interpolateManhattanPath({ x: 0, y: 0 }, { x: 4, y: 3 });
  assert.deepStrictEqual(diag[0], { x: 0, y: 0 });
  assert.deepStrictEqual(diag[diag.length - 1], { x: 4, y: 3 });
  assert.equal(diag.length, 8); // |4| + |3| + 1 = 8 continuous 4-connected cells
  for (let i = 1; i < diag.length; i += 1) {
    const manhattan = Math.abs(diag[i].x - diag[i - 1].x) + Math.abs(diag[i].y - diag[i - 1].y);
    assert.equal(manhattan, 1, `Step ${i} must share a cardinal edge (no diagonal gaps)`);
  }

  const negDiag = interpolateManhattanPath({ x: 5, y: 5 }, { x: 2, y: 1 });
  assert.deepStrictEqual(negDiag[0], { x: 5, y: 5 });
  assert.deepStrictEqual(negDiag[negDiag.length - 1], { x: 2, y: 1 });
  assert.equal(negDiag.length, 8);
  for (let i = 1; i < negDiag.length; i += 1) {
    const manhattan =
      Math.abs(negDiag[i].x - negDiag[i - 1].x) + Math.abs(negDiag[i].y - negDiag[i - 1].y);
    assert.equal(manhattan, 1);
  }

  // Shift straight-line snap chooses dominant axis
  assert.deepStrictEqual(snapPathTargetCardinal({ x: 2, y: 3 }, { x: 7, y: 5 }), { x: 7, y: 3 });
  assert.deepStrictEqual(snapPathTargetCardinal({ x: 2, y: 3 }, { x: 3, y: 7 }), { x: 2, y: 7 });
});

test('P7.9 Path Placement Validation: rejects locked/unrevealed/occupied/ghost/duplicate/non-integer cells', () => {
  const base = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(base.grid);
  assert.equal(gm.placeBuilding('hearth_1', { x: 4, y: 4 }, { width: 1, height: 1 }).success, true);

  const ghosts = [
    {
      ghostId: 'g_1',
      definitionId: 'line_provisions', // 2x2
      position: { x: 5, y: 5 },
      createdAt: 100,
    },
  ];
  const occupiedPathKeys = new Set<string>(['6,1']);

  assert.equal(
    validatePathPlacementOnGrid({ gridMap: gm, coord: { x: 6, y: 0 }, draftGhosts: ghosts, occupiedPathKeys }).isValid,
    true
  );
  assert.equal(
    validatePathPlacementOnGrid({ gridMap: gm, coord: { x: 99, y: 99 } }).reason,
    'CELL_LOCKED'
  );
  assert.equal(
    validatePathPlacementOnGrid({
      gridMap: gm,
      coord: { x: 2, y: 2 },
      unrevealedChunkOrigin: { x: 0, y: 0 },
    }).reason,
    'CELL_LOCKED'
  );
  assert.equal(
    validatePathPlacementOnGrid({ gridMap: gm, coord: { x: 4, y: 4 } }).reason,
    'CELL_OCCUPIED'
  );
  assert.equal(
    validatePathPlacementOnGrid({ gridMap: gm, coord: { x: 6, y: 6 }, draftGhosts: ghosts }).reason,
    'GHOST_OVERLAP'
  );
  assert.equal(
    validatePathPlacementOnGrid({ gridMap: gm, coord: { x: 6, y: 1 }, occupiedPathKeys }).reason,
    'ALREADY_PATH'
  );
  assert.equal(
    validatePathPlacementOnGrid({ gridMap: gm, coord: { x: 1.5, y: 2 } }).reason,
    'INVALID_COORDINATE'
  );
});

test('P7.9 Build Draft lifecycle: sanitizeBuildDraftState, reconcileBuildDraft, FIFO brush Era, undoLastDraftPathStroke, footprint overwrite, pan lock & zero-economy invariant', () => {
  const base = createInitialCivilizationState();
  const gm = GridMap.fromSnapshot(base.grid);
  assert.equal(gm.placeBuilding('b_1', { x: 4, y: 0 }, { width: 1, height: 1 }).success, true);

  const civBronze = {
    ...base,
    era: 'IRON_AGE' as const,
    grid: gm.toSnapshot(),
    buildings: [
      ...base.buildings,
      { id: 'b_1', definitionId: 'line_hearth', position: { x: 4, y: 0 }, level: 1, placedAt: 10 },
    ],
    inventory: [
      {
        definitionId: PATH_ITEM_ID,
        purchasedEra: 'IRON_AGE' as const,
        startLevel: 1,
        paidUnitCoins: [2, 2, 4],
        unitEras: ['BRONZE_AGE' as const, 'BRONZE_AGE' as const, 'IRON_AGE' as const],
        lastPurchasedAt: 500,
      },
    ],
    paths: [{ x: 6, y: 6, era: 'BRONZE_AGE' as const, placedAt: 200, paidCoins: 2, conn: 0 }],
  };

  assert.equal(getNextPathBrushEra(civBronze.inventory, civBronze.era, 0), 'BRONZE_AGE');
  assert.equal(getNextPathBrushEra(civBronze.inventory, civBronze.era, 1), 'BRONZE_AGE');
  assert.equal(getNextPathBrushEra(civBronze.inventory, civBronze.era, 2), 'IRON_AGE');

  const rawDraft = {
    schemaVersion: 1,
    era: 'IRON_AGE',
    selectedItemKey: PATH_ITEM_ID,
    ghosts: [],
    draftPaths: [
      { x: 5, y: 0, era: 'BRONZE_AGE', conn: 4, strokeId: 's1', createdAt: 1 },
      { x: 5, y: 0, era: 'BRONZE_AGE', conn: 4, strokeId: 's1', createdAt: 2 }, // duplicate coord
      { x: 4, y: 0, era: 'BRONZE_AGE', conn: 0, strokeId: 's2', createdAt: 3 }, // occupied by building
      { x: 6, y: 6, era: 'BRONZE_AGE', conn: 0, strokeId: 's2', createdAt: 4 }, // already placed path
      { x: 5, y: 1, era: 'BRONZE_AGE', conn: 5, strokeId: 's2', createdAt: 5 },
      { x: 5, y: 2, era: 'IRON_AGE', conn: 1, strokeId: 's3', createdAt: 6 },
      { x: 5, y: 3, era: 'IRON_AGE', conn: 1, strokeId: 's3', createdAt: 7 }, // exceeds stock (3)
    ],
    updatedAt: 900,
  };

  const sanitized = sanitizeBuildDraftState(rawDraft, 'IRON_AGE');
  assert.ok(sanitized);
  assert.equal(sanitized.draftPaths?.length, 6, 'sanitize deduplicates identical coords');

  const reconciled = reconcileBuildDraft(sanitized, civBronze);
  assert.ok(reconciled.draft);
  assert.equal(reconciled.draft.draftPaths?.length, 3);
  assert.equal(reconciled.droppedCount, 3);
  // Stock completely allocated in draft -> PATH_ITEM_ID auto-deselected
  assert.equal(reconciled.draft.selectedItemKey, null);
  assert.equal(countTotalDraftItems(reconciled.draft), 3);

  const summary = getPathDraftSummary(civBronze, reconciled.draft.draftPaths);
  assert.equal(summary.totalInventory, 3);
  assert.equal(summary.draftCount, 3);
  assert.equal(summary.remainingCount, 0);

  // Undo last stroke pops entire s3 batch
  const undone = undoLastDraftPathStroke(reconciled.draft.draftPaths);
  assert.equal(undone.removedCount, 1);
  assert.deepStrictEqual(
    undone.nextDraftPaths.map((p: DraftPathTile) => `${p.x},${p.y}`),
    ['5,0', '5,1']
  );

  // Building ghost placement removes overlapping draft paths
  const afterGhostOverwrite = removeDraftPathsUnderFootprint(
    reconciled.draft.draftPaths,
    { x: 5, y: 1 },
    { width: 2, height: 2 }
  );
  assert.deepStrictEqual(
    afterGhostOverwrite.map((p) => `${p.x},${p.y}`),
    ['5,0']
  );

  // Auto-selection picks PATH_ITEM_ID when no buildings remain
  assert.equal(pickInitialBuildBarSelection([], null, 3), PATH_ITEM_ID);
  assert.equal(pickNextBuildBarSelectionAfterPlace([], 'line_hearth', 2), PATH_ITEM_ID);

  // Pan locks whenever Path Brush or Path Eraser is active
  const hearthDef = getBuildingDefinition('line_hearth')!;
  assert.equal(shouldLockMapPan({ cameraLocked: false, selectedBuildDef: hearthDef }), true);
  assert.equal(
    shouldLockMapPan({ cameraLocked: false, selectedBuildDef: null, isPathToolActive: true }),
    true
  );
  assert.equal(
    shouldLockMapPan({ cameraLocked: false, selectedBuildDef: null, isPathToolActive: false }),
    false
  );

  // Zero economy, zero crew & deterministic road preference in WanderWorld
  const withManyPaths: CivilizationState = {
    ...civBronze,
    paths: Array.from({ length: 12 }, (_, idx) => ({
      x: idx % 8,
      y: idx < 8 ? 7 : 6,
      era: 'BRONZE_AGE' as const,
      placedAt: 100 + idx,
      conn: 0,
    })),
  };
  const withoutPaths: CivilizationState = { ...civBronze, paths: [] };
  assert.deepStrictEqual(
    getCivilizationEffectSummary(withManyPaths),
    getCivilizationEffectSummary(withoutPaths)
  );
  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  assert.equal(getEraMatchedPlaceJobSpec(dwellingDef, 'BRONZE_AGE').crewRequired, 0);

  const wanderNoPaths = buildWanderWorld(gm, civBronze.buildings, []);
  const wanderWithPaths = buildWanderWorld(gm, civBronze.buildings, withManyPaths.paths);
  assert.equal(wanderNoPaths.pathKeySet.size, 0);
  assert.equal(wanderWithPaths.pathKeySet.size, 12);
});
