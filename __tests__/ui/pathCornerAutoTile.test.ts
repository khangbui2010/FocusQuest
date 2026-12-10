import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { PathTileRecord } from '../../src/core/civilization/buildingTypes.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  createInitialCivilizationState,
  sanitizeCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import {
  PATH_BIT_E,
  PATH_BIT_N,
  PATH_BIT_S,
  PATH_BIT_W,
  PATH_CORNER_NE,
  PATH_CORNER_NW,
  PATH_CORNER_SE,
  PATH_CORNER_SW,
  PATH_CORNER_VARIANTS,
  computePathAutoTileMasks,
  computePathCornerMask,
  recomputePathNeighborhoodMasks,
} from '../../src/core/civilization/pathRules.ts';
import {
  PATH_ERA_SPRITESHEET_HOOKS,
  PATH_ERA_THEMES,
  PATH_VISUAL_ERAS,
  getAllPathCornerSpritesForEra,
  getPathCornerSpriteSpec,
  getPathSpriteSpec,
} from '../../src/ui/components/civilization/pathSprites.ts';
import {
  buildPathBitmapPlan,
  renderPathBitmap,
  renderPathBitmapIfNeeded,
} from '../../src/ui/components/civilization/pathBitmapRenderer.ts';
import { ALLOWED_TINY_TOWN_HEX_SET } from '../../src/ui/components/civilization/spriteData.ts';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import type { TerrainCanvasContext2D } from '../../src/ui/components/civilization/terrainBitmapRenderer.ts';

function renderRasterBuffer(
  cols: number,
  rows: number,
  placedPaths: readonly PathTileRecord[],
  draftPaths: readonly { x: number; y: number; era: 'BRONZE_AGE'; strokeId: string; createdAt: number }[] = []
): string[][] {
  const width = cols * 16;
  const height = rows * 16;
  const buffer: string[][] = Array.from({ length: height }, () => Array.from({ length: width }, () => '.'));

  const ctx: TerrainCanvasContext2D = {
    imageSmoothingEnabled: false,
    globalAlpha: 1,
    fillStyle: '#000',
    clearRect: (x, y, w, h) => {
      for (let py = y; py < y + h; py += 1) {
        for (let px = x; px < x + w; px += 1) {
          if (py >= 0 && py < height && px >= 0 && px < width) {
            buffer[py][px] = '.';
          }
        }
      }
    },
    drawImage: () => {},
    fillRect: (x, y, w, h) => {
      const color = String(ctx.fillStyle);
      for (let py = y; py < y + h; py += 1) {
        for (let px = x; px < x + w; px += 1) {
          if (py >= 0 && py < height && px >= 0 && px < width) {
            buffer[py][px] = color;
          }
        }
      }
    },
  };

  const plan = buildPathBitmapPlan({
    minX: 0,
    minY: 0,
    cols,
    rows,
    placedPaths,
    draftPaths,
    currentEra: 'BRONZE_AGE',
  });
  renderPathBitmap(ctx, plan);
  return buffer;
}

test('P7.9b Repro: 2x7 parallel strip renders solid seamless road without grass holes or interior borders', () => {
  const strip: PathTileRecord[] = [];
  for (let y = 0; y < 2; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      strip.push({ x, y, era: 'BRONZE_AGE', placedAt: 1 });
    }
  }

  const plan = buildPathBitmapPlan({
    minX: 0,
    minY: 0,
    cols: 7,
    rows: 2,
    placedPaths: strip,
    currentEra: 'BRONZE_AGE',
  });

  // Every cell in a solid 2x7 rectangle must have cornerMask === 0
  for (const cell of plan.cells) {
    assert.equal(cell.cornerMask, 0, `Tile (${cell.gx},${cell.gy}) inside 2x7 must have cornerMask 0`);
  }

  // Pixel raster check across every 4-tile vertex (x = 1..6, y = 1):
  // All pixels in [x*16 - 4 .. x*16 + 3, 12 .. 19] MUST be filled (no '.' grass hole)
  // AND MUST contain zero borderColor pixels.
  const buffer = renderRasterBuffer(7, 2, strip);
  const borderColor = PATH_ERA_THEMES.BRONZE_AGE.palette[PATH_ERA_THEMES.BRONZE_AGE.borderChar];
  for (let vx = 1; vx <= 6; vx += 1) {
    const pxCenter = vx * 16;
    const pyCenter = 16;
    for (let py = pyCenter - 4; py < pyCenter + 4; py += 1) {
      for (let px = pxCenter - 4; px < pxCenter + 4; px += 1) {
        assert.notEqual(
          buffer[py][px],
          '.',
          `Vertex (${vx},1) pixel (${px},${py}) must NOT be a grass hole`
        );
        assert.notEqual(
          buffer[py][px],
          borderColor,
          `Vertex (${vx},1) pixel (${px},${py}) must NOT draw interior border`
        );
      }
    }
  }
});

