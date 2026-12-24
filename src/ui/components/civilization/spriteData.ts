/**
 * Project-original pixel-art sprite matrices for Stone Age buildings.
 * Strictly constrained to the Kenney Tiny Town CC0 palette so hand-drawn
 * structures blend seamlessly with Tiny Town terrain and props.
 */

export const TINY_TOWN_SHEET_PATH = '/assets/sprites/kenney-tiny-town/tilemap_packed.png';
export const TINY_DUNGEON_SHEET_PATH = '/assets/sprites/kenney-tiny-dungeon/tilemap_packed.png';

export const TINY_TOWN_ALLOWED_HEXES: readonly string[] = Object.freeze([
  // Outline / dark
  '#3f2631',
  '#3d212d',
  '#262b44',
  // Greens
  '#84c669',
  '#479f4a',
  '#65a556',
  '#8bd87d',
  // Browns / oranges / sand
  '#eaa56c',
  '#bd6c4a',
  '#763b36',
  '#cf8254',
  '#e38628',
  '#fdbe53',
  '#fcbc8f',
  '#fec99c',
  '#f28462',
  // Greys / blues
  '#c0cbdc',
  '#8b9bb4',
  '#5a6988',
  '#52607c',
  '#8c9cb5',
  // Reds
  '#c34b35',
  '#e84537',
  // White / water
  '#ffffff',
  '#009adc',
  '#76e4ff',
]);

export const ALLOWED_TINY_TOWN_HEX_SET: ReadonlySet<string> = new Set(TINY_TOWN_ALLOWED_HEXES);

/**
 * Character -> Tiny Town palette hex mapping.
 * '.' represents transparent pixels.
 */
export const TINY_TOWN_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  // Outline / dark
  k: '#3f2631',
  K: '#3d212d',
  N: '#262b44',
  // Greens
  G: '#84c669',
  D: '#479f4a',
  M: '#65a556',
  L: '#8bd87d',
  // Browns / oranges / sand
  t: '#eaa56c',
  b: '#bd6c4a',
  d: '#763b36',
  c: '#cf8254',
  o: '#e38628',
  y: '#fdbe53',
  p: '#fcbc8f',
  s: '#fec99c',
  a: '#f28462',
  // Greys / blues
  w: '#c0cbdc',
  g: '#8b9bb4',
  S: '#5a6988',
  T: '#52607c',
  u: '#8c9cb5',
  // Reds
  r: '#c34b35',
  R: '#e84537',
  // White / water
  W: '#ffffff',
  B: '#009adc',
  C: '#76e4ff',
});

export type SpritePaletteMode = 'tiny_town' | 'v2' | 'indexed-v3';

export const V3_TRANSPARENT_TOKEN = '00';
export const V3_SHADOW_TOKEN = '01';
export const MAX_V3_PALETTE_COLORS = 254; // Indices 0x02..0xff inclusive
export const V3_FIRST_ERA_COLOR_INDEX = 0x5e; // 94: first index after 92 V2 opaque colors (0x02..0x5d)
export const V3_MAX_FREE_ERA_COLORS = 256 - V3_FIRST_ERA_COLOR_INDEX; // 162 free slots

export type IndexedV3PaletteRegistry = Readonly<Record<string, readonly string[]>>;

export const MAX_SPRITE_OVERFLOW_TOP = 32;

/**
 * Single semi-transparent ground shadow value for Palette V2 buildings: RGBA(34, 60, 26, 90).
 */
export const V2_SHADOW_RGBA = 'rgba(34, 60, 26, 0.352941)';

/**
 * 37 opaque hex colors introduced by the Stone Age Stardew pilot (sorted canonically).
 * Uses safe printable single ASCII keys that never collide with '.', 'S', 'Z', or TINY_TOWN_PALETTE keys.
 */
export const PILOT_V2_EXTRA_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  A: '#c6bfae',
  E: '#3a211f',
  F: '#9d9788',
  H: '#746f66',
  I: '#7e4528',
  J: '#2e1c1e',
  O: '#dba043',
  P: '#b06c32',
  Q: '#f4d06a',
  U: '#a06238',
  V: '#6f4029',
  X: '#4f4c49',
  Y: '#68a043',
  e: '#783422',
  f: '#e6c590',
  h: '#ff8a2a',
  i: '#c88a52',
  j: '#a37649',
  l: '#3a221e',
  m: '#c49a6c',
  n: '#cda26c',
  q: '#427236',
  v: '#34201c',
  x: '#e8c9a0',
  z: '#d9c9a0',
  '0': '#ffc84a',
  '1': '#f6ecd0',
  '2': '#8f6a46',
  '3': '#d95b3a',
  '4': '#fff3b0',
  '5': '#9ccc54',
  '6': '#a83a2c',
  '7': '#e0a838',
  '8': '#34322f',
  '9': '#d9442a',
  '!': '#7a5434',
  '@': '#472719',
});

/**
 * 3 additional opaque hex colors introduced by the Bronze Age Stardew sprites (P8.6 / ART-5).
 * Mapped to safe printable single ASCII keys without collisions in BUILDING_PALETTE_V2.
 */
export const BRONZE_V2_EXTRA_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  '#': '#55302a',
  $: '#966e46',
  '%': '#beb8ae',
});

/**
 * 6 additional opaque hex colors introduced by the Neo-Assyrian Iron Age Stardew sprites (P8.7-FIX / ART-6).
 * Covers glazed blue tiles, ochre brick, and dressed limestone tones without collisions (#55302a reuses Bronze '#').
 */
export const IRON_V2_EXTRA_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  '&': '#1c6084',
  '*': '#2f9cbc',
  '=': '#86dce0',
  '^': '#a8946a',
  '~': '#aaa69e',
  ';': '#bebab2',
});

