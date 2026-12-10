import { CivilizationEra } from '../../../core/civilization/buildingTypes.ts';
import {
  PATH_BIT_E,
  PATH_BIT_N,
  PATH_BIT_S,
  PATH_BIT_W,
  PATH_BITMASK_VARIANTS,
  PATH_CORNER_NE,
  PATH_CORNER_NW,
  PATH_CORNER_SE,
  PATH_CORNER_SW,
  PATH_CORNER_VARIANTS,
  PathBitmask,
  PathCornerBit,
} from '../../../core/civilization/pathRules.ts';
import { PixelSpriteMatrix, TINY_TOWN_PALETTE } from './spriteData.ts';

export type PathVisualEra =
  | 'BRONZE_AGE'
  | 'IRON_AGE'
  | 'CLASSICAL'
  | 'MEDIEVAL'
  | 'RENAISSANCE';

export const PATH_VISUAL_ERAS: readonly PathVisualEra[] = Object.freeze([
  'BRONZE_AGE',
  'IRON_AGE',
  'CLASSICAL',
  'MEDIEVAL',
  'RENAISSANCE',
]);

export interface PathEraSheetHook {
  readonly visualEra: PathVisualEra;
  readonly assetPath: string;
  readonly tileSize: 16;
  readonly cols: 4;
  readonly rows: 5;
  readonly sheetWidth: 64;
  readonly sheetHeight: 80;
  readonly cornerRow: 4;
  readonly cornerOrder: readonly ['NE', 'SE', 'SW', 'NW'];
  readonly bitmaskConvention: 'N1_E2_S4_W8';
}

/**
 * Clean replacement hooks for P8.4 hand-drawn PNG spritesheets.
 * Canonical 64x80 packed PNG:
 * - Rows 0..3 (y=0..63): 4x4 grid of 16x16 flush base variants (`PATH_BITMASK_VARIANTS`)
 * - Row 4 (y=64..79): 4 corner notch overlays (col 0=NE, 1=SE, 2=SW, 3=NW)
 * Legacy 64x64 sheets remain supported gracefully (rows 0..3 only).
 */
export const PATH_ERA_SPRITESHEET_HOOKS: Readonly<Record<PathVisualEra, PathEraSheetHook>> =
  Object.freeze({
    BRONZE_AGE: {
      visualEra: 'BRONZE_AGE',
      assetPath: '/assets/sprites/paths/path_bronze_packed.png',
      tileSize: 16,
      cols: 4,
      rows: 5,
      sheetWidth: 64,
      sheetHeight: 80,
      cornerRow: 4,
      cornerOrder: ['NE', 'SE', 'SW', 'NW'],
      bitmaskConvention: 'N1_E2_S4_W8',
    },
    IRON_AGE: {
      visualEra: 'IRON_AGE',
      assetPath: '/assets/sprites/paths/path_iron_packed.png',
      tileSize: 16,
      cols: 4,
      rows: 5,
      sheetWidth: 64,
      sheetHeight: 80,
      cornerRow: 4,
      cornerOrder: ['NE', 'SE', 'SW', 'NW'],
      bitmaskConvention: 'N1_E2_S4_W8',
    },
    CLASSICAL: {
      visualEra: 'CLASSICAL',
      assetPath: '/assets/sprites/paths/path_classical_packed.png',
      tileSize: 16,
      cols: 4,
      rows: 5,
      sheetWidth: 64,
      sheetHeight: 80,
      cornerRow: 4,
      cornerOrder: ['NE', 'SE', 'SW', 'NW'],
      bitmaskConvention: 'N1_E2_S4_W8',
    },
    MEDIEVAL: {
      visualEra: 'MEDIEVAL',
      assetPath: '/assets/sprites/paths/path_medieval_packed.png',
      tileSize: 16,
      cols: 4,
      rows: 5,
      sheetWidth: 64,
      sheetHeight: 80,
      cornerRow: 4,
      cornerOrder: ['NE', 'SE', 'SW', 'NW'],
      bitmaskConvention: 'N1_E2_S4_W8',
    },
    RENAISSANCE: {
      visualEra: 'RENAISSANCE',
      assetPath: '/assets/sprites/paths/path_renaissance_packed.png',
      tileSize: 16,
      cols: 4,
      rows: 5,
      sheetWidth: 64,
      sheetHeight: 80,
      cornerRow: 4,
      cornerOrder: ['NE', 'SE', 'SW', 'NW'],
      bitmaskConvention: 'N1_E2_S4_W8',
    },
  });

