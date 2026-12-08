PHASE 8.2a — Xuất toàn bộ sprite của extension ra file ảnh (ART-1)

> **Trạng thái nghiệm thu:** **HOÀN TẤT CÔNG CỤ CHỈ-ĐỌC, TEST & BUILD SẠCH — KHÔNG SỬA GAME LOGIC / SCHEMA / `src/` / `public/` (`ERA_ADVANCE_ENABLED = false`).**
> - **Lệnh chạy 1 dòng:** `npm run export:sprites` (`~1.92s` thực thi lõi / `~3.54s` cả khởi động Node+tsx; không cần Chrome, không cần mạng, 0 dependency ngoài).
> - **Gói xuất nén:** `exports/focusquest_sprites.zip` (**`928,150 B`**, **`1,016` tệp**: `500` ảnh `1×` + `500` ảnh `x4/` nearest-neighbor + `14` contact sheet PNG + `manifest.json` + `MANIFEST.md`), `0` ảnh 0 pixel.
> - **Kiểm định thực tế:** `npm run lint` (`tsc --noEmit`) = **`0` lỗi** · `npm test` = **`934 / 934 PASS` trên `159` tệp** (`+1` tệp mới `__tests__/integration/spriteExport.test.ts`) · `npm run clean && npm run build` = **PASS (`33` tệp / `1,816,825 B` trong `dist/`, `0` tệp từ `exports/`, `ERA_ADVANCE_ENABLED = false`)**.
> - **Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Chuyển `/respond.md` (`P7.5 / ERA-5d`) → `docs/reports/report_era5d.md` và `docs/reports/report_era4b.md` → `docs/reports_archive/report_era4b.md` (`70` báo cáo lưu trữ).

---

## 1. CHẶNG 0 — BẢNG KIỂM KÊ TOÀN BỘ NGUỒN HÌNH ẢNH

