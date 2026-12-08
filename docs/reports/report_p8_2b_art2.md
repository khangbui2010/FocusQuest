PHASE 8.2b — Tích hợp sprite batch 1 (ART-2)

> **Tóm tắt nhanh:** Đã lưu trữ `12` PNG gốc vào `art_src/batch1/`, xây dựng bộ chuyển đổi xác định `npm run art:convert` (`tools/png-to-matrix.ts`), chuyển toàn bộ `12` sprite Batch 1 thành `BATCH1_SPRITE_DATA` (`src/ui/components/civilization/spriteDataBatch1.ts`) và thay trọn **`12/12` placeholder Era 1–3** trong `spriteRegistry.ts`. Toàn bộ **`13,056` pixel** khớp **`100.00%`** bảng 26 màu `TINY_TOWN_PALETTE` (`0` pixel ngoài bảng màu), giảm placeholder toàn catalog từ **`38 → 26`** (`Era 1–3: 0`). Giữ nguyên **100%** logic game, công thức kinh tế, schema `v10` (`civ v5`), footprint, level band và `ERA_ADVANCE_ENABLED = false`.

---

## 1. CHẶNG 0 — KIỂM TRA SNAPSHOT, NGUỒN ART & CẤU TRÚC MATRIX

1. **Snapshot đầu vào:** Đạt **`934 / 934` PASS trên `159` tệp**, `npm run clean && npm run build` PASS (`33` tệp trong `dist/`), không chạm điều kiện dừng.
2. **Giải nén & lưu trữ nguồn art ngoài bundle (`art_src/batch1/`):**
   - `art_src/batch1/README.md` + `art_src/batch1/overview.png`
   - `12` ảnh `1×` gốc tại `art_src/batch1/sprites/<id>.png` và `12` bản `x4` tại `art_src/batch1/sprites/x4/<id>_x4.png`.
   - Đối chiếu chéo giữa `art_src/batch1/README.md`, bảng 12 slot trong đề bài và `UNIFIED_LINE_SPRITE_BANDS` trong `src/ui/components/civilization/spriteRegistry.ts`: **khớp 100% ở mọi `spriteId`, `lineId`, `bandId`, `levelRange` và `footprint`**.
3. **Cấu trúc `PixelSpriteMatrix` & Bảng 26 màu (`src/ui/components/civilization/spriteData.ts`):**
   - `PixelSpriteMatrix` gồm `{ id: string, width: number, height: number, rows: readonly string[], reusedTiles: readonly ReusedTileReference[] }`, trong đó `rows.length === height`, mỗi chuỗi dài `width`, ký tự `'.'` là trong suốt (`alpha = 0`) và `reusedTiles: []` đối với sprite vẽ riêng.
   - `TINY_TOWN_PALETTE` gồm chính xác **`26` mã hex CC0** (`TINY_TOWN_ALLOWED_HEXES`):
     - Tối/Viền (`3`): `k:#3f2631`, `K:#3d212d`, `N:#262b44`
     - Xanh lá (`4`): `G:#84c669`, `D:#479f4a`, `M:#65a556`, `L:#8bd87d`
     - Nâu/Cam/Cát (`9`): `t:#eaa56c`, `b:#bd6c4a`, `d:#763b36`, `c:#cf8254`, `o:#e38628`, `y:#fdbe53`, `p:#fcbc8f`, `s:#fec99c`, `a:#f28462`
     - Xám/Lam (`5`): `w:#c0cbdc`, `g:#8b9bb4`, `S:#5a6988`, `T:#52607c`, `u:#8c9cb5`
     - Đỏ (`2`): `r:#c34b35`, `R:#e84537`
     - Trắng/Nước (`3`): `W:#ffffff`, `B:#009adc`, `C:#76e4ff`

---

## 2. CHẶNG 1 — CÔNG CỤ `npm run art:convert` & KIỂM ĐỊNH BẢNG MÀU

- **Script:** `tools/png-to-matrix.ts` (chạy qua `npm run art:convert`, dùng bộ giải mã PNG thuần TypeScript `decodePng` trong `tools/lib/pngCodec.ts`, 0 dependency ngoài).
- **Quy tắc kiểm tra:** Bắt buộc `width === footprint.width × 16` và `height === footprint.height × 16`; `alpha = 0` → `'.'`; tự động tính khoảng cách RGB Euclid tới `TINY_TOWN_PALETTE` nếu gặp pixel lệch màu và **dừng lỗi không ghi file** nếu tỷ lệ lệch vượt `2%`.
- **Tính xác định (Determinism):** Chạy `npm run art:convert` 2 lần liên tiếp cho `sha256sum` giống nhau từng byte (`0625cbc44aa92f0bc8ead709c77f3163011de9f64c26c92baac31fc838146915`).

