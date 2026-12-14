# KẾ HOẠCH ASSET CHO HỆ THỐNG DÒNG CÔNG TRÌNH THỐNG NHẤT (`MILESTONE ERA-2c`)

> **Nguyên tắc `O2` & `D4`:**
> - Giữ chính sách **Footprint cố định (`(a)`)** cho cả `5` dòng kế thừa Stone (`2×2`, `3×3`, `2×2`, `1×1`, `1×1`) → tổng diện tích tối đa **`96` ô** (`21` công trình với `line_provisions = 4/4/4`), không bao giờ kẹt va chạm khi nâng cấp `Lv.5→6` / `Lv.10→11`.
> - Kiểm kê kích thước pixel thực tế đối chiếu trực tiếp từ `src/ui/components/civilization/{spriteData,bronzeSpriteData,ironSpriteData}.ts`: mọi sprite có sẵn lệch footprint với dòng tương ứng đều bị **loại khỏi gán trực tiếp** và chuyển sang nhóm tham chiếu.
> - Toàn bộ pixel art tuân thủ nghiêm bảng màu **Tiny Town (`26` hex trong `TINY_TOWN_ALLOWED_HEXES`)** và `reusedTiles: []`.
> - Hình tham chiếu Stone hiện tại nằm tại [`docs/assets/stone_buildings/`](./assets/stone_buildings/).

---

## 1. KIỂM TOÁN SPRITE HIỆN CÓ (`STONE`, `BRONZE`, `IRON`)

### 1.1. Kiểm toán `6` sprite Stone Age (`1` sprite dùng chung cho cả Band `Lv.1–5`)
| `id` hiện hành | Footprint & px | Hiện trạng chất lượng | Quyết định cho `ERA-2c` |
|---|---|---|---|
| `stone_age_study_cave` | `3×3` (`48×48`) | Đọc rõ, đúng chủ đề hang trú ẩn | **TÁI SỬ DỤNG** → `line_dwelling` Band 1 (`Lv.1–5`) |
| `stone_age_elder_hut` | `2×2` (`32×32`) | Rõ ràng, lều trưởng lão | **TÁI SỬ DỤNG** → `line_wisdom` Band 1 (`Lv.1–5`) |
| `stone_age_campfire` | `1×1` (`16×16`) | Đúng bếp lửa trại | **TÁI SỬ DỤNG** → `line_hearth` Band 1 (`Lv.1–5`) |
| `stone_age_totem` *(Standing Stone)* | `1×1` (`16×16`) | Rõ dáng cột đá đứng | **TÁI SỬ DỤNG** → `line_monument` Band 1 (`Lv.1–5`) |
| `stone_age_foraging_post` | `2×2` (`32×32`) | Quá thưa nét, khó đọc chức năng kho lương ở tỷ lệ `1×` | **KHÔNG DÙNG LẠI — VẼ MỚI `2×2` (`32×32`) Kho Lương Sàn (`Stilt Granary`)** cho `line_provisions` Band 1 |
| `stone_age_food_cache` | `2×3` (`32×48`) | Đẹp (chòi sàn cột gỗ), nhưng sai footprint `2×3` | Dùng làm tham chiếu hình thái để co gọn thành sprite `line_provisions` Stone `2×2` mới, sau đó đưa sang lưu trữ |

### 1.2. Đối soát Footprint thực tế của toàn bộ `10` Bronze + `10` Iron sprites
- **Bronze Age (`bronzeSpriteData.ts` di sản 5G-2 & `bronzeStardewSpriteData.ts` Stardew V2 `P8.6`):**
  - **Đã thay thế hiển thị trọn 8/8 Bronze Band ở `P8.6 / ART-5` bằng bộ Stardew V2 Lưỡng Hà + Ai Cập** (`bronzeStardewSpriteData.ts`, `67` màu `BUILDING_PALETTE_V2`, `0` quantized, giữ nguyên `bronzeSpriteData.ts` / `bronzeConstructionSpriteData.ts` làm di sản): `bronze_line_provisions_l6_10` (`32×48`, `ov=16`), `bronze_line_dwelling_l6_10` (`48×64`, `ov=16`), `bronze_line_wisdom_l6_10` (`32×48`, `ov=16`), `bronze_line_hearth_l6_10` (`16×24`, `ov=8`), `bronze_line_monument_l6_10` (`16×32`, `ov=16`), `bronze_line_survey_l1_5` (`32×64`, `ov=16`), `bronze_line_workshop_l1_5` (`48×48`, `ov=16`), `bronze_line_council_l1` (`64×72`, `ov=24`). Toàn bộ 8 slot Bronze sinh 4 khung thi công tự động qua `constructionGenerator.ts` (`60 generated / 4 hand_drawn / 1 instant`).
