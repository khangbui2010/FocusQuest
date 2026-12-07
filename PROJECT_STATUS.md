# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-07`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`) — `Milestone ERA-5b` (Refactor Đa Era — Chặng 0 → Chặng 3 Hoàn tất):** Đã tái cấu trúc engine sang khung data-driven **`11` Era** (`ERA_CONFIG_TABLE`, trần job `360m`/`480m`, `line_council` `4→14`, Tier `'T'`), gộp `3` mảng dân thành **1 mảng `villagers[]`** mang `era` + `VILLAGER_ERA_REGISTRY` (`recruitedHistory` khóa theo `CivilizationEra`), nâng Storage Schema **`v10` (`fq_civilization: v5`)**, bảo toàn **0% sai lệch** Era 1–3, giữ **`ERA_ADVANCE_ENABLED = false`** và rào `implemented: false` cho Era 4–11 (chưa thêm nội dung Era 4–6).
  - **Thiết kế gốc đang bám:** `Milestone ERA-5a` (`docs/design_era_framework.md`, `docs/design_era_4_6.md`, `docs/design_numbers.json` trạng thái `"FRAMEWORK_IMPLEMENTED_IN_ERA5B"`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`ERA-5b`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`era2c`, `era3`, `qa_era3`, `era4a`, `era4b`, `era5a`) + `65` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_era2b.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`890 / 890`)** | `147` tệp kiểm thử (`+9` ca mới `ERA-5b`: `era5bMultiEraFramework`, `v10Migration` + cập nhật toàn suite sang `villagers[]` thống nhất & `v10`); `0` fail, `0` skipped |