/**
 * 9 additional opaque hex colors introduced by the Classical Greco-Roman Stardew sprites (P8.8 / ART-7).
 * Covers cream marble, weathered limestone shadows, terracotta roof tones, and dark umber outlines without collisions.
 */
export const CLASSICAL_V2_EXTRA_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  '(': '#3c2822',
  ')': '#46342c',
  '+': '#6e2e26',
  '-': '#963428',
  '/': '#968260',
  ':': '#be4634',
  '<': '#c85438',
  '>': '#ec7850',
  '?': '#ece4d0',
});

/**
 * 8 additional opaque hex colors introduced by the European Medieval Stardew sprites (P8.19 / ART-8).
 * Covers slate roof tones, dressed stone blues, and ironwork grays without collisions.
 * Only 3 printable ASCII keys remain unused in BUILDING_PALETTE_V2 after this addition ("'", "`", "\").
 */
export const MEDIEVAL_V2_EXTRA_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  ',': '#34414e',
  '[': '#4a5a6a',
  ']': '#666d72',
  '_': '#66798a',
  '{': '#8396a6',
  '|': '#8c9396',
  '}': '#b4b9bc',
  '"': '#d3d6d6',
});

/**
 * 3 additional opaque hex colors introduced by the European Renaissance Stardew sprites (P8.3 / ART-9).
 * Covers verdigris copper dome tones using the final 3 unused printable ASCII keys ("'", "`", "\").
 * BUILDING_PALETTE_V2 is now at 93/93 single-ASCII capacity (excluding '.' and space).
 */
export const RENAISSANCE_V2_EXTRA_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  "'": '#2f6a5c',
  '`': '#4f9a86',
  '\\': '#8ccab0',
});

/**
 * Expanded Palette V2 for Stardew-style oblique buildings (93 entries total — FULL single-ASCII capacity):
 * - Reserves 'S' strictly for semi-transparent ground shadow RGBA(34, 60, 26, 90)
 * - Preserves all 26 TINY_TOWN_PALETTE colors (with Tiny Town's 'S' '#5a6988' remapped to 'Z')
 * - Includes 37 opaque Stone pilot hexes + 3 Bronze + 6 Iron + 9 Classical + 8 Medieval + 3 Renaissance V2 hexes
 */
export const BUILDING_PALETTE_V2: Readonly<Record<string, string>> = Object.freeze({
  ...(() => {
    const base: Record<string, string> = {};
    for (const [key, hex] of Object.entries(TINY_TOWN_PALETTE)) {
      if (key === 'S') {
        base.Z = hex;
      } else {
        base[key] = hex;
      }
    }
    return base;
  })(),
  S: V2_SHADOW_RGBA,
  ...PILOT_V2_EXTRA_PALETTE,
  ...BRONZE_V2_EXTRA_PALETTE,
  ...IRON_V2_EXTRA_PALETTE,
  ...CLASSICAL_V2_EXTRA_PALETTE,
  ...MEDIEVAL_V2_EXTRA_PALETTE,
  ...RENAISSANCE_V2_EXTRA_PALETTE,
});

/**
 * Canonical ordered list of the 92 opaque hex colors in BUILDING_PALETTE_V2
 * (excludes 'S' shadow, which maps to reserved token '01').
 * Stored at indexed-v3 tokens '02'..'5d' (0-based array index = parseInt(token, 16) - 2).
 */
export const BASE_V2_ORDERED_HEXES: readonly string[] = Object.freeze(
  Object.entries(BUILDING_PALETTE_V2)
    .filter(([key]) => key !== 'S')
    .map(([, hex]) => hex.toLowerCase())
);

/**
 * Per-Era indexed-v3 palette registry (up to 254 opaque colors per palette;
 * '00' = transparent, '01' = ground shadow strictly on last row).
 * Future Era palettes (e.g. 'industrial') spread BASE_V2_ORDERED_HEXES and
 * append Era-specific hexes starting at index 0x5e (array offset 92).
 */
export const ERA_PALETTES_V3: IndexedV3PaletteRegistry = Object.freeze({
  base_v2: BASE_V2_ORDERED_HEXES,
});

const V2_CHAR_TO_V3_TOKEN: Readonly<Record<string, string>> = Object.freeze((() => {
  const map: Record<string, string> = {
    '.': V3_TRANSPARENT_TOKEN,
    S: V3_SHADOW_TOKEN,
  };
  let nextIdx = 2;
  for (const key of Object.keys(BUILDING_PALETTE_V2)) {
    if (key === 'S') continue;
    map[key] = nextIdx.toString(16).padStart(2, '0');
    nextIdx++;
  }
  return map;
})());

export function getV2CharToV3TokenMap(): Readonly<Record<string, string>> {
  return V2_CHAR_TO_V3_TOKEN;
}

const V3_HEX_TOKEN_RE = /^[0-9a-f]{2}$/;
const HEX_6_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface ReusedTileReference {
  readonly pack: 'tiny-town';
  readonly tileIndex: number;
  readonly usage: string;
}

export interface PixelSpriteMatrix {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  /** Number of pixels the sprite protrudes above its footprint's top edge (0..32). */
  readonly overflowTop?: number;
  /** Color palette mode: 'tiny_town' (default), expanded 'v2', or 'indexed-v3' (2-char hex tokens). */
  readonly palette?: SpritePaletteMode;
  /** Palette identifier inside ERA_PALETTES_V3 (required when palette === 'indexed-v3'). */
  readonly paletteId?: string;
  readonly rows: readonly string[];
  readonly reusedTiles: readonly ReusedTileReference[];
}

export function isIndexedV3Sprite(
  spriteOrMode?: PixelSpriteMatrix | SpritePaletteMode
): boolean {
  if (!spriteOrMode) return false;
  return typeof spriteOrMode === 'string'
    ? spriteOrMode === 'indexed-v3'
    : spriteOrMode.palette === 'indexed-v3';
}

