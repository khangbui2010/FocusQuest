import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { UNIFIED_BUILDING_LINES } from '../../../core/civilization/buildingCatalog.ts';
import {
  BUILDING_PALETTE_V2,
  REUSED_TINY_TOWN_TILES,
  STONE_AGE_SPRITE_DATA,
  TINY_TOWN_PALETTE,
} from './spriteData.ts';
import {
  BATCH1_SPRITE_DATA,
  BRONZE_AGE_BUILDING_IDS,
  BRONZE_CONSTRUCTION_SPRITE_STAGES,
  BRONZE_STARDEW_SPRITE_DATA,
  BRONZE_VILLAGER_ROLES,
  CLASSICAL_STARDEW_SPRITE_DATA,
  MEDIEVAL_STARDEW_SPRITE_DATA,
  RENAISSANCE_STARDEW_SPRITE_DATA,
  CLASSICAL_VILLAGER_ROLES,
  MEDIEVAL_VILLAGER_ROLES,
  RENAISSANCE_VILLAGER_ROLES,
  INDUSTRIAL_VILLAGER_ROLES,
  CLOCK_TILE_INDEX,
  CONSTRUCTION_SPRITE_STAGES,
  IRON_STARDEW_SPRITE_DATA,
  STONE_STARDEW_SPRITE_DATA,
  ClockTileIcon,
  EraToolTileIcon,
  PLACEHOLDER_BUILDING_SKINS,
  PixelSprite,
  TileImage,
  VILLAGER_ANIMATIONS,
  VILLAGER_CELL_PX,
  VILLAGER_ROLES,
  VILLAGER_SHEET_COLUMNS,
  VillagerAnimationName,
  VillagerSprite,
  getAllBuildingSpritesForLine,
  getBronzeBuildingSprite,
  getBronzeVillagerSheetUrl,
  getBuildingSprite,
  getTerrainTile,
  getVillagerVisualSpec,
} from './spriteRegistry.ts';
import {
  PATH_BITMASK_VARIANTS,
  PATH_CONN_E,
  PATH_CONN_N,
  PATH_CONN_S,
  PATH_CONN_W,
  computeEffectiveRailPathsForPreview,
} from '../../../core/civilization/pathRules.ts';
import {
  PATH_ERA_THEMES,
  PATH_VISUAL_ERAS,
  PathVisualEra,
  getAllPathSpritesForEra,
  getPathSpriteSpec,
} from './pathSprites.ts';
import type { ToolKind } from './constructionTools.ts';
import {
  TERRAIN_DECOR_SEED,
  CANOPY_GROVE_2X2_GREEN,
  CANOPY_GROVE_2X2_ORANGE,
  CANOPY_CROSS_B_GREEN,
  CANOPY_CROSS_B_ORANGE,
  TALL_TREE_1X2_GREEN,
  TALL_TREE_1X2_ORANGE,
  LOCKED_FOREST_DARKEN_OPACITY,
  LOCKED_TREE_DARKEN_FACTOR,
  getCellDecor,
} from './terrainDecor.ts';
import { TerrainCellLayers } from './TerrainCellLayers.tsx';
import { TerrainBitmapCanvas } from './TerrainBitmapCanvas.tsx';
import { StatsBarChart, StatsBarDatum } from '../StatsBarChart.tsx';

const GALLERY_16X11_IS_UNLOCKED = (cx: number, cy: number): boolean =>
  cx < -8 || cx >= 8 || cy < -8 || cy >= 3;
import { useTranslation } from '../../../i18n/I18nContext.tsx';
import {
  aggregateDayStats,
  aggregateMonthStats,
  aggregateYearStats,
} from '../../../core/stats/statsAggregator.ts';
import { buildSimulatedDailyStats } from '../../services/extensionClient.ts';

const PREVIEW_ANCHOR_DATE = '2026-11-17';
const PREVIEW_SIM_STATS = buildSimulatedDailyStats(PREVIEW_ANCHOR_DATE);
const PREVIEW_DAY = aggregateDayStats(PREVIEW_SIM_STATS, PREVIEW_ANCHOR_DATE);
const PREVIEW_MONTH = aggregateMonthStats(PREVIEW_SIM_STATS, '2026-11');
const PREVIEW_YEAR = aggregateYearStats(PREVIEW_SIM_STATS, '2026');

const PREVIEW_7_BARS: StatsBarDatum[] = PREVIEW_DAY.trend7Days.map((d) => ({
  key: d.dateISO,
  label: d.dateISO,
  axisLabel: d.dateISO.slice(5),
  value: d.focusMinutes,
  sessions: d.sessions,
  isCurrent: d.dateISO === PREVIEW_ANCHOR_DATE,
}));

const PREVIEW_30_BARS: StatsBarDatum[] = PREVIEW_MONTH.days.map((d) => ({
  key: d.dateISO,
  label: d.dateISO,
  axisLabel: `${d.dayNumber}`,
  value: d.focusMinutes,
  sessions: d.sessions,
  isCurrent: d.dateISO === PREVIEW_ANCHOR_DATE,
}));

const PREVIEW_12_BARS: StatsBarDatum[] = PREVIEW_YEAR.months.map((m) => ({
  key: m.monthKey,
  label: m.monthKey,
  axisLabel: `${m.monthNumber}`,
  value: m.focusMinutes,
  sessions: m.sessions,
  isCurrent: m.monthKey === '2026-11',
}));

const SCALES = [1, 2, 4] as const;
const TERRAIN_SAMPLE_COLS = 8;
const TERRAIN_SAMPLE_ROWS = 4;

const REUSED_TILE_INSPECTION_LIST = [
  { index: REUSED_TINY_TOWN_TILES.GRASS_PLAIN, label: '0 · Plain Grass' },
  { index: REUSED_TINY_TOWN_TILES.GRASS_TUFTS, label: '1 · Grass Tufts' },
  { index: REUSED_TINY_TOWN_TILES.GRASS_FLOWERS, label: '2 · Wildflowers' },
  { index: REUSED_TINY_TOWN_TILES.SPROUT, label: '17 · Sprout' },
  { index: REUSED_TINY_TOWN_TILES.MUSHROOMS, label: '29 · Mushrooms' },
  { index: REUSED_TINY_TOWN_TILES.MOSSY_STONE, label: '43 · Mossy Stone' },
  { index: REUSED_TINY_TOWN_TILES.DIRT_CENTER, label: '25 · Dirt Center' },
  { index: REUSED_TINY_TOWN_TILES.DIRT_NOTCH_TL, label: '39 · Dirt Notch TL' },
  { index: REUSED_TINY_TOWN_TILES.TREE_CONIFER_ORANGE, label: '3 · Autumn Tall Top (M1)' },
  { index: REUSED_TINY_TOWN_TILES.TREE_ROUND_ORANGE, label: '15 · Autumn Base (M1 Only)' },
  { index: REUSED_TINY_TOWN_TILES.TREE_CONIFER_GREEN, label: '4 · Green Tall Top (M2)' },
  { index: REUSED_TINY_TOWN_TILES.TREE_ROUND_GREEN, label: '16 · Green Base (M2 Only)' },
  { index: REUSED_TINY_TOWN_TILES.GREEN_BUSH, label: '5 · Green Bush (Sole Filler & Unlocked)' },
  { index: REUSED_TINY_TOWN_TILES.WOOD_LOG, label: '106 · Log' },
  { index: REUSED_TINY_TOWN_TILES.SUPPLY_SACK, label: '107 · Sack / Pot' },
  { index: REUSED_TINY_TOWN_TILES.WOODCUTTER_AXE, label: '127 · Woodcutter Axe' },
  { index: REUSED_TINY_TOWN_TILES.STORAGE_BARREL, label: '130 · Barrel / Basket' },
] as const;

