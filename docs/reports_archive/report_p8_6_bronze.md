PHASE 8.6 — Bronze Age sprites (ART-5)

> **Trạng thái:** Đã tích hợp trọn vẹn **`8/8` sprite Bronze Age phong cách Stardew V2 đúng lịch sử thời Đồ Đồng (Lưỡng Hà + Ai Cập)** lên snapshot hiện tại, giữ nguyên `0` thay đổi đối với footprint, kinh tế, giới hạn xây, cổng Era / nhịp `PACE-2b`, Storage Schema **`v13` (`fq_civilization: v8`)**, nội dung Era 6 (`P7.6`), và **`ERA_ADVANCE_ENABLED = false`** mặc định trong `dist/`.

---

## 1. Chặng 0 & Kiểm toán Nguồn Chuẩn

| Hạng mục | Kết quả thực tế | Tệp / Phạm vi |
|---|---|---|
| **Dọn nền `public/assets/aistudio/`** | Đã di dời trọn `10` tệp đính kèm (`8` PNG sprite + `preview.png` + `bronze_matrices.md`) khỏi `public/assets/aistudio/` và xóa thư mục tạm để bảo toàn `musicPackaging` & bundle sạch (`0 B` rác vào `dist/`). | `art_src/bronze_stardew/{bronze_matrices.md,preview.png,sprites/*.png}` |
| **Đối soát `bronze_matrices.md` vs `*.png`** | Đối soát cả hai nguồn qua script chuyển đổi & test roundtrip RGBA: **`8/8` tệp PNG khớp `0` pixel khác biệt** so với `bronze_matrices.md`, và **`0` pixel lượng tử hóa (`outOfPaletteCount = 0`)**. | `tools/png-to-matrix.ts` (`--bronze-stardew`), `__tests__/ui/bronzeStardewP86.test.ts` |
| **Mở rộng `BUILDING_PALETTE_V2`** | Bảo toàn toàn bộ `26` màu `TINY_TOWN_PALETTE` (`S → Z`), bóng `S` (`RGBA(34, 60, 26, 90)`), `37` màu Stone Pilot, và bổ sung **`3` màu Bronze** (`BRONZE_V2_EXTRA_PALETTE`: `'#': '#55302a'`, `'$': '#966e46'`, `'%': '#beb8ae'`) → **`67` entries** không trùng hex. | `src/ui/components/civilization/spriteData.ts` |

---

## 2. Tích hợp Hệ thống, Ánh sáng Đa Điểm & Bản địa hóa

| Mảng | Thay đổi đã cài đặt & kiểm chứng | Tệp chính |
|---|---|---|
| **`BRONZE_STARDEW_SPRITE_DATA` (`8` sprite V2)** | Sinh `bronze_line_provisions_l6_10` (`32×48`, `ov=16`), `bronze_line_dwelling_l6_10` (`48×64`, `ov=16`), `bronze_line_wisdom_l6_10` (`32×48`, `ov=16`), `bronze_line_hearth_l6_10` (`16×24`, `ov=8`), `bronze_line_monument_l6_10` (`16×32`, `ov=16`), `bronze_line_survey_l1_5` (`32×64`, `ov=16`), `bronze_line_workshop_l1_5` (`48×48`, `ov=16`), `bronze_line_council_l1` (`64×72`, `ov=24`). Toàn bộ dict di sản (`STONE_AGE`, `STONE_STARDEW`, `BRONZE_AGE`, `BRONZE_CONSTRUCTION`, `IRON_AGE`, `IRON_CONSTRUCTION`, `BATCH1`) được giữ nguyên hoàn toàn. | `src/ui/components/civilization/bronzeStardewSpriteData.ts` |
| **Registry & Sinh khung thi công (`60 / 4 / 1`)** | Nối cả `8` Bronze Band trong `UNIFIED_LINE_SPRITE_BANDS` sang `BRONZE_STARDEW_SPRITE_DATA` và chuyển toàn bộ sang `constructionMode: 'generated'` → **`65` Band Slots = `60` `generated` / `4` `hand_drawn` (Iron) / `1` `instant` (`line_hearth:STONE`)**. | `src/ui/components/civilization/spriteRegistry.ts`, `tools/lib/registryBridge.ts`, `tools/export-sprites.ts` |
| **Ánh sáng Đêm Đa Điểm (`bandAnchors`)** | Hỗ trợ `maxLevel?` và `bandAnchors?` nhiều anchor trong `BuildingLightSource`, `resolveActiveBuildingLights`, & `MapLightingOverlay`: đặt **2 chậu lửa cổng** `{22,29}` & `{41,29}` (`ov=24`) cho `line_council` Lv.1 (`minLevel: 1, maxLevel: 1`), đặt anchor Bronze cho `line_dwelling` (`{15,54,ov:16}`), `line_wisdom` (`{15,40,ov:16}`), `line_hearth` (`{8,20,ov:8}`), `line_workshop` (`{35,42,ov:16}`), và nâng `line_monument.lightSource.minLevel` lên **`11`** để Bia Đá Chữ Hình Nêm giữ tối tự nhiên ban đêm. | `src/core/civilization/{buildingTypes,buildingCatalog}.ts`, `src/core/visuals/buildingLights.ts`, `src/ui/components/civilization/MapLightingOverlay.tsx` |
| **Tên Lịch Sử EN/VI, Gallery & Export** | Cập nhật tên & mô tả lịch sử EN/VI cho cả `8` công trình Bronze (gồm `line_survey` *Mesopotamian Archive / Viện Khế Ước Đất Sét*, `line_workshop` *Bronze Foundry Yard / Xưởng Đúc & Gốm Đồng*, `line_council` *Citadel Council Hall / Điện Hội Đồng Thành Quách*, giữ **`1,414` khóa `100%` parity**); thêm `data-testid="gallery-bronze-stardew-scale"` trên `SpriteGallery`; xuất **`684` entries (`1,368` PNGs, `0` zero-pixel, `42` placeholders)**. | `src/i18n/locales/{en,vi}.ts`, `src/ui/components/civilization/SpriteGallery.tsx`, `exports/sprites/` |

