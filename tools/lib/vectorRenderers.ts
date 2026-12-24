/**
 * Offline RGBA pixel rasterizers for code-drawn visual assets:
 * - PixelSpriteMatrix (buildings + 4-stage construction using TINY_TOWN_PALETTE)
 * - ConstructionFence perimeter wooden stakes & ribbons
 * - Extension SVG logo (public/icons/icon.svg)
 * - P8.1 night lighting cutout/warm halo preview & FocusSceneArea campfire sparks/glow preview
 */

import {
  getIndexedV3Palette,
  type IndexedV3PaletteRegistry,
  type PixelSpriteMatrix,
  V2_SHADOW_RGBA,
  V3_SHADOW_TOKEN,
  V3_TRANSPARENT_TOKEN,
} from '../../src/ui/components/civilization/spriteData.ts';
import { STONE_AGE_SPARK_OFFSETS } from '../../src/ui/components/FocusSceneArea.tsx';
import { createImage, fillRect, parseHexRgba, parsePaletteColorRgba, RgbaImage, setPixel, setPixelRaw } from './pngCodec.ts';

export function rasterizePixelMatrix(
  matrix: PixelSpriteMatrix,
  palette: Readonly<Record<string, string>>,
  paletteRegistry?: IndexedV3PaletteRegistry
): RgbaImage {
  const img = createImage(matrix.width, matrix.height);
  if (matrix.palette === 'indexed-v3') {
    const v3Palette = getIndexedV3Palette(matrix.paletteId, paletteRegistry);
    if (!v3Palette) return img;
    for (let y = 0; y < matrix.rows.length; y++) {
      const row = matrix.rows[y];
      const pixelCount = Math.floor(row.length / 2);
      for (let x = 0; x < pixelCount; x++) {
        const token = row.slice(x * 2, x * 2 + 2);
        if (token === V3_TRANSPARENT_TOKEN) continue;
        if (token === V3_SHADOW_TOKEN) {
          const [r, g, b, a] = parsePaletteColorRgba(V2_SHADOW_RGBA, 255);
          setPixelRaw(img, x, y, r, g, b, a);
          continue;
        }
        if (!/^[0-9a-f]{2}$/.test(token)) continue;
        const idx = parseInt(token, 16) - 2;
        const color = idx >= 0 && idx < v3Palette.length ? v3Palette[idx] : undefined;
        if (!color) continue;
        const [r, g, b, a] = parsePaletteColorRgba(color, 255);
        setPixelRaw(img, x, y, r, g, b, a);
      }
    }
    return img;
  }

  for (let y = 0; y < matrix.rows.length; y++) {
    const row = matrix.rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const color = palette[ch];
      if (!color) continue;
      const [r, g, b, a] = parsePaletteColorRgba(color, 255);
      setPixelRaw(img, x, y, r, g, b, a);
    }
  }
  return img;
}

/**
 * Applies uniform darkening tint overlay onto an image (matching TerrainCellLayers locked forest).
 */
export function applyDarkenOverlay(src: RgbaImage, opacity: number): RgbaImage {
  const out = createImage(src.width, src.height);
  const k = Math.max(0, Math.min(1, opacity));
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const idx = (y * src.width + x) * 4;
      const a = src.data[idx + 3];
      if (a === 0) continue;
      // Blend toward dark forest slate #090e1a at `opacity`
      const r = Math.round(src.data[idx] * (1 - k) + 9 * k);
      const g = Math.round(src.data[idx + 1] * (1 - k) + 14 * k);
      const b = Math.round(src.data[idx + 2] * (1 - k) + 26 * k);
      setPixelRaw(out, x, y, r, g, b, a);
    }
  }
  return out;
}

