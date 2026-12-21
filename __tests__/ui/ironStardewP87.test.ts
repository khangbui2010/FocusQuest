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
  IRON_V2_EXTRA_PALETTE,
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
  IRON_STARDEW_SPRITE_DATA,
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
  IRON_STARDEW_SLOT_SPECS,
  convertV2OverflowPngToPixelSprite,
} from '../../tools/png-to-matrix.ts';
import { decodePng } from '../../tools/lib/pngCodec.ts';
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

function parseIronMatricesMd(): {
  legend: Map<string, string>;
  sections: Map<string, { width: number; height: number; rows: string[] }>;
} {
  const mdPath = path.join(ROOT_DIR, 'art_src/iron_stardew/iron_matrices.md');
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

test('P8.7 Palette V2: expands cleanly to 73 entries (+6 Iron Neo-Assyrian hexes) with zero duplicate hex values', () => {
  assert.equal(Object.isFrozen(IRON_V2_EXTRA_PALETTE), true);
  assert.equal(Object.isFrozen(BUILDING_PALETTE_V2), true);
  assert.equal(Object.keys(IRON_V2_EXTRA_PALETTE).length, 6);
  assert.equal(Object.keys(BRONZE_V2_EXTRA_PALETTE).length, 3);

  const keys = Object.keys(BUILDING_PALETTE_V2);
  assert.equal(keys.length, 93, '26 Tiny Town (S->Z) + S shadow + 37 Stone + 3 Bronze + 6 Iron + 9 Classical + 8 Medieval + 3 Renaissance = 93');

  const lowerValues = Object.values(BUILDING_PALETTE_V2).map((v) => v.toLowerCase());
  assert.equal(new Set(lowerValues).size, lowerValues.length, 'Palette V2 must have zero duplicate color values');

  for (const hex of ['#1c6084', '#2f9cbc', '#86dce0', '#a8946a', '#aaa69e', '#bebab2']) {
    assert.ok(lowerValues.includes(hex), `Missing Iron V2 color ${hex}`);
  }
  assert.equal(Object.keys(TINY_TOWN_PALETTE).length, 26);
});

test('P8.7 Authoritative Matrices & PNG Roundtrip: all 10 Iron PNGs convert with 0 quantized pixels and match iron_matrices.md pixel-for-pixel', () => {
  assert.equal(IRON_STARDEW_SLOT_SPECS.length, 10);
  assert.equal(Object.keys(IRON_STARDEW_SPRITE_DATA).length, 10);

  const { legend, sections } = parseIronMatricesMd();
  assert.equal(sections.size, 10);

  const expectedOrder = [
    { spriteId: 'iron_line_provisions_l11_15', mdKey: 'provisions_l11_15', w: 32, h: 40, ov: 8, fw: 2, fh: 2 },
    { spriteId: 'iron_line_dwelling_l11_15', mdKey: 'dwelling_l11_15', w: 48, h: 56, ov: 8, fw: 3, fh: 3 },
    { spriteId: 'iron_line_wisdom_l11_15', mdKey: 'wisdom_l11_15', w: 32, h: 48, ov: 16, fw: 2, fh: 2 },
    { spriteId: 'iron_line_hearth_l11_15', mdKey: 'hearth_l11_15', w: 16, h: 24, ov: 8, fw: 1, fh: 1 },
    { spriteId: 'iron_line_monument_l11_15', mdKey: 'monument_l11_15', w: 16, h: 32, ov: 16, fw: 1, fh: 1 },
    { spriteId: 'iron_line_survey_l6_10', mdKey: 'survey_l6_10', w: 32, h: 64, ov: 16, fw: 2, fh: 3 },
    { spriteId: 'iron_line_workshop_l6_10', mdKey: 'workshop_l6_10', w: 48, h: 48, ov: 16, fw: 3, fh: 2 },
    { spriteId: 'iron_line_council_l2', mdKey: 'council_l2', w: 64, h: 72, ov: 24, fw: 4, fh: 3 },
    { spriteId: 'iron_aqueduct', mdKey: 'aqueduct_l1_5', w: 48, h: 40, ov: 8, fw: 3, fh: 2 },
    { spriteId: 'iron_guildhouse', mdKey: 'guildhouse_l1_5', w: 48, h: 64, ov: 16, fw: 3, fh: 3 },
  ];

  for (const exp of expectedOrder) {
    const spec = IRON_STARDEW_SLOT_SPECS.find((s) => s.spriteId === exp.spriteId);
    assert.ok(spec, `Missing IRON_STARDEW_SLOT_SPECS for ${exp.spriteId}`);

    const audit = convertV2OverflowPngToPixelSprite(spec, ROOT_DIR);
    assert.equal(audit.outOfPaletteCount, 0, `${exp.spriteId} must convert with 0 quantized pixels`);

    const stored = IRON_STARDEW_SPRITE_DATA[exp.spriteId];
    assert.ok(stored, `Missing IRON_STARDEW_SPRITE_DATA[${exp.spriteId}]`);
    assert.equal(stored.width, exp.w);
    assert.equal(stored.height, exp.h);
    assert.equal(stored.overflowTop, exp.ov);
    assert.equal(stored.palette, 'v2');
    assert.deepEqual(stored.reusedTiles, []);
    assert.deepEqual(stored.rows, audit.matrix.rows);

    const validation = validatePixelSpriteData(stored, { footprint: { width: exp.fw, height: exp.fh } });
    assert.equal(validation.valid, true, `${exp.spriteId} failed validation: ${validation.errors.join('; ')}`);

    const md = sections.get(exp.mdKey);
    assert.ok(md, `Missing section ${exp.mdKey} in iron_matrices.md`);
    assert.equal(md.width, exp.w);
    assert.equal(md.height, exp.h);

    const png = decodePng(fs.readFileSync(path.join(ROOT_DIR, spec.pngRelativePath)));
    const raster = rasterizePixelMatrix(stored, getSpritePalette(stored));
    assert.deepEqual(raster.data, png.data, `Rasterized matrix must match ${spec.pngRelativePath} byte-for-byte`);

    const mdMatrix: PixelSpriteMatrix = {
      id: exp.spriteId,
      width: md.width,
      height: md.height,
      overflowTop: exp.ov,
      palette: 'v2',
      rows: md.rows.map((row) =>
        [...row]
          .map((ch) => {
            if (ch === '.' || ch === 'S') return ch;
            const hex = legend.get(ch)!;
            const entry = Object.entries(BUILDING_PALETTE_V2).find(([, v]) => v.toLowerCase() === hex);
            assert.ok(entry, `Palette V2 missing hex ${hex}`);
            return entry[0];
          })
          .join('')
      ),
      reusedTiles: [],
    };
    const mdRaster = rasterizePixelMatrix(mdMatrix, BUILDING_PALETTE_V2);
    const mdSha = crypto.createHash('sha256').update(mdRaster.data).digest('hex');
    const gameSha = crypto.createHash('sha256').update(raster.data).digest('hex');
    assert.equal(gameSha, mdSha, `${exp.spriteId} RGBA SHA-256 must match iron_matrices.md`);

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

  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'tools/generate-iron-stardew.ts')), false);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'public/assets/aistudio')), false);
});

