/**
 * Pure Inventory, Shop Purchase & Batch Placement Helpers (P7.8a).
 * Shared between CivilizationCoordinator (background authority) and
 * extensionClient.ts (browser preview simulator) to prevent drift.
 */

import {
  BuildingDefinition,
  BuildingInstance,
  CivilizationEra,
  InventoryItemStack,
  PATH_ITEM_ID,
  PathTileRecord,
} from './buildingTypes.ts';
import { getBuildingPlacementLimit } from './buildingUpgrade.ts';
import { getInventoryCountByDefinition } from './civilizationState.ts';
import { getPathUnitCost, isPathEraUnlocked } from './pathPricing.ts';
import { GridCoordinate } from './types.ts';

export const MAX_PURCHASE_BATCH_SIZE = 20;
export const MAX_CONFIRM_PLACEMENTS_BATCH_SIZE = 20;
export const MAX_PATH_PURCHASE_BATCH_SIZE = 200;
export const MAX_CONFIRM_PATHS_BATCH_SIZE = 500;
export const MAX_PROCESSED_CLIENT_TX_IDS = 20;

export function isValidClientTxId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length >= 1 &&
    value.length <= 64
  );
}

export function hasProcessedClientTxId(
  processedIds: readonly string[] | undefined | null,
  clientTxId: string
): boolean {
  return Array.isArray(processedIds) && processedIds.includes(clientTxId);
}

export function recordClientTxId(
  existing: readonly string[] | undefined | null,
  clientTxId: string
): readonly string[] {
  const prev = Array.isArray(existing) ? existing.filter((id) => id !== clientTxId) : [];
  const appended = [...prev, clientTxId];
  return appended.length > MAX_PROCESSED_CLIENT_TX_IDS
    ? appended.slice(appended.length - MAX_PROCESSED_CLIENT_TX_IDS)
    : appended;
}

export function countInventoryUnitsTotal(
  inventory: readonly InventoryItemStack[] | undefined | null
): number {
  if (!Array.isArray(inventory) || inventory.length === 0) {
    return 0;
  }
  let total = 0;
  for (const stack of inventory) {
    if (stack && Array.isArray(stack.paidUnitCoins)) {
      total += stack.paidUnitCoins.length;
    }
  }
  return total;
}

export interface OwnershipLimitCheckResult {
  readonly limit: number | null;
  readonly placedCount: number;
  readonly inventoryCount: number;
  readonly ownedCount: number;
  readonly remaining: number | null;
}

export function getOwnershipLimitCheck(
  definition: Pick<BuildingDefinition, 'id' | 'category' | 'buildLimitByEra' | 'unlockEra'> & {
    readonly era?: CivilizationEra;
  },
  buildings: readonly BuildingInstance[] | undefined | null,
  inventory: readonly InventoryItemStack[] | undefined | null,
  era: CivilizationEra
): OwnershipLimitCheckResult {
  const limit = getBuildingPlacementLimit(definition, era);
  const placedCount = Array.isArray(buildings)
    ? buildings.filter((b) => b.definitionId === definition.id).length
    : 0;
  const inventoryCount = getInventoryCountByDefinition(inventory, definition.id);
  const ownedCount = placedCount + inventoryCount;
  const remaining = limit === null ? null : Math.max(0, limit - ownedCount);
  return {
    limit,
    placedCount,
    inventoryCount,
    ownedCount,
    remaining,
  };
}

function resolveExistingStackUnitEras(stack: InventoryItemStack): CivilizationEra[] {
  if (Array.isArray(stack.unitEras) && stack.unitEras.length === stack.paidUnitCoins.length) {
    return [...stack.unitEras];
  }
  return Array.from({ length: stack.paidUnitCoins.length }, () => stack.purchasedEra);
}

