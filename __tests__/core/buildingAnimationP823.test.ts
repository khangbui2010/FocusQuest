import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  CYCLE_GROUPS,
  MAX_CONCURRENT_FRAME_ANIMATIONS,
  MAX_SMOKE_PARTICLES_PER_ANCHOR,
  MAX_TOTAL_SMOKE_PARTICLES,
  SMOKE_ANCHORS,
  SPRITE_ANIMATIONS,
  SPRITE_CYCLE_MASKS,
  SpriteAnimationDef,
  computeCycleCssVariables,
  hasSpritePaletteCycle,
  resolveAnimationFrameIndex,
  resolvePixelCycleCssVar,
  sampleCycleGroupColor,
  selectActiveAnimatedBuildingIds,
  selectActiveSmokeAnchors,
  validateSpriteAnimationDef,
} from '../../src/core/visuals/buildingAnimations.ts';
import {
  BUILDING_ANIM_BUDGET_MS,
  BUILDING_ANIM_MIN_SAMPLES,
  BuildingAnimationPerformanceMonitor,
  stepDownBuildingAnimationLevel,
} from '../../src/core/graphics/shader/buildingAnimationPerformanceMonitor.ts';
import {
  STONE_STARDEW_SPRITE_DATA,
  BRONZE_STARDEW_SPRITE_DATA,
  IRON_STARDEW_SPRITE_DATA,
  CLASSICAL_STARDEW_SPRITE_DATA,
  MEDIEVAL_STARDEW_SPRITE_DATA,
  RENAISSANCE_STARDEW_SPRITE_DATA,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import type { PixelSpriteMatrix } from '../../src/ui/components/civilization/spriteData.ts';
import {
  compositeGroundLightingPixels,
  renderFocusGroundPixels,
  resolveGroundLightingOverlay,
} from '../../src/core/visuals/focusGroundRenderer.ts';
import { GAME_MINUTE_MS, resolveSkyState } from '../../src/core/visuals/dayNightCycle.ts';

const ALL_STARDEW_SETS = [
  ['STONE', STONE_STARDEW_SPRITE_DATA],
  ['BRONZE', BRONZE_STARDEW_SPRITE_DATA],
  ['IRON', IRON_STARDEW_SPRITE_DATA],
  ['CLASSICAL', CLASSICAL_STARDEW_SPRITE_DATA],
  ['MEDIEVAL', MEDIEVAL_STARDEW_SPRITE_DATA],
  ['RENAISSANCE', RENAISSANCE_STARDEW_SPRITE_DATA],
] as const;

const ALL_STARDEW_SPRITES: Record<string, PixelSpriteMatrix> = Object.assign(
  {},
  ...ALL_STARDEW_SETS.map(([, rec]) => rec)
);

const BASELINE_STARDEW_65_SHA256 =
  'afb6a61aae844454d9453dfdbabbfd70547ea83144d57db1ae13ddfa92f29eec';

test('P8.23 invariant: all 65 Stardew V2 sprite matrices remain byte-for-byte immutable', () => {
  const hash = crypto.createHash('sha256');
  let count = 0;
  for (const [, rec] of ALL_STARDEW_SETS) {
    for (const [id, spr] of Object.entries(rec)) {
      count++;
      hash.update(
        id +
          '|' +
          spr.width +
          'x' +
          spr.height +
          '|' +
          (spr.overflowTop ?? 0) +
          '|' +
          (spr.palette ?? '') +
          '|' +
          spr.rows.join('\n') +
          '\n'
      );
    }
  }
  assert.equal(count, 65);
  assert.equal(hash.digest('hex'), BASELINE_STARDEW_65_SHA256);
});

test('P8.23 color inventory: coordinate masks stay inside bounds, hit real flame/water pixels, and exclude collisions', () => {
  // Known Stage-0 collision sprites must NOT be masked
  const excludedCollisions = [
    'medieval_line_amphitheater_l8_15', // red jousting tents + blue shields/banners
    'iron_line_dwelling_l11_15',        // glazed blue tiles
    'iron_line_wisdom_l11_15',          // glazed blue tiles
    'iron_line_survey_l6_10',           // glazed blue tiles
    'iron_line_council_l2',             // glazed blue tiles
    'iron_guildhouse',                  // glazed blue tiles
    'iron_line_monument_l11_15',        // glazed blue tiles
    'medieval_line_dwelling_l23_30',    // blue glass windows
    'medieval_line_wisdom_l23_30',      // blue glass windows
    'medieval_line_academy_l8_15',      // blue glass windows
    'medieval_line_guildhouse_l13_20',  // blue glass windows
    'renaissance_line_observatory_l1_9',// blue dome glass + gilded highlight
    'renaissance_line_monument_l31_39', // gilded highlight
    'bronze_line_survey_l1_5',          // single cream highlight
  ];
  for (const id of excludedCollisions) {
    assert.equal(
      hasSpritePaletteCycle(id),
      false,
      `Collision sprite ${id} must NOT be palette-cycled`
    );
  }

  // Every masked sprite must exist, fit inside bounds, and match >= 1 target pixel
  for (const [spriteId, regions] of Object.entries(SPRITE_CYCLE_MASKS)) {
    const spr = ALL_STARDEW_SPRITES[spriteId];
    assert.ok(spr, `Masked sprite ${spriteId} must exist in Stardew V2 registry`);
    for (const region of regions) {
      const allowed = region.chars ?? CYCLE_GROUPS[region.group].chars;
      let matched = 0;
      for (const rect of region.rects) {
        assert.ok(rect.x >= 0 && rect.y >= 0, `${spriteId}: negative rect origin`);
        assert.ok(rect.w > 0 && rect.h > 0, `${spriteId}: empty rect`);
        assert.ok(rect.x + rect.w <= spr.width, `${spriteId}: rect exceeds width`);
        assert.ok(rect.y + rect.h <= spr.height, `${spriteId}: rect exceeds height`);
        for (let y = rect.y; y < rect.y + rect.h; y++) {
          for (let x = rect.x; x < rect.x + rect.w; x++) {
            const ch = spr.rows[y][x];
            if (allowed.includes(ch)) {
              matched++;
              const cssVar = resolvePixelCycleCssVar(spriteId, x, y, ch);
              assert.ok(cssVar?.startsWith(CYCLE_GROUPS[region.group].cssVarPrefix));
            } else {
              // Non-matching pixels inside the bbox (stone/outline/background) must never cycle
              assert.equal(resolvePixelCycleCssVar(spriteId, x, y, ch), null);
            }
          }
        }
      }
      assert.ok(matched >= 1, `${spriteId} (${region.group}) mask matched 0 pixels`);
    }
  }
});

test('P8.23 palette cycling: deterministic staggered phases and subtle night warmth boost', () => {
  const varsT0 = computeCycleCssVariables(0, 0.5);
  const varsT1 = computeCycleCssVariables(0.5, 0.5);
  assert.ok(varsT0['--fq-flame-0'] && varsT0['--fq-flame-1'] && varsT0['--fq-flame-2'] && varsT0['--fq-flame-3']);
  assert.ok(varsT0['--fq-water-0'] && varsT0['--fq-water-1'] && varsT0['--fq-water-2']);
  assert.notEqual(varsT0['--fq-flame-0'], varsT0['--fq-flame-1'], 'Flame phases must be staggered');
  assert.notEqual(varsT0['--fq-water-0'], varsT0['--fq-water-1'], 'Water phases must be staggered');
  assert.notEqual(varsT0['--fq-flame-0'], varsT1['--fq-flame-0'], 'Flame color must advance over time');

  const dayHex = sampleCycleGroupColor('flame', 0, 0, 0.0);
  const nightHex = sampleCycleGroupColor('flame', 0, 0, 1.0);
  const luma = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };
  assert.ok(luma(nightHex) > luma(dayHex), 'Night flame luminance should be subtly brighter than day');
});

