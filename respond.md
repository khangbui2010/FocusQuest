PHASE 8.5 — Sprite nhô lên (OVERFLOW) + Stone Age Stardew

> **Trạng thái:** Hoàn tất toàn bộ **Chặng 0 → Chặng C + Kiểm định cuối** trên snapshot hiện tại. **Không chỉnh sửa** mã/test/tài liệu Đường (`P7.9` / `P7.9b` / `P7.9c-DESIGN`), không chỉnh sửa `DurationPresetChips.tsx` pre-existing, và bảo toàn `100%` kinh tế, footprint, giới hạn xây dựng, schema **`v12`** (`fq_civilization: v7`), `ERA_ADVANCE_ENABLED = false`.

---

## 1. Xác nhận Snapshot Chặng 0 & Phạm vi Giữ Nguyên

| Hạng mục | Thực tế trên đĩa lúc Chặng 0 → Kết thúc P8.5 |
|---|---|
| **Schema & Cờ Era** | `CURRENT_SCHEMA_VERSION = 12` (`v12_pathEraStyleSchema.ts`, `fq_civilization: v7`), `ERA_ADVANCE_ENABLED = false` mặc định. |
| **Trạng thái `P7.9` / `P7.9c-DESIGN`** | Đường `4-bit` (`P7.9`) và `P7.9b` đang nằm trên đĩa; `P7.9c-DESIGN` (`docs/design_path_rail.md`) giữ nguyên trạng thái chờ duyệt 6 điểm quyết (`P7.9d` chưa chạy). **Không chạm vào bất kỳ tệp Đường nào.** |
| **Gói Pilot gốc (`focusquest_stone_stardew_pilot.zip`)** | Giải nén nguyên vẹn vào `art_src/stone_stardew/` (`5` PNG 1× + `x4/` + `palette_v2_stone_pilot.json` + `README.md` + `footprint_overlay.png`). |
| **Tệp di sản & cân bằng** | Giữ nguyên byte-for-byte `STONE_AGE_SPRITE_DATA`, `BRONZE_AGE_SPRITE_DATA`, `IRON_AGE_SPRITE_DATA`, dân làng, nền địa hình, và `10/10` chặng `simulatePacing.ts`. |

---

## 2. Những Thay Đổi Đã Triển Khai

### 2.1. Hợp đồng Neo Đáy + Nhô Lên (`OVERFLOW`), `BUILDING_PALETTE_V2` & Converter (`Chặng A–B`)
- **Hợp đồng & Bảng màu V2 (`src/ui/components/civilization/spriteData.ts`, `PixelSprite.tsx`):**
  - Mở rộng `PixelSpriteMatrix` với `overflowTop?: number` (`0 <= overflowTop <= 32`, `MAX_SPRITE_OVERFLOW_TOP = 32`) và `palette?: 'tiny_town' | 'v2'`; xác thực chặt `width === footprint.width * 16` và `height === footprint.height * 16 + overflowTop`.
  - Tạo **`BUILDING_PALETTE_V2`** (`64` ký tự): bảo toàn nguyên vẹn `26` hex `TINY_TOWN_PALETTE` (chuyển ký tự `'S'` `#5a6988` của Tiny Town sang **`'Z'`** trong V2), dành riêng **`'S'`** cho bóng đổ đất chuẩn **`rgba(34, 60, 26, 0.352941)` (`RGBA(34, 60, 26, 90)`)**, và bổ sung **`37`** hex ấm từ `art_src/stone_stardew/palette_v2_stone_pilot.json`.
- **Chuyển đổi lossless `5` Sprite Stone Age Stardew (`tools/png-to-matrix.ts` → `src/ui/components/civilization/stoneStardewSpriteData.ts`):**
  - Thực thi `npx tsx tools/png-to-matrix.ts --stone-stardew`: cả `5` PNG chuyển đổi đạt **`0` pixel lượng tử hóa (`quantized = 0`)**:
    1. `stone_line_dwelling_l1_5` (`line_dwelling:STONE`): `48×64`, footprint `3×3`, `overflowTop = 16`, `generated`.
    2. `stone_line_provisions_l1_5` (`line_provisions:STONE`): `32×48`, footprint `2×2`, `overflowTop = 16`, `generated`.
    3. `stone_line_wisdom_l1_5` (`line_wisdom:STONE`): `32×56`, footprint `2×2`, `overflowTop = 24`, `generated`.
    4. `stone_line_hearth_l1_5` (`line_hearth:STONE`): `16×16`, footprint `1×1`, `overflowTop = 0`, `instant` (`0s`).
    5. `stone_line_monument_l1_5` (`line_monument:STONE`): `16×32`, footprint `1×1`, `overflowTop = 16`, `generated`.
- **Toán học Render & Bộ sinh Thi công Full-Height (`buildingRenderMath.ts`, `constructionGenerator.ts`):**
  - `computeBuildingRenderRect` neo sát đáy sprite với đáy footprint (`spriteTopPx = footprintTopPx + footprintHeightPx - spriteHeightPx`) để phần mái nhô lên hướng Bắc ở mọi zoom `100% / 112.5% / 150%`.
  - `constructionGenerator.ts` sinh đủ 4 giai đoạn `_c0.._c3` ở chiều cao đầy đủ (`footprint.height * 16 + overflowTop`), đặt nền/cọc giàn giáo trên phần footprint và mở dần lớp kiến trúc lên đỉnh mái (hỗ trợ cả V2 và Tiny Town). `listBandConstructionDescriptors()` hiện gồm **`41` `generated` / `7` `hand_drawn` / `1` `instant`** (`49` Band Slots).

