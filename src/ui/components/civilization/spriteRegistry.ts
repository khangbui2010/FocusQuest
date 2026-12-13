import React from 'react';
import {
  CIVILIZATION_ERAS,
  CivilizationEra,
} from '../../../core/civilization/buildingTypes.ts';
import {
  PixelSpriteMatrix,
  REUSED_TINY_TOWN_TILES,
  STONE_AGE_SPRITE_DATA,
  TINY_TOWN_SHEET_PATH,
} from './spriteData.ts';
import {
  BRONZE_AGE_SPRITE_DATA,
} from './bronzeSpriteData.ts';
import {
  IRON_AGE_SPRITE_DATA,
} from './ironSpriteData.ts';
import {
  BATCH1_SPRITE_DATA,
} from './spriteDataBatch1.ts';
import {
  STONE_STARDEW_SPRITE_DATA,
} from './stoneStardewSpriteData.ts';
import {
  BRONZE_STARDEW_SPRITE_DATA,
} from './bronzeStardewSpriteData.ts';
import {
  IRON_STARDEW_SPRITE_DATA,
} from './ironStardewSpriteData.ts';
import {
  CLASSICAL_STARDEW_SPRITE_DATA,
} from './classicalStardewSpriteData.ts';
import {
  CONSTRUCTION_STAGE_COUNT,
  CONSTRUCTION_SPRITE_STAGES,
  getConstructionSprite as getStoneConstructionSprite,
  getConstructionStageIndex,
} from './constructionSpriteData.ts';
import {
  BRONZE_CONSTRUCTION_STAGE_COUNT,
  BRONZE_CONSTRUCTION_SPRITE_STAGES,
} from './bronzeConstructionSpriteData.ts';
import {
  IRON_CONSTRUCTION_STAGE_COUNT,
  IRON_CONSTRUCTION_SPRITE_STAGES,
} from './ironConstructionSpriteData.ts';
import { PixelSprite } from './PixelSprite.tsx';
import {
  TileImage,
  SpriteSheetPack,
  ClockTileIcon,
  ClockTileIconProps,
  ClockTileIndex,
  CLOCK_TILE_INDEX,
  CLOCK_TILES_SHEET_PATH,
  EraToolTileIcon,
  EraToolTileIconProps,
} from './TileImage.tsx';
import {
  ToolKind,
  TOOL_SKINS_SHEET_PATH,
  TOOL_SKINS_COLUMNS,
  TOOL_SKINS_ROWS,
  TOOL_SKIN_CELL_PX,
  TOOL_SKIN_COLS,
  EraToolSkinSpec,
  getEraToolSkinRow,
  getEraToolSkinSpec,
  getConstructionToolKind,
  getAwardToolKind,
} from './constructionTools.ts';
import { CellDecor, TERRAIN_DECOR_SEED, getCellDecor } from './terrainDecor.ts';
import { VillagerSprite, VillagerSpriteProps } from './VillagerSprite.tsx';
import {
  DEFAULT_CONSTRUCTION_GENERATOR_CONFIG,
  generateConstructionStages,
  type ConstructionGeneratorConfig,
} from './constructionGenerator.ts';

export {
  DEFAULT_CONSTRUCTION_GENERATOR_CONFIG,
  generateConstructionStages,
  PixelSprite,
  TileImage,
  ClockTileIcon,
  CLOCK_TILE_INDEX,
  CLOCK_TILES_SHEET_PATH,
  EraToolTileIcon,
  TOOL_SKINS_SHEET_PATH,
  TOOL_SKINS_COLUMNS,
  TOOL_SKINS_ROWS,
  TOOL_SKIN_CELL_PX,
  TOOL_SKIN_COLS,
  getEraToolSkinRow,
  getEraToolSkinSpec,
  getConstructionToolKind,
  getAwardToolKind,
  CONSTRUCTION_STAGE_COUNT,
  CONSTRUCTION_SPRITE_STAGES,
  getConstructionStageIndex,
  BRONZE_AGE_SPRITE_DATA,
  BRONZE_CONSTRUCTION_STAGE_COUNT,
  BRONZE_CONSTRUCTION_SPRITE_STAGES,
  IRON_AGE_SPRITE_DATA,
  IRON_CONSTRUCTION_STAGE_COUNT,
  IRON_CONSTRUCTION_SPRITE_STAGES,
  BATCH1_SPRITE_DATA,
  STONE_STARDEW_SPRITE_DATA,
  BRONZE_STARDEW_SPRITE_DATA,
  IRON_STARDEW_SPRITE_DATA,
  CLASSICAL_STARDEW_SPRITE_DATA,
  getCellDecor,
  TERRAIN_DECOR_SEED,
  VillagerSprite,
};
export type {
  PixelSpriteMatrix,
  SpriteSheetPack,
  ClockTileIconProps,
  ClockTileIndex,
  EraToolTileIconProps,
  ToolKind,
  EraToolSkinSpec,
  CellDecor,
  VillagerSpriteProps,
};
export type { ConstructionGeneratorConfig };

export const VILLAGER_CELL_PX = 16;
export const VILLAGER_SHEET_COLUMNS = 4;
export const VILLAGER_ROLES = ['elder', 'crafter', 'woodworker'] as const;
export type VillagerRole = (typeof VILLAGER_ROLES)[number];

export interface VillagerAnimationConfig {
  readonly row: number;
  readonly frames: number;
  readonly frameMs: number;
  readonly durationMs: number;
}

export const VILLAGER_ANIMATIONS: Record<VillagerAnimationName, VillagerAnimationConfig> = {
  idle: { row: 0, frames: 2, frameMs: 600, durationMs: 1200 },
  walk_down: { row: 1, frames: 4, frameMs: 150, durationMs: 600 },
  walk_right: { row: 2, frames: 4, frameMs: 150, durationMs: 600 },
  walk_left: { row: 3, frames: 4, frameMs: 150, durationMs: 600 },
};

export type VillagerAnimationName = 'idle' | 'walk_down' | 'walk_right' | 'walk_left';
export type VillagerDirection = 'up' | 'down' | 'left' | 'right';

export function isVillagerRole(role: unknown): role is VillagerRole {
  return typeof role === 'string' && (VILLAGER_ROLES as readonly string[]).includes(role);
}

export function getVillagerSheetUrl(role: string): string | null {
  if (!isVillagerRole(role)) {
    return null;
  }
  return `/assets/sprites/villagers/${role}.png`;
}

export const BRONZE_VILLAGER_ROLES = ['smith', 'merchant', 'mason'] as const;
export type BronzeVillagerRole = (typeof BRONZE_VILLAGER_ROLES)[number];

export const BRONZE_VILLAGER_SHEETS: Readonly<Record<BronzeVillagerRole, string>> = Object.freeze({
  smith: '/assets/sprites/villagers/smith.png',
  merchant: '/assets/sprites/villagers/merchant.png',
  mason: '/assets/sprites/villagers/mason.png',
});

