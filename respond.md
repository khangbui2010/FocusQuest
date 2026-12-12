PHASE 8.7 — Tích hợp 10 sprite Iron Age Stardew V2 (ART-6)

> **Trạng thái:** Hoàn tất trọn vẹn việc nâng cấp toàn bộ **`10` slot công trình Band 3 (`IRON_AGE`)** sang phong cách **Oblique Top-Down Stardew V2 (`BUILDING_PALETTE_V2`, neo đáy `0 <= overflowTop <= 32`, `0` pixel lượng tử hóa, `0` pixel `#000000`)** đúng lịch sử thời Đồ Sắt (đá đẽo xám, gỗ sồi sẫm, mái ngói đá phiến, đai sắt tán đinh, lò rèn rực lửa, cầu dẫn nước vòm đá & bia cổ ngữ; `0` cẩm thạch trắng Hy–La). Bảo toàn **`100%`** ma trận di sản (`IRON_AGE_SPRITE_DATA`, `BATCH1_SPRITE_DATA`), **`42` placeholder Classical/Medieval/Renaissance**, kinh tế/pacing `10/10`, Storage Schema **`v13` (`fq_civilization: v8`)**, và **`ERA_ADVANCE_ENABLED = false`** trong `dist/`.

---

## 1. Tổng hợp Thực hiện theo Từng Mảng