### 2.2. Tích hợp Bản đồ, Y-Sort Thống nhất, Hit-Testing Pixel, Ánh sáng & UI (`Chặng C`)
- **Registry, Y-Sort & Pixel Hit-Testing (`spriteRegistry.ts`, `MapGridView.tsx`, `MapLightingOverlay.tsx`, `ExpansionRevealOverlay.tsx`):**
  - Gắn `STONE_STARDEW_SPRITE_DATA` ưu tiên vào `lookupRawSpriteMatrix` & cập nhật `UNIFIED_LINE_SPRITE_BANDS` (`line_dwelling`, `line_wisdom`, `line_hearth`, `line_monument`, `line_provisions` Band `STONE`).
  - `MapGridView.tsx` bỏ lớp `z-[11]` cô lập trên `map-villagers-layer` (dùng `contents pointer-events-none`) để **công trình + dân làng Y-sort chung trong `map-shake-layer`** bằng `computeYSortZIndex` (nâng overlay phủ lên `z-[800]` lighting, `z-[850]` clearing, `z-[900..950]` ghosts/previews, `z-[960]` reveal).
  - Thêm `hitTestBuildingAtMapPixel`: ở chế độ inspect bình thường, click lên phần mái nhô lên bằng pixel đục vẫn chọn đúng công trình (bỏ qua `.` và bóng `S` của Palette V2, ưu tiên công trình zIndex cao nhất phía trước); khi mở Build / Path / Expansion mode, công trình bật `pointer-events-none` xuyên thẳng xuống lưới bản đồ.
- **Neo Ánh sáng Pixel (`buildingTypes.ts`, `buildingCatalog.ts`, `buildingLights.ts`):**
  - Thêm `anchorPx` + `minLevel` + `maxAnchorLevel` trên `BuildingLightSourceSpec`: cập nhật `line_dwelling` (`{x:25, y:53, overflowTopPx:16}` tại cửa hang), `line_hearth` (`{x:8, y:8, overflowTopPx:0}`), bổ sung đèn lồng mặt tiền cho **`line_wisdom`** (`{x:17, y:41, overflowTopPx:24}`, `activeFromPhase: 'evening'`), và đặt `minLevel: 6` cho **`line_monument`** (tắt đèn ở Stone Age `Lv.1–5`, sáng lại từ Bronze `Lv.6+`).
- **Tỉ lệ Đồng bộ & SpriteGallery (`FocusSceneArea.tsx`, `HorizontalBuildBar.tsx`, `BuildingDetailsModal.tsx`, `SpriteGallery.tsx`):**
  - Cập nhật `FocusSceneArea` và `HorizontalBuildBar` tính kích thước theo đúng tỉ lệ `width : height` neo đáy (giữ nguyên tỉ lệ `36px` đã có ở `BuildingDetailsModal`); bổ sung swatch **`gallery-palette-v2`**, dải đối chiếu tỉ lệ **`gallery-stone-stardew-scale`** (cùng dân `16×16` ở `2×` kèm viền footprint nét đứt), và nhãn `Stardew V2` + `+ov top` trên `SpriteGallery.tsx`.
- **Tài liệu & Xoay vòng Báo cáo (`docs/WORKFLOW.md`):**
  - Tạo [`docs/ART_DIRECTION.md`](./docs/ART_DIRECTION.md); cập nhật `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/QA_ERA_ADVANCE.md` (Ca 11), `docs/test_inventory.md`, `docs/ERA_ASSET_PLAN.md`; xoay vòng `/respond.md` (`P7.9c-DESIGN`) → `docs/reports/report_p7_9c_design.md` và `report_p611_p78a_p81b_focus_preset.md` → `docs/reports_archive/` (#82, giữ đúng `6` tệp trong `docs/reports/`).

---

## 3. Kiểm Định Toàn Hệ Thống

| Lệnh kiểm định | Kết quả thực đo | Ghi chú |
|---|---|---|
| **`npm run export:sprites`** | **`EXIT 0`** (`2,185 ms`) | **`591`** entries, **`1,182`** PNGs (`0` zero-pixel), `26` placeholders (`12` Classical, `14` Medieval), `41` generated bands (`96` frames) + `100` manual frames, `focusquest_sprites.zip` (`1,151,543 B`, `1,200` entries). |
| **`npm run lint` (`tsc --noEmit`)** | **`0` lỗi P8.5** (`EXIT 1` do nền cũ) | Toàn bộ mã/test/tool P8.5 **`0` lỗi**. Chỉ còn `5` lỗi `TS2345` **pre-existing** tại tệp chết `src/ui/components/DurationPresetChips.tsx:33,61,91,122,125` (sót từ `P4.x`, giữ nguyên ngoài phạm vi P8.5). |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS`** (`1,826` modules, `1.08s`) | Build QA với công tắc Era bật thành công. |
| **`npm run clean && npm run build`** | **`PASS`** (`33` tệp, **`1,983,269 B`**) | Build Production mặc định **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev code / `art_src/` / `exports/`. |
| **`npm test`** | **`996 / 997 PASS`** (`173` tệp, `80,991 ms`) | **`+8`** ca mới trong `__tests__/ui/stardewOverflowP85.test.ts` + toàn bộ `10` tệp test đồng bộ + mọi guard `dist/` đều **PASS**. Duy nhất `1` fail **pre-existing** tại `i18nStaticGuard.test.ts:104` trên `DurationPresetChips.tsx`. |
| **`npx tsx scripts/simulatePacing.ts`** | **`EXIT 0`** (`10/10` Era **`+0.0%`**) | `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d` (`357d` tổng), giữ nguyên 100% kinh tế & nhịp. |
