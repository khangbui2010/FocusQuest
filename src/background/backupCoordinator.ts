/**
 * Service Worker BackupCoordinator (P8.18 Part B).
 * Handles EXPORT_SAVE, IMPORT_SAVE, UNDO_IMPORT_SAVE, and GET_BACKUP_INFO safely:
 * - Blocks import/undo while any Focus session or Pomodoro break is active.
 * - Saves a single-slot pre-import undo snapshot (`fq_pre_import_backup`) atomically
 *   in the same `setMultiple` call as imported allowlisted keys (all-or-nothing).
 * - Cleans transient keys, alarms, and DNR blocking rules post-import, then reinitializes coordinators.
 * - Never generates Coin/XP and never writes outside the explicit allowlist (+ single internal undo slot).
 */

import { StorageManager } from '../storage/storageManager.ts';
import { STORAGE_KEYS } from '../storage/storageKeys.ts';
import { CURRENT_SCHEMA_VERSION } from '../storage/migrations/migrationRunner.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../core/civilization/civilizationState.ts';
import { TimerStateMachine } from '../core/timer/timerStateMachine.ts';
import {
  EXCLUDED_STORAGE_KEYS,
  EXPORTABLE_STORAGE_KEYS,
  PreImportBackupRecord,
  TRANSIENT_KEYS_TO_CLEAR_ON_IMPORT,
  buildBackupFilename,
  createBackupEnvelope,
  pickExportableStorageData,
  validateAndPrepareBackupImport,
} from '../core/backup/saveBackup.ts';
import {
  BackupInfoResponseData,
  ExportSaveResponseData,
  ImportSaveResponseData,
  UndoImportSaveResponseData,
} from '../types/messages.ts';
import { AppError } from '../types/errors.ts';
import { IAlarmsAdapter } from '../chrome/alarmsAdapter.ts';
import { BlockingCoordinator } from './blockingCoordinator.ts';

export interface BackupCoordinatorHooks {
  readonly getAppVersion: () => string;
  readonly onPostRestoreReinit: () => Promise<void>;
  readonly alarms?: Pick<IAlarmsAdapter, 'clearAll'>;
  readonly blocking?: Pick<BlockingCoordinator, 'clearBlockingRules'>;
}

