# BÁO CÁO NGHIỆM THU — MILESTONE ERA-5b: REFACTOR ĐA ERA (NỀN TẢNG CHO ERA 4–11)

> **Ngày hoàn tất:** `2026-12-07`  
> **Phạm vi:** Tái cấu trúc nền tảng đa Era (`Chặng 0 → Chặng 3`), **chưa** thêm nội dung gameplay Era 4–6 (`implemented: false`), **chưa** thêm UI nâng cấp `+N` hay gợi ý Casual; giữ nguyên **`ERA_ADVANCE_ENABLED = false`** trong production `dist/`.

---

## 1. Tóm tắt Quy ước Tài liệu & Xoay vòng Báo cáo (`docs/WORKFLOW.md`)

- Đưa báo cáo `ERA-5a` từ `/respond.md` vào [`docs/reports/report_era5a.md`](docs/reports/report_era5a.md).
- Chốt tóm tắt và lưu trữ báo cáo cũ nhất (`report_era2b.md`) sang [`docs/reports_archive/report_era2b.md`](docs/reports_archive/report_era2b.md) (không xóa tệp nào).
- Hiện `docs/reports/` giữ đúng `6` báo cáo gần nhất (`report_era2c.md`, `report_era3.md`, `report_qa_era3.md`, `report_era4a.md`, `report_era4b.md`, `report_era5a.md`), `docs/reports_archive/` giữ `65` báo cáo lịch sử (`INDEX.md`), và gốc repo chỉ giữ duy nhất `/respond.md` của `ERA-5b`.
- Đã cập nhật [`PROJECT_STATUS.md`](PROJECT_STATUS.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`docs/MILESTONE_DIGEST.md`](docs/MILESTONE_DIGEST.md), [`docs/QA_ERA_ADVANCE.md`](docs/QA_ERA_ADVANCE.md), [`docs/ERA5B_PROGRESS.md`](docs/ERA5B_PROGRESS.md) và [`docs/design_numbers.json`](docs/design_numbers.json) (`appSchemaVersion: 10`, `civilizationSchemaVersion: 5`, `status: "FRAMEWORK_IMPLEMENTED_IN_ERA5B"`).

---

## 2. Kết quả Triển khai theo Chặng

### Chặng 0 — Golden Snapshot Baseline (Bất biến Era 1–3)
- Tạo [`__tests__/fixtures/era1to3GoldenBaseline.json`](__tests__/fixtures/era1to3GoldenBaseline.json) trước khi sửa `src/`, chụp nguyên trạng:
  - `10` dòng công trình, chi phí nâng cấp `Lv.1→14`, thông số đặt mới (`startLevel`, `grossCost`, `duration`), hiệu ứng theo từng cấp, sub-cap & trần kết hợp `O4`, giá tuyển dân `0..9`, buff dân làng, chi phí mở đất `1..15` và số khe `line_council`.

