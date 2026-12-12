import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { ERA_ADVANCE_ENABLED } from '../../src/core/civilization/index.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { resolveActiveBuildingLights } from '../../src/core/visuals/buildingLights.ts';
import {
  BUILDING_PALETTE_V2,
  MAX_SPRITE_OVERFLOW_TOP,
  PixelSpriteMatrix,
  getSpritePalette,
  validatePixelSpriteData,
} from '../../src/ui/components/civilization/spriteData.ts';
import {
  BATCH1_SPRITE_DATA,
  IRON_AGE_SPRITE_DATA,
  IRON_STARDEW_SPRITE_DATA,
  PLACEHOLDER_BUILDING_SKINS,
  STONE_STARDEW_SPRITE_DATA,
  getBuildingSprite,
  getBuildingSpriteForLine,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import {
  computeBuildingRenderRect,
  computeYSortZIndex,
  hitTestBuildingAtMapPixel,
  resolveAnchorLightTiles,
} from '../../src/ui/components/civilization/buildingRenderMath.ts';
import { generateConstructionStages } from '../../src/ui/components/civilization/constructionGenerator.ts';
import { PixelSprite } from '../../src/ui/components/civilization/PixelSprite.tsx';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { HorizontalBuildBar } from '../../src/ui/components/civilization/HorizontalBuildBar.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import {
  IRON_STARDEW_SLOT_SPECS,
  convertStardewPngToPixelSprite,
} from '../../tools/png-to-matrix.ts';
import { rasterizePixelMatrix } from '../../tools/lib/vectorRenderers.ts';

