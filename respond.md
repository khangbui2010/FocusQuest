PHASE 8.3 — Renaissance Age sprites (ART-9)

## 1. Tóm tắt kết quả
- **Trạng thái:** ✅ Hoàn tất tích hợp trọn **16 / 16 sprite Renaissance (Era 6, Phục Hưng châu Âu)** từ nguồn chuẩn duy nhất `art_src/renaissance_stardew/renaissance_matrices.md` (di chuyển từ `public/assets/aistudio/renaissance_matrices_728c92e8.md`; đã xóa sạch `public/assets/aistudio/`). **0 pixel tự vẽ/tự sinh**, **0 script generator**.
- **SHA-256 RGBA:** **16 / 16 khớp bit-for-bit** với hash gốc (8 ký tự đầu, `transparent = 0,0,0,0`, bóng `S = 34,60,26,90`). Khác với `medieval_matrices.md`, trong tệp Renaissance ký tự `'S'` **chỉ** là bóng đổ mặt đất (`0` va chạm ký tự). Riêng `academy_l16_24` trong nguồn gốc không có dòng bóng `'S'` (`S_rows = []`).
- **Placeholder còn lại:** **`16 → 0`** (**`65 / 65` band hoàn tất** trên toàn bộ Era 1–6).
- **Bảo toàn bất biến:** Kinh tế, footprint, giới hạn xây dựng, nhịp Era (`10/10 +0.0%`, `RetireDip = 0%`), vòng đời dân làng, `RELEASE_MAX_ERA = 'CLASSICAL'`, `ERA_ADVANCE_ENABLED = true`, schema **`v14 / fq_civilization v9`**, **`5` quyền manifest**, và toàn bộ hash Stone / Bronze / Iron / Classical / Medieval giữ nguyên tuyệt đối.

---

## 2. Mở rộng `BUILDING_PALETTE_V2` (`90 → 93`, ĐẦY 93/93 ASCII)

| Key ASCII | Hex | Tên màu / Vai trò |
|---|---|---|
| `'` | `#2f6a5c` | Đồng xanh verdigris tối (mái vòm Phục Hưng) |
| `` ` `` | `#4f9a86` | Đồng xanh verdigris trung |
| `\` | `#8ccab0` | Đồng xanh verdigris sáng |

- Không sửa bất kỳ màu cũ nào trong `BUILDING_PALETTE_V2`; `0` trùng lặp màu; **`0` pixel lượng tử hóa (`quantized = 0`)**.
- Dung lượng ký tự đơn ASCII in được (trừ `.` và dấu cách) đã đạt **93 / 93 (0 key còn trống)**.

---

## 3. Bảng 16 sprite Renaissance (`RENAISSANCE_STARDEW_SPRITE_DATA`)

