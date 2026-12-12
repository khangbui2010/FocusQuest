# FOCUS QUEST — HƯỚNG DẪN NGHỆ THUẬT & KỸ THUẬT SPRITE (ART DIRECTION V2)

> Thiết lập từ **Milestone P8.5 (`ART-4`)** sau khi duyệt bộ vẽ thử **Stone Age Stardew Pilot**. Áp dụng cho toàn bộ đợt vẽ công trình tiếp theo (Bronze, Iron, Classical, Medieval, Renaissance+).

---

## 1. Phong cách & Góc nhìn (Oblique Stardew Style)

- **Góc nhìn xiên, vẽ mặt tiền (Oblique Top-Down):**
  - Mặt tiền công trình luôn hướng **xuống dưới** (về phía người chơi); nhìn rõ **mái** ở phần trên và **tường mặt trước / cửa / cột** ở phần dưới.
  - **Không xoay công trình:** Mọi công trình cố định hướng mặt tiền xuống dưới; giữ nhất quán với bản đồ và ánh sáng.
- **Độ ấm & Đường viền:**
  - Tông màu ấm tự nhiên (đá ấm, gỗ/rơm vàng nâu, cỏ rêu dịu), viền tối màu nâu/than sẫm (ví dụ `#3f2631`, `#3a211f`, `#2e1c1e`), không dùng đen thuần `#000000` trừ khi cần thiết cho bóng đổ riêng biệt.
  - Có bóng đổ đất mềm dưới chân đế bằng màu bóng chuẩn Palette V2 (`S`).

---

## 2. Cơ chế Neo Đáy & Nhô Lên Trên (`Bottom-Anchored Overflow`)

- **Tỷ lệ lưới gốc:** `1` ô đất = `16×16` pixel nghệ thuật (`32×32 px` CSS ở zoom `1×`).
- **Neo đáy tuyệt đối:** Mọi sprite công trình đều **neo sát đáy vào cạnh dưới của footprint đất chiếm** (`position.y + footprint.height`).
- **Quy tắc nhô lên (`overflowTop`):**
  - Kích thước chuẩn của sprite V2 là:
    - `width === footprint.width * 16` (tuyệt đối không tràn ngang sang ô trái/phải)
    - `height === footprint.height * 16 + overflowTop`
    - Ràng buộc hợp lệ trong hợp đồng dữ liệu (`spriteData.ts`): `overflowTop` là số nguyên thỏa `0 <= overflowTop <= 32` (`MAX_SPRITE_OVERFLOW_TOP = 32`, tối đa `+2` ô phía bắc).
  - Phần `overflowTop` luôn trồi thẳng **lên phía trên (hướng Bắc)** vào không gian trực quan phía trên footprint; **không** tính là ô bị chiếm trong `GridMap` (vẫn xây sát mép bắc bản đồ `(x, 0)` và đi/xây phía sau công trình bình thường).
- **Ví dụ Stone Age V2 (`stoneStardewSpriteData.ts`):**
  - `line_dwelling:STONE` (*Hang Trú Ẩn*): `3×3` (`48×48` footprint) + `overflowTop = 16` → **`48×64 px`**.
  - `line_provisions:STONE` (*Kho Lương Sàn*): `2×2` (`32×32` footprint) + `overflowTop = 16` → **`32×48 px`**.
  - `line_wisdom:STONE` (*Lều Trưởng Lão*): `2×2` (`32×32` footprint) + `overflowTop = 24` → **`32×56 px`**.
  - `line_hearth:STONE` (*Bếp Lửa Trại*): `1×1` (`16×16` footprint) + `overflowTop = 0` → **`16×16 px`** (`0s`).
  - `line_monument:STONE` (*Đá Dựng*): `1×1` (`16×16` footprint) + `overflowTop = 16` → **`16×32 px`**.