export function addItemsToInventory(
  inventory: readonly InventoryItemStack[] | undefined | null,
  params: {
    readonly definitionId: string;
    readonly era: CivilizationEra;
    readonly startLevel: number;
    readonly unitCoins: readonly number[];
    readonly unitEras?: readonly CivilizationEra[];
    readonly now: number;
  }
): InventoryItemStack[] {
  const safeInventory = Array.isArray(inventory) ? inventory : [];
  if (params.unitCoins.length === 0) {
    return safeInventory.map((s) => ({
      ...s,
      paidUnitCoins: [...s.paidUnitCoins],
      ...(s.unitEras ? { unitEras: [...s.unitEras] } : {}),
    }));
  }

  const incomingEras =
    Array.isArray(params.unitEras) && params.unitEras.length === params.unitCoins.length
      ? [...params.unitEras]
      : undefined;

  let found = false;
  const next: InventoryItemStack[] = safeInventory.map((stack) => {
    if (stack.definitionId !== params.definitionId) {
      return {
        ...stack,
        paidUnitCoins: [...stack.paidUnitCoins],
        ...(stack.unitEras ? { unitEras: [...stack.unitEras] } : {}),
      };
    }
    found = true;
    const hasCustomEras = Boolean(incomingEras) || Boolean(stack.unitEras);
    const mergedUnitEras = hasCustomEras
      ? [
          ...resolveExistingStackUnitEras(stack),
          ...(incomingEras ?? Array.from({ length: params.unitCoins.length }, () => params.era)),
        ]
      : undefined;
    return {
      definitionId: stack.definitionId,
      purchasedEra: params.era,
      startLevel: params.startLevel,
      paidUnitCoins: [...stack.paidUnitCoins, ...params.unitCoins],
      ...(mergedUnitEras ? { unitEras: mergedUnitEras } : {}),
      lastPurchasedAt: params.now,
    };
  });

  if (!found) {
    next.push({
      definitionId: params.definitionId,
      purchasedEra: params.era,
      startLevel: params.startLevel,
      paidUnitCoins: [...params.unitCoins],
      ...(incomingEras ? { unitEras: incomingEras } : {}),
      lastPurchasedAt: params.now,
    });
  }

  return next;
}

export function popUnitFromInventory(
  inventory: readonly InventoryItemStack[] | undefined | null,
  definitionId: string
): {
  readonly paidCost: number;
  readonly era: CivilizationEra;
  readonly nextInventory: InventoryItemStack[];
} | null {
  const safeInventory = Array.isArray(inventory) ? inventory : [];
  const stackIndex = safeInventory.findIndex(
    (s) => s.definitionId === definitionId && Array.isArray(s.paidUnitCoins) && s.paidUnitCoins.length > 0
  );
  if (stackIndex === -1) {
    return null;
  }

  const targetStack = safeInventory[stackIndex];
  const [paidCost, ...remainingCoins] = targetStack.paidUnitCoins;
  const hasUnitEras =
    Array.isArray(targetStack.unitEras) &&
    targetStack.unitEras.length === targetStack.paidUnitCoins.length;
  const unitEra = hasUnitEras ? targetStack.unitEras![0] : targetStack.purchasedEra;
  const remainingEras = hasUnitEras ? targetStack.unitEras!.slice(1) : undefined;

  const nextInventory: InventoryItemStack[] = [];

  for (let i = 0; i < safeInventory.length; i += 1) {
    if (i !== stackIndex) {
      nextInventory.push({
        ...safeInventory[i],
        paidUnitCoins: [...safeInventory[i].paidUnitCoins],
        ...(safeInventory[i].unitEras ? { unitEras: [...safeInventory[i].unitEras!] } : {}),
      });
    } else if (remainingCoins.length > 0) {
      nextInventory.push({
        ...targetStack,
        paidUnitCoins: remainingCoins,
        ...(remainingEras ? { unitEras: remainingEras } : {}),
      });
    }
  }

  return {
    paidCost: typeof paidCost === 'number' && Number.isFinite(paidCost) && paidCost >= 0 ? paidCost : 0,
    era: unitEra,
    nextInventory,
  };
}

export function popUnitCostFromInventory(
  inventory: readonly InventoryItemStack[] | undefined | null,
  definitionId: string
): { readonly paidCost: number; readonly nextInventory: InventoryItemStack[] } | null {
  const popped = popUnitFromInventory(inventory, definitionId);
  if (!popped) return null;
  return {
    paidCost: popped.paidCost,
    nextInventory: popped.nextInventory,
  };
}

