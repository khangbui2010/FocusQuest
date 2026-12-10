/**
 * Pure TypeScript PNG codec, nearest-neighbor scaler, W3C CSS color filter processor,
 * 5x7 crisp bitmap font renderer, and compositing utilities (zero native/external dependencies).
 */

import zlib from 'node:zlib';

export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  /** Tightly packed RGBA bytes (width * height * 4) */
  readonly data: Uint8Array;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Precompute IEEE 802.3 CRC32 table for PNG chunks
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function createImage(width: number, height: number, fillRgba?: [number, number, number, number]): RgbaImage {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const data = new Uint8Array(w * h * 4);
  if (fillRgba) {
    const [r, g, b, a] = fillRgba;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { width: w, height: h, data };
}

export function parseHexRgba(hex: string, alpha = 255): [number, number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    return [r, g, b, alpha];
  }
  if (clean.length === 8) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    const a = Number.parseInt(clean.slice(6, 8), 16);
    return [r, g, b, a];
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [r, g, b, alpha];
}

export function parsePaletteColorRgba(color: string, defaultAlpha = 255): [number, number, number, number] {
  const trimmed = color.trim();
  const rgbaMatch = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/i.exec(trimmed);
  if (rgbaMatch) {
    const r = Math.max(0, Math.min(255, Math.round(Number.parseFloat(rgbaMatch[1]))));
    const g = Math.max(0, Math.min(255, Math.round(Number.parseFloat(rgbaMatch[2]))));
    const b = Math.max(0, Math.min(255, Math.round(Number.parseFloat(rgbaMatch[3]))));
    const aRaw = rgbaMatch[4] !== undefined ? Number.parseFloat(rgbaMatch[4]) : 1;
    const a = aRaw <= 1 ? Math.max(0, Math.min(255, Math.round(aRaw * 255))) : Math.max(0, Math.min(255, Math.round(aRaw)));
    return [r, g, b, a];
  }
  return parseHexRgba(trimmed, defaultAlpha);
}

export function setPixel(img: RgbaImage, x: number, y: number, r: number, g: number, b: number, a: number): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= img.width || iy >= img.height) return;
  const idx = (iy * img.width + ix) * 4;
  if (a >= 255) {
    img.data[idx] = r;
    img.data[idx + 1] = g;
    img.data[idx + 2] = b;
    img.data[idx + 3] = 255;
    return;
  }
  if (a <= 0) return;

  // Standard Porter-Duff source-over alpha blending
  const sa = a / 255;
  const da = img.data[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  img.data[idx] = Math.round((r * sa + img.data[idx] * da * (1 - sa)) / outA);
  img.data[idx + 1] = Math.round((g * sa + img.data[idx + 1] * da * (1 - sa)) / outA);
  img.data[idx + 2] = Math.round((b * sa + img.data[idx + 2] * da * (1 - sa)) / outA);
  img.data[idx + 3] = Math.round(outA * 255);
}

export function setPixelRaw(img: RgbaImage, x: number, y: number, r: number, g: number, b: number, a: number): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= img.width || iy >= img.height) return;
  const idx = (iy * img.width + ix) * 4;
  img.data[idx] = r;
  img.data[idx + 1] = g;
  img.data[idx + 2] = b;
  img.data[idx + 3] = a;
}

/**
 * Decodes 8-bit PNG (colorType 0 Grayscale, 2 RGB, 3 Indexed Palette + tRNS, 4 Gray+Alpha, 6 RGBA).
 */