test('P7.9b Base tiles & 4 corner notches: bitmask=15 is 256 solid road pixels & all 5 Eras stay in Tiny Town palette', () => {
  assert.equal(PATH_CORNER_NE, 1);
  assert.equal(PATH_CORNER_SE, 2);
  assert.equal(PATH_CORNER_SW, 4);
  assert.equal(PATH_CORNER_NW, 8);
  assert.equal(PATH_CORNER_VARIANTS.length, 4);

  for (const era of PATH_VISUAL_ERAS) {
    const hook = PATH_ERA_SPRITESHEET_HOOKS[era];
    assert.equal(hook.cols, 4);
    assert.equal(hook.rows, 5);
    assert.equal(hook.sheetWidth, 64);
    assert.equal(hook.sheetHeight, 80);
    assert.equal(hook.cornerRow, 4);

    // Cross base tile (bitmask=15) must have zero '.' grass and zero borderChar/trimChar
    const crossSpec = getPathSpriteSpec(era, 15);
    const theme = PATH_ERA_THEMES[era];
    for (const row of crossSpec.sprite.rows) {
      assert.ok(!row.includes('.'), `${era} m15 must have no transparent grass pixels`);
      assert.ok(!row.includes(theme.borderChar), `${era} m15 must have no border pixels`);
      if (theme.trimChar !== theme.jointChar && theme.trimChar !== theme.baseChar && theme.trimChar !== theme.altChar) {
        assert.ok(!row.includes(theme.trimChar), `${era} m15 must have no trim pixels`);
      }
    }

    // Check all 4 corner notch pieces
    const corners = getAllPathCornerSpritesForEra(era);
    assert.equal(corners.length, 4);
    for (const corner of corners) {
      assert.equal(corner.sprite.width, 16);
      assert.equal(corner.sprite.height, 16);
      assert.ok(corner.cutoutSpans.length > 0);
      assert.ok(corner.curbSpans.length > 0);
      for (const span of corner.spans) {
        assert.ok(
          ALLOWED_TINY_TOWN_HEX_SET.has(span.color),
          `Corner color ${span.color} in ${era} must belong to Tiny Town palette`
        );
      }
    }
  }

  // Verify specific corner spec alignment: NE notch leaves (12,0) & (15,3) bordered and (13..15,0) cutout
  const neCorner = getPathCornerSpriteSpec('BRONZE_AGE', PATH_CORNER_NE);
  const neTheme = PATH_ERA_THEMES.BRONZE_AGE;
  assert.equal(neCorner.sprite.rows[0][12], neTheme.borderChar);
  assert.equal(neCorner.sprite.rows[0][13], 'G');
  assert.equal(neCorner.sprite.rows[0][15], 'G');
  assert.equal(neCorner.sprite.rows[3][15], neTheme.borderChar);
});

