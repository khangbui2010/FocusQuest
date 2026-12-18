import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { performance } from 'node:perf_hooks';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { DraftPathTile, PATH_ITEM_ID, PathTileRecord } from '../../src/core/civilization/buildingTypes.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  PATH_CONN_E,
  PATH_CONN_N,
  PATH_CONN_S,
  PATH_CONN_W,
  applyRailStroke,
  clearNeighborRailBits,
  computeEffectiveRailPathsForPreview,
  toPathCoordKey,
  toggleRailEdge,
} from '../../src/core/civilization/pathRules.ts';
import { ALLOWED_TINY_TOWN_HEX_SET } from '../../src/ui/components/civilization/spriteData.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { HorizontalBuildBar } from '../../src/ui/components/civilization/HorizontalBuildBar.tsx';
import {
  MapGridView,
  PATH_EDGE_HIT_THRESHOLD,
  hitTestRailEdgeAtFraction,
} from '../../src/ui/components/civilization/MapGridView.tsx';
import { CivilizationScreen } from '../../src/ui/components/civilization/CivilizationScreen.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { resolveBuildKeyAction } from '../../src/ui/components/civilization/buildKeyboardController.ts';
import {
  PATH_ERA_SPRITESHEET_HOOKS,
  PATH_VISUAL_ERAS,
  getAllPathSpritesForEra,
  getPathSpriteSpec,
} from '../../src/ui/components/civilization/pathSprites.ts';
import {
  buildPathBitmapPlan,
  renderPathBitmapIfNeeded,
} from '../../src/ui/components/civilization/pathBitmapRenderer.ts';
import type { TerrainCanvasContext2D } from '../../src/ui/components/civilization/terrainBitmapRenderer.ts';

function renderWithLocale(locale: 'en' | 'vi', element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

test('P7.9 i18n EN/VI Parity & Spritesheet Hooks + Tiny Town Palette Integrity', () => {
  const enKeys = Object.keys(EN_MESSAGES).sort();
  const viKeys = Object.keys(VI_MESSAGES).sort();
  assert.deepStrictEqual(enKeys, viKeys, 'EN & VI dictionaries must maintain exact 1:1 key parity');

  for (const era of PATH_VISUAL_ERAS) {
    const hook = PATH_ERA_SPRITESHEET_HOOKS[era];
    assert.equal(hook.tileSize, 16);
    assert.equal(hook.cols, 4);
    assert.equal(hook.rows, 4);
    assert.equal(hook.sheetWidth, 64);
    assert.equal(hook.sheetHeight, 64);
    assert.equal(hook.bitmaskConvention, 'N1_E2_S4_W8');
    assert.ok(hook.assetPath.startsWith('/assets/sprites/paths/'));

    const specs = getAllPathSpritesForEra(era);
    assert.equal(specs.length, 16);
    for (const spec of specs) {
      assert.equal(spec.sprite.width, 16);
      assert.equal(spec.sprite.height, 16);
      assert.equal(spec.sprite.rows.length, 16);
      for (const row of spec.sprite.rows) {
        assert.equal(row.length, 16);
      }
      for (const span of spec.spans) {
        assert.ok(
          ALLOWED_TINY_TOWN_HEX_SET.has(span.color),
          `Path span color ${span.color} in ${era} must stay within Tiny Town palette`
        );
      }
    }
  }
});

test('P7.9 Shop Catalog Path Card: Stone locked vs Bronze+ 200-batch stepper & owned badge (EN & VI)', () => {
  for (const locale of ['en', 'vi'] as const) {
    const stoneHtml = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 5,
        playerCoins: 500,
        lifetimeFocusMinutes: 120,
        currentEra: 'STONE_AGE',
        placedBuildings: [],
        inventory: [],
        onPurchasePath: () => false,
      })
    );
    assert.ok(stoneHtml.includes('data-testid="catalog-card-path"'));
    assert.ok(
      stoneHtml.includes(
        locale === 'en' ? EN_MESSAGES['civ.catalog.path.lockedStone'] : VI_MESSAGES['civ.catalog.path.lockedStone']
      )
    );

    const bronzeHtml = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 10,
        playerCoins: 1000,
        lifetimeFocusMinutes: 600,
        currentEra: 'BRONZE_AGE',
        placedBuildings: [],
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
        onPurchasePath: () => true,
        onPlacePathFromInventory: () => {},
      })
    );
    assert.ok(bronzeHtml.includes('data-testid="catalog-card-path"'));
    assert.ok(bronzeHtml.includes('data-testid="shop-buy-path"'));
    assert.ok(bronzeHtml.includes('data-testid="shop-qty-stepper-path"'));
    assert.ok(bronzeHtml.includes('data-testid="shop-inventory-badge-path"'));
  }
});