test('P8.23 frame deltas: production registry starts empty; validator catches bounds/shadow/palette bugs; loop & pingpong resolve accurately', () => {
  assert.equal(Object.keys(SPRITE_ANIMATIONS).length, 0);

  const testSprite: PixelSpriteMatrix = {
    id: 'test_flag_sprite',
    width: 8,
    height: 8,
    palette: 'v2',
    rows: [
      '........',
      '...k99..',
      '...k9...',
      '...k....',
      '...k....',
      '...k....',
      '..SSSS..',
      '..SSSS..',
    ],
    reusedTiles: [],
  };

  const validFlag: SpriteAnimationDef = {
    spriteId: 'test_flag_sprite',
    fps: 4,
    loop: 'loop',
    frames: [
      { patches: [{ x: 4, y: 1, rows: ['99', '9.'], erase: [{ x: 4, y: 1, w: 2, h: 2 }] }] },
      { patches: [{ x: 4, y: 1, rows: ['.9', '99'], erase: [{ x: 4, y: 1, w: 2, h: 2 }] }] },
    ],
  };
  assert.equal(validateSpriteAnimationDef(validFlag, testSprite).valid, true);

  // Out of bounds patch
  const oob: SpriteAnimationDef = {
    ...validFlag,
    frames: [{ patches: [{ x: 7, y: 1, rows: ['99'] }] }],
  };
  assert.equal(validateSpriteAnimationDef(oob, testSprite).valid, false);

  // Writing onto V2 shadow row 'S'
  const hitsShadow: SpriteAnimationDef = {
    ...validFlag,
    frames: [{ patches: [{ x: 2, y: 6, rows: ['99'] }] }],
  };
  assert.equal(validateSpriteAnimationDef(hitsShadow, testSprite).valid, false);

  // Unknown palette character
  const badChar: SpriteAnimationDef = {
    ...validFlag,
    frames: [{ patches: [{ x: 4, y: 1, rows: ['\x7f'] }] }],
  };
  assert.equal(validateSpriteAnimationDef(badChar, testSprite).valid, false);

  // Loop & pingpong frame timing
  const threeFrames: SpriteAnimationDef = {
    spriteId: 'test_flag_sprite',
    fps: 2,
    loop: 'pingpong',
    frames: [{ patches: [] }, { patches: [] }, { patches: [] }],
  };
  assert.deepEqual(
    [0, 0.5, 1.0, 1.5, 2.0].map((t) => resolveAnimationFrameIndex(threeFrames, t)),
    [0, 1, 2, 1, 0]
  );
  const looped = { ...threeFrames, loop: 'loop' as const };
  assert.deepEqual(
    [0, 0.5, 1.0, 1.5, 2.0].map((t) => resolveAnimationFrameIndex(looped, t)),
    [0, 1, 2, 0, 1]
  );
});

