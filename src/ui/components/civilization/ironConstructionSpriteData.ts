/**
 * Under-construction 4-stage sprite matrices for all 10 Iron Age buildings (Milestone 5C-3).
 * Generated purely from IRON_AGE_SPRITE_DATA using Tiny Town palette characters:
 * - Stage 0: blueprint ghost outline + timber corner posts
 * - Stage 1..3: bottom-up reveal (35%, 65%, 90%) with scaffolding posts and plank beam
 */
import type { PixelSpriteMatrix } from './spriteData.ts';
import { IRON_AGE_SPRITE_DATA } from './ironSpriteData.ts';

export const IRON_CONSTRUCTION_STAGE_COUNT = 4;

function buildBlueprintStage(sprite: PixelSpriteMatrix): PixelSpriteMatrix {
  const { width, height } = sprite;
  const rows: string[] = [];
  for (let y = 0; y < height; y += 1) {
    const chars = new Array<string>(width).fill('.');
    if (y === 0) {
      for (let x = 0; x < width; x += 2) {
        chars[x] = 'C';
      }
    } else if (y === height - 1) {
      chars[0] = 'd';
      chars[1] = 'b';
      for (let x = 3; x < width - 2; x += 2) {
        chars[x] = 'C';
      }
      chars[width - 2] = 'd';
      chars[width - 1] = 'b';
    } else if (y >= height - 7) {
      chars[0] = 'd';
      chars[1] = 'b';
      chars[width - 2] = 'd';
      chars[width - 1] = 'b';
    } else {
      if (y % 2 === 0) {
        chars[0] = 'C';
      } else {
        chars[width - 1] = 'C';
      }
    }
    rows.push(chars.join(''));
  }
  return Object.freeze({
    id: `${sprite.id}_construction_0`,
    width,
    height,
    reusedTiles: Object.freeze([]),
    rows: Object.freeze(rows),
  });
}

function buildRevealStage(
  sprite: PixelSpriteMatrix,
  stageIndex: 1 | 2 | 3,
  revealFraction: number
): PixelSpriteMatrix {
  const { width, height } = sprite;
  const revealedRows = Math.max(4, Math.min(height - 3, Math.round(height * revealFraction)));
  const revealStartY = height - revealedRows;
  const beamY = revealStartY - 2;
  const shadowY = revealStartY - 1;
  const postTopY = Math.max(1, beamY - 3);
  const rows: string[] = [];

  for (let y = 0; y < height; y += 1) {
    if (y === beamY) {
      rows.push('c'.repeat(width));
      continue;
    }
    if (y === shadowY) {
      rows.push(`db${'k'.repeat(Math.max(0, width - 4))}db`);
      continue;
    }
    if (y >= revealStartY) {
      rows.push(sprite.rows[y]);
      continue;
    }

    const chars = new Array<string>(width).fill('.');
    if (y === 0) {
      for (let x = 0; x < width; x += 2) {
        chars[x] = 'C';
      }
    } else if (y >= postTopY) {
      chars[0] = 'd';
      chars[1] = 'b';
      chars[width - 2] = 'd';
      chars[width - 1] = 'b';
    } else {
      if (y % 2 === 0) {
        chars[0] = 'C';
      } else {
        chars[width - 1] = 'C';
      }
    }
    rows.push(chars.join(''));
  }

  return Object.freeze({
    id: `${sprite.id}_construction_${stageIndex}`,
    width,
    height,
    reusedTiles: Object.freeze([]),
    rows: Object.freeze(rows),
  });
}

const stagesRecord: Record<string, readonly PixelSpriteMatrix[]> = {};
for (const [id, sprite] of Object.entries(IRON_AGE_SPRITE_DATA)) {
  stagesRecord[id] = Object.freeze([
    buildBlueprintStage(sprite),
    buildRevealStage(sprite, 1, 0.35),
    buildRevealStage(sprite, 2, 0.65),
    buildRevealStage(sprite, 3, 0.9),
  ]);
}

export const IRON_CONSTRUCTION_SPRITE_STAGES: Readonly<Record<string, readonly PixelSpriteMatrix[]>> =
  Object.freeze(stagesRecord);
