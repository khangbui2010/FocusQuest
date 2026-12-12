/**
 * Focus Quest — Deterministic Iron Age Stardew V2 Pixel-Art Sprite Generator (P8.7 / ART-6)
 *
 * Generates all 10 Band 3 (IRON_AGE) building sprites in oblique Stardew style using strictly
 * BUILDING_PALETTE_V2 colors + 'S' shadow RGBA(34, 60, 26, 90) + '.' transparent.
 * Historical Iron Age aesthetic: dressed warm-grey stone masonry, dark oak half-timber framing,
 * pitched slate shingle roofs, riveted wrought-iron bands, glowing bloomery/forge embers,
 * masonry aqueduct arches, and carved Celtic/Iron-Age runic stele (zero Classical white marble).
 *
 * Outputs 1x PNGs to `art_src/iron_stardew/sprites/*.png`, 4x previews to `x4/`,
 * and `art_src/iron_stardew/comparison.png`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUILDING_PALETTE_V2,
} from '../src/ui/components/civilization/spriteData.ts';
import {
  RgbaImage,
  blitImage,
  createImage,
  drawBorder,
  drawCheckerboard,
  drawText,
  encodePng,
  fillRect,
  parsePaletteColorRgba,
  scaleNearest,
  setPixelRaw,
} from './lib/pngCodec.ts';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IRON_ART_DIR = path.join(ROOT_DIR, 'art_src/iron_stardew');
const SPRITES_1X_DIR = path.join(IRON_ART_DIR, 'sprites');
const SPRITES_4X_DIR = path.join(IRON_ART_DIR, 'sprites/x4');

// Pre-resolve every BUILDING_PALETTE_V2 symbol -> exact RGBA tuple
const PALETTE_RGBA = new Map<string, [number, number, number, number]>();
for (const [sym, val] of Object.entries(BUILDING_PALETTE_V2)) {
  PALETTE_RGBA.set(sym, parsePaletteColorRgba(val));
}

// Deterministic PRNG (Mulberry32)
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class PixelCanvas {
  readonly w: number;
  readonly h: number;
  readonly chars: string[][];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.chars = Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
  }

  set(x: number, y: number, ch: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return;
    if (ch !== '.' && !PALETTE_RGBA.has(ch)) {
      throw new Error(`Invalid BUILDING_PALETTE_V2 symbol: '${ch}'`);
    }
    this.chars[iy][ix] = ch;
  }

  get(x: number, y: number): string {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return '.';
    return this.chars[iy][ix];
  }

  rect(x0: number, y0: number, x1: number, y1: number, ch: string): void {
    const xa = Math.min(Math.round(x0), Math.round(x1));
    const xb = Math.max(Math.round(x0), Math.round(x1));
    const ya = Math.min(Math.round(y0), Math.round(y1));
    const yb = Math.max(Math.round(y0), Math.round(y1));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        this.set(x, y, ch);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, ch: string): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      this.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), ch);
    }
  }

  ell(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    fn: (x: number, y: number) => string | null
  ): void {
    for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
      for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) {
          const ch = fn(x, y);
          if (ch) this.set(x, y, ch);
        }
      }
    }
  }

  /** Stone ashlar/dressed masonry wall with top-left light gradient + subtle course mortar */
  stoneWall(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    seed: number,
    options: { underEaveShadow?: boolean; coolTint?: boolean } = {}
  ): void {
    const rng = makeRng(seed);
    const stones = options.coolTint ? ['F', 'H', 'X', '8'] : ['A', 'F', 'H', 'X'];
    const spanW = Math.max(1, x1 - x0);
    for (let y = y0; y <= y1; y++) {
      const courseRow = (y - y0) % 4 === 0;
      const stagger = Math.floor((y - y0) / 4) % 2 === 0 ? 0 : 3;
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / spanW;
        let idx = t < 0.25 ? 0 : t < 0.68 ? 1 : 2;
        if (rng() < 0.14) idx = Math.min(3, idx + 1);
        else if (rng() < 0.08) idx = Math.max(0, idx - 1);
        const vertMortar = (x - x0 + stagger) % 6 === 0 && !courseRow;
        if (courseRow && rng() < 0.72) idx = Math.min(3, idx + 1);
        if (vertMortar && rng() < 0.6) idx = Math.min(3, idx + 1);
        this.set(x, y, stones[idx]);
      }
    }
    if (options.underEaveShadow !== false) {
      for (let x = x0; x <= x1; x++) {
        this.set(x, y0, 'X');
        if (y0 + 1 <= y1) this.set(x, y0 + 1, 'H');
      }
    }
  }

  /** Iron Age slate shingle pitched roof (hipped or gabled trapezoid) with sunlit left face */
  slateRoofTrapezoid(
    topY: number,
    botY: number,
    topHalfW: number,
    botHalfW: number,
    cx: number,
    seed: number,
    options: { ridgeChar?: string } = {}
  ): void {
    const rng = makeRng(seed);
    const height = Math.max(1, botY - topY);
    for (let y = topY; y <= botY; y++) {
      const k = (y - topY) / height;
      const hw = Math.round(topHalfW + (botHalfW - topHalfW) * k);
      const courseEdge = (y - topY) % 3 === 2;
      const shingleShift = Math.floor((y - topY) / 3) % 2 === 0 ? 0 : 2;
      for (let x = cx - hw; x <= cx + hw; x++) {
        const tx = hw > 0 ? (x - cx) / hw : 0; // -1 left .. +1 right
        let tile = tx < -0.35 ? 'u' : tx < 0.25 ? 'g' : tx < 0.72 ? 'Z' : 'T';
        if (courseEdge) {
          tile = tile === 'u' ? 'g' : tile === 'g' ? 'Z' : tile === 'Z' ? 'T' : 'N';
        } else if ((x + shingleShift) % 4 === 0 && rng() < 0.55) {
          tile = tile === 'u' ? 'g' : tile === 'g' ? 'Z' : 'T';
        } else if (rng() < 0.1) {
          tile = tile === 'g' ? 'u' : tile === 'Z' ? 'g' : tile;
        }
        if (y === topY) tile = options.ridgeChar ?? 'w';
        if (y === botY && (x - cx) % 2 === 0) tile = 'N';
        this.set(x, y, tile);
      }
    }
  }

  /** Half-timbered limewash wall panel with oak framing beams */
  halfTimberPanel(x0: number, y0: number, x1: number, y1: number, seed: number): void {
    const rng = makeRng(seed);
    const spanW = Math.max(1, x1 - x0);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / spanW;
        let ch = t < 0.3 ? 'f' : t < 0.72 ? 'n' : 'j';
        if (rng() < 0.08) ch = ch === 'f' ? 'n' : 'j';
        this.set(x, y, ch);
      }
    }
    // Outer beams + vertical studs
    this.rect(x0, y0, x1, y0, 'V');
    this.rect(x0, y1, x1, y1, '@');
    this.rect(x0, y0, x0, y1, 'U');
    this.rect(x1, y0, x1, y1, 'V');
    const midX = Math.floor((x0 + x1) / 2);
    if (x1 - x0 >= 8) {
      this.rect(midX, y0, midX, y1, 'U');
    }
    // Under-eave shadow
    this.rect(x0 + 1, y0 + 1, x1 - 1, y0 + 1, '!');
  }

  /** Oak door framed with dark iron hinges & threshold */
  ironOakDoor(x0: number, y0: number, x1: number, y1: number, arch = true): void {
    this.rect(x0 - 1, y0 - 1, x1 + 1, y1, 'X');
    if (arch) {
      this.set(x0 - 1, y0 - 1, '.');
      this.set(x1 + 1, y0 - 1, '.');
      this.set(x0, y0 - 1, 'F');
      this.set(x1, y0 - 1, 'H');
    }
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (arch && y === y0 && (x === x0 || x === x1)) {
          this.set(x, y, 'X');
        } else {
          const plank = (x - x0) % 2 === 0 ? 'V' : '@';
          this.set(x, y, x === x0 ? 'U' : plank);
        }
      }
    }
    // Iron hinge straps
    const hy1 = y0 + Math.max(1, Math.floor((y1 - y0) * 0.3));
    const hy2 = y0 + Math.max(2, Math.floor((y1 - y0) * 0.72));
    for (let x = x0; x <= Math.min(x1, x0 + 2); x++) {
      this.set(x, hy1, 'Z');
      this.set(x, hy2, 'Z');
    }
    this.set(x1 - 1, Math.floor((y0 + y1) / 2), 'w');
    // Stone doorstep
    this.rect(x0 - 1, y1 + 1, x1 + 1, y1 + 1, 'A');
  }

  /** Warm-dark Stardew outline pass ('E' #3a211f, zero #000000) */
  outline(col = 'E'): void {
    const opaque = this.chars.map((row) => row.map((ch) => ch !== '.' && ch !== 'S'));
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (opaque[y][x]) continue;
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < this.w && ny >= 0 && ny < this.h && opaque[ny][nx]) {
            this.chars[y][x] = col;
            break;
          }
        }
      }
    }
  }

  /** Semi-transparent ground shadow ('S' = RGBA(34,60,26,90)) strictly on empty bottom fringe */
  shadow(cx: number, cy: number, rx: number, ry: number): void {
    for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
      for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) {
          if (x >= 0 && x < this.w && y >= 0 && y < this.h && this.chars[y][x] === '.') {
            this.chars[y][x] = 'S';
          }
        }
      }
    }
  }

  toRgbaImage(): RgbaImage {
    const img = createImage(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const ch = this.chars[y][x];
        if (ch === '.') continue;
        const rgba = PALETTE_RGBA.get(ch);
        if (!rgba) throw new Error(`Missing palette rgba for '${ch}'`);
        setPixelRaw(img, x, y, rgba[0], rgba[1], rgba[2], rgba[3]);
      }
    }
    return img;
  }
}

