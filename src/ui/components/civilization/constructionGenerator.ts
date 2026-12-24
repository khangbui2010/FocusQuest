import {
  getSpritePalette,
  getV2CharToV3TokenMap,
  PixelSpriteMatrix,
  SpritePaletteMode,
  V3_TRANSPARENT_TOKEN,
} from './spriteData.ts';

export interface StageProfileConfig {
  /** Bottom-up fraction of active opaque height revealed at stages [0, 1, 2, 3]. */
  readonly revealRatios: readonly [number, number, number, number];
  /** Row-snap window around the nominal cut line to prefer stronger horizontal masonry edges. */
  readonly snapWindowRows: number;
  /** Fraction of active opaque height anchored at bottom when pruning floating overhang pixels. */
  readonly anchorFraction: number;
  /** Height fraction of corner stakes in stage 0 (_c0). */
  readonly stage0StakeHeightRatio: number;
  /** Height fraction of scaffolding frame in stage 1 (_c1). */
  readonly stage1ScaffoldHeightRatio: number;
  /** Bottom start fraction of upper scaffolding in stage 2 (_c2). */
  readonly stage2ScaffoldBaseRatio: number;
  /** Max ladder height in finishing stage 3 (_c3). */
  readonly stage3LadderHeight: number;
  /** Whether to draw corner canvas tarp bundle in finishing stage 3 (_c3). */
  readonly stage3ShowCornerTarp: boolean;
  /** Whether to draw 1px dark outline joints ('k') on poles/planks. */
  readonly useDarkJointOutlines: boolean;
}

export interface ConstructionGeneratorPalette {
  readonly outline: string;
  readonly darkWood: string;
  readonly midWood: string;
  readonly lightWood: string;
  readonly plankHighlight: string;
  readonly stoneDark: string;
  readonly stoneMid: string;
  readonly tarpLight: string;
  readonly tarpShade: string;
}

export interface ConstructionGeneratorConfig {
  /** Sprites at or below this width AND height use the simplified 1x1 compact profile. */
  readonly compactMaxPx: number;
  /** Max fraction of base opaque pixels any overlay may cover on stage 3 (_c3). */
  readonly maxStage3OverlayFraction: number;
  readonly palette: ConstructionGeneratorPalette;
  readonly standard: StageProfileConfig;
  readonly compact1x1: StageProfileConfig;
}

export const DEFAULT_CONSTRUCTION_GENERATOR_CONFIG: ConstructionGeneratorConfig = Object.freeze({
  compactMaxPx: 16,
  maxStage3OverlayFraction: 0.16,
  palette: Object.freeze({
    outline: 'k',
    darkWood: 'd',
    midWood: 'b',
    lightWood: 'c',
    plankHighlight: 't',
    stoneDark: 'S',
    stoneMid: 'g',
    tarpLight: 's',
    tarpShade: 'p',
  }),
  standard: Object.freeze({
    revealRatios: [0.14, 0.42, 0.76, 1.0] as const,
    snapWindowRows: 2,
    anchorFraction: 0.25,
    stage0StakeHeightRatio: 0.48,
    stage1ScaffoldHeightRatio: 0.76,
    stage2ScaffoldBaseRatio: 0.44,
    stage3LadderHeight: 10,
    stage3ShowCornerTarp: true,
    useDarkJointOutlines: true,
  }),
  compact1x1: Object.freeze({
    revealRatios: [0.20, 0.48, 0.78, 1.0] as const,
    snapWindowRows: 1,
    anchorFraction: 0.28,
    stage0StakeHeightRatio: 0.44,
    stage1ScaffoldHeightRatio: 0.75,
    stage2ScaffoldBaseRatio: 0.45,
    stage3LadderHeight: 5,
    stage3ShowCornerTarp: false,
    useDarkJointOutlines: false,
  }),
});

const V2_CONSTRUCTION_PALETTE: ConstructionGeneratorPalette = Object.freeze({
  outline: 'k',
  darkWood: 'd',
  midWood: 'b',
  lightWood: 'c',
  plankHighlight: 't',
  stoneDark: 'Z',
  stoneMid: 'g',
  tarpLight: 's',
  tarpShade: 'p',
});

