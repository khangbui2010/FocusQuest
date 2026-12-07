# MILESTONE ERA-4b PROGRESS LOG

## Chặng 1 — Core, Awards, Migrations, Storage, Background Coordinators & Simulator (Completed)

### Summary of Production Implementation
- **Villager Lifecycle (`STAGGERED_240_420`):**
  - `src/core/civilization/villager.ts`, `constants.ts`, `eraRules.ts`, `jobs.ts`: `assignStaggeredGraceOnEraAdvance` sorts active prior-Era villagers by `(isFounder ? 1 : 0, recruitedAtFocusMinutes ?? recruitedAt, id)` so the Founder always retires last (`founderRetired: true`, `founderRole` preserved to block re-pick), assigning `graceStartedAtFocusMinutes` and `retiresAtFocusMinutes = graceStartedAtFocusMinutes + 240 + min(10, idx) * 20`.
  - `settleVillagerRetirements` settles retirements strictly against `calculateCompletedLifetimeFocusMinutes(dailyStats)` (completed sessions only; Give Up / Interrupted = 0m except `POMODORO_STOPWATCH` interrupted with `completedCount > 0`).
  - Monotonic `recruitedHistory: { stone, bronze, iron }` prevents recruit costs from dropping after retirements.
  - Elder Quarters: prior-Era villagers in grace occupy `0` current-Era `line_dwelling` capacity slots; demolishing Dwelling checks current-Era villagers only; recruiting Stone villagers past Stone Age (`CIV_STONE_VILLAGER_ERA_LOCKED`) and Bronze villagers past Bronze Age (`CIV_BRONZE_VILLAGER_ERA_LOCKED`) is blocked.
- **Era-Matched New Building Placement & Anti-Softlock Dwelling:**
  - `src/core/civilization/buildingCatalog.ts`, `buildingUpgrade.ts`, `jobs.ts`: new placements spawn at `startLevel = band.minLevel` (`getEraMatchedPlaceJobSpec`, `calculateGrossPlacementCost`), with `50%` demolish refund of actual spend (`calculateTotalBuildingCoinsSpent` or `placeJob.paidCoins * 0.5`).
  - `line_dwelling` has `crew = 0` for placement and all upgrades `1..14`.
- **Pacing Retune & Rounding Reconciliation:**
  - `BRONZE_TO_IRON_ADVANCE_COINS = 5500`, `BRONZE_TO_IRON_ADVANCE_MINUTES = 1380`.
  - Bronze recruit: `60 * 1.24^n` (`[60, 74, 92, 114, 142, 176, 218, 270, 335, 416]`, sum `1897`). Note: `docs/design_numbers.json` (`bronzeAge.villagerRecruitment`) reconciled from `415 / 1896` typo to `416 / 1897` matching `Math.round(60 * 1.24^9)` and `era4aProposed`.
  - Iron recruit: `100 * 1.20^n` (`[100..516]`, sum `2596`).
