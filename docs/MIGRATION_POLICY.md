# Focus Quest — Storage Schema & Migration Policy

## 1. Current Versions
- **Top-level storage schema (`fq_schema_version`):** `v14`
- **Civilization state schema (`fq_civilization.schemaVersion`):** `v9`
- **Backup envelope format (`format`):** `1`

## 2. Core Rules for Every Schema Bump
Every future schema bump (`vN → vN+1`) **must** include all four items in the same change:
1. A pure migration module (`src/storage/migrations/v{N+1}_*.ts`) registered in `ALL_MIGRATIONS` and bumping `CURRENT_SCHEMA_VERSION`.
2. A legacy fixture representing real pre-migration `vN` data (kept in `__tests__/storage/`).
3. A dedicated unit test proving:
   - forward migration from `vN` to `vN+1` succeeds deterministically;
   - no Coin/XP/building/villager data is lost or silently fabricated;
   - idempotency (re-running migration on already migrated data is a no-op).
4. Compatibility check for **Backup Import**: older exported backups (`schemaVersion < CURRENT_SCHEMA_VERSION`) run through `MigrationRunner` inside an isolated `MemoryStorageAdapter` before committing to `chrome.storage.local`.

## 3. Export / Import Version Policy
- **Older backups (`schemaVersion < CURRENT_SCHEMA_VERSION`):** Automatically migrated in memory, validated, sanitized, and written atomically via a single `setMultiple` call.
- **Same version (`schemaVersion === CURRENT_SCHEMA_VERSION`):** Validated, sanitized, and written atomically.
- **Newer backups (`schemaVersion > CURRENT_SCHEMA_VERSION` or `civilizationSchemaVersion > 9`):** Rejected immediately with `BACKUP_UNSUPPORTED_VERSION` and a clear prompt asking the user to update the extension. Real storage is never mutated.

## 4. Migration Failure Handling
- In `MigrationRunner`, each migration step advances `fq_schema_version` only after `migration.up(storage)` resolves cleanly.
- On Backup Import, migrations run strictly inside an isolated `MemoryStorageAdapter`; any thrown error returns `BACKUP_MIGRATION_FAILED` and leaves existing `chrome.storage.local` untouched.
- If `chrome.storage.local.setMultiple` fails (for example, storage quota exceeded), the error returns `BACKUP_WRITE_FAILED` and existing data remains intact.

## 5. Evaluation: Automatic Pre-Migration Snapshot vs 10 MB Quota
- **Quota context:** `chrome.storage.local` has a `10 MB` cap (we explicitly do **not** request `unlimitedStorage` permission).
- **Backup import already provides a single-slot snapshot:** `fq_pre_import_backup` stores a one-time undo snapshot overwritten on each import, alongside the `5 MB` max backup file limit (so current + imported + snapshot stay within budget for typical 5–200 KB saves, and Chrome fails atomically if a huge save exceeds quota).
- **Automatic pre-migration snapshot on extension upgrade:** NOT added in P8.18 to avoid doubling storage consumption during silent `onInstalled` upgrades when an extension is near quota or storing legacy backups (`fq_civilization_backup` already guards civilization corruption). Tracked in `docs/OPEN_ITEMS.md` for post-beta evaluation (e.g., byte-size check before snapshotting raw keys if `< 2 MB`).