// ===========================================================================
// 10 HISTORICALLY AUTHENTIC IRON AGE SPRITE BUILDERS (Band 3 / ERA 3)
// ===========================================================================

/** 1. line_provisions:IRON (2x2 -> 32x48, overflowTop=16) — Iron Supply Depot */
function drawIronProvisions(): PixelCanvas {
  const cv = new PixelCanvas(32, 48);
  // Rough stone ground-floor base (y=31..43) + timber upper loft (y=21..30)
  cv.stoneWall(4, 31, 27, 43, 101);
  cv.halfTimberPanel(5, 21, 26, 30, 102);

  // Steep pitched slate roof rising into overflowTop (y=6..21)
  cv.slateRoofTrapezoid(7, 21, 5, 13, 16, 103);
  cv.rect(11, 6, 21, 6, 'i'); // Oak ridge beam cap
  cv.rect(12, 5, 20, 5, 'w'); // Iron ridge crest

  // Hoist crane arm projecting forward from attic gable (y=12..19)
  cv.rect(14, 13, 18, 18, 'J'); // Loft shutter recess
  cv.rect(15, 14, 17, 17, '@');
  cv.rect(15, 10, 16, 14, 'U'); // Hoist beam
  cv.rect(14, 10, 18, 11, 'Z'); // Iron pulley wheel
  cv.line(16, 12, 16, 19, 'g'); // Iron chain
  cv.rect(14, 19, 18, 22, 'i'); // Hoisted crate
  cv.rect(14, 20, 18, 20, 'Z'); // Iron crate band

  // Ground-floor wide cargo doors (right-center)
  cv.ironOakDoor(13, 33, 19, 43, true);

  // Left: Iron-hooped oak barrels stacked against stone wall
  cv.rect(5, 36, 9, 43, 'U');
  cv.rect(5, 36, 6, 43, 'i');
  cv.rect(5, 38, 9, 38, 'Z');
  cv.rect(5, 41, 9, 41, 'Z');
  cv.rect(8, 39, 11, 43, 'V');
  cv.rect(8, 41, 11, 41, 'Z');

  // Right: Bundled grain sacks + iron-strapped chest
  cv.ell(24, 41, 2.5, 2.5, (x) => (x < 24 ? '1' : 'z'));
  cv.set(24, 38, 'U');
  cv.rect(21, 33, 25, 37, 'U'); // Window/vent shutter
  cv.rect(22, 34, 24, 36, 'N');
  cv.rect(23, 34, 23, 36, 'Z');

  cv.outline();
  cv.shadow(16, 44, 14, 3.0);
  return cv;
}

