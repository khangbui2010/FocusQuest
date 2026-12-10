# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-09`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P7.9b` (`Đường: Mảnh góc / PATH-CORNER`) ✅🧪:** Bổ sung nhận biết ô chéo **4-bit `cornerMask`** (`NE=1, SE=2, SW=4, NW=8`) trên nền **`16` tile 4-bit khít góc** + **`4` mảnh góc đè (Row 4, `64×80`)**: hai hướng kề nối liền luôn điền vuông góc phần tư góc chung không viền, mảnh góc chỉ đục bo cỏ tròn khi cả hai hướng kề là Đường **và** ô chéo không phải Đường (`2×N` / `3×3` liền 1 mảng `0` lỗ cỏ, cua `L`/`T`/`3×3` rỗng giữ bo góc trong, tính động cả ghost & đã đặt với cập nhật cục bộ `3×3`, tương thích ngược cả `Schema v12 / civ v7` lẫn sheet PNG `64×80` & fallback `64×64`). Đã cập nhật `SpriteGallery` Section 8 hiển thị đủ `16` tile nền + `4` mảnh góc + cụm demo sống theo Era.
  - **Các mốc kế cận đã hoàn tất:** **`P7.9` (`PATH-1`)**, **`P7.8b-FIX2`** (cổng dân đặt ghost), **`P7.8b-FIX` & `P7.8b` (`BUILD-BAR`)**, **`P6.11` (`PACE-2b`)**, **`P7.8a` (`SHOP-1`)**, **`P8.1b` (`VIS-1b`)**, và **`P4.x` (`FOCUS-PRESET-1`)**.
  - **Thiết kế đã duyệt & chờ bước tiếp:** `docs/design_era_4_6.md` (**`P7.6` Era 6 Renaissance**) và `docs/design_shop_inventory_build.md` (**`P8.4` Nền theo Era Hướng B** — vẽ tile đường `64×80`). **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp / **`1,963,328 B`**).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P7.9b / PATH-CORNER`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`pacing_p610`, `p611_p78a_p81b_focus_preset`, `p7_8b_build_bar`, `p7_8b_fix`, `p7_8b_fix2`, `p7_9_path1`) + `80` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_design_shop_p77.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`989 / 989`)** | `172` tệp kiểm thử (`0` fail, `0` skipped; bổ sung `+5` ca mới trong `__tests__/ui/pathCornerAutoTile.test.ts` + cập nhật `pathUiAndPerf.test.ts` layout `64×80`) |
| **Benchmark & Simulators** | **PASS (`EXIT 0`)** | `PathBitmapCanvas`: **`3.479 ms`** (`250` ô) / **`6.297 ms`** (`500` ô, `< 20ms`); `simulatePacing.ts`: `10/10` chặng `+0.0%` (`4..85d`, `357d`) |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `33` tệp trong `dist/` (**`1,963,328 B`**, `0` tệp từ `art_src/` hay `exports/`), `0` mã `GOD MODE` / `jsxDEV`; QA build `VITE_ERA_ADVANCE=true` PASS (`1,824` modules) |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **Storage Schema** | **`v12` (`fq_civilization: v7`)** | Giữ nguyên `100%` không nâng schema; `cornerMask` tính động hoàn toàn, không lưu storage; `fq_sky_clock` v2 |
| **Bản địa hóa & Lỗi** | **`1,336` khóa EN/VI · `165` `ErrorCode`s** | Bảo vệ `100%` parity bởi `fullBilingual.test.ts` + `i18nStaticGuard.test.ts` + `errorCodesAndTranslator.test.ts` |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P7.9b` **chưa kiểm chứng thủ công trên Chrome thật** |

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

1. **Nghiệm thu Đường (`P7.9` + `P7.9b`) & Build Bar (`P7.8b-FIX2`) trên Chrome thật (`>= 116`):** Chạy checklist `Ca 9` & **`Ca 10`** trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (mua 200 ô, kéo vẽ Manhattan + `Shift`, dải `2×7` / khối `3×3` không lỗ cỏ, vòng rỗng `3×3` & cua `L`/`T` có bo góc, đục lỗ/tẩy giữa dải, ghost vs xác nhận khớp 100%, và Era Advance hoàn 100% Kho / giữ Era đã đặt).
2. **Nghiệm thu `P8.2c` (`exports/sheets/construction_generated.png`) & Chrome QA chuỗi `P6.11 / P8.1b / FOCUS-PRESET-1`:** Kiểm tra trực quan `_c0.._c3`, đồng hồ `HH:MM` cả khi đóng popup chạy Focus, và Timer mới bỏ Focus Preset.
3. **Đợt vẽ tiếp theo (`P8.3` & `P8.4`):** Đặt vẽ **`26` placeholder** (`Classical: 12`, `Medieval: 14`) theo [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) và bộ PNG đường **`64×80 px`** (`4` hàng `16` nền + `1` hàng `4` mảnh góc `NE/SE/SW/NW`) tại `PATH_ERA_SPRITESHEET_HOOKS`.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.6` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Dùng thẳng cổng `PACE-2b` (`M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `~34d`), `line_printing_press` & `line_observatory` (`30` nhà / `148` ô, **không** tạo `focus_preset_renaissance_flow`).
2. **`P8.4` — Nền bản đồ theo Era (`Hướng B`):** `ERA_GROUND_REGISTRY` Era 1–6 (+ khung 7–11), hài hòa rừng tối `0.44`, `PathBitmapCanvas` (`64×80` layout) & `MapLightingOverlay`.
3. **`P8.3` & Phase 9 (`P9.1–P9.4`):** `26` sprite Classical/Medieval và QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `P7.9b (PATH-CORNER)` — Đường: 16 nền khít + 4 mảnh góc `64×80`** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường + Mảnh góc / Nền (`P7.7 / P7.8a / P7.8b / P7.9 / P7.9b`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | Khung mở rộng tới Era 11 & Đặc tả chi tiết Era 4–6 |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, nhãn Phase `P<phase>.<bước>` & hằng số chốt từ Phase 1 → **`P7.9b`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`pacing_p610`, `p611_p78a_p81b_focus_preset`, `p7_8b_build_bar`, `p7_8b_fix`, `p7_8b_fix2`, `p7_9_path1`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 80 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v12`, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành & kế hoạch sprite |