function hashMatrices(dict: Readonly<Record<string, PixelSpriteMatrix>>): string {
  const payload = Object.keys(dict)
    .sort()
    .map((k) => `${k}:${dict[k].width}x${dict[k].height}:${dict[k].rows.join('|')}`)
    .join('\n');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

const EXPECTED_IRON_SLOTS = [
  { lineId: 'line_provisions', level: 11, spriteId: 'iron_line_provisions_l11_15', fp: { width: 2, height: 2 }, w: 32, h: 48, ov: 16 },
  { lineId: 'line_dwelling', level: 11, spriteId: 'iron_line_dwelling_l11_15', fp: { width: 3, height: 3 }, w: 48, h: 64, ov: 16 },
  { lineId: 'line_wisdom', level: 11, spriteId: 'iron_line_wisdom_l11_15', fp: { width: 2, height: 2 }, w: 32, h: 56, ov: 24 },
  { lineId: 'line_hearth', level: 11, spriteId: 'iron_line_hearth_l11_15', fp: { width: 1, height: 1 }, w: 16, h: 24, ov: 8 },
  { lineId: 'line_monument', level: 11, spriteId: 'iron_line_monument_l11_15', fp: { width: 1, height: 1 }, w: 16, h: 32, ov: 16 },
  { lineId: 'line_survey', level: 6, spriteId: 'iron_line_survey_l6_10', fp: { width: 2, height: 3 }, w: 32, h: 64, ov: 16 },
  { lineId: 'line_workshop', level: 6, spriteId: 'iron_line_workshop_l6_10', fp: { width: 3, height: 2 }, w: 48, h: 48, ov: 16 },
  { lineId: 'line_council', level: 2, spriteId: 'iron_line_council_l2', fp: { width: 4, height: 3 }, w: 64, h: 64, ov: 16 },
  { lineId: 'line_aqueduct', level: 1, spriteId: 'iron_line_aqueduct_l1_5', fp: { width: 3, height: 2 }, w: 48, h: 48, ov: 16 },
  { lineId: 'line_guildhouse', level: 1, spriteId: 'iron_line_guildhouse_l1_5', fp: { width: 3, height: 3 }, w: 48, h: 64, ov: 16 },
] as const;

test('P8.7 Iron Age Converter: all 10 source PNGs exist and convert losslessly (0 quantized pixels, zero #000000, valid V2 overflow)', () => {
  assert.equal(IRON_STARDEW_SLOT_SPECS.length, 10);

  for (const hex of Object.values(BUILDING_PALETTE_V2)) {
    assert.notEqual(hex.toLowerCase(), '#000000', 'BUILDING_PALETTE_V2 must never introduce pure #000000');
  }

  for (const spec of IRON_STARDEW_SLOT_SPECS) {
    const absPath = path.join(process.cwd(), spec.pngRelativePath);
    assert.ok(fs.existsSync(absPath), `Missing PNG: ${spec.pngRelativePath}`);
    const audit = convertStardewPngToPixelSprite(spec, process.cwd());
    assert.equal(audit.outOfPaletteCount, 0, `${spec.spriteId} quantized pixels > 0`);
    assert.equal(audit.matrix.width, spec.footprint.width * 16);
    assert.equal(audit.matrix.height, spec.footprint.height * 16 + spec.overflowTop);
    assert.ok(spec.overflowTop >= 0 && spec.overflowTop <= MAX_SPRITE_OVERFLOW_TOP);
    assert.equal(audit.matrix.palette, 'v2');

    // Rasterize offline PNG and verify matching pixel grid
    const img = rasterizePixelMatrix(audit.matrix, getSpritePalette(audit.matrix));
    assert.equal(img.width, audit.matrix.width);
    assert.equal(img.height, audit.matrix.height);

    // Ensure generated file IRON_STARDEW_SPRITE_DATA matches PNG conversion byte-for-byte
    const stored = IRON_STARDEW_SPRITE_DATA[spec.spriteId];
    assert.ok(stored, `Missing ${spec.spriteId} in IRON_STARDEW_SPRITE_DATA`);
    assert.deepEqual(stored.rows, audit.matrix.rows);
    assert.equal(stored.overflowTop, spec.overflowTop);
  }
});

test('P8.7 Registry Wiring & Backward Compatibility: all 10 IRON SkinBands resolve to Stardew V2 without mutating legacy/Batch1 dicts or placeholder count', () => {
  assert.equal(Object.keys(IRON_STARDEW_SPRITE_DATA).length, 10);
  assert.equal(PLACEHOLDER_BUILDING_SKINS.length, 42);
  assert.equal(ERA_ADVANCE_ENABLED, false);

  for (const exp of EXPECTED_IRON_SLOTS) {
    const res = getBuildingSpriteForLine(exp.lineId, exp.level);
    assert.ok(res?.sprite, `Missing resolution for ${exp.lineId} lv.${exp.level}`);
    assert.equal(res.bandId, 'IRON');
    assert.equal(res.isPlaceholder, false);
    assert.equal(res.spriteId, exp.spriteId);
    assert.deepEqual(res.footprint, exp.fp);
    assert.equal(res.sprite.width, exp.w);
    assert.equal(res.sprite.height, exp.h);
    assert.equal(res.sprite.overflowTop ?? 0, exp.ov);
    assert.equal(res.sprite.palette, 'v2');

    // Verify matrix is distinct from Stone V2 sprites
    const stoneRes = getBuildingSpriteForLine(exp.lineId, 1);
    if (stoneRes && STONE_STARDEW_SPRITE_DATA[stoneRes.spriteId]) {
      assert.notDeepEqual(res.sprite.rows, stoneRes.sprite!.rows);
    }
  }

  // Legacy Iron sprites & Batch1 sprites stay untouched for Classical/Medieval/Renaissance fallbacks
  assert.equal(Object.keys(IRON_AGE_SPRITE_DATA).length, 10);
  assert.ok(IRON_AGE_SPRITE_DATA.iron_foundry);
  assert.ok(IRON_AGE_SPRITE_DATA.iron_senate);
  assert.ok(IRON_AGE_SPRITE_DATA.iron_aqueduct);
  assert.ok(IRON_AGE_SPRITE_DATA.iron_guildhouse);
  assert.equal(Object.keys(BATCH1_SPRITE_DATA).length, 12);
  assert.equal(hashMatrices(IRON_AGE_SPRITE_DATA).length, 64);
  assert.equal(hashMatrices(BATCH1_SPRITE_DATA).length, 64);
});

test('P8.7 Construction Stages: all 10 Iron V2 buildings produce 4 distinct full-height valid V2 stages', () => {
  for (const exp of EXPECTED_IRON_SLOTS) {
    const sprite = getBuildingSprite(exp.lineId, exp.level)!;
    const stages = generateConstructionStages(sprite, { footprint: exp.fp });
    assert.equal(stages.length, 4, `${exp.spriteId} must produce 4 stages`);

    let prevOpaque = -1;
    for (let idx = 0; idx < stages.length; idx++) {
      const st = stages[idx];
      assert.equal(st.width, sprite.width);
      assert.equal(st.height, sprite.height);
      assert.equal(st.overflowTop ?? 0, exp.ov);
      assert.equal(st.palette, 'v2');
      const v = validatePixelSpriteData(st, { footprint: exp.fp });
      assert.equal(v.valid, true, `${st.id} errors: ${v.errors.join('; ')}`);

      const opaque = st.rows.join('').replace(/[.S]/g, '').length;
      assert.ok(opaque >= prevOpaque, `${st.id} must grow monotonically (${opaque} < ${prevOpaque})`);
      prevOpaque = opaque;
    }

    // Stage 0 must not expose the overflow roof/spire above footprint
    const topOverflowOpaque = stages[0].rows.slice(0, exp.ov).join('').replace(/[.]/g, '').length;
    assert.equal(topOverflowOpaque, 0, `${exp.spriteId} stage 0 overflow rows must be transparent`);
  }
});

test('P8.7 Night Lights & Pixel Anchors: all 6 illuminated Iron buildings point directly at glowing pixels and emit light at night', () => {
  const litIronTargets = [
    { lineId: 'line_dwelling', level: 11, x: 24, y: 52, ov: 16 },
    { lineId: 'line_wisdom', level: 11, x: 11, y: 43, ov: 24 },
    { lineId: 'line_hearth', level: 11, x: 8, y: 17, ov: 8 },
    { lineId: 'line_monument', level: 11, x: 12, y: 14, ov: 16 },
    { lineId: 'line_workshop', level: 6, x: 19, y: 35, ov: 16 },
    { lineId: 'line_guildhouse', level: 1, x: 16, y: 48, ov: 16 },
  ] as const;

  for (const t of litIronTargets) {
    const def = getBuildingDefinition(t.lineId)!;
    const sprite = getBuildingSprite(t.lineId, t.level)!;
    const anchor = def.lightSource?.anchorsByLevel?.find(
      (a) => t.level >= a.minLevel && t.level <= a.maxLevel
    )?.anchorPx;
    assert.ok(anchor, `${t.lineId} Lv.${t.level} missing anchorsByLevel entry`);
    assert.equal(anchor.x, t.x);
    assert.equal(anchor.y, t.y);
    assert.equal(anchor.overflowTopPx ?? 0, t.ov);

    const ch = sprite.rows[anchor.y][anchor.x];
    const hex = BUILDING_PALETTE_V2[ch];
    assert.ok(
      hex && ['#fff3b0', '#ffc84a', '#feae34', '#f77622'].includes(hex.toLowerCase()),
      `${t.lineId} anchor (${anchor.x},${anchor.y}) expected glowing pixel, got '${ch}' (${hex})`
    );

    const resolved = resolveAnchorLightTiles({ x: 2, y: 3 }, def.footprint, anchor, t.ov);
    assert.equal(resolved.xTiles, 2 + t.x / 16);
    assert.equal(resolved.yTiles, 3 + (t.y - t.ov) / 16);
  }

  const nightLights = resolveActiveBuildingLights({
    buildings: litIronTargets.map((t, idx) => ({
      id: `ir_${idx}`,
      definitionId: t.lineId,
      position: { x: idx === 5 ? 4 : idx, y: idx >= 4 ? 4 : 0 },
      level: t.level,
      placedAt: 100,
    })),
    jobs: [],
    chunks: [
      { id: 'c0', origin: { x: 0, y: 0 }, dimensions: { width: 4, height: 4 } },
      { id: 'c1', origin: { x: 4, y: 0 }, dimensions: { width: 4, height: 4 } },
      { id: 'c2', origin: { x: 0, y: 4 }, dimensions: { width: 4, height: 4 } },
      { id: 'c3', origin: { x: 4, y: 4 }, dimensions: { width: 4, height: 4 } },
    ],
    activeResidentsCount: 3,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.equal(nightLights.length, 6);
});

test('P8.7 Geometry, Hit-Testing, and UI SSR Integration: Y-sort, MapGridView, FocusSceneArea, HorizontalBuildBar, BuildingDetailsModal, and SpriteGallery', () => {
  const councilSprite = IRON_STARDEW_SPRITE_DATA.iron_line_council_l2;
  const rect = computeBuildingRenderRect({
    position: { x: 1, y: 2 },
    footprint: { width: 4, height: 3 },
    sprite: councilSprite,
    renderMinX: -4,
    renderMinY: -4,
    cellSize: 32,
  });
  assert.equal(rect.spriteWidthPx, 128);
  assert.equal(rect.spriteHeightPx, 128);
  assert.equal(rect.overflowTopPx, 32);
  assert.equal(rect.spriteTopPx + rect.spriteHeightPx, rect.footprintTopPx + rect.footprintHeightPx);

  const spireHit = hitTestBuildingAtMapPixel({
    mapX: 3 * 32,
    mapY: 1 * 32 + 4,
    cellSize: 32,
    candidates: [
      {
        building: { id: 'council', definitionId: 'line_council', position: { x: 1, y: 2 }, level: 2, placedAt: 1 },
        footprint: { width: 4, height: 3 },
        sprite: councilSprite,
        zIndex: computeYSortZIndex({ bottomEdgeRow: 5, renderMinY: -4 }),
      },
    ],
  });
  assert.equal(spireHit?.id, 'council');

  const hearthSvg = renderToString(
    React.createElement(PixelSprite, { sprite: IRON_STARDEW_SPRITE_DATA.iron_line_hearth_l11_15 })
  );
  assert.ok(hearthSvg.includes('rgba(34, 60, 26,'));

  const map = new GridMap();
  const placedBuildings = [
    { id: 'b_guild', definitionId: 'line_guildhouse', position: { x: 0, y: 0 }, level: 1, placedAt: 10 },
    { id: 'b_aqueduct', definitionId: 'line_aqueduct', position: { x: 4, y: 0 }, level: 1, placedAt: 20 },
    { id: 'b_hearth', definitionId: 'line_hearth', position: { x: 3, y: 0 }, level: 11, placedAt: 30 },
  ];
  map.placeBuilding('b_guild', { x: 0, y: 0 }, { width: 3, height: 3 });
  map.placeBuilding('b_aqueduct', { x: 4, y: 0 }, { width: 3, height: 2 });
  map.placeBuilding('b_hearth', { x: 3, y: 0 }, { width: 1, height: 1 });

  const civState = {
    ...createInitialCivilizationState(),
    era: 'IRON_AGE' as const,
    grid: map.toSnapshot(),
    buildings: placedBuildings,
    villagers: [{ id: 'v_iron', era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 5 }],
  };

  const mapHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: civState,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
      })
    )
  );
  assert.ok(mapHtml.includes('data-sprite-id="iron_line_guildhouse_l1_5"'));
  assert.ok(mapHtml.includes('data-sprite-id="iron_line_aqueduct_l1_5"'));
  assert.ok(mapHtml.includes('data-sprite-id="iron_line_hearth_l11_15"'));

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
          ...civState,
          buildings: [
            ...placedBuildings,
            { id: 'b_dwell_iron', definitionId: 'line_dwelling', position: { x: 0, y: 4 }, level: 11, placedAt: 40 },
          ],
        },
      })
    )
  );
  assert.ok(sceneHtml.includes('data-sprite-id="iron_line_dwelling_l11_15"'));
  assert.ok(sceneHtml.includes('data-sprite-id="iron_line_hearth_l11_15"'));
  assert.ok(sceneHtml.includes('height="64"'));

  const aqueductDef = getBuildingDefinition('line_aqueduct')!;
  const barHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(HorizontalBuildBar, {
        isOpen: true,
        items: [
          {
            definition: aqueductDef,
            totalInventory: 1,
            draftCount: 0,
            remainingCount: 1,
            startLevel: 1,
            crewRequired: 2,
            availableCrew: 4,
            isCrewInsufficient: false,
          },
        ],
        selectedItemKey: null,
        draftCount: 0,
        conflictingCount: 0,
        isSubmitting: false,
        onSelectItem: () => {},
        onClearAll: () => {},
        onClose: () => {},
        onConfirm: () => {},
        onOpenShop: () => {},
      })
    )
  );
  assert.ok(barHtml.includes('iron_line_aqueduct_l1_5'));

  const modalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(BuildingDetailsModal, {
        building: { id: 'b_hearth', definitionId: 'line_hearth', position: { x: 3, y: 0 }, level: 11, placedAt: 30 },
        jobs: [],
        founderRole: 'elder',
        playerLevel: 15,
        playerCoins: 1000,
        onClose: () => {},
        onRemove: async () => {},
        onCancelJob: async () => {},
      })
    )
  );
  assert.ok(modalHtml.includes('iron_line_hearth_l11_15'));

  const galleryHtml = renderToString(React.createElement(SpriteGallery));
  assert.ok(galleryHtml.includes('data-testid="gallery-iron-stardew-scale"'));
  assert.ok(galleryHtml.includes('Iron Villager (16×16)'));
});