const V2_TO_V3_TOK = getV2CharToV3TokenMap();

const V3_CONSTRUCTION_PALETTE: ConstructionGeneratorPalette = Object.freeze({
  outline: V2_TO_V3_TOK.k,
  darkWood: V2_TO_V3_TOK.d,
  midWood: V2_TO_V3_TOK.b,
  lightWood: V2_TO_V3_TOK.c,
  plankHighlight: V2_TO_V3_TOK.t,
  stoneDark: V2_TO_V3_TOK.Z,
  stoneMid: V2_TO_V3_TOK.g,
  tarpLight: V2_TO_V3_TOK.s,
  tarpShade: V2_TO_V3_TOK.p,
});

function paletteModeOf(palette: ConstructionGeneratorPalette): SpritePaletteMode {
  if (palette.stoneDark.length === 2) return 'indexed-v3';
  return palette.stoneDark === 'Z' ? 'v2' : 'tiny_town';
}

function emptyTokenFor(paletteMode: SpritePaletteMode): string {
  return paletteMode === 'indexed-v3' ? V3_TRANSPARENT_TOKEN : '.';
}

function readBaseToken(
  baseRows: readonly string[] | undefined,
  x: number,
  y: number,
  paletteMode: SpritePaletteMode
): string {
  const row = baseRows?.[y];
  if (!row || x < 0) return emptyTokenFor(paletteMode);
  if (paletteMode === 'indexed-v3') {
    const off = x * 2;
    return off + 2 <= row.length ? row.slice(off, off + 2) : V3_TRANSPARENT_TOKEN;
  }
  return row[x] ?? '.';
}

export interface GenerateConstructionOptions {
  readonly footprint?: { readonly width: number; readonly height: number };
  readonly config?: ConstructionGeneratorConfig;
}

interface OpaqueBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly activeWidth: number;
  readonly activeHeight: number;
  readonly totalOpaque: number;
  readonly rowCounts: readonly number[];
  readonly rowMinX: readonly number[];
  readonly rowMaxX: readonly number[];
}

function assertPaletteKey(key: string, paletteMode: SpritePaletteMode = 'tiny_town'): string {
  if (paletteMode === 'indexed-v3') {
    if (key === V3_TRANSPARENT_TOKEN || /^[0-9a-f]{2}$/.test(key)) return key;
    return V3_CONSTRUCTION_PALETTE.midWood;
  }
  const palette = getSpritePalette(paletteMode);
  if (key === '.' || palette[key]) {
    return key;
  }
  return 'b';
}

function analyzeOpaqueBounds(matrix: PixelSpriteMatrix): OpaqueBounds | null {
  const { width, height, rows } = matrix;
  const paletteMode: SpritePaletteMode = matrix.palette ?? 'tiny_town';
  const emptyTok = emptyTokenFor(paletteMode);
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let totalOpaque = 0;

  const rowCounts: number[] = new Array(height).fill(0);
  const rowMinX: number[] = new Array(height).fill(width);
  const rowMaxX: number[] = new Array(height).fill(-1);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = readBaseToken(rows, x, y, paletteMode);
      if (ch !== emptyTok) {
        totalOpaque++;
        rowCounts[y]++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < rowMinX[y]) rowMinX[y] = x;
        if (x > rowMaxX[y]) rowMaxX[y] = x;
      }
    }
  }

  if (totalOpaque === 0 || maxX < minX || maxY < minY) {
    return null;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    activeWidth: maxX - minX + 1,
    activeHeight: maxY - minY + 1,
    totalOpaque,
    rowCounts,
    rowMinX,
    rowMaxX,
  };
}

function createEmptyGrid(width: number, height: number, emptyTok = '.'): string[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => emptyTok));
}

function setPixel(
  grid: string[][],
  x: number,
  y: number,
  ch: string,
  overwriteBase = true,
  baseRows?: readonly string[],
  paletteMode: SpritePaletteMode = 'tiny_town'
): void {
  const height = grid.length;
  const width = height > 0 ? grid[0].length : 0;
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  const effectiveMode: SpritePaletteMode = ch.length === 2 ? 'indexed-v3' : paletteMode;
  const emptyTok = emptyTokenFor(effectiveMode);
  if (!overwriteBase && baseRows && readBaseToken(baseRows, x, y, effectiveMode) !== emptyTok) return;
  if (!overwriteBase && grid[y][x] !== emptyTok) return;
  grid[y][x] = assertPaletteKey(ch, effectiveMode);
}