export interface PathEraThemeSpec {
  readonly visualEra: PathVisualEra;
  readonly styleKey: string;
  readonly borderChar: string;
  readonly trimChar: string;
  readonly baseChar: string;
  readonly altChar: string;
  readonly highlightChar: string;
  readonly jointChar: string;
  readonly patternKind: 'dirt_pebble' | 'slate_flagstone' | 'marble_slab' | 'dark_cobble' | 'renaissance_brick';
  readonly palette: Readonly<Record<string, string>>;
}

export const PATH_ERA_THEMES: Readonly<Record<PathVisualEra, PathEraThemeSpec>> = Object.freeze({
  BRONZE_AGE: {
    visualEra: 'BRONZE_AGE',
    styleKey: 'bronze_sandstone_trail',
    borderChar: 'd',
    trimChar: 'b',
    baseChar: 'c',
    altChar: 't',
    highlightChar: 'y',
    jointChar: 'b',
    patternKind: 'dirt_pebble',
    palette: Object.freeze({
      d: '#763b36',
      b: '#bd6c4a',
      c: '#cf8254',
      t: '#eaa56c',
      y: '#fdbe53',
    }),
  },
  IRON_AGE: {
    visualEra: 'IRON_AGE',
    styleKey: 'iron_slate_flagstone',
    borderChar: 'N',
    trimChar: 'T',
    baseChar: 'g',
    altChar: 'S',
    highlightChar: 'w',
    jointChar: 'k',
    patternKind: 'slate_flagstone',
    palette: Object.freeze({
      N: '#262b44',
      T: '#52607c',
      g: '#8b9bb4',
      S: '#5a6988',
      w: '#c0cbdc',
      k: '#3f2631',
    }),
  },
  CLASSICAL: {
    visualEra: 'CLASSICAL',
    styleKey: 'classical_marble_paving',
    borderChar: 'S',
    trimChar: 'u',
    baseChar: 'w',
    altChar: 'W',
    highlightChar: 'y',
    jointChar: 'g',
    patternKind: 'marble_slab',
    palette: Object.freeze({
      S: '#5a6988',
      u: '#8c9cb5',
      w: '#c0cbdc',
      W: '#ffffff',
      y: '#fdbe53',
      g: '#8b9bb4',
    }),
  },
  MEDIEVAL: {
    visualEra: 'MEDIEVAL',
    styleKey: 'medieval_dark_cobble',
    borderChar: 'N',
    trimChar: 'K',
    baseChar: 'T',
    altChar: 'S',
    highlightChar: 'g',
    jointChar: 'k',
    patternKind: 'dark_cobble',
    palette: Object.freeze({
      N: '#262b44',
      K: '#3d212d',
      T: '#52607c',
      S: '#5a6988',
      g: '#8b9bb4',
      k: '#3f2631',
    }),
  },
  RENAISSANCE: {
    visualEra: 'RENAISSANCE',
    styleKey: 'renaissance_promenade',
    borderChar: 'k',
    trimChar: 'w',
    baseChar: 'b',
    altChar: 'r',
    highlightChar: 'W',
    jointChar: 'd',
    patternKind: 'renaissance_brick',
    palette: Object.freeze({
      k: '#3f2631',
      w: '#c0cbdc',
      b: '#bd6c4a',
      r: '#c34b35',
      W: '#ffffff',
      d: '#763b36',
    }),
  },
});

export function resolvePathVisualEra(era: CivilizationEra | string | undefined | null): PathVisualEra {
  if (era === 'BRONZE_AGE') return 'BRONZE_AGE';
  if (era === 'IRON_AGE') return 'IRON_AGE';
  if (era === 'CLASSICAL') return 'CLASSICAL';
  if (era === 'MEDIEVAL') return 'MEDIEVAL';
  if (era === 'RENAISSANCE') return 'RENAISSANCE';
  // Eras 7-11 gracefully fall back to the highest authored road style until future art arrives
  if (
    era === 'INDUSTRIAL' ||
    era === 'ELECTRIC' ||
    era === 'MODERN' ||
    era === 'FUTURISTIC' ||
    era === 'INTERPLANETARY'
  ) {
    return 'RENAISSANCE';
  }
  return 'BRONZE_AGE';
}

