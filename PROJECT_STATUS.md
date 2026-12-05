# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-04`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`):** Hoàn tất **Milestone ERA-3 (`ERA-3a`, `ERA-3b`, `ERA-3c`, Hướng A)** — hợp nhất **`10` dòng công trình đa hiệu ứng** (`96` ô / `21` nhà, `line_provisions 4/4/4`, bỏ `slotCostMult`), migration **`v7 → v8` (`civ v3`)**, `12` placeholder sprite giữ chỗ đúng footprint (`PLACEHOLDER_BUILDING_SKINS`), UI cảnh báo kẹp trần `O4`, định dạng số gọn `K/M/B`, và luật chuyển Era giản lược 2 điều kiện (`2,200C + 480m`, `12,000C + 2,100m`) — **`ERA_ADVANCE_ENABLED = false` mặc định, chưa kiểm chứng trên Chrome thật, DỪNG CHỜ DUYỆT**.
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`ERA-3`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`5c3`, `5g2`, `era2`, `doc1`, `era2b`, `era2c`) + `60` báo cáo lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`864 / 864` × 3 lượt)** | `140` tệp kiểm thử (`860` tĩnh + `4` ca vòng lặp `lifecycleRecovery`); `0` fail, `0` skipped |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `34` tệp trong `dist/`, tổng dung lượng **`1,591,946 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio; đã build kiểm tra cả `VITE_ERA_ADVANCE=true` PASS rồi build sạch lại bản mặc định `false` |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `__tests__/` và `scripts/simulateEra2.ts` |
| **Storage Schema** | **`v8` (`fq_civilization: v3`)** | `CURRENT_SCHEMA_VERSION = 8` (`v8_unifiedBuildingsSchema.ts`: gộp công trình cũ + hoàn tiền `100%` khi cắt vượt `4` căn `line_provisions` hoặc dòng bỏ) |
| **Bản địa hóa & Lỗi** | **`1,047` khóa EN/VI · `149` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` + `errorCodesAndTranslator.test.ts` |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → 5G-2 → ERA-3` **chưa kiểm chứng trên Chrome thật** |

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

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng theo đồng hồ thật; mọi job (`place` / `upgrade` / `expand`) chỉ chạy bằng **giây Focus hoàn thành** qua `advanceJobs` (sàn `60s`, tối đa `4→5→6` slot qua `line_council`). Countdown & Pomodoro Countdown hoàn thành 100% mới nhận thưởng; Pomodoro Stopwatch thưởng theo interval hoàn thành trọn vẹn.
- **Công thức Focus & Quest Caps:** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (tối thiểu 5 phút); Multiplier `×1.0..×2.5`; lưu IEEE-754 đầy đủ, hiển thị half-up (số gọn `K/M/B` cho Coins/giá `>= 10,000` qua `formatCompactCoins`). Quest Pool 3 khe giữ trần bất biến **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**.
- **Hệ thống Dòng Công trình Thống nhất (`ERA-3` Hướng A):** `10` dòng (`21` nhà tối đa / `96` ô, `ALL_GROSS = 20,381C`, `line_provisions 4/4/4` không nhân giá slot), `12` làn & sub-cap `O4` (trần `CoinBonus` `+150% / +250% / +350%`, UI báo rõ khi bị trần cắt), `18` thành tựu (`13` Stone + `5` Iron, `0` Coins/`0` XP).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu Milestone ERA-3** (trong `/respond.md`, `docs/ERA3_PROGRESS.md`, `docs/design_numbers.json`).
2. **Vẽ & ghép `12` sprite Band mới** theo đúng bảng điểm ghép trong `/respond.md` & `src/ui/components/civilization/spriteRegistry.ts` (`PLACEHOLDER_BUILDING_SKINS`: `1` Stone `2×2`, `5` Bronze, `6` Iron; kèm `4` stage thi công cho `line_provisions` Stone `2×2`).
3. **Kiểm chứng thủ công trên Chrome thật (`>= 116`)** trên bản build `VITE_ERA_ADVANCE=true npm run build` theo checklist `docs/QA_ERA_ADVANCE.md`, sau đó quyết định thời điểm bật `ERA_ADVANCE_ENABLED = true` theo `docs/RELEASE_ERA_ADVANCE.md`.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **Ghép bộ 12 pixel art thật** từ chủ dự án / Claude vào `UNIFIED_LINE_SPRITE_BANDS` trong `spriteRegistry.ts` (`isPlaceholder: false`).
2. **Mốc chỉnh số nhịp độ dài hạn (chưa đổi ở ERA-3):** tinh chỉnh cân bằng mục tiêu Stone `5d`, Bronze `8d`, Iron `14d` tại `2h/ngày` và chuẩn bị thêm dữ liệu dải Era tiếp theo (`MEDIEVAL..INTERPLANETARY`).
3. **QA Chrome thật & CWS Hardening + Tối ưu chunk Vite (`popup-*.js > 500 kB`).**

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, lý do & hằng số chốt từ Phase 1 → ERA-3 |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`5C-3`, `5G-2`, `ERA-2`, `DOC-1`, `ERA-2b`, `ERA-2c`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 60 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v8` & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/test_inventory.md`](./docs/test_inventory.md) | Nguồn chân lý số liệu (`ERA-3` Hướng A) & danh mục kiểm kê `864` tests |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md), [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) & [`docs/ERA3_PROGRESS.md`](./docs/ERA3_PROGRESS.md) | Đặc tả `10` dòng công trình, kế hoạch `23` sprite (`12` vẽ mới) & biên bản kiểm toán ERA-3 |