function computeCutRows(
  bounds: OpaqueBounds,
  profile: StageProfileConfig
): [number, number, number, number] {
  const { minY, maxY, activeHeight, rowCounts } = bounds;
  const ratios = profile.revealRatios;
  const cuts: [number, number, number, number] = [maxY, maxY, maxY, minY];

  // Stage 3 always reveals the complete vertical range [minY..maxY]
  cuts[3] = minY;

  for (let s = 0; s < 3; s++) {
    const targetReveal = Math.max(1, Math.round(activeHeight * ratios[s]));
    const nominalCutY = Math.max(minY, Math.min(maxY, maxY - targetReveal + 1));

    // Preserve room so earlier stages reveal strictly fewer rows than later stages when height permits
    const maxAllowedCut = s === 0 ? maxY : Math.min(maxY, cuts[s - 1] - 1);
    const minAllowedCut = minY + (3 - s);

    if (minAllowedCut > maxAllowedCut) {
      cuts[s] = Math.max(minY, Math.min(maxAllowedCut, nominalCutY));
      continue;
    }

    const lo = Math.max(minAllowedCut, nominalCutY - profile.snapWindowRows);
    const hi = Math.min(maxAllowedCut, nominalCutY + profile.snapWindowRows);

    let bestY = Math.max(lo, Math.min(hi, nominalCutY));
    let bestScore = -1;
    for (let y = lo; y <= hi; y++) {
      // Prefer rows with higher opaque pixel continuity and closer to nominalCutY
      const continuity = rowCounts[y] ?? 0;
      const distPenalty = Math.abs(y - nominalCutY) * 0.5;
      const score = continuity - distPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestY = y;
      }
    }
    cuts[s] = bestY;
  }

  return cuts;
}

function copyRevealedAndPruneOverhangs(
  matrix: PixelSpriteMatrix,
  bounds: OpaqueBounds,
  cutY: number,
  anchorFraction: number
): string[][] {
  const { width, height, rows } = matrix;
  const paletteMode: SpritePaletteMode = matrix.palette ?? 'tiny_town';
  const emptyTok = emptyTokenFor(paletteMode);
  const grid = createEmptyGrid(width, height, emptyTok);

  for (let y = cutY; y <= bounds.maxY; y++) {
    for (let x = 0; x < width; x++) {
      const tok = readBaseToken(rows, x, y, paletteMode);
      if (tok !== emptyTok) {
        grid[y][x] = tok;
      }
    }
  }

  // Prune floating disconnected pieces inside [cutY..maxY] that have no path to the bottom anchor zone
  const anchorDepth = Math.max(1, Math.floor(bounds.activeHeight * anchorFraction));
  const anchorTopY = Math.max(cutY, bounds.maxY - anchorDepth + 1);
  const visited: boolean[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => false)
  );
  const queue: Array<[number, number]> = [];

  for (let y = anchorTopY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      if (grid[y][x] !== emptyTok) {
        visited[y][x] = true;
        queue.push([x, y]);
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && nx < width && ny >= cutY && ny <= bounds.maxY) {
          if (!visited[ny][nx] && grid[ny][nx] !== emptyTok) {
            visited[ny][nx] = true;
            queue.push([nx, ny]);
          }
        }
      }
    }
  }

  for (let y = cutY; y <= bounds.maxY; y++) {
    for (let x = 0; x < width; x++) {
      if (grid[y][x] !== emptyTok && !visited[y][x]) {
        grid[y][x] = emptyTok;
      }
    }
  }

  return grid;
}

function getHorizontalSpanAtBand(
  bounds: OpaqueBounds,
  fromY: number,
  toY: number
): { leftX: number; rightX: number } {
  let leftX = bounds.maxX;
  let rightX = bounds.minX;
  let found = false;
  for (let y = Math.max(bounds.minY, fromY); y <= Math.min(bounds.maxY, toY); y++) {
    if (bounds.rowCounts[y] > 0) {
      found = true;
      if (bounds.rowMinX[y] < leftX) leftX = bounds.rowMinX[y];
      if (bounds.rowMaxX[y] > rightX) rightX = bounds.rowMaxX[y];
    }
  }
  if (!found) {
    return { leftX: bounds.minX, rightX: bounds.maxX };
  }
  return { leftX, rightX };
}