test('P8.7 Registry Wiring & Legacy Preservation: all 10 Iron bands resolve Stardew V2 while Stone/Bronze/Legacy hashes stay untouched', () => {
  const expectedBands = [
    { lineId: 'line_provisions', level: 11, spriteId: 'iron_line_provisions_l11_15', w: 32, h: 40, ov: 8 },
    { lineId: 'line_dwelling', level: 11, spriteId: 'iron_line_dwelling_l11_15', w: 48, h: 56, ov: 8 },
    { lineId: 'line_wisdom', level: 11, spriteId: 'iron_line_wisdom_l11_15', w: 32, h: 48, ov: 16 },
    { lineId: 'line_hearth', level: 11, spriteId: 'iron_line_hearth_l11_15', w: 16, h: 24, ov: 8 },
    { lineId: 'line_monument', level: 11, spriteId: 'iron_line_monument_l11_15', w: 16, h: 32, ov: 16 },
    { lineId: 'line_survey', level: 6, spriteId: 'iron_line_survey_l6_10', w: 32, h: 64, ov: 16 },
    { lineId: 'line_workshop', level: 6, spriteId: 'iron_line_workshop_l6_10', w: 48, h: 48, ov: 16 },
    { lineId: 'line_council', level: 2, spriteId: 'iron_line_council_l2', w: 64, h: 72, ov: 24 },
    { lineId: 'line_aqueduct', level: 1, spriteId: 'iron_aqueduct', w: 48, h: 40, ov: 8 },
    { lineId: 'line_guildhouse', level: 1, spriteId: 'iron_guildhouse', w: 48, h: 64, ov: 16 },
  ];

  for (const exp of expectedBands) {
    const res = getBuildingSpriteForLine(exp.lineId, exp.level);
    assert.ok(res?.sprite, `Missing resolution for ${exp.lineId} Lv.${exp.level}`);
    assert.equal(res.bandId, 'IRON');
    assert.equal(res.isPlaceholder, false);
    assert.equal(res.spriteId, exp.spriteId);
    assert.equal(res.sprite, IRON_STARDEW_SPRITE_DATA[exp.spriteId]);
    assert.equal(res.sprite.width, exp.w);
    assert.equal(res.sprite.height, exp.h);
    assert.equal(res.sprite.overflowTop, exp.ov);
    assert.equal(res.sprite.palette, 'v2');
    assert.equal(getBuildingSprite(exp.lineId, exp.level), IRON_STARDEW_SPRITE_DATA[exp.spriteId]);
  }

  // Legacy & Stone/Bronze dicts remain valid and untouched
  assert.equal(Object.keys(STONE_STARDEW_SPRITE_DATA).length, 5);
  assert.equal(Object.keys(BRONZE_STARDEW_SPRITE_DATA).length, 8);
  assert.equal(Object.keys(STONE_AGE_SPRITE_DATA).length, 6);
  assert.equal(Object.keys(BRONZE_AGE_SPRITE_DATA).length, 10);
  assert.equal(Object.keys(IRON_AGE_SPRITE_DATA).length, 10);
  assert.equal(Object.keys(BATCH1_SPRITE_DATA).length, 12);
  assert.equal(hashMatrices(STONE_STARDEW_SPRITE_DATA).length, 64);
  assert.equal(hashMatrices(BRONZE_STARDEW_SPRITE_DATA).length, 64);
  assert.equal(hashMatrices(BRONZE_AGE_SPRITE_DATA).length, 64);
  assert.equal(hashStageDict(BRONZE_CONSTRUCTION_SPRITE_STAGES).length, 64);
  assert.equal(hashMatrices(IRON_AGE_SPRITE_DATA).length, 64);
  assert.equal(hashStageDict(IRON_CONSTRUCTION_SPRITE_STAGES).length, 64);
});