export function getIndexedV3Palette(
  paletteId: string | undefined,
  registry: IndexedV3PaletteRegistry = ERA_PALETTES_V3
): readonly string[] | undefined {
  if (!paletteId) return undefined;
  return registry[paletteId];
}

export function getSpritePalette(
  spriteOrMode?: PixelSpriteMatrix | SpritePaletteMode
): Readonly<Record<string, string>> {
  const mode: SpritePaletteMode =
    typeof spriteOrMode === 'string'
      ? spriteOrMode
      : spriteOrMode?.palette ?? 'tiny_town';
  return mode === 'v2' ? BUILDING_PALETTE_V2 : TINY_TOWN_PALETTE;
}

export type ResolvedSpritePixel =
  | { readonly kind: 'transparent'; readonly token: string }
  | { readonly kind: 'shadow'; readonly token: string; readonly color: string }
  | { readonly kind: 'opaque'; readonly token: string; readonly color: string };

export interface IteratedSpritePixel {
  readonly x: number;
  readonly y: number;
  readonly token: string;
  readonly hex: string | null;
  readonly isShadow: boolean;
}

export function getSpriteRowPixelCount(
  sprite: PixelSpriteMatrix,
  row: string
): number {
  return sprite.palette === 'indexed-v3' ? Math.floor(row.length / 2) : row.length;
}

export function getSpritePixelToken(
  sprite: PixelSpriteMatrix,
  x: number,
  y: number
): string {
  const row = sprite.rows[y];
  if (!row || x < 0) {
    return sprite.palette === 'indexed-v3' ? V3_TRANSPARENT_TOKEN : '.';
  }
  if (sprite.palette === 'indexed-v3') {
    const off = x * 2;
    if (off + 2 > row.length) return V3_TRANSPARENT_TOKEN;
    return row.slice(off, off + 2);
  }
  return row[x] ?? '.';
}

export function resolveSpriteTokenColor(
  sprite: PixelSpriteMatrix,
  token: string,
  registry: IndexedV3PaletteRegistry = ERA_PALETTES_V3
): ResolvedSpritePixel {
  if (sprite.palette === 'indexed-v3') {
    if (!token || token === V3_TRANSPARENT_TOKEN) {
      return { kind: 'transparent', token: token || V3_TRANSPARENT_TOKEN };
    }
    if (token === V3_SHADOW_TOKEN) {
      return { kind: 'shadow', token, color: V2_SHADOW_RGBA };
    }
    if (!V3_HEX_TOKEN_RE.test(token)) {
      return { kind: 'transparent', token };
    }
    const palette = getIndexedV3Palette(sprite.paletteId, registry);
    if (!palette) {
      return { kind: 'transparent', token };
    }
    const idx = parseInt(token, 16) - 2;
    const color = idx >= 0 && idx < palette.length ? palette[idx] : undefined;
    if (!color) {
      return { kind: 'transparent', token };
    }
    return { kind: 'opaque', token, color };
  }

  if (!token || token === '.') {
    return { kind: 'transparent', token: token || '.' };
  }
  if (sprite.palette === 'v2' && token === 'S') {
    return { kind: 'shadow', token, color: V2_SHADOW_RGBA };
  }
  const palette = getSpritePalette(sprite.palette ?? 'tiny_town');
  const color = palette[token];
  if (!color) {
    return { kind: 'transparent', token };
  }
  return { kind: 'opaque', token, color };
}

export function getSpritePixelColor(
  sprite: PixelSpriteMatrix,
  x: number,
  y: number,
  registry: IndexedV3PaletteRegistry = ERA_PALETTES_V3
): ResolvedSpritePixel {
  const token = getSpritePixelToken(sprite, x, y);
  return resolveSpriteTokenColor(sprite, token, registry);
}

export function* iterateSpritePixels(
  sprite: PixelSpriteMatrix,
  registry: IndexedV3PaletteRegistry = ERA_PALETTES_V3
): Generator<IteratedSpritePixel> {
  const isV3 = sprite.palette === 'indexed-v3';
  const v3Palette = isV3 ? getIndexedV3Palette(sprite.paletteId, registry) : undefined;
  const legacyPalette = isV3 ? undefined : getSpritePalette(sprite.palette ?? 'tiny_town');

  for (let y = 0; y < sprite.rows.length; y++) {
    const row = sprite.rows[y];
    if (isV3) {
      const pixelCount = Math.floor(row.length / 2);
      for (let x = 0; x < pixelCount; x++) {
        const token = row.slice(x * 2, x * 2 + 2);
        if (token === V3_TRANSPARENT_TOKEN) {
          yield { x, y, token, hex: null, isShadow: false };
        } else if (token === V3_SHADOW_TOKEN) {
          yield { x, y, token, hex: V2_SHADOW_RGBA, isShadow: true };
        } else {
          const idx = V3_HEX_TOKEN_RE.test(token) ? parseInt(token, 16) - 2 : -1;
          const color = v3Palette && idx >= 0 && idx < v3Palette.length ? v3Palette[idx] : null;
          yield { x, y, token, hex: color, isShadow: false };
        }
      }
    } else {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') {
          yield { x, y, token: ch, hex: null, isShadow: false };
        } else if (sprite.palette === 'v2' && ch === 'S') {
          yield { x, y, token: ch, hex: V2_SHADOW_RGBA, isShadow: true };
        } else {
          const color = legacyPalette?.[ch] ?? null;
          yield { x, y, token: ch, hex: color, isShadow: false };
        }
      }
    }
  }
}

/**
 * Pure in-memory converter from a 'v2' PixelSpriteMatrix to 'indexed-v3' using
 * `base_v2` palette (indices '02'..'5d'). Does NOT mutate the input matrix.
 */
