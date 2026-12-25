# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-25`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P9.1` (`Synthesized ambience mixer — Web Audio`) ✅🧪:** Bổ sung `8` kênh âm thanh nền tổng hợp (`white`, `pink`, `brown`, `rain`, `wind`, `ocean`, `campfire`, `fan`) chạy song song với nhạc lofi trong cùng offscreen document — **`0` byte audio asset**, lưu riêng tại `fq_ambience_state` (mặc định **OFF**), shared close guard với `MusicCoordinator`, UI collapsible `AmbienceMixerSection` nhúng trong `MusicPlayerSheet`, `1,728` khóa EN/VI parity (`+41`), hướng dẫn mở rộng `docs/design_ambience.md`. Chờ chủ dự án nghe thử & nghiệm thu trên Chrome thật.
  - **Các mốc kế cận đã hoàn tất:** **`P-Era7-1`** (`INDUSTRIAL` content & economy, sprite placeholder), **`P8.25`** (định dạng `indexed-v3` + khảo sát thiết kế Era 7), **`P8.24`** (`CLASSICAL → RENAISSANCE`, `1.0.0-beta.2`), **`P8.23b`**, **`P8.23`**, **`P8.22`**, **`P8.21b`**, **`P8.21`**, **`P8.20b`**, **`P8.20`**.
  - **Trạng thái build & cờ:** **`ERA_ADVANCE_ENABLED = true` / `RELEASE_MAX_ERA = 'RENAISSANCE'`** trong `dist/` production (`42` tệp / **`2,618,678 B`**, **`+51,442 B`**, `0` audio assets, `5` quyền manifest, `0` rò rỉ); **`83` bands (`65` final Era 1–6 + `18` Industrial placeholders)**.
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P9.1`) ở gốc + `docs/reports/` (đã xoay vòng `report_p_era7_1_industrial_content.md`) + `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH THỰC ĐO TRÊN ĐĨA HIỆN TẠI

