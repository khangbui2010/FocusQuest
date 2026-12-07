# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-06`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`) — `Milestone ERA-4b` (Chặng 1 → Chặng 3 Hoàn tất):** Đã cài đặt đầy đủ **Vòng đời Dân làng (`STAGGERED_240_420`, Elder Quarters, walk-off `0` PNG mới, `line_dwelling crew=0`, khóa tuyển Era cũ + `recruitedHistory`, bảo toàn Awards `tribe` / `tribe_complete`)**, **Đặt mới Công trình Đồng bộ Era (`startLevel = band.minLevel`, `grossPlaceCost`, `75%` tổng thời gian)**, **Retune Nhịp chơi (`Bronze→Iron = 5,500C + 1,380m`, Bronze `60×1.24^n`, Iron `100×1.20^n` → `5d / 8d / 14d` @ `2h/d`)**, **Schema `v9` (`civ v4`)**, và đồng bộ **Dev GOD MODE** — **`ERA_ADVANCE_ENABLED = false` mặc định OFF, chưa kiểm chứng trên Chrome thật, DỪNG CHỜ CHỦ DỰ ÁN DUYỆT**.
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`ERA-4b`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`doc1`, `era2b`, `era2c`, `era3`, `qa_era3`, `era4a`) + `63` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_era2.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`881 / 881`)** | `145` tệp kiểm thử (`+11` ca `ERA-4b`: `eraLifecycle4b`, `v9Migration`, `eraLifecycleCoordinator4b`, `era4bUi`, `devGodMode5e2b` + cập nhật `line_dwelling crew=0` / schema `v9` / retune); `0` fail, `0` skipped |
| **Simulator (`scripts/simulateEra4.ts`)** | **EXIT 0 (`0%` lệch)** | Nhập trực tiếp catalog/cost/grace thật từ `src/core/civilization/`; `2h/d OPTIMAL_AGGRESSIVE` đạt **`d5 (5.00d) / d13 (+8.00d) / d27 (+14.00d)`**; toàn bộ đường cong `monotonic = OK` |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `34` tệp trong `dist/`, tổng dung lượng **`1,627,461 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio (`devGodModeBuildIsolation5e2b.test.ts` PASS); đã kiểm tra cả `VITE_ERA_ADVANCE=true` PASS rồi build sạch lại bản mặc định `false` |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `__tests__/`, `scripts/simulateEra2.ts` & `scripts/simulateEra4.ts` |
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

1. **Nghiệm thu Milestone `ERA-4b` (trong `/respond.md` & `docs/ERA4B_PROGRESS.md`).**
2. **Kiểm chứng thủ công trên Chrome thật (`>= 116`)** bản QA `VITE_ERA_ADVANCE=true npm run build` theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (Ca 1 → Ca 4, gồm `startLevel`, `0 crew` `line_dwelling`, Elder Quarters, khóa tuyển Era cũ, walk-off animation, & non-regressing Awards).
3. **Vẽ & ghép `12` sprite Band mới** theo `docs/ERA_ASSET_PLAN.md` & `spriteRegistry.ts` (`0` PNG vẽ tay mới cho `ERA-4b`; stage `0..3` tự sinh qua `gen_bronze_construction.py`).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **Ghép bộ `12` pixel art thật** từ chủ dự án / Claude vào `UNIFIED_LINE_SPRITE_BANDS` trong `spriteRegistry.ts` (`isPlaceholder: false`).
2. **QA Chrome thật & Quyết định thời điểm bật `ERA_ADVANCE_ENABLED = true` ở bản phát hành** theo `docs/RELEASE_ERA_ADVANCE.md`.
3. **CWS Hardening & Tối ưu chunk Vite (`popup-*.js > 500 kB`).**

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`respond.md`](./respond.md) & [`docs/ERA4B_PROGRESS.md`](./docs/ERA4B_PROGRESS.md) | **Báo cáo nghiệm thu `ERA-4b`** & nhật ký hoàn thành 3 chặng |
| [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra4.ts`](./scripts/simulateEra4.ts) | Đặc tả & Simulator `ERA-4` (Vòng đời dân, Đặt mới theo Era, Retune `5d/8d/14d`) |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, lý do & hằng số chốt từ Phase 1 → `ERA-4b` |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`DOC-1`, `ERA-2b`, `ERA-2c`, `ERA-3`, `QA Post-ERA-3`, `ERA-4a`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 63 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v9`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | Nguồn chân lý số liệu (`ERA-4b` retuned) & Kịch bản kiểm thử Ca 1–4 trên Chrome |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Đặc tả `10` dòng công trình & kế hoạch `23` sprite (`12` vẽ mới; walk-off tái dùng PNG) |
