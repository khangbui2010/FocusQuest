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
  CLASSICAL_V2_EXTRA_PALETTE,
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
  CLASSICAL_STARDEW_SPRITE_DATA,
  IRON_AGE_SPRITE_DATA,
  IRON_CONSTRUCTION_SPRITE_STAGES,
  IRON_STARDEW_SPRITE_DATA,
  PLACEHOLDER_BUILDING_SKINS,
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
  CLASSICAL_STARDEW_SLOT_SPECS,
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

function parseClassicalMatricesMd(): {
  legend: Map<string, string>;
  sections: Map<string, { width: number; height: number; rows: string[] }>;
} {
  const mdPath = path.join(ROOT_DIR, 'art_src/classical_stardew/classical_matrices.md');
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

test('P8.8 Palette V2: expands cleanly to 82 entries (+9 Classical Greco-Roman hexes) with zero duplicate hex values', () => {
  assert.equal(Object.isFrozen(CLASSICAL_V2_EXTRA_PALETTE), true);
  assert.equal(Object.isFrozen(BUILDING_PALETTE_V2), true);
  assert.equal(Object.keys(CLASSICAL_V2_EXTRA_PALETTE).length, 9);
  assert.equal(Object.keys(IRON_V2_EXTRA_PALETTE).length, 6);
  assert.equal(Object.keys(BRONZE_V2_EXTRA_PALETTE).length, 3);

  const keys = Object.keys(BUILDING_PALETTE_V2);
  assert.equal(
    keys.length,
    82,
    '26 Tiny Town (S->Z) + S shadow + 37 Stone + 3 Bronze + 6 Iron + 9 Classical = 82'
  );

  const lowerValues = Object.values(BUILDING_PALETTE_V2).map((v) => v.toLowerCase());
  assert.equal(
    new Set(lowerValues).size,
    lowerValues.length,
    'Palette V2 must have zero duplicate color values'
  );

  for (const hex of [
    '#3c2822',
    '#46342c',
    '#6e2e26',
    '#963428',
    '#968260',
    '#be4634',
    '#c85438',
    '#ec7850',
    '#ece4d0',
  ]) {
    assert.ok(lowerValues.includes(hex), `Missing Classical V2 color ${hex}`);
  }
  assert.equal(Object.keys(TINY_TOWN_PALETTE).length, 26);
});

test('P8.8 Authoritative Matrices, PNG Roundtrip & Exact RGBA SHA-256: all 12 Classical PNGs convert with 0 quantized pixels and match classical_matrices.md pixel-for-pixel', () => {
  assert.equal(CLASSICAL_STARDEW_SLOT_SPECS.length, 12);
  assert.equal(Object.keys(CLASSICAL_STARDEW_SPRITE_DATA).length, 12);

  const { legend, sections } = parseClassicalMatricesMd();
  assert.equal(sections.size, 12);

  const expectedOrder = [
    {
      spriteId: 'classical_line_provisions_l16_22',
      mdKey: 'provisions_l16_22',
      w: 32,
      h: 40,
      ov: 8,
      fw: 2,
      fh: 2,
      sha256: 'c5874e3555fd5ffcd26c454c92ddbae75b51172d22d16f3c26cee4e8e562c5af',
    },
    {
      spriteId: 'classical_line_dwelling_l16_22',
      mdKey: 'dwelling_l16_22',
      w: 48,
      h: 64,
      ov: 16,
      fw: 3,
      fh: 3,
      sha256: '2b1b80efdbf8736207539dc3d7753a6d05ffdd391c53b4e0dd0aed22aa747a5d',
    },
    {
      spriteId: 'classical_line_wisdom_l16_22',
      mdKey: 'wisdom_l16_22',
      w: 32,
      h: 48,
      ov: 16,
      fw: 2,
      fh: 2,
      sha256: 'f5d9485d2899d72b96ec390e252e3fcf38d398293b9fbc51e64601250545dd09',
    },
    {
      spriteId: 'classical_line_hearth_l16_22',
      mdKey: 'hearth_l16_22',
      w: 16,
      h: 24,
      ov: 8,
      fw: 1,
      fh: 1,
      sha256: 'db3c04994932893b5f909c4e6510334656df902de2fb82b2dcdd3c8302010656',
    },
    {
      spriteId: 'classical_line_monument_l16_22',
      mdKey: 'monument_l16_22',
      w: 16,
      h: 48,
      ov: 32,
      fw: 1,
      fh: 1,
      sha256: '221fcba0e87e5da59826a08650561b05714b8f0ca6e3fd98bf1a667ca5248d4e',
    },
    {
      spriteId: 'classical_line_survey_l11_17',
      mdKey: 'survey_l11_17',
      w: 32,
      h: 72,
      ov: 24,
      fw: 2,
      fh: 3,
      sha256: '4165e2623d6c294a8d81aae45695a721f6f831b79dca3d018d8b3b19dda2ef58',
    },
    {
      spriteId: 'classical_line_workshop_l11_17',
      mdKey: 'workshop_l11_17',
      w: 48,
      h: 40,
      ov: 8,
      fw: 3,
      fh: 2,
      sha256: '8690889ad43c00da6ba08176bbb1b00e02bd04e51f37c67df8caaf314e34330f',
    },
    {
      spriteId: 'classical_line_aqueduct_l6_12',
      mdKey: 'aqueduct_l6_12',
      w: 48,
      h: 56,
      ov: 24,
      fw: 3,
      fh: 2,
      sha256: '7efd2335e5b1b46ac841de62e5c730027b6314c7d27d1c1453dbbb492d77cf0f',
    },
    {
      spriteId: 'classical_line_guildhouse_l6_12',
      mdKey: 'guildhouse_l6_12',
      w: 48,
      h: 64,
      ov: 16,
      fw: 3,
      fh: 3,
      sha256: '8e3b75f290ebfd176ab1e5c7b6d775a6815015c51ecafa8a81ed616dbfeab3d3',
    },
    {
      spriteId: 'classical_line_academy_l1_7',
      mdKey: 'academy_l1_7',
      w: 48,
      h: 40,
      ov: 8,
      fw: 3,
      fh: 2,
      sha256: 'fdf4a17c550fa592f19e9c5c60586ae384825a68376cd03c4a0661a66ce38f87',
    },
    {
      spriteId: 'classical_line_amphitheater_l1_7',
      mdKey: 'amphitheater_l1_7',
      w: 32,
      h: 56,
      ov: 8,
      fw: 2,
      fh: 3,
      sha256: 'abe45390c5a560d7311dad0bc021055923ea0cc09dd15933d3450683bf2fe4ae',
    },
    {
      spriteId: 'classical_line_council_l3',
      mdKey: 'council_l3',
      w: 64,
      h: 72,
      ov: 24,
      fw: 4,
      fh: 3,
      sha256: '68d5f0f4d55cc93347ed2ac4bdf0a05f13d5964d8b5ef9d352eb7e27d1f0e323',
    },
  ];

  for (const exp of expectedOrder) {
    const spec = CLASSICAL_STARDEW_SLOT_SPECS.find((s) => s.spriteId === exp.spriteId);
    assert.ok(spec, `Missing CLASSICAL_STARDEW_SLOT_SPECS for ${exp.spriteId}`);

    const audit = convertV2OverflowPngToPixelSprite(spec, ROOT_DIR);
    assert.equal(audit.outOfPaletteCount, 0, `${exp.spriteId} must convert with 0 quantized pixels`);

    const stored = CLASSICAL_STARDEW_SPRITE_DATA[exp.spriteId];
    assert.ok(stored, `Missing CLASSICAL_STARDEW_SPRITE_DATA[${exp.spriteId}]`);
    assert.equal(stored.width, exp.w);
    assert.equal(stored.height, exp.h);
    assert.equal(stored.overflowTop, exp.ov);
    assert.equal(stored.palette, 'v2');
    assert.deepEqual(stored.reusedTiles, []);
    assert.deepEqual(stored.rows, audit.matrix.rows);

    const validation = validatePixelSpriteData(stored, { footprint: { width: exp.fw, height: exp.fh } });
    assert.equal(validation.valid, true, `${exp.spriteId} failed validation: ${validation.errors.join('; ')}`);

    const md = sections.get(exp.mdKey);
    assert.ok(md, `Missing section ${exp.mdKey} in classical_matrices.md`);
    assert.equal(md.width, exp.w);
    assert.equal(md.height, exp.h);

    const png = decodePng(fs.readFileSync(path.join(ROOT_DIR, spec.pngRelativePath)));
    const raster = rasterizePixelMatrix(stored, getSpritePalette(stored));
    assert.deepEqual(raster.data, png.data, `Rasterized matrix must match ${spec.pngRelativePath} byte-for-byte`);

    const gameSha = crypto.createHash('sha256').update(raster.data).digest('hex');
    assert.equal(gameSha, exp.sha256, `${exp.spriteId} RGBA SHA-256 mismatch`);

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
    assert.equal(gameSha, mdSha, `${exp.spriteId} RGBA SHA-256 must match classical_matrices.md`);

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

  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'public/assets/aistudio')), false);
});

