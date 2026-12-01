import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { setMockEraAdvanceEnabledForTest } from '../../src/ui/services/extensionClient.ts';
import type { IStorageAdapter } from '../../src/storage/storageInterface.ts';

export const ERA_FLAG_VALUES = [false, true] as const;
export type EraFlagValue = (typeof ERA_FLAG_VALUES)[number];

export interface EraFlagMatrixContext {
  readonly flag: EraFlagValue;
  createCoordinator: (adapter: IStorageAdapter) => CivilizationCoordinator;
}

/**
 * Runs a test callback across both ERA_ADVANCE_ENABLED flag states (`false` and `true`).
 * Automatically restores simulator test override after each iteration.
 */
export async function withEraFlagMatrix(
  run: (ctx: EraFlagMatrixContext) => Promise<void> | void
): Promise<void> {
  for (const flag of ERA_FLAG_VALUES) {
    setMockEraAdvanceEnabledForTest(flag);
    try {
      await run({
        flag,
        createCoordinator: (adapter: IStorageAdapter) =>
          new CivilizationCoordinator(new StorageManager(adapter), {
            allowEraAdvance: flag,
          }),
      });
    } finally {
      setMockEraAdvanceEnabledForTest(false);
    }
  }
}