/** 2. line_dwelling:IRON (3x3 -> 48x64, overflowTop=16) — Iron Great Hall */
function drawIronDwelling(): PixelCanvas {
  const cv = new PixelCanvas(48, 64);

  // Stone plinth & lower masonry hall (y=36..58)
  cv.stoneWall(4, 38, 43, 58, 201);
  // Dark oak timber posts & cornice beam separating upper half-timbered gable
  cv.halfTimberPanel(6, 31, 41, 37, 202);
  cv.rect(3, 37, 44, 38, '@');
  cv.rect(3, 37, 44, 37, 'U');

  // Main pitched dark slate roof (y=11..32) + central raised smoke louver
  cv.slateRoofTrapezoid(13, 32, 11, 21, 24, 203);
  // Roof ridge timber dragons/finials at peaks
  cv.rect(12, 11, 36, 12, 'U');
  cv.rect(13, 12, 35, 12, 'Z');
  cv.line(10, 9, 13, 12, 'i');
  cv.line(38, 9, 35, 12, 'i');

  // Stone chimney & smoke louvre on left side (x=9..14, y=4..16)
  cv.stoneWall(9, 6, 14, 16, 204);
  cv.rect(8, 5, 15, 6, 'H');
  cv.rect(10, 6, 13, 6, 'X');
  cv.set(11, 4, 'g');
  cv.set(12, 3, 'w');

  // Front cross-gable porch framing the Great Hall doorway (x=15..33, y=22..59)
  cv.slateRoofTrapezoid(22, 33, 2, 10, 24, 205);
  cv.halfTimberPanel(17, 33, 31, 40, 206);
  cv.rect(21, 34, 27, 38, 'J'); // Upper gable window
  cv.rect(22, 35, 26, 37, '0');
  cv.set(24, 36, '4');

  // Grand arched oak doorway glowing warm inside (anchorPx ~ {x:24, y:52, ov:16})
  cv.rect(19, 43, 29, 58, 'X');
  cv.rect(20, 44, 28, 58, 'J');
  // Warm interior firelight glow visible inside open double hall doors
  cv.rect(21, 46, 27, 57, '9');
  cv.rect(22, 48, 26, 57, 'h');
  cv.rect(23, 50, 25, 56, '0');
  cv.rect(24, 52, 24, 55, '4');
  // Partially swung oak door leaves on left & right of opening
  cv.rect(20, 45, 21, 58, 'V');
  cv.rect(27, 45, 28, 58, '@');
  cv.rect(18, 59, 30, 60, 'A'); // Stepped stone threshold

  // Twin iron torch sconces beside doorway (y=46..50)
  for (const tx of [17, 31]) {
    cv.rect(tx, 48, tx, 51, 'Z');
    cv.set(tx, 47, 'h');
    cv.set(tx, 46, '0');
  }

  // Side stained-glass / shuttered windows glowing warm
  for (const wx of [9, 36]) {
    cv.rect(wx - 1, 44, wx + 3, 50, 'Z');
    cv.rect(wx, 45, wx + 2, 49, 'h');
    cv.rect(wx + 1, 46, wx + 1, 48, '0');
  }

  // Round iron-bossed wooden shields leaning + firewood stack on flanks
  cv.ell(10, 56, 2.5, 2.5, (x) => (x < 10 ? 'R' : '6'));
  cv.set(10, 56, 'w');
  for (const [lx, ly] of [
    [38, 57],
    [41, 57],
    [39, 54],
  ]) {
    cv.ell(lx, ly, 1.8, 1.5, (_x, y) => (y < ly ? 'i' : 'U'));
    cv.set(lx, ly, 'V');
  }

  cv.outline();
  cv.shadow(24, 60, 22, 3.4);
  return cv;
}