export function isBronzeVillagerRole(role: unknown): role is BronzeVillagerRole {
  return (
    typeof role === 'string' &&
    (BRONZE_VILLAGER_ROLES as readonly string[]).includes(role)
  );
}

export function getBronzeVillagerSheetUrl(role: string): string | null {
  if (!isBronzeVillagerRole(role)) {
    return null;
  }
  return BRONZE_VILLAGER_SHEETS[role];
}

export const IRON_VILLAGER_ROLES = ['metallurgist', 'broker', 'architect'] as const;
export type IronVillagerRole = (typeof IRON_VILLAGER_ROLES)[number];

export const IRON_VILLAGER_SHEETS: Readonly<Record<IronVillagerRole, string>> = Object.freeze({
  metallurgist: '/assets/sprites/villagers/smith.png',
  broker: '/assets/sprites/villagers/merchant.png',
  architect: '/assets/sprites/villagers/mason.png',
});

export function isIronVillagerRole(role: unknown): role is IronVillagerRole {
  return (
    typeof role === 'string' &&
    (IRON_VILLAGER_ROLES as readonly string[]).includes(role)
  );
}

export function getIronVillagerSheetUrl(role: string): string | null {
  if (!isIronVillagerRole(role)) {
    return null;
  }
  return IRON_VILLAGER_SHEETS[role];
}

export const CLASSICAL_VILLAGER_ROLES = ['philosopher', 'orator', 'legion_engineer'] as const;
export type ClassicalVillagerRole = (typeof CLASSICAL_VILLAGER_ROLES)[number];

export const CLASSICAL_VILLAGER_SHEETS: Readonly<Record<ClassicalVillagerRole, string>> = Object.freeze({
  philosopher: '/assets/sprites/villagers/merchant.png',
  orator: '/assets/sprites/villagers/elder.png',
  legion_engineer: '/assets/sprites/villagers/mason.png',
});

export function isClassicalVillagerRole(role: unknown): role is ClassicalVillagerRole {
  return (
    typeof role === 'string' &&
    (CLASSICAL_VILLAGER_ROLES as readonly string[]).includes(role)
  );
}

export function getClassicalVillagerSheetUrl(role: string): string | null {
  if (!isClassicalVillagerRole(role)) {
    return null;
  }
  return CLASSICAL_VILLAGER_SHEETS[role];
}

export const MEDIEVAL_VILLAGER_ROLES = ['knight', 'scribe', 'master_carpenter'] as const;
export type MedievalVillagerRole = (typeof MEDIEVAL_VILLAGER_ROLES)[number];

export const MEDIEVAL_VILLAGER_SHEETS: Readonly<Record<MedievalVillagerRole, string>> = Object.freeze({
  knight: '/assets/sprites/villagers/smith.png',
  scribe: '/assets/sprites/villagers/elder.png',
  master_carpenter: '/assets/sprites/villagers/mason.png',
});

export function isMedievalVillagerRole(role: unknown): role is MedievalVillagerRole {
  return (
    typeof role === 'string' &&
    (MEDIEVAL_VILLAGER_ROLES as readonly string[]).includes(role)
  );
}

export function getMedievalVillagerSheetUrl(role: string): string | null {
  if (!isMedievalVillagerRole(role)) {
    return null;
  }
  return MEDIEVAL_VILLAGER_SHEETS[role];
}

export const RENAISSANCE_VILLAGER_ROLES = ['banker', 'humanist', 'inventor'] as const;
export type RenaissanceVillagerRole = (typeof RENAISSANCE_VILLAGER_ROLES)[number];

export const RENAISSANCE_VILLAGER_SHEETS: Readonly<Record<RenaissanceVillagerRole, string>> = Object.freeze({
  banker: '/assets/sprites/villagers/merchant.png',
  humanist: '/assets/sprites/villagers/elder.png',
  inventor: '/assets/sprites/villagers/mason.png',
});

export function isRenaissanceVillagerRole(role: unknown): role is RenaissanceVillagerRole {
  return (
    typeof role === 'string' &&
    (RENAISSANCE_VILLAGER_ROLES as readonly string[]).includes(role)
  );
}

export function getRenaissanceVillagerSheetUrl(role: string): string | null {
  if (!isRenaissanceVillagerRole(role)) {
    return null;
  }
  return RENAISSANCE_VILLAGER_SHEETS[role];
}

export const ALL_VILLAGER_ROLES = [
  ...VILLAGER_ROLES,
  ...BRONZE_VILLAGER_ROLES,
  ...IRON_VILLAGER_ROLES,
  ...CLASSICAL_VILLAGER_ROLES,
  ...MEDIEVAL_VILLAGER_ROLES,
  ...RENAISSANCE_VILLAGER_ROLES,
] as const;
export type AnyVillagerRole = (typeof ALL_VILLAGER_ROLES)[number];

export const VILLAGER_ROLES_BY_ERA: Readonly<Record<CivilizationEra, readonly AnyVillagerRole[]>> =
  (() => {
    const map: Partial<Record<CivilizationEra, readonly AnyVillagerRole[]>> = {};
    for (const era of CIVILIZATION_ERAS) {
      map[era] = [];
    }
    map.STONE_AGE = VILLAGER_ROLES;
    map.BRONZE_AGE = BRONZE_VILLAGER_ROLES;
    map.IRON_AGE = IRON_VILLAGER_ROLES;
    map.CLASSICAL = CLASSICAL_VILLAGER_ROLES;
    map.MEDIEVAL = MEDIEVAL_VILLAGER_ROLES;
    map.RENAISSANCE = RENAISSANCE_VILLAGER_ROLES;
    return Object.freeze(map as Record<CivilizationEra, readonly AnyVillagerRole[]>);
  })();

export function getVillagerRoleEra(role: unknown): CivilizationEra | null {
  if (isVillagerRole(role)) return 'STONE_AGE';
  if (isBronzeVillagerRole(role)) return 'BRONZE_AGE';
  if (isIronVillagerRole(role)) return 'IRON_AGE';
  if (isClassicalVillagerRole(role)) return 'CLASSICAL';
  if (isMedievalVillagerRole(role)) return 'MEDIEVAL';
  if (isRenaissanceVillagerRole(role)) return 'RENAISSANCE';
  return null;
}

export interface VillagerVisualSpec {
  readonly era: CivilizationEra;
  readonly role: AnyVillagerRole;
  readonly sheetUrl: string;
  readonly cssFilter?: string;
}

export const VILLAGER_VISUAL_REGISTRY: Readonly<
  Partial<Record<CivilizationEra, Readonly<Record<string, VillagerVisualSpec>>>>