test('P7.9b Auto-tile cornerMask topology: L-turn, 3x3 solid block, 3x3 hollow ring, T-junction, Crossroad', () => {
  // 1. L-turn: (0,0)-(0,1)-(1,1)
  const lTurn = computePathAutoTileMasks([
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ]);
  assert.equal(lTurn.get('0,1')?.bitmask, PATH_BIT_N | PATH_BIT_E);
  assert.equal(lTurn.get('0,1')?.cornerMask, PATH_CORNER_NE);
  assert.equal(lTurn.get('0,0')?.cornerMask, 0);
  assert.equal(lTurn.get('1,1')?.cornerMask, 0);

  // Also check rendered L-turn (0,1) punches grass cutout at (13..15, 0) in 2x2 raster
  const lTurnBuf = renderRasterBuffer(2, 2, [
    { x: 0, y: 0, era: 'BRONZE_AGE', placedAt: 1 },
    { x: 0, y: 1, era: 'BRONZE_AGE', placedAt: 2 },
    { x: 1, y: 1, era: 'BRONZE_AGE', placedAt: 3 },
  ]);
  assert.equal(lTurnBuf[16][13], '.');
  assert.equal(lTurnBuf[16][15], '.');
  assert.equal(
    lTurnBuf[16][12],
    PATH_ERA_THEMES.BRONZE_AGE.palette[PATH_ERA_THEMES.BRONZE_AGE.borderChar]
  );

  // 2. 3x3 solid block: zero corners anywhere, center is bitmask 15 + cornerMask 0
  const solid3x3: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      solid3x3.push({ x, y });
    }
  }
  const solidMasks = computePathAutoTileMasks(solid3x3);
  assert.equal(solidMasks.get('1,1')?.bitmask, 15);
  assert.equal(solidMasks.get('1,1')?.cornerMask, 0);
  for (const [, val] of solidMasks) {
    assert.equal(val.cornerMask, 0);
  }

  // 3. 3x3 hollow ring (missing (1,1)): inner 4 corners face the hole!
  const ring = solid3x3.filter((c) => !(c.x === 1 && c.y === 1));
  const ringMasks = computePathAutoTileMasks(ring);
  assert.equal(ringMasks.get('0,0')?.cornerMask, PATH_CORNER_SE);
  assert.equal(ringMasks.get('2,0')?.cornerMask, PATH_CORNER_SW);
  assert.equal(ringMasks.get('2,2')?.cornerMask, PATH_CORNER_NW);
  assert.equal(ringMasks.get('0,2')?.cornerMask, PATH_CORNER_NE);
  assert.equal(ringMasks.get('1,0')?.cornerMask, 0);
  assert.equal(ringMasks.get('2,1')?.cornerMask, 0);
  assert.equal(ringMasks.get('1,2')?.cornerMask, 0);
  assert.equal(ringMasks.get('0,1')?.cornerMask, 0);

  // 4. T-junction (N+E+W around (1,1)) with NE filled & NW empty
  const occupiedT = new Set<string>(['1,1', '1,0', '2,1', '0,1', '2,0']);
  assert.equal(
    computePathCornerMask({ x: 1, y: 1 }, occupiedT, (PATH_BIT_N | PATH_BIT_E | PATH_BIT_W) as 11),
    PATH_CORNER_NW
  );

  // 5. Crossroad (N+E+S+W around (1,1)) with NE & SW diagonals missing
  const occupiedCross = new Set<string>(['1,1', '1,0', '2,1', '1,2', '0,1', '2,2', '0,0']);
  assert.equal(computePathCornerMask({ x: 1, y: 1 }, occupiedCross, 15), PATH_CORNER_NE | PATH_CORNER_SW);
});

