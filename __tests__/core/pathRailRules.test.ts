import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PATH_BITMASK_VARIANTS,
  PATH_CONN_E,
  PATH_CONN_N,
  PATH_CONN_S,
  PATH_CONN_W,
  RailTileNode,
  applyRailStroke,
  clearNeighborRailBits,
  computeEffectiveRailPathsForPreview,
  computeLegacyAdjacentConnMask,
  interpolateManhattanPath,
  popcountPathMask,
  reconcileRailAdjacencyOnCommit,
  sanitizeRailTopology,
  stepCoordInDir,
  toPathCoordKey,
  toggleRailEdge,
} from '../../src/core/civilization/pathRules.ts';
import {
  PATH_ERA_SPRITESHEET_HOOKS,
  PATH_VISUAL_ERAS,
  getAllPathSpritesForEra,
  getPathSpriteSpec,
} from '../../src/ui/components/civilization/pathSprites.ts';
import { ALLOWED_TINY_TOWN_HEX_SET } from '../../src/ui/components/civilization/spriteData.ts';

function toNodeMap(tiles: readonly RailTileNode[]): Map<string, RailTileNode> {
  const map = new Map<string, RailTileNode>();
  for (const t of tiles) {
    map.set(toPathCoordKey(t), t);
  }
  return map;
}

function assertRailInvariants(tiles: readonly RailTileNode[]): void {
  const byKey = toNodeMap(tiles);
  for (const t of tiles) {
    assert.ok(Number.isInteger(t.conn) && t.conn >= 0 && t.conn <= 15);
    const blocked = t.blocked ?? 0;
    assert.ok(Number.isInteger(blocked) && blocked >= 0 && blocked <= 15);
    assert.equal(t.conn & blocked, 0, `Tile (${t.x},${t.y}) must obey (conn & blocked) === 0`);
    for (const [bit, opp] of [
      [PATH_CONN_N, PATH_CONN_S],
      [PATH_CONN_E, PATH_CONN_W],
      [PATH_CONN_S, PATH_CONN_N],
      [PATH_CONN_W, PATH_CONN_E],
    ] as const) {
      const nb = byKey.get(toPathCoordKey(stepCoordInDir(t, bit)));
      if (!nb) {
        assert.equal(t.conn & bit, 0, `Tile (${t.x},${t.y}) has dangling conn bit ${bit}`);
        assert.equal(blocked & bit, 0, `Tile (${t.x},${t.y}) has dangling blocked bit ${bit}`);
      } else {
        assert.equal(
          (t.conn & bit) !== 0,
          (nb.conn & opp) !== 0,
          `Asymmetric conn between (${t.x},${t.y}) and (${nb.x},${nb.y})`
        );
        assert.equal(
          (blocked & bit) !== 0,
          ((nb.blocked ?? 0) & opp) !== 0,
          `Asymmetric blocked between (${t.x},${t.y}) and (${nb.x},${nb.y})`
        );
      }
    }
  }
}

test('P7.9d Case (a): Two parallel horizontal strokes never stick vertically (2x4 & 2x7)', () => {
  const allowAll = () => true;

  // Row 0: (0,0) -> (6,0)
  const s1 = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: interpolateManhattanPath({ x: 0, y: 0 }, { x: 6, y: 0 }),
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
  });
  assert.deepStrictEqual(
    s1.createdTiles.map((t) => t.conn),
    [2, 10, 10, 10, 10, 10, 8]
  );

  // Row 1: (0,1) -> (6,1) right underneath Row 0
  const row0Map = toNodeMap(s1.createdTiles.map((t) => ({ ...t, isPlaced: true })));
  const s2 = applyRailStroke({
    existingTiles: row0Map,
    rawTrace: interpolateManhattanPath({ x: 0, y: 1 }, { x: 6, y: 1 }),
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
  });
  assert.equal(s2.existingUpdates.length, 0, 'Row 0 must remain untouched');
  assert.deepStrictEqual(
    s2.createdTiles.map((t) => t.conn),
    [2, 10, 10, 10, 10, 10, 8]
  );

  const combined = [...s1.createdTiles, ...s2.createdTiles];
  for (const tile of combined) {
    assert.equal(tile.conn & (PATH_CONN_N | PATH_CONN_S), 0, 'Parallel lanes must have 0 N/S bits');
  }
  assertRailInvariants(combined);
});

