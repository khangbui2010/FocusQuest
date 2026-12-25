# TEST INVENTORY — FOCUS QUEST (P-Era7-1)

> **Nguồn đo thực tế:** Thu thập từ toàn bộ **`233`** tệp `*.test.ts` khớp glob `package.json` (`__tests__/{background,core,storage,integration,ui}/*.test.ts`).
> **Tổng hợp hiện tại:** **`233`** tệp | **`1,274`** ca kiểm thử thực thi (**`1,274 / 1,274` FULL PASS**).

---

## 1. Tổng Hợp Theo Thư Mục Suite

| Suite | Số tệp | Đếm tĩnh (`^\s*test\(`) | Chạy thực tế (Runtime) | Chênh lệch (`Runtime - Static`) | Kết quả |
|---|---:|---:|---:|---:|---|
| `__tests__/background/` | `47` | `294` | `298` | `+4` | `298 / 298 PASS` |
| `__tests__/core/` | `68` | `436` | `436` | `0` | `436 / 436 PASS` |
| `__tests__/storage/` | `21` | `63` | `63` | `0` | `63 / 63 PASS` |
| `__tests__/integration/` | `5` | `10` | `10` | `0` | `10 / 10 PASS` |
| `__tests__/ui/` | `84` | `432` | `432` | `0` | `432 / 432 PASS` |
| **Tổng toàn repo** | **`225`** | **`1,235`** | **`1,239`** | **`+4`** | **`1,239 / 1,239 PASS`** |

### Giải trình chênh lệch tĩnh vs thực tế (`+4`)
- **Lệch duy nhất tại `__tests__/background/lifecycleRecovery.test.ts` (`16` tĩnh → `20` thực tế, `+4`):** Dòng `719–769` dùng vòng lặp `for (const tc of downtimeCases) { test(...); }` trên mảng `downtimeCases` gồm `5` phần tử (`1m`, `3m`, `4m59s`, `5m`, `15m`) nên `1` lệnh `test(` sinh `5` ca chạy thực tế.
- **Lưu ý regex ngây thơ `/\btest\s*\(/g`:** Nếu đếm thô `/\btest\s*\(/g` trên toàn văn bản mà không neo đầu dòng (`^\s*test\s*\(`), regex dễ khớp nhầm các chuỗi `.test(` (RegExp) hoặc comment/mô tả trong mã nguồn.

---

## 2. Đối Soát Lịch Sử Giữa Các Milestone (`5G → 5C-2b → 5C-2a → ... → P8.13`)

