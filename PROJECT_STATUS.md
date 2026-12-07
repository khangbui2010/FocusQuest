# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-06`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Thiết kế & Mô phỏng mới nhất — `Milestone ERA-5a` (Hoàn tất Thiết kế Era 4–6 + Khung 11 Era, CHỜ DUYỆT):** Đã hoàn thành đặc tả kiến trúc tới Era 11 (`110` cấp, `0` sửa `src/`/`public/`/`__tests__/`), thiết kế Era 4–6 (`CLASSICAL`, `MEDIEVAL`, `RENAISSANCE`, `6` dòng công trình mới, `9` vai trò dân), mô phỏng `scripts/simulateEra5.ts` đạt **`5d / +8d / +14d / +23d / +31.5d / +40d`** (`2h/d Optimal`), và kiểm toán 10 nhóm phụ thuộc `"3 Era"` trong `src/` — **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT** trước khi mở mốc code Refactor Đa Era.
  - **Mã sản phẩm (`src/`, `public/`, `dist/`) — `Milestone ERA-4b` (Chặng 1 → Chặng 3 Hoàn tất):** Giữ nguyên trạng **Vòng đời Dân làng (`STAGGERED_240_420`)**, **Đặt mới Công trình Đồng bộ Era (`startLevel`)**, **Retune `5d/8d/14d`**, **Schema `v9` (`civ v4`)**, **`ERA_ADVANCE_ENABLED = false` mặc định OFF** (chưa QA trên Chrome thật).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`ERA-5a`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`era2b`, `era2c`, `era3`, `qa_era3`, `era4a`, `era4b`) + `64` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_doc1.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`881 / 881`)** | `145` tệp kiểm thử (`+11` ca `ERA-4b`: `eraLifecycle4b`, `v9Migration`, `eraLifecycleCoordinator4b`, `era4bUi`, `devGodMode5e2b` + cập nhật `line_dwelling crew=0` / schema `v9` / retune); `0` fail, `0` skipped |