function drawFoundationBed(
  grid: string[][],
  baseRows: readonly string[],
  bounds: OpaqueBounds,
  palette: ConstructionGeneratorPalette,
  isCompact: boolean
): void {
  const { leftX, rightX } = getHorizontalSpanAtBand(
    bounds,
    Math.max(bounds.minY, bounds.maxY - 2),
    bounds.maxY
  );
  const padLeft = Math.max(0, leftX - (isCompact ? 0 : 1));
  const padRight = Math.min(grid[0].length - 1, rightX + (isCompact ? 0 : 1));
  const groundY = bounds.maxY;

  const paletteMode = paletteModeOf(palette);
  const emptyTok = emptyTokenFor(paletteMode);
  for (let x = padLeft; x <= padRight; x++) {
    // Only fill transparent cells or outer corners so real base pixels stay preserved
    if (readBaseToken(baseRows, x, groundY, paletteMode) === emptyTok && grid[groundY][x] === emptyTok) {
      const pattern = (x + groundY) % 4;
      const ch =
        pattern === 0
          ? palette.stoneDark
          : pattern === 2
            ? palette.stoneMid
            : palette.darkWood;
      setPixel(grid, x, groundY, ch, true, baseRows, paletteMode);
    }
  }

  if (!isCompact && groundY - 1 >= bounds.minY) {
    for (let x = padLeft + 1; x <= padRight - 1; x += 2) {
      if (readBaseToken(baseRows, x, groundY - 1, paletteMode) === emptyTok && grid[groundY - 1][x] === emptyTok) {
        setPixel(grid, x, groundY - 1, (x % 4 === 0 ? palette.midWood : palette.stoneDark), true, baseRows, paletteMode);
      }
    }
  }
}

function drawVerticalPole(
  grid: string[][],
  x: number,
  topY: number,
  bottomY: number,
  palette: ConstructionGeneratorPalette,
  useDarkOutlines: boolean,
  overwriteBase: boolean,
  baseRows: readonly string[]
): void {
  const paletteMode = paletteModeOf(palette);
  for (let y = topY; y <= bottomY; y++) {
    const isJoint = y === topY || y === bottomY || (y - topY) % 6 === 0;
    const ch =
      useDarkOutlines && (y === topY || y === bottomY)
        ? palette.outline
        : isJoint
          ? palette.darkWood
          : palette.midWood;
    setPixel(grid, x, y, ch, overwriteBase, baseRows, paletteMode);
  }
}

function drawHorizontalPlank(
  grid: string[][],
  leftX: number,
  rightX: number,
  y: number,
  palette: ConstructionGeneratorPalette,
  useDarkOutlines: boolean,
  overwriteEveryNth = 1,
  baseRows?: readonly string[]
): void {
  const paletteMode = paletteModeOf(palette);
  const emptyTok = emptyTokenFor(paletteMode);
  for (let x = leftX; x <= rightX; x++) {
    if (
      overwriteEveryNth > 1 &&
      readBaseToken(baseRows, x, y, paletteMode) !== emptyTok &&
      (x - leftX) % overwriteEveryNth !== 0
    ) {
      continue;
    }
    const isEnd = x === leftX || x === rightX;
    const ch =
      useDarkOutlines && isEnd
        ? palette.outline
        : (x - leftX) % 3 === 1
          ? palette.plankHighlight
          : palette.lightWood;
    setPixel(grid, x, y, ch, true, baseRows, paletteMode);
  }
}