| Milestone | Số tệp | Tĩnh (`^\s*test\(`) | Thực tế (`node:test`) | Báo cáo cũ đã ghi | Giải thích |
|---|---:|---:|---:|---:|---|
| **5G** | `117` | `771` | `775` | `775` | Đã ghi đúng số runtime (`771` tĩnh + `4` từ vòng lặp `lifecycleRecovery`) |
| **5C-2b** | `117` | `771` | `775` | `771` | `0` tệp test thay đổi; báo cáo `5C-2b` trích nhầm số đếm tĩnh `771` thay cho `775` runtime |
| **5C-2a** | `119` | `780` | `784` | `780` | Thêm `2` tệp `+9` test (`eraAdvance5c2a.test.ts` `5`, `eraAdvanceUi5c2a.test.ts` `4`) → `780` tĩnh / `784` runtime |
| **5C-2c-1** | `121` | `789` | `793` | `789` | Thêm `2` tệp `+9` test (`bronzeBuildings5c2c1.test.ts` `5`, `bronzeBuildingsUi5c2c1.test.ts` `4`) → `789` tĩnh / `793` runtime |
| **5C-2c-1b** | `124` | `801` | `805` | `805` | Thêm `3` tệp `+12` test (`bronzeAgeInvariants5c2c1b` `4`, `bronzeBuildingsHardening5c2c1b` `5`, `bronzeBuildingsUiHardening5c2c1b` `3`) → `801` tĩnh / `805` runtime |
| **5C-2c-1c** | `126` | `804` | `808` | `808` | Thêm `2` tệp `+3` test (`designNumbersSync5c2c1c` `1`, `legacySaveCompat5c2c1c` `2`) → `804` tĩnh / `808` runtime |
| **5C-2c-2** | `128` | `811` | `815` | `815` | Thêm `3` tệp `+11` test (`bronzeVillagers5c2c2` [bg] `3`, `bronzeVillagers5c2c2` [core] `4`, `bronzeVillagersUi5c2c2` [ui] `4`); `__tests__/core/levelSystem.test.ts` (`4` ca) chưa hiện diện trên đĩa ở mốc `5C-2c-2` (`800 + 11 = 811` tĩnh / `815` runtime) |
| **5C-2c-3** | `131` | `824` | `828` | `828` | Khôi phục + gia cố `levelSystem.test.ts` (`+5`: 4 ca gốc + 1 ca O(1)/edge cases), hardening `bronzeVillagers5c2c2` [bg] (`+1` → `4`), `devGodMode5e2b` (`+1` → `5`), thêm `eraAdvanceE2e5c2c3.test.ts` (`2`) và `eraAdvanceUi5c2c3.test.ts` (`4`) → `811 + 13 = 824` tĩnh / `828` runtime |
| **5C-3** | `136` | `839` | `843` | `843` | Thêm `5` tệp `+15` test (`eraAdvanceHardening5c3` `5`, `ironAgeCoordinator5c3` `2`, `ironAgeCore5c3` `3`, `eraAdvanceReadiness5c3` `2`, `ironAgeUi5c3` `3`) và bổ sung khẳng định Iron Age vào `10` tệp test hiện có (`0` xóa test) → `824 + 15 = 839` tĩnh / `843` runtime |
| **5G-2** | `137` | `843` | `847` | `847` | Thêm `__tests__/ui/eraAssets5g2.test.ts` (`4` ca) → `839 + 4 = 843` tĩnh / `847` runtime |
| **ERA-3** | `140` | `860` | `864` | `864` | Thêm `3` tệp `+17` test (`unifiedLinesEra3a.test.ts` `6`, `v8Migration.test.ts` `7`, `era3bUnifiedUi.test.ts` `4`) và cập nhật nhóm `(a)` theo Hướng A → `843 + 17 = 860` tĩnh / `864` runtime |
| **QA Post-ERA-3** | `141` | `866` | `870` | `870` | Thêm `__tests__/background/qaPostEra3Fixes.test.ts` (`+6` ca) → `866` tĩnh / `870` runtime |
| **ERA-4b** | `145` | `877` | `881` | `881` | Thêm `eraLifecycleCoordinator4b` (`1`), `eraLifecycle4b` (`3`), `v9Migration` (`2`), `era4bUi` (`4`) + `+1` trong `errorCodesAndTranslator` → `877` tĩnh / `881` runtime |
| **ERA-5b** | `147` | `886` | `890` | `890` | Thêm `era5bMultiEraFramework` (`6`), `v10Migration` (`3`) → `886` tĩnh / `890` runtime |
| **ERA-5c-1** | `149` | `896` | `900` | `900` | Thêm `classicalEra5c1` (`5`), `classicalEra5c1Ui` (`5`) → `896` tĩnh / `900` runtime |
| **P8.1** | `153` | `911` | `915` | `915` | Thêm `dayNightCycle` (`5`), `buildingLights` (`2`), `skyClockTracker` (`4`), `dayNightUi` (`4`) → `911` tĩnh / `915` runtime |
| **P7.4 (ERA-5c-2)** | `155` | `921` | `925` | `925` | Thêm `medievalEra5c2` (`5`), `medievalEra5c2Ui` (`5`) → `921` tĩnh / `925` runtime |
| **P7.5 (ERA-5d)** | `158` | `929` | `933` | `933` | Thêm `upgradeBuildingToLevel` (`2`), `multiLevelUpgrade` (`3`), `multiLevelUpgradeUi` (`3`) → `929` tĩnh / `933` runtime |
| **P8.2a–c (ART-1..3)** | `161` | `937` | `941` | `941` | Thêm `spriteExport` (`1`), `spriteBatch1Art2` (`4`), `constructionGenerator` (`3`) → `937` tĩnh / `941` runtime |
| **P6.11 + P7.8a + P8.1b + FOCUS-PRESET-1** | `164` | `951` | `955` | `955` | Thêm `pace2bEraPacing` (`4`), `shopInventoryAndConfirm` (`4`), `v11Migration` (`3`); mở rộng `dayNightCycle` (`5→6`) & `skyClockTracker` (`4→7`); dọn `-1` test `DurationPresetChips` tại `startFocusView` (`6→5`) → `951` tĩnh / `955` runtime |
| **P7.8b (`BUILD-BAR`)** | `165` | `957` | `961` | `961` | Thêm `__tests__/ui/horizontalBuildBar.test.ts` (`+6` ca: draft helpers, persistence/reconciliation, smart pan lock, keyboard controller, atomic `CONFIRM_PLACEMENTS`, UI SSR) & cập nhật khẳng định bỏ `shop-place-now-*` tại `shopInventoryAndConfirm.test.ts` → `957` tĩnh / `961` runtime |
| **P7.8b-FIX** | `166` | `962` | `966` | `966` | Thêm `__tests__/ui/buildGhostInvalidFix.test.ts` (`+5` ca) + dọn 3 file test nháp `09:58` chết trên `PATH_DEFINITION_ID` → `962` tĩnh / `966` runtime |
| **P7.8b-FIX2** | `167` | `965` | `969` | `969` | Thêm `__tests__/ui/buildGhostInvalidFix2.test.ts` (`+3` ca) và cập nhật `buildGhostInvalidFix`, `shopInventoryAndConfirm`, `horizontalBuildBar` → `965` tĩnh / `969` runtime |
| **P7.9 / PATH-1** | `171` | `980` | `984` | `984` | Thêm `4` tệp `+15` ca: `pathSystem` (`5`), `v12Migration` (`2`), `pathTransactions` (`3`), `pathUiAndPerf` (`5`) → `980` tĩnh / `984` runtime |
| **P7.9b / PATH-CORNER** | `172` | `985` | `989` | `989` | Thêm `__tests__/ui/pathCornerAutoTile.test.ts` (`+5` ca) & cập nhật `hook.rows=5` tại `pathUiAndPerf.test.ts` → `985` tĩnh / `989` runtime |
| **P8.5 / ART-4** | `173` | `993` | `997` | `996 PASS` | Thêm `__tests__/ui/stardewOverflowP85.test.ts` (`+8` ca: `overflowTop`, `BUILDING_PALETTE_V2`, bottom-anchored rect & zoom rounding, Y-sort công trình + dân, pixel hit-testing + pass-through, `GridMap` sát biên `y=0`, 5 PNG Stone Stardew `0` quantized, construction full-height & `anchorPx` light anchors) + đồng bộ `10` tệp test liên quan (`0` fail thuộc P8.5; `1` fail pre-existing ở `i18nStaticGuard` trên `DurationPresetChips.tsx`) → `993` tĩnh / `997` runtime |
| **P7.9d / RAIL-CODE** | `174` | `997` | `1,001` | `1,001 PASS` | Xóa `pathCornerAutoTile.test.ts` (`-5` `P7.9b`), thêm `pathRailRules.test.ts` (`+5`, đủ 9 ca biên `a–i` + `64×64` `8px`), `v13Migration.test.ts` (`+2`), mở rộng `pathTransactions.test.ts` (`+1` `UPDATE_PATH_CONNECTIONS` & commit/erase symmetry) & `pathUiAndPerf.test.ts` (`+1` `2×7` khe cỏ `8px` Draft/Confirmed, `Cắt/Nối`, Undo/erase), xóa `DurationPresetChips.tsx` đưa `i18nStaticGuard` & toàn suite về `1,001 / 1,001 PASS` |
| **P7.6 / ERA-5c-3** | `176` | `1,007` | `1,011` | `1,011 PASS` | Thêm `renaissanceEra5c3.test.ts` (`+5`), `renaissanceEra5c3Ui.test.ts` (`+5`), đồng bộ `16` dòng / `65` Band Slots / `42` placeholder / `24` thành tựu / chặn `INDUSTRIAL` trên `spriteExport`, `eraAssets5g2`, `spriteBatch1Art2`, `constructionGenerator`, `classicalEra5c1Ui`, `medievalEra5c2Ui`, `eraAdvanceUi5c2a` (và các test core Era 6) → `1,011 / 1,011 PASS` |
| **P8.6 / ART-5** | `177` | `1,014` | `1,018` | `1,018 PASS` | Thêm `__tests__/ui/bronzeStardewP86.test.ts` (`+7`) + đồng bộ `9` tệp test liên quan → `1,018 / 1,018 PASS` |
| **P8.7-FIX** | `178` | `1,022` | `1,026` | `1,026 PASS` | Thêm `__tests__/ui/ironStardewP87.test.ts` (`+7`: `73` Palette V2, đối chiếu SHA-256 RGBA `0` diff `iron_matrices.md` vs PNG roundtrip, `10` Iron bands Neo-Assyrian + bảo toàn legacy hash, `64/0/1` construction descriptors, đèn đêm đúng 5 slot Iron + tắt 5 slot, overflow `ov=8/16/24`, tên EN/VI, xóa `generate-iron-stardew.ts` & `public/assets/aistudio/`), mở rộng `buildingLights.test.ts` (`+1` fallback footprint center), đồng bộ `spriteExport`, `bronzeStardewP86`, `bronzeBuildingsUi5c2c1`, `eraAdvanceUi5c2c3`, `constructionGenerator` → `1,026 / 1,026 PASS` |
| **P6.12** | `182` | `1,031` | `1,035` | `1,035 PASS` | Thêm `4` tệp (`+9` ca): `p612LifecycleAndAntiSoftlock.test.ts` (`+3` core), `p612AntiSoftlockCoordinator.test.ts` (`+2` background), `v14Migration.test.ts` (`+2` storage), `p612LifecycleUi.test.ts` (`+2` UI); đồng bộ `eraRules`, `eraLifecycle4b`, `bronzeBuildingsHardening5c2c1b`, `villagerBuffsIntegration`, `villagerMapUi`, `eraAdvanceUi5c2c3` → `1,035 / 1,035 PASS` |
| **P8.9** | `183` | `1,036` | `1,040` | `1,040 PASS` | Thêm `__tests__/ui/creditsSettingsP89.test.ts` (`+5`: navigation/main+credits EN/VI, full 14-track grouping & SPDX attribution, empty offline fallback + archive/refresh, XSS & non-HTTPS guard, `PopupShell` integration + `/CREDITS.md` removal & `README.md` link validation); đồng bộ `lofi2MusicUi.test.ts` & `musicPlayerSheet.test.ts`; `i18nStaticGuard` `1,448` khóa EN/VI → `1,040 / 1,040 PASS` |
| **P8.8** | `184` | `1,043` | `1,047` | `1,047 PASS` | Thêm `__tests__/ui/classicalStardewP88.test.ts` (`+7`: `82` Palette V2, SHA-256 RGBA & `0` diff vs `classical_matrices.md` + PNGs, `12` Classical bands Hy–La & `30` placeholders + bảo toàn hash Stone/Bronze/Iron, `64/0/1` construction, đèn đêm đúng `5` sáng / `7` tối kèm `scaleWithLevel`, overflow `ov=8/16/24/32` hit-test, tên EN/VI & `SpriteGallery`/`DetailsModal`/`FocusSceneArea`); đồng bộ `bronzeStardewP86`, `ironStardewP87`, `spriteBatch1Art2`, `constructionGenerator`, `buildingLights` → `1,047 / 1,047 PASS` |
| **P8.10** | `188` | `1,055` | `1,059` | `1,059 PASS` | Thêm `4` tệp `+12` ca (`zeroVillagerAntiSoftlockP810` [core] `2`, `eraAccentP810` [ui] `3`, `headerAndCoinsP810` [ui] `4`, `settingsAttributionP810` [ui] `3`) + đồng bộ `classicalStardewP88.test.ts` & `buildingLights.test.ts` theo tên Classical La Mã Chặng J → `1,059 / 1,059 PASS` |
| **P8.11** | `197` | `1,084` | `1,088` | `1,088 PASS` | Thêm `9` tệp `+29` ca hồi quy (`securityAndInputAuditP811` `4`, `lifecycleTimeConcurrencyAuditP811` `6`, `blockingAndUrlAuditP811` `5`, `musicAndCreditsAuditP811` `3`, `economyAndRewardAuditP811` `3`, `economyInvariantsFuzzP811` `3`, `dateKeyTimezoneAuditP811` `2`, `civMapAndVillagersAuditP811` `1`, `uiA11yAndSessionActionsAuditP811` `2`), ghim đồng hồ `questCoordinator.test.ts`, chuẩn hóa `getLocalDateKey()` ở 10 test suites & JIT warmup `< 20ms` ở `pathUiAndPerf.test.ts` → **`1,088 / 1,088 PASS`** (xanh cả dưới `TZ=Pacific/Honolulu`) |
| **P8.12** | `199` | `1,099` | `1,103` | `1,103 PASS` | Thêm `2` tệp mới (`corruptSchemaMarkerB2P812` `2`, `clockJumpAndSleepB4P812` `6`) và `+7` ca hồi quy trên `domainNormalizer` (`+4`: `localhost` A1 & legacy/`\`/`@` B3) và `blockingCoordinator` (`+3`: 9 exempt schemes/`data:` A2, `localhost` DNR, B3 legacy patterns) → **`1,103 / 1,103 PASS`** (xanh cả dưới `TZ=Pacific/Honolulu`) |
| **P8.13** | `201` | `1,110` | `1,114` | `1,114 PASS` | Thêm `2` tệp mới `+11` ca (`stopwatchSleepModeP813.test.ts` [bg] `7` ca + kiểm toán `toQuestOutcomeDelta`/`dailyStats`/`lifetimeFocusMinutes`, `sleepModeAndErrorBoundaryP813.test.ts` [ui] `4` ca: banner `SLEEP_GAP` EN/VI + frozen clock, `RewardHelpModal`, `ErrorBoundary` fallback/cô lập/recovery, clean guard không `any`/`chrome.idle`), đồng bộ `clockJumpAndSleepB4P812.test.ts` cho ngưỡng `120m` (`+2h` chạy `130m`, `+9h` & `+1d` auto-pause tại `120m`) → **`1,114 / 1,114 PASS`** (xanh cả dưới `TZ=Pacific/Honolulu`) |
| **P8.14** | `204` | `1,119` | `1,123` | `1,123 PASS` | Thêm `3` tệp mới `+9` ca (`tutorialStateMachineP814.test.ts` [core] `4` ca, `tutorialOverlayP814.test.ts` [ui] `4` ca SSR + EN/VI + `SettingsModal`/`TimerView` + quality guard, `tutorialOnboardingFlowP814.test.ts` [integration] `1` ca tích hợp luồng Phương án A: `5m` → `7.5C/25XP` → `Campfire 6C 0s` → `Lv.1→2 = 7C`), giữ nguyên `100%` các suite hiện hữu → **`1,123 / 1,123 PASS`** (xanh cả dưới `TZ=Pacific/Honolulu`) |
| **P8.15** | `207` | `1,131` | `1,135` | `1,135 PASS` | Thêm `3` tệp mới `+12` ca (`themeModeP815.test.ts` [core] `5` ca, `tutorialPolishP815.test.ts` [ui] `4` ca, `themeModeUiP815.test.ts` [ui] `3` ca), đồng bộ 3 tệp test P8.14 sang `19` bước → `1,135 / 1,135 PASS` |
| **P8.15-FIX** | `208` | `1,137` | `1,141` | `1,141 PASS` | Thêm `__tests__/core/tutorialSoftlockMatrixP815Fix.test.ts` (`+6` ca: khóa cứng `c2_finish_session` suốt `RUNNING`/`PAUSED` trong onboarding & Replay và mở khóa khi `COMPLETED`, auto-retreat Give Up / Stopwatch `< 6C` / tiêu Coin, `canAffordTutorialPurchase` & `hasGridPlacementSpace` `map_full_no_space`, ma trận vét cạn `1,560` tổ hợp không dead-end, khớp thưởng động `+5%` `7.88C / 25XP / 1.88C`, static quality guard) & cập nhật `tutorialPolishP815.test.ts` → `1,141 / 1,141 PASS` |
| **P8.16** | `209` | `1,144` | `1,148` | `1,148 PASS` | Thêm `__tests__/ui/buildingHitTestP816.test.ts` (`+6` ca: hit-test 3 tầng `Opaque > Footprint/Construction _c0.._c3 > 44×44 px` sau zoom `50%..150%`, spotlight `c3_select_campfire`, cô lập Build/Path/Expansion & pan threshold, benchmark `10,000 × 30` sprites `19.15 ms / 1.915 µs/call`) + mở rộng `tutorialSoftlockMatrixP815Fix.test.ts` (`+1` ca: whitelist `7 bước bắt buộc × 5 sessionStatus × 2 chế độ = 70` tổ hợp, chữ đúng `sessionStatus` thực, `ABANDONED` lùi ngay về `c2_focus_setup` trước Exit) + đồng bộ `tutorialStateMachineP814`, `tutorialOnboardingFlowP814`, `tutorialPolishP815`, và 4 suite hit-test Stardew → `1,148 / 1,148 PASS` (xanh cả dưới `TZ=Pacific/Honolulu`) |
| **P8.17** | `211` | `1,149` | `1,153` | `1,153 PASS` | Thêm `2` tệp `+5` ca: `__tests__/integration/spriteAssetsDistP817.test.ts` (`+2`: quét toàn bộ asset tĩnh/`VILLAGER_VISUAL_REGISTRY` tồn tại trong `public/` & `dist/`, `0` `Image()` request ở 5 era chưa vẽ PNG, negative cache + warn-once khi thất bại thật) & `__tests__/background/tabsWatcherP817.test.ts` (`+3`: bỏ qua khi `IDLE`, bắt `NO_PROFILES_IN_STORAGE` warn-once khi `RUNNING` + trống profile, vẫn chặn khi có profile hợp lệ); cập nhật `blockingCoordinator.test.ts` & `blockingAndUrlAuditP811.test.ts` theo `Ca 24`, gia cố `pathUiAndPerf.test.ts` (`9`-run median `< 50ms`), và bổ sung assertion EN/VI không còn gợi ý Casual tại `settingsAttributionP810.test.ts` → **`1,153 / 1,153 PASS`** (xanh cả dưới `TZ=Pacific/Honolulu`) |
| **P8.18** | `214` | `1,165` | `1,169` | `1,169 PASS` | Thêm `3` tệp `+16` ca: `__tests__/core/betaEraCapP818.test.ts` (`+5`), `__tests__/storage/backupImportExportP818.test.ts` (`+6`), `__tests__/ui/betaReadinessP818.test.ts` (`+5`); nâng `setMockEraAdvanceEnabledForTest` thành tri-state `boolean \| null` và cập nhật assertion contract P8.18 (`ERA_ADVANCE_ENABLED=true`, trần `CLASSICAL`) trên các suite cũ (`0` bỏ logic test) → **`1,169 / 1,169 PASS`** |
| **P8.19** | `215` | `1,172` | `1,176` | `1,176 PASS` | Thêm `__tests__/ui/medievalStardewP819.test.ts` (`+7`: Palette V2 `90` + `3` ASCII key còn lại, `14/14` SHA-256 RGBA & `'S'` collision rule, bảo toàn hash Stone/Bronze/Iron/Classical + `16` placeholders, đèn đêm đúng `6` sáng / `8` tối + Beacon Tower lớn nhất, EN/VI parity & tên chuẩn, 3-tier hit-test/bottom-anchor `keep`/`survey`/`council`/`windmill`, `_c0.._c3` ở `ov=24/32`); đồng bộ `5` suite cũ (`spriteBatch1Art2`, `bronzeStardewP86`, `ironStardewP87`, `classicalStardewP88`, `constructionGenerator`, `buildingLights`) → **`1,176 / 1,176 PASS`** |
| **P8.3** | `216` | `1,180` | `1,184` | `1,184 PASS` | Thêm `__tests__/ui/renaissanceStardewP83.test.ts` (`+8`: Palette V2 `93/93` đầy ASCII, `16/16` SHA-256 RGBA & shadow-only `'S'`, bảo toàn hash Stone/Bronze/Iron/Classical/Medieval + `0` placeholders / `65/65` band, đèn đêm đúng `7` sáng / `9` tối kèm `survey` lớn nhất & `observatory` 5 điểm bán kính riêng, EN/VI parity & 16 tên chuẩn, 3-tier hit-test/bottom-anchor 5 sprite cao, `_c0.._c3` ở `ov=24/32`, schema v9 / `RELEASE_MAX_ERA` / `5` quyền manifest); đồng bộ `8` suite cũ (`medievalStardewP819`, `classicalStardewP88`, `ironStardewP87`, `bronzeStardewP86`, `constructionGenerator`, `spriteBatch1Art2`, `buildingLights`, `renaissanceEra5c3`) → **`1,184 / 1,184 PASS`** |
| **P8.20** | `219` | `1,200` | `1,204` | `219 / 1,204` | Thêm `3` tệp `+20` ca: `__tests__/core/sunModelP820.test.ts` (`+5`), `__tests__/core/graphicsSettingsP820.test.ts` (`+7`), `__tests__/ui/shadowProjectionP820.test.ts` (`+8` gồm benchmark & 5 quyền manifest); cập nhật `i18nStaticGuard.test.ts` allowlist + domain-verify toàn bộ khóa `settings.graphics.*` |
| **P8.20b** | `219` | `1,204` | `1,208` | `1,208 / 1,208 PASS` | Thêm **`+4` ca**: `shadowProjectionP820.test.ts` (`+2`), `graphicsSettingsP820.test.ts` (`+2`); cập nhật `renaissanceStardewP83.test.ts` (`academy_l16_24` `4205ed8e`) |
| **P8.21** | `221` | `1,219` | `1,223` | `1,223 / 1,223 PASS` | Thêm **`+2` tệp (`+15` ca)**: `skyShaderModelP821.test.ts` (`+9`), `dynamicSkyP821.test.ts` (`+6`) |
| **P8.21b** | `223` | `1,228` | `1,232` | `1,232 / 1,232 PASS` | Thêm **`+2` tệp (`+9` ca)**: `focusGroundP821b.test.ts` (`+6`), `focusGroundUiP821b.test.ts` (`+3`); cập nhật `focusRunningFixes5b3`, `dynamicSkyP821`, `focusSceneArea` |
| **P8.22** | `225` | `1,235` | `1,239` | `1,239 / 1,239 PASS` | Thêm `+2` tệp (`+7` ca): `__tests__/core/mapAtmosphereP822.test.ts` (`+4`), `__tests__/ui/mapAtmosphereUiP822.test.ts` (`+3`); cập nhật `graphicsSettingsP820.test.ts` |
| **P8.23** | `227` | `1,247` | `1,251` | `1,251 / 1,251 PASS` | Thêm `+2` tệp (`+12` ca): nền tảng animation công trình (lửa/nước/khói + sửa tint mặt đất Focus) |
| **P8.23b** | `229` | `1,255` | `1,259` | `1,259 / 1,259 PASS` | Thêm `+2` tệp (`+8` ca): `__tests__/core/workGridSkyP823b.test.ts` (`+5`), `__tests__/ui/workGridSkyUiP823b.test.ts` (`+3`) |
| **P8.24** | `230` | `1,260` | `1,264` | `1,264 / 1,264 PASS` | Thêm `+1` tệp (`+5` ca): `__tests__/core/betaEraLiftP824.test.ts`; cập nhật `betaEraCapP818`, `renaissanceStardewP83`, `betaReadinessP818` |
| **P8.25** | `231` | `1,265` | `1,269` | `1,269 / 1,269 PASS` | Thêm `+1` tệp (`+5` ca): `__tests__/core/indexedV3FormatP825.test.ts` (kế thừa `92`/`162`, round-trip `65/65`, validator edge cases, sprite `16×20` test-only, khóa baseline `<rect>`) |
| **P-Era7-1 (Hiện tại)** | **`233`** | **`1,270`** | **`1,274`** | **`1,274 / 1,274 PASS`** | Thêm `+2` tệp (`+5` ca): `__tests__/core/industrialEra7.test.ts` (`+3`), `__tests__/ui/industrialEra7Ui.test.ts` (`+2`); đồng bộ `29` suite cũ (giữ nguyên toàn bộ hash/kinh tế Era 1–6 & `RELEASE_MAX_ERA = 'RENAISSANCE'`) |

---

## 3. Bảng Kiểm Kê Chi Tiết Từng Tệp (Ảnh chụp lịch sử mốc `141` Tệp / `866` Tĩnh / `870` Thực Tế; `47` tệp thêm từ `ERA-4b → P8.10` xem tóm tắt ở Mục 2)

### 3.1. `__tests__/background/` (35 tệp · 246 tĩnh · 250 thực tế — mốc lịch sử)

| # | Tệp | Tĩnh | Thực tế | Thời lượng | Trạng thái |
|---:|---|---:|---:|---:|---|
| 1 | `__tests__/background/awardsIntegration.test.ts` | 6 | 6 | 3182 ms | 6/6 PASS |
| 2 | `__tests__/background/blockingCoordinator.test.ts` | 9 | 9 | 1095 ms | 9/9 PASS |
| 3 | `__tests__/background/bronzeBuildings5c2c1.test.ts` | 5 | 5 | 2999 ms | 5/5 PASS |
| 4 | `__tests__/background/bronzeBuildingsHardening5c2c1b.test.ts` | 5 | 5 | 2478 ms | 5/5 PASS |
| 5 | `__tests__/background/bronzeVillagers5c2c2.test.ts` | 4 | 4 | 595 ms | 4/4 PASS |
| 6 | `__tests__/background/civilizationBonusIntegration.test.ts` | 5 | 5 | 2720 ms | 5/5 PASS |
| 7 | `__tests__/background/civilizationConcurrency.test.ts` | 11 | 11 | 2844 ms | 11/11 PASS |
| 8 | `__tests__/background/civilizationMessages.test.ts` | 15 | 15 | 1860 ms | 15/15 PASS |
| 9 | `__tests__/background/civilizationTransactionAudit.test.ts` | 13 | 13 | 1486 ms | 13/13 PASS |
| 10 | `__tests__/background/constructionJobsIntegration.test.ts` | 2 | 2 | 1479 ms | 2/2 PASS |
| 11 | `__tests__/background/devGodMode5e2b.test.ts` | 5 | 5 | 595 ms | 5/5 PASS |
| 12 | `__tests__/background/economyBonusIntegration.test.ts` | 4 | 4 | 1329 ms | 4/4 PASS |
| 13 | `__tests__/background/eraAdvance5c2a.test.ts` | 5 | 5 | 1768 ms | 5/5 PASS |
| 14 | `__tests__/background/eraAdvanceE2e5c2c3.test.ts` | 2 | 2 | 538 ms | 2/2 PASS |
| 15 | `__tests__/background/eraAdvanceHardening5c3.test.ts` | 5 | 5 | 619 ms | 5/5 PASS |
| 16 | `__tests__/background/errorCodesAndTranslator.test.ts` | 4 | 4 | 1558 ms | 4/4 PASS |
| 17 | `__tests__/background/founderSelection.test.ts` | 3 | 3 | 3466 ms | 3/3 PASS |
| 18 | `__tests__/background/ironAgeCoordinator5c3.test.ts` | 2 | 2 | 665 ms | 2/2 PASS |
| 19 | `__tests__/background/lifecycleRecovery.test.ts` | 16 | 20 | 1684 ms | 20/20 PASS |
| 20 | `__tests__/background/messageHandler.test.ts` | 10 | 10 | 1490 ms | 10/10 PASS |
| 21 | `__tests__/background/messageValidation.test.ts` | 4 | 4 | 1532 ms | 4/4 PASS |
| 22 | `__tests__/background/musicCoordinator.test.ts` | 11 | 11 | 2181 ms | 11/11 PASS |
| 23 | `__tests__/background/pomodoroAlarmValidation.test.ts` | 14 | 14 | 1771 ms | 14/14 PASS |
| 24 | `__tests__/background/pomodoroBreakBlocking.test.ts` | 10 | 10 | 1519 ms | 10/10 PASS |
| 25 | `__tests__/background/pomodoroPhaseTransition.test.ts` | 7 | 7 | 1636 ms | 7/7 PASS |
| 26 | `__tests__/background/questCoordinator.test.ts` | 13 | 13 | 1906 ms | 13/13 PASS |
| 27 | `__tests__/background/recruitVillager.test.ts` | 2 | 2 | 1671 ms | 2/2 PASS |
| 28 | `__tests__/background/sessionCoordinator.test.ts` | 6 | 6 | 1591 ms | 6/6 PASS |
| 29 | `__tests__/background/sessionIntegrity.test.ts` | 22 | 22 | 1466 ms | 22/22 PASS |
| 30 | `__tests__/background/sessionJobAssignment5e2.test.ts` | 3 | 3 | 1534 ms | 3/3 PASS |
| 31 | `__tests__/background/sessionNotifications.test.ts` | 8 | 8 | 1501 ms | 8/8 PASS |
| 32 | `__tests__/background/upgradeBuilding.test.ts` | 4 | 4 | 1699 ms | 4/4 PASS |
| 33 | `__tests__/background/ux2PomodoroCountdownSettlement.test.ts` | 2 | 2 | 1466 ms | 2/2 PASS |
| 34 | `__tests__/background/villagerBuffsIntegration.test.ts` | 3 | 3 | 1588 ms | 3/3 PASS |
| 35 | `__tests__/background/qaPostEra3Fixes.test.ts` | 6 | 6 | 380 ms | 6/6 PASS |

#### Danh sách tên ca kiểm thử thực thi (`node:test`)

- **`__tests__/background/awardsIntegration.test.ts`** (6 ca):
  1. Awards Integration: completed focus sessions unlock awards (unseen), while abandoned/short <5m sessions do NOT
  2. Awards Integration: Campfire instant place + place job completion + quest claim + perfect_day + founder + recruit update Awards
  3. Awards Integration (Builder): unstarted ACTIVE and PENDING place jobs do NOT increment on queue or cancel; Campfire (0s) increments immediately and async place increments once on completion
  4. Awards Integration: validates MARK_AWARDS_SEEN payload and rolls back Awards on storage failure
  5. Dev God Mode: DEV_UNLOCK_ALL_AWARDS and DEV_RESET_AWARDS mutate fq_awards without touching Coins/XP
  6. Awards Integration (Builder Cap & Placement Limits): blocks Campfire (>3), Totem (>3), Elder Hut (>2) with structured EN/VI error and hits Builder Lv.5 cleanly within 17-building Stone Age cap
- **`__tests__/background/blockingCoordinator.test.ts`** (9 ca):
  1. BlockingCoordinator: empty allowlist creates rule blocking all external web pages
  2. BlockingCoordinator: allowlist with domains populates excludedRequestDomains properly
  3. BlockingCoordinator: clearBlockingRules removes all active DNR rules
  4. BlockingCoordinator: reconcile activates rules for RUNNING and clears for PAUSED/idle/completed
  5. BlockingCoordinator: redirectAlreadyOpenBlockedTabs redirects non-allowlisted tabs and leaves allowlisted tabs alone
  6. BlockingCoordinator: redirectAlreadyOpenBlockedTabs handles empty allowlist by redirecting all external tabs
  7. BlockingCoordinator: DNR rule condition specifies strictly main_frame, preserving embedded content (iframes, audio, media, CDN)
  8. BlockingCoordinator: handleTabUpdate redirects non-allowlisted tab and preserves allowlisted and internal tabs
  9. BlockingCoordinator: Embedded content preservation guarantees
- **`__tests__/background/bronzeBuildings5c2c1.test.ts`** (5 ca):
  1. 5C-2c-1 Scope Invariants: ERA_ADVANCE_ENABLED stays false, VILLAGER_ROLES stays 3 Stone roles, and Stone Age catalog is untouched
  2. 5C-2c-1 Catalog, Specs, Placement Limits & Upgrade Rules: exact match with docs/BRONZE_AGE_DESIGN.md
  3. 5C-2c-1 Pure Unlock Evaluator: enforces Era, Prerequisite (excluding under-construction), Villager count, and Role gates
  4. 5C-2c-1 Global Era CoinBonus Cap: enforces +150% in STONE_AGE and +250% in BRONZE_AGE across helper, Coordinator, SessionCoordinator & simulator
  5. 5C-2c-1 Coordinator & Simulator Parity: places Bronze buildings with prerequisite/role/villager checks, advances jobs & upgrades Bronze Longhouse
- **`__tests__/background/bronzeBuildingsHardening5c2c1b.test.ts`** (5 ca):
  1. 5C-2c-1b Background Migration v7 + Persistence: preserves Bronze buildings across StorageManager & MigrationRunner
  2. 5C-2c-1b Background Coordinator Cross-Chunk Placement: places Bronze Longhouse (4x2) & Irrigated Field (3x3) across negative/positive seams while enforcing Town Hall role gate
  3. 5C-2c-1b Background Coordinator Upgrades: rejects Stone Lv.5 BUILDING_MAX_LEVEL in BRONZE_AGE and applies Elder -30% discount on Bronze Forge
  4. 5C-2c-1b Background Coordinator Cancel & Remove: 100% vs 50% cancel refunds, slot release on removeBuilding, and prerequisite re-locking
  5. 5C-2c-1b Background Kill Switch Guard: ERA_ADVANCE_ENABLED defaults to false and blocks advanceEra
- **`__tests__/background/bronzeVillagers5c2c2.test.ts`** (4 ca):
  1. 5C-2c-2 Background: Longhouse gate, Bronze recruitment independent cost curve, demolish guard & atomic storage rollback
  2. 5C-2c-2 Background: Smith place discount, Mason time discount, Guild+Merchant CoinBonus (Coins only), zero Elder/Woodworker cross-leak, refund parity
  3. 5C-2c-2 ExtensionClient Simulator Parity: Longhouse recruit, Smith/Mason job cost & duration, and demolish guard
  4. 5C-2c-2b Audit Hardening: invalid role guard, Promise.all concurrency serialization, and zero stats/quests/awards mutation
- **`__tests__/background/civilizationBonusIntegration.test.ts`** (5 ca):
  1. Civilization Bonus Integration: Base session produces standard rewards with zero buildings
  2. Civilization Bonus Integration: Active economy building boosts session coin rewards additively after completion
  3. Civilization Bonus Integration: Decorative and Focus Support buildings do not affect coin rewards
  4. Civilization Bonus Integration: Multiple economy buildings stack additively
  5. Civilization Bonus Integration: Removing building immediately revokes its CoinBonus
- **`__tests__/background/civilizationConcurrency.test.ts`** (11 ca):
  1. Test A: Concurrent placement at non-overlapping positions preserves both buildings without lost updates
  2. Test B: Concurrent purchase with insufficient combined balance serializes safely without negative balance
  3. Test C: Concurrent placement and removal preserves valid serial execution and eliminates orphaned cells
  4. Test D: Concurrent building placement and land expansion preserves both mutations and accurate Coins balance
  5. Test E: Concurrent land expansion at distinct origins serializes progressive pricing cleanly
  6. Test F: Storage adapter failure rolls back state and does not poison CoinBonus cache
  7. Test G: Concurrent placement on the exact same coordinate rejects collision and deducts coins once
  8. Test H: CoinBonus cache updates immediately on construction job completion and reflects on next session
  9. Test I: EXPAND_LAND storage failure rolls back chunk and Focus Coins atomically
  10. Test J: Concurrent EXPAND_LAND on identical origin succeeds once and deducts Coins once
  11. Test K: Concurrent EXPAND_LAND on different origins with Coins for 1 blocks second safely
- **`__tests__/background/civilizationMessages.test.ts`** (15 ca):
  1. Civilization Messages: GET_CIVILIZATION_STATE returns pristine initial state
  2. Civilization Messages: PLACE_BUILDING rejects unknown definition
  3. Civilization Messages: PLACE_BUILDING rejects invalid or out-of-bounds coordinates
  4. Civilization Messages: PLACE_BUILDING enforces unlock requirements (level & focus minutes)
  5. Civilization Messages: PLACE_BUILDING rejects when player has insufficient coins
  6. Civilization Messages: PLACE_BUILDING atomic transaction deducts coins and commits state
  7. Civilization Messages: PLACE_BUILDING rejects collision and preserves player balance (atomic rollback)
  8. Civilization Messages: Concurrent purchases serialize safely without negative balance
  9. Civilization Messages: REMOVE_BUILDING frees occupancy and updates storage
  10. Civilization Messages: REMOVE_BUILDING rejects non-existent building ID
  11. Civilization Messages: EXPAND_LAND queues clearing job, unlocks after 60m Focus, and deducts Coins atomically
  12. Civilization Messages: EXPAND_LAND rejects deprecated direction/slotIndex and supports negative origin coordinates
  13. Civilization Messages: EXPAND_LAND rejects non-adjacent isolated origin without deducting Coins
  14. Civilization Messages: EXPAND_LAND enforces Level gate, Coins gate, alignment, and IEEE-754 float balance
  15. Civilization Messages: GET_CIVILIZATION_STATE rejects legacy 10x10 state and re-seeds clean 8x8 state
- **`__tests__/background/civilizationTransactionAudit.test.ts`** (13 ca):
  1. Audit 1: executeCivilizationTransaction rejects invalid deductCoins inputs without mutating storage
  2. Audit 2: Corrupt economy or invalid candidate state aborts transaction before commit
  3. Audit 3: Partial storage write failure executes rollback compensation and restores exact prior state
  4. Audit 4: Rollback failure is NOT swallowed and reports both primary write and rollback errors
  5. Audit 5: Storage read failure on transaction start aborts cleanly under mutex
  6. Audit 6: Concurrent mutation arriving while prior transaction is handling rollback serializes safely
  7. Audit 7: Settlement occurring concurrently with Campfire placement or completed job receives consistent state with zero stale window
  8. Audit 8: Settlement occurring concurrently with building removal immediately revokes bonus without stale credit
  9. Audit 9: Fresh Service Worker instance rehydrates CoinBonus cache accurately from persisted state
  10. Audit 10: Corrupt CivilizationState re-initializes cleanly via executeCivilizationTransaction
  11. Audit 11: updateCivilizationState cannot overwrite newer state with stale snapshot
  12. Audit 12: Corrupt storage data does NOT deadlock when concurrent mutation arrives
  13. Audit 13: onCommitted hook error does not cause caller to receive false failure after successful commit
- **`__tests__/background/constructionJobsIntegration.test.ts`** (2 ca):
  1. Stage A Integration: Campfire instant (0 crew, 0s), crew gating, Focus settlement & GiveUp/ShortStopwatch give 0s
  2. Stage A Integration: CANCEL_CONSTRUCTION_JOB 100% vs 50% refund, upgrade cascade, place grid release, expand duplicate guard, recruit wakeup
- **`__tests__/background/devGodMode5e2b.test.ts`** (5 ca):
  1. 5E-2b Part B Security: Production MessageHandler rejects DEV_* actions and default time scale is 1x
  2. 5E-2b Part B Economy, Buildings, Land, Villagers & Era Readiness preserve all invariants
  3. 5E-2b Part B Speed, Skip Focus Wait, Complete Jobs & Give Up still grants 0 Coins/XP
  4. 5E-2b Part B Quests, Calendar Rollover, Export/Import JSON & Reset All Data
  5. 5C-2c-3 Dev Tools: bronze_started preset & Web Preview Era switch override remain isolated
- **`__tests__/background/economyBonusIntegration.test.ts`** (4 ca):
  1. Economy bonus integration: Countdown settlement applies additive bonuses exactly once
  2. Economy bonus integration: completing the same Countdown twice never double-credits bonuses
  3. Economy bonus integration: Stopwatch settlement applies the bonus without touching XP
  4. Economy bonus integration: no bonus provider preserves existing reward values exactly
- **`__tests__/background/eraAdvance5c2a.test.ts`** (5 ca):
  1. 5C-2a kill switch: ERA_ADVANCE_ENABLED constant defaults to false
  2. 5C-2a pure core: getNextEra & applyEraAdvance transition STONE_AGE -> BRONZE_AGE deterministically without touching other fields
  3. 5C-2a coordinator: default switch OFF blocks ADVANCE_ERA with ERA_ADVANCE_DISABLED and keeps state untouched
  4. 5C-2a coordinator: validates unmet requirements, coins-only shortfall, IEEE-754 exact deduction, strict 2-key write, rollback, and concurrency
  5. 5C-2a MessageHandler & extensionClient simulator parity
- **`__tests__/background/eraAdvanceE2e5c2c3.test.ts`** (2 ca):
  1. 5C-2c-3 E2E Guard: default kill-switch blocks ADVANCE_ERA & Stone Age blocks Bronze villager recruitment
  2. 5C-2c-3 E2E Lifecycle: Stone -> Bronze advance, Longhouse + 3 Bronze villagers, Town Hall unlock, Focus reward CoinBonus cap & XP independence, rollback & data isolation
- **`__tests__/background/eraAdvanceHardening5c3.test.ts`** (5 ca):
  1. 5C-3 B1: ERA_ADVANCE_ENABLED defaults to false and production vite config locks default OFF
  2. 5C-3 B2: Flag matrix verifies coordinator & simulator behavior under both false and true
  3. 5C-3 B3: Concurrent advanceEra + placeBuilding are serialized via StorageMutex without double-spending Coins
  4. 5C-3 B4 ("Duong lui"): Turning flag OFF while save is already BRONZE_AGE preserves all unlocked content and blocks only new advances
  5. 5C-3 B3: Legacy v1 -> v7 migration preserves Stone save and awardsEngine reads bronzeVillagers cleanly
- **`__tests__/background/errorCodesAndTranslator.test.ts`** (4 ca):
  1. ErrorCodes: every defined ErrorCode produces explicit EN and VI localization without leaking to generic fallback
  2. ErrorTranslator: interpolates params accurately and supports buildingId/buildingDefinitionId
  3. ErrorTranslator: masks unknown internal or raw technical errors behind safe generic message
  4. MessageHandler + Coordinators propagate errorCode and errorParams cleanly while preserving English .error strings
- **`__tests__/background/founderSelection.test.ts`** (3 ca):
  1. Chặng D Backend: SELECT_FOUNDER persists role once, unlocks 1-crew builds, rejects duplicate selection & bad roles
  2. Chặng D Simulator: extensionClient supports SELECT_FOUNDER & duplicate rejection consistently
  3. Chặng D Display & Rename: Founder renders on MapGridView & FocusSceneArea, and Rock Shelter/Hang trú ẩn rename preserves ID
- **`__tests__/background/ironAgeCoordinator5c3.test.ts`** (2 ca):
  1. 5C-3 Coordinator: Bronze -> Iron advance, Iron Hall placement/upgrade, Metallurgist discount, Architect expand discount, and Demolish guard
  2. 5C-3 Simulator parity: extensionClient executes Bronze -> Iron advance, Iron recruitment, Architect expand discount & Iron Hall guard
- **`__tests__/background/lifecycleRecovery.test.ts`** (20 ca):
  1. Lifecycle Recovery: Heartbeat alarm is scheduled with 1-min period and deduplicated
  2. Lifecycle Recovery [Case A]: SW suspend while Chrome is open preserves wall-clock elapsed focus
  3. Lifecycle Recovery [Case B]: Browser crash/shutdown during STOPWATCH interrupts with 0 rewards and saves verified minutes
  4. Lifecycle Recovery [Case B]: Browser crash during POMODORO_STOPWATCH awards completed intervals and logs partial minutes
  5. Lifecycle Recovery [Case C]: Pause duration is excluded from focus checkpoints
  6. Lifecycle Recovery [Case D]: Pomodoro break duration is excluded from focus checkpoints
  7. Lifecycle Recovery: Duplicate startup events do not duplicate stats or recovery processing
  8. Lifecycle Recovery [P0]: Pomodoro Countdown closed after 1/4 intervals awards 0 Coins/XP and logs 25m to Daily Stats
  9. Lifecycle Recovery [P0]: Pomodoro Countdown closed after 3/4 intervals awards 0 Coins/XP and logs 75m to Daily Stats
  10. Lifecycle Recovery [P0]: Pomodoro Countdown closed mid-interval awards 0 Coins/XP and preserves verified minutes without downtime
  11. Lifecycle Recovery [P0]: Target time passing during downtime does NOT award completion for Pomodoro Countdown
  12. Lifecycle Recovery [P0]: Duplicate recovery calls for Pomodoro Countdown are strictly idempotent
  13. Lifecycle Recovery [P0]: Pomodoro Countdown completing 100% of intervals awards full planned rewards
  14. Lifecycle Recovery [P1]: Countdown with 1 minute downtime interrupts and counts 0 downtime as focus
  15. Lifecycle Recovery [P1]: Countdown with 3 minutes downtime interrupts and counts 0 downtime as focus
  16. Lifecycle Recovery [P1]: Countdown with 4 minutes 59 seconds downtime interrupts and counts 0 downtime as focus
  17. Lifecycle Recovery [P1]: Countdown with 5 minutes downtime interrupts and counts 0 downtime as focus
  18. Lifecycle Recovery [P1]: Countdown with 15 minutes (> 5m) downtime interrupts and counts 0 downtime as focus
  19. Lifecycle Concurrency: Heartbeat running concurrently with Pause does not corrupt PAUSED state
  20. Lifecycle Concurrency: Concurrent finish and recovery serialize safely without duplicate rewards
- **`__tests__/background/messageHandler.test.ts`** (10 ca):
  1. MessageHandler: handles profile lifecycle messages cleanly
  2. MessageHandler: handles session messages and rejects invalid payloads safely
  3. Allowlist Protection: 1. No active session -> adding and removing domain succeeds
  4. Allowlist Protection: 2. Countdown RUNNING -> ADD_DOMAIN and REMOVE_DOMAIN are strictly rejected
  5. Allowlist Protection: 3. Stopwatch RUNNING -> ADD_DOMAIN and REMOVE_DOMAIN are strictly rejected
  6. Allowlist Protection: 4. Countdown PAUSED -> Allowlist modification rejected & domain manager throws
  7. Allowlist Protection: 5. Stopwatch PAUSED -> Allowlist modification rejected
  8. Allowlist Protection: 6. SWITCH_PROFILE during active session is strictly rejected
  9. Allowlist Protection: 7. After session completion / give up -> allowlist editing unlocks normally
  10. Allowlist Protection: 8. Background Service Worker restart during active session preserves allowlist protection
- **`__tests__/background/messageValidation.test.ts`** (4 ca):
  1. Message Validation: Rejects invalid or unknown message actions
  2. Message Validation: START_SESSION validates mode, targetMinutes, and profileId
  3. Message Validation: PLACE_BUILDING validates definitionId and position coordinates
  4. Message Validation: REMOVE_BUILDING and EXPAND_LAND validate payloads
- **`__tests__/background/musicCoordinator.test.ts`** (11 ca):
  1. MusicCoordinator: Play, Pause, Resume, Stop, Seek, Volume/Mute, Next, Previous
  2. MusicCoordinator: Repeat modes (off, all, one), Shuffle, Position sync & Error events
  3. MusicCoordinator: Service Worker restart recovery syncs with live Offscreen Document and recovers if closed
  4. MusicCoordinator: never stores MP3 binary data in storage, only lightweight playback state
  5. deriveMusicIntent: pure intent truth table covers Running, Paused, Break, Terminal, and Idle
  6. LOFI-2 Session + Music Sync: Pause/Resume and Pomodoro Break never alter manual music playback state
  7. MusicCoordinator: dynamic online catalog cache TTL (6h), new-track auto-discovery, and offline fallback
  8. ChromeOffscreenAdapter single-flight guard + createOffscreenAudioController event handling
  9. MusicCoordinator: preserves cache on malformed JSON / invalid schema, handles disappeared track, and supports offline first-open Retry
  10. LOFI-2 Session + Music Sync: always stops music cleanly on session end, preserves preferences, safely ignores legacy fields, and stops orphaned playback
  11. SessionCoordinator Hook Isolation: music hooks never hold StorageMutex and errors never alter session rewards
- **`__tests__/background/pomodoroAlarmValidation.test.ts`** (14 ca):
  1. Alarm validation 1: valid Stopwatch FOCUS alarm is accepted
  2. Alarm validation 2: valid Stopwatch SHORT_BREAK alarm is accepted and transitions to FOCUS
  3. Alarm validation 3: valid Stopwatch LONG_BREAK alarm is accepted and starts the next cycle
  4. Alarm validation 4: malformed or forged alarm names are rejected
  5. Alarm validation 5: an alarm from a different session is rejected
  6. Alarm validation 6: an alarm for a different interval is rejected
  7. Alarm validation 7: an alarm for a different phase is rejected
  8. Alarm validation 8: a self-created break alarm already consumed by lifecycle reconciliation is ignored, not reported as forged
  9. Alarm validation 9: the Countdown finish alarm cannot impersonate a Stopwatch stage alarm
  10. Alarm validation 10: a Stopwatch stage alarm cannot drive a Countdown session
  11. Alarm validation 11: Short Break is not skipped by a stale FOCUS alarm
  12. Alarm validation 12: Long Break is not skipped by stale Focus or Short Break alarms
  13. Alarm validation 13: duplicate delivery of a valid alarm does not double reward
  14. Alarm validation 14: identity checks run before any state mutation
- **`__tests__/background/pomodoroBreakBlocking.test.ts`** (10 ca):
  1. Break blocking 1: FOCUS blocks a website outside the allowlist
  2. Break blocking 2: SHORT_BREAK disables DNR and the navigation redirect for non-allowlisted websites
  3. Break blocking 3: LONG_BREAK disables DNR and the navigation redirect for non-allowlisted websites
  4. Break blocking 4: PAUSE disables DNR/navigation blocking and reports blocking inactive
  5. Break blocking 5: SHORT_BREAK ending restores FOCUS DNR blocking
  6. Break blocking 6: LONG_BREAK ending restores FOCUS DNR blocking in the next cycle
  7. Break blocking 7: an in-flight old FOCUS apply cannot re-enable DNR after the break clears it
  8. Break blocking 8: an allowlisted website is not redirected during FOCUS
  9. Break blocking 9: DNR blocking scope remains main_frame only
  10. Break blocking 10: Break disables all blocking mechanisms, not just DNR rules
- **`__tests__/background/pomodoroPhaseTransition.test.ts`** (7 ca):
  1. Pomodoro phase transition A: Focus 1 completes into a real Short Break and a stale ADVANCE cannot skip it
  2. Pomodoro phase transition B: Short Break ending starts Focus interval 2 with a fresh Focus alarm
  3. Pomodoro phase transition C: Focus 2 of the cycle enters Long Break without advancing the cycle
  4. Pomodoro phase transition D: Long Break ending starts Cycle 2 at Interval 1 Focus
  5. Pomodoro blocking E: DNR rules are ON in Focus, OFF in Short/Long Break, ON again in Focus
  6. Pomodoro stale alarm F: an old Focus alarm cannot end a Break and an old Break alarm cannot end a new Focus
  7. Pomodoro duplicate completion G: replaying completion requests only settles rewards once
- **`__tests__/background/questCoordinator.test.ts`** (13 ca):
  1. Stage 2b Step 0a: Quest Pool catalog, slot rewards & Daily/Weekly reward caps match specification exactly
  2. Stage 2b Session Invariant: Quest integration leaves session Coins/XP/Level/DailyStats bit-for-bit identical across all modes
  3. Stage 2b Invariant: Give Up, INTERRUPTED, Stopwatch <5m, Pomo Stopwatch 0-interval, Pomo Stopwatch BROWSER_CLOSED, and Reset NEVER touch fq_quests
  4. Stage 2b Resilience: Missing or corrupted fq_quests self-heals safely on session completion without breaking economy/stats
  5. Stage 2b Error Isolation: Quest calculation failure logs warning and STILL commits session, economy, and dailyStats
  6. Stage 2b Atomicity & Rollback: Partial setMultiple failure rolls back session, economy, dailyStats, and quests
  7. Stage 2b Midnight 00:00 Crossover & Period Rollovers (Daily midnight, Weekly Monday, Anti-Clock-Rollback)
  8. Stage 2b QuestCoordinator.claimQuestReward: flat Coins/XP, IEEE-754 precision, calculatePlayerLevel, and NEVER mutates fq_daily_stats
  9. Stage 2b QuestCoordinator Claim rejections: QUEST_EXPIRED, QUEST_ALREADY_CLAIMED, QUEST_NOT_COMPLETED, anti-rollback ledger
  10. Stage 2b Concurrency: parallel CLAIM_QUEST_REWARD double-claim prevention & Claim vs completeCountdown serialization
  11. Stage 2b MessageHandler & ErrorTranslator (EN/VI): validation, errorCodes, and zero sensitive leaks
  12. Stage 2b ExtensionClient Simulator: deterministic GET_QUEST_STATE, CLAIM_QUEST_REWARD & completed session sync
  13. Milestone 5D-1 Coordinator: SW restart & same-day getQuestState do not reroll; inactive pool quests cannot be claimed mid-period
- **`__tests__/background/recruitVillager.test.ts`** (2 ca):
  1. Villager V2 Integration: 1-Cave cap, Lv1->5 upgrade capacity, exponential recruit cost, demolish guard, zero reward pollution
  2. Villager V2 Demolish Empty Cave & Concurrency Mutex + Storage Rollback
- **`__tests__/background/sessionCoordinator.test.ts`** (6 ca):
  1. SessionCoordinator: completes full Countdown lifecycle with alarms, rewards, stats, and notification
  2. SessionCoordinator: handles Pause, Resume, limit of 2, and Auto-Resume after 5 mins
  3. SessionCoordinator: Countdown Give Up awards 0 Coins/XP but records actual focus minutes in stats
  4. SessionCoordinator: Stopwatch below 5 minutes awards 0 coins, but Stopwatch at 30 minutes awards 1.2x tier and 240 mins awards 2.5x tier
  5. SessionCoordinator: Service Worker rehydration catches up Countdown completed during sleep
  6. SessionCoordinator: duplicate finishStopwatch calls do not duplicate rewards (idempotent)
- **`__tests__/background/sessionIntegrity.test.ts`** (22 ca):
  1. Session Integrity [Test 1]: Top-level evaluation does not execute premature recovery
  2. Session Integrity [Test 2]: Browser Startup with missing session marker preserves RUNNING session
  3. Session Integrity [Test 3]: Countdown target elapsed while browser closed -> interrupted with 0 rewards (downtime not converted to focus)
  4. Session Integrity [Test 4]: Extension Disable/Re-enable interrupts Countdown and Stopwatch with 0 rewards
  5. Session Integrity [Test 5]: Service Worker Wake-up with marker intact preserves session
  6. Session Integrity [Test 6]: Startup Event Deduplication (onStartup + onExtensionLoaded startup)
  7. Session Integrity [Test 7]: Enable Event Deduplication (onEnabled + onExtensionLoaded enable)
  8. Session Integrity [Test 8]: Missing marker with UNKNOWN lifecycle does NOT interrupt or penalize
  9. Session Integrity [Test 9]: Extension Reload classifies reason EXTENSION_RELOADED and applies policy
  10. Session Integrity [Test 10]: Extension Update preserves active session and does NOT penalize
  11. Session Integrity [Test 11]: Concurrent recovery calls execute through single transaction
  12. Session Integrity [Test 12]: Pause on Browser Restart - under 5m restores PAUSED, over 5m auto-resumes
  13. Session Integrity: Pause clears blocking immediately; Resume restores blocking and redirects tabs
  14. Session Integrity: Stale Pause Alarm from different pause or session is safely ignored
  15. Lifecycle Priority [Sequential]: onStartup then onExtensionLoaded(startup) does not duplicate rewards or daily stats
  16. Lifecycle Priority [Sequential]: onExtensionLoaded(startup) then onStartup does not duplicate recovery
  17. Lifecycle Priority [Sequential]: onInstalled(update) then onExtensionLoaded(reload) overrides update with reload penalty
  18. Lifecycle Priority [Sequential]: onExtensionLoaded(reload) then onInstalled(update) preserves reload result
  19. Lifecycle Priority [Concurrent]: onInstalled(update) in-flight does NOT drop incoming onExtensionLoaded(reload)
  20. Lifecycle Priority [Concurrent]: onExtensionLoaded(reload) in-flight safely subsumes incoming onInstalled(update)
  21. Lifecycle Priority [Sequential]: onEnabled then onExtensionLoaded(enable) applies penalty exactly once
  22. Lifecycle Priority [Sequential]: onExtensionLoaded(enable) then onEnabled applies penalty exactly once
- **`__tests__/background/sessionJobAssignment5e2.test.ts`** (3 ca):
  1. 5E-2 Integration: START_SESSION rejects invalid assignedJobIds atomically without mutating session or activeProfileId
  2. 5E-2 Integration: assignedJobIds & autoContinueJobs settle prioritized jobs on completion, ignore breaks/abandoned/short, and skip cancelled jobs
  3. 5E-2 Simulator Parity: extensionClient.ts validates and settles manual assignedJobIds on Stopwatch completion
- **`__tests__/background/sessionNotifications.test.ts`** (8 ca):
  1. Notifications 1 & 5: Countdown completion notifies ONCE with duration and deduplicates repeated alarms/calls
  2. Notifications 2 & 7: Pomodoro Countdown distinguishes Break/Focus phase notifications from 100% session completion
  3. Notifications 3: Stopwatch >= 5m and Pomodoro Stopwatch >= 1 interval notify cleanly on finishStopwatch()
  4. Notifications 4: Silent on Pause, Give Up, Stopwatch < 5m, Pomodoro Stopwatch 0 intervals, Reload, Browser Close
  5. Notifications 6: Service Worker wake near Countdown completion dispatches exactly 1 notification
  6. Notifications 8 & 9: Bidirectional Error Isolation between Music Player and Session Notifications
  7. Notifications 10: Respects notificationsEnabled=false while soundEffects chime stays independent
  8. Notifications 11 (Stage 6): All 7 dispatch paths localize EN & VI with half-up 2-decimal Coin formatting (e.g. 7.875 -> 7.88)
- **`__tests__/background/upgradeBuilding.test.ts`** (4 ca):
  1. Stage 5C-1 Handler & Coordinator: UPGRADE_BUILDING validates payload strictly and enforces gates
  2. Stage 5C-1 Reward Integration: upgrading L1->L5 deducts exact Coins, updates CoinBonus after completion without touching dailyStats/quests, XP unchanged
  3. Stage 5C-1 Concurrency & Rollback: concurrent upgrades enforce expectedLevel and storage failure rolls back without cache poison
  4. Stage 5C-1 Placement Cap & 50% Demolish Refund: enforces 4 Economy max, refunds 50% of base + upgrades, and handles rollback
- **`__tests__/background/ux2PomodoroCountdownSettlement.test.ts`** (2 ca):
  1. UX-2 Backend Regression: POMODORO_COUNTDOWN Give Up after 2 completed intervals leaves economy unchanged and logs focus minutes
  2. UX-2 Backend Regression: POMODORO_COUNTDOWN interrupted (EXTENSION_RE_ENABLED) after N intervals leaves economy unchanged; 100% completion credits ONCE
- **`__tests__/background/villagerBuffsIntegration.test.ts`** (3 ca):
  1. VillagerBuffs Integration: SW restart rehydration, Countdown/Stopwatch Coin scaling, and zero XP/Stats/Quest scaling
  2. VillagerBuffs Integration: Elder discounts ONLY building upgrades (never recruit/place) & Woodworker discounts land expansion (level gate unchanged)
  3. VillagerBuffs Integration: Concurrent Promise.all mutations serialize cleanly & partial failure rolls back cache and state

### 3.2. `__tests__/core/` (48 tệp · 333 tĩnh · 333 thực tế) — Bổ sung mới tới `P8.1`
- **`__tests__/core/dayNightCycle.test.ts`** (5 ca):
  1. P8.1 Day/Night Config: 6 phases sum to exact 24 real minutes (1,440,000 ms) with capped darkness
  2. P8.1 getTimeOfDay: starts at morning (bright daytime) and handles edge/corrupt inputs safely
  3. P8.1 getTimeOfDay: resolves all 6 phase boundaries accurately
  4. P8.1 getTimeOfDay: smoothly interpolates darkness and lightFactor in last 18s of each phase
  5. P8.1 resolveSkyState: always_day overrides clock to bright morning while clock preserves phase
- **`__tests__/core/buildingLights.test.ts`** (2 ca):
  1. P8.1 Building Lights Catalog: target lines declare lightSource while non-light lines remain dark
  2. P8.1 Building Lights Resolution: respects phase activation, level cap, construction suppression, locked chunks, and residents
- **`__tests__/core/skyClockTracker.test.ts`** (4 ca):
  1. P8.1 SkyClock: initializes at morning (0ms) and recovers safely from corrupt records
  2. P8.1 SkyClock: counts ONLY while popup is visible, pauses when hidden, and never adds offline close time
  3. P8.1 SkyClock: two concurrently open popups do NOT double-count elapsed time
  4. P8.1 MV3 Compliance: background service worker has zero setInterval timers for sky clock
- *(Các tệp mới ở `ERA-4b / 5b / 5c-1` đã PASS: `eraLifecycleCoordinator4b.test.ts` (1), `eraLifecycle4b.test.ts` (3), `era5bMultiEraFramework.test.ts` (6), `classicalEra5c1.test.ts` (5), `v9Migration.test.ts` (2), `v10Migration.test.ts` (3), `era4bUi.test.ts` (4), `classicalEra5c1Ui.test.ts` (5).)*

| # | Tệp | Tĩnh | Thực tế | Thời lượng | Trạng thái |
|---:|---|---:|---:|---:|---|
| 1 | `__tests__/core/awardsEngine.test.ts` | 9 | 9 | 1313 ms | 9/9 PASS |
| 2 | `__tests__/core/bronzeAgeInvariants5c2c1b.test.ts` | 4 | 4 | 1294 ms | 4/4 PASS |
| 3 | `__tests__/core/bronzeVillagers5c2c2.test.ts` | 4 | 4 | 729 ms | 4/4 PASS |
| 4 | `__tests__/core/buildingCatalog.test.ts` | 8 | 8 | 1189 ms | 8/8 PASS |
| 5 | `__tests__/core/buildingUpgrade.test.ts` | 4 | 4 | 1178 ms | 4/4 PASS |
| 6 | `__tests__/core/civilizationGridIntegration.test.ts` | 5 | 5 | 1262 ms | 5/5 PASS |
| 7 | `__tests__/core/civilizationState.test.ts` | 9 | 9 | 1275 ms | 9/9 PASS |
| 8 | `__tests__/core/coinBonus.test.ts` | 11 | 11 | 957 ms | 11/11 PASS |
| 9 | `__tests__/core/countdownEnhancements.test.ts` | 21 | 21 | 1309 ms | 21/21 PASS |
| 10 | `__tests__/core/designNumbersSync5c2c1c.test.ts` | 1 | 1 | 1228 ms | 1/1 PASS |
| 11 | `__tests__/core/domainNormalizer.test.ts` | 6 | 6 | 860 ms | 6/6 PASS |
| 12 | `__tests__/core/economyBalance.test.ts` | 6 | 6 | 2028 ms | 6/6 PASS |
| 13 | `__tests__/core/eraRules.test.ts` | 3 | 3 | 1153 ms | 3/3 PASS |
| 14 | `__tests__/core/gridMap.test.ts` | 14 | 14 | 1288 ms | 14/14 PASS |
| 15 | `__tests__/core/i18n.test.ts` | 8 | 8 | 2892 ms | 8/8 PASS |
| 16 | `__tests__/core/ironAgeCore5c3.test.ts` | 3 | 3 | 459 ms | 3/3 PASS |
| 17 | `__tests__/core/jobs.test.ts` | 4 | 4 | 1387 ms | 4/4 PASS |
| 18 | `__tests__/core/jobsAssignment5e2.test.ts` | 6 | 6 | 1370 ms | 6/6 PASS |
| 19 | `__tests__/core/landExpansion.test.ts` | 6 | 6 | 1332 ms | 6/6 PASS |
| 20 | `__tests__/core/levelConsistency.test.ts` | 4 | 4 | 1407 ms | 4/4 PASS |
| 21 | `__tests__/core/levelSystem.test.ts` | 5 | 5 | 251 ms | 5/5 PASS |
| 22 | `__tests__/core/manifestLocales.test.ts` | 3 | 3 | 977 ms | 3/3 PASS |
| 23 | `__tests__/core/milestone5b43a_reward_and_stopwatch.test.ts` | 6 | 6 | 1313 ms | 6/6 PASS |
| 24 | `__tests__/core/multiplierRules.test.ts` | 2 | 2 | 805 ms | 2/2 PASS |
| 25 | `__tests__/core/musicCatalog.test.ts` | 7 | 7 | 991 ms | 7/7 PASS |
| 26 | `__tests__/core/placementValidator.test.ts` | 11 | 11 | 1166 ms | 11/11 PASS |
| 27 | `__tests__/core/pomodoro.test.ts` | 13 | 13 | 1398 ms | 13/13 PASS |
| 28 | `__tests__/core/pomodoroInlineConfigAndCycles.test.ts` | 8 | 8 | 965 ms | 8/8 PASS |
| 29 | `__tests__/core/pomodoroPreviewAndStopwatch.test.ts` | 12 | 12 | 1562 ms | 12/12 PASS |
| 30 | `__tests__/core/pomodoroSectionXIIChecklist.test.ts` | 13 | 13 | 1627 ms | 13/13 PASS |
| 31 | `__tests__/core/pomodoroStopwatchCountdown.test.ts` | 5 | 5 | 1527 ms | 5/5 PASS |
| 32 | `__tests__/core/profileManager.test.ts` | 14 | 14 | 1417 ms | 14/14 PASS |
| 33 | `__tests__/core/questEngine.test.ts` | 12 | 12 | 1371 ms | 12/12 PASS |
| 34 | `__tests__/core/rewardEngine.test.ts` | 13 | 13 | 1035 ms | 13/13 PASS |
| 35 | `__tests__/core/statsAggregator.test.ts` | 10 | 10 | 934 ms | 10/10 PASS |
| 36 | `__tests__/core/statsDateConsistency.test.ts` | 3 | 3 | 810 ms | 3/3 PASS |
| 37 | `__tests__/core/timeCalculator.test.ts` | 7 | 7 | 802 ms | 7/7 PASS |
| 38 | `__tests__/core/timerStateMachine.test.ts` | 3 | 3 | 798 ms | 3/3 PASS |
| 39 | `__tests__/core/unifiedLinesEra3a.test.ts` | 6 | 6 | ERA-3a | 6/6 PASS |
| 40 | `__tests__/core/villager.test.ts` | 5 | 5 | 1037 ms | 5/5 PASS |
| 41 | `__tests__/core/villagerBuffs.test.ts` | 7 | 7 | 1085 ms | 7/7 PASS |
| 42 | `__tests__/core/villagerWander.test.ts` | 7 | 7 | 1493 ms | 7/7 PASS |

#### Danh sách tên ca kiểm thử thực thi (`node:test`)

- **`__tests__/core/awardsEngine.test.ts`** (9 ca):
  1. Awards Catalog: defines all 13 Stone Age awards with strict ordering, valid units, and zero economy rewards
  2. Awards Engine: master_builder counts only completed upgradeable buildings at Stone Age cap (excludes Campfire and under-construction upgrades)
  3. Awards Engine: evaluates all 13 awards, preserves one-way permanent unlocks after metric drops, and grants 0 Coins / 0 XP
  4. Awards Engine: markAwardsAsSeen clears unseen flags cleanly without touching unlockedAt
  5. Awards Engine: dynamically supports future-era Lv.6, exposes level & nextThreshold, and filters by current era
  6. Awards Engine: checks strictly below, exact, and strictly above every tier threshold for all 13 awards
  7. Awards Engine: all 13 Stone Age awards reach max level cleanly under real Stone Age limits without metricOverrides
  8. Awards Engine: backfillAwardsFromHistory marks prior achievements seen and computes perfect_day/builder/tribe
  9. Awards State Hygiene & Purity: sanitizes corrupt payloads, deduplicates perfectDayDateKeys, avoids Date.now/Math.random, and avoids lore/magic wording
- **`__tests__/core/bronzeAgeInvariants5c2c1b.test.ts`** (4 ca):
  1. 5C-2c-1b Core Cross-Chunk & Negative Coords: places 4x3, 4x2, and 3x3 Bronze footprints across negative/positive chunk seams and removes cleanly
  2. 5C-2c-1b Core Settlement Packing & Sanitizer: full 17 Stone + 17 Bronze (34 buildings, 171 cells) passes validation, while Stone Lv.6 is rejected
  3. 5C-2c-1b Core Unlock Precedence, Multi-Prerequisites & Stone Lv.5 Cap in BRONZE_AGE
  4. 5C-2c-1b Core Economy, Demolish, Awards master_builder & Quests: Elder -30% on Bronze Forge, 50% refund, master_builder counts Lv.10/Lv.5 only, and +250% ignores XP/Quests
- **`__tests__/core/bronzeVillagers5c2c2.test.ts`** (4 ca):
  1. 5C-2c-2 Core Invariants: ERA_ADVANCE_ENABLED stays false, Stone VILLAGER_ROLES & Cave curve unchanged, Bronze roles separated
  2. 5C-2c-2 Bronze Recruitment: Longhouse capacity (2*Lv), cost curve [120..1107] (total 4,633), independent of Stone/Founder, failure priority
  3. 5C-2c-2 Bronze Villager Buffs: Smith (-5%..20% place), Merchant (+5%..20% CoinBonus), Mason (-5%..20% duration floor 60s), Guild (+10%), caps & unlock gates
  4. 5C-2c-2 Crew Pool, CoinBonus Era Caps (+150% Stone / +250% Bronze), and State Validation + Legacy Compat
- **`__tests__/core/buildingCatalog.test.ts`** (8 ca):
  1. BuildingCatalog: all definition IDs are unique and well-formed
  2. BuildingCatalog: definitions cover DECORATIVE, FOCUS_SUPPORT, and ECONOMY_EFFECT categories
  3. BuildingCatalog: lookups return definitions correctly and handle unknown IDs safely
  4. BuildingCatalog: definitions enforce valid footprints, costs, and positive limits
  5. BuildingCatalog: category rules strictly restrict CoinBonus to ECONOMY_EFFECT
  6. BuildingCatalog: master list is frozen and cannot be mutated externally
  7. calculateUpgradeCost: computes progressive integer costs and returns 0 at max level
  8. extractBuildingCoinBonuses: extracts additive CoinBonus per level from active instances
- **`__tests__/core/buildingUpgrade.test.ts`** (4 ca):
  1. Core 5C-1 (Policy & Constants): category upgradeability, refund rate, and per-building placement cap invariants
  2. Core 5C-1 (Catalog & Refunds): exact cumulative Coins spent & IEEE-754 50% demolish refund across all 6 Stone Age buildings
  3. Core 5C-1 (Evaluator & Level Gates): verifies every gate precedence, CoinBonus preview, and applyBuildingUpgrade immutability
  4. Core 5C-1 (Per-Building Build Limit & Max Stone Age CoinBonus): caps Foraging Post and Granary independently at 4 each (+100% max theoretical CoinBonus)
- **`__tests__/core/civilizationGridIntegration.test.ts`** (5 ca):
  1. Integration: placeBuilding performs atomic placement and updates cell status
  2. Integration: placeBuilding guarantees atomicity and zero partial writes on failure
  3. Integration: removeBuilding frees all cells of target building and leaves others untouched
  4. Integration: removeBuilding handles non-existent or invalid building ID gracefully
  5. Integration: stress & full lifecycle invariant test across placement, expansion, removal and re-placement
- **`__tests__/core/civilizationState.test.ts`** (9 ca):
  1. CivilizationState: createInitialCivilizationState seeds pristine 8x8 Stone Age state
  2. CivilizationState: validates populated state with multiple valid building instances
  3. CivilizationState: rejects invalid schemaVersion and era
  4. CivilizationState: rejects duplicate building instance IDs
  5. CivilizationState: rejects unknown building definition ID
  6. CivilizationState: rejects level out of allowed bounds
  7. CivilizationState: rejects spatial occupancy mismatch between instances and grid
  8. CivilizationState: validates negative coordinates when map is expanded North/West
  9. sanitizeCivilizationState: preserves valid state and returns null for corrupt or legacy 10x10 state
- **`__tests__/core/coinBonus.test.ts`** (11 ca):
  1. CoinBonus: no bonus yields exactly 1.0 factor and zero aggregated bonus
  2. CoinBonus: a single bonus is applied exactly once
  3. CoinBonus: multiple bonuses are summed, never compounded
  4. CoinBonus: a duplicated bonus id is applied only once
  5. CoinBonus: invalid or malformed bonuses are handled safely
  6. CoinBonus: Countdown reward is unchanged when no bonus exists
  7. CoinBonus: Countdown applies aggregated bonuses once and leaves XP untouched
  8. CoinBonus: Stopwatch reward stays unchanged without bonus and scales with bonus
  9. CoinBonus: Pomodoro cumulative reward applies bonus to Coins only
  10. CoinBonus: Pomodoro interval reward applies bonus once
  11. CoinBonus: interrupted Stopwatch still awards zero regardless of bonuses
- **`__tests__/core/countdownEnhancements.test.ts`** (21 ca):
  1. Test 1: Duration picker default is 25 minutes (00:25)
  2. Test 2: Duration picker minimum is 5 minutes (00:05) and disables decrease buttons accordingly
  3. Test 3: Duration picker maximum is 180 minutes (03:00) and disables increase buttons
  4. Test 4: Duration adjustment steps: HOURS changes by 60 mins, MINUTES changes by 5 mins with exact PM examples
  5. Test 5: Dual cluster converts across boundaries and maintains strict two-digit display
  6. Test 6: Countdown Multiplier for tier 5 - 29 min returns 1.0x
  7. Test 7: Countdown Multiplier for tier 30 - 59 min returns 1.2x
  8. Test 8: Countdown Multiplier for tier 60 - 89 min returns 1.4x
  9. Test 9: Countdown Multiplier for tier 90 - 119 min returns 1.6x
  10. Test 10: Countdown Multiplier for tier 120 - 149 min returns 1.8x
  11. Test 11: Countdown Multiplier: 150 - 179 min returns 2.0x, 180 min returns 2.5x
  12. Test 11B: 180-min (03:00) Countdown session locks 2.5x multiplier and awards 675 Coins / 2250 XP on completion
  13. Test 12: Multiplier is locked at session start and remains immutable during session
  14. Test 13: Stopwatch rules intact with unified schedule: 4m (0 reward threshold), 5m (1.0x), 10m (1.0x), 26m (1.0x), 30m (1.2x)
  15. Test 14: Finish modal for Stopwatch < 5 min warns zero reward with Keep Focusing / Leave Anyway buttons
  16. Test 15: Finish modal for Stopwatch >= 5 min shows projected rewards with Keep Focusing / Finish & Claim buttons
  17. Test 16: Idempotency guard prevents duplicate reward claims on multiple finish calls
  18. Test 17: Live reward projection for Countdown uses targetMinutes and lockedMultiplier
  19. Test 18: Live reward projection for Stopwatch reflects 5m threshold and milestone multipliers
  20. Test 19: Pause duration is excluded from focus time and does not inflate live rewards
  21. Test 20: Boundary regression tests: 149m = 1.8x, 150m = 2.0x, 179m = 2.0x, 180m = 2.5x
- **`__tests__/core/designNumbersSync5c2c1c.test.ts`** (1 ca):
  1. 5C-2c-1c Design Numbers Sync: docs/design_numbers.json matches real catalog, Era rules, recruitment formulas, expansion costs, and GridMap packing
- **`__tests__/core/domainNormalizer.test.ts`** (6 ca):
  1. DomainNormalizer: normalizes case, schemes, ports, paths, queries, and fragments
  2. DomainNormalizer: correctly matches exact domains and valid subdomains
  3. DomainNormalizer: STRICT SECURITY - Rejects lookalike, spoofed and nested attacker domains
  4. DomainNormalizer: validateAllowlistPattern forbids dangerous and overly broad wildcards
  5. DomainNormalizer: isUrlAllowed blocks everything if allowlist is empty
  6. DomainNormalizer: isUrlAllowed allows whitelisted domains and blocks other websites
- **`__tests__/core/economyBalance.test.ts`** (6 ca):
  1. EconomyBalance Suite 1: V5.2 Stone Age costs (3,907 max total) & 5E-1 arithmetic land expansion monotonicity
  2. EconomyBalance Suite 2: Every economy upgrade step and Crafter villager pays back within 60 days at 378 base Coins/day
  3. EconomyBalance Suite 3: 5E-1 progression with Founder, FIFO construction crew & arithmetic land expansion meets targets and proves buffs help
  4. EconomyBalance Suite 4: Floor build+upgrade sum (3,907) + feeCoins (500) = 4,407 matching STONE_TO_BRONZE_ADVANCE_REQUIREMENTS
  5. EconomyBalance Suite 5: 5E-1 Founder & Construction Crew gating invariants
  6. EconomyBalance Suite 6 (5E-2): Prioritizing economy & cave jobs via assignJobsWithSchedule preserves Bronze Age days within +-1d and zero passive income
- **`__tests__/core/eraRules.test.ts`** (3 ca):
  1. EraRules: ERA_LEVEL_RULES caps, provisional flags, getEraUpgradeCap & getEffectiveMaxLevel
  2. EraRules: getEntryLevel clamps Bronze Age floor [5..10] and safely guards invalid inputs
  3. EraRules: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS & evaluateEraAdvance truth table
- **`__tests__/core/gridMap.test.ts`** (14 ca):
  1. GridMap: initializes with exact 8x8 dimensions and 64 unlocked cells
  2. GridMap: four initial 4x4 chunks cover [0,7]x[0,7] without gaps or overlaps
  3. GridMap: two separate instances do not share mutable state
  4. GridMap: boundary checks and coordinates outside initial grid are BLOCKED
  5. GridMap: chunk expansion East adds 16 cells and updates bounding box
  6. GridMap: chunk expansion North and West supports negative coordinates seamlessly
  7. GridMap: rejects non-adjacent (disconnected) chunk expansion
  8. GridMap: rejects duplicate chunk expansion and preserves state
  9. GridMap: rejects unaligned chunk origin coordinates
  10. GridMap: getAvailableExpansionSlots returns all valid adjacent chunk origins
  11. GridMap: directional expandInDirection helper is removed in favor of explicit origin slots
  12. GridMap: clone creates an independent deep copy with matching state
  13. GridMap: snapshot serialization and fromSnapshot roundtrip preserves chunks and buildings without terrainFeatures
  14. GridMap.fromSnapshot: rejects legacy 10x10 chunk dimensions and unaligned origins
- **`__tests__/core/i18n.test.ts`** (8 ca):
  1. i18n: EN and VI dictionaries share 100% identical non-empty keys
  2. i18n: translate supports parameter interpolation in both EN and VI
  3. i18n: Node test environment falls back to en by default even if navigator.language is vi-VN
  4. i18n: resolveLocale prefers settings.language and falls back to browser/chrome UI language
  5. MessageHandler: SET_LANGUAGE and SET_CHIME_ENABLED validate payloads, persist atomically, and expose via GET_SESSION_STATE
  6. ExtensionClient simulator: SET_LANGUAGE and SET_CHIME_ENABLED maintain parity with MessageHandler
  7. Chime gating: undefined enables chime, false disables chime, and legacy soundEnabled=false still hears chime
  8. TimerView: renders minimal chime toggle with i18n aria-label in EN and VI
- **`__tests__/core/ironAgeCore5c3.test.ts`** (3 ca):
  1. 5C-3 Core: 10 Iron Age buildings, footprints, multipliers, placement limits, job specs, and prereqs match spec
  2. 5C-3 Core: Iron villager recruitment, Metallurgist discount across all 3 eras, Architect/Broker buffs & 350% CoinBonus cap
  3. 5C-3 Core: Bronze -> Iron advance truth table, applyEraAdvance, Iron Age Awards & state migration
- **`__tests__/core/jobs.test.ts`** (4 ca):
  1. Stage A Design Table: getPlaceJobSpec, getUpgradeJobSpec, EXPAND_JOB_SPEC match exact Milestone 5E-1 values
  2. Stage A Crew Counting & FIFO Scheduler: max 4 ACTIVE, crew ceiling, sequential same-building upgrades
  3. Stage A Continuous Event-Step Simulation: carries leftover seconds into newly promoted PENDING jobs & keeps projectJobs pure
  4. Stage A Effects & Validation: expand chunk unlocks on completion, focusStatUnlock & focusSceneModel ignore under-construction buildings
- **`__tests__/core/jobsAssignment5e2.test.ts`** (6 ca):
  1. 5E-2 Core Schedule: assignJobsWithSchedule defaults to FIFO when options omitted
  2. 5E-2 Core Schedule: priorityJobIds prioritizes selected jobs first and honors autoContinue true/false
  3. 5E-2 Core Schedule: safely skips missing/cancelled IDs, enforces max 4 jobs & sequential upgrades
  4. 5E-2 Core Advance/Project: manual priority executes in exact order and chained upgrade activates upon lower completion
  5. 5E-2 Core Validation: validateSessionJobAssignment enforces every invariant and returns exact errorCodes
  6. 5E-2 Core Crew Pool: assignVillagersToActiveJobs deterministically maps real villagers without any duplication
- **`__tests__/core/landExpansion.test.ts`** (6 ca):
  1. LandExpansion constants match Stage 5E-1 arithmetic specification
  2. getExpansionPurchaseIndex computes 1-based purchase order safely
  3. getExpansionCost computes exact Stage C arithmetic progression for k=1..20
  4. getExpansionRequiredLevel enforces k + 2 progressive level cap
  5. getExpansionFocusMinuteEstimate computes Countdown 1.0x and 2.5x equivalents
  6. evaluateExpansion checks Level gate before Coins gate and supports decimal balances
- **`__tests__/core/levelConsistency.test.ts`** (4 ca):
  1. Level Consistency: calculatePlayerLevel accurately calculates level progression from totalXP
  2. Level Consistency: StorageManager getEconomy infers level when omitted
  3. Level Consistency: commitSessionOutcomeInternal updates economy.level atomically on session settlement
  4. Level Consistency: CivilizationCoordinator placeBuilding checks unlock requirements using totalXP
- **`__tests__/core/levelSystem.test.ts`** (5 ca):
  1. LevelSystem: default config and exact level boundaries (Lv.1 -> Lv.5)
  2. LevelSystem: clamps negative XP to 0 and floors fractional XP cleanly
  3. LevelSystem: custom xpPerLevelBase scales step costs deterministically
  4. LevelSystem: cumulative formula ((L-1)*L/2)*100 holds across Era milestones Lv.1..Lv.25
  5. LevelSystem: handles NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER, and invalid xpPerLevelBase without hanging
- **`__tests__/core/manifestLocales.test.ts`** (3 ca):
  1. Stage E: manifest.json uses _locales placeholders and exposes blocked.js alongside blocked.html
  2. Stage E: public/_locales/en and public/_locales/vi messages.json have parity and valid lengths
  3. Stage E: public/blocked.html has no inline script, loads blocked.js module, and defines i18n targets
- **`__tests__/core/milestone5b43a_reward_and_stopwatch.test.ts`** (6 ca):
  1. MultiplierRules.resolveMultiplier: correctly resolves POMODORO_COUNTDOWN and STOPWATCH thresholds
  2. SessionCoordinator: finishStopwatch while paused in Pomodoro Stopwatch does NOT award incomplete interval, but logs actual minutes to daily stats
  3. SessionCoordinator: finishStopwatch with 1 completed interval + 15m in-progress interval while paused awards 1 interval and logs total 40m
  4. ExtensionClient Simulation: POMODORO_COUNTDOWN locks multiplier based on totalQuestMinutes
  5. ExtensionClient Simulation: FINISH_STOPWATCH calculates dynamic rewards with RewardEngine, not hardcoded 15/45
  6. RewardEngine: Unified Session Multiplier and Additive CoinBonus verification table
- **`__tests__/core/multiplierRules.test.ts`** (2 ca):
  1. MultiplierRules: Unified multiplier schedule boundary tests (5, 29, 30, 59, 60, 89, 90, 119, 120, 149, 150, 179, 180, 200, 240, 300)
  2. MultiplierRules: Stopwatch and Countdown share the exact same multiplier schedule without duration cap
- **`__tests__/core/musicCatalog.test.ts`** (7 ca):
  1. MusicCatalog: online endpoints and remote catalog schema parsing work cleanly for SPDX tracks
  2. MusicCatalog: validates online stream files/URLs and rejects local asset paths or unsafe schemes
  3. MusicCatalog: enforces attribution for SPDX CC-BY-4.0 / CC-BY-SA-3.0 while exempting CC0-1.0
  4. MusicCatalog: dynamically supports arbitrary N tracks, cache TTL checks, and remote fetch
  5. MusicCatalog: public/ contains zero local audio files and zero public/assets/aistudio directory
  6. MusicCatalog: rejects untrusted catalog envelopes (schemaVersion != 1, > 200 tracks, malformed JSON)
  7. MusicCatalog: skips and counts malformed, duplicate, overlong, unsafe-path, non-HTTPS, and disallowed-license tracks
- **`__tests__/core/placementValidator.test.ts`** (11 ca):
  1. placementValidator: coordinate type guard validates integer coordinates strictly
  2. placementValidator: footprint type guard requires positive integer width and height
  3. placementValidator: building ID validator requires non-empty string
  4. placementValidator: getFootprintCoordinates expands right and down accurately
  5. placementValidator: canPlaceBuilding allows valid placement across corners and edges
  6. placementValidator: rejects invalid coordinates with INVALID_COORDINATE
  7. placementValidator: rejects invalid footprints with INVALID_FOOTPRINT
  8. placementValidator: rejects duplicate building instance ID with DUPLICATE_BUILDING_ID
  9. placementValidator: rejects placements exceeding map boundary with OUT_OF_BOUNDS
  10. placementValidator: detects collision with CELL_OCCUPIED and identifies conflict
  11. placementValidator: canPlaceBuilding is purely functional with zero side-effects
- **`__tests__/core/pomodoro.test.ts`** (13 ca):
  1. Pomodoro Config: returns default configuration when none provided
  2. Pomodoro Config: enforces official boundaries (Focus 5-90 step 5, Short Break 1-20 step 1, Long Break 5-60 step 5)
  3. Pomodoro Config: step helper functions enforce boundary clamping
  4. Reward Formatter: matches exact user specification examples
  5. Pomodoro Lifecycle: full cycle progression with total planned reward and single settlement at 100% completion
  6. Website Blocking: active during Focus, disabled during Breaks
  7. Pause / Resume: pause during Focus clears blocking; resume restores blocking
  8. Pause / Resume: 5-minute auto-resume triggers and restores state
  9. Lifecycle Recovery: Service Worker wake-up during Focus preserves stage and alarms
  10. Lifecycle Recovery: Service Worker wake-up during Break keeps blocking cleared
  11. Lifecycle Recovery: stage finished while computer slept automatically catches up
  12. Lifecycle Recovery: Extension disabled during Pomodoro marks session INTERRUPTED with 0 reward per Section VII.B
  13. Alarms: parsePomodoroStageAlarmName rejects malformed and stale alarms
- **`__tests__/core/pomodoroInlineConfigAndCycles.test.ts`** (8 ca):
  1. Config constraints: Focus Interval Duration: 5-90 min, step 5, default 25
  2. Config constraints: Short Break Duration: 1-20 min, step 1, default 5
  3. Config constraints: Long Break Duration: 5-60 min, step 5, default 15
  4. Config constraints: Focus Intervals per Cycle: 2-10, step 1, default 4
  5. Config constraints: Number of Cycles: 1-10, step 1, default 3 (Countdown only)
  6. Active session display: Pomodoro Countdown correctly computes interval, cycle, and details across all phases
  7. Active session display: Pomodoro Stopwatch shows CYCLE X (no total cycles) and increments unbounded
  8. Pomodoro Countdown Total Reward: calculates total focus minutes x base rates x tier multiplier
- **`__tests__/core/pomodoroPreviewAndStopwatch.test.ts`** (12 ca):
  1. Pomodoro Countdown Preview: 5m x 4 intervals x 3 cycles -> 60m total, 1.4x multiplier
  2. Pomodoro Countdown Preview: 25m x 4 intervals x 3 cycles -> 300m total, 2.5x multiplier, 1125 Coins, 3750 XP
  3. Pomodoro Countdown Preview: dynamically updates when Number of Cycles, Intervals, or Duration changes
  4. Pomodoro Stopwatch Preview: retains Per Interval Reward label with Stopwatch base rate (1 Coin/min, 3 XP/min)
  5. Pomodoro Stopwatch security: manual early interval completion is strictly prohibited without alarm
  6. Pomodoro Stopwatch security: fake or malformed alarm name strings are strictly rejected
  7. Pomodoro Stopwatch security: forged alarms (wrong session/interval/phase) are rejected and stale timestamps are ignored as no-ops
  8. Pomodoro Stopwatch security: legitimate stage alarm matching active session, interval, and phase advances successfully
  9. Pomodoro Stopwatch security: MessageHandler rejects ADVANCE_POMODORO_STAGE from client and ignores client-forged alarm payloads
  10. Pomodoro Break security: SKIP_POMODORO_BREAK is prohibited during FOCUS, but succeeds during Break without alarm
  11. Pomodoro Stopwatch lifecycle recovery: reconcileActiveSession re-schedules stage alarm or advances if duration elapsed
  12. TimeCalculator: stepper helpers for cycles and intervals per cycle respect bounds
- **`__tests__/core/pomodoroSectionXIIChecklist.test.ts`** (13 ca):
  1. Checklist A1: Default config displays correct Total Reward (25m x 4 x 3 = 300m -> x2.5 -> 1125 Coins, 3750 XP)
  2. Checklist A2-A4: Modifying duration, intervals per cycle, or number of cycles recalculates Total Reward preview
  3. Checklist A5: Multiplier verified across all official thresholds (5-29, 30-59, 60-89, 90-119, 120-149, 150-179, >=180)
  4. Checklist A6-A8: Actual settlement matches preview, occurs exactly once, incomplete intervals excluded on give up
  5. Checklist A8: Countdown Give Up (ABANDONED) awards 0 Coins/XP even if some intervals completed
  6. Checklist B1-B5: Pomodoro Stopwatch starts at 0, does not increase during running Focus, updates only after full interval completes with new multiplier
  7. Checklist B6-B8: Pause and Break times do NOT count towards Completed Focus Time; single settlement when Finished
  8. Checklist C1: Finish in Interval 1 (< 1 interval completed) -> 0 reward
  9. Checklist C2: Finish in Interval 2 (in-progress) -> only Interval 1 rewarded
  10. Checklist C3-C5: Finish in Break or in Cycle 2 awards all completed intervals across cycles
  11. Checklist C7: Extension disabled during Pomodoro Stopwatch yields strictly INTERRUPTED with 0 reward per Section VII.B
  12. Checklist D1-D5: Pomodoro Stopwatch seamlessly advances through Cycle 1 -> Cycle 2 -> Cycle 3 without limits, resetting interval to 1 on each new cycle
  13. Checklist D6: State recovery preserves Cycle and Interval across SW restarts
- **`__tests__/core/pomodoroStopwatchCountdown.test.ts`** (5 ca):
  1. Pomodoro Stopwatch: Initial FOCUS phase operates strictly as a COUNTDOWN (phaseTargetDurationMinutes > 0, badge shows minutes)
  2. Pomodoro Stopwatch: Auto-progression through full cycle and automatic transition across cycles
  3. Pomodoro Stopwatch: Manual finish at any time awards rewards strictly based on completed intervals
  4. Pomodoro Stopwatch: Manual test configuration (Focus=1m, Short=1m, Long=1m, IntervalsPerCycle=2) full progression across cycles
  5. Pomodoro Stopwatch: Manual finish at 00:00 reconciles focus completion and awards rewards
- **`__tests__/core/profileManager.test.ts`** (14 ca):
  1. ProfileManager: creates profile with stable ID, trimmed name and empty allowlist
  2. ProfileManager: rejects empty or whitespace-only name
  3. ProfileManager: rejects duplicate profile name (case-insensitive)
  4. ProfileManager: renames profile while preserving ID, creation date and allowlist
  5. ProfileManager: adds and removes domains with normalization and deduplication
  6. ProfileManager: rejects dangerous wildcards and invalid domains
  7. ProfileManager: ensures allowlists of different profiles are completely independent
  8. ProfileManager: handles active profile selection and rejects non-existent ID
  9. ProfileManager: deletes non-active profile safely
  10. ProfileManager: deleting active profile with explicit replacement switches active safely
  11. ProfileManager: deleting active profile without replacement falls back cleanly to remaining profile
  12. ProfileManager: refuses to delete the only remaining profile in the system
  13. ProfileManager: maintains persistence across separate module re-instantiations
  14. ProfileManager: handles concurrent profile operations safely without data loss
- **`__tests__/core/questEngine.test.ts`** (12 ca):
  1. Quest Pool Catalog: >=3 quests/slot, exact slot rewards, and 100% Cartesian cap invariance (40/100 Daily, 150/370 Weekly)
  2. Quest Pool Selection: deterministic, 1-per-slot, zero consecutive repeats, and uniform distribution across 1000 salts
  3. Quest Dates: Monday week start stays consistent across Dec->Jan year boundary & leap-year Feb 29
  4. Quest Engine: updates Daily and Weekly progress accurately across completed sessions & manual claims (legacy selection)
  5. Quest Pool Metrics: daily_warm_up, daily_deep_hour, daily_pomodoro_pair, weekly_three_days (25m/day threshold), and weekly_three_hundred_minutes
  6. Quest Feasibility Simulation: 1x60m, 2x60m, 3x60m (7 days Mon-Sun) across full Daily/Weekly Pool
  7. Quest Anti-Single-Behavior: 3 Weekly quests are orthogonal — no single play pattern satisfies all 3
  8. Quest Rollover: Daily midnight, Weekly Monday, multi-day skip rotate without repeating and expire unclaimed rewards cleanly
  9. Quest Anti-Clock-Rollback & Ring Buffer: blocks clock-back reroll/reset, double-claim, and caps ledger at 14
  10. Quest Streak: same day unchanged, +1 next day, >= 2d gap resets to 1 keeping longestDays
  11. Quest Outcome Mapper (toQuestOutcomeDelta): enforces All-or-Nothing across all 4 session modes
  12. Quest Engine Purity: src/core/quests contains zero Date.now() and zero Math.random() calls & sanitizes corrupt input
- **`__tests__/core/rewardEngine.test.ts`** (13 ca):
  1. RewardEngine: Stopwatch below 5 minutes earns 0 Coins and 0 XP but retains actual minutes
  2. RewardEngine: Stopwatch at exactly 5 minutes earns rewards for all 5 minutes at 1.0x
  3. RewardEngine: Stopwatch respects unified multiplier schedule (5-29m: 1.0x, 30-59m: 1.2x, 60-89m: 1.4x, 180+m: 2.5x)
  4. RewardEngine: Mandatory test - Stopwatch 240 minutes receives full 240 minutes at 2.5x without capping (600 Coins / 1800 XP)
  5. RewardEngine: Mandatory test - Countdown preserves BaseRate (1.5 Coins, 5.0 XP) and full floating-point precision
  6. RewardEngine: Mandatory test - Stopwatch Extension Disable yields strictly 0 Coins and 0 XP
  7. RewardEngine: Mandatory test - Pomodoro Countdown calculates reward on total completed focus minutes (4 x 25m = 100m -> x1.6 -> 240 Coins / 800 XP)
  8. RewardEngine: Mandatory test - Pomodoro Stopwatch calculates reward on total completed focus minutes (4 x 25m = 100m -> x1.6 -> 160 Coins / 480 XP)
  9. RewardEngine: Pomodoro at 240 Focus minutes receives 2.5x multiplier on all 240 minutes without auto-abort
  10. RewardEngine: Countdown Give Up (ABANDONED) awards 0 Coins/XP but preserves actual focus minutes
  11. RewardEngine: Interrupted session awards 0 Coins/XP for Countdown
  12. RewardEngine: processRewardWithIdempotencyGuard blocks duplicate reward claims
  13. RewardEngine: Multi-session precision accumulates decimal rewards without premature truncation
- **`__tests__/core/statsAggregator.test.ts`** (10 ca):
  1. StatsAggregator: pure implementation uses zero Date, Date.now(), or Math.random()
  2. StatsAggregator: calendar helpers handle leap years, month lengths, validation & boundary arithmetic
  3. StatsAggregator: preserves calculateLifetimeFocusMinutes exact invariant
  4. StatsAggregator: aggregateDayStats returns day KPIs and exact 7-day trailing trend crossing leap/month/year
  5. StatsAggregator: aggregateMonthStats handles 28/29/30/31 days, dual averages, completionRate & tie-breaking peakDay
  6. StatsAggregator: aggregateYearStats returns 12 chronological months, bestMonth earliest tie-break & empty null
  7. StatsAggregator: calculateFocusStreak handles today/yesterday anchor, future dates, month/year/leap boundaries
  8. StatsAggregator: rejects dirty keys & clamps negative/NaN/Infinity safely without crashing
  9. StatsAggregator: completely immune to machine timezone / DST shifts
  10. StatsAggregator: handles 10 years (~3,650 daily records) within tight performance budget
- **`__tests__/core/statsDateConsistency.test.ts`** (3 ca):
  1. Date Consistency: getLocalDateKey formats YYYY-MM-DD using local timezone
  2. Stats Consistency: calculateLifetimeFocusMinutes sums focus across all records accurately
  3. Stats Consistency: calculateLifetimeFocusMinutes handles empty or invalid daily stats gracefully
- **`__tests__/core/timeCalculator.test.ts`** (7 ca):
  1. TimeCalculator calculates running focus time without pauses accurately
  2. TimeCalculator subtracts completed pauses and active pauses correctly
  3. TimeCalculator triggers isAutoResumeDue when pause reaches 5 minutes and caps pause time
  4. TimeCalculator.finalizePause caps pause duration to exactly 5 minutes
  5. TimeCalculator computes Countdown remaining time correctly
  6. TimeCalculator handles abnormal clock drift safely without negative numbers
  7. TimeCalculator correctly accumulates multiple completed pauses
- **`__tests__/core/timerStateMachine.test.ts`** (3 ca):
  1. TimerStateMachine allows all valid state transitions
  2. TimerStateMachine rejects 3rd pause attempt
  3. TimerStateMachine rejects invalid transitions
- **`__tests__/core/villager.test.ts`** (5 ca):
  1. Cave Catalog & Upgrade Metadata (V2): 3x3 footprint, 1-Cave cap, upgradeable Lv1..5
  2. Villager Capacity & Recruit Cost Curves (V5.2): exact Lv1..5 capacities and exponential rounded costs 0..9
  3. evaluateRecruitment & applyRecruitment (V2): enforces role, cave, capacity, coins cleanly without mutating inputs
  4. getVillagerIdleSpots (V2): deterministic sorting, non-mutation, zero building/locked collisions, handles 10 villagers & overflow
  5. validateCivilizationState (V2): validates villager invariants & Cave bonus purity
- **`__tests__/core/villagerBuffs.test.ts`** (7 ca):
  1. VillagerBuffs: getVillagerRoleCounts handles empty, null, undefined, malformed, and frozen inputs cleanly
  2. VillagerBuffs: Crafter scales +5% per villager and caps strictly at +40% (8 crafters)
  3. VillagerBuffs: Woodworker scales -5% expansion discount and caps strictly at -40% (8 woodworkers)
  4. VillagerBuffs: Elder scales -6% upgrade discount (4 -> 24%, 5 -> 30% cap, 6 -> 30% cap)
  5. VillagerBuffs: Complete Tribe synergy grants +10% CoinBonus strictly when all 3 roles exist
  6. VillagerBuffs: Theoretical CoinBonus ceiling is +150% (+100% buildings + +40% crafters + +10% tribe)
  7. VillagerBuffs: applyCostDiscount enforces Math.max(1, round(base * (1 - rate))), min 1 Coin, and guards invalid inputs
- **`__tests__/core/villagerWander.test.ts`** (7 ca):
  1. getWalkAnimation (Villager V3): maps cardinal deltas and handles walk_up horizontal fallback
  2. Villager Wander Engine (V3): strictly deterministic over 250 ticks for identical inputs
  3. Villager Wander Engine (V3): zero building collisions, zero locked cells, zero villager overlaps over 300 ticks
  4. Villager Wander Engine (V3): weighted attractors bias trajectories significantly toward Campfire vs uniform baseline
  5. Villager Wander Engine (V3): Cave-only fallback attractors, zero-attractor safety & pauseWanderStates
  6. Villager Wander Engine (V3): getSpawnCell & syncWanderStates spawn new villagers at Cave entrance & revalidate placed buildings
  7. Villager Wander Engine (V3): pure static checks — zero Date.now(), zero Math.random(), zero storage writes, Schema v4 unchanged

### 3.3. `__tests__/storage/` (13 tệp · 41 tĩnh · 41 thực tế)

| # | Tệp | Tĩnh | Thực tế | Thời lượng | Trạng thái |
|---:|---|---:|---:|---:|---|
| 1 | `__tests__/storage/economyMigration.test.ts` | 5 | 5 | 1177 ms | 5/5 PASS |
| 2 | `__tests__/storage/economyPrecision.test.ts` | 5 | 5 | 1277 ms | 5/5 PASS |
| 3 | `__tests__/storage/legacySaveCompat5c2c1c.test.ts` | 2 | 2 | 1280 ms | 2/2 PASS |
| 4 | `__tests__/storage/migration.test.ts` | 2 | 2 | 1225 ms | 2/2 PASS |
| 5 | `__tests__/storage/storageManager.test.ts` | 2 | 2 | 1189 ms | 2/2 PASS |
| 6 | `__tests__/storage/storageMutex.test.ts` | 1 | 1 | 940 ms | 1/1 PASS |
| 7 | `__tests__/storage/v2Migration.test.ts` | 5 | 5 | 1181 ms | 5/5 PASS |
| 8 | `__tests__/storage/v3Migration.test.ts` | 4 | 4 | 1316 ms | 4/4 PASS |
| 9 | `__tests__/storage/v5Migration.test.ts` | 1 | 1 | 1107 ms | 1/1 PASS |
| 10 | `__tests__/storage/v6Migration.test.ts` | 2 | 2 | 1272 ms | 2/2 PASS |
| 11 | `__tests__/storage/v7Migration.test.ts` | 2 | 2 | 1309 ms | 2/2 PASS |
| 12 | `__tests__/storage/v8Migration.test.ts` | 7 | 7 | ERA-3a | 7/7 PASS |
| 13 | `__tests__/storage/villagerMigration.test.ts` | 3 | 3 | 1308 ms | 3/3 PASS |

#### Danh sách tên ca kiểm thử thực thi (`node:test`)

- **`__tests__/storage/economyMigration.test.ts`** (5 ca):
  1. Migration v1: legacy economy, XP, daily stats, profiles and active session are preserved
  2. Migration v1: running twice is idempotent and does not reset progress
  3. Migration v1: directly re-running the migration preserves newer values instead of overwriting them
  4. Migration v1: corrupt numeric amounts are sanitized without losing valid decimals
  5. Migration v1: empty storage still seeds the initial schema
- **`__tests__/storage/economyPrecision.test.ts`** (5 ca):
  1. Economy precision: decimal coins survive an atomic commit unchanged
  2. Economy precision: concurrent economy updates serialize without losing coins
  3. Economy precision: concurrent session settlements do not drop any Coins/XP
  4. Economy precision: daily stats keep decimal rewards without early rounding
  5. Economy precision: legacy integer coin values remain valid after new decimals are added
- **`__tests__/storage/legacySaveCompat5c2c1c.test.ts`** (2 ca):
  1. 5C-2c-1c Legacy Save Compatibility: full Stone Age saves at v2, v4, v6, v7 migrate & load with zero errors, zero Bronze buildings, and Stone operations intact
  2. 5C-2c-1c Mixed Legacy/Tampered Save: documents & verifies exact behavior when era is STONE_AGE but save contains a Bronze definitionId
- **`__tests__/storage/migration.test.ts`** (2 ca):
  1. MigrationRunner runs v1_initialSchema on empty storage and seeds default data
  2. MigrationRunner skips execution if storage is already up to date
- **`__tests__/storage/storageManager.test.ts`** (2 ca):
  1. StorageManager updates session, economy, and daily stats safely
  2. StorageManager: commitSessionOutcome writes session, economy, and dailyStats atomically in one call
- **`__tests__/storage/storageMutex.test.ts`** (1 ca):
  1. StorageMutex executes concurrent tasks sequentially without race condition
- **`__tests__/storage/v2Migration.test.ts`** (5 ca):
  1. Migration v2: upgrades schema v1 to v2 while preserving 100% of player data
  2. Migration v2: running multiple times is strictly idempotent
  3. Migration v2: directly re-running v2 migration preserves existing valid civilization progress
  4. Migration v2: empty storage runs full migration chain up to v2
  5. StorageManager: civilization accessors integrate cleanly with StorageMutex
- **`__tests__/storage/v3Migration.test.ts`** (4 ca):
  1. Migration v3: upgrades v2 -> v3 preserving 100% of player data with zero historical quest backfill
  2. Migration v3: upgrades empty storage & legacy v1 storage cleanly up to CURRENT_SCHEMA_VERSION
  3. Migration v3: strictly idempotent and preserves existing quest progress & sanitizes corrupt fq_quests
  4. StorageManager Quests accessors work cleanly & Stage 2a does NOT alter existing session Coins/XP/Level/DailyStats
- **`__tests__/storage/v5Migration.test.ts`** (1 ca):
  1. Migration v5: upgrades v4 legacy fq_quests preserving active quests, progress, claims, ledger, streak, and unrelated data until rollover
- **`__tests__/storage/v6Migration.test.ts`** (2 ca):
  1. v6 Migration: upgrades v5 -> v6 preserving all buildings, villagers, grid, economy, quests, and initializing jobs/founderRole
  2. v6 Migration: heals corrupt civilization object to clean v6 state
- **`__tests__/storage/v7Migration.test.ts`** (2 ca):
  1. v7 Migration: backfills earned tiers as seen:true from v6 history while preserving all v6 keys identically and running idempotently
  2. v7 Migration: heals corrupt pre-existing fq_awards while preserving valid unlocks
- **`__tests__/storage/villagerMigration.test.ts`** (3 ca):
  1. Migration v4: expands legacy 2x2 Cave cleanly to 3x3, backfills villagers [], and is strictly idempotent
  2. Migration v4: keeps highest-level Cave across multiple legacy Caves and refunds 100% of duplicate costs
  3. Migration v4: colliding 2x2->3x3 Cave is removed cleanly with 100% refund of base + upgrades

### 3.4. `__tests__/integration/` (2 tệp · 6 tĩnh · 6 thực tế)

| # | Tệp | Tĩnh | Thực tế | Thời lượng | Trạng thái |
|---:|---|---:|---:|---:|---|
| 1 | `__tests__/integration/musicPackaging.test.ts` | 2 | 2 | 233 ms | 2/2 PASS |
| 2 | `__tests__/integration/phase3Integration.test.ts` | 4 | 4 | 1332 ms | 4/4 PASS |

#### Danh sách tên ca kiểm thử thực thi (`node:test`)

- **`__tests__/integration/musicPackaging.test.ts`** (2 ca):
  1. MV3 Music Packaging: dist/ contains valid manifest, CSP-safe offscreen.html, and offscreen.js
  2. MV3 Music Packaging: neither public/ nor dist/ contains any audio files (.mp3, .ogg, .wav, .m4a, .flac)
- **`__tests__/integration/phase3Integration.test.ts`** (4 ca):
  1. Integration: Concurrent START_SESSION requests only allow exactly one session to start
  2. Integration: Concurrent PAUSE_SESSION requests only consume 1 pause count
  3. Integration: Concurrent completion requests guarantee exactly-once reward processing
  4. Integration: Full end-to-end flow via MessageHandler

### 3.5. `__tests__/ui/` (52 tệp · 278 tĩnh · 278 thực tế) — Bổ sung mới tới `P8.1`
- **`__tests__/ui/dayNightUi.test.ts`** (4 ca):
  1. P8.1 Persistence: SET_SKY_MODE persists skyMode without bumping schemaVersion (defaults clock)
  2. P8.1 MapGridView: renders localized Sky HUD, non-blocking lighting overlay, and lit villager attribute
  3. P8.1 Lighting Redraw Signature: stays stable inside plateau and ignores flicker animation frames
  4. P8.1 FocusSceneArea & PopupShell: synchronizes night atmosphere and settings controls cleanly

| # | Tệp | Tĩnh | Thực tế | Thời lượng | Trạng thái |
|---:|---|---:|---:|---:|---|
| 1 | `__tests__/ui/awardsView.test.ts` | 6 | 6 | 4107 ms | 6/6 PASS |
| 2 | `__tests__/ui/bottomNavFiveTabs.test.ts` | 3 | 3 | 3870 ms | 3/3 PASS |
| 3 | `__tests__/ui/bronzeBuildingsUi5c2c1.test.ts` | 4 | 4 | 4522 ms | 4/4 PASS |
| 4 | `__tests__/ui/bronzeBuildingsUiHardening5c2c1b.test.ts` | 3 | 3 | 4779 ms | 3/3 PASS |
| 5 | `__tests__/ui/bronzeVillagersUi5c2c2.test.ts` | 4 | 4 | 1886 ms | 4/4 PASS |
| 6 | `__tests__/ui/civilizationView.test.ts` | 12 | 12 | 4670 ms | 12/12 PASS |
| 7 | `__tests__/ui/constructionJobsUi.test.ts` | 8 | 8 | 6514 ms | 8/8 PASS |
| 8 | `__tests__/ui/devGodModeBuildIsolation5e2b.test.ts` | 3 | 3 | 547 ms | 3/3 PASS |
| 9 | `__tests__/ui/era3bUnifiedUi.test.ts` | 4 | 4 | ERA-3b | 4/4 PASS |
| 10 | `__tests__/ui/eraAdvanceReadiness5c3.test.ts` | 2 | 2 | 1254 ms | 2/2 PASS |
| 11 | `__tests__/ui/eraAdvanceUi5c2a.test.ts` | 4 | 4 | 2390 ms | 4/4 PASS |
| 12 | `__tests__/ui/eraAdvanceUi5c2c3.test.ts` | 4 | 4 | 1566 ms | 4/4 PASS |
| 13 | `__tests__/ui/eraAssets5g.test.ts` | 7 | 7 | 1879 ms | 7/7 PASS |
| 14 | `__tests__/ui/eraAssets5g2.test.ts` | 4 | 4 | 5G-2 | 4/4 PASS |
| 15 | `__tests__/ui/expansionReveal.test.ts` | 5 | 5 | 2678 ms | 5/5 PASS |
| 14 | `__tests__/ui/extensionClient.test.ts` | 10 | 10 | 1479 ms | 10/10 PASS |
| 15 | `__tests__/ui/extensionPopupShell.test.ts` | 1 | 1 | 2884 ms | 1/1 PASS |
| 16 | `__tests__/ui/focusJobAssignmentUi5e2.test.ts` | 2 | 2 | 3357 ms | 2/2 PASS |
| 17 | `__tests__/ui/focusRunningFixes5b3.test.ts` | 8 | 8 | 2735 ms | 8/8 PASS |
| 18 | `__tests__/ui/focusRunningView.test.ts` | 14 | 14 | 2767 ms | 14/14 PASS |
| 19 | `__tests__/ui/focusSceneArea.test.ts` | 6 | 6 | 4098 ms | 6/6 PASS |
| 20 | `__tests__/ui/focusSceneModel.test.ts` | 5 | 5 | 1282 ms | 5/5 PASS |
| 21 | `__tests__/ui/focusWorkSceneScaleAndTools5e2b.test.ts` | 3 | 3 | 2995 ms | 3/3 PASS |
| 22 | `__tests__/ui/fullBilingual.test.ts` | 7 | 7 | 3899 ms | 7/7 PASS |
| 23 | `__tests__/ui/i18nStaticGuard.test.ts` | 5 | 5 | 1427 ms | 5/5 PASS |
| 24 | `__tests__/ui/ironAgeUi5c3.test.ts` | 3 | 3 | 1587 ms | 3/3 PASS |
| 25 | `__tests__/ui/lofi2MusicUi.test.ts` | 7 | 7 | 3353 ms | 7/7 PASS |
| 26 | `__tests__/ui/musicPlayerSheet.test.ts` | 2 | 2 | 2678 ms | 2/2 PASS |
| 27 | `__tests__/ui/navigationRedesign.test.ts` | 6 | 6 | 2907 ms | 6/6 PASS |
| 28 | `__tests__/ui/profileBottomSheet.test.ts` | 8 | 8 | 2417 ms | 8/8 PASS |
| 29 | `__tests__/ui/questView.test.ts` | 5 | 5 | 2972 ms | 5/5 PASS |
| 30 | `__tests__/ui/rewardHelpModal.test.ts` | 5 | 5 | 2596 ms | 5/5 PASS |
| 31 | `__tests__/ui/spriteRegistry.test.ts` | 14 | 14 | 10217 ms | 14/14 PASS |
| 32 | `__tests__/ui/startFocusView.test.ts` | 6 | 6 | 2667 ms | 6/6 PASS |
| 33 | `__tests__/ui/statsBarChart.test.ts` | 4 | 4 | 7605 ms | 4/4 PASS |
| 34 | `__tests__/ui/statsViewUpgrade.test.ts` | 4 | 4 | 2994 ms | 4/4 PASS |
| 35 | `__tests__/ui/terrainDecor.test.ts` | 7 | 7 | 5725 ms | 7/7 PASS |
| 36 | `__tests__/ui/upgradeBuildingUi.test.ts` | 3 | 3 | 4180 ms | 3/3 PASS |
| 37 | `__tests__/ui/ux1SessionNavigationAndProfile.test.ts` | 8 | 8 | 4011 ms | 8/8 PASS |
| 38 | `__tests__/ui/ux2PomodoroOutcomeDisplay.test.ts` | 5 | 5 | 2904 ms | 5/5 PASS |
| 39 | `__tests__/ui/ux3MapAndForestUi.test.ts` | 3 | 3 | 5807 ms | 3/3 PASS |
| 40 | `__tests__/ui/ux4RewardDisplayAndFormatting.test.ts` | 7 | 7 | 4107 ms | 7/7 PASS |
| 41 | `__tests__/ui/ux51ExpansionCamera.test.ts` | 5 | 5 | 3788 ms | 5/5 PASS |
| 42 | `__tests__/ui/ux5TerrainBitmap.test.ts` | 5 | 5 | 5514 ms | 5/5 PASS |
| 43 | `__tests__/ui/ux6TerminalOutcomeFreeze.test.ts` | 4 | 4 | 3482 ms | 4/4 PASS |
| 44 | `__tests__/ui/villagerBuffsUi.test.ts` | 3 | 3 | 3304 ms | 3/3 PASS |
| 45 | `__tests__/ui/villagerCaveEntryAnimation5e3.test.ts` | 6 | 6 | 2399 ms | 6/6 PASS |
| 46 | `__tests__/ui/villagerMapUi.test.ts` | 5 | 5 | 2651 ms | 5/5 PASS |
| 47 | `__tests__/ui/villagerSprite.test.ts` | 6 | 6 | 2717 ms | 6/6 PASS |

#### Danh sách tên ca kiểm thử thực thi (`node:test`)

- **`__tests__/ui/awardsView.test.ts`** (6 ca):
  1. Awards UI: renders AwardsView in EN and VI with Lv.1..Lv.5, single-level Achieved/Not achieved, zero Roman numerals, and level-descending sorting
  2. Awards UI: dynamically renders Lv.6 pips & modal, CSS level-band classes (0, 1-2, 3, 4, 5, 6+), and single-level modal
  3. Navbar Awards unseen badge: hides at 0, shows count at 3, caps at 9+ for 12, and localizes aria-label
  4. PopupShell award unlock toast renders non-blocking banner with Lv.N & single-level copy within 400px popup
  5. Simulator GET_AWARDS_STATE and MARK_AWARDS_SEEN handlers work end-to-end
  6. Simulator Builder (totalBuildingsBuilt): async place + cancel keeps counter unchanged and Campfire increments immediately
- **`__tests__/ui/bottomNavFiveTabs.test.ts`** (3 ca):
  1. Bottom Nav 5 Tabs (Stage D): renders exact 5 tabs in order with Map centered, widest, elevated, and 64px nav headroom
  2. Bottom Nav 5 Tabs (Stage D): Vietnamese tab order & labels match spec cleanly
  3. Bottom Nav 5 Tabs (Stage D): every tab supports single active elevation and App defaults to Map without <- Map in Header
- **`__tests__/ui/bronzeBuildingsUi5c2c1.test.ts`** (4 ca):
  1. 5C-2c-1 UI BuildingCatalogPanel: hides Bronze buildings in STONE_AGE and shows Era tabs + requirement hints in BRONZE_AGE (EN/VI)
  2. 5C-2c-1 UI BuildingDetailsModal: shows Longhouse housing slots & upgrade preview, Scribe Hall, and Town Hall effects (EN/VI)
  3. 5C-2c-1 UI StatsView: Scribe Hall FOCUS_STAT_UNLOCK gates Era Focus Productivity card cleanly with zero NaN
  4. 5C-2c-1 UI TimerView, DurationPresetChips & FocusSceneArea: Town Hall deep presets (75/90/120) and Bronze construction scene
- **`__tests__/ui/bronzeBuildingsUiHardening5c2c1b.test.ts`** (3 ca):
  1. 5C-2c-1b UI BuildingDetailsModal: Longhouse Lv.1->Lv.5 capacity slots preview and 400px modal bounds (EN/VI)
  2. 5C-2c-1b UI BuildingCatalogPanel 400px layout: renders all 10 Bronze buildings with placement limits and Town Hall multi-prerequisites in EN/VI
  3. 5C-2c-1b UI Under-Construction vs Completed Effect Gating: Scribe Hall & Town Hall stay locked while building and unlock upon completion
- **`__tests__/ui/bronzeVillagersUi5c2c2.test.ts`** (4 ca):
  1. 5C-2c-2 Assets & Sprites: smith.png, merchant.png, mason.png exist as valid 64x64 RGBA PNGs and render via VillagerSprite
  2. 5C-2c-2 UI BuildingDetailsModal: Longhouse recruitment section, Bronze buff summary, demolish guard, Mason upgrade badge, and Cave Stone-Era isolation
  3. 5C-2c-2 UI BuildingCatalogPanel & RewardHelpModal: Smith cost badge, Mason time badge, role unlocks, and EN/VI Help rules
  4. 5C-2c-2 UI MapGridView, FocusJobAssignmentCard & FocusSceneArea: Bronze villagers render, hold tools in idle, and staff jobs
- **`__tests__/ui/civilizationView.test.ts`** (12 ca):
  1. Civilization Client: getCivilizationState returns initial Stone Age state
  2. Civilization Client: placeBuildingClient validates placement, deducts coins and updates grid
  3. Civilization Client: expandLandClient requires origin, deducts Coins, enforces Level gate, and rejects direction
  4. Civilization UI: CivilizationHeader renders Stone Age era, coins, focus, and bonus
  5. Civilization UI: CivilizationHeader in placement mode displays active banner and cancel button
  6. Civilization UI: CivilizationHeader in expansion mode displays active banner and hides placement banner
  7. Civilization UI: BuildingCatalogPanel renders definitions, costs, and unlock gates
  8. Civilization UI: BuildingCatalogPanel returns null when isOpen is false
  9. Civilization UI: BuildingDetailsModal renders building information, Stage 5C-1 upgrade section and demolish action
  10. Civilization UI: LandExpansionModal renders chunk confirmation details (cost, level, crew, balance, focus minutes) without compass
  11. Civilization UI: MapGridView renders 8x8 unlocked chunks, darkened locked forest margin, and zoom controls
  12. Civilization UI: Navbar includes Civ tab and App switches to Civilization view
- **`__tests__/ui/constructionJobsUi.test.ts`** (8 ca):
  1. 5E-1 Stage B Assets: clock_tiles_16.png is valid 48x16 PNG and 4 construction stages match native building sprite sizes
  2. 5E-1 Stage B Stage Mapping: getConstructionStageIndex & getConstructionSprite map 0%/25%/50%/75%/99% accurately
  3. 5E-1 Stage B Live Projection Helpers: active focus ticking, pause freeze, Pomodoro break exclusion, countdown & refund preview
  4. 5E-1 Stage B SSR: CivilizationHeader crew badge & BuildingCatalogPanel crew/time + shortage disable
  5. 5E-1 Stage B SSR: BuildingDetailsModal under-construction, cancel refund, upgrade queue, and StatsView lock
  6. 5E-1 Stage B SSR: ClearingChunkModal, MapGridView overlays, and SpriteGallery Section 6
  7. 5E-1b UI Patch: perimeter construction fence, wooden upgrade scaffold, hovering tools + reduced-motion, EN/VI labels, and PENDING countdowns
  8. 5E-1c ConstructionFence: 4 corner stakes, 4 perimeter ribbons, transparent interior, ACTIVE/PENDING/reduced-motion, and excludes finished & upgrade
- **`__tests__/ui/devGodModeBuildIsolation5e2b.test.ts`** (3 ca):
  1. 5E-2b/5E-2c Build Isolation: dist/ contains zero God Mode UI, strings, dev chunks, import.meta.env, or React dev runtime
  2. 5E-2c Build Isolation Fail-Loud Guard: missing or empty dist/ directory causes test assertion failure (never passes silently)
  3. 5E-2b/5E-2c Source Guard & Lazy Mount SSR: production entrypoints contain zero DEV_* or GOD_MODE literals, and DevGodModeMount/Panel render chip collapsed in SSR
- **`__tests__/ui/eraAdvanceReadiness5c3.test.ts`** (2 ca):
  1. 5C-3 B3/B4 UI: EraAdvanceModal guards against disabled/ineligible states and renders safe disabled notice when flag=false
  2. 5C-3 B4 UI ("Duong lui"): Bronze Age player keeps Bronze catalog tab even when ERA_ADVANCE_ENABLED=false
- **`__tests__/ui/eraAdvanceUi5c2a.test.ts`** (4 ca):
  1. 5C-2a UI: EraAdvanceModal renders switch-OFF disabled banner, checklist & unmet statuses in EN and VI
  2. 5C-2a UI: EraAdvanceModal renders enabled eligible button, localized error banner, success banner, and Bronze already-advanced view
  3. 5C-2a UI: CivilizationHeader interactive Era button & top Header BRONZE_AGE display
  4. 5C-2a static audit: kill-switch OFF and no banned terminology or DEV_* leaks in 5C-2a production files
- **`__tests__/ui/eraAdvanceUi5c2c3.test.ts`** (4 ca):
  1. 5C-2c-3 UI: EraAdvanceModal confirm/success strings, fq-era-celebrate class, and prefers-reduced-motion CSS fallback
  2. 5C-2c-3 UI: BuildingCatalogPanel Stone vs Bronze tabs, Bronze building cards & localized requirements in EN/VI
  3. 5C-2c-3 UI & Preview Simulator: Header & CivilizationHeader Era transition + Preview toggle keeps ERA_ADVANCE_ENABLED=false
  4. 5C-2c-3 i18n: 100% key parity and non-empty values between EN_MESSAGES and VI_MESSAGES
- **`__tests__/ui/eraAssets5g.test.ts`** (7 ca):
  1. Milestone 5G Assets: PNG sheets have valid dimensions and exact 16x16 grids
  2. Milestone 5G Assets: all 10 Bronze Age building matrices and 4-stage construction matrices pass validation
  3. Milestone 5G Tool Skins: getEraToolSkinSpec resolves exact rows/cols across all Eras and renders pixelated EraToolTileIcon
  4. Milestone 5G UI Integration: FocusSceneArea and Awards use Era tool skins cleanly across Stone/Bronze/Iron test props
  5. Milestone 5G SpriteGallery: showcases tool skins 4x3, 10 Bronze buildings, 4-stage construction, and 3 Bronze villagers
  6. Milestone 5G Totem Rename & Zero Gameplay Leakage Guards
  7. Milestone 5G Packaging Guard: public/ and dist/ contain runtime assets only with zero zip/py/ts/preview leftovers
- **`__tests__/ui/eraAssets5g2.test.ts`** (4 ca):
  1. Milestone 5G-2 Villagers: all 6 Stone & Bronze sheets are 64x64 RGBA PNGs and walk_left (Row 3) is exact per-frame horizontal flip of walk_right (Row 2)
  2. Milestone 5G-2 Tool Skins: Row 0 (Stone) and Row 2 (Iron) pixels of tool_skins_16.png remain bit-identical while Row 1 (Bronze) carries the updated skin
  3. Milestone 5G-2 Bronze Matrices: all 10 Ancient Near East mudbrick sprites & 40 construction stages strictly stay within Tiny Town palette and have reusedTiles: []
  4. Milestone 5G-2 UI & Preview: #sprites, MapGridView, FocusSceneArea, and Iron VillagerSprite hue-rotate render cleanly
- **`__tests__/ui/expansionReveal.test.ts`** (5 ca):
  1. Expansion Reveal (Stage C): constants, plan math, and negative-origin support
  2. Expansion Reveal (Stage C): detectNewlyAddedChunks, reveal timing gate, and footprint overlap guard
  3. Expansion Reveal (Stage C): prefersReducedMotion is SSR-safe and respects window.matchMedia
  4. Expansion Reveal (Stage C): CSS keyframes and reduced-motion rules exist in src/index.css
  5. Expansion Reveal (Stage C): SSR overlay and MapGridView hold dark forest until impact and keep zoom at 100%
- **`__tests__/ui/extensionClient.test.ts`** (10 ca):
  1. UI ExtensionClient: isChromeExtension returns boolean without error
  2. UI ExtensionClient: GET_SESSION_STATE returns full operational state in simulation fallback
  3. UI ExtensionClient: GET_PROFILES returns initial profile list
  4. UI ExtensionClient: full session lifecycle flow (START -> PAUSE -> RESUME -> GIVE_UP -> RESET)
  5. UI ExtensionClient: profile and domain modification messages operate accurately
  6. UI ExtensionClient: rejects domain and profile modifications during simulated active session
  7. UI ExtensionClient (5b): GET_ACTIVE_PROFILE, RENAME_PROFILE, and DELETE_PROFILE mirror ProfileManager rules
  8. UI ExtensionClient (5B.6a): EXPAND_LAND simulator matches backend Level, Coins, and origin-only rules
  9. UI ExtensionClient (Stage 3): GET_DAILY_STATS simulator returns deterministic ~400-day dataset with gaps & streaks
  10. UI ExtensionClient (Dev Server Only): max/infinite mock data activates strictly when devServerMode is true
- **`__tests__/ui/extensionPopupShell.test.ts`** (1 ca):
  1. Extension popup: live extension renders only the functional popup UI
- **`__tests__/ui/focusJobAssignmentUi5e2.test.ts`** (2 ca):
  1. 5E-2 UI Pre-Session: TimerView IDLE renders Giao việc card in EN/VI with Map CTA when empty and locks/hides during active session
  2. 5E-2 UI FocusSceneArea: 0 jobs keeps single campsite SVG; 1..4 jobs render equal grid with distinct villagers & state-gated tools
- **`__tests__/ui/focusRunningFixes5b3.test.ts`** (8 ca):
  1. 5b-3 Bug 1: skipPomodoroBreakAction sends SKIP_POMODORO_BREAK and refreshes state on success
  2. 5b-3 Bug 1: skipPomodoroBreakAction refreshes state and throws backend error when !res.success
  3. 5b-3 Bug 1: simulator rejects SKIP_POMODORO_BREAK during FOCUS and advances SHORT_BREAK -> next FOCUS interval
  4. 5b-3 Bug 2: simulator initializes default Pomodoro Countdown (25m x 4 x 3 = 300m) with 1,125 Coin, 3,750 XP and ×2.5
  5. 5b-3 Bug 2: custom Pomodoro Countdown config (15m x 2 x 2 = 60m) computes and renders 126 Coin, 420 XP, ×1.4
  6. 5b-3 Bug 2: TimerView falls back cleanly when active Pomodoro Countdown snapshot has stale 0 accumulatedCoins/Xp
  7. 5b-3 Bug 3: FocusSceneArea renders full-bleed absolute inset-0 SVG reaching bottom edge y=220 across all 3 states
  8. 5b-3 Regression Guard: Pomodoro break renders full-bleed FocusSceneArea, 3-column controls, and Skip Break button
- **`__tests__/ui/focusRunningView.test.ts`** (14 ca):
  1. Focus Running (5b-2): getSessionModeLabel formats Countdown and Stopwatch cleanly in EN & VI
  2. Focus Running (5b-2): getSessionModeLabel formats Pomodoro Countdown & Stopwatch Focus/Short Break/Long Break with bullet separator
  3. Focus Running (5b-2): getSessionModeLabel falls back safely to DEFAULT_POMODORO_CONFIG defaults when config fields are omitted
  4. FocusSceneArea (5b-2): resolveFocusSceneState maps RUNNING focus -> working, PAUSED -> paused, and break -> resting
  5. FocusSceneArea (5b-2): era registry resolves STONE_AGE and falls back safely for future eras
  6. FocusSceneArea (5b-2 -> V4): renders animated Stone Age SVG + dynamic sprites with left status chip and right chime toggle
  7. Focus Running (5b-2): Countdown renders FocusSceneArea + 3-row card with [Pause | clock | Give Up] in exact column order
  8. Focus Running (5b-2): Stopwatch renders [Pause | clock | End Session] with Accumulated Reward & min 5m note when under threshold
  9. Focus Running (5b-2): Pomodoro Countdown and Pomodoro Stopwatch render appropriate right action and mode label
  10. Focus Running (5b-2): PAUSED state renders Resume in left column, pause banner, and disables Pause after 2 pauses
  11. Focus Running (5b-2): Pomodoro Break renders BREAK status chip, resting scene, and Skip Break button below card
  12. Focus Running (5b-2): removes Target/pauses-available clutter and keeps idle Start Focus view untouched
  13. Focus Running (5b-2): Vietnamese locale renders compact short controls and mode labels without Quest leakage
  14. Focus Running (5b-2): EN/VI dictionaries stay in exact key parity and locale validator stays dictionary-free
- **`__tests__/ui/focusSceneArea.test.ts`** (6 ca):
  1. FocusSceneArea (V4): empty camp shows sky, hills, clearing & localized EN/VI hint with zero buildings or villagers
  2. FocusSceneArea (V4): renders ONLY built buildings (1 per definitionId) and recruited VillagerSprite states for working, paused, and resting
  3. FocusSceneArea (V4): caps rendered villagers at 6 when village has more than 6 recruited
  4. FocusSceneArea (V4): renders localized EN and VI aria-labels and preserves region/chip/chime accessibility
  5. FocusSceneArea (V4): supports prefers-reduced-motion via both static reducedMotion frame and CSS @media rule
  6. FocusSceneArea (V4): is completely deterministic (no Math.random/Date.now) and keeps 100% full-bleed SVG backdrop
- **`__tests__/ui/focusSceneModel.test.ts`** (5 ca):
  1. focusSceneModel (V4): guards null, undefined, and malformed states into safe empty model
  2. focusSceneModel (V4): deduplicates repeated definitionIds to 1 sprite and keeps Cave 48x48 with non-overlapping slots
  3. focusSceneModel (V4): sorts villagers by (recruitedAt, id) without mutating input and caps display at 6
  4. getSceneVillagerRoute (V4): deterministic routes, tools only when standing in working, zZ only on elder in resting, paused stays stationary
  5. focusSceneModel (V4): source is strictly pure (zero Math.random, zero Date.now)
- **`__tests__/ui/focusWorkSceneScaleAndTools5e2b.test.ts`** (3 ca):
  1. 5E-2b TileImage NaN CSS left guard: non-finite tileIndex or size always resolves to finite pixel values
  2. 5E-2b Part A Scale Parity: MapGridView and FocusSceneArea share civilizationScale constants and keep exact 1:footprint ratio
  3. 5E-2b Part A Hand-Held Tools: tool renders inside villager element on hand side, flips inward for 2-crew, and stays held when resting/paused
- **`__tests__/ui/fullBilingual.test.ts`** (7 ca):
  1. Stage E UI SSR: RewardHelpModal, StatsView, CivilizationHeader, BuildingCatalogPanel, BuildingDetailsModal & CivilizationScreen render EN and VI
  2. Stage E i18n helpers: buildingI18n covers all Stone & Bronze Age buildings and all 8 CivilizationEra entries
  3. Stage E errorTranslator: preserves EN raw errors and translates exact/parameterized errors in VI
  4. Stage E blocked.ts: applies EN/VI DOM translations, sets data-ready, and reacts to storage.onChanged
  5. Stage E notifications: SessionCoordinator dispatches EN and VI notifications based on settings.language
  6. Stage 6 errorTranslator: table-driven EN/VI check across ALL_KNOWN_ERROR_CODES, music codes & technical error sanitization
  7. Stage 6 i18n static audit: src/ui/ (excluding SpriteGallery.tsx) has zero hardcoded visible copy or accessibility attributes
- **`__tests__/ui/i18nStaticGuard.test.ts`** (5 ca):
  1. i18n Static Guard: EN_MESSAGES and VI_MESSAGES have 100% key and placeholder parity and non-empty values
  2. i18n Static Guard: production UI files contain no hardcoded aria-label, title, or placeholder strings
  3. i18n Static Guard: Header, StatsView, MapGridView, and RewardHelpModal avoid former hardcoded display literals
  4. Packaging Guard: public/ contains zero local audio files
  5. i18n Static Key-Usage Guard: every t(...) and translate(...) key in src/ exists in EN_MESSAGES and VI_MESSAGES
- **`__tests__/ui/ironAgeUi5c3.test.ts`** (3 ca):
  1. 5C-3 UI: BuildingCatalogPanel gates IRON_AGE tab strictly behind IRON_AGE and renders 3 era tabs when unlocked
  2. 5C-3 UI: BuildingDetailsModal renders Iron Hall recruitment, Metallurgist discount, demolish guard, Senate/Archive effects & Cave Iron buffs
  3. 5C-3 UI: LandExpansionModal, DurationPresetChips, StatsView, RewardHelpModal, EraAdvanceModal & VillagerSprite Iron support
- **`__tests__/ui/lofi2MusicUi.test.ts`** (7 ca):
  1. LOFI-2 Mini-Player: renders 56px bar with 3px progress, accessible buttons, and no duplicate player
  2. LOFI-2 Mini-Player Empty/Error state: stays visible with Retry button in both EN and VI
  3. LOFI-2 Bottom Sheet: taller rounded-t-[22px] sheet, 56px cover, 52px play button, no artist chips, equalizer, short license badges, and footer credits toggle
  4. LOFI-2 Header Anti-Overlap & Cleanup: zero music open button and collision-free 400px layout in EN & VI
  5. LOFI-2 FocusSceneArea: always bright daytime/sunset skies across all states with accessible scrim contrast
  6. LOFI-2 Persistence: SET_MUSIC_PLAYER_EXPANDED persists musicPlayerExpanded without changing schemaVersion (defaults false)
  7. LOFI-2 i18n parity: EN and VI dictionaries maintain 100% key parity including LOFI-2 keys
- **`__tests__/ui/musicPlayerSheet.test.ts`** (2 ca):
  1. MusicPlayerSheet UI: renders streamed EN & VI UI, SPDX attribution, refresh button, removes obsolete toggles, and ZERO upload controls
  2. MusicPlayerSheet UI: handles empty catalog, dynamic extra tracks, and bilingual playback errors cleanly
- **`__tests__/ui/navigationRedesign.test.ts`** (6 ca):
  1. Navigation Redesign (Stage D): App defaults to Your Civilization Map with 5 bottom tabs
  2. Navigation Redesign (Stage D): Compact Header shows EN/VI toggle, help-btn, Era badge, and omits idle profile chip and <- Map
  3. Navigation Redesign (Stage D): Header keeps brand home link without <- Map on sub-views and shows Shield when session active
  4. Navigation Redesign (Stage D): Navbar displays status dot and i18n labels for Focus, Paused, and Rest states
  5. Navigation Redesign (Stage D): Vietnamese localization renders translated Header and 5-tab Navbar labels with 100% EN/VI key parity
  6. Navigation Redesign (Stage D): Navbar marks active tab aria-current and omits Quest unclaimed badge
- **`__tests__/ui/profileBottomSheet.test.ts`** (8 ca):
  1. ProfileBottomSheet (5b): renders nothing when closed
  2. ProfileBottomSheet (5b): renders profiles, active badge, domain counts, and allowed domains when open
  3. ProfileBottomSheet (5b): strictly locks all mutations during active focus session with no bypass
  4. ProfileBottomSheet (5b): blocks deleting the only remaining profile and shows clear message
  5. ProfileBottomSheet (5b): renders empty allowlist strict blocking notice and loading state cleanly
  6. ProfileBottomSheet (5b): renders backend validation/conflict errors cleanly
  7. ProfileBottomSheet (5b): supports full Vietnamese localization via I18nProvider
  8. ProfileBottomSheet (5b): backend rules parity - trim, 50-char limit, case-insensitive uniqueness, last-profile protection
- **`__tests__/ui/questView.test.ts`** (5 ca):
  1. Stage 5c Quest Formatting: countdowns, statuses, caps, and progress labels
  2. Stage 5c + 5D-1 QuestView SSR: renders all 4 visual states, Slot badges, Hard tag, countdown, zero reroll button, and EN/VI strings
  3. Stage 5c Navbar Unclaimed Badge: hidden at 0, shows 1..9, caps >=10 to 9+ in EN and VI
  4. Stage 5c App Wiring: Quests tab renders QuestView (no Coming soon), Awards tab renders AwardsView (no Coming soon), and EN/VI keys match 100%
  5. Stage 5c Simulator Claim Flow: flat Quest reward updates economy without mutating fq_daily_stats and rejects repeat claims cleanly
- **`__tests__/ui/rewardHelpModal.test.ts`** (5 ca):
  1. RewardHelpModal: renders nothing when isOpen is false
  2. RewardHelpModal: renders full guide content when isOpen is true
  3. RewardHelpModal: Header renders ? button with onOpenHelp handler
  4. RewardHelpModal: opening and closing modal does not mutate active session or blocking state
  5. RewardHelpModal (Stage 6): dynamically binds reward config/multipliers and covers CoinBonus, Zero Passive Income, Settlement, Quests & IEEE-754 precision in EN & VI
- **`__tests__/ui/spriteRegistry.test.ts`** (14 ca):
  1. Sprite Registry (4a): all 6 Stone Age building IDs have registered sprites
  2. Sprite Data (4a): each building sprite matches exact footprint * 16px dimensions
  3. Sprite Palette (4a): all non-transparent characters belong to the allowed Tiny Town palette and use \\#3f2631 outlines
  4. Sprite Validator (4a): catches dimension mismatch and unknown palette characters
  5. Sprite Registry (4a): getBuildingSprite returns null safely for unknown or empty IDs
  6. Terrain Hash (4a): getTerrainTile is deterministic for positive/negative coordinates and flowers are sparse
  7. PixelSprite SSR (4a): merges adjacent same-color pixels into horizontal rects and sets crispEdges
  8. TileImage SSR (4a): points to /assets/sprites/ CC0 packed sheet with pixelated rendering and 12x11 offsets
  9. MapGridView SSR (4a): renders Tiny Town grass tiles, building PixelSprites, and safe fallback for unknown IDs
  10. BuildingCatalogPanel SSR (4a): renders pixel sprites for all 6 Stone Age buildings while keeping strings intact
  11. BuildingDetailsModal SSR (4a): renders building sprite in header and falls back safely for unknown IDs
  12. SpriteGallery & \\#sprites route (4a): shows 1x/2x/4x in web preview and is never exposed in live Chrome Extension
  13. Terrain Registry (4a-2 V2): getCellDecorVisual guards non-finite inputs and resolves unlocked/locked visuals
  14. MapGridView & SpriteGallery SSR (Stage B): MapGridView renders 24x24 stage with 2-chunk forest border and SpriteGallery showcases Stage B units
- **`__tests__/ui/startFocusView.test.ts`** (6 ca):
  1. Start Focus View (5b): renders 3 mode tabs, quick preset chips 15m/25m/45m/60m, and HH:MM stepper
  2. Start Focus View (5b): renders Target Rewards, compact Active Profile card with Edit Profiles, and START FOCUS SESSION
  3. Start Focus View (5b): removes Quest session terminology in idle, active, and terminal views
  4. Start Focus View (5b): locks Edit Profiles with explanation during RUNNING and PAUSED sessions without unlock button
  5. Start Focus View (5b): preserves exact English live reward headings and translates to Vietnamese cleanly
  6. DurationPresetChips (5b): highlights selected chip via aria-pressed
- **`__tests__/ui/statsBarChart.test.ts`** (4 ca):
  1. StatsBarChart Stage 3: pure SVG zero-dependency implementation with reduced-motion & no hardcoded UI text
  2. StatsBarChart Stage 3: renders 7, 12, and 30 bars with sparse non-overlapping X-axis labels
  3. StatsBarChart Stage 3: focusable accessible bars with bilingual EN/VI aria-label & localized empty states
  4. SpriteGallery Stage 3: \\#sprites renders 7/30/12-bar SVG chart preview cleanly in EN & VI
- **`__tests__/ui/statsViewUpgrade.test.ts`** (4 ca):
  1. Stage 5c Stats Period Navigation: steps across year boundaries, clamps strictly at today, and formats month/year bars
  2. Stage 5c Focus Stat Unlock: checks FOCUS_STAT_UNLOCK catalog effect for Elder Hut
  3. Stage 5c StatsView SSR: renders Day, Month, Year panels cleanly without NaN and gates Focus Streak by Elder Hut in EN & VI
  4. Stage 5c PopupShell & Simulator: passes civBuildings to StatsView and GET_DAILY_STATS returns historical map
- **`__tests__/ui/terrainDecor.test.ts`** (7 ca):
  1. Terrain Decor Stage 4a-3: determinism, zero Math.random, negative-coord safety & 44% background contrast
  2. Terrain Decor Stage 4a-3: unlocked cells never render trees/canopies; bushes strictly on plain grass (0) and <= 5%
  3. Terrain Decor Stage 4a-3: validates exact M1-M6 recipes, reserved "—" corners, bush \\#5 filler only, zero standalone 15/16 or retired 27/28
  4. Terrain Decor Stage 4a-3: 24x24 locked samples across >=3 origins keep ~30% trees (25%-35%) & 65%-75% clearings, mixed colors, bounded repetition
  5. Terrain Decor Stage 4a-3: unlocked boundary gating prevents clipped canopies & excludes 3x3 M5/M6 on 2-cell narrow strips
  6. Terrain Decor Stage 4a-3 + UX-3 + UX-5: MapGridView bitmap ground->tree->scrim & SpriteGallery M1-M6 + 16x11 sample
  7. Terrain Decor Stage 4a-3 + GridMap integration: decor never blocks placement & expanding chunk clears forest
- **`__tests__/ui/upgradeBuildingUi.test.ts`** (3 ca):
  1. Stage 5C-1 Simulator Parity: upgradeBuildingClient, L1->L2 CoinBonus session boost, 50% demolish refund, and Campfire guard
  2. Stage 5C-1 UI SSR (BuildingDetailsModal): renders all upgrade states, inline error, success banner, and 50% refund copy in EN/VI
  3. Stage 5C-1 UI SSR (BuildingCatalogPanel & MapGridView): shows per-building Build Limit, Can't Upgrade on non-upgradeable catalog items, and Lv badges
- **`__tests__/ui/ux1SessionNavigationAndProfile.test.ts`** (8 ca):
  1. UX-1 Navigation: isInFocusSession & resolveEffectiveTab derive strictly from background snapshot
  2. UX-1 SSR: PopupShell removes bottom-navbar from DOM and locks to Focus across RUNNING/PAUSED/SHORT_BREAK/LONG_BREAK/COMPLETED/ABANDONED/INTERRUPTED (even with modals open)
  3. UX-1 SSR: Outside session renders bottom-navbar normally, hides music player, and supports Map/other tabs
  4. UX-1 SSR: Booting App with in-session snapshot (active or completed while closed) immediately shows Focus UI without Map flash
  5. UX-1 Exit Button: all terminal outcomes render Exit (EN) / Thoát (VI) and no legacy Start New Session strings remain
  6. UX-1 Exit Flow: calls reset then refreshes state and navigates to Map; error skips navigation and allows retry
  7. UX-1 Profile Selection: removes Use/Dùng button, uses separate <button> with bilingual aria-label, 36x36 rounded action buttons, and updated tip
  8. UX-1 Profile Selection & Reset Backend Messages: SWITCH_PROFILE switches when idle, blocks during session, and RESET_SESSION returns to idle
- **`__tests__/ui/ux2PomodoroOutcomeDisplay.test.ts`** (5 ca):
  1. UX-2 Outcome: POMODORO_COUNTDOWN ABANDONED after N intervals shows +0/+0, N / total (Xm), and non-retained description (EN & VI)
  2. UX-2 Outcome: POMODORO_COUNTDOWN ABANDONED at 0 intervals and INTERRUPTED after N intervals both show +0/+0 and incomplete explanation (never retained-in-wallet)
  3. UX-2 Outcome: standard COUNTDOWN ABANDONED & INTERRUPTED show 0 rewards; COMPLETED outcomes and POMODORO_STOPWATCH remain unchanged
  4. UX-2 Running Live Reward: POMODORO_COUNTDOWN shows Projected Reward / Thưởng dự kiến and all-or-nothing note in EN & VI
  5. Backlog 4a Outcome: POMODORO_STOPWATCH INTERRUPTED by EXTENSION_DISABLED or EXTENSION_RELOADED shows +0/+0 and forfeited notice (EN & VI), while BROWSER_CLOSED keeps retained reward
- **`__tests__/ui/ux3MapAndForestUi.test.ts`** (3 ca):
  1. UX-3 + UX-5: Locked forest cells render ground -> tree -> dark scrim uniformly into MapGridView bitmap & TerrainCellLayers
  2. UX-3: Unlocked cells remove idle grid borders while preserving hover, placement ghost, buildings, expansion mode, and integer-pixel zoom
  3. UX-3: SpriteGallery (\\#sprites) matches unified darkening layer order & updated captions
- **`__tests__/ui/ux4RewardDisplayAndFormatting.test.ts`** (7 ca):
  1. UX-4 Formatter: formatRewardAmount rounds decimal half-up to max 2 decimals, strips trailing zeros, handles edge cases
  2. UX-4 Observed Bug Scenario: 5m Countdown with +5% CoinBonus credits 55.5 -> 63.375 exact; Header 63.38; Setup/Running/Completed +7.88 & +5% & +25 XP
  3. UX-4 4-Mode Parity: Setup, Running, Finish Modal, Completed, and SessionCoordinator settlement agree at 0% and +5%
  4. UX-4 Stopwatch < 5m Completed parity: shows +0 Coin and +0 XP matching RewardEngine
  5. UX-4 Mid-Session Building Bonus Sync: PopupShell propagates live civBonusRate to Running TimerView and final settlement matches
  6. UX-4 Storage Precision Preservation: 8 consecutive 5m Countdowns (+7.875 each) accumulate to EXACT 63 Coins in economy and dailyStats
  7. UX-4 Architecture Boundary: core/reward, core/economy, storage NEVER import UI/notification formatters; sessionCoordinator NEVER imports ui/utils/formatters
- **`__tests__/ui/ux51ExpansionCamera.test.ts`** (5 ca):
  1. UX-5.1 Camera: snapshot keeps initial pan/zoom/viewport & computeRestoredPanFromSnapshot compensates West/North/East/South growth with zero camera jump
  2. UX-5.1 Camera: computeChunkCenterPan centers target chunk at current zoom & interpolatePan eases smoothly
  3. UX-5.1 State Machine: enforces valid 6-state flow, locks controls & cancel outside EXPANSION_SELECTING, and blocks duplicate chunk selection
  4. UX-5.1 UI Integration & Regression: CivilizationHeader & MapGridView lock controls properly, overlay banner prevents viewport resize, and UX-5 bitmap stays untouched
  5. UX-5.1 Lifecycle & Source Integrity: pre/post-commit popup restart preserves business invariants & source contains zero auto-fit zoom calls or resource leaks
- **`__tests__/ui/ux5TerrainBitmap.test.ts`** (5 ca):
  1. UX-5 (Bitmap Renderer): every tile draws at exact (col*16, row*16, 16x16), zero gaps/overlaps, locked scrim matches UX-3 constants & tree factor, deterministic & imageSmoothingEnabled=false
  2. UX-5 (Cache & Fallback): redraws ONLY when content key or sheet mode changes; draws flat fallback cleanly on image error
  3. UX-5 (SSR & Interaction): MapGridView uses single pixelated bitmap canvas, transparent interaction cells, preserves all overlays, disables transition-transform while dragging, and matches SpriteGallery \\#sprites preview
  4. UX-5 (Arithmetic Proof): legacy per-cell DOM boundaries produce fractional physical pixels on non-1x DPRs/pans, whereas single bitmap has zero inter-tile edges for all DPRs, zooms, and pans
  5. UX-5 (GridMap integration): initial GridMap snapshot remains untouched & canvas expansion unlock flips bitmap key cleanly
- **`__tests__/ui/ux6TerminalOutcomeFreeze.test.ts`** (4 ca):
  1. UX-6 Repro: Countdown Give Up left open across 4h machine sleep stays frozen at exact focus minutes (RUNNING & PAUSED)
  2. UX-6 All 4 Modes: STOPWATCH COMPLETED, COUNTDOWN COMPLETED, POMODORO_COUNTDOWN & POMODORO_STOPWATCH stay frozen across +6h sleep
  3. UX-6 Interrupted & Legacy Fallbacks: handles BROWSER_CLOSED downtime, missing finalFocusMinutes, unfinalized pause, and missing completedAt without Date.now()
  4. UX-6 Re-entry & Wake Safety: lifecycle wake/startup/getFullState hours after ABANDONED or COMPLETED never double-commits or alters terminal session
- **`__tests__/ui/villagerBuffsUi.test.ts`** (3 ca):
  1. VillagerBuffs UI (BuildingDetailsModal): Cave buff summary, At cap badges, selected role preview, and Elder upgrade discount
  2. VillagerBuffs UI (LandExpansionModal): Woodworker discount strikethrough & badge in EN/VI
  3. VillagerBuffs UI (RewardHelpModal, CivilizationHeader, BuildingCatalogPanel): Bilingual villager buffs, combined bonus, and era max level
- **`__tests__/ui/villagerCaveEntryAnimation5e3.test.ts`** (6 ca):
  1. 5E-3 Case 1 (walk-from-edge): starts at settlement/forest edge, uses walkable cells, enters (cave.x+1, cave.y+2) with idle on up-step <= 3000ms
  2. 5E-3 Case 2 (fade-in-settlement): walled enclave fades in cleanly and walks to doorway
  3. 5E-3 Case 3 (doorway-settle): completely boxed-in cave doorway settles briefly under 500ms
  4. 5E-3 Case 4 (UI SSR & reduced-motion): renders arriving villager cleanly, suppresses duplicate wander, and skips on reduced motion
  5. 5E-3 Structural guards: RECRUIT_VILLAGER-only trigger, max 3 concurrent, CSS reduced-motion, zero storage writes
  6. 5E-3 Case 5 (viewport visibility guard): skips entry animation when Rock Shelter is panned offscreen or out of zoomed view
- **`__tests__/ui/villagerMapUi.test.ts`** (5 ca):
  1. MapGridView SSR (Villager V2): renders 3x3 Cave (96x96) and map-villagers-layer with idle VillagerSprites
  2. MapGridView SSR (Villager V3): reduced motion disables transform transition and keeps villagers static idle
  3. BuildingDetailsModal SSR (Villager V2): displays recruitment UI, upgrade capacity preview, and blocks Demolish when occupied
  4. BuildingCatalogPanel & FocusSceneArea SSR (Villager V2): Cave shows 1/1 limit & Max Lv. 5; scene-shelter stays 48x48
  5. extensionClient Web Preview Simulator (Villager V2): full parity for 1-Cave cap, upgrade, recruit, and demolish block
- **`__tests__/ui/villagerSprite.test.ts`** (6 ca):
  1. Villager Registry (V1): constants, roles, and animation configurations match spec
  2. Villager Registry (V1): role checking and sheet URL generation
  3. Villager Direction Mapping (V1): strict mapping with up -> idle fallback
  4. VillagerSprite SSR (V1): renders correct CSS variables, dimensions, steps, and attributes
  5. Villager PNG Assets (V1): all 3 role sheets exist as valid 64x64 RGBA PNGs
  6. SpriteGallery SSR (V1): renders Section 5 showcasing all 3 villager roles across all animations
- **`__tests__/core/pathRailRules.test.ts`** (5 ca):
  1. P7.9d Case (a): Two parallel horizontal strokes never stick vertically (2x4 & 2x7)
  2. P7.9d Case (b)(c)(d)(e): L-turn, T-junction (J1 & J3 Head-on Stop), 4-way Cross, Closed 2x2 & 3x3 Loops
  3. P7.9d Case (f)(g)(h)(i): Building obstacle stop, Bridge link, Erase clears conn+blocked, Draft preview & Undo
  4. P7.9d Decision #3 (J2 Single Tap) & Stock Limit & Legacy/Reconcile/Sanitize self-healing
  5. P7.9d Spritesheet 64x64 Thin Rail (8px body [4..11], 8px parallel grass gap, 26-color Tiny Town purity)
- **`__tests__/core/pathSystem.test.ts`** (5 ca):
  1. P7.9 Path Pricing & Era Gate: Stone Age locked, Bronze-Interplanetary unit costs (`2/4/6/8/10/14/18/24/30/40`)
  2. P7.9 4-Bit Cardinal Auto-Tiling: full 16-variant bitmask truth table (`0..15`) & dynamic neighbor recomputation
  3. P7.9 Manhattan Supercover Drag-Paint & Shift Snap: diagonal drag produces contiguous 4-connected path without diagonal gaps
  4. P7.9 Path Grid Validation: blocks locked chunks, buildings, draft ghosts, and duplicate paths cleanly
  5. P7.9 Build Draft, Undo, Footprints, Pan Lock & Zero Economy Impact: sanitize/reconcile/FIFO era, undo stroke, overwrite, and WanderWorld support
- **`__tests__/storage/v12Migration.test.ts`** (2 ca):
  1. P7.9 Storage v11 -> v12 Migration: backfills missing PathTileRecord.era & unitEras without mutating placed data and is idempotent
  2. P7.9 Storage v11 -> v12 Recovery: invalid path entries or corrupt v11 civilization snapshot recovers cleanly without losing economy
- **`__tests__/storage/v13Migration.test.ts`** (2 ca):
  1. v13 Migration: upgrades v12 (and v11->v12->v13) pre-v8 paths with 4-way conn, preserves Era/Economy/Draft, and is idempotent
  2. v13 Migration: preserves explicit rail conn/blocked & heals corrupted/asymmetric/overlapping masks cleanly
- **`__tests__/background/pathTransactions.test.ts`** (4 ca):
  1. P7.9 Stone Age Path Lock & Era-scaled PURCHASE_BUILDINGS up to 200 batch limit with idempotency
  2. P7.9 Atomic CONFIRM_PLACEMENTS for Paths & Buildings, Overwrite Return (0 Coin Refund), and REMOVE_PATHS
  3. P7.9 Era Advance: unplaced Path inventory receives 100% Coin refund while placed Paths retain purchase Era style
  4. P7.9d Rail Transactions: UPDATE_PATH_CONNECTIONS (cut/link, idempotency, atomic rollback), Confirm neighbor merge, Decision #6 clear & SW/Client parity
- **`__tests__/ui/pathUiAndPerf.test.ts`** (6 ca):
  1. P7.9 i18n EN/VI Parity & Spritesheet Hooks + Tiny Town Palette Integrity
  2. P7.9 Shop Catalog Path Card: Stone locked vs Bronze+ 200-batch stepper & owned badge (EN & VI)
  3. P7.9 HorizontalBuildBar Path Brush / Eraser / Unlink / Undo + MapGridView data-pan-locked + SpriteGallery Section 8 (EN & VI)
  4. P7.9 Keyboard Controller: Ctrl+Z Undo Stroke, Delete Ghost->Path priority, Esc Eraser/Unlink->Item->Close, Enter Confirm Paths
  5. P7.9d Visual & UX Verification: 2x7 parallel rows retain 8px grass gap, Cut/Link edge hit-test, Undo & middle-erase symmetry
  6. P7.9 Path Bitmap Render Performance: 250 & 500 path tiles render < 20ms with memoized cache hits
- **`__tests__/ui/stardewOverflowP85.test.ts`** (8 ca):
  1. P8.5 Contract: overflowTop validation accepts 0/16/24/32 and rejects >32, <0, non-integer, or width/height mismatch
  2. P8.5 Palette V2: preserves TINY_TOWN_PALETTE (26) and adds 37 pilot hexes + S ground shadow RGBA(34,60,26,90)
  3. P8.5 Bottom-Anchored Geometry & Zoom Rounding: handles 100%, 112.5%, 150% cleanly with bottom edge flush to footprint bottom
  4. P8.5 Unified Y-Sort: villager north of tall building overflow renders behind building; villager south renders in front; no isolating layer z-index
  5. P8.5 Pixel Hit-Testing & Build Mode Pass-Through: hits opaque roof pixels, ignores transparent/shadow pixels, and prefers front building
  6. P8.5 GridMap Placement Validation: overflow height does not block top-row edge placement (3x3 at (0,0) valid)
  7. P8.5 Converter & Integration: all 5 pilot PNGs convert with 0 quantized pixels and wire into UNIFIED_LINE_SPRITE_BANDS without mutating legacy/Bronze/Iron hashes
  8. P8.5 Construction Generator & Light Anchors: V2 sprites generate 4 distinct full-height stages and lights align to pixel anchors
- **`__tests__/ui/bronzeStardewP86.test.ts`** (7 ca):
  1. P8.6 Palette V2: expands cleanly to 67 entries (+3 Bronze hexes) with zero duplicate hex values
  2. P8.6 Authoritative Matrices & PNG Roundtrip: all 8 Bronze PNGs convert with 0 quantized pixels and match bronze_matrices.md pixel-for-pixel
  3. P8.6 Registry Wiring & Legacy Preservation: all 8 Bronze bands resolve Stardew V2 while Stone/Legacy/Iron hashes stay untouched
  4. P8.6 Construction Stages: all 8 Bronze V2 sprites generate 4 v2 stages and descriptor totals equal 60 generated / 4 hand_drawn / 1 instant
  5. P8.6 Pixel-Accurate Bronze Night Lighting & Multi-Anchor Council Braziers
  6. P8.6 Overflow Geometry & Hit-Testing: line_council (ov=24) and line_survey (ov=16) align flush to footprint bottom and ignore S/. pixels
  7. P8.6 Historical Bronze Names, EN/VI Parity, UI Scale & Gallery Showcase, and Economy/ERA Lock Invariants
- **`__tests__/ui/ironStardewP87.test.ts`** (7 ca) + **`__tests__/core/buildingLights.test.ts`** (+1 ca → 3 ca):
  1. P8.7-FIX Cleanup & Source Integrity: tools/generate-iron-stardew.ts and public/assets/aistudio/ removed; raw RGBA SHA-256 matches iron_matrices.md & attached PNGs 0-diff
  2. P8.7-FIX Palette V2: expands cleanly to 73 entries (+6 Neo-Assyrian hexes) with zero duplicate hex values
  3. P8.7-FIX Registry Wiring & Legacy Preservation: all 10 Iron bands resolve IRON_STARDEW_SPRITE_DATA with exact sizes & overflowTop
  4. P8.7-FIX Construction Stages: all 10 Iron V2 sprites generate 4 v2 stages and descriptor totals equal 64 generated / 0 hand_drawn / 1 instant
  5. P8.7-FIX Night Lighting (strictly 5 lit Iron slots) & 5 dark Iron slots
  6. P8.7-FIX Overflow Geometry & Hit-Testing: Palace Gate (ov=24), Frontier Watchtower (ov=16), Limestone Aqueduct (ov=8), Bloomery Furnace (ov=8)
  7. P8.7-FIX Neo-Assyrian EN/VI Names, Bronze Renames, Gallery Showcase (73 entries), FocusSceneArea (72x60), and Economy/Schema Invariants
- **`__tests__/core/p612LifecycleAndAntiSoftlock.test.ts`** (3 ca):
  1. P6.12 Dwelling Crew = 1 across placement, era-matched placement & every upgrade band (Lv.1-39)
  2. P6.12 BASE_VILLAGER_CAPACITY = 1 allows recruiting 1 villager in EVERY playable Era without Dwelling
  3. P6.12 Full Model: Buff decay vs Dwelling-gated Elder, Rule B.3 consecutive advance, Founder last & idempotency
- **`__tests__/background/p612AntiSoftlockCoordinator.test.ts`** (2 ca):
  1. P6.12 Anti-Softlock Coordinator E2E across all 6 playable Eras: 0 villagers -> Focus earns Coins -> Recruit 1 base villager -> Build/Upgrade Dwelling with 1 crew -> Era Advance & Inventory Refund
  2. P6.12 Coordinator: Era Advance & 100% Inventory Refund succeed even with 0 villagers
- **`__tests__/storage/v14Migration.test.ts`** (2 ca):
  1. v14 Migration: upgrades v13 to schema v14 / civ v9, backfills buffExpiresAtFocusMinutes & elderTriggeredEras, preserves state, and is idempotent
  2. v14 Migration: leaves elderTriggeredEras unset when current-Era Dwelling is not yet upgraded to Era tier
- **`__tests__/ui/p612LifecycleUi.test.ts`** (2 ca):
  1. P6.12 UI EN/VI: i18n keys exact parity and EraAdvanceModal + RewardHelpModal reflect buff decay, Dwelling-gated Elder & base slot
  2. P6.12 UI BuildingDetailsModal: shows waiting-for-Dwelling status, expired buff indicator, zero-villager base slot recruit & low-villager banner
- **`__tests__/ui/classicalStardewP88.test.ts`** (7 ca) + **`__tests__/core/buildingLights.test.ts`** (cập nhật 3 ca cho Pharos `line_survey` & `line_monument`):
  1. P8.8 Palette V2: expands cleanly to 82 entries (+9 Classical Greco-Roman hexes) with zero duplicate hex values
  2. P8.8 Authoritative Matrices, PNG Roundtrip & Exact RGBA SHA-256: all 12 Classical PNGs convert with 0 quantized pixels and match classical_matrices.md pixel-for-pixel
  3. P8.8 Registry Wiring & Legacy Preservation: all 12 Classical bands resolve Stardew V2, placeholders drop to 30, Stone/Bronze/Iron hashes untouched
  4. P8.8 Construction Stages: all 12 Classical V2 sprites (including ov=24/32) generate 4 valid v2 stages & descriptors total 64 generated / 0 hand_drawn / 1 instant
  5. P8.8 Pixel-Accurate Classical Night Lighting: strictly 5 lit slots (hearth, survey Pharos, workshop, dwelling, council twin braziers) and 7 dark slots
  6. P8.8 Overflow Geometry & Hit-Testing: line_monument (16x48 ov=32), line_survey (32x72 ov=24), line_council (64x72 ov=24) bottom-align flush and ignore S/. pixels
  7. P8.8 Classical Names, Zero Slate/Guild Leakage, EN/VI Parity, UI Scale & Gallery Showcase

- **`__tests__/core/ambienceDspP91.test.ts`** (6 ca):
  1. 8-channel simultaneous PCM memory stays <= `24 MiB`
  2. Deterministic SHA-256 repeatability across seeds
  3. Finite samples, peak <= `-1 dBFS` (`0.89125`), target RMS, DC offset ≈ 0, loop seam continuity, rain/campfire event density
  4. Welch spectral slopes (`white ≈ 0`, `pink ≈ -3`, `brown ≈ -6 dB/oct`, monotonic order)
  5. Ocean wave slow swell amplitude modulation
  6. State sanitize/validate, 4 quick presets, and `deriveAmbienceIntent` session lifecycle rules
- **`__tests__/background/ambienceCoordinatorP91.test.ts`** (5 ca):
  1. Fake `AudioContext` graph topology, `suspended -> resume()`, gain ramps, buffer disposal on stop
  2. `context_unavailable` and `memory_limit` error handling
  3. Shared offscreen close guard between `MusicCoordinator` and `AmbienceCoordinator`
  4. Session sync with `onlyWhileFocus: true` and offscreen recreate recovery
  5. `MessageHandler` validation, uninitialized guard, and backup exclusion (`fq_ambience_state`)
- **`__tests__/ui/ambienceUiP91.test.ts`** (4 ca):
  1. `MusicPlayerSheet` embeds collapsed `AmbienceMixerSection` without changing transport
  2. Expanded mixer renders 4 presets, 8 channels, Only while Focus, Stop all, error banner, muted note (EN & VI)
  3. `SettingsModal` renders read-only ambience summary row
  4. `buildDiagnosticReportText` outputs privacy-safe `ambience:` block
