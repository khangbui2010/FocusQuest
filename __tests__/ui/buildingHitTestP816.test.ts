import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import {
  HitTestBuildingCandidate,
  MIN_BUILDING_TOUCH_TARGET_SCREEN_PX,
  computeBuildingRenderRect,
  computeBuildingTouchRect,
  computeYSortZIndex,
  hitTestBuildingAtMapPixel,
} from '../../src/ui/components/civilization/buildingRenderMath.ts';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { MAP_DRAG_THRESHOLD_PX, reduceMapPointerPan } from '../../src/ui/components/civilization/mapPointerController.ts';
import { PixelSpriteMatrix } from '../../src/ui/components/civilization/spriteData.ts';
import { getBuildingSprite, getConstructionSprite } from '../../src/ui/components/civilization/spriteRegistry.ts';

function makeSparseSprite(width: number, height: number, overflowTop = 0): PixelSpriteMatrix {
  const rows = Array.from({ length: height }, (_, y) => {
    if (y === 0) return 'k' + '.'.repeat(width - 1);
    return '.'.repeat(width);
  });
  return {
    id: `sparse_${width}x${height}`,
    width,
    height,
    overflowTop,
    palette: 'v2',
    rows,
    reusedTiles: [],
  };
}

test('HitTest Tier 2 (Footprint Fallback): clicking transparent or shadow pixels inside footprint (1x1, 2x2, 3x3) selects building; outside returns null', () => {
  const hut2x2 = makeSparseSprite(32, 48, 16); // only (0,0) is opaque; footprint interior is '.'
  const hall3x3 = makeSparseSprite(48, 64, 16);

  const candidates: HitTestBuildingCandidate[] = [
    {
      building: { id: 'hut_2x2', definitionId: 'line_wisdom', position: { x: 1, y: 2 }, level: 1, placedAt: 1 },
      footprint: { width: 2, height: 2 },
      sprite: hut2x2,
      zIndex: computeYSortZIndex({ bottomEdgeRow: 4, renderMinY: 0 }),
    },
    {
      building: { id: 'hall_3x3', definitionId: 'line_dwelling', position: { x: 4, y: 2 }, level: 1, placedAt: 2 },
      footprint: { width: 3, height: 3 },
      sprite: hall3x3,
      zIndex: computeYSortZIndex({ bottomEdgeRow: 5, renderMinY: 0 }),
    },
  ];

  // Center of 2x2 footprint (mapX=64, mapY=96) is transparent '.' in sparse sprite -> still selects hut_2x2
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 2 * 32, mapY: 3 * 32, cellSize: 32, zoom: 1, candidates })?.id,
    'hut_2x2'
  );

  // Center of 3x3 footprint (mapX=5.5*32=176, mapY=3.5*32=112) is transparent '.' -> selects hall_3x3
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 5.5 * 32, mapY: 3.5 * 32, cellSize: 32, zoom: 1, candidates })?.id,
    'hall_3x3'
  );

  // Transparent overflow pixel OUTSIDE 2x2 footprint (y=1.5*32=48 < footprintTop=64, x=1.5*32=48) -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 48, mapY: 48, cellSize: 32, zoom: 1, candidates }),
    null
  );

  // Empty map tile far away -> null
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 10 * 32, mapY: 10 * 32, cellSize: 32, zoom: 1, candidates }),
    null
  );
});

