PHASE 8.8 — Classical Age sprites (ART-7)

> **Trạng thái:** Đã tích hợp trọn vẹn **`12/12` sprite Classical Age (Era 4, Hy Lạp–La Mã) phong cách Stardew V2 đúng lịch sử** lên nền `P8.9` (`schema v14 / fq_civilization v9`), giữ nguyên `0` thay đổi đối với gameplay, kinh tế, vòng đời dân `P6.12`, `line_dwelling crew = 1`, footprint, nhịp `PACE-2b`, và **`ERA_ADVANCE_ENABLED = false`** mặc định trong `dist/`.

---

## 1. Chặng 0 & Kiểm toán Nguồn Chuẩn (`0` Tự Vẽ)

| Hạng mục | Kết quả thực tế | Tệp / Phạm vi |
|---|---|---|
| **Dọn nền & Lưu trữ nguồn chuẩn** | Đã lưu trọn bộ **`12` PNG + `classical_matrices.md` + `comparison.png`** vào `art_src/classical_stardew/` và xóa sạch `public/assets/aistudio/` (`0 B` rác vào `dist/`). Không sử dụng bất kỳ bộ sinh sprite tự vẽ nào. | `art_src/classical_stardew/{classical_matrices.md,comparison.png,sprites/*.png}` |
| **Đối soát `classical_matrices.md` vs `*.png` vs Game** | Chuyển đổi qua `tools/png-to-matrix.ts --classical-stardew`: **`12/12` sprite có `0` pixel lượng tử hóa (`outOfPaletteCount = 0`)** và khớp **`100%` SHA-256 RGBA** giữa `classical_matrices.md`, `CLASSICAL_STARDEW_SPRITE_DATA`, và tệp PNG đính kèm. | `tools/png-to-matrix.ts`, `__tests__/ui/classicalStardewP88.test.ts` |
| **Mở rộng `BUILDING_PALETTE_V2` (`73 → 82`)** | Bảo toàn toàn bộ `26` màu Tiny Town (`S → Z`), bóng `S` (`RGBA(34, 60, 26, 90)`), `37` Stone, `3` Bronze, `6` Iron, và bổ sung **`9` màu Classical** (`CLASSICAL_V2_EXTRA_PALETTE`: `'(': '#3c2822'`, `')': '#46342c'`, `'+': '#6e2e26'`, `'-': '#963428'`, `'/': '#968260'`, `':': '#be4634'`, `'<': '#c85438'`, `'>': '#ec7850'`, `'?': '#ece4d0'`) → **`82` entries** không trùng hex. | `src/ui/components/civilization/spriteData.ts` |

---

## 2. Danh Sách 12 Sprite Classical V2 & SHA-256 RGBA Đã Kiểm Chứng

| # | `spriteId` (`CLASSICAL_STARDEW_SPRITE_DATA`) | `width×height` | `overflowTop` | SHA-256 RGBA (`width×height×4` bytes) |
|---:|---|---:|---:|---|
| 1 | `classical_line_provisions_l16_22` | `32×40` | `8` | `c5874e3555fd5ffcd26c454c92ddbae75b51172d22d16f3c26cee4e8e562c5af` |
| 2 | `classical_line_dwelling_l16_22` | `48×64` | `16` | `2b1b80efdbf8736207539dc3d7753a6d05ffdd391c53b4e0dd0aed22aa747a5d` |
| 3 | `classical_line_wisdom_l16_22` | `32×48` | `16` | `f5d9485d2899d72b96ec390e252e3fcf38d398293b9fbc51e64601250545dd09` |
| 4 | `classical_line_hearth_l16_22` | `16×24` | `8` | `db3c04994932893b5f909c4e6510334656df902de2fb82b2dcdd3c8302010656` |
| 5 | `classical_line_monument_l16_22` | `16×48` | `32` | `221fcba0e87e5da59826a08650561b05714b8f0ca6e3fd98bf1a667ca5248d4e` |
| 6 | `classical_line_survey_l11_17` | `32×72` | `24` | `4165e2623d6c294a8d81aae45695a721f6f831b79dca3d018d8b3b19dda2ef58` |
| 7 | `classical_line_workshop_l11_17` | `48×40` | `8` | `8690889ad43c00da6ba08176bbb1b00e02bd04e51f37c67df8caaf314e34330f` |
| 8 | `classical_line_aqueduct_l6_12` | `48×56` | `24` | `7efd2335e5b1b46ac841de62e5c730027b6314c7d27d1c1453dbbb492d77cf0f` |
| 9 | `classical_line_guildhouse_l6_12` | `48×64` | `16` | `8e3b75f290ebfd176ab1e5c7b6d775a6815015c51ecafa8a81ed616dbfeab3d3` |
| 10 | `classical_line_academy_l1_7` | `48×40` | `8` | `fdf4a17c550fa592f19e9c5c60586ae384825a68376cd03c4a0661a66ce38f87` |
| 11 | `classical_line_amphitheater_l1_7` | `32×56` | `8` | `abe45390c5a560d7311dad0bc021055923ea0cc09dd15933d3450683bf2fe4ae` |
| 12 | `classical_line_council_l3` | `64×72` | `24` | `68d5f0f4d55cc93347ed2ac4bdf0a05f13d5964d8b5ef9d352eb7e27d1f0e323` |

---

## 3. Ánh Sáng Đêm (`5` Sáng / `7` Tối), Registry & Tên Lịch Sử EN/VI