---

## 3. CHẶNG 2 — BẢNG `12` SLOT TRƯỚC → SAU & KIỂM ĐỊNH PIXEL

| # | `slotKey` / Level Band | Footprint / px | Trước (`spriteId` placeholder) | Sau (`spriteId` Batch 1) | Tên hiển thị (`VI` / `EN`) | Pixel đặc / Tổng | Ngoài bảng màu |
|---:|---|---|---|---|---|---:|---:|
| 1 | `line_provisions:STONE` (`L1–5`) | `2×2` (`32×32`) | `stone_age_foraging_post` | `stone_line_provisions_l1_5` | Kho Lương Sàn / Stilt Granary | `571 / 1,024` | `0` (`0%`) |
| 2 | `line_provisions:BRONZE` (`L6–10`) | `2×2` (`32×32`) | `bronze_market_stall` | `bronze_line_provisions_l6_10` | Kho Ngũ Cốc Đồng / Bronze Granary | `651 / 1,024` | `0` (`0%`) |
| 3 | `line_dwelling:BRONZE` (`L6–10`) | `3×3` (`48×48`) | `bronze_irrigated_field` | `bronze_line_dwelling_l6_10` | Nhà Dài Gạch / Mudbrick Longhouse | `1,288 / 2,304` | `0` (`0%`) |
| 4 | `line_wisdom:BRONZE` (`L6–10`) | `2×2` (`32×32`) | `bronze_apiary` | `bronze_line_wisdom_l6_10` | Phòng Hiền Giả / Bronze Scholar's Chamber | `593 / 1,024` | `0` (`0%`) |
| 5 | `line_hearth:BRONZE` (`L6–10`) | `1×1` (`16×16`) | `stone_age_campfire` | `bronze_line_hearth_l6_10` | Lò Rèn Đồng / Bronze Kiln | `96 / 256` | `0` (`0%`) |
| 6 | `line_monument:BRONZE` (`L6–10`) | `1×1` (`16×16`) | `stone_age_totem` | `bronze_line_monument_l6_10` | Bia Đồng / Bronze Stele | `106 / 256` | `0` (`0%`) |
| 7 | `line_provisions:IRON` (`L11–15`) | `2×2` (`32×32`) | `iron_milestone_arch` | `iron_line_provisions_l11_15` | Xưởng Tiếp Tế Sắt / Iron Supply Depot | `651 / 1,024` | `0` (`0%`) |
| 8 | `line_dwelling:IRON` (`L11–15`) | `3×3` (`48×48`) | `iron_quarry` | `iron_line_dwelling_l11_15` | Đại Sảnh Sắt / Iron Great Hall | `1,659 / 2,304` | `0` (`0%`) |
| 9 | `line_wisdom:IRON` (`L11–15`) | `2×2` (`32×32`) | `iron_milestone_arch` | `iron_line_wisdom_l11_15` | Kho Biên Niên Sử / Iron Chronicle Archive | `637 / 1,024` | `0` (`0%`) |
| 10 | `line_hearth:IRON` (`L11–15`) | `1×1` (`16×16`) | `stone_age_campfire` | `iron_line_hearth_l11_15` | Lò Luyện Kim Sắt / Iron Smelter | `112 / 256` | `0` (`0%`) |
| 11 | `line_monument:IRON` (`L11–15`) | `1×1` (`16×16`) | `stone_age_totem` | `iron_line_monument_l11_15` | Trụ Mốc Sắt / Iron Milestone Pillar | `114 / 256` | `0` (`0%`) |
| 12 | `line_survey:IRON` (`L6–10`) | `2×3` (`32×48`) | `iron_watermill` | `iron_line_survey_l6_10` | Sở Địa Bạ Sắt / Iron Registry Hall | `1,043 / 1,536` | `0` (`0%`) |

- **Ghi chú tương thích ngược:** Giữ nguyên toàn bộ ma trận cũ trong `STONE_AGE_SPRITE_DATA`, `BRONZE_AGE_SPRITE_DATA`, `IRON_AGE_SPRITE_DATA` (không xóa bất kỳ key di sản nào; ảnh cũ xuất hiện ở `buildings/_legacy/` trong `exports/`).

