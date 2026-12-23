import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { PixelSprite } from '../../src/ui/components/civilization/PixelSprite.tsx';
import {
  MEDIEVAL_STARDEW_SPRITE_DATA,
  RENAISSANCE_STARDEW_SPRITE_DATA,
  STONE_STARDEW_SPRITE_DATA,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import type { PixelSpriteMatrix } from '../../src/ui/components/civilization/spriteData.ts';
import type { SpriteAnimationDef } from '../../src/core/visuals/buildingAnimations.ts';
import { FocusGroundCanvas } from '../../src/ui/components/graphics/FocusGroundCanvas.tsx';
import { GAME_MINUTE_MS, resolveSkyState } from '../../src/core/visuals/dayNightCycle.ts';

test('P8.23 SSR: buildingAnimationLevel="off" produces identical legacy hex fills (zero CSS vars, zero anim layers)', () => {
  const hearth = STONE_STARDEW_SPRITE_DATA.stone_line_hearth_l1_5;
  const htmlDefault = renderToString(
    React.createElement(PixelSprite, { sprite: hearth, width: 32, height: 32, hideGroundShadow: true })
  );
  const htmlOff = renderToString(
    React.createElement(PixelSprite, {
      sprite: hearth,
      width: 32,
      height: 32,
      hideGroundShadow: true,
      animationLevel: 'off',
    })
  );
  assert.equal(htmlDefault, htmlOff);
  assert.ok(!htmlOff.includes('var(--fq-'));
  assert.ok(!htmlOff.includes('fq-sprite-anim-frames'));
  assert.ok(htmlOff.includes('fill="#ff8a2a"'));
});

test('P8.23 SSR: buildingAnimationLevel="simple" wraps ONLY masked flame/water pixels in var() with exact hex fallbacks', () => {
  const hearth = STONE_STARDEW_SPRITE_DATA.stone_line_hearth_l1_5;
  const htmlHearth = renderToString(
    React.createElement(PixelSprite, {
      sprite: hearth,
      width: 32,
      height: 32,
      hideGroundShadow: true,
      animationLevel: 'simple',
    })
  );
  assert.match(htmlHearth, /var\(--fq-flame-[0-3], #ff8a2a\)/);
  assert.ok(!htmlHearth.includes('--fq-water-'));

  const fountain = RENAISSANCE_STARDEW_SPRITE_DATA.renaissance_line_aqueduct_l21_29;
  const htmlFountain = renderToString(
    React.createElement(PixelSprite, {
      sprite: fountain,
      width: 96,
      height: 80,
      hideGroundShadow: true,
      animationLevel: 'simple',
    })
  );
  assert.match(htmlFountain, /var\(--fq-water-[0-2], #1c6084\)/);
  assert.match(htmlFountain, /var\(--fq-water-[0-2], #2f9cbc\)/);
  assert.match(htmlFountain, /var\(--fq-water-[0-2], #86dce0\)/);

  // Collision sprite (jousting tent red & blue banners) MUST remain static
  const tourney = MEDIEVAL_STARDEW_SPRITE_DATA.medieval_line_amphitheater_l8_15;
  const htmlTourney = renderToString(
    React.createElement(PixelSprite, {
      sprite: tourney,
      width: 64,
      height: 112,
      hideGroundShadow: true,
      animationLevel: 'simple',
    })
  );
  assert.ok(!htmlTourney.includes('var(--fq-'));
});

test('P8.23 SSR: buildingAnimationLevel="full" renders frame-delta <g> inside same <svg> without changing viewBox/size', () => {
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
  const testDef: SpriteAnimationDef = {
    spriteId: 'test_flag_sprite',
    fps: 4,
    loop: 'loop',
    frames: [
      { patches: [{ x: 4, y: 1, rows: ['99', '9.'], erase: [{ x: 4, y: 1, w: 2, h: 2 }] }] },
      { patches: [{ x: 4, y: 1, rows: ['.9', '99'], erase: [{ x: 4, y: 1, w: 2, h: 2 }] }] },
    ],
  };

  const html = renderToString(
    React.createElement(PixelSprite, {
      sprite: testSprite,
      width: 16,
      height: 16,
      hideGroundShadow: true,
      animationLevel: 'full',
      animationDef: testDef,
      buildingInstanceId: 'b-flag-1',
    })
  );
  assert.ok(html.includes('viewBox="0 0 8 8"'));
  assert.ok(html.includes('width="16"'));
  assert.ok(html.includes('height="16"'));
  assert.ok(html.includes('class="fq-sprite-anim-frames"'));
  assert.ok(html.includes('data-anim-building-id="b-flag-1"'));
  assert.ok(html.includes('data-anim-frame="0"'));
  assert.ok(html.includes('data-anim-frame="1"'));
  assert.ok(html.includes('fq-anim-frame-active'));
});

test('P8.23 SSR: FocusGroundCanvas removes full-frame sky-bleeding tint/glow overlay divs', () => {
  const dawnSky = resolveSkyState((5 * 60 + 30) * GAME_MINUTE_MS);
  const html = renderToString(
    React.createElement(FocusGroundCanvas, {
      era: 'STONE_AGE',
      variant: 'camp',
      skyState: dawnSky,
      sceneMood: 'working',
    })
  );
  assert.ok(html.includes('data-ground-tint-mode="alpha-masked"'));
  assert.ok(html.includes('data-testid="focus-scene-ground-canvas"'));
  assert.ok(!html.includes('data-testid="focus-scene-ground-tint"'));
  assert.ok(!html.includes('data-testid="focus-scene-ground-sun-glow"'));
});

test('P8.23 lifecycle guard: MapGridView stops timer on hidden/off/reducedMotion and cleans up on unmount', () => {
  const src = fs.readFileSync(
    path.resolve('src/ui/components/civilization/MapGridView.tsx'),
    'utf8'
  );
  assert.ok(src.includes('BUILDING_ANIM_TICK_INTERVAL_MS'));
  assert.ok(src.includes("document.addEventListener('visibilitychange', handleVisibilityChange)"));
  assert.ok(src.includes("document.removeEventListener('visibilitychange', handleVisibilityChange)"));
  assert.ok(src.includes('clearInterval(intervalId)'));
  assert.ok(src.includes('clearCycleVars()'));
  assert.ok(src.includes("buildingAnimationLevel === 'off'"));
  assert.ok(src.includes('reducedMotion'));
  assert.ok(src.includes('!isMapVisible'));
});