| Mảng | Thay đổi chính đã cài đặt & kiểm chứng | Tệp / Phạm vi chính |
|---|---|---|
| **Nguồn PNG & Chuyển đổi Ma trận V2 (`0` Quantized)** | Sinh bộ `10` PNG Iron Age Stardew V2 tại `art_src/iron_stardew/sprites/*.png` (`+ x4/` + `comparison.png`); tổng quát hóa `tools/png-to-matrix.ts` (`StardewSlotSpec`, `IRON_STARDEW_SLOT_SPECS`, cờ `--iron-stardew`) sinh lossless **`IRON_STARDEW_SPRITE_DATA`** (`0` pixel lượng tử hóa, `0` pixel `#000000`, `S` bóng đổ `RGBA(34,60,26,90)`): `iron_line_provisions_l11_15` (`32×48`, `ov=16`), `iron_line_dwelling_l11_15` (`48×64`, `ov=16`), `iron_line_wisdom_l11_15` (`32×56`, `ov=24`), `iron_line_hearth_l11_15` (`16×24`, `ov=8`), `iron_line_monument_l11_15` (`16×32`, `ov=16`), `iron_line_survey_l6_10` (`32×64`, `ov=16`), `iron_line_workshop_l6_10` (`48×48`, `ov=16`), `iron_line_council_l2` (`64×64`, `ov=16`), `iron_line_aqueduct_l1_5` (`48×48`, `ov=16`), `iron_line_guildhouse_l1_5` (`48×64`, `ov=16`) | `tools/{generate-iron-stardew,png-to-matrix}.ts`, `art_src/iron_stardew/*`, `src/ui/components/civilization/ironStardewSpriteData.ts` |
| **Registry, Thi công Full-Height & Tương thích ngược** | Ưu tiên `IRON_STARDEW_SPRITE_DATA` trong `lookupRawSpriteMatrix` trước `BATCH1_SPRITE_DATA`; chuyển `line_workshop`/`line_council`/`line_aqueduct`/`line_guildhouse` Band `IRON` sang `iron_line_*` với `constructionMode: 'generated'` (`65` Band Slots = **`61 generated / 3 hand_drawn / 1 instant`**, mỗi sprite sinh đủ `4` stage `_c0.._c3` đơn điệu tăng dần, `stage0TopOpaque === 0`); giữ nguyên `IRON_AGE_SPRITE_DATA` (`10` sprite cũ) & `BATCH1_SPRITE_DATA` cho fallback/tương thích ngược và **`42` placeholder Era 4–6** | `src/ui/components/civilization/spriteRegistry.ts` |
| **Tâm Ánh Sáng Ban Đêm (`anchorsByLevel`)** | Mở rộng `BuildingLightSourceSpec.anchorsByLevel` và hàm giải quyết tâm đèn `resolveLightSourceWorldPosition` (ưu tiên dải cấp `[minLevel..maxLevel]` trước `anchorPx` mặc định); đặt `6` tâm sáng khớp pixel phát sáng (`#fff3b0`/`#ffc84a`) cho Iron V2: `line_dwelling` (`{24, 52, ov=16}`), `line_wisdom` (`{11, 43, ov=24}`), `line_hearth` (`{8, 17, ov=8}`), `line_monument` (`{12, 14, ov=16}`), `line_workshop` (`{19, 35, ov=16}`), `line_guildhouse` (`{16, 48, ov=16}`) | `src/core/civilization/{buildingTypes,buildingCatalog}.ts`, `src/core/visuals/buildingLights.ts` |
| **SpriteGallery, Bộ Xuất Sprite & Tài liệu** | Gắn nhãn `Stardew V2` + thêm dải so tỷ lệ dân/nhà `gallery-iron-stardew-scale` trong `SpriteGallery.tsx`; sửa phân loại `export-sprites.ts` & `registryBridge.ts` phân biệt chính xác `stoneStardewSpriteData.ts` vs `ironStardewSpriteData.ts` (`686` entries / `1,372` PNGs / `0` zero-pixel / ZIP `1,388,982 B`); xóa thư mục đính kèm tạm `public/assets/aistudio/` khỏi gói runtime; xoay vòng báo cáo `docs/WORKFLOW.md` (`respond.md` P7.6 → `docs/reports/report_p7_6_renaissance.md`, lưu trữ `report_p7_8b_fix2.md` → `docs/reports_archive/` #85) và đồng bộ `PROJECT_STATUS.md`, `ROADMAP.md`, `ART_DIRECTION.md`, `ERA_ASSET_PLAN.md`, `MILESTONE_DIGEST.md`, `test_inventory.md`, `INDEX.md` | `src/ui/components/civilization/SpriteGallery.tsx`, `tools/{export-sprites,lib/registryBridge}.ts`, `docs/*`, `PROJECT_STATUS.md` |
| **Kiểm thử Tự động (`+6` ca mới)** | Tạo `__tests__/ui/ironStardewP87.test.ts` (`+5` ca bao phủ converter V2, registry/placeholders/cờ Era, 4 stage thi công, 6 tâm sáng pixel ban đêm, và Y-sort/hit-testing/UI SSR `MapGridView`/`FocusSceneArea`/`HorizontalBuildBar`/`BuildingDetailsModal`/`SpriteGallery`); mở rộng `buildingLights.test.ts` (`+1` ca `anchorsByLevel`); cập nhật `constructionGenerator.test.ts` & `spriteExport.test.ts` (`61` generated bands, `686` entries) | `__tests__/{core/buildingLights,ui/ironStardewP87,ui/constructionGenerator,integration/spriteExport}.test.ts` |

---

## 2. Kết quả Kiểm định Thực đo

| Lệnh kiểm tra | Kết quả thực đo | Ghi chú |
|---|---|---|
| **`npm run lint`** (`tsc --noEmit`) | **`PASS` (`0` lỗi)** | Toàn repo, `tools/`, `scripts/`, `__tests__/` sạch lỗi TypeScript |
| **`npm run export:sprites`** | **`EXIT 0`** | **`686`** entries, **`1,372`** PNGs (`0` zero-pixel), `61` generated bands (`112` frames) + `100` manual frames, `42` placeholders, ZIP `1,388,982 B` |
| **`npx tsx scripts/simulatePacing.ts`** | **`EXIT 0` (`10/10` Era PASS)** | Không đổi kinh tế/nhịp (`4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d`, `+0.0%` sai lệch) |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS` (`791ms`)** | `1,828` modules transformed cho bản QA |
| **`npm run clean && npm run build`** | **`PASS` (`33` tệp / `2,081,979 B`)** | **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev code / `art_src/` / `exports/` / `assets/aistudio/` |
| **`npm test`** (`__tests__/{background,core,storage,integration,ui}/*.test.ts`) | **`1,017 / 1,017 PASS` (`0` FAIL)** trên **`177`** tệp (`92.72s`) | `1,013` `test(` tĩnh + `+4` `lifecycleRecovery`; bao gồm mọi guard `dist/`, `i18nStaticGuard`, `pathRailRules`, `stardewOverflowP85`, `ironStardewP87` |

---

## 3. Ghi chú Nghiệm thu & Bàn giao

- **Kiểm thử Chrome thật (`>= 116`):** Nạp thư mục `dist/` (hoặc build `VITE_ERA_ADVANCE=true npm run build`), mở `#sprites` kiểm tra dải **`gallery-iron-stardew-scale`** (`10` công trình Thời Đồ Sắt đứng cạnh dân `metallurgist` theo đúng tỷ lệ `2×`) và kiểm thử bản đồ ở Era 3 (`IRON_AGE`) ban ngày lẫn ban đêm (`20:00–04:00`) để đối chiếu hình ảnh `6` nguồn sáng trên mái/lò/cửa sổ và Y-sort khi dân đi sau mái nhà.