| Nhóm hình ảnh | Đường dẫn nguồn | Định dạng | Kích thước ô / gốc | Số lượng thật trong code | Cách load / render trong code |
|---|---|---|---|---:|---|
| **Công trình (14 dòng / 5 Era)** | `src/ui/components/civilization/spriteData.ts`, `bronzeSpriteData.ts`, `ironSpriteData.ts`, `spriteRegistry.ts` (`UNIFIED_LINE_SPRITE_BANDS`) | `PixelSpriteMatrix` (`string[]`, bảng màu 26 hex Tiny Town) | `16×16` (`1×1`), `32×32` (`2×2`), `48×48` (`3×3`), `48×32` (`3×2`), `32×48` (`2×3`), `64×48` (`4×3`) | `49` Band Slots (`11` final + `38` placeholder) + `8` raw matrix `_legacy` | `PixelSprite` gộp RLE `<rect>` SVG; `getBuildingSprite(lineId, level)` |
| **Khung thi công 4 giai đoạn** | `src/ui/components/civilization/constructionSpriteData.ts`, `bronzeConstructionSpriteData.ts`, `ironConstructionSpriteData.ts` | `PixelSpriteMatrix[4]` (`_c0.._c3`) | `16×16` .. `64×48` | `25` công trình × `4` giai đoạn = `100` | `getConstructionStageSprite(baseId, progress)` |
| **Dân làng (5 Era hiện có)** | `public/assets/sprites/villagers/{elder,crafter,woodworker,smith,merchant,mason}.png` + `spriteRegistry.ts` (`VILLAGER_VISUAL_REGISTRY`) | PNG RGBA 8-bit spritesheet (`64×64`) + CSS `filter` cho Era 3–5 | `16×16` / frame (`4` cột × `4` hàng, dùng `14` frame/role) | `15` vai trò (`3` mỗi Era × `5` Era) = `15` sheets + `210` frames (`9` role dùng tint CSS) | `VillagerSprite.tsx` (`backgroundImage` + `pixelated` + CSS `filter`) |
| **Địa hình & Đường** | `public/assets/sprites/kenney-tiny-town/tilemap_packed.png` + `src/ui/components/civilization/terrainDecor.ts` | PNG Indexed Palette 8-bit (`192×176`, lưới `12×11`) | `16×16` / ô | `17` ô (`3` cỏ + `13` đất `3×3` + `1` đá rêu) + mẫu đất `48×48` + clearing tối `0.44` | `MapGridView.tsx` dựng bitmap nền `<canvas>` + `TileImage`; chưa có hệ thống đường riêng (`VIS-3`) |
| **Cây, Đá & Trang trí rừng** | `tilemap_packed.png` + `terrainDecor.ts` (`UNLOCKED_MICRO_DECOR_TILES`, `FOREST_UNIT_TEMPLATES`, `RETIRED_CONE_TILES`) | PNG Indexed (`192×176`) ghép khối `M1..M6` | `16×16` (props), `16×32` (`M1..M2`), `32×32` (`M3..M4`), `48×48` (`M5..M6`) | `7` props đơn + `6` cụm cây đa ô `M1..M6` + `2` cây nón nghỉ dùng (`#27`, `#28`) = `15` | `MapGridView.tsx` vẽ `<canvas>` rừng & `TileImage` |
| **Icon Công cụ Era & Đồng hồ** | `public/assets/sprites/era/tool_skins_16.png` (`64×48`), `public/assets/sprites/clock_tiles_16.png` (`48×16`) | PNG RGBA 8-bit | `16×16` | `12` tool skins (`3` tier Era × `4` tool) + `3` đồng hồ (`clock`, `hourglass`, `stopwatch`) | `TileImage` (`CLOCK_TILE_INDEX`) + `getEraToolSkinSpec` |
| **Icon Awards (22 thành tựu)** | `src/core/awards/awardsCatalog.ts` (`ALL_AWARDS_CATALOG`) + Tiny Town (`#17..118`), Tiny Dungeon (`#86..109`), `clock_tiles_16.png`, `tool_skins_16.png` | PNG cắt từ packed sheets | `16×16` | `22` (thêm `tool_*` phản ứng theo Era) | `AwardIcon.tsx` cắt qua CSS `backgroundPosition` |
| **Hiệu ứng (Khói/Lửa/Ánh sáng Đêm/Rào)** | `ConstructionFence.tsx` (SVG), `MapLightingOverlay.tsx` + `buildingLights.ts` (`<canvas>`), `FocusSceneArea.tsx` (CSS sparks) | Vector SVG / `<canvas>` 2D / CSS runtime | Preview raster hóa `32×32` / `48×48` / `64×64` | `4` preview (`fence 2×2`, `fence 3×3`, `night halo`, `campfire sparks`) | Render SVG/Canvas/CSS trực tiếp lúc chạy |
| **Logo / Icon Extension** | `public/icons/icon{16,32,48,128}.png` & `public/icons/icon.svg` | PNG RGBA (`16/32/48/128`) + SVG vector | `16`, `32`, `48`, `128` (+ raster `128×128` SVG) | `5` | `manifest.json` + trình duyệt Chrome |
| **Icon UI & Tiền tệ (React Vector)** | `lucide-react` (`Coins`, `Award`, `Shield`, `Settings`, `ScrollText`, `Timer`, `Map`, `Trophy`, `BarChart3`...) | Inline SVG component (`npm lucide-react`) | Vector (`14–20px`) | Toàn bộ UI shell / Header / Navbar | Import từ `lucide-react` (không dùng file ảnh rời) |

---

## 2. CÔNG CỤ XUẤT, TỐC ĐỘ THỰC THI & GÓI ZIP