> = Object.freeze({
  STONE_AGE: Object.freeze(
    Object.fromEntries(
      VILLAGER_ROLES.map((role) => [
        role,
        Object.freeze({
          era: 'STONE_AGE' as const,
          role,
          sheetUrl: `/assets/sprites/villagers/${role}.png`,
        }),
      ])
    )
  ),
  BRONZE_AGE: Object.freeze(
    Object.fromEntries(
      BRONZE_VILLAGER_ROLES.map((role) => [
        role,
        Object.freeze({
          era: 'BRONZE_AGE' as const,
          role,
          sheetUrl: BRONZE_VILLAGER_SHEETS[role],
        }),
      ])
    )
  ),
  IRON_AGE: Object.freeze(
    Object.fromEntries(
      IRON_VILLAGER_ROLES.map((role) => [
        role,
        Object.freeze({
          era: 'IRON_AGE' as const,
          role,
          sheetUrl: IRON_VILLAGER_SHEETS[role],
          cssFilter: 'hue-rotate(195deg) saturate(0.85) contrast(1.06)',
        }),
      ])
    )
  ),
  CLASSICAL: Object.freeze(
    Object.fromEntries(
      CLASSICAL_VILLAGER_ROLES.map((role) => [
        role,
        Object.freeze({
          era: 'CLASSICAL' as const,
          role,
          sheetUrl: CLASSICAL_VILLAGER_SHEETS[role],
          cssFilter: 'sepia(0.32) hue-rotate(-14deg) saturate(1.18) contrast(1.05)',
        }),
      ])
    )
  ),
  MEDIEVAL: Object.freeze(
    Object.fromEntries(
      MEDIEVAL_VILLAGER_ROLES.map((role) => [
        role,
        Object.freeze({
          era: 'MEDIEVAL' as const,
          role,
          sheetUrl: MEDIEVAL_VILLAGER_SHEETS[role],
          cssFilter: 'sepia(0.28) hue-rotate(15deg) saturate(1.12) contrast(1.08)',
        }),
      ])
    )
  ),
  RENAISSANCE: Object.freeze(
    Object.fromEntries(
      RENAISSANCE_VILLAGER_ROLES.map((role) => [
        role,
        Object.freeze({
          era: 'RENAISSANCE' as const,
          role,
          sheetUrl: RENAISSANCE_VILLAGER_SHEETS[role],
          cssFilter: 'sepia(0.18) hue-rotate(305deg) saturate(1.24) contrast(1.06)',
        }),
      ])
    )
  ),
});

export function getVillagerVisualSpec(
  eraOrRole: CivilizationEra | string,
  role?: string
): VillagerVisualSpec | null {
  if (role !== undefined) {
    const byEra = VILLAGER_VISUAL_REGISTRY[eraOrRole as CivilizationEra];
    if (byEra && byEra[role]) {
      return byEra[role];
    }
    const inferredEra = getVillagerRoleEra(role);
    return inferredEra ? VILLAGER_VISUAL_REGISTRY[inferredEra]?.[role] ?? null : null;
  }
  const inferredEra = getVillagerRoleEra(eraOrRole);
  if (!inferredEra) return null;
  return VILLAGER_VISUAL_REGISTRY[inferredEra]?.[eraOrRole] ?? null;
}

export function isAnyVillagerRole(role: unknown): role is AnyVillagerRole {
  return (
    isVillagerRole(role) ||
    isBronzeVillagerRole(role) ||
    isIronVillagerRole(role) ||
    isClassicalVillagerRole(role) ||
    isMedievalVillagerRole(role) ||
    isRenaissanceVillagerRole(role)
  );
}

export function getAnyVillagerSheetUrl(role: string): string | null {
  return (
    getVillagerVisualSpec(role)?.sheetUrl ??
    getVillagerSheetUrl(role) ??
    getBronzeVillagerSheetUrl(role) ??
    getIronVillagerSheetUrl(role) ??
    getClassicalVillagerSheetUrl(role) ??
    getMedievalVillagerSheetUrl(role) ??
    getRenaissanceVillagerSheetUrl(role)
  );
}

export function getVillagerAnimation(name: VillagerAnimationName): VillagerAnimationConfig {
  return VILLAGER_ANIMATIONS[name] ?? VILLAGER_ANIMATIONS.idle;
}

/**
 * Maps standard 4-way movement direction to villager sprite animation.
 *
 * NOTE: The native Tiny Dungeon villager atlas contains animations for:
 * row 0 (idle), row 1 (walk_down), row 2 (walk_right), and row 3 (walk_left).
 * No 'walk_up' frames exist in the asset sheet.
 * Therefore, direction 'up' strictly falls back to 'idle' (facing the viewer),
 * never to 'walk_down' or inverted sprite frames.
 */
export function getVillagerAnimationForDirection(
  direction: VillagerDirection,
  isMoving: boolean
): VillagerAnimationName {
  if (!isMoving) {
    return 'idle';
  }
  switch (direction) {
    case 'down':
      return 'walk_down';
    case 'right':
      return 'walk_right';
    case 'left':
      return 'walk_left';
    case 'up':
      // Intentional fallback: native asset lacks walk_up; face idle rather than walk_down
      return 'idle';
    default:
      return 'idle';
  }
}


export type TerrainTileKind = 'grass';

export interface TerrainTileSelection {
  readonly kind: TerrainTileKind;
  readonly pack: 'tiny-town';
  readonly tileIndex: 0 | 1 | 2;
  readonly sheetPath: string;
}

export type BuildingSpriteBand =
  | 'STONE'
  | 'BRONZE'
  | 'IRON'
  | 'CLASSICAL'
  | 'MEDIEVAL'
  | 'RENAISSANCE';

export interface LineSpriteResolution {
  readonly lineId: string;
  readonly bandId: BuildingSpriteBand;
  readonly slotKey: string;
  readonly spriteId: string;
  readonly fallbackSpriteId: string;
  readonly isPlaceholder: boolean;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly expectedLabelVi: string;
  readonly expectedLabelEn: string;
  readonly sprite: PixelSpriteMatrix | null;
}

export interface PlaceholderBuildingSkinSpec {
  readonly lineId: string;
  readonly bandId: BuildingSpriteBand;
  readonly slotKey: string;
  readonly levelRange: string;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly pixelSize: string;
  readonly expectedNameVi: string;
  readonly expectedNameEn: string;
  readonly fallbackSpriteId: string;
  readonly note: string;
}

interface LineBandSpriteConfig {
  readonly bandId: BuildingSpriteBand;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly slotKey: string;
  readonly spriteId: string;
  readonly isPlaceholder: boolean;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly expectedNameVi: string;
  readonly expectedNameEn: string;
  readonly constructionSourceId?: string;
  readonly constructionMode?: 'hand_drawn' | 'generated';
}