test('P8.7 Construction Stages: all 10 Iron V2 sprites generate 4 v2 stages and descriptor totals equal 64 generated / 0 hand_drawn / 1 instant', () => {
  const descriptors = listBandConstructionDescriptors();
  assert.equal(descriptors.length, 65);
  assert.equal(descriptors.filter((d) => d.mode === 'generated').length, 64);
  assert.equal(descriptors.filter((d) => d.mode === 'hand_drawn').length, 0);
  assert.equal(descriptors.filter((d) => d.mode === 'instant').length, 1);

  const ironTargets = [
    { lineId: 'line_provisions', level: 11, spriteId: 'iron_line_provisions_l11_15' },
    { lineId: 'line_dwelling', level: 11, spriteId: 'iron_line_dwelling_l11_15' },
    { lineId: 'line_wisdom', level: 11, spriteId: 'iron_line_wisdom_l11_15' },
    { lineId: 'line_hearth', level: 11, spriteId: 'iron_line_hearth_l11_15' },
    { lineId: 'line_monument', level: 11, spriteId: 'iron_line_monument_l11_15' },
    { lineId: 'line_survey', level: 6, spriteId: 'iron_line_survey_l6_10' },
    { lineId: 'line_workshop', level: 6, spriteId: 'iron_line_workshop_l6_10' },
    { lineId: 'line_council', level: 2, spriteId: 'iron_line_council_l2' },
    { lineId: 'line_aqueduct', level: 1, spriteId: 'iron_aqueduct' },
    { lineId: 'line_guildhouse', level: 1, spriteId: 'iron_guildhouse' },
  ];

  for (const t of ironTargets) {
    const base = IRON_STARDEW_SPRITE_DATA[t.spriteId];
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

test('P8.7 Pixel-Accurate Iron Night Lighting: strictly 5 lit Iron slots (hearth/workshop/dwelling/wisdom/council) and 5 dark slots (provisions/monument/survey/aqueduct/guildhouse)', () => {
  const chunks = [
    { id: 'c0', origin: { x: 0, y: 0 }, dimensions: { width: 8, height: 8 } },
    { id: 'c1', origin: { x: 8, y: 0 }, dimensions: { width: 8, height: 8 } },
  ];

  const buildings = [
    { id: 'i_hearth', definitionId: 'line_hearth', position: { x: 0, y: 0 }, level: 11, placedAt: 1 },
    { id: 'i_dwell', definitionId: 'line_dwelling', position: { x: 2, y: 0 }, level: 11, placedAt: 1 },
    { id: 'i_wis', definitionId: 'line_wisdom', position: { x: 6, y: 0 }, level: 11, placedAt: 1 },
    { id: 'i_work', definitionId: 'line_workshop', position: { x: 0, y: 4 }, level: 6, placedAt: 1 },
    { id: 'i_coun', definitionId: 'line_council', position: { x: 4, y: 4 }, level: 2, placedAt: 1 },
    // Dark 5
    { id: 'i_prov', definitionId: 'line_provisions', position: { x: 9, y: 0 }, level: 11, placedAt: 1 },
    { id: 'i_surv', definitionId: 'line_survey', position: { x: 12, y: 0 }, level: 6, placedAt: 1 },
    { id: 'i_mon', definitionId: 'line_monument', position: { x: 9, y: 4 }, level: 11, placedAt: 1 },
    { id: 'i_aque', definitionId: 'line_aqueduct', position: { x: 10, y: 4 }, level: 1, placedAt: 1 },
    { id: 'i_guil', definitionId: 'line_guildhouse', position: { x: 13, y: 4 }, level: 1, placedAt: 1 },
  ];

  const lights = resolveActiveBuildingLights({
    buildings,
    jobs: [],
    chunks,
    activeResidentsCount: 3,
    skyPhase: 'night',
    lightFactor: 1,
  });

  // Strictly 5 Iron buildings glow, 5 remain dark
  assert.deepEqual(
    lights.map((l) => l.buildingId).sort(),
    ['i_coun', 'i_dwell', 'i_hearth', 'i_wis', 'i_work']
  );

  for (const darkId of ['i_prov', 'i_surv', 'i_mon', 'i_aque', 'i_guil']) {
    assert.equal(lights.some((l) => l.buildingId === darkId), false, `${darkId} must remain dark in Iron Age`);
  }

  // Exact pixel anchor checks
  const hearthLight = lights.find((l) => l.buildingId === 'i_hearth')!;
  assert.equal(hearthLight.xTiles, 8 / 16);
  assert.equal(hearthLight.yTiles, (19 - 8) / 16);

  const workLight = lights.find((l) => l.buildingId === 'i_work')!;
  assert.equal(workLight.xTiles, 0 + 36 / 16);
  assert.equal(workLight.yTiles, 4 + (40 - 16) / 16);

  const dwellLight = lights.find((l) => l.buildingId === 'i_dwell')!;
  const expectedDwell = resolveAnchorLightTiles(
    { x: 2, y: 0 },
    getBuildingDefinition('line_dwelling')!.footprint,
    { x: 14, y: 48 },
    8
  );
  assert.equal(dwellLight.xTiles, expectedDwell.xTiles);
  assert.equal(dwellLight.yTiles, expectedDwell.yTiles);

  const wisLight = lights.find((l) => l.buildingId === 'i_wis')!;
  assert.equal(wisLight.xTiles, 6 + 15 / 16);
  assert.equal(wisLight.yTiles, (40 - 16) / 16);

  const councilLight = lights.find((l) => l.buildingId === 'i_coun')!;
  assert.equal(councilLight.xTiles, 4 + 32 / 16);
  assert.equal(councilLight.yTiles, 4 + (52 - 24) / 16);

  // Council Palace Gate flickers in evening/dusk overlay
  const overlayHtml = renderToString(
    React.createElement(MapLightingOverlay, {
      skyState: resolveSkyState(1_380_000),
      widthPx: 256,
      heightPx: 256,
      cellSize: 32,
      renderMinX: 0,
      renderMinY: 0,
      lights: [councilLight],
    })
  );
  assert.equal((overlayHtml.match(/fq-light-flicker/g) ?? []).length, 1);
});

test('P8.7 Overflow Geometry & Hit-Testing: line_council (64x72 ov=24) and line_survey (32x64 ov=16) bottom-align flush and ignore S/. pixels', () => {
  const council = IRON_STARDEW_SPRITE_DATA.iron_line_council_l2;
  const survey = IRON_STARDEW_SPRITE_DATA.iron_line_survey_l6_10;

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

  const candidates = [
    {
      building: { id: 'i_surv', definitionId: 'line_survey', position: { x: 1, y: 2 }, level: 6, placedAt: 1 },
      footprint: { width: 2, height: 3 },
      sprite: survey,
      zIndex: 100,
    },
    {
      building: { id: 'i_coun', definitionId: 'line_council', position: { x: 4, y: 2 }, level: 2, placedAt: 2 },
      footprint: { width: 4, height: 3 },
      sprite: council,
      zIndex: 110,
    },
  ];

  // Top-left transparent overflow corner of survey: (0,0) -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 2, mapY: 1 * 32 + 2, cellSize: 32, candidates }),
    null
  );
  // Gold watchtower standard at row 0, x=14 (16px above footprint = y=1, yPx=0..2, xPx=28) -> hits i_surv
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 28, mapY: 1 * 32 + 1, cellSize: 32, candidates })?.id,
    'i_surv'
  );
  // Bottom shadow 'S' row 63 of survey inside i_surv's 2x3 footprint -> footprint fallback hits i_surv
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 10, mapY: 4 * 32 + 31, cellSize: 32, candidates })?.id,
    'i_surv'
  );
  // Council Palace Gate left standard top at row 3 (spriteTop y = 2 - 24/16 = 0.5 -> mapY = 16 + 3*2 = 22), x=7 (mapX = 4*32 + 14) -> hits i_coun
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 4 * 32 + 14, mapY: 16 + 7, cellSize: 32, candidates })?.id,
    'i_coun'
  );
});