test('P7.9d Case (b)(c)(d)(e): L-turn, T-junction (J1 & J3 Head-on Stop), 4-way Cross, Closed 2x2 & 3x3 Loops', () => {
  const allowAll = () => true;

  // (b) L-turn: (0,0)->(2,0)->(2,2)
  const lTurn = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
    ],
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
  });
  assert.deepStrictEqual(
    lTurn.createdTiles.map((t) => [`${t.x},${t.y}`, t.conn]),
    [
      ['0,0', 2],
      ['1,0', 10],
      ['2,0', 12],
      ['2,1', 5],
      ['2,2', 1],
    ]
  );

  // (c) T-junction via J1 start-on-existing (1,0)->(1,1)->(1,2)
  const baseRow = [
    { x: 0, y: 0, conn: 2 },
    { x: 1, y: 0, conn: 10 },
    { x: 2, y: 0, conn: 8 },
  ];
  const teeJ1 = applyRailStroke({
    existingTiles: toNodeMap(baseRow),
    rawTrace: [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
    ],
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
  });
  assert.deepStrictEqual(teeJ1.existingUpdates, [{ x: 1, y: 0, conn: 14 }]);
  assert.deepStrictEqual(teeJ1.createdTiles, [
    { x: 1, y: 1, conn: 5 },
    { x: 1, y: 2, conn: 1 },
  ]);

  // (c2) T-junction via Decision #5 J3 Head-on Stop: (1,2)->(1,1) stopping directly below (1,0)
  const teeJ3 = applyRailStroke({
    existingTiles: toNodeMap(baseRow),
    rawTrace: [
      { x: 1, y: 2 },
      { x: 1, y: 1 },
    ],
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
    autoConnectHeadOnTip: true,
  });
  assert.deepStrictEqual(teeJ3.existingUpdates, [{ x: 1, y: 0, conn: 14 }]);
  assert.deepStrictEqual(teeJ3.createdTiles, [
    { x: 1, y: 2, conn: 1 },
    { x: 1, y: 1, conn: 5 },
  ]);

  // (d) 4-way cross (+): horizontal (0,1)-(2,1), vertical crossing (1,0)->(1,1)->(1,2)
  const midRow = [
    { x: 0, y: 1, conn: 2 },
    { x: 1, y: 1, conn: 10 },
    { x: 2, y: 1, conn: 8 },
  ];
  const cross = applyRailStroke({
    existingTiles: toNodeMap(midRow),
    rawTrace: [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
    ],
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
  });
  assert.deepStrictEqual(cross.existingUpdates, [{ x: 1, y: 1, conn: 15 }]);
  assert.deepStrictEqual(cross.createdTiles, [
    { x: 1, y: 0, conn: 4 },
    { x: 1, y: 2, conn: 1 },
  ]);

  // (e) Closed 2x2 loop vs open U
  const loop2x2 = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 0, y: 0 },
    ],
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
  });
  assert.deepStrictEqual(
    loop2x2.createdTiles.map((t) => [`${t.x},${t.y}`, t.conn]),
    [
      ['0,0', 6],
      ['1,0', 12],
      ['1,1', 9],
      ['0,1', 3],
    ]
  );

  // Open U when NOT returning onto (0,0) (with J3 disabled vs enabled: wait, dragging (0,1)->(1,1)->(1,0) -> heading is N toward empty? No, open U stops at (0,1))
  const openU = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
    autoConnectHeadOnTip: false,
  });
  assert.deepStrictEqual(
    openU.createdTiles.map((t) => [`${t.x},${t.y}`, t.conn]),
    [
      ['0,0', 2],
      ['1,0', 12],
      ['1,1', 9],
      ['0,1', 2],
    ]
  );

  // Closed 3x3 hollow loop returning to (0,0)
  const loop3x3 = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 1, y: 2 },
      { x: 0, y: 2 },
      { x: 0, y: 1 },
      { x: 0, y: 0 },
    ],
    maxNewTiles: 20,
    isNewCellAllowed: allowAll,
  });
  const loop3x3Map = toNodeMap(loop3x3.createdTiles);
  assert.equal(loop3x3Map.get('0,0')?.conn, 6);
  assert.equal(loop3x3Map.get('1,0')?.conn, 10);
  assert.equal(loop3x3Map.get('2,0')?.conn, 12);
  assert.equal(loop3x3Map.get('2,1')?.conn, 5);
  assert.equal(loop3x3Map.get('2,2')?.conn, 9);
  assert.equal(loop3x3Map.get('1,2')?.conn, 10);
  assert.equal(loop3x3Map.get('0,2')?.conn, 3);
  assert.equal(loop3x3Map.get('0,1')?.conn, 5);
  assertRailInvariants(loop3x3.createdTiles);
});