export function decodePng(buffer: Uint8Array): RgbaImage {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let plte: Buffer | null = null;
  let trns: Buffer | null = null;
  const idatChunks: Buffer[] = [];

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const chunkData = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      interlace = chunkData[12];
    } else if (type === 'PLTE') {
      plte = chunkData;
    } else if (type === 'tRNS') {
      trns = chunkData;
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (width <= 0 || height <= 0) {
    throw new Error(`Invalid PNG dimensions ${width}x${height}`);
  }
  if (interlace !== 0) {
    throw new Error(`Adam7 interlaced PNGs are not supported (got interlace=${interlace})`);
  }
  if (bitDepth !== 8 && !(colorType === 3 && (bitDepth === 1 || bitDepth === 2 || bitDepth === 4))) {
    throw new Error(`Unsupported PNG bitDepth=${bitDepth} colorType=${colorType}`);
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));

  const channelsMap: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) {
    throw new Error(`Unsupported PNG colorType=${colorType}`);
  }

  const bitsPerPixel = channels * bitDepth;
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const bpp = Math.max(1, Math.ceil(bitsPerPixel / 8));
  const recon = new Uint8Array(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filterType = raw[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[inPos++];
      const a = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const b = y > 0 ? recon[rowStart - stride + x] : 0;
      const c = y > 0 && x >= bpp ? recon[rowStart - stride + x - bpp] : 0;

      let decoded = val;
      if (filterType === 1) decoded = (val + a) & 0xff;
      else if (filterType === 2) decoded = (val + b) & 0xff;
      else if (filterType === 3) decoded = (val + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) decoded = (val + paethPredictor(a, b, c)) & 0xff;
      recon[rowStart + x] = decoded;
    }
  }

  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    for (let x = 0; x < width; x++) {
      const outIdx = (y * width + x) * 4;
      if (colorType === 6) {
        const src = rowStart + x * 4;
        out[outIdx] = recon[src];
        out[outIdx + 1] = recon[src + 1];
        out[outIdx + 2] = recon[src + 2];
        out[outIdx + 3] = recon[src + 3];
      } else if (colorType === 2) {
        const src = rowStart + x * 3;
        out[outIdx] = recon[src];
        out[outIdx + 1] = recon[src + 1];
        out[outIdx + 2] = recon[src + 2];
        out[outIdx + 3] = trns && trns.length >= 6 &&
          recon[src] === trns.readUInt16BE(0) &&
          recon[src + 1] === trns.readUInt16BE(2) &&
          recon[src + 2] === trns.readUInt16BE(4) ? 0 : 255;
      } else if (colorType === 3) {
        if (!plte) throw new Error('Indexed PNG missing PLTE chunk');
        let idxVal: number;
        if (bitDepth === 8) {
          idxVal = recon[rowStart + x];
        } else {
          const pixelsPerByte = 8 / bitDepth;
          const byteVal = recon[rowStart + Math.floor(x / pixelsPerByte)];
          const shift = 8 - bitDepth * ((x % pixelsPerByte) + 1);
          idxVal = (byteVal >> shift) & ((1 << bitDepth) - 1);
        }
        const pIdx = idxVal * 3;
        out[outIdx] = plte[pIdx] ?? 0;
        out[outIdx + 1] = plte[pIdx + 1] ?? 0;
        out[outIdx + 2] = plte[pIdx + 2] ?? 0;
        out[outIdx + 3] = trns && idxVal < trns.length ? trns[idxVal] : 255;
      } else if (colorType === 0) {
        const v = recon[rowStart + x];
        out[outIdx] = v;
        out[outIdx + 1] = v;
        out[outIdx + 2] = v;
        out[outIdx + 3] = 255;
      } else if (colorType === 4) {
        const src = rowStart + x * 2;
        const v = recon[src];
        out[outIdx] = v;
        out[outIdx + 1] = v;
        out[outIdx + 2] = v;
        out[outIdx + 3] = recon[src + 1];
      }
    }
  }

  return { width, height, data: out };
}

function makeChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  chunk.writeUInt32BE(crc, 8 + data.length);
  return chunk;
}

/**
 * Encodes an RGBA image cleanly into a standard non-interlaced 8-bit RGBA PNG buffer.
 */