export interface CompiledColorSpan {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly color: string;
}

export interface PathSpriteMatrixSpec {
  readonly visualEra: PathVisualEra;
  readonly bitmask: PathBitmask;
  readonly sprite: PixelSpriteMatrix;
  readonly spans: readonly CompiledColorSpan[];
}

const ROAD_MIN = 3;
const ROAD_MAX = 12;

function isRoadMaskCell(x: number, y: number, bitmask: PathBitmask): boolean {
  const hasN = (bitmask & PATH_BIT_N) !== 0;
  const hasE = (bitmask & PATH_BIT_E) !== 0;
  const hasS = (bitmask & PATH_BIT_S) !== 0;
  const hasW = (bitmask & PATH_BIT_W) !== 0;

  const inCoreX = x >= ROAD_MIN && x <= ROAD_MAX;
  const inCoreY = y >= ROAD_MIN && y <= ROAD_MAX;

  if (inCoreX && inCoreY) {
    // Softly chamfer ONLY disconnected outer corners so hubs, caps, and outer turns look handcrafted
    const topLeftChamfer = !hasN && !hasW && x === ROAD_MIN && y === ROAD_MIN;
    const topRightChamfer = !hasN && !hasE && x === ROAD_MAX && y === ROAD_MIN;
    const bottomLeftChamfer = !hasS && !hasW && x === ROAD_MIN && y === ROAD_MAX;
    const bottomRightChamfer = !hasS && !hasE && x === ROAD_MAX && y === ROAD_MAX;
    return !(topLeftChamfer || topRightChamfer || bottomLeftChamfer || bottomRightChamfer);
  }
  if (hasN && inCoreX && y < ROAD_MIN) return true;
  if (hasE && inCoreY && x > ROAD_MAX) return true;
  if (hasS && inCoreX && y > ROAD_MAX) return true;
  if (hasW && inCoreY && x < ROAD_MIN) return true;

  // P7.9b: Fill corner quadrants flush/square whenever BOTH adjacent cardinals connect.
  // True inner curbs are carved on top via Row 4 corner notch overlays when the diagonal is empty.
  if (hasN && hasE && x > ROAD_MAX && y < ROAD_MIN) return true;
  if (hasE && hasS && x > ROAD_MAX && y > ROAD_MAX) return true;
  if (hasS && hasW && x < ROAD_MIN && y > ROAD_MAX) return true;
  if (hasW && hasN && x < ROAD_MIN && y < ROAD_MIN) return true;

  return false;
}

function getInteriorTextureChar(
  x: number,
  y: number,
  theme: PathEraThemeSpec
): string {
  switch (theme.patternKind) {
    case 'dirt_pebble': {
      if ((x === 6 && y === 5) || (x === 10 && y === 9) || (x === 5 && y === 11)) {
        return theme.highlightChar;
      }
      if ((x + y * 2) % 5 === 0) return theme.altChar;
      if ((x === 8 && y === 7) || (x === 7 && y === 10)) return theme.jointChar;
      return theme.baseChar;
    }
    case 'slate_flagstone': {
      const row = Math.floor(y / 4);
      const offsetX = (x + row * 2) % 6;
      if (y % 4 === 0 || offsetX === 0) return theme.jointChar;
      if ((x + y) % 7 === 1) return theme.highlightChar;
      return (Math.floor((x + row * 2) / 6) + row) % 2 === 0 ? theme.baseChar : theme.altChar;
    }
    case 'marble_slab': {
      if (x % 4 === 0 || y % 4 === 0) return theme.jointChar;
      if ((x + y) % 6 === 2) return theme.altChar;
      if (x === 6 && y === 6) return theme.highlightChar;
      return theme.baseChar;
    }
    case 'dark_cobble': {
      const stagger = y % 3 === 0 ? 1 : 0;
      if ((x + stagger) % 3 === 0 || y % 3 === 0) return theme.jointChar;
      if ((x + y) % 5 === 1) return theme.highlightChar;
      return (x + y) % 2 === 0 ? theme.baseChar : theme.altChar;
    }
    case 'renaissance_brick': {
      // Dressed stone inner trim near outer edge, warm crimson herringbone brick inside
      const row = Math.floor(y / 2);
      const brickPhase = (x + (row % 2) * 2) % 4;
      if (brickPhase === 0 || y % 2 === 0) return theme.jointChar;
      return (row + Math.floor(x / 4)) % 2 === 0 ? theme.baseChar : theme.altChar;
    }
  }
}

