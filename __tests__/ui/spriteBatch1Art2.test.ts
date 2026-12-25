import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { decodePng, parseHexRgba } from '../../tools/lib/pngCodec.ts';
import { BATCH1_SLOT_SPECS } from '../../tools/png-to-matrix.ts';
import {
  TINY_TOWN_PALETTE,
  STONE_AGE_SPRITE_DATA,
  validatePixelSpriteData,
} from '../../src/ui/components/civilization/spriteData.ts';
import { BATCH1_SPRITE_DATA } from '../../src/ui/components/civilization/spriteDataBatch1.ts';
import {
  BRONZE_AGE_BUILDING_IDS,
  BRONZE_AGE_SPRITE_DATA,
  IRON_AGE_BUILDING_IDS,
  IRON_AGE_SPRITE_DATA,
  PLACEHOLDER_BUILDING_SKINS,
  getAllBuildingSpritesForLine,
  getBuildingSprite,
  getBuildingSpriteForLine,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import {
  ERA_ADVANCE_ENABLED,
  UNIFIED_BUILDING_LINES,
} from '../../src/core/civilization/index.ts';
import { resolveActiveBuildingLights } from '../../src/core/visuals/buildingLights.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';

const ROOT_DIR = process.cwd();

const EXPECTED_BATCH1_MAPPINGS: ReadonlyArray<{
  readonly lineId: string;
  readonly bandId: 'STONE' | 'BRONZE' | 'IRON';
  readonly sampleLevel: number;
  readonly spriteId: string;
  readonly widthCells: number;
  readonly heightCells: number;
}> = [
  { lineId: 'line_provisions', bandId: 'STONE', sampleLevel: 1, spriteId: 'stone_line_provisions_l1_5', widthCells: 2, heightCells: 2 },
  { lineId: 'line_provisions', bandId: 'BRONZE', sampleLevel: 6, spriteId: 'bronze_line_provisions_l6_10', widthCells: 2, heightCells: 2 },
  { lineId: 'line_dwelling', bandId: 'BRONZE', sampleLevel: 6, spriteId: 'bronze_line_dwelling_l6_10', widthCells: 3, heightCells: 3 },
  { lineId: 'line_wisdom', bandId: 'BRONZE', sampleLevel: 6, spriteId: 'bronze_line_wisdom_l6_10', widthCells: 2, heightCells: 2 },
  { lineId: 'line_hearth', bandId: 'BRONZE', sampleLevel: 6, spriteId: 'bronze_line_hearth_l6_10', widthCells: 1, heightCells: 1 },
  { lineId: 'line_monument', bandId: 'BRONZE', sampleLevel: 6, spriteId: 'bronze_line_monument_l6_10', widthCells: 1, heightCells: 1 },
  { lineId: 'line_provisions', bandId: 'IRON', sampleLevel: 11, spriteId: 'iron_line_provisions_l11_15', widthCells: 2, heightCells: 2 },
  { lineId: 'line_dwelling', bandId: 'IRON', sampleLevel: 11, spriteId: 'iron_line_dwelling_l11_15', widthCells: 3, heightCells: 3 },
  { lineId: 'line_wisdom', bandId: 'IRON', sampleLevel: 11, spriteId: 'iron_line_wisdom_l11_15', widthCells: 2, heightCells: 2 },
  { lineId: 'line_hearth', bandId: 'IRON', sampleLevel: 11, spriteId: 'iron_line_hearth_l11_15', widthCells: 1, heightCells: 1 },
  { lineId: 'line_monument', bandId: 'IRON', sampleLevel: 11, spriteId: 'iron_line_monument_l11_15', widthCells: 1, heightCells: 1 },
  { lineId: 'line_survey', bandId: 'IRON', sampleLevel: 6, spriteId: 'iron_line_survey_l6_10', widthCells: 2, heightCells: 3 },
];

test('ART-2 Batch 1: all 12 Era 1-3 slots resolve non-placeholder PixelSpriteMatrix matching footprint & TINY_TOWN_PALETTE', () => {
  assert.equal(Object.keys(BATCH1_SPRITE_DATA).length, 12);

  for (const spec of EXPECTED_BATCH1_MAPPINGS) {
    const resolved = getBuildingSpriteForLine(spec.lineId, spec.sampleLevel);
    assert.ok(resolved, `Missing resolution for ${spec.lineId} Lv.${spec.sampleLevel}`);
    assert.equal(resolved.bandId, spec.bandId);
    assert.equal(resolved.spriteId, spec.spriteId, `${spec.lineId} Lv.${spec.sampleLevel} should map to ${spec.spriteId}`);
    assert.equal(resolved.isPlaceholder, false, `${spec.spriteId} must no longer be placeholder`);
    assert.equal(resolved.footprint.width, spec.widthCells);
    assert.equal(resolved.footprint.height, spec.heightCells);
    assert.ok(resolved.sprite, `Null matrix for ${spec.spriteId}`);
    assert.equal(resolved.sprite.id, spec.spriteId);
    assert.equal(resolved.sprite.width, spec.widthCells * 16);
    const expectedHeight = spec.heightCells * 16 + (resolved.sprite.overflowTop ?? 0);
    assert.equal(resolved.sprite.height, expectedHeight);
    assert.equal(resolved.sprite.rows.length, expectedHeight);

    const validation = validatePixelSpriteData(resolved.sprite, { footprint: resolved.footprint });
    assert.equal(validation.valid, true, `${spec.spriteId} palette validation failed: ${validation.errors.join('; ')}`);

    // Also verify getBuildingSprite(lineId, level) matches
    assert.equal(getBuildingSprite(spec.lineId, spec.sampleLevel), resolved.sprite);
  }
});

test('ART-2 Batch 1: pixel-for-pixel roundtrip between art_src/batch1/sprites/*.png and BATCH1_SPRITE_DATA', () => {
  for (const slot of BATCH1_SLOT_SPECS) {
    const matrix = BATCH1_SPRITE_DATA[slot.spriteId];
    assert.ok(matrix, `Missing BATCH1_SPRITE_DATA entry for ${slot.spriteId}`);

    const pngBytes = fs.readFileSync(path.join(ROOT_DIR, slot.pngRelativePath));
    const png = decodePng(pngBytes);
    assert.equal(png.width, matrix.width, `${slot.spriteId} PNG width mismatch`);
    assert.equal(png.height, matrix.height, `${slot.spriteId} PNG height mismatch`);

    let mismatchCount = 0;
    for (let y = 0; y < png.height; y++) {
      const row = matrix.rows[y];
      for (let x = 0; x < png.width; x++) {
        const idx = (y * png.width + x) * 4;
        const r = png.data[idx];
        const g = png.data[idx + 1];
        const b = png.data[idx + 2];
        const a = png.data[idx + 3];
        const ch = row[x];

        if (a === 0) {
          if (ch !== '.') mismatchCount++;
        } else {
          const hex = TINY_TOWN_PALETTE[ch];
          if (!hex) {
            mismatchCount++;
          } else {
            const [pr, pg, pb] = parseHexRgba(hex);
            if (a !== 255 || pr !== r || pg !== g || pb !== b) {
              mismatchCount++;
            }
          }
        }
      }
    }

    assert.equal(
      mismatchCount,
      0,
      `${slot.spriteId} should match source PNG pixel-for-pixel with 0 palette drift`
    );
  }
});

test('ART-2 Batch 1: placeholder count reflects 0 remaining placeholders (65/65 final bands across Eras 1-6)', () => {
  assert.equal(PLACEHOLDER_BUILDING_SKINS.length, 18);

  const byBand: Record<string, number> = {
    STONE: 0,
    BRONZE: 0,
    IRON: 0,
    CLASSICAL: 0,
    MEDIEVAL: 0,
    RENAISSANCE: 0,
    INDUSTRIAL: 0,
  };
  for (const ph of PLACEHOLDER_BUILDING_SKINS) {
    byBand[ph.bandId] = (byBand[ph.bandId] ?? 0) + 1;
  }

  assert.deepEqual(byBand, {
    STONE: 0,
    BRONZE: 0,
    IRON: 0,
    CLASSICAL: 0,
    MEDIEVAL: 0,
    RENAISSANCE: 0,
    INDUSTRIAL: 18,
  });

  // Verify total skin bands across all 18 building lines (65 final Era 1-6 + 18 Industrial placeholders)
  let totalBands = 0;
  let finalBands = 0;
  for (const line of UNIFIED_BUILDING_LINES) {
    const resolvedBands = getAllBuildingSpritesForLine(line.id);
    assert.equal(resolvedBands.length, line.skinBands?.length ?? 0, `Band count changed for ${line.id}`);
    totalBands += resolvedBands.length;
    for (const band of resolvedBands) {
      assert.deepEqual(band.footprint, line.footprint, `Footprint shifted for ${band.slotKey}`);
      if (!band.isPlaceholder) finalBands++;
    }
  }
  assert.equal(totalBands, 83);
  assert.equal(finalBands, 65);
});

test('ART-2 Batch 1: legacy sprite dictionaries, ERA_ADVANCE_ENABLED, and P8.1 buildingLights remain intact', () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);
  assert.equal(BRONZE_AGE_BUILDING_IDS.length, 10);
  assert.equal(IRON_AGE_BUILDING_IDS.length, 10);
  assert.ok(STONE_AGE_SPRITE_DATA.stone_age_foraging_post);
  assert.ok(BRONZE_AGE_SPRITE_DATA.bronze_market_stall);
  assert.ok(IRON_AGE_SPRITE_DATA.iron_quarry);

  const base = createInitialCivilizationState();
  const lights = resolveActiveBuildingLights({
    buildings: [
      { id: 'b_hearth', definitionId: 'line_hearth', level: 6, position: { x: 0, y: 0 }, placedAt: 1 },
      { id: 'b_dwelling', definitionId: 'line_dwelling', level: 11, position: { x: 2, y: 0 }, placedAt: 1 },
    ],
    jobs: [],
    chunks: base.grid.chunks,
    activeResidentsCount: 2,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.ok(lights.length >= 1, 'Night lighting should still resolve active cones for upgraded Batch 1 buildings');
});