const UNIFIED_LINE_SPRITE_BANDS: Readonly<Record<string, readonly LineBandSpriteConfig[]>> = {
  line_provisions: [
    {
      bandId: 'STONE',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_provisions:STONE',
      spriteId: 'stone_line_provisions_l1_5',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Kho Lương Sàn',
      expectedNameEn: 'Stilt Granary',
      constructionMode: 'generated',
    },
    {
      bandId: 'BRONZE',
      minLevel: 6,
      maxLevel: 10,
      slotKey: 'line_provisions:BRONZE',
      spriteId: 'bronze_line_provisions_l6_10',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Kho Thóc Gạch Bùn',
      expectedNameEn: 'Stepped Mudbrick Granary',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 11,
      maxLevel: 15,
      slotKey: 'line_provisions:IRON',
      spriteId: 'iron_line_provisions_l11_15',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Kho cột đá',
      expectedNameEn: 'Pillared Storehouse',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 16,
      maxLevel: 22,
      slotKey: 'line_provisions:CLASSICAL',
      spriteId: 'classical_line_provisions_l16_22',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Kho Ngũ Cốc Horreum',
      expectedNameEn: 'Classical Horreum',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 23,
      maxLevel: 30,
      slotKey: 'line_provisions:MEDIEVAL',
      spriteId: 'iron_milestone_arch',
      isPlaceholder: true,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Kho Thóc Phong Kiến',
      expectedNameEn: 'Medieval Tithe Barn',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 31,
      maxLevel: 39,
      slotKey: 'line_provisions:RENAISSANCE',
      spriteId: 'iron_milestone_arch',
      isPlaceholder: true,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Kho Cảng Phục Hưng',
      expectedNameEn: 'Renaissance Merchant Warehouse',
      constructionMode: 'generated',
    },
  ],
  line_dwelling: [
    {
      bandId: 'STONE',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_dwelling:STONE',
      spriteId: 'stone_line_dwelling_l1_5',
      isPlaceholder: false,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Hang Trú Ẩn',
      expectedNameEn: 'Rock Shelter',
      constructionMode: 'generated',
    },
    {
      bandId: 'BRONZE',
      minLevel: 6,
      maxLevel: 10,
      slotKey: 'line_dwelling:BRONZE',
      spriteId: 'bronze_line_dwelling_l6_10',
      isPlaceholder: false,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Nhà Sân Trong Gạch Bùn',
      expectedNameEn: 'Courtyard Mudbrick House',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 11,
      maxLevel: 15,
      slotKey: 'line_dwelling:IRON',
      spriteId: 'iron_line_dwelling_l11_15',
      isPlaceholder: false,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Nhà Assyria',
      expectedNameEn: 'Assyrian House',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 16,
      maxLevel: 22,
      slotKey: 'line_dwelling:CLASSICAL',
      spriteId: 'classical_line_dwelling_l16_22',
      isPlaceholder: false,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Biệt Thự Cổ Đại',
      expectedNameEn: 'Classical Villa',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 23,
      maxLevel: 30,
      slotKey: 'line_dwelling:MEDIEVAL',
      spriteId: 'iron_quarry',
      isPlaceholder: true,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Trang Viên Trung Cổ',
      expectedNameEn: 'Medieval Manor House',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 31,
      maxLevel: 39,
      slotKey: 'line_dwelling:RENAISSANCE',
      spriteId: 'iron_quarry',
      isPlaceholder: true,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Dinh Thự Phục Hưng',
      expectedNameEn: 'Renaissance Palazzo',
      constructionMode: 'generated',
    },
  ],
  line_wisdom: [
    {
      bandId: 'STONE',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_wisdom:STONE',
      spriteId: 'stone_line_wisdom_l1_5',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Lều Trưởng Lão',
      expectedNameEn: "Elder's Hut",
      constructionMode: 'generated',
    },
    {
      bandId: 'BRONZE',
      minLevel: 6,
      maxLevel: 10,
      slotKey: 'line_wisdom:BRONZE',
      spriteId: 'bronze_line_wisdom_l6_10',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Nhà Bảng Đất Sét (Edubba)',
      expectedNameEn: 'Edubba Tablet House',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 11,
      maxLevel: 15,
      slotKey: 'line_wisdom:IRON',
      spriteId: 'iron_line_wisdom_l11_15',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Thư viện bảng đất sét',
      expectedNameEn: 'Tablet Library',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 16,
      maxLevel: 22,
      slotKey: 'line_wisdom:CLASSICAL',
      spriteId: 'classical_line_wisdom_l16_22',
      isPlaceholder: false,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Đại Thư Viện Cổ Đại',
      expectedNameEn: 'Classical Great Library',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 23,
      maxLevel: 30,
      slotKey: 'line_wisdom:MEDIEVAL',
      spriteId: 'iron_milestone_arch',
      isPlaceholder: true,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Tu Viện Chép Sách',
      expectedNameEn: 'Medieval Scriptorium',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 31,
      maxLevel: 39,
      slotKey: 'line_wisdom:RENAISSANCE',
      spriteId: 'iron_milestone_arch',
      isPlaceholder: true,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Thư Viện Nhân Văn Phục Hưng',
      expectedNameEn: 'Renaissance Humanist Library',
      constructionMode: 'generated',
    },
  ],
  line_hearth: [
    {
      bandId: 'STONE',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_hearth:STONE',
      spriteId: 'stone_line_hearth_l1_5',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Bếp Lửa Trại',
      expectedNameEn: 'Campfire',
    },
    {
      bandId: 'BRONZE',
      minLevel: 6,
      maxLevel: 10,
      slotKey: 'line_hearth:BRONZE',
      spriteId: 'bronze_line_hearth_l6_10',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Lò Gốm Gạch Bùn',
      expectedNameEn: 'Domed Mudbrick Kiln',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 11,
      maxLevel: 15,
      slotKey: 'line_hearth:IRON',
      spriteId: 'iron_line_hearth_l11_15',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Lò luyện sắt',
      expectedNameEn: 'Bloomery Furnace',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 16,
      maxLevel: 22,
      slotKey: 'line_hearth:CLASSICAL',
      spriteId: 'classical_line_hearth_l16_22',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Đài Lửa Thiêng Cổ Đại',
      expectedNameEn: 'Classical Brazier Shrine',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 23,
      maxLevel: 30,
      slotKey: 'line_hearth:MEDIEVAL',
      spriteId: 'stone_age_campfire',
      isPlaceholder: true,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Lò Bễ Trung Cổ',
      expectedNameEn: 'Medieval Forge Hearth',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 31,
      maxLevel: 39,
      slotKey: 'line_hearth:RENAISSANCE',
      spriteId: 'stone_age_campfire',
      isPlaceholder: true,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Lò Nung Thủy Tinh Phục Hưng',
      expectedNameEn: 'Renaissance Glassworks Furnace',
      constructionMode: 'generated',
    },
  ],
  line_monument: [
    {
      bandId: 'STONE',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_monument:STONE',
      spriteId: 'stone_line_monument_l1_5',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Đá Dựng',
      expectedNameEn: 'Standing Stone',
      constructionMode: 'generated',
    },
    {
      bandId: 'BRONZE',
      minLevel: 6,
      maxLevel: 10,
      slotKey: 'line_monument:BRONZE',
      spriteId: 'bronze_line_monument_l6_10',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Bia luật',
      expectedNameEn: 'Law Stele',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 11,
      maxLevel: 15,
      slotKey: 'line_monument:IRON',
      spriteId: 'iron_line_monument_l11_15',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Tháp bia đen',
      expectedNameEn: 'Black Obelisk',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 16,
      maxLevel: 22,
      slotKey: 'line_monument:CLASSICAL',
      spriteId: 'classical_line_monument_l16_22',
      isPlaceholder: false,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Cột Chiến Thắng Cổ Đại',
      expectedNameEn: 'Classical Victory Column',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 23,
      maxLevel: 30,
      slotKey: 'line_monument:MEDIEVAL',
      spriteId: 'stone_age_totem',
      isPlaceholder: true,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Tháp Chuông Trung Cổ',
      expectedNameEn: 'Medieval Belfry Pillar',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 31,
      maxLevel: 39,
      slotKey: 'line_monument:RENAISSANCE',
      spriteId: 'stone_age_totem',
      isPlaceholder: true,
      footprint: { width: 1, height: 1 },
      expectedNameVi: 'Tượng Đài Đồng Phục Hưng',
      expectedNameEn: 'Renaissance Civic Sculpture',
      constructionMode: 'generated',
    },
  ],
  line_survey: [
    {
      bandId: 'BRONZE',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_survey:BRONZE',
      spriteId: 'bronze_line_survey_l1_5',
      isPlaceholder: false,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Kho đo đạc đất',
      expectedNameEn: 'Land Archive',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 6,
      maxLevel: 10,
      slotKey: 'line_survey:IRON',
      spriteId: 'iron_line_survey_l6_10',
      isPlaceholder: false,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Tháp canh biên giới',
      expectedNameEn: 'Frontier Watchtower',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 11,
      maxLevel: 17,
      slotKey: 'line_survey:CLASSICAL',
      spriteId: 'classical_line_survey_l11_17',
      isPlaceholder: false,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Tháp Hải Đăng Cổ Đại',
      expectedNameEn: 'Classical Pharos Beacon',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 18,
      maxLevel: 25,
      slotKey: 'line_survey:MEDIEVAL',
      spriteId: 'bronze_scribe_hall',
      isPlaceholder: true,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Phủ Địa Chính Trung Cổ',
      expectedNameEn: 'Medieval Reeve Chancery',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 26,
      maxLevel: 34,
      slotKey: 'line_survey:RENAISSANCE',
      spriteId: 'bronze_scribe_hall',
      isPlaceholder: true,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Sở Trắc Địa Phục Hưng',
      expectedNameEn: 'Renaissance Cartography Hall',
      constructionMode: 'generated',
    },
  ],
  line_workshop: [
    {
      bandId: 'BRONZE',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_workshop:BRONZE',
      spriteId: 'bronze_line_workshop_l1_5',
      isPlaceholder: false,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Xưởng Đúc & Gốm Đồng',
      expectedNameEn: 'Bronze Foundry Yard',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 6,
      maxLevel: 10,
      slotKey: 'line_workshop:IRON',
      spriteId: 'iron_line_workshop_l6_10',
      isPlaceholder: false,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Lò rèn sắt',
      expectedNameEn: "Ironsmith's Forge",
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 11,
      maxLevel: 17,
      slotKey: 'line_workshop:CLASSICAL',
      spriteId: 'classical_line_workshop_l11_17',
      isPlaceholder: false,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Xưởng Rèn & Đá Cổ Đại',
      expectedNameEn: 'Classical Stone & Forge Yard',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 18,
      maxLevel: 25,
      slotKey: 'line_workshop:MEDIEVAL',
      spriteId: 'iron_foundry',
      isPlaceholder: true,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Xưởng Thợ Cả Trung Cổ',
      expectedNameEn: 'Medieval Masterwright Guild',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 26,
      maxLevel: 34,
      slotKey: 'line_workshop:RENAISSANCE',
      spriteId: 'iron_foundry',
      isPlaceholder: true,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Công Xưởng Sáng Chế Phục Hưng',
      expectedNameEn: "Renaissance Inventor's Bottega",
      constructionMode: 'generated',
    },
  ],
  line_council: [
    {
      bandId: 'BRONZE',
      minLevel: 1,
      maxLevel: 1,
      slotKey: 'line_council:BRONZE',
      spriteId: 'bronze_line_council_l1',
      isPlaceholder: false,
      footprint: { width: 4, height: 3 },
      expectedNameVi: 'Điện Hội Đồng Thành Quách',
      expectedNameEn: 'Citadel Council Hall',
      constructionMode: 'generated',
    },
    {
      bandId: 'IRON',
      minLevel: 2,
      maxLevel: 2,
      slotKey: 'line_council:IRON',
      spriteId: 'iron_line_council_l2',
      isPlaceholder: false,
      footprint: { width: 4, height: 3 },
      expectedNameVi: 'Cổng cung điện',
      expectedNameEn: 'Palace Gate',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 3,
      maxLevel: 3,
      slotKey: 'line_council:CLASSICAL',
      spriteId: 'classical_line_council_l3',
      isPlaceholder: false,
      footprint: { width: 4, height: 3 },
      expectedNameVi: 'Nguyên Lão Viện Cổ Đại',
      expectedNameEn: 'Classical Curia',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 4,
      maxLevel: 4,
      slotKey: 'line_council:MEDIEVAL',
      spriteId: 'iron_senate',
      isPlaceholder: true,
      footprint: { width: 4, height: 3 },
      expectedNameVi: 'Hội Đồng Lãnh Chúa',
      expectedNameEn: 'Medieval Royal Council',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 5,
      maxLevel: 5,
      slotKey: 'line_council:RENAISSANCE',
      spriteId: 'iron_senate',
      isPlaceholder: true,
      footprint: { width: 4, height: 3 },
      expectedNameVi: 'Tòa Thị Chính Phục Hưng',
      expectedNameEn: 'Renaissance Palazzo Vecchio',
      constructionMode: 'generated',
    },
  ],
  line_aqueduct: [
    {
      bandId: 'IRON',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_aqueduct:IRON',
      spriteId: 'iron_aqueduct',
      isPlaceholder: false,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Cầu máng đá',
      expectedNameEn: 'Limestone Aqueduct',
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 6,
      maxLevel: 12,
      slotKey: 'line_aqueduct:CLASSICAL',
      spriteId: 'classical_line_aqueduct_l6_12',
      isPlaceholder: false,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Đại Cầu Dẫn Nước Cổ Đại',
      expectedNameEn: 'Classical Grand Aqueduct',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 13,
      maxLevel: 20,
      slotKey: 'line_aqueduct:MEDIEVAL',
      spriteId: 'iron_aqueduct',
      isPlaceholder: true,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Kênh Đào & Cổng Đá',
      expectedNameEn: 'Medieval Stone Canal',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 21,
      maxLevel: 29,
      slotKey: 'line_aqueduct:RENAISSANCE',
      spriteId: 'iron_aqueduct',
      isPlaceholder: true,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Kênh Vòm Phục Hưng',
      expectedNameEn: 'Renaissance Grand Canal',
      constructionMode: 'generated',
    },
  ],
  line_guildhouse: [
    {
      bandId: 'IRON',
      minLevel: 1,
      maxLevel: 5,
      slotKey: 'line_guildhouse:IRON',
      spriteId: 'iron_guildhouse',
      isPlaceholder: false,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Sảnh thương nhân',
      expectedNameEn: "Merchants' Hall",
      constructionMode: 'generated',
    },
    {
      bandId: 'CLASSICAL',
      minLevel: 6,
      maxLevel: 12,
      slotKey: 'line_guildhouse:CLASSICAL',
      spriteId: 'classical_line_guildhouse_l6_12',
      isPlaceholder: false,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Đại Sảnh Diễn Đàn Cổ Đại',
      expectedNameEn: 'Classical Forum Collegium',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 13,
      maxLevel: 20,
      slotKey: 'line_guildhouse:MEDIEVAL',
      spriteId: 'iron_guildhouse',
      isPlaceholder: true,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Thương Hội Phường Trung Cổ',
      expectedNameEn: 'Medieval Charter Guildhall',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 21,
      maxLevel: 29,
      slotKey: 'line_guildhouse:RENAISSANCE',
      spriteId: 'iron_guildhouse',
      isPlaceholder: true,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Ngân Hàng & Thương Hội Phục Hưng',
      expectedNameEn: 'Renaissance Merchant Exchange',
      constructionMode: 'generated',
    },
  ],
  line_amphitheater: [
    {
      bandId: 'CLASSICAL',
      minLevel: 1,
      maxLevel: 7,
      slotKey: 'line_amphitheater:CLASSICAL',
      spriteId: 'classical_line_amphitheater_l1_7',
      isPlaceholder: false,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Đấu Trường Cổ',
      expectedNameEn: 'Classical Amphitheater',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 8,
      maxLevel: 15,
      slotKey: 'line_amphitheater:MEDIEVAL',
      spriteId: 'bronze_scribe_hall',
      isPlaceholder: true,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Sân Đấu Kỵ Sĩ',
      expectedNameEn: 'Medieval Tournament Yard',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 16,
      maxLevel: 24,
      slotKey: 'line_amphitheater:RENAISSANCE',
      spriteId: 'bronze_scribe_hall',
      isPlaceholder: true,
      footprint: { width: 2, height: 3 },
      expectedNameVi: 'Nhà Hát Opera Phục Hưng',
      expectedNameEn: 'Renaissance Grand Theater',
      constructionMode: 'generated',
    },
  ],
  line_academy: [
    {
      bandId: 'CLASSICAL',
      minLevel: 1,
      maxLevel: 7,
      slotKey: 'line_academy:CLASSICAL',
      spriteId: 'classical_line_academy_l1_7',
      isPlaceholder: false,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Học Viện Cổ Điển',
      expectedNameEn: 'Classical Academy',
      constructionMode: 'generated',
    },
    {
      bandId: 'MEDIEVAL',
      minLevel: 8,
      maxLevel: 15,
      slotKey: 'line_academy:MEDIEVAL',
      spriteId: 'iron_foundry',
      isPlaceholder: true,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Tu Viện Thư Viện',
      expectedNameEn: 'Medieval Abbey College',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 16,
      maxLevel: 24,
      slotKey: 'line_academy:RENAISSANCE',
      spriteId: 'iron_foundry',
      isPlaceholder: true,
      footprint: { width: 3, height: 2 },
      expectedNameVi: 'Đại Học Phục Hưng',
      expectedNameEn: 'Renaissance University',
      constructionMode: 'generated',
    },
  ],
  line_windmill: [
    {
      bandId: 'MEDIEVAL',
      minLevel: 1,
      maxLevel: 8,
      slotKey: 'line_windmill:MEDIEVAL',
      spriteId: 'iron_milestone_arch',
      isPlaceholder: true,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Cối Xay Gió Trung Cổ',
      expectedNameEn: 'Medieval Windmill',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 9,
      maxLevel: 17,
      slotKey: 'line_windmill:RENAISSANCE',
      spriteId: 'iron_milestone_arch',
      isPlaceholder: true,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Xưởng Gió Phục Hưng',
      expectedNameEn: 'Renaissance Hydraulic Mill',
      constructionMode: 'generated',
    },
  ],
  line_keep: [
    {
      bandId: 'MEDIEVAL',
      minLevel: 1,
      maxLevel: 8,
      slotKey: 'line_keep:MEDIEVAL',
      spriteId: 'iron_guildhouse',
      isPlaceholder: true,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Thành Trì Trung Cổ',
      expectedNameEn: 'Medieval Keep',
      constructionMode: 'generated',
    },
    {
      bandId: 'RENAISSANCE',
      minLevel: 9,
      maxLevel: 17,
      slotKey: 'line_keep:RENAISSANCE',
      spriteId: 'iron_guildhouse',
      isPlaceholder: true,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Pháo Đài Sao Phục Hưng',
      expectedNameEn: 'Renaissance Star Bastion',
      constructionMode: 'generated',
    },
  ],
  line_printing_press: [
    {
      bandId: 'RENAISSANCE',
      minLevel: 1,
      maxLevel: 9,
      slotKey: 'line_printing_press:RENAISSANCE',
      spriteId: 'iron_milestone_arch',
      isPlaceholder: true,
      footprint: { width: 2, height: 2 },
      expectedNameVi: 'Nhà In Phục Hưng',
      expectedNameEn: 'Renaissance Printing Press',
      constructionMode: 'generated',
    },
  ],
  line_observatory: [
    {
      bandId: 'RENAISSANCE',
      minLevel: 1,
      maxLevel: 9,
      slotKey: 'line_observatory:RENAISSANCE',
      spriteId: 'iron_guildhouse',
      isPlaceholder: true,
      footprint: { width: 3, height: 3 },
      expectedNameVi: 'Đài Thiên Văn Phục Hưng',
      expectedNameEn: 'Renaissance Observatory',
      constructionMode: 'generated',
    },
  ],
};