| **Golden Baseline & Simulators** | **0% sai lệch Era 1–3** | `era1to3GoldenBaseline.json` khớp 100%; `simulateEra4.ts`: `d5 / +8d / +14d`; `simulateEra5.ts`: **`5.0d / +8.0d / +14.0d / +23.0d (d50) / +31.5d (d82) / +40.0d (d122)`**, `maxStep = 1.25×` *(ghi chú: `simulateBronzeAge.ts` lỗi cũ tiền ERA-3 đã xanh `tsc` nhưng vẫn tham chiếu ID công trình cũ lúc runtime)* |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `34` tệp trong `dist/`, tổng dung lượng **`1,627,314 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio (`devGodModeBuildIsolation5e2b.test.ts` PASS); `VITE_ERA_ADVANCE=true npm run build` PASS (`1802` modules) |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `src/dev/`, `__tests__/`, `scripts/` (`simulateEra2.ts`, `simulateEra4.ts`, `simulateEra5.ts`, `simulateBronzeAge.ts`) |
| **Storage Schema** | **`v10` (`fq_civilization: v5`)** | `CURRENT_SCHEMA_VERSION = 10` (`v10_unifiedVillagersSchema.ts`); gộp `villagers + bronzeVillagers + ironVillagers` → `villagers[]` mang `era`, chuyển `recruitedHistory` sang `Partial<Record<CivilizationEra, number>>` |
| **Bản địa hóa & Lỗi** | **`1,069` khóa EN/VI · `155` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` (`5/5` subtests) + `errorCodesAndTranslator.test.ts` (thêm bộ mã thống nhất `CIV_VILLAGER_*` + fallback mã cũ) |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → ERA-5b` **chưa kiểm chứng thủ công trên Chrome thật** |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`; khi tắt, chặn `ADVANCE_ERA` bằng `ERA_ADVANCE_DISABLED` nhưng giữ nguyên save đã ở Bronze/Iron ("Đường lui"). |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` chỉ Era 1–3** | `src/core/civilization/eraRules.ts`: Era 4–11 (`CLASSICAL..INTERPLANETARY`) mang `implemented: false`, nên `getEraAdvanceRequirements('IRON_AGE')` trả `null` và chặn nâng lên Era 4 tới `ERA-5c`. |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev` / `development`** | Cô lập trong `src/dev/` qua `devRuntimeBridge.ts`; `vite.config.ts` ép `NODE_ENV = 'production'` khi build chuẩn nên **`0 B`** lọt vào `dist/`. Đọc động `CIVILIZATION_ERAS`, dùng mảng `villagers[]` thống nhất. |
| **Chrome Manifest Permissions** | **5 quyền gốc (không đổi)** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen` (`minimum_chrome_version: "116"`). |
| **Allowlist & Nhạc nền LOFI** | **Strict Allowlist · Online HTTPS Stream** | 2 profile khởi đầu rỗng `[]`; không có nút mở khóa tạm thời ở `blocked.html`. Nhạc stream từ `FocusQuest-LOFI-archive` qua Offscreen Document (`0` MP3 đóng gói). |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân theo đồng hồ thật; mọi job (`place` / `upgrade` / `expand`) và thời hạn ân hạn **`STAGGERED_240_420`** (`graceStartedAtFocusMinutes + 240 + min(10, idx) × 20`) chỉ chạy bằng **giây/phút Focus hoàn tất** (`completedFocusMinutes`, Give Up `= 0m`). Trần `360m`/`480m` chỉ kích hoạt từ Era 4 (`CLASSICAL`).
- **Chống Softlock `Pop = 0` & Anti-Exploit:** `line_dwelling` giữ **`crew = 0`** ở cả đặt mới lẫn nâng cấp `1..14`; công trình đặt mới ở Era `E` khởi tạo tại `startLevel = band.minLevel` thu đủ `grossPlaceCost` (`Lv.1..startLevel`) và `75%` thời gian cộng dồn, hoàn `50%` trên tổng chi thực tế khi phá; `recruitedHistory` đơn điệu theo `CivilizationEra`; `AwardsEngine` giữ `tribe` / `tribe_complete` một chiều.
- **Công thức Focus, Quest Caps & Dòng Công trình Thống nhất:** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (`>= 5m`); Multiplier `×1.0..×2.5`; Quest Pool 3 khe giữ trần **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**; `10` dòng công trình hiện hữu (`21` nhà tối đa / `96` ô, `line_provisions 4/4/4`), `12` làn `O4` (`CoinBonus` `+150% / +250% / +350%`), `18` thành tựu (`0` Coins/`0` XP).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu `Milestone ERA-5b` (trong `/respond.md`) & Quyết định phương án asset Era 4–6 (`ERA_ASSET_PLAN.md` Mục 5)** để chốt mở chặng **`ERA-5c-1` (nội dung Era 4 Cổ Đại)**.
2. **Kiểm chứng thủ công trên Chrome thật (`>= 116`)** bản QA `VITE_ERA_ADVANCE=true npm run build` theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (Ca 1–4, gồm Migration `v9 → v10`).
3. **Vẽ & ghép `12` sprite Band Era 1–3** theo `docs/ERA_ASSET_PLAN.md` & `spriteRegistry.ts` trước khi bật cờ `ERA_ADVANCE_ENABLED = true` ở production.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`ERA-5c-1` — Triển khai Era 4 (`CLASSICAL` / Cổ Đại):** Thêm 2 dòng công trình mới (`line_amphitheater`, `line_academy`), 3 vai trò dân Cổ Đại vào `VILLAGER_ERA_REGISTRY`, Band `Lv.16–22`, thành tựu Era 4 & sprite/placeholder tương ứng.
2. **`ERA-5c-2` & `ERA-5c-3` — Era 5 (`MEDIEVAL`), Era 6 (`RENAISSANCE`) & Nâng cấp `+N`:** Mở rộng dần `implemented: true`, công tắc nâng cấp nhiều cấp `+N`, và gói gợi ý Casual.
3. **Ghép `12` pixel art Band Era 1–3 & QA Chrome thật** theo `docs/RELEASE_ERA_ADVANCE.md` trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`respond.md`](./respond.md) & [`docs/ERA5B_PROGRESS.md`](./docs/ERA5B_PROGRESS.md) | **Báo cáo `ERA-5b`** & Bảng tiến độ Chặng 0 → 3 Refactor Đa Era |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | **Khung mở rộng tới Era 11** & **Đặc tả chi tiết Era 4–6** (`Cổ Đại / Trung Cổ / Phục Hưng`) |
| [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra5.ts`](./scripts/simulateEra5.ts) | Đặc tả Vòng đời dân (`STAGGERED_240_420`) & Simulator Era 1–6 + kiểm định `Lv.110` |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, lý do & hằng số chốt từ Phase 1 → `ERA-5b` |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`ERA-2c`, `ERA-3`, `QA Post-ERA-3`, `ERA-4a`, `ERA-4b`, `ERA-5a`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 65 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v10`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | Nguồn chân lý số liệu (`FRAMEWORK_IMPLEMENTED_IN_ERA5B`) & Kịch bản kiểm thử Ca 1–4 trên Chrome |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Đặc tả `10` dòng công trình & kế hoạch sprite Era 1–6 + khung Era 7–11 |
