import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_CONSTRUCTION_GENERATOR_CONFIG,
  generateConstructionStages,
} from '../../src/ui/components/civilization/constructionGenerator.ts';
import {
  BATCH1_SPRITE_DATA,
  BRONZE_AGE_SPRITE_DATA,
  IRON_AGE_SPRITE_DATA,
  PLACEHOLDER_BUILDING_SKINS,
  getAllBuildingSpritesForLine,
  getConstructionSprite,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import {
  PixelSpriteMatrix,
  STONE_AGE_SPRITE_DATA,
  validatePixelSpriteData,
} from '../../src/ui/components/civilization/spriteData.ts';
import { UNIFIED_BUILDING_LINES } from '../../src/core/civilization/buildingCatalog.ts';

function serializeRows(sprite: PixelSpriteMatrix): string {
  return sprite.rows.join('\n');
}

function countPreservedBasePixels(stage: PixelSpriteMatrix, base: PixelSpriteMatrix): number {
  let count = 0;
  for (let y = 0; y < base.height; y++) {
    const baseRow = base.rows[y];
    const stageRow = stage.rows[y];
    for (let x = 0; x < base.width; x++) {
      if (baseRow[x] !== '.' && stageRow[x] === baseRow[x]) {
        count++;
      }
    }
  }
  return count;
}

function countNonTransparent(sprite: PixelSpriteMatrix): number {
  let count = 0;
  for (const row of sprite.rows) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '.') count++;
    }
  }
  return count;
}

test('ART-3 Construction Generator: deterministic, palette-safe, distinct stages with monotonic real-sprite progression across all sizes & sparse shapes', () => {
  assert.ok(DEFAULT_CONSTRUCTION_GENERATOR_CONFIG);

  const sparseTreeLikeMatrix: PixelSpriteMatrix = {
    id: 'test_sparse_pillar_2x2',
    width: 32,
    height: 32,
    reusedTiles: [],
    rows: Array.from({ length: 32 }, (_, y) => {
      if (y < 4 || y > 29) return '.'.repeat(32);
      if (y < 14) return `${'.'.repeat(10)}GGGGGGGGGGGG${'.'.repeat(10)}`;
      return `${'.'.repeat(14)}bbbb${'.'.repeat(14)}`;
    }),
  };

  const samples: readonly PixelSpriteMatrix[] = [
    BATCH1_SPRITE_DATA.bronze_line_hearth_l6_10, // 16x16 (1x1 compact hearth)
    BATCH1_SPRITE_DATA.iron_line_monument_l11_15, // 16x16 (1x1 compact sparse pillar)
    BATCH1_SPRITE_DATA.stone_line_provisions_l1_5, // 32x32 (2x2 stilts)
    BATCH1_SPRITE_DATA.iron_line_survey_l6_10, // 32x48 (2x3)
    IRON_AGE_SPRITE_DATA.iron_foundry, // 48x32 (3x2)
    BATCH1_SPRITE_DATA.bronze_line_dwelling_l6_10, // 48x48 (3x3)
    IRON_AGE_SPRITE_DATA.iron_senate, // 64x48 (4x3)
    sparseTreeLikeMatrix, // 32x32 sparse canopy/trunk
  ];

  for (const base of samples) {
    const run1 = generateConstructionStages(base);
    const run2 = generateConstructionStages(base);

    assert.equal(run1.length, 4, `${base.id} must produce 4 stages`);
    assert.deepEqual(run1, run2, `${base.id} generator must be 100% deterministic`);

    const uniqueSignatures = new Set<string>([serializeRows(base)]);
    let prevPreserved = -1;

    run1.forEach((stage, idx) => {
      assert.equal(stage.id, `${base.id}_construction_${idx}`);
      assert.equal(stage.width, base.width);
      assert.equal(stage.height, base.height);
      assert.equal(stage.rows.length, base.height);
      for (const row of stage.rows) {
        assert.equal(row.length, base.width);
      }
      assert.deepEqual(stage.reusedTiles, []);

      const val = validatePixelSpriteData(stage);
      assert.equal(val.valid, true, `${stage.id} invalid palette/dim: ${val.errors.join('; ')}`);
      assert.ok(countNonTransparent(stage) > 0, `${stage.id} must not be blank`);

      const sig = serializeRows(stage);
      assert.equal(uniqueSignatures.has(sig), false, `${stage.id} must differ from earlier stages and final sprite`);
      uniqueSignatures.add(sig);

      const preserved = countPreservedBasePixels(stage, base);
      assert.ok(
        preserved > prevPreserved,
        `${base.id} stage ${idx} preserved base pixels (${preserved}) must strictly exceed previous (${prevPreserved})`
      );
      prevPreserved = preserved;
    });
  }
});

