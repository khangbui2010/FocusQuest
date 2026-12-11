# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-10`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P7.9d` (`Đường kiểu "ray" / RAIL-CODE`) ✅🧪:** Hoàn tất trọn vẹn **Chặng 0 → Chặng C** theo [`docs/design_path_rail.md`](./docs/design_path_rail.md) và **`6` quyết định Phương án A** của Chủ dự án:
    - **Chặng 0 (Dọn sạch nền & Gỡ `P7.9b`):** Xóa tệp chết `DurationPresetChips.tsx` (`0` lỗi `tsc` / `i18nStaticGuard`) và gỡ hoàn toàn `P7.9b` (`pathCornerAutoTile.test.ts`, `cornerMask`, `Row 4`, `64×80`).
    - **Chặng A–C (`Rail Path`, Schema `v13 / civ v8`):** Cài thuật toán nối theo nét kéo `applyRailStroke` (`rawTrace`, `J1–J4`, click đơn chỉ nối đầu mút cụt thẳng hàng `J2`, `blocked` thắng `brush`, tẩy xóa cả `conn` + `blocked`), sprite ray mảnh **`8px` (`[4..11]` = `6px` mặt + `1px` viền)** trên **`64×64` (`16` ô, `8px` khe cỏ giữa 2 đường song song, thuần `26` màu `TINY_TOWN_PALETTE`)**, công cụ **`Cắt/Nối`** (`UPDATE_PATH_CONNECTIONS` tức thời cho `placed ↔ placed`, Draft cho `draft`), migration `v12 → v13`, giữ nguyên `100%` `P8.5` (Y-sort, `z-[1]` PathBitmapCanvas, pixel hit-test) & `0` đổi kinh tế/nhịp.
  - **Các mốc kế cận đã hoàn tất:** **`P8.5` (`ART-4`)**, **`P7.9c-DESIGN`**, **`P7.9` (`PATH-1`)**, **`P7.8b / FIX / FIX2` (`BUILD-BAR`)**, **`P6.11` (`PACE-2b`)**, **`P7.8a` (`SHOP-1`)**, **`P8.1b` (`VIS-1b`)**, **`P4.x` (`FOCUS-PRESET-1`)**; **`P7.9b`** *(đã hủy & gỡ sạch)*.
  - **Trạng thái build & cờ:** **`ERA_ADVANCE_ENABLED = false`** trong `dist/` production (`33` tệp / **`2,003,212 B`**, build QA `VITE_ERA_ADVANCE=true` cũng `PASS`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P7.9d`) ở gốc + **`6` báo cáo** tại `docs/reports/` (`p7_8b_fix`, `p7_8b_fix2`, `p7_9_path1`, `p7_9b_path_corner`, `p7_9c_design`, `p8_5_overflow`) + **`83` báo cáo** lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH THỰC ĐO TRÊN ĐĨA HIỆN TẠI

| Hạng mục | Thực tế đo sau P7.9d | Ghi chú |
|---|---|---|
| **Automated Tests (`npm test -- --run`)** | **`1,001 / 1,001 PASS` (`0 FAIL`)** trên **`174`** tệp | `997` `test(` tĩnh + `+4` `lifecycleRecovery` (`84.94s`); toàn bộ `dist/` guards, `i18nStaticGuard`, `pathRailRules`, `v13Migration`, `pathTransactions`, `pathUiAndPerf` đều **PASS**. |
| **Typecheck & Lint (`npm run lint`)** | **`PASS` (`0` lỗi `tsc --noEmit`)** | Đã xử lý dứt điểm `5` lỗi pre-existing do xóa `DurationPresetChips.tsx`. |
| **Production Build (`npm run build`)** | **`33` tệp / `2,003,212 B`** (`1.07s`) | **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev code / `art_src/` / `exports/`; `VITE_ERA_ADVANCE=true npm run build` **`PASS`**. |
| **Pacing (`scripts/simulatePacing.ts`)** | **`EXIT 0` (`10/10` Era `+0.0%`)** | `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d` (`357d` tổng), giữ nguyên `100%` cân bằng kinh tế. |
| **Storage Schema** | **`v13` (`fq_civilization: v8`)** | `v12_pathEraStyleSchema.ts` → `v13_pathRailConnSchema.ts` (tự suy `conn` từ 4 hướng cho đường `P7.9` cũ, idempotent + tự chữa bất đối xứng). |
| **Bản địa hóa & Lỗi** | **`1,341` khóa EN/VI · `166` `ErrorCode`s** | `i18nStaticGuard`, `fullBilingual` & `errorCodesAndTranslator` **100% PASS** (`+CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD`). |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P8.5 → P7.9d` sẵn sàng kiểm tay trên Chrome thật theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md). |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`. |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–5** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `MEDIEVAL` (`implemented: true`); Era 6–11 giữ `implemented: false` (Era 8 là `ELECTRIC`). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev`** | Cô lập trong `src/dev/`; `0 B` lọt vào `dist/`. |
| **Chrome Manifest & LOFI** | **5 quyền gốc · Online Stream** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`; `0` MP3 đóng gói. |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân chạy ở SW theo đồng hồ thật; mọi job và **`STAGGERED_240_420`** chỉ chạy bằng giây/phút Focus hoàn tất (Give Up `= 0m`). Trần `360m` (nâng) / `480m` (đặt mới) từ Era 4 (`CLASSICAL`). Chu kỳ ngày/đêm `fq_sky_clock` v2 (`HH:MM`, `1s` = `1m`) chỉ là hiệu ứng hình ảnh thuần túy.
- **Chống Softlock & Anti-Exploit:** `line_dwelling` & `line_hearth` giữ `crew = 0` đặt được ngay cả ở `Crew 0/0`; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; mua vào `inventory[]` (`paidUnitCoins[]`) không khóa thợ, hoàn `100%` (gồm cả Đường chưa đặt) khi `ADVANCE_ERA`; `REMOVE_PATHS` & nhà đè đường hoàn **`0` Coins** ra ví (trả Kho nguyên `paidCoins`/`era` + xóa sạch `conn`/`blocked` ở hàng xóm); `fq_build_draft` đối soát `availableCrew` trước và khi `CONFIRM_PLACEMENTS`; `recruitedHistory` đơn điệu; `22` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`), Multiplier `×1.0..×2.5` (chọn tự do qua `HH:MM` `5..180m`), Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `14` dòng công trình (`27` nhà / `131` ô), `12` làn `O4` (`CoinBonus` `+150%..+625%`), Đường `1×1` thuần trang trí (`0` ảnh hưởng kinh tế/nhịp), sprite `OVERFLOW` `<= 32px` neo đáy & Y-sort chung với dân làng.

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu Chrome Unpacked (`>= 116`) & `#sprites`:** Kiểm tra Ca 9–11 trong `docs/QA_ERA_ADVANCE.md` (đặc biệt **Ca 10 Đường kiểu ray**: 2 hàng `2×7` lộ khe cỏ `8px`, `Cắt/Nối`, `blocked` thắng `brush`, `Ctrl+Z`, Y-sort `P8.5` trên Đường, zoom `100%/125%/150%`).
2. **Đặt vẽ đợt art tiếp theo (`P8.3` & `P8.4`):** Đặt vẽ `26` placeholder công trình (`Classical: 12`, `Medieval: 14`) theo `docs/ART_DIRECTION.md` (Palette V2) và bộ PNG Đường **`64×64 px`** (`4×4` biến thể `conn 0..15`, thân mảnh `8px` `[4..11]`, không dùng Row 4).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.6` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Dùng cổng `PACE-2b` (`M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `~34d`), `line_printing_press` & `line_observatory` (**không** tạo `focus_preset_renaissance_flow`).
2. **`P8.4`, `P8.3` & Phase 9 (`P9.1–P9.4`):** Nền bản đồ theo Era (`64×64` cho đường ray), `26` sprite Classical/Medieval, và QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/design_path_rail.md`](./docs/design_path_rail.md) | **Đặc tả Đường kiểu "ray" (`P7.9c-DESIGN` → đã cài ở `P7.9d`, `6` Điểm quyết Phương án A)** |
| [`docs/ART_DIRECTION.md`](./docs/ART_DIRECTION.md) | **Hướng dẫn Nghệ thuật V2 (`P8.5` + `P7.9d` Rail `64×64` `8px`)** |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `PHASE 7.9d — Đường kiểu ray (RAIL-CODE)`** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường & Nền (`P7.7..P7.9d`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | Khung mở rộng tới Era 11 & Đặc tả chi tiết Era 4–6 |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định & hằng số chốt từ Phase 1 → **`P7.9d`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (`6` bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | `6` báo cáo gần nhất (`p7_8b_fix`, `p7_8b_fix2`, `p7_9_path1`, `p7_9b_path_corner`, `p7_9c_design`, `p8_5_overflow`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ `83` báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v13`, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành & kế hoạch sprite |