| # | `lineId` | `spriteId` | Footprint | Size (`px`) | `ov` | Level | SHA-256 RGBA (8) | EN / VI | Ánh sáng đêm |
|---:|---|---|---:|---:|---:|---:|---|---|---|
| 1 | `line_provisions` | `renaissance_line_provisions_l31_39` | `2×2` | `32×40` | `8` | `31–39` | `4c603dba` | Granary / Kho thóc Phục Hưng | Tối (`0`) |
| 2 | `line_dwelling` | `renaissance_line_dwelling_l31_39` | `3×3` | `48×64` | `16` | `31–39` | `95475685` | Palazzo / Dinh thự palazzo | Sáng (`1`) |
| 3 | `line_wisdom` | `renaissance_line_wisdom_l31_39` | `2×2` | `32×48` | `16` | `31–39` | `29dd8e7a` | Renaissance Library / Thư viện Phục Hưng | Tối (`0`) |
| 4 | `line_hearth` | `renaissance_line_hearth_l31_39` | `1×1` | `16×32` | `16` | `31–39` | `e6011be7` | Bronze Lantern Column / Cột đèn đồng | Sáng (`1`) |
| 5 | `line_monument` | `renaissance_line_monument_l31_39` | `1×1` | `16×48` | `32` | `31–39` | `473a8068` | Obelisk / Đài obelisk | Tối (`0`) |
| 6 | `line_survey` | `renaissance_line_survey_l26_34` | `2×3` | `32×80` | `32` | `26–34` | `a82bf130` | Campanile / Tháp chuông | Sáng (`1`, lớn nhất) |
| 7 | `line_workshop` | `renaissance_line_workshop_l26_34` | `3×2` | `48×48` | `16` | `26–34` | `ee1abeb9` | Glassworks & Foundry / Xưởng thủy tinh và đúc | Sáng (`1`) |
| 8 | `line_aqueduct` | `renaissance_line_aqueduct_l21_29` | `3×2` | `48×40` | `8` | `21–29` | `5c32864f` | Grand Fountain / Đài phun nước lớn | Tối (`0`) |
| 9 | `line_guildhouse` | `renaissance_line_guildhouse_l21_29` | `3×3` | `48×72` | `24` | `21–29` | `0c96a46d` | Dutch Guildhall / Hội quán kiểu Hà Lan | Tối (`0`) |
| 10 | `line_amphitheater` | `renaissance_line_amphitheater_l16_24` | `2×3` | `32×64` | `16` | `16–24` | `95978b77` | Playhouse / Nhà hát gỗ | Tối (`0`) |
| 11 | `line_academy` | `renaissance_line_academy_l16_24` | `3×2` | `48×48` | `16` | `16–24` | `153b5380` | University College / Trường đại học | Tối (`0`) |
| 12 | `line_council` | `renaissance_line_council_l5` | `4×3` | `64×80` | `32` | `5` | `4402ee75` | Palazzo Comunale / Tòa thị chính Phục Hưng | Sáng (`2`) |
| 13 | `line_windmill` | `renaissance_line_windmill_l9_17` | `2×2` | `32×64` | `32` | `9–17` | `342f6a18` | Tower Mill / Cối xay gió tháp | Tối (`0`) |
| 14 | `line_keep` | `renaissance_line_keep_l9_17` | `3×3` | `48×72` | `24` | `9–17` | `dddcb9b7` | Bastioned Fortress / Pháo đài có tháp | Sáng (`2`) |
| 15 | `line_printing_press` | `renaissance_line_printing_press_l1_9` | `2×2` | `32×48` | `16` | `1–9` | `d05e57a9` | Printing Press / Nhà in | Tối (`0`) |
| 16 | `line_observatory` | `renaissance_line_observatory_l1_9` | `3×3` | `48×80` | `32` | `1–9` | `9522b6c7` | Observatory / Đài thiên văn | Sáng (`5`) |

- **Lưu ý đổi tên i18n EN/VI (`src/i18n/locales/{en,vi}.ts`):** Chỉ cập nhật chuỗi hiển thị tên và mô tả cho `16` band Renaissance cùng nhãn cơ sở của `line_printing_press` / `line_observatory`; không đổi bất kỳ `id` hay `line` nào. Parity EN/VI giữ nguyên **`1,580 / 1,580` khóa**.

---

## 4. Ánh sáng ban đêm (`7` sáng / `9` tối)

- Mở rộng `BuildingLightAnchorPx` với trường tùy chọn `radiusTiles?: number` (`src/core/civilization/buildingTypes.ts`, `src/core/visuals/buildingLights.ts`) để hỗ trợ bán kính riêng cho từng điểm đèn (cửa chính và cửa sổ vòm của Đài thiên văn).
- **7 slot sáng (100% pixel anchor nằm trên màu phát sáng `#ffc84a` / `#fff3b0`):**
  - `line_dwelling` (`L31–39`, `ov=16`): `(31,47)` (`l:#ffc84a`), `radiusTiles: 0.5`
  - `line_hearth` (`L31–39`, `ov=16`): `(8,7)` (`l:#ffc84a`), `radiusTiles: 0.75`
  - `line_survey` (`L26–34`, `ov=32`): **`(17,17)`** (`p:#fff3b0` — dịch `+1px X` khỏi thanh song cửa tối `W` `#4f4c49` tại `(16,17)`), `radiusTiles: 1.375` (`maxLevel: 25 → 34`, lớn nhất trong cả 7 slot sáng Renaissance)
  - `line_workshop` (`L26–34`, `ov=16`): `(14,39)` (`p:#fff3b0`), `radiusTiles: 0.875`
  - `line_council` (`L5`, `ov=32`): `(22,58)` & `(43,58)` (`p:#fff3b0`), `radiusTiles: 0.5` (`maxLevel: 4 → 5`)
  - `line_keep` (`L9–17`, `ov=24`): `(15,51)` & `(31,51)` (`p:#fff3b0`), `radiusTiles: 0.5`
  - `line_observatory` (`L1–9`, `ov=32`): cửa `(18,65)` (`l:#ffc84a`, `radiusTiles: 0.5`) + 4 cửa sổ vòm `(13,34)`, `(21,34)`, `(29,34)`, `(35,34)` (`l:#ffc84a`, `radiusTiles: 0.375`)
