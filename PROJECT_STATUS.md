# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-10`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P7.9c-DESIGN` (`Đường kiểu "ray" — CHỈ THIẾT KẾ, KHÔNG CODE`) ✅ (Chờ duyệt 6 điểm quyết):** Đã hoàn tất đặc tả chi tiết tại [`docs/design_path_rail.md`](./docs/design_path_rail.md) cho mô hình đường mảnh **`8px` (`[4..11]` trong ô `16×16`)** để lộ rõ **`8px` khe cỏ xanh** giữa hai đường song song, nối theo dấu vết kéo `rawTrace` qua **`conn` 4-bit tường minh (`N=1, E=2, S=4, W=8`)** + **`blocked`** ngắt nối thủ công (`Edge Toggle` trên `HorizontalBuildBar`), tương thích `fq_build_draft` / `Undo` / `CONFIRM_PLACEMENTS` nguyên tử dưới `StorageMutex`, nâng dự kiến lên **Schema `v13 / civ v8`**, và đưa layout sheet `P8.4` về **`64×64` (`4×4` ô `16×16`)**. **`0` thay đổi mã nguồn / test / schema trong mốc này.**
  - **`P7.9b` (`PATH-CORNER`) ❌ ĐÃ HỦY:** Gộp mảng `64×80` đi ngược mục tiêu tách 2 đường song song; kế hoạch gỡ toàn bộ dấu vết `P7.9b` nằm ở **Chặng 0 của `P7.9d`**.
  - **Các mốc kế cận đã hoàn tất:** **`P7.8b-FIX2`**, **`P7.8b-FIX` & `P7.8b` (`BUILD-BAR`)**, **`P6.11` (`PACE-2b`)**, **`P7.8a` (`SHOP-1`)**, **`P8.1b` (`VIS-1b`)**, **`P4.x` (`FOCUS-PRESET-1`)**; riêng **`P7.9` (`PATH-1`)** đã nối khung ở `CivilizationCoordinator`/`MapGridView`/`CivilizationScreen` nhưng hiện thiếu `5` tệp Path trên đĩa.
  - **Thiết kế đã duyệt & chờ bước tiếp:** [`docs/design_path_rail.md`](./docs/design_path_rail.md) (**`P7.9d`** sau khi duyệt 6 điểm), `docs/design_era_4_6.md` (**`P7.6` Era 6 Renaissance**) và `docs/design_shop_inventory_build.md` (**`P8.4` Nền theo Era Hướng B** — vẽ tile đường ray `64×64`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P7.9c-DESIGN`) ở gốc + `3` báo cáo hiện diện tại `docs/reports/` (`report_pacing_p610.md`, `report_p611_p78a_p81b_focus_preset.md`, `report_p7_9b_path_corner.md`) + `80` báo cáo lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT (THỰC ĐO TRÊN ĐĨA HIỆN TẠI)

| Hạng mục | Kết quả đo thực tế (`2026-12-10`) | Ghi chú đối chiếu với báo cáo `P7.9b` cũ |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | **FAIL (`21` lỗi TS)** | `0` lỗi ở báo cáo cũ; hiện lỗi do thiếu `pathRules.ts`, `v12_pathEraStyleSchema.ts`, `pathSprites.ts`, `PathBitmapCanvas.tsx` + sót `DurationPresetChips.tsx` + `any` ngầm ở `SpriteGallery.tsx` |
| **Automated Tests (`npm test`)** | **FAIL (`436 / 540` PASS · `104 FAIL`)** | Thực tế có **`167`** tệp `.test.ts` (thiếu `5` tệp test Đường: `pathSystem`, `v12Migration`, `pathTransactions`, `pathUiAndPerf`, `pathCornerAutoTile` so với con số `172` tệp / `989` ca cũ) |
| **Production Build (`dist/`)** | **CHƯA CÓ `dist/` trên đĩa** | Báo cáo cũ ghi `33` tệp / `1,963,328 B`; sẽ build lại sạch sau khi **`P7.9d`** khôi phục và qua Chặng 0→C |
| **Storage Schema hiện hành** | **`v12` (`fq_civilization: v7`)** | Giữ nguyên trong mốc thiết kế; **`P7.9d` Chặng B** sẽ khôi phục `v12` + nâng **`v13` (`civ v8`)** |
| **Bản địa hóa & Lỗi** | **`1,336` khóa EN/VI · `165` `ErrorCode`s** | Không đổi trong mốc chỉ-thiết-kế |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P7.9d` sẽ QA sau khi **`P7.9d`** hoàn tất |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`src/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`. |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–5** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `MEDIEVAL` (`implemented: true`); Era 6–11 giữ `implemented: false` (Era 8 là `ELECTRIC`). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev`** | Cô lập trong `src/dev/`; `0 B` lọt vào `dist/`. |
| **Chrome Manifest & LOFI** | **5 quyền gốc · Online Stream** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`; `0` MP3 đóng gói. |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân chạy ở SW theo đồng hồ thật; mọi job và **`STAGGERED_240_420`** chỉ chạy bằng giây/phút Focus hoàn tất (Give Up `= 0m`). Trần `360m` (nâng) / `480m` (đặt mới) từ Era 4 (`CLASSICAL`). Chu kỳ ngày/đêm `fq_sky_clock` v2 (`HH:MM`, `1s` = `1m`) chỉ là hiệu ứng hình ảnh thuần túy.
- **Chống Softlock & Anti-Exploit:** `line_dwelling` & `line_hearth` giữ `crew = 0` đặt được ngay cả ở `Crew 0/0`; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; mua vào `inventory[]` (`paidUnitCoins[]`) không khóa thợ, hoàn `100%` (gồm cả Đường chưa đặt) khi `ADVANCE_ERA`; `REMOVE_PATHS` & nhà đè đường hoàn **`0` Coins** ra ví (chỉ trả ô đường về Kho với nguyên `paidCoins`/`era`); `fq_build_draft` đối soát `availableCrew` trước và khi `CONFIRM_PLACEMENTS`; `recruitedHistory` đơn điệu; `22` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`), Multiplier `×1.0..×2.5` (chọn tự do qua `HH:MM` `5..180m`, đã bỏ toàn bộ Focus Preset), Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `14` dòng công trình (`27` nhà / `131` ô), `12` làn `O4` (`CoinBonus` `+150%..+625%`), Đường `1×1` thuần trang trí (`0` ảnh hưởng kinh tế/nhịp).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Duyệt `6` Điểm mở trong [`docs/design_path_rail.md`](./docs/design_path_rail.md) §10** (hoặc chốt mặc định Phương án A cho cả `6` điểm) để mở khóa prompt code **`P7.9d`**.
2. **Chuẩn bị art đợt tiếp (`P8.3` & `P8.4`) sau khi `P7.9d` xong:** `26` placeholder (`Classical: 12`, `Medieval: 14`) theo `docs/ERA_ASSET_PLAN.md` và bộ PNG đường mảnh **`64×64 px`** (`4×4` ô `16×16`, bề rộng đường `8px`) tại `PATH_ERA_SPRITESHEET_HOOKS`.
3. **Nghiệm thu Chrome thật (`>= 116`):** Chạy checklist `Ca 5–10` (cập nhật cho Đường ray) sau khi **`P7.9d`** hoàn tất & build sạch `dist/`.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.9d` (`PATH-RAIL` — kế tiếp sau duyệt `P7.9c`):** Gỡ `P7.9b`, dọn `DurationPresetChips.tsx`, khôi phục các module Path thiếu + `v12`, cài đặt thuật toán ray `conn`/`blocked`, công cụ `Cắt/Nối`, schema `v13 / civ v8`, sprite `64×64` đường mảnh `8px` và đưa test + lint + `dist/` về xanh 100%.
2. **`P7.6` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Dùng thẳng cổng `PACE-2b` (`M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `~34d`), `line_printing_press` & `line_observatory` (`30` nhà / `148` ô, **không** tạo `focus_preset_renaissance_flow`).
3. **`P8.4` — Nền bản đồ theo Era (`Hướng B`):** `ERA_GROUND_REGISTRY` Era 1–6 (+ khung 7–11), hài hòa rừng tối `0.44`, `PathBitmapCanvas` (`64×64` ray mảnh) & `MapLightingOverlay`.
4. **`P8.3` & Phase 9 (`P9.1–P9.4`):** `26` sprite Classical/Medieval và QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `P7.9c-DESIGN` — Thiết kế Đường kiểu ray (`64×64`, `v13`)** |
| [`docs/design_path_rail.md`](./docs/design_path_rail.md) | **Đặc tả Đường kiểu ray (`P7.9c-DESIGN` / `P7.9d`): thuật toán `conn`, `Cắt/Nối`, `v13`, `64×64`, `9` ca ASCII & `6` điểm chốt** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường nền & Nền theo Era (`P7.7 / P7.8a / P7.8b / P7.9`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | Khung mở rộng tới Era 11 & Đặc tả chi tiết Era 4–6 |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, nhãn Phase `P<phase>.<bước>` & hằng số chốt từ Phase 1 → **`P7.9c-DESIGN`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/`, `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | Các báo cáo gần nhất (`report_pacing_p610`, `report_p611_p78a_p81b_focus_preset`, `report_p7_9b_path_corner`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 80 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema, Message Protocol |
