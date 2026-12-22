# FOCUS QUEST — HƯỚNG DẪN NGHỆ THUẬT & KỸ THUẬT SPRITE (ART DIRECTION V2)

> Thiết lập từ **Milestone P8.5 (`ART-4`)** sau khi duyệt bộ vẽ thử **Stone Age Stardew Pilot**, mở rộng tại **Milestone P8.6 (`ART-5`)** cho bộ **Bronze Age Stardew** (Lưỡng Hà + Ai Cập), hoàn thiện Era 1–3 tại **Milestone P8.7-FIX** bằng **10 sprite Iron Age Stardew V2 Tân Assyria (`art_src/iron_stardew/`)**, hoàn thiện Era 4 tại **Milestone P8.8 (`ART-7`)** bằng **12 sprite Classical Age Stardew V2 Hy–La (`art_src/classical_stardew/`)**, hoàn thiện Era 5 tại **Milestone P8.19 (`ART-8`)** bằng **14 sprite Medieval Age Stardew V2 châu Âu Trung Cổ (`art_src/medieval_stardew/medieval_matrices.md`)**, và hoàn thiện trọn **65/65 band Era 1–6** tại **Milestone P8.3 (`ART-9`)** bằng **16 sprite Renaissance Age Stardew V2 Phục Hưng châu Âu (`art_src/renaissance_stardew/renaissance_matrices.md`)**.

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

- **Ví dụ Bronze Age V2 (`bronzeStardewSpriteData.ts`, `P8.6 / ART-5`):**
  - `line_provisions:BRONZE` (*Kho Thóc Gạch Bùn* / *Stepped Mudbrick Granary*): `2×2` (`32×32`) + `overflowTop = 16` → **`32×48 px`**.
  - `line_dwelling:BRONZE` (*Nhà Sân Trong Gạch Bùn* / *Courtyard Mudbrick House*): `3×3` (`48×48`) + `overflowTop = 16` → **`48×64 px`**.
  - `line_wisdom:BRONZE` (*Nhà Bảng Đất Sét (Edubba)* / *Edubba Tablet House*): `2×2` (`32×32`) + `overflowTop = 16` → **`32×48 px`**.
  - `line_hearth:BRONZE` (*Lò Gốm Gạch Bùn* / *Domed Mudbrick Kiln*): `1×1` (`16×16`) + `overflowTop = 8` → **`16×24 px`**.
  - `line_monument:BRONZE` (*Bia Đá Chữ Hình Nêm* / *Cuneiform Limestone Stele*): `1×1` (`16×16`) + `overflowTop = 16` → **`16×32 px`** (tối ban đêm, không gắn đuốc).
  - `line_survey:BRONZE` (*Viện Khế Ước Đất Sét* / *Mesopotamian Archive*): `2×3` (`32×48`) + `overflowTop = 16` → **`32×64 px`**.
  - `line_workshop:BRONZE` (*Xưởng Đúc & Gốm Đồng* / *Bronze Foundry Yard*): `3×2` (`48×32`) + `overflowTop = 16` → **`48×48 px`**.
  - `line_council:BRONZE` (*Điện Hội Đồng Thành Quách* / *Citadel Council Hall*): `4×3` (`64×48`) + `overflowTop = 24` → **`64×72 px`**.

