# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-07`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **Mã sản phẩm (`src/`, `public/`, `dist/`) — `P7.4 — Era 5 Medieval (ERA-5c-2)` ✅🧪:** Mở khóa **`MEDIEVAL`** (`implemented: true`, phí `Classical→Medieval 24,500C + 5,100m`, giữ `Medieval→Renaissance 37,500C + 8,280m` ở dữ liệu tham chiếu và `RENAISSANCE` trở lên `implemented: false`), mở Band 5 (`Lv.23–30` cho dòng gốc, bề rộng `8`, **`14` dòng / `27` công trình tối đa / `131` ô** gồm `line_windmill` `2×2` và `line_keep` `3×3`, `line_council Lv.4 = 8` slot việc), **`3` vai trò dân Trung Cổ** (`knight`, `scribe`, `master_carpenter` giảm riêng `UPGRADE_TIME_REDUCTION` `-5%..-20%`) + **Hội Trung Cổ (`+15%`)**, `line_dwelling` `[2,2,1,1,1,1,1,1]` = `10` chỗ (`crew = 0`), trần `CoinBonus = +625%`, `bScale = 1.30`, thẻ **ROI 4 tuần & Đóng góp theo Era (`StatsView`)** mở bởi `line_keep`, `22` thành tựu (`medieval_guild_lord`, `medieval_citadel`, `focus_streak tier 6`), `14` placeholder Medieval (`38` tổng `PLACEHOLDER_BUILDING_SKINS`), và DevTools `medieval_ready` / `medieval_started`. Kế thừa nguyên vẹn nền **P8.1 / VIS-1** (Chu kỳ Ngày Đêm `24m`, `fq_sky_clock`, nguồn sáng). Schema **`v10` (`fq_civilization: v5`)**, **`ERA_ADVANCE_ENABLED = false`** mặc định.
  - **Thiết kế gốc đang bám:** `ERA-5a` (`docs/design_era_framework.md`, `docs/design_era_4_6.md`, `docs/ERA_ASSET_PLAN.md`, `docs/design_numbers.json` `"MEDIEVAL_IMPLEMENTED_IN_ERA5C2"`) + `docs/design_day_night.md` (`P8.1`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P7.4 / ERA-5c-2`) ở gốc + `6` báo cáo gần nhất tại `docs/reports/` (`era4a`, `era4b`, `era5a`, `era5b`, `era5c1`, `p8_1_vis1`) + `68` báo cáo lưu trữ tại `docs/reports_archive/` (đã xoay vòng `report_qa_era3.md`).

---

## 1. KẾT QUẢ KIỂM ĐỊNH MỚI NHẤT

| Hạng mục | Kết quả | Chi tiết chính |
|---|---|---|
| **Automated Tests (`npm test`)** | **PASS (`925 / 925`)** | `155` tệp kiểm thử (`+2` tệp mới: `medievalEra5c2`, `medievalEra5c2Ui` + toàn bộ regression `P8.1`, `ERA-5c-1`, Era 1–4); `0` fail, `0` skipped |
| **Simulators & Golden Baseline** | **PASS (`simulateEra5 / 4 / 2`)** | `simulateEra5.ts` (`2h/d`): `OPTIMAL_BALANCED` `5.0d / +8.0d / +17.0d / +24.0d (d54) / +31.5d (d86)`, `OPTIMAL_AGGRESSIVE` `5.0d / +8.0d / +14.5d / +23.0d (d51) / +31.0d (d82)`, `Era 4–6 maxStep = 1.15× <= 1.30×`; `simulateEra4.ts`: `d5 / +8d / +14d`; `simulateEra2.ts` xanh |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `33` tệp trong `dist/`, tổng dung lượng **`1,778,116 B`**, `0` mã `GOD MODE` / `jsxDEV`, `0` file audio (`devGodModeBuildIsolation5e2b.test.ts` PASS); `VITE_ERA_ADVANCE=true npm run build` PASS (`1810` modules) |
| **Typecheck & Lint (`npm run lint`)** | **PASS (`0` lỗi toàn repo)** | Sạch `0` lỗi trên `src/`, `src/dev/`, `__tests__/`, `scripts/` |
| **Storage Schema** | **`v10` (`fq_civilization: v5`)** | Giữ nguyên Schema `v10`; giữ khóa riêng `fq_sky_clock` & `UserSettings.skyMode?: 'clock' | 'always_day'` |
| **Bản địa hóa & Lỗi** | **`1,271` khóa EN/VI · `155` `ErrorCode`s** | Bảo vệ `100%` parity bởi `i18nStaticGuard.test.ts` (`5/5` subtests) + `errorCodesAndTranslator.test.ts` (`0` khóa thô) |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P7.4` **chưa kiểm chứng thủ công trên Chrome thật** |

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

1. **Nghiệm thu `Milestone P7.4` (trong `/respond.md`)** về nội dung Era 5 (`MEDIEVAL`), `line_windmill` & `line_keep`, 3 vai trò dân Trung Cổ, thẻ ROI 4 tuần (`StatsView`) và `2` thành tựu mới.
2. **Kiểm chứng thủ công trên Chrome thật (`>= 116`)** bản QA `VITE_ERA_ADVANCE=true npm run build` theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (Ca 1–7, bao gồm kiểm tra chuyển `CLASSICAL → MEDIEVAL` `24,500C + 5,100m`, nguồn sáng `line_keep`, và chặn an toàn trước `RENAISSANCE`).
3. **Đặt vẽ pixel art Band 1–3 (`12`), Classical (`12`) & Medieval (`14` slot, hoặc ghép Tiny Town)** theo [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) (`38` slot trong `PLACEHOLDER_BUILDING_SKINS`) trước khi bật cờ `ERA_ADVANCE_ENABLED = true` ở production.

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P7.5` (`ERA-5c-3`) — Triển khai Era 6 (`RENAISSANCE` / Phục Hưng):** Mở khóa `implemented: true` cho `RENAISSANCE`, Band 6 (`Lv.31–39` cho dòng Stone), `line_printing_press` & `line_observatory` (`30` nhà / `148` ô), `3` vai trò dân Phục Hưng (`banker`, `humanist`, `inventor` + Hội `+20%`), trần `+800%`, phí `Medieval→Renaissance 37,500C + 8,280m`, và tính năng mở khóa từ `line_observatory`.
2. **`P7.6` (`ERA-5d`) — Nâng cấp `+N` & Gợi ý Casual:** Hỗ trợ nâng cấp nhiều cấp liên tiếp (kèm hoàn tiền nguyên tử) và huy hiệu gợi ý `"Hiệu quả thu nhập cao"` cho nhóm người chơi Casual.
3. **`P8.2–P8.3` & Phase 9 (`P9.1–P9.4`) — Pixel Art & Cổng Beta:** Hoàn thiện sprite theo `docs/ERA_ASSET_PLAN.md`, QA lớn và QA Chrome thật theo `docs/RELEASE_ERA_ADVANCE.md` trước khi bật `ERA_ADVANCE_ENABLED = true`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo nghiệm thu `PHASE 7.4 — Era 5 Medieval (ERA-5c-2)`** |
| [`docs/design_era_framework.md`](./docs/design_era_framework.md) & [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) | **Khung mở rộng tới Era 11** & **Đặc tả chi tiết Era 4–6** (`Cổ Đại / Trung Cổ / Phục Hưng`) |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | Đặc tả **Chu kỳ Ngày Đêm 24 phút, `fq_sky_clock`, và nguồn sáng công trình** (`P8.1`) |
| [`docs/design_era_lifecycle.md`](./docs/design_era_lifecycle.md) & [`scripts/simulateEra5.ts`](./scripts/simulateEra5.ts) | Đặc tả Vòng đời dân (`STAGGERED_240_420`) & Simulator Era 1–6 + kiểm định `Lv.110` |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định, nhãn Phase `P<phase>.<bước>` & hằng số chốt từ Phase 1 → `P7.4` |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (6 bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | 6 báo cáo gần nhất (`ERA-4a`, `ERA-4b`, `ERA-5a`, `ERA-5b`, `ERA-5c-1`, `P8.1 / VIS-1`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ 68 báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v10`, lưu ý R1/R2 & Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | Nguồn chân lý số liệu (`MEDIEVAL_IMPLEMENTED_IN_ERA5C2`) & Kịch bản kiểm thử Ca 1–7 trên Chrome |
| [`docs/design_unified_buildings.md`](./docs/design_unified_buildings.md) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Đặc tả dòng công trình thống nhất & danh sách sprite Era 1–5 + khung Era 6–11 |