/** 3. line_wisdom:IRON (2x2 -> 32x56, overflowTop=24) — Iron Chronicle Archive */
function drawIronWisdom(): PixelCanvas {
  const cv = new PixelCanvas(32, 56);

  // Tall battered stone archive tower (broch/keep form)
  cv.stoneWall(7, 23, 24, 50, 301);
  // Battered stone base buttress flares slightly wider at bottom
  cv.stoneWall(5, 41, 26, 51, 302);

  // Corbelled timber overhang scriptorium floor (y=17..23)
  cv.halfTimberPanel(6, 17, 25, 23, 303);
  cv.rect(5, 17, 26, 17, '@');
  // Narrow arched slit windows in upper scriptorium
  for (const wx of [10, 16, 22]) {
    cv.rect(wx, 19, wx + 1, 21, 'N');
    cv.set(wx, 20, '0');
  }

  // Steep pitched slate spire/hip roof rising up into +24px overflow (y=3..17)
  cv.slateRoofTrapezoid(5, 17, 1, 12, 16, 304);
  cv.rect(15, 1, 16, 5, 'Z'); // Wrought iron spire finial
  cv.set(16, 1, 'w');

  // Recessed arched archive doorway (x=13..19, y=38..51)
  cv.ironOakDoor(14, 39, 18, 51, true);

  // Iron bracket lantern glowing on left of doorway (anchorPx ~ {x:11, y:43, ov:24})
  cv.rect(10, 41, 13, 41, 'Z');
  cv.rect(10, 42, 11, 44, 'h');
  cv.set(11, 43, '4');
  cv.set(10, 43, '0');
  cv.set(11, 45, 'Z');

  // Carved stone rune tablet + scroll chest outside right
  cv.rect(22, 44, 26, 51, 'A');
  cv.set(24, 46, '7');
  cv.set(24, 48, '7');
  cv.rect(22, 50, 26, 51, 'H');

  cv.outline();
  cv.shadow(16, 52, 13, 3.0);
  return cv;
}

/** 4. line_hearth:IRON (1x1 -> 16x24, overflowTop=8) — Iron Bloomery Smelter */
function drawIronHearth(): PixelCanvas {
  const cv = new PixelCanvas(16, 24);

  // Conical stone-and-clay bloomery shaft rising into +8px overflow (y=2..20)
  for (let y = 3; y <= 20; y++) {
    const k = (y - 3) / 17;
    const hw = Math.round(2.0 + k * 4.2); // tapers from width 5 at top to width 13 at base
    for (let x = 8 - hw; x <= 8 + hw; x++) {
      const t = hw > 0 ? (x - 8) / hw : 0;
      const ch = t < -0.25 ? 'F' : t < 0.35 ? 'H' : 'X';
      cv.set(x, y, ch);
    }
  }

  // Heavy riveted wrought-iron furnace bands clamping the stone shaft
  for (const by of [6, 11, 16]) {
    const k = (by - 3) / 17;
    const hw = Math.round(2.0 + k * 4.2);
    for (let x = 8 - hw; x <= 8 + hw; x++) {
      cv.set(x, by, x % 3 === 0 ? 'w' : 'Z');
    }
  }

  // Glowing ember chimney mouth at top (y=2..3)
  cv.rect(6, 2, 10, 3, 'N');
  cv.rect(7, 2, 9, 2, '9');
  cv.set(8, 2, '0');
  cv.set(8, 1, 'h');

  // Bright arched tapping hearth at base (y=13..20, anchorPx ~ {x:8, y:17, ov:8})
  cv.rect(5, 14, 11, 20, '8');
  cv.rect(6, 14, 10, 20, '9');
  cv.rect(6, 15, 10, 19, 'h');
  cv.rect(7, 16, 9, 19, '0');
  cv.rect(7, 17, 9, 18, '4');
  // Glowing iron slag / molten channel spilling slightly forward
  cv.rect(7, 20, 9, 21, 'h');
  cv.set(8, 20, '0');

  // Leather bellows on right + iron ingot bar on left
  cv.rect(12, 18, 14, 21, 'U');
  cv.set(13, 17, 'i');
  cv.rect(2, 19, 4, 21, 'Z');
  cv.set(3, 19, 'w');

  cv.outline();
  cv.shadow(8, 21, 7, 2.2);
  return cv;
}

