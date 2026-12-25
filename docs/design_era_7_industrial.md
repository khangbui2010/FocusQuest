# Thiết kế & Khảo sát Era 7 — Thời Công Nghiệp (`INDUSTRIAL`)

> **Trạng thái:** Bản khảo sát & đề xuất (P8.25). **Chưa** thêm bất kỳ dữ liệu, sprite, công trình hay mã gameplay Era 7 nào vào runtime. Mọi quyết định kiến trúc/nghệ thuật ở Mục 5 chờ chủ dự án chốt trước khi triển khai `P-Era7-1`.

---

## 1. Thực trạng Era 7 trong codebase (đã xác minh trực tiếp)

### 1.1. Phần đã có (chỉ là dữ liệu khung/pacing)
| Thành phần | Tệp nguồn & dòng | Giá trị hiện tại |
|---|---|---|
| Enum Era | `src/core/civilization/buildingTypes.ts:18, 32` | `'INDUSTRIAL'` ở chỉ mục `6` (Era thứ 7/11). |
| Bề rộng dải cấp (`ERA_BAND_WIDTHS`) | `src/core/civilization/constants.ts:147` | **`11` cấp** (`upgradeCap` tích luỹ: Stone 5 → Bronze 10 → Iron 15 → Classical 22 → Medieval 30 → Renaissance 39 → **Industrial 50**). |
| Trần `coinBonus` (`ERA_COIN_BONUS_CAPS`) | `src/core/civilization/constants.ts:133` | **`10.0` (+1000%)** (Renaissance = `8.0` / +800%). |
| Trần `O4` (`ERA_O4_LANE_CAPS`) | `src/core/civilization/constants.ts:229` | `makeEraO4Caps(10.0, 1.5, 0.6, 0.65, 0.5, 0.6, 0.5, 0.65)`. |
| Điều kiện chuyển Era (`ERA_ADVANCE_FEE_DATA`) | `src/core/civilization/eraRules.ts:101–112` | Renaissance → Industrial: **`58,000` Coins + `10,200` phút Focus (170 giờ)**. Industrial → Electric: `92,500` Coins + `14,820` phút. |
| Chi phí đường đi (`PATH_UNIT_COST_BY_ERA`) | `src/core/civilization/pathPricing.ts:18`, `constants.ts:325` | **`14` Coins/ô** (Renaissance = `10`). |
| Thời lượng job nâng cấp (`jobs.ts`) | `src/core/civilization/jobs.ts:139–144` | `baseDurationMinutes: 280`, `stepMinutes: 10`, có `maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES`. |
| Nhãn i18n tên Era | `src/i18n/locales/en.ts:52, 63`, `vi.ts:54, 65` | EN: `Industrial` / `Indust.` · VI: `Thời Công Nghiệp` / `Công Nghiệp`. |

### 1.2. Phần còn thiếu để Era 7 chơi được
| Thành phần | Hiện trạng | Ghi chú |
|---|---|---|
| Cờ `IMPLEMENTED_ERAS` | `src/core/civilization/eraRules.ts:141–148` | Dừng ở `RENAISSANCE` (`INDUSTRIAL.implemented === false`, `provisional === true`). |
| `RELEASE_MAX_ERA` | `src/core/civilization/constants.ts:95` | Đang ở `'RENAISSANCE'` (vừa nâng từ `CLASSICAL` ở P8.24). |
| Catalog 16 dòng hiện hữu + dòng mới | `src/core/civilization/buildingCatalog.ts` | Mọi `buildLimitByEra` và `maxLevelByEra` đều dừng ở `RENAISSANCE`. |
| `SkinBandId` & `UNIFIED_LINE_SPRITE_BANDS` | `src/ui/components/civilization/spriteRegistry.ts:499` | Chưa có `'INDUSTRIAL'`, chưa có slot sprite. |
| Sprite dữ liệu + ánh sáng + animation | `src/ui/components/civilization/*StardewSpriteData.ts` | Chưa có `industrialStardewSpriteData.ts`, chưa có `buildingLights` / `SPRITE_CYCLE_MASKS` / `SMOKE_ANCHORS`. |
| Palette `indexed-v3` | `src/ui/components/civilization/spriteData.ts` | Đã sẵn hạ tầng `indexed-v3` ở P8.25 (`ERA_PALETTES_V3`), **chưa** đăng ký palette `'industrial'`. |
| Villager Era 7 (3 vai trò) | `spriteRegistry.ts:295`, `public/assets/sprites/villagers/` | Chưa có `INDUSTRIAL_VILLAGER_ROLES`, spritesheet `16×16×4`, hằng số chi phí/buff trong `constants.ts`. |
| Skin đường đi (`pathSprites.ts`) | `src/ui/components/civilization/pathSprites.ts:12–25, 222` | Chưa có visual hook riêng `INDUSTRIAL` (mới tới `RENAISSANCE`). |
| Nhãn i18n công trình/mô tả | `src/i18n/locales/en.ts`, `vi.ts` | Chưa có bản dịch cho dải band Industrial. |
| Công cụ `export-sprites.ts` & `png-to-matrix.ts` | `tools/` | Đã hỗ trợ đọc/xuất `indexed-v3` (P8.25), chưa thêm danh sách slot Industrial. |