| **Simulator (`simulateEra4.ts` & `simulateEra5.ts`)** | **EXIT 0 (`ERA-5a` khớp mục tiêu)** | `simulateEra4.ts` (Era 1–3 thật): `d5 / +8d / +14d`; **`simulateEra5.ts`** (Era 1–6 + check Lv.110): **`5.0d / +8.0d / +14.0d / +23.0d (d50) / +31.5d (d82) / +40.0d (d122)`**, `Era 4–6 maxStep = 1.25×` |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `34` tệp trong `dist/`, tổng dung lượng **`1,627,461 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio (`devGodModeBuildIsolation5e2b.test.ts` PASS); không đổi từ `ERA-4b` |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `__tests__/`, `scripts/simulateEra2.ts`, `scripts/simulateEra4.ts` & **`scripts/simulateEra5.ts`** |
| **Storage Schema** | **`v9` (`fq_civilization: v4`)** | `CURRENT_SCHEMA_VERSION = 9` (`v9_eraLifecycleSchema.ts`); bổ sung `recruitedHistory`, `retiredVillagers`, `founderRetired`, `recruitedAtFocusMinutes`, `graceStartedAtFocusMinutes`, `retiresAtFocusMinutes` & `AwardCounters` (`totalVillagersRecruited`, `everCompletedCohort`) |
| **Bản địa hóa & Lỗi** | **`1,063` khóa EN/VI · `150` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` (`5/5` subtests) + `errorCodesAndTranslator.test.ts` (gồm `CIV_STONE_VILLAGER_ERA_LOCKED`) |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → ERA-4b` **chưa kiểm chứng thủ công trên Chrome thật** |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`; khi tắt, chặn `ADVANCE_ERA` bằng `ERA_ADVANCE_DISABLED` nhưng giữ nguyên save đã ở Bronze/Iron ("Đường lui"). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev` / `development`** | Cô lập trong `src/dev/` qua `devRuntimeBridge.ts`; `vite.config.ts` ép `NODE_ENV = 'production'` khi build chuẩn nên **`0 B`** lọt vào `dist/`. Hỗ trợ `deltaMinutes`, `+240m`/`+420m`, Elder Quarters presets & placement `startLevel`. |
| **Chrome Manifest Permissions** | **5 quyền gốc (không đổi)** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen` (`minimum_chrome_version: "116"`). |
| **Allowlist & Nhạc nền LOFI** | **Strict Allowlist · Online HTTPS Stream** | 2 profile khởi đầu rỗng `[]`; không có nút mở khóa tạm thời ở `blocked.html`. Nhạc stream từ `FocusQuest-LOFI-archive` qua Offscreen Document (`0` MP3 đóng gói). |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân theo đồng hồ thật; mọi job (`place` / `upgrade` / `expand`) và thời hạn ân hạn **`STAGGERED_240_420`** (`graceStartedAtFocusMinutes + 240 + min(10, idx) × 20`) chỉ chạy bằng **giây/phút Focus hoàn tất** (`completedFocusMinutes`, Give Up `= 0m`).
- **Chống Softlock `Pop = 0` & Anti-Exploit:** `line_dwelling` giữ **`crew = 0`** ở cả đặt mới lẫn nâng cấp `1..14`; công trình đặt mới ở Era `E` khởi tạo tại `startLevel = band.minLevel` thu đủ `grossPlaceCost` (`Lv.1..startLevel`) và `75%` thời gian cộng dồn, hoàn `50%` trên tổng chi thực tế khi phá; `recruitedHistory` đơn điệu ngăn tụt phí tuyển sau khi dân nghỉ hưu; `AwardsEngine` giữ `tribe` / `tribe_complete` một chiều.
- **Công thức Focus, Quest Caps & Dòng Công trình Thống nhất:** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (`>= 5m`); Multiplier `×1.0..×2.5`; Quest Pool 3 khe giữ trần **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**; `10` dòng công trình (`21` nhà tối đa / `96` ô, `line_provisions 4/4/4`), `12` làn `O4` (`CoinBonus` `+150% / +250% / +350%`), `18` thành tựu (`0` Coins/`0` XP).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Duyệt thiết kế & số liệu `Milestone ERA-5a` (trong `/respond.md`, `docs/design_era_framework.md`, `docs/design_era_4_6.md`)** để chốt mở mốc code Refactor Đa Era (`ERA-5b`) → Era 4–6.
2. **Nghiệm thu Milestone `ERA-4b` (`docs/reports/report_era4b.md`) & Kiểm chứng thủ công trên Chrome thật (`>= 116`)** bản QA `VITE_ERA_ADVANCE=true npm run build` theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md).
3. **Vẽ & ghép `12` sprite Band Era 1–3** theo `docs/ERA_ASSET_PLAN.md` & `spriteRegistry.ts` (và chọn phương án asset Era 4–6 + gộp skin Era 7–11).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **Mốc `ERA-5b` (Refactor Đa Era — chờ duyệt `ERA-5a`):** Tái cấu trúc `villagers` 1 mảng + `ERA_CONFIG_TABLE`, trần job `360m`/`480m`, khe `line_council` động, Migration `v9→v10` *(chưa code)*.
2. **Triển khai nối tiếp `ERA-5c-1..3` (Era 4 Cổ Đại → Era 5 Trung Cổ → Era 6 Phục Hưng + Nâng cấp `+N`)** sau `ERA-5b`.
3. **Ghép `12` pixel art Band Era 1–3 & QA Chrome thật** theo `docs/RELEASE_ERA_ADVANCE.md` trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`respond.md`](./respond.md) & [`scripts/simulateEra5.ts`](./scripts/simulateEra5.ts) | **Báo cáo Thiết kế `ERA-5a`** & Simulator Era 1–6 + kiểm định `Lv.110` |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | **Khung mở rộng tới Era 11** & **Đặc tả chi tiết Era 4–6** (`Cổ Đại / Trung Cổ / Phục Hưng`) |
| [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra4.ts`](./scripts/simulateEra4.ts) | Đặc tả & Simulator `ERA-4` (Vòng đời dân, Đặt mới theo Era, Retune `5d/8d/14d`) |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, lý do & hằng số chốt từ Phase 1 → `ERA-5a` |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`ERA-2b`, `ERA-2c`, `ERA-3`, `QA Post-ERA-3`, `ERA-4a`, `ERA-4b`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 64 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v9`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | Nguồn chân lý số liệu (`era5aProposed` bổ sung) & Kịch bản kiểm thử Ca 1–4 trên Chrome |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Đặc tả `10` dòng công trình & kế hoạch sprite Era 1–6 + khung Era 7–11 |