export function convertV2MatrixToIndexedV3(sprite: PixelSpriteMatrix): PixelSpriteMatrix {
  if (sprite.palette !== 'v2') {
    throw new Error(`convertV2MatrixToIndexedV3 expects palette 'v2', got '${sprite.palette ?? 'tiny_town'}' for sprite '${sprite.id}'.`);
  }
  const rows = sprite.rows.map((row, y) => {
    let encoded = '';
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const tok = V2_CHAR_TO_V3_TOKEN[ch];
      if (!tok) {
        throw new Error(`Unmapped V2 key '${ch}' in sprite '${sprite.id}' at (${x}, ${y}).`);
      }
      encoded += tok;
    }
    return encoded;
  });
  return {
    id: sprite.id,
    width: sprite.width,
    height: sprite.height,
    ...(sprite.overflowTop !== undefined ? { overflowTop: sprite.overflowTop } : {}),
    palette: 'indexed-v3',
    paletteId: 'base_v2',
    rows,
    reusedTiles: sprite.reusedTiles,
  };
}

export function isTransparentOrShadowPixel(
  ch: string,
  paletteMode: SpritePaletteMode = 'v2'
): boolean {
  if (paletteMode === 'indexed-v3') {
    return ch === V3_TRANSPARENT_TOKEN || ch === V3_SHADOW_TOKEN;
  }
  if (ch === '.') return true;
  if (paletteMode === 'v2' && ch === 'S') return true;
  return false;
}

export function isOpaqueStructurePixel(
  ch: string,
  paletteMode: SpritePaletteMode = 'tiny_town',
  paletteId?: string,
  registry: IndexedV3PaletteRegistry = ERA_PALETTES_V3
): boolean {
  if (!ch) return false;
  if (paletteMode === 'indexed-v3') {
    if (ch === V3_TRANSPARENT_TOKEN || ch === V3_SHADOW_TOKEN) return false;
    if (!V3_HEX_TOKEN_RE.test(ch)) return false;
    const palette = getIndexedV3Palette(paletteId, registry);
    if (!palette) return false;
    const idx = parseInt(ch, 16) - 2;
    return idx >= 0 && idx < palette.length;
  }
  if (ch === '.') return false;
  if (paletteMode === 'v2' && ch === 'S') return false;
  const palette = getSpritePalette(paletteMode);
  return Boolean(palette[ch]);
}

/**
 * CC0 Tiny Town tiles explicitly reused or visually referenced in Stage 4a & 4a-2 (V2).
 * - Unlocked terrain ground: tiles 0 (plain grass), 1 (tufts), 2 (flowers),
 *   dirt 3×3 set (12–14, 24–26, 36–38), dirt inner notch corners (39–42), mossy stone (43),
 *   sparse micro-decor sprout (17), mushrooms (29), and rare plain-grass bush (5).
 * - Locked forest units (over grass + darkened): standalone 1×1 (28, 27, 5), tall 1×2 trees
 *   ([4]/[16] green; [3]/[15] autumn), Cluster A 2×2 groves ([6,8]/[30,32] green;
 *   [9,11]/[33,35] autumn), and Cross B 5-tile crosses ([·,7,·]/[18,19,20]/[·,31,·] green;
 *   [·,10,·]/[21,22,23]/[·,34,·] autumn).
 * - Props/Accents: tiles 106 (log), 107 (sack/pot), 130 (barrel/basket), 127 (axe).
 */
export const REUSED_TINY_TOWN_TILES = Object.freeze({
  GRASS_PLAIN: 0,
  GRASS_TUFTS: 1,
  GRASS_FLOWERS: 2,
  TREE_CONIFER_ORANGE: 3,
  TREE_CONIFER_GREEN: 4,
  GREEN_BUSH: 5,
  CANOPY_GREEN_TL: 6,
  CANOPY_GREEN_T: 7,
  CANOPY_GREEN_TR: 8,
  CANOPY_ORANGE_TL: 9,
  CANOPY_ORANGE_T: 10,
  CANOPY_ORANGE_TR: 11,
  DIRT_TL: 12,
  DIRT_T: 13,
  DIRT_TR: 14,
  TREE_ROUND_ORANGE: 15,
  TREE_ROUND_GREEN: 16,
  SPROUT: 17,
  CANOPY_GREEN_L: 18,
  CANOPY_GREEN_CENTER: 19,
  CANOPY_GREEN_R: 20,
  CANOPY_ORANGE_L: 21,
  CANOPY_ORANGE_CENTER: 22,
  CANOPY_ORANGE_R: 23,
  DIRT_L: 24,
  DIRT_CENTER: 25,
  DIRT_R: 26,
  TREE_PINE_ORANGE: 27,
  TREE_PINE_GREEN: 28,
  MUSHROOMS: 29,
  CANOPY_GREEN_BL: 30,
  CANOPY_GREEN_B: 31,
  CANOPY_GREEN_BR: 32,
  CANOPY_ORANGE_BL: 33,
  CANOPY_ORANGE_B: 34,
  CANOPY_ORANGE_BR: 35,
  DIRT_BL: 36,
  DIRT_B: 37,
  DIRT_BR: 38,
  DIRT_NOTCH_TL: 39,
  DIRT_NOTCH_TR: 40,
  DIRT_NOTCH_BR: 41,
  DIRT_NOTCH_BL: 42,
  MOSSY_STONE: 43,
  WOOD_LOG: 106,
  SUPPLY_SACK: 107,
  WOODCUTTER_AXE: 127,
  STORAGE_BARREL: 130,
});

