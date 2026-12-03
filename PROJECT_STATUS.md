# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-03`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`):** Đang ở nền **Milestone 5G-2** (sau `5C-3` Iron Age & `5C-2a..5C-2c-3` Bronze Age) — **chưa QA Chrome thật, chờ duyệt**.
  - **Thiết kế Era kế tiếp (`Milestone ERA-2c`):** Hoàn tất tinh chỉnh `Q1–Q3` trên `10` dòng công trình (`104` ô): chỉnh chủ đề `line_survey` (*Scribe Hall* dùng `bronze_scribe_hall`) & `line_hearth` (`BUILD_COST`), làm mượt toàn bộ `18/18` đường cong tăng/không giảm (`maxStep <= 1.25×`, `0` cấp chết), đa hiệu ứng `1–3` kích hoạt ngay từ `Lv.1`, và kiểm toán lại asset (`11` tái sử dụng + `12` vẽ mới = `23` sprite) — **chưa sửa mã game, đang DỪNG CHỜ DUYỆT**.
  - **Tài liệu (`DOC-1` → `ERA-2c`):** Giữ đúng `1` `/respond.md` ở gốc + `6` báo cáo gần nhất tại `docs/reports/` + `59` báo cáo lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`847 / 847`)** | `137` tệp kiểm thử (`843` tĩnh + `4` ca vòng lặp `lifecycleRecovery`); `0` fail, `0` skipped |