function buildPathMatrix(theme: PathEraThemeSpec, bitmask: PathBitmask): PixelSpriteMatrix {
  const occupied = Array.from({ length: 16 }, (_, y) =>
    Array.from({ length: 16 }, (__, x) => isRoadMaskCell(x, y, bitmask))
  );

  const isCellFilled = (x: number, y: number): boolean => {
    if (x < 0 || x >= 16 || y < 0 || y >= 16) {
      // Clamping out-of-bounds indices wraps connected edges AND connected corner quadrants flush
      // so interior seams & 4-way blocks render zero border/trim pixels across tile boundaries.
      const cx = Math.max(0, Math.min(15, x));
      const cy = Math.max(0, Math.min(15, y));
      return occupied[cy][cx];
    }
    return occupied[y][x];
  };

  const rows: string[] = [];
  for (let y = 0; y < 16; y += 1) {
    let line = '';
    for (let x = 0; x < 16; x += 1) {
      if (!occupied[y][x]) {
        line += '.';
        continue;
      }

      const cardinalEdge =
        !isCellFilled(x, y - 1) ||
        !isCellFilled(x + 1, y) ||
        !isCellFilled(x, y + 1) ||
        !isCellFilled(x - 1, y);

      if (cardinalEdge) {
        line += theme.borderChar;
        continue;
      }

      const diagEdge =
        !isCellFilled(x - 1, y - 1) ||
        !isCellFilled(x + 1, y - 1) ||
        !isCellFilled(x - 1, y + 1) ||
        !isCellFilled(x + 1, y + 1);

      if (diagEdge) {
        line += theme.trimChar;
        continue;
      }

      line += getInteriorTextureChar(x, y, theme);
    }
    rows.push(line);
  }

  return {
    id: `path_${theme.visualEra.toLowerCase()}_m${bitmask}`,
    width: 16,
    height: 16,
    rows,
    reusedTiles: [],
  };
}

function compileHorizontalSpans(
  sprite: PixelSpriteMatrix,
  palette: Readonly<Record<string, string>>
): readonly CompiledColorSpan[] {
  const spans: CompiledColorSpan[] = [];
  for (let y = 0; y < sprite.height; y += 1) {
    const row = sprite.rows[y] ?? '';
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (!ch || ch === '.') {
        x += 1;
        continue;
      }
      const color = palette[ch] ?? TINY_TOWN_PALETTE[ch];
      if (!color) {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) {
        end += 1;
      }
      spans.push({ x, y, w: end - x, color });
      x = end;
    }
  }
  return spans;
}