// 1x1 (16x16) — Campfire: stone ring, crossed wooden logs, bright ember flame
const CAMPFIRE_ROWS: readonly string[] = [
  '................', // 00
  '.......kk.......', // 01
  '......kRyk......', // 02
  '.....kRoyRk.....', // 03
  '....kRoWWyRk....', // 04
  '....kRayyyok....', // 05
  '...kRaoWWyoRk...', // 06
  '...kRaoWWyoRk...', // 07
  '..kgkcoWWockgk..', // 08
  '.kwgkcboobckgwk.', // 09
  '.kgSkbddRddkSgk.', // 10
  '.kwgkbdoodbKgwk.', // 11
  '.kSgwkkddkkwgSk.', // 12
  '..kkgwgSSgwgkk..', // 13
  '...kwggSSggwk...', // 14
  '....kkkkkkkk....', // 15
];

// 1x1 (16x16) — Standing Stone: carved stone/timber pillar with red/gold accents, stone collar
const TOTEM_ROWS: readonly string[] = [
  '.....kk..kk.....', // 00
  '....kRykkyRk....', // 01
  '....kcctbcck....', // 02
  '...kccbbbbcck...', // 03
  '...kRccbbccRk...', // 04
  '...kcWyKKyWck...', // 05
  '...kccRrrRcck...', // 06
  '...kbcKKKKcbk...', // 07
  '..kkbbbccbbbkk..', // 08
  '.kRykbyttybkyRk.', // 09
  '..kkkbbRRbbkkk..', // 10
  '....kbbttbbk....', // 11
  '....kdbbbddk....', // 12
  '...kwgddddgwk...', // 13
  '..kwgSSkkSSgwk..', // 14
  '...kkkkkkkkkk...', // 15
];

// 3x3 (48x48) — Meditation Cave: rocky stone mound, mossy ledges, arched dark entrance & lantern
const STUDY_CAVE_ROWS: readonly string[] = [
  '................................................', // 00
  '................................................', // 01
  '................................................', // 02
  '................kkkkkkkkkkkkkkkk................', // 03
  '..............kkwwwggggggggggSSSkk..............', // 04
  '............kkwwLLGGGGGGgggggSSSSSkk............', // 05
  '..........kkwwLLGGGGGGMMMMggggSSSSSSkk..........', // 06
  '.........kwwLLGGGGGGMMMMDDggwwwwSSSSSSk.........', // 07
  '........kwLLGGGGGMMMMDDDDkkgggwwwSSSTTsk........'.replace('s', 'S'), // 08
  '.......kwwGGGGMMMMDDDDkkkwwwgggwwSSSTTTSk.......', // 09
  '......kwwGGGGGMMMDDDkkwwwwgggggggSSSTTTTSk......', // 10
  '.....kwwgGGMMMDDkkkkwwgggwwwgggggSSSTTTTTSk.....', // 11
  '.....kwgggGMDkkkwwwggggwwwgggSSSSSSSTTTTTSk.....', // 12
  '....kwwggggkkwwwggggwwwwgggggSSSTTTTTTTTSSSk....', // 13
  '....kLLGGgggggggwwwwgggwwwwggSSTTTTTTTggggSk....', // 14
  '...kLLGGGDDgggggwwgggSSwwwwggSSTTTTTTggSSSTSk...', // 15
  '...kGGGMMMDggggwwggSSSSSSwwgSSTTTTTggSSSTTTTk...', // 16
  '...kgggkkkggggwwggSSSTTTTSSgSTTTTggSSSTTTTTTk...', // 17
  '..kwwggSSwgggkkwwwwwwwwwkkkkSTTTggSTTTTTLLGGk...', // 18
  '..kwggSSSSwgkwwNNNNNNNNNNwwkSTTggSTTTTTLGGMMDk..', // 19
  '..kLLGGSSSTkwwNNNNNNNNNNNNwkSTTgSTTTTTTGGMDkkSk.', // 20
  '..kGGMDSTTTkNNNNKKKKKKKKNNNNkSTSSTTTTTTTkkwwgSk.', // 21
  '.kggkkSTTTkNNNKKKKKKKKKKKKNNkSSSTTTTTTTTkwgSSSk.', // 22
  '.kwgSSTTTTkNNKKKKKccbbKKKKNNkSTTTTTTTTTkLLGSTTk.', // 23
  '.kSTTTTTTTkNNKKKKcoWWyoKKKNNkSTTTTTTTTkGGMDTTTk.', // 24
  '.kSTTTTTTTkNNKKKKKcoyyoKKKNNkSTTTTTTTTkMDkkSTTk.', // 25
  '.kSTTTTTTTkNNKKKKKKccKKKKKNNkSTTTTTTTkkwwSSSTTk.', // 26
  '.kLGGTTTTTkNNKKKKKKKKKKKKKNNkSTTTTTkwwLLGTTTTTk.', // 27
  '.kGMGDTTTTkNNKKKKKKKKKKKKKNNkSTTTTkLLGGGMDTTTTk.', // 28
  '.kDDkkSTTTkNNKKKKKKKKKKKKKNNkSTTTTkGGMMMDDSTTTk.', // 29
  '..kwkSTTTTkNNKKKKKKKKKKKKKNNkSTTTTkwkkDDkSSTTTk.', // 30
  '..kgSSTTTTkNNKKKKKKKKKKKKKNNkSTTTTkwSSwgSSTTTTk.', // 31
  '..kgSSTTTTkNNKKKKKKKKKKKKKNNkSTTTTkSSwgSSTTTTTk.', // 32
  '..kSTTTTTTkNNKKKKKKKKKKKKKNNkSTTTTSSggSSTTTTTTk.', // 33
  '..kSTTTTTTkNNKKKKKKKKKKKKKNNkSTTTTSSSSTTTTTTTTk.', // 34
  '..kSTTTTTTkNNKKKKKKKKKKKKKNNkSTTTTTTTTTTTTTTTTk.', // 35
  '..kSTTTTTTkNNKKKKKKKKKKKKKNNkSTTTTTTkLGGkSTTTTk.', // 36
  '..kSTTTTTTkkNNNNNNNNNNNNNNkkSTTTTTTkGGMDkSTTTTk.', // 37
  '..kSTTTTTTwwkwwwwwwwwwwwwkwwSTTTTTTkDDkkSSTTTTk.', // 38
  '...kSSTTTkkwwwggggggggggwwwkkSTTTTwwkkwwSSTTTk..', // 39
  '...kSSSTkwwggSSSSggggggSSSSgwkSSTwwggSSSSSTTTk..', // 40
  '....kSSTkwggSSSTTggggggTTSSSwkwgwgSSSTTTTTSSk...', // 41
  '....kkkkkwgSSSTTTggggggTTTSSgwkwwgSSSTTTSSSkk...', // 42
  '.....kwwggSSggSSgggwwgggSSggSSgwwgggSSSSSSkk....', // 43
  '......kkwwwwgggggwwwwwwgggggwwwwggSSSSSkkkk.....', // 44
  '........kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.........', // 45
  '................................................', // 46
  '................................................', // 47
];