test('P7.9d Case (f)(g)(h)(i): Building obstacle stop, Bridge link, Erase clears conn+blocked, Draft preview & Undo', () => {
  // (f) Dead-end hitting building at (2,0) and also refusing to bridge across a 2-tile obstacle
  const hitBuilding = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 }, // building
      { x: 2, y: 1 }, // building
      { x: 1, y: 1 }, // valid cell across obstacle! Must NOT bridge from (1,0)
    ],
    maxNewTiles: 20,
    isNewCellAllowed: (c) => !(c.x === 2 && (c.y === 0 || c.y === 1)),
  });
  assert.deepStrictEqual(hitBuilding.createdTiles, [
    { x: 0, y: 0, conn: 2 },
    { x: 1, y: 0, conn: 8 },
    { x: 1, y: 1, conn: 0 },
  ]);

  // (g) Two parallel rows + perpendicular bridge at x=1 -> cols 0, 2, 3 remain detached
  const twoRows: RailTileNode[] = [
    { x: 0, y: 0, conn: 2 },
    { x: 1, y: 0, conn: 10 },
    { x: 2, y: 0, conn: 10 },
    { x: 3, y: 0, conn: 8 },
    { x: 0, y: 1, conn: 2 },
    { x: 1, y: 1, conn: 10 },
    { x: 2, y: 1, conn: 10 },
    { x: 3, y: 1, conn: 8 },
  ];
  const bridged = applyRailStroke({
    existingTiles: toNodeMap(twoRows),
    rawTrace: [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ],
    maxNewTiles: 10,
    isNewCellAllowed: () => true,
  });
  assert.deepStrictEqual(bridged.existingUpdates, [
    { x: 1, y: 0, conn: 14 },
    { x: 1, y: 1, conn: 11 },
  ]);

  // Toggle cut back and check blocked wins over brush (Decision #2)
  const mergedForToggle = twoRows.map((t) => {
    const upd = bridged.existingUpdates.find((u) => u.x === t.x && u.y === t.y);
    return upd ? { ...t, conn: upd.conn } : t;
  });
  const cut = toggleRailEdge(mergedForToggle, { x: 1, y: 0 }, { x: 1, y: 1 });
  assert.equal(cut.changed, true);
  assert.equal(cut.connected, false);
  const cutMap = toNodeMap(cut.tiles);
  assert.equal(cutMap.get('1,0')?.conn, 10);
  assert.equal(cutMap.get('1,0')?.blocked, PATH_CONN_S);
  assert.equal(cutMap.get('1,1')?.conn, 10);
  assert.equal(cutMap.get('1,1')?.blocked, PATH_CONN_N);

  // Dragging across cut edge keeps blocked intact! (Decision #2)
  const brushAcrossCut = applyRailStroke({
    existingTiles: cutMap,
    rawTrace: [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ],
    maxNewTiles: 10,
    isNewCellAllowed: () => true,
  });
  assert.equal(brushAcrossCut.existingUpdates.length, 0, 'Decision #2: blocked must beat brush');

  // Re-linking explicitly clears blocked (Cắt/Nối)
  const relinked = toggleRailEdge(cut.tiles, { x: 1, y: 0 }, { x: 1, y: 1 }, true);
  assert.equal(relinked.connected, true);
  assert.equal(relinked.tiles.find((t) => t.x === 1 && t.y === 0)?.blocked, undefined);

  // (h) Erase middle tile clears BOTH conn AND blocked on all 4 neighbors (Decision #6)
  const afterCutRemoved = clearNeighborRailBits(cut.tiles, [{ x: 1, y: 0 }]);
  const survivor11 = afterCutRemoved.remaining.find((t) => t.x === 1 && t.y === 1)!;
  const survivor00 = afterCutRemoved.remaining.find((t) => t.x === 0 && t.y === 0)!;
  const survivor20 = afterCutRemoved.remaining.find((t) => t.x === 2 && t.y === 0)!;
  assert.equal(survivor00.conn, 0);
  assert.equal(survivor20.conn, 2);
  assert.equal(survivor11.blocked, undefined, 'Decision #6: blocked toward removed tile must be cleared');
  assertRailInvariants(afterCutRemoved.remaining);

  // (i) Draft preview & Undo without mutating placed paths
  const placedBase = [
    { x: 0, y: 0, conn: 2 },
    { x: 1, y: 0, conn: 10 },
    { x: 2, y: 0, conn: 8 },
  ];
  const draftStroke = [
    { x: 1, y: 1, conn: 5 },
    { x: 1, y: 2, conn: 1 },
  ];
  const previewWithDraft = computeEffectiveRailPathsForPreview(placedBase, draftStroke);
  assert.equal(previewWithDraft.get('1,0')?.conn, 14, 'Draft T-preview promotes (1,0) to 14');
  assert.equal(placedBase[1].conn, 10, 'Original placed array stays unmutated');

  const previewAfterUndo = computeEffectiveRailPathsForPreview(placedBase, []);
  assert.equal(previewAfterUndo.get('1,0')?.conn, 10, 'Undo cleanly reverts (1,0) preview back to 10');
});