export interface PathCornerCutoutSpan {
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

export interface PathCornerSpriteSpec {
  readonly visualEra: PathVisualEra;
  readonly cornerBit: PathCornerBit;
  readonly shortLabel: 'NE' | 'SE' | 'SW' | 'NW';
  readonly sprite: PixelSpriteMatrix;
  /** Border & bevel spans drawn over the base road corner */
  readonly curbSpans: readonly CompiledColorSpan[];
  /** Grass cutout spans cleared via clearRect (or painted #84c669 in standalone PixelSprite) */
  readonly cutoutSpans: readonly PathCornerCutoutSpan[];
  /** Combined spans for palette validation */
  readonly spans: readonly CompiledColorSpan[];
}

function buildCornerNotchMatrix(
  theme: PathEraThemeSpec,
  cornerBit: PathCornerBit
): PixelSpriteMatrix {
  const shortLabel =
    cornerBit === PATH_CORNER_NE
      ? 'ne'
      : cornerBit === PATH_CORNER_SE
      ? 'se'
      : cornerBit === PATH_CORNER_SW
      ? 'sw'
      : 'nw';

  const rows: string[] = [];
  for (let y = 0; y < 16; y += 1) {
    let line = '';
    for (let x = 0; x < 16; x += 1) {
      const dx = cornerBit === PATH_CORNER_NE || cornerBit === PATH_CORNER_SE ? 15 - x : x;
      const dy = cornerBit === PATH_CORNER_SE || cornerBit === PATH_CORNER_SW ? 15 - y : y;

      if ((dy === 0 && dx <= 2) || (dy === 1 && dx <= 1) || (dy === 2 && dx === 0)) {
        line += 'G';
      } else if (
        (dx === 3 && (dy === 0 || dy === 1)) ||
        (dx === 2 && (dy === 1 || dy === 2)) ||
        (dx === 1 && (dy === 2 || dy === 3)) ||
        (dx === 0 && dy === 3)
      ) {
        line += theme.borderChar;
      } else if ((dx === 3 && dy === 2) || (dx === 2 && dy === 3)) {
        line += theme.trimChar;
      } else {
        line += '.';
      }
    }
    rows.push(line);
  }

  return {
    id: `path_${theme.visualEra.toLowerCase()}_c_${shortLabel}`,
    width: 16,
    height: 16,
    rows,
    reusedTiles: [],
  };
}

function compileCutoutSpans(sprite: PixelSpriteMatrix): readonly PathCornerCutoutSpan[] {
  const out: PathCornerCutoutSpan[] = [];
  for (let y = 0; y < sprite.height; y += 1) {
    const row = sprite.rows[y] ?? '';
    let x = 0;
    while (x < row.length) {
      if (row[x] !== 'G') {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === 'G') {
        end += 1;
      }
      out.push({ x, y, w: end - x });
      x = end;
    }
  }
  return out;
}

const MATRIX_CACHE = new Map<string, PathSpriteMatrixSpec>();
const CORNER_CACHE = new Map<string, PathCornerSpriteSpec>();

export function getPathSpriteSpec(
  era: CivilizationEra | string | undefined | null,
  bitmask: PathBitmask
): PathSpriteMatrixSpec {
  const visualEra = resolvePathVisualEra(era);
  const key = `${visualEra}:${bitmask}`;
  const cached = MATRIX_CACHE.get(key);
  if (cached) return cached;

  const theme = PATH_ERA_THEMES[visualEra];
  const sprite = buildPathMatrix(theme, bitmask);
  const spans = compileHorizontalSpans(sprite, theme.palette);
  const spec: PathSpriteMatrixSpec = {
    visualEra,
    bitmask,
    sprite,
    spans,
  };
  MATRIX_CACHE.set(key, spec);
  return spec;
}

export function getPathCornerSpriteSpec(
  era: CivilizationEra | string | undefined | null,
  cornerBit: PathCornerBit
): PathCornerSpriteSpec {
  const visualEra = resolvePathVisualEra(era);
  const key = `${visualEra}:c${cornerBit}`;
  const cached = CORNER_CACHE.get(key);
  if (cached) return cached;

  const theme = PATH_ERA_THEMES[visualEra];
  const sprite = buildCornerNotchMatrix(theme, cornerBit);
  const allSpans = compileHorizontalSpans(sprite, theme.palette);
  const grassHex = TINY_TOWN_PALETTE.G;
  const curbSpans = allSpans.filter((s) => s.color !== grassHex);
  const cutoutSpans = compileCutoutSpans(sprite);
  const shortLabel =
    cornerBit === PATH_CORNER_NE
      ? 'NE'
      : cornerBit === PATH_CORNER_SE
      ? 'SE'
      : cornerBit === PATH_CORNER_SW
      ? 'SW'
      : 'NW';

  const spec: PathCornerSpriteSpec = {
    visualEra,
    cornerBit,
    shortLabel,
    sprite,
    curbSpans,
    cutoutSpans,
    spans: allSpans,
  };
  CORNER_CACHE.set(key, spec);
  return spec;
}

export function getPathSpriteMatrix(
  era: CivilizationEra | string | undefined | null,
  bitmask: PathBitmask = 10
): PixelSpriteMatrix {
  return getPathSpriteSpec(era, bitmask).sprite;
}

export function getAllPathSpritesForEra(
  era: CivilizationEra | string | undefined | null
): readonly PathSpriteMatrixSpec[] {
  return PATH_BITMASK_VARIANTS.map((v) => getPathSpriteSpec(era, v.bitmask));
}

export function getAllPathCornerSpritesForEra(
  era: CivilizationEra | string | undefined | null
): readonly PathCornerSpriteSpec[] {
  return PATH_CORNER_VARIANTS.map((v) => getPathCornerSpriteSpec(era, v.bit));
}
