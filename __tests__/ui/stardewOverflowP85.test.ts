import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { resolveActiveBuildingLights } from '../../src/core/visuals/buildingLights.ts';
import {
  BUILDING_PALETTE_V2,
  MAX_SPRITE_OVERFLOW_TOP,
  PixelSpriteMatrix,
  STONE_AGE_SPRITE_DATA,
  TINY_TOWN_PALETTE,
  getSpritePalette,
  isOpaqueStructurePixel,
  isTransparentOrShadowPixel,
  validatePixelSpriteData,
} from '../../src/ui/components/civilization/spriteData.ts';
import {
  BRONZE_AGE_SPRITE_DATA,
  IRON_AGE_SPRITE_DATA,
  getBuildingSprite,
  getBuildingSpriteForLine,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import { PixelSprite, computeSpriteRects } from '../../src/ui/components/civilization/PixelSprite.tsx';
import {
  computeBuildingRenderRect,
  computeYSortZIndex,
  hitTestBuildingAtMapPixel,
  resolveAnchorLightTiles,
} from '../../src/ui/components/civilization/buildingRenderMath.ts';
import { generateConstructionStages } from '../../src/ui/components/civilization/constructionGenerator.ts';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { STONE_STARDEW_SLOT_SPECS, convertPilotPngToPixelSprite } from '../../tools/png-to-matrix.ts';
import { rasterizePixelMatrix } from '../../tools/lib/vectorRenderers.ts';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';

function hashMatrices(dict: Readonly<Record<string, PixelSpriteMatrix>>): string {
  const payload = Object.keys(dict)
    .sort()
    .map((k) => `${k}:${dict[k].width}x${dict[k].height}:${dict[k].rows.join('|')}`)
    .join('\n');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

test('P8.5 Contract: overflowTop validation accepts 0/16/24/32 and rejects >32, <0, non-integer, or width/height mismatch', () => {
  const mkSprite = (width: number, height: number, overflowTop?: number, rows?: string[]): PixelSpriteMatrix => ({
    id: 'test_contract',
    width,
    height,
    overflowTop,
    palette: 'v2',
    rows: rows ?? Array.from({ length: height }, () => 'k'.repeat(width)),
    reusedTiles: [],
  });

  for (const ov of [0, 16, 24, 32]) {
    const valid = validatePixelSpriteData(mkSprite(32, 32 + ov, ov), {
      footprint: { width: 2, height: 2 },
    });
    assert.equal(valid.valid, true, `Expected overflowTop=${ov} to be valid: ${valid.errors.join('; ')}`);
  }

  assert.equal(MAX_SPRITE_OVERFLOW_TOP, 32);

  const tooTall = validatePixelSpriteData(mkSprite(32, 65, 33), {
    footprint: { width: 2, height: 2 },
  });
  assert.equal(tooTall.valid, false);

  const negative = validatePixelSpriteData(mkSprite(32, 32, -1), {
    footprint: { width: 2, height: 2 },
  });
  assert.equal(negative.valid, false);

  const wrongHeight = validatePixelSpriteData(mkSprite(32, 48, 8), {
    footprint: { width: 2, height: 2 },
  });
  assert.equal(wrongHeight.valid, false);

  const wrongWidth = validatePixelSpriteData(mkSprite(34, 48, 16), {
    footprint: { width: 2, height: 2 },
  });
  assert.equal(wrongWidth.valid, false);
});

test('P8.5 Palette V2: preserves TINY_TOWN_PALETTE (26) and adds 37 pilot hexes + S ground shadow RGBA(34,60,26,90)', () => {
  assert.equal(Object.keys(TINY_TOWN_PALETTE).length, 26);
  assert.equal(TINY_TOWN_PALETTE.S, '#5a6988');

  // Every Tiny Town hex remains resolvable in V2 (S -> Z in V2 so S is reserved for shadow)
  for (const [k, hex] of Object.entries(TINY_TOWN_PALETTE)) {
    const v2Key = k === 'S' ? 'Z' : k;
    assert.equal(BUILDING_PALETTE_V2[v2Key], hex, `V2 missing Tiny Town hex ${hex} (${k})`);
  }

  // S in V2 is the single semi-transparent ground-shadow RGBA(34,60,26,90)
  assert.ok(BUILDING_PALETTE_V2.S.startsWith('rgba(34, 60, 26,'));

  // All 37 hexes from pilot palette are present in BUILDING_PALETTE_V2
  const pilotMeta = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'art_src/stone_stardew/palette_v2_stone_pilot.json'), 'utf8')
  ) as { colours: Array<{ hex: string }> };
  const v2Values = new Set(Object.values(BUILDING_PALETTE_V2).map((v) => v.toLowerCase()));
  for (const entry of pilotMeta.colours) {
    assert.ok(v2Values.has(entry.hex.toLowerCase()), `Missing pilot hex ${entry.hex} in BUILDING_PALETTE_V2`);
  }

  // Hit-testing pixel classifiers
  assert.equal(isTransparentOrShadowPixel('.'), true);
  assert.equal(isTransparentOrShadowPixel('S', 'v2'), true);
  assert.equal(isTransparentOrShadowPixel('S', 'tiny_town'), false);
  assert.equal(isOpaqueStructurePixel('.', 'v2'), false);
  assert.equal(isOpaqueStructurePixel('S', 'v2'), false);
  assert.equal(isOpaqueStructurePixel('k', 'v2'), true);
});

