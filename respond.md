# BÁO CÁO NGHIỆM THU — MILESTONE ERA-4b: VÒNG ĐỜI DÂN LÀNG (`STAGGERED_240_420`), ĐẶT MỚI CÔNG TRÌNH THEO ERA (`startLevel`), & RETUNE NHỊP CHƠI (`5d / 8d / 14d`)

> **Xoay vòng báo cáo (`docs/WORKFLOW.md`):**
> - Báo cáo **Milestone ERA-4a** trước đó tại `/respond.md` đã được di chuyển nguyên văn sang [`docs/reports/report_era4a.md`](./docs/reports/report_era4a.md).
> - Báo cáo cũ nhất trong `docs/reports/` là [`report_era2.md`](./docs/reports_archive/report_era2.md) (đã có tóm tắt trong [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md)) đã được chuyển sang `docs/reports_archive/report_era2.md` và cập nhật [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) (**`63`** báo cáo lưu trữ; `docs/reports/` giữ đúng **`6`** báo cáo gần nhất: `report_doc1.md`, `report_era2b.md`, `report_era2c.md`, `report_era3.md`, `report_qa_era3.md`, `report_era4a.md`).
>
> **Trạng thái công tắc Era:** **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:99`) **VẪN TẮT MẶC ĐỊNH** trong mã nguồn và bản build production `dist/`; hỗ trợ build QA opt-in qua `VITE_ERA_ADVANCE=true npm run build`.
>
> **Trạng thái kiểm định:** Toàn bộ `Chặng 1 → Chặng 3` đã hoàn tất; `npx tsx scripts/simulateEra4.ts` **EXIT 0 (`0%` lệch)**, `npm run lint` (`tsc --noEmit`) **`0` lỗi**, `VITE_ERA_ADVANCE=true npm run build` **PASS**, `npm run clean && npm run build` (`ERA_ADVANCE_ENABLED = false`) **PASS** (**`34` tệp / `1,627,461 B`**, `0 B` dev code qua `devGodModeBuildIsolation5e2b.test.ts`), `npm test` **`881 / 881` PASS (`145` tệp, `0` fail, `0` skipped)**, `compile_applet` & `lint_applet` **PASS**. *Lưu ý: Kiểm thử thủ công trên Chrome Extension (`>= 116`) unpacked popup thật **chưa được thực hiện**.*

---

## 1. TỔNG HỢP CÁC QUYẾT ĐỊNH ĐÃ TRIỂN KHAI & ĐỐI SOÁT

1. **Vòng đời dân làng `STAGGERED_240_420` (chỉ tính phút Focus hoàn tất):**
   - Khi chuyển Era qua `applyEraAdvance` (`src/core/civilization/eraRules.ts:474`) hoặc khi migrate save cũ sang Schema `v9` (`src/storage/migrations/v9_eraLifecycleSchema.ts:166`), `assignStaggeredGraceOnEraAdvance` (`src/core/civilization/villager.ts:970`) gán lịch nghỉ hưu theo công thức `retiresAtFocusMinutes = graceStartedAtFocusMinutes + 240 + min(10, idx) × 20`, sắp xếp theo `(isFounder ? 1 : 0, recruitedAtFocusMinutes ?? recruitedAt, id)` để **Founder luôn nghỉ hưu cuối cùng** trong đợt Stone (`founderRetired: true`, giữ nguyên `founderRole` để khóa chọn lại).
   - Toàn bộ quá trình rút tuổi thọ (`settleVillagerRetirements`, `src/core/civilization/villager.ts:1134`) đọc `calculateCompletedLifetimeFocusMinutes` (chỉ tính phiên hoàn tất; Give Up / gián đoạn `= 0m` trừ `POMODORO_STOPWATCH` ngắt khi `completedCount > 0`).
   - Dân trong **Elder Quarters** giữ nguyên buff suốt thời gian ân hạn, chiếm **`0` slot** `line_dwelling` Era mới, và **không chặn** phá `line_dwelling` (chỉ dân thuộc Era hiện tại mới chặn phá `line_dwelling`).
   - Tuyển lại dân Era cũ sau khi đã qua Era bị chặn với mã lỗi **`CIV_STONE_VILLAGER_ERA_LOCKED`** / **`CIV_BRONZE_VILLAGER_ERA_LOCKED`**, đồng thời `recruitedHistory: { stone, bronze, iron }` tăng đơn điệu để không tụt giá tuyển khi dân nghỉ hưu.
2. **Đặt mới công trình đồng bộ Era (`startLevel`) & Chống softlock `Pop = 0` (`line_dwelling crew = 0`):**
   - Công trình đặt mới ở Era `E` khởi tạo trực tiếp tại `startLevel = band.minLevel` qua `getPlacementStartLevel` (`src/core/civilization/buildingCatalog.ts:1267`) và `getEraMatchedPlaceJobSpec` (`src/core/civilization/jobs.ts:248`).
   - `calculateGrossPlacementCost` (`src/core/civilization/buildingCatalog.ts:1291`) thu đủ tổng chi phí cộng dồn `Lv.1..startLevel` (`0` exploit phá-xây); thời gian thi công bằng `75%` tổng thời gian cộng dồn (trừ `line_hearth` `place = 0s`); phá công trình hoàn `50%` trên tổng Coins thực chi (`calculateTotalBuildingCoinsSpent`, `src/core/civilization/buildingUpgrade.ts:303`).
   - `line_dwelling` ép **`crew = 0`** cho cả đặt mới và mọi cấp nâng cấp `Lv.1..14` để bảo đảm người chơi không bao giờ kẹt `Pop = 0`.
3. **Retune nhịp độ (`2h/ngày Optimal = 5d / 8d / 14d`) & Đối soát số học:**
   - `BRONZE_TO_IRON_ADVANCE_COINS = 5500` và `BRONZE_TO_IRON_ADVANCE_MINUTES = 1380` (`src/core/civilization/constants.ts:155–156`, `src/core/civilization/eraRules.ts:95–108`); giữ nguyên `Stone → Bronze = 2,200C + 480m`.
   - Thang tuyển dân Bronze `60 × 1.24^n` (tổng `1,897C`), Iron `100 × 1.20^n` (tổng `2,596C`). *Đối soát:* chỉnh lỗi chính tả số học cũ `415 / 1896` trong `docs/design_numbers.json` (`bronzeAge.villagerRecruitment`) thành **`416 / 1,897`** khớp với `Math.round(60 × 1.24^9)` và bảng `era4aProposed`.
4. **Awards không tụt lùi & Schema `v9` (`civ v4`):**
   - `CURRENT_SCHEMA_VERSION = 9` (`src/storage/migrations/migrationRunner.ts:14`) & `CURRENT_CIVILIZATION_SCHEMA_VERSION = 4` (`src/core/civilization/civilizationState.ts:53`).
   - Bổ sung `totalVillagersRecruited` và `everCompletedCohort` trong `AwardCounters` để giữ vĩnh viễn thành tựu `tribe` / `tribe_complete` khi dân Era cũ nghỉ hưu.

---

## 2. TỔNG HỢP THAY ĐỔI THEO 3 CHẶNG

### Chặng 1 — Core, Awards, Migrations, Storage, Background & Simulator
- **Core Civilization:** Cập nhật `constants.ts`, `eraRules.ts`, `civilizationState.ts`, `villager.ts`, `buildingCatalog.ts`, `buildingUpgrade.ts`, `jobs.ts` (vòng đời `STAGGERED_240_420`, Elder Quarters, `recruitedHistory`, khóa tuyển Era cũ, `startLevel`, `line_dwelling crew=0`, retune Bronze→Iron `5500C / 1380m` & `60×1.24^n`, `schemaVersion = 4`).
- **Awards & Storage Migration:** Cập nhật `src/types/awards.ts`, `src/core/awards/awardsState.ts`, `awardsEngine.ts`; thêm `src/storage/migrations/v9_eraLifecycleSchema.ts` và đăng ký tại `migrationRunner.ts`; tích hợp `settleVillagerRetirements(workingCiv, completedLifetimeMinutes)` trong `src/storage/storageManager.ts:384`.
- **Background & Errors:** Cập nhật `src/background/civilizationCoordinator.ts` (đặt mới `startLevel`, `calculateGrossPlacementCost`, `settleVillagerRetirements`, khóa tuyển Stone `CIV_STONE_VILLAGER_ERA_LOCKED`) & `sessionCoordinator.ts`; cập nhật `src/types/errors.ts` lên **`150` `ErrorCode`s**.
- **Simulator & Tests Chặng 1:** Nối `scripts/simulateEra4.ts` nhập trực tiếp catalog/cost/grace/requirements từ `src/core/civilization/`; thêm `__tests__/core/eraLifecycle4b.test.ts`, `__tests__/storage/v9Migration.test.ts`, `__tests__/background/eraLifecycleCoordinator4b.test.ts` và cập nhật các bài test hiện hữu chịu tác động trực tiếp của `line_dwelling crew=0`, schema `v9`, và retune (chi tiết từng tệp ghi trong [`docs/ERA4B_PROGRESS.md`](./docs/ERA4B_PROGRESS.md)).

### Chặng 2 — UI, Animations, i18n, Web Client & Error Translator
- **Catalog, Chi tiết Công trình & Elder Quarters:** `BuildingCatalogPanel.tsx` (`startLevel`, hiệu ứng band `Lv.6`/`Lv.11`, `grossPlaceCost` kèm giảm giá `Smith`), `BuildingDetailsModal.tsx` (`0 crew` trên `line_dwelling`, mục `elder-quarters-section` hiển thị đếm ngược Focus + lưu ý Founder nghỉ hưu, khóa tuyển Era cũ, chặn phá `line_dwelling` chỉ theo dân Era hiện tại), `LandExpansionModal.tsx`.
- **Animation Walk-Off & Chống Toast Giả:** Thêm `src/ui/components/civilization/villagerExitAnimation.ts` + cập nhật `MapGridView.tsx`, `CivilizationScreen.tsx` & `src/index.css` (`1.5s` edge walk-off tái dùng `walk_left`/`walk_right`, `0` PNG mới; fallback fade `300ms` khi `prefers-reduced-motion`; `seenRetirementIdsRef` ở `CivilizationScreen.tsx:447` chặn hiện toast giả với các lượt nghỉ hưu đã có từ trước khi mở popup).
- **Modal, Help, Client & Song ngữ:** Cập nhật `EraAdvanceModal.tsx` (`era-confirm-grace-note`), `RewardHelpModal.tsx` (mục `help-era-matched-placement-rule` & `help-villager-lifecycle-rule`), `src/ui/services/extensionClient.ts` (`startLevel`, `calculateGrossPlacementCost`, `settleVillagerRetirements`), `src/i18n/errorTranslator.ts`, và **`1,063` khóa EN/VI** (`100%` parity); thêm `__tests__/ui/era4bUi.test.ts`.

### Chặng 3 — Dev God Mode, Tài liệu, Xoay vòng Báo cáo & Nghiệm thu
- **GOD MODE Cô lập (`src/dev/`):** Cập nhật `devTypes.ts`, `devStateHelpers.ts`, `devBackgroundService.ts`, `devSimulatorPlugin.ts`, `DevGodModePanel.tsx`:
  - `applyDevPlaceFreeBuilding` (`src/dev/devStateHelpers.ts:411`) sinh công trình tại `getPlacementStartLevel(def, civState.era)`.
  - `applyDevRecruitFree` cập nhật `recruitedHistory`; `bronze_started` & `iron_started` tạo Elder Quarters grace chuẩn `STAGGERED_240_420` (trong `iron_started` nâng `line_dwelling` lên `Lv.10` ở pha Bronze trước khi chuyển sang Iron nâng `Lv.12`).
  - `DEV_SET_FOCUS_MINUTES` hỗ trợ `deltaMinutes` (tái dùng action hiện có, `0` chuỗi `DEV_*` mới), chạy `settleVillagerRetirements`, cộng spill >1440m qua các ngày trước, kèm nút nhanh `+240m` / `+420m` trên `DevGodModePanel.tsx`; kiểm chứng bằng `__tests__/background/devGodMode5e2b.test.ts` (cộng ca ERA-4b) và `devGodModeBuildIsolation5e2b.test.ts`.
- **Tài liệu & Xoay vòng (`docs/WORKFLOW.md`):** Cập nhật [`PROJECT_STATUS.md`](./PROJECT_STATUS.md), [`ARCHITECTURE.md`](./ARCHITECTURE.md) (`v1.25.0`), [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) (`v1.20.0-synced`), [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md), [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (Ca 3 `1.380m + 5.500C` & Ca 4 checklist `ERA-4b`), [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) (`0` PNG mới cho walk-off), [`docs/ERA4B_PROGRESS.md`](./docs/ERA4B_PROGRESS.md), và [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md).

---

## 3. BẰNG CHỨNG KIỂM ĐỊNH THỰC TẾ

| Lệnh / Kiểm tra | Kết quả | Chi tiết đo được |
|---|---|---|
| `npx tsx scripts/simulateEra4.ts` | **EXIT 0 (`0%` lệch)** | `1h/d OPTIMAL_AGGRESSIVE`: `d10 / +15d / +29d`; **`2h/d OPTIMAL_AGGRESSIVE`: `d5 (5.00d) / +8d (d13, 1560m) / +14d (d27, 3240m)`** (`DipS=15% DipB=20%`); `4h/d`: `d3 (2.50d) / +4d (d7) / +6.5d (d13)`; `All curves strictly non-decreasing: YES` |
| `npm run lint` (`tsc --noEmit`) | **PASS (`0` lỗi)** | Sạch `0` lỗi TS trên toàn bộ `src/`, `__tests__/`, `scripts/` |
| `VITE_ERA_ADVANCE=true npm run build` | **PASS** | Đóng gói bản QA có bật `ERA_ADVANCE_ENABLED = true` sạch lỗi |
| `npm run clean && npm run build` *(bản cuối trên đĩa)* | **PASS (`ERA_ADVANCE_ENABLED=false`)** | **`34` tệp** trong `dist/`, tổng **`1,627,461 B`** (`0` mã dev/GOD MODE/`jsxDEV`, `0` file audio) |
| `npm test` | **PASS (`881 / 881`)** | **`145` tệp** (`0` fail, `0` skipped); gồm `devGodModeBuildIsolation5e2b.test.ts` (`3/3`), `i18nStaticGuard.test.ts` (`5/5` — **`1,063` EN / `1,063` VI**), `eraLifecycle4b`, `v9Migration`, `eraLifecycleCoordinator4b`, `era4bUi`, `devGodMode5e2b` |
| `compile_applet` + `lint_applet` | **PASS** | Cả hai công cụ xác nhận biên dịch và lint thành công *(sau đó đã chạy lại `npm run clean && npm run build` để `dist/` giữ bản production sạch `1,627,461 B`)* |

---

## 4. GIỚI HẠN & BƯỚC CHỜ DUYỆT

- **Chưa kiểm chứng trên Chrome thật:** Toàn bộ luồng từ `5C-1 → ERA-4b` đã xanh 100% trên unit/coordinator/SSR/migration/simulator/build isolation tests, nhưng chưa mở tải giải nén (`dist/` hoặc bản QA `VITE_ERA_ADVANCE=true`) trực tiếp trên trình duyệt Chrome (`>= 116`). Chủ dự án có thể dùng danh sách kiểm tra Ca 1–4 tại [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) khi test tay.
- **Công tắc phát hành:** `ERA_ADVANCE_ENABLED` giữ nguyên **`false`** theo đúng quy ước cho đến khi chủ dự án duyệt và quyết định bật cờ phát hành.