const ALL_KNOWN_STORAGE_KEYS: readonly string[] = [
  ...EXPORTABLE_STORAGE_KEYS,
  ...EXCLUDED_STORAGE_KEYS,
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class BackupCoordinator {
  constructor(
    private storage: StorageManager,
    private hooks: BackupCoordinatorHooks
  ) {}

  private async assertNoActiveSession(): Promise<void> {
    const session = await this.storage.getCurrentSession();
    if (session && TimerStateMachine.isActive(session.status)) {
      throw new AppError(
        'BACKUP_SESSION_ACTIVE',
        'Cannot import or restore a backup during an active Focus session or break. Finish your session first.'
      );
    }
  }

  private async cleanupTransientRuntime(): Promise<void> {
    await this.storage.removeStorageKeys(TRANSIENT_KEYS_TO_CLEAR_ON_IMPORT);
    if (this.hooks.alarms) {
      await this.hooks.alarms.clearAll().catch(() => undefined);
    }
    if (this.hooks.blocking) {
      await this.hooks.blocking.clearBlockingRules().catch(() => undefined);
    }
    await this.hooks.onPostRestoreReinit();
  }

  async getBackupInfo(): Promise<BackupInfoResponseData> {
    const [session, preImport, civ, storageBytesUsed] = await Promise.all([
      this.storage.getCurrentSession(),
      this.storage.getPreImportBackup<PreImportBackupRecord>(),
      this.storage.getCivilizationState(),
      this.storage.estimateStorageBytesUsed(ALL_KNOWN_STORAGE_KEYS),
    ]);

    const hasActiveSession = Boolean(session && TimerStateMachine.isActive(session.status));
    const hasUndoSnapshot = Boolean(preImport && isPlainObject(preImport) && isPlainObject(preImport.data));

    return {
      hasActiveSession,
      hasUndoSnapshot,
      undoSavedAt: hasUndoSnapshot && typeof preImport?.savedAt === 'string' ? preImport.savedAt : null,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      civilizationSchemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
      era: civ.era,
      buildingCount: civ.buildings.length,
      villagerCount: civ.villagers?.length ?? 0,
      storageBytesUsed,
      exportableKeys: [...EXPORTABLE_STORAGE_KEYS],
      excludedKeys: [...EXCLUDED_STORAGE_KEYS],
    };
  }

  async exportSave(now: Date = new Date()): Promise<ExportSaveResponseData> {
    const rawSnapshot = await this.storage.getExportableSnapshot(EXPORTABLE_STORAGE_KEYS);
    const envelope = await createBackupEnvelope(rawSnapshot, this.hooks.getAppVersion(), now);
    const json = JSON.stringify(envelope, null, 2);
    const byteSize = new TextEncoder().encode(json).byteLength;

    return {
      filename: buildBackupFilename(now),
      json,
      byteSize,
      exportedAt: envelope.exportedAt,
      schemaVersion: envelope.schemaVersion,
      civilizationSchemaVersion: envelope.civilizationSchemaVersion,
      exportedKeys: Object.keys(envelope.data),
    };
  }

  async importSave(rawJson: string, nowMs: number = Date.now()): Promise<ImportSaveResponseData> {
    // 1. Validate & migrate entirely in memory before acquiring exclusive storage write.
    const prepared = await validateAndPrepareBackupImport(rawJson, nowMs);

    return this.storage.runExclusive(async () => {
      // 2. Reject if any Focus session or break is active.
      await this.assertNoActiveSession();

      // 3. Snapshot current allowlisted state for one-time undo.
      const currentSnapshot = pickExportableStorageData(
        await this.storage.getExportableSnapshot(EXPORTABLE_STORAGE_KEYS)
      );
      const undoRecord: PreImportBackupRecord = {
        savedAt: new Date(nowMs).toISOString(),
        data: currentSnapshot,
      };

      // 4. Write new state + single-slot undo snapshot atomically in ONE setMultiple call.
      try {
        await this.storage.applyAtomicBackupImport(prepared.data, undoRecord);
      } catch (err) {
        throw new AppError(
          'BACKUP_WRITE_FAILED',
          `Failed to write imported save data: ${err instanceof Error ? err.message : String(err)}`
        );
      }

      // 5. Remove any allowlisted keys that were present before import but absent in imported backup
      //    so stale profiles/stats/quests cannot leak across saves.
      const keysToDrop = EXPORTABLE_STORAGE_KEYS.filter(
        (key) => !(key in prepared.data) && key in currentSnapshot
      );
      if (keysToDrop.length > 0) {
        await this.storage.removeStorageKeys(keysToDrop);
      }

      // 6. Clear transient state, alarms, DNR rules, and reinitialize coordinators.
      await this.cleanupTransientRuntime();

      return {
        migratedFromVersion: prepared.migratedFromVersion,
        currentSchemaVersion: prepared.currentSchemaVersion,
        importedKeys: prepared.importedKeys,
        tutorialAutoCompleted: prepared.tutorialAutoCompleted,
        hasUndoSnapshot: true,
      };
    });
  }

  async undoImportSave(): Promise<UndoImportSaveResponseData> {
    return this.storage.runExclusive(async () => {
      await this.assertNoActiveSession();

      const undoRecord = await this.storage.getPreImportBackup<PreImportBackupRecord>();
      if (!undoRecord || !isPlainObject(undoRecord) || !isPlainObject(undoRecord.data)) {
        throw new AppError(
          'BACKUP_NO_UNDO_AVAILABLE',
          'No pre-import snapshot is available to undo.'
        );
      }

      const restoredData = pickExportableStorageData(undoRecord.data);
      const currentSnapshot = pickExportableStorageData(
        await this.storage.getExportableSnapshot(EXPORTABLE_STORAGE_KEYS)
      );

      try {
        await this.storage.applyAtomicBackupUndo(restoredData);
      } catch (err) {
        throw new AppError(
          'BACKUP_WRITE_FAILED',
          `Failed to restore pre-import snapshot: ${err instanceof Error ? err.message : String(err)}`
        );
      }

      const keysToDrop = EXPORTABLE_STORAGE_KEYS.filter(
        (key) => !(key in restoredData) && key in currentSnapshot
      );
      if (keysToDrop.length > 0) {
        await this.storage.removeStorageKeys(keysToDrop);
      }

      await this.cleanupTransientRuntime();

      return {
        restoredKeys: Object.keys(restoredData),
      };
    });
  }
}

export { STORAGE_KEYS };