test('P8.8 Registry Wiring & Legacy Preservation: all 12 Classical bands resolve Stardew V2, placeholders drop to 30, Stone/Bronze/Iron hashes untouched', () => {
  const expectedBands = [
    { lineId: 'line_provisions', level: 16, spriteId: 'classical_line_provisions_l16_22', w: 32, h: 40, ov: 8 },
    { lineId: 'line_dwelling', level: 16, spriteId: 'classical_line_dwelling_l16_22', w: 48, h: 64, ov: 16 },
    { lineId: 'line_wisdom', level: 16, spriteId: 'classical_line_wisdom_l16_22', w: 32, h: 48, ov: 16 },
    { lineId: 'line_hearth', level: 16, spriteId: 'classical_line_hearth_l16_22', w: 16, h: 24, ov: 8 },
    { lineId: 'line_monument', level: 16, spriteId: 'classical_line_monument_l16_22', w: 16, h: 48, ov: 32 },
    { lineId: 'line_survey', level: 11, spriteId: 'classical_line_survey_l11_17', w: 32, h: 72, ov: 24 },
    { lineId: 'line_workshop', level: 11, spriteId: 'classical_line_workshop_l11_17', w: 48, h: 40, ov: 8 },
    { lineId: 'line_council', level: 3, spriteId: 'classical_line_council_l3', w: 64, h: 72, ov: 24 },
    { lineId: 'line_aqueduct', level: 6, spriteId: 'classical_line_aqueduct_l6_12', w: 48, h: 56, ov: 24 },
    { lineId: 'line_guildhouse', level: 6, spriteId: 'classical_line_guildhouse_l6_12', w: 48, h: 64, ov: 16 },
    { lineId: 'line_amphitheater', level: 1, spriteId: 'classical_line_amphitheater_l1_7', w: 32, h: 56, ov: 8 },
    { lineId: 'line_academy', level: 1, spriteId: 'classical_line_academy_l1_7', w: 48, h: 40, ov: 8 },
  ];

  for (const exp of expectedBands) {
    const res = getBuildingSpriteForLine(exp.lineId, exp.level);
    assert.ok(res?.sprite, `Missing resolution for ${exp.lineId} Lv.${exp.level}`);
    assert.equal(res.bandId, 'CLASSICAL');
    assert.equal(res.isPlaceholder, false);
    assert.equal(res.spriteId, exp.spriteId);
    assert.equal(res.sprite, CLASSICAL_STARDEW_SPRITE_DATA[exp.spriteId]);
    assert.equal(res.sprite.width, exp.w);
    assert.equal(res.sprite.height, exp.h);
    assert.equal(res.sprite.overflowTop, exp.ov);
    assert.equal(res.sprite.palette, 'v2');
    assert.equal(getBuildingSprite(exp.lineId, exp.level), CLASSICAL_STARDEW_SPRITE_DATA[exp.spriteId]);
  }

  assert.equal(PLACEHOLDER_BUILDING_SKINS.length, 30);
  assert.equal(PLACEHOLDER_BUILDING_SKINS.filter((p) => p.bandId === 'CLASSICAL').length, 0);
  assert.equal(PLACEHOLDER_BUILDING_SKINS.filter((p) => p.bandId === 'MEDIEVAL').length, 14);
  assert.equal(PLACEHOLDER_BUILDING_SKINS.filter((p) => p.bandId === 'RENAISSANCE').length, 16);

  // Legacy & Stone/Bronze/Iron dicts remain valid and untouched
  assert.equal(Object.keys(STONE_STARDEW_SPRITE_DATA).length, 5);
  assert.equal(Object.keys(BRONZE_STARDEW_SPRITE_DATA).length, 8);
  assert.equal(Object.keys(IRON_STARDEW_SPRITE_DATA).length, 10);
  assert.equal(Object.keys(STONE_AGE_SPRITE_DATA).length, 6);
  assert.equal(Object.keys(BRONZE_AGE_SPRITE_DATA).length, 10);
  assert.equal(Object.keys(IRON_AGE_SPRITE_DATA).length, 10);
  assert.equal(Object.keys(BATCH1_SPRITE_DATA).length, 12);
  assert.equal(hashMatrices(STONE_STARDEW_SPRITE_DATA).length, 64);
  assert.equal(hashMatrices(BRONZE_STARDEW_SPRITE_DATA).length, 64);
  assert.equal(hashMatrices(IRON_STARDEW_SPRITE_DATA).length, 64);
  assert.equal(hashMatrices(BRONZE_AGE_SPRITE_DATA).length, 64);
  assert.equal(hashStageDict(BRONZE_CONSTRUCTION_SPRITE_STAGES).length, 64);
  assert.equal(hashMatrices(IRON_AGE_SPRITE_DATA).length, 64);
  assert.equal(hashStageDict(IRON_CONSTRUCTION_SPRITE_STAGES).length, 64);
});

