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
- **Bronze Age (`bronzeSpriteData.ts` — phong cách Cận Đông 5G-2):**
  - **Khớp footprint (`3`):** `bronze_scribe_hall` (**`2×3` / `32×48`** → **KHỚP 100% `line_survey` Q1**), `bronze_craft_workshop` (**`3×2` / `48×32`** → **KHỚP 100% `line_workshop`**), `bronze_town_hall` (**`4×3` / `64×48`** → **KHỚP 100% `line_council`**).
  - **Lệch footprint hoặc không dùng trực tiếp (`7`):** `bronze_longhouse` (`4×2` / `64×32` ≠ `line_dwelling` `3×3`), `bronze_grain_silo` (`2×3` / `32×48` ≠ `line_provisions` `2×2`), `bronze_irrigated_field` (`3×3` / `48×48` ≠ `line_provisions` `2×2`), `bronze_watchtower` (`2×3` / `32×48` — nhường chỗ cho `bronze_scribe_hall` đúng chủ đề Q1), `bronze_forge` (`3×2`), `bronze_market_stall` (`2×2`), `bronze_apiary` (`2×2`).
- **Iron Age (`ironSpriteData.ts` — phong cách Đá xám / Sắt 5C-3):**
  - **Khớp footprint (`4`):** `iron_foundry` (**`3×2` / `48×32`** → **KHỚP 100% `line_workshop` Band 3**), `iron_senate` (**`4×3` / `64×48`** → **KHỚP 100% `line_council` Lv.2**), `iron_aqueduct` (**`3×2` / `48×32`** → **KHỚP 100% `line_aqueduct`**), `iron_guildhouse` (**`3×3` / `48×48`** → **KHỚP 100% `line_guildhouse`**).
  - **Lệch footprint hoặc dư thừa (`6`):** `iron_hall` (`4×2` / `64×32` ≠ `line_dwelling` `3×3`), `iron_chronicle_archive` (`3×2` / `48×32` ≠ `line_wisdom` `2×2` và ≠ `line_survey` `2×3`), `iron_watermill` (`2×3` / `32×48` ≠ `line_provisions` `2×2`), `iron_milestone_arch` (`2×2` / `32×32` ≠ `line_monument` `1×1`), `iron_quarry` (`3×3`), `iron_canal_wharf` (`3×2`).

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

## 3. TỔNG HỢP KHỐI LƯỢNG SPRITE (`11` TÁI SỬ DỤNG + `12` VẼ MỚI = `23` SPRITE)

1. **Tái sử dụng nguyên bản (`11` sprite hoàn thiện):**
   - **Stone (`4`):** `stone_age_study_cave` (`48×48`), `stone_age_elder_hut` (`32×32`), `stone_age_campfire` (`16×16`), `stone_age_totem` (`16×16`).
   - **Bronze (`3`):** `bronze_scribe_hall` (`32×48`), `bronze_craft_workshop` (`48×32`), `bronze_town_hall` (`64×48`).
   - **Iron (`4`):** `iron_foundry` (`48×32`), `iron_senate` (`64×48`), `iron_aqueduct` (`48×32`), `iron_guildhouse` (`48×48`).
2. **Cần vẽ mới (`12` sprite hoàn thiện + `4` stage Stone `line_provisions`):**
   - **Stone (`1`):** `line_provisions` Band 1 — *Kho Lương Sàn* (`32×32`, `2×2`) + tái sinh `4` giai đoạn thi công `0..3` thay cho `foraging_post`.
   - **Bronze (`5`, phong cách gạch bùn Cận Đông mái bằng xà gỗ):**
     - `line_provisions` Band 2 (*Kho Ngũ Cốc Đồng*, `32×32`, `2×2`)
     - `line_dwelling` Band 2 (*Nhà Dài Gạch*, `48×48`, `3×3`)
     - `line_wisdom` Band 2 (*Phòng Hiền Giả*, `32×32`, `2×2`)
     - `line_hearth` Band 2 (*Lò Rèn Đồng*, `16×16`, `1×1`)
     - `line_monument` Band 2 (*Bia Đồng*, `16×16`, `1×1`)
   - **Iron (`6`, phong cách đá xám / mái ngói slate / chi tiết sắt):**
     - `line_provisions` Band 3 (*Xưởng Tiếp Tế Sắt*, `32×32`, `2×2`)
     - `line_dwelling` Band 3 (*Đại Sảnh Sắt*, `48×48`, `3×3`)
     - `line_wisdom` Band 3 (*Kho Biên Niên Sử*, `32×32`, `2×2`)
     - `line_hearth` Band 3 (*Lò Luyện Kim Sắt*, `16×16`, `1×1`)
     - `line_monument` Band 3 (*Trụ Mốc Sắt*, `16×16`, `1×1`)
     - `line_survey` Band 3 (*Sở Địa Bạ Sắt*, `32×48`, `2×3`)
   - *(Mọi sprite `4×3` và `3×2` vẫn tái sử dụng 100%, không phải vẽ mới loại kích thước lớn nhất.)*