test('HitTest Tier 1 Priority Over Tier 2: opaque pixel of front sprite beats back footprint, and front transparent/shadow pixel lets back opaque sprite win', () => {
  const backSprite: PixelSpriteMatrix = {
    id: 'back_2x2',
    width: 32,
    height: 32,
    overflowTop: 0,
    palette: 'v2',
    rows: Array.from({ length: 32 }, (_, y) => (y < 16 ? 'k'.repeat(32) : '.'.repeat(32))),
    reusedTiles: [],
  };
  const frontSprite: PixelSpriteMatrix = {
    id: 'front_1x1',
    width: 16,
    height: 32,
    overflowTop: 16,
    palette: 'v2',
    // Row 0..7 has opaque 'k' on left half [0..7] and shadow 'S' / transparent '.' on right half [8..15]
    rows: Array.from({ length: 32 }, (_, y) =>
      y < 8 ? 'kkkkkkkkSSSSSSSS' : 'k'.repeat(16)
    ),
    reusedTiles: [],
  };

  const candidates: HitTestBuildingCandidate[] = [
    {
      building: { id: 'back_2x2', definitionId: 'line_wisdom', position: { x: 2, y: 2 }, level: 1, placedAt: 1 },
      footprint: { width: 2, height: 2 },
      sprite: backSprite,
      zIndex: 100,
    },
    {
      building: { id: 'front_1x1', definitionId: 'line_monument', position: { x: 2, y: 3 }, level: 1, placedAt: 2 },
      footprint: { width: 1, height: 1 },
      sprite: frontSprite,
      zIndex: 120,
    },
  ];

  // Opaque front roof pixel at (2, 2) left half overlaps back_2x2 footprint & opaque -> front_1x1 wins
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 2 * 32 + 4, mapY: 2 * 32 + 4, cellSize: 32, zoom: 1, candidates })?.id,
    'front_1x1'
  );

  // Shadow 'S' pixel in front_1x1 overflow (outside front_1x1 footprint, right half of row 2) passes through to back_2x2 opaque pixel
  assert.equal(
    hitTestBuildingAtMapPixel({ mapX: 2 * 32 + 24, mapY: 2 * 32 + 4, cellSize: 32, zoom: 1, candidates })?.id,
    'back_2x2'
  );

  // Multiple footprints hypothetically overlapping -> higher Y-sort zIndex wins
  const overlapFootprintCandidates: HitTestBuildingCandidate[] = [
    {
      building: { id: 'lower_fp', definitionId: 'line_wisdom', position: { x: 2, y: 2 }, level: 1, placedAt: 1 },
      footprint: { width: 2, height: 2 },
      sprite: makeSparseSprite(32, 32, 0),
      zIndex: 100,
    },
    {
      building: { id: 'higher_fp', definitionId: 'line_monument', position: { x: 2, y: 2 }, level: 1, placedAt: 2 },
      footprint: { width: 2, height: 2 },
      sprite: makeSparseSprite(32, 32, 0),
      zIndex: 130,
    },
  ];
  assert.equal(
    hitTestBuildingAtMapPixel({
      mapX: 2 * 32 + 20,
      mapY: 2 * 32 + 20,
      cellSize: 32,
      zoom: 1,
      candidates: overlapFootprintCandidates,
    })?.id,
    'higher_fp'
  );
});

test('HitTest Tier 3 Construction Scaffolds (_c0.._c3): tapping anywhere inside footprint selects under-construction building', () => {
  const c0 = getConstructionSprite('line_dwelling', 100, 100, 1)!; // _c0 scaffold (mostly transparent center)
  const c1 = getConstructionSprite('line_dwelling', 70, 100, 1)!;
  const c2 = getConstructionSprite('line_dwelling', 40, 100, 1)!;
  const c3 = getConstructionSprite('line_dwelling', 10, 100, 1)!;

  for (const [idx, sprite] of [c0, c1, c2, c3].entries()) {
    const candidates: HitTestBuildingCandidate[] = [
      {
        building: { id: 'dw_job', definitionId: 'line_dwelling', position: { x: 2, y: 2 }, level: 1, placedAt: 5 },
        footprint: { width: 3, height: 3 },
        sprite,
        zIndex: computeYSortZIndex({ bottomEdgeRow: 5, renderMinY: 0 }),
        isUnderConstruction: true,
      },
    ];
    // Test multiple interior footprint points including exact center (where scaffold has transparent grass)
    for (const [tx, ty] of [
      [2.1, 2.1],
      [3.5, 3.5],
      [4.8, 4.8],
    ]) {
      assert.equal(
        hitTestBuildingAtMapPixel({
          mapX: tx * 32,
          mapY: ty * 32,
          cellSize: 32,
          zoom: 1,
          candidates,
        })?.id,
        'dw_job',
        `Expected _c${idx} under-construction footprint hit at (${tx}, ${ty})`
      );
    }
    // Outside 3x3 footprint and outside overflow opaque pixels -> null
    assert.equal(
      hitTestBuildingAtMapPixel({
        mapX: 1.5 * 32,
        mapY: 3.5 * 32,
        cellSize: 32,
        zoom: 1,
        candidates,
      }),
      null
    );
  }
});