---

## 3. Kết quả Kiểm định & Xoay vòng Tài liệu (`WORKFLOW.md`)

| Lệnh / Hạng mục kiểm tra | Kết quả thực đo | Ghi chú |
|---|---|---|
| **`npm run lint`** (`tsc --noEmit`) | **`PASS` (`0` lỗi)** | Sạch toàn `src/`, `tools/`, `scripts/`, `__tests__/` |
| **Targeted P8.6 tests (`10` tệp)** | **`41 / 41 PASS`** | `bronzeStardewP86` (`7`) + `9` tệp liên quan (`buildingLights`, `stardewOverflowP85`, `constructionGenerator`, `spriteExport`, `eraAssets5g2`, `era3bUnifiedUi`, `eraAdvanceUi5c2c3`, `bronzeBuildingsUi5c2c1`, `bronzeVillagersUi5c2c2`) |
| **`npm test`** (`__tests__/{background,core,storage,integration,ui}/*.test.ts`) | **`1,018 / 1,018 PASS` (`0` FAIL)** trên **`177`** tệp | `1,014` `test(` tĩnh + `+4` `lifecycleRecovery` (`87,321 ms`); `i18nStaticGuard` `1,414 / 1,414` parity |
| **`npx tsx scripts/simulatePacing.ts`** | **`EXIT 0` (`10/10` Era PASS `+0.0%`)** | Kinh tế & nhịp `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d` giữ nguyên tuyệt đối |
| **`npx tsx tools/export-sprites.ts`** | **`PASS`** | `684` entries / `1,368` PNGs / `0` empty / `42` placeholders / zip `1,369,871 B` |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS` (`946 ms`)** | `1,828` modules transformed |
| **`npm run clean && npm run build`** | **`PASS` (`33` tệp / `2,078,545 B`, `972 ms`)** | **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev / `art_src/` / `exports/` |
| **Xoay vòng & Tài liệu (`docs/WORKFLOW.md`)** | **Hoàn tất** | Chuyển `/respond.md` (`P7.6`) → `docs/reports/report_p7_6_era6.md`, lưu trữ `report_p7_8b_fix2.md` → `docs/reports_archive/` (#85, giữ đúng `6` báo cáo tại `docs/reports/`); cập nhật `ART_DIRECTION.md`, `ERA_ASSET_PLAN.md`, `PROJECT_STATUS.md`, `ROADMAP.md`, `MILESTONE_DIGEST.md`, `test_inventory.md`, `QA_ERA_ADVANCE.md` (Ca 13), `INDEX.md` |

---

## 4. Checklist Kiểm tay trên Chrome Thật (`docs/QA_ERA_ADVANCE.md` — Ca 13)

- **Chưa có runtime Chrome thật trên môi trường tự động:** Chủ dự án cần load `dist/` (`VITE_ERA_ADVANCE=true npm run build` hoặc Dev Preview) trên Chrome `>= 116` để kiểm:
  1. Trang `#sprites` mục `gallery-bronze-stardew-scale` & Palette V2 (`67` màu) sắc nét, cùng tỷ lệ với dân `16×16`.
  2. Đặt `8` công trình Bronze trên bản đồ ở zoom `100% / 113% / 150%`, sát biên Bắc `y=0`, Y-sort qua lại với dân làng & hit-test phần nhô lên (`ov=8/16/24`) xuyên bóng `S`.
  3. Chế độ đêm `Dusk` / `Night`: `Citadel Council Hall` Lv.1 sáng đồng thời **2 chậu lửa**, các công trình có đèn (`Kiln`, `Foundry Yard`, `Edubba`, `Courtyard House`) sáng đúng điểm, và `Cuneiform Limestone Stele` (`line_monument` Lv.6..10) giữ tối tự nhiên.
  4. Khung thi công `_c0.._c3` đầy đủ chiều cao overflow, tên lịch sử EN/VI, `BuildingDetailsModal` (`32×36` không méo) và `FocusSceneArea` (`48×64` / `48×96`).