test('P8.23 concurrency & smoke caps: prioritizes viewport center and enforces hard upper bounds', () => {
  const candidates = Array.from({ length: 40 }, (_, i) => ({
    buildingId: `b-${i}`,
    spriteId: 'medieval_line_workshop_l18_25',
    distanceToCenterSq: 40 - i, // b-39 closest
  }));
  const selectedFrames = selectActiveAnimatedBuildingIds(candidates, MAX_CONCURRENT_FRAME_ANIMATIONS);
  assert.equal(selectedFrames.size, MAX_CONCURRENT_FRAME_ANIMATIONS);
  assert.ok(selectedFrames.has('b-39'));
  assert.ok(!selectedFrames.has('b-0'));

  for (const [id, anchors] of Object.entries(SMOKE_ANCHORS)) {
    const spr = ALL_STARDEW_SPRITES[id];
    assert.ok(spr, `Smoke anchor sprite ${id} must exist`);
    for (const a of anchors) {
      assert.ok(a.x >= 0 && a.x <= spr.width && a.y >= 0 && a.y <= spr.height);
      assert.ok((a.count ?? 2) <= MAX_SMOKE_PARTICLES_PER_ANCHOR);
    }
  }

  const smokeMap = selectActiveSmokeAnchors(candidates, MAX_TOTAL_SMOKE_PARTICLES);
  let totalParticles = 0;
  for (const anchors of smokeMap.values()) {
    for (const a of anchors) totalParticles += a.count ?? 2;
  }
  assert.ok(totalParticles > 0 && totalParticles <= MAX_TOTAL_SMOKE_PARTICLES);
});