### Chặng 1 — Khái quát hóa Types, Bảng Luật 11 Era & Trần Job (`ERA_CONFIG_TABLE`)
- **`buildingTypes.ts` & `constants.ts`:** Mở đủ `11` Era canonical trong `CIVILIZATION_ERAS` (`STONE_AGE` .. `INTERPLANETARY`), định nghĩa `ERA_BAND_WIDTHS` (`[5, 5, 5, 7, 8, 9, 11, 12, 14, 16, 18]`, cộng dồn tới `110` cấp) và `ERA_COIN_BONUS_CAPS` (`+150% .. +2300%`).
- **`eraRules.ts`:** Xây dựng bảng cấu hình thống nhất `ERA_CONFIG_TABLE` (chứa `bandWidth`, `upgradeCap`, `entryFloor`, `implemented`, `coinBonusCap`, `o4Caps`, `advanceData`), trong đó chỉ `STONE_AGE`, `BRONZE_AGE`, `IRON_AGE` có `implemented: true`; Era 4–11 mang `implemented: false` nên `getEraAdvanceRequirements('IRON_AGE')` trả `null` và `ADVANCE_ERA` chặn bằng `ERA_TARGET_INVALID`.
- **`jobs.ts`, `buildingCatalog.ts`, `buildingUpgrade.ts`, `formatters.ts`:**
  - Áp dụng trần **`MAX_SINGLE_UPGRADE_JOB_MINUTES = 360m`** và **`MAX_ERA_MATCHED_PLACE_JOB_MINUTES = 480m`** từ Era 4 (`CLASSICAL`) trở đi (giữ nguyên Era 1–3).
  - Mở rộng `line_council` đọc động số khe việc hoạt động tới trần **`MAX_ACTIVE_CONSTRUCTION_JOBS_CAP = 14`** (hiện `4→5→6` ở Era 1–3).
  - Hỗ trợ hậu tố **`'T'`** (`10^12`) trong `formatters.ts`.
  - Đã kiểm định bằng [`__tests__/core/era5bMultiEraFramework.test.ts`](__tests__/core/era5bMultiEraFramework.test.ts) đối chiếu 100% với `era1to3GoldenBaseline.json`.

### Chặng 2 — Gộp 1 Mảng `villagers[]`, `VILLAGER_ERA_REGISTRY` & Migration `v9 → v10`
- **`villager.ts`, `villagerBuffs.ts`, `civilizationState.ts`, `civilizationBonusHelper.ts`:**
  - Hợp nhất `villagers[]`, `bronzeVillagers[]`, `ironVillagers[]` thành **duy nhất 1 mảng `villagers: readonly Villager[]`** mang trường `era: CivilizationEra`.
  - Đưa thông số dân theo Era (`roles`, `baseCost`, `costRatio`, `slotsPerLevel`, `dwellingMinLevel..MaxLevel`, `maxPerRole`, `founderCountsForCost`) vào `VILLAGER_ERA_REGISTRY` và chuyển `recruitedHistory` sang `Partial<Record<CivilizationEra, number>>`.
- **Storage Migration `v9 → v10` (`v10_unifiedVillagersSchema.ts`, `migrationRunner.ts`):**
  - Nâng `CURRENT_SCHEMA_VERSION = 10` và `CURRENT_CIVILIZATION_SCHEMA_VERSION = 5`.
  - Gộp sạch 3 mảng dân cũ sang `villagers[]` mang `era`, xóa `bronzeVillagers` / `ironVillagers` khỏi state lưu trữ, chuẩn hóa `recruitedHistory`, bảo toàn toàn bộ mốc vòng đời (`recruitedAtFocusMinutes`, `graceStartedAtFocusMinutes`, `retiresAtFocusMinutes`, `founderRole`, `founderRetired`, `recentRetirements`), và chạy idempotent (`__tests__/storage/v10Migration.test.ts`).
- **Coordinators, Awards, Errors, i18n & UI:**
  - Cập nhật `civilizationCoordinator.ts`, `sessionCoordinator.ts`, `awardsEngine.ts`, `awardsCatalog.ts`, `extensionClient.ts`, `spriteRegistry.ts`, `VillagerSprite.tsx` đọc qua mảng thống nhất.
  - Bổ sung bộ mã lỗi thống nhất (`CIV_VILLAGER_ERA_LOCKED`, `CIV_VILLAGER_CAPACITY_REACHED`, `CIV_VILLAGER_ROLE_CAP_REACHED`, `CIV_NO_DWELLING_FOR_ERA`, `CIV_VILLAGER_NOT_FOUND` → tổng **`155`** `ErrorCode`s trong `src/types/errors.ts`), đồng thời giữ nguyên fallback ánh xạ các mã lỗi Era cũ trong `errorTranslator.ts`; **`1,069`** khóa EN/VI đạt parity 100%.