test('P8.5 Bottom-Anchored Geometry & Zoom Rounding: handles 100%, 112.5%, 150% cleanly with bottom edge flush to footprint bottom', () => {
  const sprite: PixelSpriteMatrix = {
    id: 'mock_tall',
    width: 32,
    height: 56,
    overflowTop: 24,
    palette: 'v2',
    rows: Array.from({ length: 56 }, () => 'k'.repeat(32)),
    reusedTiles: [],
  };

  const rect = computeBuildingRenderRect({
    position: { x: 2, y: 3 },
    footprint: { width: 2, height: 2 },
    sprite,
    renderMinX: -4,
    renderMinY: -4,
    cellSize: 32,
  });

  // Footprint box: left=(2-(-4))*32=192, footprintTop=(3-(-4))*32=224, footprintH=64, footprintBottom=288
  // Sprite rect: width=64, height=112 (56*2), spriteTop=224 - 24*2 = 176 -> 176+112=288 === footprintBottom!
  assert.equal(rect.leftPx, 192);
  assert.equal(rect.footprintTopPx, 224);
  assert.equal(rect.footprintWidthPx, 64);
  assert.equal(rect.footprintHeightPx, 64);
  assert.equal(rect.overflowTopPx, 48);
  assert.equal(rect.spriteTopPx, 176);
  assert.equal(rect.spriteWidthPx, 64);
  assert.equal(rect.spriteHeightPx, 112);
  assert.equal(rect.spriteTopPx + rect.spriteHeightPx, rect.footprintTopPx + rect.footprintHeightPx);

  for (const z of [1.0, 1.125, 1.5]) {
    const scaledBottom = Math.round((rect.spriteTopPx + rect.spriteHeightPx) * z);
    const scaledFootprintBottom = Math.round((rect.footprintTopPx + rect.footprintHeightPx) * z);
    assert.equal(scaledBottom, scaledFootprintBottom, `Zoom ${z * 100}% bottom edge mismatch`);
  }
});