function drawStage0Overlay(
  grid: string[][],
  baseRows: readonly string[],
  bounds: OpaqueBounds,
  cutY: number,
  profile: StageProfileConfig,
  palette: ConstructionGeneratorPalette,
  isCompact: boolean
): void {
  drawFoundationBed(grid, baseRows, bounds, palette, isCompact);

  const { leftX, rightX } = getHorizontalSpanAtBand(bounds, cutY, bounds.maxY);
  const spanWidth = rightX - leftX + 1;
  const stakeHeight = Math.max(4, Math.round(bounds.activeHeight * profile.stage0StakeHeightRatio));
  const topStakeY = Math.max(bounds.minY, bounds.maxY - stakeHeight + 1);

  const stakeXs: number[] = [];
  const leftPost = Math.max(0, leftX);
  const rightPost = Math.min(grid[0].length - 1, rightX);
  stakeXs.push(leftPost);
  if (rightPost - leftPost >= 4) {
    stakeXs.push(rightPost);
  }
  if (!isCompact && spanWidth >= 20) {
    stakeXs.push(Math.floor((leftPost + rightPost) / 2));
  }

  for (const sx of stakeXs) {
    drawVerticalPole(
      grid,
      sx,
      topStakeY,
      bounds.maxY,
      palette,
      profile.useDarkJointOutlines,
      true,
      baseRows
    );
  }

  // Thin timber guideline connecting stakes cleanly above revealed base
  const guideY = Math.max(topStakeY + 1, Math.min(cutY - 1, bounds.maxY - 2));
  if (guideY >= bounds.minY && rightPost - leftPost >= 4) {
    for (let x = leftPost + 1; x < rightPost; x++) {
      if ((x - leftPost) % (isCompact ? 2 : 1) === 0 || x % 4 !== 0) {
        if (grid[guideY][x] === '.' || guideY < cutY) {
          setPixel(
            grid,
            x,
            guideY,
            x % 2 === 0 ? palette.lightWood : palette.plankHighlight,
            false,
            baseRows
          );
        }
      }
    }
  }
}

function drawStage1Overlay(
  grid: string[][],
  baseRows: readonly string[],
  bounds: OpaqueBounds,
  cutY: number,
  profile: StageProfileConfig,
  palette: ConstructionGeneratorPalette,
  isCompact: boolean
): void {
  drawFoundationBed(grid, baseRows, bounds, palette, isCompact);

  const scaffoldHeight = Math.max(
    6,
    Math.round(bounds.activeHeight * profile.stage1ScaffoldHeightRatio)
  );
  const topY = Math.max(bounds.minY, bounds.maxY - scaffoldHeight + 1);
  const span = getHorizontalSpanAtBand(bounds, topY, bounds.maxY);

  const leftPoleX = Math.max(0, Math.min(bounds.minX, span.leftX));
  const rightPoleX = Math.min(grid[0].length - 1, Math.max(bounds.maxX, span.rightX));

  drawVerticalPole(
    grid,
    leftPoleX,
    topY,
    bounds.maxY,
    palette,
    profile.useDarkJointOutlines,
    true,
    baseRows
  );
  if (rightPoleX - leftPoleX >= 4) {
    drawVerticalPole(
      grid,
      rightPoleX,
      topY,
      bounds.maxY,
      palette,
      profile.useDarkJointOutlines,
      true,
      baseRows
    );
  }

  if (!isCompact && rightPoleX - leftPoleX >= 22) {
    const midX = Math.floor((leftPoleX + rightPoleX) / 2);
    drawVerticalPole(
      grid,
      midX,
      topY + 1,
      Math.max(topY + 1, cutY),
      palette,
      false,
      false,
      baseRows
    );
  }

  // Scaffold deck plank right above/at the masonry cut line
  const deckY = Math.max(topY + 1, Math.min(bounds.maxY - 1, cutY));
  drawHorizontalPlank(
    grid,
    leftPoleX,
    rightPoleX,
    deckY,
    palette,
    profile.useDarkJointOutlines,
    isCompact ? 2 : 1,
    baseRows
  );

  // Upper tie-beam above built walls
  if (cutY - topY >= 4) {
    const upperBeamY = topY + Math.floor((cutY - topY) * 0.45);
    drawHorizontalPlank(
      grid,
      leftPoleX,
      rightPoleX,
      upperBeamY,
      palette,
      profile.useDarkJointOutlines,
      1,
      baseRows
    );

    // Subtle timber diagonal brace in empty air between upper beam and deck
    const spanLen = rightPoleX - leftPoleX;
    if (!isCompact && spanLen >= 10) {
      const steps = Math.min(4, deckY - upperBeamY - 1);
      for (let i = 1; i <= steps; i++) {
        setPixel(grid, leftPoleX + i, upperBeamY + i, palette.darkWood, false, baseRows);
        setPixel(grid, rightPoleX - i, upperBeamY + i, palette.darkWood, false, baseRows);
      }
    }
  }
}

