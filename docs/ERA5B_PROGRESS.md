# MILESTONE ERA-5b — TIẾN ĐỘ REFACTOR ĐA ERA (`NỀN TẢNG CHO ERA 4–11`)

> **Bắt đầu:** `2026-12-06` | **Nguồn sự thật:** `docs/design_era_framework.md`, `docs/design_era_4_6.md`, `docs/design_numbers.json` (`era5aProposed`), `scripts/simulateEra5.ts`.
> **Mục tiêu:** Chuyển toàn bộ engine, schema, i18n, UI và DevTools từ kiến trúc "3 Era" sang **data-driven 11 Era**, gộp `3` mảng dân thành **1 mảng `villagers` mang `era`**, đồng thời **bảo toàn 100% số liệu Stone / Bronze / Iron** và giữ nguyên **`ERA_ADVANCE_ENABLED = false`** (chưa đưa nội dung Era 4–6 hay Multi-level Upgrade vào game).

---

## Trạng thái các Chặng

- [x] **Chặng 0 — Audit & Golden Snapshot Baseline**
  - Nền khởi điểm: `881 / 881` tests (`145` file), `npm run lint` (`0` lỗi), `npm run build` thành công.
  - Đã tạo Golden Snapshot bất biến trước khi sửa `src/`: `__tests__/fixtures/era1to3GoldenBaseline.json` (chụp toàn bộ 10 dòng công trình, giá nâng cấp Lv.1→14, placement startLevel/grossCost/duration, lineEffects từng cấp, O4 caps, giá tuyển dân 0..9, buffs dân, land expansions 1..15, council slots).
- [x] **Chặng 1 — Khái quát Hóa Types & Luật Đa Era (TDD)**
  - Viết test đỏ trước tại `__tests__/core/era5bMultiEraFramework.test.ts` (đối chiếu 100% `era1to3GoldenBaseline.json` + quy tắc 11 Era + `360m`/`480m` + council `4→14` + `'T'` tier).
  - Refactor: `buildingTypes.ts`, `constants.ts`, `eraRules.ts`, `buildingCatalog.ts`, `buildingUpgrade.ts`, `jobs.ts`, `formatters.ts`.
- [x] **Chặng 2 — Gộp 1 mảng `villagers[]` + `VILLAGER_ERA_REGISTRY` + Migration `v9 → v10` (`civ v4 → v5`)**
  - Refactor: `villager.ts`, `villagerBuffs.ts`, `civilizationState.ts`, `civilizationBonusHelper.ts`, `migrationRunner.ts`, `v10_unifiedVillagersSchema.ts`.
  - Cập nhật background/storage/awards/errors/i18n/UI (`civilizationCoordinator.ts`, `sessionCoordinator.ts`, `awardsEngine.ts`, `awardsCatalog.ts`, `errors.ts` **`155`** `ErrorCode`s, `errorTranslator.ts`, `en.ts`/`vi.ts` **`1,069`** khóa, `spriteRegistry.ts`, `VillagerSprite.tsx`, `extensionClient.ts`, v.v.).
  - Cập nhật test liên quan schema/mảng dân cũ + viết `__tests__/storage/v10Migration.test.ts` và `__tests__/core/era5bMultiEraFramework.test.ts`.
- [x] **Chặng 3 — Simulator, DevTools, Tài liệu & Kiểm định Toàn diện**
  - Cập nhật `scripts/simulateEra5.ts` & `scripts/simulateEra4.ts` chạy qua `villagers` thống nhất (`2h/d`: `5 / 8 / 14` ngày không sai lệch; Era 4–6 `+23.0d / +31.5d / +40.0d`); đồng bộ typecheck `scripts/simulateBronzeAge.ts` (`0` lỗi TS; ghi chú lỗi runtime do tham chiếu ID công trình tiền ERA-3).
  - Cập nhật `src/dev/` (động theo `CIVILIZATION_ERAS`, vẫn tách biệt `0 B` khỏi `dist/`).
  - Cập nhật `docs/design_numbers.json` (`appSchemaVersion: 10`, `civilizationSchemaVersion: 5`, `status: "FRAMEWORK_IMPLEMENTED_IN_ERA5B"`), `docs/QA_ERA_ADVANCE.md`, `ARCHITECTURE.md`, `PROJECT_STATUS.md`, xoay vòng báo cáo theo `docs/WORKFLOW.md` (`report_era5a.md` -> `docs/reports/`, `report_era2b.md` -> `docs/reports_archive/`, cập nhật `MILESTONE_DIGEST.md` & `INDEX.md`), và ghi `/respond.md`.
  - Kiểm định toàn diện: `npm run lint` (`0` lỗi), `VITE_ERA_ADVANCE=true npm run build` (PASS), `npm run clean && npm run build` (`34` tệp, `1,627,314 B`, `ERA_ADVANCE_ENABLED=false`, `0` mã dev trong `dist/`), `npm test` (**`890 / 890`** tests / **`147`** tệp).

---

## Quyết định triển khai chi tiết trong ERA-5b

1. **Dữ liệu Era 4–11 vs Luật chơi hiện hành (`ERA_ADVANCE_ENABLED = false`):**
   - `CIVILIZATION_ERAS` mở đủ **11 Era** theo đúng thứ tự canonical (`STONE_AGE` .. `INTERPLANETARY`).
   - `ERA_CONFIG_TABLE[era]` chứa đủ `upgradeCap` (`[5,5,5,7,8,9,11,12,14,16,18]` cộng dồn tới `110`), `coinBonusCap` (`+150%..+2300%`), `o4Caps`, và dữ liệu phí chuyển Era (`ERA_ADVANCE_FEE_CONFIG` gồm `Iron→Classical 12,100C + 2,820m`, `Classical→Medieval 24,500C + 5,100m`, `Medieval→Renaissance 37,500C + 8,280m`, `Renaissance→Industrial 55,000C + 12,480m`).
   - Cờ `implemented: boolean` trong `ERA_CONFIG_TABLE` đánh dấu `STONE_AGE`, `BRONZE_AGE`, `IRON_AGE` là `true`; Era 4–11 là `false`. Nhờ đó `getEraAdvanceRequirements('IRON_AGE')` và `ADVANCE_ERA` vẫn chặn sạch việc chuyển sang Era chưa triển khai (`ERA_TARGET_INVALID`), giữ UI & gameplay ở Era 1–3 cho tới `ERA-5c`.
2. **Legacy compatibility cho caller nội bộ & test:**
   - Mọi trạng thái lưu trữ (`CivilizationState`) sau Migration `v10` (`civ v5`) chỉ dùng 1 mảng `villagers: readonly Villager[]` mang `era: CivilizationEra` và `recruitedHistory: Partial<Record<CivilizationEra, number>>`.
   - `errorTranslator` giữ fallback ánh xạ cho mã lỗi cũ (`CIV_STONE_VILLAGER_ERA_LOCKED`, `CIV_BRONZE_VILLAGER_*`, `CIV_IRON_VILLAGER_*`) song song với bộ mã lỗi thống nhất mới (`CIV_VILLAGER_ERA_LOCKED`, `CIV_VILLAGER_CAPACITY_REACHED`, `CIV_VILLAGER_ROLE_CAP_REACHED`, `CIV_NO_DWELLING_FOR_ERA`).