/**
 * Documented manifest of the remaining placeholder skin slots awaiting dedicated pixel art
 * (Medieval 14 + Renaissance 16 = 30; see docs/ERA_ASSET_PLAN.md). Each fallback guarantees 1:1 footprint match.
 */
export const PLACEHOLDER_BUILDING_SKINS: readonly PlaceholderBuildingSkinSpec[] = Object.freeze(
  Object.entries(UNIFIED_LINE_SPRITE_BANDS).flatMap(([lineId, bands]) =>
    bands
      .filter((b) => b.isPlaceholder)
      .map((b) => ({
        lineId,
        bandId: b.bandId,
        slotKey: b.slotKey,
        levelRange: `Lv.${b.minLevel}–${b.maxLevel}`,
        footprint: b.footprint,
        pixelSize: `${b.footprint.width * 16}×${b.footprint.height * 16}`,
        expectedNameVi: b.expectedNameVi,
        expectedNameEn: b.expectedNameEn,
        fallbackSpriteId: b.spriteId,
        note: `Temporary same-footprint fallback (${b.spriteId}) until dedicated pixel art is delivered.`,
      }))
  )
);

function lookupRawSpriteMatrix(spriteId: string): PixelSpriteMatrix | null {
  return (
    STONE_STARDEW_SPRITE_DATA[spriteId] ??
    BRONZE_STARDEW_SPRITE_DATA[spriteId] ??
    IRON_STARDEW_SPRITE_DATA[spriteId] ??
    CLASSICAL_STARDEW_SPRITE_DATA[spriteId] ??
    BATCH1_SPRITE_DATA[spriteId] ??
    STONE_AGE_SPRITE_DATA[spriteId] ??
    BRONZE_AGE_SPRITE_DATA[spriteId] ??
    IRON_AGE_SPRITE_DATA[spriteId] ??
    null
  );
}