function drawStage2Overlay(
  grid: string[][],
  baseRows: readonly string[],
  bounds: OpaqueBounds,
  cutY: number,
  profile: StageProfileConfig,
  palette: ConstructionGeneratorPalette,
  isCompact: boolean
): void {
  const scaffoldBottomY = Math.max(
    cutY + 2,
    Math.min(bounds.maxY - 1, bounds.maxY - Math.round(bounds.activeHeight * profile.stage2ScaffoldBaseRatio))
  );
  const topY = bounds.minY;
  const upperSpan = getHorizontalSpanAtBand(bounds, cutY, scaffoldBottomY);
  const leftPoleX = Math.max(0, upperSpan.leftX);
  const rightPoleX = Math.min(grid[0].length - 1, upperSpan.rightX);

  drawVerticalPole(
    grid,
    leftPoleX,
    topY,
    scaffoldBottomY,
    palette,
    profile.useDarkJointOutlines,
    true,
    baseRows
  );
  if (rightPoleX - leftPoleX >= 4) {
    drawVerticalPole(
      grid,
      rightPoleX,
      topY,
      scaffoldBottomY,
      palette,
      profile.useDarkJointOutlines,
      true,
      baseRows
    );
  }

  // Primary upper scaffold platform near cutY
  const platformY = Math.max(topY + 1, Math.min(scaffoldBottomY - 1, cutY));
  drawHorizontalPlank(
    grid,
    leftPoleX,
    rightPoleX,
    platformY,
    palette,
    profile.useDarkJointOutlines,
    isCompact ? 2 : 2,
    baseRows
  );

  // Top guardrail plank in upper margin
  if (platformY - topY >= 3) {
    const railY = topY + 1;
    drawHorizontalPlank(
      grid,
      leftPoleX,
      rightPoleX,
      railY,
      palette,
      profile.useDarkJointOutlines,
      2,
      baseRows
    );
  }
}

function drawStage3Overlay(
  grid: string[][],
  baseRows: readonly string[],
  bounds: OpaqueBounds,
  profile: StageProfileConfig,
  palette: ConstructionGeneratorPalette,
  isCompact: boolean
): void {
  const width = grid[0].length;
  // Compact finishing ladder on the right flank (or left if right sits flush on edge)
  const ladderH = Math.min(profile.stage3LadderHeight, Math.max(4, bounds.activeHeight - 2));
  const bottomY = bounds.maxY;
  const topY = Math.max(bounds.minY, bottomY - ladderH + 1);

  const canPlaceRightOutside = bounds.maxX + 2 < width;
  const rightEdgeSpan = getHorizontalSpanAtBand(bounds, topY, bottomY);
  const ladderLeftX = canPlaceRightOutside
    ? bounds.maxX
    : Math.max(bounds.minX, rightEdgeSpan.rightX - 2);
  const ladderRightX = Math.min(width - 1, ladderLeftX + 2);

  if (ladderRightX - ladderLeftX === 2) {
    drawVerticalPole(grid, ladderLeftX, topY, bottomY, palette, false, true, baseRows);
    drawVerticalPole(grid, ladderRightX, topY, bottomY, palette, false, true, baseRows);
    for (let y = topY + 1; y < bottomY; y += 2) {
      setPixel(grid, ladderLeftX + 1, y, palette.plankHighlight, true, baseRows);
    }
  } else {
    // Ultra-narrow fallback: 1px pole with alternating rungs
    const x = Math.min(width - 1, rightEdgeSpan.rightX);
    for (let y = topY; y <= bottomY; y++) {
      setPixel(
        grid,
        x,
        y,
        (y - topY) % 2 === 0 ? palette.plankHighlight : palette.darkWood,
        true,
        baseRows
      );
    }
  }

  // Small folded canvas tarp / crate bundle on opposite corner for standard (>=32px) buildings
  if (profile.stage3ShowCornerTarp && !isCompact && bounds.activeWidth >= 14) {
    const tarpX = Math.max(0, bounds.minX);
    const tarpY = bounds.maxY;
    const tarpCoords: Array<[number, number, string]> = [
      [tarpX, tarpY - 1, palette.outline],
      [tarpX + 1, tarpY - 1, palette.tarpLight],
      [tarpX + 2, tarpY - 1, palette.tarpShade],
      [tarpX, tarpY, palette.tarpShade],
      [tarpX + 1, tarpY, palette.tarpLight],
      [tarpX + 2, tarpY, palette.darkWood],
    ];
    for (const [tx, ty, tch] of tarpCoords) {
      setPixel(grid, tx, ty, tch, true, baseRows);
    }
  }
}