export function encodePng(img: RgbaImage): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0);
  ihdr.writeUInt32BE(img.height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = img.width * 4;
  const raw = Buffer.alloc(img.height * (1 + stride));
  for (let y = 0; y < img.height; y++) {
    const outRow = y * (1 + stride);
    raw[outRow] = 0; // Filter None keeps compression fast & lossless
    const srcStart = y * stride;
    Buffer.from(img.data.buffer, img.data.byteOffset + srcStart, stride).copy(raw, outRow + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Slices a rectangular region from a sprite sheet cleanly (out-of-bounds pixels stay transparent).
 */
export function cropImage(src: RgbaImage, sx: number, sy: number, sw: number, sh: number): RgbaImage {
  const out = createImage(sw, sh);
  for (let y = 0; y < sh; y++) {
    const srcY = sy + y;
    if (srcY < 0 || srcY >= src.height) continue;
    for (let x = 0; x < sw; x++) {
      const srcX = sx + x;
      if (srcX < 0 || srcX >= src.width) continue;
      const sIdx = (srcY * src.width + srcX) * 4;
      const dIdx = (y * sw + x) * 4;
      out.data[dIdx] = src.data[sIdx];
      out.data[dIdx + 1] = src.data[sIdx + 1];
      out.data[dIdx + 2] = src.data[sIdx + 2];
      out.data[dIdx + 3] = src.data[sIdx + 3];
    }
  }
  return out;
}

/**
 * Nearest-neighbor integer upscaling keeping crisp pixel art edges and alpha preserved.
 */
export function scaleNearest(src: RgbaImage, factor: number): RgbaImage {
  const f = Math.max(1, Math.floor(factor));
  if (f === 1) {
    return { width: src.width, height: src.height, data: new Uint8Array(src.data) };
  }
  const dw = src.width * f;
  const dh = src.height * f;
  const out = new Uint8Array(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy = Math.floor(y / f);
    for (let x = 0; x < dw; x++) {
      const sx = Math.floor(x / f);
      const sIdx = (sy * src.width + sx) * 4;
      const dIdx = (y * dw + x) * 4;
      out[dIdx] = src.data[sIdx];
      out[dIdx + 1] = src.data[sIdx + 1];
      out[dIdx + 2] = src.data[sIdx + 2];
      out[dIdx + 3] = src.data[sIdx + 3];
    }
  }
  return { width: dw, height: dh, data: out };
}

/**
 * Nearest-neighbor fit resize into target box (preserving aspect ratio centered inside box).
 */
export function fitNearest(src: RgbaImage, maxW: number, maxH: number): RgbaImage {
  const scale = Math.min(maxW / src.width, maxH / src.height);
  if (scale >= 1) {
    return scaleNearest(src, Math.max(1, Math.floor(scale)));
  }
  const tw = Math.max(1, Math.round(src.width * scale));
  const th = Math.max(1, Math.round(src.height * scale));
  const out = createImage(tw, th);
  for (let y = 0; y < th; y++) {
    const sy = Math.min(src.height - 1, Math.floor((y * src.height) / th));
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x * src.width) / tw));
      const sIdx = (sy * src.width + sx) * 4;
      const dIdx = (y * tw + x) * 4;
      out.data[dIdx] = src.data[sIdx];
      out.data[dIdx + 1] = src.data[sIdx + 1];
      out.data[dIdx + 2] = src.data[sIdx + 2];
      out.data[dIdx + 3] = src.data[sIdx + 3];
    }
  }
  return out;
}

/**
 * Composites src onto dst at (dx, dy) using standard source-over alpha blending.
 */
export function blitImage(dst: RgbaImage, src: RgbaImage, dx: number, dy: number): void {
  for (let y = 0; y < src.height; y++) {
    const ty = Math.floor(dy + y);
    if (ty < 0 || ty >= dst.height) continue;
    for (let x = 0; x < src.width; x++) {
      const tx = Math.floor(dx + x);
      if (tx < 0 || tx >= dst.width) continue;
      const sIdx = (y * src.width + x) * 4;
      const a = src.data[sIdx + 3];
      if (a === 0) continue;
      setPixel(dst, tx, ty, src.data[sIdx], src.data[sIdx + 1], src.data[sIdx + 2], a);
    }
  }
}

export function fillRect(
  dst: RgbaImage,
  x: number,
  y: number,
  w: number,
  h: number,
  rgba: [number, number, number, number]
): void {
  const [r, g, b, a] = rgba;
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(dst.width, Math.floor(x + w));
  const y1 = Math.min(dst.height, Math.floor(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      setPixel(dst, px, py, r, g, b, a);
    }
  }
}