| Hạng mục | Thực tế đo sau P9.1 | Ghi chú |
|---|---|---|
| **Automated Tests (`node:test`)** | **`236` tệp / `1,289` ca** | Full run `1,286/1,289` PASS → sửa `3` lỗi (`errorTranslator` `AMBIENCE_*` & `AmbienceMixerSection` static i18n keys) → rerun `18/18` PASS (thêm `+15` ca P9.1). |
| **Typecheck & Lint (`npm run lint`)** | **`PASS` (`0` lỗi `tsc --noEmit`)** | Toàn repo + `scripts/` + `tools/` + `__tests__/` đều xanh. |
| **Production Build** | **`42` tệp / `2,618,678 B` (`0` rò rỉ)** | Delta **`+2` tệp / `+51,442 B`** so với P-Era7-1 (`40` / `2,567,236 B`), **`0` audio asset** trong `public/` & `dist/`, `5` quyền, `"version_name": "1.0.0-beta.2"`. |
| **Pacing (`scripts/simulatePacing.ts`)** | **`EXIT 0` (`10/10` trong tolerance, Era 1–8 `+0.0%`)** | `0` thay đổi kinh tế; `Era 9 -0.7%`, `Era 10 +1.8%`, `RetireDip = 0%`. |
| **Storage Schema** | **`v14` (`fq_civilization: v9`)** | `0` đổi schema; `fq_ambience_state` độc lập & loại khỏi backup export/import. |
| **Bản địa hóa & Lỗi** | **`1,728` khóa EN/VI (`100%` parity)** | `+41` khóa `ambience.*` / `settings.ambience.*`; `i18nStaticGuard` **100% PASS**. |
| **Chrome Unpacked (`>= 116`)** | **Chờ kiểm tay trên Chrome thật** | Xem checklist nghe thử P9.1 trong `/respond.md`. |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED` / `RELEASE_MAX_ERA`** | **`true` / `'RENAISSANCE'`** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bản QA `VITE_ERA_ADVANCE=true` mở không trần (`ERA_ADVANCE_UNCAPPED = true`). |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–7** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `INDUSTRIAL` (`implemented: true`); Era 8–11 (`ELECTRIC`+) giữ `implemented: false`. Production vẫn chặn ở `RELEASE_MAX_ERA = 'RENAISSANCE'`. |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev`** | Cô lập trong `src/dev/`; `0 B` lọt vào `dist/`. |
| **Chrome Manifest & LOFI** | **5 quyền gốc · Online Stream** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`; `0` MP3 đóng gói. |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân chạy ở SW theo đồng hồ thật; mọi job và lịch `STAGGERED_240_420` (cả suy giảm buff lẫn Elder sau Dwelling) chỉ chạy bằng giây/phút Focus hoàn tất (Give Up `= 0m`). Trần `360m` (nâng) / `480m` (đặt mới) từ Era 4 (`CLASSICAL`). Chu kỳ ngày/đêm `fq_sky_clock` v2 (`HH:MM`, `1s` = `1m`) chỉ là hiệu ứng hình ảnh thuần túy.
- **Chống Softlock & Anti-Exploit (`P6.12`):** `line_hearth` giữ `crew = 0`, `line_dwelling` yêu cầu **`crew = 1`** ở mọi cấp `Lv.1–39`; tài khoản `0` dân luôn tuyển được **`1` dân Era hiện tại** nhờ **`BASE_VILLAGER_CAPACITY = 1`** độc lập với Dwelling; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; mua vào `inventory[]` (`paidUnitCoins[]`) không khóa thợ, hoàn `100%` (gồm cả Đường chưa đặt) khi `ADVANCE_ERA` (ngay cả khi `0` dân); `REMOVE_PATHS` & nhà đè đường hoàn **`0` Coins** ra ví (trả Kho nguyên `paidCoins`/`era` + xóa sạch `conn`/`blocked` ở hàng xóm); `fq_build_draft` đối soát `availableCrew` trước và khi `CONFIRM_PLACEMENTS`; `recruitedHistory` đơn điệu; `24` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`, Sleep Mode dung sai `120m`), Multiplier `×1.0..×2.5` (chọn tự do qua `HH:MM` `5..180m`, không còn `focus_preset_*` và không còn gợi ý hiệu quả Casual), Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `16` dòng công trình (`30` nhà / `148` ô), `12` làn `O4` (`CoinBonus` `+150%..+800%`), Đường `1×1` thuần trang trí (`hasAuthoredSheet: false` cho sheet PNG chưa vẽ, `0` ảnh hưởng kinh tế/nhịp), sprite `OVERFLOW` `<= 32px` neo đáy & Y-sort chung với dân làng (`35/35` Era 1–4 đã dùng Stardew V2).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu Chrome Unpacked (`>= 116`) & `8` mục `NEEDS-OWNER` (`P9.3`):** Kiểm tra phần còn lại trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (`Ca 1–39`: phiên Focus thật, Sleep `120m`, toast Windows, đổi giờ, zoom `125%/150%`, thẩm mỹ, hiệu năng) với bản `VITE_ERA_ADVANCE=true`, và chạy lại QA tự động vòng 2 xác nhận `0` `ERR_FILE_NOT_FOUND` (`QA-001`) & `0` warn `NO_PROFILES_IN_STORAGE` (`QA-002`).
2. **Đặt vẽ đợt art tiếp theo (`P8.3` & `P8.4`):** Xem chi tiết tại [`docs/OPEN_ITEMS.md`](./docs/OPEN_ITEMS.md) — đặt vẽ **`30` placeholder công trình còn lại** (`Medieval: 14`, `Renaissance: 16`) theo `docs/ART_DIRECTION.md` (Palette V2 `82` entries) và bộ PNG Đường **`64×64 px`** (`4×4` biến thể `conn 0..15`, thân mảnh `8px` `[4..11]`, không dùng Row 4; bật `hasAuthoredSheet: true` khi tích hợp).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **Phase 9 (`P9.2–P9.4`):** QA lại phần vừa sửa (`P8.17`), hoàn tất kiểm tay `P9.3`, rồi bật `ERA_ADVANCE_ENABLED = true` phát hành Beta (`P9.4`).
2. **`P8.4`, `P8.3` & Phase 10 (`Era 7–11`):** Nền bản đồ theo Era (`64×64` cho đường ray) và thay `30` sprite placeholder Medieval / Renaissance; sau Beta bước sang `INDUSTRIAL`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) & [`docs/design_era_framework.md`](./docs/design_era_framework.md) | **Đặc tả chi tiết Era 4–6 (`CLASSICAL`, `MEDIEVAL`, `RENAISSANCE`) & Khung 11 Era** |
| [`docs/design_path_rail.md`](./docs/design_path_rail.md) | **Đặc tả Đường kiểu "ray" (`P7.9c-DESIGN` → đã cài ở `P7.9d`, `6` Điểm quyết Phương án A)** |
| [`docs/ART_DIRECTION.md`](./docs/ART_DIRECTION.md) | **Hướng dẫn Nghệ thuật V2 (`P8.5` + `P8.6` + `P8.7-FIX` + `P8.8` Classical Hy–La `82` màu + `P7.9d` Rail `64×64` `8px`)** |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `PHASE Era7-1 — Industrial content & economy (data, villagers, awards, i18n)`** |
| [`docs/AUDIT_P8_11.md`](./docs/AUDIT_P8_11.md) | **Nhật ký kiểm toán toàn repo `P8.11–P8.17` (`AUD-001..AUD-031`, `QA-001..QA-002`, Phụ lục phạm vi)** |
| [`docs/OPEN_ITEMS.md`](./docs/OPEN_ITEMS.md) | **Danh sách hạng mục còn mở (`P8.4`, `P9–P11`, hoãn pre-migration snapshot)** |
| [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | **Checklist QA toàn diện trên Chrome MV3 thật (`Ca 1–46`)** |
| [`docs/MIGRATION_POLICY.md`](./docs/MIGRATION_POLICY.md) | **Chính sách nâng cấp schema & phân tích hạn mức `10 MB` cho snapshot trước migration** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11 / P6.12`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường & Nền (`P7.7..P7.9d`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định & hằng số chốt từ Phase 1 → **`P8.20b`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (`6` bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | `6` báo cáo gần nhất (`p8_15_fix`, `p8_17_qa_fixes`, `p8_18_beta_readiness`, `p8_19_medieval`, `p8_3_renaissance`, `p8_20_graphics_shadows`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ `101` báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema **`v14`**, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành & kế hoạch sprite |