- **Ví dụ Iron Age V2 — Neo-Assyrian (`ironStardewSpriteData.ts`, `P8.7-FIX`):**
  - Kiến trúc Tân Assyria (Neo-Assyrian): tường gạch bùn/đá ấm có lỗ châu mai bậc thang (stepped crenellations), dải gạch men xanh lam/ngọc lam (`#1c6084`, `#2f9cbc`, `#86dce0`), chân tường đá vôi xám (`#a8946a`, `#aaa69e`, `#bebab2`), bò thần có cánh Lamassu canh cổng cung điện, tháp bia đen (Black Obelisk), lò luyện sắt cao cổ (Bloomery Furnace), không dùng mái ngói xám/slate hay khung gỗ kiểu Trung Âu.
  - `line_provisions:IRON` (*Kho cột đá* / *Pillared Storehouse*): `2×2` (`32×32`) + `overflowTop = 8` → **`32×40 px`**.
  - `line_dwelling:IRON` (*Nhà Assyria* / *Assyrian House*): `3×3` (`48×48`) + `overflowTop = 8` → **`48×56 px`**.
  - `line_wisdom:IRON` (*Thư viện bảng đất sét* / *Tablet Library*): `2×2` (`32×32`) + `overflowTop = 16` → **`32×48 px`**.
  - `line_hearth:IRON` (*Lò luyện sắt* / *Bloomery Furnace*): `1×1` (`16×16`) + `overflowTop = 8` → **`16×24 px`**.
  - `line_monument:IRON` (*Tháp bia đen* / *Black Obelisk*): `1×1` (`16×16`) + `overflowTop = 16` → **`16×32 px`** (tối ban đêm).
  - `line_survey:IRON` (*Tháp canh biên giới* / *Frontier Watchtower*): `2×3` (`32×48`) + `overflowTop = 16` → **`32×64 px`** (tối ban đêm).
  - `line_workshop:IRON` (*Lò rèn sắt* / *Ironsmith's Forge*): `3×2` (`48×32`) + `overflowTop = 16` → **`48×48 px`**.
  - `line_council:IRON` (*Cổng cung điện* / *Palace Gate*): `4×3` (`64×48`) + `overflowTop = 24` → **`64×72 px`**.
  - `line_aqueduct:IRON` (*Cầu máng đá* / *Limestone Aqueduct*): `3×2` (`48×32`) + `overflowTop = 8` → **`48×40 px`** (tối ban đêm).
  - `line_guildhouse:IRON` (*Sảnh thương nhân* / *Merchants' Hall*): `3×3` (`48×48`) + `overflowTop = 16` → **`48×64 px`** (tối ban đêm).

- **Ví dụ Classical Age V2 — Hy Lạp–La Mã (`classicalStardewSpriteData.ts`, `P8.8 / ART-7`):**
  - Kiến trúc Hy–La: đá vôi / cẩm thạch kem trắng (`#ece4d0`), mái ngói đất nung ấm (`#963428`, `#be4634`, `#c85438`, `#ec7850`), trán tường tam giác (pediment), hàng cột đối xứng, đài lửa đồng (`#c88a52`), mái bạt velarium đấu trường và cầu dẫn nước hai tầng.
  - `line_provisions:CLASSICAL` (*Kho thóc La Mã* / *Horreum*): `2×2` (`32×32`) + `overflowTop = 8` → **`32×40 px`** (tối ban đêm).
  - `line_dwelling:CLASSICAL` (*Nhà ở tập thể La Mã* / *Insula*): `3×3` (`48×48`) + `overflowTop = 16` → **`48×64 px`**.
  - `line_wisdom:CLASSICAL` (*Thư viện* / *Library*): `2×2` (`32×32`) + `overflowTop = 16` → **`32×48 px`** (tối ban đêm).
  - `line_hearth:CLASSICAL` (*Đỉnh đồng đốt lửa* / *Bronze Tripod Brazier*): `1×1` (`16×16`) + `overflowTop = 8` → **`16×24 px`**.
  - `line_monument:CLASSICAL` (*Cột chiến thắng* / *Triumphal Column*): `1×1` (`16×16`) + `overflowTop = 32` → **`16×48 px`** (tối ban đêm).
  - `line_survey:CLASSICAL` (*Hải đăng Pharos* / *Pharos Lighthouse*): `2×3` (`32×48`) + `overflowTop = 24` → **`32×72 px`** (ngọn hải đăng sáng rộng nhất Era 4).
  - `line_workshop:CLASSICAL` (*Xưởng gốm gạch La Mã* / *Officina*): `3×2` (`48×32`) + `overflowTop = 8` → **`48×40 px`**.
  - `line_council:CLASSICAL` (*Viện nguyên lão* / *Curia*): `4×3` (`64×48`) + `overflowTop = 24` → **`64×72 px`** (chậu lửa đôi trước cổng).
  - `line_aqueduct:CLASSICAL` (*Cầu máng La Mã* / *Roman Aqueduct*): `3×2` (`48×32`) + `overflowTop = 24` → **`48×56 px`** (tối ban đêm).
  - `line_guildhouse:CLASSICAL` (*Bazilica* / *Basilica*): `3×3` (`48×48`) + `overflowTop = 16` → **`48×64 px`** (tối ban đêm).
  - `line_amphitheater:CLASSICAL` (*Đấu trường* / *Amphitheatre*): `2×3` (`32×48`) + `overflowTop = 8` → **`32×56 px`** (tối ban đêm ở Era 4).
  - `line_academy:CLASSICAL` (*Học viện và nhà tập* / *Gymnasium & Academy*): `3×2` (`48×32`) + `overflowTop = 8` → **`48×40 px`** (tối ban đêm ở Era 4).

- **Medieval — tham chiếu lịch sử (`medievalStardewSpriteData.ts`, `P8.19 / ART-8`):**
  - Kiến trúc châu Âu Trung Cổ: nhà khung gỗ nhô tầng (*half-timbered*), mái ngói đá phiến xanh xám (`#34414e`, `#4a5a6a`, `#66798a`, `#8396a6`), tường đá vôi xám (`#666d72`, `#8c9396`, `#b4b9bc`, `#d3d6d6`), đầu hồi bậc thang (*stepped gable*), tháp góc và lỗ châu mai Norman, guồng nước gỗ và cối xay gió trục xoay (*post mill*).
  - `14/14` sprite trích xuất **nguyên bản pixel** từ `art_src/medieval_stardew/medieval_matrices.md` (0 pixel tự sinh):
    - `line_provisions:MEDIEVAL` (*Kho thóc thuế* / *Tithe Barn*): `2×2`, `32×40`, `ov=8` (tối).
    - `line_dwelling:MEDIEVAL` (*Nhà phố khung gỗ* / *Half-timbered Townhouse*): `3×3`, `48×64`, `ov=16` (sáng đèn lồng `(20,49)`, `r=0.5`).
    - `line_wisdom:MEDIEVAL` (*Phòng chép sách* / *Scriptorium*): `2×2`, `32×48`, `ov=16` (tối).
    - `line_hearth:MEDIEVAL` (*Giỏ lửa sắt* / *Iron Cresset*): `1×1`, `16×24`, `ov=8` (sáng `(8,5)`, `r=0.75`).
    - `line_monument:MEDIEVAL` (*Thập tự bên đường* / *Wayside Cross*): `1×1`, `16×40`, `ov=24` (tối).
    - `line_survey:MEDIEVAL` (*Tháp lửa hiệu* / *Beacon Tower*): `2×3`, `32×72`, `ov=24` (sáng rộng nhất Medieval `(16,8)`, `r=1.375`).
    - `line_workshop:MEDIEVAL` (*Lò rèn* / *Smithy*): `3×2`, `48×40`, `ov=8` (sáng `(15,31)`, `r=0.875`).
    - `line_aqueduct:MEDIEVAL` (*Cối xay nước* / *Water Mill*): `3×2`, `48×48`, `ov=16` (tối).
    - `line_guildhouse:MEDIEVAL` (*Hội quán* / *Guildhall*): `3×3`, `48×64`, `ov=16` (tối).
    - `line_amphitheater:MEDIEVAL` (*Trường đấu kỵ sĩ* / *Tourney Lists*): `2×3`, `32×56`, `ov=8` (tối).
    - `line_academy:MEDIEVAL` (*Trường thánh đường* / *Cathedral School*): `3×2`, `48×48`, `ov=16` (tối).
    - `line_council:MEDIEVAL` (*Tòa thị chính* / *Town Hall*): `4×3`, `64×72`, `ov=24` (sáng đôi đuốc `(22,56)` & `(43,56)`, `r=0.5`).
    - `line_windmill:MEDIEVAL` (*Cối xay gió trụ* / *Post Mill*): `2×2`, `32×64`, `ov=32` (tối).
    - `line_keep:MEDIEVAL` (*Tháp thành Norman* / *Norman Keep*): `3×3`, `48×80`, `ov=32` (sáng đôi đuốc `(15,50)` & `(32,50)`, `r=0.5`).
  - **Lưu ý va chạm ký tự `'S'` trong file nguồn Medieval:** `'S'` trong bảng chú giải gốc vừa là gỗ vàng `#cda26c` (nội thất `y < height - 1` → ánh xạ sang key V2 `'n'`), vừa là bóng đổ mặt đất `RGBA(34,60,26,90)` (dòng đáy `y === height - 1` → giữ `'S'`). Quy tắc này cho khớp **14/14 mã SHA-256 RGBA gốc**.

- **Renaissance — tham chiếu lịch sử (`renaissanceStardewSpriteData.ts`, `P8.3 / ART-9`):**
  - Kiến trúc Phục Hưng châu Âu: mặt tiền đá/vôi đối xứng palazzo (*Palazzo*, *Palazzo Comunale*), mái vòm đồng xanh verdigris (`#2f6a5c`, `#4f9a86`, `#8ccab0`), tháp chuông *Campanile*, đài phun nước quảng trường, hội quán kiểu Hà Lan (*Dutch Guildhall*), nhà hát gỗ (*Playhouse*), cối xay gió tháp (*Tower Mill*), pháo đài có góc phòng thủ (*Bastioned Fortress*), xưởng in và đài thiên văn mái vòm.
  - `16/16` sprite trích xuất **nguyên bản pixel** từ `art_src/renaissance_stardew/renaissance_matrices.md` (0 pixel tự sinh, `'S'` **chỉ** là bóng đổ mặt đất ở dòng đáy `y === height - 1` cho cả `16/16` sprite sau bản vá `P8.20b` sửa `academy_l16_24`: `153b5380 → 4205ed8e`):
    - `line_provisions:RENAISSANCE` (*Kho thóc Phục Hưng* / *Granary*): `2×2`, `32×40`, `ov=8` (tối).
    - `line_dwelling:RENAISSANCE` (*Dinh thự palazzo* / *Palazzo*): `3×3`, `48×64`, `ov=16` (sáng `(31,47)`, `r=0.5`).
    - `line_wisdom:RENAISSANCE` (*Thư viện Phục Hưng* / *Renaissance Library*): `2×2`, `32×48`, `ov=16` (tối).
    - `line_hearth:RENAISSANCE` (*Cột đèn đồng* / *Bronze Lantern Column*): `1×1`, `16×32`, `ov=16` (sáng `(8,7)`, `r=0.75`).
    - `line_monument:RENAISSANCE` (*Đài obelisk* / *Obelisk*): `1×1`, `16×48`, `ov=32` (tối).
    - `line_survey:RENAISSANCE` (*Tháp chuông* / *Campanile*): `2×3`, `32×80`, `ov=32` (sáng rộng nhất Renaissance `(17,17)`, `r=1.375`).
    - `line_workshop:RENAISSANCE` (*Xưởng thủy tinh và đúc* / *Glassworks & Foundry*): `3×2`, `48×48`, `ov=16` (sáng `(14,39)`, `r=0.875`).
    - `line_aqueduct:RENAISSANCE` (*Đài phun nước lớn* / *Grand Fountain*): `3×2`, `48×40`, `ov=8` (tối).
    - `line_guildhouse:RENAISSANCE` (*Hội quán kiểu Hà Lan* / *Dutch Guildhall*): `3×3`, `48×72`, `ov=24` (tối).
    - `line_amphitheater:RENAISSANCE` (*Nhà hát gỗ* / *Playhouse*): `2×3`, `32×64`, `ov=16` (tối).
    - `line_academy:RENAISSANCE` (*Trường đại học* / *University College*): `3×2`, `48×48`, `ov=16` (tối).
    - `line_council:RENAISSANCE` (*Tòa thị chính Phục Hưng* / *Palazzo Comunale*): `4×3`, `64×80`, `ov=32` (sáng đôi đèn `(22,58)` & `(43,58)`, `r=0.5`).
    - `line_windmill:RENAISSANCE` (*Cối xay gió tháp* / *Tower Mill*): `2×2`, `32×64`, `ov=32` (tối).
    - `line_keep:RENAISSANCE` (*Pháo đài có tháp* / *Bastioned Fortress*): `3×3`, `48×72`, `ov=24` (sáng đôi đèn `(15,51)` & `(31,51)`, `r=0.5`).
    - `line_printing_press:RENAISSANCE` (*Nhà in* / *Printing Press*): `2×2`, `32×48`, `ov=16` (tối).
    - `line_observatory:RENAISSANCE` (*Đài thiên văn* / *Observatory*): `3×3`, `48×80`, `ov=32` (sáng `5` điểm: cửa `(18,65)` `r=0.5` + 4 cửa sổ vòm `(13,34)`, `(21,34)`, `(29,34)`, `(35,34)` `r=0.375`).

---

## 3. Bảng màu V2 (`BUILDING_PALETTE_V2`)

- Bảng màu chuẩn V2 (`BUILDING_PALETTE_V2` trong `src/ui/components/civilization/spriteData.ts`) đã mở rộng đầy **`93 / 93` ký tự đơn ASCII in được** (trừ `.` và dấu cách):
  1. **Giữ toàn bộ `26` hex của `TINY_TOWN_PALETTE`** để tương thích ngược tuyệt đối (`S` ở Tiny Town = `#5a6988` được ánh xạ sang ký tự **`Z`** trong V2).
  2. **Ký tự `'S'` riêng cho bóng đổ bán trong suốt (`V2_SHADOW_RGBA`):** `rgba(34, 60, 26, 0.352941)` = **`RGBA(34, 60, 26, 90)`**. Không dùng bóng đen đục cho bóng đổ trên cỏ.
  3. **Bổ sung `37` hex của Stone Age Stardew Pilot (`PILOT_V2_EXTRA_PALETTE`):** từ `#2e1c1e` tới `#ff8a2a`.
  4. **Bổ sung `3` hex đất sét/gỗ/đá vôi Bronze (`BRONZE_V2_EXTRA_PALETTE`, `P8.6`):** `'#': '#55302a'`, `'$': '#966e46'`, `'%': '#beb8ae'`.
  5. **Bổ sung `6` hex men lam & đá vôi Neo-Assyrian Iron (`IRON_V2_EXTRA_PALETTE`, `P8.7-FIX`):** `'&': '#1c6084'`, `'*': '#2f9cbc'`, `'=': '#86dce0'`, `'^': '#a8946a'`, `'~': '#aaa69e'`, `';': '#bebab2'`.
  6. **Bổ sung `9` hex đá cẩm thạch & ngói đất nung Hy–La (`CLASSICAL_V2_EXTRA_PALETTE`, `P8.8`):** `'(': '#3c2822'`, `')': '#46342c'`, `'+'`: `'#6e2e26'`, `'-': '#963428'`, `'/': '#968260'`, `':': '#be4634'`, `'<': '#c85438'`, `'>': '#ec7850'`, `'?': '#ece4d0'`.
  7. **Bổ sung `8` hex đá phiến & đá xám châu Âu Trung Cổ (`MEDIEVAL_V2_EXTRA_PALETTE`, `P8.19`):** `',': '#34414e'`, `'[': '#4a5a6a'`, `']': '#666d72'`, `'_': '#66798a'`, `'{': '#8396a6'`, `'|': '#8c9396'`, `'}': '#b4b9bc'`, `'"': '#d3d6d6'`.
  8. **Bổ sung `3` hex đồng xanh verdigris Phục Hưng (`RENAISSANCE_V2_EXTRA_PALETTE`, `P8.3`):** `"'": '#2f6a5c'`, ``'`': '#4f9a86'``, `'\\': '#8ccab0'` (tổng **`93 / 93` entries** không trùng lặp màu + `'.'` trong suốt — **ĐẦY dung lượng ASCII 1 ký tự**).
  - **Đề xuất ngắn cho Era 7–11 (CHƯA triển khai):** Giữ nguyên toàn bộ sprite Era 1–6 ở `palette: 'v2'`; khi bắt đầu Era 7 (`INDUSTRIAL`), bổ sung định dạng tùy chọn `palette: 'indexed-v3'` (mỗi pixel là token **2 ký tự** hoặc `paletteRef` riêng theo từng Era/batch tối đa 256 màu, với `..` trong suốt và `SS` bóng đổ chuẩn `RGBA(34,60,26,90)`).
- **Quy trình chuyển PNG → Ma trận (`tools/png-to-matrix.ts`):**
  - Nguồn PNG/ma trận nằm tại `art_src/<batch>/` (ví dụ `art_src/bronze_stardew/bronze_matrices.md`, `art_src/iron_stardew/iron_matrices.md`, `art_src/classical_stardew/classical_matrices.md`, `art_src/medieval_stardew/medieval_matrices.md`, `art_src/renaissance_stardew/renaissance_matrices.md`).
  - Mọi pixel RGBA trong PNG phải khớp **0 pixel lượng tử hóa (`quantized = 0`)** vào `BUILDING_PALETTE_V2`; mọi alpha bán trong suốt chuẩn bóng đổ gom về `'S'`.

---

## 4. Quy tắc Y-Sort, Tương tác Pixel & Ánh sáng

1. **Y-Sort Thống nhất (Công trình + Dân làng):**
   - Trong `MapGridView`, lớp công trình và lớp dân làng (`map-villagers-layer` dùng `display: contents`) nằm chung trong **1 stacking context** (`map-shake-layer`).
   - Thứ tự vẽ dùng công thức thống nhất `computeYSortZIndex({ bottomEdgeRow, renderMinY, laneOffset })`:
     - Thực thể có cạnh đáy ở phía Nam (hàng lớn hơn) luôn vẽ đè lên phần nhô lên của thực thể ở phía Bắc.
     - Dân làng đứng phía sau mái công trình (bắc footprint) bị mái công trình che tự nhiên; dân làng đi phía trước mặt tiền (nam footprint) đi đè lên chân/tường trước của công trình.
2. **Hit-Testing 3 Tầng Thống Nhất (`hitTestBuildingAtMapPixel` + Vùng Chạm Tối Thiểu `44×44 px`):**
   - Ở chế độ xem/inspect bình thường, `hitTestBuildingAtMapPixel` duyệt theo **3 tầng ưu tiên nghiêm ngặt** (tất cả đều xếp hạng đồng hạng theo Y-sort giảm dần `zIndex DESC, placedAt DESC`):
     1. **Tầng 1 — Pixel cấu trúc đục (`isOpaqueStructurePixel`):** Nếu điểm bấm chạm trúng pixel cấu trúc đục của một sprite (kể cả phần mái `overflowTop` nhô ra ngoài footprint), chọn ngay công trình có lớp Y-sort cao nhất. Pixel trong suốt `'.'` và pixel bóng đổ đất `'S'` của Palette V2 được bỏ qua ở tầng này để không che khuất công trình phía sau.
     2. **Tầng 2 — Footprint & Khung Thi công (`_c0.._c3`):** Nếu không trúng pixel đục nào (ví dụ khoảng trong suốt giữa khung giàn giáo `_c0.._c3`, nền đất/sân trống trong sprite `2×2` / `3×3`, hoặc công trình nhỏ nhiều rìa trong suốt), chạm bất kỳ đâu bên trong footprint lưới thực tế của công trình đều chọn đúng công trình đó.
     3. **Tầng 3 — Vùng chạm tối thiểu `44×44 px` sau zoom (`computeBuildingTouchRect`):** Với công trình nhỏ hoặc khi thu nhỏ bản đồ (`50%–75%` zoom), mở rộng vùng chạm ảo quanh tâm footprint lên tối thiểu `44 / zoom` px bản đồ (chỉ kích hoạt khi không chạm pixel đục hay footprint thật của công trình lân cận).
   - **Spotlight Tutorial (`c3_select_campfire`):** Neo `data-tutorial-target="map-building-campfire"` / `"map-placed-building"` dùng chung `computeBuildingTouchRect` (kèm `padding = 0` trong `TutorialOverlay`) để `100%` lỗ sáng spotlight khớp đúng vùng bấm hợp lệ `>= 44×44 px`.
   - **Cô lập chế độ & Pan/Tap:** Khi đang mở chế độ Build / Path / Expansion, toàn bộ công trình bật `pointer-events-none` để thao tác đặt/vẽ/chọn chunk xuyên thẳng xuống lưới bản đồ; ngưỡng phân biệt chạm/kéo `MAP_DRAG_THRESHOLD_PX = 4px` giữ nguyên mượt mà.
3. **Neo Ánh sáng Theo Tọa độ Pixel & Dải Cấp (`anchorPx` + `bandAnchors`):**
   - Ánh sáng ban đêm (`MapLightingOverlay`) đọc `lightSource.bandAnchors` (ưu tiên theo khoảng cấp `[minLevel..maxLevel]` như Bronze `line_dwelling` `{15,54,ov:16}`, `line_wisdom` `{15,40,ov:16}`, `line_hearth` `{8,20,ov:8}`, `line_workshop` `{35,42,ov:16}`, `line_council` Lv.1 `{22,29}` & `{41,29}`; Iron `line_hearth` `{8,19,ov:8}`, `line_workshop` `{36,40,ov:16}`, `line_dwelling` `{14,48,ov:8}`, `line_wisdom` `{15,40,ov:16}`, `line_council` `{32,52,ov:24}`; và Classical `line_hearth` `{8,8,ov:8}`, `line_survey` Pharos `{15,7,ov:24}`, `line_workshop` `{37,33,ov:8}`, `line_dwelling` `{24,58,ov:16}`, `line_council` Lv.3 `{17,63,ov:24}` & `{48,63,ov:24}`) rồi mới fallback sang `anchorPx` mặc định (`{ x, y, overflowTopPx }`).
   - Công trình có `minLevel` / `maxLevel` / `excludedLevelRanges` (ví dụ `line_monument` loại trừ `[11..15]` Iron & `[16..22]` Classical để giữ tối tự nhiên; `line_wisdom` loại trừ `[16..22]`; `line_guildhouse` loại trừ `[1..5]` & `[6..12]`; `line_survey` giới hạn `minLevel: 11, maxLevel: 17` chỉ sáng Pharos ở Classical; `line_council` giới hạn `maxLevel: 3`; `line_amphitheater` & `line_academy` đặt `minLevel: 8`) chỉ phát sáng đúng ở các Band có ngọn đuốc/lò thật.
4. **Hiển thị Đồng bộ Tỉ lệ & Khung Thi công (`_c0.._c3`):**
   - Khung thi công tự động (`constructionGenerator.ts`) giữ nguyên chiều cao đầy đủ `footprint.height * 16 + overflowTop`, dùng nền đất + cọc/giàn giáo đặt trên nền footprint và mở dần lớp cấu trúc thật từ đáy lên đỉnh mái.
   - `FocusSceneArea`, `HorizontalBuildBar`, và `BuildingDetailsModal` luôn scale theo **đúng tỉ lệ khung hình thực (`sprite.width : sprite.height`)** neo đáy, tuyệt đối không bóp méo công trình cao về hình vuông `1:1`.

---

## 5. Đường Kiểu Ray (`Rail Path`, `64×64`, `P7.9d` → `P8.4`)

- **Bảng đóng gói chuẩn (`PATH_ERA_SPRITESHEET_HOOKS`):** Mỗi Era 2–6 (`BRONZE_AGE`, `IRON_AGE`, `CLASSICAL`, `MEDIEVAL`, `RENAISSANCE`) dùng **1 PNG `64×64 px`** gồm **`4×4 = 16` ô `16×16 px`** không có Row 4 phụ trợ (`N=1, E=2, S=4, W=8`, ánh xạ `0..15` theo `PATH_BITMASK_VARIANTS`).
- **Tỷ lệ nét đường mảnh `8px`:** Thân đường rộng **`8px` (`[4..11]` — `6px` lòng đường + `1px` viền tối 2 bên)**, chừa `4px` cỏ trong suốt ở mỗi cạnh không nối → khi rải 2 đường song song kề nhau luôn lộ **`8px` khe cỏ (`50%` ô)** phân tách rõ ràng.
- **Bảng màu:** Thuần **`26` màu `TINY_TOWN_PALETTE`**, dựng trực tiếp vào `<PathBitmapCanvas />` (`z-[1]`, dưới lớp bóng động `<MapShadowsCanvas />` `z-[2]`, dưới mọi công trình/dân đã Y-sort ở `map-shake-layer` và dưới `MapLightingOverlay` `z-[800]`).

---

## 6. Ánh sáng và Bóng đổ Động (`VIS-2` / `P8.20`)

- **Kiến trúc bản đồ Hybrid (Canvas 2D + DOM/SVG):**
  - `TerrainBitmapCanvas` (`z: auto/0`): vẽ đất nền → **bóng cây/bụi** → thân/tán cây/bụi → top scrim (bóng không bao giờ đè tối tán cây).
  - `PathBitmapCanvas` (`z-[1]`): đường ray `8px`.
  - `MapShadowsCanvas` (`z-[2]`, `pointer-events-none`, bên trong `map-shake-layer`, độ phân giải pixel nghệ thuật nguyên `cols×16 × rows×16`, `image-rendering: pixelated`): **TRÊN** đường ray, **DƯỚI** mọi công trình và dân làng.
  - `map-interaction-grid` (`z-[2]`, sau `MapShadowsCanvas`).
  - Công trình & dân làng (`computeYSortZIndex`, `zIndex >= 10`).
  - `MapLightingOverlay` (`z-[800]`), Clearing chunks (`z-[850]`), Draft ghosts (`z-[900]`), Expansion candidates (`z-[950]`).
- **Đồng hồ mặt trời liên tục (`sunModel.ts`):** Đạo hàm trực tiếp từ `SKY_PHASE_SCHEDULE` (`05:00–19:00` từ `fq_sky_clock` dạng phút thực `getFractionalGameMinutesFromSkyState`). Không dùng pha/bậc: hướng bóng, độ dài (trần `96 px` nghệ thuật), và độ mờ (`alpha = sun.intensity`) biến thiên trơn; ban đêm và đúng mốc `05:00`/`19:00` có `intensity = 0`.
- **Chế độ đồ họa (`graphicsSettings.ts`):** Registry `GRAPHICS_EFFECTS` hiện chỉ chứa hiệu ứng đã cài đặt (`shadows`: `'off' | 'simple' | 'full'`), preset `'off' | 'low' | 'medium' | 'high' | 'custom'` (mặc định **`medium`**, `autoQuality: true`). Cơ chế tự hạ mức theo phiên (`ShadowPerformanceMonitor`, trung vị `60` khung, ngưỡng `4 ms`) **không ghi đè** cấu hình đã lưu.
- **Công trình (`shadowRenderer.ts`):** Cache mặt nạ RLE từ sprite thật (bỏ `'.'` và dòng `'S'` của Palette V2); chế độ `full` quét tối đa `6` lớp phủ `0..D`, `simple` vẽ `1` lớp + hình đế; trường hợp suy biến `|dir.y| <= 0.05` giữ độ sâu đế bằng hình chữ nhật footprint. Gộp toàn bộ vào **1 offscreen buffer** rồi composite **1 lần** lên canvas ở `globalAlpha = sun.intensity` để bóng chồng không bị đậm gấp đôi.
- **Cây/bụi (`terrainBitmapRenderer.ts`):** Đổ bóng cho `15/16` (cây cao M1/M2), `30/32/33/35` (cụm 2×2 M3/M4), `31/34` (chữ thập 3×3 M5/M6), `5` (bụi); các chi tiết phẳng (`0/1` cỏ, `2` hoa, đất, `43` đá nhỏ, `17` mầm cây, `29` nấm) không đổ bóng.
- **Dân làng (`.fq-villager-ground-shadow`):** Phần tử DOM con dưới mỗi dân `wander`/`entry`/`exit`, cập nhật bằng biến CSS `--shadow-dx`, `--shadow-dy`, `--shadow-len`, `--shadow-alpha` (không vẽ lại canvas khi dân di chuyển).
- **Dòng bóng gốc `'S'`:** Khi bóng động đang bật, `PixelSprite` truyền `hideGroundShadow={true}` để ẩn `'S'` **chỉ** cho `palette === 'v2'` (giữ nguyên `tiny_town`) và bỏ CSS `drop-shadow` nhằm tránh bóng kép. Dữ liệu sprite gốc và mã SHA-256 **không thay đổi**.
- **Giới hạn hình ảnh đã biết:**
  - Chưa hỗ trợ bóng công trình đổ ngược lên tường đứng của công trình khác.
  - Buổi sáng sớm hướng bóng đổ về Tây hơi ngược với ánh sáng baked top-left vốn có trên sprite V2.