function findLineBandConfig(lineId: string, level = 1): LineBandSpriteConfig | null {
  const bands = UNIFIED_LINE_SPRITE_BANDS[lineId];
  if (!bands || bands.length === 0) return null;
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  return (
    bands.find((b) => safeLevel >= b.minLevel && safeLevel <= b.maxLevel) ??
    bands[bands.length - 1] ??
    bands[0]
  );
}

/**
 * Single-point resolver mapping `(lineId, level)` to its SkinBand sprite metadata & pixel matrix.
 */
export function getBuildingSpriteForLine(
  lineId: string,
  level = 1
): LineSpriteResolution | null {
  if (typeof lineId !== 'string' || lineId.length === 0) {
    return null;
  }
  const band = findLineBandConfig(lineId, level);
  if (!band) {
    return null;
  }
  return {
    lineId,
    bandId: band.bandId,
    slotKey: band.slotKey,
    spriteId: band.spriteId,
    fallbackSpriteId: band.spriteId,
    isPlaceholder: band.isPlaceholder,
    footprint: band.footprint,
    expectedLabelVi: band.expectedNameVi,
    expectedLabelEn: band.expectedNameEn,
    sprite: lookupRawSpriteMatrix(band.spriteId),
  };
}

/**
 * Lists all SkinBand sprite resolutions for a given unified line ID (used by SpriteGallery & audits).
 */