- **Lệnh CLI:** `npm run export:sprites` (chạy `tsx tools/export-sprites.ts`).
- **Module mới thêm (100% nằm trong `tools/` + `__tests__/`, ngoài `src/`):**
  - `tools/export-sprites.ts`: điều phối toàn bộ quy trình Đọc registry → Rasterize/Slice → Scale `x4/` nearest-neighbor → Contact Sheets → `manifest.json` + `MANIFEST.md` → `focusquest_sprites.zip`.
  - `tools/lib/pngCodec.ts`: bộ giải mã/mã hóa PNG thuần TS (`zlib`), scale `4×` nearest-neighbor, bộ lọc màu W3C CSS Filter Effects (`sepia`, `hue-rotate`, `saturate`, `contrast`) cho dân làng Era 3–5, bitmap font `5×7`.
  - `tools/lib/vectorRenderers.ts`: raster hóa `PixelSpriteMatrix`, `ConstructionFence`, hào quang ngày/đêm `P8.1`, tia lửa trại `FocusSceneArea`, và `public/icons/icon.svg`.
  - `tools/lib/zipWriter.ts`: đóng gói ZIP chuẩn (`deflateRawSync` + CRC32).
  - `tools/lib/registryBridge.ts`: cầu nối đọc trực tiếp các hằng/registry từ `src/`.
- **Thời gian thực thi đo được:** `1,917 ms` xử lý toàn bộ 1,000 PNG + 14 sheets + ZIP (`~3.54s` tính cả khởi động `npm run`).
- **Tệp nén tổng:** `exports/focusquest_sprites.zip` (**`928,150 B`**), chứa **`1,016` tệp**:
  - `exports/sprites/` (`500` file PNG `1×` + `500` file PNG `x4/` + `manifest.json` + `MANIFEST.md`), phân chia theo cây `buildings/<era>/<line>/`, `buildings/_construction/`, `buildings/_legacy/`, `placeholders/<era>/`, `villagers/<era>/`, `terrain/`, `decor/`, `icons/`, `effects/`, `extension_icons/`.
  - `exports/sheets/` (`14` contact sheet nền caro có nhãn `id + kích thước + trạng thái`, viền đỏ `PLACEHOLDER`, viền cam `RETIRED`/`LEGACY`): `buildings_{stone,bronze,iron,classical,medieval}.png`, `buildings_legacy_and_construction.png`, `villagers_{stone,bronze,iron,classical,medieval}.png`, `terrain_decor.png`, `icons.png`, `ALL_overview.png`.

---

## 3. TỔNG HỢP MANIFEST THEO ERA (`exports/sprites/MANIFEST.md`)

| Era (`UNIFIED_BUILDING_LINES`) | Final | Placeholder | Thiếu (`sprite === null`) | Tổng Band Slot | Ghi chú |
|---|---:|---:|---:|---:|---|
| **STONE** | `4` | `1` | `0` | `5` | `1` placeholder (`line_provisions` `2×2` chờ thay `stone_age_granary`) |
| **BRONZE** | `3` | `5` | `0` | `8` | `5` placeholder chờ thay |
| **IRON** | `4` | `6` | `0` | `10` | `6` placeholder chờ làm lại Cận Đông / Iron |
| **CLASSICAL** | `0` | `12` | `0` | `12` | `100%` dùng sprite fallback khớp footprint `1:1` |
| **MEDIEVAL** | `0` | `14` | `0` | `14` | `100%` dùng sprite fallback khớp footprint `1:1` |
| **TỔNG (`5` Era hiện có)** | **`11`** | **`38`** | **`0`** | **`49`** | Khớp **`12` (Era 1–3) + `12` (Era 4) + `14` (Era 5) = `38` placeholders** |

- **Các nhóm khác:** `8` ma trận `_legacy` chưa gán Band, `100` khung thi công (`25 × 4` giai đoạn), `225` file dân làng (`15` vai trò × `1` sheet + `14` animation frame), `19` địa hình/đất `3×3`, `15` cây/props (`M1..M6` + `2` nón retired), `15` icon đồng hồ & công cụ Era, `22` icon Awards, `4` preview hiệu ứng lập trình, `5` icon Extension (`16/32/48/128/svg_128`).