3. **Sprite đưa sang kho tham chiếu / lưu trữ (`15` sprite không còn gán vào catalog mới):**
   - Stone (`2`): `stone_age_foraging_post` (`2×2`), `stone_age_food_cache` (`2×3`, mẫu cho Kho Lương Sàn `2×2`).
   - Bronze (`7`): `bronze_longhouse` (`4×2`), `bronze_grain_silo` (`2×3`), `bronze_irrigated_field` (`3×3`), `bronze_watchtower` (`2×3`), `bronze_forge` (`3×2`), `bronze_market_stall` (`2×2`), `bronze_apiary` (`2×2`).
   - Iron (`6` — tính cả các biến thể lệch cỡ): `iron_hall` (`4×2`), `iron_chronicle_archive` (`3×2`), `iron_watermill` (`2×3`), `iron_milestone_arch` (`2×2`), `iron_quarry` (`3×3`), `iron_canal_wharf` (`3×2`).

---

## 4. TÁC ĐỘNG ĐẾN ASSET TỪ THIẾT KẾ `ERA-4a` (ĐẶT MỚI `Lv.6 / Lv.11` & DÂN VỀ HƯU)

1. **Giữ nguyên tổng số sprite vẽ tay (`0` sprite bổ sung ngoài `12` sprite đã chốt):**
   - `line_hearth` khi đặt mới ở Bronze (`Lv.6`, `60m`) và Iron (`Lv.11`, `338m`) không còn xây tức thì `0s` như ở Stone (`Lv.1`), nên cần bộ `4` giai đoạn thi công (`0..3`) cho `line_hearth_bronze` (`16×16`) và `line_hearth_iron` (`16×16`), cùng `4` giai đoạn cho toàn bộ Band 2 (`Lv.6`) & Band 3 (`Lv.11`) của `line_provisions`, `line_dwelling`, `line_wisdom`, `line_monument`, `line_survey` (Band 3 Iron), `line_workshop` (đã có `iron_foundry_construction_0..3`), và `line_council` (đã có `iron_senate_construction_0..3`).
   - Toàn bộ các stage `0..3` bổ sung này được **sinh tự động 100%** bằng script `gen_bronze_construction.py` ngay từ `12` ma trận sprite hoàn thiện vừa ghép — **không cần vẽ tay thêm bất kỳ khung hình nào**.
   - Về code nối (`ERA-4b`): `getConstructionSprite(id, remaining, total, instance.level)` tại `src/ui/components/civilization/spriteRegistry.ts:760` đã hỗ trợ truyền `level`; chỉ cần cập nhật `constructionSourceId` trong `UNIFIED_LINE_SPRITE_BANDS` trỏ về các mảng stage `0..3` vừa sinh.
2. **Dân làng Trạng thái Ân hạn (`ELDER`) & Hiệu ứng Rời Map (`0` PNG mới):**
   - Dân trong thời gian ân hạn vẫn sử dụng nguyên `6` sheet `64×64` hiện hành (`elder`, `crafter`, `woodworker`, `smith`, `merchant`, `mason` + filter `hue-rotate(195deg)` cho Iron). Trạng thái Elder chỉ gắn badge/progress UI trên `VillagerSprite.tsx` / `VillagerPanel`.
   - Khi hết hạn ân hạn sau phiên Focus, UI phát animation **walk-off `1.5s`** bằng chính hàng **`walk_left` / `walk_right`** (`row 2 / row 3`, `4 frames × 150ms`) hướng về rìa bản đồ kết hợp `opacity: 1 → 0` (`prefers-reduced-motion`: fade trực tiếp `300ms`).
  - **Trạng thái `ERA-4b` (đã ghép code):** `villagerExitAnimation.ts` + `MapGridView.tsx` + `src/index.css` (`.fq-villager-exit-sprite`) tái sử dụng 100% khung hình có sẵn mà **không cần bất kỳ tệp PNG mới nào**.