// 2x2 (32x32) — Elder's Hut: thatched dome hut, wooden door, bone talisman & tribal banner
const ELDER_HUT_ROWS: readonly string[] = [
  '.............kk..kk.............', // 00
  '............kcckkcck............', // 01
  '.............kdkkdkkkkk.........', // 02
  '..............kddkkRRyyk........', // 03
  '.............kkcckkrrRRk........', // 04
  '...........kkyyttyykkk..........', // 05
  '.........kkyyttttoooykk.........', // 06
  '.......kkyytttoooottttyyk.......', // 07
  '......kyyttooottttoooootyk......', // 08
  '.....kytooottttoooottttooyk.....', // 09
  '....kyttootttoooooottttootyk....', // 10
  '...kytooottoooccooottoooottyk...', // 11
  '..kyyttoottoccbbccoottootttoyk..', // 12
  '..kytoootttccbbbbccoottttootyk..', // 13
  '.kytooottooccddddccoottttoottyk.', // 14
  '.kcooottoocccddddcccoooootoocck.', // 15
  '.kddcccoocccbbbbbbcccoooocccddk.', // 16
  '..kkkddddcccbbbbbbccccdddddkkk..', // 17
  '...kppppkbbkWWkkWWkbbkppppppk...', // 18
  '...kppptkccksWssWsckckptttppk...', // 19
  '...kpttcbbbbkddddkbbbbcttttpk...', // 20
  '...kpttcbbkbbcddcbbkbbcttttpk...', // 21
  '...kpbbcbbkbcboobcbkbbcbccbbk...', // 22
  '...kddbcbbkbcboobcbkbbcbccddk...', // 23
  '...kppbcbbkbcbbbbcbkbbcbccppk...', // 24
  '...kptkcbbkbcbddbcbkbbckttppk...', // 25
  '...kptkcbbkbcbbbbcbkbbckttppk...', // 26
  '..kwgkdkbbkbcboobcbkbbkdkSSgwk..', // 27
  '..kgSkkkkkkwggggggwkkkkkkkSSgk..', // 28
  '...kk.....kwggSSggwk......kkk...', // 29
  '..........kSSggggSSk............', // 30
  '...........kkkkkkkk.............', // 31
];

// 2x2 (32x32) — Foraging Post: timber awning + drying rack, berry bush, woven basket & sack
const FORAGING_POST_ROWS: readonly string[] = [
  '................................', // 00
  '................................', // 01
  '..kkkkkkkkkkkk..................', // 02
  '.kGGGGMMMMDDDDkkkkkkkkkkkkkk....', // 03
  '.kLLGGGGMMMMDDkccbbbbbbdddddk...', // 04
  '.kGGGGMMMMDDDDkccbbbbbbdddddk...', // 05
  '.kccbbcccbbdddkkdkkkdkkkdkkk....', // 06
  '..kddkccccbbdddkGk.kRk.kGk......', // 07
  '...kdk....kddk.kMk.kRk.kMk......', // 08
  '...kck....kck..kDk.kyk.kDk......', // 09
  '...kck....kck..kk...k...kk......', // 10
  '...kck....kck...................', // 11
  '...kck....kck......kkkkkk.......', // 12
  '...kck....kck....kkLLGGGGkk.....', // 13
  '...kckkkkkkck...kLLLGGMMGGMk....', // 14
  '...kcbbbbbbck..kLLGGMRGMGRGMk...', // 15
  '..kkkkkkkkkkk..kGGMMGGGMMMMMDk..', // 16
  '.kptttppkckkck.kGMRGGMMMDMMMDk..', // 17
  '.kppttppkcckdk.kGGGGMMDDDDDDDk..', // 18
  '.kppccppkbbkdk..kMMDDDDDDDDDk...', // 19
  '.kcctccckddkkkk..kkDDDDDDDkk....', // 20
  '.kcccccakttRook...kkkkkkkk......', // 21
  '.kddccddkRRttok..kkkkkk.........', // 22
  '..kkddkkktbbtok.kccbbcck........', // 23
  '...kck..kbbddbk.kcbddbbk..kkkk..', // 24
  '...kck..kddbddk.kcSSSSck.kppppk.', // 25
  '..kwgk...kkkkk..kcbddbbk.kpttck.', // 26
  '..kgSk..........kbbddbbk.kcccbk.', // 27
  '...kk............kkkkkk...kkkk..', // 28
  '................................', // 29
  '................................', // 30
  '................................', // 31
];