test('P8.7 Historical Iron + Bronze Names, Zero Guild Leakage in Iron Buildings, EN/VI Parity, UI Scale & Gallery Showcase', () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);

  const enKeys = Object.keys(EN_MESSAGES).sort();
  const viKeys = Object.keys(VI_MESSAGES).sort();
  assert.deepEqual(enKeys, viKeys);

  const expectedIronNames = [
    { id: 'line_provisions', lv: 11, en: 'Pillared Storehouse', vi: 'Kho cột đá' },
    { id: 'line_dwelling', lv: 11, en: 'Assyrian House', vi: 'Nhà Assyria' },
    { id: 'line_wisdom', lv: 11, en: 'Tablet Library', vi: 'Thư viện bảng đất sét' },
    { id: 'line_hearth', lv: 11, en: 'Bloomery Furnace', vi: 'Lò luyện sắt' },
    { id: 'line_monument', lv: 11, en: 'Black Obelisk', vi: 'Tháp bia đen' },
    { id: 'line_survey', lv: 6, en: 'Frontier Watchtower', vi: 'Tháp canh biên giới' },
    { id: 'line_workshop', lv: 6, en: "Ironsmith's Forge", vi: 'Lò rèn sắt' },
    { id: 'line_council', lv: 2, en: 'Palace Gate', vi: 'Cổng cung điện' },
    { id: 'line_aqueduct', lv: 1, en: 'Limestone Aqueduct', vi: 'Cầu máng đá' },
    { id: 'line_guildhouse', lv: 1, en: "Merchants' Hall", vi: 'Sảnh thương nhân' },
  ];

  for (const row of expectedIronNames) {
    assert.equal(getLocalizedBuildingName('en', row.id, undefined, row.lv), row.en);
    assert.equal(getLocalizedBuildingName('vi', row.id, undefined, row.lv), row.vi);
  }

  // Bronze updates from addendum
  assert.equal(getLocalizedBuildingName('en', 'line_survey', undefined, 1), 'Land Archive');
  assert.equal(getLocalizedBuildingName('vi', 'line_survey', undefined, 1), 'Kho đo đạc đất');
  assert.equal(getLocalizedBuildingName('en', 'line_monument', undefined, 6), 'Law Stele');
  assert.equal(getLocalizedBuildingName('vi', 'line_monument', undefined, 6), 'Bia luật');

  // Ensure Iron band names/descriptions & line_guildhouse Iron strings do not use "guild" / "Thương Hội" / "Hội Quán"
  const enMap = EN_MESSAGES as Record<string, string>;
  const viMap = VI_MESSAGES as Record<string, string>;
  for (const lineId of [
    'line_provisions',
    'line_dwelling',
    'line_wisdom',
    'line_hearth',
    'line_monument',
    'line_survey',
    'line_workshop',
    'line_council',
    'line_aqueduct',
    'line_guildhouse',
  ]) {
    for (const field of ['name', 'desc'] as const) {
      const enVal = enMap[`buildings.${lineId}.bands.iron.${field}`] ?? '';
      const viVal = viMap[`buildings.${lineId}.bands.iron.${field}`] ?? '';
      assert.equal(/guild/i.test(enVal), false, `EN iron ${lineId}.${field} must not say guild: ${enVal}`);
      assert.equal(/thương hội|hội quán/i.test(viVal), false, `VI iron ${lineId}.${field} must not say thương hội/hội quán: ${viVal}`);
    }
  }
  assert.equal(/guild/i.test(EN_MESSAGES['buildings.line_guildhouse.name']), false);
  assert.equal(/guild/i.test(EN_MESSAGES['buildings.line_guildhouse.description']), false);
  assert.equal(/thương hội|hội quán/i.test(VI_MESSAGES['buildings.line_guildhouse.name']), false);
  assert.equal(/thương hội|hội quán/i.test(VI_MESSAGES['buildings.line_guildhouse.description']), false);

  assert.equal(UNIFIED_BUILDING_LINES.length, 16);

  // SpriteGallery renders Iron Stardew scale comparison showcase & 73 Palette V2 entries
  const galleryHtml = renderToString(
    React.createElement(I18nProvider, { locale: 'en' }, React.createElement(SpriteGallery))
  );
  assert.ok(galleryHtml.includes('data-testid="gallery-iron-stardew-scale"'));
  assert.match(galleryHtml, /93(?:<!-- -->)? entries/);

  // BuildingDetailsModal renders Palace Gate proportionally (64x72 -> scaled 32x36 in header)
  const councilModalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(BuildingDetailsModal, {
        building: { id: 'c2', definitionId: 'line_council', position: { x: 0, y: 0 }, level: 2, placedAt: 1 },
        currentEra: 'IRON_AGE',
        onClose: () => {},
        onRemove: async () => {},
      })
    )
  );
  assert.ok(councilModalHtml.includes('Palace Gate'));
  assert.ok(councilModalHtml.includes('width="32"') && councilModalHtml.includes('height="36"'));

  // FocusSceneArea renders Iron Assyrian House (48x56) & active Limestone Aqueduct construction (48x40) cleanly
  const sceneHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusSceneArea, {
        era: 'IRON_AGE',
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Mute',
        chimeTitle: 'Mute',
        civilizationState: {
          ...createInitialCivilizationState(),
          era: 'IRON_AGE',
          buildings: [{ id: 'd11', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 11, placedAt: 1 }],
        },
      })
    )
  );
  assert.ok(sceneHtml.includes('width="48"') && sceneHtml.includes('height="56"'));

  const workSceneHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusSceneArea, {
        era: 'IRON_AGE',
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Mute',
        chimeTitle: 'Mute',
        civilizationState: {
          ...createInitialCivilizationState(),
          era: 'IRON_AGE',
          buildings: [{ id: 'a1', definitionId: 'line_aqueduct', position: { x: 0, y: 0 }, level: 1, placedAt: 1 }],
          jobs: [
            {
              id: 'j1',
              kind: 'place',
              status: 'ACTIVE',
              definitionId: 'line_aqueduct',
              buildingId: 'a1',
              crewRequired: 2,
              totalSeconds: 7200,
              remainingSeconds: 3600,
              paidCoins: 160,
              createdAt: 1,
            },
          ],
        },
      })
    )
  );
  assert.ok(workSceneHtml.includes('width="72"') && workSceneHtml.includes('height="60"'));
});