---

## 4. TỔNG SỐ PLACEHOLDER CÒN LẠI THEO TỪNG ERA (`38 → 26`)

Trong tổng số `49` Band Slots của `14` dòng công trình (`UNIFIED_LINE_SPRITE_BANDS`), hiện có **`23` slot dùng sprite chính thức** và **`26` slot placeholder**:

| Era / Band | Tổng Band Slots | Đã có sprite thật | Placeholder còn lại | Chi tiết slot còn thiếu |
|---|---:|---:|---:|---|
| `STONE` | `5` | **`5`** | **`0`** | *(Hoàn tất `100%`)* |
| `BRONZE` | `8` | **`8`** | **`0`** | *(Hoàn tất `100%`)* |
| `IRON` | `10` | **`10`** | **`0`** | *(Hoàn tất `100%`)* |
| `CLASSICAL` | `12` | `0` | **`12`** | `line_provisions`, `line_dwelling`, `line_wisdom`, `line_hearth`, `line_monument`, `line_survey`, `line_workshop`, `line_council`, `line_aqueduct`, `line_guildhouse`, `line_amphitheater`, `line_academy` |
| `MEDIEVAL` | `14` | `0` | **`14`** | `12` dòng trên tại Band 5 + `line_windmill`, `line_keep` |
| **Tổng cộng** | **`49`** | **`23`** | **`26`** | **Còn `26` placeholder tại Era 4–5** |

---

## 5. KIỂM TOÁN STAGE THI CÔNG (`_c0.._c3`) CHO `12` SLOT BATCH 1

*(Theo quy tắc milestone: chỉ kiểm kê và báo cáo rõ, chưa tự sinh/vẽ lại stage thi công trong `P8.2b`)*

1. **`10` slot đang dùng `constructionSourceId` từ sprite cũ (lệch dáng / phong cách khi thi công & nâng cấp):**
   - `line_provisions` (`STONE`, `BRONZE`, `IRON`): đều trỏ `constructionSourceId: 'stone_age_foraging_post'` → stage `_c0.._c3` hiện lều bằng mái rơm `foraging_post`, chưa khớp Kho Lương Sàn / Kho Ngũ Cốc Đồng / Xưởng Tiếp Tế Sắt.
   - `line_dwelling` (`BRONZE`, `IRON`): trỏ `'stone_age_study_cave'` → stage `_c0.._c3` hiện vòm hang đá tròn, chưa khớp hình chữ nhật Nhà Dài Gạch / Đại Sảnh Sắt.
   - `line_wisdom` (`BRONZE`, `IRON`): trỏ `'stone_age_elder_hut'` → stage `_c0.._c3` hiện mái vòm lều trưởng lão, chưa khớp Phòng Hiền Giả / Kho Biên Niên Sử.
   - `line_monument` (`BRONZE`, `IRON`): trỏ `'stone_age_totem'` → stage `_c0.._c3` hiện dáng totem đá rộng, chưa khớp Bia Đồng / Trụ Mốc Sắt mảnh.
   - `line_survey:IRON` (`L6–10`): trỏ `'bronze_scribe_hall'` → stage `_c0.._c3` hiện nhà cát vàng Cận Đông thay vì Sở Địa Bạ Sắt đá xám mái tháp.
2. **`2` slot thiếu hẳn `constructionSourceId` (`undefined`):**
   - `line_hearth:BRONZE` (`L6–10`, nâng cấp mất `~60m`) và `line_hearth:IRON` (`L11–15`, nâng cấp mất `~338m`): không khai báo `constructionSourceId`, nên `getConstructionSprite` trả `null` và UI chỉ vẽ hàng rào `ConstructionFence` bao quanh mà không có sprite tiến độ `_c0.._c3`.

---

## 6. TỆP THÊM / SỬA & KIỂM ĐỊNH BUILD / TEST / SHEET

- **Tệp thêm mới:**
  - `art_src/batch1/{README.md,overview.png,sprites/*.png,sprites/x4/*_x4.png}` *(ngoài `public/` & `dist/`)*
  - `tools/png-to-matrix.ts` *(script chuyển đổi `npm run art:convert`)*
  - `src/ui/components/civilization/spriteDataBatch1.ts` *(`BATCH1_SPRITE_DATA`)*
  - `__tests__/ui/spriteBatch1Art2.test.ts` *(TDD + pixel roundtrip 1:1 + kiểm tra placeholder & P8.1 lights)*