test('P7.9d Decision #3 (J2 Single Tap) & Stock Limit & Legacy/Reconcile/Sanitize self-healing', () => {
  // Single tap collinear dead-end extends straight line, side tap stays conn=0, isolated neighbor stays conn=0
  const lineWithIsolated = [
    { x: 0, y: 0, conn: 2 },
    { x: 1, y: 0, conn: 8 }, // dead-end tip pointing East
    { x: 5, y: 5, conn: 0 }, // isolated tile
  ];
  // Click (2,0) collinear ahead of (1,0) -> extends!
  const tapCollinear = applyRailStroke({
    existingTiles: toNodeMap(lineWithIsolated),
    rawTrace: [{ x: 2, y: 0 }],
    maxNewTiles: 5,
    isNewCellAllowed: () => true,
  });
  assert.deepStrictEqual(tapCollinear.createdTiles, [{ x: 2, y: 0, conn: 8 }]);
  assert.deepStrictEqual(tapCollinear.existingUpdates, [{ x: 1, y: 0, conn: 10 }]);

  // Click (1,1) beside horizontal tip (1,0) -> must stay isolated conn=0!
  const tapSide = applyRailStroke({
    existingTiles: toNodeMap(lineWithIsolated),
    rawTrace: [{ x: 1, y: 1 }],
    maxNewTiles: 5,
    isNewCellAllowed: () => true,
  });
  assert.deepStrictEqual(tapSide.createdTiles, [{ x: 1, y: 1, conn: 0 }]);
  assert.equal(tapSide.existingUpdates.length, 0);

  // Click (6,5) next to isolated (5,5) -> Decision #3 Option A: must stay conn=0!
  const tapIsolated = applyRailStroke({
    existingTiles: toNodeMap(lineWithIsolated),
    rawTrace: [{ x: 6, y: 5 }],
    maxNewTiles: 5,
    isNewCellAllowed: () => true,
  });
  assert.deepStrictEqual(tapIsolated.createdTiles, [{ x: 6, y: 5, conn: 0 }]);
  assert.equal(tapIsolated.existingUpdates.length, 0);

  // Stock cap mid-stroke cuts cleanly at maxNewTiles
  const capped = applyRailStroke({
    existingTiles: new Map(),
    rawTrace: interpolateManhattanPath({ x: 0, y: 0 }, { x: 4, y: 0 }),
    maxNewTiles: 3,
    isNewCellAllowed: () => true,
  });
  assert.deepStrictEqual(capped.createdTiles, [
    { x: 0, y: 0, conn: 2 },
    { x: 1, y: 0, conn: 10 },
    { x: 2, y: 0, conn: 8 },
  ]);

  // Legacy migration helper + reconcileRailAdjacencyOnCommit + sanitizeRailTopology self-healing
  const legacyKeys = new Set(['0,0', '1,0', '1,1']);
  assert.equal(computeLegacyAdjacentConnMask({ x: 1, y: 0 }, legacyKeys), PATH_CONN_W | PATH_CONN_S);

  const committed = reconcileRailAdjacencyOnCommit(
    [
      { x: 0, y: 0, conn: 2 },
      { x: 1, y: 0, conn: 8 },
    ],
    [
      { x: 1, y: 1, conn: 1 | 4 }, // connects N to placed (1,0) and S to (1,2)
      { x: 1, y: 2, conn: 1 },
    ]
  );
  assert.equal(committed.find((t) => t.x === 1 && t.y === 0)?.conn, 8 | 4);
  assertRailInvariants(committed);

  // Corrupt save self-healing: dangling bits, asymmetric conn, union blocked, (conn & blocked)===0
  const healed = sanitizeRailTopology([
    { x: 0, y: 0, conn: 15, blocked: 2 }, // N/W dangling, E blocked & conn conflict, S neighbor missing
    { x: 1, y: 0, conn: 8, blocked: 0 },  // asymmetric E<->W (0,0 has E=0 because blocked)
    { x: 2, y: 0, conn: 8, blocked: 0 },  // 1-sided conn toward (1,0) where (1,0) has E=0 -> intersection strips it
  ]);
  assertRailInvariants(healed);
  assert.equal(healed[0].conn, 0);
  assert.equal(healed[0].blocked, PATH_CONN_E);
  assert.equal(healed[1].blocked, PATH_CONN_W);
  assert.equal(healed[2].conn, 0);
});