export function getAllBuildingSpritesForLine(lineId: string): readonly LineSpriteResolution[] {
  const bands = UNIFIED_LINE_SPRITE_BANDS[lineId];
  if (!bands) return [];
  return bands.map((band) => ({
    lineId,
    bandId: band.bandId,
    slotKey: band.slotKey,
    spriteId: band.spriteId,
    fallbackSpriteId: band.spriteId,
    isPlaceholder: band.isPlaceholder,
    footprint: band.footprint,
    expectedLabelVi: band.expectedNameVi,
    expectedLabelEn: band.expectedNameEn,
    sprite: lookupRawSpriteMatrix(band.spriteId),
  }));
}

/**
 * Safely returns the pixel-art sprite matrix for either a unified line ID (level-aware)
 * or a direct legacy sprite matrix ID (Stone/Bronze/Iron).
 */
export function getBuildingSprite(buildingId: string, level = 1): PixelSpriteMatrix | null {
  if (typeof buildingId !== 'string' || buildingId.length === 0) {
    return null;
  }
  const resolved = getBuildingSpriteForLine(buildingId, level);
  if (resolved?.sprite) {
    return resolved.sprite;
  }
  return lookupRawSpriteMatrix(buildingId);
}

export const BRONZE_AGE_BUILDING_IDS: readonly string[] = Object.freeze(
  Object.keys(BRONZE_AGE_SPRITE_DATA)
);

export const IRON_AGE_BUILDING_IDS: readonly string[] = Object.freeze(
  Object.keys(IRON_AGE_SPRITE_DATA)
);

/**
 * Isolated asset lookup for Milestone 5G Bronze Age building sprites.
 */
export function getBronzeBuildingSprite(buildingId: string): PixelSpriteMatrix | null {
  if (typeof buildingId !== 'string' || buildingId.length === 0) {
    return null;
  }
  return BRONZE_AGE_SPRITE_DATA[buildingId] ?? null;
}

/**
 * Asset lookup for Iron Age building sprites (Milestone 5C-3).
 */
export function getIronBuildingSprite(buildingId: string): PixelSpriteMatrix | null {
  if (typeof buildingId !== 'string' || buildingId.length === 0) {
    return null;
  }
  return IRON_AGE_SPRITE_DATA[buildingId] ?? null;
}

/**
 * Asset lookup for Milestone 5G Bronze Age 4-stage construction sprites.
 */
export function getBronzeConstructionSprite(
  buildingId: string,
  stageIndexOrRemaining: number,
  totalSeconds?: number
): PixelSpriteMatrix | null {
  if (typeof buildingId !== 'string' || buildingId.length === 0) {
    return null;
  }
  const stages = BRONZE_CONSTRUCTION_SPRITE_STAGES[buildingId];
  if (!stages || stages.length === 0) {
    return null;
  }
  let stageIndex: number;
  if (typeof totalSeconds === 'number' && Number.isFinite(totalSeconds) && totalSeconds > 0) {
    stageIndex = getConstructionStageIndex(stageIndexOrRemaining, totalSeconds);
  } else {
    const rawIdx = Number.isFinite(stageIndexOrRemaining) ? Math.floor(stageIndexOrRemaining) : 0;
    stageIndex = Math.max(0, Math.min(stages.length - 1, rawIdx));
  }
  return stages[stageIndex] ?? stages[0] ?? null;
}

/**
 * Asset lookup for Milestone 5C-3 Iron Age 4-stage construction sprites.
 */
export function getIronConstructionSprite(
  buildingId: string,
  stageIndexOrRemaining: number,
  totalSeconds?: number
): PixelSpriteMatrix | null {
  if (typeof buildingId !== 'string' || buildingId.length === 0) {
    return null;
  }
  const stages = IRON_CONSTRUCTION_SPRITE_STAGES[buildingId];
  if (!stages || stages.length === 0) {
    return null;
  }
  let stageIndex: number;
  if (typeof totalSeconds === 'number' && Number.isFinite(totalSeconds) && totalSeconds > 0) {
    stageIndex = getConstructionStageIndex(stageIndexOrRemaining, totalSeconds);
  } else {
    const rawIdx = Number.isFinite(stageIndexOrRemaining) ? Math.floor(stageIndexOrRemaining) : 0;
    stageIndex = Math.max(0, Math.min(stages.length - 1, rawIdx));
  }
  return stages[stageIndex] ?? stages[0] ?? null;
}

const generatedConstructionCache = new Map<
  string,
  readonly [PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix]
>();

/**
 * Returns memoized auto-generated 4-stage construction matrices for a given base sprite.
 */