/** 5. line_monument:IRON (1x1 -> 16x32, overflowTop=16) — Iron Milestone Pillar */
function drawIronMonument(): PixelCanvas {
  const cv = new PixelCanvas(16, 32);

  // Two-tier stepped stone pedestal at base (y=24..28)
  cv.stoneWall(2, 26, 13, 28, 501);
  cv.stoneWall(4, 24, 11, 25, 502);

  // Tapered dressed-stone obelisk/milestone shaft (y=4..23)
  for (let y = 4; y <= 23; y++) {
    const hw = y < 7 ? 2 : y < 14 ? 2 : 3;
    for (let x = 8 - hw; x <= 8 + hw; x++) {
      const t = (x - (8 - hw)) / Math.max(1, hw * 2);
      cv.set(x, y, t < 0.3 ? 'A' : t < 0.72 ? 'F' : 'H');
    }
  }
  // Pyramidal stone & iron apex
  cv.rect(7, 2, 9, 3, 'Z');
  cv.set(8, 1, 'w');

  // Wrought-iron collar bands + carved ochre/gold runic glyph rings
  cv.rect(5, 19, 11, 20, 'Z');
  cv.set(6, 19, 'w');
  cv.rect(6, 9, 10, 9, 'Z');
  cv.set(8, 12, '7');
  cv.set(8, 14, 'Q');
  cv.set(8, 16, '7');
  cv.set(7, 14, '3');
  cv.set(9, 14, '3');

  // Hanging wrought-iron lantern arm on right side (anchorPx ~ {x:12, y:14, ov:16})
  cv.rect(10, 11, 13, 11, 'Z');
  cv.set(12, 12, 'Z');
  cv.rect(11, 13, 13, 15, 'h');
  cv.set(12, 14, '4');
  cv.set(12, 13, '0');
  cv.set(12, 16, 'Z');

  cv.outline();
  cv.shadow(8, 29, 6.5, 2.2);
  return cv;
}

/** 6. line_survey:IRON (2x3 -> 32x64, overflowTop=16) — Iron Registry Hall */
function drawIronSurvey(): PixelCanvas {
  const cv = new PixelCanvas(32, 64);

  // Deep 2x3 building body: rear stone archive wing + south two-story half-timbered registry hall
  // Rear stone annex visible at top/flanks
  cv.stoneWall(5, 24, 26, 42, 601);
  // Main front two-story facade
  cv.stoneWall(4, 42, 27, 58, 602);
  cv.halfTimberPanel(4, 29, 27, 41, 603);

  // Upper slate gable roof rising into overflowTop (y=5..29)
  cv.slateRoofTrapezoid(7, 29, 3, 13, 16, 604);
  cv.rect(14, 5, 18, 6, 'Z');
  cv.set(16, 4, 'w');

  // Upper registry ledger windows (warm cream parchment panes)
  for (const wx of [8, 20]) {
    cv.rect(wx, 33, wx + 3, 37, 'V');
    cv.rect(wx + 1, 34, wx + 2, 36, '1');
  }

  // Hanging iron scroll-and-compass emblem centered above doorway
  cv.rect(14, 33, 17, 37, 'Z');
  cv.rect(15, 34, 16, 36, '7');

  // Heavy iron-studded registry door (y=46..58)
  cv.ironOakDoor(12, 46, 19, 58, true);

  // Outside surveyor's tripod + boundary marker post on left/right courtyard
  cv.line(5, 58, 7, 52, 'U');
  cv.line(9, 58, 7, 52, 'V');
  cv.rect(6, 51, 8, 52, '7'); // Bronze/iron astrolabe/level top
  cv.rect(23, 52, 26, 58, 'A'); // Survey stone boundary post
  cv.rect(24, 54, 25, 55, '3');

  cv.outline();
  cv.shadow(16, 59, 14, 3.3);
  return cv;
}