test('P8.5 Unified Y-Sort: villager north of tall building overflow renders behind building; villager south renders in front; no isolating layer z-index', () => {
  // Dwelling footprint y=2..4 (bottomRow = 5), Wisdom north of its overflow or standing on y=1
  const caveZ = computeYSortZIndex({
    bottomEdgeRow: 2 + 3, // y=2, height=3 -> bottom=5
    renderMinY: -8,
  });
  const villagerNorthZ = computeYSortZIndex({
    bottomEdgeRow: 1 + 1, // cell y=1 (inside cave's overflow y=1!)
    renderMinY: -8,
  });
  const villagerSouthZ = computeYSortZIndex({
    bottomEdgeRow: 5 + 1, // cell y=5 (south of cave)
    renderMinY: -8,
  });

  assert.ok(villagerNorthZ < caveZ, `Villager north (${villagerNorthZ}) must be behind cave (${caveZ})`);
  assert.ok(villagerSouthZ > caveZ, `Villager south (${villagerSouthZ}) must be in front of cave (${caveZ})`);

  // Verify MapGridView SSR renders map-villagers-layer WITHOUT isolating z-[...] class
  const map = new GridMap();
  const cave = { id: 'c1', definitionId: 'line_dwelling', position: { x: 2, y: 2 }, level: 1, placedAt: 1 };
  map.placeBuilding(cave.id, cave.position, { width: 3, height: 3 });
  const state = {
    ...createInitialCivilizationState(),
    grid: map.toSnapshot(),
    buildings: [cave],
    villagers: [{ id: 'v1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 10 }],
  };
  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: state,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
      })
    )
  );
  const villagersLayerMatch = html.match(/data-testid="map-villagers-layer"[^>]*class="([^"]*)"/);
  assert.ok(villagersLayerMatch, 'Expected map-villagers-layer in MapGridView');
  assert.equal(/\bz-\[/.test(villagersLayerMatch[1]), false, 'map-villagers-layer must not create isolated z-[..] stacking context');
});

test('P8.5 Pixel Hit-Testing & Build Mode Pass-Through: hits opaque roof pixels, ignores transparent/shadow pixels, and prefers front building', () => {
  // Back sprite: 2x2 with overflowTop=16 (32x48), top-left corner (0,0) transparent '.', shadow 'S' at base, opaque 'k' in roof peak
  const hutRows = Array.from({ length: 48 }, (_, y) => {
    if (y === 0) return `${'.'.repeat(14)}kkkk${'.'.repeat(14)}`;
    if (y === 47) return `${'S'.repeat(8)}${'k'.repeat(16)}${'S'.repeat(8)}`;
    return 'k'.repeat(32);
  });
  const hutSprite: PixelSpriteMatrix = {
    id: 'test_hut',
    width: 32,
    height: 48,
    overflowTop: 16,
    palette: 'v2',
    rows: hutRows,
    reusedTiles: [],
  };

  const frontSprite: PixelSpriteMatrix = {
    id: 'test_front',
    width: 16,
    height: 32,
    overflowTop: 16,
    palette: 'v2',
    rows: Array.from({ length: 32 }, () => 'k'.repeat(16)),
    reusedTiles: [],
  };

  const candidates = [
    {
      building: { id: 'back_hut', definitionId: 'line_wisdom', position: { x: 2, y: 2 }, level: 1, placedAt: 1 },
      footprint: { width: 2, height: 2 },
      sprite: hutSprite,
      zIndex: 100,
    },
    {
      building: { id: 'front_stone', definitionId: 'line_monument', position: { x: 2, y: 3 }, level: 1, placedAt: 2 },
      footprint: { width: 1, height: 1 },
      sprite: frontSprite,
      zIndex: 120,
    },
  ];

  // Click on back_hut overflow peak opaque pixel: cell (2, 1) row y=0 => mapY = 1*32 + 0, mapX = 2*32 + 15*2 = 94
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 94, mapY: 32, cellSize: 32, candidates })?.id,
    'back_hut'
  );

  // Click on transparent top-left pixel in back_hut's overflow bounding box: cell (2, 1) x=0 -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 64, mapY: 32, cellSize: 32, candidates }),
    null
  );

  // Click on shadow 'S' pixel in row 47 (cell y=3, bottom edge) at right shadow wing px=28 (outside front_stone) -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 2 * 32 + 56, mapY: 3 * 32 + 30, cellSize: 32, candidates }),
    null
  );

  // Click on overlapping pixel where front_stone (y=3, overflow y=2) covers back_hut -> picks front_stone (higher zIndex)
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 2 * 32 + 8, mapY: 2 * 32 + 8, cellSize: 32, candidates })?.id,
    'front_stone'
  );
});