test('P8.23 monitor: BuildingAnimationPerformanceMonitor steps down full -> simple -> off above 1ms budget', () => {
  const monitor = new BuildingAnimationPerformanceMonitor({
    windowSize: 40,
    minSamples: BUILDING_ANIM_MIN_SAMPLES,
    budgetMs: BUILDING_ANIM_BUDGET_MS,
  });

  // Fast ticks never downgrade
  for (let i = 0; i < 30; i++) {
    const res = monitor.recordTick(0.15, 'full', true, 1000 + i * 125, 10);
    assert.equal(res.steppedDown, false);
  }
  assert.ok(monitor.getFps() > 7 && monitor.getFps() < 9);
  assert.equal(monitor.getActiveCount(), 10);

  // Sustained slow ticks step down full -> simple
  monitor.reset();
  let nextLevel: string | null = null;
  for (let i = 0; i < BUILDING_ANIM_MIN_SAMPLES; i++) {
    const res = monitor.recordTick(2.5, 'full', true, 5000 + i * 125, 24);
    if (res.steppedDown) nextLevel = res.nextLevel;
  }
  assert.equal(nextLevel, 'simple');

  // Sustained slow ticks step down simple -> off
  nextLevel = null;
  for (let i = 0; i < BUILDING_ANIM_MIN_SAMPLES; i++) {
    const res = monitor.recordTick(2.1, 'simple', true, 9000 + i * 125, 24);
    if (res.steppedDown) nextLevel = res.nextLevel;
  }
  assert.equal(nextLevel, 'off');
  assert.equal(stepDownBuildingAnimationLevel('off'), 'off');
});

test('P8.23 FocusGroundCanvas sky-tint fix: sky pixels remain strictly transparent across 05:30/17:30/20:00/23:30 and moods', () => {
  const bitmap = renderFocusGroundPixels({ era: 'STONE_AGE', variant: 'camp', subIndex: 0 });
  const timestamps: readonly [number, number][] = [
    [5, 30],
    [17, 30],
    [20, 0],
    [23, 30],
  ];

  for (const [hh, mm] of timestamps) {
    const sky = resolveSkyState((hh * 60 + mm) * GAME_MINUTE_MS);
    for (const mood of ['working', 'paused', 'resting'] as const) {
      const lighting = resolveGroundLightingOverlay(sky, mood);
      const out = compositeGroundLightingPixels(bitmap, lighting);
      let changedGroundPixels = 0;

      for (let i = 0; i < bitmap.pixels.length; i += 4) {
        const srcA = bitmap.pixels[i + 3];
        if (srcA === 0) {
          assert.equal(out[i], 0, `${hh}:${mm} (${mood}) sky R bled`);
          assert.equal(out[i + 1], 0, `${hh}:${mm} (${mood}) sky G bled`);
          assert.equal(out[i + 2], 0, `${hh}:${mm} (${mood}) sky B bled`);
          assert.equal(out[i + 3], 0, `${hh}:${mm} (${mood}) sky A bled`);
        } else {
          assert.equal(out[i + 3], srcA);
          if (
            out[i] !== bitmap.pixels[i] ||
            out[i + 1] !== bitmap.pixels[i + 1] ||
            out[i + 2] !== bitmap.pixels[i + 2]
          ) {
            changedGroundPixels++;
          }
        }
      }
      assert.ok(
        changedGroundPixels > 100,
        `${hh}:${mm} (${mood}) ground must still receive time-of-day/mood tinting`
      );
    }
  }
});
