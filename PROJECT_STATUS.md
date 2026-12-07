# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-07`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`) — `P8.1 — Chu kỳ Ngày Đêm & Nguồn sáng Công trình (VIS-1)` ✅🧪:** Hiệu ứng **thuần hình ảnh 100%** trên nền `P7.3 / ERA-5c-1` (giữ nguyên toàn bộ kinh tế, công thức thưởng, Quests, Awards `20`, Era 1–4, Schema `v10` / civ `v5`, **`ERA_ADVANCE_ENABLED = false`**). Thêm chu kỳ `24` phút thực (`1,440,000 ms`, `6` pha: `morning/afternoon/dusk/evening/night/dawn`, `smoothstep 18s`, trần tối `0.60`), đồng hồ `fq_sky_clock` chỉ chạy khi popup hiển thị kèm thuê bao `12s` chống đếm kép (`0` `setInterval` ở SW), `7` dòng công trình phát sáng (`MapLightingOverlay` 2D `<canvas>` `destination-out` + warm glow alpha `<= 0.42`, lượng tử hóa không vẽ lại mỗi frame), HUD + nút chuyển `Luôn ban ngày` / `Theo chu kỳ` (`SettingsModal` & bản đồ), đồng bộ khí quyển `FocusSceneArea`, và mục `Sky Preview (P8.1)` trong `src/dev/`.
  - **Thiết kế gốc đang bám:** `docs/design_day_night.md` (`P8.1`) + `ERA-5a` (`docs/design_era_framework.md`, `docs/design_era_4_6.md`, `docs/design_numbers.json` `"CLASSICAL_IMPLEMENTED_IN_ERA5C1"`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P8.1`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`qa_era3`, `era4a`, `era4b`, `era5a`, `era5b`, `era5c1`) + `67` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_era3.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`915 / 915`)** | `153` tệp kiểm thử (bao gồm `+15` ca mới `P8.1`: `dayNightCycle`, `buildingLights`, `skyClockTracker`, `dayNightUi` + toàn bộ regression `ERA-5c-1` & Era 1–4); `0` fail, `0` skipped |
| **Benchmark Hiệu năng (`P8.1`)** | **PASS (`0.0353 ms/tick`)** | `30` công trình / `5,000` ticks = `176.35 ms`; **`1`** lần vẽ `<canvas>` suốt `60s` nền ổn định; **`19`** lần vẽ suốt `18s` chuyển pha |
| **Simulators & Golden Baseline** | **PASS (`simulateEra5 / 4 / 2`)** | `simulateEra5.ts` (`2h/d`): `OPTIMAL_BALANCED` `5.0d / +8.0d / +17.0d / +24.0d (d54)`, `OPTIMAL_AGGRESSIVE` `5.0d / +8.0d / +14.5d / +23.0d (d51)`, `Era 4–6 maxStep = 1.15× <= 1.30×`; `simulateEra4.ts`: `d5 / +8d / +14d`; `simulateBronzeAge.ts`: `[DEPRECATED]`, `EXIT 0` |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `33` tệp trong `dist/`, tổng dung lượng **`1,720,077 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio (`devGodModeBuildIsolation5e2b.test.ts` PASS); `VITE_ERA_ADVANCE=true npm run build` PASS (`1809` modules) |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `src/dev/`, `__tests__/`, `scripts/` |
| **Storage Schema** | **`v10` (`fq_civilization: v5`)** | Giữ nguyên Schema `v10`; thêm khóa riêng `fq_sky_clock` & `UserSettings.skyMode?: 'clock' | 'always_day'` (ngoài schema game) |
| **Bản địa hóa & Lỗi** | **`1,184` khóa EN/VI · `155` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` (`5/5` subtests) + `errorCodesAndTranslator.test.ts` (`0` khóa thô) |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P8.1` **chưa kiểm chứng thủ công trên Chrome thật** |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`; khi tắt, chặn `ADVANCE_ERA` bằng `ERA_ADVANCE_DISABLED` nhưng giữ nguyên save đã ở Bronze/Iron/Classical ("Đường lui"). |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–4** | `src/core/civilization/eraRules.ts`: `STONE_AGE`, `BRONZE_AGE`, `IRON_AGE`, `CLASSICAL` (`implemented: true`; `IRON→CLASSICAL` = `12,100C + 2,820m`); Era 5–11 (`MEDIEVAL..INTERPLANETARY`) giữ `implemented: false` (`getEraAdvanceRequirements('CLASSICAL')` trả `null`). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev` / `development`** | Cô lập trong `src/dev/` qua `devRuntimeBridge.ts`; `vite.config.ts` ép `NODE_ENV = 'production'` khi build chuẩn nên **`0 B`** lọt vào `dist/`. Có preset `classical_ready`, `classical_started`. |
| **Chrome Manifest Permissions** | **5 quyền gốc (không đổi)** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen` (`minimum_chrome_version: "116"`). |
| **Allowlist & Nhạc nền LOFI** | **Strict Allowlist · Online HTTPS Stream** | 2 profile khởi đầu rỗng `[]`; không có nút mở khóa tạm thời ở `blocked.html`. Nhạc stream từ `FocusQuest-LOFI-archive` qua Offscreen Document (`0` MP3 đóng gói). |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân theo đồng hồ thật; mọi job (`place` / `upgrade` / `expand`) và thời hạn ân hạn **`STAGGERED_240_420`** chỉ chạy bằng **giây/phút Focus hoàn tất** (`completedFocusMinutes`, Give Up `= 0m`). Trần **`360m`** (single upgrade) / **`480m`** (era-matched place) áp dụng từ Era 4 (`CLASSICAL`).
- **Chống Softlock `Pop = 0` & Anti-Exploit:** `line_dwelling` giữ **`crew = 0`** ở đặt mới lẫn mọi nâng cấp; công trình đặt mới ở Era `E` khởi tạo tại `startLevel = band.minLevel` thu đủ `grossPlaceCost` (`Lv.1..startLevel`) và `75%` thời gian cộng dồn, hoàn `50%` thực chi khi phá; `recruitedHistory` đơn điệu theo `CivilizationEra`; `AwardsEngine` giữ thành tựu một chiều (`20` thành tựu).
- **Công thức Focus, Quest Caps & Dòng Công trình Thống nhất:** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (`>= 5m`); Multiplier `×1.0..×2.5`; Quest Pool 3 khe giữ trần **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**; `12` dòng công trình (`24` nhà tối đa / `114` ô, `line_provisions 4/4/4/4`, `line_hearth 6C/1.20`), `12` làn `O4` (`CoinBonus` `+150% / +250% / +350% / +475%`), `20` thành tựu (`0` Coins/`0` XP).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu `Milestone P8.1` (trong `/respond.md`)** về hiệu ứng chu kỳ ngày đêm, nguồn sáng công trình và công tắc `Theo chu kỳ / Luôn ban ngày`.
2. **Kiểm chứng thủ công trên Chrome thật (`>= 116`)** bản QA `VITE_ERA_ADVANCE=true npm run build` theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (Ca 1–6, bao gồm Ca 6 kiểm tra 6 thời điểm, nguồn sáng 7 dòng công trình, giữ `fq_sky_clock` chỉ chạy khi popup mở, và công tắc `Luôn ban ngày`).
3. **Đặt vẽ `12` pixel art Band 1–3 + `12` pixel art Era 4 (`CLASSICAL`)** theo danh sách tại [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) (`24` slot trong `PLACEHOLDER_BUILDING_SKINS`) trước khi bật cờ `ERA_ADVANCE_ENABLED = true` ở production.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.4` (`ERA-5c-2`) — Triển khai Era 5 (`MEDIEVAL` / Trung Cổ):** Mở khóa `implemented: true` cho `MEDIEVAL`, Band 5 (`Lv.23–30` cho dòng Stone), `line_windmill` & `line_keep` (`27` nhà / `131` ô), 3 vai trò dân Trung Cổ, trần `+625%`, phí `Classical→Medieval 24,500C + 5,100m`.
2. **`P7.5`–`P7.6` (`ERA-5c-3`, `ERA-5d`) — Era 6 (`RENAISSANCE` / Phục Hưng) & Nâng cấp `+N`:** Mở khóa `RENAISSANCE`, `line_printing_press` & `line_observatory` (`30` nhà / `148` ô), công tắc nâng cấp nhiều cấp `+N`, và gói gợi ý Casual.
3. **`P8.2–P8.3` & Phase 9 (`P9.1–P9.4`) — Pixel Art & Cổng Beta:** Hoàn thiện sprite theo `docs/ERA_ASSET_PLAN.md`, QA lớn và QA Chrome thật theo `docs/RELEASE_ERA_ADVANCE.md` trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo nghiệm thu `P8.1 — Chu kỳ Ngày Đêm & Nguồn sáng Công trình (VIS-1)`** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | Đặc tả **Chu kỳ Ngày Đêm 24 phút, `fq_sky_clock`, và nguồn sáng 7 công trình** (`P8.1`) |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | **Khung mở rộng tới Era 11** & **Đặc tả chi tiết Era 4–6** (`Cổ Đại / Trung Cổ / Phục Hưng`) |
| [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra5.ts`](./scripts/simulateEra5.ts) | Đặc tả Vòng đời dân (`STAGGERED_240_420`) & Simulator Era 1–6 + kiểm định `Lv.110` |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, nhãn Phase `P<phase>.<bước>` & hằng số chốt từ Phase 1 → `P8.1` |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`QA Post-ERA-3`, `ERA-4a`, `ERA-4b`, `ERA-5a`, `ERA-5b`, `ERA-5c-1`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 67 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v10`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | Nguồn chân lý số liệu (`CLASSICAL_IMPLEMENTED_IN_ERA5C1`) & Kịch bản kiểm thử Ca 1–6 trên Chrome |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Đặc tả dòng công trình thống nhất & danh sách sprite Era 1–4 + khung Era 5–11 |
