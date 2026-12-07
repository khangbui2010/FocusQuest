import React from 'react';
import { CivilizationEra } from '../../../core/civilization/buildingTypes.ts';
import {
  VILLAGER_CELL_PX,
  VILLAGER_SHEET_COLUMNS,
  VILLAGER_ANIMATIONS,
  AnyVillagerRole,
  VillagerAnimationName,
  getAnyVillagerSheetUrl,
  getVillagerVisualSpec,
} from './spriteRegistry.ts';

export interface VillagerSpriteProps {
  role: AnyVillagerRole;
  era?: CivilizationEra;
  animation?: VillagerAnimationName;
  scale?: number;
  reducedMotion?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  ariaLabel?: string;
  testId?: string;
}

/**
 * SSR-safe, CSS-stepped sprite renderer for villagers across all Eras.
 * Uses 64x64 RGBA native sheets (4 columns x 4 rows, 16x16 px cells) and VILLAGER_VISUAL_REGISTRY.
 */
export const VillagerSprite: React.FC<VillagerSpriteProps> = ({
  role,
  era,
  animation = 'idle',
  scale = 2,
  reducedMotion = false,
  className = '',
  style,
  title,
  ariaLabel,
  testId,
}) => {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 2;
  const sizePx = VILLAGER_CELL_PX * safeScale;
  const sheetSizePx = VILLAGER_CELL_PX * VILLAGER_SHEET_COLUMNS * safeScale;

  const anim = VILLAGER_ANIMATIONS[animation] ?? VILLAGER_ANIMATIONS.idle;
  const durationMs = anim.durationMs;
  const visualSpec = era ? getVillagerVisualSpec(era, role) : getVillagerVisualSpec(role);
  const sheetUrl = visualSpec?.sheetUrl ?? getAnyVillagerSheetUrl(role);
  const cssFilter = visualSpec?.cssFilter;

  const combinedStyle: React.CSSProperties = {
    width: `${sizePx}px`,
    height: `${sizePx}px`,
    backgroundImage: sheetUrl ? `url('${sheetUrl}')` : undefined,
    backgroundRepeat: 'no-repeat',
    backgroundSize: `${sheetSizePx}px ${sheetSizePx}px`,
    backgroundPosition: `0px -${anim.row * sizePx}px`,
    imageRendering: 'pixelated',
    pointerEvents: 'none',
    transformOrigin: 'bottom center',
    display: 'inline-block',
    animation: reducedMotion
      ? 'none'
      : `fq-villager-steps-${anim.frames} ${durationMs}ms steps(${anim.frames}) infinite`,
    ['--villager-end-x' as string]: `-${anim.frames * sizePx}px`,
    ['--villager-duration' as string]: `${durationMs}ms`,
    ...(cssFilter ? { filter: cssFilter } : {}),
    ...style,
  };

  const animClass = reducedMotion
    ? ''
    : anim.frames === 2
    ? 'fq-villager-anim-2'
    : 'fq-villager-anim-4';

  const fullClassName = ['block select-none', animClass, className]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      title={title}
      data-testid={testId ?? `villager-sprite-${role}`}
      data-villager-role={role}
      data-villager-era={era ?? visualSpec?.era ?? undefined}
      data-villager-animation={animation}
      className={fullClassName}
      style={combinedStyle}
    />
  );
};
