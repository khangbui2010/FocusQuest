# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-11`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P8.7-FIX` (`Iron Age Sprites — Neo-Assyrian Đính Kèm`) ✅🧪:** Xóa bỏ bản tự vẽ P8.7 (`tools/generate-iron-stardew.ts`, `public/assets/aistudio/`), tích hợp trọn bộ **`10/10` sprite Iron Age Stardew V2 phong cách Tân Assyria** từ đúng nguồn đính kèm của chủ dự án (`art_src/iron_stardew/{iron_matrices.md,sprites/*.png}` → `ironStardewSpriteData.ts`, **`0` pixel khác biệt**, **`0` pixel lượng tử hóa**), mở rộng `BUILDING_PALETTE_V2` lên **`73` entries** (`+6` Neo-Assyrian `#1c6084`, `#2f9cbc`, `#86dce0`, `#a8946a`, `#aaa69e`, `#bebab2`), nối toàn bộ `10` Band Iron sang sinh khung tự động (**`64 generated / 0 hand_drawn / 1 instant`**, `65` Band Slots), hiệu chỉnh ánh sáng ban đêm cho đúng **`5` slot sáng** (`hearth`, `workshop`, `dwelling`, `wisdom`, `council`) & **`5` slot tối** (`provisions`, `monument`, `survey`, `aqueduct`, `guildhouse`), cập nhật tên & mô tả lịch sử EN/VI cho `10` Iron + `2` Bronze (`1,414` khóa parity `100%`), giữ nguyên toàn bộ kinh tế/footprint/Era/schema `v13` & Era 6 `P7.6`.
  - **Các mốc kế cận đã hoàn tất:** **`P8.6` (`ART-5`)**, **`P7.6` (`ERA-5c-3`)**, **`P7.9d` (`RAIL-CODE`)**, **`P8.5` (`ART-4`)**, **`P7.9c-DESIGN`**, **`P7.9` (`PATH-1`)**, **`P7.8b / FIX / FIX2` (`BUILD-BAR`)**, **`P6.11` (`PACE-2b`)**, **`P7.8a` (`SHOP-1`)**, **`P8.1b` (`VIS-1b`)**, **`P4.x` (`FOCUS-PRESET-1`)**; **`P7.9b`** *(đã hủy & gỡ sạch)*.
  - **Trạng thái build & cờ:** **`ERA_ADVANCE_ENABLED = false`** trong `dist/` production (`33` tệp / **`2,103,466 B`**, build QA `VITE_ERA_ADVANCE=true` cũng `PASS`); `exports/sprites/` **`692` entries / `1,384` PNGs / `0` zero-pixel**.
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P8.7-FIX`) ở gốc + **`6` báo cáo** tại `docs/reports/` (`p7_9b_path_corner`, `p7_9c_design`, `p8_5_overflow`, `p7_9d_rail`, `p7_6_era6`, `p8_6_bronze`) + **`87` báo cáo** lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH THỰC ĐO TRÊN ĐĨA HIỆN TẠI

| Hạng mục | Thực tế đo sau P8.7-FIX | Ghi chú |
|---|---|---|
| **Automated Tests (`npm test`)** | **`1,026 / 1,026 PASS` (`0 FAIL`)** trên **`178`** tệp | `1,022` `test(` tĩnh + `+4` `lifecycleRecovery` (`87.48s`); gồm `ironStardewP87.test.ts` (`+7`), `buildingLights` (`3`), `bronzeStardewP86`, `stardewOverflowP85`, `spriteExport`, `constructionGenerator`, `renaissanceEra5c3`, `i18nStaticGuard`. |
| **Typecheck & Lint (`npm run lint`)** | **`PASS` (`0` lỗi `tsc --noEmit`)** | Toàn repo + `scripts/` + `tools/` + `__tests__/` đều xanh. |
| **Production Build (`npm run build`)** | **`33` tệp / `2,103,466 B`** (`1.18s`) | **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev code / `art_src/` / `exports/`; `VITE_ERA_ADVANCE=true npm run build` **`PASS`** (`1.22s`). |
| **Pacing (`scripts/simulatePacing.ts`)** | **`EXIT 0` (`10/10` Era `+0.0%`)** | `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d` (`357d` tổng, đọc trực tiếp `16` dòng từ `UNIFIED_BUILDING_LINES`). |
| **Storage Schema** | **`v13` (`fq_civilization: v8`)** | Không đổi schema so với `P7.9d` (`inventory[]`, `paths[]` có `conn`/`blocked`, `villagers[]` hợp nhất). |
| **Bản địa hóa & Lỗi** | **`1,414` khóa EN/VI · `166` `ErrorCode`s** | `i18nStaticGuard`, `fullBilingual` & `errorCodesAndTranslator` **100% PASS** (`0` key dư/thiếu sau đổi tên lịch sử Iron/Bronze). |
| **Chrome Unpacked (`>= 116`)** | **Đã duyệt tới `5B.5 / UX-6 / UX-5.1 / LOFI-2`** | Chuỗi `Stage 5C-1 → P8.5 → P7.9d → P7.6 → P8.6 → P8.7-FIX` sẵn sàng kiểm tay trên Chrome thật theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (Ca 1–14). |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`. |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–6** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `RENAISSANCE` (`implemented: true`); Era 7–11 giữ `implemented: false` (Era 8 là `ELECTRIC`). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev`** | Cô lập trong `src/dev/`; `0 B` lọt vào `dist/`. |
| **Chrome Manifest & LOFI** | **5 quyền gốc · Online Stream** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`; `0` MP3 đóng gói. |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân chạy ở SW theo đồng hồ thật; mọi job và **`STAGGERED_240_420`** chỉ chạy bằng giây/phút Focus hoàn tất (Give Up `= 0m`). Trần `360m` (nâng) / `480m` (đặt mới) từ Era 4 (`CLASSICAL`). Chu kỳ ngày/đêm `fq_sky_clock` v2 (`HH:MM`, `1s` = `1m`) chỉ là hiệu ứng hình ảnh thuần túy.
- **Chống Softlock & Anti-Exploit:** `line_dwelling` & `line_hearth` giữ `crew = 0` đặt được ngay cả ở `Crew 0/0`; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; mua vào `inventory[]` (`paidUnitCoins[]`) không khóa thợ, hoàn `100%` (gồm cả Đường chưa đặt) khi `ADVANCE_ERA`; `REMOVE_PATHS` & nhà đè đường hoàn **`0` Coins** ra ví (trả Kho nguyên `paidCoins`/`era` + xóa sạch `conn`/`blocked` ở hàng xóm); `fq_build_draft` đối soát `availableCrew` trước và khi `CONFIRM_PLACEMENTS`; `recruitedHistory` đơn điệu; `24` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`), Multiplier `×1.0..×2.5` (chọn tự do qua `HH:MM` `5..180m`, không còn `focus_preset_*`), Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `16` dòng công trình (`30` nhà / `148` ô), `12` làn `O4` (`CoinBonus` `+150%..+800%`), Đường `1×1` thuần trang trí (`0` ảnh hưởng kinh tế/nhịp), sprite `OVERFLOW` `<= 32px` neo đáy & Y-sort chung với dân làng (`23/23` Era 1–3 đã dùng Stardew V2).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu Chrome Unpacked (`>= 116`) & `#sprites`:** Kiểm tra Ca 9–14 trong `docs/QA_ERA_ADVANCE.md` (Đường ray `P7.9d`, `OVERFLOW` `P8.5`, Era 6 `RENAISSANCE` `P7.6`, 8 sprite Bronze `P8.6`, và 10 sprite Neo-Assyrian Iron `P8.7-FIX` với bản `VITE_ERA_ADVANCE=true`).
2. **Đặt vẽ đợt art tiếp theo (`P8.3` & `P8.4`):** Đặt vẽ **`42` placeholder công trình** (`Classical: 12`, `Medieval: 14`, `Renaissance: 16`) theo `docs/ART_DIRECTION.md` (Palette V2 `73` entries) và bộ PNG Đường **`64×64 px`** (`4×4` biến thể `conn 0..15`, thân mảnh `8px` `[4..11]`, không dùng Row 4).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P8.4` & `P8.3`:** Nền bản đồ theo Era (`64×64` cho đường ray) và thay `42` sprite placeholder Classical / Medieval / Renaissance.
2. **Phase 9 (`P9.1–P9.4`) & Phase 10 (`Era 7–11`):** QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`, rồi phát hành Beta trước khi bước sang `INDUSTRIAL`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) & [`docs/design_era_framework.md`](./docs/design_era_framework.md) | **Đặc tả chi tiết Era 4–6 (`CLASSICAL`, `MEDIEVAL`, `RENAISSANCE`) & Khung 11 Era** |
| [`docs/design_path_rail.md`](./docs/design_path_rail.md) | **Đặc tả Đường kiểu "ray" (`P7.9c-DESIGN` → đã cài ở `P7.9d`, `6` Điểm quyết Phương án A)** |
| [`docs/ART_DIRECTION.md`](./docs/ART_DIRECTION.md) | **Hướng dẫn Nghệ thuật V2 (`P8.5` + `P8.6` Bronze V2 + `P8.7-FIX` Iron Neo-Assyrian `73` màu + `P7.9d` Rail `64×64` `8px`)** |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `PHASE 8.7-FIX — Iron Age sprites: dùng nguồn đính kèm`** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường & Nền (`P7.7..P7.9d`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định & hằng số chốt từ Phase 1 → **`P8.7-FIX`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (`6` bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | `6` báo cáo gần nhất (`p7_9b_path_corner`, `p7_9c_design`, `p8_5_overflow`, `p7_9d_rail`, `p7_6_era6`, `p8_6_bronze`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ `87` báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema `v13`, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành & kế hoạch sprite |
