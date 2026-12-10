# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-09`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P7.9c-DESIGN` (`Thiết kế Đường kiểu "ray" — CHỈ THIẾT KẾ, KHÔNG CODE`) ✅ (chờ duyệt 6 điểm quyết):** Hoàn tất đối soát trạng thái đĩa thật sau khôi phục snapshot với các báo cáo cũ (`P7.9b`, `P7.9`, `P4.x`) và lập đặc tả hoàn chỉnh tại [`docs/design_path_rail.md`](./docs/design_path_rail.md). Hủy bỏ hướng `P7.9b` (`cornerMask`, `64×80` Row 4 — hiện đang nằm trên đĩa và được lên lịch gỡ bỏ ở `P7.9d` Chặng 0), chuyển sang mô hình **đường mảnh `8px` (`[4..11]`, `64×64`) nối theo nét kéo** (`conn` 4-bit + `blocked` 4-bit lưu tường minh, **Schema `v13` / civ `v8`**) kèm công cụ **`Cắt/Nối`** (`Edge Toggle`) để rải hai đường song song giữ nguyên khe cỏ `8px` phân tách. **Giữ nguyên `100%` `src/`, `__tests__/`, `public/`, schema `v12`.**
  - **Các mốc kế cận đã hoàn tất:** **`P7.9b`** *(đã hủy hướng thiết kế)*, **`P7.9` (`PATH-1`)**, **`P7.8b-FIX2`**, **`P7.8b-FIX` & `P7.8b` (`BUILD-BAR`)**, **`P6.11` (`PACE-2b`)**, **`P7.8a` (`SHOP-1`)**, **`P8.1b` (`VIS-1b`)**, **`P4.x` (`FOCUS-PRESET-1`)**.
  - **Trạng thái build & cờ:** `ERA_ADVANCE_ENABLED = false` trong cấu hình production; thư mục `dist/` hiện **chưa tồn tại** trên snapshot đĩa (sẽ build và xác thực sau khi code `P7.9d`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P7.9c-DESIGN`) ở gốc + **`6` báo cáo** tại `docs/reports/` (`p611_p78a_p81b_focus_preset`, `p7_8b_build_bar`, `p7_8b_fix`, `p7_8b_fix2`, `p7_9_path1`, `p7_9b_path_corner`) + **`81` báo cáo** lưu trữ tại `docs/reports_archive/` (đã dọn `2` bản trùng SHA-256 #79/#80 và xoay vòng `report_pacing_p610.md` thành #81).

---

## 1. KẾT QUẢ KIỂM ĐỊNH THỰC ĐO TRÊN ĐĨA HIỆN TẠI

| Hạng mục | Thực tế đo trên đĩa | Đối chiếu với báo cáo cũ (`P7.9b` / `P4.x`) |
|---|---|---|
| **Automated Tests (`npm test`)** | **`985 / 989 PASS` (`4 FAIL`)** trên **`172`** tệp | Cũ báo `989/989`. Thực tế `985/985` ca logic/UI/Migration/Đường (gồm cả `7/7` bộ test `P7.8b-FIX`/`P7.9`/`P7.9b`) đều **PASS**; `3` ca FAIL chỉ do **thiếu `dist/`** và `1` ca FAIL (`i18nStaticGuard.test.ts:104`) do file chết `DurationPresetChips.tsx` còn sót. |
| **Typecheck & Lint (`npm run lint`)** | **FAIL (`5` lỗi `TS2345`)** | Cũ báo `0` lỗi. Thực tế cả `5` lỗi đều ở `src/ui/components/DurationPresetChips.tsx:33,61,91,122,125` (`P4.x` ghi đã xóa nhưng vẫn sót trên đĩa); toàn bộ mã Đường, Migration và Test đều **`0` lỗi TS**. |
| **Production Build (`dist/`)** | **Chưa tồn tại** (`No such file`) | Cũ báo `33` tệp / `1,963,328 B`. Cần chạy `npm run build` trong `P7.9d` sau khi dọn `DurationPresetChips.tsx`. |
| **Storage Schema** | **`v12` (`fq_civilization: v7`)** | Khớp thật trên đĩa (`src/storage/migrations/v12_pathEraStyleSchema.ts` — lưu ý `MILESTONE_DIGEST.md` & `design_shop_inventory_build.md` từng ghi nhầm thành `v12_pathEraRetentionSchema.ts`). `P7.9d` sẽ nâng lên **`v13 / civ v8`**. |
| **Bản địa hóa & Lỗi** | **`1,336` khóa EN/VI · `165` `ErrorCode`s** | `fullBilingual.test.ts` & `errorCodesAndTranslator.test.ts` **PASS** (`i18nStaticGuard` kẹt duy nhất ở `DurationPresetChips.tsx`). |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P7.9` **chưa kiểm chứng thủ công trên Chrome thật**. |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`. |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–5** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `MEDIEVAL` (`implemented: true`); Era 6–11 giữ `implemented: false` (Era 8 là `ELECTRIC`). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev`** | Cô lập trong `src/dev/`; `0 B` lọt vào `dist/` (có Preset nhảy `HH:MM` bầu trời cho `P8.1b`). |
| **Chrome Manifest & LOFI** | **5 quyền gốc · Online Stream** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`; `0` MP3 đóng gói. |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân chạy ở SW theo đồng hồ thật; mọi job và **`STAGGERED_240_420`** chỉ chạy bằng giây/phút Focus hoàn tất (Give Up `= 0m`). Trần `360m` (nâng) / `480m` (đặt mới) từ Era 4 (`CLASSICAL`). Chu kỳ ngày/đêm `fq_sky_clock` v2 (`HH:MM`, `1s` = `1m`) chỉ là hiệu ứng hình ảnh thuần túy.
- **Chống Softlock & Anti-Exploit:** `line_dwelling` & `line_hearth` giữ `crew = 0` đặt được ngay cả ở `Crew 0/0`; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; mua vào `inventory[]` (`paidUnitCoins[]`) không khóa thợ, hoàn `100%` (gồm cả Đường chưa đặt) khi `ADVANCE_ERA`; `REMOVE_PATHS` & nhà đè đường hoàn **`0` Coins** ra ví (chỉ trả ô đường về Kho với nguyên `paidCoins`/`era`); `fq_build_draft` đối soát `availableCrew` trước và khi `CONFIRM_PLACEMENTS`; `recruitedHistory` đơn điệu; `22` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`), Multiplier `×1.0..×2.5` (chọn tự do qua `HH:MM` `5..180m`, đã bỏ toàn bộ Focus Preset), Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `14` dòng công trình (`27` nhà / `131` ô), `12` làn `O4` (`CoinBonus` `+150%..+625%`), Đường `1×1` thuần trang trí (`0` ảnh hưởng kinh tế/nhịp).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Duyệt thiết kế `P7.9c-DESIGN` (`docs/design_path_rail.md` — `6` Điểm quyết ở Mục 10):**
   - **(1)** Lưu thao tác `Cắt/Nối` ngay với cạnh `placed ↔ placed` (`UPDATE_PATH_CONNECTIONS`) hay gom vào Draft; **(2)** Kéo cọ qua cạnh đã `blocked` giữ nguyên ngắt nối hay tự nối lại; **(3)** Click đơn `1` ô chỉ nối đầu mút cụt thẳng hàng hay luôn `conn=0`; **(4)** Độ dày đường ray `8px` (khe cỏ `8px`) hay `6px` (khe cỏ `10px`); **(5)** Tự nối đầu mũi nét `J3 (Head-on Stop)` hay bắt buộc kéo chạm; **(6)** Tẩy ô ở giữa xóa sạch `blocked` hướng vào ô đó trên hàng xóm hay giữ lại.
