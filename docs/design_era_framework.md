# KHUNG KIẾN TRÚC MỞ RỘNG TỚI ERA 11 (`MILESTONE ERA-5a`)

> **Phạm vi:** Tài liệu kiến trúc dài hạn (không chỉnh sửa mã nguồn trong `ERA-5a`) chuẩn bị nền tảng dữ liệu-hướng (data-driven) để Focus Quest mở rộng trơn tru từ 3 Era hiện hành (`STONE_AGE`, `BRONZE_AGE`, `IRON_AGE`) qua Era 4–6 (`CLASSICAL`, `MEDIEVAL`, `RENAISSANCE`) tới **Era 11 (`INTERPLANETARY`)** mà **không bùng nổ số học, không kẹt thời gian thi công, và không phình dung lượng gói Chrome Extension**.
>
> **Đối chiếu mã nguồn gốc (`Chặng 0`):** Toàn bộ trích dẫn tệp/dòng trong tài liệu này đối chiếu trực tiếp từ `src/` tại mốc `ERA-4b` (`881` tests PASS, `CURRENT_SCHEMA_VERSION = 9`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 4`, `ERA_ADVANCE_ENABLED = false`).

---

## 1. BẢNG THỨ TỰ CHÍNH THỨC 11 ERA & KẾ HOẠCH MIGRATION ENUM

### 1.1. Danh sách `11` Era chính thức (`CIVILIZATION_ERAS`)

Hiện tại `src/core/civilization/buildingTypes.ts:11–31` chỉ có **8** Era (`STONE_AGE`, `BRONZE_AGE`, `IRON_AGE`, `MEDIEVAL`, `EARLY_MODERN`, `MODERN`, `FUTURISTIC`, `INTERPLANETARY`), **thiếu 3 Era**: `CLASSICAL`, `RENAISSANCE`, `INDUSTRIAL`. Ngoài ra `ERA_LEVEL_RULES` (`src/core/civilization/eraRules.ts:50–60`) chỉ đặt `upgradeCap = 60` cho `INTERPLANETARY` (`< 100`).

Bảng canonical **11 Era** mới:

| # | Enum Key | Tên Tiếng Việt | Tên Tiếng Anh | Bề rộng Band (Dòng thường) | Cấp tối đa Dòng gốc Stone | Trần `CoinBonus` (`O4`) | Ghi chú mỹ thuật & vị trí enum |
|---:|---|---|---|---:|---:|---:|---|
| 1 | `STONE_AGE` | Thời Đồ Đá | Stone Age | `5` | `5` | `+150%` | Đã cài đặt (`src/core/`). |
| 2 | `BRONZE_AGE` | Thời Đồ Đồng | Bronze Age | `5` | `10` | `+250%` | Đã cài đặt (`5G-2` Cận Đông). |
| 3 | `IRON_AGE` | Thời Đồ Sắt | Iron Age | `5` | `15` | `+350%` | Đã cài đặt (Đá xám / Sắt). |
| 4 | **`CLASSICAL`** *(Mới)* | **Thời Cổ Đại** | **Classical Era** | **`7`** | **`22`** | **`+475%`** | Chèn giữa `IRON_AGE` và `MEDIEVAL`. Hy–La cột đá cẩm thạch, mái ngói đất nung. |
| 5 | `MEDIEVAL` | Thời Trung Cổ | Medieval Era | **`8`** | **`30`** | **`+625%`** | Đã có trong enum (`#4→#5`). Khớp hoàn toàn phong cách **Tiny Town** (khung gỗ, thành quách, cối xay gió). |
| 6 | **`RENAISSANCE`** *(Mới)* | **Thời Phục Hưng** | **Renaissance Era** | **`9`** | **`39`** | **`+800%`** | Chèn giữa `MEDIEVAL` và `INDUSTRIAL`. Mái vòm đồng/ngói đỏ, nhà in, đài thiên văn. |
| 7 | **`INDUSTRIAL`** *(Mới)* | **Thời Công Nghiệp** | **Industrial Era** | **`11`** | **`50`** | **`+1000%`** | Khung mở rộng: gạch đỏ, hơi nước, đường sắt, đồng hồ cơ. |
| 8 | `EARLY_MODERN` | Thời Cận Đại (Điện khí) | Early Modern / Electric | **`12`** | **`62`** | **`+1250%`** | Làm rõ nghĩa `EARLY_MODERN` trong game = Cận đại đầu thế kỷ XX / Điện khí hóa & Art Deco. |
| 9 | `MODERN` | Thời Hiện Đại | Modern Era | **`14`** | **`76`** | **`+1550%`** | Khung mở rộng: kính-thép, bán dẫn, năng lượng sạch. |
| 10 | `FUTURISTIC` | Thời Tương Lai | Futuristic Era | **`16`** | **`92`** | **`+1900%`** | Khung mở rộng (sci-fi): tháp quang tử, sinh cảnh vòm, phản ứng hợp hạch. |
| 11 | `INTERPLANETARY` | Thời Liên Hành Tinh | Interplanetary Era | **`18`** | **`110`** | **`+2300%`** | Khung mở rộng (sci-fi): bến không gian quỹ đạo, nhà kính địa khai hóa (`> 100` cấp: **ĐẠT `110`**). |

> **Ngoại lệ dòng `line_council` (`1` cấp/Era):** Dòng công trình trung tâm (`line_council`, mở ở `BRONZE_AGE`) giữ quy tắc **mỗi Era `+1` cấp cột mốc (`levelCount = 1`)**, đạt `Lv.1` tại Bronze → `Lv.2` Iron → `Lv.3` Classical → `Lv.4` Medieval → `Lv.5` Renaissance → ... → **`Lv.10` tại Interplanetary** (tương ứng mở rộng `ACTIVE_JOB_SLOTS` từ `4` lên tới `12+`).

### 1.2. Chính sách Migration Enum khi chèn `CLASSICAL`, `RENAISSANCE`, `INDUSTRIAL`

- Hiện tại mọi bản lưu thực tế (`schema v9`, `ERA_ADVANCE_ENABLED = false` mặc định; QA chỉ chạm tới `IRON_AGE`) đều có `era ∈ { STONE_AGE, BRONZE_AGE, IRON_AGE }` — **vị trí chỉ mục `0, 1, 2` giữ nguyên 100%** khi chèn `CLASSICAL` ở chỉ mục `3`, nên **không gây lệch chỉ mục cho mọi save Stone/Bronze/Iron**.
- **An toàn cho save dev/tương lai:**
  1. Tuyệt đối **không lưu số thứ tự Era (`0..10`)** vào `Storage` — chỉ lưu chuỗi enum `CivilizationEra` (`'STONE_AGE'`, `'MEDIEVAL'`, ...).
  2. `getEraIndex(era)` đọc vị trí động từ `CIVILIZATION_ERAS.indexOf(era)`.
  3. Tại hàm migration (từ `v9→v10` khi bắt đầu code Era 4), nếu gặp save thử nghiệm cũ lỡ mang `MEDIEVAL..INTERPLANETARY` mà thiếu mốc `CLASSICAL`, giữ nguyên khóa `era` string và mở khóa mọi band trước `era` hiện tại theo chỉ số mới (`CLASSICAL` coi như đã vượt qua).

---

## 2. THAM SỐ HÓA THEO `(bandEra, levelInBand)` & CHỨNG MINH KHÔNG TRÀN SỐ (`ERA 1→11`)

### 2.1. Sai lầm nếu giữ hàm mũ cố định & Giải pháp Thuôn hệ số (`Tapered costMultiplier`)

Tại `src/core/civilization/buildingCatalog.ts:59–92` (`buildEraBands`), công thức hiện tại là:

```ts
// buildingCatalog.ts:74-86
bandBaseCost = runningBandBaseCost;
levelCost(levelInBand) = Math.round(bandBaseCost * Math.pow(costMultiplier, levelInBand));
runningBandBaseCost *= Math.pow(costMultiplier, levelCount);
```

- **Rủi ro đã phát hiện:** Nếu giữ `costMultiplier = 1.28–1.32` (như Stone/Bronze của `line_dwelling`) xuyên suốt `110` cấp tới Era 11, chi phí nâng cấp tại `Lv.110` sẽ đạt $10 \times 1.32^{110} \approx \mathbf{1.84 \times 10^{14}}$ (vượt quá `100` tỷ và tiến sát giới hạn an toàn JSON/UI!).
- **Giải pháp chuẩn hóa trong `ERA-5a`:** Áp dụng **hệ số nhân thuôn dần theo từng Era (`Tapered costMultiplier`)**: giữ nguyên **100%** giá trị Era 1–3 đang chạy (`src/core/`), rồi giảm dần độ dốc ở Era 4–11 (`1.09 → 1.06 → 1.045 → 1.04 → 1.03 → 1.025 → 1.02 → 1.015` cho các dòng có nền gốc lớn; `1.15 → 1.12 → 1.10 → 1.08...` cho `line_council`).
- **Bổ sung trường trong `EraBandSpec` (`buildingTypes.ts:90–102`):** Đổi tên/khái quát hóa `EraBandSpec` để mỗi band tự chứa:
  - `era: CivilizationEra` (thay cho khóa cứng `SkinBandId = 'STONE' | 'BRONZE' | 'IRON'`),
  - `skinBandId: string` (tách biệt lớp hiển thị hình ảnh để **có thể gộp 2 Era dùng chung 1 bộ skin**, xem Mục 4),
  - `minLevel`, `maxLevel`, `levelCount`, `costMultiplier`, `bandBaseCost`,
  - `effectsByLane` (tỷ lệ gia tăng từng cấp nằm ngay trong dữ liệu band).

### 2.2. Chứng minh Toán học & Kiểm tra từ `scripts/simulateEra5.ts` tới `Lv.110`

Chạy trực tiếp `verify11EraScalingAndOverflow()` trong `scripts/simulateEra5.ts` với dãy bề rộng `[5, 5, 5, 7, 8, 9, 11, 12, 14, 16, 18]` và hệ số thuôn `[1.09, 1.06, 1.045 | 1.04, 1.03, 1.025, 1.02, 1.015]` (lấy đúng `bandBaseCost` thực tế của Era 1–3 từ `UNIFIED_BUILDING_LINES`):

| Chỉ số kiểm tra (`scripts/simulateEra5.ts`) | Giá trị đo được | Ngưỡng an toàn | Kết luận |
|---|---:|---:|---|
| Tổng số cấp dòng gốc Stone tại Era 11 (`INTERPLANETARY`) | **`110` cấp** | `> 100` cấp | **ĐẠT (`YES`)** |
| Giá nâng cấp **`line_provisions`** tại **`Lv.110`** | **`4,858 Coins`** | `Number.MAX_SAFE_INTEGER` (`9.007e15`) | **An toàn `1.85e+12×`** |
| Giá nâng cấp **`line_dwelling`** tại **`Lv.110`** (dòng đắt nhất) | **`14,515 Coins`** | `Number.MAX_SAFE_INTEGER` (`9.007e15`) | **An toàn `6.21e+11×`** |
| Tỷ lệ tăng giá mỗi bước (`stepRatio`) toàn bộ `16` dòng Era 4–6 | **`1.05× – 1.25×`** | `<= 1.30×` | **ĐẠT (`<= 1.30x: YES`)** |
| Tính đơn điệu giá nâng cấp mọi dòng Era 1–6 | **16/16 `OK`** | `cost(L+1) >= cost(L)` | **ĐẠT (`All Monotonic: YES`)** |

> *Ghi chú đối soát `src/core/` Era 1–3:* Toàn bộ bước nhảy `> 1.30×` (`line_hearth` `2C→3C = 1.50×`, `line_dwelling` `12C→16C = 1.33×`, `line_aqueduct` `160→211 = 1.32×`) đều nằm ở cấp rất nhỏ của Era 1–3 đã phát hành do làm tròn số nguyên; **từ Era 4 trở đi mọi bước của 16/16 dòng đều `<= 1.25×`**, triệt tiêu hoàn toàn vách đá chi phí tại ranh giới chuyển Era.
>
> *Định dạng số (`src/ui/utils/formatters.ts:137–205`):* Hàm `formatCompactNumber` hiện có các bậc `B` (`1e9`), `M` (`1e6`), `K` (`1e3`) với ngưỡng `10,000`. Khi mở rộng Era 7–11 (nhiều người chơi tích trữ dài hạn hàng trăm nghìn tới triệu Coins), bổ sung thêm bậc `'T'` (`1_000_000_000_000`) đầu mảng `COMPACT_TIERS` là đủ dùng trọn đời game.

---

## 3. TRẦN THỜI GIAN JOB, KHE SONG SONG & NÂNG CẤP NHIỀU CẤP (`MULTI-LEVEL UPGRADE`)

### 3.1. Vấn đề ở `src/core/civilization/jobs.ts` & Công thức Trần mới

Hiện tại `UPGRADE_JOB_BAND_RULES` (`src/core/civilization/jobs.ts:114–124`) quy định thời gian tăng tuyến tính không trần lên tới `INTERPLANETARY: 1110 + 75*(lv-1)` (**18.5 giờ – 39.7 giờ thực sự tập trung cho chỉ 1 cấp nâng cấp**!), và `getEraMatchedPlaceJobSpec` (`jobs.ts:273–278`) lấy `75%` tổng thời gian mọi cấp cộng dồn không có trần. Với người chơi `2h/ngày`, 1 cấp ở `INTERPLANETARY` sẽ mất **20 ngày chỉ để xây xong 1 ô** → trải nghiệm chết lâm sàng.

**Quy tắc trần bắt buộc từ Era 4 trở đi:**
1. **`MAX_SINGLE_UPGRADE_JOB_MINUTES = 360` (`6 giờ` Focus thô):**
   - Công thức theo `(bandEra, levelInBand)`:
     - Era 1–3 (`STONE_AGE`, `BRONZE_AGE`, `IRON_AGE`): giữ nguyên 100% (`15..300m`).
     - `CLASSICAL`: `min(360, 180 + 15 × (levelInBand - 1))` (`180m → 270m` thô).
     - `MEDIEVAL`: `min(360, 240 + 15 × (levelInBand - 1))` (`240m → 345m` thô).
     - `RENAISSANCE` → `INTERPLANETARY`: `min(360, 280 + 10 × (levelInBand - 1))` (chạm trần **`360m`** thô).
   - Sau giảm thời gian `O4` (`-55%..-65%`), thời gian Focus ròng cho 1 cấp nặng nhất tối đa chỉ **`126m – 162m`** (`~1 ngày` tập trung `2h/ngày`), luôn hoàn thành trong vòng `1–2` ngày!
2. **`MAX_ERA_MATCHED_PLACE_JOB_MINUTES = 480` (`8 giờ` Focus thô):**
   - `getEraMatchedPlaceJobSpec` tính `min(480m, round(0.75 × tổng giây Lv.1..startLevel / 60))`. Sau giảm thời gian `-55%..-65%`, thời gian ròng đặt mới công trình đồng bộ Era tối đa **`168m – 216m`** (`~1.5 ngày`).
3. **Mở rộng khe thi công đồng thời (`ACTIVE_JOB_SLOTS`):**
   - Thay `MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL = 6` (`constants.ts:43`, `jobs.ts:330`) bằng hàm động `4 + councilSlots` theo cấp `line_council`: `4` (không Hội đồng) → `5` (Bronze Lv.1) → `6` (Iron Lv.2) → `7` (Classical Lv.3) → `8` (Medieval Lv.4) → `9` (Renaissance Lv.5) → ... → `14` (Interplanetary Lv.10).
4. **Quy tắc `heavyThreshold` & `crew` theo bậc Era:**
   - Khái quát hóa điều kiện cứng `nextLevel >= 11` (`buildingUpgrade.ts:14` & `jobs.ts:279`) thành thuộc tính band `tierCategory` / `bandIndex >= 2` (`heavy` bắt đầu từ `IRON_AGE` band trở lên, `crew = 0` cho `line_dwelling` ở mọi Era, `1` cho Stone Lv.1–3, `2` cho các band giữa, `3` cho công trình lớn / mốc cao).

### 3.2. Thiết kế Nâng cấp Nhiều Cấp (`Multi-Level Upgrade`: `+5` / `Lên đầu Band`)

Khi công trình tiến tới `Lv.30–110`, việc bấm nâng từng cấp `Lv.1→2→...→23` khi đặt trễ hoặc sau một đợt tích trữ Coins sẽ tạo thao tác lặp nhàm chán. Đề xuất tính năng **`Upgrade Batch (+N)`** *(triển khai từ milestone Refactor Đa Era)*:

- **UI trong `BuildingDetailsModal`:** Bên cạnh nút `Nâng +1`, hiện tùy chọn **`Nâng +N`** hoặc **`Tới Lv.<target>`** (tối đa tới `effectiveMaxLevel` hiện tại và `<= playerLevel`). Hiển thị rõ **tổng Coins sau chiết khấu** và **tổng thời gian ròng**.
- **Quy tắc Kinh tế & Anti-Exploit (Bất biến):**
  1. **Trừ tiền Nguyên tử 1 lần:** `batchCost = Σ applyUpgradeDiscount(cost(L), isHeavy(L+1))` cho `L = currentLevel .. targetLevel - 1`. Cộng dồn đúng `totalCoinsSpent += batchCost` để **phá hủy hoàn toàn vẫn hoàn đúng `50%` tổng chi thực tế** (`0` exploit).
  2. **Thời gian thi công gộp có trần:** Tạo `1` `ConstructionJob` duy nhất (`targetLevel = targetLevel`) với `baseDurationSeconds = min(MAX_ERA_MATCHED_PLACE_JOB_MINUTES * 60, Σ upgradeDurationSeconds(L))` rồi áp dụng giảm thời gian hiện hành (sàn `>= 60s`). Không cho phép tách thành `N` job lẻ chiếm khe, và nếu hủy trước khi xong phải hoàn lại đủ `batchCost` (nếu có tính năng cancel) hoặc khóa không cho sửa khi đang chạy giống job thường.
  3. **Hiệu ứng kích hoạt:** Giống nâng 1 cấp — hiệu ứng từ `currentLevel + 1 .. targetLevel` chỉ có hiệu lực sau khi job hoàn thành xong.

---

## 4. KHUNG NGÂN SÁCH ASSET TỚI ERA 11 & ĐÁNH GIÁ GỘP `2` ERA / `1` SKIN

### 4.1. Bài toán phình dung lượng nếu mỗi Era vẽ đủ 10–16 skin riêng

| Kịch bản | Tổng công trình (giả sử +2 dòng/Era tới Era 11 = `26` dòng) | Tổng `(dòng, Era band)` đến Era 11 | Dung lượng ước tính (Pixel PNG `32×32..64×48` + `4` stage thi công tự sinh) | Đánh giá |
|---|---|---|---|---|
| **A. Mỗi Era 1 bộ skin riêng cho mọi dòng** | `26` dòng | `~210` bộ skin (`~1,050` frame gồm 4 stage) | ~`1.8 – 3.5 MB` PNG (nếu nén palette) + công vẽ `~210` nhà rất lớn | Quá nặng công mỹ thuật ở Era 7–11; dễ vượt quá sức sản xuất asset |
| **B. Gộp `2` Era kế tiếp dùng chung `1` `skinBandId` *(Khuyến nghị cho Era 7–11)*** | `26` dòng | **`~105` bộ skin** (Era 1–6 có thể giữ nét đặc trưng từng Era hoặc gộp đôi từ Era 7 trở đi) | **Giảm 50% chi phí vẽ & dung lượng (`~0.9 – 1.7 MB`)** | Cân bằng tối ưu: Era 1–6 nổi bật rõ bản sắc lịch sử; Era 7–8 (Công nghiệp + Điện khí), Era 9–10 (Hiện đại + Tương lai gần), Era 11 (đặc biệt) gọn đẹp |

### 4.2. Kiến trúc `skinBands` tách khỏi `economyBands`

Trong `buildingTypes.ts`:
- Tách **`economyBands`** *(mỗi Era 1 band riêng quy định `minLevel`, `maxLevel`, `costMultiplier`, `effectsByLane`)* khỏi **`visualSkinRef`** *(trỏ tới `skinKey` tái sử dụng)*.
- **Với Era 4–6 (`ERA-5a`):** Chủ dự án có thể chọn:
  - **Phương án 1 (Đầy đủ bản sắc Era 4–6):** Giữ mỗi Era 4 (`CLASSICAL`), Era 5 (`MEDIEVAL`), Era 6 (`RENAISSANCE`) có skin riêng cho các công trình biểu tượng (`line_dwelling`, `line_council`, `line_provisions`, và `6` dòng mới), còn các dòng phụ nhỏ (`1×1` `line_hearth`, `line_monument`, `line_survey`, `line_wisdom`) tái dùng/biến thể màu thông minh khi cần tiết kiệm.
  - **Phương án 2 (Tái dùng Tiny Town cho `MEDIEVAL`):** Bộ asset **Kenney Tiny Town** có sẵn trong dự án vốn là nghệ thuật **Trung Cổ (`MEDIEVAL`)** — giúp giảm mạnh công vẽ cho Era 5 (chi tiết tại `docs/ERA_ASSET_PLAN.md`).
- **Tài nguyên thi công (`0` khung vẽ tay mới):** Tiếp tục dùng `gen_bronze_construction.py` sinh tự động 4 stage `0..3` hoặc hiệu ứng giàn giáo theo tier trên `<canvas>`/`CSS` để dung lượng asset không nhân 5 lần.

---

## 5. KIỂM TOÁN ĐẦY ĐỦ ĐỒ THỊ PHỤ THUỘC `"3 ERA"` TRONG MÃ NGUỒN (`CHẶNG 0 AUDIT`)

Trước khi viết 1 dòng code cho Era 4, mọi vị trí dưới đây (đã xác minh bằng đọc file + `grep` toàn bộ `src/` ngày `2026-12-06`) **bắt buộc chuyển từ nhánh cứng `STONE / BRONZE / IRON` sang bảng dữ liệu `Record<CivilizationEra, ...>`**:

| Nhóm | Tệp & Dòng xác minh | Nút thắt / Khóa cứng `"3 Era"` hiện tại | Hướng refactor bắt buộc ở Giai đoạn Refactor Đa Era |
|---|---|---|---|
| **1. Enum Era & SkinBandId** | `src/core/civilization/buildingTypes.ts:11–31, 78` | `CivilizationEra` thiếu `CLASSICAL`, `RENAISSANCE`, `INDUSTRIAL`; `SkinBandId` khóa `'STONE' \| 'BRONZE' \| 'IRON'`. | Bổ sung 3 Era vào `CIVILIZATION_ERAS`; mở rộng `SkinBandId` thành chuỗi động / danh sách Era-skin. |
| **2. Luật Era, Cap & Phí chuyển** | `src/core/civilization/eraRules.ts:50–60, 106–109, 164–172, 214–220` | `ERA_LEVEL_RULES` dừng `upgradeCap=60` ở `INTERPLANETARY`; `ERA_ADVANCE_REQUIREMENTS_MAP` chỉ có Stone & Bronze; `getEraCoinBonusCap` rẽ nhánh `STONE / BRONZE / else IRON`; `getEffectiveMaxLevel` fallback về `IRON_AGE`. | Đọc 100% từ bảng `ERA_CONFIG_TABLE[era]` (`upgradeCap`, `coinBonusCap`, `advanceRequirements`, `o4Caps`). |
| **3. Hằng số `O4` & `line_council`** | `src/core/civilization/constants.ts:42–43, 102–126, 155–163` | Chỉ có hằng số `STONE_AGE_COIN_BONUS_CAP`..`IRON_AGE_COIN_BONUS_CAP`; `MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL = 6`; chỉ có hằng số Bronze/Iron villager. | Chuyển sang `ERA_O4_LANE_CAPS[era]`, `VILLAGER_SPEC_BY_ERA[era]`, bỏ trần cứng 6 khe ở `line_council`. |
| **4. Catalog & Tham số Giá/Hiệu ứng** | `src/core/civilization/buildingCatalog.ts:59–92, 1207–1261` | `SkinBandSpec` gắn cứng 3 band `STONE/BRONZE/IRON`; `dwellingSlots` hardcode tới `Lv.15`. | Mở rộng `buildEraBands` chạy cho mọi Era `>= unlockEra`; đọc `ratesByLevel` / `bandRule` theo `EraBandSpec`. |
| **5. Giới hạn xây & Phá công trình** | `src/core/civilization/buildingUpgrade.ts:14, 138–149` | `getBuildingPlacementLimit` kiểm tra `IRON_AGE` rồi fallback về `IRON_AGE`; `Lv >= 11` là heavy threshold cố định. | Dùng `getEraIndex` lấy giới hạn gần nhất `<= currentEra`; đọc `isHeavyLevel(def, targetLevel)` từ band. |
| **6. Công việc thi công & Khe** | `src/core/civilization/jobs.ts:114–124, 273–279, 330` | `UPGRADE_JOB_BAND_RULES` bùng lên `1110 + 75*k` phút; `getEraMatchedPlaceJobSpec` không có trần 480m; `startLevel >= 11 ? 3` cố định; `maxActiveJobs` kẹp tại `6`. | Áp trần `360m` (upgrade) & `480m` (place); `maxActiveJobs = 4 + activeCouncilBonusSlots`. |
| **7. Dân làng (Tách 3 mảng cứng)** | `src/core/civilization/villager.ts:59–131`, `villagerBuffs.ts`, `civilizationState.ts:63–71, 104, 297, 464–635` | Lưu 3 mảng riêng `villagers`, `bronzeVillagers`, `ironVillagers`, `recruitedHistory: { stone, bronze, iron }`, 3 bộ hàm tuyển & 3 hàm tính buff rời rạc! | **Refactor trọng tâm:** Gom về `villagers: VillagerInstance[]` mang `era: CivilizationEra` (migration `v9→v10` gộp 3 mảng cũ), `recruitedHistory: Partial<Record<CivilizationEra, number>>`, và 1 bộ hàm tổng quát đọc từ `VILLAGER_ERA_REGISTRY[era]`. |
| **8. Renderer & Sprite Registry** | `src/ui/components/civilization/spriteRegistry.ts:99–189, 236–571` | `UNIFIED_LINE_SPRITE_BANDS` chỉ map `'STONE'\|'BRONZE'\|'IRON'`; `BronzeVillagerSprite` / `IronVillagerSprite` rẽ nhánh riêng theo 3 Era. | Dùng `VillagerVisualSpec` (sheet + hue/palette filter hoặc tint) và `buildingSprites[lineId][skinBandId]` tra bảng tổng quát. |
| **9. Awards & Thống kê mở khóa** | `src/core/awards/awardsCatalog.ts:6–283`, `src/ui/utils/focusStatUnlock.ts:14–21` | Awards & Unlocks cố định 18 dòng Stone/Bronze/Iron (`tribe_bronze`, `iron_*`). | Giữ nguyên `availableFrom: CivilizationEra` đã thiết kế sẵn từ 5D-2; thêm các dòng Era 4–6 gắn `availableFrom: 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE'`. |
| **10. Định dạng số, Lỗi & Dev Tool** | `src/ui/utils/formatters.ts:137–205`, `src/i18n/errorTranslator.ts:1007–1448`, `src/dev/devStateHelpers.ts`, `src/dev/DevGodModePanel.tsx` | Thiếu tier `'T'` trong `formatCompactNumber`; ErrorCodes tuyển dân tách cứng `CIV_STONE_*` / `CIV_BRONZE_*` / `CIV_IRON_*`; God Mode chỉ có preset 3 Era. | Thêm `'T'` vào `COMPACT_TIERS`; gộp mã lỗi `CIV_VILLAGER_ERA_LOCKED` (kèm fallback map mã cũ); God Mode lặp động trên `CIVILIZATION_ERAS`. |

---

## 6. KẾT LUẬN KIẾN TRÚC

Khung 11 Era trong tài liệu này bảo đảm **4 nguyên lý bền vững**:
1. **Chiều sâu dài hạn (`110` cấp):** Dãy bề rộng `[5, 5, 5, 7, 8, 9, 11, 12, 14, 16, 18]` vượt mốc `100` cấp tự nhiên ở Era 11.
2. **An toàn số học (`<= 14,515C` ở `Lv.110`):** Nhờ thuôn `costMultiplier`, giá trị cao nhất vẫn nhỏ hơn `Number.MAX_SAFE_INTEGER` tới `6.21e+11` lần và không có vách đá giữa các Era.
3. **Trần thời gian hợp lý (`360m` / `480m`):** Ngay cả người chơi ở Era cuối cũng hoàn thành công trình trong `1–2` ngày tập trung thật, tránh kẹt hàng đợi vô tận.
4. **Sạch nợ kỹ thuật 3 Era:** Kế hoạch refactor 10 điểm phụ thuộc (`villagersByEra`, `ERA_CONFIG_TABLE`, `skinBandId` tách rời) mở đường cho toàn bộ Era 4–11 thêm mới bằng dữ liệu thuần.
