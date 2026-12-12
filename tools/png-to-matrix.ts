/**
 * Focus Quest — Deterministic PNG -> PixelSpriteMatrix Converter (PHASE 8.2b / ART-2)
 *
 * Converts artist-drawn 1x pixel-art PNGs from art_src/batch1/sprites/*.png into
 * TypeScript PixelSpriteMatrix definitions constrained to TINY_TOWN_PALETTE.
 *
 * Stop / Validation Rules:
 * - Image dimensions MUST equal footprint.width * 16 x footprint.height * 16 exactly.
 * - Alpha 0 maps to '.'.
 * - Any pixel whose RGB hex is outside TINY_TOWN_PALETTE (or semi-transparent 0 < a < 255)
 *   is counted and nearest-mapped in RGB space; if out-of-palette pixels exceed 2% of
 *   total pixels in ANY sprite, conversion aborts without writing output.
 * - Deterministic output: sorted slot order, canonical row encoding, reproducible byte-for-byte.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodePng, parseHexRgba, parsePaletteColorRgba } from './lib/pngCodec.ts';
import {
  BUILDING_PALETTE_V2,
  MAX_SPRITE_OVERFLOW_TOP,
  PixelSpriteMatrix,
  TINY_TOWN_PALETTE,
  validatePixelSpriteData,
} from '../src/ui/components/civilization/spriteData.ts';

export interface Batch1SlotSpec {
  readonly spriteId: string;
  readonly lineId: string;
  readonly bandId: 'STONE' | 'BRONZE' | 'IRON';
  readonly levelRange: string;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly pngRelativePath: string;
}

export const BATCH1_SLOT_SPECS: readonly Batch1SlotSpec[] = Object.freeze([
  {
    spriteId: 'stone_line_provisions_l1_5',
    lineId: 'line_provisions',
    bandId: 'STONE',
    levelRange: 'L1-5',
    footprint: { width: 2, height: 2 },
    pngRelativePath: 'art_src/batch1/sprites/stone_line_provisions_l1_5.png',
  },
  {
    spriteId: 'bronze_line_provisions_l6_10',
    lineId: 'line_provisions',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 2, height: 2 },
    pngRelativePath: 'art_src/batch1/sprites/bronze_line_provisions_l6_10.png',
  },
  {
    spriteId: 'bronze_line_dwelling_l6_10',
    lineId: 'line_dwelling',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 3, height: 3 },
    pngRelativePath: 'art_src/batch1/sprites/bronze_line_dwelling_l6_10.png',
  },
  {
    spriteId: 'bronze_line_wisdom_l6_10',
    lineId: 'line_wisdom',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 2, height: 2 },
    pngRelativePath: 'art_src/batch1/sprites/bronze_line_wisdom_l6_10.png',
  },
  {
    spriteId: 'bronze_line_hearth_l6_10',
    lineId: 'line_hearth',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 1, height: 1 },
    pngRelativePath: 'art_src/batch1/sprites/bronze_line_hearth_l6_10.png',
  },
  {
    spriteId: 'bronze_line_monument_l6_10',
    lineId: 'line_monument',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 1, height: 1 },
    pngRelativePath: 'art_src/batch1/sprites/bronze_line_monument_l6_10.png',
  },
  {
    spriteId: 'iron_line_provisions_l11_15',
    lineId: 'line_provisions',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 2, height: 2 },
    pngRelativePath: 'art_src/batch1/sprites/iron_line_provisions_l11_15.png',
  },
  {
    spriteId: 'iron_line_dwelling_l11_15',
    lineId: 'line_dwelling',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 3, height: 3 },
    pngRelativePath: 'art_src/batch1/sprites/iron_line_dwelling_l11_15.png',
  },
  {
    spriteId: 'iron_line_wisdom_l11_15',
    lineId: 'line_wisdom',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 2, height: 2 },
    pngRelativePath: 'art_src/batch1/sprites/iron_line_wisdom_l11_15.png',
  },
  {
    spriteId: 'iron_line_hearth_l11_15',
    lineId: 'line_hearth',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 1, height: 1 },
    pngRelativePath: 'art_src/batch1/sprites/iron_line_hearth_l11_15.png',
  },
  {
    spriteId: 'iron_line_monument_l11_15',
    lineId: 'line_monument',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 1, height: 1 },
    pngRelativePath: 'art_src/batch1/sprites/iron_line_monument_l11_15.png',
  },
  {
    spriteId: 'iron_line_survey_l6_10',
    lineId: 'line_survey',
    bandId: 'IRON',
    levelRange: 'L6-10',
    footprint: { width: 2, height: 3 },
    pngRelativePath: 'art_src/batch1/sprites/iron_line_survey_l6_10.png',
  },
]);

export interface OutOfPalettePixel {
  readonly x: number;
  readonly y: number;
  readonly hex: string;
  readonly alpha: number;
  readonly mappedChar: string;
  readonly mappedHex: string;
  readonly distance: number;
}

export interface SpriteConversionAudit {
  readonly spriteId: string;
  readonly lineId: string;
  readonly bandId: string;
  readonly width: number;
  readonly height: number;
  readonly totalPixels: number;
  readonly opaquePixels: number;
  readonly transparentPixels: number;
  readonly semiTransparentPixels: number;
  readonly outOfPaletteCount: number;
  readonly outOfPalettePercent: number;
  readonly uniqueCharsUsed: readonly string[];
  readonly nearestMappedPixels: readonly OutOfPalettePixel[];
  readonly matrix: PixelSpriteMatrix;
}

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_TS_PATH = path.join(
  ROOT_DIR,
  'src/ui/components/civilization/spriteDataBatch1.ts'
);
const MAX_OUT_OF_PALETTE_RATIO = 0.02;

interface PaletteEntry {
  readonly char: string;
  readonly hex: string;
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

const PALETTE_ENTRIES: readonly PaletteEntry[] = Object.entries(TINY_TOWN_PALETTE)
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([char, hex]) => {
    const [r, g, b] = parseHexRgba(hex);
    return { char, hex: hex.toLowerCase(), r, g, b };
  });

const HEX_TO_CHAR = new Map<string, string>(
  PALETTE_ENTRIES.map((entry) => [entry.hex, entry.char])
);

function toHex(r: number, g: number, b: number): string {
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function findNearestPaletteEntry(r: number, g: number, b: number): {
  entry: PaletteEntry;
  distance: number;
} {
  let best = PALETTE_ENTRIES[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const entry of PALETTE_ENTRIES) {
    const dr = r - entry.r;
    const dg = g - entry.g;
    const db = b - entry.b;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = entry;
    }
  }
  return { entry: best, distance: Math.round(Math.sqrt(bestDistSq) * 100) / 100 };
}

export function convertPngToPixelSprite(
  spec: Batch1SlotSpec,
  rootDir = ROOT_DIR
): SpriteConversionAudit {
  const absPngPath = path.join(rootDir, spec.pngRelativePath);
  if (!fs.existsSync(absPngPath)) {
    throw new Error(`Missing source PNG: ${spec.pngRelativePath}`);
  }

  const pngBytes = fs.readFileSync(absPngPath);
  const img = decodePng(pngBytes);

  const expectedWidth = spec.footprint.width * 16;
  const expectedHeight = spec.footprint.height * 16;
  if (img.width !== expectedWidth || img.height !== expectedHeight) {
    throw new Error(
      `Dimension mismatch for ${spec.spriteId}: expected ${expectedWidth}x${expectedHeight} ` +
        `(footprint ${spec.footprint.width}x${spec.footprint.height}), got ${img.width}x${img.height}`
    );
  }

  const rows: string[] = [];
  const usedChars = new Set<string>();
  const nearestMappedPixels: OutOfPalettePixel[] = [];
  let opaquePixels = 0;
  let transparentPixels = 0;
  let semiTransparentPixels = 0;

  for (let y = 0; y < img.height; y++) {
    let row = '';
    for (let x = 0; x < img.width; x++) {
      const idx = (y * img.width + x) * 4;
      const r = img.data[idx];
      const g = img.data[idx + 1];
      const b = img.data[idx + 2];
      const a = img.data[idx + 3];

      if (a === 0) {
        row += '.';
        transparentPixels++;
        continue;
      }

      const hex = toHex(r, g, b);
      const exactChar = a === 255 ? HEX_TO_CHAR.get(hex) : undefined;
      if (exactChar) {
        row += exactChar;
        usedChars.add(exactChar);
        opaquePixels++;
        continue;
      }

      if (a < 255) {
        semiTransparentPixels++;
      } else {
        opaquePixels++;
      }

      if (a < 128) {
        row += '.';
        nearestMappedPixels.push({
          x,
          y,
          hex,
          alpha: a,
          mappedChar: '.',
          mappedHex: 'transparent',
          distance: 0,
        });
      } else {
        const { entry, distance } = findNearestPaletteEntry(r, g, b);
        row += entry.char;
        usedChars.add(entry.char);
        nearestMappedPixels.push({
          x,
          y,
          hex,
          alpha: a,
          mappedChar: entry.char,
          mappedHex: entry.hex,
          distance,
        });
      }
    }
    rows.push(row);
  }

  const totalPixels = img.width * img.height;
  const outOfPaletteCount = nearestMappedPixels.length;
  const outOfPaletteRatio = totalPixels > 0 ? outOfPaletteCount / totalPixels : 0;
  const outOfPalettePercent = Math.round(outOfPaletteRatio * 10000) / 100;

  if (outOfPaletteRatio > MAX_OUT_OF_PALETTE_RATIO) {
    throw new Error(
      `Out-of-palette limit exceeded for ${spec.spriteId}: ${outOfPaletteCount}/${totalPixels} ` +
        `(${outOfPalettePercent}%) > ${MAX_OUT_OF_PALETTE_RATIO * 100}%`
    );
  }

  const matrix: PixelSpriteMatrix = Object.freeze({
    id: spec.spriteId,
    width: img.width,
    height: img.height,
    rows: Object.freeze(rows),
    reusedTiles: Object.freeze([]),
  });

  const validation = validatePixelSpriteData(matrix);
  if (!validation.valid) {
    throw new Error(
      `Generated matrix failed validation for ${spec.spriteId}: ${validation.errors.join('; ')}`
    );
  }

  return {
    spriteId: spec.spriteId,
    lineId: spec.lineId,
    bandId: spec.bandId,
    width: img.width,
    height: img.height,
    totalPixels,
    opaquePixels,
    transparentPixels,
    semiTransparentPixels,
    outOfPaletteCount,
    outOfPalettePercent,
    uniqueCharsUsed: [...usedChars].sort(),
    nearestMappedPixels,
    matrix,
  };
}

function renderSpriteDataBatch1Ts(audits: readonly SpriteConversionAudit[]): string {
  const lines: string[] = [
    '/**',
    ' * Auto-generated by tools/png-to-matrix.ts (`npm run art:convert`).',
    ' * Phase 8.2b (ART-2): 12 artist-drawn Batch 1 building sprites for Era 1-3.',
    ' * Constrained strictly to TINY_TOWN_PALETTE (26 CC0 Tiny Town colors + "." transparent).',
    ' * Source PNGs: art_src/batch1/sprites/*.png',
    ' */',
    '',
    "import { PixelSpriteMatrix } from './spriteData.ts';",
    '',
    'export const BATCH1_SPRITE_DATA: Readonly<Record<string, PixelSpriteMatrix>> = Object.freeze({',
  ];

  for (const audit of audits) {
    const m = audit.matrix;
    lines.push(`  ${m.id}: Object.freeze({`);
    lines.push(`    id: '${m.id}',`);
    lines.push(`    width: ${m.width},`);
    lines.push(`    height: ${m.height},`);
    lines.push('    rows: Object.freeze([');
    for (const row of m.rows) {
      lines.push(`      '${row}',`);
    }
    lines.push('    ]),');
    lines.push('    reusedTiles: Object.freeze([]),');
    lines.push('  }),');
  }

  lines.push('});');
  lines.push('');
  return lines.join('\n');
}

