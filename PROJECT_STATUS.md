# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-06`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`):** Hoàn tất **Bản vá 2 lỗi QA sau ERA-3 (P1/P2) + 2 phòng vệ (R1/R2)** trên nền **Milestone ERA-3 (Hướng A)** — tách `completedFocusMinutes` cho mở khóa/chuyển Era (`Give Up` không còn cộng phút Era), chốt `coinBonusRateApplied` trên `SessionSnapshot` để màn tổng kết hiển thị khớp 100% ví khi có job xong giữa phiên, sao lưu `fq_civilization_backup` (`R2`), và ghi chú quy tắc Migration (`R1`) — **`ERA_ADVANCE_ENABLED = false` mặc định, chưa kiểm chứng trên Chrome thật, DỪNG CHỜ DUYỆT**.
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (Bản vá QA sau ERA-3) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`5g2`, `era2`, `doc1`, `era2b`, `era2c`, `era3`) + `61` báo cáo lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`870 / 870`)** | `141` tệp kiểm thử (`866` tĩnh + `4` ca vòng lặp `lifecycleRecovery`, gồm `+6` ca hồi quy `qaPostEra3Fixes.test.ts`); `0` fail, `0` skipped |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `34` tệp trong `dist/`, tổng dung lượng **`1,594,288 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio; đã build kiểm tra cả `VITE_ERA_ADVANCE=true` PASS rồi build sạch lại bản mặc định `false` |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `__tests__/` và `scripts/simulateEra2.ts` |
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

1. **Nghiệm thu Bản vá QA sau ERA-3 & Milestone ERA-3** (trong `/respond.md`, `docs/reports/report_era3.md`, `docs/ERA3_PROGRESS.md`, `docs/design_numbers.json`).
2. **Vẽ & ghép `12` sprite Band mới** theo đúng bảng điểm ghép trong `docs/reports/report_era3.md` & `src/ui/components/civilization/spriteRegistry.ts` (`PLACEHOLDER_BUILDING_SKINS`: `1` Stone `2×2`, `5` Bronze, `6` Iron; kèm `4` stage thi công cho `line_provisions` Stone `2×2`).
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
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, lý do & hằng số chốt từ Phase 1 → QA Post-ERA-3 |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`5G-2`, `ERA-2`, `DOC-1`, `ERA-2b`, `ERA-2c`, `ERA-3`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 61 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v8`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/test_inventory.md`](./docs/test_inventory.md) | Nguồn chân lý số liệu (`ERA-3` Hướng A) & danh mục kiểm kê `870` tests |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md), [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) & [`docs/ERA3_PROGRESS.md`](./docs/ERA3_PROGRESS.md) | Đặc tả `10` dòng công trình, kế hoạch `23` sprite (`12` vẽ mới) & biên bản kiểm toán ERA-3 |