function drawQuadRibbonH(
  img: RgbaImage,
  x0: number,
  x1: number,
  yTop: number,
  thickness: number,
  sag: number,
  baseRgba: [number, number, number, number],
  stripeRgba: [number, number, number, number],
  borderRgba: [number, number, number, number]
): void {
  const span = Math.max(1, x1 - x0);
  for (let x = Math.round(x0); x <= Math.round(x1); x++) {
    const t = (x - x0) / span;
    const curve = 2 * (1 - t) * t * sag;
    const yt = Math.round(yTop + curve);
    const yb = Math.round(yTop + thickness + curve);
    for (let y = yt; y <= yb; y++) {
      if (y === yt || y === yb) {
        setPixel(img, x, y, borderRgba[0], borderRgba[1], borderRgba[2], borderRgba[3]);
      } else if (y === Math.round((yt + yb) / 2)) {
        setPixel(img, x, y, stripeRgba[0], stripeRgba[1], stripeRgba[2], stripeRgba[3]);
      } else {
        setPixel(img, x, y, baseRgba[0], baseRgba[1], baseRgba[2], baseRgba[3]);
      }
    }
  }
}

function drawQuadRibbonV(
  img: RgbaImage,
  xLeft: number,
  y0: number,
  y1: number,
  thickness: number,
  sagDx: number,
  shadeRgba: [number, number, number, number],
  stripeRgba: [number, number, number, number],
  borderRgba: [number, number, number, number]
): void {
  const span = Math.max(1, y1 - y0);
  for (let y = Math.round(y0); y <= Math.round(y1); y++) {
    const t = (y - y0) / span;
    const curve = 2 * (1 - t) * t * sagDx;
    const xl = Math.round(xLeft + curve);
    const xr = Math.round(xLeft + thickness + curve);
    for (let x = xl; x <= xr; x++) {
      if (x === xl || x === xr) {
        setPixel(img, x, y, borderRgba[0], borderRgba[1], borderRgba[2], borderRgba[3]);
      } else if (x === Math.round((xl + xr) / 2)) {
        setPixel(img, x, y, stripeRgba[0], stripeRgba[1], stripeRgba[2], stripeRgba[3]);
      } else {
        setPixel(img, x, y, shadeRgba[0], shadeRgba[1], shadeRgba[2], shadeRgba[3]);
      }
    }
  }
}

/**
 * Exact offline rasterization of ConstructionFence.tsx corner stakes + perimeter ribbons.
 */