// 2x3 (32x48) — Primitive Granary: elevated thatched loft on stilts, grain pile, barrel & sack
const FOOD_CACHE_ROWS: readonly string[] = [
  '...............kk...............', // 00
  '..............kddk..............', // 01
  '.............ktyytk.............', // 02
  '............kkyyyytk............', // 03
  '...........kyyttyyytk...........', // 04
  '..........kyyttootyytk..........', // 05
  '.........kyyttoooootyyk.........', // 06
  '........kyyttooyyoottyyk........', // 07
  '.......kkyyttooyyyoottyyk.......', // 08
  '......kyyttooottyytoootyyk......', // 09
  '.....kyyttooottttttooottyyk.....', // 10
  '....kyyttooottyyyyyttoootyyk....', // 11
  '...kyyttooottyyyyyyyttoootyyk...', // 12
  '..kyyttooottyyoooootyyttoootyk..', // 13
  '..koyttooottooooooooottttoooyk..', // 14
  '.kcyyttoooooottttttooooootttcck.', // 15
  '.kcooottoooottyyyyyttoooottoock.', // 16
  '.kddcccooooottoooootooooccccddk.', // 17
  '..kkkddcccccoooooooocccccdddkkk.', // 18
  '....kddddccccccccccccccdddddk...', // 19
  '....ktttttttttttttttttttttttk...', // 20
  '....kccbbbbbbbccccccbbbbbbcck...', // 21
  '....ktttttttckNNNNNNkcttttttk...', // 22
  '....kccbbbbbckNKKKKNkcbddddck...', // 23
  '....ktttttttckNKKKKNkcctttttk...', // 24
  '....kccbbbbbckNyyppNkcbddddck...', // 25
  '....ktttttttckyyppyykcctttttk...', // 26
  '....kccbbbbbckpyyyypkcbddddck...', // 27
  '....kddddddddkcccccckdddddddk...', // 28
  '...kkbbbbbbbbbbbbbbbbbbbbbbbkk..', // 29
  '...kccccccccccccccccccccccccck..', // 30
  '...kdddddddddddddddddddddddddk..', // 31
  '....kkkcck......kck......kcckk..', // 32
  '......kbbk......kdk......kbbk...', // 33
  '......kddk......kdk......kddk...', // 34
  '......kbbk..kk..kdk..kk..kbbk...', // 35
  '......kddk.kppk.kdk.kcck.kddk...', // 36
  '......kbbkkpttpkkdkkcbcckkbbk...', // 37
  '..kkkkkddkpttppkddkcbSSbckddk...', // 38
  '.kppppkbbkptccpkddkcbbbbckbbk...', // 39
  '.kpttckddkcbbcckddkcbSSbckddk...', // 40
  '.kpccpkbbk.kkkkkkkkcbddbbkbbk...', // 41
  '.kcccbkddk.kyyyyyykcccccckddk...', // 42
  '..kkkkwggkkyyppyyykccccccwggk...', // 43
  '.....kgSSkyyppyppyykcccckgSSk...', // 44
  '......kkkkyyoooooyyk.kkk..kk....', // 45
  '.........kkkkkkkkkk.............', // 46
  '................................', // 47
];

export const STONE_AGE_SPRITE_DATA: Readonly<Record<string, PixelSpriteMatrix>> = Object.freeze({
  stone_age_campfire: {
    id: 'stone_age_campfire',
    width: 16,
    height: 16,
    rows: CAMPFIRE_ROWS,
    reusedTiles: [
      {
        pack: 'tiny-town',
        tileIndex: REUSED_TINY_TOWN_TILES.WOOD_LOG,
        usage: 'Palette and crossed-log shading reference from Tiny Town tile 106',
      },
    ],
  },
  stone_age_totem: {
    id: 'stone_age_totem',
    width: 16,
    height: 16,
    rows: TOTEM_ROWS,
    reusedTiles: [],
  },
  stone_age_study_cave: {
    id: 'stone_age_study_cave',
    width: 48,
    height: 48,
    rows: STUDY_CAVE_ROWS,
    reusedTiles: [],
  },
  stone_age_elder_hut: {
    id: 'stone_age_elder_hut',
    width: 32,
    height: 32,
    rows: ELDER_HUT_ROWS,
    reusedTiles: [],
  },
  stone_age_foraging_post: {
    id: 'stone_age_foraging_post',
    width: 32,
    height: 32,
    rows: FORAGING_POST_ROWS,
    reusedTiles: [
      {
        pack: 'tiny-town',
        tileIndex: REUSED_TINY_TOWN_TILES.GREEN_BUSH,
        usage: 'Berry bush silhouette & foliage palette adapted from Tiny Town tile 5',
      },
      {
        pack: 'tiny-town',
        tileIndex: REUSED_TINY_TOWN_TILES.SUPPLY_SACK,
        usage: 'Woven supply sack/pot shading adapted from Tiny Town tile 107',
      },
      {
        pack: 'tiny-town',
        tileIndex: REUSED_TINY_TOWN_TILES.STORAGE_BARREL,
        usage: 'Storage crate/barrel detail adapted from Tiny Town tile 130',
      },
    ],
  },
  stone_age_food_cache: {
    id: 'stone_age_food_cache',
    width: 32,
    height: 48,
    rows: FOOD_CACHE_ROWS,
    reusedTiles: [
      {
        pack: 'tiny-town',
        tileIndex: REUSED_TINY_TOWN_TILES.SUPPLY_SACK,
        usage: 'Under-granary burlap sack silhouette adapted from Tiny Town tile 107',
      },
      {
        pack: 'tiny-town',
        tileIndex: REUSED_TINY_TOWN_TILES.STORAGE_BARREL,
        usage: 'Hooped storage barrel detail adapted from Tiny Town tile 130',
      },
    ],
  },
});

export interface SpriteValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export interface SpriteValidationOptions {
  readonly footprint?: { readonly width: number; readonly height: number };
  readonly paletteRegistry?: IndexedV3PaletteRegistry;
  /** Opt-in for legacy v2->v3 round-trip checks (23/65 V2 sprites have ground shadow 'S' in bottom 2..6 rows). Defaults to false (strictly last row only). */
  readonly allowShadowAnyRow?: boolean;
}