| Mảng | Chi tiết cài đặt | Tệp chính |
|---|---|---|
| **Registry & Thi công (`30` placeholders còn lại)** | Nối `12/12` Band `CLASSICAL` trong `UNIFIED_LINE_SPRITE_BANDS` sang `CLASSICAL_STARDEW_SPRITE_DATA` với `constructionMode: 'generated'` → **`65` Band Slots = `64` `generated` / `0` `hand_drawn` / `1` `instant`**; `PLACEHOLDER_BUILDING_SKINS` giảm **`42 → 30`** (`CLASSICAL: 0`, `MEDIEVAL: 14`, `RENAISSANCE: 16`). Toàn bộ dict Stone/Bronze/Iron & di sản giữ nguyên SHA-256. | `src/ui/components/civilization/{classicalStardewSpriteData,spriteRegistry}.ts`, `tools/lib/registryBridge.ts` |
| **`5` Slot Classical Sáng Đêm** | `line_hearth` (`Lv.16`, `{8, 8, ov:8}`, `r=12/16 × scaleWithLevel`), `line_survey` Pharos (`minLevel: 11, maxLevel: 17`, `{15, 7, ov:24}`, `r=20/16 = 1.25` lớn nhất Era 4), `line_workshop` (`Lv.11`, `{37, 33, ov:8}`, `r=14/16 × scaleWithLevel`), `line_dwelling` (`Lv.16`, `{24, 58, ov:16}`, `r=8/16 × scaleWithLevel`, `requiresResidents`), `line_council` Lv.3 (`maxLevel: 3`, chậu lửa đôi `{17, 63, ov:24}` & `{48, 63, ov:24}`, `r=8/16`). | `src/core/civilization/buildingCatalog.ts`, `src/core/visuals/buildingLights.ts` |
| **`7` Slot Classical Tối Tự Nhiên** | `line_provisions` (không đèn), `line_wisdom` (`excludedLevelRanges: [16..22]`), `line_monument` (`excludedLevelRanges: [16..22]`), `line_aqueduct` (không đèn), `line_guildhouse` (`excludedLevelRanges: [6..12]`), `line_amphitheater` (`minLevel: 8`), `line_academy` (`minLevel: 8`). | `src/core/civilization/buildingCatalog.ts` |
| **Tên Lịch Sử Hy–La EN/VI & Gallery** | Cập nhật tên & mô tả EN/VI cho cả `12` công trình Classical (*Classical Horreum / Kho Ngũ Cốc Horreum*, *Classical Villa / Biệt Thự Cổ Đại*, *Classical Great Library / Đại Thư Viện Cổ Đại*, *Classical Brazier Shrine / Đài Lửa Thiêng Cổ Đại*, *Classical Victory Column / Cột Chiến Thắng Cổ Đại*, *Classical Pharos Beacon / Tháp Hải Đăng Cổ Đại*, *Classical Stone & Forge Yard / Xưởng Rèn & Đá Cổ Đại*, *Classical Curia / Nguyên Lão Viện Cổ Đại*, *Classical Grand Aqueduct / Đại Cầu Dẫn Nước Cổ Đại*, *Classical Forum Collegium / Đại Sảnh Diễn Đàn Cổ Đại*, *Classical Amphitheater / Đấu Trường Cổ*, *Classical Academy / Học Viện Cổ Điển*), sạch chữ `"Thương Hội"`/`"Hội Quán"`/`"đá phiến"`, giữ **`1,448`** khóa `100%` parity; thêm `data-testid="gallery-classical-stardew-scale"` trên `SpriteGallery`. | `src/i18n/locales/{en,vi}.ts`, `src/ui/components/civilization/SpriteGallery.tsx` |

---

## 4. Kết quả Kiểm định & Xuất Asset

| Lệnh / Hạng mục kiểm tra | Kết quả thực đo | Ghi chú |
|---|---|---|
| **`npm run lint`** (`tsc --noEmit`) | **`PASS` (`0` lỗi)** | Toàn repo + `tools/` + `scripts/` + `__tests__/` xanh sạch |
| **`npm test`** (`__tests__/{background,core,storage,integration,ui}/*.test.ts`) | **`1,047 / 1,047 PASS` (`0` FAIL)** trên **`184`** tệp | `1,043` `test(` tĩnh + `+4` `lifecycleRecovery`; thêm `classicalStardewP88.test.ts` (`+7`) + đồng bộ `5` tệp (`bronzeStardewP86`, `ironStardewP87`, `spriteBatch1Art2`, `constructionGenerator`, `buildingLights`) |
| **`npx tsx scripts/simulatePacing.ts`** | **`EXIT 0` (`10/10` Era PASS `+0.0%`)** | `RetireDip = 0%` trên cả 10 chặng |
| **`npx tsx tools/export-sprites.ts`** | **`PASS`** | **`728` entries / `1,456` PNGs / `0` zero-pixel / `30` placeholders** (`MEDIEVAL: 14, RENAISSANCE: 16`), zip **`1,564,026 B`** |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS` (`1.45s`)** | `1,831` modules transformed |
| **`npm run clean && npm run build`** | **`PASS` (`33` tệp / `2,166,291 B`, `1.08s`)** | **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev / `art_src/` / `exports/` |
| **Checklist Chrome Thật** | **`docs/QA_ERA_ADVANCE.md` — Ca 17** | Kiểm `#sprites`, `overflowTop` (`ov=8/16/24/32`), `5` sáng / `7` tối, tên lịch sử EN/VI, `_c0.._c3`, `BuildingDetailsModal` (`32×36`) & `FocusSceneArea` (`48×64` / `72×84`). |
