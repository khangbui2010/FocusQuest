# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-06`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`):** Đang ở nền **Bản vá QA sau ERA-3 (P1/P2 + R1/R2)** trên **Milestone ERA-3 (Hướng A)** — **`ERA_ADVANCE_ENABLED = false` mặc định, chưa kiểm chứng trên Chrome thật**.
  - **Tài liệu Thiết kế tiếp nối (`Milestone ERA-4a` — Chỉ Thiết kế + Mô phỏng):** Hoàn tất đặc tả **Vòng đời Dân làng + Đặt mới Công trình Theo Era + Retune Nhịp chơi (`5d / 8d / 14d` @ `2h/d`)** tại [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra4.ts`](./scripts/simulateEra4.ts) (`0` thay đổi vào `src/` / `__tests__/`), **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT TRƯỚC `ERA-4b`**.
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`ERA-4a`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`era2`, `doc1`, `era2b`, `era2c`, `era3`, `qa_era3`) + `62` báo cáo lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`870 / 870`)** | `141` tệp kiểm thử (`866` tĩnh + `4` ca vòng lặp `lifecycleRecovery`, gồm `+6` ca hồi quy `qaPostEra3Fixes.test.ts`); `0` fail, `0` skipped |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `34` tệp trong `dist/`, tổng dung lượng **`1,594,288 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio; đã build kiểm tra cả `VITE_ERA_ADVANCE=true` PASS rồi build sạch lại bản mặc định `false` |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `__tests__/`, `scripts/simulateEra2.ts` & `scripts/simulateEra4.ts` |
| **Storage Schema** | **`v8` (`fq_civilization: v3`)** | `CURRENT_SCHEMA_VERSION = 8` (`v8_unifiedBuildingsSchema.ts`); thêm field tùy chọn `completedFocusMinutes?`, `coinBonusRateApplied?` và khóa dự phòng `fq_civilization_backup` |
| **Bản địa hóa & Lỗi** | **`1,047` khóa EN/VI · `149` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` + `errorCodesAndTranslator.test.ts` |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → ERA-3 + QA Bugfix` **chưa kiểm chứng trên Chrome thật** |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`; khi tắt, chặn `ADVANCE_ERA` bằng `ERA_ADVANCE_DISABLED` nhưng giữ nguyên save đã ở Bronze/Iron ("Đường lui"). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev` / `development`** | Cô lập trong `src/dev/` qua `devRuntimeBridge.ts`; `vite.config.ts` ép `NODE_ENV = 'production'` khi build chuẩn nên **`0 B`** lọt vào `dist/`. |
| **Chrome Manifest Permissions** | **5 quyền gốc (không đổi)** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen` (`minimum_chrome_version: "116"`). |
| **Allowlist & Nhạc nền LOFI** | **Strict Allowlist · Online HTTPS Stream** | 2 profile khởi đầu rỗng `[]`; không có nút mở khóa tạm thời ở `blocked.html`. Nhạc stream từ `FocusQuest-LOFI-archive` qua Offscreen Document (`0` MP3 đóng gói). |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng theo đồng hồ thật; mọi job (`place` / `upgrade` / `expand`) chỉ chạy bằng **giây Focus hoàn thành** qua `advanceJobs` (sàn `60s`, tối đa `4→5→6` slot qua `line_council`). Chỉ phiên **HOÀN TẤT** mới tính vào phút Focus mở khóa/chuyển Era (`completedFocusMinutes`).
- **Công thức Focus & Quest Caps:** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (tối thiểu 5 phút); Multiplier `×1.0..×2.5`; lưu IEEE-754 đầy đủ, hiển thị half-up (số gọn `K/M/B` cho Coins/giá `>= 10,000` qua `formatCompactCoins`); màn tổng kết dùng đúng `coinBonusRateApplied` chốt lúc trả thưởng. Quest Pool 3 khe giữ trần bất biến **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**.
- **Hệ thống Dòng Công trình Thống nhất (`ERA-3` Hướng A):** `10` dòng (`21` nhà tối đa / `96` ô, `ALL_GROSS = 20,381C`, `line_provisions 4/4/4` không nhân giá slot), `12` làn & sub-cap `O4` (trần `CoinBonus` `+150% / +250% / +350%`, UI báo rõ khi bị trần cắt), `18` thành tựu (`13` Stone + `5` Iron, `0` Coins/`0` XP).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Duyệt thiết kế `ERA-4a` (trong `/respond.md` & `docs/design_era_lifecycle.md`):** Chốt `Grace Mode` (`STAGGERED_240_420` vs `FIXED_360`), ngưỡng `Bronze → Iron = 5,500C + 1,380m` (và `Bronze/Iron V = 60×1.24^n / 100×1.20^n`), cùng mốc tham chiếu `Iron → Era 4 = 12,100C + 2,820m` trước khi bật code `ERA-4b`.
2. **Nghiệm thu Bản vá QA sau ERA-3 & Milestone ERA-3** (trong `docs/reports/report_qa_era3.md`, `docs/reports/report_era3.md`, `docs/ERA3_PROGRESS.md`).
3. **Vẽ & ghép `12` sprite Band mới** theo `docs/ERA_ASSET_PLAN.md` & `spriteRegistry.ts` (`0` sprite vẽ tay mới cần thêm cho `ERA-4a`; stage `0..3` tự sinh qua `gen_bronze_construction.py`).
4. **Kiểm chứng thủ công trên Chrome thật (`>= 116`)** bản build `VITE_ERA_ADVANCE=true npm run build` theo `docs/QA_ERA_ADVANCE.md`.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **Milestone `ERA-4b` (Code sau khi duyệt `ERA-4a`):** Triển khai Vòng đời dân làng (anti-softlock `line_dwelling crew=0`, walk-off animation, `Awards` & `QA`), Đặt mới công trình theo Band Era (`Lv.6` / `Lv.11` + fix `resolveUpgradeJobBand`), và Retune nhịp `5d / 8d / 14d`.
2. **Ghép bộ `12` pixel art thật** từ chủ dự án / Claude vào `UNIFIED_LINE_SPRITE_BANDS` trong `spriteRegistry.ts` (`isPlaceholder: false`).
3. **QA Chrome thật & CWS Hardening + Tối ưu chunk Vite (`popup-*.js > 500 kB`).**

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra4.ts`](./scripts/simulateEra4.ts) | **Đặc tả & Simulator `ERA-4a`** (Vòng đời dân, Đặt mới theo Era, Retune `5d/8d/14d` — chờ duyệt) |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, lý do & hằng số chốt từ Phase 1 → ERA-4a |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`ERA-2`, `DOC-1`, `ERA-2b`, `ERA-2c`, `ERA-3`, `QA Post-ERA-3`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 62 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v8`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/test_inventory.md`](./docs/test_inventory.md) | Nguồn chân lý số liệu (`ERA-3` Hướng A + block `era4aProposed`) & danh mục `870` tests |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md), [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) & [`docs/ERA3_PROGRESS.md`](./docs/ERA3_PROGRESS.md) | Đặc tả `10` dòng công trình, kế hoạch `23` sprite (`12` vẽ mới) & biên bản kiểm toán ERA-3 |