test('P7.9b Incremental 3x3 recompute, Ghost vs Placed parity, Legacy v12 load, Signature & 64x80 vs 64x64 sheet', () => {
  // Incremental 3x3 recompute when toggling (5,5)
  const coords: Array<{ x: number; y: number }> = [];
  for (let y = 0; y <= 10; y += 1) {
    for (let x = 0; x <= 10; x += 1) {
      if (x === 5 && y === 5) continue;
      coords.push({ x, y });
    }
  }
  const initialMasks = computePathAutoTileMasks(coords);
  const occupied = new Set(coords.map((c) => `${c.x},${c.y}`));
  occupied.add('5,5');
  const afterAdd = recomputePathNeighborhoodMasks([{ x: 5, y: 5 }], occupied, initialMasks);
  assert.ok(afterAdd.updatedKeys.size <= 9, 'Adding 1 tile recomputes at most 3x3 (9 cells)');
  assert.equal(afterAdd.nextMasks.get('5,5')?.bitmask, 15);
  assert.equal(afterAdd.nextMasks.get('5,5')?.cornerMask, 0);
  assert.equal(afterAdd.nextMasks.get('4,4')?.cornerMask, 0);
  assert.equal(afterAdd.nextMasks.get('0,0')?.cornerMask, initialMasks.get('0,0')?.cornerMask);

  // Remove (5,5) -> creates hollow hole corners on diagonal neighbors strictly inside 3x3
  occupied.delete('5,5');
  const afterRemove = recomputePathNeighborhoodMasks([{ x: 5, y: 5 }], occupied, afterAdd.nextMasks);
  assert.ok(afterRemove.updatedKeys.size <= 9);
  assert.equal(afterRemove.nextMasks.has('5,5'), false);
  assert.equal(afterRemove.nextMasks.get('4,4')?.cornerMask, PATH_CORNER_SE);
  assert.equal(afterRemove.nextMasks.get('6,4')?.cornerMask, PATH_CORNER_SW);
  assert.equal(afterRemove.nextMasks.get('6,6')?.cornerMask, PATH_CORNER_NW);
  assert.equal(afterRemove.nextMasks.get('4,6')?.cornerMask, PATH_CORNER_NE);

  // Ghost vs Confirmed parity (2x2 block: 2 placed + 2 draft vs 4 placed)
  const ghostPlan = buildPathBitmapPlan({
    minX: 0,
    minY: 0,
    cols: 3,
    rows: 3,
    placedPaths: [
      { x: 0, y: 0, era: 'BRONZE_AGE', placedAt: 1 },
      { x: 1, y: 0, era: 'BRONZE_AGE', placedAt: 2 },
    ],
    draftPaths: [
      { x: 0, y: 1, era: 'BRONZE_AGE', strokeId: 's1', createdAt: 3 },
      { x: 1, y: 1, era: 'BRONZE_AGE', strokeId: 's1', createdAt: 4 },
    ],
    currentEra: 'BRONZE_AGE',
  });
  const placedPlan = buildPathBitmapPlan({
    minX: 0,
    minY: 0,
    cols: 3,
    rows: 3,
    placedPaths: [
      { x: 0, y: 0, era: 'BRONZE_AGE', placedAt: 1 },
      { x: 1, y: 0, era: 'BRONZE_AGE', placedAt: 2 },
      { x: 0, y: 1, era: 'BRONZE_AGE', placedAt: 3 },
      { x: 1, y: 1, era: 'BRONZE_AGE', placedAt: 4 },
    ],
    currentEra: 'BRONZE_AGE',
  });
  assert.deepStrictEqual(
    ghostPlan.cells.map((c) => ({ x: c.gx, y: c.gy, b: c.bitmask, cm: c.cornerMask })),
    placedPlan.cells.map((c) => ({ x: c.gx, y: c.gy, b: c.bitmask, cm: c.cornerMask }))
  );

  // Legacy v12 save compatibility: zero schema bump, dynamic cornerMask works
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 7);
  const initialCiv = createInitialCivilizationState();
  const migrated = sanitizeCivilizationState({
    ...initialCiv,
    schemaVersion: 7,
    era: 'BRONZE_AGE',
    paths: [
      { x: 4, y: 0, era: 'BRONZE_AGE', placedAt: 10 },
      { x: 5, y: 0, era: 'BRONZE_AGE', placedAt: 11 },
      { x: 4, y: 1, era: 'BRONZE_AGE', placedAt: 12 },
    ],
  });
  assert.ok(migrated);
  assert.ok(migrated.paths);
  assert.equal(migrated.paths.length, 3);
  const loadedPlan = buildPathBitmapPlan({
    minX: 4,
    minY: 0,
    cols: 2,
    rows: 2,
    placedPaths: migrated.paths,
    currentEra: migrated.era,
  });
  assert.equal(loadedPlan.cells[0].cornerMask, PATH_CORNER_SE);

  // 64x80 PNG sheet draws corner row (sy=64), 64x64 fallback skips row 4 gracefully
  const drawCalls80: Array<{ sx: number; sy: number }> = [];
  const ctxSheet: TerrainCanvasContext2D = {
    imageSmoothingEnabled: false,
    globalAlpha: 1,
    fillStyle: '#000',
    clearRect: () => {},
    drawImage: (_img, sx, sy) => {
      drawCalls80.push({ sx, sy });
    },
    fillRect: () => {},
  };
  const sheet80 = { naturalWidth: 64, naturalHeight: 80, width: 64, height: 80 };
  const sheet64 = { naturalWidth: 64, naturalHeight: 64, width: 64, height: 64 };
  const res80 = renderPathBitmapIfNeeded(ctxSheet, loadedPlan, null, { BRONZE_AGE: sheet80 });
  assert.equal(res80.drawn, true);
  assert.ok(drawCalls80.some((c) => c.sy === 64 && c.sx === 16), '64x80 sheet must draw SE corner at (16, 64)');

  drawCalls80.length = 0;
  const res64 = renderPathBitmapIfNeeded(ctxSheet, loadedPlan, res80.renderSignature, { BRONZE_AGE: sheet64 });
  assert.equal(res64.drawn, true);
  assert.ok(drawCalls80.every((c) => c.sy < 64), '64x64 legacy sheet must never sample sy=64');
});

test('P7.9b SpriteGallery Section 8 showcases 16 base tiles + 4 corner notches + live demo patterns', () => {
  const html = renderToString(
    React.createElement(I18nProvider, { locale: 'en' }, React.createElement(SpriteGallery, {}))
  );
  assert.ok(html.includes('data-testid="gallery-paths-corners"'));
  assert.ok(html.includes('data-testid="gallery-paths-demo"'));
  assert.ok(html.includes('path_bronze_age_c_ne'));
  assert.ok(html.includes('path_renaissance_c_nw'));
});
