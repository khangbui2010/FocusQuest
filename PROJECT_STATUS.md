# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-08`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Thiết kế Hệ thống Shop / Kho / Xây dựng / Đường / Nền theo Era (`docs/design_shop_inventory_build.md`) — `P7.7 (DESIGN-SHOP)` ✅ *(Chỉ Thiết kế + Mô phỏng, chờ duyệt Điểm mở 1–6 trước khi code `P7.8 / P7.9 / P8.4`)*:** Thiết kế hoàn chỉnh mô hình **Mua vào Kho (`PURCHASE_BUILDINGS`)**, **Popup Xây dựng ngang sát trên Navbar + Draft Persistence (`fq_build_draft`) + Xác nhận nguyên tử (`CONFIRM_PLACEMENTS`)**, **Hoàn `100%` Coins Kho khi Era Advance**, **Đường (`Path`) mở từ Bronze `0s / 0 thợ / 0 buff`, kéo vẽ liên tục & auto-tiling `4-bit`, Khóa Pan khi chọn item**, và **Nền theo Era (Hướng B)**. Không chỉnh sửa mã sản phẩm (`src/`, `public/`, `__tests__/`, `tools/`).
  - **Khung thi công tự động (`src/ui/components/civilization/constructionGenerator.ts`) — `P8.2c (ART-3)` ✅🧪:** Sinh 4 giai đoạn `_c0.._c3` chuẩn `26` màu `TINY_TOWN_PALETTE` cho **`12` Batch 1** + **`26` placeholder Era 4–5** (`941 / 941` tests, `161` tệp).
  - **Mã sản phẩm (`src/`, `public/`, `dist/`) — `P7.5` + `P8.1` + `P8.2b/c` ✅🧪:** Giữ nguyên **`941 / 941`** tests (`161` tệp), schema **`v10` (`fq_civilization: v5`)**, **`ERA_ADVANCE_ENABLED = false`** mặc định (`dist/` `33` tệp / `1,839,446 B`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P7.7 / DESIGN-SHOP`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`p8_1_vis1`, `era5c2`, `era5d`, `p8_2a_art1`, `p8_2b_art2`, `p8_2c_art3`) + `73` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_era5c1.md` và `report_p8_2c_art3.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`941 / 941`)** | `161` tệp kiểm thử (`+1` tệp mới `__tests__/ui/constructionGenerator.test.ts` gồm unit + 49-band audit + SSR `MapGridView`/`BuildingDetailsModal`/`FocusJobAssignmentCard`/`FocusSceneArea`/`SpriteGallery`); `0` fail, `0` skipped |
| **Art Generator & Exporter (`export:sprites`)** | **PASS (`0%` lỗi màu)** | `constructionGenerator.ts` đạt `100%` xác định & hợp lệ bảng màu `TINY_TOWN_PALETTE`; `npm run export:sprites` xuất `577` mục (`1,154` PNG `1×`/`x4/`, `0` rỗng; `100` khung vẽ tay + `84` khung tự sinh), `15` contact sheets, `exports/focusquest_sprites.zip` (`1,100,920 B`) |
| **Simulators & Golden Baseline** | **PASS (`simulateEra5 / 4 / 2`)** | `simulateEra5.ts` (`2h/d`): `OPTIMAL_BALANCED` `5.0d / +8.0d / +17.0d / +24.0d (d54) / +31.5d (d86)`, `OPTIMAL_AGGRESSIVE` `5.0d / +8.0d / +14.5d / +23.0d (d51) / +31.0d (d82)`, `Era 4–6 maxStep = 1.15× <= 1.30×`; `simulateEra4.ts`: `d5 / +8d / +14d`; `simulateEra2.ts` xanh |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `33` tệp trong `dist/` (**`1,839,446 B`**, `0` tệp từ `art_src/` hay `exports/`), `0` mã `GOD MODE` / `jsxDEV`, `0` file audio (`devGodModeBuildIsolation5e2b.test.ts` PASS); `VITE_ERA_ADVANCE=true npm run build` PASS (`1,813` modules) |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **Storage Schema** | **`v10` (`fq_civilization: v5`)** | Giữ nguyên Schema `v10`; giữ khóa riêng `fq_sky_clock` & `UserSettings.skyMode?: 'clock' | 'always_day'` |
| **Bản địa hóa & Lỗi** | **`1,300` khóa EN/VI · `156` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` (`5/5` subtests) + `errorCodesAndTranslator.test.ts` (`0` khóa thô) |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P8.2c` **chưa kiểm chứng thủ công trên Chrome thật** |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`; khi tắt, chặn `ADVANCE_ERA` bằng `ERA_ADVANCE_DISABLED` nhưng giữ nguyên save đã ở Bronze/Iron/Classical/Medieval ("Đường lui"). |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–5** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `MEDIEVAL` (`implemented: true`; `CLASSICAL→MEDIEVAL` = `24,500C + 5,100m`); Era 6–11 (`RENAISSANCE..INTERPLANETARY`) giữ `implemented: false` (`getEraAdvanceRequirements('MEDIEVAL')` trả `null`). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev` / `development`** | Cô lập trong `src/dev/` qua `devRuntimeBridge.ts`; `vite.config.ts` ép `NODE_ENV = 'production'` khi build chuẩn nên **`0 B`** lọt vào `dist/`. Có preset `classical_ready`, `classical_started`, `medieval_ready`, `medieval_started`. |
| **Chrome Manifest Permissions** | **5 quyền gốc (không đổi)** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen` (`minimum_chrome_version: "116"`). |
| **Allowlist & Nhạc nền LOFI** | **Strict Allowlist · Online HTTPS Stream** | 2 profile khởi đầu rỗng `[]`; không có nút mở khóa tạm thời ở `blocked.html`. Nhạc stream từ `FocusQuest-LOFI-archive` qua Offscreen Document (`0` MP3 đóng gói). |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân/bầu trời chạy ở SW theo đồng hồ thật; mọi job (`place` / `upgrade` / `expand`) và thời hạn ân hạn **`STAGGERED_240_420`** chỉ chạy bằng **giây/phút Focus hoàn tất** (`completedFocusMinutes`, Give Up `= 0m`). Trần **`360m`** (single upgrade) / **`480m`** (era-matched place) áp dụng từ Era 4 (`CLASSICAL`). `master_carpenter` chỉ giảm `UPGRADE_TIME_REDUCTION`.
- **Chống Softlock `Pop = 0` & Anti-Exploit:** `line_dwelling` giữ **`crew = 0`** ở đặt mới lẫn mọi nâng cấp; công trình đặt mới ở Era `E` khởi tạo tại `startLevel = band.minLevel` thu đủ `grossPlaceCost` (`Lv.1..startLevel`) và `75%` thời gian cộng dồn, hoàn `50%` thực chi khi phá; `recruitedHistory` đơn điệu theo `CivilizationEra`; `AwardsEngine` giữ thành tựu một chiều (`22` thành tựu).
- **Công thức Focus, Quest Caps & Dòng Công trình Thống nhất:** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (`>= 5m`); Multiplier `×1.0..×2.5`; Quest Pool 3 khe giữ trần **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**; `14` dòng công trình (`27` nhà tối đa / `131` ô, `line_provisions 4/4/4/4/4`, `line_hearth 6C/1.20`), `12` làn `O4` (`CoinBonus` `+150% / +250% / +350% / +475% / +625%`), `22` thành tựu (`0` Coins/`0` XP).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Duyệt thiết kế `P7.7` (`docs/design_shop_inventory_build.md` & `/respond.md`):** Chốt `6` Điểm mở (xử lý đặt nhà đè Đường, hoàn tiền khi tẩy Đường, kiểm tra phí Era Advance gồm hay chưa gồm hoàn Kho, Đường commit tức thì vs draft, Nền theo Era toàn map vs chunk mở khóa, giá Đường Era 2–6 & thứ tự ưu tiên `P7.6` vs `P7.8`).
2. **Nghiệm thu `P8.2c` (`exports/sheets/construction_generated.png`) & Chrome QA thật (`>= 116`):** Kiểm tra trực quan `_c0.._c3` và luồng `Stage 5C-1 → P8.2c` trên bản QA `VITE_ERA_ADVANCE=true npm run build`.
3. **Đợt vẽ tiếp theo (`P8.3` + chuẩn bị `P7.9`/`P8.4`):** Đặt vẽ **`26` placeholder** (`Classical: 12`, `Medieval: 14`) theo [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md); về sau bổ sung bộ `16` ô Đường/Era (`5` tấm `64×64`) cho `P7.9` và `~6–8` ô Nền/Era cho `P8.4` (hoặc dùng fallback 26 màu trước).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.6` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Mở khóa `implemented: true` cho `RENAISSANCE`, Band 6 (`Lv.31–39`), `line_printing_press` & `line_observatory` (`30` nhà / `148` ô), `3` vai trò dân Phục Hưng (`banker`, `humanist`, `inventor` + Hội `+20%`), trần `+800%`, phí `37,500C + 8,280m`.
2. **`P7.8` & `P7.9` (từ `P7.7`):** Triển khai Cửa hàng → Kho → Popup Xây dựng ngang + schema `v11` (`P7.8`) và Đường Auto-tiling + Drag Brush + Khóa Pan (`P7.9`) — có thể chạy trước hoặc ngay sau `P7.6` tùy Chủ dự án chốt.
3. **`P8.3`, `P8.4` & Phase 9 (`P9.1–P9.4`):** Hoàn thiện **`26`** placeholder Classical/Medieval, Nền theo Era (`P8.4`), QA lớn và QA Chrome thật trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo `PHASE 7.7 — Thiết kế Shop/Inventory/Build mode/Path/Nền theo Era (DESIGN-SHOP)`** |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả chi tiết `P7.7`** (Schema `v11`, `PURCHASE_BUILDINGS`, `CONFIRM_PLACEMENTS`, Build Bar `400×600`, Đường 4-bit, Nền Era) |
| [`exports/sprites/MANIFEST.md`](./exports/sprites/MANIFEST.md) | **Bảng kiểm kê chi tiết `577` mục sprite/construction/icon/effect** (tạo bởi `npm run export:sprites`) |
| [`docs/design_multilevel_upgrade.md`](./docs/design_multilevel_upgrade.md) | **Kiểm toán & Đặc tả kỹ thuật `P7.5` (`+N` nối tầng, atomicity, gợi ý Casual)** |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | **Khung mở rộng tới Era 11** & **Đặc tả chi tiết Era 4–6** (`Cổ Đại / Trung Cổ / Phục Hưng`) |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | Đặc tả **Chu kỳ Ngày Đêm 24 phút, `fq_sky_clock`, và nguồn sáng công trình** (`P8.1`) |
| [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra5.ts`](./scripts/simulateEra5.ts) | Đặc tả Vòng đời dân (`STAGGERED_240_420`) & Simulator Era 1–6 + kiểm định `Lv.110` |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, nhãn Phase `P<phase>.<bước>` & hằng số chốt từ Phase 1 → `P7.7` |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`P8.1`, `P7.4 / ERA-5c-2`, `P7.5 / ERA-5d`, `P8.2a`, `P8.2b`, `P8.2c`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 73 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v10`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | Nguồn chân lý số liệu (`MEDIEVAL_IMPLEMENTED_IN_ERA5C2`) & Kịch bản kiểm thử Ca 1–8 trên Chrome |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Đặc tả dòng công trình thống nhất & danh sách sprite Era 1–5 + khung Era 6–11 |
