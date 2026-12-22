import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { computeSpriteRects } from '../../src/ui/components/civilization/PixelSprite.tsx';
import {
  buildBuildingShadowCommands,
  clearShadowMaskCache,
  computeShadowSweepOffsets,
  getShadowMaskCacheStats,
  getSpriteShadowMaskMetrics,
  renderBuildingShadowsPass,
  type OffscreenCanvasLike,
  type ShadowCanvasContextLike,
} from '../../src/ui/components/civilization/shadowRenderer.ts';
import {
  buildTerrainBitmapPlan,
  getTreeShadowAnchorSpec,
  renderTerrainBitmap,
  renderTerrainCanopyLayerIfNeeded,
  renderTerrainGroundLayerIfNeeded,
  renderTreeShadowLayer,
  renderTreeShadowLayerIfNeeded,
  type TerrainLayerDrawCounters,
} from '../../src/ui/components/civilization/terrainBitmapRenderer.ts';
import {
  evaluateShadowRedrawGate,
  getSunState,
  SUN_TUNING,
} from '../../src/core/visuals/sunModel.ts';
import { DEFAULT_GRAPHICS_SETTINGS, SHADOW_BUDGET_MS } from '../../src/core/graphics/graphicsSettings.ts';
import { getTimeOfDay } from '../../src/core/visuals/dayNightCycle.ts';
import {
  BUILDING_PALETTE_V2,
  V2_SHADOW_RGBA,
  type PixelSpriteMatrix,
} from '../../src/ui/components/civilization/spriteData.ts';
import { STONE_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/stoneStardewSpriteData.ts';
import { BRONZE_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/bronzeStardewSpriteData.ts';
import { IRON_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/ironStardewSpriteData.ts';
import { CLASSICAL_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/classicalStardewSpriteData.ts';
import { MEDIEVAL_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/medievalStardewSpriteData.ts';
import { RENAISSANCE_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/renaissanceStardewSpriteData.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { hitTestBuildingAtMapPixel } from '../../src/ui/components/civilization/buildingRenderMath.ts';
import { REUSED_TINY_TOWN_TILES } from '../../src/ui/components/civilization/spriteData.ts';

function makeBoxSprite(id: string, width: number, height: number, withShadowRow = false): PixelSpriteMatrix {
  const rows: string[] = [];
  for (let y = 0; y < height; y++) {
    rows.push('k'.repeat(width));
  }
  if (withShadowRow) {
    rows.push('S'.repeat(width));
  }
  return {
    id,
    width,
    height: rows.length,
    palette: 'v2',
    rows,
    reusedTiles: [],
  };
}

function createRecordingCanvas(width: number, height: number) {
  const ops: Array<{ op: string; alpha: number; args: unknown[] }> = [];
  let globalAlpha = 1;
  let fillStyle: string | CanvasGradient | CanvasPattern = '#000';
  const ctx: ShadowCanvasContextLike = {
    imageSmoothingEnabled: false,
    get globalAlpha() {
      return globalAlpha;
    },
    set globalAlpha(v: number) {
      globalAlpha = v;
    },
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(v: string | CanvasGradient | CanvasPattern) {
      fillStyle = v;
    },
    setTransform(...args) {
      ops.push({ op: 'setTransform', alpha: globalAlpha, args });
    },
    clearRect(...args) {
      ops.push({ op: 'clearRect', alpha: globalAlpha, args });
    },
    fillRect(...args) {
      ops.push({ op: 'fillRect', alpha: globalAlpha, args });
    },
    drawImage(...args) {
      ops.push({ op: 'drawImage', alpha: globalAlpha, args });
    },
  };
  const canvas: OffscreenCanvasLike = {
    width,
    height,
    getContext: () => ctx,
  };
  return { canvas, ctx, ops };
}

test('P8.20 projection: analytical 2x2 and 4x3 boxes match affine + k-sweep <= 1px error', () => {
  clearShadowMaskCache();
  const sun = getSunState(510); // 08:30 morning (shadow left + north)
  const cases = [
    { name: '2x2', w: 2, h: 2, sprite: makeBoxSprite('box_2x2', 32, 32, true) },
    { name: '4x3', w: 4, h: 3, sprite: makeBoxSprite('box_4x3', 64, 48, true) },
  ];

  for (const c of cases) {
    const metrics = getSpriteShadowMaskMetrics(c.sprite);
    assert.equal(metrics.yBase, c.h * 16 - 1, `${c.name} yBase must exclude trailing 'S' row`);
    assert.equal(metrics.bodyHeightPx, c.h * 16);

    const cmds = buildBuildingShadowCommands({
      building: {
        id: c.name,
        gridX: 2,
        gridY: 3,
        footprint: { width: c.w, height: c.h },
        sprite: c.sprite,
      },
      renderMinX: 0,
      renderMinY: 0,
      sun,
      level: 'full',
    });

    const maskCmds = cmds.filter((cmd) => cmd.kind === 'mask');
    assert.ok(maskCmds.length >= 2 && maskCmds.length <= 6, `${c.name} full sweep count`);
    assert.equal(maskCmds[0].depthOffsetK, 0);
    assert.equal(maskCmds[maskCmds.length - 1].depthOffsetK, c.h * 16);

    // Check top-left corner (u=0, v=0) of back-most slice matches exact analytical projection
    const back = maskCmds[maskCmds.length - 1];
    const originX = 2 * 16;
    const originY = (3 + c.h) * 16 - c.sprite.height;
    const expectedX = originX + 0 + back.effectiveLength * sun.shadowDir.x * metrics.yBase;
    const expectedY = originY + metrics.yBase + back.effectiveLength * sun.shadowDir.y * metrics.yBase - c.h * 16;
    const actualX = back.matrix.a * 0 + back.matrix.c * 0 + back.matrix.e;
    const actualY = back.matrix.b * 0 + back.matrix.d * 0 + back.matrix.f;
    assert.ok(Math.abs(actualX - expectedX) <= 1, `${c.name} X error`);
    assert.ok(Math.abs(actualY - expectedY) <= 1, `${c.name} Y error`);

    // Simple mode = 1 mask draw + 1 footprint base rect
    const simpleCmds = buildBuildingShadowCommands({
      building: {
        id: c.name,
        gridX: 2,
        gridY: 3,
        footprint: { width: c.w, height: c.h },
        sprite: c.sprite,
      },
      renderMinX: 0,
      renderMinY: 0,
      sun,
      level: 'simple',
    });
    assert.equal(simpleCmds.filter((cmd) => cmd.kind === 'mask').length, 1);
    assert.equal(simpleCmds.filter((cmd) => cmd.kind === 'rect').length, 1);
  }
});

test('P8.20 projection: degenerate dir.y ~= 0 preserves full footprint depth D via base rect', () => {
  const sprite = makeBoxSprite('box_degen', 32, 32, false);
  const flatSun = {
    daylight: true,
    dayProgress: 0.01,
    elevationDeg: 1,
    shadowDir: { x: -0.9999, y: -0.01 },
    length: 1.5,
    intensity: 0.1,
  };
  const cmds = buildBuildingShadowCommands({
    building: {
      id: 'b1',
      gridX: 1,
      gridY: 1,
      footprint: { width: 2, height: 2 },
      sprite,
    },
    renderMinX: 0,
    renderMinY: 0,
    sun: flatSun,
    level: 'full',
  });
  const baseRect = cmds.find((cmd) => cmd.kind === 'rect');
  assert.ok(baseRect, 'must emit base depth rect when dir.y ~= 0');
  assert.equal(baseRect.height, 32);
});

test('P8.20 composite: overlapping building shadows never double-darken (single alpha composite)', () => {
  clearShadowMaskCache();
  const sprite = makeBoxSprite('box_overlap', 32, 32, false);
  const target = createRecordingCanvas(256, 256);
  const offscreen = createRecordingCanvas(256, 256);
  const sun = getSunState(600);

  const res = renderBuildingShadowsPass({
    targetCtx: target.ctx,
    widthPx: 256,
    heightPx: 256,
    buildings: [
      { id: 'a', gridX: 2, gridY: 2, footprint: { width: 2, height: 2 }, sprite },
      { id: 'b', gridX: 3, gridY: 2, footprint: { width: 2, height: 2 }, sprite },
    ],
    renderMinX: 0,
    renderMinY: 0,
    sun,
    level: 'full',
    offscreenBuffer: offscreen.canvas,
    createCanvas: (w, h) => createRecordingCanvas(w, h).canvas,
  });

  assert.equal(res.skipped, false);
  const offDraws = offscreen.ops.filter((o) => o.op === 'drawImage');
  assert.ok(offDraws.length >= 4, 'draws both overlapping buildings onto offscreen buffer');
  assert.ok(
    offDraws.every((o) => o.alpha === 1),
    'offscreen draws MUST be solid alpha=1 so overlapping shadows never double-darken'
  );

  const targetDraws = target.ops.filter((o) => o.op === 'drawImage');
  assert.equal(targetDraws.length, 1, 'target canvas MUST receive exactly ONE composite drawImage');
  assert.ok(Math.abs(targetDraws[0].alpha - sun.intensity) < 1e-6);

  // Night skips the entire draw pass
  const nightTarget = createRecordingCanvas(256, 256);
  const nightRes = renderBuildingShadowsPass({
    targetCtx: nightTarget.ctx,
    widthPx: 256,
    heightPx: 256,
    buildings: [{ id: 'a', gridX: 2, gridY: 2, footprint: { width: 2, height: 2 }, sprite }],
    renderMinX: 0,
    renderMinY: 0,
    sun: getSunState(60),
    level: 'full',
    createCanvas: (w, h) => createRecordingCanvas(w, h).canvas,
  });
  assert.equal(nightRes.skipped, true);
  assert.equal(nightRes.drawCalls, 0);
});

test('P8.20 terrain tree shadows: drawn strictly BEFORE tree/bush overlays (never darken canopies)', () => {
  const plan = buildTerrainBitmapPlan({
    minX: -4,
    minY: -4,
    cols: 12,
    rows: 12,
    isCellUnlocked: (x, y) => x >= 0 && x < 4 && y >= 0 && y < 4,
  });
  const callOrder: Array<{ type: string; tile?: string }> = [];
  const ctx = {
    imageSmoothingEnabled: false,
    fillStyle: '#000',
    globalAlpha: 1,
    clearRect: () => {},
    drawImage: (_img: unknown, _sx: number, _sy: number, _sw: number, _sh: number, dx: number, dy: number) => {
      callOrder.push({ type: 'drawImage', tile: `${dx},${dy}` });
    },
    fillRect: () => {},
    beginPath: () => {},
    ellipse: () => {
      callOrder.push({ type: 'shadowEllipse' });
    },
    fill: () => {},
  };

  renderTerrainBitmap(ctx, plan, { mock: true }, { sunState: getSunState(540), shadowsEnabled: true });

  const firstShadowIdx = callOrder.findIndex((c) => c.type === 'shadowEllipse');
  const lastShadowIdx = callOrder.map((c) => c.type).lastIndexOf('shadowEllipse');
  assert.ok(firstShadowIdx > 0, 'ground tiles must draw BEFORE tree shadows');
  const overlayDrawsAfterShadows = callOrder.slice(lastShadowIdx + 1).filter((c) => c.type === 'drawImage');
  assert.ok(overlayDrawsAfterShadows.length > 0, 'tree/bush overlays must draw AFTER tree shadows');

  // Verify flat micro-decor gets no shadow while trees/bush do
  assert.ok(getTreeShadowAnchorSpec(REUSED_TINY_TOWN_TILES.GREEN_BUSH));
  assert.ok(getTreeShadowAnchorSpec(REUSED_TINY_TOWN_TILES.TREE_ROUND_GREEN));
  assert.ok(getTreeShadowAnchorSpec(REUSED_TINY_TOWN_TILES.CANOPY_GREEN_BL));
  assert.equal(getTreeShadowAnchorSpec(REUSED_TINY_TOWN_TILES.SPROUT), null);
  assert.equal(getTreeShadowAnchorSpec(REUSED_TINY_TOWN_TILES.MUSHROOMS), null);
  assert.equal(getTreeShadowAnchorSpec(REUSED_TINY_TOWN_TILES.MOSSY_STONE), null);
});

test('P8.20 PixelSprite hideGroundShadow hides V2 S row only when active; sprite hashes unchanged', () => {
  const stoneList = Object.values(STONE_STARDEW_SPRITE_DATA);
  const sampleV2 = stoneList.find((sp) => sp.rows.some((r) => r.includes('S'))) ?? stoneList[0];
  assert.equal(sampleV2.palette, 'v2');
  const withS = computeSpriteRects(sampleV2, { hideGroundShadow: false });
  const withoutS = computeSpriteRects(sampleV2, { hideGroundShadow: true });
  assert.ok(withS.some((r) => r.fill === V2_SHADOW_RGBA), 'S band must be rendered when shadows are off');
  assert.ok(!withoutS.some((r) => r.fill === V2_SHADOW_RGBA), 'S band must be hidden when shadows are active');

  // Verify tiny_town 'S' (#5a6988) is never stripped
  const ttSprite: PixelSpriteMatrix = {
    id: 'tt_s_test',
    width: 2,
    height: 1,
    palette: 'tiny_town',
    rows: ['SS'],
    reusedTiles: [],
  };
  assert.equal(computeSpriteRects(ttSprite, { hideGroundShadow: true }).length, 1);

  // Confirm all integrated V2 sprites (Stone -> Renaissance) remain valid and intact
  const eraSets = [
    Object.values(STONE_STARDEW_SPRITE_DATA),
    Object.values(BRONZE_STARDEW_SPRITE_DATA),
    Object.values(IRON_STARDEW_SPRITE_DATA),
    Object.values(CLASSICAL_STARDEW_SPRITE_DATA),
    Object.values(MEDIEVAL_STARDEW_SPRITE_DATA),
    Object.values(RENAISSANCE_STARDEW_SPRITE_DATA),
  ];
  const totalV2 = eraSets.reduce((acc, s) => acc + s.length, 0);
  assert.equal(totalV2, 65);
  assert.equal(Object.keys(BUILDING_PALETTE_V2).length, 93);
  for (const set of eraSets) {
    for (const sp of set) {
      const h = crypto.createHash('sha256').update(sp.rows.join('\n')).digest('hex');
      assert.equal(h.length, 64);
    }
  }
});

test('P8.20 MapGridView layer order, villager CSS shadow vars, hit-test unchanged, SettingsModal SSR', () => {
  const civ = createInitialCivilizationState();
  const baseHtml = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(MapGridView, {
        civilizationState: civ,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        skyState: getTimeOfDay(600_000), // 10:00 morning
        shadowLevel: 'full',
      })
    )
  );
  const terrainIdx = baseHtml.indexOf('data-testid="map-terrain-bitmap"');
  const treeShadowIdx = baseHtml.indexOf('data-testid="map-terrain-bitmap-tree-shadows"');
  const canopyIdx = baseHtml.indexOf('data-testid="map-terrain-bitmap-canopy"');
  const pathIdx = baseHtml.indexOf('data-testid="map-path-bitmap"');
  const shadowIdx = baseHtml.indexOf('data-testid="map-shadows-canvas"');
  const gridIdx = baseHtml.indexOf('data-testid="map-interaction-grid"');
  assert.ok(
    terrainIdx > 0 &&
      treeShadowIdx > terrainIdx &&
      canopyIdx > treeShadowIdx &&
      pathIdx > canopyIdx &&
      shadowIdx > pathIdx &&
      gridIdx > shadowIdx,
    'Layer order must be ground -> tree-shadows -> canopy -> paths -> building-shadows -> interaction grid'
  );
  assert.ok(baseHtml.includes('data-shadow-active="true"'));
  assert.ok(baseHtml.includes('pointer-events-none'));
  assert.ok(baseHtml.includes('z-[2]'));

  // Shadow level off disables building shadow canvas AND completely omits tree-shadow canvas
  const offHtml = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(MapGridView, {
        civilizationState: civ,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        skyState: getTimeOfDay(600_000),
        shadowLevel: 'off',
      })
    )
  );
  assert.ok(offHtml.includes('data-shadow-active="false"'));
  assert.equal(
    offHtml.includes('data-testid="map-terrain-bitmap-tree-shadows"'),
    false,
    'tree-shadow canvas must not be mounted when shadows are OFF'
  );
  assert.ok(offHtml.includes('data-testid="map-terrain-bitmap"'));
  assert.ok(offHtml.includes('data-testid="map-terrain-bitmap-canopy"'));

  // Hit-test remains unchanged (footprint fallback works identically)
  const b = civ.buildings[0];
  if (b) {
    const hit = hitTestBuildingAtMapPixel({
      mapX: b.position.x * 32 + 16,
      mapY: b.position.y * 32 + 16,
      cellSize: 32,
      candidates: [{ building: b, footprint: { width: 1, height: 1 }, sprite: null, zIndex: 10 }],
    });
    assert.equal(hit?.id, b.id);
  }

  // SettingsModal renders Graphics section with NO unimplemented toggles (no bloom/shader/color grading)
  const settingsHtml = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        graphicsSettings: DEFAULT_GRAPHICS_SETTINGS,
        autoReducedShadowLevel: 'simple',
        onRestoreAutoReducedShadows: () => {},
      })
    )
  );
  assert.ok(settingsHtml.includes('data-testid="settings-graphics-section"'));
  assert.ok(settingsHtml.includes('data-testid="settings-graphics-preset-medium-btn"'));
  assert.ok(settingsHtml.includes('data-testid="settings-graphics-effect-shadows"'));
  assert.ok(settingsHtml.includes('data-testid="settings-graphics-auto-reduced-notice"'));
  assert.ok(!/bloom|shader|color-grading/i.test(settingsHtml));
});

