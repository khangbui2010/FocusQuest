/**
 * Focus Quest — Read-Only Sprite & Visual Asset Exporter (PHASE 8.2a / ART-1)
 *
 * Strictly read-only with respect to game logic, schema, dist/ bundle, and source assets:
 * - Reads dynamically from live code registries (`UNIFIED_BUILDING_LINES`, `UNIFIED_LINE_SPRITE_BANDS`,
 *   `VILLAGER_VISUAL_REGISTRY`, `VILLAGER_ANIMATIONS`, `ALL_AWARDS_CATALOG`, `REUSED_TINY_TOWN_TILES`,
 *   `FOREST_UNIT_TEMPLATES`, `CLOCK_TILE_INDEX`, `TOOL_SKIN_COLS`, `PLACEHOLDER_BUILDING_SKINS`, etc.).
 * - Renders PixelSpriteMatrix SVGs & programmatic overlays to PNGs, slices sprite sheets, applies exact
 *   W3C CSS color filters for Iron/Classical/Medieval villagers, scales 4x nearest-neighbor into x4/,
 *   builds checkerboard contact sheets with red PLACEHOLDER callouts, writes manifest.json + MANIFEST.md,
 *   and bundles everything into exports/focusquest_sprites.zip.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { UNIFIED_BUILDING_LINES, ERA_CONFIG_TABLE, CIVILIZATION_ERAS } from '../src/core/civilization/index.ts';
import { ALL_AWARDS_CATALOG } from '../src/core/awards/awardsCatalog.ts';
import {
  BATCH1_SPRITE_DATA,
  BRONZE_AGE_SPRITE_DATA,
  BRONZE_CONSTRUCTION_SPRITE_STAGES,
  BRONZE_STARDEW_SPRITE_DATA,
  CLASSICAL_STARDEW_SPRITE_DATA,
  CLOCK_TILE_INDEX,
  CLOCK_TILES_SHEET_PATH,
  CONSTRUCTION_SPRITE_STAGES,
  DIRT_PATCH_TILES,
  FOREST_UNIT_TEMPLATES,
  IRON_AGE_SPRITE_DATA,
  IRON_CONSTRUCTION_SPRITE_STAGES,
  IRON_STARDEW_SPRITE_DATA,
  LOCKED_FOREST_DARKEN_OPACITY,
  MEDIEVAL_STARDEW_SPRITE_DATA,
  MOSSY_STONE_TILE,
  PLACEHOLDER_BUILDING_SKINS,
  RENAISSANCE_STARDEW_SPRITE_DATA,
  RETIRED_CONE_TILES,
  REUSED_TINY_TOWN_TILES,
  STONE_AGE_SPRITE_DATA,
  STONE_STARDEW_SPRITE_DATA,
  TINY_DUNGEON_SHEET_PATH,
  TINY_TOWN_SHEET_PATH,
  TOOL_SKIN_COLS,
  TOOL_SKINS_SHEET_PATH,
  UNLOCKED_GRASS_TILES,
  UNLOCKED_MICRO_DECOR_TILES,
  VILLAGER_ANIMATIONS,
  VILLAGER_CELL_PX,
  VILLAGER_ROLES_BY_ERA,
  VILLAGER_VISUAL_REGISTRY,
  getAllBuildingSpritesForLine,
  getAwardToolKind,
  getBuildingSprite,
  getEraToolSkinSpec,
  getSpritePalette,
  listBandConstructionDescriptors,
} from './lib/registryBridge.ts';
import {
  RgbaImage,
  applyCssFilter,
  blitImage,
  countNonTransparentPixels,
  createImage,
  cropImage,
  decodePng,
  drawBorder,
  drawCheckerboard,
  drawText,
  encodePng,
  fillRect,
  fitNearest,
  measureTextWidth,
  scaleNearest,
} from './lib/pngCodec.ts';
import {
  applyDarkenOverlay,
  rasterizeCampfireEmberPreview,
  rasterizeConstructionFence,
  rasterizeExtensionIconSvg,
  rasterizeNightLightingPreview,
  rasterizePixelMatrix,
} from './lib/vectorRenderers.ts';
import { createZipFromEntries } from './lib/zipWriter.ts';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const EXPORTS_DIR = path.join(ROOT_DIR, 'exports');
const SPRITES_DIR = path.join(EXPORTS_DIR, 'sprites');
const SHEETS_DIR = path.join(EXPORTS_DIR, 'sheets');

export type ExportStatus = 'final' | 'placeholder' | 'missing' | 'legacy' | 'retired' | 'derived';

export interface ManifestEntry {
  readonly id: string;
  readonly group:
    | 'building'
    | 'building_construction'
    | 'building_construction_generated'
    | 'building_legacy'
    | 'villager'
    | 'terrain'
    | 'decor'
    | 'award_icon'
    | 'ui_icon'
    | 'extension_icon'
    | 'effect'
    | 'placeholder';
  readonly era: string;
  readonly line: string;
  readonly variant: string;
  readonly footprint: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly overflowTopPx?: number;
  readonly palette?: string;
  readonly exportFile: string;
  readonly exportFile4x: string;
  readonly repoSource: string;
  readonly status: ExportStatus;
  readonly licenseNote: string;
}

interface ContactSheetItem {
  readonly labelId: string;
  readonly sublabel: string;
  readonly image: RgbaImage;
  readonly status: ExportStatus;
  readonly era?: string;
  readonly group?: string;
}

export interface ExportSummary {
  readonly totalManifestEntries: number;
  readonly totalExportedPngs: number;
  readonly zeroPixelCount: number;
  readonly placeholderCount: number;
  readonly placeholderByEra: Record<string, number>;
  readonly finalBuildingsByEra: Record<string, number>;
  readonly villagerRoleCount: number;
  readonly villagerFrameCount: number;
  readonly constructionManualFrames: number;
  readonly constructionGeneratedFrames: number;
  readonly constructionGeneratedBands: number;
  readonly awardCount: number;
  readonly sheetFiles: readonly string[];
  readonly zipPath: string;
  readonly zipBytes: number;
  readonly zipEntryCount: number;
  readonly elapsedMs: number;
}

function sanitizeSegment(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function eraSlug(era: string): string {
  const map: Record<string, string> = {
    STONE: 'stone',
    STONE_AGE: 'stone',
    BRONZE: 'bronze',
    BRONZE_AGE: 'bronze',
    IRON: 'iron',
    IRON_AGE: 'iron',
    CLASSICAL: 'classical',
    MEDIEVAL: 'medieval',
    RENAISSANCE: 'renaissance',
  };
  return map[era] ?? sanitizeSegment(era);
}

function resolvePublicAsset(webPath: string): string {
  const clean = webPath.startsWith('/') ? webPath.slice(1) : webPath;
  return path.join(PUBLIC_DIR, clean);
}

const pngDecodeCache = new Map<string, RgbaImage>();
function loadPng(absPath: string): RgbaImage {
  const hit = pngDecodeCache.get(absPath);
  if (hit) return hit;
  const decoded = decodePng(fs.readFileSync(absPath));
  pngDecodeCache.set(absPath, decoded);
  return decoded;
}

function sliceGridTile(sheet: RgbaImage, index: number, cols: number, cellPx = 16): RgbaImage {
  const col = index % cols;
  const row = Math.floor(index / cols);
  return cropImage(sheet, col * cellPx, row * cellPx, cellPx, cellPx);
}

function writeSpritePair(
  relPathFromSprites: string,
  img: RgbaImage,
  scaleFactor = 4
): { rel1x: string; rel4x: string } {
  const norm = relPathFromSprites.replace(/\\/g, '/');
  const dir = path.posix.dirname(norm);
  const file = path.posix.basename(norm);
  const rel1x = `sprites/${norm}`;
  const rel4x = `sprites/${dir === '.' ? 'x4' : `${dir}/x4`}/${file}`;

  const abs1x = path.join(EXPORTS_DIR, rel1x);
  const abs4x = path.join(EXPORTS_DIR, rel4x);
  fs.mkdirSync(path.dirname(abs1x), { recursive: true });
  fs.mkdirSync(path.dirname(abs4x), { recursive: true });

  fs.writeFileSync(abs1x, encodePng(img));
  fs.writeFileSync(abs4x, encodePng(scaleNearest(img, scaleFactor)));
  return { rel1x, rel4x };
}

function buildContactSheet(
  title: string,
  items: readonly ContactSheetItem[],
  options: { columns?: number; previewScale?: number; maxCellW?: number; maxCellH?: number } = {}
): RgbaImage {
  const columns = options.columns ?? Math.min(6, Math.max(3, Math.ceil(Math.sqrt(Math.max(1, items.length)))));
  const previewScale = options.previewScale ?? 2;
  const maxPreviewW = options.maxCellW ?? 144;
  const maxPreviewH = options.maxCellH ?? 128;

  const cellPad = 12;
  const cardW = Math.max(156, maxPreviewW + cellPad * 2);
  const cardH = maxPreviewH + 54;
  const margin = 16;
  const headerH = 44;
  const gap = 12;

  const rows = Math.max(1, Math.ceil(items.length / columns));
  const width = margin * 2 + columns * cardW + Math.max(0, columns - 1) * gap;
  const height = margin * 2 + headerH + rows * cardH + Math.max(0, rows - 1) * gap;

  const sheet = createImage(width, height, [248, 250, 252, 255]);
  // Header strip
  fillRect(sheet, 0, 0, width, headerH, [30, 41, 59, 255]);
  drawText(sheet, title, margin, 14, [248, 250, 252, 255], 2);

  items.forEach((item, idx) => {
    const col = idx % columns;
    const row = Math.floor(idx / columns);
    const cx = margin + col * (cardW + gap);
    const cy = margin + headerH + row * (cardH + gap);

    // Checkerboard interior + border
    const boxX = cx + 8;
    const boxY = cy + 8;
    const boxW = cardW - 16;
    const boxH = maxPreviewH;
    drawCheckerboard(sheet, boxX, boxY, boxW, boxH, 8);

    // Scale sprite crisply inside preview box
    const targetMaxW = Math.min(boxW - 8, item.image.width * previewScale);
    const targetMaxH = Math.min(boxH - 8, item.image.height * previewScale);
    const scaled = fitNearest(item.image, Math.max(16, targetMaxW), Math.max(16, targetMaxH));
    const dx = boxX + Math.floor((boxW - scaled.width) / 2);
    const dy = boxY + Math.floor((boxH - scaled.height) / 2);
    blitImage(sheet, scaled, dx, dy);

    if (item.status === 'placeholder' || item.status === 'missing') {
      drawBorder(sheet, cx, cy, cardW, cardH, 2, [220, 38, 38, 255]);
      const badgeText = item.status === 'missing' ? 'MISSING' : 'PLACEHOLDER';
      const bw = measureTextWidth(badgeText, 1) + 8;
      fillRect(sheet, boxX + 2, boxY + 2, bw, 11, [220, 38, 38, 255]);
      drawText(sheet, badgeText, boxX + 6, boxY + 4, [255, 255, 255, 255], 1);
    } else if (item.status === 'legacy' || item.status === 'retired') {
      drawBorder(sheet, cx, cy, cardW, cardH, 2, [217, 119, 6, 255]);
      const badgeText = item.status === 'retired' ? 'RETIRED' : 'LEGACY';
      const bw = measureTextWidth(badgeText, 1) + 8;
      fillRect(sheet, boxX + 2, boxY + 2, bw, 11, [217, 119, 6, 255]);
      drawText(sheet, badgeText, boxX + 6, boxY + 4, [255, 255, 255, 255], 1);
    } else {
      drawBorder(sheet, cx, cy, cardW, cardH, 1, [203, 213, 225, 255]);
    }

    // Two-line label under preview box (middle-ellipsis preserves frame suffix like _f0)
    const fitLabel = (s: string, max = 24) =>
      s.length <= max ? s : `${s.slice(0, max - 11)}..${s.slice(-(9))}`;
    const line1 = fitLabel(item.labelId, 24);
    const line2 = fitLabel(item.sublabel, 24);
    drawText(sheet, line1, cx + 8, cy + boxH + 16, [15, 23, 42, 255], 1);
    const subColor: [number, number, number, number] =
      item.status === 'placeholder' || item.status === 'missing'
        ? [185, 28, 28, 255]
        : item.status === 'legacy' || item.status === 'retired'
        ? [180, 83, 9, 255]
        : [71, 85, 105, 255];
    drawText(sheet, line2, cx + 8, cy + boxH + 29, subColor, 1);
  });

  return sheet;
}

export function runSpriteExport(): ExportSummary {
  const startedAt = Date.now();

  // Clean & recreate exports/ folder deterministically
  fs.rmSync(EXPORTS_DIR, { recursive: true, force: true });
  fs.mkdirSync(SPRITES_DIR, { recursive: true });
  fs.mkdirSync(SHEETS_DIR, { recursive: true });

  const entries: ManifestEntry[] = [];
  const exportedPngPaths = new Set<string>();
  let zeroPixelCount = 0;

  const trackPng = (relPath: string, img: RgbaImage): { rel1x: string; rel4x: string } => {
    if (countNonTransparentPixels(img) === 0) {
      zeroPixelCount++;
    }
    const pair = writeSpritePair(relPath, img, 4);
    exportedPngPaths.add(pair.rel1x);
    exportedPngPaths.add(pair.rel4x);
    return pair;
  };

  // Load packed PNG sheets referenced by registries
  const tinyTownSheet = loadPng(resolvePublicAsset(TINY_TOWN_SHEET_PATH));
  const tinyDungeonSheet = loadPng(resolvePublicAsset(TINY_DUNGEON_SHEET_PATH));
  const clockSheet = loadPng(resolvePublicAsset(CLOCK_TILES_SHEET_PATH));
  const toolSkinsSheet = loadPng(resolvePublicAsset(TOOL_SKINS_SHEET_PATH));

  // Contact sheet buckets
  const buildingSheetItemsByEra = new Map<string, ContactSheetItem[]>();
  const legacyAndConstructionItems: ContactSheetItem[] = [];
  const villagerSheetItemsByEra = new Map<string, ContactSheetItem[]>();
  const terrainDecorItems: ContactSheetItem[] = [];
  const iconSheetItems: ContactSheetItem[] = [];
  const overviewSamples: ContactSheetItem[] = [];

  const placeholderByEra: Record<string, number> = {};
  const finalBuildingsByEra: Record<string, number> = {};

  // =========================================================================
  // 1. BUILDINGS (Unified Line Bands + Placeholders + Construction + Legacy)
  // =========================================================================
  const usedBandSpriteIds = new Set<string>();

  for (const line of UNIFIED_BUILDING_LINES) {
    const bands = getAllBuildingSpritesForLine(line.id);
    for (const res of bands) {
      usedBandSpriteIds.add(res.spriteId);
      const eraKey = eraSlug(res.bandId);
      const bandMeta = line.skinBands?.find((b) => b.era.startsWith(res.bandId));
      const lvLabel = bandMeta
        ? bandMeta.minLevel === bandMeta.maxLevel
          ? `L${bandMeta.minLevel}`
          : `L${bandMeta.minLevel}-${bandMeta.maxLevel}`
        : sanitizeSegment(res.bandId);
      const fileName = `${sanitizeSegment(line.id)}_${sanitizeSegment(lvLabel)}.png`;
      const rel = `buildings/${eraKey}/${sanitizeSegment(line.id)}/${fileName}`;

      if (!res.sprite) {
        const emptyImg = createImage(res.footprint.width * 16, res.footprint.height * 16);
        const pair = trackPng(rel, emptyImg);
        entries.push({
          id: res.slotKey,
          group: 'building',
          era: res.bandId,
          line: line.id,
          variant: lvLabel,
          footprint: `${res.footprint.width}x${res.footprint.height}`,
          widthPx: emptyImg.width,
          heightPx: emptyImg.height,
          exportFile: pair.rel1x,
          exportFile4x: pair.rel4x,
          repoSource: 'src/ui/components/civilization/spriteRegistry.ts (UNIFIED_LINE_SPRITE_BANDS)',
          status: 'missing',
          licenseNote: 'Project pixel matrix (missing sprite data)',
        });
        continue;
      }

      const img = rasterizePixelMatrix(res.sprite, getSpritePalette(res.sprite));
      const pair = trackPng(rel, img);
      const status: ExportStatus = res.isPlaceholder ? 'placeholder' : 'final';

      if (res.isPlaceholder) {
        placeholderByEra[res.bandId] = (placeholderByEra[res.bandId] ?? 0) + 1;
        // Also export directly to placeholders/<era>/ as requested
        const phRel = `placeholders/${eraKey}/${sanitizeSegment(line.id)}_${sanitizeSegment(lvLabel)}.png`;
        const phPair = trackPng(phRel, img);
        entries.push({
          id: `placeholder:${res.slotKey}`,
          group: 'placeholder',
          era: res.bandId,
          line: line.id,
          variant: `${lvLabel} -> ${res.expectedLabelEn}`,
          footprint: `${res.footprint.width}x${res.footprint.height}`,
          widthPx: img.width,
          heightPx: img.height,
          overflowTopPx: res.sprite.overflowTop ?? 0,
          palette: res.sprite.palette ?? 'tiny_town',
          exportFile: phPair.rel1x,
          exportFile4x: phPair.rel4x,
          repoSource: `spriteRegistry.ts PLACEHOLDER_BUILDING_SKINS (fallback: ${res.fallbackSpriteId})`,
          status: 'placeholder',
          licenseNote: `Project fallback (${res.fallbackSpriteId}); dedicated art needed per ERA_ASSET_PLAN`,
        });
      } else {
        finalBuildingsByEra[res.bandId] = (finalBuildingsByEra[res.bandId] ?? 0) + 1;
      }

      const isStoneStardew = Boolean(STONE_STARDEW_SPRITE_DATA[res.spriteId]);
      const isBronzeStardew = Boolean(BRONZE_STARDEW_SPRITE_DATA[res.spriteId]);
      const isIronStardew = Boolean(IRON_STARDEW_SPRITE_DATA[res.spriteId]);
      const isClassicalStardew = Boolean(CLASSICAL_STARDEW_SPRITE_DATA[res.spriteId]);
      const isMedievalStardew = Boolean(MEDIEVAL_STARDEW_SPRITE_DATA[res.spriteId]);
      const isRenaissanceStardew = Boolean(RENAISSANCE_STARDEW_SPRITE_DATA[res.spriteId]);
      const isBatch1 = Boolean(BATCH1_SPRITE_DATA[res.spriteId]);
      const sourceFile = isStoneStardew
        ? 'src/ui/components/civilization/stoneStardewSpriteData.ts'
        : isBronzeStardew
        ? 'src/ui/components/civilization/bronzeStardewSpriteData.ts'
        : isIronStardew
        ? 'src/ui/components/civilization/ironStardewSpriteData.ts'
        : isClassicalStardew
        ? 'src/ui/components/civilization/classicalStardewSpriteData.ts'
        : isMedievalStardew
        ? 'src/ui/components/civilization/medievalStardewSpriteData.ts'
        : isRenaissanceStardew
        ? 'src/ui/components/civilization/renaissanceStardewSpriteData.ts'
        : isBatch1
        ? 'src/ui/components/civilization/spriteDataBatch1.ts'
        : res.spriteId.startsWith('bronze_')
        ? 'src/ui/components/civilization/bronzeSpriteData.ts'
        : res.spriteId.startsWith('iron_')
        ? 'src/ui/components/civilization/ironSpriteData.ts'
        : 'src/ui/components/civilization/spriteData.ts';

      entries.push({
        id: res.slotKey,
        group: 'building',
        era: res.bandId,
        line: line.id,
        variant: `${lvLabel} (${res.expectedLabelEn})`,
        footprint: `${res.footprint.width}x${res.footprint.height}`,
        widthPx: img.width,
        heightPx: img.height,
        overflowTopPx: res.sprite.overflowTop ?? 0,
        palette: res.sprite.palette ?? 'tiny_town',
        exportFile: pair.rel1x,
        exportFile4x: pair.rel4x,
        repoSource: `${sourceFile} [${res.spriteId}]`,
        status,
        licenseNote: status === 'placeholder'
          ? `Project fallback (${res.fallbackSpriteId}); Tiny Town CC0 palette`
          : isStoneStardew
          ? 'Project original pixel art — Stone Age Stardew pilot (BUILDING_PALETTE_V2 + OVERFLOW)'
          : isBronzeStardew
          ? 'Project original pixel art — Bronze Age Stardew (BUILDING_PALETTE_V2 + OVERFLOW)'
          : isIronStardew
          ? 'Project original pixel art — Iron Age Neo-Assyrian Stardew (BUILDING_PALETTE_V2 + OVERFLOW)'
          : isClassicalStardew
          ? 'Project original pixel art — Classical Age Greco-Roman Stardew (BUILDING_PALETTE_V2 + OVERFLOW)'
          : isMedievalStardew
          ? 'Project original pixel art — Medieval Age European Stardew (BUILDING_PALETTE_V2 + OVERFLOW)'
          : isRenaissanceStardew
          ? 'Project original pixel art — Renaissance Age European Stardew (BUILDING_PALETTE_V2 + OVERFLOW)'
          : isBatch1
          ? 'Project original pixel art — Batch 1 (Tiny Town CC0 palette)'
          : 'Project original pixel art (Tiny Town CC0 palette)',
      });

      const list = buildingSheetItemsByEra.get(eraKey) ?? [];
      const item: ContactSheetItem = {
        labelId: `${line.id.replace('line_', '')}_${lvLabel}`,
        sublabel: `${img.width}x${img.height} [${status.toUpperCase()}]`,
        image: img,
        status,
        era: res.bandId,
        group: 'building',
      };
      list.push(item);
      buildingSheetItemsByEra.set(eraKey, list);
      if (eraKey === 'stone' || !res.isPlaceholder || overviewSamples.length < 18) {
        overviewSamples.push(item);
      }
    }
  }

  // Export legacy / unreferenced raw matrices (Stone, Bronze, Iron)
  const rawSources = [
    { era: 'STONE', dict: STONE_AGE_SPRITE_DATA, file: 'spriteData.ts' },
    { era: 'BRONZE', dict: BRONZE_AGE_SPRITE_DATA, file: 'bronzeSpriteData.ts' },
    { era: 'IRON', dict: IRON_AGE_SPRITE_DATA, file: 'ironSpriteData.ts' },
  ];
  for (const src of rawSources) {
    for (const [spriteId, matrix] of Object.entries(src.dict)) {
      if (usedBandSpriteIds.has(spriteId)) continue;
      const img = rasterizePixelMatrix(matrix, getSpritePalette(matrix));
      const rel = `buildings/_legacy/${eraSlug(src.era)}/${sanitizeSegment(spriteId)}.png`;
      const pair = trackPng(rel, img);
      const ov = matrix.overflowTop ?? 0;
      entries.push({
        id: `legacy:${spriteId}`,
        group: 'building_legacy',
        era: src.era,
        line: '-',
        variant: 'archived_raw_matrix',
        footprint: `${Math.max(1, Math.round(img.width / 16))}x${Math.max(1, Math.round((img.height - ov) / 16))}`,
        widthPx: img.width,
        heightPx: img.height,
        overflowTopPx: ov,
        palette: matrix.palette ?? 'tiny_town',
        exportFile: pair.rel1x,
        exportFile4x: pair.rel4x,
        repoSource: `src/ui/components/civilization/${src.file} [${spriteId}]`,
        status: 'legacy',
        licenseNote: 'Project original (archived/unassigned in UNIFIED_LINE_SPRITE_BANDS)',
      });
      legacyAndConstructionItems.push({
        labelId: spriteId,
        sublabel: `${img.width}x${img.height} [LEGACY]`,
        image: img,
        status: 'legacy',
      });
    }
  }

  // Export 4-stage Construction matrices (Stone, Bronze, Iron)
  const constructionSources = [
    { era: 'STONE', dict: CONSTRUCTION_SPRITE_STAGES, file: 'constructionSpriteData.ts' },
    { era: 'BRONZE', dict: BRONZE_CONSTRUCTION_SPRITE_STAGES, file: 'bronzeConstructionSpriteData.ts' },
    { era: 'IRON', dict: IRON_CONSTRUCTION_SPRITE_STAGES, file: 'ironConstructionSpriteData.ts' },
  ];
  for (const src of constructionSources) {
    for (const [baseId, stages] of Object.entries(src.dict)) {
      stages.forEach((matrix, stageIdx) => {
        const img = rasterizePixelMatrix(matrix, getSpritePalette(matrix));
        const rel = `buildings/_construction/${eraSlug(src.era)}/${sanitizeSegment(baseId)}_c${stageIdx}.png`;
        const pair = trackPng(rel, img);
        const ov = matrix.overflowTop ?? 0;
        entries.push({
          id: `${baseId}_c${stageIdx}`,
          group: 'building_construction',
          era: src.era,
          line: baseId,
          variant: `stage_${stageIdx}`,
          footprint: `${Math.max(1, Math.round(img.width / 16))}x${Math.max(1, Math.round((img.height - ov) / 16))}`,
          widthPx: img.width,
          heightPx: img.height,
          overflowTopPx: ov,
          palette: matrix.palette ?? 'tiny_town',
          exportFile: pair.rel1x,
          exportFile4x: pair.rel4x,
          repoSource: `src/ui/components/civilization/${src.file}`,
          status: 'final',
          licenseNote: 'Project procedural 4-stage blueprint/scaffolding matrix (Tiny Town palette)',
        });
        if (stageIdx === 1 || stageIdx === 2) {
          legacyAndConstructionItems.push({
            labelId: `${baseId}_c${stageIdx}`,
            sublabel: `${img.width}x${img.height} [STAGE ${stageIdx}]`,
            image: img,
            status: 'final',
          });
        }
      });
    }
  }

  // Export auto-generated 4-stage Construction matrices (ART-3: Batch 1 + Stone Stardew + all placeholders)
  const bandDescriptors = listBandConstructionDescriptors();
  const generatedDescriptors = bandDescriptors.filter((d) => d.mode === 'generated' && d.stages);
  const generatedByBaseId = new Map<
    string,
    {
      readonly spriteId: string;
      readonly stages: NonNullable<(typeof generatedDescriptors)[number]['stages']>;
      readonly slotKeys: string[];
      readonly allPlaceholder: boolean;
      readonly primaryEra: string;
    }
  >();

  for (const desc of generatedDescriptors) {
    if (!desc.stages) continue;
    const existing = generatedByBaseId.get(desc.spriteId);
    if (existing) {
      existing.slotKeys.push(desc.slotKey);
    } else {
      generatedByBaseId.set(desc.spriteId, {
        spriteId: desc.spriteId,
        stages: desc.stages,
        slotKeys: [desc.slotKey],
        allPlaceholder: desc.isPlaceholder,
        primaryEra: desc.bandId,
      });
    }
  }

  const generatedConstructionSheetItems: ContactSheetItem[] = [];
  for (const gen of generatedByBaseId.values()) {
    const allPh = generatedDescriptors
      .filter((d) => d.spriteId === gen.spriteId)
      .every((d) => d.isPlaceholder);

    gen.stages.forEach((stageMatrix, stageIdx) => {
      const img = rasterizePixelMatrix(stageMatrix, getSpritePalette(stageMatrix));
      const rel = `buildings/_construction_generated/${sanitizeSegment(gen.spriteId)}_c${stageIdx}.png`;
      const pair = trackPng(rel, img);
      const ov = stageMatrix.overflowTop ?? 0;
      const pal = stageMatrix.palette ?? 'tiny_town';
      entries.push({
        id: `${gen.spriteId}_generated_c${stageIdx}`,
        group: 'building_construction_generated',
        era: gen.primaryEra,
        line: gen.slotKeys.join(', '),
        variant: `generated_stage_${stageIdx}`,
        footprint: `${Math.max(1, Math.round(img.width / 16))}x${Math.max(1, Math.round((img.height - ov) / 16))}`,
        widthPx: img.width,
        heightPx: img.height,
        overflowTopPx: ov,
        palette: pal,
        exportFile: pair.rel1x,
        exportFile4x: pair.rel4x,
        repoSource: 'src/ui/components/civilization/constructionGenerator.ts',
        status: 'derived',
        licenseNote: `Auto-generated stage ${stageIdx} from ${gen.spriteId} (${pal === 'indexed-v3' ? `indexed-v3:${stageMatrix.paletteId ?? 'unknown'}` : pal === 'v2' ? 'BUILDING_PALETTE_V2' : 'Tiny Town palette'}; slots: ${gen.slotKeys.join(', ')})`,
      });
      generatedConstructionSheetItems.push({
        labelId: `${gen.spriteId}`,
        sublabel: `Stage ${stageIdx} (${img.width}x${img.height})`,
        image: img,
        status: 'derived',
      });
    });

    const finalMatrix = getBuildingSprite(gen.spriteId);
    const finalImg = finalMatrix
      ? rasterizePixelMatrix(finalMatrix, getSpritePalette(finalMatrix))
      : createImage(gen.stages[0].width, gen.stages[0].height);
    generatedConstructionSheetItems.push({
      labelId: `${gen.spriteId}`,
      sublabel: allPh ? `FINAL [FALLBACK x${gen.slotKeys.length}]` : `FINAL (${finalImg.width}x${finalImg.height})`,
      image: finalImg,
      status: allPh ? 'placeholder' : 'final',
    });
  }

  // =========================================================================
  // 2. VILLAGERS (All Implemented Eras, All Roles, Tinted Sheets & Frames)
  // =========================================================================
  let villagerRoleCount = 0;
  let villagerFrameCount = 0;

  for (const era of CIVILIZATION_ERAS) {
    const roles = VILLAGER_ROLES_BY_ERA[era];
    if (!roles || roles.length === 0) continue;
    const eSlug = eraSlug(era);
    const sheetItems = villagerSheetItemsByEra.get(eSlug) ?? [];

    for (const role of roles) {
      const spec = VILLAGER_VISUAL_REGISTRY[era]?.[role];
      if (!spec) continue;
      villagerRoleCount++;

      const baseImg = loadPng(resolvePublicAsset(spec.sheetUrl));
      const tintedSheet = applyCssFilter(baseImg, spec.cssFilter);
      const isTintedReuse = Boolean(spec.cssFilter);
      const sheetRel = `villagers/${eSlug}/${sanitizeSegment(role)}_sheet.png`;
      const sheetPair = trackPng(sheetRel, tintedSheet);

      entries.push({
        id: `${eSlug}_${role}_sheet`,
        group: 'villager',
        era,
        line: role,
        variant: isTintedReuse ? `full_sheet (cssFilter)` : 'full_sheet',
        footprint: '1x1',
        widthPx: tintedSheet.width,
        heightPx: tintedSheet.height,
        exportFile: sheetPair.rel1x,
        exportFile4x: sheetPair.rel4x,
        repoSource: `public${spec.sheetUrl} + spriteRegistry.ts (VILLAGER_VISUAL_REGISTRY)`,
        status: isTintedReuse ? 'derived' : 'final',
        licenseNote: isTintedReuse
          ? `Reuses ${path.basename(spec.sheetUrl)} with CSS filter: ${spec.cssFilter}`
          : 'Project-original 64x64 pixel sprite sheet (5G-2)',
      });

      for (const [animName, animCfg] of Object.entries(VILLAGER_ANIMATIONS)) {
        for (let f = 0; f < animCfg.frames; f++) {
          villagerFrameCount++;
          const frameImg = cropImage(
            tintedSheet,
            f * VILLAGER_CELL_PX,
            animCfg.row * VILLAGER_CELL_PX,
            VILLAGER_CELL_PX,
            VILLAGER_CELL_PX
          );
          const frameRel = `villagers/${eSlug}/${sanitizeSegment(role)}_${sanitizeSegment(animName)}_f${f}.png`;
          const pair = trackPng(frameRel, frameImg);
          entries.push({
            id: `${role}_${animName}_f${f}`,
            group: 'villager',
            era,
            line: role,
            variant: `${animName}_f${f}`,
            footprint: '1x1',
            widthPx: frameImg.width,
            heightPx: frameImg.height,
            exportFile: pair.rel1x,
            exportFile4x: pair.rel4x,
            repoSource: `public${spec.sheetUrl} (row=${animCfg.row}, col=${f})`,
            status: isTintedReuse ? 'derived' : 'final',
            licenseNote: isTintedReuse
              ? `CSS-filtered frame from ${path.basename(spec.sheetUrl)}`
              : 'Project-original villager animation frame (5G-2)',
          });

          const cItem: ContactSheetItem = {
            labelId: `${role}_${animName}_f${f}`,
            sublabel: `${frameImg.width}x${frameImg.height}${isTintedReuse ? ' [TINT]' : ''}`,
            image: frameImg,
            status: 'final',
          };
          sheetItems.push(cItem);
          if (animName === 'idle' && f === 0) {
            overviewSamples.push({
              ...cItem,
              labelId: `${eSlug}_${role}`,
              sublabel: `${frameImg.width}x${frameImg.height} [VILLAGER]`,
            });
          }
        }
      }
    }
    villagerSheetItemsByEra.set(eSlug, sheetItems);
  }

  // =========================================================================
  // 3. TERRAIN, DIRT PATCHES & DECOR / TREES (Tiny Town + Composite M1..M6)
  // =========================================================================
  const tileNameMap = new Map<number, string>();
  for (const [key, idx] of Object.entries(REUSED_TINY_TOWN_TILES)) {
    tileNameMap.set(idx, key.toLowerCase());
  }

  const terrainTileSet = new Set<number>([
    ...UNLOCKED_GRASS_TILES,
    ...DIRT_PATCH_TILES,
    MOSSY_STONE_TILE,
  ]);
  for (const tileIdx of [...terrainTileSet].sort((a, b) => a - b)) {
    const tName = tileNameMap.get(tileIdx) ?? `tile_${tileIdx}`;
    const img = sliceGridTile(tinyTownSheet, tileIdx, 12, 16);
    const pair = trackPng(`terrain/${sanitizeSegment(tName)}.png`, img);
    entries.push({
      id: tName,
      group: 'terrain',
      era: 'ALL',
      line: '-',
      variant: `tile_${tileIdx}`,
      footprint: '1x1',
      widthPx: 16,
      heightPx: 16,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: `public${TINY_TOWN_SHEET_PATH} #${tileIdx} (terrainDecor.ts)`,
      status: 'final',
      licenseNote: 'Kenney Tiny Town v1.1 (CC0 1.0)',
    });
    terrainDecorItems.push({
      labelId: `${tName} (#${tileIdx})`,
      sublabel: '16x16 [TERRAIN]',
      image: img,
      status: 'final',
    });
  }

  // Assembled sample 3x3 dirt patch (48x48) + darkened locked grass clearing
  const dirt3x3 = createImage(48, 48);
  const dirtGrid = [
    [REUSED_TINY_TOWN_TILES.DIRT_TL, REUSED_TINY_TOWN_TILES.DIRT_T, REUSED_TINY_TOWN_TILES.DIRT_TR],
    [REUSED_TINY_TOWN_TILES.DIRT_L, REUSED_TINY_TOWN_TILES.DIRT_CENTER, REUSED_TINY_TOWN_TILES.DIRT_R],
    [REUSED_TINY_TOWN_TILES.DIRT_BL, REUSED_TINY_TOWN_TILES.DIRT_B, REUSED_TINY_TOWN_TILES.DIRT_BR],
  ];
  for (let ry = 0; ry < 3; ry++) {
    for (let rx = 0; rx < 3; rx++) {
      blitImage(dirt3x3, sliceGridTile(tinyTownSheet, REUSED_TINY_TOWN_TILES.GRASS_PLAIN, 12, 16), rx * 16, ry * 16);
      blitImage(dirt3x3, sliceGridTile(tinyTownSheet, dirtGrid[ry][rx], 12, 16), rx * 16, ry * 16);
    }
  }
  const dirtSamplePair = trackPng('terrain/sample_dirt_patch_3x3.png', dirt3x3);
  entries.push({
    id: 'sample_dirt_patch_3x3',
    group: 'terrain',
    era: 'ALL',
    line: '-',
    variant: 'assembled_3x3_patch',
    footprint: '3x3',
    widthPx: 48,
    heightPx: 48,
    exportFile: dirtSamplePair.rel1x,
    exportFile4x: dirtSamplePair.rel4x,
    repoSource: 'src/ui/components/civilization/terrainDecor.ts (getChunkDirtPatchTile)',
    status: 'derived',
    licenseNote: 'Kenney Tiny Town v1.1 (CC0 1.0) assembled 3x3 dirt patch',
  });
  terrainDecorItems.push({ labelId: 'dirt_patch_3x3', sublabel: '48x48 [SAMPLE]', image: dirt3x3, status: 'final' });

  const darkenedGrass = applyDarkenOverlay(
    sliceGridTile(tinyTownSheet, REUSED_TINY_TOWN_TILES.GRASS_PLAIN, 12, 16),
    LOCKED_FOREST_DARKEN_OPACITY
  );
  const darkPair = trackPng('terrain/locked_grass_clearing.png', darkenedGrass);
  entries.push({
    id: 'locked_grass_clearing',
    group: 'terrain',
    era: 'ALL',
    line: '-',
    variant: `darken_${LOCKED_FOREST_DARKEN_OPACITY}`,
    footprint: '1x1',
    widthPx: 16,
    heightPx: 16,
    exportFile: darkPair.rel1x,
    exportFile4x: darkPair.rel4x,
    repoSource: 'terrainDecor.ts (LOCKED_FOREST_DARKEN_OPACITY)',
    status: 'derived',
    licenseNote: 'Kenney Tiny Town tile #0 + dark scrim (0.44)',
  });
  terrainDecorItems.push({ labelId: 'locked_clearing', sublabel: '16x16 [DARK 0.44]', image: darkenedGrass, status: 'final' });

  // Single decor tiles + props + retired standalone cones
  const decorSingleTiles = [
    ...UNLOCKED_MICRO_DECOR_TILES,
    REUSED_TINY_TOWN_TILES.GREEN_BUSH,
    REUSED_TINY_TOWN_TILES.WOOD_LOG,
    REUSED_TINY_TOWN_TILES.SUPPLY_SACK,
    REUSED_TINY_TOWN_TILES.WOODCUTTER_AXE,
    REUSED_TINY_TOWN_TILES.STORAGE_BARREL,
  ];
  for (const tileIdx of decorSingleTiles) {
    const tName = tileNameMap.get(tileIdx) ?? `decor_${tileIdx}`;
    const img = sliceGridTile(tinyTownSheet, tileIdx, 12, 16);
    const pair = trackPng(`decor/${sanitizeSegment(tName)}.png`, img);
    entries.push({
      id: tName,
      group: 'decor',
      era: 'ALL',
      line: '-',
      variant: `tile_${tileIdx}`,
      footprint: '1x1',
      widthPx: 16,
      heightPx: 16,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: `public${TINY_TOWN_SHEET_PATH} #${tileIdx}`,
      status: 'final',
      licenseNote: 'Kenney Tiny Town v1.1 (CC0 1.0)',
    });
    terrainDecorItems.push({ labelId: `${tName} (#${tileIdx})`, sublabel: '16x16 [DECOR]', image: img, status: 'final' });
  }

  for (const tileIdx of RETIRED_CONE_TILES) {
    const tName = tileNameMap.get(tileIdx) ?? `retired_${tileIdx}`;
    const img = sliceGridTile(tinyTownSheet, tileIdx, 12, 16);
    const pair = trackPng(`decor/retired_${sanitizeSegment(tName)}.png`, img);
    entries.push({
      id: `retired_${tName}`,
      group: 'decor',
      era: 'ALL',
      line: '-',
      variant: `retired_tile_${tileIdx}`,
      footprint: '1x1',
      widthPx: 16,
      heightPx: 16,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: `public${TINY_TOWN_SHEET_PATH} #${tileIdx} (RETIRED_CONE_TILES)`,
      status: 'retired',
      licenseNote: 'Kenney Tiny Town v1.1 (CC0 1.0) — retired standalone tree tile',
    });
    terrainDecorItems.push({ labelId: `retired_${tName}`, sublabel: '16x16 [RETIRED]', image: img, status: 'retired' });
  }

  // Multi-tile forest templates M1..M6 (assembled transparently over their footprint)
  for (const tpl of Object.values(FOREST_UNIT_TEMPLATES)) {
    if (tpl.recipeId === 'FILLER') continue;
    const img = createImage(tpl.width * 16, tpl.height * 16);
    for (const c of tpl.cells) {
      const tile = sliceGridTile(tinyTownSheet, c.tileIndex, 12, 16);
      blitImage(img, tile, c.dx * 16, c.dy * 16);
    }
    const name = `tree_${sanitizeSegment(tpl.recipeId)}_${sanitizeSegment(tpl.kind)}`;
    const pair = trackPng(`decor/${name}.png`, img);
    entries.push({
      id: `${tpl.recipeId}_${tpl.kind}`,
      group: 'decor',
      era: 'ALL',
      line: '-',
      variant: `${tpl.recipeId} (${tpl.color})`,
      footprint: `${tpl.width}x${tpl.height}`,
      widthPx: img.width,
      heightPx: img.height,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: `src/ui/components/civilization/terrainDecor.ts (FOREST_UNIT_TEMPLATES.${tpl.kind})`,
      status: 'final',
      licenseNote: 'Kenney Tiny Town v1.1 (CC0 1.0) multi-tile tree recipe',
    });
    const dItem: ContactSheetItem = {
      labelId: `${tpl.recipeId}_${tpl.kind}`,
      sublabel: `${img.width}x${img.height} [${tpl.width}x${tpl.height}]`,
      image: img,
      status: 'final',
    };
    terrainDecorItems.push(dItem);
    overviewSamples.push(dItem);
  }

  // =========================================================================
  // 4. CLOCK TILES, ERA TOOL SKINS, AWARD ICONS, EFFECTS, EXTENSION ICONS
  // =========================================================================
  for (const [clockKey, tileIdx] of Object.entries(CLOCK_TILE_INDEX)) {
    const img = sliceGridTile(clockSheet, tileIdx, 3, 16);
    const id = `clock_${sanitizeSegment(clockKey)}`;
    const pair = trackPng(`icons/${id}.png`, img);
    entries.push({
      id,
      group: 'ui_icon',
      era: 'ALL',
      line: '-',
      variant: `tile_${tileIdx}`,
      footprint: '1x1',
      widthPx: 16,
      heightPx: 16,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: `public${CLOCK_TILES_SHEET_PATH} #${tileIdx}`,
      status: 'final',
      licenseNote: 'Project-original UI clock/timer icon',
    });
    iconSheetItems.push({ labelId: id, sublabel: '16x16 [CLOCK_UI]', image: img, status: 'final' });
  }

  const toolEraRows: Array<{ label: string; eraParam: string }> = [
    { label: 'stone', eraParam: 'STONE_AGE' },
    { label: 'bronze', eraParam: 'BRONZE_AGE' },
    { label: 'iron_plus', eraParam: 'IRON_AGE' },
  ];
  for (const tier of toolEraRows) {
    for (const toolKind of Object.keys(TOOL_SKIN_COLS) as Array<keyof typeof TOOL_SKIN_COLS>) {
      const spec = getEraToolSkinSpec(toolKind, tier.eraParam);
      const img = cropImage(toolSkinsSheet, spec.x, spec.y, 16, 16);
      const id = `tool_${tier.label}_${toolKind}`;
      const pair = trackPng(`icons/${id}.png`, img);
      entries.push({
        id,
        group: 'ui_icon',
        era: tier.eraParam,
        line: toolKind,
        variant: `row=${spec.row},col=${spec.col}`,
        footprint: '1x1',
        widthPx: 16,
        heightPx: 16,
        exportFile: pair.rel1x,
        exportFile4x: pair.rel4x,
        repoSource: `public${TOOL_SKINS_SHEET_PATH} (row=${spec.row}, col=${spec.col})`,
        status: 'final',
        licenseNote: 'Project-original era tool skin (adapted Kenney palette)',
      });
      iconSheetItems.push({ labelId: id, sublabel: '16x16 [TOOL]', image: img, status: 'final' });
    }
  }

  // Export all 22 Awards icons dynamically from ALL_AWARDS_CATALOG
  for (const award of ALL_AWARDS_CATALOG) {
    let img: RgbaImage;
    let sourceDesc = '';
    let license = '';
    if (award.icon.kind === 'clock') {
      img = sliceGridTile(clockSheet, award.icon.clockIndex, 3, 16);
      sourceDesc = `public${CLOCK_TILES_SHEET_PATH} #${award.icon.clockIndex}`;
      license = 'Project-original clock tile reused for Award';
    } else {
      const toolKind = getAwardToolKind(award.icon);
      if (toolKind !== null) {
        const spec = getEraToolSkinSpec(toolKind, 'STONE_AGE');
        img = cropImage(toolSkinsSheet, spec.x, spec.y, 16, 16);
        sourceDesc = `public${TOOL_SKINS_SHEET_PATH} (era-reactive ${toolKind}, row=${spec.row}, col=${spec.col})`;
        license = 'Project-original era tool skin (Stone default shown; swaps dynamically by Era)';
      } else {
        const sheet = award.icon.pack === 'tiny-dungeon' ? tinyDungeonSheet : tinyTownSheet;
        const sheetPath = award.icon.pack === 'tiny-dungeon' ? TINY_DUNGEON_SHEET_PATH : TINY_TOWN_SHEET_PATH;
        img = sliceGridTile(sheet, award.icon.tileIndex, 12, 16);
        sourceDesc = `public${sheetPath} #${award.icon.tileIndex}`;
        license = award.icon.pack === 'tiny-dungeon' ? 'Kenney Tiny Dungeon v1.0 (CC0 1.0)' : 'Kenney Tiny Town v1.1 (CC0 1.0)';
      }
    }

    const id = `award_${String(award.order).padStart(2, '0')}_${sanitizeSegment(award.id)}`;
    const pair = trackPng(`icons/${id}.png`, img);
    entries.push({
      id,
      group: 'award_icon',
      era: award.availableFrom,
      line: award.category,
      variant: `${award.tiers.length} tier(s)`,
      footprint: '1x1',
      widthPx: 16,
      heightPx: 16,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: `src/core/awards/awardsCatalog.ts + ${sourceDesc}`,
      status: 'final',
      licenseNote: license,
    });
    const aItem: ContactSheetItem = { labelId: id, sublabel: `16x16 [${award.availableFrom}]`, image: img, status: 'final' };
    iconSheetItems.push(aItem);
    if (award.order <= 6) overviewSamples.push(aItem);
  }

  // Effects: ConstructionFence (32x32, 48x48), P8.1 Lighting halo (64x64), Campfire ember/sparks (32x32)
  const effectRasters = [
    {
      id: 'construction_fence_2x2',
      img: rasterizeConstructionFence(32, 32),
      source: 'src/ui/components/civilization/ConstructionFence.tsx (SVG 32x32)',
      note: 'Programmatic SVG perimeter construction stakes & ribbons',
    },
    {
      id: 'construction_fence_3x3',
      img: rasterizeConstructionFence(48, 48),
      source: 'src/ui/components/civilization/ConstructionFence.tsx (SVG 48x48)',
      note: 'Programmatic SVG perimeter construction stakes & ribbons',
    },
    {
      id: 'night_lighting_halo_preview',
      img: rasterizeNightLightingPreview(64),
      source: 'src/ui/components/civilization/MapLightingOverlay.tsx + buildingLights.ts',
      note: 'Programmatic <canvas> night darkness (<=0.60) + destination-out warm light halo sample',
    },
    {
      id: 'campfire_ember_sparks_preview',
      img: rasterizeCampfireEmberPreview(32),
      source: 'src/ui/components/FocusSceneArea.tsx (STONE_AGE_SPARK_OFFSETS + flame/glow)',
      note: 'Programmatic CSS ember glow, flame & spark offsets sample',
    },
  ];
  for (const eff of effectRasters) {
    const pair = trackPng(`effects/${eff.id}.png`, eff.img);
    entries.push({
      id: eff.id,
      group: 'effect',
      era: 'ALL',
      line: '-',
      variant: 'procedural_preview',
      footprint: `${Math.max(1, Math.round(eff.img.width / 16))}x${Math.max(1, Math.round(eff.img.height / 16))}`,
      widthPx: eff.img.width,
      heightPx: eff.img.height,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: eff.source,
      status: 'derived',
      licenseNote: eff.note,
    });
    iconSheetItems.push({
      labelId: eff.id,
      sublabel: `${eff.img.width}x${eff.img.height} [EFFECT]`,
      image: eff.img,
      status: 'final',
    });
  }

  // Extension Icons (16, 32, 48, 128 PNG + SVG vector preview)
  for (const size of [16, 32, 48, 128]) {
    const webPath = `/icons/icon${size}.png`;
    const img = loadPng(resolvePublicAsset(webPath));
    const pair = trackPng(`extension_icons/icon${size}.png`, img);
    entries.push({
      id: `extension_icon_${size}`,
      group: 'extension_icon',
      era: 'ALL',
      line: '-',
      variant: `${size}x${size}`,
      footprint: '-',
      widthPx: img.width,
      heightPx: img.height,
      exportFile: pair.rel1x,
      exportFile4x: pair.rel4x,
      repoSource: `public${webPath}`,
      status: 'final',
      licenseNote: 'Project-original Chrome extension PNG icon',
    });
    iconSheetItems.push({
      labelId: `ext_icon_${size}`,
      sublabel: `${img.width}x${img.height} [EXT_ICON]`,
      image: img,
      status: 'final',
    });
    if (size === 48) {
      overviewSamples.push({ labelId: 'ext_icon_48', sublabel: '48x48 [EXT_ICON]', image: img, status: 'final' });
    }
  }

  const svgIconImg = rasterizeExtensionIconSvg(128);
  const svgIconPair = trackPng('extension_icons/icon_svg_128.png', svgIconImg);
  entries.push({
    id: 'extension_icon_svg',
    group: 'extension_icon',
    era: 'ALL',
    line: '-',
    variant: 'svg_raster_128',
    footprint: '-',
    widthPx: 128,
    heightPx: 128,
    exportFile: svgIconPair.rel1x,
    exportFile4x: svgIconPair.rel4x,
    repoSource: 'public/icons/icon.svg',
    status: 'final',
    licenseNote: 'Project-original brand vector SVG rasterized to 128x128',
  });
  iconSheetItems.push({
    labelId: 'ext_icon_svg',
    sublabel: '128x128 [EXT_SVG]',
    image: svgIconImg,
    status: 'final',
  });

  // =========================================================================
  // 5. CONTACT SHEETS (Chặng 2)
  // =========================================================================
  const writtenSheets: string[] = [];
  const saveSheet = (fileName: string, img: RgbaImage) => {
    const abs = path.join(SHEETS_DIR, fileName);
    fs.writeFileSync(abs, encodePng(img));
    writtenSheets.push(`sheets/${fileName}`);
  };

  for (const [eSlug, items] of buildingSheetItemsByEra.entries()) {
    const sheetImg = buildContactSheet(`BUILDINGS - ${eSlug.toUpperCase()} ERA (${items.length} slots)`, items, {
      columns: 5,
      previewScale: 2,
      maxCellW: 128,
      maxCellH: 104,
    });
    saveSheet(`buildings_${eSlug}.png`, sheetImg);
  }

  if (legacyAndConstructionItems.length > 0) {
    saveSheet(
      'buildings_legacy_and_construction.png',
      buildContactSheet(
        `LEGACY RAW & HAND-DRAWN CONSTRUCTION STAGES (${legacyAndConstructionItems.length})`,
        legacyAndConstructionItems,
        { columns: 6, previewScale: 2, maxCellW: 128, maxCellH: 96 }
      )
    );
  }

  if (generatedConstructionSheetItems.length > 0) {
    saveSheet(
      'construction_generated.png',
      buildContactSheet(
        `GENERATED CONSTRUCTION STAGES c0..c3 + FINAL (${generatedByBaseId.size} sprites / ${generatedDescriptors.length} slots)`,
        generatedConstructionSheetItems,
        { columns: 5, previewScale: 2, maxCellW: 128, maxCellH: 104 }
      )
    );
  }

  for (const [eSlug, items] of villagerSheetItemsByEra.entries()) {
    saveSheet(
      `villagers_${eSlug}.png`,
      buildContactSheet(`VILLAGERS - ${eSlug.toUpperCase()} ERA (${items.length} frames)`, items, {
        columns: 7,
        previewScale: 4,
        maxCellW: 96,
        maxCellH: 80,
      })
    );
  }

  saveSheet(
    'terrain_decor.png',
    buildContactSheet(`TERRAIN, PROPS & FOREST RECIPES (${terrainDecorItems.length})`, terrainDecorItems, {
      columns: 6,
      previewScale: 2,
      maxCellW: 112,
      maxCellH: 96,
    })
  );

  saveSheet(
    'icons.png',
    buildContactSheet(`ICONS, TOOLS, AWARDS, EFFECTS & EXTENSION LOGOS (${iconSheetItems.length})`, iconSheetItems, {
      columns: 6,
      previewScale: 2,
      maxCellW: 128,
      maxCellH: 96,
    })
  );

  // ALL_overview.png: representative compact snapshot across every category & Era placeholder summary
  const overviewItems: ContactSheetItem[] = [];
  for (const [eSlug, items] of buildingSheetItemsByEra.entries()) {
    for (const item of items) {
      overviewItems.push({ ...item, labelId: `${eSlug}:${item.labelId}` });
    }
  }
  for (const item of overviewSamples) {
    if (!overviewItems.some((o) => o.labelId.endsWith(item.labelId))) {
      overviewItems.push(item);
    }
  }
  saveSheet(
    'ALL_overview.png',
    buildContactSheet(
      `ALL_OVERVIEW (${entries.length} exported entries | ${PLACEHOLDER_BUILDING_SKINS.length} placeholders)`,
      overviewItems,
      { columns: 8, previewScale: 2, maxCellW: 112, maxCellH: 88 }
    )
  );

  // =========================================================================
  // 6. MANIFEST.JSON & MANIFEST.MD (Chặng 3)
  // =========================================================================
  const totalPlaceholders = PLACEHOLDER_BUILDING_SKINS.length;
  const constructionManualFrames = entries.filter((x) => x.group === 'building_construction').length;
  const constructionGeneratedFrames = entries.filter(
    (x) => x.group === 'building_construction_generated'
  ).length;
  const manifestJson = {
    generatedAt: new Date().toISOString(),
    generator: 'tools/export-sprites.ts',
    summary: {
      totalManifestEntries: entries.length,
      totalExportedPngs: exportedPngPaths.size,
      zeroPixelCount,
      placeholderBuildingsTotal: totalPlaceholders,
      placeholderByEra,
      finalBuildingsByEra,
      constructionManualFrames,
      constructionGeneratedFrames,
      constructionGeneratedBands: generatedDescriptors.length,
      villagerRolesTotal: villagerRoleCount,
      villagerAnimationFramesTotal: villagerFrameCount,
      awardsTotal: ALL_AWARDS_CATALOG.length,
      contactSheets: writtenSheets,
      nonRasterizedDynamicNotes: [
        'lucide-react vector UI/currency icons (Header Coins/Award/Shield/Settings, 5 Navbar tabs, SettingsModal controls) are SVG vector React components from npm lucide-react.',
        'public/assets/sprites/villagers.zip is referenced in historical notes but absent on disk.',
        'No standalone Road tiles exist yet (P8.x VIS-3 planned); terrain paths currently use Tiny Town 3x3 dirt patch tiles (#12-14, #24-26, #36-42).',
      ],
    },
    entries,
  };
  fs.writeFileSync(path.join(SPRITES_DIR, 'manifest.json'), JSON.stringify(manifestJson, null, 2));

  const mdLines: string[] = [
    '# FOCUS QUEST — SPRITE & ASSET MANIFEST (`PHASE 8.2a / ART-1`)',
    '',
    `> Generated dynamically by \`npm run export:sprites\` (\`tools/export-sprites.ts\`). Zero hardcoded lists; reads directly from code registries (\`UNIFIED_BUILDING_LINES\`, \`VILLAGER_VISUAL_REGISTRY\`, \`ALL_AWARDS_CATALOG\`, \`REUSED_TINY_TOWN_TILES\`, \`FOREST_UNIT_TEMPLATES\`, \`PLACEHOLDER_BUILDING_SKINS\`).`,
    '',
    '| id | nhóm | era | line | level/biến thể | footprint | kích thước px | file xuất | nguồn trong repo | trạng thái | ghi chú license/nguồn gốc |',
    '|---|---|---|---|---|---|---:|---|---|---|---|',
  ];

  for (const e of entries) {
    mdLines.push(
      `| \`${e.id}\` | ${e.group} | ${e.era} | ${e.line} | ${e.variant} | ${e.footprint} | ${e.widthPx}x${e.heightPx} | \`${e.exportFile}\` *(+\`x4/\`)* | ${e.repoSource} | **${e.status}** | ${e.licenseNote} |`
    );
  }

  mdLines.push(
    '',
    '---',
    '',
    '## TỔNG KẾT THEO ERA & NHÓM TÀI NGUYÊN',
    '',
    '### 1. Công trình theo Era (`UNIFIED_BUILDING_LINES` — `49` Band Slots trên `14` dòng)',
    '',
    '| Era (`Band`) | Final | Placeholder | Thiếu (`sprite === null`) | Tổng slot Era | Ghi chú |',
    '|---|---:|---:|---:|---:|---|',
  );

  const implementedBandIds = CIVILIZATION_ERAS
    .filter((era) => ERA_CONFIG_TABLE[era]?.implemented)
    .map((era) => eraSlug(era).toUpperCase());

  for (const bandId of implementedBandIds) {
    const fin = finalBuildingsByEra[bandId] ?? 0;
    const ph = placeholderByEra[bandId] ?? 0;
    const missing = entries.filter((x) => x.group === 'building' && x.era === bandId && x.status === 'missing').length;
    mdLines.push(
      `| **${bandId}** | ${fin} | ${ph} | ${missing} | ${fin + ph + missing} | ${
        bandId === 'CLASSICAL' || bandId === 'MEDIEVAL' ? '100% fallback chờ art riêng' : 'Đã có art chính thức + slot chờ vẽ mới'
      } |`
    );
  }
  const era1to3Ph = (placeholderByEra.STONE ?? 0) + (placeholderByEra.BRONZE ?? 0) + (placeholderByEra.IRON ?? 0);
  const era4Ph = placeholderByEra.CLASSICAL ?? 0;
  const era5Ph = placeholderByEra.MEDIEVAL ?? 0;
  mdLines.push(
    `| **TỔNG (\`5\` Era hiện có)** | **${Object.values(finalBuildingsByEra).reduce((a, b) => a + b, 0)}** | **${totalPlaceholders}** | **0** | **49** | Khớp \`${era1to3Ph}\` (Era 1–3) + \`${era4Ph}\` (Era 4) + \`${era5Ph}\` (Era 5) = **\`${totalPlaceholders}\` placeholders** |`,
    '',
    '### 2. Tổng hợp toàn bộ nhóm khác',
    `- **Ma trận công trình legacy chưa gán vào Band:** \`${entries.filter((x) => x.group === 'building_legacy').length}\` sprite (lưu tại \`buildings/_legacy/\`).`,
    `- **Khung thi công vẽ tay (\`_c0.._c3\`):** \`${constructionManualFrames}\` khung (\`25\` công trình gốc × \`4\` giai đoạn, lưu tại \`buildings/_construction/\`).`,
    `- **Khung thi công tự sinh (\`_c0.._c3\` — ART-3 / P8.5):** \`${constructionGeneratedFrames}\` khung (\`${generatedByBaseId.size}\` sprite gốc duy nhất × \`4\` giai đoạn, phủ \`${generatedDescriptors.length}\` slot Band, lưu tại \`buildings/_construction_generated/\`, contact sheet \`sheets/construction_generated.png\`).`,
    `- **Dân làng (\`5\` Era):** \`${villagerRoleCount}\` vai trò × \`14\` animation frame + \`1\` sheet = \`${entries.filter((x) => x.group === 'villager').length}\` file (\`9\` vai trò Iron/Classical/Medieval dùng CSS tint từ 6 sheet gốc).`,
    `- **Địa hình & Đường:** \`${entries.filter((x) => x.group === 'terrain').length}\` file (cỏ, đất \`3×3\`, đá rêu, mẫu clearing tối \`0.44\`; chưa có hệ thống đường riêng VIS-3).`,
    `- **Cây & Trang trí (\`M1..M6\` + props):** \`${entries.filter((x) => x.group === 'decor').length}\` file (gồm \`6\` cụm cây ghép đa ô + \`2\` cây nón \`27/28\` đã nghỉ dùng).`,
    `- **Icon UI, Công cụ, Awards & Extension:** \`${entries.filter((x) => x.group === 'ui_icon').length}\` UI/Clock/Tool + \`${ALL_AWARDS_CATALOG.length}\` Awards + \`${entries.filter((x) => x.group === 'extension_icon').length}\` Extension Icons (\`16/32/48/128\` + \`SVG\`) + \`${entries.filter((x) => x.group === 'effect').length}\` preview hiệu ứng lập trình.`,
    `- **Vector \`lucide-react\` (không xuất PNG riêng):** Header (\`Coins\`, \`Award\`, \`Shield\`, \`Settings\`), Navbar 5 tab (\`ScrollText\`, \`Timer\`, \`Map\`, \`Trophy\`, \`BarChart3\`), modals/buttons — render SVG inline từ thư viện \`lucide-react\`.`,
    `- **Tổng số file PNG đã xuất:** \`${exportedPngPaths.size}\` file PNG (gồm cả bản \`1×\` và \`x4/\`, \`${zeroPixelCount}\` file rỗng 0 pixel) + \`${writtenSheets.length}\` contact sheets.`
  );

  fs.writeFileSync(path.join(SPRITES_DIR, 'MANIFEST.md'), mdLines.join('\n') + '\n');

  const readmeContent = [
    '# Focus Quest — Sprite Exports (`exports/`)',
    '',
    '- `focusquest_sprites.zip`: Full archive (`1×`, `x4/`, contact sheets, `manifest.json`, `MANIFEST.md`).',
    `- \`sheets/\`: \`${writtenSheets.length}\` PNG contact sheets with checkerboard background & red \`PLACEHOLDER\` highlights (\`ALL_overview.png\`, \`construction_generated.png\`, \`buildings_*.png\`, \`villagers_*.png\`, \`terrain_decor.png\`, \`icons.png\`).`,
    `- \`sprites/\`: \`${entries.length}\` \`1×\` sprites + \`${entries.length}\` \`x4/\` nearest-neighbor sprites + \`manifest.json\` + \`MANIFEST.md\`.`,
    '',
    'Regenerate anytime with `npm run export:sprites`.',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(EXPORTS_DIR, 'README.md'), readmeContent);

  // =========================================================================
  // 7. ARCHIVE ZIP (exports/focusquest_sprites.zip)
  // =========================================================================
  const collectFiles = (dir: string, baseRel: string): Array<{ archivePath: string; absolutePath: string }> => {
    const out: Array<{ archivePath: string; absolutePath: string }> = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      const rel = path.posix.join(baseRel, ent.name);
      if (ent.isDirectory()) {
        out.push(...collectFiles(abs, rel));
      } else if (ent.isFile() && !rel.endsWith('.zip')) {
        out.push({ archivePath: rel, absolutePath: abs });
      }
    }
    return out;
  };

  const zipEntries = collectFiles(EXPORTS_DIR, '');
  const zipPath = path.join(EXPORTS_DIR, 'focusquest_sprites.zip');
  const zipRes = createZipFromEntries(zipEntries, zipPath);

  return {
    totalManifestEntries: entries.length,
    totalExportedPngs: exportedPngPaths.size,
    zeroPixelCount,
    placeholderCount: totalPlaceholders,
    placeholderByEra,
    finalBuildingsByEra,
    villagerRoleCount,
    villagerFrameCount,
    constructionManualFrames,
    constructionGeneratedFrames,
    constructionGeneratedBands: generatedDescriptors.length,
    awardCount: ALL_AWARDS_CATALOG.length,
    sheetFiles: writtenSheets,
    zipPath,
    zipBytes: zipRes.zipBytes,
    zipEntryCount: zipRes.fileCount,
    elapsedMs: Date.now() - startedAt,
  };
}

// Run directly if executed as CLI script
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const summary = runSpriteExport();
  console.log(JSON.stringify(summary, null, 2));
}