test('P7.9 HorizontalBuildBar Path Brush / Eraser / Unlink / Undo + MapGridView data-pan-locked + SpriteGallery Section 8 (EN & VI)', () => {
  const base = createInitialCivilizationState();
  const civWithPath = {
    ...base,
    era: 'BRONZE_AGE' as const,
    founderRole: 'crafter' as const,
    inventory: [
      {
        definitionId: PATH_ITEM_ID,
        purchasedEra: 'BRONZE_AGE' as const,
        startLevel: 1,
        paidUnitCoins: [2, 2, 2, 2],
        unitEras: ['BRONZE_AGE' as const, 'BRONZE_AGE' as const, 'BRONZE_AGE' as const, 'BRONZE_AGE' as const],
        lastPurchasedAt: 100,
      },
    ],
    paths: [{ x: 4, y: 0, era: 'BRONZE_AGE' as const, placedAt: 90, paidCoins: 2, conn: PATH_CONN_E }],
  };

  for (const locale of ['en', 'vi'] as const) {
    // 1. Shows Path Brush, Eraser, Cắt/Nối (Unlink), Undo, AND compact Shop button
    const barHtml = renderWithLocale(
      locale,
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items: [],
        selectedItemKey: PATH_ITEM_ID,
        draftCount: 2,
        conflictingCount: 0,
        isSubmitting: false,
        pathSummary: {
          totalInventory: 4,
          draftCount: 2,
          remainingCount: 2,
          nextBrushEra: 'BRONZE_AGE',
        },
        isPathEraUnlocked: true,
        placedPathCount: 1,
        isPathEraserActive: false,
        isPathUnlinkActive: true,
        onSelectItem: () => {},
        onTogglePathEraser: () => {},
        onTogglePathUnlink: () => {},
        onUndoPathStroke: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    );
    assert.ok(barHtml.includes('data-testid="build-bar-item-path"'));
    assert.ok(barHtml.includes('data-testid="build-bar-path-eraser-btn"'));
    assert.ok(barHtml.includes('data-testid="build-bar-path-unlink-btn"'));
    assert.ok(barHtml.includes('data-testid="build-bar-undo-path-btn"'));
    assert.ok(barHtml.includes('data-testid="build-bar-open-shop-btn"'));
    assert.ok(barHtml.includes('×2'));
    assert.ok(
      barHtml.includes(
        locale === 'en' ? EN_MESSAGES['civ.buildBar.pathUnlinkBtn'] : VI_MESSAGES['civ.buildBar.pathUnlinkBtn']
      )
    );
    assert.ok(
      barHtml.includes(
        locale === 'en'
          ? EN_MESSAGES['civ.buildBar.statusPathUnlinkingHint']
          : VI_MESSAGES['civ.buildBar.statusPathUnlinkingHint']
      )
    );

    // 2. MapGridView renders map-path-bitmap and locks pan when Brush, Eraser, or Unlink is active
    const mapBrushHtml = renderWithLocale(
      locale,
      React.createElement(MapGridView, {
        civilizationState: civWithPath,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        isBuildBarOpen: true,
        isPathBrushActive: true,
        draftPaths: [{ x: 4, y: 1, era: 'BRONZE_AGE', conn: 0, strokeId: 's1', createdAt: 1 }],
      })
    );
    assert.ok(mapBrushHtml.includes('data-testid="map-path-bitmap"'));
    assert.ok(mapBrushHtml.includes('data-pan-locked="true"'));

    const mapEraserHtml = renderWithLocale(
      locale,
      React.createElement(MapGridView, {
        civilizationState: civWithPath,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        isBuildBarOpen: true,
        isPathEraserActive: true,
      })
    );
    assert.ok(mapEraserHtml.includes('data-pan-locked="true"'));

    const mapUnlinkHtml = renderWithLocale(
      locale,
      React.createElement(MapGridView, {
        civilizationState: civWithPath,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        isBuildBarOpen: true,
        isPathUnlinkActive: true,
      })
    );
    assert.ok(mapUnlinkHtml.includes('data-pan-locked="true"'));

    // 3. CivilizationScreen renders cleanly with initialBuildDraft containing draftPaths
    const screenHtml = renderWithLocale(
      locale,
      React.createElement(CivilizationScreen, {
        initialCivState: civWithPath,
        initialBuildBarOpen: true,
        initialBuildDraft: {
          schemaVersion: 1,
          era: 'BRONZE_AGE',
          selectedItemKey: PATH_ITEM_ID,
          ghosts: [],
          draftPaths: [{ x: 4, y: 1, era: 'BRONZE_AGE', conn: 0, strokeId: 's1', createdAt: 1 }],
          updatedAt: 100,
        },
        lifetimeFocusMinutes: 500,
      })
    );
    assert.ok(screenHtml.includes('data-testid="map-path-bitmap"'));
    assert.ok(screenHtml.includes('data-testid="build-bar-item-path"'));
    assert.ok(screenHtml.includes('data-testid="build-bar-path-unlink-btn"'));
  }

  // 4. SpriteGallery Section 8 showcases all 5 P7.9d demos + 5 Eras x 16 Variants
  const galleryHtml = renderWithLocale('en', React.createElement(SpriteGallery, {}));
  assert.ok(galleryHtml.includes('data-testid="gallery-paths-section"'));
  for (const demoId of ['parallel_rows', 'l_t_cross', 'closed_loop', 'parallel_bridge', 'cut_edge']) {
    assert.ok(
      galleryHtml.includes(`data-testid="gallery-paths-demo-${demoId}"`),
      `SpriteGallery must showcase demo ${demoId}`
    );
  }
  for (const era of PATH_VISUAL_ERAS) {
    assert.ok(galleryHtml.includes(`path_${era.toLowerCase()}_m0`));
    assert.ok(galleryHtml.includes(`path_${era.toLowerCase()}_m15`));
  }
});