function countPreservedPixels(
  grid: string[][],
  baseRows: readonly string[],
  paletteMode: SpritePaletteMode
): number {
  const emptyTok = emptyTokenFor(paletteMode);
  let count = 0;
  for (let y = 0; y < baseRows.length; y++) {
    const gRow = grid[y];
    for (let x = 0; x < gRow.length; x++) {
      const tok = readBaseToken(baseRows, x, y, paletteMode);
      if (tok !== emptyTok && gRow[x] === tok) {
        count++;
      }
    }
  }
  return count;
}

function gridDiffersFrom(grid: string[][], otherRows: readonly string[]): boolean {
  for (let y = 0; y < grid.length; y++) {
    if (grid[y].join('') !== otherRows[y]) return true;
  }
  return false;
}

/**
 * Ensures stage[i] preserves strictly more unmodified base opaque pixels than stage[i-1],
 * restoring base pixels underneath overlay elements if an unusual sprite shape caused overlap.
 */
function enforceMonotonicPreservation(
  grids: [string[][], string[][], string[][], string[][]],
  baseRows: readonly string[],
  bounds: OpaqueBounds,
  maxStage3OverlayFraction: number,
  paletteMode: SpritePaletteMode,
  fallbackMarkerTok: string
): void {
  const emptyTok = emptyTokenFor(paletteMode);
  let prevPreserved = -1;

  for (let s = 0; s < 4; s++) {
    const grid = grids[s];
    let preserved = countPreservedPixels(grid, baseRows, paletteMode);
    const minRequired =
      s === 3
        ? Math.max(
            prevPreserved + 1,
            Math.ceil(bounds.totalOpaque * (1 - maxStage3OverlayFraction))
          )
        : prevPreserved + 1;

    if (preserved < minRequired) {
      // Restore base opaque pixels overwritten by scaffolding from bottom-left upward
      for (let y = bounds.maxY; y >= bounds.minY && preserved < minRequired; y--) {
        for (let x = bounds.minX; x <= bounds.maxX && preserved < minRequired; x++) {
          const baseCh = readBaseToken(baseRows, x, y, paletteMode);
          if (baseCh !== emptyTok && grid[y][x] !== baseCh) {
            grid[y][x] = baseCh;
            preserved++;
          }
        }
      }
    }

    // Also guarantee stage 3 never collapses back to being identical to the finished sprite
    if (s === 3 && !gridDiffersFrom(grid, baseRows)) {
      const markerY = bounds.maxY;
      const markerX =
        bounds.maxX + 1 < grid[0].length
          ? bounds.maxX + 1
          : Math.max(0, bounds.minX - 1);
      grid[markerY][markerX] = fallbackMarkerTok;
    }

    prevPreserved = preserved;
  }
}

/**
 * Generates 4 deterministic construction stage sprites (`_construction_0..3`)
 * directly from a finished building's PixelSpriteMatrix.
 */