export function getGeneratedConstructionStages(
  baseSprite: PixelSpriteMatrix,
  explicitFootprint?: { readonly width: number; readonly height: number }
): readonly [PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix] {
  const footprint = explicitFootprint ?? {
    width: Math.max(1, Math.round(baseSprite.width / 16)),
    height: Math.max(1, Math.round((baseSprite.height - (baseSprite.overflowTop ?? 0)) / 16)),
  };
  const cacheKey = `${baseSprite.id}:${footprint.width}x${footprint.height}:${baseSprite.overflowTop ?? 0}:${baseSprite.palette ?? 'tiny_town'}`;
  const cached = generatedConstructionCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const generated = generateConstructionStages(baseSprite, { footprint });
  generatedConstructionCache.set(cacheKey, generated);
  return generated;
}

export interface BandConstructionDescriptor {
  readonly lineId: string;
  readonly bandId: BuildingSpriteBand;
  readonly slotKey: string;
  readonly spriteId: string;
  readonly isPlaceholder: boolean;
  readonly mode: 'generated' | 'hand_drawn' | 'instant';
  readonly constructionSourceId?: string;
  readonly stages:
    | readonly [PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix]
    | null;
}

function getHandDrawnStagesById(
  sourceId: string
): readonly [PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix] | null {
  const raw =
    CONSTRUCTION_SPRITE_STAGES[sourceId] ??
    BRONZE_CONSTRUCTION_SPRITE_STAGES[sourceId] ??
    IRON_CONSTRUCTION_SPRITE_STAGES[sourceId];
  if (!raw || raw.length < 4) return null;
  return [raw[0], raw[1], raw[2], raw[3]];
}

/**
 * Resolves full construction descriptor (generated vs hand-drawn vs instant) across all 65 SkinBands.
 */
export function listBandConstructionDescriptors(): readonly BandConstructionDescriptor[] {
  const descriptors: BandConstructionDescriptor[] = [];
  for (const [lineId, bands] of Object.entries(UNIFIED_LINE_SPRITE_BANDS)) {
    for (const band of bands) {
      if (band.constructionMode === 'generated') {
        const baseSprite = lookupRawSpriteMatrix(band.spriteId);
        descriptors.push({
          lineId,
          bandId: band.bandId,
          slotKey: band.slotKey,
          spriteId: band.spriteId,
          isPlaceholder: band.isPlaceholder,
          mode: 'generated',
          stages: baseSprite ? getGeneratedConstructionStages(baseSprite, band.footprint) : null,
        });
      } else if (band.constructionSourceId) {
        descriptors.push({
          lineId,
          bandId: band.bandId,
          slotKey: band.slotKey,
          spriteId: band.spriteId,
          isPlaceholder: band.isPlaceholder,
          mode: 'hand_drawn',
          constructionSourceId: band.constructionSourceId,
          stages: getHandDrawnStagesById(band.constructionSourceId),
        });
      } else {
        descriptors.push({
          lineId,
          bandId: band.bandId,
          slotKey: band.slotKey,
          spriteId: band.spriteId,
          isPlaceholder: band.isPlaceholder,
          mode: 'instant',
          stages: null,
        });
      }
    }
  }
  return descriptors;
}

/**
 * Unified 4-stage construction sprite resolver across unified line IDs and legacy IDs.
 */
export function getConstructionSprite(
  buildingId: string,
  remaining: number,
  total: number,
  level = 1
): PixelSpriteMatrix | null {
  if (typeof buildingId !== 'string' || buildingId.length === 0) {
    return null;
  }
  const band = findLineBandConfig(buildingId, level);
  if (band) {
    if (band.constructionMode === 'generated') {
      const baseSprite = lookupRawSpriteMatrix(band.spriteId);
      if (!baseSprite) {
        return null;
      }
      const stages = getGeneratedConstructionStages(baseSprite, band.footprint);
      const stageIndex = getConstructionStageIndex(remaining, total);
      return stages[stageIndex] ?? stages[0] ?? null;
    }
    const lookupId = band.constructionSourceId;
    if (!lookupId) {
      return null;
    }
    return (
      getStoneConstructionSprite(lookupId, remaining, total) ??
      getBronzeConstructionSprite(lookupId, remaining, total) ??
      getIronConstructionSprite(lookupId, remaining, total)
    );
  }

  const handDrawn =
    getStoneConstructionSprite(buildingId, remaining, total) ??
    getBronzeConstructionSprite(buildingId, remaining, total) ??
    getIronConstructionSprite(buildingId, remaining, total);
  if (handDrawn) {
    return handDrawn;
  }

  const directBatch1 = BATCH1_SPRITE_DATA[buildingId];
  if (directBatch1) {
    const stages = getGeneratedConstructionStages(directBatch1);
    const stageIndex = getConstructionStageIndex(remaining, total);
    return stages[stageIndex] ?? stages[0] ?? null;
  }

  return null;
}

/**
 * Deterministic coordinate hash picking Tiny Town grass variations:
 * - Tile 0 (~74%): plain grass
 * - Tile 1 (~21%): tufted grass
 * - Tile 2 (~5%): wildflowers (deliberately sparse relative to grass)
 */
export function getTerrainTile(
  kind: TerrainTileKind | string,
  x: number,
  y: number
): TerrainTileSelection {
  const ix = Number.isFinite(x) ? x | 0 : 0;
  const iy = Number.isFinite(y) ? y | 0 : 0;

  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177) | 0;
  h = (h ^ (h >>> 16)) >>> 0;

  const roll = h % 100;
  let tileIndex: 0 | 1 | 2 = REUSED_TINY_TOWN_TILES.GRASS_PLAIN as 0;
  if (roll >= 95) {
    tileIndex = REUSED_TINY_TOWN_TILES.GRASS_FLOWERS as 2;
  } else if (roll >= 74) {
    tileIndex = REUSED_TINY_TOWN_TILES.GRASS_TUFTS as 1;
  }

  return {
    kind: kind === 'grass' ? 'grass' : 'grass',
    pack: 'tiny-town',
    tileIndex,
    sheetPath: TINY_TOWN_SHEET_PATH,
  };
}

/**
 * Safe visual resolver wrapping `getCellDecor` with finite-number guard.
 * Returns null if coordinates are non-finite.
 */
export function getCellDecorVisual(
  x: number,
  y: number,
  isUnlocked: boolean,
  seed = TERRAIN_DECOR_SEED,
  isCellUnlockedFn?: (cx: number, cy: number) => boolean
): CellDecor | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return getCellDecor(Math.trunc(x), Math.trunc(y), Boolean(isUnlocked), seed, isCellUnlockedFn);
}

export interface RenderBuildingSpriteOptions {
  width?: number;
  height?: number;
  className?: string;
  title?: string;
  ariaLabel?: string;
}

/**
 * Convenience helper rendering <PixelSprite /> for a known building ID,
 * or null when fallback to Lucide icons should be used.
 */
export function renderBuildingSprite(
  buildingId: string,
  options: RenderBuildingSpriteOptions = {}
): React.ReactNode | null {
  const sprite = getBuildingSprite(buildingId);
  if (!sprite) return null;

  return React.createElement(PixelSprite, {
    sprite,
    width: options.width ?? sprite.width,
    height: options.height ?? sprite.height,
    className: options.className,
    title: options.title,
    ariaLabel: options.ariaLabel,
  });
}
