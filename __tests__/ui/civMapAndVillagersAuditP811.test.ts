import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  GridMap,
  createInitialCivilizationState,
} from '../../src/core/civilization/index.ts';
import {
  PATH_CONN_E,
  PATH_CONN_N,
  PATH_CONN_S,
  PATH_CONN_W,
  applyRailStroke,
  clearNeighborRailBits,
  reconcileRailAdjacencyOnCommit,
  toggleRailEdge,
  toPathCoordKey,
} from '../../src/core/civilization/pathRules.ts';
import {
  buildWanderWorld,
  createInitialWanderStates,
  stepWander,
} from '../../src/core/civilization/villagerWander.ts';
import {
  VILLAGE_DWELLING_DEFINITION_ID,
} from '../../src/core/civilization/villager.ts';
import { MAX_SKY_DARKNESS, resolveSkyState } from '../../src/core/visuals/dayNightCycle.ts';
import { resolveActiveBuildingLights } from '../../src/core/visuals/buildingLights.ts';
import { resolveVillagerEntryPlan } from '../../src/ui/components/civilization/villagerEntryAnimation.ts';
import {
  resolveVillagerExitDwelling,
  resolveVillagerExitStartCell,
} from '../../src/ui/components/civilization/villagerExitAnimation.ts';

test('AUD-018: resolveVillagerEntryPlan routes RENAISSANCE recruits to RENAISSANCE dwelling (not STONE_AGE cave) & respects camera guard', () => {
  const map = new GridMap();
  assert.equal(map.isCellUnlocked(4, 0), true);
  const stoneCave = {
    id: 'legacy-cave',
    definitionId: 'stone_age_study_cave',
    position: { x: 0, y: 0 },
    level: 1,
    placedAt: 100,
  };
  const renaissanceDwelling = {
    id: 'ren-dwelling',
    definitionId: VILLAGE_DWELLING_DEFINITION_ID,
    position: { x: 4, y: 0 },
    level: 31,
    placedAt: 200,
  };
  assert.equal(map.placeBuilding(stoneCave.id, stoneCave.position, { width: 3, height: 3 }).success, true);
  assert.equal(
    map.placeBuilding(renaissanceDwelling.id, renaissanceDwelling.position, { width: 3, height: 3 }).success,
    true
  );

  const plan = resolveVillagerEntryPlan({
    roleEra: 'RENAISSANCE',
    buildings: [stoneCave, renaissanceDwelling],
    jobs: [],
    gridMap: map,
    camera: null,
  });

  assert.ok(plan);
  assert.deepStrictEqual(plan.doorwayCell, { x: 5, y: 2 });
  assert.deepStrictEqual(plan.entranceCell, { x: 5, y: 3 });

  // Pan far left so Stone Age cave (0,0) is onscreen while Renaissance dwelling (4,0) is offscreen right
  const offscreenPlan = resolveVillagerEntryPlan({
    roleEra: 'RENAISSANCE',
    buildings: [stoneCave, renaissanceDwelling],
    jobs: [],
    gridMap: map,
    camera: {
      pan: { x: -450, y: 0 },
      zoom: 1,
      viewport: { width: 400, height: 420 },
      renderBox: { minX: -8, minY: -8, width: 24, height: 24 },
      cellSize: 32,
    },
  });
  assert.equal(offscreenPlan, null);
});

test('AUD-018: resolveVillagerExitDwelling supports RENAISSANCE dwellings and prefers retiree role Era', () => {
  const bronzeHall = {
    id: 'bronze-1',
    definitionId: 'bronze_longhouse',
    position: { x: 0, y: 0 },
    level: 1,
    placedAt: 100,
  };
  const medievalDwelling = {
    id: 'medieval-1',
    definitionId: VILLAGE_DWELLING_DEFINITION_ID,
    position: { x: 8, y: 0 },
    level: 23,
    placedAt: 150,
  };
  const renaissanceDwelling = {
    id: 'ren-dwelling',
    definitionId: VILLAGE_DWELLING_DEFINITION_ID,
    position: { x: 4, y: 4 },
    level: 31,
    placedAt: 200,
  };

  // Without a lower-era override, RENAISSANCE retiree picks the RENAISSANCE dwelling (level >= 31) over MEDIEVAL (level >= 23)
  const exitDwelling = resolveVillagerExitDwelling(
    [bronzeHall, medievalDwelling, renaissanceDwelling],
    [],
    'banker'
  );
  assert.equal(exitDwelling?.id, 'ren-dwelling');

  // Even without role preference, highest fallback includes RENAISSANCE above BRONZE_AGE/MEDIEVAL
  const fallbackDwelling = resolveVillagerExitDwelling([bronzeHall, medievalDwelling, renaissanceDwelling], []);
  assert.equal(fallbackDwelling?.id, 'ren-dwelling');

  // When a Bronze retiree leaves while both a 4x2 bronze hall & 3x3 unified dwelling exist, prefers Bronze dwelling + 4x2 doorway offset
  const bronzeRetireeStart = resolveVillagerExitStartCell(
    [bronzeHall, medievalDwelling, renaissanceDwelling],
    [],
    'smith'
  );
  assert.deepStrictEqual(bronzeRetireeStart, { x: 1, y: 2 });
});