### Chặng 3 — Simulator, DevTools (`src/dev/`) & Kiểm định Toàn diện
- **Simulator:**
  - `scripts/simulateEra4.ts` & `scripts/simulateEra5.ts` chuyển sang `villagers[]` thống nhất, tái xác nhận **0% sai lệch**:
    - `simulateEra4.ts` (`2h/d Optimal`): `S→B d5 / B→I +8d / I→E4 +14d`.
    - `simulateEra5.ts` (`2h/d Optimal`): `S→B: 5.0d | B→I: +8.0d (d13) | I→C: +14.0d (d27) | C→M: +23.0d (d50) | M→R: +31.5d (d82) | R→Ind: +40.0d (d122)`, `Era 4–6 Max Step Ratio: 1.25x <= 1.30x`, `All Monotonic: YES`, kiểm định `Lv.110` (`4,858C / 14,515C`).
  - *Ghi chú minh bạch về `scripts/simulateBronzeAge.ts`:* Đã di chuyển toàn bộ tham chiếu dân làng sang mảng `villagers[]` thống nhất (`tsc --noEmit` đạt `0` lỗi trên file này), tuy nhiên bản thân script tiền ERA-3 này vẫn tham chiếu các `buildingId` cũ trước khi hợp nhất 10 dòng công trình (`bronze_longhouse`, `iron_hall`, `stone_age_study_cave`) nên sẽ báo `TypeError` khi thực thi runtime (`simulateEra2.ts`, `simulateEra4.ts`, `simulateEra5.ts` mới là các simulator hiện hành).
- **DevTools (`src/dev/`):** Đọc động `CIVILIZATION_ERAS` & trạng thái `villagers[]` thống nhất; cô lập hoàn toàn `0 B` khỏi bản build phát hành `dist/`.

---

## 3. Kết quả Kiểm định Thực tế

| Hạng mục | Lệnh | Kết quả |
|---|---|---|
| **Typecheck & Lint** | `npm run lint` (`tsc --noEmit`) | **PASS — `0` lỗi** toàn repo (`src/`, `src/dev/`, `__tests__/`, `scripts/`) |
| **Unit & Integration Tests** | `npm test` | **PASS — `890 / 890` tests** trên **`147` tệp** (`0` fail, `0` skipped, `0` cancelled) |
| **i18n Static Guard** | `npx tsx --test __tests__/ui/i18nStaticGuard.test.ts` | **PASS — `5 / 5`** (`1,069` khóa EN/VI parity) |
| **QA Build (`VITE_ERA_ADVANCE=true`)** | `VITE_ERA_ADVANCE=true npm run build` | **PASS** (`1,802` modules) |
| **Production Build (`ERA_ADVANCE=false`)** | `npm run clean && npm run build` | **PASS** (`34` tệp trong `dist/`, **`1,627,314 B`**; `dist/background.js` chứa `ERA_ADVANCE_DISABLED`; **`0` chuỗi** `GOD MODE` / `GOD_MODE` / `DevGodMode` / `DEV_SET_ERA_ADVANCE` / `jsxDEV` trong `dist/`) |
| **Simulators hiện hành** | `npx tsx scripts/simulateEra4.ts` & `npx tsx scripts/simulateEra5.ts` | **PASS** (`0%` sai lệch Era 1–3 & Era 4–6) |

---

## 4. Bước Tiếp theo Đề xuất

1. Kiểm chứng thủ công bản QA `VITE_ERA_ADVANCE=true npm run build` trên Chrome thật theo [`docs/QA_ERA_ADVANCE.md`](docs/QA_ERA_ADVANCE.md) (Ca 1–4, gồm Migration `v9 → v10`).
2. Chốt phương án asset Era 4–6 trong `docs/ERA_ASSET_PLAN.md` (Mục 5) để bắt đầu chặng code tiếp theo **`ERA-5c-1`** (triển khai nội dung Era 4 Cổ Đại: `CLASSICAL`).