---

## 2. Phân tích mô hình skin (Phương án A vs Phương án B)

Trong `docs/design_era_framework.md:119–123` từng nêu hai hướng:

| Tiêu chí | Phương án A: **Mỗi Era 1 bộ skin riêng** | Phương án B: **Gộp đôi Era 7 + 8 (`INDUSTRIAL` + `ELECTRIC`)** |
|---|---|---|
| Số slot cho Era 7 | **18 slot** (16 kế thừa + 2 mới) | **18–20 slot** (dùng chung cho cả Era 7 & Era 8) |
| Khối lượng vẽ so với Medieval (`14`) / Renaissance (`16`) | `+12.5%` so với Renaissance (nhỏ, vừa sức 1 đợt art) | Giảm **~50%** công vẽ nếu tính cả Era 8 |
| Bản sắc lịch sử / độ "sướng" khi lên Era | Rất rõ ràng: Era 7 là **gạch đỏ, hơi nước, ống khói, cơ khí** (~1760–1870); Era 8 là **điện khí, Art Deco, kính thép, bóng đèn đường** (~1880–1940) | Bị trộn aesthetic: người chơi lên Era 8 không thấy đổi nhà mới |
| Chi phí dung lượng & hiệu năng | Rất nhỏ nhờ `indexed-v3` (đoạn mã text/SVG giữ gọn; `dist/` tăng ước tính ~80–140 KB trước nén) | Nhỏ nhất (~40–70 KB) |
| Phù hợp với mô hình Era 1–6 | **Nhất quán hoàn toàn** với Stone → Renaissance | Phá vỡ tiền lệ "mỗi Era lột xác trực quan" |

**Đánh giá & khuyến nghị:** Chọn **Phương án A** (1 bộ skin riêng cho `INDUSTRIAL` ~1760–1870) — xem Quyết định **Q1** ở Mục 5. Lý do: `indexed-v3` đã tháo nút thắt màu, còn bản sắc thị giác giữa Cách mạng Công nghiệp (hơi nước/gạch đỏ) và Thời Điện khí (Art Deco/đèn điện) là hai đỉnh cảm xúc rất khác nhau.

---

## 3. Bảng đề xuất 18 slot công trình Era 7 (1760–1870)

Quy ước kế thừa chuẩn P8.19/P8.3:
- **16 dòng cũ** giữ nguyên `footprint` gốc để **không phá bố cục bản đồ** của người chơi nâng cấp từ Renaissance.
- **2 dòng mới** mở tại Era 7 (theo nhịp mỗi Era +2 dòng từ Iron → Renaissance).
- Mọi kích thước `width × height` đều là **bội số của 8**, `overflowTop <= 32`, hàng cuối dành riêng cho bóng nền `01`.