test('P7.9 Keyboard Controller: Ctrl+Z Undo Stroke, Delete Ghost->Path priority, Esc Eraser/Unlink->Item->Close, Enter Confirm Paths', () => {
  const baseCtx = {
    isEraModalOpen: false,
    isClearingModalOpen: false,
    isBuildingDetailsOpen: false,
    isExpansionModalOpen: false,
    canCancelExpansion: false,
    isCatalogOpen: false,
    isBuildBarOpen: true,
    selectedItemKey: PATH_ITEM_ID,
    selectedGhostId: null,
    draftGhostCount: 0,
    draftPathCount: 4,
    isPathEraserActive: false,
    isPathUnlinkActive: false,
    isCtrlOrMeta: false,
    isSubmitting: false,
    hasValidationBlocker: false,
    isTypingTarget: false,
  };

  assert.equal(
    resolveBuildKeyAction('z', { ...baseCtx, isCtrlOrMeta: true }),
    'UNDO_LAST_PATH_STROKE'
  );
  assert.equal(
    resolveBuildKeyAction('z', { ...baseCtx, isCtrlOrMeta: true, isTypingTarget: true }),
    'NONE'
  );
  assert.equal(resolveBuildKeyAction('Delete', baseCtx), 'DELETE_LAST_DRAFT_PATH');
  assert.equal(
    resolveBuildKeyAction('Delete', { ...baseCtx, draftGhostCount: 1 }),
    'DELETE_SELECTED_OR_LAST_GHOST'
  );
  assert.equal(
    resolveBuildKeyAction('Escape', { ...baseCtx, selectedItemKey: null, isPathEraserActive: true }),
    'DESELECT_BUILD_ITEM'
  );
  assert.equal(
    resolveBuildKeyAction('Escape', { ...baseCtx, selectedItemKey: null, isPathUnlinkActive: true }),
    'DESELECT_BUILD_ITEM'
  );
  assert.equal(resolveBuildKeyAction('Enter', baseCtx), 'CONFIRM_BUILD_DRAFT');
});

