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
import { getPathUnitCost } from './pathPricing.ts';
import { GridCoordinate } from './types.ts';

export const MAX_PURCHASE_BATCH_SIZE = 20;
export const MAX_CONFIRM_PLACEMENTS_BATCH_SIZE = 20;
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

export function addItemsToInventory(
  inventory: readonly InventoryItemStack[] | undefined | null,
  params: {
    readonly definitionId: string;
    readonly era: CivilizationEra;
    readonly startLevel: number;
    readonly unitCoins: readonly number[];
    readonly now: number;
  }
): InventoryItemStack[] {
  const safeInventory = Array.isArray(inventory) ? inventory : [];
  if (params.unitCoins.length === 0) {
    return safeInventory.map((s) => ({
      ...s,
      paidUnitCoins: [...s.paidUnitCoins],
    }));
  }

  let found = false;
  const next: InventoryItemStack[] = safeInventory.map((stack) => {
    if (stack.definitionId !== params.definitionId) {
      return {
        ...stack,
        paidUnitCoins: [...stack.paidUnitCoins],
      };
    }
    found = true;
    return {
      definitionId: stack.definitionId,
      purchasedEra: params.era,
      startLevel: params.startLevel,
      paidUnitCoins: [...stack.paidUnitCoins, ...params.unitCoins],
      lastPurchasedAt: params.now,
    };
  });

  if (!found) {
    next.push({
      definitionId: params.definitionId,
      purchasedEra: params.era,
      startLevel: params.startLevel,
      paidUnitCoins: [...params.unitCoins],
      lastPurchasedAt: params.now,
    });
  }

  return next;
}

export function popUnitCostFromInventory(
  inventory: readonly InventoryItemStack[] | undefined | null,
  definitionId: string
): { readonly paidCost: number; readonly nextInventory: InventoryItemStack[] } | null {
  const safeInventory = Array.isArray(inventory) ? inventory : [];
  const stackIndex = safeInventory.findIndex(
    (s) => s.definitionId === definitionId && Array.isArray(s.paidUnitCoins) && s.paidUnitCoins.length > 0
  );
  if (stackIndex === -1) {
    return null;
  }

  const targetStack = safeInventory[stackIndex];
  const [paidCost, ...remainingCoins] = targetStack.paidUnitCoins;
  const nextInventory: InventoryItemStack[] = [];

  for (let i = 0; i < safeInventory.length; i += 1) {
    if (i !== stackIndex) {
      nextInventory.push({
        ...safeInventory[i],
        paidUnitCoins: [...safeInventory[i].paidUnitCoins],
      });
    } else if (remainingCoins.length > 0) {
      nextInventory.push({
        ...targetStack,
        paidUnitCoins: remainingCoins,
      });
    }
  }

  return {
    paidCost: typeof paidCost === 'number' && Number.isFinite(paidCost) && paidCost >= 0 ? paidCost : 0,
    nextInventory,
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
    ? inventory.map((s) => ({ ...s, paidUnitCoins: [...s.paidUnitCoins] }))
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

  for (const pathTile of safePaths) {
    const key = `${pathTile.x},${pathTile.y}`;
    if (occupiedKeys.has(key)) {
      const unitCost =
        typeof pathTile.paidCoins === 'number' &&
        Number.isFinite(pathTile.paidCoins) &&
        pathTile.paidCoins >= 0
          ? pathTile.paidCoins
          : getPathUnitCost(era);
      returnedUnitCoins.push(unitCost);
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
    now,
  });

  return {
    nextPaths,
    nextInventory,
    overwrittenCount: returnedUnitCoins.length,
    returnedPathCount: returnedUnitCoins.length,
  };
}