export function runBatch1Conversion(options: { writeFile?: boolean } = {}): {
  readonly audits: readonly SpriteConversionAudit[];
  readonly outputPath: string;
  readonly code: string;
} {
  const writeFile = options.writeFile ?? true;
  const audits = BATCH1_SLOT_SPECS.map((spec) => convertPngToPixelSprite(spec, ROOT_DIR));
  const code = renderSpriteDataBatch1Ts(audits);

  if (writeFile) {
    fs.writeFileSync(OUTPUT_TS_PATH, code, 'utf8');
  }

  return {
    audits,
    outputPath: OUTPUT_TS_PATH,
    code,
  };
}

// ===========================================================================
// PHASE 8.5 & 8.6 (ART-4 / ART-5): Stardew-Style V2 + OVERFLOW Converter
// ===========================================================================

export interface V2OverflowSlotSpec {
  readonly spriteId: string;
  readonly lineId: string;
  readonly bandId: 'STONE' | 'BRONZE' | 'IRON';
  readonly levelRange: string;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly overflowTop: number;
  readonly pngRelativePath: string;
}

export type StoneStardewSlotSpec = V2OverflowSlotSpec;

export const STONE_STARDEW_SLOT_SPECS: readonly V2OverflowSlotSpec[] = Object.freeze([
  {
    spriteId: 'stone_line_dwelling_l1_5',
    lineId: 'line_dwelling',
    bandId: 'STONE',
    levelRange: 'L1-5',
    footprint: { width: 3, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/stone_stardew/sprites/line_dwelling_l1_5.png',
  },
  {
    spriteId: 'stone_line_provisions_l1_5',
    lineId: 'line_provisions',
    bandId: 'STONE',
    levelRange: 'L1-5',
    footprint: { width: 2, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/stone_stardew/sprites/line_provisions_l1_5.png',
  },
  {
    spriteId: 'stone_line_wisdom_l1_5',
    lineId: 'line_wisdom',
    bandId: 'STONE',
    levelRange: 'L1-5',
    footprint: { width: 2, height: 2 },
    overflowTop: 24,
    pngRelativePath: 'art_src/stone_stardew/sprites/line_wisdom_l1_5.png',
  },
  {
    spriteId: 'stone_line_hearth_l1_5',
    lineId: 'line_hearth',
    bandId: 'STONE',
    levelRange: 'L1-5',
    footprint: { width: 1, height: 1 },
    overflowTop: 0,
    pngRelativePath: 'art_src/stone_stardew/sprites/line_hearth_l1_5.png',
  },
  {
    spriteId: 'stone_line_monument_l1_5',
    lineId: 'line_monument',
    bandId: 'STONE',
    levelRange: 'L1-5',
    footprint: { width: 1, height: 1 },
    overflowTop: 16,
    pngRelativePath: 'art_src/stone_stardew/sprites/line_monument_l1_5.png',
  },
]);

export const BRONZE_STARDEW_SLOT_SPECS: readonly V2OverflowSlotSpec[] = Object.freeze([
  {
    spriteId: 'bronze_line_provisions_l6_10',
    lineId: 'line_provisions',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 2, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_provisions_l6_10.png',
  },
  {
    spriteId: 'bronze_line_dwelling_l6_10',
    lineId: 'line_dwelling',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 3, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_dwelling_l6_10.png',
  },
  {
    spriteId: 'bronze_line_wisdom_l6_10',
    lineId: 'line_wisdom',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 2, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_wisdom_l6_10.png',
  },
  {
    spriteId: 'bronze_line_hearth_l6_10',
    lineId: 'line_hearth',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 1, height: 1 },
    overflowTop: 8,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_hearth_l6_10.png',
  },
  {
    spriteId: 'bronze_line_monument_l6_10',
    lineId: 'line_monument',
    bandId: 'BRONZE',
    levelRange: 'L6-10',
    footprint: { width: 1, height: 1 },
    overflowTop: 16,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_monument_l6_10.png',
  },
  {
    spriteId: 'bronze_line_survey_l1_5',
    lineId: 'line_survey',
    bandId: 'BRONZE',
    levelRange: 'L1-5',
    footprint: { width: 2, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_survey_l1_5.png',
  },
  {
    spriteId: 'bronze_line_workshop_l1_5',
    lineId: 'line_workshop',
    bandId: 'BRONZE',
    levelRange: 'L1-5',
    footprint: { width: 3, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_workshop_l1_5.png',
  },
  {
    spriteId: 'bronze_line_council_l1',
    lineId: 'line_council',
    bandId: 'BRONZE',
    levelRange: 'L1',
    footprint: { width: 4, height: 3 },
    overflowTop: 24,
    pngRelativePath: 'art_src/bronze_stardew/sprites/line_council_l1.png',
  },
]);

export const IRON_STARDEW_SLOT_SPECS: readonly V2OverflowSlotSpec[] = Object.freeze([
  {
    spriteId: 'iron_line_provisions_l11_15',
    lineId: 'line_provisions',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 2, height: 2 },
    overflowTop: 8,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_provisions_l11_15.png',
  },
  {
    spriteId: 'iron_line_dwelling_l11_15',
    lineId: 'line_dwelling',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 3, height: 3 },
    overflowTop: 8,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_dwelling_l11_15.png',
  },
  {
    spriteId: 'iron_line_wisdom_l11_15',
    lineId: 'line_wisdom',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 2, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_wisdom_l11_15.png',
  },
  {
    spriteId: 'iron_line_hearth_l11_15',
    lineId: 'line_hearth',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 1, height: 1 },
    overflowTop: 8,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_hearth_l11_15.png',
  },
  {
    spriteId: 'iron_line_monument_l11_15',
    lineId: 'line_monument',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 1, height: 1 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_monument_l11_15.png',
  },
  {
    spriteId: 'iron_line_survey_l6_10',
    lineId: 'line_survey',
    bandId: 'IRON',
    levelRange: 'L6-10',
    footprint: { width: 2, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_survey_l6_10.png',
  },
  {
    spriteId: 'iron_line_workshop_l6_10',
    lineId: 'line_workshop',
    bandId: 'IRON',
    levelRange: 'L6-10',
    footprint: { width: 3, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_workshop_l6_10.png',
  },
  {
    spriteId: 'iron_line_council_l2',
    lineId: 'line_council',
    bandId: 'IRON',
    levelRange: 'L2',
    footprint: { width: 4, height: 3 },
    overflowTop: 24,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_council_l2.png',
  },
  {
    spriteId: 'iron_aqueduct',
    lineId: 'line_aqueduct',
    bandId: 'IRON',
    levelRange: 'L1-5',
    footprint: { width: 3, height: 2 },
    overflowTop: 8,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_aqueduct_l1_5.png',
  },
  {
    spriteId: 'iron_guildhouse',
    lineId: 'line_guildhouse',
    bandId: 'IRON',
    levelRange: 'L1-5',
    footprint: { width: 3, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/line_guildhouse_l1_5.png',
  },
]);

const STONE_STARDEW_OUTPUT_TS_PATH = path.join(
  ROOT_DIR,
  'src/ui/components/civilization/stoneStardewSpriteData.ts'
);

const BRONZE_STARDEW_OUTPUT_TS_PATH = path.join(
  ROOT_DIR,
  'src/ui/components/civilization/bronzeStardewSpriteData.ts'
);

const IRON_STARDEW_OUTPUT_TS_PATH = path.join(
  ROOT_DIR,
  'src/ui/components/civilization/ironStardewSpriteData.ts'
);

const V2_OPAQUE_ENTRIES: readonly PaletteEntry[] = Object.entries(BUILDING_PALETTE_V2)
  .filter(([char, val]) => char !== 'S' && val.startsWith('#'))
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([char, hex]) => {
    const [r, g, b] = parsePaletteColorRgba(hex);
    return { char, hex: hex.toLowerCase(), r, g, b };
  });

const V2_HEX_TO_CHAR = new Map<string, string>(
  V2_OPAQUE_ENTRIES.map((entry) => [entry.hex, entry.char])
);

function findNearestV2OpaqueEntry(r: number, g: number, b: number): {
  entry: PaletteEntry;
  distance: number;
} {
  let best = V2_OPAQUE_ENTRIES[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const entry of V2_OPAQUE_ENTRIES) {
    const dr = r - entry.r;
    const dg = g - entry.g;
    const db = b - entry.b;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = entry;
    }
  }
  return { entry: best, distance: Math.round(Math.sqrt(bestDistSq) * 100) / 100 };
}

export function convertV2OverflowPngToPixelSprite(
  spec: V2OverflowSlotSpec,
  rootDir = ROOT_DIR
): SpriteConversionAudit {
  if (!Number.isInteger(spec.overflowTop) || spec.overflowTop < 0 || spec.overflowTop > MAX_SPRITE_OVERFLOW_TOP) {
    throw new Error(`Invalid overflowTop ${spec.overflowTop} for ${spec.spriteId}`);
  }
  const absPngPath = path.join(rootDir, spec.pngRelativePath);
  if (!fs.existsSync(absPngPath)) {
    throw new Error(`Missing V2 Stardew PNG: ${spec.pngRelativePath}`);
  }

  const img = decodePng(fs.readFileSync(absPngPath));
  const expectedWidth = spec.footprint.width * 16;
  const expectedHeight = spec.footprint.height * 16 + spec.overflowTop;
  if (img.width !== expectedWidth || img.height !== expectedHeight) {
    throw new Error(
      `Dimension mismatch for ${spec.spriteId}: expected ${expectedWidth}x${expectedHeight} ` +
        `(footprint ${spec.footprint.width}x${spec.footprint.height}, overflowTop=${spec.overflowTop}), got ${img.width}x${img.height}`
    );
  }

  const rows: string[] = [];
  const usedChars = new Set<string>();
  const nearestMappedPixels: OutOfPalettePixel[] = [];
  let opaquePixels = 0;
  let transparentPixels = 0;
  let semiTransparentPixels = 0;

  for (let y = 0; y < img.height; y++) {
    let row = '';
    for (let x = 0; x < img.width; x++) {
      const idx = (y * img.width + x) * 4;
      const r = img.data[idx];
      const g = img.data[idx + 1];
      const b = img.data[idx + 2];
      const a = img.data[idx + 3];

      if (a === 0) {
        row += '.';
        transparentPixels++;
        continue;
      }

      // Single canonical ground shadow RGBA(34, 60, 26, 90) -> 'S'
      if (r === 34 && g === 60 && b === 26 && a === 90) {
        row += 'S';
        usedChars.add('S');
        semiTransparentPixels++;
        continue;
      }

      const hex = toHex(r, g, b);
      const exactChar = a === 255 ? V2_HEX_TO_CHAR.get(hex) : undefined;
      if (exactChar) {
        row += exactChar;
        usedChars.add(exactChar);
        opaquePixels++;
        continue;
      }

      if (a < 255) {
        semiTransparentPixels++;
      } else {
        opaquePixels++;
      }

      if (a < 128) {
        row += '.';
        nearestMappedPixels.push({
          x,
          y,
          hex,
          alpha: a,
          mappedChar: '.',
          mappedHex: 'transparent',
          distance: 0,
        });
      } else {
        const { entry, distance } = findNearestV2OpaqueEntry(r, g, b);
        row += entry.char;
        usedChars.add(entry.char);
        nearestMappedPixels.push({
          x,
          y,
          hex,
          alpha: a,
          mappedChar: entry.char,
          mappedHex: entry.hex,
          distance,
        });
      }
    }
    rows.push(row);
  }

  const totalPixels = img.width * img.height;
  const outOfPaletteCount = nearestMappedPixels.length;
  const outOfPaletteRatio = totalPixels > 0 ? outOfPaletteCount / totalPixels : 0;
  const outOfPalettePercent = Math.round(outOfPaletteRatio * 10000) / 100;

  if (outOfPaletteCount > 0) {
    throw new Error(
      `Expected lossless V2 conversion for ${spec.spriteId}, got ${outOfPaletteCount} out-of-palette pixels`
    );
  }

  const matrix: PixelSpriteMatrix = Object.freeze({
    id: spec.spriteId,
    width: img.width,
    height: img.height,
    overflowTop: spec.overflowTop,
    palette: 'v2',
    rows: Object.freeze(rows),
    reusedTiles: Object.freeze([]),
  });

  const validation = validatePixelSpriteData(matrix, { footprint: spec.footprint });
  if (!validation.valid) {
    throw new Error(
      `Generated V2 matrix failed validation for ${spec.spriteId}: ${validation.errors.join('; ')}`
    );
  }

  return {
    spriteId: spec.spriteId,
    lineId: spec.lineId,
    bandId: spec.bandId,
    width: img.width,
    height: img.height,
    totalPixels,
    opaquePixels,
    transparentPixels,
    semiTransparentPixels,
    outOfPaletteCount,
    outOfPalettePercent,
    uniqueCharsUsed: [...usedChars].sort(),
    nearestMappedPixels,
    matrix,
  };
}

export const convertPilotPngToPixelSprite = convertV2OverflowPngToPixelSprite;

function renderV2StardewSpriteDataTs(
  audits: readonly SpriteConversionAudit[],
  options: {
    readonly exportName: string;
    readonly headerLines: readonly string[];
  }
): string {
  const lines: string[] = [
    ...options.headerLines,
    '',
    "import { PixelSpriteMatrix } from './spriteData.ts';",
    '',
    `export const ${options.exportName}: Readonly<Record<string, PixelSpriteMatrix>> = Object.freeze({`,
  ];

  for (const audit of audits) {
    const m = audit.matrix;
    lines.push(`  ${m.id}: Object.freeze({`);
    lines.push(`    id: '${m.id}',`);
    lines.push(`    width: ${m.width},`);
    lines.push(`    height: ${m.height},`);
    lines.push(`    overflowTop: ${m.overflowTop ?? 0},`);
    lines.push("    palette: 'v2',");
    lines.push('    rows: Object.freeze([');
    for (const row of m.rows) {
      lines.push(`      '${row}',`);
    }
    lines.push('    ]),');
    lines.push('    reusedTiles: Object.freeze([]),');
    lines.push('  }),');
  }

  lines.push('});');
  lines.push('');
  return lines.join('\n');
}

export function runStoneStardewConversion(options: { writeFile?: boolean } = {}): {
  readonly audits: readonly SpriteConversionAudit[];
  readonly outputPath: string;
  readonly code: string;
} {
  const writeFile = options.writeFile ?? true;
  const audits = STONE_STARDEW_SLOT_SPECS.map((spec) =>
    convertV2OverflowPngToPixelSprite(spec, ROOT_DIR)
  );
  const code = renderV2StardewSpriteDataTs(audits, {
    exportName: 'STONE_STARDEW_SPRITE_DATA',
    headerLines: [
      '/**',
      ' * Auto-generated by tools/png-to-matrix.ts (`npx tsx tools/png-to-matrix.ts --stone-stardew`).',
      ' * Phase 8.5 (ART-4): 5 Stardew-style Stone Age building sprites with bottom-anchored OVERFLOW.',
      ' * Uses BUILDING_PALETTE_V2 ("." transparent, "S" shadow RGBA(34,60,26,90), 37 pilot colors).',
      ' * Source PNGs: art_src/stone_stardew/sprites/*.png',
      ' */',
    ],
  });

  if (writeFile) {
    fs.writeFileSync(STONE_STARDEW_OUTPUT_TS_PATH, code, 'utf8');
  }

  return {
    audits,
    outputPath: STONE_STARDEW_OUTPUT_TS_PATH,
    code,
  };
}

export function runBronzeStardewConversion(options: { writeFile?: boolean } = {}): {
  readonly audits: readonly SpriteConversionAudit[];
  readonly outputPath: string;
  readonly code: string;
} {
  const writeFile = options.writeFile ?? true;
  const audits = BRONZE_STARDEW_SLOT_SPECS.map((spec) =>
    convertV2OverflowPngToPixelSprite(spec, ROOT_DIR)
  );
  const code = renderV2StardewSpriteDataTs(audits, {
    exportName: 'BRONZE_STARDEW_SPRITE_DATA',
    headerLines: [
      '/**',
      ' * Auto-generated by tools/png-to-matrix.ts (`npx tsx tools/png-to-matrix.ts --bronze-stardew`).',
      ' * Phase 8.6 (ART-5): 8 historically accurate Bronze Age Stardew-style sprites with bottom-anchored OVERFLOW.',
      ' * Uses BUILDING_PALETTE_V2 ("." transparent, "S" shadow RGBA(34,60,26,90), +3 Bronze V2 colors).',
      ' * Authoritative sources: art_src/bronze_stardew/bronze_matrices.md & art_src/bronze_stardew/sprites/*.png',
      ' */',
    ],
  });

  if (writeFile) {
    fs.writeFileSync(BRONZE_STARDEW_OUTPUT_TS_PATH, code, 'utf8');
  }

  return {
    audits,
    outputPath: BRONZE_STARDEW_OUTPUT_TS_PATH,
    code,
  };
}

export function runIronStardewConversion(options: { writeFile?: boolean } = {}): {
  readonly audits: readonly SpriteConversionAudit[];
  readonly outputPath: string;
  readonly code: string;
} {
  const writeFile = options.writeFile ?? true;
  const audits = IRON_STARDEW_SLOT_SPECS.map((spec) =>
    convertV2OverflowPngToPixelSprite(spec, ROOT_DIR)
  );
  const code = renderV2StardewSpriteDataTs(audits, {
    exportName: 'IRON_STARDEW_SPRITE_DATA',
    headerLines: [
      '/**',
      ' * Auto-generated by tools/png-to-matrix.ts (`npx tsx tools/png-to-matrix.ts --iron-stardew`).',
      ' * Phase 8.7 (ART-6): 10 historically accurate Neo-Assyrian Iron Age Stardew-style sprites with bottom-anchored OVERFLOW.',
      ' * Uses BUILDING_PALETTE_V2 ("." transparent, "S" shadow RGBA(34,60,26,90), +6 Iron V2 colors, 73 entries total).',
      ' * Authoritative sources: art_src/iron_stardew/iron_matrices.md & art_src/iron_stardew/sprites/*.png',
      ' */',
    ],
  });

  if (writeFile) {
    fs.writeFileSync(IRON_STARDEW_OUTPUT_TS_PATH, code, 'utf8');
  }

  return {
    audits,
    outputPath: IRON_STARDEW_OUTPUT_TS_PATH,
    code,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const isStoneStardew = process.argv.includes('--stone-stardew');
  const isBronzeStardew = process.argv.includes('--bronze-stardew');
  const isIronStardew = process.argv.includes('--iron-stardew');
  const result = isIronStardew
    ? runIronStardewConversion({ writeFile: true })
    : isBronzeStardew
    ? runBronzeStardewConversion({ writeFile: true })
    : isStoneStardew
    ? runStoneStardewConversion({ writeFile: true })
    : runBatch1Conversion({ writeFile: true });
  const summary = result.audits.map((a) => ({
    spriteId: a.spriteId,
    lineId: a.lineId,
    bandId: a.bandId,
    size: `${a.width}x${a.height}`,
    overflowTop: a.matrix.overflowTop ?? 0,
    totalPixels: a.totalPixels,
    opaquePixels: a.opaquePixels,
    transparentPixels: a.transparentPixels,
    semiTransparentPixels: a.semiTransparentPixels,
    outOfPaletteCount: a.outOfPaletteCount,
    outOfPalettePercent: a.outOfPalettePercent,
    paletteColorsUsed: a.uniqueCharsUsed.length,
    nearestMappedPixels: a.nearestMappedPixels,
  }));
  console.log(JSON.stringify({ outputPath: path.relative(ROOT_DIR, result.outputPath), count: summary.length, summary }, null, 2));
}