test('ART-3 Registry Integration: all 12 Batch 1 slots (including Bronze/Iron line_hearth) & all 26 placeholders resolve 4 generated stages matching final sprite footprint', () => {
  // Batch 1 slots (12 slots across Era 1-3)
  const batch1Targets: Array<{ lineId: string; level: number; expectedBaseId: string }> = [
    { lineId: 'line_provisions', level: 1, expectedBaseId: 'stone_line_provisions_l1_5' },
    { lineId: 'line_provisions', level: 6, expectedBaseId: 'bronze_line_provisions_l6_10' },
    { lineId: 'line_dwelling', level: 6, expectedBaseId: 'bronze_line_dwelling_l6_10' },
    { lineId: 'line_wisdom', level: 6, expectedBaseId: 'bronze_line_wisdom_l6_10' },
    { lineId: 'line_hearth', level: 6, expectedBaseId: 'bronze_line_hearth_l6_10' },
    { lineId: 'line_monument', level: 6, expectedBaseId: 'bronze_line_monument_l6_10' },
    { lineId: 'line_provisions', level: 11, expectedBaseId: 'iron_line_provisions_l11_15' },
    { lineId: 'line_dwelling', level: 11, expectedBaseId: 'iron_line_dwelling_l11_15' },
    { lineId: 'line_wisdom', level: 11, expectedBaseId: 'iron_line_wisdom_l11_15' },
    { lineId: 'line_hearth', level: 11, expectedBaseId: 'iron_line_hearth_l11_15' },
    { lineId: 'line_monument', level: 11, expectedBaseId: 'iron_line_monument_l11_15' },
    { lineId: 'line_survey', level: 6, expectedBaseId: 'iron_line_survey_l6_10' },
  ];

  const progressRemainings = [100, 70, 40, 10]; // c0, c1, c2, c3 out of total 100
  for (const target of batch1Targets) {
    const stages = progressRemainings.map((rem) =>
      getConstructionSprite(target.lineId, rem, 100, target.level)
    );
    stages.forEach((st, idx) => {
      assert.ok(st, `Expected stage ${idx} for ${target.lineId} Lv.${target.level}`);
      assert.equal(st.id, `${target.expectedBaseId}_construction_${idx}`);
      const val = validatePixelSpriteData(st);
      assert.equal(val.valid, true, `${st.id} palette error: ${val.errors.join('; ')}`);
    });
  }

  // All 65/65 Era 1-6 building skin bands have final sprites; 18 Industrial placeholders remain
  assert.equal(PLACEHOLDER_BUILDING_SKINS.length, 18);
  assert.equal(PLACEHOLDER_BUILDING_SKINS.filter((p) => p.bandId !== 'INDUSTRIAL').length, 0);
  for (const ph of PLACEHOLDER_BUILDING_SKINS) {
    const line = UNIFIED_BUILDING_LINES.find((l) => l.id === ph.lineId);
    assert.ok(line);
    const band = getAllBuildingSpritesForLine(ph.lineId).find((b) => b.slotKey === ph.slotKey);
    assert.ok(band?.sprite);
    const bandMeta = line.skinBands?.find((sb) => sb.era.startsWith(ph.bandId));
    assert.ok(bandMeta);
    for (let idx = 0; idx < 4; idx++) {
      const rem = progressRemainings[idx];
      const st = getConstructionSprite(ph.lineId, rem, 100, bandMeta.minLevel);
      assert.ok(st, `Missing construction stage ${idx} for placeholder ${ph.slotKey}`);
      assert.equal(st.id, `${band.spriteId}_construction_${idx}`);
      assert.equal(st.width, ph.footprint.width * 16);
      assert.equal(st.height - (st.overflowTop ?? 0), ph.footprint.height * 16);
    }
  }

  // Stone Age Campfire (Lv.1..5) stays instant (returns null), and unchanged hand-drawn slots preserve legacy IDs
  assert.equal(getConstructionSprite('line_hearth', 0, 0, 1), null);
  assert.equal(getConstructionSprite('line_hearth', 100, 100, 1), null);
  assert.equal(
    getConstructionSprite('line_dwelling', 50, 100, 1)?.id,
    'stone_line_dwelling_l1_5_construction_2'
  );
  assert.equal(
    getConstructionSprite('line_survey', 50, 100, 1)?.id,
    'bronze_line_survey_l1_5_construction_2'
  );
  assert.equal(
    getConstructionSprite('line_aqueduct', 50, 100, 1)?.id,
    'iron_aqueduct_construction_2'
  );
  assert.equal(getConstructionSprite('nonexistent_building', 50, 100, 1), null);
  assert.ok(STONE_AGE_SPRITE_DATA.stone_age_study_cave);
  assert.ok(BRONZE_AGE_SPRITE_DATA.bronze_scribe_hall);
});