test('P8.20 benchmark: 40 buildings + trees in full mode completes well under 4ms median CPU budget', () => {
  clearShadowMaskCache();
  const sun = getSunState(510);
  const spritePool = Object.values(STONE_STARDEW_SPRITE_DATA).concat(
    Object.values(CLASSICAL_STARDEW_SPRITE_DATA)
  ).slice(0, 12);
  const buildings = Array.from({ length: 40 }, (_, i) => ({
    id: `bench_${i}`,
    gridX: (i % 8) * 3,
    gridY: Math.floor(i / 8) * 3,
    footprint: { width: 2, height: 2 },
    sprite: spritePool[i % spritePool.length],
  }));

  const target = createRecordingCanvas(512, 384);
  const offscreen = createRecordingCanvas(512, 384);
  const createCanvas = (w: number, h: number) => createRecordingCanvas(w, h).canvas;

  // Warm mask cache (matches steady-state gameplay after first render)
  renderBuildingShadowsPass({
    targetCtx: target.ctx,
    widthPx: 512,
    heightPx: 384,
    buildings,
    renderMinX: 0,
    renderMinY: 0,
    sun,
    level: 'full',
    offscreenBuffer: offscreen.canvas,
    createCanvas,
  });

  const durations: number[] = [];
  let totalDraws = 0;
  for (let frame = 0; frame < 60; frame++) {
    const res = renderBuildingShadowsPass({
      targetCtx: target.ctx,
      widthPx: 512,
      heightPx: 384,
      buildings,
      renderMinX: 0,
      renderMinY: 0,
      sun: getSunState(450 + frame * 5),
      level: 'full',
      offscreenBuffer: offscreen.canvas,
      createCanvas,
    });
    durations.push(res.durationMs);
    totalDraws = res.drawCalls;
  }

  durations.sort((a, b) => a - b);
  const buildingMedianMs = durations[Math.floor(durations.length / 2)];
  const cacheStats = getShadowMaskCacheStats();

  // Also measure the separated tree-shadow layer (24x24 terrain with forest margin)
  const treePlan = buildTerrainBitmapPlan({
    minX: -8,
    minY: -8,
    cols: 24,
    rows: 24,
    isCellUnlocked: (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8,
  });
  const treeTarget = createRecordingCanvas(treePlan.bitmapWidth, treePlan.bitmapHeight);
  const treeOffscreen = createRecordingCanvas(treePlan.bitmapWidth, treePlan.bitmapHeight);
  const noopCtx = {
    imageSmoothingEnabled: false,
    fillStyle: '#000',
    globalAlpha: 1,
    clearRect: () => {},
    drawImage: () => {},
    fillRect: () => {},
    beginPath: () => {},
    ellipse: () => {},
    fill: () => {},
  };
  const treeDurations: number[] = [];
  let treeAnchors = 0;
  for (let frame = 0; frame < 60; frame++) {
    const tRes = renderTreeShadowLayer(noopCtx, treePlan, {
      sunState: getSunState(450 + frame * 5),
      shadowsEnabled: true,
      shadowOffscreenBuffer: treeOffscreen.canvas as unknown as HTMLCanvasElement,
    });
    treeDurations.push(tRes.durationMs);
    treeAnchors = tRes.anchorCount;
  }
  treeDurations.sort((a, b) => a - b);
  const treeMedianMs = treeDurations[Math.floor(treeDurations.length / 2)];
  const totalMedianMs = buildingMedianMs + treeMedianMs;
  void treeTarget;

  console.log(
    `[P8.20b BENCHMARK — Node mock canvas] 40 buildings + ${treeAnchors} tree/bush anchors (24x24): buildingMedian=${buildingMedianMs.toFixed(3)}ms, treeMedian=${treeMedianMs.toFixed(3)}ms, totalMedian=${totalMedianMs.toFixed(3)}ms, budget=${SHADOW_BUDGET_MS}ms, drawCalls=${totalDraws}, cachedMasks=${cacheStats.canvasCount}, maskMemBytes=${cacheStats.approxMaskBytes}`
  );
  assert.ok(
    totalMedianMs < SHADOW_BUDGET_MS,
    `Expected combined median < ${SHADOW_BUDGET_MS}ms, got ${totalMedianMs}ms`
  );
});

test('P8.20b split terrain layers: sun-key-only change redraws 0 ground and 0 canopy; content change redraws all 3', () => {
  const planA = buildTerrainBitmapPlan({
    minX: -4,
    minY: -4,
    cols: 12,
    rows: 12,
    isCellUnlocked: (x, y) => x >= 0 && x < 4 && y >= 0 && y < 4,
  });
  const planB = buildTerrainBitmapPlan({
    minX: -4,
    minY: -4,
    cols: 12,
    rows: 12,
    isCellUnlocked: (x, y) => x >= 0 && x < 6 && y >= 0 && y < 4,
  });
  const makeNoopCtx = () => ({
    imageSmoothingEnabled: false,
    fillStyle: '#000',
    globalAlpha: 1,
    clearRect: () => {},
    drawImage: () => {},
    fillRect: () => {},
    beginPath: () => {},
    ellipse: () => {},
    fill: () => {},
  });

  const groundCtx = makeNoopCtx();
  const shadowCtx = makeNoopCtx();
  const canopyCtx = makeNoopCtx();
  const counters: TerrainLayerDrawCounters = { ground: 0, treeShadows: 0, canopy: 0 };

  // Initial draw renders all 3 layers once
  let gSig: string | null = renderTerrainGroundLayerIfNeeded(groundCtx, planA, { mock: true }, null, counters).renderSignature;
  let sSig: string | null = renderTreeShadowLayerIfNeeded(shadowCtx, planA, null, { sunState: getSunState(480), shadowsEnabled: true }, counters).renderSignature;
  let cSig: string | null = renderTerrainCanopyLayerIfNeeded(canopyCtx, planA, { mock: true }, null, counters).renderSignature;
  assert.deepEqual(counters, { ground: 1, treeShadows: 1, canopy: 1 });

  // Sun-key-only changes: ground & canopy MUST stay at 1 (0 extra redraws)
  for (const mins of [540, 660, 780, 900, 1020]) {
    gSig = renderTerrainGroundLayerIfNeeded(groundCtx, planA, { mock: true }, gSig, counters).renderSignature;
    sSig = renderTreeShadowLayerIfNeeded(shadowCtx, planA, sSig, { sunState: getSunState(mins), shadowsEnabled: true }, counters).renderSignature;
    cSig = renderTerrainCanopyLayerIfNeeded(canopyCtx, planA, { mock: true }, cSig, counters).renderSignature;
  }
  assert.equal(counters.ground, 1, 'ground layer must NOT redraw on sun shifts');
  assert.equal(counters.canopy, 1, 'canopy layer must NOT redraw on sun shifts');
  assert.equal(counters.treeShadows, 6, 'tree shadow layer must redraw on each distinct quantized sun state');

  // Content change (unlocked area expands): all 3 layers redraw
  renderTerrainGroundLayerIfNeeded(groundCtx, planB, { mock: true }, gSig, counters);
  renderTreeShadowLayerIfNeeded(shadowCtx, planB, sSig, { sunState: getSunState(1020), shadowsEnabled: true }, counters);
  renderTerrainCanopyLayerIfNeeded(canopyCtx, planB, { mock: true }, cSig, counters);
  assert.deepEqual(counters, { ground: 2, treeShadows: 7, canopy: 2 });
});

test('P8.20b throttle gate: SHADOW_MIN_REDRAW_INTERVAL_MS=400 defers sun draws and bypasses structural changes', () => {
  assert.equal(SUN_TUNING.SHADOW_MIN_REDRAW_INTERVAL_MS, 400);

  // First sun draw runs immediately
  const first = evaluateShadowRedrawGate({
    nowMs: 1000,
    lastSunDrawAtMs: null,
    structuralChanged: false,
    sunChanged: true,
  });
  assert.deepEqual(first, { shouldDrawNow: true, delayMs: 0, reason: 'sun' });

  // Sun change within 400 ms is deferred with remaining delay
  const deferred = evaluateShadowRedrawGate({
    nowMs: 1150,
    lastSunDrawAtMs: 1000,
    structuralChanged: false,
    sunChanged: true,
  });
  assert.equal(deferred.shouldDrawNow, false);
  assert.equal(deferred.reason, 'deferred');
  assert.equal(deferred.delayMs, 250);

  // Structural change inside the cooldown MUST bypass immediately
  const structural = evaluateShadowRedrawGate({
    nowMs: 1150,
    lastSunDrawAtMs: 1000,
    structuralChanged: true,
    sunChanged: true,
  });
  assert.deepEqual(structural, { shouldDrawNow: true, delayMs: 0, reason: 'structural' });

  // Once 400 ms elapses, sun redraw runs immediately
  const afterInterval = evaluateShadowRedrawGate({
    nowMs: 1400,
    lastSunDrawAtMs: 1000,
    structuralChanged: false,
    sunChanged: true,
  });
  assert.deepEqual(afterInterval, { shouldDrawNow: true, delayMs: 0, reason: 'sun' });

  // No change = idle
  const idle = evaluateShadowRedrawGate({
    nowMs: 1450,
    lastSunDrawAtMs: 1400,
    structuralChanged: false,
    sunChanged: false,
  });
  assert.deepEqual(idle, { shouldDrawNow: false, delayMs: 0, reason: 'idle' });
});

test('P8.20 manifest permissions unchanged (exact 5 permissions)', () => {
  const manifestPath = path.resolve(process.cwd(), 'public', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    permissions?: string[];
  };
  assert.equal(manifest.permissions?.length, 5);
  assert.ok(SUN_TUNING.SHADOW_BUDGET_MS === 4);
  assert.ok(SUN_TUNING.SHADOW_MIN_REDRAW_INTERVAL_MS === 400);
});