| # | `lineId` | Tên Era 6 (hiện có) | Đề xuất tên Era 7 (EN / VI) | Footprint | Kích thước đề xuất (`ov`) | Nguồn sáng đêm | Ứng viên animation (P8.23) |
|---|---|---|---|---|---|---|---|
| 1 | `line_provisions` | Granary | **Steam Grain Mill** / Nhà máy xay hơi nước | `2×2` | `32×48` (`ov=16`) | Cửa sổ vàng ấm | Khói ống lò nhỏ (`smoke`) |
| 2 | `line_dwelling` | Palazzo | **Victorian Rowhouse** / Dãy nhà phố Victoria | `3×3` | `48×64` (`ov=16`) | Nhiều cửa sổ ấm, đèn cổng | Khói 2 ống khói (`smoke`) |
| 3 | `line_wisdom` | Renaissance Library | **Mechanics' Institute** / Viện Cơ học | `2×2` | `32×48` (`ov=16`) | Cửa sổ mái vòm kính | — |
| 4 | `line_hearth` | Bronze Lantern Column | **Gas Streetlamp** / Cột đèn khí đốt | `1×1` | `16×32` (`ov=16`) | Lồng đèn gas sáng | Nhấp nháy lửa gas (`flame`) |
| 5 | `line_monument` | Obelisk | **Iron Clock Tower** / Tháp đồng hồ gang | `1×1` | `16×48` (`ov=32`) | Mặt đồng hồ phát sáng | Quay kim đồng hồ (`frame-delta`) |
| 6 | `line_survey` | Campanile | **Survey Water Tower** / Tháp nước trắc địa | `2×3` | `32×80` (`ov=32`) | Đèn tín hiệu đỉnh tháp | — (tuỳ chọn van hơi `smoke`) |
| 7 | `line_workshop` | Glassworks & Foundry | **Ironworks & Steam Forge** / Xưởng rèn hơi nước | `3×2` | `48×48` (`ov=16`) | Cửa lò nung đỏ cam rực | **Lửa lò (`flame`) + khói dày (`smoke`)** |
| 8 | `line_council` | Palazzo Comunale | **Town Hall & Exchange** / Tòa thị chính & Sở giao dịch | `4×3` | `64×80` (`ov=32`) | Đèn chùm vòm, cột đèn đôi | Cờ/đèn khí đốt đôi (`flame`) |
| 9 | `line_aqueduct` | Grand Fountain | **Pumping Station** / Trạm bơm hơi nước | `3×2` | `48×48` (`ov=16`) | Cửa sổ nhà máy | **Nước kênh (`water`) + hơi nước (`smoke`)** |
| 10 | `line_guildhouse` | Dutch Guildhall | **Chamber of Commerce** / Phòng Thương mại | `3×3` | `48×72` (`ov=24`) | Cửa sổ vòm tầng 1–2 | — |
| 11 | `line_amphitheater` | Playhouse | **Music Hall** / Nhà hát Nhạc kịch | `2×3` | `32×64` (`ov=16`) | Biển/đèn hiên ấm | Nhịp đèn gas cửa vào (`flame`) |
| 12 | `line_academy` | University College | **Polytechnic College** / Trường Bách khoa | `3×2` | `48×56` (`ov=24`) | Cửa sổ giảng đường | — |
| 13 | `line_windmill` | Tower Mill | **Textile Cotton Mill** / Nhà máy dệt hơi nước | `2×2` | `32×64` (`ov=32`) | Hàng cửa sổ xưởng nhiều tầng | Khói ống gạch cao (`smoke`) |
| 14 | `line_keep` | Bastioned Fortress | **Armory Citadel** / Kho vũ khí Pháo đài | `3×3` | `48×72` (`ov=24`) | Đuốc/đèn khí cổng | Lửa cổng đôi (`flame`) |
| 15 | `line_printing_press` | Printing Press | **Rotary Press House** / Nhà in máy xoay | `2×2` | `32×48` (`ov=16`) | Cửa sổ xưởng sáng | Hơi nước nhỏ (`smoke`) |
| 16 | `line_observatory` | Observatory | **Royal Observatory** / Đài thiên văn Hoàng gia | `3×3` | `48×80` (`ov=32`) | Khe vòm đồng, đèn trắc địa | — (tuỳ chọn vòm quay `frame-delta`) |
| 17 *(Mới)* | `line_rail_depot` *(đề xuất)* | — | **Steam Rail Depot** / Ga tàu hơi nước | `3×2` | `48×56` (`ov=24`) | Đèn tín hiệu & sân ga | Hơi đầu máy (`smoke`) + đèn hiệu (`flame`) |
| 18 *(Mới)* | `line_conservatory` *(đề xuất)* | — | **Crystal Conservatory** / Nhà kính Pha lê | `2×2` | `32×48` (`ov=16`) | Kính phát sáng ấm dịu | — (tuỳ chọn đài nước nhỏ `water`) |

