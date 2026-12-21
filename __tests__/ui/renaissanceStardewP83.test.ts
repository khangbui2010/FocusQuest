import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { RELEASE_MAX_ERA } from '../../src/core/civilization/constants.ts';
import {
  getBuildingDefinition,
  UNIFIED_BUILDING_LINES,
} from '../../src/core/civilization/buildingCatalog.ts';
import type { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../../src/core/civilization/civilizationState.ts';
import { resolveActiveBuildingLights } from '../../src/core/visuals/buildingLights.ts';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import {
  computeBuildingRenderRect,
  computeYSortZIndex,
  hitTestBuildingAtMapPixel,
} from '../../src/ui/components/civilization/buildingRenderMath.ts';
import {
  BRONZE_V2_EXTRA_PALETTE,
  BUILDING_PALETTE_V2,
  CLASSICAL_V2_EXTRA_PALETTE,
  IRON_V2_EXTRA_PALETTE,
  MEDIEVAL_V2_EXTRA_PALETTE,
  PILOT_V2_EXTRA_PALETTE,
  RENAISSANCE_V2_EXTRA_PALETTE,
  TINY_TOWN_PALETTE,
  type PixelSpriteMatrix,
} from '../../src/ui/components/civilization/spriteData.ts';
import {
  BRONZE_STARDEW_SPRITE_DATA,
  CLASSICAL_STARDEW_SPRITE_DATA,
  getAllBuildingSpritesForLine,
  getBuildingSprite,
  getBuildingSpriteForLine,
  getGeneratedConstructionStages,
  IRON_STARDEW_SPRITE_DATA,
  MEDIEVAL_STARDEW_SPRITE_DATA,
  PLACEHOLDER_BUILDING_SKINS,
  RENAISSANCE_STARDEW_SPRITE_DATA,
  STONE_STARDEW_SPRITE_DATA,
} from '../../src/ui/components/civilization/spriteRegistry.ts';

interface RenaissanceSlotSpec {
  readonly lineId: string;
  readonly matrixId: string;
  readonly spriteId: string;
  readonly width: number;
  readonly height: number;
  readonly overflowTop: number;
  readonly footprintW: number;
  readonly footprintH: number;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly sha8: string;
  readonly expectedEn: string;
  readonly expectedVi: string;
  readonly expectedLightCount: number;
}

const RENAISSANCE_SLOT_SPECS: readonly RenaissanceSlotSpec[] = Object.freeze([
  { lineId: 'line_provisions', matrixId: 'provisions_l31_39', spriteId: 'renaissance_line_provisions_l31_39', width: 32, height: 40, overflowTop: 8, footprintW: 2, footprintH: 2, minLevel: 31, maxLevel: 39, sha8: '4c603dba', expectedEn: 'Granary', expectedVi: 'Kho thóc Phục Hưng', expectedLightCount: 0 },
  { lineId: 'line_dwelling', matrixId: 'dwelling_l31_39', spriteId: 'renaissance_line_dwelling_l31_39', width: 48, height: 64, overflowTop: 16, footprintW: 3, footprintH: 3, minLevel: 31, maxLevel: 39, sha8: '95475685', expectedEn: 'Palazzo', expectedVi: 'Dinh thự palazzo', expectedLightCount: 1 },
  { lineId: 'line_wisdom', matrixId: 'wisdom_l31_39', spriteId: 'renaissance_line_wisdom_l31_39', width: 32, height: 48, overflowTop: 16, footprintW: 2, footprintH: 2, minLevel: 31, maxLevel: 39, sha8: '29dd8e7a', expectedEn: 'Renaissance Library', expectedVi: 'Thư viện Phục Hưng', expectedLightCount: 0 },
  { lineId: 'line_hearth', matrixId: 'hearth_l31_39', spriteId: 'renaissance_line_hearth_l31_39', width: 16, height: 32, overflowTop: 16, footprintW: 1, footprintH: 1, minLevel: 31, maxLevel: 39, sha8: 'e6011be7', expectedEn: 'Bronze Lantern Column', expectedVi: 'Cột đèn đồng', expectedLightCount: 1 },
  { lineId: 'line_monument', matrixId: 'monument_l31_39', spriteId: 'renaissance_line_monument_l31_39', width: 16, height: 48, overflowTop: 32, footprintW: 1, footprintH: 1, minLevel: 31, maxLevel: 39, sha8: '473a8068', expectedEn: 'Obelisk', expectedVi: 'Đài obelisk', expectedLightCount: 0 },
  { lineId: 'line_survey', matrixId: 'survey_l26_34', spriteId: 'renaissance_line_survey_l26_34', width: 32, height: 80, overflowTop: 32, footprintW: 2, footprintH: 3, minLevel: 26, maxLevel: 34, sha8: 'a82bf130', expectedEn: 'Campanile', expectedVi: 'Tháp chuông', expectedLightCount: 1 },
  { lineId: 'line_workshop', matrixId: 'workshop_l26_34', spriteId: 'renaissance_line_workshop_l26_34', width: 48, height: 48, overflowTop: 16, footprintW: 3, footprintH: 2, minLevel: 26, maxLevel: 34, sha8: 'ee1abeb9', expectedEn: 'Glassworks & Foundry', expectedVi: 'Xưởng thủy tinh và đúc', expectedLightCount: 1 },
  { lineId: 'line_aqueduct', matrixId: 'aqueduct_l21_29', spriteId: 'renaissance_line_aqueduct_l21_29', width: 48, height: 40, overflowTop: 8, footprintW: 3, footprintH: 2, minLevel: 21, maxLevel: 29, sha8: '5c32864f', expectedEn: 'Grand Fountain', expectedVi: 'Đài phun nước lớn', expectedLightCount: 0 },
  { lineId: 'line_guildhouse', matrixId: 'guildhouse_l21_29', spriteId: 'renaissance_line_guildhouse_l21_29', width: 48, height: 72, overflowTop: 24, footprintW: 3, footprintH: 3, minLevel: 21, maxLevel: 29, sha8: '0c96a46d', expectedEn: 'Dutch Guildhall', expectedVi: 'Hội quán kiểu Hà Lan', expectedLightCount: 0 },
  { lineId: 'line_amphitheater', matrixId: 'amphitheater_l16_24', spriteId: 'renaissance_line_amphitheater_l16_24', width: 32, height: 64, overflowTop: 16, footprintW: 2, footprintH: 3, minLevel: 16, maxLevel: 24, sha8: '95978b77', expectedEn: 'Playhouse', expectedVi: 'Nhà hát gỗ', expectedLightCount: 0 },
  { lineId: 'line_academy', matrixId: 'academy_l16_24', spriteId: 'renaissance_line_academy_l16_24', width: 48, height: 48, overflowTop: 16, footprintW: 3, footprintH: 2, minLevel: 16, maxLevel: 24, sha8: '153b5380', expectedEn: 'University College', expectedVi: 'Trường đại học', expectedLightCount: 0 },
  { lineId: 'line_council', matrixId: 'council_l5', spriteId: 'renaissance_line_council_l5', width: 64, height: 80, overflowTop: 32, footprintW: 4, footprintH: 3, minLevel: 5, maxLevel: 5, sha8: '4402ee75', expectedEn: 'Palazzo Comunale', expectedVi: 'Tòa thị chính Phục Hưng', expectedLightCount: 2 },
  { lineId: 'line_windmill', matrixId: 'windmill_l9_17', spriteId: 'renaissance_line_windmill_l9_17', width: 32, height: 64, overflowTop: 32, footprintW: 2, footprintH: 2, minLevel: 9, maxLevel: 17, sha8: '342f6a18', expectedEn: 'Tower Mill', expectedVi: 'Cối xay gió tháp', expectedLightCount: 0 },
  { lineId: 'line_keep', matrixId: 'keep_l9_17', spriteId: 'renaissance_line_keep_l9_17', width: 48, height: 72, overflowTop: 24, footprintW: 3, footprintH: 3, minLevel: 9, maxLevel: 17, sha8: 'dddcb9b7', expectedEn: 'Bastioned Fortress', expectedVi: 'Pháo đài có tháp', expectedLightCount: 2 },
  { lineId: 'line_printing_press', matrixId: 'printing_press_l1_9', spriteId: 'renaissance_line_printing_press_l1_9', width: 32, height: 48, overflowTop: 16, footprintW: 2, footprintH: 2, minLevel: 1, maxLevel: 9, sha8: 'd05e57a9', expectedEn: 'Printing Press', expectedVi: 'Nhà in', expectedLightCount: 0 },
  { lineId: 'line_observatory', matrixId: 'observatory_l1_9', spriteId: 'renaissance_line_observatory_l1_9', width: 48, height: 80, overflowTop: 32, footprintW: 3, footprintH: 3, minLevel: 1, maxLevel: 9, sha8: '9522b6c7', expectedEn: 'Observatory', expectedVi: 'Đài thiên văn', expectedLightCount: 5 },
]);

function computeSpriteSha8(sprite: PixelSpriteMatrix): string {
  const buf = Buffer.alloc(sprite.width * sprite.height * 4);
  for (let y = 0; y < sprite.height; y++) {
    const row = sprite.rows[y];
    assert.equal(row.length, sprite.width, `${sprite.id} row ${y} width mismatch`);
    for (let x = 0; x < sprite.width; x++) {
      const ch = row[x];
      const off = (y * sprite.width + x) * 4;
      if (ch === '.') {
        buf[off] = 0;
        buf[off + 1] = 0;
        buf[off + 2] = 0;
        buf[off + 3] = 0;
      } else if (ch === 'S') {
        buf[off] = 34;
        buf[off + 1] = 60;
        buf[off + 2] = 26;
        buf[off + 3] = 90;
      } else {
        const hex = BUILDING_PALETTE_V2[ch];
        assert.ok(hex && hex.startsWith('#'), `${sprite.id} invalid palette key "${ch}" at (${x},${y})`);
        buf[off] = parseInt(hex.slice(1, 3), 16);
        buf[off + 1] = parseInt(hex.slice(3, 5), 16);
        buf[off + 2] = parseInt(hex.slice(5, 7), 16);
        buf[off + 3] = 255;
      }
    }
  }
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
}

function hashDict(dict: Readonly<Record<string, PixelSpriteMatrix>>): string {
  const h = crypto.createHash('sha256');
  for (const key of Object.keys(dict).sort()) {
    const s = dict[key];
    h.update(`${s.id}:${s.width}x${s.height}:${s.overflowTop ?? 0}:${s.palette ?? ''}:${s.rows.join('|')}\n`);
  }
  return h.digest('hex');
}

function makeBuildingInstance(id: string, lineId: string, level: number, x = 2, y = 2): BuildingInstance {
  return {
    id,
    definitionId: lineId,
    level,
    position: { x, y },
    placedAt: 0,
  };
}

test('P8.3 Palette V2: reaches full 93/93 ASCII capacity (+3 Renaissance verdigris hexes) with zero duplicates', () => {
  assert.equal(Object.isFrozen(RENAISSANCE_V2_EXTRA_PALETTE), true);
  assert.equal(Object.isFrozen(BUILDING_PALETTE_V2), true);
  assert.equal(Object.keys(TINY_TOWN_PALETTE).length, 26);
  assert.equal(Object.keys(PILOT_V2_EXTRA_PALETTE).length, 37);
  assert.equal(Object.keys(BRONZE_V2_EXTRA_PALETTE).length, 3);
  assert.equal(Object.keys(IRON_V2_EXTRA_PALETTE).length, 6);
  assert.equal(Object.keys(CLASSICAL_V2_EXTRA_PALETTE).length, 9);
  assert.equal(Object.keys(MEDIEVAL_V2_EXTRA_PALETTE).length, 8);
  assert.equal(Object.keys(RENAISSANCE_V2_EXTRA_PALETTE).length, 3);

  const keys = Object.keys(BUILDING_PALETTE_V2);
  assert.equal(keys.length, 93);
  const lowerValues = Object.values(BUILDING_PALETTE_V2).map((v) => v.toLowerCase());
  assert.equal(new Set(lowerValues).size, lowerValues.length);

  for (const hex of ['#2f6a5c', '#4f9a86', '#8ccab0']) {
    assert.ok(lowerValues.includes(hex), `Missing Renaissance V2 verdigris hex ${hex}`);
  }

  // All 93 printable non-space ASCII keys (excluding '.') are now allocated
  const printable: string[] = [];
  for (let code = 33; code <= 126; code++) {
    const ch = String.fromCharCode(code);
    if (ch !== '.') printable.push(ch);
  }
  const unused = printable.filter((ch) => !(ch in BUILDING_PALETTE_V2));
  assert.deepEqual(unused, []);
});

test('P8.3 Renaissance Matrices: all 16 sprites match authoritative SHA-256 RGBA hashes, dimensions, overflowTop, and shadow-only S key', () => {
  assert.equal(Object.keys(RENAISSANCE_STARDEW_SPRITE_DATA).length, 16);
  const mdPath = path.resolve(process.cwd(), 'art_src/renaissance_stardew/renaissance_matrices.md');
  assert.equal(fs.existsSync(mdPath), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio')), false);

  for (const spec of RENAISSANCE_SLOT_SPECS) {
    const sp = RENAISSANCE_STARDEW_SPRITE_DATA[spec.spriteId];
    assert.ok(sp, `Missing sprite ${spec.spriteId}`);
    assert.equal(sp.width, spec.width);
    assert.equal(sp.height, spec.height);
    assert.equal(sp.overflowTop, spec.overflowTop);
    assert.equal(sp.palette, 'v2');
    assert.equal(sp.width, spec.footprintW * 16);
    assert.equal(sp.height - (sp.overflowTop ?? 0), spec.footprintH * 16);
    assert.equal(sp.rows.length, spec.height);

    // Shadow 'S' must never appear on interior rows; only academy_l16_24 omits shadow S on bottom row in source matrix
    for (let y = 0; y < sp.height - 1; y++) {
      assert.equal(sp.rows[y].includes('S'), false, `${spec.spriteId} interior row ${y} must not use shadow key S`);
    }
    if (spec.spriteId === 'renaissance_line_academy_l16_24') {
      assert.equal(sp.rows[sp.height - 1].includes('S'), false, `${spec.spriteId} matches source matrix with zero shadow pixels`);
    } else {
      assert.equal(sp.rows[sp.height - 1].includes('S'), true, `${spec.spriteId} bottom row should carry shadow S`);
    }

    assert.equal(
      computeSpriteSha8(sp),
      spec.sha8,
      `${spec.spriteId} SHA-256 RGBA mismatch`
    );

    const resolved = getBuildingSpriteForLine(spec.lineId, spec.minLevel);
    assert.ok(resolved);
    assert.equal(resolved.isPlaceholder, false);
    assert.equal(resolved.spriteId, spec.spriteId);
    assert.equal(resolved.sprite, sp);
    assert.equal(getBuildingSprite(spec.lineId, spec.maxLevel), sp);
  }
});

test('P8.3 Regression Guard: Stone, Bronze, Iron, Classical, and Medieval hashes stay untouched and 65/65 bands are final', () => {
  assert.equal(hashDict(STONE_STARDEW_SPRITE_DATA), '7d324cf915a359132ad1482231d211360e08a94df479df0ac092ae108f55b7a0');
  assert.equal(hashDict(BRONZE_STARDEW_SPRITE_DATA), '59b22cfc040e09ef0ec73ab0a65018711b2ca2a3e0ea90ba646a38b5d23aabb2');
  assert.equal(hashDict(IRON_STARDEW_SPRITE_DATA), '94f1903d9f722d0ba8d88710c0e16c35497c3e0041f62423940e0c1758697362');
  assert.equal(hashDict(CLASSICAL_STARDEW_SPRITE_DATA), '38a07d256b78d8ff08d345c6c212ee53d251bdaf1fbdf8978ec5fa6ddfbf9322');
  assert.equal(hashDict(MEDIEVAL_STARDEW_SPRITE_DATA), '246fef43cd618050f8a5d14aa9e6a26aef121cda29e04860dfad447ba83e3dd7');

  assert.equal(PLACEHOLDER_BUILDING_SKINS.length, 0);

  let totalBands = 0;
  let finalBands = 0;
  for (const line of UNIFIED_BUILDING_LINES) {
    const bands = getAllBuildingSpritesForLine(line.id);
    totalBands += bands.length;
    finalBands += bands.filter((b) => !b.isPlaceholder).length;
  }
  assert.equal(totalBands, 65);
  assert.equal(finalBands, 65);
});

test('P8.3 Lighting: exactly 7 lit Renaissance slots (survey largest, observatory 5 anchors w/ per-anchor radii) and 9 unlit slots emit 0 lights', () => {
  const chunks = [
    {
      id: 'c0',
      origin: { x: 0, y: 0 },
      dimensions: { width: 24, height: 24 },
      unlockedAt: 0,
      isStarter: true,
    },
  ];

  const litCountByLine: Record<string, number> = {};
  const radiusByLine: Record<string, number> = {};

  for (const spec of RENAISSANCE_SLOT_SPECS) {
    const b = makeBuildingInstance(spec.lineId, spec.lineId, spec.minLevel, 2, 2);
    const lights = resolveActiveBuildingLights({
      buildings: [b],
      jobs: [],
      chunks,
      activeResidentsCount: 5,
      skyPhase: 'night',
      lightFactor: 1,
    });
    if (spec.expectedLightCount > 0) {
      assert.equal(lights.length, spec.expectedLightCount, `Unexpected light count for ${spec.lineId}`);
      litCountByLine[spec.lineId] = lights.length;
      radiusByLine[spec.lineId] = Math.max(...lights.map((l) => l.radiusTiles));
    } else {
      assert.equal(lights.length, 0, `Expected ${spec.lineId} Lv.${spec.minLevel} to emit ZERO light`);
    }
  }

  assert.deepEqual(litCountByLine, {
    line_dwelling: 1,
    line_hearth: 1,
    line_survey: 1,
    line_workshop: 1,
    line_council: 2,
    line_keep: 2,
    line_observatory: 5,
  });

  // Survey (Campanile) has the strictly largest effective radius among all 7 lit slots (1.375 tiles)
  const surveyRadius = radiusByLine.line_survey;
  assert.equal(surveyRadius, 1.375);
  for (const [lineId, r] of Object.entries(radiusByLine)) {
    if (lineId !== 'line_survey') {
      assert.ok(surveyRadius > r, `Expected Campanile radius (${surveyRadius}) > ${lineId} (${r})`);
    }
  }

  // Observatory door lantern uses 0.5 tiles and 4 arched windows use 0.375 tiles
  const obsLights = resolveActiveBuildingLights({
    buildings: [makeBuildingInstance('obs', 'line_observatory', 1, 2, 2)],
    jobs: [],
    chunks,
    activeResidentsCount: 5,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.deepEqual(
    obsLights.map((l) => l.radiusTiles).sort((a, b) => b - a),
    [0.5, 0.375, 0.375, 0.375, 0.375]
  );

  // Every configured Renaissance anchor must sit on an emissive flame/lantern pixel
  const warmPixelHexes = new Set(['#ffc84a', '#fff3b0', '#ff8a2a', '#d9442a']);
  for (const spec of RENAISSANCE_SLOT_SPECS.filter((s) => s.expectedLightCount > 0)) {
    const def = getBuildingDefinition(spec.lineId);
    const band = def?.lightSource?.bandAnchors?.find((ba) => spec.minLevel >= ba.minLevel && spec.minLevel <= ba.maxLevel);
    assert.ok(band && band.anchors.length === spec.expectedLightCount, `Missing bandAnchors for ${spec.lineId} Lv.${spec.minLevel}`);
    const sp = RENAISSANCE_STARDEW_SPRITE_DATA[spec.spriteId];
    for (const a of band.anchors) {
      assert.equal(a.overflowTopPx, sp.overflowTop, `${spec.lineId} anchor overflowTopPx mismatch`);
      const ch = sp.rows[a.y][a.x];
      const hex = BUILDING_PALETTE_V2[ch]?.toLowerCase();
      assert.ok(warmPixelHexes.has(hex ?? ''), `${spec.lineId} anchor (${a.x},${a.y}) landed on ${ch}:${hex}`);
    }
  }
});

test('P8.3 EN/VI i18n: parity preserved and all 16 Renaissance display names match spec', () => {
  const enKeys = Object.keys(EN_MESSAGES).sort();
  const viKeys = Object.keys(VI_MESSAGES).sort();
  assert.deepEqual(enKeys, viKeys);

  for (const spec of RENAISSANCE_SLOT_SPECS) {
    const enKey = `buildings.${spec.lineId}.bands.renaissance.name` as keyof typeof EN_MESSAGES;
    const viKey = `buildings.${spec.lineId}.bands.renaissance.name` as keyof typeof VI_MESSAGES;
    assert.equal(EN_MESSAGES[enKey], spec.expectedEn, `EN mismatch for ${spec.lineId}`);
    assert.equal(VI_MESSAGES[viKey], spec.expectedVi, `VI mismatch for ${spec.lineId}`);
    const bandRes = getAllBuildingSpritesForLine(spec.lineId).find((b) => b.bandId === 'RENAISSANCE');
    assert.equal(bandRes?.expectedLabelEn, spec.expectedEn);
    assert.equal(bandRes?.expectedLabelVi, spec.expectedVi);
  }
});

test('P8.3 Hit-Test & Bottom-Anchoring (P8.16): tall Renaissance sprites keep bottom flush and support 3-tier hit testing', () => {
  const tallIds = [
    'renaissance_line_survey_l26_34',
    'renaissance_line_observatory_l1_9',
    'renaissance_line_council_l5',
    'renaissance_line_windmill_l9_17',
    'renaissance_line_keep_l9_17',
  ] as const;

  const cellSize = 16;
  for (const spriteId of tallIds) {
    const spec = RENAISSANCE_SLOT_SPECS.find((s) => s.spriteId === spriteId);
    assert.ok(spec);
    const sp = RENAISSANCE_STARDEW_SPRITE_DATA[spriteId];
    const b = makeBuildingInstance(spriteId, spec.lineId, spec.minLevel, 4, 4);

    const rect = computeBuildingRenderRect({
      position: b.position,
      footprint: { width: spec.footprintW, height: spec.footprintH },
      sprite: sp,
      renderMinX: 0,
      renderMinY: 0,
      cellSize,
    });
    assert.equal(rect.overflowTopPx, spec.overflowTop);
    assert.equal(
      rect.spriteTopPx + rect.spriteHeightPx,
      rect.footprintTopPx + rect.footprintHeightPx,
      `${spriteId} sprite bottom must sit flush with footprint bottom`
    );

    const hit = hitTestBuildingAtMapPixel({
      mapX: (4 + spec.footprintW * 0.5) * cellSize,
      mapY: (4 + spec.footprintH * 0.5) * cellSize,
      cellSize,
      zoom: 1,
      candidates: [
        {
          building: b,
          footprint: { width: spec.footprintW, height: spec.footprintH },
          sprite: sp,
          zIndex: computeYSortZIndex({ bottomEdgeRow: 4 + spec.footprintH, renderMinY: 0 }),
        },
      ],
    });
    assert.equal(hit?.id, b.id, `Expected footprint center hit to select ${spriteId}`);
  }
});

test('P8.3 Construction Stages: all 16 Renaissance sprites generate 4 valid v2 _c0.._c3 stages including ov=24/32', () => {
  for (const spec of RENAISSANCE_SLOT_SPECS) {
    const sp = RENAISSANCE_STARDEW_SPRITE_DATA[spec.spriteId];
    assert.ok(sp);
    const stages = getGeneratedConstructionStages(sp, {
      width: spec.footprintW,
      height: spec.footprintH,
    });
    assert.ok(stages && stages.length === 4, `Expected 4 generated stages for ${spec.spriteId}`);
    for (let i = 0; i < 4; i++) {
      const st = stages[i];
      assert.equal(st.width, spec.width);
      assert.equal(st.height, spec.height);
      assert.equal(st.overflowTop, spec.overflowTop);
      assert.equal(st.palette, 'v2');
      assert.equal(st.rows.length, spec.height);
    }
  }
});

test('P8.3 Release & Schema Guard: civ schema v9, RELEASE_MAX_ERA=CLASSICAL, and 5 manifest permissions unchanged', () => {
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);
  assert.equal(RELEASE_MAX_ERA, 'CLASSICAL');
  const manifest = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/manifest.json'), 'utf8')
  ) as { permissions: string[] };
  assert.deepEqual(manifest.permissions, [
    'storage',
    'alarms',
    'notifications',
    'declarativeNetRequest',
    'offscreen',
  ]);
});