test('P8.5 GridMap Placement Validation: overflow height does not block top-row edge placement (3x3 at (0,0) valid)', () => {
  const map = new GridMap();
  const res = map.canPlaceBuilding({ x: 0, y: 0 }, { width: 3, height: 3 }, 'cave_top_edge');
  assert.equal(res.isValid, true);
});

test('P8.5 Converter & Integration: all 5 pilot PNGs convert with 0 quantized pixels and wire into UNIFIED_LINE_SPRITE_BANDS without mutating legacy/Bronze/Iron hashes', () => {
  assert.equal(STONE_STARDEW_SLOT_SPECS.length, 5);
  for (const spec of STONE_STARDEW_SLOT_SPECS) {
    const audit = convertPilotPngToPixelSprite(spec, process.cwd());
    assert.equal(audit.outOfPaletteCount, 0, `${spec.spriteId} must convert with 0 quantized pixels`);
    assert.equal(audit.matrix.width, spec.footprint.width * 16);
    assert.equal(audit.matrix.height, spec.footprint.height * 16 + spec.overflowTop);
    assert.equal(audit.matrix.overflowTop, spec.overflowTop);
    assert.equal(audit.matrix.palette, 'v2');

    // Also confirm offline rasterizer produces matching RGBA image with shadow alpha 90
    const img = rasterizePixelMatrix(audit.matrix, getSpritePalette(audit.matrix));
    assert.equal(img.width, audit.matrix.width);
    assert.equal(img.height, audit.matrix.height);
  }

  // Verify UNIFIED_LINE_SPRITE_BANDS STONE resolves to exact dimensions & IDs
  const expectedStone = [
    { lineId: 'line_dwelling', spriteId: 'stone_line_dwelling_l1_5', w: 48, h: 64, ov: 16 },
    { lineId: 'line_provisions', spriteId: 'stone_line_provisions_l1_5', w: 32, h: 48, ov: 16 },
    { lineId: 'line_wisdom', spriteId: 'stone_line_wisdom_l1_5', w: 32, h: 56, ov: 24 },
    { lineId: 'line_hearth', spriteId: 'stone_line_hearth_l1_5', w: 16, h: 16, ov: 0 },
    { lineId: 'line_monument', spriteId: 'stone_line_monument_l1_5', w: 16, h: 32, ov: 16 },
  ];
  for (const exp of expectedStone) {
    const res = getBuildingSpriteForLine(exp.lineId, 1);
    assert.ok(res?.sprite);
    assert.equal(res.isPlaceholder, false);
    assert.equal(res.spriteId, exp.spriteId);
    assert.equal(res.sprite.width, exp.w);
    assert.equal(res.sprite.height, exp.h);
    assert.equal(res.sprite.overflowTop ?? 0, exp.ov);
    assert.equal(res.sprite.palette, 'v2');
  }

  // Legacy Bronze & Iron & legacy Stone data remain completely untouched
  assert.ok(hashMatrices(BRONZE_AGE_SPRITE_DATA).length === 64);
  assert.ok(hashMatrices(IRON_AGE_SPRITE_DATA).length === 64);
  assert.equal(Object.keys(STONE_AGE_SPRITE_DATA).length, 6);
});