> **Tổng kết kích thước:** `1×1` (2), `2×2` (5), `2×3` (2), `3×2` (4), `3×3` (4), `4×3` (1) = **18 slot**. Không có slot nào vượt `64×80` hay `overflowTop > 32`.
>
> **Gợi ý hiệu ứng cho 2 dòng mới (để giữ cân bằng `simulatePacing` không đổi Era 1–6):**
> - `line_rail_depot` (`buildLimit: 1`, `maxLevel: 11`): giảm `buildTime` / `allJobTime` nhẹ + `CoinBonus` vừa (hình tượng logistics đường sắt).
> - `line_conservatory` (`buildLimit: 2`, `maxLevel: 11`): tăng `CoinBonus` + giảm nhẹ chi phí `landExpansion` (giúp mở rộng bản đồ Era 7–8).

---

## 4. Đề xuất palette `industrial` (`indexed-v3`, `paletteId: 'industrial'`)

Kế thừa nguyên vẹn **92 màu đặc V2** tại chỉ mục `02`–`5d` (`BASE_V2_ORDERED_HEXES`). Dùng khoảng **28–36 slot mới** bắt đầu từ `5e` (còn dư hơn **125 slot** cho tinh chỉnh & Era khác nếu cần).

| Nhóm vật liệu | Dải index dự kiến | Số màu | Gợi ý hex (sẽ tinh chỉnh khi vẽ) | Mục đích |
|---|---|---|---|---|
| Gạch đỏ nhà máy (Victorian Brick) | `5e`–`63` | `6` | `#4d1f1c`, `#6e2c26`, `#8c3b30`, `#ad4c3a`, `#c8644a`, `#df8769` | Tường xưởng dệt, ống khói, rowhouse, ga tàu |
| Gang & thép rèn (Cast Iron / Steel) | `64`–`69` | `6` | `#1e242a`, `#2f3942`, `#45535f`, `#627482`, `#879aa8`, `#b1c2cf` | Cầu giàn, mái ga, tháp đồng hồ, ống dẫn |
| Đồng thau & đồng đỏ (Brass / Copper) | `6a`–`6f` | `6` | `#5a3d1a`, `#855a24`, `#b37d32`, `#d4a24a`, `#edd07a`, `#8c472e` | Đồng hồ, nồi hơi, van áp suất, viền cột đèn |
| Đá khói & đá phiến (Soot Slate / Coal) | `70`–`74` | `5` | `#19181a`, `#2b292c`, `#403c40`, `#5c575c`, `#7c767a` | Nền than, mái đá phiến bẩn khói, bóng đậm |
| Kính nhà kính & hơi nước (Conservatory Glass / Steam) | `75`–`79` | `5` | `#3d6870`, `#60949c`, `#8bc0c6`, `#c2e2e6`, `#eaf6f7` | Nhà kính pha lê, cửa sổ xưởng lớn, cụm hơi |
| Khí đốt / gaslight xanh-vàng (Gas Glow) | `7a`–`7c` | `3` | `#d8e8a8`, `#fff099`, `#ffe26e` | Lồng đèn gas khác biệt lửa củi cam |

> Outline 1px tiếp tục tái dùng `27` (`#3a211f`). Lửa lò/brazier tiếp tục tái dùng nhóm màu lửa chuẩn `0b` (`#d9442a`), `35` (`#ff8a2a`), `02` (`#ffc84a`), `06` (`#fff3b0`) để tái sử dụng `CYCLE_GROUPS.flame` có sẵn.

---

## 5. Các quyết định cần chủ dự án phê duyệt

