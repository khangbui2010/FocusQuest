import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { performance } from 'node:perf_hooks';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { PATH_ITEM_ID, PathTileRecord } from '../../src/core/civilization/buildingTypes.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { ALLOWED_TINY_TOWN_HEX_SET } from '../../src/ui/components/civilization/spriteData.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { HorizontalBuildBar } from '../../src/ui/components/civilization/HorizontalBuildBar.tsx';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { CivilizationScreen } from '../../src/ui/components/civilization/CivilizationScreen.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { resolveBuildKeyAction } from '../../src/ui/components/civilization/buildKeyboardController.ts';
import {
  PATH_ERA_SPRITESHEET_HOOKS,
  PATH_VISUAL_ERAS,
  getAllPathSpritesForEra,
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

test('P7.9 HorizontalBuildBar Path Brush / Eraser / Undo + MapGridView data-pan-locked + SpriteGallery Section 8 (EN & VI)', () => {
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
    paths: [{ x: 4, y: 0, era: 'BRONZE_AGE' as const, placedAt: 90, paidCoins: 2, conn: 0 }],
  };

  for (const locale of ['en', 'vi'] as const) {
    // 1. Buildings = 0 AND paths in inventory > 0 -> shows Path Brush, Eraser, Undo, AND compact Shop button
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
        onSelectItem: () => {},
        onTogglePathEraser: () => {},
        onUndoPathStroke: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    );
    assert.ok(barHtml.includes('data-testid="build-bar-item-path"'));
    assert.ok(barHtml.includes('data-testid="build-bar-path-eraser-btn"'));
    assert.ok(barHtml.includes('data-testid="build-bar-undo-path-btn"'));
    assert.ok(barHtml.includes('data-testid="build-bar-open-shop-btn"'));
    assert.ok(barHtml.includes('×2'));

    // 2. MapGridView renders map-path-bitmap and locks pan when Brush or Eraser is active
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
  }

  // 4. SpriteGallery Section 8 showcases 5 Eras x 16 Variants
  const galleryHtml = renderWithLocale('en', React.createElement(SpriteGallery, {}));
  assert.ok(galleryHtml.includes('data-testid="gallery-paths-section"'));
  for (const era of PATH_VISUAL_ERAS) {
    assert.ok(galleryHtml.includes(`path_${era.toLowerCase()}_m0`));
    assert.ok(galleryHtml.includes(`path_${era.toLowerCase()}_m15`));
  }
});

test('P7.9 Keyboard Controller: Ctrl+Z Undo Stroke, Delete Ghost->Path priority, Esc Eraser->Item->Close, Enter Confirm Paths', () => {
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
  assert.equal(resolveBuildKeyAction('Enter', baseCtx), 'CONFIRM_BUILD_DRAFT');
});

test('P7.9 Path Bitmap Render Performance: 250 & 500 path tiles render < 20ms with memoized cache hits', () => {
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
        conn: 0,
      });
    }
    return out;
  };

  // Warm JIT / sprite matrix spec cache cleanly outside measurement? Actually measure cold/warm realistically:
  for (const count of [250, 500] as const) {
    const tiles = makeTiles(count);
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
    assert.ok(
      elapsedMs < 20,
      `Expected ${count} path tiles to compute+draw in < 20ms, got ${elapsedMs.toFixed(3)}ms`
    );

    // Repeat call with identical plan (simulates pan/zoom) -> 0 redraws
    const callsBeforeHit = fillRectCalls;
    const r2 = renderPathBitmapIfNeeded(mockCtx, plan, r1.renderSignature);
    assert.equal(r2.drawn, false);
    assert.equal(fillRectCalls, callsBeforeHit);

    console.log(
      `[P7.9-BENCH] tiles=${count} elapsedMs=${elapsedMs.toFixed(3)} fillRects=${fillRectCalls}`
    );
  }
});