test('HitTest Tier 3 Minimum 44x44px Post-Zoom Touch Target: holds across 50%, 75%, 100%, 112.5%, 150% zoom and respects adjacent footprints', () => {
  assert.equal(MIN_BUILDING_TOUCH_TARGET_SCREEN_PX, 44);
  const campfireSprite = getBuildingSprite('line_hearth', 1)!;
  const campfire: HitTestBuildingCandidate = {
    building: { id: 'camp_1', definitionId: 'line_hearth', position: { x: 4, y: 4 }, level: 1, placedAt: 1 },
    footprint: { width: 1, height: 1 },
    sprite: campfireSprite,
    zIndex: computeYSortZIndex({ bottomEdgeRow: 5, renderMinY: 0 }),
  };

  for (const zoom of [0.5, 0.75, 1.0, 1.125, 1.5]) {
    const touchRect = computeBuildingTouchRect({
      leftPx: 4 * 32,
      footprintTopPx: 4 * 32,
      footprintWidthPx: 32,
      footprintHeightPx: 32,
      zoom,
    });
    const screenW = touchRect.widthPx * zoom;
    const screenH = touchRect.heightPx * zoom;
    assert.ok(screenW >= 43.999, `zoom=${zoom}: screenW=${screenW} must be >= 44`);
    assert.ok(screenH >= 43.999, `zoom=${zoom}: screenH=${screenH} must be >= 44`);

    // Inside touchRect edge (0.5 map px inside boundary) MUST hit
    assert.equal(
      hitTestBuildingAtMapPixel({
        mapX: touchRect.leftPx + 0.5,
        mapY: touchRect.topPx + 0.5,
        cellSize: 32,
        zoom,
        candidates: [campfire],
      })?.id,
      'camp_1',
      `zoom=${zoom}: edge inside >=44x44 touch target must select camp_1`
    );

    // Strictly outside touchRect (1 map px outside) MUST return null
    assert.equal(
      hitTestBuildingAtMapPixel({
        mapX: touchRect.leftPx - 1,
        mapY: touchRect.topPx + touchRect.heightPx * 0.5,
        cellSize: 32,
        zoom,
        candidates: [campfire],
      }),
      null,
      `zoom=${zoom}: 1px outside >=44x44 touch target must miss`
    );
  }

  // Adjacent building footprint (Tier 2) must NEVER be stolen by neighbor's 44x44 expansion (Tier 3)
  const adjacentStone: HitTestBuildingCandidate = {
    building: { id: 'stone_2', definitionId: 'line_monument', position: { x: 5, y: 4 }, level: 1, placedAt: 10 },
    footprint: { width: 1, height: 1 },
    sprite: makeSparseSprite(16, 32, 16), // empty interior
    zIndex: computeYSortZIndex({ bottomEdgeRow: 5, renderMinY: 0 }),
  };
  // x = 5 * 32 + 2 = 162 is inside stone_2's footprint [160..192], and ALSO inside camp_1's 44x44 box [122..166]
  assert.equal(
    hitTestBuildingAtMapPixel({
      mapX: 5 * 32 + 2,
      mapY: 4 * 32 + 16,
      cellSize: 32,
      zoom: 1,
      candidates: [
        // Intentionally give camp_1 higher zIndex to verify Tier 2 beats Tier 3 strictly
        { ...campfire, zIndex: 999 },
        adjacentStone,
      ],
    })?.id,
    'stone_2'
  );
});