test('ART-3 Band Coverage & UI Callers: 65 SkinBands audit (64 generated / 0 hand_drawn / 1 instant) and MapGridView + Day/Night + Modal + FocusScene + Gallery SSR', async () => {
  const React = await import('react');
  const { renderToString } = await import('react-dom/server');
  const { I18nProvider } = await import('../../src/i18n/I18nContext.tsx');
  const { createInitialCivilizationState } = await import(
    '../../src/core/civilization/civilizationState.ts'
  );
  const { resolveSkyState } = await import('../../src/core/visuals/dayNightCycle.ts');
  const { listBandConstructionDescriptors } = await import(
    '../../src/ui/components/civilization/spriteRegistry.ts'
  );
  const { MapGridView } = await import('../../src/ui/components/civilization/MapGridView.tsx');
  const { BuildingDetailsModal } = await import(
    '../../src/ui/components/civilization/BuildingDetailsModal.tsx'
  );
  const { FocusJobAssignmentCard } = await import(
    '../../src/ui/components/FocusJobAssignmentCard.tsx'
  );
  const { FocusSceneArea } = await import('../../src/ui/components/FocusSceneArea.tsx');
  const { SpriteGallery } = await import('../../src/ui/components/civilization/SpriteGallery.tsx');

  const descriptors = listBandConstructionDescriptors();
  assert.equal(descriptors.length, 83);
  assert.equal(descriptors.filter((d) => d.mode === 'generated').length, 82);
  assert.equal(descriptors.filter((d) => d.mode === 'hand_drawn').length, 0);
  assert.equal(descriptors.filter((d) => d.mode === 'instant').length, 1);
  for (const d of descriptors) {
    if (d.mode === 'instant') {
      assert.equal(d.slotKey, 'line_hearth:STONE');
      assert.equal(d.stages, null);
    } else {
      assert.ok(d.stages && d.stages.length === 4, `Expected 4 stages for ${d.slotKey}`);
    }
  }

  const baseCiv = createInitialCivilizationState();
  const batchPlaceProv = {
    id: 'b_prov_place',
    definitionId: 'line_provisions',
    position: { x: 0, y: 0 },
    level: 1,
    placedAt: 100,
  };
  const batchPlaceHearthBronze = {
    id: 'b_hearth_bronze',
    definitionId: 'line_hearth',
    position: { x: 2, y: 0 },
    level: 6,
    placedAt: 100,
  };
  const batchUpgradeDwelling = {
    id: 'b_dwell_up',
    definitionId: 'line_dwelling',
    position: { x: 3, y: 0 },
    level: 11,
    placedAt: 100,
  };
  const jobs = [
    {
      id: 'j_prov_place',
      kind: 'place' as const,
      status: 'ACTIVE' as const,
      definitionId: 'line_provisions',
      buildingId: 'b_prov_place',
      crewRequired: 1,
      totalSeconds: 3600,
      remainingSeconds: 1800,
      paidCoins: 15,
      createdAt: 100,
    },
    {
      id: 'j_hearth_place',
      kind: 'place' as const,
      status: 'PENDING' as const,
      definitionId: 'line_hearth',
      buildingId: 'b_hearth_bronze',
      crewRequired: 1,
      totalSeconds: 1800,
      remainingSeconds: 1800,
      paidCoins: 12,
      createdAt: 101,
    },
    {
      id: 'j_dwell_up',
      kind: 'upgrade' as const,
      status: 'ACTIVE' as const,
      buildingId: 'b_dwell_up',
      targetLevel: 12,
      crewRequired: 1,
      totalSeconds: 3600,
      remainingSeconds: 1200,
      paidCoins: 50,
      createdAt: 102,
    },
  ];
  const civState = {
    ...baseCiv,
    buildings: [batchPlaceProv, batchPlaceHearthBronze, batchUpgradeDwelling],
    jobs,
  };

  for (const skyMs of [480_000, 1_380_000] as const) {
    const skyState = resolveSkyState(skyMs);
    const mapHtml = renderToString(
      React.createElement(
        I18nProvider,
        { locale: 'en' },
        React.createElement(MapGridView, {
          civilizationState: civState,
          projectedJobs: jobs,
          placementDef: null,
          onPlaceBuilding: () => {},
          onInspectBuilding: () => {},
          skyState,
        })
      )
    );
    assert.ok(mapHtml.includes('data-testid="building-tarp-b_prov_place"'));
    assert.ok(mapHtml.includes('data-testid="building-tarp-b_hearth_bronze"'));
    assert.ok(mapHtml.includes('data-testid="building-upgrade-scaffold-b_dwell_up"'));
    assert.ok(mapHtml.includes('data-sprite-id="stone_line_provisions_l1_5_construction_2"'));
    assert.ok(mapHtml.includes('data-sprite-id="bronze_line_hearth_l6_10_construction_0"'));
    assert.ok(mapHtml.includes('data-sprite-id="iron_line_dwelling_l11_15"'));
  }

  const modalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(BuildingDetailsModal, {
        building: batchPlaceHearthBronze,
        jobs,
        founderRole: 'elder',
        playerLevel: 10,
        playerCoins: 500,
        onClose: () => {},
        onRemove: async () => {},
        onCancelJob: async () => {},
      })
    )
  );
  assert.ok(modalHtml.includes('data-testid="building-under-construction-section"'));
  assert.ok(modalHtml.includes('Domed Mudbrick Kiln'));

  const assignHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusJobAssignmentCard, {
        civilizationState: civState,
        selectedJobIds: ['j_prov_place'],
        autoMode: false,
        autoContinue: false,
        onToggleAutoMode: () => {},
        onToggleJob: () => {},
        onToggleAutoContinue: () => {},
        disabled: false,
      })
    )
  );
  assert.ok(assignHtml.includes('data-sprite-id="stone_line_provisions_l1_5_construction_2"'));
  assert.ok(assignHtml.includes('data-sprite-id="bronze_line_hearth_l6_10_construction_0"'));

  const focusSceneHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusSceneArea, {
        era: 'BRONZE_AGE',
        sceneState: 'working',
        statusLabel: 'Focusing',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Chime',
        chimeTitle: 'Chime',
        civilizationState: civState,
        liveFocusSeconds: 60,
        alreadyProjected: true,
        skyState: resolveSkyState(1_380_000),
      })
    )
  );
  assert.ok(focusSceneHtml.includes('data-sprite-id="stone_line_provisions_l1_5_construction_2"'));
  assert.ok(focusSceneHtml.includes('data-sprite-id="iron_line_dwelling_l11_15"'));

  const galleryHtml = renderToString(
    React.createElement(I18nProvider, { locale: 'en' }, React.createElement(SpriteGallery, {}))
  );
  assert.ok(galleryHtml.includes('data-testid="gallery-construction-section"'));
});