/** 7. line_workshop:IRON (3x2 -> 48x48, overflowTop=16) — Iron Foundry */
function drawIronWorkshop(): PixelCanvas {
  const cv = new PixelCanvas(48, 48);

  // Left half: heavy stone forge hall + tall brick/stone smelter chimney rising into +16px overflow
  cv.stoneWall(4, 22, 26, 42, 701);
  // Tall smelter chimney on far left (y=3..24)
  cv.stoneWall(6, 5, 13, 24, 702);
  cv.rect(5, 4, 14, 5, 'X');
  cv.rect(7, 4, 12, 4, '9'); // Warm chimney crown
  cv.set(9, 3, 'h');
  cv.set(10, 2, '0');
  cv.rect(6, 11, 13, 11, 'Z'); // Iron chimney brace band
  cv.rect(6, 17, 13, 17, 'Z');

  // Slate roof spanning left forge hall & open right-side timber smithy canopy
  cv.slateRoofTrapezoid(13, 25, 11, 21, 26, 703);

  // Open timber smithy porch on right side (x=27..43, y=25..42)
  cv.stoneWall(27, 36, 43, 42, 704); // Stone low dwarf wall / floor
  cv.rect(27, 25, 28, 42, 'U'); // Heavy oak corner posts
  cv.rect(42, 25, 43, 42, 'V');
  cv.rect(27, 25, 43, 26, '@'); // Timber lintel beam

  // Glowing open-hearth forge aperture centered-left (x=15..23, y=28..41, anchorPx ~ {x:19, y:35, ov:16})
  cv.rect(14, 27, 24, 42, '8');
  cv.rect(15, 28, 23, 41, '9');
  cv.rect(16, 29, 22, 40, 'h');
  cv.rect(17, 31, 21, 39, '0');
  cv.rect(18, 33, 20, 38, '4');
  // Stone hearth lip
  cv.rect(14, 40, 24, 42, 'H');

  // Anvil on oak stump + water quench barrel + stacked iron bars under porch (x=29..41)
  cv.rect(31, 36, 34, 42, 'U'); // Oak stump
  cv.rect(30, 33, 36, 35, 'Z'); // Iron anvil horn & face
  cv.rect(31, 33, 35, 33, 'w');
  // Quench barrel with water gleam
  cv.rect(38, 35, 41, 42, 'V');
  cv.rect(39, 35, 40, 36, 'B');
  cv.set(39, 35, 'C');
  // Iron ingot stack on far left foreground
  cv.rect(5, 39, 10, 42, 'Z');
  cv.rect(6, 38, 9, 40, 'g');
  cv.set(7, 38, 'w');

  cv.outline();
  cv.shadow(24, 43, 21, 3.2);
  return cv;
}

/** 8. line_council:IRON (4x3 -> 64x64, overflowTop=16) — Iron Senate / Moot Hall */
function drawIronCouncil(): PixelCanvas {
  const cv = new PixelCanvas(64, 64);

  // Monumental Iron Age civic moot hall: wide dressed stone ground wing + raised clerestory upper hall
  cv.stoneWall(5, 34, 58, 57, 801);
  // Left & right side wing roofs
  cv.slateRoofTrapezoid(20, 35, 16, 28, 32, 802);

  // Raised central clerestory hall projecting into +16px overflow (y=5..26)
  cv.halfTimberPanel(19, 17, 44, 24, 803);
  for (const wx of [22, 28, 34, 40]) {
    cv.rect(wx, 19, wx + 1, 22, 'N');
    cv.set(wx, 20, '0'); // Warm clerestory council chamber light
  }
  cv.slateRoofTrapezoid(6, 18, 6, 15, 32, 804);
  cv.rect(26, 4, 38, 5, 'Z'); // Iron ridge crest & central finial
  cv.rect(31, 2, 32, 5, 'w');

  // Central stone & oak colonnaded portico (x=20..43, y=26..58)
  cv.slateRoofTrapezoid(24, 34, 3, 13, 32, 805);
  cv.stoneWall(21, 34, 42, 57, 806);
  // 4 dressed oak & iron-capped pillars framing grand double doors
  for (const px of [21, 26, 37, 42]) {
    cv.rect(px, 35, px + 1, 57, 'U');
    cv.rect(px, 35, px + 1, 36, 'Z');
    cv.rect(px, 56, px + 1, 57, 'F');
  }

  // Grand iron-bound double assembly doors
  cv.ironOakDoor(28, 41, 35, 57, true);
  cv.rect(25, 58, 38, 59, 'A'); // Broad stone stairs
  cv.rect(23, 59, 40, 60, 'F');

  // Side windows & civic crimson-gold banners flanking portico
  for (const bx of [16, 46]) {
    cv.rect(bx, 37, bx + 2, 48, '6');
    cv.rect(bx + 1, 38, bx + 1, 46, 'R');
    cv.set(bx + 1, 41, '7');
    cv.rect(bx - 1, 36, bx + 3, 36, 'Z');
  }
  for (const wx of [9, 52]) {
    cv.rect(wx, 41, wx + 3, 47, 'Z');
    cv.rect(wx + 1, 42, wx + 2, 46, '1');
  }

  cv.outline();
  cv.shadow(32, 60, 29, 3.6);
  return cv;
}