const ASSEMBLED_CANOPY_SAMPLES: readonly {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly cols: number;
  readonly rows: readonly (readonly (number | null)[])[];
}[] = [
  {
    id: 'tall_1x2_orange',
    label: 'M1 · Tall 1×2 Autumn Tree ([3] / [15])',
    subtitle: 'Two-cell vertical autumn tree (top #3 over trunk #15)',
    cols: 1,
    rows: [[TALL_TREE_1X2_ORANGE[0]], [TALL_TREE_1X2_ORANGE[1]]],
  },
  {
    id: 'tall_1x2_green',
    label: 'M2 · Tall 1×2 Green Tree ([4] / [16])',
    subtitle: 'Two-cell vertical green tree (top #4 over trunk #16)',
    cols: 1,
    rows: [[TALL_TREE_1X2_GREEN[0]], [TALL_TREE_1X2_GREEN[1]]],
  },
  {
    id: 'grove_2x2_green',
    label: 'M3 · 2×2 Green Cluster ([6, 8] / [30, 32])',
    subtitle: 'Seamless 4-tile green grove',
    cols: 2,
    rows: [
      [CANOPY_GROVE_2X2_GREEN[0][0], CANOPY_GROVE_2X2_GREEN[0][1]],
      [CANOPY_GROVE_2X2_GREEN[1][0], CANOPY_GROVE_2X2_GREEN[1][1]],
    ],
  },
  {
    id: 'grove_2x2_orange',
    label: 'M4 · 2×2 Autumn Cluster ([9, 11] / [33, 35])',
    subtitle: 'Seamless 4-tile autumn grove',
    cols: 2,
    rows: [
      [CANOPY_GROVE_2X2_ORANGE[0][0], CANOPY_GROVE_2X2_ORANGE[0][1]],
      [CANOPY_GROVE_2X2_ORANGE[1][0], CANOPY_GROVE_2X2_ORANGE[1][1]],
    ],
  },
  {
    id: 'cross_b_green',
    label: 'M5 · 3×3 Green Cross ([·, 7, ·] / [18, 19, 20] / [·, 31, ·])',
    subtitle: '5-tile cross with reserved "—" corners and interior #19 centered',
    cols: 3,
    rows: [
      [CANOPY_CROSS_B_GREEN[0][0], CANOPY_CROSS_B_GREEN[0][1], CANOPY_CROSS_B_GREEN[0][2]],
      [CANOPY_CROSS_B_GREEN[1][0], CANOPY_CROSS_B_GREEN[1][1], CANOPY_CROSS_B_GREEN[1][2]],
      [CANOPY_CROSS_B_GREEN[2][0], CANOPY_CROSS_B_GREEN[2][1], CANOPY_CROSS_B_GREEN[2][2]],
    ],
  },
  {
    id: 'cross_b_orange',
    label: 'M6 · 3×3 Autumn Cross ([·, 10, ·] / [21, 22, 23] / [·, 34, ·])',
    subtitle: '5-tile autumn cross with reserved "—" corners and interior #22 centered',
    cols: 3,
    rows: [
      [CANOPY_CROSS_B_ORANGE[0][0], CANOPY_CROSS_B_ORANGE[0][1], CANOPY_CROSS_B_ORANGE[0][2]],
      [CANOPY_CROSS_B_ORANGE[1][0], CANOPY_CROSS_B_ORANGE[1][1], CANOPY_CROSS_B_ORANGE[1][2]],
      [CANOPY_CROSS_B_ORANGE[2][0], CANOPY_CROSS_B_ORANGE[2][1], CANOPY_CROSS_B_ORANGE[2][2]],
    ],
  },
];

export interface SpriteGalleryProps {
  onBack?: () => void;
}

/**
 * Developer & artist visual review gallery accessible ONLY in standalone
 * web preview (!isChromeExtension() && location.hash === '#sprites').
 */
