/**
 * Milestone ERA-2 (Chặng 0b): Pure Node PNG exporter & catalog inspector for Stone Age buildings.
 * Zero external dependencies — uses built-in `node:zlib`, `node:fs`, `node:path`.
 * Outputs strictly to `docs/assets/stone_buildings/` (never touches `public/` or `dist/`).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  STONE_AGE_SPRITE_DATA,
  TINY_TOWN_PALETTE,
  type PixelSpriteMatrix,
} from '../src/ui/components/civilization/spriteData.ts';
import { CONSTRUCTION_SPRITE_STAGES } from '../src/ui/components/civilization/constructionSpriteData.ts';
import { STONE_AGE_BUILDING_DEFINITIONS } from '../src/core/civilization/buildingCatalog.ts';
import {
  getBuildingPlacementLimit,
  isBuildingDefinitionUpgradeable,
} from '../src/core/civilization/buildingUpgrade.ts';
import { CONSTRUCTION_PLACE_SPEC } from '../src/core/civilization/jobs.ts';

type RGBA = readonly [number, number, number, number];

const OUTPUT_DIR = path.resolve(process.cwd(), 'docs/assets/stone_buildings');

const GRASS_HEX = '#84c669';
const DIRT_HEX = '#bd6c4a';
const SHEET_BG_HEX = '#141824';
const CARD_BG_HEX = '#1e2436';
const BORDER_HEX = '#343d57';
const TEXT_HEX = '#eef2ff';
const MUTED_TEXT_HEX = '#9fb0d6';

// Precompute CRC32 table for valid PNG chunks
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const len = data.length;
  const out = Buffer.alloc(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, 'ascii');
  if (len > 0) {
    Buffer.from(data.buffer, data.byteOffset, data.byteLength).copy(out, 8);
  }
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
}

function encodePngRgba(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type 0 (None)
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', new Uint8Array(0)),
  ]);
}

function hexToRgba(hex: string, alpha = 255): RGBA {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, alpha];
}

class Canvas {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;

  constructor(width: number, height: number, fillHex?: string) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    if (fillHex) {
      this.fillRect(0, 0, width, height, hexToRgba(fillHex));
    }
  }

  blendPixel(x: number, y: number, color: RGBA): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const [, , , sa] = color;
    if (sa === 0) return;
    const idx = (y * this.width + x) * 4;
    if (sa === 255) {
      this.data[idx] = color[0];
      this.data[idx + 1] = color[1];
      this.data[idx + 2] = color[2];
      this.data[idx + 3] = 255;
      return;
    }
    const alpha = sa / 255;
    const inv = 1 - alpha;
    this.data[idx] = Math.round(color[0] * alpha + this.data[idx] * inv);
    this.data[idx + 1] = Math.round(color[1] * alpha + this.data[idx + 1] * inv);
    this.data[idx + 2] = Math.round(color[2] * alpha + this.data[idx + 2] * inv);
    this.data[idx + 3] = Math.min(255, Math.round(sa + this.data[idx + 3] * inv));
  }

  fillRect(x: number, y: number, w: number, h: number, color: RGBA): void {
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        this.blendPixel(x + dx, y + dy, color);
      }
    }
  }

  strokeRect(x: number, y: number, w: number, h: number, color: RGBA): void {
    this.fillRect(x, y, w, 1, color);
    this.fillRect(x, y + h - 1, w, 1, color);
    this.fillRect(x, y, 1, h, color);
    this.fillRect(x + w - 1, y, 1, h, color);
  }

  drawSprite(sprite: PixelSpriteMatrix, ox: number, oy: number, scale: number): void {
    for (let sy = 0; sy < sprite.height; sy += 1) {
      const row = sprite.rows[sy] ?? '';
      for (let sx = 0; sx < sprite.width; sx += 1) {
        const ch = row[sx];
        if (!ch || ch === '.') continue;
        const hex = TINY_TOWN_PALETTE[ch];
        if (!hex) {
          throw new Error(`Unknown palette key "${ch}" in sprite "${sprite.id}"`);
        }
        const rgba = hexToRgba(hex, 255);
        this.fillRect(ox + sx * scale, oy + sy * scale, scale, scale, rgba);
      }
    }
  }

  drawTileGrid(ox: number, oy: number, tilesW: number, tilesH: number, scale: number): void {
    const pxW = tilesW * 16 * scale;
    const pxH = tilesH * 16 * scale;
    const gridLine: RGBA = [20, 24, 36, 95];
    for (let tx = 0; tx <= tilesW; tx += 1) {
      const gx = ox + tx * 16 * scale;
      this.fillRect(gx, oy, 1, pxH, gridLine);
    }
    for (let ty = 0; ty <= tilesH; ty += 1) {
      const gy = oy + ty * 16 * scale;
      this.fillRect(ox, gy, pxW, 1, gridLine);
    }
  }

  drawText(text: string, ox: number, oy: number, hex: string, scale = 1): void {
    const color = hexToRgba(hex);
    let cursorX = ox;
    for (const rawCh of text) {
      const glyph = FONT_5X7[rawCh] ?? FONT_5X7[rawCh.toUpperCase()] ?? FONT_5X7[' '];
      for (let gy = 0; gy < 7; gy += 1) {
        const rowBits = glyph[gy];
        for (let gx = 0; gx < 5; gx += 1) {
          if (((rowBits >> (4 - gx)) & 1) === 1) {
            this.fillRect(cursorX + gx * scale, oy + gy * scale, scale, scale, color);
          }
        }
      }
      cursorX += 6 * scale;
    }
  }

  toPngBuffer(): Buffer {
    return encodePngRgba(this.width, this.height, this.data);
  }
}

// Crisp 5x7 pixel font for contact sheet labels
const FONT_5X7: Record<string, readonly number[]> = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  a: [0, 0, 14, 1, 15, 17, 15],
  b: [16, 16, 30, 17, 17, 17, 30],
  c: [0, 0, 14, 17, 16, 17, 14],
  d: [1, 1, 15, 17, 17, 17, 15],
  e: [0, 0, 14, 17, 31, 16, 14],
  f: [6, 9, 8, 28, 8, 8, 8],
  g: [0, 0, 15, 17, 15, 1, 14],
  h: [16, 16, 30, 17, 17, 17, 17],
  i: [4, 0, 12, 4, 4, 4, 14],
  j: [2, 0, 6, 2, 2, 18, 12],
  k: [16, 16, 18, 20, 24, 20, 18],
  l: [12, 4, 4, 4, 4, 4, 14],
  m: [0, 0, 26, 21, 21, 21, 17],
  n: [0, 0, 30, 17, 17, 17, 17],
  o: [0, 0, 14, 17, 17, 17, 14],
  p: [0, 0, 30, 17, 30, 16, 16],
  q: [0, 0, 15, 17, 15, 1, 1],
  r: [0, 0, 22, 24, 16, 16, 16],
  s: [0, 0, 15, 16, 14, 1, 30],
  t: [8, 8, 28, 8, 8, 9, 6],
  u: [0, 0, 17, 17, 17, 19, 13],
  v: [0, 0, 17, 17, 17, 10, 4],
  w: [0, 0, 17, 17, 21, 21, 10],
  x: [0, 0, 17, 10, 4, 10, 17],
  y: [0, 0, 17, 17, 15, 1, 14],
  z: [0, 0, 31, 2, 4, 8, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [14, 16, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  _: [0, 0, 0, 0, 0, 0, 31],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8],
  ':': [0, 12, 12, 0, 12, 12, 0],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '|': [4, 4, 4, 4, 4, 4, 4],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '[': [14, 8, 8, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 2, 2, 14],
  '%': [24, 25, 2, 4, 8, 19, 3],
  '#': [10, 31, 10, 10, 31, 10, 0],
};

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function main(): void {
  ensureDir(OUTPUT_DIR);

  // 1. Export individual 1x and 4x transparent PNGs
  for (const def of STONE_AGE_BUILDING_DEFINITIONS) {
    const sprite = STONE_AGE_SPRITE_DATA[def.id];
    if (!sprite) {
      throw new Error(`Missing sprite matrix for ${def.id}`);
    }

    const c1 = new Canvas(sprite.width, sprite.height);
    c1.drawSprite(sprite, 0, 0, 1);
    fs.writeFileSync(path.join(OUTPUT_DIR, `${def.id}_1x.png`), c1.toPngBuffer());

    const c4 = new Canvas(sprite.width * 4, sprite.height * 4);
    c4.drawSprite(sprite, 0, 0, 4);
    fs.writeFileSync(path.join(OUTPUT_DIR, `${def.id}_4x.png`), c4.toPngBuffer());
  }

  // 2. Build stone_buildings_contact_sheet.png (scale 3x: 16px tile -> 48px)
  const scale = 3;
  const pad = 16;
  const cardPad = 12;
  const labelHeight = 28;
  const gapBetweenBg = 16;
  const maxSpritePxW = Math.max(
    ...STONE_AGE_BUILDING_DEFINITIONS.map((d) => STONE_AGE_SPRITE_DATA[d.id].width * scale)
  );
  const cardInnerW = maxSpritePxW * 2 + gapBetweenBg;
  const cardW = cardInnerW + cardPad * 2;

  const cardsMeta = STONE_AGE_BUILDING_DEFINITIONS.map((def) => {
    const sprite = STONE_AGE_SPRITE_DATA[def.id];
    const spritePxW = sprite.width * scale;
    const spritePxH = sprite.height * scale;
    const cardH = cardPad + labelHeight + spritePxH + cardPad;
    return { def, sprite, spritePxW, spritePxH, cardH };
  });

  const cols = 2;
  const rowsCount = Math.ceil(cardsMeta.length / cols);
  const rowHeights: number[] = [];
  for (let r = 0; r < rowsCount; r += 1) {
    const a = cardsMeta[r * 2]?.cardH ?? 0;
    const b = cardsMeta[r * 2 + 1]?.cardH ?? 0;
    rowHeights.push(Math.max(a, b));
  }

  const headerH = 44;
  const sheetW = pad * 2 + cols * cardW + (cols - 1) * pad;
  const sheetH =
    pad +
    headerH +
    rowHeights.reduce((acc, h) => acc + h, 0) +
    Math.max(0, rowsCount - 1) * pad +
    pad;

  const headerCanvas = new Canvas(sheetW, sheetH, SHEET_BG_HEX);
  headerCanvas.drawText(
    'STONE AGE BUILDINGS - GRASS (#84c669) & DIRT (#bd6c4a) WITH 16PX GRID (3X)',
    pad,
    pad + 4,
    TEXT_HEX,
    1
  );
  headerCanvas.drawText(
    'Note: All 6 Stone Age buildings currently use 1 sprite for all levels.',
    pad,
    pad + 18,
    MUTED_TEXT_HEX,
    1
  );

  let curY = pad + headerH;
  for (let r = 0; r < rowsCount; r += 1) {
    const rowH = rowHeights[r];
    for (let c = 0; c < cols; c += 1) {
      const item = cardsMeta[r * cols + c];
      if (!item) continue;
      const cx = pad + c * (cardW + pad);
      const cy = curY;

      headerCanvas.fillRect(cx, cy, cardW, rowH, hexToRgba(CARD_BG_HEX));
      headerCanvas.strokeRect(cx, cy, cardW, rowH, hexToRgba(BORDER_HEX));

      const limit = getBuildingPlacementLimit(item.def);
      const upgradeable = isBuildingDefinitionUpgradeable(item.def);
      const effMaxLv = upgradeable ? item.def.maxLevel : 1;
      const titleLine = `${item.def.id} (${item.def.footprint.width}x${item.def.footprint.height} tiles / ${item.sprite.width}x${item.sprite.height}px)`;
      const subLine = `cost=${item.def.baseCost}C mult=${item.def.upgradeCostMultiplier} maxLv=${effMaxLv} limit=${limit ?? '-'}`;

      headerCanvas.drawText(titleLine, cx + cardPad, cy + cardPad, TEXT_HEX, 1);
      headerCanvas.drawText(subLine, cx + cardPad, cy + cardPad + 11, MUTED_TEXT_HEX, 1);

      const boxY = cy + cardPad + labelHeight;
      const grassX = cx + cardPad;
      const dirtX = grassX + item.spritePxW + gapBetweenBg;

      // Grass tile panel + grid + sprite
      headerCanvas.fillRect(grassX, boxY, item.spritePxW, item.spritePxH, hexToRgba(GRASS_HEX));
      headerCanvas.drawSprite(item.sprite, grassX, boxY, scale);
      headerCanvas.drawTileGrid(
        grassX,
        boxY,
        item.def.footprint.width,
        item.def.footprint.height,
        scale
      );
      headerCanvas.strokeRect(grassX - 1, boxY - 1, item.spritePxW + 2, item.spritePxH + 2, hexToRgba(BORDER_HEX));

      // Dirt tile panel + grid + sprite
      headerCanvas.fillRect(dirtX, boxY, item.spritePxW, item.spritePxH, hexToRgba(DIRT_HEX));
      headerCanvas.drawSprite(item.sprite, dirtX, boxY, scale);
      headerCanvas.drawTileGrid(
        dirtX,
        boxY,
        item.def.footprint.width,
        item.def.footprint.height,
        scale
      );
      headerCanvas.strokeRect(dirtX - 1, boxY - 1, item.spritePxW + 2, item.spritePxH + 2, hexToRgba(BORDER_HEX));
    }
    curY += rowH + pad;
  }

  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'stone_buildings_contact_sheet.png'),
    headerCanvas.toPngBuffer()
  );

  // 3. Build stone_construction_contact_sheet.png (Stage 0..3 + Done on grass 2x scale)
  const cScale = 2;
  const cPad = 16;
  const cGap = 12;
  const maxStageRows = STONE_AGE_BUILDING_DEFINITIONS.map((def) => {
    const finished = STONE_AGE_SPRITE_DATA[def.id];
    const stages = CONSTRUCTION_SPRITE_STAGES[def.id] ?? [];
    const pxW = finished.width * cScale;
    const pxH = finished.height * cScale;
    const colW = Math.max(finished.width * cScale, 54);
    return { def, finished, stages, pxW, pxH, colW, rowH: Math.max(pxH + 34, 68) };
  });

  const maxRowWidth = Math.max(
    ...maxStageRows.map((r) => 220 + (r.stages.length > 0 ? 5 : 1) * (r.colW + cGap))
  );
  const cSheetW = cPad * 2 + maxRowWidth;
  const cHeaderH = 40;
  const cSheetH =
    cPad +
    cHeaderH +
    maxStageRows.reduce((acc, r) => acc + r.rowH, 0) +
    (maxStageRows.length - 1) * 10 +
    cPad;

  const cSheet = new Canvas(cSheetW, cSheetH, SHEET_BG_HEX);
  cSheet.drawText(
    'STONE AGE CONSTRUCTION STAGES (STAGE 0..3 + FINISHED, 2X ON GRASS)',
    cPad,
    cPad + 4,
    TEXT_HEX,
    1
  );
  cSheet.drawText(
    'Campfire builds in 0s (instant, no construction stages).',
    cPad,
    cPad + 18,
    MUTED_TEXT_HEX,
    1
  );

  let cy = cPad + cHeaderH;
  for (const row of maxStageRows) {
    cSheet.fillRect(cPad, cy, cSheetW - cPad * 2, row.rowH, hexToRgba(CARD_BG_HEX));
    cSheet.strokeRect(cPad, cy, cSheetW - cPad * 2, row.rowH, hexToRgba(BORDER_HEX));

    const labelX = cPad + 12;
    cSheet.drawText(row.def.id, labelX, cy + 12, TEXT_HEX, 1);
    cSheet.drawText(
      `${row.def.footprint.width}x${row.def.footprint.height} (${row.finished.width}x${row.finished.height}px)`,
      labelX,
      cy + 24,
      MUTED_TEXT_HEX,
      1
    );

    const startX = cPad + 210;
    if (row.stages.length === 0) {
      const bx = startX;
      const by = cy + 22;
      cSheet.drawText('Instant (0s)', bx, cy + 8, MUTED_TEXT_HEX, 1);
      cSheet.fillRect(bx, by, row.pxW, row.pxH, hexToRgba(GRASS_HEX));
      cSheet.drawSprite(row.finished, bx, by, cScale);
      cSheet.drawTileGrid(bx, by, row.def.footprint.width, row.def.footprint.height, cScale);
    } else {
      for (let sIdx = 0; sIdx < row.stages.length; sIdx += 1) {
        const bx = startX + sIdx * (row.colW + cGap);
        const by = cy + 22;
        cSheet.drawText(`Stage ${sIdx}`, bx, cy + 8, MUTED_TEXT_HEX, 1);
        cSheet.fillRect(bx, by, row.pxW, row.pxH, hexToRgba(GRASS_HEX));
        cSheet.drawSprite(row.stages[sIdx], bx, by, cScale);
        cSheet.drawTileGrid(bx, by, row.def.footprint.width, row.def.footprint.height, cScale);
      }
      const doneX = startX + row.stages.length * (row.colW + cGap);
      const doneY = cy + 22;
      cSheet.drawText('Finished', doneX, cy + 8, TEXT_HEX, 1);
      cSheet.fillRect(doneX, doneY, row.pxW, row.pxH, hexToRgba(GRASS_HEX));
      cSheet.drawSprite(row.finished, doneX, doneY, cScale);
      cSheet.drawTileGrid(doneX, doneY, row.def.footprint.width, row.def.footprint.height, cScale);
    }
    cy += row.rowH + 10;
  }

  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'stone_construction_contact_sheet.png'),
    cSheet.toPngBuffer()
  );

  // 4. Write JSON and Markdown catalog table
  const catalogEntries = STONE_AGE_BUILDING_DEFINITIONS.map((def) => {
    const sprite = STONE_AGE_SPRITE_DATA[def.id];
    const placeSpec = CONSTRUCTION_PLACE_SPEC[def.id];
    const upgradeable = isBuildingDefinitionUpgradeable(def);
    const effectiveMaxLevel = upgradeable ? def.maxLevel : 1;
    const buildLimit = getBuildingPlacementLimit(def);
    const stages = CONSTRUCTION_SPRITE_STAGES[def.id] ?? [];

    return {
      id: def.id,
      name: def.name,
      category: def.category,
      footprint: def.footprint,
      cells: def.footprint.width * def.footprint.height,
      spriteSizePx: { width: sprite.width, height: sprite.height },
      source:
        sprite.reusedTiles.length === 0
          ? 'hand-drawn (Tiny Town palette)'
          : `hand-drawn + Tiny Town tile refs [${sprite.reusedTiles.map((t) => `#${t.tileIndex}`).join(', ')}]`,
      reusedTileIndices: sprite.reusedTiles.map((t) => t.tileIndex),
      constructionStagesCount: stages.length,
      catalogMaxLevel: def.maxLevel,
      effectiveMaxLevel,
      upgradeableInCurrentCode: upgradeable,
      buildLimit,
      baseCost: def.baseCost,
      upgradeCostMultiplier: def.upgradeCostMultiplier,
      placeJob: placeSpec ?? null,
      unlockRequirements: def.unlockRequirements,
      effects: def.effects,
      spritePerLevelStatus: 'một sprite cho mọi cấp',
      files: {
        png1x: `docs/assets/stone_buildings/${def.id}_1x.png`,
        png4x: `docs/assets/stone_buildings/${def.id}_4x.png`,
      },
    };
  });

  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'stone_buildings_catalog.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        era: 'STONE_AGE',
        buildings: catalogEntries,
      },
      null,
      2
    )
  );

  const mdLines: string[] = [
    '# Bảng Tổng Hợp Asset Công Trình Stone Age (Chặng 0b)',
    '',
    '- Bảng tổng hợp xuất trực tiếp từ `STONE_AGE_BUILDING_DEFINITIONS`, `STONE_AGE_SPRITE_DATA`, `CONSTRUCTION_SPRITE_STAGES` và `CONSTRUCTION_PLACE_SPEC`.',
    '- Toàn bộ 6 công trình Stone Age hiện sử dụng **1 sprite cho mọi cấp** (`spritePerLevelStatus: "một sprite cho mọi cấp"`).',
    '- Contact sheet tổng hợp: [`stone_buildings_contact_sheet.png`](./stone_buildings_contact_sheet.png) (nền cỏ `#84c669` + nền đất `#bd6c4a` + lưới `16px`) & [`stone_construction_contact_sheet.png`](./stone_construction_contact_sheet.png) (4 giai đoạn thi công).',
    '',
    '| `id` | Tên | Category | Footprint | Sprite (px) | Nguồn asset | Giai đoạn thi công | `maxLevel` (Catalog / Thực tế) | Giới hạn đặt | `baseCost` | `mult` | `placeJob` | Hiệu ứng | Trạng thái sprite/cấp |',
    '|---|---|---|---|---|---|---:|---:|---:|---:|---:|---|---|---|',
  ];

  for (const e of catalogEntries) {
    const effectDesc =
      e.effects.length === 0
        ? 'Không (Trang trí)'
        : e.effects
            .map((ef) =>
              ef.type === 'COIN_BONUS'
                ? `COIN_BONUS +${(ef.rate * 100).toFixed(1)}%/lv`
                : ef.type === 'FOCUS_FEATURE_UNLOCK'
                ? `FOCUS_FEATURE_UNLOCK: ${ef.featureId}`
                : `FOCUS_STAT_UNLOCK: ${ef.statId}`
            )
            .join('; ');
    const jobStr = e.placeJob ? `${e.placeJob.crew} crew · ${e.placeJob.durationSeconds}s` : '-';
    const maxLvStr =
      e.catalogMaxLevel === e.effectiveMaxLevel
        ? `${e.effectiveMaxLevel}`
        : `${e.catalogMaxLevel} *(thực tế: ${e.effectiveMaxLevel})*`;
    mdLines.push(
      `| \`${e.id}\` | ${e.name} | \`${e.category}\` | \`${e.footprint.width}×${e.footprint.height}\` (${e.cells} ô) | \`${e.spriteSizePx.width}×${e.spriteSizePx.height}\` | ${e.source} | ${e.constructionStagesCount} | ${maxLvStr} | ${e.buildLimit ?? '-'} | ${e.baseCost} | ${e.upgradeCostMultiplier} | ${jobStr} | ${effectDesc} | ${e.spritePerLevelStatus} |`
    );
  }
  mdLines.push('');

  fs.writeFileSync(path.join(OUTPUT_DIR, 'stone_buildings_catalog.md'), mdLines.join('\n'));
  console.log(`Exported ${catalogEntries.length} Stone Age building assets to ${OUTPUT_DIR}`);
}

main();
