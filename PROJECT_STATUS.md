# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-08`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Thiết kế & Mô phỏng Retune Nhịp Era 1–11 (`docs/design_pacing_v2.md`, `scripts/simulatePacing.ts`) — `P6.10 (PACE-2a)` ✅ *(Chỉ Thiết kế + Mô phỏng, chờ duyệt 5 Điểm mở trước khi code `P6.11 / PACE-2b`)*:** Chỉnh bộ cổng `feeCoins + minTotalFocusMinutes` cho đủ 10 chuyển Era đạt **sai số `0.0%`** tại `2h/ngày [60, 60]` (`4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d`, cộng dồn `d4..d357`), phân tích `[120]` (`328d`, `-8.1%`) và chia phiên khác, kiểm toán hạ `unlockRequirements` cho `buildingCatalog.ts`, và lập kế hoạch đổi `EARLY_MODERN` → **`ELECTRIC`** (*Thời Điện khí / Electric Era*). Không chỉnh sửa mã sản phẩm (`src/`, `public/`, `__tests__/`, `tools/`).
  - **Thiết kế Shop / Kho / Xây dựng / Đường / Nền theo Era (`docs/design_shop_inventory_build.md`) — `P7.7 (DESIGN-SHOP)` ✅ *(Chỉ Thiết kế + Mô phỏng, chờ duyệt 6 Điểm mở trước khi code `P7.8 / P7.9 / P8.4`)*:** Mô hình `inventory[]` + `HorizontalBuildBar` + `fq_build_draft` + `Path` 4-bit `2/4/6/8/10C` (`0.83%–2.00%` ngân sách sau retune) + Nền Era Hướng B.
  - **Mã sản phẩm (`src/`, `public/`, `dist/`) — `P7.5` + `P8.1` + `P8.2b/c` ✅🧪:** Giữ nguyên **`941 / 941`** tests (`161` tệp), schema **`v10` (`fq_civilization: v5`)**, **`ERA_ADVANCE_ENABLED = false`** mặc định (`dist/` `33` tệp / `1,839,446 B`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P6.10 / PACE-2a`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`era5c2`, `era5d`, `p8_2a_art1`, `p8_2b_art2`, `p8_2c_art3`, `design_shop_p77`) + `74` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_p8_1_vis1.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`941 / 941`)** | `161` tệp kiểm thử (`0` sửa mã sản phẩm từ sau `P8.2c`); `0` fail, `0` skipped |
| **Simulator Nhịp 11 Era (`scripts/simulatePacing.ts`)** | **PASS (`EXIT 0`)** | `2h/d [60, 60]`: đạt đúng `4.0 / +7.0 / +12.0 / +18.0 / +25.0 / +34.0 / +45.0 / +57.0 / +70.0 / +85.0d` (**`+0.0%` sai số** mọi Era); `RetireDip <= 20%`; chặn `5–25m/d` anti-skip & `DISCOUNT_ONLY_EXPLOIT` (`2.88×–5.50×`); `[120]`: `328d` (`-8.1%`); `Lv.110` max step `15,224C` (`5.92e+11×` dưới `MAX_SAFE_INTEGER`) |
| **Simulators Hiện hành (`simulateEra5 / 4 / 2`)** | **PASS (hiện trạng code)** | `simulateEra5.ts` (`2h/d`): `5.0d / +8.0d / +14.5d / +23.0d (d51) / +31.0d (d82) / +41.0d (d123)` *(nhịp hiện hành trước `PACE-2b`)* |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `33` tệp trong `dist/` (**`1,839,446 B`**, `0` tệp từ `art_src/` hay `exports/`), `0` mã `GOD MODE` / `jsxDEV` |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **Storage Schema** | **`v10` (`fq_civilization: v5`)** | Giữ nguyên Schema `v10`; giữ khóa riêng `fq_sky_clock` & `UserSettings.skyMode?: 'clock' | 'always_day'` |
| **Bản địa hóa & Lỗi** | **`1,300` khóa EN/VI · `156` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` (`5/5` subtests) + `errorCodesAndTranslator.test.ts` (`0` khóa thô) |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P8.2c` **chưa kiểm chứng thủ công trên Chrome thật** |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`. |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–5** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `MEDIEVAL` (`implemented: true`); Era 6–11 giữ `implemented: false`. |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev`** | Cô lập trong `src/dev/`; `0 B` lọt vào `dist/`. |
| **Chrome Manifest & LOFI** | **5 quyền gốc · Online Stream** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`; `0` MP3 đóng gói. |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân/bầu trời chạy ở SW theo đồng hồ thật; mọi job và **`STAGGERED_240_420`** chỉ chạy bằng giây/phút Focus hoàn tất (Give Up `= 0m`). Trần `360m` (nâng) / `480m` (đặt mới) từ Era 4 (`CLASSICAL`).
- **Chống Softlock & Anti-Exploit:** `line_dwelling` giữ `crew = 0`; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; `recruitedHistory` đơn điệu; `22` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`), Multiplier `×1.0..×2.5`, Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `14` dòng công trình (`27` nhà / `131` ô), `12` làn `O4` (`CoinBonus` `+150%..+625%`).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Duyệt thiết kế `P6.10 / PACE-2a` (`docs/design_pacing_v2.md` & `/respond.md`):** Chốt `5` Điểm mở (bảng phí & Focus gate 10 chuyển Era, chọn Phương án A cho `[120]`, bảng hạ `unlockRequirements` trong `buildingCatalog.ts`, đổi tên `EARLY_MODERN → ELECTRIC`, và chạy **`PACE-2b` trước `P7.6`**).
2. **Duyệt thiết kế `P7.7` (`docs/design_shop_inventory_build.md` & `docs/reports/report_design_shop_p77.md`):** Chốt `6` Điểm mở cho `P7.8 / P7.9 / P8.4`.
3. **Nghiệm thu `P8.2c` (`exports/sheets/construction_generated.png`) & Chrome QA thật (`>= 116`):** Kiểm tra trực quan `_c0.._c3` và luồng `Stage 5C-1 → P8.2c`.
4. **Đợt vẽ tiếp theo (`P8.3`):** Đặt vẽ **`26` placeholder** (`Classical: 12`, `Medieval: 14`) theo [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P6.11` (`PACE-2b`) — Cài đặt Retune Nhịp Era 1–11 & Đổi `EARLY_MODERN → ELECTRIC`:** Cập nhật `eraRules.ts`, `constants.ts`, `buildingTypes.ts`, `buildingCatalog.ts`, `i18n`, `design_numbers.json`, `era1to3GoldenBaseline.json` và test liên quan *(khuyến nghị làm trước `P7.6`)*.
2. **`P7.6` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Áp dụng thẳng phí mới từ `PACE-2b` (`M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `~34d`), `line_printing_press` & `line_observatory` (`30` nhà / `148` ô).
3. **`P7.8`, `P7.9`, `P8.3`, `P8.4` & Phase 9 (`P9.1–P9.4`):** Hệ thống Shop/Inventory/Build Bar (`v11`), Đường `4-bit`, `26` sprite Classical/Medieval, Nền theo Era, và QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo `PHASE 6.10 — Retune nhịp Era 1–11 (PACE-2a)`** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả chi tiết `P6.10 (PACE-2a)`** (bảng cổng 11 Era, `[120]` vs `[60,60]`, `unlockRequirements`, đổi `ELECTRIC`, ma trận tác động) |
| [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) | **Simulator chuẩn 11 Era (`PACE-2a`)** (`npx tsx scripts/simulatePacing.ts`) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả chi tiết `P7.7`** (Schema `v11`, Shop → Kho → Build Bar `400×600`, Đường 4-bit, Nền Era) |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | Khung mở rộng tới Era 11 & Đặc tả chi tiết Era 4–6 |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, nhãn Phase `P<phase>.<bước>` & hằng số chốt từ Phase 1 → `P6.10` |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`era5c2`, `era5d`, `p8_2a_art1`, `p8_2b_art2`, `p8_2c_art3`, `design_shop_p77`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 74 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v10`, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành (`MEDIEVAL_IMPLEMENTED_IN_ERA5C2`) & kế hoạch sprite |