/** 9. line_aqueduct:IRON (3x2 -> 48x48, overflowTop=16) — Iron Masonry Aqueduct */
function drawIronAqueduct(): PixelCanvas {
  const cv = new PixelCanvas(48, 48);

  // Massive dressed-stone piers & upper parapet wall (y=12..42)
  // Upper water trough parapet (y=11..20)
  cv.stoneWall(2, 11, 45, 21, 901);
  // Open flowing water channel along top edge (y=8..11) with parapet rim
  cv.rect(2, 10, 45, 11, 'B');
  for (let x = 3; x <= 44; x++) {
    if (x % 4 === 0 || x % 7 === 1) cv.set(x, 10, 'C');
  }
  cv.rect(2, 8, 45, 9, 'A'); // North stone rim
  cv.rect(2, 12, 45, 13, 'F'); // South stone rim
  // Iron tie-rod bolts along cornice
  for (let x = 5; x <= 43; x += 6) {
    cv.rect(x, 15, x + 1, 16, 'Z');
    cv.set(x, 15, 'w');
  }

  // 4 stone piers descending to ground (x=3..8, 15..20, 27..32, 39..44)
  const piers = [
    [3, 8],
    [15, 20],
    [27, 32],
    [39, 44],
  ];
  for (const [px0, px1] of piers) {
    cv.stoneWall(px0, 21, px1, 43, 902 + px0);
    // Mossy damp stone footings near water/ground
    cv.rect(px0, 40, px1, 43, 'q');
    cv.set(px0 + 1, 39, 'Y');
    cv.set(px0 + 2, 40, '5');
    cv.set(px1 - 1, 41, 'Y');
  }

  // Arched spandrel masonry linking piers cleanly across the 3 bays (leaving open archways below!)
  const bays = [
    [9, 14],
    [21, 26],
    [33, 38],
  ];
  for (const [bx0, bx1] of bays) {
    const mid = (bx0 + bx1) / 2;
    for (let y = 21; y <= 29; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const dx = Math.abs(x - mid);
        const archBottom = 29 - Math.round(Math.sqrt(Math.max(0, 9 - dx * dx)) * 2.1);
        if (y <= archBottom) {
          cv.set(x, y, y === archBottom ? 'X' : y < 24 ? 'F' : 'H');
        }
      }
    }
    // Small splash puddle / mossy stepping stone beneath center arch
    cv.rect(bx0 + 1, 42, bx1 - 1, 43, 'B');
    cv.set(bx0 + 2, 42, 'C');
  }

  // Timber & iron sluice control wheel mounted on right pier (x=38..43, y=25..31)
  cv.ell(41, 28, 3.2, 3.2, (x, y) => {
    const d = Math.hypot(x - 41, y - 28);
    if (d > 2.0) return 'Z';
    if (x === 41 || y === 28) return 'U';
    return null;
  });
  cv.set(41, 28, 'w');

  cv.outline();
  cv.shadow(24, 44, 22, 3.0);
  return cv;
}

/** 10. line_guildhouse:IRON (3x3 -> 48x64, overflowTop=16) — Iron Guildhouse */
function drawIronGuildhouse(): PixelCanvas {
  const cv = new PixelCanvas(48, 64);

  // Fortified Iron Age guildhall: stone lower market/assay vault + twin half-timber upper bays
  cv.stoneWall(4, 37, 43, 58, 1001);
  cv.halfTimberPanel(5, 25, 42, 36, 1002);

  // Twin pitched slate roof with central merchant gable rising into +16px overflow
  cv.slateRoofTrapezoid(10, 26, 10, 21, 24, 1003);
  cv.slateRoofTrapezoid(6, 22, 2, 9, 24, 1004); // Central guild gable tower
  cv.halfTimberPanel(19, 19, 29, 28, 1005);
  cv.rect(23, 4, 25, 6, 'Z'); // Iron mast & guild pennant
  cv.rect(26, 4, 29, 6, '3');
  cv.set(27, 5, '7');

  // Hoist pulley & hanging iron balance-scale guild sign on center facade
  cv.rect(23, 22, 25, 26, 'Z');
  cv.rect(21, 27, 27, 27, '7'); // Golden balance beam
  cv.rect(20, 29, 22, 30, 'w'); // Left pan
  cv.rect(26, 29, 28, 30, 'w'); // Right pan

  // Right bay: Wide iron-strapped arched warehouse cargo gate (x=27..38, y=42..58)
  cv.ironOakDoor(28, 42, 37, 58, true);

  // Left bay: Illuminated assay window & guild office door/lantern (anchorPx ~ {x:15, y:49, ov:16})
  cv.rect(11, 44, 19, 51, 'Z');
  cv.rect(12, 45, 18, 50, '9');
  cv.rect(13, 46, 17, 49, 'h');
  cv.rect(14, 47, 16, 48, '0');
  cv.set(15, 48, '4');
  // Iron window bars
  cv.rect(15, 45, 15, 50, 'Z');

  // Foreground guild props: iron-strapped trade chest (left), stacked ingots + wooden cart wheel (right)
  cv.rect(6, 53, 12, 58, 'U');
  cv.rect(6, 55, 12, 55, 'Z');
  cv.set(9, 55, '7');
  cv.rect(7, 52, 11, 53, 'i');

  cv.ell(41, 56, 2.5, 2.5, (x, y) => {
    const d = Math.hypot(x - 41, y - 56);
    if (d > 1.6) return 'Z';
    return 'U';
  });
  cv.set(41, 56, 'w');

  cv.outline();
  cv.shadow(24, 59, 21, 3.3);
  return cv;
}