test('P7.9d Visual & UX Verification: 2x7 parallel rows retain 8px grass gap, Cut/Link edge hit-test, Undo & middle-erase symmetry', () => {
  // 1. Draw two parallel horizontal 7-tile rows: (0..6, 0) then (0..6, 1)
  const row1Trace = Array.from({ length: 7 }, (_, x) => ({ x, y: 0 }));
  const row2Trace = Array.from({ length: 7 }, (_, x) => ({ x, y: 1 }));
  const stroke1 = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: row1Trace,
    maxNewTiles: 20,
    isNewCellAllowed: () => true,
  });
  const afterRow1: DraftPathTile[] = stroke1.createdTiles.map((t) => ({
    x: t.x,
    y: t.y,
    era: 'BRONZE_AGE',
    conn: t.conn,
    strokeId: 's1',
    createdAt: 1,
  }));

  const mapAfterRow1 = new Map(
    afterRow1.map((t) => [toPathCoordKey(t), { x: t.x, y: t.y, conn: t.conn, blocked: t.blocked ?? 0 }])
  );
  const stroke2 = applyRailStroke({
    existingTiles: mapAfterRow1,
    rawTrace: row2Trace,
    maxNewTiles: 20,
    isNewCellAllowed: () => true,
  });
  assert.equal(stroke2.existingUpdates.length, 0, 'Parallel second row must NEVER mutate row 1 conn');

  const bothDraftRows: DraftPathTile[] = [
    ...afterRow1,
    ...stroke2.createdTiles.map((t) => ({
      x: t.x,
      y: t.y,
      era: 'BRONZE_AGE' as const,
      conn: t.conn,
      strokeId: 's2',
      createdAt: 2,
    })),
  ];

  // Check both Draft preview (placed=[]) AND Confirmed (placed=bothRows, draft=[])
  const confirmedRows: PathTileRecord[] = bothDraftRows.map((t) => ({
    x: t.x,
    y: t.y,
    era: t.era,
    placedAt: 10,
    conn: t.conn,
  }));

  for (const mode of ['draft', 'confirmed'] as const) {
    const plan = buildPathBitmapPlan({
      minX: 0,
      minY: 0,
      cols: 8,
      rows: 4,
      placedPaths: mode === 'confirmed' ? confirmedRows : [],
      draftPaths: mode === 'draft' ? bothDraftRows : [],
      currentEra: 'BRONZE_AGE',
    });
    assert.equal(plan.cells.length, 14);

    // Track exact painted canvas pixels on a 128x64 raster to prove 8px grass gap (rows 12..19) has zero road pixels
    const paintedCoords: { x: number; y: number; color: string }[] = [];
    const spyCtx: TerrainCanvasContext2D = {
      imageSmoothingEnabled: true,
      globalAlpha: 1,
      fillStyle: '#000',
      clearRect: () => {},
      drawImage: () => {},
      fillRect: (x, y, w, h) => {
        const color = String(spyCtx.fillStyle);
        for (let py = y; py < y + h; py += 1) {
          for (let px = x; px < x + w; px += 1) {
            paintedCoords.push({ x: px, y: py, color });
          }
        }
      },
    };
    renderPathBitmapIfNeeded(spyCtx, plan, null);

    for (const cell of plan.cells) {
      assert.ok(
        cell.bitmask === PATH_CONN_E ||
          cell.bitmask === (PATH_CONN_E | PATH_CONN_W) ||
          cell.bitmask === PATH_CONN_W,
        `${mode} 2x7 tile (${cell.gx},${cell.gy}) must have pure E/W conn, got ${cell.bitmask}`
      );
      assert.equal(cell.bitmask & (PATH_CONN_N | PATH_CONN_S), 0);

      // Verify sprite rows [0..3] & [12..15] are 100% transparent ('.')
      const spec = getPathSpriteSpec('BRONZE_AGE', cell.bitmask);
      for (const r of [0, 1, 2, 3, 12, 13, 14, 15]) {
        assert.equal(spec.sprite.rows[r], '................');
      }
    }

    // Y pixels [12..19] = bottom 4px of y=0 tiles + top 4px of y=1 tiles -> 8px grass strip must have zero road pixels
    // (draft mode only draws the 2x2 amber pip #fef08a at (dx+1, dy+1) -> 7*4 = 28 pip pixels)
    const gapRoadPixels = paintedCoords.filter(
      (p) => p.y >= 12 && p.y <= 19 && !(mode === 'draft' && p.color === '#fef08a')
    );
    assert.equal(gapRoadPixels.length, 0, `${mode} 2x7 parallel rows must leave clean 8px transparent grass gap`);
  }

  // 2. Hit-test Cắt/Nối edge between (1,0)-(2,0) & reject border next to empty/outside threshold
  const previewMap = computeEffectiveRailPathsForPreview(confirmedRows, []);
  const hitEast = hitTestRailEdgeAtFraction({
    exactX: 1.92,
    exactY: 0.5,
    previewMap,
    threshold: PATH_EDGE_HIT_THRESHOLD,
  });
  assert.ok(hitEast);
  assert.deepEqual(hitEast.coordA, { x: 1, y: 0 });
  assert.deepEqual(hitEast.coordB, { x: 2, y: 0 });
  assert.equal(hitEast.orientation, 'vertical-boundary');
  assert.equal(hitEast.isConnected, true);

  const hitBetweenParallelRows = hitTestRailEdgeAtFraction({
    exactX: 1.5,
    exactY: 0.9,
    previewMap,
  });
  assert.ok(hitBetweenParallelRows);
  assert.equal(hitBetweenParallelRows.orientation, 'horizontal-boundary');
  assert.equal(hitBetweenParallelRows.isConnected, false, 'Parallel rows start disconnected -> hover offers Link');

  // Toggle edge Cut/Link on draft paths symmetrically
  const toggled = toggleRailEdge(bothDraftRows, { x: 1, y: 0 }, { x: 1, y: 1 });
  assert.equal(toggled.changed, true);
  assert.equal(toggled.connected, true);
  const previewAfterLink = computeEffectiveRailPathsForPreview([], toggled.tiles);
  assert.equal((previewAfterLink.get('1,0')!.conn & PATH_CONN_S) !== 0, true);
  assert.equal((previewAfterLink.get('1,1')!.conn & PATH_CONN_N) !== 0, true);

  // 3. Undo last stroke cleanly strips neighbor T-junction bits back to straight line
  // Imagine s1 = (0,0)-(1,0)-(2,0), s2 = (1,0)->(1,1)
  const baseLine: DraftPathTile[] = [
    { x: 0, y: 0, era: 'BRONZE_AGE', conn: PATH_CONN_E, strokeId: 's1', createdAt: 1 },
    { x: 1, y: 0, era: 'BRONZE_AGE', conn: PATH_CONN_E | PATH_CONN_W | PATH_CONN_S, strokeId: 's1', createdAt: 1 },
    { x: 2, y: 0, era: 'BRONZE_AGE', conn: PATH_CONN_W, strokeId: 's1', createdAt: 1 },
    { x: 1, y: 1, era: 'BRONZE_AGE', conn: PATH_CONN_N, strokeId: 's2', createdAt: 2 },
  ];
  const afterUndo = clearNeighborRailBits(baseLine, [{ x: 1, y: 1 }]);
  assert.equal(afterUndo.remaining.length, 3);
  assert.equal(afterUndo.remaining.find((t) => t.x === 1 && t.y === 0)!.conn, PATH_CONN_E | PATH_CONN_W);

  // 4. Decision #6: Erasing a middle tile with a blocked bit clears BOTH conn & blocked on neighbors
  const withBlocked: DraftPathTile[] = [
    { x: 0, y: 0, era: 'BRONZE_AGE', conn: PATH_CONN_E, strokeId: 's1', createdAt: 1 },
    { x: 1, y: 0, era: 'BRONZE_AGE', conn: PATH_CONN_W, blocked: PATH_CONN_E, strokeId: 's1', createdAt: 1 },
    { x: 2, y: 0, era: 'BRONZE_AGE', conn: 0, blocked: PATH_CONN_W, strokeId: 's1', createdAt: 1 },
  ];
  const afterMidErase = clearNeighborRailBits(withBlocked, [{ x: 1, y: 0 }]);
  const rightTile = afterMidErase.remaining.find((t) => t.x === 2 && t.y === 0)!;
  assert.equal(rightTile.conn, 0);
  assert.equal(rightTile.blocked ?? 0, 0);
});