- **Tệp chỉnh sửa:**
  - `package.json` *(thêm script `"art:convert"`)*
  - `src/ui/components/civilization/spriteRegistry.ts`, `src/ui/components/civilization/SpriteGallery.tsx`
  - `tools/lib/registryBridge.ts`, `tools/export-sprites.ts`
  - `__tests__/ui/{era3bUnifiedUi,eraAssets5g2,spriteRegistry}.test.ts`
  - Tài liệu & xoay vòng báo cáo: `docs/ERA_ASSET_PLAN.md`, `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `CREDITS.md`, `docs/reports_archive/INDEX.md`, `docs/reports/report_p8_2a_art1.md`, `docs/reports_archive/report_era5a.md`.
- **Contact sheets trực quan đã xuất & kiểm tra bằng mắt:**
  - Tổng hợp toàn bộ: **`exports/sheets/ALL_overview.png`** (`493` mục manifest, `986` PNG `1×`/`x4/`, `0` rỗng, còn đúng `26` khung đỏ `PLACEHOLDER`).
  - Sheet riêng từng Era 1–3: `exports/sheets/buildings_stone.png`, `exports/sheets/buildings_bronze.png`, `exports/sheets/buildings_iron.png` (sắc nét, không cắt mép, không lệch khung).
- **Kết quả lệnh kiểm định cuối:**
  - `npm run lint` (`tsc --noEmit`): **PASS (`0` lỗi)**.
  - `npm test`: **`938 / 938` PASS trên `160` tệp** (`0` fail, `0` skipped, đã kiểm chứng roundtrip từng pixel PNG↔Matrix và `spriteExport.test.ts`).
  - `VITE_ERA_ADVANCE=true npm run build`: **PASS**.
  - `npm run clean && npm run build`: **PASS (`ERA_ADVANCE_ENABLED = false`)** — `dist/` gồm **`33` tệp / `1,831,626 B`** (`+14,801 B` so với trước), **`0` tệp** từ `art_src/` hoặc `exports/`.

---

## 7. RỦI RO CÒN LẠI & CHECKLIST TEST TAY TRÊN CHROME THẬT

- **Rủi ro / Việc nối tiếp:**
  - `10` slot Batch 1 hiện dùng stage thi công `_c0.._c3` của sprite cũ và `line_hearth` Bronze/Iron thiếu `_c0.._c3` (sẽ xử lý ở `P8.2c` khi sinh stage từ `BATCH1_SPRITE_DATA`).
  - Bản Chrome thật chưa được chạy tay cho chuỗi tính năng `Stage 5C-1 → P8.2b`.
- **Checklist kiểm tra thủ công trên Chrome (`>= 116`) với bản QA `VITE_ERA_ADVANCE=true npm run build`:**
  1. Mở map ở Stone Age: kiểm tra `Kho Lương Sàn` (`line_provisions` Lv.1–5, `2×2`) trên cả giao diện **Sáng** và **Tối**, cả pha **Ban ngày (`Morning`)** lẫn **Ban đêm (`Night` P8.1)** — xác nhận sắc nét, không viền thừa hay lệch ô.
  2. Chuyển sang Bronze Age & nâng `line_provisions / line_dwelling / line_wisdom / line_hearth / line_monument` lên `Lv.6+`: kiểm tra đủ `5` sprite gạch bùn Cận Đông mới trên bản đồ, danh sách công trình, chi tiết công trình (`SkinBand` preview tabs) và `MapLightingOverlay` ban đêm quanh `line_dwelling` / `line_hearth` / `line_monument`.
  3. Chuyển sang Iron Age & kiểm tra đủ `6` sprite đá xám / sắt mới (`5` dòng gốc lên `Lv.11+` + `line_survey` lên `Lv.6+`) ở cả chế độ **Always Day** và **24m Sky Clock** (`Evening`/`Night`), kiểm tra không bị cắt nét khi zoom/pan.
  4. Mở chế độ Web Preview `#sprites` (`SpriteGallery`): xác nhận tất cả `23` slot Era 1–3 gắn nhãn `Final Art` / `Reused`, tổng placeholder hiển thị đúng **`26`** (`Classical 12 + Medieval 14`).