test('P8.8 Construction Stages: all 12 Classical V2 sprites (including ov=24/32) generate 4 valid v2 stages & descriptors total 64 generated / 0 hand_drawn / 1 instant', () => {
  const descriptors = listBandConstructionDescriptors();
  assert.equal(descriptors.length, 65);
  assert.equal(descriptors.filter((d) => d.mode === 'generated').length, 64);
  assert.equal(descriptors.filter((d) => d.mode === 'hand_drawn').length, 0);
  assert.equal(descriptors.filter((d) => d.mode === 'instant').length, 1);

  const classicalTargets = [
    { lineId: 'line_provisions', level: 16, spriteId: 'classical_line_provisions_l16_22' },
    { lineId: 'line_dwelling', level: 16, spriteId: 'classical_line_dwelling_l16_22' },
    { lineId: 'line_wisdom', level: 16, spriteId: 'classical_line_wisdom_l16_22' },
    { lineId: 'line_hearth', level: 16, spriteId: 'classical_line_hearth_l16_22' },
    { lineId: 'line_monument', level: 16, spriteId: 'classical_line_monument_l16_22' },
    { lineId: 'line_survey', level: 11, spriteId: 'classical_line_survey_l11_17' },
    { lineId: 'line_workshop', level: 11, spriteId: 'classical_line_workshop_l11_17' },
    { lineId: 'line_council', level: 3, spriteId: 'classical_line_council_l3' },
    { lineId: 'line_aqueduct', level: 6, spriteId: 'classical_line_aqueduct_l6_12' },
    { lineId: 'line_guildhouse', level: 6, spriteId: 'classical_line_guildhouse_l6_12' },
    { lineId: 'line_amphitheater', level: 1, spriteId: 'classical_line_amphitheater_l1_7' },
    { lineId: 'line_academy', level: 1, spriteId: 'classical_line_academy_l1_7' },
  ];

  for (const t of classicalTargets) {
    const base = CLASSICAL_STARDEW_SPRITE_DATA[t.spriteId];
    const stages = generateConstructionStages(base);
    assert.equal(stages.length, 4);
    for (const st of stages) {
      assert.equal(st.width, base.width);
      assert.equal(st.height, base.height);
      assert.equal(st.overflowTop, base.overflowTop);
      assert.equal(st.palette, 'v2');
      assert.equal(validatePixelSpriteData(st).valid, true);
    }
    assert.equal(
      stages[0].rows[0].replace(/\./g, '').length,
      0,
      `${t.spriteId} stage 0 top row must be transparent`
    );
    assert.equal(getConstructionSprite(t.lineId, 100, 100, t.level)?.id, `${t.spriteId}_construction_0`);
  }
});