2. **Nghiệm thu Chrome thật (`>= 116`) & Đợt vẽ tiếp theo (`P8.3` & `P8.4`):** Kiểm tra `P8.2c` (`exports/sheets/construction_generated.png`), chuỗi `P6.11..P7.9`, đặt vẽ `26` placeholder (`Classical: 12`, `Medieval: 14`), và vẽ bộ PNG đường **ray mảnh `64×64 px`** (`4×4` biến thể `conn 0..15`, **không** vẽ `64×80` Row 4).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.9d` (`Chặng 0 → C` theo `docs/design_path_rail.md`) — Đang chờ duyệt `P7.9c-DESIGN`:** Chặng 0 xóa `DurationPresetChips.tsx` + gỡ sạch `P7.9b`; Chặng A–C cài Đường kiểu ray (`conn` 4-bit + `blocked`, `8px` trên `64×64`, `Cắt/Nối`, `v13 / civ v8`, `npm run build` tạo `dist/`).
2. **`P7.6` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Dùng cổng `PACE-2b` (`M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `~34d`), `line_printing_press` & `line_observatory` (**không** tạo `focus_preset_renaissance_flow`).
3. **`P8.4`, `P8.3` & Phase 9 (`P9.1–P9.4`):** Nền bản đồ theo Era (`64×64` cho đường), `26` sprite Classical/Medieval, và QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ART_DIRECTION.md`](./docs/ART_DIRECTION.md) | **Hướng dẫn Nghệ thuật V2 (`P8.5 / ART-4`)**: Stardew nhìn xiên, `overflowTop <= 32`, Palette V2, Y-sort, pixel hit-test & light anchors |
| [`docs/design_path_rail.md`](./docs/design_path_rail.md) | **Đặc tả Thiết kế Đường kiểu "ray" (`P7.9c-DESIGN` — kiểm toán đĩa thật + `10` mục + `6` Điểm quyết)** |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `P8.5 — Sprite nhô lên (OVERFLOW) + Stone Age Stardew (ART-4)`** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường gốc & Nền (`P7.7 / P7.8a / P7.8b / P7.9`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | Khung mở rộng tới Era 11 & Đặc tả chi tiết Era 4–6 |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định & hằng số chốt từ Phase 1 → **`P8.5 / ART-4`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (`6` bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | `6` báo cáo gần nhất (`p7_8b_build_bar`, `p7_8b_fix`, `p7_8b_fix2`, `p7_9_path1`, `p7_9b_path_corner`, `p7_9c_design`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ `82` báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v12`, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành & kế hoạch sprite |