export function rasterizeConstructionFence(width: number, height: number): RgbaImage {
  const safeW = Math.max(24, Math.round(width));
  const safeH = Math.max(24, Math.round(height));
  const minDim = Math.min(safeW, safeH);
  const img = createImage(safeW, safeH);

  const outline = parseHexRgba('#3f2631');
  const shadow = parseHexRgba('#262b44', Math.round(255 * 0.45));
  const woodDark = parseHexRgba('#763b36');
  const woodMid = parseHexRgba('#bd6c4a');
  const woodLight = parseHexRgba('#eaa56c');
  const tie = parseHexRgba('#cf8254');
  const fabricBase = parseHexRgba('#fef3c7');
  const fabricShade = parseHexRgba('#f5deb3');
  const stripe = parseHexRgba('#e38628');

  const stakeW = minDim >= 64 ? 4 : 3;
  const stakeH = Math.round(Math.min(18, Math.max(11, minDim * 0.24)));
  const headProtrude = minDim >= 64 ? 3 : 2;
  const backThickness = Math.max(3, Math.min(5, Math.round(stakeH * 0.3)));
  const sideThickness = Math.max(2, Math.min(4, Math.round(stakeH * 0.24)));
  const frontThickness = Math.max(2, Math.min(3, Math.round(stakeH * 0.18)));

  const padX = 1;
  const topY = 0;
  const bottomY = Math.max(0, safeH - stakeH - 1);
  const leftX = padX;
  const rightX = Math.max(padX, safeW - padX - stakeW);

  const backAttachY = topY + headProtrude;
  const backSag = minDim >= 96 ? 2.5 : 1.5;
  const backSpanStartX = leftX + stakeW - 1;
  const backSpanEndX = rightX + 1;
  const frontAttachY = bottomY + stakeH - frontThickness - 1;
  const frontSag = minDim >= 96 ? 1.5 : 1;

  const leftRibbonX = leftX + 0.5;
  const rightRibbonX = rightX + stakeW - sideThickness - 0.5;
  const sideStartY = topY + headProtrude + Math.max(1, backThickness - 1);
  const sideEndY = bottomY + Math.max(2, stakeH - frontThickness - 1);
  const sideSag = minDim >= 96 ? 2 : 1;

  // Back, Left, Right, Front ribbons
  drawQuadRibbonH(img, backSpanStartX, backSpanEndX, backAttachY, backThickness, backSag, fabricBase, stripe, woodDark);
  drawQuadRibbonV(img, leftRibbonX, sideStartY, sideEndY, sideThickness, sideSag, fabricShade, stripe, woodDark);
  drawQuadRibbonV(img, rightRibbonX, sideStartY, sideEndY, sideThickness, -sideSag, fabricShade, stripe, woodDark);
  drawQuadRibbonH(img, backSpanStartX, backSpanEndX, frontAttachY, frontThickness, frontSag, fabricBase, stripe, woodDark);

  // Knot ties
  fillRect(img, leftX, backAttachY, stakeW, 2, tie);
  fillRect(img, rightX, backAttachY, stakeW, 2, tie);
  fillRect(img, leftX, frontAttachY, stakeW, 2, tie);
  fillRect(img, rightX, frontAttachY, stakeW, 2, tie);

  // 4 corner stakes
  const stakes = [
    { x: leftX, y: topY },
    { x: rightX, y: topY },
    { x: leftX, y: bottomY },
    { x: rightX, y: bottomY },
  ];
  for (const s of stakes) {
    fillRect(img, Math.max(0, s.x - 1), Math.min(safeH - 2, s.y + stakeH - 1), stakeW + 2, 2, shadow);
    fillRect(img, s.x, s.y, stakeW, stakeH, outline);
    fillRect(img, s.x + 1, s.y + 1, Math.max(1, stakeW - 2), Math.max(1, stakeH - 2), woodMid);
    if (stakeW >= 4) {
      fillRect(img, s.x + stakeW - 2, s.y + 2, 1, Math.max(1, stakeH - 3), woodDark);
    }
    fillRect(img, s.x + 1, s.y + 1, Math.max(1, stakeW - 2), 1, woodLight);
  }

  return img;
}

/**
 * Exact offline rasterization of public/icons/icon.svg (128x128 gradient rounded square + 10:10 clock).
 */
export function rasterizeExtensionIconSvg(size = 128): RgbaImage {
  const img = createImage(size, size);
  const scale = size / 128;

  const distToSegment = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const wx = px - x1;
    const wy = py - y1;
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return Math.hypot(px - x1, py - y1);
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) return Math.hypot(px - x2, py - y2);
    const b = c1 / c2;
    return Math.hypot(px - (x1 + b * vx), py - (y1 + b * vy));
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sx = (px + 0.5) / scale;
      const sy = (py + 0.5) / scale;

      // Rounded rect x=[2.56, 125.44], y=[2.56, 125.44], rx=30.72
      const rx = 30.72;
      const left = 2.56;
      const right = 125.44;
      const top = 2.56;
      const bottom = 125.44;
      const dx = Math.max(left + rx - sx, 0, sx - (right - rx));
      const dy = Math.max(top + rx - sy, 0, sy - (bottom - rx));
      const inRect = sx >= left && sx <= right && sy >= top && sy <= bottom && Math.hypot(dx, dy) <= rx;
      if (!inRect) continue;

      const t = Math.max(0, Math.min(1, ((sx - left) + (sy - top)) / (2 * 122.88)));
      let r = Math.round(0x4f * (1 - t) + 0x7c * t);
      let g = Math.round(0x46 * (1 - t) + 0x3a * t);
      let b = Math.round(0xe5 * (1 - t) + 0xed * t);

      const dCenter = Math.hypot(sx - 64, sy - 64);
      // Inner translucent clock face fill r=38.4
      if (dCenter <= 38.4) {
        r = Math.round(r * 0.87 + 255 * 0.13);
        g = Math.round(g * 0.87 + 255 * 0.13);
        b = Math.round(b * 0.87 + 255 * 0.13);
      }
      // Clock ring r=34.82, strokeWidth=7.17
      const inRing = Math.abs(dCenter - 34.82) <= 7.17 / 2;
      const dHand1 = distToSegment(sx, sy, 64, 64, 47.93, 54.72);
      const dHand2 = distToSegment(sx, sy, 64, 64, 87.83, 50.24);
      const inHands = dHand1 <= 8.19 / 2 || dHand2 <= 8.19 / 2;
      const inPin = dCenter <= 5.89;

      if (inRing || inHands || inPin) {
        r = 255;
        g = 255;
        b = 255;
      }

      setPixelRaw(img, px, py, r, g, b, 255);
    }
  }
  return img;
}