- **Iron Age (`ironSpriteData.ts` di sản 5C-3 & `ironStardewSpriteData.ts` Neo-Assyrian Stardew V2 `P8.7-FIX`):**
  - **Đã thay thế hiển thị trọn 10/10 Iron Band ở `P8.7-FIX` bằng đúng 10 sprite Tân Assyria (Neo-Assyrian) do chủ dự án đính kèm** (`art_src/iron_stardew/{iron_matrices.md,sprites/*.png}` → `ironStardewSpriteData.ts`, `73` màu `BUILDING_PALETTE_V2`, `0` pixel khác biệt, `0` quantized, giữ nguyên `ironSpriteData.ts` / `ironConstructionSpriteData.ts` / `spriteDataBatch1.ts` làm di sản): `iron_line_provisions_l11_15` (`32×40`, `ov=8`), `iron_line_dwelling_l11_15` (`48×56`, `ov=8`), `iron_line_wisdom_l11_15` (`32×48`, `ov=16`), `iron_line_hearth_l11_15` (`16×24`, `ov=8`), `iron_line_monument_l11_15` (`16×32`, `ov=16`), `iron_line_survey_l6_10` (`32×64`, `ov=16`), `iron_line_workshop_l6_10` (`48×48`, `ov=16`), `iron_line_council_l2` (`64×72`, `ov=24`), `iron_aqueduct` (`48×40`, `ov=8`), `iron_guildhouse` (`48×64`, `ov=16`). Toàn bộ 10 slot Iron sinh 4 khung thi công tự động qua `constructionGenerator.ts` (**`64 generated / 0 hand_drawn / 1 instant`**).
  - *(Ghi chú di sản trước `P8.7-FIX` — giữ nguyên trong `ironSpriteData.ts` để tương thích ngược):* `iron_foundry`, `iron_senate`, `iron_aqueduct`, `iron_guildhouse` khớp footprint gốc `V1`, cùng 6 biến thể tham chiếu `iron_hall`, `iron_chronicle_archive`, `iron_watermill`, `iron_milestone_arch`, `iron_quarry`, `iron_canal_wharf`.

---

## 2. BẢNG MAPPING ĐẦY ĐỦ `(DÒNG, SKIN BAND)` → TRẠNG THÁI ASSET (`23` SLOT)