export const SpriteGallery: React.FC<SpriteGalleryProps> = ({ onBack }) => {
  const { t } = useTranslation();
  const formatTooltip = (bar: StatsBarDatum) =>
    t('stats.chart.tooltip', {
      minutes: Math.round(bar.value),
      sessions: bar.sessions ?? 0,
    });

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.hash = '';
    }
  };

  return (
    <div
      data-testid="sprite-gallery-page"
      className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-6 font-sans"
    >
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Preview Only · #sprites
            </p>
            <h1 className="text-xl font-bold tracking-tight">
              Focus Quest — Sprite Gallery (Unified Era 1–6 Lines &amp; Terrain)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              16 dòng công trình thống nhất (Đá · Đồng · Sắt · Cổ Đại · Trung Cổ · Phục Hưng) + cảnh quan đất/cỏ/mầm/nấm (vùng mở) &amp; 6 mẫu cây M1–M6 + bụi filler #5 (~30% mật độ cây) với lớp phủ tối đồng đều cả nền và cây (vùng chưa mở).
            </p>
          </div>

          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to App</span>
          </button>
        </header>

        {/* Section 1: Terrain Grass Patch at 1x, 2x, 4x */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold">
              Terrain Grass Patch ({TERRAIN_SAMPLE_COLS}×{TERRAIN_SAMPLE_ROWS} Deterministic Grid)
            </h2>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Tiny Town CC0 · Tiles 0 (plain), 1 (tufts), 2 (flowers)
            </span>
          </div>

          <div className="flex flex-wrap items-start gap-6">
            {SCALES.map((scale) => {
              const tileSize = 16 * scale;
              return (
                <div key={scale} className="space-y-1.5">
                  <div className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                    {`${scale}× (${tileSize}px/tile)`}
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${TERRAIN_SAMPLE_COLS}, ${tileSize}px)`,
                      width: TERRAIN_SAMPLE_COLS * tileSize,
                    }}
                    className="rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 shadow-xs"
                  >
                    {Array.from({ length: TERRAIN_SAMPLE_ROWS }).map((_, rowIdx) =>
                      Array.from({ length: TERRAIN_SAMPLE_COLS }).map((__, colIdx) => {
                        const tile = getTerrainTile('grass', colIdx, rowIdx);
                        return (
                          <TileImage
                            key={`${colIdx}-${rowIdx}`}
                            pack={tile.pack}
                            tileIndex={tile.tileIndex}
                            size={tileSize}
                            className="block"
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Reused Tiny Town Tile Reference Strip */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
              CC0 Tiny Town Reference Tiles (at 2× / 32px)
            </div>
            <div className="flex flex-wrap gap-3">
              {REUSED_TILE_INSPECTION_LIST.map((item) => (
                <div
                  key={item.index}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px]"
                >
                  <TileImage pack="tiny-town" tileIndex={item.index} size={32} />
                  <span className="font-mono text-slate-700 dark:text-slate-200">{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 2A: Unified 12 Building Lines × SkinBand Slots */}
        <section
          data-testid="gallery-unified-lines"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                Unified Building Lines ({UNIFIED_BUILDING_LINES.length} Lines ·{' '}
                {PLACEHOLDER_BUILDING_SKINS.length} Placeholder Skins Documented)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Single-point (lineId, level) SkinBand resolution across Stone, Bronze, Iron, Classical, Medieval, and Renaissance bands with matching-footprint placeholder fallbacks.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {UNIFIED_BUILDING_LINES.map((def) => {
              const bandResolutions = getAllBuildingSpritesForLine(def.id);
              return (
                <div
                  key={def.id}
                  data-testid={`gallery-unified-line-${def.id}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-800/30"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {def.name}
                      </h3>
                      <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {`${def.id} · ${def.footprint.width}×${def.footprint.height} · Max Lv.${def.maxLevel}`}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {def.era}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-end gap-4">
                    {bandResolutions.map((res) => (
                      <div key={res.slotKey} className="space-y-1">
                        <div className="flex items-center gap-1 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                          <span>{res.bandId}</span>
                          {res.isPlaceholder ? (
                            <span className="px-1 py-0.2 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[9px]">
                              Placeholder → {res.fallbackSpriteId}
                            </span>
                          ) : (
                            <span className="px-1 py-0.2 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[9px]">
                              {STONE_STARDEW_SPRITE_DATA[res.spriteId] ||
                              BRONZE_STARDEW_SPRITE_DATA[res.spriteId] ||
                              IRON_STARDEW_SPRITE_DATA[res.spriteId] ||
                              CLASSICAL_STARDEW_SPRITE_DATA[res.spriteId] ||
                              MEDIEVAL_STARDEW_SPRITE_DATA[res.spriteId] ||
                              RENAISSANCE_STARDEW_SPRITE_DATA[res.spriteId]
                                ? 'Stardew V2'
                                : BATCH1_SPRITE_DATA[res.spriteId]
                                ? 'Final Art'
                                : 'Reused'}
                            </span>
                          )}
                          {Boolean(res.sprite?.overflowTop) && (
                            <span className="px-1 py-0.2 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-300 text-[9px]">
                              {`+${res.sprite!.overflowTop}px top`}
                            </span>
                          )}
                        </div>
                        {res.sprite && (
                          <div
                            style={{
                              width: res.sprite.width * 2,
                              height: res.sprite.height * 2,
                              backgroundColor: '#84c669',
                            }}
                            className="rounded border border-slate-300 dark:border-slate-700 flex items-end justify-center overflow-visible"
                          >
                            <PixelSprite
                              sprite={res.sprite}
                              width={res.sprite.width * 2}
                              height={res.sprite.height * 2}
                              ariaLabel={`${res.expectedLabelEn} 2x`}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 2A-2: Palette V2 & Stone Age Stardew Overflow Scale Comparison (P8.5) */}
        <section
          data-testid="gallery-palette-v2"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                Palette V2 &amp; Stone–Renaissance Stardew Overflow Scale (P8.5–P8.8, P8.19, P8.3)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Preserves all {Object.keys(TINY_TOWN_PALETTE).length} Tiny Town colors + 37 Stone + 3 Bronze + 6 Iron + 9 Classical + 8 Medieval + 3 Renaissance verdigris colors + semi-transparent ground shadow (&apos;S&apos; = rgba(34,60,26,0.35)). Full 93/93 ASCII capacity.
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {Object.keys(BUILDING_PALETTE_V2).length} entries · Bottom-Anchored Overflow
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.entries(BUILDING_PALETTE_V2).map(([symbol, color]) => (
              <div
                key={symbol}
                title={`${symbol}: ${color}`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-[9px] font-mono"
              >
                <span
                  className="inline-block w-3 h-3 rounded-[2px] border border-slate-400/60"
                  style={{ backgroundColor: color }}
                />
                <span className="font-bold text-slate-800 dark:text-slate-100">{symbol}</span>
                <span className="text-slate-500 dark:text-slate-400">{color}</span>
              </div>
            ))}
          </div>

          <div
            data-testid="gallery-stone-stardew-scale"
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Stone Age Stardew Scale vs 16×16 Villager (2× Map Scale · Dashed = Footprint North Edge)
            </h3>
            <div className="flex flex-wrap items-end gap-5 p-3 rounded-xl bg-[#84c669] border border-emerald-700/30">
              <div className="flex flex-col items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                  Villager (16×16)
                </span>
                <div className="relative w-8 h-8 flex items-end justify-center border border-dashed border-white/80">
                  <VillagerSprite role="elder" animation="idle" scale={2} reducedMotion={true} />
                </div>
              </div>
              {(
                [
                  { id: 'line_dwelling', label: 'Dwelling 48×64 (ov +16)' },
                  { id: 'line_provisions', label: 'Provisions 32×48 (ov +16)' },
                  { id: 'line_wisdom', label: 'Wisdom 32×56 (ov +24)' },
                  { id: 'line_hearth', label: 'Hearth 16×16 (ov 0)' },
                  { id: 'line_monument', label: 'Monument 16×32 (ov +16)' },
                ] as const
              ).map((item) => {
                const sp = getBuildingSprite(item.id, 1);
                if (!sp) return null;
                const w = sp.width * 2;
                const h = sp.height * 2;
                const ov = (sp.overflowTop ?? 0) * 2;
                return (
                  <div key={item.id} className="flex flex-col items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                      {item.label}
                    </span>
                    <div className="relative" style={{ width: w, height: h }}>
                      <PixelSprite sprite={sp} width={w} height={h} ariaLabel={item.label} />
                      <div
                        aria-hidden="true"
                        style={{ top: ov, height: h - ov }}
                        className="absolute inset-x-0 bottom-0 border border-dashed border-amber-200/90 pointer-events-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            data-testid="gallery-bronze-stardew-scale"
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Bronze Age Stardew Scale vs 16×16 Villager (2× Map Scale · Dashed = Footprint North Edge)
            </h3>
            <div className="flex flex-wrap items-end gap-5 p-3 rounded-xl bg-[#84c669] border border-emerald-700/30">
              <div className="flex flex-col items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                  Bronze Villager (16×16)
                </span>
                <div className="relative w-8 h-8 flex items-end justify-center border border-dashed border-white/80">
                  <VillagerSprite role="smith" animation="idle" scale={2} reducedMotion={true} />
                </div>
              </div>
              {(
                [
                  { id: 'line_provisions', level: 6, label: 'Granary 32×48 (ov +16)' },
                  { id: 'line_dwelling', level: 6, label: 'Courtyard 48×64 (ov +16)' },
                  { id: 'line_wisdom', level: 6, label: 'Edubba 32×48 (ov +16)' },
                  { id: 'line_hearth', level: 6, label: 'Kiln 16×24 (ov +8)' },
                  { id: 'line_monument', level: 6, label: 'Stele 16×32 (ov +16)' },
                  { id: 'line_survey', level: 1, label: 'Archive 32×64 (ov +16)' },
                  { id: 'line_workshop', level: 1, label: 'Foundry 48×48 (ov +16)' },
                  { id: 'line_council', level: 1, label: 'Citadel 64×72 (ov +24)' },
                ] as const
              ).map((item) => {
                const sp = getBuildingSprite(item.id, item.level);
                if (!sp) return null;
                const w = sp.width * 2;
                const h = sp.height * 2;
                const ov = (sp.overflowTop ?? 0) * 2;
                return (
                  <div key={item.id} className="flex flex-col items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                      {item.label}
                    </span>
                    <div className="relative" style={{ width: w, height: h }}>
                      <PixelSprite sprite={sp} width={w} height={h} ariaLabel={item.label} />
                      <div
                        aria-hidden="true"
                        style={{ top: ov, height: h - ov }}
                        className="absolute inset-x-0 bottom-0 border border-dashed border-amber-200/90 pointer-events-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            data-testid="gallery-iron-stardew-scale"
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Iron Age Neo-Assyrian Stardew Scale vs 16×16 Villager (2× Map Scale · Dashed = Footprint North Edge)
            </h3>
            <div className="flex flex-wrap items-end gap-5 p-3 rounded-xl bg-[#84c669] border border-emerald-700/30">
              <div className="flex flex-col items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                  Iron Villager (16×16)
                </span>
                <div className="relative w-8 h-8 flex items-end justify-center border border-dashed border-white/80">
                  <VillagerSprite role="metallurgist" animation="idle" scale={2} reducedMotion={true} />
                </div>
              </div>
              {(
                [
                  { id: 'line_provisions', level: 11, label: 'Storehouse 32×40 (ov +8)' },
                  { id: 'line_dwelling', level: 11, label: 'Assyrian House 48×56 (ov +8)' },
                  { id: 'line_wisdom', level: 11, label: 'Tablet Library 32×48 (ov +16)' },
                  { id: 'line_hearth', level: 11, label: 'Bloomery 16×24 (ov +8)' },
                  { id: 'line_monument', level: 11, label: 'Black Obelisk 16×32 (ov +16)' },
                  { id: 'line_survey', level: 6, label: 'Watchtower 32×64 (ov +16)' },
                  { id: 'line_workshop', level: 6, label: 'Forge 48×48 (ov +16)' },
                  { id: 'line_council', level: 2, label: 'Palace Gate 64×72 (ov +24)' },
                  { id: 'line_aqueduct', level: 1, label: 'Aqueduct 48×40 (ov +8)' },
                  { id: 'line_guildhouse', level: 1, label: "Merchants' Hall 48×64 (ov +16)" },
                ] as const
              ).map((item) => {
                const sp = getBuildingSprite(item.id, item.level);
                if (!sp) return null;
                const w = sp.width * 2;
                const h = sp.height * 2;
                const ov = (sp.overflowTop ?? 0) * 2;
                return (
                  <div key={item.id} className="flex flex-col items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                      {item.label}
                    </span>
                    <div className="relative" style={{ width: w, height: h }}>
                      <PixelSprite sprite={sp} width={w} height={h} ariaLabel={item.label} />
                      <div
                        aria-hidden="true"
                        style={{ top: ov, height: h - ov }}
                        className="absolute inset-x-0 bottom-0 border border-dashed border-amber-200/90 pointer-events-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div
            data-testid="gallery-classical-stardew-scale"
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Classical Age Greco-Roman Stardew Scale vs 16×16 Villager (2× Map Scale · Dashed = Footprint North Edge)
            </h3>
            <div className="flex flex-wrap items-end gap-5 p-3 rounded-xl bg-[#84c669] border border-emerald-700/30">
              <div className="flex flex-col items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                  Classical Villager (16×16)
                </span>
                <div className="relative w-8 h-8 flex items-end justify-center border border-dashed border-white/80">
                  <VillagerSprite role="philosopher" animation="idle" scale={2} reducedMotion={true} />
                </div>
              </div>
              {(
                [
                  { id: 'line_provisions', level: 16, label: 'Horreum 32×40 (ov +8)' },
                  { id: 'line_dwelling', level: 16, label: 'Insula 48×64 (ov +16)' },
                  { id: 'line_wisdom', level: 16, label: 'Library 32×48 (ov +16)' },
                  { id: 'line_hearth', level: 16, label: 'Tripod Brazier 16×24 (ov +8)' },
                  { id: 'line_monument', level: 16, label: 'Triumphal Column 16×48 (ov +32)' },
                  { id: 'line_survey', level: 11, label: 'Pharos 32×72 (ov +24)' },
                  { id: 'line_workshop', level: 11, label: 'Officina 48×40 (ov +8)' },
                  { id: 'line_aqueduct', level: 6, label: 'Roman Aqueduct 48×56 (ov +24)' },
                  { id: 'line_guildhouse', level: 6, label: 'Basilica 48×64 (ov +16)' },
                  { id: 'line_academy', level: 1, label: 'Gymnasium & Academy 48×40 (ov +8)' },
                  { id: 'line_amphitheater', level: 1, label: 'Amphitheatre 32×56 (ov +8)' },
                  { id: 'line_council', level: 3, label: 'Curia 64×72 (ov +24)' },
                ] as const
              ).map((item) => {
                const sp = getBuildingSprite(item.id, item.level);
                if (!sp) return null;
                const w = sp.width * 2;
                const h = sp.height * 2;
                const ov = (sp.overflowTop ?? 0) * 2;
                return (
                  <div key={item.id} className="flex flex-col items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono">
                      {item.label}
                    </span>
                    <div className="relative" style={{ width: w, height: h }}>
                      <PixelSprite sprite={sp} width={w} height={h} ariaLabel={item.label} />
                      <div
                        aria-hidden="true"
                        style={{ top: ov, height: h - ov }}
                        className="absolute inset-x-0 bottom-0 border border-dashed border-amber-200/90 pointer-events-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 2B: All 6 Legacy Stone Age Pixel Matrices at 1x, 2x, 4x */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.values(STONE_AGE_SPRITE_DATA).map((sprite) => (
            <div
              key={sprite.id}
              data-testid={`gallery-building-${sprite.id}`}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {sprite.id}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {`${sprite.width / 16}×${sprite.height / 16} cells (${sprite.width}×${sprite.height}px)`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-5 pt-1">
                {SCALES.map((scale) => {
                  const scaledW = sprite.width * scale;
                  const scaledH = sprite.height * scale;
                  return (
                    <div key={scale} className="space-y-1">
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {`${scale}× (${scaledW}×${scaledH})`}
                      </div>
                      <div
                        style={{
                          width: scaledW,
                          height: scaledH,
                          backgroundColor: '#84c669',
                        }}
                        className="rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center overflow-hidden"
                      >
                        <PixelSprite
                          sprite={sprite}
                          width={scaledW}
                          height={scaledH}
                          ariaLabel={`${sprite.id} ${scale}x`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {sprite.reusedTiles.length > 0 && (
                <div className="text-[10px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                  Tiny Town ref: {sprite.reusedTiles.map((r) => `#${r.tileIndex}`).join(', ')}
                </div>
              )}
            </div>
          ))}
        </section>

        {/* Section 3: Stage 4a-2 (V2) Assembled Canopy Forest Blocks + Unlocked vs Locked Landscape */}
        <section
          data-testid="gallery-landscape-v2"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold">
              Visual Landscape &amp; 6 Locked Forest Recipes (M1–M6) — Stage 4a-3
            </h2>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Pure UI decor · Ground &amp; trees darkened uniformly ({Math.round(LOCKED_FOREST_DARKEN_OPACITY * 100)}%, tree factor {LOCKED_TREE_DARKEN_FACTOR}×)
            </span>
          </div>

          {/* Assembled Multi-Tile Canopy Groves */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ASSEMBLED_CANOPY_SAMPLES.map((sample) => (
              <div
                key={sample.id}
                data-testid={`gallery-canopy-${sample.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-800/30"
              >
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {sample.label}
                  </h3>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {sample.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {/* Normal grass preview */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-500">Full Light (2×)</span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${sample.cols}, 32px)`,
                        width: sample.cols * 32,
                      }}
                      className="rounded border border-slate-300 dark:border-slate-700 overflow-hidden"
                    >
                      {sample.rows.flatMap((row, rIdx) =>
                        row.map((tileIdx, cIdx) => (
                          <div key={`${rIdx}-${cIdx}`} className="relative w-8 h-8">
                            <TileImage pack="tiny-town" tileIndex={0} size={32} className="block" />
                            {tileIdx !== null && (
                              <TileImage
                                pack="tiny-town"
                                tileIndex={tileIdx}
                                size={32}
                                className="absolute inset-0 block"
                              />
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Ground + tree overlay both under unified locked-forest darkening (UX-3) */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-500">
                      Locked Forest Darkened (2×)
                    </span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${sample.cols}, 32px)`,
                        width: sample.cols * 32,
                      }}
                      className="rounded border border-slate-700 overflow-hidden"
                    >
                      {sample.rows.flatMap((row, rIdx) =>
                        row.map((tileIdx, cIdx) => (
                          <div key={`dark-${rIdx}-${cIdx}`} className="relative w-8 h-8 overflow-hidden">
                            <TerrainCellLayers
                              baseTile={0}
                              overlayTile={tileIdx}
                              isDarkened={true}
                              size={32}
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Side-by-side 8x4 Unlocked vs Locked Forest + L-shaped & Rectangular Chunk Boundaries */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            {[
              {
                id: 'unlocked_sample',
                title: '8×4 Unlocked Territory Sample (isUnlocked = true)',
                subtitle:
                  'Grass (0–2), dirt/notch patches (12–42), mossy stone (43), sprout (17), mushrooms (29), rare plain-grass bush (5)',
                cols: TERRAIN_SAMPLE_COLS,
                rows: TERRAIN_SAMPLE_ROWS,
                isCellUnlocked: () => true,
                offsetX: 0,
                offsetY: 0,
              },
              {
                id: 'locked_sample',
                title: '8×4 Locked Forest Border Sample (isUnlocked = false)',
                subtitle:
                  `Recipes M1–M6 + bush filler #5 (~30% trees) with ${Math.round(LOCKED_FOREST_DARKEN_OPACITY * 100)}% darkened ground & trees (${LOCKED_TREE_DARKEN_FACTOR}× tree factor)`,
                cols: TERRAIN_SAMPLE_COLS,
                rows: TERRAIN_SAMPLE_ROWS,
                isCellUnlocked: () => false,
                offsetX: -8,
                offsetY: 0,
              },
              {
                id: 'rect_border_sample',
                title: '8×4 Rectangular Chunk Boundary (Unlocked Left / Locked Right)',
                subtitle: 'Chunk (0,0) unlocked vs Chunk (4,0) locked forest (zero clipped units)',
                cols: 8,
                rows: 4,
                isCellUnlocked: (gx: number) => gx < 4,
                offsetX: 0,
                offsetY: 0,
              },
              {
                id: 'l_border_sample',
                title: '8×8 L-Shaped Chunk Boundary (3 Unlocked + 1 Locked Corner)',
                subtitle: 'Chunk (-4,-4) locked surrounded by unlocked chunks (-4,0), (0,-4), (0,0)',
                cols: 8,
                rows: 8,
                isCellUnlocked: (gx: number, gy: number) => !(gx < 0 && gy < 0),
                offsetX: -4,
                offsetY: -4,
              },
            ].map((panel) => (
              <div
                key={panel.id}
                data-testid={`gallery-${panel.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/30"
              >
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {panel.title}
                  </h3>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {panel.subtitle}
                  </p>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${panel.cols}, 32px)`,
                    width: panel.cols * 32,
                  }}
                  className="rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 shadow-xs"
                >
                  {Array.from({ length: panel.rows }).map((_, rIdx) =>
                    Array.from({ length: panel.cols }).map((__, cIdx) => {
                      const gx = panel.offsetX + cIdx;
                      const gy = panel.offsetY + rIdx;
                      const decor = getCellDecor(
                        gx,
                        gy,
                        panel.isCellUnlocked(gx, gy),
                        TERRAIN_DECOR_SEED
                      );
                      return (
                        <div key={`${gx},${gy}`} className="relative w-8 h-8 overflow-hidden">
                          <TerrainCellLayers
                            baseTile={decor.baseTile}
                            overlayTile={decor.overlayTile}
                            isDarkened={decor.isDarkened}
                            size={32}
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Stage 4a-3 (b): Full 16x11 Locked Forest Algorithmic Patch */}
          <div
            data-testid="gallery-locked_forest_16x11"
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/30"
          >
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                16×11 Locked Forest Algorithm Preview (Stage 4a-3 · M1–M6 + Bush #5 · ~30% Density)
              </h3>
              <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                Generated via getCellDecor(x, y, false, TERRAIN_DECOR_SEED) · Ground &amp; trees darkened ({Math.round(LOCKED_FOREST_DARKEN_OPACITY * 100)}%, tree factor {LOCKED_TREE_DARKEN_FACTOR}×) · Tiles 15/16 strictly M1/M2 bases
              </p>
            </div>

            <div className="overflow-x-auto">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(16, 32px)',
                  width: 16 * 32,
                }}
                className="rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 shadow-xs"
              >
                {Array.from({ length: 11 }).map((_, rIdx) =>
                  Array.from({ length: 16 }).map((__, cIdx) => {
                    const gx = -8 + cIdx;
                    const gy = -8 + rIdx;
                    const decor = getCellDecor(
                      gx,
                      gy,
                      false,
                      TERRAIN_DECOR_SEED,
                      GALLERY_16X11_IS_UNLOCKED
                    );
                    return (
                      <div key={`16x11-${gx},${gy}`} className="relative w-8 h-8 overflow-hidden">
                        <TerrainCellLayers
                          baseTile={decor.baseTile}
                          overlayTile={decor.overlayTile}
                          isDarkened={decor.isDarkened}
                          size={32}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* UX-5: Single Composite Canvas Bitmap Preview of the Exact Same 16x11 Patch */}
          <div
            data-testid="gallery-terrain_bitmap_16x11"
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/30"
          >
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Map terrain bitmap (16×11 Locked Forest · UX-5 Single Canvas)
              </h3>
              <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                Rendered with TerrainBitmapCanvas / renderTerrainBitmap (256×176 native px → 512×352 CSS px · pixelated) using the identical (-8,-8) 16×11 sample for direct comparison with the DOM grid above
              </p>
            </div>

            <div className="overflow-x-auto">
              <div
                style={{ width: 16 * 32, height: 11 * 32 }}
                className="rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 shadow-xs"
              >
                <TerrainBitmapCanvas
                  testId="gallery-terrain-bitmap-canvas"
                  minX={-8}
                  minY={-8}
                  cols={16}
                  rows={11}
                  cellSize={32}
                  seed={TERRAIN_DECOR_SEED}
                  isCellUnlocked={GALLERY_16X11_IS_UNLOCKED}
                  className="block"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Stage 3 Pure SVG StatsBarChart Preview (368px popup width) */}
        <section
          data-testid="gallery-stats-bar-chart-preview"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold">{t('stats.chart.previewHeading')}</h2>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              368px · Day (7) / Month (30) / Year (12)
            </span>
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="w-[368px] max-w-full space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('stats.chart.preview7Bars')}
              </div>
              <StatsBarChart
                bars={PREVIEW_7_BARS}
                highlightKey={PREVIEW_ANCHOR_DATE}
                tooltipFormatter={formatTooltip}
                ariaLabel={`${t('stats.chart.ariaLabel')} — ${t('stats.chart.preview7Bars')}`}
                emptyLabel={t('stats.chart.empty')}
              />
            </div>

            <div className="w-[368px] max-w-full space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('stats.chart.preview30Bars')}
              </div>
              <StatsBarChart
                bars={PREVIEW_30_BARS}
                highlightKey={PREVIEW_ANCHOR_DATE}
                tooltipFormatter={formatTooltip}
                ariaLabel={`${t('stats.chart.ariaLabel')} — ${t('stats.chart.preview30Bars')}`}
                emptyLabel={t('stats.chart.empty')}
              />
            </div>

            <div className="w-[368px] max-w-full space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('stats.chart.preview12Bars')}
              </div>
              <StatsBarChart
                bars={PREVIEW_12_BARS}
                highlightKey="2026-11"
                tooltipFormatter={formatTooltip}
                ariaLabel={`${t('stats.chart.ariaLabel')} — ${t('stats.chart.preview12Bars')}`}
                emptyLabel={t('stats.chart.empty')}
              />
            </div>
          </div>
        </section>

        {/* Section 5: Villager Sprites (Milestone Villager V1) */}
        <section
          data-testid="gallery-villagers-section"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                Stone Age Villager Sprites &amp; Animations (Custom Style-Synced)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Elder, Crafter, Woodworker (custom pixel art synced with Bronze sheets) · 4 rows: idle (2 frames, 1200ms), walk down/right/left (4 frames, 600ms; walk_left mirrors walk_right). Up direction maps to idle.
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              64×64 PNG · 16×16 Native Cell · CSS steps()
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {VILLAGER_ROLES.map((role) => (
              <div
                key={role}
                data-testid={`gallery-villager-card-${role}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3 bg-slate-50/50 dark:bg-slate-800/30"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold capitalize text-slate-900 dark:text-slate-100">
                    {role}
                  </h3>
                  <span className="text-[10px] font-mono text-slate-500">
                    {`${role}.png`}
                  </span>
                </div>

                <div className="space-y-2">
                  {(['idle', 'walk_down', 'walk_right', 'walk_left'] as const).map((animName) => (
                    <div
                      key={animName}
                      className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <div>
                        <span className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300">
                          {animName}
                        </span>
                        <div className="text-[9px] text-slate-400 font-mono">
                          {animName === 'idle' ? '2 frames · 1200ms' : '4 frames · 600ms'}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex flex-col items-center">
                          <span className="text-[8px] font-mono text-slate-400">2× (32px)</span>
                          <div className="w-8 h-8 rounded bg-[#84c669] flex items-center justify-center overflow-hidden border border-slate-300 dark:border-slate-700">
                            <VillagerSprite role={role} animation={animName} scale={2} />
                          </div>
                        </div>

                        <div className="flex flex-col items-center">
                          <span className="text-[8px] font-mono text-slate-400">4× (64px)</span>
                          <div className="w-16 h-16 rounded bg-[#84c669] flex items-center justify-center overflow-hidden border border-slate-300 dark:border-slate-700">
                            <VillagerSprite role={role} animation={animName} scale={4} />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 6: Milestone 5E-1 Construction Stages & Clock Tiles */}
        <section
          data-testid="gallery-construction-section"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                Construction Stages &amp; Clock Tiles (Milestone 5E-1)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                4 progressive scaffolding/build stages (0%→100% Focus completion) across 5 timed buildings + 48×16px clock_tiles_16.png sheet (0=clock, 1=hourglass, 2=stopwatch).
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              clock_tiles_16.png · 48×16 PNG
            </span>
          </div>

          {/* Clock Tiles at 1x, 2x, 4x */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/30">
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Clock Tile Icons (0=Clock · 1=Hourglass · 2=Stopwatch)
            </h3>
            <div className="flex flex-wrap gap-4">
              {(
                [
                  { idx: CLOCK_TILE_INDEX.CLOCK, label: '0 · Clock (Active)' },
                  { idx: CLOCK_TILE_INDEX.HOURGLASS, label: '1 · Hourglass (Waiting)' },
                  { idx: CLOCK_TILE_INDEX.STOPWATCH, label: '2 · Stopwatch (Reserved)' },
                ] as const
              ).map((item) => (
                <div
                  key={item.idx}
                  data-testid={`gallery-clock-tile-${item.idx}`}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <div className="text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200">
                    {item.label}
                  </div>
                  <div className="flex items-end gap-3">
                    {SCALES.map((scale) => (
                      <div key={scale} className="flex flex-col items-center gap-1">
                        <span className="text-[9px] font-mono text-slate-400">{`${scale}× (${16 * scale}px)`}</span>
                        <div className="p-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                          <ClockTileIcon tileIndex={item.idx} size={16 * scale} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 4 Construction Stages for 5 Timed Stone Sprites */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(CONSTRUCTION_SPRITE_STAGES).map(([spriteId, stages]) => {
              return (
                <div
                  key={spriteId}
                  data-testid={`gallery-construction-${spriteId}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {spriteId}
                    </h3>
                    <span className="text-[10px] font-mono text-slate-500">
                      {`${stages[0].width}×${stages[0].height}px · 4 stages`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    {stages.map((stageMatrix, idx) => (
                      <div key={idx} className="flex flex-col items-center gap-1">
                        <span className="text-[9px] font-mono text-slate-500">{`Stage ${idx}`}</span>
                        <div
                          style={{ backgroundColor: '#84c669' }}
                          className="rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center overflow-hidden p-0.5"
                        >
                          <PixelSprite
                            sprite={stageMatrix}
                            width={stageMatrix.width}
                            height={stageMatrix.height}
                            ariaLabel={`${spriteId} stage ${idx}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 7: Milestone 5G Era Assets Preview (Pre-5C-2 Asset Gallery) */}
        <section
          data-testid="gallery-era-assets-5g"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                Era-Based Assets Preview (Milestones 5G &amp; 5G-2)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                tool_skins_16.png (64×48, 4×3), 10 Ancient Near East mudbrick Bronze building sprites, 4-stage Bronze construction matrices, and 3 Bronze villager sprite sheets (smith, merchant, mason).
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Original Pixel Art · Tiny Town Palette
            </span>
          </div>

          {/* 7a. Tool Skins Matrix (4 cols x 3 rows) */}
          <div
            data-testid="gallery-tool-skins-section"
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3 bg-slate-50/50 dark:bg-slate-800/30"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Era Tool Skins (`tool_skins_16.png` · 4×3 Grid)
              </h3>
              <span className="text-[10px] font-mono text-slate-500">
                Col 0=Axe · 1=Pickaxe · 2=Sickle · 3=Hammer
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 font-mono">
                    <th className="py-1.5 pr-3">Era Row</th>
                    <th className="py-1.5 px-2">Axe (0)</th>
                    <th className="py-1.5 px-2">Pickaxe (1)</th>
                    <th className="py-1.5 px-2">Sickle (2)</th>
                    <th className="py-1.5 px-2">Hammer (3)</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      { era: 'STONE_AGE', label: 'Row 0 · Stone Age' },
                      { era: 'BRONZE_AGE', label: 'Row 1 · Bronze Age' },
                      { era: 'IRON_AGE', label: 'Row 2 · Iron & Classical (Placeholder)' },
                    ] as const
                  ).map((rowSpec) => (
                    <tr
                      key={rowSpec.era}
                      className="border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
                    >
                      <td className="py-2 pr-3 font-mono font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {rowSpec.label}
                      </td>
                      {(['axe', 'pickaxe', 'sickle', 'hammer'] as readonly ToolKind[]).map(
                        (kind) => (
                          <td key={kind} className="py-2 px-2">
                            <div className="inline-flex items-center gap-2">
                              <div className="p-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                <EraToolTileIcon
                                  toolKind={kind}
                                  era={rowSpec.era}
                                  size={32}
                                  testId={`gallery-tool-skin-${rowSpec.era}-${kind}`}
                                />
                              </div>
                              <div className="p-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                <EraToolTileIcon toolKind={kind} era={rowSpec.era} size={48} />
                              </div>
                            </div>
                          </td>
                        )
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 7b. 10 Bronze Age Building Sprites */}
          <div
            data-testid="gallery-bronze-buildings-section"
            className="space-y-3"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Bronze Age Buildings ({BRONZE_AGE_BUILDING_IDS.length} Sprites · 1× &amp; 2×)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {BRONZE_AGE_BUILDING_IDS.map((id) => {
                const sprite = getBronzeBuildingSprite(id);
                if (!sprite) return null;
                return (
                  <div
                    key={id}
                    data-testid={`gallery-bronze-building-${id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-800/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold font-mono text-slate-900 dark:text-slate-100">
                        {id}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {`${sprite.width / 16}×${sprite.height / 16} cells (${sprite.width}×${sprite.height}px)`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-end gap-4">
                      {(
                        [
                          { key: '1x-grass', label: '1×', scale: 1, bg: '#84c669' },
                          { key: '2x-grass', label: '2× (grass)', scale: 2, bg: '#84c669' },
                          { key: '2x-dirt', label: '2× (dirt)', scale: 2, bg: '#bd6c4a' },
                        ] as const
                      ).map((swatch) => {
                        const w = sprite.width * swatch.scale;
                        const h = sprite.height * swatch.scale;
                        return (
                          <div key={swatch.key} className="space-y-1">
                            <div className="text-[10px] font-mono text-slate-500">
                              {`${swatch.label} (${w}×${h})`}
                            </div>
                            <div
                              style={{ width: w, height: h, backgroundColor: swatch.bg }}
                              className="rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center overflow-hidden"
                            >
                              <PixelSprite
                                sprite={sprite}
                                width={w}
                                height={h}
                                ariaLabel={`${id} ${swatch.label}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="text-[10px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                      {sprite.reusedTiles.length > 0
                        ? `Tiny Town ref: ${sprite.reusedTiles.map((r) => `#${r.tileIndex}`).join(', ')}`
                        : 'Original pixel art (Tiny Town palette)'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7c. Bronze Construction 4 Stages */}
          <div
            data-testid="gallery-bronze-construction-section"
            className="space-y-3"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Bronze Age Construction Stages (4 Stages × 10 Buildings)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {BRONZE_AGE_BUILDING_IDS.map((id) => {
                const stages = BRONZE_CONSTRUCTION_SPRITE_STAGES[id];
                if (!stages) return null;
                return (
                  <div
                    key={id}
                    data-testid={`gallery-bronze-construction-${id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold font-mono text-slate-900 dark:text-slate-100">
                        {id}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {`${stages[0].width}×${stages[0].height}px · 4 stages`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-end gap-2.5">
                      {stages.map((stageMatrix, idx) => (
                        <div key={idx} className="flex flex-col items-center gap-1">
                          <span className="text-[9px] font-mono text-slate-500">{`Stage ${idx}`}</span>
                          <div
                            style={{ backgroundColor: '#84c669' }}
                            className="rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center overflow-hidden p-0.5"
                          >
                            <PixelSprite
                              sprite={stageMatrix}
                              width={stageMatrix.width}
                              height={stageMatrix.height}
                              ariaLabel={`${id} stage ${idx}`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7d. 3 Bronze Age Villager Sprite Sheets */}
          <div
            data-testid="gallery-bronze-villagers-section"
            className="space-y-3"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Bronze Age Villager Sheets (Smith, Merchant, Mason · 64×64 PNG · CSS steps())
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {BRONZE_VILLAGER_ROLES.map((role) => {
                const sheetUrl = getBronzeVillagerSheetUrl(role);
                return (
                  <div
                    key={role}
                    data-testid={`gallery-bronze-villager-${role}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3 bg-slate-50/50 dark:bg-slate-800/30"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold capitalize text-slate-900 dark:text-slate-100">
                        {role}
                      </h4>
                      <span className="text-[10px] font-mono text-slate-500">
                        {`${role}.png`}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(['idle', 'walk_down', 'walk_right', 'walk_left'] as readonly VillagerAnimationName[]).map(
                        (animName) => {
                          const anim = VILLAGER_ANIMATIONS[animName];
                          const animClass =
                            anim.frames === 2 ? 'fq-villager-anim-2' : 'fq-villager-anim-4';
                          return (
                            <div
                              key={animName}
                              className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            >
                              <div>
                                <span className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300">
                                  {animName}
                                </span>
                                <div className="text-[9px] text-slate-400 font-mono">
                                  {animName === 'idle' ? '2 frames · 1200ms' : '4 frames · 600ms'}
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                {[2, 4].map((scale) => {
                                  const sizePx = VILLAGER_CELL_PX * scale;
                                  const sheetSizePx =
                                    VILLAGER_CELL_PX * VILLAGER_SHEET_COLUMNS * scale;
                                  return (
                                    <div key={scale} className="flex flex-col items-center">
                                      <span className="text-[8px] font-mono text-slate-400">
                                        {`${scale}× (${sizePx}px)`}
                                      </span>
                                      <div className="rounded bg-[#84c669] flex items-center justify-center overflow-hidden border border-slate-300 dark:border-slate-700">
                                        <div
                                          data-testid={`bronze-villager-sprite-${role}-${animName}-${scale}x`}
                                          className={`block select-none ${animClass}`}
                                          style={{
                                            width: `${sizePx}px`,
                                            height: `${sizePx}px`,
                                            backgroundImage: sheetUrl
                                              ? `url('${sheetUrl}')`
                                              : undefined,
                                            backgroundRepeat: 'no-repeat',
                                            backgroundSize: `${sheetSizePx}px ${sheetSizePx}px`,
                                            backgroundPosition: `0px -${anim.row * sizePx}px`,
                                            imageRendering: 'pixelated',
                                            pointerEvents: 'none',
                                            animation: `fq-villager-steps-${anim.frames} ${anim.durationMs}ms steps(${anim.frames}) infinite`,
                                            ['--villager-end-x' as string]: `-${anim.frames * sizePx}px`,
                                            ['--villager-duration' as string]: `${anim.durationMs}ms`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7e. 3 Classical Era Villager Sprite Sheets (Beta Placeholder Filter) */}
          <div
            data-testid="gallery-classical-villagers-section"
            className="space-y-3"
          >
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Classical Era Villager Sheets (Philosopher, Orator, Legion Engineer · Beta Warm-Marble Tint)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CLASSICAL_VILLAGER_ROLES.map((role) => {
                const visual = getVillagerVisualSpec('CLASSICAL', role);
                const sheetUrl = visual?.sheetUrl ?? null;
                return (
                  <div
                    key={role}
                    data-testid={`gallery-classical-villager-${role}`}
                    className="rounded-xl border border-rose-200 dark:border-rose-800/60 p-3 space-y-3 bg-rose-50/30 dark:bg-rose-950/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold capitalize text-slate-900 dark:text-slate-100">
                        {role.replace('_', ' ')}
                      </h4>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[9px] font-mono">
                        Placeholder
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(['idle', 'walk_down', 'walk_right', 'walk_left'] as readonly VillagerAnimationName[]).map(
                        (animName) => {
                          const anim = VILLAGER_ANIMATIONS[animName];
                          const animClass =
                            anim.frames === 2 ? 'fq-villager-anim-2' : 'fq-villager-anim-4';
                          return (
                            <div
                              key={animName}
                              className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            >
                              <div>
                                <span className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300">
                                  {animName}
                                </span>
                                <div className="text-[9px] text-slate-400 font-mono">
                                  {animName === 'idle' ? '2 frames · 1200ms' : '4 frames · 600ms'}
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                {[2, 4].map((scale) => {
                                  const sizePx = VILLAGER_CELL_PX * scale;
                                  const sheetSizePx =
                                    VILLAGER_CELL_PX * VILLAGER_SHEET_COLUMNS * scale;
                                  return (
                                    <div key={scale} className="flex flex-col items-center">
                                      <span className="text-[8px] font-mono text-slate-400">
                                        {`${scale}× (${sizePx}px)`}
                                      </span>
                                      <div className="rounded bg-[#84c669] flex items-center justify-center overflow-hidden border border-slate-300 dark:border-slate-700">
                                        <div
                                          data-testid={`classical-villager-sprite-${role}-${animName}-${scale}x`}
                                          className={`block select-none ${animClass}`}
                                          style={{
                                            width: `${sizePx}px`,
                                            height: `${sizePx}px`,
                                            backgroundImage: sheetUrl
                                              ? `url('${sheetUrl}')`
                                              : undefined,
                                            backgroundRepeat: 'no-repeat',
                                            backgroundSize: `${sheetSizePx}px ${sheetSizePx}px`,
                                            backgroundPosition: `0px -${anim.row * sizePx}px`,
                                            imageRendering: 'pixelated',
                                            pointerEvents: 'none',
                                            filter: visual?.cssFilter,
                                            animation: `fq-villager-steps-${anim.frames} ${anim.durationMs}ms steps(${anim.frames}) infinite`,
                                            ['--villager-end-x' as string]: `-${anim.frames * sizePx}px`,
                                            ['--villager-duration' as string]: `${anim.durationMs}ms`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7f. Medieval Villagers (knight, scribe, master_carpenter) */}
          <div data-testid="gallery-medieval-villagers-section" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Medieval Specialist Villagers (Knight, Scribe, Master Carpenter)
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Era 5 Medieval villager roles styled with knighthood/guildmaster tint filters over Stone sheets pending custom 64×64 sheets.
                </p>
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                16×16 cells · 4×4 sheet · CSS filter placeholder
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {MEDIEVAL_VILLAGER_ROLES.map((role) => {
                const visual = getVillagerVisualSpec('MEDIEVAL', role);
                const sheetUrl = visual?.sheetUrl;
                return (
                  <div
                    key={role}
                    data-testid={`gallery-medieval-villager-${role}`}
                    className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 p-3 space-y-3 bg-indigo-50/30 dark:bg-indigo-950/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold capitalize text-slate-900 dark:text-slate-100">
                        {role.replace('_', ' ')}
                      </h4>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[9px] font-mono">
                        Placeholder
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(['idle', 'walk_down', 'walk_right', 'walk_left'] as readonly VillagerAnimationName[]).map(
                        (animName) => {
                          const anim = VILLAGER_ANIMATIONS[animName];
                          const animClass =
                            anim.frames === 2 ? 'fq-villager-anim-2' : 'fq-villager-anim-4';
                          return (
                            <div
                              key={animName}
                              className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            >
                              <div>
                                <span className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300">
                                  {animName}
                                </span>
                                <div className="text-[9px] text-slate-400 font-mono">
                                  {animName === 'idle' ? '2 frames · 1200ms' : '4 frames · 600ms'}
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                {[2, 4].map((scale) => {
                                  const sizePx = VILLAGER_CELL_PX * scale;
                                  const sheetSizePx =
                                    VILLAGER_CELL_PX * VILLAGER_SHEET_COLUMNS * scale;
                                  return (
                                    <div key={scale} className="flex flex-col items-center">
                                      <span className="text-[8px] font-mono text-slate-400">
                                        {`${scale}× (${sizePx}px)`}
                                      </span>
                                      <div className="rounded bg-[#84c669] flex items-center justify-center overflow-hidden border border-slate-300 dark:border-slate-700">
                                        <div
                                          data-testid={`medieval-villager-sprite-${role}-${animName}-${scale}x`}
                                          className={`block select-none ${animClass}`}
                                          style={{
                                            width: `${sizePx}px`,
                                            height: `${sizePx}px`,
                                            backgroundImage: sheetUrl
                                              ? `url('${sheetUrl}')`
                                              : undefined,
                                            backgroundRepeat: 'no-repeat',
                                            backgroundSize: `${sheetSizePx}px ${sheetSizePx}px`,
                                            backgroundPosition: `0px -${anim.row * sizePx}px`,
                                            imageRendering: 'pixelated',
                                            pointerEvents: 'none',
                                            filter: visual?.cssFilter,
                                            animation: `fq-villager-steps-${anim.frames} ${anim.durationMs}ms steps(${anim.frames}) infinite`,
                                            ['--villager-end-x' as string]: `-${anim.frames * sizePx}px`,
                                            ['--villager-duration' as string]: `${anim.durationMs}ms`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7g. Renaissance Villagers (banker, humanist, inventor) */}
          <div data-testid="gallery-renaissance-villagers-section" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Renaissance Specialist Villagers (Banker, Humanist, Inventor)
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Era 6 Renaissance villager roles styled with crimson-gold humanist tint filters over Stone sheets pending custom 64×64 sheets.
                </p>
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                16×16 cells · 4×4 sheet · CSS filter placeholder
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {RENAISSANCE_VILLAGER_ROLES.map((role) => {
                const visual = getVillagerVisualSpec('RENAISSANCE', role);
                const sheetUrl = visual?.sheetUrl;
                return (
                  <div
                    key={role}
                    data-testid={`gallery-renaissance-villager-${role}`}
                    className="rounded-xl border border-amber-200 dark:border-amber-800/60 p-3 space-y-3 bg-amber-50/30 dark:bg-amber-950/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold capitalize text-slate-900 dark:text-slate-100">
                        {role.replace('_', ' ')}
                      </h4>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[9px] font-mono">
                        Placeholder
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(['idle', 'walk_down', 'walk_right', 'walk_left'] as readonly VillagerAnimationName[]).map(
                        (animName) => {
                          const anim = VILLAGER_ANIMATIONS[animName];
                          const animClass =
                            anim.frames === 2 ? 'fq-villager-anim-2' : 'fq-villager-anim-4';
                          return (
                            <div
                              key={animName}
                              className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            >
                              <div>
                                <span className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300">
                                  {animName}
                                </span>
                                <div className="text-[9px] text-slate-400 font-mono">
                                  {animName === 'idle' ? '2 frames · 1200ms' : '4 frames · 600ms'}
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                {[2, 4].map((scale) => {
                                  const sizePx = VILLAGER_CELL_PX * scale;
                                  const sheetSizePx =
                                    VILLAGER_CELL_PX * VILLAGER_SHEET_COLUMNS * scale;
                                  return (
                                    <div key={scale} className="flex flex-col items-center">
                                      <span className="text-[8px] font-mono text-slate-400">
                                        {`${scale}× (${sizePx}px)`}
                                      </span>
                                      <div className="rounded bg-[#84c669] flex items-center justify-center overflow-hidden border border-slate-300 dark:border-slate-700">
                                        <div
                                          data-testid={`renaissance-villager-sprite-${role}-${animName}-${scale}x`}
                                          className={`block select-none ${animClass}`}
                                          style={{
                                            width: `${sizePx}px`,
                                            height: `${sizePx}px`,
                                            backgroundImage: sheetUrl
                                              ? `url('${sheetUrl}')`
                                              : undefined,
                                            backgroundRepeat: 'no-repeat',
                                            backgroundSize: `${sheetSizePx}px ${sheetSizePx}px`,
                                            backgroundPosition: `0px -${anim.row * sizePx}px`,
                                            imageRendering: 'pixelated',
                                            pointerEvents: 'none',
                                            filter: visual?.cssFilter,
                                            animation: `fq-villager-steps-${anim.frames} ${anim.durationMs}ms steps(${anim.frames}) infinite`,
                                            ['--villager-end-x' as string]: `-${anim.frames * sizePx}px`,
                                            ['--villager-duration' as string]: `${anim.durationMs}ms`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7h. Industrial Villagers (engineer, foreman, industrialist) */}
          <div data-testid="gallery-industrial-villagers-section" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Industrial Specialist Villagers (Engineer, Foreman, Industrialist)
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Era 7 Industrial villager roles styled with soot-and-copper tint filters over Stone sheets pending custom 64×64 sheets.
                </p>
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                16×16 cells · 4×4 sheet · CSS filter placeholder
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {INDUSTRIAL_VILLAGER_ROLES.map((role) => {
                const visual = getVillagerVisualSpec('INDUSTRIAL', role);
                const sheetUrl = visual?.sheetUrl;
                return (
                  <div
                    key={role}
                    data-testid={`gallery-industrial-villager-${role}`}
                    className="rounded-xl border border-[#d69f92] dark:border-[#7c3b2e] p-3 space-y-3 bg-[#fdf2f0]/60 dark:bg-[#2e1410]/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold capitalize text-slate-900 dark:text-slate-100">
                        {role.replace('_', ' ')}
                      </h4>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[9px] font-mono">
                        Placeholder
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(['idle', 'walk_down', 'walk_right', 'walk_left'] as readonly VillagerAnimationName[]).map(
                        (animName) => {
                          const anim = VILLAGER_ANIMATIONS[animName];
                          const animClass =
                            anim.frames === 2 ? 'fq-villager-anim-2' : 'fq-villager-anim-4';
                          return (
                            <div
                              key={animName}
                              className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            >
                              <div>
                                <span className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300">
                                  {animName}
                                </span>
                                <div className="text-[9px] text-slate-400 font-mono">
                                  {animName === 'idle' ? '2 frames · 1200ms' : '4 frames · 600ms'}
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                {[2, 4].map((scale) => {
                                  const sizePx = VILLAGER_CELL_PX * scale;
                                  const sheetSizePx =
                                    VILLAGER_CELL_PX * VILLAGER_SHEET_COLUMNS * scale;
                                  return (
                                    <div key={scale} className="flex flex-col items-center">
                                      <span className="text-[8px] font-mono text-slate-400">
                                        {`${scale}× (${sizePx}px)`}
                                      </span>
                                      <div className="rounded bg-[#84c669] flex items-center justify-center overflow-hidden border border-slate-300 dark:border-slate-700">
                                        <div
                                          data-testid={`industrial-villager-sprite-${role}-${animName}-${scale}x`}
                                          className={`block select-none ${animClass}`}
                                          style={{
                                            width: `${sizePx}px`,
                                            height: `${sizePx}px`,
                                            backgroundImage: sheetUrl
                                              ? `url('${sheetUrl}')`
                                              : undefined,
                                            backgroundRepeat: 'no-repeat',
                                            backgroundSize: `${sheetSizePx}px ${sheetSizePx}px`,
                                            backgroundPosition: `0px -${anim.row * sizePx}px`,
                                            imageRendering: 'pixelated',
                                            pointerEvents: 'none',
                                            filter: visual?.cssFilter,
                                            animation: `fq-villager-steps-${anim.frames} ${anim.durationMs}ms steps(${anim.frames}) infinite`,
                                            ['--villager-end-x' as string]: `-${anim.frames * sizePx}px`,
                                            ['--villager-duration' as string]: `${anim.durationMs}ms`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 8. P7.9 Road / Path Auto-Tiling (16 Variants, 64×64) */}
          <PathGallerySection />
        </section>
      </div>
    </div>
  );
};

interface PathDemoTile {
  readonly x: number;
  readonly y: number;
  readonly conn: number;
  readonly blocked?: number;
}

interface PathDemoPattern {
  readonly id: string;
  readonly label: string;
  readonly cols: number;
  readonly rows: number;
  readonly tiles: readonly PathDemoTile[];
}

const PATH_GALLERY_DEMO_PATTERNS: readonly PathDemoPattern[] = [
  {
    id: 'parallel_rows',
    label: 'Parallel Rows (8px Grass Gap)',
    cols: 5,
    rows: 2,
    tiles: [
      { x: 0, y: 0, conn: PATH_CONN_E },
      { x: 1, y: 0, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 2, y: 0, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 3, y: 0, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 4, y: 0, conn: PATH_CONN_W },
      { x: 0, y: 1, conn: PATH_CONN_E },
      { x: 1, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 2, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 3, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 4, y: 1, conn: PATH_CONN_W },
    ],
  },
  {
    id: 'l_t_cross',
    label: 'L-Turn · T-Junction · + Cross',
    cols: 5,
    rows: 3,
    tiles: [
      { x: 0, y: 0, conn: PATH_CONN_S },
      { x: 2, y: 0, conn: PATH_CONN_S },
      { x: 0, y: 1, conn: PATH_CONN_N | PATH_CONN_E },
      { x: 1, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 2, y: 1, conn: PATH_CONN_N | PATH_CONN_E | PATH_CONN_S | PATH_CONN_W },
      { x: 3, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 4, y: 1, conn: PATH_CONN_W },
      { x: 2, y: 2, conn: PATH_CONN_N },
    ],
  },
  {
    id: 'closed_loop',
    label: 'Closed 3×2 Loop',
    cols: 4,
    rows: 2,
    tiles: [
      { x: 0, y: 0, conn: PATH_CONN_E | PATH_CONN_S },
      { x: 1, y: 0, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 2, y: 0, conn: PATH_CONN_S | PATH_CONN_W },
      { x: 0, y: 1, conn: PATH_CONN_N | PATH_CONN_E },
      { x: 1, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 2, y: 1, conn: PATH_CONN_N | PATH_CONN_W },
    ],
  },
  {
    id: 'parallel_bridge',
    label: 'Parallel + 1 Bridge',
    cols: 5,
    rows: 2,
    tiles: [
      { x: 0, y: 0, conn: PATH_CONN_E },
      { x: 1, y: 0, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 2, y: 0, conn: PATH_CONN_E | PATH_CONN_S | PATH_CONN_W },
      { x: 3, y: 0, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 4, y: 0, conn: PATH_CONN_W },
      { x: 0, y: 1, conn: PATH_CONN_E },
      { x: 1, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 2, y: 1, conn: PATH_CONN_N | PATH_CONN_E | PATH_CONN_W },
      { x: 3, y: 1, conn: PATH_CONN_E | PATH_CONN_W },
      { x: 4, y: 1, conn: PATH_CONN_W },
    ],
  },
  {
    id: 'cut_edge',
    label: 'Cut Edge (blocked)',
    cols: 4,
    rows: 1,
    tiles: [
      { x: 0, y: 0, conn: PATH_CONN_E },
      { x: 1, y: 0, conn: PATH_CONN_W, blocked: PATH_CONN_E },
      { x: 2, y: 0, conn: PATH_CONN_E, blocked: PATH_CONN_W },
      { x: 3, y: 0, conn: PATH_CONN_W },
    ],
  },
];

const PathGallerySection: React.FC = () => {
  const [demoEra, setDemoEra] = useState<PathVisualEra>('BRONZE_AGE');

  return (
    <div data-testid="gallery-paths-section" className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
            8. Rail Path 4-Bit Explicit Conn (16 Variants · 8px Body · Eras 2–6)
          </h3>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Cardinal N=1, E=2, S=4, W=8 · 8px body [4..11] · 64×64 sheet rows 0–3.
          </p>
        </div>
        <span className="text-[10px] font-mono text-slate-500">
          16 variants · 64×64 P8.4 PNG ready
        </span>
      </div>

      {/* Live Composite Demo */}
      <div
        data-testid="gallery-paths-demo"
        className="rounded-xl border border-emerald-300 dark:border-emerald-800 p-3 space-y-3 bg-emerald-50/50 dark:bg-emerald-950/20"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
            Live Rail Topology Preview ({demoEra})
          </span>
          <div className="flex flex-wrap gap-1">
            {PATH_VISUAL_ERAS.map((eraOpt) => (
              <button
                key={eraOpt}
                type="button"
                onClick={() => setDemoEra(eraOpt)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                  demoEra === eraOpt
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                }`}
              >
                {eraOpt.replace('_AGE', '')}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PATH_GALLERY_DEMO_PATTERNS.map((pattern) => {
            const previewMap = computeEffectiveRailPathsForPreview(pattern.tiles, []);
            return (
              <div
                key={pattern.id}
                data-testid={`gallery-paths-demo-${pattern.id}`}
                className="flex flex-col items-center gap-1.5 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <div
                  className="bg-[#84c669] p-1 rounded border border-slate-300 dark:border-slate-700 grid gap-0"
                  style={{ gridTemplateColumns: `repeat(${pattern.cols}, 24px)` }}
                >
                  {Array.from({ length: pattern.cols * pattern.rows }, (_, idx) => {
                    const gx = idx % pattern.cols;
                    const gy = Math.floor(idx / pattern.cols);
                    const key = `${gx},${gy}`;
                    const entry = previewMap.get(key);
                    if (!entry) {
                      return <div key={key} className="w-6 h-6" />;
                    }
                    const baseSpec = getPathSpriteSpec(demoEra, entry.conn);
                    const hasCutEast = (entry.blocked & PATH_CONN_E) !== 0;
                    return (
                      <div key={key} className="relative w-6 h-6">
                        <PixelSprite sprite={baseSpec.sprite} width={24} height={24} />
                        {hasCutEast && (
                          <span
                            aria-hidden="true"
                            className="absolute right-0 top-1 bottom-1 w-0.5 border-r-2 border-dashed border-amber-500 translate-x-[1px]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <span className="text-[10px] font-mono text-slate-600 dark:text-slate-300 text-center">
                  {pattern.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        {PATH_VISUAL_ERAS.map((visualEra) => {
          const theme = PATH_ERA_THEMES[visualEra];
          const specs = getAllPathSpritesForEra(visualEra);
          return (
            <div
              key={visualEra}
              data-testid={`gallery-paths-era-${visualEra}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/60 dark:bg-slate-900/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {visualEra} · {theme.styleKey}
                </span>
                <span className="text-[9px] font-mono text-slate-500">16×16px · 64×64</span>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {specs.map((spec) => {
                  const variant = PATH_BITMASK_VARIANTS[spec.bitmask];
                  return (
                    <div
                      key={spec.bitmask}
                      className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="w-8 h-8 rounded bg-[#84c669] flex items-center justify-center border border-slate-300 dark:border-slate-700">
                        <PixelSprite sprite={spec.sprite} width={32} height={32} />
                      </div>
                      <span className="text-[8px] font-mono text-slate-600 dark:text-slate-300 text-center leading-tight">
                        {`${spec.bitmask} · ${variant.slug}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