test('P7.9 Path Bitmap Render Performance: 250 & 500 path tiles median render < 50ms with memoized cache hits', () => {
  const gm = new GridMap();
  // Expand to 3x3 chunks (24x24 = 576 cells) so 500 path tiles fit realistically
  for (let cx = 0; cx <= 16; cx += 8) {
    for (let cy = 0; cy <= 16; cy += 8) {
      if (cx === 0 && cy === 0) continue;
      gm.expandChunk({ x: cx, y: cy });
    }
  }

  let fillRectCalls = 0;
  let drawImageCalls = 0;
  const mockCtx: TerrainCanvasContext2D = {
    imageSmoothingEnabled: true,
    globalAlpha: 1,
    fillStyle: '#000',
    clearRect: () => {},
    drawImage: () => {
      drawImageCalls += 1;
    },
    fillRect: () => {
      fillRectCalls += 1;
    },
  };

  const makeTiles = (count: number): PathTileRecord[] => {
    const out: PathTileRecord[] = [];
    for (let i = 0; i < count; i += 1) {
      const eras = ['BRONZE_AGE', 'IRON_AGE', 'CLASSICAL', 'MEDIEVAL', 'RENAISSANCE'] as const;
      out.push({
        x: i % 24,
        y: Math.floor(i / 24),
        era: eras[i % eras.length],
        placedAt: i,
        conn: ((i % 15) + 1) as PathTileRecord['conn'],
      });
    }
    return out;
  };

  // Warm up V8 JIT across all 5 path eras & full tile counts before timed sampling
  for (const warmupCount of [64, 250, 500] as const) {
    const warmupTiles = makeTiles(warmupCount);
    const warmupPlan = buildPathBitmapPlan({
      minX: 0,
      minY: 0,
      cols: 24,
      rows: 24,
      placedPaths: warmupTiles,
      draftPaths: [],
      currentEra: 'MEDIEVAL',
    });
    renderPathBitmapIfNeeded(mockCtx, warmupPlan, null);
  }

  const ITERATIONS = 9;
  const MEDIAN_BUDGET_MS = 50;

  for (const count of [250, 500] as const) {
    const tiles = makeTiles(count);
    const samplesMs: number[] = [];
    let lastPlan: ReturnType<typeof buildPathBitmapPlan> | null = null;
    let lastRenderSig: string | null = null;
    let perPassFillRects = 0;

    for (let iter = 0; iter < ITERATIONS; iter += 1) {
      fillRectCalls = 0;
      const t0 = performance.now();
      const plan = buildPathBitmapPlan({
        minX: 0,
        minY: 0,
        cols: 24,
        rows: 24,
        placedPaths: tiles,
        draftPaths: [],
        currentEra: 'MEDIEVAL',
      });
      const r1 = renderPathBitmapIfNeeded(mockCtx, plan, null);
      const elapsedMs = performance.now() - t0;

      assert.equal(plan.cells.length, count);
      assert.equal(r1.drawn, true);
      assert.ok(fillRectCalls > 0);
      assert.equal(drawImageCalls, 0);

      samplesMs.push(elapsedMs);
      lastPlan = plan;
      lastRenderSig = r1.renderSignature;
      perPassFillRects = fillRectCalls;
    }

    const sorted = [...samplesMs].sort((a, b) => a - b);
    const minMs = sorted[0];
    const medianMs = sorted[Math.floor(sorted.length / 2)];
    const maxMs = sorted[sorted.length - 1];

    assert.ok(
      medianMs < MEDIAN_BUDGET_MS,
      `Expected ${count} path tiles median compute+draw < ${MEDIAN_BUDGET_MS}ms, got median=${medianMs.toFixed(3)}ms (min=${minMs.toFixed(3)}ms, max=${maxMs.toFixed(3)}ms)`
    );

    // Repeat call with identical plan (simulates pan/zoom) -> 0 redraws
    const callsBeforeHit = fillRectCalls;
    const r2 = renderPathBitmapIfNeeded(mockCtx, lastPlan!, lastRenderSig);
    assert.equal(r2.drawn, false);
    assert.equal(fillRectCalls, callsBeforeHit);

    console.log(
      `[P7.9-BENCH] tiles=${count} median=${medianMs.toFixed(3)}ms min=${minMs.toFixed(3)}ms max=${maxMs.toFixed(3)}ms fillRects=${perPassFillRects}`
    );
  }
});