| `lineId` | Footprint (`px`) | Band 1 (Stone `Lv.1–5` hoặc Era mở) | Band 2 (Bronze `Lv.6–10` hoặc `Lv.1–5` mới) | Band 3 (Iron `Lv.11–15` / `Lv.6–10` / `Lv.1–5` mới) | Xử lý `4` giai đoạn thi công (`0..3`) |
|---|---|---|---|---|---|
| `line_provisions` | **`2×2` (`32×32`)** | **VẼ MỚI (`STONE` `32×32`):** *Kho Lương Sàn* (*Stilt Granary*) co gọn từ `food_cache` `2×3` thành chòi sàn cột gỗ + chum thóc rõ nét ở `2×2` | **VẼ MỚI (`BRONZE` `32×32`):** *Kho Ngũ Cốc Đồng* — gạch bùn Cận Đông, mái bằng xà gỗ lộ đầu, chum gốm thắt cổ & bó lúa trước hiên | **VẼ MỚI (`IRON` `32×32`):** *Xưởng Tiếp Tế Sắt* — kho đá xám mái ngói slate tối, khung ròng rọc sắt & thùng hàng đai thép | **Stone (`Lv.1`):** tái sinh `4` stage `0..3` từ ma trận `Kho Lương Sàn` mới bằng `gen_bronze_construction.py` (thay thế stage `foraging_post` cũ) |
| `line_dwelling` | **`3×3` (`48×48`)** | **TÁI SỬ DỤNG (`STONE` `48×48`):** `stone_age_study_cave` (*Hang Trú Ẩn*) | **VẼ MỚI (`BRONZE` `48×48`):** *Nhà Dài Gạch* (*Mudbrick Longhouse*) — phức hợp gạch bùn Cận Đông chữ L / 2 tầng mái bằng, xà gỗ, bậc thang ngoài & sân phơi | **VẼ MỚI (`IRON` `48×48`):** *Đại Sảnh Sắt* (*Iron Great Hall*) — kiến trúc đá cắt trụ vuông, cổng vòm gia cố sắt, ống khói/mái ngói xám | **Stone (`Lv.1`):** giữ nguyên `4` stage sẵn có của `study_cave`; Band 2/3 nâng tại chỗ theo `O6-B` |
| `line_wisdom` | **`2×2` (`32×32`)** | **TÁI SỬ DỤNG (`STONE` `32×32`):** `stone_age_elder_hut` (*Lều Trưởng Lão*) | **VẼ MỚI (`BRONZE` `32×32`):** *Phòng Hiền Giả* (*Bronze Scholar's Chamber*) — nhà gạch bùn nhỏ mái bằng hiên sáng & giá bảng đất sét | **VẼ MỚI (`IRON` `32×32`):** *Kho Biên Niên Sử* (*Iron Chronicle Archive `2×2`*) — tháp lưu trữ đá xám gọn `2×2` có cổng cuốn sắt & cuộn giấy | **Stone (`Lv.1`):** giữ nguyên `4` stage sẵn có của `elder_hut` |
| `line_hearth` | **`1×1` (`16×16`)** | **TÁI SỬ DỤNG (`STONE` `16×16`):** `stone_age_campfire` (*Bếp Lửa Trại*, `0s`) | **VẼ MỚI (`BRONZE` `16×16`):** *Lò Rèn Đồng* — lò gạch bùn hình vòm nhỏ `1×1` có họng lửa rực đồng & đe nhỏ | **VẼ MỚI (`IRON` `16×16`):** *Lò Luyện Kim Sắt* — lò cao đá xám `1×1` có ống khói sắt & ánh lò cam | **Stone (`Lv.1`):** `0` stage (`0s` tức thì); Band 2/3 đổi skin tại chỗ |
| `line_monument` | **`1×1` (`16×16`)** | **TÁI SỬ DỤNG (`STONE` `16×16`):** `stone_age_totem` (*Đá Dựng*) | **VẼ MỚI (`BRONZE` `16×16`):** *Bia Đồng* (*Bronze Stele*) — bia khắc chữ trên bệ gạch bùn bậc thềm + dải đồng | **VẼ MỚI (`IRON` `16×16`):** *Trụ Mốc Sắt* (*Iron Milestone Pillar*) — trụ đá xám viền thép trên bệ vuông, lấy mô-típ từ `iron_milestone_arch` | **Stone (`Lv.1`):** giữ nguyên `4` stage sẵn có của `totem` |
| `line_survey` *(Bronze mới — Q1)* | **`2×3` (`32×48`)** | *(Chưa mở ở Stone)* | **TÁI SỬ DỤNG 100% (`BRONZE` `32×48`):** dùng nguyên bản **`bronze_scribe_hall`** (*Nhà Thư Lại Đồng*) đã vẽ ở 5G-2 | **VẼ MỚI (`IRON` `32×48`):** *Sở Địa Bạ Sắt* (*Iron Registry Hall*) — nhà hành chính đá xám 2 tầng `2×3` với mái vòm lưu bản đồ & cột trụ sắt | **Bronze (`Lv.1`):** tái sử dụng `bronze_scribe_hall_construction_0..3` có sẵn (`bronzeConstructionSpriteData.ts`) |
| `line_workshop` *(Bronze mới)* | **`3×2` (`48×32`)** | *(Chưa mở ở Stone)* | **TÁI SỬ DỤNG 100% (`BRONZE` `48×32`):** dùng nguyên bản **`bronze_craft_workshop`** (*Xưởng Thủ Công Đồng*) | **TÁI SỬ DỤNG 100% (`IRON` `48×32`):** dùng nguyên bản **`iron_foundry`** (*Công Xưởng Đúc Sắt*) | **Bronze (`Lv.1`):** tái sử dụng `bronze_craft_workshop_construction_0..3` có sẵn |
| `line_council` *(Bronze mới)* | **`4×3` (`64×48`)** | *(Chưa mở ở Stone)* | **TÁI SỬ DỤNG 100% (`BRONZE` `64×48`):** dùng nguyên bản **`bronze_town_hall`** (*Nhà Hội Đồng*) | **TÁI SỬ DỤNG 100% (`IRON` `64×48`):** dùng nguyên bản **`iron_senate`** (*Nghị Viện Sắt*) | **Bronze (`Lv.1`):** tái sử dụng `bronze_town_hall_construction_0..3` có sẵn |
| `line_aqueduct` *(Iron mới)* | **`3×2` (`48×32`)** | *(Chưa mở)* | *(Chưa mở)* | **TÁI SỬ DỤNG 100% (`IRON` `48×32`):** dùng nguyên bản **`iron_aqueduct`** (*Cầu Dẫn Nước*) | **Iron (`Lv.1`):** tái sử dụng `iron_aqueduct_construction_0..3` có sẵn (`ironConstructionSpriteData.ts`) |
| `line_guildhouse` *(Iron mới, #10)* | **`3×3` (`48×48`)** | *(Chưa mở)* | *(Chưa mở)* | **TÁI SỬ DỤNG 100% (`IRON` `48×48`):** dùng nguyên bản **`iron_guildhouse`** (*Thương Hội Sắt*) | **Iron (`Lv.1`):** tái sử dụng `iron_guildhouse_construction_0..3` có sẵn |

---

## 3. TỔNG HỢP KHỐI LƯỢNG SPRITE (`5` STONE V2 ✅ + `8` BRONZE V2 ✅ + `10` IRON V2 ✅ + `12` CLASSICAL V2 ✅ = `35/35` ERA 1–4 HOÀN TẤT)

> **Cập nhật `P8.2b / ART-2` (`2026-12-08`):** Toàn bộ **`12` sprite Batch 1** (do chủ dự án vẽ trong `art_src/batch1/sprites/*.png`, chuẩn 100% `26` màu `TINY_TOWN_PALETTE`, `0%` pixel ngoài bảng màu) đã chuyển qua `npm run art:convert` vào `src/ui/components/civilization/spriteDataBatch1.ts` và gắn vào `UNIFIED_LINE_SPRITE_BANDS`. Era 1–3 (`STONE`, `BRONZE`, `IRON`) hiện còn **`0` placeholder**; tổng số slot còn giữ chỗ toàn catalog giảm **`38 → 26`** (`CLASSICAL: 12`, `MEDIEVAL: 14`).
> **Cập nhật `P8.5 / ART-4` (`2026-12-10` ✅):** Kích hoạt cơ chế **neo đáy + nhô lên (`0 <= overflowTop <= 32`)**, **`BUILDING_PALETTE_V2`** (`64` ký tự: giữ 26 hex `TINY_TOWN_PALETTE` với `S→Z`, thêm `37` hex ấm + `S` bóng `RGBA(34,60,26,90)`), và thay thế toàn bộ **`5` sprite `STONE` Band 1** bằng bộ **Stardew Pilot** (`art_src/stone_stardew/sprites/*.png` → `stoneStardewSpriteData.ts`, **`0` pixel lượng tử hóa**): `stone_line_dwelling_l1_5` (`48×64`, `ov=16`), `stone_line_provisions_l1_5` (`32×48`, `ov=16`), `stone_line_wisdom_l1_5` (`32×56`, `ov=24`), `stone_line_hearth_l1_5` (`16×16`, `ov=0`), `stone_line_monument_l1_5` (`16×32`, `ov=16`). Bộ sinh thi công tự động `constructionGenerator.ts` bao phủ **`41` `generated` / `7` `hand_drawn` / `1` `instant`** (`49` Band Slots), giữ nguyên toàn bộ ma trận di sản trong `{spriteData,bronzeSpriteData,ironSpriteData}.ts`. Xem quy chuẩn vẽ tiếp theo tại [`docs/ART_DIRECTION.md`](./ART_DIRECTION.md).
> **Cập nhật `P7.6 / ERA-5c-3` (`2026-12-11` ✅):** Mở khóa Era 6 (`RENAISSANCE`, **`16` dòng** gồm `line_printing_press` `2×2` & `line_observatory` `3×3` + `14` dòng cũ nâng Band 6); tổng **`65` Band Slots** (`57` `generated` / `7` `hand_drawn` / `1` `instant`), **`42` placeholder** (`CLASSICAL: 12`, `MEDIEVAL: 14`, `RENAISSANCE: 16`) chờ đợt vẽ `P8.3`; **`3` vai trò dân Renaissance** (`banker`, `humanist`, `inventor`) tái sử dụng base `64×64` với filter `sepia(0.18) hue-rotate(305deg) saturate(1.24) contrast(1.06)` (`0` PNG mới).
> **Cập nhật `P8.6 / ART-5` (`2026-12-11` ✅):** Thay thế trọn **`8/8` slot Bronze Age** bằng bộ **Bronze Age Stardew V2** đúng lịch sử Lưỡng Hà + Ai Cập (`art_src/bronze_stardew/{bronze_matrices.md,sprites/*.png}` → `bronzeStardewSpriteData.ts`, **`0` pixel khác biệt**, **`0` pixel lượng tử hóa**), mở rộng `BUILDING_PALETTE_V2` thêm `3` hex (`'#': '#55302a'`, `'$': '#966e46'`, `'%': '#beb8ae'` → **`67` entries**), chuyển cả `3` slot xây tay cũ (`line_survey`, `line_workshop`, `line_council` Bronze) sang sinh tự động **`60` `generated` / `4` `hand_drawn` (Iron) / `1` `instant`**, cập nhật `bandAnchors` ánh sáng đa điểm (`line_council` Lv.1 2 chậu lửa `{22,29}` & `{41,29}`, `line_monument` tắt đèn ở Bronze với `minLevel: 11`), cập nhật tên lịch sử EN/VI, và giữ nguyên hoàn toàn ma trận di sản.
> **Cập nhật `P8.7-FIX` (`2026-12-11` ✅):** Thay thế trọn **`10/10` slot Iron Age** bằng đúng **10 sprite Neo-Assyrian Stardew V2** từ tệp đính kèm của chủ dự án (`art_src/iron_stardew/{iron_matrices.md,sprites/*.png}` → `ironStardewSpriteData.ts`, **`0` pixel khác biệt**, **`0` pixel lượng tử hóa**); mở rộng `BUILDING_PALETTE_V2` thêm `6` hex (`&`, `*`, `=`, `^`, `~`, `;` → **`73` entries**); chuyển toàn bộ `4` slot xây tay còn lại sang sinh tự động (**`64` `generated` / `0` `hand_drawn` / `1` `instant`**); giới hạn ánh sáng ban đêm Iron cho đúng 5 slot có lửa thật (`hearth`, `workshop`, `dwelling`, `wisdom`, `council`) và tắt đèn ở 5 slot còn lại (`provisions`, `monument` `minLevel: 16`, `survey`, `aqueduct`, `guildhouse` `minLevel: 6`); cập nhật tên/mô tả lịch sử EN/VI cho `10` Iron + `2` Bronze (*Law Stele*/*Bia luật*, *Land Archive*/*Kho đo đạc đất*, *Merchants' Hall*/*Sảnh thương nhân*); xóa sạch `tools/generate-iron-stardew.ts` & `public/assets/aistudio/`.
> **Cập nhật `P8.8 / ART-7` (`2026-12-13` ✅):** Thay thế trọn **`12/12` slot Classical Age (Era 4)** bằng đúng **12 sprite Hy–La Stardew V2** từ `art_src/classical_stardew/{classical_matrices.md,sprites/*.png}` → `classicalStardewSpriteData.ts` (**`0` pixel khác biệt**, **`0` pixel lượng tử hóa**); mở rộng `BUILDING_PALETTE_V2` thêm `9` hex (`(`, `)`, `+`, `-`, `/`, `:`, `<`, `>`, `?` → **`82` entries**); giữ **`64` `generated` / `0` `hand_drawn` / `1` `instant`**, giảm tổng placeholder còn **`30`** (`MEDIEVAL: 14`, `RENAISSANCE: 16`); giới hạn ánh sáng ban đêm Classical cho đúng **5 slot sáng** (`hearth`, `survey` Pharos `minLevel: 11..17` `r=20/16`, `workshop`, `dwelling`, `council` Lv.3 chậu lửa đôi) và **7 slot tối tự nhiên** (`provisions`, `wisdom`, `monument`, `aqueduct`, `guildhouse`, `amphitheater`, `academy`); cập nhật tên/mô tả lịch sử EN/VI cho cả `12` công trình; xuất **`728` entries / `1,456` PNGs** (`exports/sprites/`).

1. **Tái sử dụng / Nâng cấp Stardew V2 (`35/35` Era 1–4 = `5` Stone V2 + `8` Bronze V2 + `10` Iron V2 + `12` Classical V2):**
   - **Stone (`5` Stardew V2 `stoneStardewSpriteData.ts`):** `stone_line_dwelling_l1_5` (`48×64`, `ov=16`), `stone_line_provisions_l1_5` (`32×48`, `ov=16`), `stone_line_wisdom_l1_5` (`32×56`, `ov=24`), `stone_line_hearth_l1_5` (`16×16`, `ov=0`), `stone_line_monument_l1_5` (`16×32`, `ov=16`).
   - **Bronze (`8` Stardew V2 `bronzeStardewSpriteData.ts`):** `bronze_line_provisions_l6_10` (`32×48`, `ov=16`), `bronze_line_dwelling_l6_10` (`48×64`, `ov=16`), `bronze_line_wisdom_l6_10` (`32×48`, `ov=16`), `bronze_line_hearth_l6_10` (`16×24`, `ov=8`), `bronze_line_monument_l6_10` (`16×32`, `ov=16`), `bronze_line_survey_l1_5` (`32×64`, `ov=16`), `bronze_line_workshop_l1_5` (`48×48`, `ov=16`), `bronze_line_council_l1` (`64×72`, `ov=24`).
   - **Iron (`10` Neo-Assyrian Stardew V2 `ironStardewSpriteData.ts`):** `iron_line_provisions_l11_15` (`32×40`, `ov=8`), `iron_line_dwelling_l11_15` (`48×56`, `ov=8`), `iron_line_wisdom_l11_15` (`32×48`, `ov=16`), `iron_line_hearth_l11_15` (`16×24`, `ov=8`), `iron_line_monument_l11_15` (`16×32`, `ov=16`), `iron_line_survey_l6_10` (`32×64`, `ov=16`), `iron_line_workshop_l6_10` (`48×48`, `ov=16`), `iron_line_council_l2` (`64×72`, `ov=24`), `iron_aqueduct` (`48×40`, `ov=8`), `iron_guildhouse` (`48×64`, `ov=16`).
   - **Classical (`12` Hy–La Stardew V2 `classicalStardewSpriteData.ts`):** `classical_line_provisions_l16_22` (`32×40`, `ov=8`), `classical_line_dwelling_l16_22` (`48×64`, `ov=16`), `classical_line_wisdom_l16_22` (`32×48`, `ov=16`), `classical_line_hearth_l16_22` (`16×24`, `ov=8`), `classical_line_monument_l16_22` (`16×48`, `ov=32`), `classical_line_survey_l11_17` (`32×72`, `ov=24`), `classical_line_workshop_l11_17` (`48×40`, `ov=8`), `classical_line_aqueduct_l6_12` (`48×56`, `ov=24`), `classical_line_guildhouse_l6_12` (`48×64`, `ov=16`), `classical_line_academy_l1_7` (`48×40`, `ov=8`), `classical_line_amphitheater_l1_7` (`32×56`, `ov=8`), `classical_line_council_l3` (`64×72`, `ov=24`).
2. **Di sản Batch 1 (`12` sprite `spriteDataBatch1.ts`) & `4` di sản Iron 5C-3 (`ironSpriteData.ts`):**
   - Toàn bộ ma trận di sản trong `spriteDataBatch1.ts`, `bronzeSpriteData.ts`, và `ironSpriteData.ts` được giữ nguyên trong file gốc để tương thích ngược, còn hiển thị Era 1–4 đã nâng cấp trọn bộ lên **Stardew V2** (`35/35` slot) và dùng `constructionGenerator.ts` cho **`64` slot Band** (`64 generated / 0 hand_drawn / 1 instant`). Từ nay Era 5–6 chỉ cần sprite hoàn thiện theo chuẩn [`docs/ART_DIRECTION.md`](./ART_DIRECTION.md) (`0` khung thi công vẽ tay).
3. **Sprite đưa sang kho tham chiếu / lưu trữ (`15` sprite không còn gán trực tiếp trong catalog mới, giữ nguyên ma trận gốc để tương thích ngược):**
   - Stone (`2`): `stone_age_foraging_post` (`2×2`), `stone_age_food_cache` (`2×3`, mẫu cho Kho Lương Sàn `2×2`).
   - Bronze (`7`): `bronze_longhouse` (`4×2`), `bronze_grain_silo` (`2×3`), `bronze_irrigated_field` (`3×3`), `bronze_watchtower` (`2×3`), `bronze_forge` (`3×2`), `bronze_market_stall` (`2×2`), `bronze_apiary` (`2×2`).
   - Iron (`6` — tính cả các biến thể lệch cỡ): `iron_hall` (`4×2`), `iron_chronicle_archive` (`3×2`), `iron_watermill` (`2×3`), `iron_milestone_arch` (`2×2`), `iron_quarry` (`3×3`), `iron_canal_wharf` (`3×2`).

---

## 4. TÁC ĐỘNG ĐẾN ASSET TỪ THIẾT KẾ `ERA-4a` (ĐẶT MỚI `Lv.6 / Lv.11` & DÂN VỀ HƯU)

1. **Giữ nguyên tổng số sprite vẽ tay (`0` sprite bổ sung ngoài `12` sprite đã chốt):**
   - `line_hearth` khi đặt mới ở Bronze (`Lv.6`, `60m`) và Iron (`Lv.11`, `338m`) không còn xây tức thì `0s` như ở Stone (`Lv.1`), nên cần bộ `4` giai đoạn thi công (`0..3`) cho `line_hearth_bronze` (`16×16`) và `line_hearth_iron` (`16×16`), cùng `4` giai đoạn cho toàn bộ Band 2 (`Lv.6`) & Band 3 (`Lv.11`) của `line_provisions`, `line_dwelling`, `line_wisdom`, `line_monument`, `line_survey` (Band 3 Iron), `line_workshop` (đã có `iron_foundry_construction_0..3`), và `line_council` (đã có `iron_senate_construction_0..3`).
   - Toàn bộ các stage `0..3` bổ sung này được **sinh tự động 100%** ngay tại runtime qua `constructionGenerator.ts` (`generateConstructionStages` từ chính `PixelSpriteMatrix` cuối) — **không cần vẽ tay bất kỳ khung thi công nào cho Batch 1 hay Era 4–6**.
   - Về code nối: `getConstructionSprite(id, remaining, total, instance.level)` tại `src/ui/components/civilization/spriteRegistry.ts` tự động dùng `constructionMode: 'generated'` cho `12` slot Batch 1 + `26` placeholder Era 4–5.
2. **Dân làng Trạng thái Ân hạn (`ELDER`) & Hiệu ứng Rời Map (`0` PNG mới):**
   - Dân trong thời gian ân hạn vẫn sử dụng nguyên `6` sheet `64×64` hiện hành (`elder`, `crafter`, `woodworker`, `smith`, `merchant`, `mason` + filter `hue-rotate(195deg)` cho Iron). Trạng thái Elder chỉ gắn badge/progress UI trên `VillagerSprite.tsx` / `VillagerPanel`.
   - Khi hết hạn ân hạn sau phiên Focus, UI phát animation **walk-off `1.5s`** bằng chính hàng **`walk_left` / `walk_right`** (`row 2 / row 3`, `4 frames × 150ms`) hướng về rìa bản đồ kết hợp `opacity: 1 → 0` (`prefers-reduced-motion`: fade trực tiếp `300ms`).
  - **Trạng thái `ERA-4b` (đã ghép code):** `villagerExitAnimation.ts` + `MapGridView.tsx` + `src/index.css` (`.fq-villager-exit-sprite`) tái sử dụng 100% khung hình có sẵn mà **không cần bất kỳ tệp PNG mới nào**.

---

## 5. MỞ RỘNG ASSET CHO ERA 4–6 & KHUNG ERA 7–11 (`MILESTONE ERA-5a`)

> Thiết kế đầy đủ kinh tế & lối chơi nằm tại [`docs/design_era_4_6.md`](./design_era_4_6.md) và [`docs/design_era_framework.md`](./design_era_framework.md). Tách `skinBandId` khỏi `economyBands` giúp tái sử dụng thông minh mà giữ nguyên tổng dung lượng nhẹ cho Chrome MV3.

### 5.1. Danh mục Sprite Công trình Era 4–6 (`6` dòng mới + `10` dòng tiến hóa)

1. **`6` dòng công trình mới (`6` sprite gốc ngay ở Band mở khóa + `1` sprite tiến hóa mỗi Era kế tiếp):**
   - **Era 4 (`CLASSICAL` — Đá cẩm thạch Hy–La & mái ngói đất nung):**
     - `line_amphitheater` (`2×3` / `32×48`) — *Đấu trường* (*Amphitheatre*, tên P8.10): vẽ mới 1 bộ (`CLASSICAL`), rồi tiến hóa ở `MEDIEVAL` (`Sân Đấu Kỵ Sĩ`) & `RENAISSANCE` (`Nhà Hát Lớn`).
     - `line_academy` (`3×2` / `48×32`) — *Học viện và nhà tập* (*Gymnasium & Academy*, tên P8.10): vẽ mới 1 bộ (`CLASSICAL`), tiến hóa ở `MEDIEVAL` (`Tu Viện Thư Viện`) & `RENAISSANCE` (`Viện Hàn Lâm`).
   - **Era 5 (`MEDIEVAL` — Lợi thế Tái sử dụng Kenney Tiny Town 100%):**
     - `line_windmill` (`2×2` / `32×32`) — *Cối Xay Gió*: **Tái sử dụng/ghép từ bộ tile Tiny Town sẵn có** hoặc vẽ 1 sprite `2×2` cánh gỗ đồng bộ palette `26` màu, tiến hóa lên `RENAISSANCE`.
     - `line_keep` (`3×3` / `48×48`) — *Thành Trì Trung Cổ*: **Tái sử dụng/ghép từ bộ tile thành quách Tiny Town** (hoặc 1 sprite `3×3` tháp đá vòm), tiến hóa lên `RENAISSANCE` (*Pháo Đài Sao*).
   - **Era 6 (`RENAISSANCE` — Mái vòm đồng, khung gạch-đá & mái đỏ Phục Hưng):**
     - `line_printing_press` (`2×2` / `32×32`) — *Nhà In Phục Hưng*: vẽ mới `1` sprite `32×32`.
     - `line_observatory` (`3×3` / `48×48`) — *Đài Thiên Văn Phục Hưng*: vẽ mới `1` sprite `48×48` (mái vòm đồng + kính thiên văn).
2. **`10` dòng cũ (`line_provisions..line_guildhouse`) tại Band 4–6:**
   - **Phương án A (Đủ 3 Era skin — `34` sprite mới cho Era 4–6):** Giữ mỗi Era một diện mạo riêng biệt (`10` Classical + `8–10` Medieval tái dùng Tiny Town một phần + `12` Renaissance; trừ dòng `line_provisions`, `line_hearth`, `line_monument`, `line_survey`, `line_wisdom` nếu chọn biến thể tái sử dụng Tiny Town ở `MEDIEVAL` giúp giảm **~6–8 sprite vẽ tay**).
   - **Phương án B (Gộp `skinBand` từ Era 7–11):** Với Era 7–11 (`INDUSTRIAL + ELECTRIC`, `MODERN + FUTURISTIC`, `INTERPLANETARY`), áp dụng mô hình **`2 Era dùng chung 1 bộ skin hiển thị`** (tách `economyBands` theo từng Era khỏi `skinBandId`) → giảm **`50%`** số lượng PNG & công vẽ (~`105` bộ skin thay vì `~210`, ước tính `0.9–1.7 MB` cho toàn bộ 11 Era).
3. **Các giai đoạn thi công `0..3`:** Mọi skin mới ở Era 4–6 **sinh tự động 100%** bằng `gen_bronze_construction.py` (`0` khung vẽ tay bổ sung cho stage `0..3`).

### 5.2. Dân làng (`9` Vai trò mới Era 4–6), Thành tựu & Ngân sách

| Hạng mục | Phương án Khuyến nghị (Tiết kiệm dung lượng) | Phương án Đầy đủ (Nếu đặt vẽ riêng) |
|---|---|---|
| **Dân làng Era 4–6 (`9` vai trò)** | Tái sử dụng 3 bộ khung base `64×64` (`coin`, `disc`, `time`) kết hợp CSS/palette tint chuẩn từng Era (giống cơ chế `hue-rotate(195deg)` đang dùng cho Iron Age trong `VillagerSprite.tsx`) + badge nhận diện vai trò → **`0` PNG sheet mới** (`~0 KB`). | Vẽ `3` bộ trang phục/tấm sheet `64×64` cho Cổ Đại, Trung Cổ, Phục Hưng (`9` file PNG `~45–90 KB` tổng). Khuyến nghị nâng cấp dần sau khi chạy ổn định. |
| **Biểu tượng Thành tựu (`6` dòng mới)** | Tái sử dụng chỉ mục tile trong `tiny-town` / `tiny-dungeon` & icon đồng hồ sẵn có (tương tự `STONE_AGE_AWARDS_CATALOG` tại `awardsCatalog.ts:30,64,81`) → **`0` PNG mới**. | Vẽ `6` huy hiệu SVG/pixel `16×16` riêng (`~6 KB`). |
| **Âm thanh / Nhạc nền** | Giữ nguyên stream HTTPS (`FocusQuest-LOFI-archive`) → **`0` MP3 đóng gói**. | Không đóng gói audio cục bộ. |

### 5.3. Danh sách Sprite Era 4 (`CLASSICAL`) — ĐÃ HOÀN THÀNH TÍCH HỢP Ở `P8.8 / ART-7` ✅

> Ở bản **`ERA-5c-1`**, `UNIFIED_LINE_SPRITE_BANDS` từng nối tạm `12` fallback giữ chỗ, và tại **`P8.8 / ART-7` (`2026-12-13` ✅)** toàn bộ **`12/12` slot `CLASSICAL`** đã được thay bằng sprite Hy–La Stardew V2 chính thức từ `art_src/classical_stardew/` (kèm `overflowTop` `8..32` và `BUILDING_PALETTE_V2` `82` màu); hiện chỉ còn **`30` placeholder** ở Era 5 (`MEDIEVAL: 14`) và Era 6 (`RENAISSANCE: 16`). *(Bảng lịch sử thời điểm `ERA-5c-1` dưới đây được giữ để tham chiếu).*

| # | `lineId` | Tên file đích (`spriteId`) | Kích thước (`px` / ô) | Giai đoạn thi công (`0..3`) | Fallback Beta hiện dùng (`ERA-5c-1`) |
|---:|---|---|---|---|---|
| 1 | `line_provisions` | `line_provisions_classical.png` | **`32×32`** (`2×2`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_milestone_arch` (`32×32`) |
| 2 | `line_dwelling` | `line_dwelling_classical.png` | **`48×48`** (`3×3`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_guildhouse` (`48×48`) |
| 3 | `line_wisdom` | `line_wisdom_classical.png` | **`32×32`** (`2×2`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_milestone_arch` (`32×32`) |
| 4 | `line_hearth` | `line_hearth_classical.png` | **`16×16`** (`1×1`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `stone_age_campfire` (`16×16`) |
| 5 | `line_monument` | `line_monument_classical.png` | **`16×16`** (`1×1`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `stone_age_totem` (`16×16`) |
| 6 | `line_survey` | `line_survey_classical.png` | **`32×48`** (`2×3`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `bronze_scribe_hall` (`32×48`) |
| 7 | `line_workshop` | `line_workshop_classical.png` | **`48×32`** (`3×2`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_foundry` (`48×32`) |
| 8 | `line_council` | `line_council_classical.png` | **`64×48`** (`4×3`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_senate` (`64×48`) |
| 9 | `line_aqueduct` | `line_aqueduct_classical.png` | **`48×32`** (`3×2`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_aqueduct` (`48×32`) |
| 10 | `line_guildhouse` | `line_guildhouse_classical.png` | **`48×48`** (`3×3`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_guildhouse` (`48×48`) |
| 11 | `line_amphitheater` | `line_amphitheater_classical.png` | **`32×48`** (`2×3`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `bronze_scribe_hall` (`32×48`) |
| 12 | `line_academy` | `line_academy_classical.png` | **`48×32`** (`3×2`) | Tự sinh `0..3` bằng `gen_bronze_construction.py` | `iron_foundry` (`48×32`) |

- **Dân làng Era 4 (`philosopher`, `orator`, `legion_engineer`):** **`0` PNG sheet mới** — tái sử dụng 3 mẫu sheet `64×64` gốc qua CSS tint (`sepia(0.35) saturate(1.4) hue-rotate(-15deg)`) + huy hiệu vai trò trên `VillagerSprite.tsx`.
- **Tổng asset mới cần đặt vẽ riêng cho Era 4:** **`12` file PNG hoàn thiện** (`10` Band 4 kế thừa + `2` công trình mới), **`0` khung thi công vẽ tay** (sinh 100% tự động cho các stage `0..3`), **`0` PNG dân làng**, **`0` PNG thành tựu**.


