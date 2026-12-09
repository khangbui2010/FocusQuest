# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-09`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P7.8b` (`BUILD-BAR`) ✅🧪:** Hoàn tất Chế độ Xây dựng đầy đủ thay cho cầu nối tạm `"Đặt ngay"` trên thẻ Kho: nút **`Xây dựng (N)`** ngay trên tab `Map`, popup ngang cuộn được **`HorizontalBuildBar`** sát trên `Navbar`, lưu bản nháp **`fq_build_draft`** qua đóng popup/đổi tab, ghost đặt thử (chọn, xóa `×`/`Delete`/`Xóa hết`, cảnh báo va chạm `GHOST_OVERLAP`), hợp nhất Pointer Events + **khóa Pan thông minh** (`selectedItem !== null` khóa pan, `null` mở pan), `CONFIRM_PLACEMENTS` nguyên tử + `0s` `line_hearth` + `FIFO`, phím tắt `Esc`/`Delete`/`Enter`, và nâng `.map-controls-toolbar` không chồng lấn trên `400×600px`.
  - **Các mốc kế cận đã hoàn tất:** **`P6.11` (`PACE-2b`)** nhịp `11` Era & `ELECTRIC`, **`P7.8a` (`SHOP-1`)** Shop/Kho/Migration `v11` (`civ v6`) + hoàn `100%` Kho khi `ADVANCE_ERA`, **`P8.1b` (`VIS-1b`)** đồng hồ `HH:MM` (`popup ∪ phiên`, luôn ngày/đêm), và **`P4.x` (`FOCUS-PRESET-1`)** bỏ toàn bộ Focus Preset.
  - **Thiết kế đã duyệt & chờ bước tiếp:** `docs/design_shop_inventory_build.md` (`P7.7` — còn **`P7.9` Đường 4-bit** & **`P8.4` Nền theo Era**) và `docs/design_era_4_6.md` (**`P7.6` Era 6 Renaissance**). **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp / `1,897,664 B`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P7.8b / BUILD-BAR`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`p8_2a_art1`, `p8_2b_art2`, `p8_2c_art3`, `design_shop_p77`, `pacing_p610`, `p611_p78a_p81b_focus_preset`) + `76` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_era5d.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`961 / 961`)** | `165` tệp kiểm thử (`0` fail, `0` skipped; bổ sung `__tests__/ui/horizontalBuildBar.test.ts` `+6` ca & cập nhật `shopInventoryAndConfirm.test.ts`) |
| **Benchmark & Simulators** | **PASS (`EXIT 0`)** | `resolveSkyState` 10k-tick: `0.0073 ms/tick`; `simulatePacing.ts`: `10/10` chặng `+0.0%` (`4..85d`, tổng `357d`); `simulateEra5.ts`: `maxStep 1.15x <= 1.30x` |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `33` tệp trong `dist/` (**`1,897,664 B`**, `0` tệp từ `art_src/` hay `exports/`), `0` mã `GOD MODE` / `jsxDEV`; QA build `VITE_ERA_ADVANCE=true` PASS (`1,819` modules) |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **Storage Schema** | **`v11` (`fq_civilization: v6`)** | Sử dụng `inventory[]`, `paths[]`, `processedClientTxIds[]`, `fq_build_draft` (`schemaVersion: 1`, `BUILD_DRAFT`); khóa riêng `fq_sky_clock` v2 (`HH:MM`, `08:00`) |
| **Bản địa hóa & Lỗi** | **`1,313` khóa EN/VI · `162` `ErrorCode`s** | Bảo vệ `100%` parity bởi `fullBilingual.test.ts` + `i18nStaticGuard.test.ts` + `errorCodesAndTranslator.test.ts` |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P7.8b (BUILD-BAR)` **chưa kiểm chứng thủ công trên Chrome thật** |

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
- **Chống Softlock & Anti-Exploit:** `line_dwelling` giữ `crew = 0`; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; mua vào `inventory[]` (`paidUnitCoins[]`) chống sai số giảm giá và hoàn `100%` khi `ADVANCE_ERA`; `fq_build_draft` chỉ là bản nháp UI, không trừ tiền hay trừ Kho trước `CONFIRM_PLACEMENTS`; `recruitedHistory` đơn điệu; `22` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`), Multiplier `×1.0..×2.5` (chọn tự do qua `HH:MM` `5..180m`, đã bỏ toàn bộ Focus Preset), Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `14` dòng công trình (`27` nhà / `131` ô), `12` làn `O4` (`CoinBonus` `+150%..+625%`).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu Chế độ Xây dựng (`P7.8b`) & Shop (`P7.8a`) trên Chrome thật (`>= 116`):** Chạy checklist `Ca 9` trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (nút `Xây dựng (N)`, thanh ngang không đè Zoom/Recenter ở `400×600` & `125%/150%`, khóa Pan khi chọn item, giữ draft qua đóng popup, `×`/`Delete`/`Xóa hết`/`Esc`/`Enter`, xác nhận nguyên tử `CONFIRM_PLACEMENTS`).
2. **Nghiệm thu `P8.2c` (`exports/sheets/construction_generated.png`) & Chrome QA chuỗi `P6.11 / P8.1b / FOCUS-PRESET-1`:** Kiểm tra trực quan `_c0.._c3`, đồng hồ `HH:MM` cả khi đóng popup chạy Focus, và Timer mới bỏ Focus Preset.
3. **Đợt vẽ tiếp theo (`P8.3`):** Đặt vẽ **`26` placeholder** (`Classical: 12`, `Medieval: 14`) theo [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.9` — Đường (`Path`), Auto-tiling `4-bit`, Kéo vẽ `drag-to-paint` & Tẩy:** Dùng sẵn `HorizontalBuildBar.extraToolSlot`, `isPathToolActive` ở `mapPointerController.ts`, và bảng giá `2/4/6/8/10C` đã khóa an toàn trong `P7.8b`.
2. **`P7.6` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Dùng thẳng cổng `PACE-2b` (`M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `~34d`), `line_printing_press` & `line_observatory` (`30` nhà / `148` ô, **không** tạo `focus_preset_renaissance_flow`).
3. **`P8.3`, `P8.4` & Phase 9 (`P9.1–P9.4`):** `26` sprite Classical/Medieval, Nền bản đồ theo Era Hướng B, và QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `P7.8b (BUILD-BAR)` — Chế độ Xây dựng ngang, Ghost & Khóa Pan** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường / Nền (`P7.7 / P7.8a / P7.8b / P7.9`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | Khung mở rộng tới Era 11 & Đặc tả chi tiết Era 4–6 |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, nhãn Phase `P<phase>.<bước>` & hằng số chốt từ Phase 1 → **`P7.8b BUILD-BAR`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`p8_2a_art1`, `p8_2b_art2`, `p8_2c_art3`, `design_shop_p77`, `pacing_p610`, `p611_p78a_p81b_focus_preset`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 76 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v11`, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành & kế hoạch sprite |