test('P8.8 Pixel-Accurate Classical Night Lighting: strictly 5 lit slots (hearth, survey Pharos, workshop, dwelling, council twin braziers) and 7 dark slots', () => {
  const chunks = [
    { id: 'c0', origin: { x: 0, y: 0 }, dimensions: { width: 8, height: 8 } },
    { id: 'c1', origin: { x: 8, y: 0 }, dimensions: { width: 8, height: 8 } },
    { id: 'c2', origin: { x: 0, y: 8 }, dimensions: { width: 8, height: 8 } },
    { id: 'c3', origin: { x: 8, y: 8 }, dimensions: { width: 8, height: 8 } },
  ];

  const buildings = [
    // Lit 5 in Classical
    { id: 'c_hearth', definitionId: 'line_hearth', position: { x: 0, y: 0 }, level: 16, placedAt: 1 },
    { id: 'c_survey', definitionId: 'line_survey', position: { x: 2, y: 0 }, level: 11, placedAt: 1 },
    { id: 'c_workshop', definitionId: 'line_workshop', position: { x: 4, y: 0 }, level: 11, placedAt: 1 },
    { id: 'c_dwelling', definitionId: 'line_dwelling', position: { x: 0, y: 4 }, level: 16, placedAt: 1 },
    { id: 'c_council', definitionId: 'line_council', position: { x: 4, y: 4 }, level: 3, placedAt: 1 },
    // Dark 7 in Classical
    { id: 'c_prov', definitionId: 'line_provisions', position: { x: 8, y: 0 }, level: 16, placedAt: 1 },
    { id: 'c_wisdom', definitionId: 'line_wisdom', position: { x: 10, y: 0 }, level: 16, placedAt: 1 },
    { id: 'c_monument', definitionId: 'line_monument', position: { x: 12, y: 0 }, level: 16, placedAt: 1 },
    { id: 'c_aqueduct', definitionId: 'line_aqueduct', position: { x: 8, y: 4 }, level: 6, placedAt: 1 },
    { id: 'c_guild', definitionId: 'line_guildhouse', position: { x: 11, y: 4 }, level: 6, placedAt: 1 },
    { id: 'c_amphi', definitionId: 'line_amphitheater', position: { x: 0, y: 8 }, level: 1, placedAt: 1 },
    { id: 'c_acad', definitionId: 'line_academy', position: { x: 3, y: 8 }, level: 1, placedAt: 1 },
  ];

  const lights = resolveActiveBuildingLights({
    buildings,
    jobs: [],
    chunks,
    activeResidentsCount: 4,
    skyPhase: 'night',
    lightFactor: 1,
  });

  // Strictly 5 Classical buildings glow (c_council emits 2 braziers)
  assert.deepEqual(
    Array.from(new Set(lights.map((l) => l.buildingId))).sort(),
    ['c_council', 'c_dwelling', 'c_hearth', 'c_survey', 'c_workshop']
  );
  for (const darkId of ['c_prov', 'c_wisdom', 'c_monument', 'c_aqueduct', 'c_guild', 'c_amphi', 'c_acad']) {
    assert.equal(lights.some((l) => l.buildingId === darkId), false, `${darkId} must stay dark in Classical`);
  }

  // Hearth (8, 8, ov=8), base radius 12/16 scaled at Lv.16 (levelDelta=15 -> *1.375)
  const hearthLight = lights.find((l) => l.buildingId === 'c_hearth')!;
  assert.equal(hearthLight.xTiles, 8 / 16);
  assert.equal(hearthLight.yTiles, (8 - 8) / 16);
  assert.equal(hearthLight.radiusTiles, (12 / 16) * (1 + 15 * 0.025));

  // Pharos Survey (15, 7, ov=24), scaleWithLevel=false, largest Classical radius 20/16 = 1.25
  const surveyLight = lights.find((l) => l.buildingId === 'c_survey')!;
  assert.equal(surveyLight.xTiles, 2 + 15 / 16);
  assert.equal(surveyLight.yTiles, (7 - 24) / 16);
  assert.equal(surveyLight.radiusTiles, 20 / 16);

  // Workshop (37, 33, ov=8), base radius 14/16 scaled at Lv.11 (levelDelta=10 -> *1.25)
  const workshopLight = lights.find((l) => l.buildingId === 'c_workshop')!;
  assert.equal(workshopLight.xTiles, 4 + 37 / 16);
  assert.equal(workshopLight.yTiles, (33 - 8) / 16);
  assert.equal(workshopLight.radiusTiles, (14 / 16) * (1 + 10 * 0.025));

  // Dwelling (24, 58, ov=16), base radius 8/16 scaled at Lv.16 (levelDelta=15 -> *1.375), requiresResidents
  const dwellLight = lights.find((l) => l.buildingId === 'c_dwelling')!;
  const expectedDwell = resolveAnchorLightTiles(
    { x: 0, y: 4 },
    getBuildingDefinition('line_dwelling')!.footprint,
    { x: 24, y: 58 },
    16
  );
  assert.equal(dwellLight.xTiles, expectedDwell.xTiles);
  assert.equal(dwellLight.yTiles, expectedDwell.yTiles);
  assert.equal(dwellLight.radiusTiles, (8 / 16) * (1 + 15 * 0.025));

  // Dwelling goes dark when residents = 0
  const noResidentLights = resolveActiveBuildingLights({
    buildings: [{ id: 'c_dwelling', definitionId: 'line_dwelling', position: { x: 0, y: 4 }, level: 16, placedAt: 1 }],
    jobs: [],
    chunks,
    activeResidentsCount: 0,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.equal(noResidentLights.length, 0);

  // Council Curia Lv.3 emits 2 symmetrical entrance braziers at (17, 63, ov=24) and (48, 63, ov=24)
  const councilLights = lights.filter((l) => l.buildingId === 'c_council');
  assert.equal(councilLights.length, 2);
  assert.equal(councilLights[0].xTiles, 4 + 17 / 16);
  assert.equal(councilLights[0].yTiles, 4 + (63 - 24) / 16);
  assert.equal(councilLights[1].xTiles, 4 + 48 / 16);
  assert.equal(councilLights[1].yTiles, 4 + (63 - 24) / 16);
  assert.equal(councilLights[0].radiusTiles, 8 / 16);

  // Pharos radius is strictly the largest light radius in Classical
  for (const l of lights) {
    assert.ok(surveyLight.radiusTiles >= l.radiusTiles);
  }

  // line_survey stays dark in Bronze (Lv.1) and Iron (Lv.6) and Medieval (Lv.18)
  const otherErasSurvey = resolveActiveBuildingLights({
    buildings: [
      { id: 's_bronze', definitionId: 'line_survey', position: { x: 0, y: 0 }, level: 1, placedAt: 1 },
      { id: 's_iron', definitionId: 'line_survey', position: { x: 2, y: 0 }, level: 6, placedAt: 1 },
      { id: 's_med', definitionId: 'line_survey', position: { x: 4, y: 0 }, level: 18, placedAt: 1 },
    ],
    jobs: [],
    chunks,
    activeResidentsCount: 4,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.equal(otherErasSurvey.length, 0);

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
  assert.equal((overlayHtml.match(/fq-light-flicker/g) ?? []).length, 2);
});

test('P8.8 Overflow Geometry & Hit-Testing: line_monument (16x48 ov=32), line_survey (32x72 ov=24), line_council (64x72 ov=24) bottom-align flush and ignore S/. pixels', () => {
  const monument = CLASSICAL_STARDEW_SPRITE_DATA.classical_line_monument_l16_22;
  const survey = CLASSICAL_STARDEW_SPRITE_DATA.classical_line_survey_l11_17;
  const council = CLASSICAL_STARDEW_SPRITE_DATA.classical_line_council_l3;

  const monRect = computeBuildingRenderRect({
    position: { x: 0, y: 3 },
    footprint: { width: 1, height: 1 },
    sprite: monument,
    renderMinX: 0,
    renderMinY: 0,
    cellSize: 32,
  });
  assert.equal(monRect.overflowTopPx, 64); // 32 * 2
  assert.equal(
    monRect.spriteTopPx + monRect.spriteHeightPx,
    monRect.footprintTopPx + monRect.footprintHeightPx
  );

  const candidates = [
    {
      building: { id: 'c_surv', definitionId: 'line_survey', position: { x: 1, y: 2 }, level: 11, placedAt: 1 },
      footprint: { width: 2, height: 3 },
      sprite: survey,
      zIndex: 100,
    },
    {
      building: { id: 'c_coun', definitionId: 'line_council', position: { x: 4, y: 2 }, level: 3, placedAt: 2 },
      footprint: { width: 4, height: 3 },
      sprite: council,
      zIndex: 110,
    },
  ];

  // Survey top-left transparent overflow at (1, 0.5) x=0 -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 2, mapY: 16 + 1, cellSize: 32, candidates }),
    null
  );
  // Survey Pharos spire at row 0 (spriteTop y = 2 - 24/16 = 0.5 -> mapY = 16 + 1), x=14 (mapX = 32 + 28) -> hits c_surv
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 28, mapY: 16 + 1, cellSize: 32, candidates })?.id,
    'c_surv'
  );
  // Survey bottom shadow 'S' row 71 at x=14 -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 1 * 32 + 28, mapY: 4 * 32 + 31, cellSize: 32, candidates }),
    null
  );
  // Council Curia acroterion finial at row 18 (spriteTop y = 0.5 -> mapY = 16 + 18*2 = 52), x=31 (mapX = 4*32 + 62) -> hits c_coun
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 4 * 32 + 62, mapY: 16 + 37, cellSize: 32, candidates })?.id,
    'c_coun'
  );
});