| ID | Câu hỏi | Phương án A | Phương án B | Khuyến nghị & hệ quả |
|---|---|---|---|---|
| **Q1** | Mô hình skin cho Era 7 | **Mỗi Era 1 bộ skin riêng** (18 slot riêng `INDUSTRIAL`) | Gộp đôi Era 7 + 8 (`INDUSTRIAL+ELECTRIC`) | **Chọn A.** Giữ trải nghiệm lên Era khác biệt rõ (gạch đỏ hơi nước vs điện khí Art Deco). Tốn thêm ~1 đợt art ở Era 8 nhưng hạ tầng `indexed-v3` đã sẵn. |
| **Q2** | Chủ đề thị giác Era 7 | **Cách mạng Công nghiệp Anh/châu Âu (~1760–1870)** (gạch đỏ, gang thép, hơi nước) | Steampunk giả tưởng (khí cầu, bánh răng vàng khổng lồ) | **Chọn A.** Nối tiếp mạch lịch sử thật từ Stone → Renaissance; vẫn giữ nét nhấn đồng thau tinh tế, tránh lệch tông Stardew. |
| **Q3** | Số dòng công trình mới | **+2 dòng** (`line_rail_depot` + `line_conservatory`, tổng 18) | Giữ nguyên 16 dòng cũ (không thêm dòng mới) | **Chọn A.** Đúng nhịp Iron/Classical/Medieval/Renaissance (+2 dòng/Era) và làm phong phú bảng xây dựng Era 7. |
| **Q4** | Có thêm đường sắt mini / đường đá mới cho `pathSprites.ts`? | **Đường lát đá cuội xám + đèn ga** (1 kiểu `path_industrial`) | Bổ sung đường ray tàu chạy thật | **Chọn A** cho đợt Era 7 đầu tiên để không phát sinh rủi ro/schema. Đường ray có thể tách thành phase riêng sau. |
| **Q5** | 3 vai trò Villager Era 7 | **`engineer`, `machinist`, `industrialist`** (theo format `RENAISSANCE`: `banker`/`humanist`/`inventor`) | Đổi tên khác (ví dụ `foreman`/`chemist`/`architect`) | **Chọn A.** Gợi rõ kỹ nghệ hơi nước/cơ khí và phân tách rõ với Renaissance. |
| **Q6** | Cắt beta sau Era 7 hay vẫn giữ `RELEASE_MAX_ERA = 'RENAISSANCE'`? | **Giữ `RELEASE_MAX_ERA = 'RENAISSANCE'`** khi phát triển Era 7, chỉ nâng sau khi QA đủ | Nâng cap ngay khi merge Era 7 | **Chọn A.** Đảm bảo bản beta bạn bè luôn ổn định và không lộ nội dung đang làm dở. |

---

## 6. Lộ trình triển khai (đã chốt sau khi duyệt Q1–Q6)

| Đợt | Phạm vi chính | Deliverable | Ràng buộc an toàn |
|---|---|---|---|
| **P-Era7-1** *(đang triển khai)* | **Dữ liệu, kinh tế, dân làng, giải thưởng, i18n & QA** | Mở rộng `buildingCatalog.ts` (+11 cấp cho 16 dòng + 2 dòng mới `line_rail_depot`, `line_conservatory` = 18 dòng), `IMPLEMENTED_ERAS` gồm `INDUSTRIAL`, 3 vai trò **`engineer`, `foreman`, `industrialist`** (dwelling Lv.40–50 = 12 slot, guild +25%), 2 award (`industrial_magnate`, `industrial_titan`), i18n EN+VI, UI tab/modal/Gallery, dev presets `industrial_ready`/`industrial_started`, `scripts/simulateEra7.ts`. Sprite tạm dùng placeholder từ Renaissance; đường tạm dùng skin Renaissance. | **Không** đổi kinh tế Era 1–6 (`simulatePacing` Stone→Ren vẫn `+0.0%`). Chưa đăng ký `ERA_PALETTES_V3.industrial` (chuyển sang P-Era7-2). Giữ `RELEASE_MAX_ERA = 'RENAISSANCE'`. |
| **P-Era7-2** | **Palette `industrial`, sprite `indexed-v3`, ánh sáng & animation** | Đăng ký `ERA_PALETTES_V3.industrial` (bắt đầu từ `5e`), author 18 sprite `industrial` dạng `indexed-v3` (từ `art_src/industrial_stardew/` qua `png-to-matrix.ts --palette-id industrial`), nối `industrialStardewSpriteData.ts`, `buildingLights`, `SPRITE_CYCLE_MASKS`, `SMOKE_ANCHORS`, tuỳ chọn `SPRITE_ANIMATIONS` (đồng hồ, ống hơi), khoá SHA-256 hash 18 sprite mới + 65 sprite cũ. | Hash 65 sprite cũ giữ nguyên 100%; `overflowTop <= 32`; bóng `01` chỉ ở hàng cuối. |
| **P-Era7-3** | **Đường `path_industrial`, sprite dân làng, QA & phát hành** | Vẽ sheet PNG 3 villager Era 7 (`engineer`, `foreman`, `industrialist`), thêm `path_industrial` (đá cuội xám + đèn gas), kiểm thử trình duyệt/visual + `export-sprites`, chỉ sau khi chủ dự án duyệt mới nâng `RELEASE_MAX_ERA` lên `'INDUSTRIAL'` (beta.3). | Quét `dist/` & zip beta sạch, schema tương thích ngược. |