/**
 * Validates that a pixel-art sprite matrix matches exact dimensions, optional overflowTop/footprint bounds,
 * and uses only '.' or allowed palette color keys for its declared palette mode.
 */
export function validatePixelSpriteData(
  sprite: PixelSpriteMatrix,
  opts: SpriteValidationOptions = {}
): SpriteValidationResult {
  const errors: string[] = [];

  if (!sprite || !Array.isArray(sprite.rows)) {
    return { valid: false, errors: ['Sprite rows array is missing.'] };
  }

  const ov = sprite.overflowTop ?? 0;
  if (sprite.overflowTop !== undefined) {
    if (!Number.isInteger(ov) || ov < 0 || ov > MAX_SPRITE_OVERFLOW_TOP) {
      errors.push(
        `Sprite "${sprite.id}" invalid overflowTop=${sprite.overflowTop}: expected integer 0..${MAX_SPRITE_OVERFLOW_TOP}.`
      );
    }
  }

  if (opts.footprint) {
    const expectedWidth = opts.footprint.width * 16;
    const expectedHeight = opts.footprint.height * 16 + ov;
    if (sprite.width !== expectedWidth) {
      errors.push(
        `Sprite "${sprite.id}" width mismatch for footprint ${opts.footprint.width}x${opts.footprint.height}: expected ${expectedWidth}, got ${sprite.width}.`
      );
    }
    if (sprite.height !== expectedHeight) {
      errors.push(
        `Sprite "${sprite.id}" height mismatch for footprint ${opts.footprint.width}x${opts.footprint.height} with overflowTop=${ov}: expected ${expectedHeight}, got ${sprite.height}.`
      );
    }
  }

  if (sprite.rows.length !== sprite.height) {
    errors.push(
      `Sprite "${sprite.id}" height mismatch: expected ${sprite.height} rows, got ${sprite.rows.length}.`
    );
  }

  const paletteMode = sprite.palette ?? 'tiny_town';

  if (paletteMode === 'indexed-v3') {
    const registry = opts.paletteRegistry ?? ERA_PALETTES_V3;
    if (!sprite.paletteId) {
      errors.push(`Sprite "${sprite.id}" indexed-v3 requires paletteId.`);
      return { valid: false, errors };
    }
    const v3Palette = getIndexedV3Palette(sprite.paletteId, registry);
    if (!v3Palette) {
      errors.push(
        `Sprite "${sprite.id}" unknown indexed-v3 paletteId "${sprite.paletteId}".`
      );
      return { valid: false, errors };
    }
    if (v3Palette.length > MAX_V3_PALETTE_COLORS) {
      errors.push(
        `Sprite "${sprite.id}" palette "${sprite.paletteId}" exceeds ${MAX_V3_PALETTE_COLORS} colors (got ${v3Palette.length}).`
      );
    }
    v3Palette.forEach((hex, idx) => {
      if (!HEX_6_COLOR_RE.test(hex)) {
        errors.push(
          `Sprite "${sprite.id}" palette "${sprite.paletteId}" entry ${idx} invalid hex "${hex}".`
        );
      }
    });

    const expectedRowLen = sprite.width * 2;
    const lastRowY = sprite.height - 1;
    sprite.rows.forEach((row, y) => {
      if (row.length !== expectedRowLen) {
        errors.push(
          `Sprite "${sprite.id}" row ${y} width mismatch (indexed-v3): expected ${expectedRowLen} chars (${sprite.width}px), got ${row.length}.`
        );
      }
      const pairCount = Math.floor(row.length / 2);
      for (let x = 0; x < pairCount; x++) {
        const token = row.slice(x * 2, x * 2 + 2);
        if (!V3_HEX_TOKEN_RE.test(token)) {
          errors.push(
            `Sprite "${sprite.id}" invalid indexed-v3 token "${token}" at (${x}, ${y}): expected 2-char lowercase hex.`
          );
          continue;
        }
        if (token === V3_TRANSPARENT_TOKEN) continue;
        if (token === V3_SHADOW_TOKEN) {
          if (!opts.allowShadowAnyRow && y !== lastRowY) {
            errors.push(
              `Sprite "${sprite.id}" shadow token "01" forbidden outside last row ${lastRowY} at (${x}, ${y}).`
            );
          }
          continue;
        }
        const colorIdx = parseInt(token, 16) - 2;
        if (colorIdx < 0 || colorIdx >= v3Palette.length) {
          errors.push(
            `Sprite "${sprite.id}" palette index "${token}" out of range for "${sprite.paletteId}" (len=${v3Palette.length}) at (${x}, ${y}).`
          );
        }
      }
    });

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  const palette = getSpritePalette(paletteMode);

  sprite.rows.forEach((row, y) => {
    if (row.length !== sprite.width) {
      errors.push(
        `Sprite "${sprite.id}" row ${y} width mismatch: expected ${sprite.width}, got ${row.length}.`
      );
    }

    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const color = palette[ch];
      if (!color) {
        errors.push(`Sprite "${sprite.id}" invalid palette key "${ch}" (${paletteMode}) at (${x}, ${y}).`);
      } else if (paletteMode === 'tiny_town' && !ALLOWED_TINY_TOWN_HEX_SET.has(color)) {
        errors.push(`Sprite "${sprite.id}" disallowed Tiny Town color "${color}" at (${x}, ${y}).`);
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validates all registered Stone Age building sprite matrices.
 */
export function validateAllSpriteData(): SpriteValidationResult {
  const allErrors: string[] = [];
  for (const sprite of Object.values(STONE_AGE_SPRITE_DATA)) {
    const res = validatePixelSpriteData(sprite);
    if (!res.valid) {
      allErrors.push(...res.errors);
    }
  }
  return {
    valid: allErrors.length === 0,
    errors: allErrors,
  };
}