| **Production Build (`npm run build`)** | **PASS** | `34` tệp trong `dist/`, tổng dung lượng **`1,510,800 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên cả `src/`, `__tests__/` và `scripts/simulateEra2.ts` |
| **Storage Schema** | **`v7` (`fq_civilization: v2`)** | `CURRENT_SCHEMA_VERSION = 7` (`v4` villagers, `v5` quest pool, `v6` jobs + founder, `v7` `fq_awards` v1) |
| **Bản địa hóa & Lỗi** | **`941` khóa EN/VI · `149` `ErrorCode`s** | Bảo vệ 100% parity bởi `i18nStaticGuard.test.ts` + `errorCodesAndTranslator.test.ts` |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → Milestone 5C-3 → 5G-2` **chưa kiểm chứng trên Chrome thật** |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`; khi tắt, chặn `ADVANCE_ERA` bằng `ERA_ADVANCE_DISABLED` nhưng giữ nguyên save đã ở Bronze/Iron ("Đường lui"). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev` / `development`** | Cô lập trong `src/dev/` qua `devRuntimeBridge.ts`; `vite.config.ts` ép `NODE_ENV = 'production'` khi build chuẩn nên **`0 B`** lọt vào `dist/`. Hỗ trợ `Preview Era Switch` test Stone→Bronze→Iron tại Web Preview. |
| **Chrome Manifest Permissions** | **5 quyền gốc (không đổi)** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen` (`minimum_chrome_version: "116"`). |
| **Allowlist & Nhạc nền LOFI** | **Strict Allowlist · Online HTTPS Stream** | 2 profile khởi đầu rỗng `[]`; không có nút mở khóa tạm thời ở `blocked.html`. Nhạc stream từ `FocusQuest-LOFI-archive` qua Offscreen Document (`0` MP3 đóng gói). |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng theo đồng hồ thật; mọi job (`place` / `upgrade` / `expand`) chỉ chạy bằng **giây Focus hoàn thành** qua `advanceJobs`. Countdown & Pomodoro Countdown hoàn thành 100% mới nhận thưởng; Pomodoro Stopwatch thưởng theo interval hoàn thành trọn vẹn.
- **Công thức Focus & Quest Caps:** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (tối thiểu 5 phút); Multiplier `×1.0..×2.5`; lưu IEEE-754 đầy đủ, hiển thị half-up tối đa 2 chữ số thập phân (`formatRewardAmount`). Quest Pool 3 khe giữ trần bất biến **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**.
- **Civilization & Awards:** Bản đồ khởi đầu `8×8` (chunk `4×4`), mở đất cấp số cộng bậc thang (`k=1: 30`, `k=20: 355`, cổng `Lv >= k+2`), trần `CoinBonus` theo Era (`+150%` Stone / `+250%` Bronze / `+350%` Iron, chỉ nhân Coins — `0` tác động XP/Quests), `18` thành tựu (`13` Stone + `5` Iron) trao `0` Coins / `0` XP.

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Duyệt bộ thông số & danh sách asset `Milestone ERA-2c`** (trong `/respond.md`, `docs/design_unified_buildings.md`, `docs/ERA_ASSET_PLAN.md`): chốt đường cong mượt mới, bảng 10 dòng đa hiệu ứng `1–3` từ `Lv.1`, chính sách Footprint `(a) 104` ô, và phương án vẽ mới **`12` sprite** (gồm `line_provisions` Stone `2×2` *Kho Lương Sàn* + `5` Bronze + `6` Iron).
2. **Kiểm chứng thủ công trên Chrome thật (`>= 116`)** cho chuỗi `5C-1 → 5C-3 → 5G-2` theo checklist `docs/QA_ERA_ADVANCE.md` trên bản build `VITE_ERA_ADVANCE=true npm run build`.
3. **Quyết định thời điểm bật `ERA_ADVANCE_ENABLED = true`** cho bản phát hành theo quy trình `docs/RELEASE_ERA_ADVANCE.md`.
4. **Sao lưu ngoại vi `docs/reports_archive/`:** Chép thư mục `docs/reports_archive/` (`59` báo cáo cũ + bản lưu `PROJECT_STATUS_full_2026-12-02.md`) lên Drive hoặc kho lưu trữ ngoài repo khi cần.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **Triển khai code Milestone ERA-2c (sau khi chủ dự án duyệt `/respond.md`):** Hợp nhất `10` dòng công trình đa hiệu ứng (`104` ô), migration bảo toàn save `v7 → v8` (clamp `line_council <= 2`, hoàn tiền `100%`), cơ chế chuyển Era 2 điều kiện `D1`, skin theo Level Band `D4`, UI hiển thị giá nhân slot `#5/#6`, và cập nhật `docs/design_numbers.json`.
2. **Vẽ `12` sprite Band mới theo `docs/ERA_ASSET_PLAN.md`:** `23` slot hoàn thiện (`11` tái sử dụng sẵn có + `12` vẽ mới cỡ `1×1 / 2×2 / 3×3 / 2×3`), kèm tái sinh `4` stage cho `line_provisions` Stone `2×2`.
3. **QA Chrome thật & CWS Hardening:** Chạy checklist `docs/QA_ERA_ADVANCE.md`, chuẩn hóa phát hành Chrome Web Store.
4. **Hạng mục dài hạn ngoài 5C / ERA-2c:** `5` Era sau (`MEDIEVAL..INTERPLANETARY`), chặt cây như dữ liệu game, virtualization cho bản đồ lớn, và tối ưu tách chunk Vite (`popup-*.js > 500 kB`).

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, lý do & hằng số chốt từ Phase 1 → ERA-2c |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`5C-2c-3`, `5C-3`, `5G-2`, `ERA-2`, `DOC-1`, `ERA-2b`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 59 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) | Đặc tả sản phẩm & quy tắc kinh tế / gameplay chuẩn |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả kiến trúc kỹ thuật Chrome MV3, Storage Schema & Message Protocol |
| [`README.md`](./README.md) | Tổng quan tính năng, lệnh dev/test/build và quy trình nạp extension vào Chrome |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/test_inventory.md`](./docs/test_inventory.md) | Nguồn chân lý số liệu cân bằng hiện hành & danh mục kiểm kê `847` tests |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Đặc tả `10` dòng công trình đa hiệu ứng (`ERA-2c`) & kế hoạch `23` sprite (`11` tái sử dụng + `12` vẽ mới) |