- **Ví dụ Iron Age V2 (`ironStardewSpriteData.ts`, `P8.7 / ART-6`):**
  - `line_provisions:IRON` (`Lv.11–15`): `2×2` (`32×32`) + `overflowTop = 16` → **`32×48 px`**.
  - `line_dwelling:IRON` (`Lv.11–15`): `3×3` (`48×48`) + `overflowTop = 16` → **`48×64 px`**.
  - `line_wisdom:IRON` (`Lv.11–15`): `2×2` (`32×32`) + `overflowTop = 24` → **`32×56 px`**.
  - `line_hearth:IRON` (`Lv.11–15`): `1×1` (`16×16`) + `overflowTop = 8` → **`16×24 px`**.
  - `line_monument:IRON` (`Lv.11–15`): `1×1` (`16×16`) + `overflowTop = 16` → **`16×32 px`**.
  - `line_survey:IRON` (`Lv.6–10`): `2×3` (`32×48`) + `overflowTop = 16` → **`32×64 px`**.
  - `line_workshop:IRON` (`Lv.6–10`): `3×2` (`48×32`) + `overflowTop = 16` → **`48×48 px`**.
  - `line_council:IRON` (`Lv.2`): `4×3` (`64×48`) + `overflowTop = 16` → **`64×64 px`**.
  - `line_aqueduct:IRON` (`Lv.1–5`): `3×2` (`48×32`) + `overflowTop = 16` → **`48×48 px`**.
  - `line_guildhouse:IRON` (`Lv.1–5`): `3×3` (`48×48`) + `overflowTop = 16` → **`48×64 px`**.

---

## 3. Bảng màu V2 (`BUILDING_PALETTE_V2`)

- Bảng màu chuẩn V2 (`BUILDING_PALETTE_V2` trong `src/ui/components/civilization/spriteData.ts`) được mở rộng an toàn từ bộ Tiny Town gốc:
  1. **Giữ toàn bộ `26` hex của `TINY_TOWN_PALETTE`** để tương thích ngược tuyệt đối (`S` ở Tiny Town = `#5a6988` được ánh xạ sang ký tự **`Z`** trong V2).
  2. **Ký tự `'S'` riêng cho bóng đổ bán trong suốt (`V2_SHADOW_RGBA`):** `rgba(34, 60, 26, 0.352941)` = **`RGBA(34, 60, 26, 90)`**. Không dùng bóng đen đục cho bóng đổ trên cỏ.
  3. **Bổ sung `37` hex của Stone Age Stardew Pilot (`PILOT_V2_EXTRA_PALETTE`):** từ `#2e1c1e` tới `#ff8a2a` (tổng `63` màu opaque + `S` bóng + `.` trong suốt).
- **Quy trình chuyển PNG → Ma trận (`tools/png-to-matrix.ts`):**
  - Nguồn PNG nằm tại `art_src/<batch>/sprites/*.png`.
  - Mọi pixel RGBA trong PNG Pilot phải khớp **0 pixel lượng tử hóa (`quantized = 0`)** vào `BUILDING_PALETTE_V2`; mọi alpha bán trong suốt chuẩn bóng đổ gom về `'S'`.

---

## 4. Quy tắc Y-Sort, Tương tác Pixel & Ánh sáng

1. **Y-Sort Thống nhất (Công trình + Dân làng):**
   - Trong `MapGridView`, lớp công trình và lớp dân làng (`map-villagers-layer` dùng `display: contents`) nằm chung trong **1 stacking context** (`map-shake-layer`).
   - Thứ tự vẽ dùng công thức thống nhất `computeYSortZIndex({ bottomEdgeRow, renderMinY, laneOffset })`:
     - Thực thể có cạnh đáy ở phía Nam (hàng lớn hơn) luôn vẽ đè lên phần nhô lên của thực thể ở phía Bắc.
     - Dân làng đứng phía sau mái công trình (bắc footprint) bị mái công trình che tự nhiên; dân làng đi phía trước mặt tiền (nam footprint) đi đè lên chân/tường trước của công trình.