export function generateConstructionStages(
  matrix: PixelSpriteMatrix,
  opts: GenerateConstructionOptions = {}
): readonly [PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix, PixelSpriteMatrix] {
  const config = opts.config ?? DEFAULT_CONSTRUCTION_GENERATOR_CONFIG;
  const paletteMode: SpritePaletteMode = matrix.palette ?? 'tiny_town';
  const palette =
    opts.config?.palette ??
    (paletteMode === 'indexed-v3'
      ? V3_CONSTRUCTION_PALETTE
      : paletteMode === 'v2'
        ? V2_CONSTRUCTION_PALETTE
        : config.palette);
  const emptyTok = emptyTokenFor(paletteMode);
  const isCompact =
    matrix.width <= config.compactMaxPx && matrix.height <= config.compactMaxPx;
  const profile = isCompact ? config.compact1x1 : config.standard;
  const bounds = analyzeOpaqueBounds(matrix);

  const extraMeta = {
    ...(matrix.overflowTop !== undefined ? { overflowTop: matrix.overflowTop } : {}),
    ...(matrix.palette !== undefined ? { palette: matrix.palette } : {}),
    ...(matrix.paletteId !== undefined ? { paletteId: matrix.paletteId } : {}),
  };

  if (!bounds) {
    const fallbackBounds: OpaqueBounds = {
      minX: 1,
      maxX: Math.max(1, matrix.width - 2),
      minY: 1,
      maxY: Math.max(1, matrix.height - 2),
      activeWidth: Math.max(1, matrix.width - 2),
      activeHeight: Math.max(1, matrix.height - 2),
      totalOpaque: 0,
      rowCounts: new Array(matrix.height).fill(0),
      rowMinX: new Array(matrix.height).fill(1),
      rowMaxX: new Array(matrix.height).fill(Math.max(1, matrix.width - 2)),
    };
    const grids: [string[][], string[][], string[][], string[][]] = [
      createEmptyGrid(matrix.width, matrix.height, emptyTok),
      createEmptyGrid(matrix.width, matrix.height, emptyTok),
      createEmptyGrid(matrix.width, matrix.height, emptyTok),
      createEmptyGrid(matrix.width, matrix.height, emptyTok),
    ];
    drawStage0Overlay(grids[0], matrix.rows, fallbackBounds, fallbackBounds.maxY, profile, palette, isCompact);
    drawStage1Overlay(grids[1], matrix.rows, fallbackBounds, fallbackBounds.maxY, profile, palette, isCompact);
    drawStage2Overlay(grids[2], matrix.rows, fallbackBounds, fallbackBounds.minY, profile, palette, isCompact);
    drawStage3Overlay(grids[3], matrix.rows, fallbackBounds, profile, palette, isCompact);
    return grids.map((grid, idx) => ({
      id: `${matrix.id}_construction_${idx}`,
      width: matrix.width,
      height: matrix.height,
      ...extraMeta,
      rows: grid.map((r) => r.join('')),
      reusedTiles: [],
    })) as unknown as readonly [
      PixelSpriteMatrix,
      PixelSpriteMatrix,
      PixelSpriteMatrix,
      PixelSpriteMatrix,
    ];
  }

  const cuts = computeCutRows(bounds, profile);

  const grids: [string[][], string[][], string[][], string[][]] = [
    copyRevealedAndPruneOverhangs(matrix, bounds, cuts[0], profile.anchorFraction),
    copyRevealedAndPruneOverhangs(matrix, bounds, cuts[1], profile.anchorFraction),
    copyRevealedAndPruneOverhangs(matrix, bounds, cuts[2], profile.anchorFraction),
    copyRevealedAndPruneOverhangs(matrix, bounds, cuts[3], profile.anchorFraction),
  ];

  drawStage0Overlay(grids[0], matrix.rows, bounds, cuts[0], profile, palette, isCompact);
  drawStage1Overlay(grids[1], matrix.rows, bounds, cuts[1], profile, palette, isCompact);
  drawStage2Overlay(grids[2], matrix.rows, bounds, cuts[2], profile, palette, isCompact);
  drawStage3Overlay(grids[3], matrix.rows, bounds, profile, palette, isCompact);

  enforceMonotonicPreservation(
    grids,
    matrix.rows,
    bounds,
    config.maxStage3OverlayFraction,
    paletteMode,
    palette.midWood
  );

  return grids.map((grid, idx) => ({
    id: `${matrix.id}_construction_${idx}`,
    width: matrix.width,
    height: matrix.height,
    ...extraMeta,
    rows: grid.map((r) => r.join('')),
    reusedTiles: [],
  })) as unknown as readonly [
    PixelSpriteMatrix,
    PixelSpriteMatrix,
    PixelSpriteMatrix,
    PixelSpriteMatrix,
  ];
}