---

## 4. XÁC NHẬN AN TOÀN HỆ THỐNG & KIỂM ĐỊNH

- **Không sửa logic game, schema (`v10`), `src/` hay `public/`:** Chỉ thêm mới file trong `tools/`, `exports/` (nằm trực tiếp tại thư mục gốc để xem/tải ra ngoài, không ẩn trong `.gitignore`), `__tests__/integration/spriteExport.test.ts`, thêm `"export:sprites"` trong `package.json`, và cập nhật tài liệu xoay vòng (`docs/`).
- **`dist/` sạch tuyệt đối:** `npm run clean && npm run build` giữ đúng **`33` tệp (`1,816,825 B`)**, **`ERA_ADVANCE_ENABLED = false`**, **`0` tệp từ `exports/` lọt vào gói Chrome**.
- **Test tự động & Lint:**
  - `npm test`: **`934 / 934 PASS` (`159` tệp, `0` fail, `0` skipped)** — gồm bài test mới `__tests__/integration/spriteExport.test.ts` kiểm tra từng PNG `1×`/`x4/`, chữ ký PNG, kích thước `4×`, pixel alpha `> 0`, contact sheets, parity registry sống, và tính hợp lệ của `.zip`.
  - `npm run lint`, `compile_applet`, `lint_applet`: **PASS (`0` lỗi)**.

---

## 5. CÁC ĐIỂM BẤT THƯỜNG PHÁT HIỆN KHI KIỂM KÊ

1. **`public/assets/sprites/villagers.zip` không tồn tại trên đĩa:** Tài liệu cũ (`CREDITS.md`) từng nhắc đến gói này nhưng thực tế chỉ có `6` file PNG lẻ trong `public/assets/sprites/villagers/`.
2. **`9/15` vai trò dân làng dùng CSS `filter` tái sử dụng sheet cũ (`status: derived`):** Toàn bộ dân Iron (`hue-rotate(190deg)`), Classical (`sepia(0.45) hue-rotate(-15deg)...`), và Medieval (`hue-rotate(15deg)`) đều tái dùng 6 PNG của Stone/Bronze; script đã tái tạo đúng bộ lọc W3C để xuất riêng từng file giúp dễ xem khi đặt vẽ dân làng mới ở `P8.3`.
3. **Trùng hình nội bộ ở `38` slot placeholder & `14` Band Slots của Medieval/Classical:** Nhiều tier cao dùng chung cùng 1 sprite fallback (cùng footprint) trong lúc chờ vẽ riêng; đều đã gắn viền đỏ **`PLACEHOLDER`** trên contact sheet và xuất thêm bản sao trong `exports/sprites/placeholders/<era>/`.
4. **Phát hiện `8` ma trận công trình `_legacy` không còn được `UNIFIED_LINE_SPRITE_BANDS` dùng trực tiếp** (ví dụ `stone_age_elder_tree_shrine`, `stone_age_foraging_post`, `stone_age_artisan_workshop`, `bronze_age_clay_pit`, `iron_age_bloomery_furnace`...) và **`2` tile cây nón `#27/#28` đã nghỉ dùng (`RETIRED_CONE_TILES`)**: đã xuất tách riêng sang `buildings/_legacy/` và gắn nhãn vàng `RETIRED`/`LEGACY` để phân biệt rõ với art đang hoạt động.
5. **Chưa có hệ thống tile Đường riêng (`VIS-3` chưa triển khai):** Bản đồ hiện mới dùng các ô đất `3×3` của Tiny Town (`#12–14`, `#24–26`, `#36–42`).
6. **Icon UI/tiền tệ (`Coins`, `Award`, `Shield`, `Settings`, `5` tab Navbar):** Hiện render hoàn toàn qua SVG inline của thư viện `lucide-react` chứ không phải file ảnh cục bộ nên không có file PNG rời trong `public/` (đã ghi chú rõ trong `MANIFEST.md` & `manifest.json`).