test('P8.8 Classical Names, Zero Slate/Guild Leakage, EN/VI Parity, UI Scale & Gallery Showcase', () => {
  assert.equal(ERA_ADVANCE_ENABLED, false);

  const enKeys = Object.keys(EN_MESSAGES).sort();
  const viKeys = Object.keys(VI_MESSAGES).sort();
  assert.deepEqual(enKeys, viKeys);

  const expectedClassicalNames = [
    { id: 'line_provisions', lv: 16, en: 'Classical Horreum', vi: 'Kho Ngũ Cốc Horreum' },
    { id: 'line_dwelling', lv: 16, en: 'Classical Villa', vi: 'Biệt Thự Cổ Đại' },
    { id: 'line_wisdom', lv: 16, en: 'Classical Great Library', vi: 'Đại Thư Viện Cổ Đại' },
    { id: 'line_hearth', lv: 16, en: 'Classical Brazier Shrine', vi: 'Đài Lửa Thiêng Cổ Đại' },
    { id: 'line_monument', lv: 16, en: 'Classical Victory Column', vi: 'Cột Chiến Thắng Cổ Đại' },
    { id: 'line_survey', lv: 11, en: 'Classical Pharos Beacon', vi: 'Tháp Hải Đăng Cổ Đại' },
    { id: 'line_workshop', lv: 11, en: 'Classical Stone & Forge Yard', vi: 'Xưởng Rèn & Đá Cổ Đại' },
    { id: 'line_council', lv: 3, en: 'Classical Curia', vi: 'Nguyên Lão Viện Cổ Đại' },
    { id: 'line_aqueduct', lv: 6, en: 'Classical Grand Aqueduct', vi: 'Đại Cầu Dẫn Nước Cổ Đại' },
    { id: 'line_guildhouse', lv: 6, en: 'Classical Forum Collegium', vi: 'Đại Sảnh Diễn Đàn Cổ Đại' },
    { id: 'line_amphitheater', lv: 1, en: 'Classical Amphitheater', vi: 'Đấu Trường Cổ' },
    { id: 'line_academy', lv: 1, en: 'Classical Academy', vi: 'Học Viện Cổ Điển' },
  ];

  for (const row of expectedClassicalNames) {
    assert.equal(getLocalizedBuildingName('en', row.id, undefined, row.lv), row.en);
    assert.equal(getLocalizedBuildingName('vi', row.id, undefined, row.lv), row.vi);
  }

  // Ensure Classical band names/descriptions have zero guild/Thương Hội/Hội Quán and zero slate/đá phiến
  const enMap = EN_MESSAGES as Record<string, string>;
  const viMap = VI_MESSAGES as Record<string, string>;
  for (const row of expectedClassicalNames) {
    for (const field of ['name', 'desc'] as const) {
      const enVal = enMap[`buildings.${row.id}.bands.classical.${field}`] ?? '';
      const viVal = viMap[`buildings.${row.id}.bands.classical.${field}`] ?? '';
      assert.equal(/guild/i.test(enVal), false, `EN classical ${row.id}.${field} must not say guild: ${enVal}`);
      assert.equal(/slate/i.test(enVal), false, `EN classical ${row.id}.${field} must not say slate: ${enVal}`);
      assert.equal(/thương hội|hội quán/i.test(viVal), false, `VI classical ${row.id}.${field} must not say thương hội/hội quán: ${viVal}`);
      assert.equal(/đá phiến/i.test(viVal), false, `VI classical ${row.id}.${field} must not say đá phiến: ${viVal}`);
    }
  }

  assert.equal(UNIFIED_BUILDING_LINES.length, 16);

  // SpriteGallery renders Classical Stardew scale showcase & 82 Palette V2 entries
  const galleryHtml = renderToString(
    React.createElement(I18nProvider, { locale: 'en' }, React.createElement(SpriteGallery))
  );
  assert.ok(galleryHtml.includes('data-testid="gallery-classical-stardew-scale"'));
  assert.match(galleryHtml, /82(?:<!-- -->)? entries/);

  // BuildingDetailsModal renders Classical Curia proportionally (64x72 -> scaled 32x36 in header)
  const councilModalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(BuildingDetailsModal, {
        building: { id: 'c3', definitionId: 'line_council', position: { x: 0, y: 0 }, level: 3, placedAt: 1 },
        currentEra: 'CLASSICAL',
        onClose: () => {},
        onRemove: async () => {},
      })
    )
  );
  assert.ok(councilModalHtml.includes('Classical Curia'));
  assert.ok(councilModalHtml.includes('width="32"') && councilModalHtml.includes('height="36"'));

  // FocusSceneArea renders Classical Villa (48x64) & active Classical Grand Aqueduct construction (48x56 -> 72x84 at 1.5x) cleanly
  const sceneHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusSceneArea, {
        era: 'CLASSICAL',
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Mute',
        chimeTitle: 'Mute',
        civilizationState: {
          ...createInitialCivilizationState(),
          era: 'CLASSICAL',
          buildings: [{ id: 'd16', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 16, placedAt: 1 }],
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
        era: 'CLASSICAL',
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Mute',
        chimeTitle: 'Mute',
        civilizationState: {
          ...createInitialCivilizationState(),
          era: 'CLASSICAL',
          buildings: [{ id: 'aq6', definitionId: 'line_aqueduct', position: { x: 0, y: 0 }, level: 6, placedAt: 1 }],
          jobs: [
            {
              id: 'j1',
              kind: 'place',
              status: 'ACTIVE',
              definitionId: 'line_aqueduct',
              buildingId: 'aq6',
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
  assert.ok(workSceneHtml.includes('width="72"') && workSceneHtml.includes('height="84"'));
});
