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

## Chặng 2 — UI, Animations, i18n, Web Simulator & Error Localization (Completed)
- **Catalog & Era-Matched Placement (`BuildingCatalogPanel.tsx`):** Displays Era-matched `startLevel` badges (`Lv.6` / `Lv.11` / `Lv.2`), `Lv.6` / `Lv.11` band preview effects, gross placement cost (`Lv.1..startLevel`) with `Smith` discount, and optional `initialEraTab` for tests.
- **Dwelling, Elder Quarters & Demolish Guard (`BuildingDetailsModal.tsx`, `LandExpansionModal.tsx`):** Displays `0 crew` on `line_dwelling` upgrades, Elder Quarters section (`elder-quarters-section`) with staggered Focus countdowns + Founder retired note, Era recruit lock hints (`CIV_STONE_VILLAGER_ERA_LOCKED` / `CIV_BRONZE_VILLAGER_ERA_LOCKED`), `recruitedHistory` monotonic recruit cost evaluation, and safe demolish checks against active current-Era villagers only.
- **Map Edge-Exit Animation & Toast (`villagerExitAnimation.ts`, `MapGridView.tsx`, `CivilizationScreen.tsx`, `src/index.css`):** Pure walk-off planner & sampler reusing existing `walk_left`/`walk_right` frames (`1.5s` edge walk-off or `300ms` fade-in-place under `prefers-reduced-motion`), capped concurrent exits, initial-hydration diff guard (`seenRetirementIdsRef` — zero false toast on popup open), and dismissible retirement toast.
- **Era Advance & Help Rules (`EraAdvanceModal.tsx`, `RewardHelpModal.tsx`):** Added `era-confirm-grace-note` (`STAGGERED_240_420`) and dynamic `help-era-matched-placement-rule` & `help-villager-lifecycle-rule` sections.
- **Client / Bridge / i18n / Error Translator:** Synced `extensionClient.ts`, `errorTranslator.ts` (`CIV_STONE_VILLAGER_ERA_LOCKED`), and 100% EN/VI parity (`src/i18n/locales/en.ts`, `vi.ts`), verified by `__tests__/ui/era4bUi.test.ts` and `i18nStaticGuard.test.ts`.

## Chặng 3 — Dev God Mode, Documentation, Report Rotation & Full Verification (Completed)
- **GOD MODE (`src/dev/`):** Updated `devStateHelpers.ts`, `devBackgroundService.ts`, `devSimulatorPlugin.ts`, `devTypes.ts`, and `DevGodModePanel.tsx` (`applyDevPlaceFreeBuilding` spawns Era-matched `startLevel`, `applyDevRecruitFree` updates `recruitedHistory`, `DEV_SET_FOCUS_MINUTES` supports `deltaMinutes` and runs `settleVillagerRetirements`, `bronze_started` & `iron_started` presets seed valid staggered Elder Quarters grace, `+240m` / `+420m` quick buttons added; verified by `__tests__/background/devGodMode5e2b.test.ts` & `devGodModeBuildIsolation5e2b.test.ts`).
- **Docs & Report Rotation (`docs/WORKFLOW.md`):** Updated `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/QA_ERA_ADVANCE.md`, `docs/ERA_ASSET_PLAN.md`, `docs/reports_archive/INDEX.md`; rotated `respond.md` (`ERA-4a`) → `docs/reports/report_era4a.md` and `docs/reports/report_era2.md` → `docs/reports_archive/report_era2.md`, then wrote final ERA-4b acceptance report to `/respond.md`.

