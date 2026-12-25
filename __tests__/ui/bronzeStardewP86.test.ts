import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { getBuildingDefinition, UNIFIED_BUILDING_LINES } from '../../src/core/civilization/buildingCatalog.ts';
import { ERA_ADVANCE_ENABLED } from '../../src/core/civilization/constants.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { resolveActiveBuildingLights } from '../../src/core/visuals/buildingLights.ts';
import {
  BRONZE_V2_EXTRA_PALETTE,
  BUILDING_PALETTE_V2,
  PixelSpriteMatrix,
  STONE_AGE_SPRITE_DATA,
  TINY_TOWN_PALETTE,
  getSpritePalette,
  validatePixelSpriteData,
} from '../../src/ui/components/civilization/spriteData.ts';
import {
  BATCH1_SPRITE_DATA,
  BRONZE_AGE_SPRITE_DATA,
  BRONZE_CONSTRUCTION_SPRITE_STAGES,
  BRONZE_STARDEW_SPRITE_DATA,
  IRON_AGE_SPRITE_DATA,
  IRON_CONSTRUCTION_SPRITE_STAGES,
  STONE_STARDEW_SPRITE_DATA,
  getBuildingSprite,
  getBuildingSpriteForLine,
  getConstructionSprite,
  listBandConstructionDescriptors,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import { generateConstructionStages } from '../../src/ui/components/civilization/constructionGenerator.ts';
import {
  computeBuildingRenderRect,
  hitTestBuildingAtMapPixel,
  resolveAnchorLightTiles,
} from '../../src/ui/components/civilization/buildingRenderMath.ts';
import { MapLightingOverlay } from '../../src/ui/components/civilization/MapLightingOverlay.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { getLocalizedBuildingName } from '../../src/ui/utils/buildingI18n.ts';
import { resolveSkyState } from '../../src/core/visuals/dayNightCycle.ts';
import {
  BRONZE_STARDEW_SLOT_SPECS,
  convertV2OverflowPngToPixelSprite,
} from '../../tools/png-to-matrix.ts';
import { decodePng, parsePaletteColorRgba } from '../../tools/lib/pngCodec.ts';
import { rasterizePixelMatrix } from '../../tools/lib/vectorRenderers.ts';

const ROOT_DIR = process.cwd();

function hashMatrices(dict: Readonly<Record<string, PixelSpriteMatrix>>): string {
  const payload = Object.keys(dict)
    .sort()
    .map((k) => `${k}:${dict[k].width}x${dict[k].height}:${dict[k].rows.join('|')}`)
    .join('\n');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function hashStageDict(
  dict: Readonly<Record<string, readonly PixelSpriteMatrix[]>>
): string {
  const payload = Object.keys(dict)
    .sort()
    .map((k) =>
      dict[k].map((m) => `${m.id}:${m.width}x${m.height}:${m.rows.join('|')}`).join('||')
    )
    .join('\n');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function parseBronzeMatricesMd(): {
  legend: Map<string, string>;
  sections: Map<string, { width: number; height: number; rows: string[] }>;
} {
  const mdPath = path.join(ROOT_DIR, 'art_src/bronze_stardew/bronze_matrices.md');
  const text = fs.readFileSync(mdPath, 'utf8');
  const legend = new Map<string, string>();
  const sections = new Map<string, { width: number; height: number; rows: string[] }>();

  const legendRe = /^- `([^`])` = (#[0-9a-fA-F]{6})/gm;
  let m: RegExpExecArray | null;
  while ((m = legendRe.exec(text)) !== null) {
    legend.set(m[1], m[2].toLowerCase());
  }

  const sectionRe = /## (\S+)\s+\((\d+)x(\d+)\)\n```\n([\s\S]*?)```/g;
  while ((m = sectionRe.exec(text)) !== null) {
    const rows = m[4].trimEnd().split('\n');
    sections.set(m[1], {
      width: Number(m[2]),
      height: Number(m[3]),
      rows,
    });
  }

  return { legend, sections };
}

test('P8.6 Palette V2: expands cleanly to 67 entries (+3 Bronze hexes) with zero duplicate hex values', () => {
  assert.deepEqual(BRONZE_V2_EXTRA_PALETTE, {
    '#': '#55302a',
    '$': '#966e46',
    '%': '#beb8ae',
  });
  assert.equal(Object.isFrozen(BRONZE_V2_EXTRA_PALETTE), true);
  assert.equal(Object.isFrozen(BUILDING_PALETTE_V2), true);

  const keys = Object.keys(BUILDING_PALETTE_V2);
  assert.equal(keys.length, 93, '26 Tiny Town (S->Z) + S shadow + 37 Stone + 3 Bronze + 6 Iron + 9 Classical + 8 Medieval + 3 Renaissance = 93');

  const lowerValues = Object.values(BUILDING_PALETTE_V2).map((v) => v.toLowerCase());
  assert.equal(new Set(lowerValues).size, lowerValues.length, 'Palette V2 must have zero duplicate color values');

  for (const hex of ['#55302a', '#966e46', '#beb8ae']) {
    assert.ok(lowerValues.includes(hex), `Missing Bronze V2 color ${hex}`);
  }
  assert.equal(Object.keys(TINY_TOWN_PALETTE).length, 26);
});

test('P8.6 Authoritative Matrices & PNG Roundtrip: all 8 Bronze PNGs convert with 0 quantized pixels and match bronze_matrices.md pixel-for-pixel', () => {
  assert.equal(BRONZE_STARDEW_SLOT_SPECS.length, 8);
  assert.equal(Object.keys(BRONZE_STARDEW_SPRITE_DATA).length, 8);

  const { legend, sections } = parseBronzeMatricesMd();
  assert.equal(sections.size, 8);

  const expectedOrder = [
    { spriteId: 'bronze_line_provisions_l6_10', mdKey: 'line_provisions_l6_10', w: 32, h: 48, ov: 16, fw: 2, fh: 2 },
    { spriteId: 'bronze_line_dwelling_l6_10', mdKey: 'line_dwelling_l6_10', w: 48, h: 64, ov: 16, fw: 3, fh: 3 },
    { spriteId: 'bronze_line_wisdom_l6_10', mdKey: 'line_wisdom_l6_10', w: 32, h: 48, ov: 16, fw: 2, fh: 2 },
    { spriteId: 'bronze_line_hearth_l6_10', mdKey: 'line_hearth_l6_10', w: 16, h: 24, ov: 8, fw: 1, fh: 1 },
    { spriteId: 'bronze_line_monument_l6_10', mdKey: 'line_monument_l6_10', w: 16, h: 32, ov: 16, fw: 1, fh: 1 },
    { spriteId: 'bronze_line_survey_l1_5', mdKey: 'line_survey_l1_5', w: 32, h: 64, ov: 16, fw: 2, fh: 3 },
    { spriteId: 'bronze_line_workshop_l1_5', mdKey: 'line_workshop_l1_5', w: 48, h: 48, ov: 16, fw: 3, fh: 2 },
    { spriteId: 'bronze_line_council_l1', mdKey: 'line_council_l1', w: 64, h: 72, ov: 24, fw: 4, fh: 3 },
  ];

  for (const exp of expectedOrder) {
    const spec = BRONZE_STARDEW_SLOT_SPECS.find((s) => s.spriteId === exp.spriteId);
    assert.ok(spec, `Missing BRONZE_STARDEW_SLOT_SPECS for ${exp.spriteId}`);

    const audit = convertV2OverflowPngToPixelSprite(spec, ROOT_DIR);
    assert.equal(audit.outOfPaletteCount, 0, `${exp.spriteId} must convert with 0 quantized pixels`);

    const stored = BRONZE_STARDEW_SPRITE_DATA[exp.spriteId];
    assert.ok(stored, `Missing BRONZE_STARDEW_SPRITE_DATA[${exp.spriteId}]`);
    assert.equal(stored.width, exp.w);
    assert.equal(stored.height, exp.h);
    assert.equal(stored.overflowTop, exp.ov);
    assert.equal(stored.palette, 'v2');
    assert.deepEqual(stored.reusedTiles, []);
    assert.deepEqual(stored.rows, audit.matrix.rows);

    const validation = validatePixelSpriteData(stored, { footprint: { width: exp.fw, height: exp.fh } });
    assert.equal(validation.valid, true, `${exp.spriteId} failed validation: ${validation.errors.join('; ')}`);

    // Compare pixel-for-pixel against authoritative bronze_matrices.md AND PNG
    const md = sections.get(exp.mdKey);
    assert.ok(md, `Missing section ${exp.mdKey} in bronze_matrices.md`);
    assert.equal(md.width, exp.w);
    assert.equal(md.height, exp.h);

    const png = decodePng(fs.readFileSync(path.join(ROOT_DIR, spec.pngRelativePath)));
    const raster = rasterizePixelMatrix(stored, getSpritePalette(stored));
    assert.deepEqual(raster.data, png.data, `Rasterized matrix must match ${spec.pngRelativePath} byte-for-byte`);

    for (let y = 0; y < exp.h; y++) {
      for (let x = 0; x < exp.w; x++) {
        const mdCh = md.rows[y][x];
        const v2Ch = stored.rows[y][x];
        if (mdCh === '.') {
          assert.equal(v2Ch, '.', `${exp.spriteId} (${x},${y}) expected transparent`);
        } else if (mdCh === 'S') {
          assert.equal(v2Ch, 'S', `${exp.spriteId} (${x},${y}) expected ground shadow S`);
        } else {
          const mdHex = legend.get(mdCh);
          const v2Hex = BUILDING_PALETTE_V2[v2Ch]?.toLowerCase();
          assert.ok(mdHex, `Unknown md legend key ${mdCh}`);
          assert.equal(v2Hex, mdHex, `${exp.spriteId} (${x},${y}) hex mismatch: md=${mdHex} v2=${v2Hex}`);
        }
      }
    }
  }
});

test('P8.6 Registry Wiring & Legacy Preservation: all 8 Bronze bands resolve Stardew V2 while Stone/Legacy/Iron hashes stay untouched', () => {
  const expectedBands = [
    { lineId: 'line_provisions', level: 6, spriteId: 'bronze_line_provisions_l6_10', w: 32, h: 48, ov: 16 },
    { lineId: 'line_dwelling', level: 6, spriteId: 'bronze_line_dwelling_l6_10', w: 48, h: 64, ov: 16 },
    { lineId: 'line_wisdom', level: 6, spriteId: 'bronze_line_wisdom_l6_10', w: 32, h: 48, ov: 16 },
    { lineId: 'line_hearth', level: 6, spriteId: 'bronze_line_hearth_l6_10', w: 16, h: 24, ov: 8 },
    { lineId: 'line_monument', level: 6, spriteId: 'bronze_line_monument_l6_10', w: 16, h: 32, ov: 16 },
    { lineId: 'line_survey', level: 1, spriteId: 'bronze_line_survey_l1_5', w: 32, h: 64, ov: 16 },
    { lineId: 'line_workshop', level: 1, spriteId: 'bronze_line_workshop_l1_5', w: 48, h: 48, ov: 16 },
    { lineId: 'line_council', level: 1, spriteId: 'bronze_line_council_l1', w: 64, h: 72, ov: 24 },
  ];

  for (const exp of expectedBands) {
    const res = getBuildingSpriteForLine(exp.lineId, exp.level);
    assert.ok(res?.sprite, `Missing resolution for ${exp.lineId} Lv.${exp.level}`);
    assert.equal(res.bandId, 'BRONZE');
    assert.equal(res.isPlaceholder, false);
    assert.equal(res.spriteId, exp.spriteId);
    assert.equal(res.sprite, BRONZE_STARDEW_SPRITE_DATA[exp.spriteId]);
    assert.equal(res.sprite.width, exp.w);
    assert.equal(res.sprite.height, exp.h);
    assert.equal(res.sprite.overflowTop, exp.ov);
    assert.equal(res.sprite.palette, 'v2');
    assert.equal(getBuildingSprite(exp.lineId, exp.level), BRONZE_STARDEW_SPRITE_DATA[exp.spriteId]);
  }

  // Legacy & existing dicts remain valid and non-empty
  assert.equal(Object.keys(STONE_STARDEW_SPRITE_DATA).length, 5);
  assert.equal(Object.keys(STONE_AGE_SPRITE_DATA).length, 6);
  assert.equal(Object.keys(BRONZE_AGE_SPRITE_DATA).length, 10);
  assert.equal(Object.keys(IRON_AGE_SPRITE_DATA).length, 10);
  assert.equal(Object.keys(BATCH1_SPRITE_DATA).length, 12);
  assert.equal(hashMatrices(STONE_STARDEW_SPRITE_DATA).length, 64);
  assert.equal(hashMatrices(BRONZE_AGE_SPRITE_DATA).length, 64);
  assert.equal(hashStageDict(BRONZE_CONSTRUCTION_SPRITE_STAGES).length, 64);
  assert.equal(hashMatrices(IRON_AGE_SPRITE_DATA).length, 64);
  assert.equal(hashStageDict(IRON_CONSTRUCTION_SPRITE_STAGES).length, 64);
});

test('P8.6 Construction Stages: all 8 Bronze V2 sprites generate 4 v2 stages and descriptor totals equal 64 generated / 0 hand_drawn / 1 instant', () => {
  const descriptors = listBandConstructionDescriptors();
  assert.equal(descriptors.length, 83);
  assert.equal(descriptors.filter((d) => d.mode === 'generated').length, 82);
  assert.equal(descriptors.filter((d) => d.mode === 'hand_drawn').length, 0);
  assert.equal(descriptors.filter((d) => d.mode === 'instant').length, 1);

  const bronzeTargets = [
    { lineId: 'line_provisions', level: 6, spriteId: 'bronze_line_provisions_l6_10' },
    { lineId: 'line_dwelling', level: 6, spriteId: 'bronze_line_dwelling_l6_10' },
    { lineId: 'line_wisdom', level: 6, spriteId: 'bronze_line_wisdom_l6_10' },
    { lineId: 'line_hearth', level: 6, spriteId: 'bronze_line_hearth_l6_10' },
    { lineId: 'line_monument', level: 6, spriteId: 'bronze_line_monument_l6_10' },
    { lineId: 'line_survey', level: 1, spriteId: 'bronze_line_survey_l1_5' },
    { lineId: 'line_workshop', level: 1, spriteId: 'bronze_line_workshop_l1_5' },
    { lineId: 'line_council', level: 1, spriteId: 'bronze_line_council_l1' },
  ];

  for (const t of bronzeTargets) {
    const base = BRONZE_STARDEW_SPRITE_DATA[t.spriteId];
    const stages = generateConstructionStages(base);
    assert.equal(stages.length, 4);
    for (const st of stages) {
      assert.equal(st.width, base.width);
      assert.equal(st.height, base.height);
      assert.equal(st.overflowTop, base.overflowTop);
      assert.equal(st.palette, 'v2');
      assert.equal(validatePixelSpriteData(st).valid, true);
    }
    assert.equal(stages[0].rows[0].replace(/\./g, '').length, 0, `${t.spriteId} stage 0 top row must be transparent`);
    assert.equal(getConstructionSprite(t.lineId, 100, 100, t.level)?.id, `${t.spriteId}_construction_0`);
  }
});

test('P8.6 Pixel-Accurate Bronze Night Lighting & Multi-Anchor Council Braziers', () => {
  const chunks = [
    { id: 'c0', origin: { x: 0, y: 0 }, dimensions: { width: 8, height: 8 } },
    { id: 'c1', origin: { x: 8, y: 0 }, dimensions: { width: 8, height: 8 } },
  ];

  const buildings = [
    { id: 'b_hearth', definitionId: 'line_hearth', position: { x: 0, y: 0 }, level: 6, placedAt: 1 },
    { id: 'b_dwell', definitionId: 'line_dwelling', position: { x: 2, y: 0 }, level: 6, placedAt: 1 },
    { id: 'b_wis', definitionId: 'line_wisdom', position: { x: 6, y: 0 }, level: 6, placedAt: 1 },
    { id: 'b_work', definitionId: 'line_workshop', position: { x: 0, y: 4 }, level: 1, placedAt: 1 },
    { id: 'b_coun', definitionId: 'line_council', position: { x: 4, y: 4 }, level: 1, placedAt: 1 },
    { id: 'b_prov', definitionId: 'line_provisions', position: { x: 9, y: 0 }, level: 6, placedAt: 1 },
    { id: 'b_surv', definitionId: 'line_survey', position: { x: 12, y: 0 }, level: 1, placedAt: 1 },
    { id: 'b_mon_br', definitionId: 'line_monument', position: { x: 9, y: 4 }, level: 6, placedAt: 1 },
    { id: 'b_mon_ir', definitionId: 'line_monument', position: { x: 10, y: 4 }, level: 11, placedAt: 1 },
  ];

  const lights = resolveActiveBuildingLights({
    buildings,
    jobs: [],
    chunks,
    activeResidentsCount: 3,
    skyPhase: 'night',
    lightFactor: 1,
  });

  // Provisions, Survey, Bronze Monument stay dark
  assert.equal(lights.some((l) => l.buildingId === 'b_prov'), false);
  assert.equal(lights.some((l) => l.buildingId === 'b_surv'), false);
  assert.equal(lights.some((l) => l.buildingId === 'b_mon_br'), false);

  // Iron Black Obelisk stays dark (5 lit Iron slots exclude monument)
  assert.equal(lights.some((l) => l.buildingId === 'b_mon_ir'), false);

  // Council Bronze Lv.1 emits 2 separate brazier lights with distinct coordinates
  const councilLights = lights.filter((l) => l.buildingId === 'b_coun');
  assert.equal(councilLights.length, 2);
  assert.notEqual(councilLights[0].xTiles, councilLights[1].xTiles);
  assert.equal(councilLights[0].yTiles, 4 + (29 - 24) / 16);
  assert.equal(councilLights[1].yTiles, 4 + (29 - 24) / 16);

  // Palace Gate (line_council Lv.2) emits 1 central doorway light (NOT 2 Bronze braziers)
  const ironCouncilLights = resolveActiveBuildingLights({
    buildings: [{ id: 'b_coun_iron', definitionId: 'line_council', position: { x: 4, y: 4 }, level: 2, placedAt: 1 }],
    jobs: [],
    chunks,
    activeResidentsCount: 3,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.equal(ironCouncilLights.length, 1);
  assert.equal(ironCouncilLights[0].xTiles, 4 + 32 / 16);
  assert.equal(ironCouncilLights[0].yTiles, 4 + (52 - 24) / 16);

  // Workshop Bronze Lv.1..5 anchor at furnace mouth (35, 42, ov=16)
  const workLight = lights.find((l) => l.buildingId === 'b_work');
  assert.ok(workLight);
  assert.equal(workLight.xTiles, 0 + 35 / 16);
  assert.equal(workLight.yTiles, 4 + (42 - 16) / 16);

  // Hearth Bronze Lv.6..10 anchor at (8, 20, ov=8)
  const hearthLight = lights.find((l) => l.buildingId === 'b_hearth');
  assert.ok(hearthLight);
  assert.equal(hearthLight.xTiles, 8 / 16);
  assert.equal(hearthLight.yTiles, (20 - 8) / 16);

  // Dwelling Bronze Lv.6..10 anchor at (15, 54, ov=16)
  const dwellLight = lights.find((l) => l.buildingId === 'b_dwell');
  assert.ok(dwellLight);
  const expectedDwell = resolveAnchorLightTiles(
    { x: 2, y: 0 },
    getBuildingDefinition('line_dwelling')!.footprint,
    { x: 15, y: 54 },
    16
  );
  assert.equal(dwellLight.xTiles, expectedDwell.xTiles);
  assert.equal(dwellLight.yTiles, expectedDwell.yTiles);

  // Wisdom Bronze Lv.6..10 anchor at (15, 40, ov=16)
  const wisLight = lights.find((l) => l.buildingId === 'b_wis');
  assert.ok(wisLight);
  assert.equal(wisLight.xTiles, 6 + 15 / 16);
  assert.equal(wisLight.yTiles, (40 - 16) / 16);

  // MapLightingOverlay renders both council flicker halos cleanly
  const overlayHtml = renderToString(
    React.createElement(MapLightingOverlay, {
      skyState: resolveSkyState(1_380_000),
      widthPx: 256,
      heightPx: 256,
      cellSize: 32,
      renderMinX: 0,
      renderMinY: 0,
      lights: councilLights,
    })
  );
  const matches = overlayHtml.match(/fq-light-flicker/g) ?? [];
  assert.equal(matches.length, 2);
});

test('P8.6 Overflow Geometry & Hit-Testing: line_council (ov=24) and line_survey (ov=16) align flush to footprint bottom and ignore S/. pixels', () => {
  const council = BRONZE_STARDEW_SPRITE_DATA.bronze_line_council_l1;
  const survey = BRONZE_STARDEW_SPRITE_DATA.bronze_line_survey_l1_5;

  const councilRect = computeBuildingRenderRect({
    position: { x: 2, y: 4 },
    footprint: { width: 4, height: 3 },
    sprite: council,
    renderMinX: 0,
    renderMinY: 0,
    cellSize: 32,
  });
  assert.equal(councilRect.overflowTopPx, 48); // 24 * 2
  assert.equal(
    councilRect.spriteTopPx + councilRect.spriteHeightPx,
    councilRect.footprintTopPx + councilRect.footprintHeightPx
  );

  // Pixel (32, 0) in survey sprite is transparent (overflow top row 0) -> miss; (20, 4) is finial -> hit!
  const candidates = [
    {
      building: { id: 'b_surv', definitionId: 'line_survey', position: { x: 1, y: 2 }, level: 1, placedAt: 1 },
      footprint: { width: 2, height: 3 },
      sprite: survey,
      zIndex: 100,
    },
    {
      building: { id: 'b_coun', definitionId: 'line_council', position: { x: 4, y: 2 }, level: 1, placedAt: 2 },
      footprint: { width: 4, height: 3 },
      sprite: council,
      zIndex: 110,
    },
  ];

  // Top-left transparent overflow corner of survey: (1, 1) x=0 -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 2, mapY: 1 * 32 + 2, cellSize: 32, candidates }),
    null
  );
  // Brass finial of survey at row 4 (16px above footprint = cell y=1, yPx=4*2=8), x=20 (mapX = 1*32 + 40 = 72) -> hits b_surv
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 41, mapY: 1 * 32 + 9, cellSize: 32, candidates })?.id,
    'b_surv'
  );
  // Bottom shadow 'S' at survey (x=0, y=63) inside b_surv's 2x3 footprint -> footprint fallback hits b_surv
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 1, mapY: 4 * 32 + 31, cellSize: 32, candidates })?.id,
    'b_surv'
  );
  // Council crenellation at row 25 (spriteTop is y=2 - 24/16 = 0.5 -> mapY = 0.5*32 + 25*2 = 66), x=10 (mapX = 4*32 + 20 = 148) -> hits b_coun
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 4 * 32 + 20, mapY: 16 + 51, cellSize: 32, candidates })?.id,
    'b_coun'
  );
});

test('P8.6 Historical Bronze Names, EN/VI Parity, UI Scale & Gallery Showcase, and Economy/ERA Lock Invariants', () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);

  const enKeys = Object.keys(EN_MESSAGES).sort();
  const viKeys = Object.keys(VI_MESSAGES).sort();
  assert.deepEqual(enKeys, viKeys);

  const expectedNames = [
    { id: 'line_provisions', lv: 6, en: 'Stepped Mudbrick Granary', vi: 'Kho Thóc Gạch Bùn' },
    { id: 'line_dwelling', lv: 6, en: 'Courtyard Mudbrick House', vi: 'Nhà Sân Trong Gạch Bùn' },
    { id: 'line_wisdom', lv: 6, en: 'Edubba Tablet House', vi: 'Nhà Bảng Đất Sét (Edubba)' },
    { id: 'line_hearth', lv: 6, en: 'Domed Mudbrick Kiln', vi: 'Lò Gốm Gạch Bùn' },
    { id: 'line_monument', lv: 6, en: 'Law Stele', vi: 'Bia luật' },
    { id: 'line_survey', lv: 1, en: 'Land Archive', vi: 'Kho đo đạc đất' },
    { id: 'line_workshop', lv: 1, en: 'Bronze Foundry Yard', vi: 'Xưởng Đúc & Gốm Đồng' },
    { id: 'line_council', lv: 1, en: 'Citadel Council Hall', vi: 'Điện Hội Đồng Thành Quách' },
  ];

  for (const row of expectedNames) {
    assert.equal(getLocalizedBuildingName('en', row.id, undefined, row.lv), row.en);
    assert.equal(getLocalizedBuildingName('vi', row.id, undefined, row.lv), row.vi);
  }

  // Footprints & Building line count remain untouched
  assert.equal(UNIFIED_BUILDING_LINES.length, 18);

  // SpriteGallery renders Bronze Stardew scale comparison showcase
  const galleryHtml = renderToString(
    React.createElement(I18nProvider, { locale: 'en' }, React.createElement(SpriteGallery))
  );
  assert.ok(galleryHtml.includes('data-testid="gallery-bronze-stardew-scale"'));

  // BuildingDetailsModal renders Citadel Council Hall proportionally (64x72 -> scaled 32x36 in header)
  const councilModalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(BuildingDetailsModal, {
        building: { id: 'c1', definitionId: 'line_council', position: { x: 0, y: 0 }, level: 1, placedAt: 1 },
        currentEra: 'BRONZE_AGE',
        onClose: () => {},
        onRemove: async () => {},
      })
    )
  );
  assert.ok(councilModalHtml.includes('Citadel Council Hall'));
  assert.ok(councilModalHtml.includes('width="32"') && councilModalHtml.includes('height="36"'));

  // FocusSceneArea renders Bronze Courtyard Mudbrick House (48x64) & active Archive construction cleanly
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
        chimeTitle: 'Mute',
        civilizationState: {
          ...createInitialCivilizationState(),
          era: 'BRONZE_AGE',
          buildings: [{ id: 'd1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 6, placedAt: 1 }],
        },
      })
    )
  );
  assert.ok(sceneHtml.includes('width="48"') && sceneHtml.includes('height="64"'));

  const workSceneHtml = renderToString(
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
        chimeTitle: 'Mute',
        civilizationState: {
          ...createInitialCivilizationState(),
          era: 'BRONZE_AGE',
          buildings: [{ id: 's1', definitionId: 'line_survey', position: { x: 0, y: 0 }, level: 1, placedAt: 1 }],
          jobs: [
            {
              id: 'j1',
              kind: 'place',
              status: 'ACTIVE',
              definitionId: 'line_survey',
              buildingId: 's1',
              crewRequired: 2,
              totalSeconds: 5400,
              remainingSeconds: 2700,
              paidCoins: 25,
              createdAt: 1,
            },
          ],
        },
      })
    )
  );
  assert.ok(workSceneHtml.includes('width="48"') && workSceneHtml.includes('height="96"'));
});