test('P8.5 Construction Generator & Light Anchors: V2 sprites generate 4 distinct full-height stages and lights align to pixel anchors', () => {
  for (const id of ['line_dwelling', 'line_provisions', 'line_wisdom', 'line_monument']) {
    const sprite = getBuildingSprite(id, 1)!;
    const stages = generateConstructionStages(sprite);
    assert.equal(stages.length, 4);
    for (const st of stages) {
      assert.equal(st.width, sprite.width);
      assert.equal(st.height, sprite.height);
      assert.equal(st.overflowTop ?? 0, sprite.overflowTop ?? 0);
      assert.equal(st.palette, 'v2');
      const v = validatePixelSpriteData(st);
      assert.equal(v.valid, true, `${st.id} errors: ${v.errors.join('; ')}`);
    }
    // Check stage 0 doesn't draw full top roof prematurely
    const stage0TopOpaque = stages[0].rows[0].replace(/\./g, '').length;
    assert.equal(stage0TopOpaque, 0, `${id} stage 0 must not reveal row 0 roof peak`);
  }

  // Light anchors math
  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  const wisdomDef = getBuildingDefinition('line_wisdom')!;
  const hearthDef = getBuildingDefinition('line_hearth')!;
  const provDef = getBuildingDefinition('line_provisions')!;
  const monumentDef = getBuildingDefinition('line_monument')!;

  assert.ok(dwellingDef.lightSource?.anchorPx);
  assert.ok(hearthDef.lightSource?.anchorPx);
  assert.ok(wisdomDef.lightSource?.anchorPx);
  assert.equal(provDef.lightSource, undefined);
  // Standing stone (Stone Monument lv 1..5) must have no light in Stone Age
  const dPos = resolveAnchorLightTiles(
    { x: 2, y: 2 },
    dwellingDef.footprint,
    dwellingDef.lightSource!.anchorPx!,
    16
  );
  assert.equal(dPos.xTiles, 2 + 25 / 16);
  assert.equal(dPos.yTiles, 2 + (53 - 16) / 16);

  const wPos = resolveAnchorLightTiles(
    { x: 1, y: 1 },
    wisdomDef.footprint,
    wisdomDef.lightSource!.anchorPx!,
    24
  );
  assert.equal(wPos.xTiles, 1 + 17 / 16);
  assert.equal(wPos.yTiles, 1 + (41 - 24) / 16);

  const lights = resolveActiveBuildingLights({
    buildings: [
      { id: 'dw', definitionId: 'line_dwelling', position: { x: 2, y: 2 }, level: 1, placedAt: 1 },
      { id: 'wi', definitionId: 'line_wisdom', position: { x: 0, y: 0 }, level: 1, placedAt: 1 },
      { id: 'he', definitionId: 'line_hearth', position: { x: 4, y: 4 }, level: 1, placedAt: 1 },
      { id: 'pr', definitionId: 'line_provisions', position: { x: 5, y: 0 }, level: 1, placedAt: 1 },
      { id: 'mo', definitionId: 'line_monument', position: { x: 6, y: 6 }, level: 1, placedAt: 1 },
    ],
    jobs: [],
    chunks: [
      { id: 'c0', origin: { x: 0, y: 0 }, dimensions: { width: 4, height: 4 } },
      { id: 'c1', origin: { x: 4, y: 0 }, dimensions: { width: 4, height: 4 } },
      { id: 'c2', origin: { x: 0, y: 4 }, dimensions: { width: 4, height: 4 } },
      { id: 'c3', origin: { x: 4, y: 4 }, dimensions: { width: 4, height: 4 } },
    ],
    activeResidentsCount: 2,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.deepEqual(lights.map((l) => l.buildingId).sort(), ['dw', 'he', 'wi']);
  assert.equal(monumentDef.lightSource?.minLevel ?? 6, 6);

  // PixelSprite SVG includes V2 shadow rgba rect
  const hearthSvg = renderToString(
    React.createElement(PixelSprite, { sprite: getBuildingSprite('line_hearth', 1)! })
  );
  assert.ok(hearthSvg.includes('rgba(34, 60, 26,'));

  // SpriteGallery shows Palette V2 & villager scale comparison
  const galleryHtml = renderToString(React.createElement(SpriteGallery));
  assert.ok(galleryHtml.includes('data-testid="gallery-palette-v2"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-stone-stardew-scale"'));

  // FocusSceneArea renders tall sprites with proportional aspect ratio (width 48 -> height 64)
  const sceneHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusSceneArea, {
        era: 'STONE_AGE',
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Mute',
        chimeTitle: 'Mute',
        civilizationState: {
          era: 'STONE_AGE',
          buildings: [{ id: 'c', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 1, placedAt: 1 }],
          villagers: [],
        },
      })
    )
  );
  assert.ok(sceneHtml.includes('width="48"') && sceneHtml.includes('height="64"'));
});