export function drawBorder(
  dst: RgbaImage,
  x: number,
  y: number,
  w: number,
  h: number,
  thickness: number,
  rgba: [number, number, number, number]
): void {
  fillRect(dst, x, y, w, thickness, rgba);
  fillRect(dst, x, y + h - thickness, w, thickness, rgba);
  fillRect(dst, x, y, thickness, h, rgba);
  fillRect(dst, x + w - thickness, y, thickness, h, rgba);
}

export function drawCheckerboard(
  dst: RgbaImage,
  x = 0,
  y = 0,
  w = dst.width,
  h = dst.height,
  cellSize = 8,
  light: [number, number, number, number] = [241, 245, 249, 255],
  dark: [number, number, number, number] = [226, 232, 240, 255]
): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(dst.width, Math.floor(x + w));
  const y1 = Math.min(dst.height, Math.floor(y + h));
  for (let py = y0; py < y1; py++) {
    const cy = Math.floor((py - y0) / cellSize);
    for (let px = x0; px < x1; px++) {
      const cx = Math.floor((px - x0) / cellSize);
      const col = (cx + cy) % 2 === 0 ? light : dark;
      setPixelRaw(dst, px, py, col[0], col[1], col[2], col[3]);
    }
  }
}

/**
 * Applies W3C CSS Filter Effects color operations (sepia, hue-rotate, saturate, contrast)
 * sequentially to produce exact offline villager Era variants matching browser rendering.
 */
