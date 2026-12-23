import React, { useMemo } from 'react';
import { getSpritePalette, PixelSpriteMatrix } from './spriteData.ts';
import {
  BuildingAnimationLevel,
  SpriteAnimationDef,
  collectFrameEraseRects,
  computeAnimationFrameRects,
  isPixelErasedByRects,
  resolvePixelCycleCssVar,
} from '../../../core/visuals/buildingAnimations.ts';

export interface SpriteRectRun {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly fill: string;
}

export interface ComputeSpriteRectsOptions {
  /** When true, omit V2 semi-transparent ground shadow pixels ('S') so dynamic sun shadows replace them. */
  readonly hideGroundShadow?: boolean;
  /** When true, apply verified per-sprite coordinate-masked CSS vars with exact hex fallback. */
  readonly enablePaletteCycle?: boolean;
  /** Optional erase rects from frame-delta animation definition. */
  readonly eraseRects?: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[];
}

/**
 * Pure run-length encoder that groups horizontally adjacent same-color pixels
 * in each row into single <rect> segments. Zero DOM/canvas access (SSR safe).
 *
 * When `enablePaletteCycle` is false/omitted (default / `off` mode), emits the
 * exact legacy `#hex` fills with zero CSS variable wrappers.
 */
export function computeSpriteRects(
  sprite: PixelSpriteMatrix,
  options?: ComputeSpriteRectsOptions
): readonly SpriteRectRun[] {
  const runs: SpriteRectRun[] = [];
  const palette = getSpritePalette(sprite);
  const omitV2Shadow = Boolean(options?.hideGroundShadow && sprite.palette === 'v2');
  const enableCycle = Boolean(options?.enablePaletteCycle);
  const eraseRects = options?.eraseRects;

  for (let y = 0; y < sprite.rows.length; y++) {
    const row = sprite.rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (
        ch === '.' ||
        (omitV2Shadow && ch === 'S') ||
        !palette[ch] ||
        (eraseRects && eraseRects.length > 0 && isPixelErasedByRects(x, y, eraseRects))
      ) {
        x++;
        continue;
      }
      const baseHex = palette[ch];
      const cssVar = enableCycle ? resolvePixelCycleCssVar(sprite.id, x, y, ch) : null;
      const fill = cssVar ? `var(${cssVar}, ${baseHex})` : baseHex;

      let runEnd = x + 1;
      while (runEnd < row.length && row[runEnd] === ch) {
        if (eraseRects && eraseRects.length > 0 && isPixelErasedByRects(runEnd, y, eraseRects)) {
          break;
        }
        if (enableCycle) {
          const nextVar = resolvePixelCycleCssVar(sprite.id, runEnd, y, ch);
          if (nextVar !== cssVar) break;
        }
        runEnd++;
      }
      runs.push({
        x,
        y,
        width: runEnd - x,
        fill,
      });
      x = runEnd;
    }
  }

  return runs;
}

export interface PixelSpriteProps {
  sprite: PixelSpriteMatrix;
  width?: number;
  height?: number;
  className?: string;
  title?: string;
  ariaLabel?: string;
  hideGroundShadow?: boolean;
  /** P8.23 building animation level (defaults to 'off' for identical static DOM). */
  animationLevel?: BuildingAnimationLevel;
  /** Optional frame-delta animation definition (rendered inside `<g>` only at 'full'). */
  animationDef?: SpriteAnimationDef | null;
  /** Optional identifier linking frame-delta `<g>` to the shared DOM timer. */
  buildingInstanceId?: string;
}

/**
 * Renders a pixel-art sprite matrix as crisp inline SVG (<rect> runs per row)
 * with shape-rendering="crispEdges". Safe for React SSR on Node.js.
 */
export const PixelSprite: React.FC<PixelSpriteProps> = ({
  sprite,
  width,
  height,
  className,
  title,
  ariaLabel,
  hideGroundShadow = false,
  animationLevel = 'off',
  animationDef = null,
  buildingInstanceId,
}) => {
  const enablePaletteCycle = animationLevel === 'simple' || animationLevel === 'full';
  const activeAnimDef =
    animationLevel === 'full' && animationDef && animationDef.frames.length > 0
      ? animationDef
      : null;

  const baseEraseRects = useMemo(() => {
    if (!activeAnimDef) return undefined;
    const rects = collectFrameEraseRects(activeAnimDef.frames[0]);
    return rects.length > 0 ? rects : undefined;
  }, [activeAnimDef]);

  const runs = useMemo(
    () =>
      computeSpriteRects(sprite, {
        hideGroundShadow,
        enablePaletteCycle,
        eraseRects: baseEraseRects,
      }),
    [sprite, hideGroundShadow, enablePaletteCycle, baseEraseRects]
  );

  const animFrameRuns = useMemo(() => {
    if (!activeAnimDef) return null;
    return activeAnimDef.frames.map((frame) => computeAnimationFrameRects(sprite, frame));
  }, [sprite, activeAnimDef]);

  return (
    <svg
      viewBox={`0 0 ${sprite.width} ${sprite.height}`}
      width={width ?? sprite.width}
      height={height ?? sprite.height}
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMid meet"
      data-sprite-id={sprite.id}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      className={className}
    >
      {title && <title>{title}</title>}
      {runs.map((run) => (
        <rect
          key={`${run.y}-${run.x}`}
          x={run.x}
          y={run.y}
          width={run.width}
          height={1}
          fill={run.fill}
        />
      ))}
      {activeAnimDef && animFrameRuns && (
        <g
          className="fq-sprite-anim-frames"
          data-anim-sprite-id={activeAnimDef.spriteId}
          data-anim-building-id={buildingInstanceId}
          data-active-frame={0}
        >
          {animFrameRuns.map((frameRuns, frameIdx) => (
            <g
              key={frameIdx}
              data-anim-frame={frameIdx}
              className={frameIdx === 0 ? 'fq-anim-frame fq-anim-frame-active' : 'fq-anim-frame'}
            >
              {frameRuns.map((run) => (
                <rect
                  key={`${frameIdx}-${run.y}-${run.x}`}
                  x={run.x}
                  y={run.y}
                  width={run.width}
                  height={1}
                  fill={run.fill}
                />
              ))}
            </g>
          ))}
        </g>
      )}
    </svg>
  );
};
