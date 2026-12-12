import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import {
  ALLOWED_TINY_TOWN_HEX_SET,
  TINY_TOWN_PALETTE,
  validatePixelSpriteData,
} from '../../src/ui/components/civilization/spriteData.ts';
import {
  BRONZE_AGE_BUILDING_IDS,
  BRONZE_AGE_SPRITE_DATA,
  BRONZE_CONSTRUCTION_SPRITE_STAGES,
  BRONZE_VILLAGER_ROLES,
  IRON_VILLAGER_ROLES,
  VILLAGER_ROLES,
  VillagerSprite,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { UNIFIED_BUILDING_LINES } from '../../src/core/civilization/buildingCatalog.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

// Exact pre-5G-2 SHA-256 hashes of decoded RGBA pixels for Row 0 (Stone, y=0..15) and Row 2 (Iron, y=32..47)
const EXPECTED_TOOL_ROW0_STONE_SHA256 =
  '03a952aa2783b8f739f3a23df9c06eabc90022319af9b9b9a1f74e63c36cd946';
const EXPECTED_TOOL_ROW1_BRONZE_SHA256 =
  '4dd77ec00951330ea54075fbbfc0ce54974b1a6738f65e9d0221d774433c5d18';
const EXPECTED_TOOL_ROW2_IRON_SHA256 =
  '23f5722fa4ec1087f2db4390df59fe76a2c0fe6f14232cd88317b4ab0ab51fec';

interface DecodedPng {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  pixels: Uint8Array;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodeRgbaPng(filePath: string): DecodedPng {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Bad PNG signature: ${filePath}`);

  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks: Buffer[] = [];

  while (pos < buf.length) {
    const length = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const chunk = buf.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;

    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
    } else if (type === 'IDAT') {
      idatChunks.push(chunk);
    } else if (type === 'IEND') {
      break;
    }
  }

  assert.equal(bitDepth, 8, `${filePath} must be 8-bit`);
  assert.equal(colorType, 6, `${filePath} must be RGBA (colorType=6)`);

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * 4;
  const pixels = new Uint8Array(height * stride);

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const filterType = raw[idx++];
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const val = raw[idx++];
      const a = x >= 4 ? pixels[rowOff + x - 4] : 0;
      const b = y > 0 ? pixels[prevOff + x] : 0;
      const c = y > 0 && x >= 4 ? pixels[prevOff + x - 4] : 0;

      let recon = val;
      if (filterType === 1) recon = (val + a) & 0xff;
      else if (filterType === 2) recon = (val + b) & 0xff;
      else if (filterType === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;
      else if (filterType !== 0) throw new Error(`Unsupported PNG filter ${filterType} in ${filePath}`);

      pixels[rowOff + x] = recon;
    }
  }

  return { width, height, bitDepth, colorType, pixels };
}

test('Milestone 5G-2 Villagers: all 6 Stone & Bronze sheets are 64x64 RGBA PNGs and walk_left (Row 3) is exact per-frame horizontal flip of walk_right (Row 2)', () => {
  const allSheetRoles = [...VILLAGER_ROLES, ...BRONZE_VILLAGER_ROLES] as const;
  assert.equal(allSheetRoles.length, 6);

  for (const role of allSheetRoles) {
    const pngPath = path.join(PUBLIC_DIR, `assets/sprites/villagers/${role}.png`);
    assert.ok(fs.existsSync(pngPath), `Missing villager sheet ${pngPath}`);

    const decoded = decodeRgbaPng(pngPath);
    assert.equal(decoded.width, 64, `${role}.png width must be 64`);
    assert.equal(decoded.height, 64, `${role}.png height must be 64`);

    // Verify Row 3 (y=48..63, walk_left) is exact horizontal mirror per 16x16 frame of Row 2 (y=32..47, walk_right)
    for (let frame = 0; frame < 4; frame++) {
      let frameOpaqueCount = 0;
      for (let fy = 0; fy < 16; fy++) {
        const yRight = 32 + fy;
        const yLeft = 48 + fy;
        for (let fx = 0; fx < 16; fx++) {
          const xRight = frame * 16 + fx;
          const xLeft = frame * 16 + (15 - fx);
          const offR = (yRight * 64 + xRight) * 4;
          const offL = (yLeft * 64 + xLeft) * 4;

          if (decoded.pixels[offR + 3] > 0) frameOpaqueCount++;

          for (let ch = 0; ch < 4; ch++) {
            assert.equal(
              decoded.pixels[offL + ch],
              decoded.pixels[offR + ch],
              `${role}.png frame ${frame} (${fx},${fy}) channel ${ch} walk_left != horizontal flip of walk_right`
            );
          }
        }
      }
      assert.ok(frameOpaqueCount > 40, `${role}.png walk frame ${frame} must contain visible sprite pixels`);
    }

    // Verify Row 0 (idle) has 2 populated frames (cols 0..1) and empty cols 2..3
    for (let frame = 0; frame < 4; frame++) {
      let opaque = 0;
      for (let fy = 0; fy < 16; fy++) {
        for (let fx = 0; fx < 16; fx++) {
          const off = (fy * 64 + frame * 16 + fx) * 4;
          if (decoded.pixels[off + 3] > 0) opaque++;
        }
      }
      if (frame < 2) {
        assert.ok(opaque > 40, `${role}.png idle frame ${frame} must be populated`);
      } else {
        assert.equal(opaque, 0, `${role}.png row 0 frame ${frame} must remain transparent`);
      }
    }
  }
});

test('Milestone 5G-2 Tool Skins: Row 0 (Stone) and Row 2 (Iron) pixels of tool_skins_16.png remain bit-identical while Row 1 (Bronze) carries the updated skin', () => {
  const toolPath = path.join(PUBLIC_DIR, 'assets/sprites/era/tool_skins_16.png');
  const decoded = decodeRgbaPng(toolPath);
  assert.equal(decoded.width, 64);
  assert.equal(decoded.height, 48);

  const rowByteLength = 64 * 16 * 4;
  const row0Hash = crypto
    .createHash('sha256')
    .update(decoded.pixels.subarray(0, rowByteLength))
    .digest('hex');
  const row1Hash = crypto
    .createHash('sha256')
    .update(decoded.pixels.subarray(rowByteLength, rowByteLength * 2))
    .digest('hex');
  const row2Hash = crypto
    .createHash('sha256')
    .update(decoded.pixels.subarray(rowByteLength * 2, rowByteLength * 3))
    .digest('hex');

  assert.equal(row0Hash, EXPECTED_TOOL_ROW0_STONE_SHA256, 'Row 0 (Stone) of tool_skins_16.png must not change');
  assert.equal(row1Hash, EXPECTED_TOOL_ROW1_BRONZE_SHA256, 'Row 1 (Bronze) of tool_skins_16.png must match 5G-2 Bronze skin');
  assert.equal(row2Hash, EXPECTED_TOOL_ROW2_IRON_SHA256, 'Row 2 (Iron) of tool_skins_16.png must not change');
});

test('Milestone 5G-2 Bronze Matrices: all 10 Ancient Near East mudbrick sprites & 40 construction stages strictly stay within Tiny Town palette and have reusedTiles: []', () => {
  assert.equal(BRONZE_AGE_BUILDING_IDS.length, 10);

  for (const id of BRONZE_AGE_BUILDING_IDS) {
    const sprite = BRONZE_AGE_SPRITE_DATA[id];
    assert.ok(sprite, `Missing ${id}`);
    assert.deepStrictEqual(sprite.reusedTiles, [], `${id} must declare reusedTiles: []`);

    const val = validatePixelSpriteData(sprite);
    assert.equal(val.valid, true, `${id} validation failed: ${val.errors.join('; ')}`);

    for (const row of sprite.rows) {
      for (const ch of row) {
        if (ch === '.') continue;
        const hex = TINY_TOWN_PALETTE[ch];
        assert.ok(hex && ALLOWED_TINY_TOWN_HEX_SET.has(hex), `Out-of-palette pixel "${ch}" in ${id}`);
      }
    }

    const stages = BRONZE_CONSTRUCTION_SPRITE_STAGES[id];
    assert.equal(stages?.length, 4, `${id} must have 4 construction stages`);
    for (const stage of stages) {
      assert.deepStrictEqual(stage.reusedTiles, []);
      const sVal = validatePixelSpriteData(stage);
      assert.equal(sVal.valid, true, `${stage.id} validation failed: ${sVal.errors.join('; ')}`);
    }
  }
});

test('Milestone 5G-2 UI & Preview: #sprites, MapGridView, FocusSceneArea, and Iron VillagerSprite hue-rotate render cleanly', () => {
  const galleryHtml = renderToString(
    React.createElement(I18nProvider, { locale: 'en' }, React.createElement(SpriteGallery))
  );
  assert.ok(galleryHtml.includes('Custom Style-Synced'));
  assert.ok(galleryHtml.includes('Original pixel art (Tiny Town palette)'));
  assert.ok(galleryHtml.includes('2× (dirt)'));
  assert.equal(galleryHtml.includes('Tile #100'), false);
  assert.equal(galleryHtml.includes('Tile #88'), false);
  assert.equal(galleryHtml.includes('Tile #86'), false);

  // Verify MapGridView renders unified Bronze-band buildings + all 10 Bronze sprite matrices + Stone/Bronze/Iron villagers cleanly
  const baseCiv = createInitialCivilizationState();
  const unifiedShowcase = [
    { id: 'u_prov', definitionId: 'line_provisions', level: 6, position: { x: 0, y: 0 }, placedAt: 100 }, // bronze_line_provisions_l6_10
    { id: 'u_dwel', definitionId: 'line_dwelling', level: 6, position: { x: 3, y: 0 }, placedAt: 101 }, // bronze_line_dwelling_l6_10
    { id: 'u_wis', definitionId: 'line_wisdom', level: 6, position: { x: 7, y: 0 }, placedAt: 102 }, // bronze_line_wisdom_l6_10
    { id: 'u_surv', definitionId: 'line_survey', level: 1, position: { x: 10, y: 0 }, placedAt: 103 }, // bronze_line_survey_l1_5
    { id: 'u_work', definitionId: 'line_workshop', level: 1, position: { x: 0, y: 4 }, placedAt: 104 }, // bronze_line_workshop_l1_5
    { id: 'u_coun', definitionId: 'line_council', level: 1, position: { x: 4, y: 4 }, placedAt: 105 }, // bronze_line_council_l1
  ];
  const remainingSpriteIds = [
    'bronze_scribe_hall',
    'bronze_craft_workshop',
    'bronze_town_hall',
    'bronze_forge',
    'bronze_grain_silo',
    'bronze_watchtower',
    'bronze_longhouse',
    'bronze_market_stall',
    'bronze_irrigated_field',
    'bronze_apiary',
  ];
  const placedBuildings = [
    ...unifiedShowcase,
    ...remainingSpriteIds.map((spriteId, idx) => ({
      id: `b_${spriteId}`,
      definitionId: spriteId,
      position: { x: (idx % 4) * 4, y: 8 + Math.floor(idx / 4) * 4 },
      level: 1,
      placedAt: 200 + idx,
    })),
  ];

  const mapHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: {
          ...baseCiv,
          era: 'IRON_AGE',
          buildings: placedBuildings,
          villagers: [
            { id: 'v_elder', era: 'STONE_AGE', role: 'elder', recruitedAt: 1 },
            { id: 'v_crafter', era: 'STONE_AGE', role: 'crafter', recruitedAt: 2 },
            { id: 'v_wood', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 3 },
            { id: 'bv_smith', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 4 },
            { id: 'bv_merchant', era: 'BRONZE_AGE', role: 'merchant', recruitedAt: 5 },
            { id: 'bv_mason', era: 'BRONZE_AGE', role: 'mason', recruitedAt: 6 },
            { id: 'iv_met', era: 'IRON_AGE', role: 'metallurgist', recruitedAt: 7 },
          ],
        },
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
      })
    )
  );
  assert.equal(UNIFIED_BUILDING_LINES.length, 16);
  assert.ok(mapHtml.includes('data-sprite-id="bronze_line_provisions_l6_10"'));
  assert.ok(mapHtml.includes('data-sprite-id="bronze_line_dwelling_l6_10"'));
  assert.ok(mapHtml.includes('data-sprite-id="bronze_line_wisdom_l6_10"'));
  for (const id of BRONZE_AGE_BUILDING_IDS) {
    assert.ok(mapHtml.includes(`data-sprite-id="${id}"`), `Map missing Bronze sprite ${id}`);
  }
  assert.ok(mapHtml.includes('data-testid="map-villager-bv_smith"'));
  assert.ok(mapHtml.includes('data-testid="map-villager-bv_merchant"'));
  assert.ok(mapHtml.includes('data-testid="map-villager-bv_mason"'));
  assert.ok(mapHtml.includes('data-testid="map-villager-iv_met"'));

  // Verify FocusSceneArea + Iron hue-rotate still work with updated sheets
  const sceneHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusSceneArea, {
        era: 'BRONZE_AGE',
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Mute',
        chimeTitle: 'Sound',
        civilizationState: {
          ...baseCiv,
          era: 'BRONZE_AGE',
          founderRole: 'crafter',
          villagers: [
            { id: 'bv_s', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 1 },
            { id: 'bv_m', era: 'BRONZE_AGE', role: 'merchant', recruitedAt: 2 },
            { id: 'bv_a', era: 'BRONZE_AGE', role: 'mason', recruitedAt: 3 },
          ],
        },
      })
    )
  );
  assert.ok(sceneHtml.includes('/assets/sprites/villagers/smith.png'));
  assert.ok(sceneHtml.includes('/assets/sprites/villagers/merchant.png'));
  assert.ok(sceneHtml.includes('/assets/sprites/villagers/mason.png'));
  assert.ok(sceneHtml.includes('data-tool-skin-row="1"'));

  for (const ironRole of IRON_VILLAGER_ROLES) {
    const html = renderToString(
      React.createElement(VillagerSprite, { role: ironRole, animation: 'walk_left', reducedMotion: true })
    );
    assert.ok(html.includes('hue-rotate(195deg)'), `Missing Iron hue-rotate on ${ironRole}`);
  }
});
