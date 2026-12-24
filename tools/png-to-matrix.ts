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

import {
  blitImage,
  createImage,
  decodePng,
  drawBorder,
  drawCheckerboard,
  drawText,
  encodePng,
  parseHexRgba,
  parsePaletteColorRgba,
  scaleNearest,
  setPixelRaw,
} from './lib/pngCodec.ts';
import {
  BUILDING_PALETTE_V2,
  ERA_PALETTES_V3,
  getIndexedV3Palette,
  IndexedV3PaletteRegistry,
  MAX_SPRITE_OVERFLOW_TOP,
  PixelSpriteMatrix,
  TINY_TOWN_PALETTE,
  V3_SHADOW_TOKEN,
  V3_TRANSPARENT_TOKEN,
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
  readonly bandId: 'STONE' | 'BRONZE' | 'IRON' | 'CLASSICAL';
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
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_provisions_l11_15.png',
  },
  {
    spriteId: 'iron_line_dwelling_l11_15',
    lineId: 'line_dwelling',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 3, height: 3 },
    overflowTop: 8,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_dwelling_l11_15.png',
  },
  {
    spriteId: 'iron_line_wisdom_l11_15',
    lineId: 'line_wisdom',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 2, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_wisdom_l11_15.png',
  },
  {
    spriteId: 'iron_line_hearth_l11_15',
    lineId: 'line_hearth',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 1, height: 1 },
    overflowTop: 8,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_hearth_l11_15.png',
  },
  {
    spriteId: 'iron_line_monument_l11_15',
    lineId: 'line_monument',
    bandId: 'IRON',
    levelRange: 'L11-15',
    footprint: { width: 1, height: 1 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_monument_l11_15.png',
  },
  {
    spriteId: 'iron_line_survey_l6_10',
    lineId: 'line_survey',
    bandId: 'IRON',
    levelRange: 'L6-10',
    footprint: { width: 2, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_survey_l6_10.png',
  },
  {
    spriteId: 'iron_line_workshop_l6_10',
    lineId: 'line_workshop',
    bandId: 'IRON',
    levelRange: 'L6-10',
    footprint: { width: 3, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_workshop_l6_10.png',
  },
  {
    spriteId: 'iron_line_council_l2',
    lineId: 'line_council',
    bandId: 'IRON',
    levelRange: 'L2',
    footprint: { width: 4, height: 3 },
    overflowTop: 24,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_council_l2.png',
  },
  {
    spriteId: 'iron_aqueduct',
    lineId: 'line_aqueduct',
    bandId: 'IRON',
    levelRange: 'L1-5',
    footprint: { width: 3, height: 2 },
    overflowTop: 8,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_aqueduct_l1_5.png',
  },
  {
    spriteId: 'iron_guildhouse',
    lineId: 'line_guildhouse',
    bandId: 'IRON',
    levelRange: 'L1-5',
    footprint: { width: 3, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/iron_stardew/sprites/iron_guildhouse_l1_5.png',
  },
]);

export const CLASSICAL_STARDEW_SLOT_SPECS: readonly V2OverflowSlotSpec[] = Object.freeze([
  {
    spriteId: 'classical_line_provisions_l16_22',
    lineId: 'line_provisions',
    bandId: 'CLASSICAL',
    levelRange: 'L16-22',
    footprint: { width: 2, height: 2 },
    overflowTop: 8,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_provisions_l16_22.png',
  },
  {
    spriteId: 'classical_line_dwelling_l16_22',
    lineId: 'line_dwelling',
    bandId: 'CLASSICAL',
    levelRange: 'L16-22',
    footprint: { width: 3, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_dwelling_l16_22.png',
  },
  {
    spriteId: 'classical_line_wisdom_l16_22',
    lineId: 'line_wisdom',
    bandId: 'CLASSICAL',
    levelRange: 'L16-22',
    footprint: { width: 2, height: 2 },
    overflowTop: 16,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_wisdom_l16_22.png',
  },
  {
    spriteId: 'classical_line_hearth_l16_22',
    lineId: 'line_hearth',
    bandId: 'CLASSICAL',
    levelRange: 'L16-22',
    footprint: { width: 1, height: 1 },
    overflowTop: 8,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_hearth_l16_22.png',
  },
  {
    spriteId: 'classical_line_monument_l16_22',
    lineId: 'line_monument',
    bandId: 'CLASSICAL',
    levelRange: 'L16-22',
    footprint: { width: 1, height: 1 },
    overflowTop: 32,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_monument_l16_22.png',
  },
  {
    spriteId: 'classical_line_survey_l11_17',
    lineId: 'line_survey',
    bandId: 'CLASSICAL',
    levelRange: 'L11-17',
    footprint: { width: 2, height: 3 },
    overflowTop: 24,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_survey_l11_17.png',
  },
  {
    spriteId: 'classical_line_workshop_l11_17',
    lineId: 'line_workshop',
    bandId: 'CLASSICAL',
    levelRange: 'L11-17',
    footprint: { width: 3, height: 2 },
    overflowTop: 8,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_workshop_l11_17.png',
  },
  {
    spriteId: 'classical_line_aqueduct_l6_12',
    lineId: 'line_aqueduct',
    bandId: 'CLASSICAL',
    levelRange: 'L6-12',
    footprint: { width: 3, height: 2 },
    overflowTop: 24,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_aqueduct_l6_12.png',
  },
  {
    spriteId: 'classical_line_guildhouse_l6_12',
    lineId: 'line_guildhouse',
    bandId: 'CLASSICAL',
    levelRange: 'L6-12',
    footprint: { width: 3, height: 3 },
    overflowTop: 16,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_guildhouse_l6_12.png',
  },
  {
    spriteId: 'classical_line_academy_l1_7',
    lineId: 'line_academy',
    bandId: 'CLASSICAL',
    levelRange: 'L1-7',
    footprint: { width: 3, height: 2 },
    overflowTop: 8,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_academy_l1_7.png',
  },
  {
    spriteId: 'classical_line_amphitheater_l1_7',
    lineId: 'line_amphitheater',
    bandId: 'CLASSICAL',
    levelRange: 'L1-7',
    footprint: { width: 2, height: 3 },
    overflowTop: 8,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_amphitheater_l1_7.png',
  },
  {
    spriteId: 'classical_line_council_l3',
    lineId: 'line_council',
    bandId: 'CLASSICAL',
    levelRange: 'L3',
    footprint: { width: 4, height: 3 },
    overflowTop: 24,
    pngRelativePath: 'art_src/classical_stardew/sprites/classical_council_l3.png',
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

const CLASSICAL_STARDEW_OUTPUT_TS_PATH = path.join(
  ROOT_DIR,
  'src/ui/components/civilization/classicalStardewSpriteData.ts'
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

const IRON_MD_SECTION_BY_SPRITE_ID: Readonly<Record<string, string>> = Object.freeze({
  iron_line_provisions_l11_15: 'provisions_l11_15',
  iron_line_dwelling_l11_15: 'dwelling_l11_15',
  iron_line_wisdom_l11_15: 'wisdom_l11_15',
  iron_line_hearth_l11_15: 'hearth_l11_15',
  iron_line_monument_l11_15: 'monument_l11_15',
  iron_line_survey_l6_10: 'survey_l6_10',
  iron_line_workshop_l6_10: 'workshop_l6_10',
  iron_line_council_l2: 'council_l2',
  iron_aqueduct: 'aqueduct_l1_5',
  iron_guildhouse: 'guildhouse_l1_5',
});

function verifyIronMatricesMatch(audits: readonly SpriteConversionAudit[]): void {
  const mdPath = path.join(ROOT_DIR, 'art_src/iron_stardew/iron_matrices.md');
  if (!fs.existsSync(mdPath)) {
    throw new Error('Missing authoritative art_src/iron_stardew/iron_matrices.md');
  }
  const mdText = fs.readFileSync(mdPath, 'utf8');
  const legend = new Map<string, string>();
  const legendRe = /^- `([^`])` = (#[0-9a-fA-F]{6})/gm;
  let m: RegExpExecArray | null;
  while ((m = legendRe.exec(mdText)) !== null) {
    legend.set(m[1], m[2].toLowerCase());
  }

  const sections = new Map<string, { width: number; height: number; rows: string[] }>();
  const sectionRe = /## (\S+)\s+\((\d+)x(\d+)\)\n```\n([\s\S]*?)```/g;
  while ((m = sectionRe.exec(mdText)) !== null) {
    sections.set(m[1], {
      width: Number(m[2]),
      height: Number(m[3]),
      rows: m[4].trimEnd().split('\n'),
    });
  }

  for (const audit of audits) {
    const mdKey = IRON_MD_SECTION_BY_SPRITE_ID[audit.spriteId];
    const sec = mdKey ? sections.get(mdKey) : undefined;
    if (!sec) {
      throw new Error(`Missing section ${mdKey ?? audit.spriteId} in iron_matrices.md`);
    }
    if (sec.width !== audit.width || sec.height !== audit.height || sec.rows.length !== audit.height) {
      throw new Error(
        `Matrix dimension mismatch in iron_matrices.md for ${mdKey}: expected ${audit.width}x${audit.height}, got ${sec.width}x${sec.height}`
      );
    }
    for (let y = 0; y < audit.height; y++) {
      for (let x = 0; x < audit.width; x++) {
        const mdCh = sec.rows[y][x];
        const v2Ch = audit.matrix.rows[y][x];
        if (mdCh === '.') {
          if (v2Ch !== '.') {
            throw new Error(`iron_matrices.md diff for ${mdKey} at (${x},${y}): expected '.', got '${v2Ch}'`);
          }
        } else if (mdCh === 'S') {
          if (v2Ch !== 'S') {
            throw new Error(`iron_matrices.md diff for ${mdKey} at (${x},${y}): expected 'S', got '${v2Ch}'`);
          }
        } else {
          const mdHex = legend.get(mdCh);
          const v2Hex = BUILDING_PALETTE_V2[v2Ch]?.toLowerCase();
          if (!mdHex || mdHex !== v2Hex) {
            throw new Error(
              `iron_matrices.md color diff for ${mdKey} at (${x},${y}): md=${mdHex ?? mdCh}, png=${v2Hex ?? v2Ch}`
            );
          }
        }
      }
    }
  }
}

function rasterizeV2Sprite(matrix: PixelSpriteMatrix) {
  const img = createImage(matrix.width, matrix.height);
  for (let y = 0; y < matrix.rows.length; y++) {
    const row = matrix.rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const color = BUILDING_PALETTE_V2[ch];
      if (!color) continue;
      const [r, g, b, a] = parsePaletteColorRgba(color, 255);
      setPixelRaw(img, x, y, r, g, b, a);
    }
  }
  return img;
}

function writeIronComparisonSheet(audits: readonly SpriteConversionAudit[]): void {
  const x4Dir = path.join(ROOT_DIR, 'art_src/iron_stardew/sprites/x4');
  fs.mkdirSync(x4Dir, { recursive: true });

  const scale = 2;
  const colW = 148;
  const rowH = 176;
  const cols = 5;
  const rows = Math.ceil(audits.length / cols);
  const pad = 12;
  const headerH = 34;
  const canvasW = pad * 2 + cols * colW + (cols - 1) * 10;
  const canvasH = pad * 2 + headerH + rows * rowH + (rows - 1) * 10;
  const sheet = createImage(canvasW, canvasH, [248, 250, 252, 255]);

  drawText(sheet, 'IRON STARDEW P8.7-FIX: ATTACHED PNG (L) VS GAME MATRIX (R)', pad, pad + 6, [15, 23, 42, 255], 1);
  drawText(sheet, '10/10 Neo-Assyrian sprites | 0 quantized | 0 diff vs iron_matrices.md', pad, pad + 18, [71, 85, 105, 255], 1);

  audits.forEach((audit, idx) => {
    const spec = IRON_STARDEW_SLOT_SPECS[idx];
    const srcPng = decodePng(fs.readFileSync(path.join(ROOT_DIR, spec.pngRelativePath)));
    fs.writeFileSync(
      path.join(x4Dir, path.basename(spec.pngRelativePath)),
      encodePng(scaleNearest(srcPng, 4))
    );

    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cardX = pad + col * (colW + 10);
    const cardY = pad + headerH + row * (rowH + 10);
    drawBorder(sheet, cardX, cardY, colW, rowH, 1, [203, 213, 225, 255]);

    const label = audit.spriteId.replace(/^iron_line_/, '').replace(/^iron_/, '');
    drawText(sheet, `${label} ${audit.width}x${audit.height}`, cardX + 6, cardY + 6, [15, 23, 42, 255], 1);

    const previewY = cardY + 20;
    const halfW = Math.floor((colW - 14) / 2);
    const boxH = rowH - 28;
    const leftX = cardX + 5;
    const rightX = cardX + 9 + halfW;
    drawCheckerboard(sheet, leftX, previewY, halfW, boxH, 6);
    drawCheckerboard(sheet, rightX, previewY, halfW, boxH, 6);

    const pngScaled = audit.width * scale > halfW ? srcPng : scaleNearest(srcPng, scale);
    const gameScaled =
      audit.width * scale > halfW
        ? rasterizeV2Sprite(audit.matrix)
        : scaleNearest(rasterizeV2Sprite(audit.matrix), scale);

    const offsetY = Math.max(0, boxH - pngScaled.height - 4);
    const leftOx = Math.max(0, Math.floor((halfW - pngScaled.width) / 2));
    const rightOx = Math.max(0, Math.floor((halfW - gameScaled.width) / 2));
    blitImage(sheet, pngScaled, leftX + leftOx, previewY + offsetY);
    blitImage(sheet, gameScaled, rightX + rightOx, previewY + offsetY);
  });

  fs.writeFileSync(path.join(ROOT_DIR, 'art_src/iron_stardew/comparison.png'), encodePng(sheet));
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
  verifyIronMatricesMatch(audits);

  const code = renderV2StardewSpriteDataTs(audits, {
    exportName: 'IRON_STARDEW_SPRITE_DATA',
    headerLines: [
      '/**',
      ' * Auto-generated by tools/png-to-matrix.ts (`npx tsx tools/png-to-matrix.ts --iron-stardew`).',
      ' * Phase 8.7-FIX (ART-6): 10 historically accurate Neo-Assyrian Iron Age Stardew-style sprites with bottom-anchored OVERFLOW.',
      ' * Uses BUILDING_PALETTE_V2 ("." transparent, "S" shadow RGBA(34,60,26,90), 73 entries total).',
      ' * Authoritative sources: art_src/iron_stardew/iron_matrices.md & art_src/iron_stardew/sprites/iron_*.png',
      ' */',
    ],
  });

  if (writeFile) {
    fs.writeFileSync(IRON_STARDEW_OUTPUT_TS_PATH, code, 'utf8');
    writeIronComparisonSheet(audits);
  }

  return {
    audits,
    outputPath: IRON_STARDEW_OUTPUT_TS_PATH,
    code,
  };
}

const CLASSICAL_MD_SECTION_BY_SPRITE_ID: Readonly<Record<string, string>> = Object.freeze({
  classical_line_provisions_l16_22: 'provisions_l16_22',
  classical_line_dwelling_l16_22: 'dwelling_l16_22',
  classical_line_wisdom_l16_22: 'wisdom_l16_22',
  classical_line_hearth_l16_22: 'hearth_l16_22',
  classical_line_monument_l16_22: 'monument_l16_22',
  classical_line_survey_l11_17: 'survey_l11_17',
  classical_line_workshop_l11_17: 'workshop_l11_17',
  classical_line_aqueduct_l6_12: 'aqueduct_l6_12',
  classical_line_guildhouse_l6_12: 'guildhouse_l6_12',
  classical_line_academy_l1_7: 'academy_l1_7',
  classical_line_amphitheater_l1_7: 'amphitheater_l1_7',
  classical_line_council_l3: 'council_l3',
});

function parseClassicalMatricesMd(): {
  legend: Map<string, string>;
  sections: Map<string, { width: number; height: number; rows: string[] }>;
} {
  const mdPath = path.join(ROOT_DIR, 'art_src/classical_stardew/classical_matrices.md');
  if (!fs.existsSync(mdPath)) {
    throw new Error('Missing authoritative art_src/classical_stardew/classical_matrices.md');
  }
  const mdText = fs.readFileSync(mdPath, 'utf8');
  const legend = new Map<string, string>();
  const legendRe = /^- `([^`])` = (#[0-9a-fA-F]{6})/gm;
  let m: RegExpExecArray | null;
  while ((m = legendRe.exec(mdText)) !== null) {
    legend.set(m[1], m[2].toLowerCase());
  }

  const sections = new Map<string, { width: number; height: number; rows: string[] }>();
  const sectionRe = /## (\S+)\s+\((\d+)x(\d+)\)\r?\n```\r?\n([\s\S]*?)```/g;
  while ((m = sectionRe.exec(mdText)) !== null) {
    sections.set(m[1], {
      width: Number(m[2]),
      height: Number(m[3]),
      rows: m[4].trimEnd().split(/\r?\n/),
    });
  }
  return { legend, sections };
}

function materializeClassicalPngsFromMd(): void {
  const { legend, sections } = parseClassicalMatricesMd();
  const [sr, sg, sb, sa] = [34, 60, 26, 90];
  const x4Dir = path.join(ROOT_DIR, 'art_src/classical_stardew/sprites/x4');
  fs.mkdirSync(x4Dir, { recursive: true });

  for (const spec of CLASSICAL_STARDEW_SLOT_SPECS) {
    const mdKey = CLASSICAL_MD_SECTION_BY_SPRITE_ID[spec.spriteId];
    const sec = mdKey ? sections.get(mdKey) : undefined;
    if (!sec) {
      throw new Error(`Missing section ${mdKey ?? spec.spriteId} in classical_matrices.md`);
    }
    if (sec.rows.length !== sec.height) {
      throw new Error(
        `Row count mismatch for ${mdKey} in classical_matrices.md: ${sec.rows.length} != ${sec.height}`
      );
    }
    const img = createImage(sec.width, sec.height);
    for (let y = 0; y < sec.height; y++) {
      const row = sec.rows[y];
      if (row.length !== sec.width) {
        throw new Error(`Width mismatch in ${mdKey} row ${y}: ${row.length} != ${sec.width}`);
      }
      for (let x = 0; x < sec.width; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        if (ch === 'S') {
          setPixelRaw(img, x, y, sr, sg, sb, sa);
        } else {
          const hex = legend.get(ch);
          if (!hex) {
            throw new Error(`Unmapped legend key '${ch}' in ${mdKey} at (${x},${y})`);
          }
          const [r, g, b, a] = parsePaletteColorRgba(hex, 255);
          setPixelRaw(img, x, y, r, g, b, a);
        }
      }
    }
    const abs1x = path.join(ROOT_DIR, spec.pngRelativePath);
    fs.mkdirSync(path.dirname(abs1x), { recursive: true });
    fs.writeFileSync(abs1x, encodePng(img));
    fs.writeFileSync(path.join(x4Dir, path.basename(spec.pngRelativePath)), encodePng(scaleNearest(img, 4)));
  }
}

function verifyClassicalMatricesMatch(audits: readonly SpriteConversionAudit[]): void {
  const { legend, sections } = parseClassicalMatricesMd();
  for (const audit of audits) {
    const mdKey = CLASSICAL_MD_SECTION_BY_SPRITE_ID[audit.spriteId];
    const sec = mdKey ? sections.get(mdKey) : undefined;
    if (!sec) {
      throw new Error(`Missing section ${mdKey ?? audit.spriteId} in classical_matrices.md`);
    }
    if (sec.width !== audit.width || sec.height !== audit.height || sec.rows.length !== audit.height) {
      throw new Error(
        `Matrix dimension mismatch in classical_matrices.md for ${mdKey}: expected ${audit.width}x${audit.height}, got ${sec.width}x${sec.height}`
      );
    }
    for (let y = 0; y < audit.height; y++) {
      for (let x = 0; x < audit.width; x++) {
        const mdCh = sec.rows[y][x];
        const v2Ch = audit.matrix.rows[y][x];
        if (mdCh === '.') {
          if (v2Ch !== '.') {
            throw new Error(`classical_matrices.md diff for ${mdKey} at (${x},${y}): expected '.', got '${v2Ch}'`);
          }
        } else if (mdCh === 'S') {
          if (v2Ch !== 'S') {
            throw new Error(`classical_matrices.md diff for ${mdKey} at (${x},${y}): expected 'S', got '${v2Ch}'`);
          }
        } else {
          const mdHex = legend.get(mdCh);
          const v2Hex = BUILDING_PALETTE_V2[v2Ch]?.toLowerCase();
          if (!mdHex || mdHex !== v2Hex) {
            throw new Error(
              `classical_matrices.md color diff for ${mdKey} at (${x},${y}): md=${mdHex ?? mdCh}, png=${v2Hex ?? v2Ch}`
            );
          }
        }
      }
    }
  }
}

function writeClassicalComparisonSheet(audits: readonly SpriteConversionAudit[]): void {
  const scale = 2;
  const colW = 148;
  const rowH = 176;
  const cols = 4;
  const rows = Math.ceil(audits.length / cols);
  const pad = 12;
  const headerH = 34;
  const canvasW = pad * 2 + cols * colW + (cols - 1) * 10;
  const canvasH = pad * 2 + headerH + rows * rowH + (rows - 1) * 10;
  const sheet = createImage(canvasW, canvasH, [248, 250, 252, 255]);

  drawText(sheet, 'CLASSICAL STARDEW P8.8: SOURCE PNG (L) VS GAME MATRIX (R)', pad, pad + 6, [15, 23, 42, 255], 1);
  drawText(sheet, '12/12 Greco-Roman sprites | 0 quantized | 0 diff vs classical_matrices.md', pad, pad + 18, [71, 85, 105, 255], 1);

  audits.forEach((audit, idx) => {
    const spec = CLASSICAL_STARDEW_SLOT_SPECS[idx];
    const srcPng = decodePng(fs.readFileSync(path.join(ROOT_DIR, spec.pngRelativePath)));

    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cardX = pad + col * (colW + 10);
    const cardY = pad + headerH + row * (rowH + 10);
    drawBorder(sheet, cardX, cardY, colW, rowH, 1, [203, 213, 225, 255]);

    const label = audit.spriteId.replace(/^classical_line_/, '');
    drawText(sheet, `${label} ${audit.width}x${audit.height}`, cardX + 6, cardY + 6, [15, 23, 42, 255], 1);

    const previewY = cardY + 20;
    const halfW = Math.floor((colW - 14) / 2);
    const boxH = rowH - 28;
    const leftX = cardX + 5;
    const rightX = cardX + 9 + halfW;
    drawCheckerboard(sheet, leftX, previewY, halfW, boxH, 6);
    drawCheckerboard(sheet, rightX, previewY, halfW, boxH, 6);

    const pngScaled = audit.width * scale > halfW ? srcPng : scaleNearest(srcPng, scale);
    const gameScaled =
      audit.width * scale > halfW
        ? rasterizeV2Sprite(audit.matrix)
        : scaleNearest(rasterizeV2Sprite(audit.matrix), scale);

    const offsetY = Math.max(0, boxH - pngScaled.height - 4);
    const leftOx = Math.max(0, Math.floor((halfW - pngScaled.width) / 2));
    const rightOx = Math.max(0, Math.floor((halfW - gameScaled.width) / 2));
    blitImage(sheet, pngScaled, leftX + leftOx, previewY + offsetY);
    blitImage(sheet, gameScaled, rightX + rightOx, previewY + offsetY);
  });

  fs.writeFileSync(path.join(ROOT_DIR, 'art_src/classical_stardew/comparison.png'), encodePng(sheet));
}

export function runClassicalStardewConversion(options: { writeFile?: boolean } = {}): {
  readonly audits: readonly SpriteConversionAudit[];
  readonly outputPath: string;
  readonly code: string;
} {
  const writeFile = options.writeFile ?? true;
  if (writeFile) {
    materializeClassicalPngsFromMd();
  }
  const audits = CLASSICAL_STARDEW_SLOT_SPECS.map((spec) =>
    convertV2OverflowPngToPixelSprite(spec, ROOT_DIR)
  );
  verifyClassicalMatricesMatch(audits);

  const code = renderV2StardewSpriteDataTs(audits, {
    exportName: 'CLASSICAL_STARDEW_SPRITE_DATA',
    headerLines: [
      '/**',
      ' * Auto-generated by tools/png-to-matrix.ts (`npx tsx tools/png-to-matrix.ts --classical-stardew`).',
      ' * Phase 8.8 (ART-7): 12 historically accurate Classical Age Greco-Roman Stardew-style sprites with bottom-anchored OVERFLOW.',
      ' * Uses BUILDING_PALETTE_V2 ("." transparent, "S" shadow RGBA(34,60,26,90), 82 entries total).',
      ' * Authoritative sources: art_src/classical_stardew/classical_matrices.md & art_src/classical_stardew/sprites/classical_*.png',
      ' */',
    ],
  });

  if (writeFile) {
    fs.writeFileSync(CLASSICAL_STARDEW_OUTPUT_TS_PATH, code, 'utf8');
    writeClassicalComparisonSheet(audits);
  }

  return {
    audits,
    outputPath: CLASSICAL_STARDEW_OUTPUT_TS_PATH,
    code,
  };
}

export interface IndexedV3ConversionResult {
  readonly sprite: PixelSpriteMatrix;
  readonly outOfPalettePixels: readonly { x: number; y: number; rgba: string }[];
  readonly shadowAboveLastRow: readonly { x: number; y: number }[];
  readonly validation: ReturnType<typeof validatePixelSpriteData>;
}

/**
 * Converts a 1x PNG file directly into an `indexed-v3` PixelSpriteMatrix against
 * a registered paletteId (strict: zero silent quantization). Reports every pixel
 * whose hex is absent from the palette and flags any shadow pixel (34,60,26,90)
 * placed above the last row `y === height - 1`.
 */
export function convertPngToIndexedV3Sprite(options: {
  readonly pngPath: string;
  readonly spriteId: string;
  readonly paletteId: string;
  readonly overflowTop?: number;
  readonly paletteRegistry?: IndexedV3PaletteRegistry;
}): IndexedV3ConversionResult {
  const registry = options.paletteRegistry ?? ERA_PALETTES_V3;
  const palette = getIndexedV3Palette(options.paletteId, registry);
  if (!palette) {
    throw new Error(`Unknown indexed-v3 paletteId "${options.paletteId}".`);
  }
  const hexToToken = new Map<string, string>();
  palette.forEach((hex, idx) => {
    const key = hex.toLowerCase();
    if (!hexToToken.has(key)) {
      hexToToken.set(key, (idx + 2).toString(16).padStart(2, '0'));
    }
  });

  const img = decodePng(fs.readFileSync(options.pngPath));
  const lastRowY = img.height - 1;
  const outOfPalettePixels: { x: number; y: number; rgba: string }[] = [];
  const shadowAboveLastRow: { x: number; y: number }[] = [];
  const rows: string[] = [];

  for (let y = 0; y < img.height; y++) {
    let row = '';
    for (let x = 0; x < img.width; x++) {
      const idx = (y * img.width + x) * 4;
      const r = img.data[idx];
      const g = img.data[idx + 1];
      const b = img.data[idx + 2];
      const a = img.data[idx + 3];
      if (a === 0) {
        row += V3_TRANSPARENT_TOKEN;
        continue;
      }
      if (r === 34 && g === 60 && b === 26 && a === 90) {
        if (y !== lastRowY) {
          shadowAboveLastRow.push({ x, y });
        }
        row += V3_SHADOW_TOKEN;
        continue;
      }
      if (a !== 255) {
        outOfPalettePixels.push({ x, y, rgba: `rgba(${r},${g},${b},${a})` });
        row += V3_TRANSPARENT_TOKEN;
        continue;
      }
      const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      const tok = hexToToken.get(hex);
      if (!tok) {
        outOfPalettePixels.push({ x, y, rgba: hex });
        row += V3_TRANSPARENT_TOKEN;
        continue;
      }
      row += tok;
    }
    rows.push(row);
  }

  const sprite: PixelSpriteMatrix = {
    id: options.spriteId,
    width: img.width,
    height: img.height,
    ...(options.overflowTop !== undefined ? { overflowTop: options.overflowTop } : {}),
    palette: 'indexed-v3',
    paletteId: options.paletteId,
    rows,
    reusedTiles: [],
  };

  const validation = validatePixelSpriteData(sprite, { paletteRegistry: registry });
  return { sprite, outOfPalettePixels, shadowAboveLastRow, validation };
}

function getCliArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const paletteIdArg = getCliArgValue('--palette-id');
  const inputArg = getCliArgValue('--input');
  const spriteIdArg = getCliArgValue('--sprite-id');
  if (paletteIdArg && inputArg) {
    const res = convertPngToIndexedV3Sprite({
      pngPath: path.resolve(inputArg),
      spriteId: spriteIdArg ?? path.basename(inputArg, path.extname(inputArg)),
      paletteId: paletteIdArg,
    });
    console.log(JSON.stringify({
      spriteId: res.sprite.id,
      paletteId: res.sprite.paletteId,
      size: `${res.sprite.width}x${res.sprite.height}`,
      valid: res.validation.valid,
      outOfPaletteCount: res.outOfPalettePixels.length,
      shadowAboveLastRowCount: res.shadowAboveLastRow.length,
      errors: res.validation.errors,
    }, null, 2));
    if (!res.validation.valid || res.outOfPalettePixels.length > 0 || res.shadowAboveLastRow.length > 0) {
      process.exitCode = 1;
    }
    process.exit();
  }

  const isStoneStardew = process.argv.includes('--stone-stardew');
  const isBronzeStardew = process.argv.includes('--bronze-stardew');
  const isIronStardew = process.argv.includes('--iron-stardew');
  const isClassicalStardew = process.argv.includes('--classical-stardew');
  const result = isClassicalStardew
    ? runClassicalStardewConversion({ writeFile: true })
    : isIronStardew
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