test('Chặng 5 invariants: GridMap negative expansion, rail topology invariants, deterministic collision-free villager wander, and lighting suppression', () => {
  // 1. GridMap West (-4,0) and North (0,-4) chunk expansion + atomic rollback
  const map = new GridMap();
  assert.equal(map.expandChunk({ x: -4, y: 0 }).success, true);
  assert.equal(map.expandChunk({ x: 0, y: -4 }).success, true);
  assert.equal(map.isCellUnlocked(-4, 3), true);
  assert.equal(map.isCellUnlocked(3, -4), true);
  assert.equal(map.placeBuilding('bad', { x: 7, y: 0 }, { width: 2, height: 2 }).success, false);
  assert.equal(map.hasBuilding('bad'), false);

  // 2. Rail path stroke isolation, cut/link blocked override, erase cleanup, and commit symmetry
  const existing = new Map();
  const row1 = applyRailStroke({
    existingTiles: existing,
    rawTrace: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ],
    maxNewTiles: 10,
    isNewCellAllowed: () => true,
  });
  for (const t of row1.createdTiles) {
    existing.set(toPathCoordKey(t), { x: t.x, y: t.y, conn: t.conn, blocked: 0 });
  }
  const row2 = applyRailStroke({
    existingTiles: existing,
    rawTrace: [
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    maxNewTiles: 10,
    isNewCellAllowed: () => true,
  });
  assert.equal(row2.existingUpdates.length, 0);
  for (const t of row2.createdTiles) {
    assert.equal((t.conn & (PATH_CONN_N | PATH_CONN_S)) === 0, true);
  }

  const cut = toggleRailEdge([...row1.createdTiles], { x: 1, y: 0 }, { x: 2, y: 0 }, false);
  assert.equal((cut.tiles[1].conn & PATH_CONN_E) === 0, true);
  assert.equal(((cut.tiles[1].blocked ?? 0) & PATH_CONN_E) !== 0, true);
  assert.equal(((cut.tiles[2].blocked ?? 0) & PATH_CONN_W) !== 0, true);

  const afterErase = clearNeighborRailBits(cut.tiles, [{ x: 1, y: 0 }]);
  assert.equal(afterErase.remaining.length, 2);
  assert.equal(afterErase.remaining[1].blocked ?? 0, 0);

  const committed = reconcileRailAdjacencyOnCommit(
    row1.createdTiles,
    [{ x: 1, y: 1, conn: PATH_CONN_N }],
    (c) => map.isCellUnlocked(c.x, c.y)
  );
  assert.equal((committed.find((t) => t.x === 1 && t.y === 0)!.conn & PATH_CONN_S) !== 0, true);

  // 3. Villager wander: zero collisions and zero head-on swaps across 200 ticks
  const civ = createInitialCivilizationState();
  const villagers = [
    { id: 'v1', role: 'elder' as const, era: 'STONE_AGE' as const, recruitedAt: 1 },
    { id: 'v2', role: 'crafter' as const, era: 'STONE_AGE' as const, recruitedAt: 2 },
    { id: 'v3', role: 'humanist' as const, era: 'RENAISSANCE' as const, recruitedAt: 3 },
  ];
  const world = buildWanderWorld(GridMap.fromSnapshot(civ.grid), civ.buildings, []);
  let states = createInitialWanderStates(villagers, world);
  for (let tick = 1; tick <= 200; tick += 1) {
    const prevCells = new Map(states.map((s) => [s.villagerId, `${s.cell.x},${s.cell.y}`]));
    const nextStates = stepWander(states, world, tick);
    const occupied = new Set<string>();
    for (const ns of nextStates) {
      const k = `${ns.cell.x},${ns.cell.y}`;
      assert.equal(world.walkableSet.has(k), true);
      assert.equal(occupied.has(k), false, `Collision at ${k} on tick ${tick}`);
      occupied.add(k);
      for (const other of nextStates) {
        if (other.villagerId === ns.villagerId) continue;
        assert.equal(
          prevCells.get(other.villagerId) === k && prevCells.get(ns.villagerId) === `${other.cell.x},${other.cell.y}`,
          false,
          `Head-on swap between ${ns.villagerId} and ${other.villagerId} on tick ${tick}`
        );
      }
    }
    states = nextStates;
  }

  // 4. Day/Night & lighting suppression during initial construction
  const nightSky = resolveSkyState(23 * 60 * 60_000);
  assert.ok(nightSky.darkness <= MAX_SKY_DARKNESS);
  const lightsConstructing = resolveActiveBuildingLights({
    buildings: [{ id: 'hearth-1', definitionId: 'line_hearth', position: { x: 0, y: 0 }, level: 1, placedAt: 1 }],
    jobs: [
      {
        id: 'job-1',
        kind: 'place',
        buildingId: 'hearth-1',
        definitionId: 'line_hearth',
        totalSeconds: 600,
        remainingSeconds: 300,
        status: 'ACTIVE',
        crewRequired: 1,
        paidCoins: 0,
        createdAt: 1,
      },
    ],
    chunks: civ.grid.chunks,
    activeResidentsCount: 2,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.equal(lightsConstructing.length, 0);
});