2. **Hit-Testing Theo Pixel Thực (`hitTestBuildingAtMapPixel`):**
   - Ở chế độ xem/inspect bình thường, click lên phần mái nhô lên (vượt ra ngoài footprint) vẫn chọn đúng công trình phía sau nếu pixel tại điểm bấm là **pixel cấu trúc đục** (`isOpaqueStructurePixel`).
   - Pixel trong suốt `'.'` và pixel bóng đổ đất `'S'` của Palette V2 được **bỏ qua** (xuyên thấu tới công trình/địa hình phía dưới).
   - Khi đang mở chế độ Build / Path / Expansion, toàn bộ công trình bật `pointer-events-none` để thao tác đặt/vẽ/chọn chunk xuyên thẳng xuống lưới bản đồ.
3. **Neo Ánh sáng Theo Tọa độ Pixel (`anchorPx` & `anchorsByLevel`):**
   - Ánh sáng ban đêm (`MapLightingOverlay`) đọc `lightSource.anchorsByLevel` (ưu tiên khớp `[minLevel..maxLevel]` của cấp nhà hiện tại, thêm ở `P8.7` để mỗi Era skin có tâm đèn riêng) trước khi rơi về `lightSource.anchorPx` (`{ x, y, overflowTopPx }`) rồi tâm footprint — đặt chính xác tâm nguồn sáng vào ngọn đuốc, cửa sổ, lò rèn, hoặc đèn lồng trên mặt tiền nhô lên (ví dụ Stone `line_dwelling` tại `{25, 53, ov=16}`; Iron `line_dwelling` `{24, 52, ov=16}`, `line_wisdom` `{11, 43, ov=24}`, `line_hearth` `{8, 17, ov=8}`, `line_monument` `{12, 14, ov=16}`, `line_workshop` `{19, 35, ov=16}`, `line_guildhouse` `{16, 48, ov=16}`).
   - Công trình có `minLevel` (ví dụ `line_monument` đặt `minLevel: 6`) chỉ phát sáng từ Band nâng cấp có ngọn đuốc/lò thật.
4. **Hiển thị Đồng bộ Tỉ lệ & Khung Thi công (`_c0.._c3`):**
   - Khung thi công tự động (`constructionGenerator.ts`) giữ nguyên chiều cao đầy đủ `footprint.height * 16 + overflowTop`, dùng nền đất + cọc/giàn giáo đặt trên nền footprint và mở dần lớp cấu trúc thật từ đáy lên đỉnh mái.
   - `FocusSceneArea`, `HorizontalBuildBar`, và `BuildingDetailsModal` luôn scale theo **đúng tỉ lệ khung hình thực (`sprite.width : sprite.height`)** neo đáy, tuyệt đối không bóp méo công trình cao về hình vuông `1:1`.

---

## 5. Đường Kiểu Ray (`Rail Path`, `64×64`, `P7.9d` → `P8.4`)

- **Bảng đóng gói chuẩn (`PATH_ERA_SPRITESHEET_HOOKS`):** Mỗi Era 2–6 (`BRONZE_AGE`, `IRON_AGE`, `CLASSICAL`, `MEDIEVAL`, `RENAISSANCE`) dùng **1 PNG `64×64 px`** gồm **`4×4 = 16` ô `16×16 px`** không có Row 4 phụ trợ (`N=1, E=2, S=4, W=8`, ánh xạ `0..15` theo `PATH_BITMASK_VARIANTS`).
- **Tỷ lệ nét đường mảnh `8px`:** Thân đường rộng **`8px` (`[4..11]` — `6px` lòng đường + `1px` viền tối 2 bên)**, chừa `4px` cỏ trong suốt ở mỗi cạnh không nối → khi rải 2 đường song song kề nhau luôn lộ **`8px` khe cỏ (`50%` ô)** phân tách rõ ràng.
- **Bảng màu:** Thuần **`26` màu `TINY_TOWN_PALETTE`**, dựng trực tiếp vào `<PathBitmapCanvas />` (`z-[1]`, dưới mọi công trình/dân đã Y-sort ở `map-shake-layer` và dưới `MapLightingOverlay` `z-[800]`).