test('P7.9d Spritesheet 64x64 Thin Rail (8px body [4..11], 8px parallel grass gap, 26-color Tiny Town purity)', () => {
  assert.equal(PATH_BITMASK_VARIANTS.length, 16);
  assert.equal(popcountPathMask(15), 4);
  assert.equal(popcountPathMask(10), 2);
  assert.equal(popcountPathMask(1), 1);

  for (const era of PATH_VISUAL_ERAS) {
    const hook = PATH_ERA_SPRITESHEET_HOOKS[era];
    assert.equal(hook.rows, 4);
    assert.equal(hook.cols, 4);
    assert.equal(hook.sheetWidth, 64);
    assert.equal(hook.sheetHeight, 64);

    const specs = getAllPathSpritesForEra(era);
    assert.equal(specs.length, 16);
    for (const spec of specs) {
      // Every color strictly within 26 Tiny Town palette
      for (const span of spec.spans) {
        assert.ok(ALLOWED_TINY_TOWN_HEX_SET.has(span.color));
      }
      // Corner quadrants [0..3]x[0..3], [12..15]x[0..3], [0..3]x[12..15], [12..15]x[12..15] ALWAYS transparent
      for (const y of [0, 1, 2, 3, 12, 13, 14, 15]) {
        for (const x of [0, 1, 2, 3, 12, 13, 14, 15]) {
          assert.equal(
            spec.sprite.rows[y][x],
            '.',
            `Variant ${spec.bitmask} (${era}) corner pixel (${x},${y}) must remain transparent`
          );
        }
      }
    }

    // Straight EW (10): exact 8px height [4..11], top [0..3] & bottom [12..15] 4px transparent each -> 8px grass gap
    const ew = getPathSpriteSpec(era, 10).sprite;
    for (let y = 0; y < 16; y += 1) {
      const hasInk = ew.rows[y].split('').some((ch) => ch !== '.');
      assert.equal(hasInk, y >= 4 && y <= 11, `EW row ${y} ink expectation failed for ${era}`);
    }
  }
});