/**
 * Generates a 64x64 preview of the P8.1 night sky darkness cap (0.60) + radial destination-out warm light cone.
 */
export function rasterizeNightLightingPreview(size = 64): RgbaImage {
  const img = createImage(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.45;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const norm = Math.min(1, dist / maxR);
      // Dark blue night base alpha 0.60 carved out radially in center
      const cutout = norm < 0.12 ? 0.92 : norm < 0.55 ? 0.92 - ((norm - 0.12) / 0.43) * 0.44 : 0.48 * (1 - (norm - 0.55) / 0.45);
      const darkAlpha = Math.max(0, 0.58 * (1 - cutout));

      // Blend warm torch halo (#ffa84c) over dark tint
      const warmAlpha = norm < 0.85 ? 0.36 * Math.pow(1 - norm / 0.85, 1.5) : 0;
      const r = Math.round(9 * darkAlpha + 255 * warmAlpha);
      const g = Math.round(14 * darkAlpha + 168 * warmAlpha);
      const b = Math.round(34 * darkAlpha + 76 * warmAlpha);
      const a = Math.min(255, Math.round((darkAlpha + warmAlpha * (1 - darkAlpha)) * 255));
      setPixelRaw(img, x, y, r, g, b, a);
    }
  }
  return img;
}

/**
 * Generates a 32x32 preview of FocusSceneArea campfire ember glow, animated flame & rising sparks.
 */
export function rasterizeCampfireEmberPreview(size = 32): RgbaImage {
  const img = createImage(size, size);
  const cx = size / 2;
  const cy = size * 0.65;
  const maxR = size * 0.45;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (dist <= maxR) {
        const alpha = Math.round(Math.pow(1 - dist / maxR, 1.6) * 145);
        setPixelRaw(img, x, y, 255, 168, 56, alpha);
      }
    }
  }

  // Flame overlay (matching scene-campfire-flame amber glow)
  fillRect(img, Math.round(cx - 2), Math.round(cy - 6), 5, 6, [252, 211, 77, 210]);
  fillRect(img, Math.round(cx - 1), Math.round(cy - 4), 3, 4, [255, 255, 255, 230]);

  // Rising spark offsets
  for (let i = 0; i < STONE_AGE_SPARK_OFFSETS.length; i++) {
    const sp = STONE_AGE_SPARK_OFFSETS[i];
    const [r, g, b, a] = parseHexRgba(sp.color, 255);
    const sx = Math.round(cx + (i - 1) * 4 + sp.dxPx * 0.4);
    const sy = Math.round(cy - 10 - i * 3);
    fillRect(img, sx, sy, 2, 2, [r, g, b, a]);
  }
  return img;
}