- **9 slot tối:** thêm `excludedLevelRanges` Renaissance cho `line_wisdom` (`31..39`), `line_monument` (`31..39`), `line_guildhouse` (`21..29`), `line_amphitheater` (`16..24`), `line_academy` (`16..24`); gỡ `lightSource` khỏi `line_printing_press` (cùng `line_provisions`, `line_aqueduct`, `line_windmill` vốn không phát sáng).

---

## 5. Kiểm thử & Cổng xác minh

| Cổng | Kết quả thực đo |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **`PASS` (`0` lỗi)** |
| `npx tsx scripts/simulatePacing.ts` | **`PASS` (`10/10` Era `+0.0%`, `RetireDip = 0%`)** |
| `VITE_ERA_ADVANCE=true npm run build` | **`PASS` (`1.17s`)** |
| `npm run clean && npm run build` (flag OFF, `dist/` cuối) | **`PASS` (`1.24s`), `40` tệp / `2,392,081 B`**, `version: "1.0.0"`, `version_name: "1.0.0-beta.1"`, `5` quyền (`storage, alarms, notifications, declarativeNetRequest, offscreen`) |
| `npm test` | **`216` tệp / `1,184` ca kiểm thử** (`+1` suite mới `__tests__/ui/renaissanceStardewP83.test.ts` gồm `8` ca; cập nhật assertions cũ ở `renaissanceEra5c3`, `medievalStardewP819`, `classicalStardewP88`, `ironStardewP87`, `bronzeStardewP86`, `constructionGenerator`, `spriteBatch1Art2`, `buildingLights`) |
| Suppression scan (`any`, `@ts-ignore`, `@ts-nocheck`, `eslint-disable`) | **`0` phát hiện** trên các tệp mới |

---

## 6. Đề xuất ngắn cho bảng màu Era 7–11 (CHƯA triển khai)

`BUILDING_PALETTE_V2` đã chạm trần **93 / 93 ký tự đơn ASCII**. Để chuẩn bị cho Era 7–11 (`INDUSTRIAL` → `INTERPLANETARY`) mà không đụng bất kỳ ma trận/hash cũ nào:
- Giữ nguyên toàn bộ sprite Era 1–6 ở định dạng `palette: 'v2'` (tương thích ngược 100%).
- Bổ sung định dạng tùy chọn `palette: 'indexed-v3'` (mỗi pixel là token **2 ký tự** hoặc `paletteRef` riêng theo từng Era/batch dùng bảng màu cục bộ tối đa 256 màu + `..` trong suốt + `SS` bóng chuẩn), kết hợp `tools/png-to-matrix.ts` để tự động xuất đúng định dạng.

---

## 7. Rủi ro còn lại & Kiểm tay Chrome (`P9.3`)

- **Rủi ro thấp:** `academy_l16_24` giữ đúng nguồn gốc không có dòng bóng đổ `'S'` dưới chân; nếu sau này muốn đồng bộ bóng đổ với 15 sprite còn lại, cần cập nhật ma trận nguồn và hash tương ứng. Trong bản phát hành Beta (`RELEASE_MAX_ERA = 'CLASSICAL'`), Medieval và Renaissance vẫn bị khóa đúng thiết kế.
- **Checklist kiểm tay trên Chrome (bản QA `VITE_ERA_ADVANCE=true`):**
  1. Tiến lên Era 6 (`RENAISSANCE`), đặt đủ 16 công trình và kiểm tra neo đáy phẳng cho các sprite cao (`Campanile` `32×80`, `Observatory` `48×80`, `Palazzo Comunale` `64×80`, `Tower Mill` `32×64`, `Bastioned Fortress` `48×72`).
  2. Chuyển đồng hồ `fq_sky_clock` sang `evening`/`night`: xác minh đúng **7 công trình sáng** (`Campanile` quầng rộng nhất, `Observatory` 1 đèn cửa sáng hơn 4 cửa sổ vòm) và **9 công trình tối** (kể cả `Printing Press`).
  3. Kiểm tra khung thi công `_c0.._c3`, hit-test 3 tầng (`P8.16`), tên/mô tả EN & VI, và `SpriteGallery` (`93 entries`, `0` placeholder).
  4. Xác nhận bản production (`dist/` flag OFF) vẫn chặn tiến cấp tại `CLASSICAL` (`ERA_NOT_AVAILABLE_YET`) và giữ nguyên save `v14 / civ v9`.
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Lưu trữ `report_p8_13_sleep_errorboundary.md` → `docs/reports_archive/`, chuyển `P8.19` → `docs/reports/report_p8_19_medieval.md`, giữ `/respond.md` (`P8.3`).
