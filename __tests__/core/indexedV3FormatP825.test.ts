import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  BASE_V2_ORDERED_HEXES,
  BUILDING_PALETTE_V2,
  convertV2MatrixToIndexedV3,
  ERA_PALETTES_V3,
  getSpritePixelColor,
  getSpritePixelToken,
  getSpriteRowPixelCount,
  getV2CharToV3TokenMap,
  IndexedV3PaletteRegistry,
  isIndexedV3Sprite,
  iterateSpritePixels,
  MAX_V3_PALETTE_COLORS,
  PixelSpriteMatrix,
  V3_FIRST_ERA_COLOR_INDEX,
  V3_MAX_FREE_ERA_COLORS,
  V3_SHADOW_TOKEN,
  V3_TRANSPARENT_TOKEN,
  validatePixelSpriteData,
} from '../../src/ui/components/civilization/spriteData.ts';
import { STONE_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/stoneStardewSpriteData.ts';
import { BRONZE_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/bronzeStardewSpriteData.ts';
import { IRON_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/ironStardewSpriteData.ts';
import { CLASSICAL_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/classicalStardewSpriteData.ts';
import { MEDIEVAL_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/medievalStardewSpriteData.ts';
import { RENAISSANCE_STARDEW_SPRITE_DATA } from '../../src/ui/components/civilization/renaissanceStardewSpriteData.ts';
import { computeSpriteRects, PixelSprite } from '../../src/ui/components/civilization/PixelSprite.tsx';
import { getSpriteShadowMaskMetrics } from '../../src/ui/components/civilization/shadowRenderer.ts';
import { hitTestBuildingAtMapPixel } from '../../src/ui/components/civilization/buildingRenderMath.ts';
import { generateConstructionStages } from '../../src/ui/components/civilization/constructionGenerator.ts';
import {
  computeAnimationFrameRects,
  SpriteAnimationDef,
  validateSpriteAnimationDef,
} from '../../src/core/visuals/buildingAnimations.ts';
import { rasterizePixelMatrix } from '../../tools/lib/vectorRenderers.ts';
import { encodePng, parsePaletteColorRgba } from '../../tools/lib/pngCodec.ts';
import { convertPngToIndexedV3Sprite } from '../../tools/png-to-matrix.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';

const ALL_65_V2_SPRITES: readonly PixelSpriteMatrix[] = [
  ...Object.values(STONE_STARDEW_SPRITE_DATA),
  ...Object.values(BRONZE_STARDEW_SPRITE_DATA),
  ...Object.values(IRON_STARDEW_SPRITE_DATA),
  ...Object.values(CLASSICAL_STARDEW_SPRITE_DATA),
  ...Object.values(MEDIEVAL_STARDEW_SPRITE_DATA),
  ...Object.values(RENAISSANCE_STARDEW_SPRITE_DATA),
];

function computeRgbaSha256(sprite: PixelSpriteMatrix, registry?: IndexedV3PaletteRegistry): string {
  const buf = Buffer.alloc(sprite.width * sprite.height * 4);
  for (let y = 0; y < sprite.height; y++) {
    for (let x = 0; x < sprite.width; x++) {
      const px = getSpritePixelColor(sprite, x, y, registry);
      const off = (y * sprite.width + x) * 4;
      if (px.kind === 'transparent') {
        buf[off] = 0;
        buf[off + 1] = 0;
        buf[off + 2] = 0;
        buf[off + 3] = 0;
      } else {
        const [r, g, b, a] = parsePaletteColorRgba(px.color, 255);
        buf[off] = r;
        buf[off + 1] = g;
        buf[off + 2] = b;
        buf[off + 3] = a;
      }
    }
  }
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// Test-only palette with 4 extra hex colors outside BUILDING_PALETTE_V2 (starting at '5e')
const TEST_EXTRA_HEXES = ['#6b2c24', '#c9a24b', '#3d6870', '#d8e8a8'] as const;
const TEST_PALETTE_ID = 'test_p825_sample';
const TEST_REGISTRY: IndexedV3PaletteRegistry = Object.freeze({
  ...ERA_PALETTES_V3,
  [TEST_PALETTE_ID]: Object.freeze([...BASE_V2_ORDERED_HEXES, ...TEST_EXTRA_HEXES]),
});

// 16x20 (footprint 1x1, overflowTop 4) test-only indexed-v3 sprite with shadow row '01' on y=19
function buildTestSampleSprite(): PixelSpriteMatrix {
  const rows: string[] = [];
  const rowTransparent = '00'.repeat(16);
  // y=0..1 transparent
  rows.push(rowTransparent, rowTransparent);
  // y=2..3 brass spire (5f = #c9a24b, outline 27 = #3a211f)
  rows.push('000000000000275f5f27000000000000');
  rows.push('0000000000275f5f5f5f270000000000');
  // y=4..17 brick body (5e = #6b2c24) with glass window (60 = #3d6870) and gaslight (61 = #d8e8a8)
  for (let y = 4; y <= 17; y++) {
    if (y >= 8 && y <= 11) {
      rows.push('0000275e5e606161605e5e2700000000');
    } else if (y === 14) {
      rows.push('0000275e5f5f5f5f5f5e5e2700000000');
    } else {
      rows.push('0000275e5e5e5e5e5e5e5e2700000000');
    }
  }
  // y=18 dark foundation outline
  rows.push('00002727272727272727272700000000');
  // y=19 ground shadow '01' strictly on last row
  rows.push('00010101010101010101010101000000');

  return {
    id: 'test_p825_indexed_v3_16x20',
    width: 16,
    height: 20,
    overflowTop: 4,
    palette: 'indexed-v3',
    paletteId: TEST_PALETTE_ID,
    rows,
    reusedTiles: [],
  };
}

test('P8.25: V2 inheritance layout preserves all 92 opaque colors at 02..5d and leaves 162 free slots', () => {
  const v2Entries = Object.entries(BUILDING_PALETTE_V2).filter(([k]) => k !== 'S');
  assert.equal(Object.keys(BUILDING_PALETTE_V2).length, 93);
  assert.equal(v2Entries.length, 92);
  assert.equal(BASE_V2_ORDERED_HEXES.length, 92);
  assert.equal(V3_FIRST_ERA_COLOR_INDEX, 0x5e);
  assert.equal(V3_MAX_FREE_ERA_COLORS, 162);
  assert.equal(MAX_V3_PALETTE_COLORS, 254);

  const map = getV2CharToV3TokenMap();
  assert.equal(map['.'], V3_TRANSPARENT_TOKEN);
  assert.equal(map.S, V3_SHADOW_TOKEN);

  v2Entries.forEach(([key, hex], idx) => {
    const expectedToken = (idx + 2).toString(16).padStart(2, '0');
    assert.equal(map[key], expectedToken);
    assert.equal(BASE_V2_ORDERED_HEXES[idx], hex.toLowerCase());
  });

  // Production registry does NOT pollute playable catalog with Era 7 palettes
  assert.deepEqual(Object.keys(ERA_PALETTES_V3), ['base_v2']);
  assert.equal(ERA_PALETTES_V3.industrial, undefined);

  // Confirm test-only extra colors are genuinely outside BUILDING_PALETTE_V2
  const v2HexSet = new Set(BASE_V2_ORDERED_HEXES);
  for (const hex of TEST_EXTRA_HEXES) {
    assert.equal(v2HexSet.has(hex), false, `${hex} should be outside V2`);
  }
});

test('P8.25: v2 -> indexed-v3 -> RGBA -> SHA-256 round-trip matches 65/65 existing sprites identically', () => {
  assert.equal(ALL_65_V2_SPRITES.length, 65);
  for (const v2Sprite of ALL_65_V2_SPRITES) {
    assert.equal(v2Sprite.palette, 'v2');
    const v3Sprite = convertV2MatrixToIndexedV3(v2Sprite);
    assert.equal(isIndexedV3Sprite(v3Sprite), true);
    assert.equal(v3Sprite.paletteId, 'base_v2');

    const validation = validatePixelSpriteData(v3Sprite, { allowShadowAnyRow: true });
    assert.equal(
      validation.valid,
      true,
      `Round-trip sprite ${v2Sprite.id} failed validation: ${validation.errors.join('; ')}`
    );

    const v2Hash = computeRgbaSha256(v2Sprite);
    const v3Hash = computeRgbaSha256(v3Sprite);
    assert.equal(v3Hash, v2Hash, `SHA-256 mismatch on round-trip for ${v2Sprite.id}`);

    // Also verify run-length rects match exactly (default and hideGroundShadow)
    assert.deepEqual(computeSpriteRects(v3Sprite), computeSpriteRects(v2Sprite));
    assert.deepEqual(
      computeSpriteRects(v3Sprite, { hideGroundShadow: true }),
      computeSpriteRects(v2Sprite, { hideGroundShadow: true })
    );

    // Also verify shadow metrics match exactly
    assert.deepEqual(getSpriteShadowMaskMetrics(v3Sprite).runs, getSpriteShadowMaskMetrics(v2Sprite).runs);
  }
});

test('P8.25: validator rejects invalid indexed-v3 sprites and accepts valid edge cases', () => {
  const sample = buildTestSampleSprite();
  assert.equal(
    validatePixelSpriteData(sample, { footprint: { width: 1, height: 1 }, paletteRegistry: TEST_REGISTRY }).valid,
    true
  );

  // Shadow '01' on non-last row MUST fail
  const badShadowRows = [...sample.rows];
  badShadowRows[10] = '01' + badShadowRows[10].slice(2);
  const badShadowRes = validatePixelSpriteData(
    { ...sample, rows: badShadowRows },
    { paletteRegistry: TEST_REGISTRY }
  );
  assert.equal(badShadowRes.valid, false);
  assert.match(badShadowRes.errors.join(' '), /shadow token "01" forbidden outside last row/);

  // Odd row width MUST fail
  const oddRows = [...sample.rows];
  oddRows[0] = oddRows[0] + '0';
  const oddRes = validatePixelSpriteData({ ...sample, rows: oddRows }, { paletteRegistry: TEST_REGISTRY });
  assert.equal(oddRes.valid, false);
  assert.match(oddRes.errors.join(' '), /width mismatch/);

  // Uppercase hex MUST fail
  const upperRows = [...sample.rows];
  upperRows[2] = '5F' + upperRows[2].slice(2);
  const upperRes = validatePixelSpriteData({ ...sample, rows: upperRows }, { paletteRegistry: TEST_REGISTRY });
  assert.equal(upperRes.valid, false);
  assert.match(upperRes.errors.join(' '), /2-char lowercase hex/);

  // Non-hex chars MUST fail
  const badHexRows = [...sample.rows];
  badHexRows[2] = 'zz' + badHexRows[2].slice(2);
  const badHexRes = validatePixelSpriteData({ ...sample, rows: badHexRows }, { paletteRegistry: TEST_REGISTRY });
  assert.equal(badHexRes.valid, false);

  // Out-of-range palette index MUST fail
  const oobRows = [...sample.rows];
  oobRows[2] = 'fe' + oobRows[2].slice(2);
  const oobRes = validatePixelSpriteData({ ...sample, rows: oobRows }, { paletteRegistry: TEST_REGISTRY });
  assert.equal(oobRes.valid, false);
  assert.match(oobRes.errors.join(' '), /out of range/);

  // Unknown paletteId MUST fail
  const unkRes = validatePixelSpriteData({ ...sample, paletteId: 'nope' });
  assert.equal(unkRes.valid, false);
  assert.match(unkRes.errors.join(' '), /unknown indexed-v3 paletteId/);

  // overflowTop > 32 MUST fail
  const ovRes = validatePixelSpriteData({ ...sample, overflowTop: 33 }, { paletteRegistry: TEST_REGISTRY });
  assert.equal(ovRes.valid, false);

  // 64x80 with overflowTop=32 & full-transparent rows MUST pass
  const tall64x80: PixelSpriteMatrix = {
    id: 'test_64x80_v3',
    width: 64,
    height: 80,
    overflowTop: 32,
    palette: 'indexed-v3',
    paletteId: TEST_PALETTE_ID,
    rows: [
      ...Array.from({ length: 79 }, () => '00'.repeat(64)),
      '00'.repeat(16) + '01'.repeat(32) + '00'.repeat(16),
    ],
    reusedTiles: [],
  };
  assert.equal(
    validatePixelSpriteData(tall64x80, { footprint: { width: 4, height: 3 }, paletteRegistry: TEST_REGISTRY }).valid,
    true
  );

  // >254 palette colors MUST fail
  const oversizedRegistry: IndexedV3PaletteRegistry = {
    too_big: Array.from({ length: 255 }, () => '#112233'),
  };
  const bigRes = validatePixelSpriteData(
    { ...sample, paletteId: 'too_big' },
    { paletteRegistry: oversizedRegistry }
  );
  assert.equal(bigRes.valid, false);
  assert.match(bigRes.errors.join(' '), /exceeds 254 colors/);
});

test('P8.25: test-only indexed-v3 sprite works end-to-end across render, SSR, shadow, hit-test, anim, construction & PNG tooling', () => {
  const sample = buildTestSampleSprite();

  // Unified pixel helpers
  assert.equal(getSpriteRowPixelCount(sample, sample.rows[0]), 16);
  assert.equal(getSpritePixelToken(sample, 7, 2), '5f');
  assert.deepEqual(getSpritePixelColor(sample, 7, 2, TEST_REGISTRY), {
    kind: 'opaque',
    token: '5f',
    color: '#c9a24b',
  });
  assert.equal(getSpritePixelColor(sample, 5, 19, TEST_REGISTRY).kind, 'shadow');
  const iterated = Array.from(iterateSpritePixels(sample, TEST_REGISTRY));
  assert.equal(iterated.length, 16 * 20);

  // computeSpriteRects & SSR PixelSprite (including hideGroundShadow)
  const rectsWithShadow = computeSpriteRects(sample, { paletteRegistry: TEST_REGISTRY });
  const rectsNoShadow = computeSpriteRects(sample, { hideGroundShadow: true, paletteRegistry: TEST_REGISTRY });
  assert.ok(rectsWithShadow.some((r) => r.fill === '#c9a24b'));
  assert.ok(rectsWithShadow.some((r) => r.fill === '#6b2c24'));
  assert.ok(rectsWithShadow.some((r) => r.fill === 'rgba(34, 60, 26, 0.352941)'));
  assert.equal(rectsNoShadow.some((r) => r.fill === 'rgba(34, 60, 26, 0.352941)'), false);

  const ssrFull = renderToStaticMarkup(
    React.createElement(PixelSprite, { sprite: sample, paletteRegistry: TEST_REGISTRY })
  );
  assert.ok(ssrFull.includes('fill="#c9a24b"'));
  assert.ok(ssrFull.includes('fill="rgba(34, 60, 26, 0.352941)"'));

  const ssrNoShadow = renderToStaticMarkup(
    React.createElement(PixelSprite, { sprite: sample, hideGroundShadow: true, paletteRegistry: TEST_REGISTRY })
  );
  assert.ok(ssrNoShadow.includes('fill="#c9a24b"'));
  assert.equal(ssrNoShadow.includes('rgba(34, 60, 26, 0.352941)'), false);

  // Shadow metrics exclude '00' and '01'
  const mask = getSpriteShadowMaskMetrics(sample, TEST_REGISTRY as Record<string, readonly string[]>);
  assert.equal(mask.firstOpaqueRow, 2);
  assert.equal(mask.yBase, 18);

  // Hit-test hits opaque pixel (overflow region included) and misses shadow/transparent
  const fakeBuilding = {
    id: 'b_test',
    definitionId: 'line_hearth',
    level: 1,
    position: { x: 2, y: 2 },
    placedAt: 1,
  } as unknown as BuildingInstance;
  const hitOpaque = hitTestBuildingAtMapPixel({
    mapX: 2 * 16 + 7,
    mapY: 2 * 16 - 4 + 2, // inside overflowTop row y=2
    cellSize: 16,
    minScreenTargetPx: 0,
    candidates: [{ building: fakeBuilding, footprint: { width: 1, height: 1 }, sprite: sample, zIndex: 1 }],
    paletteRegistry: TEST_REGISTRY,
  });
  assert.equal(hitOpaque?.id, 'b_test');

  const missTransparent = hitTestBuildingAtMapPixel({
    mapX: 2 * 16 + 1,
    mapY: 2 * 16 - 4 + 0, // transparent top corner
    cellSize: 16,
    minScreenTargetPx: 0,
    candidates: [{ building: fakeBuilding, footprint: { width: 1, height: 1 }, sprite: sample, zIndex: 1 }],
    paletteRegistry: TEST_REGISTRY,
  });
  assert.equal(missTransparent, null);

  // Frame-delta animation validation & rect rendering
  const validAnim: SpriteAnimationDef = {
    spriteId: sample.id,
    fps: 4,
    loop: 'loop',
    frames: [
      { patches: [{ x: 6, y: 9, rows: ['6161', '6060'] }] },
      { patches: [{ x: 6, y: 9, rows: ['0202', '6161'] }] },
    ],
  };
  assert.equal(validateSpriteAnimationDef(validAnim, sample, TEST_REGISTRY).valid, true);
  const frameRects = computeAnimationFrameRects(sample, validAnim.frames[0], TEST_REGISTRY);
  assert.deepEqual(frameRects, [
    { x: 6, y: 9, width: 2, fill: '#d8e8a8' },
    { x: 6, y: 10, width: 2, fill: '#3d6870' },
  ]);

  // Overwriting shadow row '01' MUST fail
  const overwriteShadowAnim: SpriteAnimationDef = {
    spriteId: sample.id,
    fps: 4,
    loop: 'loop',
    frames: [{ patches: [{ x: 5, y: 19, rows: ['5e'] }] }],
  };
  const owRes = validateSpriteAnimationDef(overwriteShadowAnim, sample, TEST_REGISTRY);
  assert.equal(owRes.valid, false);
  assert.match(owRes.errors.join(' '), /shadow pixel '01'/);

  // Writing shadow token '01' MUST fail
  const writeShadowAnim: SpriteAnimationDef = {
    spriteId: sample.id,
    fps: 4,
    loop: 'loop',
    frames: [{ patches: [{ x: 5, y: 10, rows: ['01'] }] }],
  };
  const wsRes = validateSpriteAnimationDef(writeShadowAnim, sample, TEST_REGISTRY);
  assert.equal(wsRes.valid, false);
  assert.match(wsRes.errors.join(' '), /cannot write shadow token '01'/);

  // Construction stage generator produces 4 valid indexed-v3 matrices
  const stages = generateConstructionStages(sample);
  assert.equal(stages.length, 4);
  for (const st of stages) {
    assert.equal(st.palette, 'indexed-v3');
    assert.equal(st.paletteId, TEST_PALETTE_ID);
    assert.equal(validatePixelSpriteData(st, { paletteRegistry: TEST_REGISTRY }).valid, true);
  }

  // PNG rasterize + convertPngToIndexedV3Sprite round-trip
  const img = rasterizePixelMatrix(sample, {}, TEST_REGISTRY);
  assert.equal(img.width, 16);
  assert.equal(img.height, 20);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fq-v3-'));
  try {
    const tmpPng = path.join(tmpDir, 'sample.png');
    fs.writeFileSync(tmpPng, encodePng(img));
    const converted = convertPngToIndexedV3Sprite({
      pngPath: tmpPng,
      spriteId: sample.id,
      paletteId: TEST_PALETTE_ID,
      overflowTop: sample.overflowTop,
      paletteRegistry: TEST_REGISTRY,
    });
    assert.equal(converted.validation.valid, true);
    assert.equal(converted.outOfPalettePixels.length, 0);
    assert.equal(converted.shadowAboveLastRow.length, 0);
    assert.equal(computeRgbaSha256(converted.sprite, TEST_REGISTRY), computeRgbaSha256(sample, TEST_REGISTRY));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P8.25: legacy 65 sprites keep exact baseline <rect> counts (zero DOM regression)', () => {
  let totalRects = 0;
  let totalNoShadow = 0;
  let maxRects = 0;
  for (const spr of ALL_65_V2_SPRITES) {
    const r = computeSpriteRects(spr).length;
    totalRects += r;
    totalNoShadow += computeSpriteRects(spr, { hideGroundShadow: true }).length;
    if (r > maxRects) maxRects = r;
  }
  assert.equal(totalRects, 38849);
  assert.equal(totalNoShadow, 38704);
  assert.equal(maxRects, 1329);
});