export function applyCssFilter(src: RgbaImage, filterStr?: string): RgbaImage {
  if (!filterStr || filterStr.trim().length === 0) {
    return { width: src.width, height: src.height, data: new Uint8Array(src.data) };
  }

  const ops: Array<{ fn: string; val: number }> = [];
  const regex = /(sepia|hue-rotate|saturate|contrast|brightness)\(([^)]+)\)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(filterStr)) !== null) {
    const fn = m[1].toLowerCase();
    const raw = m[2].trim();
    const num = Number.parseFloat(raw);
    if (!Number.isFinite(num)) continue;
    ops.push({ fn, val: raw.endsWith('%') ? num / 100 : num });
  }

  const out = new Uint8Array(src.data);
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    let r = out[i] / 255;
    let g = out[i + 1] / 255;
    let b = out[i + 2] / 255;

    for (const op of ops) {
      if (op.fn === 'sepia') {
        const t = Math.max(0, Math.min(1, op.val));
        const nr = r * (0.393 + 0.607 * (1 - t)) + g * (0.769 - 0.769 * (1 - t)) + b * (0.189 - 0.189 * (1 - t));
        const ng = r * (0.349 - 0.349 * (1 - t)) + g * (0.686 + 0.314 * (1 - t)) + b * (0.168 - 0.168 * (1 - t));
        const nb = r * (0.272 - 0.272 * (1 - t)) + g * (0.534 - 0.534 * (1 - t)) + b * (0.131 + 0.869 * (1 - t));
        r = nr;
        g = ng;
        b = nb;
      } else if (op.fn === 'hue-rotate') {
        const rad = (op.val * Math.PI) / 180;
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        // W3C Filter Effects feColorMatrix type="hueRotate"
        const m00 = 0.213 + c * 0.787 - s * 0.213;
        const m01 = 0.715 - c * 0.715 - s * 0.715;
        const m02 = 0.072 - c * 0.072 + s * 0.928;
        const m10 = 0.213 - c * 0.213 + s * 0.143;
        const m11 = 0.715 + c * 0.285 + s * 0.14;
        const m12 = 0.072 - c * 0.072 - s * 0.283;
        const m20 = 0.213 - c * 0.213 - s * 0.787;
        const m21 = 0.715 - c * 0.715 + s * 0.715;
        const m22 = 0.072 + c * 0.928 + s * 0.072;
        const nr = r * m00 + g * m01 + b * m02;
        const ng = r * m10 + g * m11 + b * m12;
        const nb = r * m20 + g * m21 + b * m22;
        r = nr;
        g = ng;
        b = nb;
      } else if (op.fn === 'saturate') {
        const s = Math.max(0, op.val);
        const nr = (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b;
        const ng = (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b;
        const nb = (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b;
        r = nr;
        g = ng;
        b = nb;
      } else if (op.fn === 'contrast') {
        const c = Math.max(0, op.val);
        r = (r - 0.5) * c + 0.5;
        g = (g - 0.5) * c + 0.5;
        b = (b - 0.5) * c + 0.5;
      } else if (op.fn === 'brightness') {
        const br = Math.max(0, op.val);
        r *= br;
        g *= br;
        b *= br;
      }
      r = Math.max(0, Math.min(1, r));
      g = Math.max(0, Math.min(1, g));
      b = Math.max(0, Math.min(1, b));
    }

    out[i] = clamp(r * 255);
    out[i + 1] = clamp(g * 255);
    out[i + 2] = clamp(b * 255);
  }

  return { width: src.width, height: src.height, data: out };
}

/**
 * Checks whether an image has at least one pixel with alpha > 0.
 */
export function countNonTransparentPixels(img: RgbaImage): number {
  let count = 0;
  for (let i = 3; i < img.data.length; i += 4) {
    if (img.data[i] > 0) count++;
  }
  return count;
}

// Compact 5x7 crisp bitmap font for contact sheets (ASCII printable)
const FONT_5X7: Record<string, readonly string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '[': ['01110', '01000', '01000', '01000', '01000', '01000', '01110'],
  ']': ['01110', '00010', '00010', '00010', '00010', '00010', '01110'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '|': ['00100', '00100', '00100', '00100', '00100', '00100', '00100'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00100', '01000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '?': ['01110', '10001', '00010', '00100', '00100', '00000', '00100'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '~': ['00000', '01101', '10010', '00000', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  x: ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
  a: ['00000', '00000', '01110', '00001', '01111', '10001', '01111'],
  b: ['10000', '10000', '11110', '10001', '10001', '10001', '11110'],
  c: ['00000', '00000', '01111', '10000', '10000', '10000', '01111'],
  d: ['00001', '00001', '01111', '10001', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  f: ['00110', '01001', '01000', '11100', '01000', '01000', '01000'],
  g: ['00000', '00000', '01111', '10001', '01111', '00001', '01110'],
  h: ['10000', '10000', '11110', '10001', '10001', '10001', '10001'],
  i: ['00100', '00000', '01100', '00100', '00100', '00100', '01110'],
  j: ['00010', '00000', '00110', '00010', '00010', '10010', '01100'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  m: ['00000', '00000', '11010', '10101', '10101', '10001', '10001'],
  n: ['00000', '00000', '11110', '10001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  p: ['00000', '00000', '11110', '10001', '11110', '10000', '10000'],
  q: ['00000', '00000', '01111', '10001', '01111', '00001', '00001'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  s: ['00000', '00000', '01111', '10000', '01110', '00001', '11110'],
  t: ['01000', '01000', '11110', '01000', '01000', '01001', '00110'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  w: ['00000', '00000', '10001', '10001', '10101', '10101', '01010'],
  y: ['00000', '00000', '10001', '10001', '01111', '00001', '01110'],
  z: ['00000', '00000', '11111', '00010', '00100', '01000', '11111'],
};

export function measureTextWidth(text: string, scale = 1): number {
  if (!text) return 0;
  return (text.length * 6 - 1) * Math.max(1, Math.floor(scale));
}

export function drawText(
  dst: RgbaImage,
  text: string,
  x: number,
  y: number,
  rgba: [number, number, number, number] = [15, 23, 42, 255],
  scale = 1
): void {
  const s = Math.max(1, Math.floor(scale));
  let cursorX = Math.floor(x);
  const startY = Math.floor(y);
  for (const ch of text) {
    const glyph = FONT_5X7[ch] ?? FONT_5X7[ch.toUpperCase()] ?? FONT_5X7[' '];
    for (let gy = 0; gy < 7; gy++) {
      const row = glyph[gy];
      for (let gx = 0; gx < 5; gx++) {
        if (row[gx] === '1') {
          fillRect(dst, cursorX + gx * s, startY + gy * s, s, s, rgba);
        }
      }
    }
    cursorX += 6 * s;
  }
}