export interface IronSlotBuildSpec {
  readonly id: string;
  readonly footprint: string;
  readonly overflowTop: number;
  readonly draw: () => PixelCanvas;
}

export const IRON_STARDEW_BUILDERS: readonly IronSlotBuildSpec[] = [
  { id: 'iron_line_provisions_l11_15', footprint: '2x2', overflowTop: 16, draw: drawIronProvisions },
  { id: 'iron_line_dwelling_l11_15', footprint: '3x3', overflowTop: 16, draw: drawIronDwelling },
  { id: 'iron_line_wisdom_l11_15', footprint: '2x2', overflowTop: 24, draw: drawIronWisdom },
  { id: 'iron_line_hearth_l11_15', footprint: '1x1', overflowTop: 8, draw: drawIronHearth },
  { id: 'iron_line_monument_l11_15', footprint: '1x1', overflowTop: 16, draw: drawIronMonument },
  { id: 'iron_line_survey_l6_10', footprint: '2x3', overflowTop: 16, draw: drawIronSurvey },
  { id: 'iron_line_workshop_l6_10', footprint: '3x2', overflowTop: 16, draw: drawIronWorkshop },
  { id: 'iron_line_council_l2', footprint: '4x3', overflowTop: 16, draw: drawIronCouncil },
  { id: 'iron_line_aqueduct_l1_5', footprint: '3x2', overflowTop: 16, draw: drawIronAqueduct },
  { id: 'iron_line_guildhouse_l1_5', footprint: '3x3', overflowTop: 16, draw: drawIronGuildhouse },
];

export function generateAllIronStardewSprites(): void {
  fs.mkdirSync(SPRITES_1X_DIR, { recursive: true });
  fs.mkdirSync(SPRITES_4X_DIR, { recursive: true });

  const sheetItems: Array<{ spec: IronSlotBuildSpec; img: RgbaImage }> = [];

  for (const spec of IRON_STARDEW_BUILDERS) {
    const cv = spec.draw();
    const img = cv.toRgbaImage();
    const img4x = scaleNearest(img, 4);

    fs.writeFileSync(path.join(SPRITES_1X_DIR, `${spec.id}.png`), encodePng(img));
    fs.writeFileSync(path.join(SPRITES_4X_DIR, `${spec.id}.png`), encodePng(img4x));
    sheetItems.push({ spec, img });
  }

  // Build comparison sheet at 2x over checkerboard
  const cols = 5;
  const rows = Math.ceil(sheetItems.length / cols);
  const cellW = 160;
  const cellH = 168;
  const pad = 16;
  const sheet = createImage(
    pad * 2 + cols * cellW + (cols - 1) * 12,
    pad * 2 + 38 + rows * cellH + (rows - 1) * 12,
    [248, 250, 252, 255]
  );
  fillRect(sheet, 0, 0, sheet.width, 38, [30, 41, 59, 255]);
  drawText(sheet, 'IRON AGE STARDEW V2 SPRITES (10 BAND 3 SLOTS)', 14, 12, [248, 250, 252, 255], 2);

  sheetItems.forEach(({ spec, img }, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = pad + c * (cellW + 12);
    const y = pad + 38 + r * (cellH + 12);
    drawCheckerboard(sheet, x + 6, y + 6, cellW - 12, cellH - 36, 8);
    const scaled = scaleNearest(img, 2);
    const dx = x + 6 + Math.floor((cellW - 12 - scaled.width) / 2);
    const dy = y + 6 + (cellH - 40 - scaled.height);
    blitImage(sheet, scaled, dx, dy);
    drawBorder(sheet, x, y, cellW, cellH, 1, [148, 163, 184, 255]);
    drawText(sheet, spec.id.replace('iron_line_', ''), x + 8, y + cellH - 24, [15, 23, 42, 255], 1);
    drawText(
      sheet,
      `${img.width}x${img.height} (${spec.footprint}, ov+${spec.overflowTop})`,
      x + 8,
      y + cellH - 13,
      [71, 85, 105, 255],
      1
    );
  });

  fs.writeFileSync(path.join(IRON_ART_DIR, 'comparison.png'), encodePng(sheet));
  console.log(`Generated ${sheetItems.length} Iron Age Stardew V2 PNG sprites -> ${path.relative(ROOT_DIR, SPRITES_1X_DIR)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateAllIronStardewSprites();
}