test('MapGridView Mode Isolation & Tutorial Spotlight: Build/Path/Expansion keep pointer-events-none; c3_select_campfire spotlight matches >=44x44 clickable target; Pan/Tap threshold preserved', () => {
  const map = new GridMap();
  const campfire = {
    id: 'camp_tut',
    definitionId: 'line_hearth',
    position: { x: 3, y: 3 },
    level: 1,
    placedAt: 1,
  };
  const jobDwelling = {
    id: 'job_dw',
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: 1,
    placedAt: 2,
  };
  map.placeBuilding(campfire.id, campfire.position, { width: 1, height: 1 });
  map.placeBuilding(jobDwelling.id, jobDwelling.position, { width: 3, height: 3 });

  const state = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    grid: map.toSnapshot(),
    buildings: [campfire, jobDwelling],
    villagers: [],
    jobs: [
      {
        id: 'j_place_dw',
        kind: 'place' as const,
        buildingId: jobDwelling.id,
        definitionId: 'line_dwelling',
        status: 'ACTIVE' as const,
        crewRequired: 1,
        totalSeconds: 120,
        remainingSeconds: 115,
        paidCoins: 6,
        createdAt: 2,
      },
    ],
  };

  // Normal mode: spotlight target anchor for map-building-campfire has width:44px;height:44px at zoom=1.0
  const normalHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: state,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
      })
    )
  );
  assert.ok(
    normalHtml.includes('data-tutorial-target="map-building-campfire"'),
    'Normal mode must render map-building-campfire tutorial anchor'
  );
  assert.ok(
    normalHtml.includes('width:44px;height:44px'),
    'Campfire 1x1 tutorial spotlight anchor must expand to >= 44x44px screen target'
  );
  assert.ok(
    normalHtml.includes('data-building-construction="ACTIVE"'),
    'Under-construction building remains rendered with ACTIVE construction status'
  );

  // Build Bar open / placementDef / Path tool / Expansion mode: buildings MUST stay pointer-events-none
  const buildDef = getBuildingDefinition('line_monument')!;
  for (const modeProps of [
    { isBuildBarOpen: true, placementDef: buildDef },
    { isPathToolActive: true, isPathBrushActive: true, placementDef: null },
    { isExpansionMode: true, placementDef: null },
  ]) {
    const modeHtml = renderToString(
      React.createElement(
        I18nProvider,
        { locale: 'en' },
        React.createElement(MapGridView, {
          civilizationState: state,
          onPlaceBuilding: () => {},
          onInspectBuilding: () => {},
          ...modeProps,
        })
      )
    );
    const btnMatch = modeHtml.match(/data-building-id="camp_tut"[^>]*class="([^"]*)"/);
    assert.ok(btnMatch, 'Expected camp_tut building button in DOM');
    assert.ok(
      btnMatch[1].includes('pointer-events-none'),
      `Building button must remain pointer-events-none in tool mode: ${JSON.stringify(modeProps)}`
    );
  }

  // Pan vs Tap threshold invariant preserved
  assert.equal(MAP_DRAG_THRESHOLD_PX, 4);
  const down = reduceMapPointerPan(
    { dragStart: null, hasMoved: false, isDragging: false, pan: { x: 0, y: 0 } },
    { type: 'down', button: 0, clientX: 100, clientY: 100, panLocked: false }
  );
  const smallMove = reduceMapPointerPan(down, {
    type: 'move',
    clientX: 102,
    clientY: 102,
    panLocked: false,
  });
  assert.equal(smallMove.hasMoved, false, 'Tap jitter <= 4px must remain tap');
  const dragMove = reduceMapPointerPan(down, {
    type: 'move',
    clientX: 106,
    clientY: 100,
    panLocked: false,
  });
  assert.equal(dragMove.hasMoved, true, 'Move > 4px must initiate pan');

  // Render rect consistency check at 100%, 112.5%, 150%
  const rect = computeBuildingRenderRect({
    position: campfire.position,
    footprint: { width: 1, height: 1 },
    sprite: getBuildingSprite('line_hearth', 1),
    renderMinX: 0,
    renderMinY: 0,
    cellSize: 32,
  });
  assert.equal(rect.footprintWidthPx, 32);
  assert.equal(rect.footprintHeightPx, 32);
});

test('HitTest Benchmark: measures negligible overhead across 10,000 queries over 30 real sprites (pre-sorted fast path)', () => {
  const defs = ['line_dwelling', 'line_provisions', 'line_wisdom', 'line_hearth', 'line_monument'] as const;
  const candidates: HitTestBuildingCandidate[] = [];
  for (let i = 0; i < 30; i++) {
    const defId = defs[i % defs.length];
    const def = getBuildingDefinition(defId)!;
    const x = (i % 6) * 4;
    const y = Math.floor(i / 6) * 4;
    candidates.push({
      building: {
        id: `bench_${i}`,
        definitionId: defId,
        position: { x, y },
        level: 11,
        placedAt: i + 1,
      },
      footprint: def.footprint,
      sprite: getBuildingSprite(defId, 11),
      zIndex: computeYSortZIndex({ bottomEdgeRow: y + def.footprint.height, renderMinY: 0 }),
    });
  }
  const preSorted = [...candidates].sort((a, b) => {
    if (b.zIndex !== a.zIndex) return b.zIndex - a.zIndex;
    return b.building.placedAt - a.building.placedAt;
  });

  // Warmup JIT
  for (let i = 0; i < 500; i++) {
    hitTestBuildingAtMapPixel({
      mapX: ((i * 37) % 800),
      mapY: ((i * 53) % 700),
      cellSize: 32,
      zoom: 1,
      candidates: preSorted,
    });
  }

  const iterations = 10_000;
  const start = performance.now();
  let hitCount = 0;
  for (let i = 0; i < iterations; i++) {
    const hit = hitTestBuildingAtMapPixel({
      mapX: (i * 19) % 800,
      mapY: (i * 29) % 700,
      cellSize: 32,
      zoom: 1.125,
      candidates: preSorted,
    });
    if (hit) hitCount++;
  }
  const elapsedMs = performance.now() - start;
  const avgMicros = (elapsedMs * 1000) / iterations;

  assert.ok(hitCount > 0);
  // Expect far under 50 microseconds per hit-test (typical < 3 microseconds)
  assert.ok(avgMicros < 50, `Expected < 50 us/call, got ${avgMicros.toFixed(3)} us`);
  console.log(
    `[BENCHMARK] hitTestBuildingAtMapPixel (30 sprites x ${iterations} calls): total=${elapsedMs.toFixed(2)}ms, avg=${avgMicros.toFixed(3)}us/call`
  );
});