- **Schema v9 / Civ Schema 4 & Awards Non-Regression:**
  - `src/storage/migrations/v9_eraLifecycleSchema.ts` & `migrationRunner.ts` (`CURRENT_SCHEMA_VERSION = 9`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 4`).
  - `src/types/awards.ts`, `src/core/awards/awardsState.ts`, `src/core/awards/awardsEngine.ts`: `totalVillagersRecruited` & `everCompletedCohort` prevent `tribe` / `tribe_complete` regression on retirement.
  - `src/storage/storageManager.ts`, `src/background/civilizationCoordinator.ts`, `src/background/sessionCoordinator.ts` updated and verified (`eraLifecycle4b.test.ts`, `v9Migration.test.ts`, `eraLifecycleCoordinator4b.test.ts`).
- **Real-Code Simulator (`scripts/simulateEra4.ts`):**
  - Imports `UNIFIED_BUILDING_LINES`, `getBuildingPlacementLimit`, `getEffectiveMaxLevel`, `getPlacementStartLevel`, `calculateGrossPlacementCost`, `calculateUpgradeCost`, `getEraMatchedPlaceJobSpec`, `getUpgradeJobSpec`, `getVillagerRecruitCost`, `getBronzeVillagerRecruitCost`, `getIronVillagerRecruitCost`, `STONE_TO_BRONZE_ADVANCE_REQUIREMENTS`, `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS`, and lane caps from `src/core/civilization/`.
  - `2h/day OPTIMAL_AGGRESSIVE`: `S->B: d5`, `B->I: +8d (d13)`, `I->E4: +14d (d27)` (`0%` deviation from `5 / 8 / 14`).

### Pre-Existing Test Files Updated in Chặng 1 (With Exact Justification)
| File | What Changed | Reason |
| --- | --- | --- |
| `__tests__/core/awardsEngine.test.ts` | Added `totalVillagersRecruited` and `everCompletedCohort` to literal `AwardCounters` fixture. | `AwardCounters` extended for non-regressing villager awards (`ERA-4b`). |
| `__tests__/background/awardsIntegration.test.ts` | Swapped 1st async placement from `line_dwelling` to 1-crew `line_provisions` so 2nd job enters `PENDING`. | `line_dwelling` is now `0 crew` anti-softlock per ERA-4b spec. |
| `__tests__/background/constructionJobsIntegration.test.ts` | Tested 1-crew gate on `line_provisions` before testing `line_dwelling` placement. | `line_dwelling` no longer fails with `CIV_NOT_ENOUGH_VILLAGERS` at `0 crew`. |
| `__tests__/background/founderSelection.test.ts` | Tested pre-Founder 1-crew rejection on `line_provisions`. | `line_dwelling` is `0 crew` anti-softlock per ERA-4b spec. |
| `__tests__/background/sessionJobAssignment5e2.test.ts` | Used two 1-crew `line_provisions` jobs for `SESSION_JOB_INSUFFICIENT_CREW`. | `line_dwelling` upgrades are `0 crew` anti-softlock per ERA-4b spec. |
| `__tests__/background/bronzeBuildings5c2c1.test.ts` | Updated `line_dwelling` expected `crew` from `1` to `0`. | `line_dwelling` is `0 crew` anti-softlock per ERA-4b spec. |
| `__tests__/core/jobs.test.ts` | Updated `getPlaceJobSpec('line_dwelling')` expected `crew` from `1` to `0`. | `line_dwelling` is `0 crew` anti-softlock per ERA-4b spec. |
| `__tests__/ui/constructionJobsUi.test.ts` | Updated expected SSR text `'1 crew · 60m'` -> `'0 crew · 60m'`. | Catalog renders live `getPlaceJobSpec('line_dwelling').crew` (`0`). |
| `__tests__/core/civilizationState.test.ts` | Updated `schemaVersion` expectation `3` -> `4`. | `CURRENT_CIVILIZATION_SCHEMA_VERSION` bumped to `4` in ERA-4b. |
| `__tests__/background/civilizationTransactionAudit.test.ts` | Updated recovered `schemaVersion` assertions `3` -> `4`. | `CURRENT_CIVILIZATION_SCHEMA_VERSION` bumped to `4` in ERA-4b. |
| `__tests__/background/bronzeBuildingsHardening5c2c1b.test.ts` | Updated `CURRENT_SCHEMA_VERSION` assertion `8` -> `9`. | `MigrationRunner` `CURRENT_SCHEMA_VERSION` bumped to `9` in ERA-4b. |
| `__tests__/core/villagerWander.test.ts` | Updated `CURRENT_SCHEMA_VERSION` assertion `8` -> `9`. | `MigrationRunner` `CURRENT_SCHEMA_VERSION` bumped to `9` in ERA-4b. |
| `__tests__/storage/legacySaveCompat5c2c1c.test.ts` | Updated `CURRENT_SCHEMA_VERSION` and full-run version `8` -> `9`. | `MigrationRunner` `CURRENT_SCHEMA_VERSION` bumped to `9` in ERA-4b. |
| `__tests__/storage/v2Migration.test.ts` | Updated seeded `CivilizationState.schemaVersion` assertions `3` -> `4`. | `createInitialCivilizationState` now emits civ `schemaVersion: 4`. |
| `__tests__/storage/v3Migration.test.ts` | Updated `CURRENT_SCHEMA_VERSION` `8` -> `9` and omitted ERA-4b optional fields from legacy `v2Civ` fixture. | Schema bumped to `9`; legacy v2 saves lack ERA-4b fields before v9 migration. |
| `__tests__/storage/v5Migration.test.ts` | Updated `CURRENT_SCHEMA_VERSION` and default run version `8` -> `9`. | `MigrationRunner` `CURRENT_SCHEMA_VERSION` bumped to `9` in ERA-4b. |
| `__tests__/storage/v6Migration.test.ts` | Updated `CURRENT_SCHEMA_VERSION` assertion `8` -> `9`. | `MigrationRunner` `CURRENT_SCHEMA_VERSION` bumped to `9` in ERA-4b. |
| `__tests__/storage/v7Migration.test.ts` | Updated `CURRENT_SCHEMA_VERSION` and default run version `8` -> `9`. | `MigrationRunner` `CURRENT_SCHEMA_VERSION` bumped to `9` in ERA-4b. |
| `__tests__/storage/v8Migration.test.ts` | Pinned direct `v8_unifiedBuildingsSchema.up` check to `civ.schemaVersion === 3`; updated `CURRENT_SCHEMA_VERSION` `8` -> `9`. | v8 outputs civ schema `3` before v9 upgrades it to `4`. |
| `__tests__/storage/villagerMigration.test.ts` | Updated `CURRENT_SCHEMA_VERSION` assertion `8` -> `9`. | `MigrationRunner` `CURRENT_SCHEMA_VERSION` bumped to `9` in ERA-4b. |
| `__tests__/core/bronzeVillagers5c2c2.test.ts` | Updated Bronze cost curve (`60 * 1.24^n`, sum `1897`), `poorRes`, `job_lh.crewRequired = 0`. | ERA-4b Bronze villager pacing retune + `0 crew` Dwelling. |
| `__tests__/background/bronzeVillagers5c2c2.test.ts` | Updated Bronze costs (`60`, `74`), `line_hearth` Bronze `startLevel = 6` (`11C`, `3420s`), and non-regressing `totalVillagersRecruited`. | ERA-4b retune + Era-matched placement + monotonic recruit AwardCounter. |
| `__tests__/core/ironAgeCore5c3.test.ts` | Updated Iron cost curve (`100 * 1.20^n`), Bronze discount (`48C`), Bronze->Iron fee (`5500C`), and staggered grace (`300m`). | ERA-4b retune + `STAGGERED_240_420` on `applyEraAdvance`. |
| `__tests__/background/ironAgeCoordinator5c3.test.ts` | Updated `5500C` deduction, `100/114C` Iron recruit, `CIV_STONE/BRONZE_VILLAGER_ERA_LOCKED`, and Elder Quarters demolish check. | ERA-4b retune + Era recruit lock + Elder Quarters rule. |
| `__tests__/background/qaPostEra3Fixes.test.ts` | Updated Bronze->Iron focus threshold check `2098/2100` -> `1378/1380`. | ERA-4b Bronze->Iron threshold retuned to `1380m`. |
| `__tests__/background/recruitVillager.test.ts` | Included lifecycle timestamp keys on recruited villager while keeping zero `x/y` check. | ERA-4b adds `recruitedAtFocusMinutes`, `graceStartedAtFocusMinutes`, `retiresAtFocusMinutes`. |
| `__tests__/core/designNumbersSync5c2c1c.test.ts` | Updated `advanceRequirementsFromBronze` check `12000/2100` -> `5500/1380`. | ERA-4b Bronze->Iron retune synced in `docs/design_numbers.json`. |

## Chặng 2 — Pending (UI, Animations, i18n, Web Simulator)
- Remaining 4 expected test failures belong to Chặng 2 (`extensionClient.ts` x3 and `errorTranslator.ts` x1).