export function overwritePathsUnderCoords(
  paths: readonly PathTileRecord[] | undefined | null,
  coords: readonly GridCoordinate[],
  era: CivilizationEra,
  inventory: readonly InventoryItemStack[] | undefined | null,
  now: number
): {
  readonly nextPaths: PathTileRecord[];
  readonly nextInventory: InventoryItemStack[];
  readonly overwrittenCount: number;
  readonly returnedPathCount: number;
} {
  const safePaths = Array.isArray(paths) ? paths : [];
  const safeInventory = Array.isArray(inventory)
    ? inventory.map((s) => ({
        ...s,
        paidUnitCoins: [...s.paidUnitCoins],
        ...(s.unitEras ? { unitEras: [...s.unitEras] } : {}),
      }))
    : [];

  if (safePaths.length === 0 || coords.length === 0) {
    return {
      nextPaths: [...safePaths],
      nextInventory: safeInventory,
      overwrittenCount: 0,
      returnedPathCount: 0,
    };
  }

  const occupiedKeys = new Set<string>();
  for (const c of coords) {
    occupiedKeys.add(`${c.x},${c.y}`);
  }

  const nextPaths: PathTileRecord[] = [];
  const returnedUnitCoins: number[] = [];
  const returnedUnitEras: CivilizationEra[] = [];

  for (const pathTile of safePaths) {
    const key = `${pathTile.x},${pathTile.y}`;
    if (occupiedKeys.has(key)) {
      const tileEra: CivilizationEra =
        pathTile.era && isPathEraUnlocked(pathTile.era)
          ? pathTile.era
          : isPathEraUnlocked(era)
          ? era
          : 'BRONZE_AGE';
      const unitCost =
        typeof pathTile.paidCoins === 'number' &&
        Number.isFinite(pathTile.paidCoins) &&
        pathTile.paidCoins >= 0
          ? pathTile.paidCoins
          : getPathUnitCost(tileEra);
      returnedUnitCoins.push(unitCost);
      returnedUnitEras.push(tileEra);
    } else {
      nextPaths.push(pathTile);
    }
  }

  if (returnedUnitCoins.length === 0) {
    return {
      nextPaths,
      nextInventory: safeInventory,
      overwrittenCount: 0,
      returnedPathCount: 0,
    };
  }

  const nextInventory = addItemsToInventory(safeInventory, {
    definitionId: PATH_ITEM_ID,
    era,
    startLevel: 1,
    unitCoins: returnedUnitCoins,
    unitEras: returnedUnitEras,
    now,
  });

  return {
    nextPaths,
    nextInventory,
    overwrittenCount: returnedUnitCoins.length,
    returnedPathCount: returnedUnitCoins.length,
  };
}

/**
 * Erases placed Path tiles at `coords` and returns every tile into `inventory['path']`
 * retaining each tile's original `paidCoins` and `era` with 0 Coin refund.
 */
export function removePathsAtCoords(
  paths: readonly PathTileRecord[] | undefined | null,
  coords: readonly GridCoordinate[],
  era: CivilizationEra,
  inventory: readonly InventoryItemStack[] | undefined | null,
  now: number
):
  | {
      readonly ok: true;
      readonly nextPaths: PathTileRecord[];
      readonly nextInventory: InventoryItemStack[];
      readonly removedCount: number;
    }
  | {
      readonly ok: false;
      readonly missingCoords: readonly GridCoordinate[];
    } {
  const safePaths = Array.isArray(paths) ? paths : [];
  const placedMap = new Map<string, PathTileRecord>();
  for (const tile of safePaths) {
    placedMap.set(`${tile.x},${tile.y}`, tile);
  }

  const uniqueCoords: GridCoordinate[] = [];
  const seenKeys = new Set<string>();
  const missingCoords: GridCoordinate[] = [];

  for (const coord of coords) {
    const key = `${coord.x},${coord.y}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    if (!placedMap.has(key)) {
      missingCoords.push({ x: coord.x, y: coord.y });
    } else {
      uniqueCoords.push({ x: coord.x, y: coord.y });
    }
  }

  if (uniqueCoords.length === 0 || missingCoords.length > 0) {
    return {
      ok: false,
      missingCoords: missingCoords.length > 0 ? missingCoords : coords,
    };
  }

  const overwriteResult = overwritePathsUnderCoords(safePaths, uniqueCoords, era, inventory, now);
  return {
    ok: true,
    nextPaths: overwriteResult.nextPaths,
    nextInventory: overwriteResult.nextInventory,
    removedCount: overwriteResult.returnedPathCount,
  };
}
