# ĐẶC TẢ THIẾT KẾ & MÔ PHỎNG CÂN BẰNG BRONZE AGE (MILESTONE 5C — 5C-2b / 5C-2c-1 / 5C-2c-2 / 5C-2c-3)

> **Trạng thái tài liệu:** **Công trình (`5C-2c-1`: `10` công trình Bronze Age), Dân làng Bronze (`5C-2c-2`: `smith` / `merchant` / `mason`, `BRONZE_VILLAGER_MAX_PER_ROLE = 4`, `entryFloor` Phương án A, `144` ErrorCodes, `862` khóa EN/VI), và Chặng `5C-2c-3` (UX chuyển Era, Web Preview `Preview Era Switch`, E2E Stone → Bronze & kiểm toán bất biến Milestone 5C) ĐÃ TRIỂN KHAI & KIỂM ĐỊNH (`828/828 PASS`); công tắc `ERA_ADVANCE_ENABLED = false` VẪN TẮT ở bản phát hành chờ quyết định bật chính thức sau khi duyệt Milestone 5C.**  
> **Đồng bộ số liệu thật (`docs/design_numbers.json`):** Mọi số liệu chuẩn hóa trong tài liệu này khớp 100% với tệp canonical `docs/design_numbers.json` và được kiểm tra tự động qua `__tests__/core/designNumbersSync5c2c1c.test.ts` đối chiếu trực tiếp `src/core/civilization/` và `scripts/simulateBronzeAge.ts`.  
> **Asset đã sẵn sàng từ Milestone 5G:** `src/ui/components/civilization/bronzeSpriteData.ts` (`10` công trình Bronze), `bronzeConstructionSpriteData.ts` (`40` sprite giai đoạn thi công), `public/assets/sprites/villagers/{smith,merchant,mason}.png` (`64×64`), và `public/assets/sprites/era/tool_skins_16.png` (hàng `1` = Bronze Age).

---

## MỤC 1. ĐẶC TẢ 10 CÔNG TRÌNH BRONZE AGE

### 1.1. Bảng Tổng Hợp Thông Số 10 Công Trình

Toàn bộ `id` và `footprint` dưới đây khớp 100% với `BRONZE_AGE_SPRITE_DATA` trong `src/ui/components/civilization/bronzeSpriteData.ts`:

| # | `definitionId` | Tên EN / VI | Footprint | Nhóm (`Category`) | Giới hạn đặt | `baseCost` | Hệ số nâng (`mult`) | `maxLevel` | `minPlayerLevel` | `minTotalFocusMinutes` | Thời gian xây đặt (`placeJob`) | Hiệu ứng theo cấp |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| 1 | `bronze_apiary` | **Apiary** / **Trại Ong** | `2×2` (`4`) | `DECORATIVE` | `2` | `70` | `1.00` *(không nâng)* | `1` | `9` | `540` | `1` thợ · `3,600s` (`1.0h`) | Trang trí, `0` CoinBonus, `0` XP |
| 2 | `bronze_watchtower` | **Watchtower** / **Chòi Canh** | `2×3` (`6`) | `DECORATIVE` | `2` | `110` | `1.00` *(không nâng)* | `1` | `12` | `900` | `2` thợ · `5,400s` (`1.5h`) | Trang trí, `0` CoinBonus, `0` XP |
| 3 | `bronze_longhouse` | **Bronze Longhouse** / **Nhà Dài Đồng** | `4×2` (`8`) | `FOCUS_SUPPORT` | `1` | `120` | `1.55` | `5` | `10` | `600` | `2` thợ · `7,200s` (`2.0h`) | `FOCUS_FEATURE_UNLOCK`: `+2` suất dân làng Bronze / cấp (tối đa `10` dân Bronze ở Lv.5) |
| 4 | `bronze_scribe_hall` | **Scribe Hall** / **Nhà Ghi chép** | `2×3` (`6`) | `FOCUS_SUPPORT` | `1` | `180` | `1.00` *(không nâng)* | `1` | `13` | `1,000` | `2` thợ · `7,200s` (`2.0h`) | `FOCUS_STAT_UNLOCK`: mở chỉ số năng suất theo giờ & Era (`focus_metric_era_productivity`) |
| 5 | `bronze_town_hall` | **Town Hall** / **Nhà Hội đồng** | `4×3` (`12`) | `FOCUS_SUPPORT` | `1` | `420` | `1.00` *(không nâng)* | `1` | `18` | `1,800` | `4` thợ · `14,400s` (`4.0h`) | `FOCUS_FEATURE_UNLOCK`: mở preset/kỷ luật Hội đồng Bronze (`focus_preset_bronze_council`) |
| 6 | `bronze_market_stall` | **Market Stall** / **Sạp Chợ** | `2×2` (`4`) | `ECONOMY_EFFECT` | `2` | `80` | `1.28` | `10` | `9` | `600` | `1` thợ · `3,600s` (`1.0h`) | `COIN_BONUS`: `+0.5%/cấp` (`+5.0%` tại Lv.10; `2` cái = `+10.0%`) |
| 7 | `bronze_irrigated_field` | **Irrigated Field** / **Ruộng Tưới tiêu** | `3×3` (`9`) | `ECONOMY_EFFECT` | `2` | `100` | `1.28` | `10` | `11` | `800` | `2` thợ · `7,200s` (`2.0h`) | `COIN_BONUS`: `+0.5%/cấp` (`+5.0%` tại Lv.10; `2` cái = `+10.0%`) |
| 8 | `bronze_grain_silo` | **Bronze Grain Silo** / **Kho Thóc Đồng** | `2×3` (`6`) | `ECONOMY_EFFECT` | `2` | `120` | `1.28` | `10` | `13` | `1,000` | `2` thợ · `7,200s` (`2.0h`) | `COIN_BONUS`: `+0.5%/cấp` (`+5.0%` tại Lv.10; `2` cái = `+10.0%`) |
| 9 | `bronze_craft_workshop` | **Craft Workshop** / **Xưởng Thủ công** | `3×2` (`6`) | `ECONOMY_EFFECT` | `2` | `150` | `1.30` | `10` | `15` | `1,300` | `3` thợ · `9,000s` (`2.5h`) | `COIN_BONUS`: `+1.0%/cấp` (`+10.0%` tại Lv.10; `2` cái = `+20.0%`) |
| 10 | `bronze_forge` | **Bronze Forge** / **Lò Rèn Đồng** | `3×2` (`6`) | `ECONOMY_EFFECT` | `2` | `190` | `1.30` | `10` | `18` | `1,600` | `3` thợ · `10,800s` (`3.0h`) | `COIN_BONUS`: `+1.0%/cấp` (`+10.0%` tại Lv.10; `2` cái = `+20.0%`) |

> **Quy mô tổng thể Bronze Age (`docs/design_numbers.json`):** **`17` công trình đặt mới tối đa** (`2+2+1+1+1+2+2+2+2+2 = 17` công trình, tổng **`108` ô** bản đồ; cộng **`63` ô** tối đa từ `17` công trình Stone Age = **`34` công trình / `171` ô** xây dựng). Khi nén bằng `GridMap` + `canPlaceBuilding`, tối thiểu lý thuyết & thực dụng ở `0%` đệm là **`k = 7` lần mở đất** (`11` chunks = `176` ô, dư `5` ô = `2.84%`), và ở mức **`10–15%` đệm đi lại cho dân làng** là **`k = 8` lần mở đất** (`12` chunks = `192` ô, dư `21` ô = `10.94%`, vừa đủ `21` ô trống cho tối đa `21` dân làng; `k = 9` đạt `208` ô, dư `37` ô = `17.79%`). Tổng chi phí công trình Bronze gộp tối đa (`maxGross`) là **`54,836 Coins`**; sau giảm giá Smith `-15%` / Elder `-30%` theo đúng `applyCostDiscount` từng bậc (`maxNetExact`) là **`38,752 Coins`** (ước lượng liên tục `×0.7`: `~38,743 Coins`). (Tham chiếu Stone Age: `buildingFloorGross = 3,907 Coins`, `buildingFullGross = 4,951 Coins`.)

---

### 1.2. Chi Tiết Điều Kiện Mở Khóa, Nâng Cấp & Vai Trò Thiết Kế Từng Công Trình

- **Công thức nâng cấp (tái sử dụng `src/core/civilization/` hiện có):**
  - Chi phí nâng cấp `L -> L+1` (`1 <= L < maxLevel`): `calculateUpgradeCost(def, L) = Math.round(baseCost * Math.pow(upgradeCostMultiplier, L))`.
  - Cổng cấp người chơi khi nâng cấp (`getBuildingUpgradeRequiredPlayerLevel`): `def.unlockRequirements.minPlayerLevel + currentLevel * 1`. Ví dụ `bronze_forge` (`minPlayerLevel = 18`) nâng lên Lv.10 cần Player Level `18 + 9 = 27` (hoàn toàn khả thi khi người chơi `2h/ngày` đạt `Lv.36` ở cuối Bronze Age).
  - Thời gian & nhân lực nâng cấp (`getUpgradeJobSpec(L)`): `crew = (L <= 2 ? 1 : 2)`, `durationSeconds = 5 * L * 60` (`300s` ở Lv.1→2 tăng dần tới `2,700s` ở Lv.9→10; tổng `Lv.1→10` là `13,500s` = `3.75h` công thợ mỗi công trình trước giảm thời gian của Thợ đá `Mason`).
- **Chi tiết từng công trình:**
  1. **`bronze_apiary` (Apiary / Trại Ong — `2×2`, `DECORATIVE`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.9`, `540m` Focus. Không có điều kiện dân làng hay tiền đề.
     - *Vai trò thiết kế:* Món trang trí đầu Bronze Age giá rẻ (`70C`, xây `1h`) giúp người chơi vừa lên Era có ngay công trình Bronze đầu tiên đặt quanh ruộng/nhà dân, tạo cảm giác thay đổi thị giác tức thì. Không thể nâng cấp (`maxLevel = 1`).
  2. **`bronze_watchtower` (Watchtower / Chòi Canh — `2×3`, `DECORATIVE`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.12`, `900m` Focus, **tối thiểu `11` dân làng tổng** (`requiredVillagers = 11`).
     - *Vai trò thiết kế:* Điểm nhấn kiến trúc biên giới khu định cư (`110C`), khuyến khích người chơi lấp đầy dân số trước khi mở rộng ra nhiều chunk mới. Không thể nâng cấp (`maxLevel = 1`).
  3. **`bronze_longhouse` (Bronze Longhouse / Nhà Dài Đồng — `4×2`, `FOCUS_SUPPORT`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.10`, `600m` Focus, **đã hoàn thành `stone_age_study_cave`** (`prerequisiteBuildingIds: ['stone_age_study_cave']`).
     - *Vai trò thiết kế:* Trục xương sống tuyển dân Bronze Age (tương đương Hang trú ẩn ở Stone Age). Giới hạn `1` nhà, nâng từ `Lv.1..5`, mỗi cấp mở `+2` suất dân làng Bronze (`2 -> 4 -> 6 -> 8 -> 10` suất). Chi phí gộp 1 nhà lên Lv.5 là `1,734 Coins` (~`1,232 Coins` sau giảm giá Elder `-30%` / Smith `-15%`). **Lưu ý:** giống Hang trú ẩn, nhà đang xây lần đầu (`UNDER_CONSTRUCTION`) không cấp suất tuyển dân mới; trong thời gian nâng cấp vẫn giữ sức chứa cấp hiện tại.
  4. **`bronze_scribe_hall` (Scribe Hall / Nhà Ghi chép — `2×3`, `FOCUS_SUPPORT`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.13`, `1,000m` Focus, **đã hoàn thành `stone_age_elder_hut`** (`prerequisiteBuildingIds: ['stone_age_elder_hut']`).
     - *Vai trò thiết kế:* Mở rộng giá trị từ `Elder's Hut` (đã mở `Focus Streak`), mở khóa thẻ thống kê mới (`FOCUS_STAT_UNLOCK`: `focus_metric_era_productivity` — hiệu suất theo khung giờ & tỷ trọng đóng góp giữa các kỷ nguyên trong `StatsView`). Xây xong 1 lần là hoàn thiện (`maxLevel = 1`, `180C`).
  5. **`bronze_town_hall` (Town Hall / Nhà Hội đồng — `4×3`, `FOCUS_SUPPORT`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.18`, `1,800m` Focus (`30h`), **tối thiểu `14` dân làng tổng**, **có đủ cả `3` vai trò Bronze** (`requiredRoles: ['smith', 'merchant', 'mason']`), và **đã hoàn thành `bronze_longhouse` + `bronze_scribe_hall`**.
     - *Vai trò thiết kế:* Công trình biểu tượng đỉnh giai đoạn Bronze (`420C`, `4` thợ, `4h` Focus xây). Mở `FOCUS_FEATURE_UNLOCK`: `focus_preset_bronze_council` (cho phép chọn các preset phiên sâu `75m / 90m / 120m` hoặc đánh dấu mốc hội đồng trong `TimerView`, **tuyệt đối không cộng Coin/XP thụ động**).
  6. **`bronze_market_stall` (Market Stall / Sạp Chợ — `2×2`, `ECONOMY_EFFECT`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.9`, `600m` Focus, **đã hoàn thành `bronze_longhouse`**.
     - *Vai trò thiết kế:* Công trình kinh tế đầu tiên của Bronze Age (`80C`, `×1.28`, `1` thợ `1h`), `+0.5%` mỗi cấp (`+5.0%` ở Lv.10; `2` quầy = `+10.0%`). Tạo bước đệm kinh tế nhẹ nhàng khi người chơi vừa vào Bronze.
  7. **`bronze_irrigated_field` (Irrigated Field / Ruộng Tưới tiêu — `3×3`, `ECONOMY_EFFECT`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.11`, `800m` Focus.
     - *Vai trò thiết kế:* Công trình kinh tế nông nghiệp chiếm diện tích lớn (`3×3`), buộc người chơi mở đất hợp lý; `+0.5%` mỗi cấp (`2` ruộng Lv.10 = `+10.0%`).
  8. **`bronze_grain_silo` (Bronze Grain Silo / Kho Thóc Đồng — `2×3`, `ECONOMY_EFFECT`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.13`, `1,000m` Focus, **đã hoàn thành `bronze_irrigated_field`**.
     - *Vai trò thiết kế:* Chuỗi phụ thuộc rõ ràng (`Ruộng Tưới tiêu -> Kho Thóc Đồng`), `+0.5%` mỗi cấp (`2` kho Lv.10 = `+10.0%`).
  9. **`bronze_craft_workshop` (Craft Workshop / Xưởng Thủ công — `3×2`, `ECONOMY_EFFECT`):**
     - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.15`, `1,300m` Focus, **có tối thiểu `1 smith`**.
     - *Vai trò thiết kế:* Chuyển pha kinh tế giữa Bronze Age sang sản xuất công cụ; tỷ lệ `+1.0%` mỗi cấp (`2` xưởng Lv.10 = `+20.0%`), đòi hỏi `3` thợ và `2.5h` xây dựng.
  10. **`bronze_forge` (Bronze Forge / Lò Rèn Đồng — `3×2`, `ECONOMY_EFFECT`):**
      - *Mở khóa:* `era >= BRONZE_AGE`, `Lv.18`, `1,600m` Focus, **tối thiểu `13` dân làng tổng** và **có tối thiểu `1 smith`**.
      - *Vai trò thiết kế:* Công trình kinh tế chủ lực cuối Bronze Age (`190C`, `×1.30`, `+1.0%/cấp`, `2` lò Lv.10 = `+20.0%`, tổng chi phí gộp `8,097C/cái`), đóng vai trò tiền đề tự nhiên để bước tiếp sang Iron Age sau này.

---

### 1.3. Quy Tắc Trần `CoinBonus` Toàn Cục & Chống Lạm Phát

- **Bất biến kinh tế bắt buộc:**
  1. `DECORATIVE` tuyệt đối không nâng cấp (`maxLevel = 1`, `effects = []`).
  2. `ECONOMY_EFFECT` bị khóa giới hạn từng loại (`buildLimit = 2` cho mỗi trong 5 loại = tối đa `10` công trình kinh tế Bronze).
  3. **Zero Passive Income:** mọi công trình và dân làng không bao giờ sinh Coins/XP theo thời gian thực.
  4. **`CoinBonus` chỉ nhân vào Coins của phiên Focus hoàn thành** (`RewardEngine`), **không bao giờ** nhân vào XP hay phần thưởng Daily/Weekly Quests.
  5. **Không nhân kép theo Era:** công trình đang xây lần đầu (`UNDER_CONSTRUCTION`) cho `0%`.
- **Cơ cấu trần `CoinBonus` đề xuất (Cộng dồn tuyến tính — Additive):**
  - **Trần Stone Age giữ nguyên:** **`+150%`** (`4× Foraging Post Lv.5 = +40%`, `4× Granary Lv.5 = +60%`, tối đa `8× Crafter = +40%`, `Complete Tribe = +10%`).
  - **Đóng góp Bronze Age tối đa:** **`+100%`** gồm:
    - `5` loại công trình kinh tế Bronze (`2×` mỗi loại lên `Lv.10`): `10% + 10% + 10% + 20% + 20% = +70%`.
    - `4× Merchant` (`+5%/người`, trần `+20%`) + `Bronze Guild Synergy` (`>= 1` mỗi vai trò Bronze = `+10%`) = `+30%`.
  - **Trần toàn cục Bronze Age (`PROPOSED_BRONZE_GLOBAL_COIN_BONUS_CAP`):** **`+250%`** (`+150%` Stone + `+100%` Bronze).
  - **Lý do cân bằng:** Hệ số Coin tổng chỉ đi từ trần **`×2.50`** (Stone max) lên trần **`×3.50`** (Bronze max) — tức **tăng tối đa `+40.0%` sản lượng Coin/giờ** (và trong thực tế nếu người chơi giữ `5 Elder` lấy `-30%` giảm giá nâng cấp thay vì `8 Crafter`, mức thực dụng đạt `+235%` tức `×3.35`, tăng `+34.0%`). Nhờ biên độ tăng vừa phải này:
    - Không xảy ra lạm phát lũy tiến;
    - `Daily Quests` (`40C/ngày`) & `Weekly Quests` (`150C/tuần`) vẫn chiếm khoảng `15–28%` tổng thu nhập tuần ở người chơi `1–2h/ngày`, giữ nguyên động lực làm Quest;
    - Giá công trình Bronze có thể neo sạch ở mức `70–190C` base / hệ số `1.28–1.30` mà không phải thổi phồng số lên hàng trăm nghìn Coins.

---

## MỤC 2. ĐẶC TẢ 3 VAI TRÒ DÂN LÀNG BRONZE AGE

### 2.1. Nhà Ở, Sức Chứa, Chi Phí Tuyển & Trần Dân Số

| Thuộc tính | Stone Age (giữ nguyên) | Bronze Age (đề xuất) |
|---|---|---|
| Công trình nhà ở | `stone_age_study_cave` (`3×3`, `max 1`, `Lv.1..5`) | `bronze_longhouse` (`4×2`, `max 1`, `Lv.1..5`) |
| Suất tuyển mới | `2` suất / cấp (`2..10` dân Stone trả phí) | `2` suất / cấp (`2..10` dân Bronze trả phí) |
| Dân đặc biệt | `Founder Villager` (`0` Coin, `0` suất Hang) | Không tạo thêm Founder thứ hai |
| Trần dân theo Era | Tối đa `10` dân tuyển + `1` Founder = **`11`** | Tối đa `10` dân Stone + `1` Founder + `10` dân Bronze = **`21`** |
| Công thức giá tuyển | `round(25 × 1.35^n)` (`villager.ts:128-150`: `n = villagers.length + (founderRole ? 1 : 0)`) | `round(120 × 1.28^n)` *(đã triển khai `5C-2c-2`, đếm riêng bể dân Longhouse `n = 0..9`, tối đa `4` người/vai trò)* |
| Bảng giá từng người | **Có Founder (`n = 1..10`, đường chơi thật):** `[34, 46, 62, 83, 112, 151, 204, 276, 372, 503]` (**`1,843C`**)<br>*Không Founder (`n = 0..9`):* `[25, 34, 46, 62, 83, 112, 151, 204, 276, 372]` (**`1,365C`**) | **`[120, 154, 197, 252, 322, 412, 528, 676, 865, 1,107]`** (tổng **`4,633C`** cho `n = 0..9`) |
| Spritesheet (`5G`) | `{elder,crafter,woodworker}.png` | `{smith,merchant,mason}.png` |

*(Kiểm chứng công thức `getVillagerRecruitCost(n) = Math.round(25 * Math.pow(1.35, n))` tại `src/core/civilization/villager.ts`: trong lối chơi thật, người chơi chọn `Founder` miễn phí trước khi tuyển nên `evaluateRecruitment` cộng thêm `+1` từ `founderRole` vào biến đếm `n`, khiến `10` dân trả phí đầu tiên đi qua `n = 1..10` với tổng `1,843 Coins`; còn dãy `n = 0..9` là `1,365 Coins`, không phải `1,369 Coins`. Ở `5C-2c-2`, bể tuyển dân Bronze tại Longhouse đếm `n = 0..9` độc lập với Stone/Founder để giữ tổng `4,633 Coins`, kèm giới hạn `BRONZE_VILLAGER_MAX_PER_ROLE = 4` mỗi vai trò.)*

### 2.3. Kiểm Toán Sức Chứa Bản Đồ & Xếp Lưới (`GridMap` + `placementValidator`)

- **Lý thuyết:** Tổng diện tích đặt tối đa = `63` ô (`17` công trình Stone) + `108` ô (`17` công trình Bronze) = **`171` ô** (`34` công trình). Với `64` ô ban đầu (`4` chunks `4×4`) + `16k` ô mỗi `k` lần mở rộng, ngưỡng lý thuyết tối thiểu là `k = ceil((171 - 64)/16) = 7` lần mở đất (`11` chunks = `176` ô).
- **Xếp thực tế bằng `GridMap` + `canPlaceBuilding` (`__tests__/core/designNumbersSync5c2c1c.test.ts`):**
  1. **Giả định `0%` đệm trống (xếp khít tối đa):** Đặt lọt toàn bộ `34` công trình ở **`k = 7` lần mở đất** (`11` chunks = `176` ô, `171` ô chiếm, dư **`5` ô = `2.84%`**).
  2. **Giả định `10–15%` đệm trống cho dân làng đi lại:** Đặt lọt toàn bộ `34` công trình ở **`k = 8` lần mở đất** (`12` chunks = `192` ô, `171` ô chiếm, dư **`21` ô = `10.94%`** — vừa bằng `21` ô riêng biệt cho trần `21` dân làng). Nếu cần `>15%` đệm, **`k = 9`** (`13` chunks = `208` ô) cho dư **`37` ô = `17.79%`**.
- **Chi phí Coin & Cổng Level cho từng bước mở đất (`1..12`):** `getExpansionRequiredLevel(k) = k + 2` (`Lv.3` cho `k=1` đến `Lv.14` cho `k=12`). Tại điểm vào Bronze (`Lv.14–17`), cổng Level của toàn bộ `k = 1..12` đã được đáp ứng. Tổng chi phí Coin gộp: `k = 1..3` (Stone) = `120C`; `k = 4..7` (`4` bước Bronze) = `305C` gộp (`290C` với `1 Woodworker`, `244C` với `4 Woodworkers`); `k = 4..8` (`5` bước Bronze) = `415C` gộp (`395C` / `332C`); `k = 4..10` (`7` bước Bronze) = `680C` gộp (`647C` / `544C`). Không có nghẽn sức chứa hay nghẽn tài nguyên ở mức `k = 7..9`.

### 2.2. Vai Trò, Buff, Trần Buff & Tương Tác Với Dân Stone Age

1. **`merchant` (Thương nhân / Merchant):**
   - **Buff:** `+5%` (`+0.05`) `CoinBonus` cộng dồn mỗi người — chỉ áp dụng cho Focus Coins của phiên hoàn thành, không tác động XP hay Quests.
   - **Trần vai trò:** **`+20%`** (tại `4` Merchant; tuyển thêm Merchant thứ `5+` chỉ tăng thêm `1` nhân công xây dựng, không tăng thêm CoinBonus).
   - **Synergy `Bronze Guild`:** Khi có ít nhất `1 smith`, `1 merchant`, `1 mason` → cộng thêm cố định **`+10%`** (`+0.10`) `CoinBonus` (tương tự `Complete Tribe +10%` của Stone Age, hai synergy độc lập nhau).
   - **Giới hạn cứng:** Dù sở hữu đồng thời `8 Crafter` (`+40%`) + `Complete Tribe` (`+10%`) + `4 Merchant` (`+20%`) + `Bronze Guild` (`+10%`) + toàn bộ công trình Stone (`+100%`) + Bronze (`+70%`), tổng cuối vẫn bị kẹp cứng ở trần **`+250%`** (`PROPOSED_BRONZE_GLOBAL_COIN_BONUS_CAP`).

2. **`smith` (Thợ rèn / Smith):**
   - **Buff:** `-5%` (`-0.05`) chi phí Coin **đặt công trình mới (`PLACE_BUILDING` `baseCost`)** mỗi người.
   - **Trần vai trò:** **`-20%`** (tại `4` Smith; công thức `applyCostDiscount(baseCost, smithDiscountRate)` giữ sàn `>= 1 Coin`).
   - **Quan hệ bất biến với `Elder`:**
     - `Elder` chỉ giảm giá **`UPGRADE_BUILDING`** (`-6%/người`, trần `-30%`).
     - `Smith` chỉ giảm giá **`PLACE_BUILDING`** (`-5%/người`, trần `-20%`).
     - `Woodworker` chỉ giảm giá **`EXPAND_LAND`** (`-5%/người`, trần `-40%`).
     - **Tuyệt đối không cộng dồn 2 nguồn giảm giá trên cùng một giao dịch.** Phá hủy công trình (`DEMOLISH`) hoàn trả theo `paidCoins` thực tế đã lưu hoặc theo công thức an toàn (không bao giờ hoàn lời quá số tiền đã trả).

3. **`mason` (Thợ đá / Mason):**
   - **Buff:** `-5%` (`-0.05`) **thời gian Focus xây dựng** (`durationSeconds`) cho các công việc **`place` và `upgrade`** (khi xếp job mới) mỗi người.
   - **Trần vai trò:** **`-20%`** (tại `4` Mason; sàn tối thiểu **`>= 60` giây** cho mọi job có `baseSeconds > 0`, giữ nguyên `0s` cho job `0s` như Campfire).
   - **Quan hệ với các hệ thống khác:**
     - Không giảm giá Coins (không chồng lên Elder/Smith).
     - Không sinh Coins/XP thụ động và không thay đổi số giây Focus thật mà người chơi tích lũy vào Stats/Quests — chỉ giúp cùng lượng Focus thực tế hoàn tất job xây dựng nhanh hơn tối đa `20%`.
     - Toàn bộ `21` dân làng (gồm cả `Founder`, `Stone`, và `Bronze`) đều tham gia hàng đợi `assignJobsFifo` làm thợ xây dựng (`crew`).

---

## MỤC 3. TÁC ĐỘNG LIÊN HỆ THỐNG KHI CHUYỂN ERA

1. **Bảo toàn 100% tài sản Stone Age:**
   - Khi trả phí nâng cấp Era (`500 Coins`) và đạt đủ điều kiện `STONE_TO_BRONZE_ADVANCE_REQUIREMENTS`, toàn bộ `<= 17` công trình Stone Age, lưới `GridMap` đã mở, `<= 10` dân Stone + `Founder Villager`, ví Coins, XP/Level và chuỗi Streak/Quests đều giữ nguyên vẹn, không xóa và không reset bản đồ.
2. **Làm rõ `entryFloor = 5` và `upgradeCap = 10` (`src/core/civilization/eraRules.ts`):**
   - Hiện `ERA_LEVEL_RULES.BRONZE_AGE` (`eraRules.ts:46`) đã định nghĩa `{ upgradeCap: 10, entryFloor: 5, provisional: false }`, và hàm `getEntryLevel(era, carriedLevel)` (`eraRules.ts:197-206`) tính `min(max(carriedLevel, entryFloor), upgradeCap)`.
   - **`upgradeCap = 10`:** Cho phép các công trình Bronze `ECONOMY_EFFECT` đạt tới `Lv.10`, trong khi `STONE_AGE_BUILDING_DEFINITIONS` giữ nguyên `definition.maxLevel = 5` (hoặc `3` với Decorative). Vì `getEffectiveMaxLevel(def, 'BRONZE_AGE') = min(def.maxLevel, 10)`, **các công trình Stone Age vẫn dừng ở trần `Lv.5` / `Lv.3`**, ngăn việc nâng `Foraging Post` / `Granary` lên Lv.10 phá trần `+150%` Stone.
   - **Vị trí dùng `entryFloor` / `getEntryLevel` trong mã hiện tại:** Qua kiểm tra toàn bộ `src/`, `__tests__/`, `scripts/`, `entryFloor` và `getEntryLevel` hiện chỉ tồn tại trong `eraRules.ts` (`ERA_LEVEL_RULES.BRONZE_AGE.entryFloor = 5`, `getEntryLevel`) và `__tests__/core/eraRules.test.ts` — hàm `applyEraAdvance` và `CivilizationCoordinator.advanceEra` không ép nâng công trình cũ khi chuyển Era. Do `STONE_TO_BRONZE_ADVANCE_REQUIREMENTS` vốn bắt buộc `Cave/Foraging/Granary >= Lv.5`, **`5C-2c-2` ĐÃ CHỐT Phương án A (`entryFloorPolicy: "A_preserve_actual_level"`)** tại Mục 5.1: giữ nguyên cấp thực tế của `stone_age_elder_hut` và `Campfire/Standing Stone`, xem `entryFloor` là mức tham chiếu.
3. **Skin công cụ theo Era (`tool_skins_16.png` hàng `1`):**
   - Trong `5G`, `getEraToolSkinRow('BRONZE_AGE') = 1` và `FocusSceneArea` + `Awards` (`builder`, `master_builder`, `land_clearer`) đã nhận prop `era`. Khi `civilization.era` chuyển sang `'BRONZE_AGE'` ở `5C-2c`, toàn bộ dân làng trong cảnh Focus và 3 huy hiệu xây dựng tự động chuyển sang bộ công cụ đồng hàng `1` không cần thêm asset mới.
4. **Hiển thị Catalog xây dựng & Tuyển dân trong Popup `400px`:**
   - `BuildingCatalogPanel` thêm bộ lọc/nhóm tab ngắn **`Stone` | `Bronze`** (mặc định mở tab `Bronze` khi người chơi đang ở Bronze Age) để không tạo danh sách `16` thẻ quá dài trong popup `400×600px`.
   - Khi nhấn `bronze_longhouse` mở `BuildingDetailsModal`, hiển thị khối **Tuyển dân làng Bronze (`Smith | Merchant | Mason`)** tương đồng UX của `stone_age_study_cave`, kèm chỉ báo sức chứa riêng (`0/2 .. 10/10`) và cảnh báo trần buff vai trò (`4/4` = đạt trần).
   - `CivilizationHeader` kích hoạt nút **Tiến hóa Era** (khi ở `STONE_AGE`, hiển thị checklist `evaluateEraAdvance` và nút xác nhận tốn `500 Coins` khi đủ điều kiện).
5. **Đề xuất nối tiếp cho `Quests` & `Awards` (chỉ liệt kê cho giai đoạn sau, KHÔNG sửa trong `5C-2b`/`5C-2c`):**
   - **Quests:** Có thể bổ sung 1–2 Daily/Weekly Quest tùy chọn hoặc giữ nguyên pool `40C/day · 150C/week` hiện tại (mô phỏng bên dưới chứng minh pool Quest hiện tại đã cân bằng hoàn hảo cho cả Bronze Age).
   - **Awards (TUYỆT ĐỐI `0` Coins, `0` XP, `0` buff thụ động):** Bổ sung nhóm thành tựu kỷ nguyên mới thuần danh hiệu như `Bronze Pioneer` (lên Bronze Age), `Longhouse Architect` (nâng Longhouse Lv.5), `Bronze Guild` (đủ Smith + Merchant + Mason), `Council Hall` (xây xong Town Hall), `Bronze Master` (hoàn tất toàn bộ 10 loại công trình Bronze).

---

## MỤC 4. MÔ PHỎNG CÂN BẰNG (CHẠY THẬT BẰNG `npx tsx scripts/simulateBronzeAge.ts`)

### 4.1. Phương Pháp & Các Giả Định Minh Bạch

Script `scripts/simulateBronzeAge.ts` nhập trực tiếp các hàm thuần từ `src/core/` (`RewardEngine`, `MultiplierRules`, `aggregateCoinBonus`, `calculatePlayerLevel`, `STONE_AGE_BUILDING_DEFINITIONS`, `calculateUpgradeCost`, `getBuildingUpgradeRequiredPlayerLevel`, `evaluateEraAdvance`, `GridMap`, `assignJobsFifo`, `advanceJobs`, `getUpgradeJobSpec`, `getExpansionCost`, `getExpansionRequiredLevel`, `evaluateRecruitment`, `applyCostDiscount`, `applyCompletedSession`, `claimQuest`):

1. **Hồ sơ tập trung mỗi ngày:** `1h/d [60m]`, `1.5h/d [45m×2]`, `2h/d [60m×2]` & `[120m]`, `3h/d [45m×4]`, `[60m×3]` & `[180m]`.
2. **Founder Villager:** mặc định chọn `'crafter'` (`+5%` CoinBonus miễn phí từ Ngày 1).
3. **Chiến lược chi tiêu tham chiếu (Optimal ROI Greedy):**
   - *Giai đoạn Stone Age:* ưu tiên tối đa hóa ROI CoinBonus (`Foraging Post`, `Granary`, `Crafter`, `Elder`, `Woodworker`, `Complete Tribe`), mở đủ `3` chunk, nâng `Cave` Lv.5 và đặt đủ `Campfire` + `Standing Stone` + `Elder's Hut`, giữ đủ `500 Coins` lên Bronze Age ngay khi thỏa `evaluateEraAdvance`.
   - *Giai đoạn Bronze Age:* mở rộng tối đa dân Stone lên `11` người (ưu tiên `5 Elders` để lấy **`-30%`** giảm giá nâng cấp, `1 Woodworker`, `5 Crafters` → tổng CoinBonus thực dụng đạt **`+235%`**), xây `bronze_longhouse` lên Lv.5, tuyển **`4 Merchants` + `3 Smiths` + `3 Masons`** (`10` dân Bronze = **`+30%`** CoinBonus, `-15%` giá đặt mới, `-15%` thời gian xây), mở rộng đất tự động mỗi khi thiếu chỗ cho footprint lớn (`4×2`, `4×3`, `3×3`), và nâng toàn bộ `5×2 = 10` công trình kinh tế Bronze lên `Lv.10`.
4. **Độ nhạy giả định:** Chạy 3 bộ đối chiếu:
   - *Kịch bản chuẩn:* tỷ lệ hoàn thành phiên **`100%`** + nhận đều **`Daily/Weekly Quests`** (`40C/ngày`, `150C/tuần`).
   - *Độ nhạy thực tế:* tỷ lệ hoàn thành phiên **`90%`** (cứ `10` phiên có `1` phiên bỏ dở giữa chừng — `0` Coins/XP/Job/Quest, chỉ cộng `50%` phút vào `totalFocusMinutes`).
   - *Độ nhạy chỉ Focus (`noQ`):* **`100%`** hoàn thành phiên nhưng **không claim Quests** để tách riêng vai trò của Quest.

---

### 4.2. Bảng (a) & (b): Tiến Độ Từ Stone → Bronze Và Hoàn Tất Bronze Age

**Kịch bản chuẩn (`100%` hoàn thành phiên + Quests):**

| Hồ sơ Focus / ngày | (a) Stone → Bronze | Entry State | (b1) Đạt sàn Bronze *(sau lên Era)* | (b2) Max 100% Bronze *(sau lên Era)* | Tổng ngày từ Ngày 1 | Cấp độ & CoinBonus cuối | Mở đất (`chunks` thêm) |
|---|---:|---|---:|---:|---:|---|---:|
| `1h/ngày [60m]` | **`18` ngày** | `Lv.14, +120%` | `+80` ngày | **`+108` ngày** | `126` ngày | `Lv.37, +235%` | `+11` |
| `1.5h/ngày [45m×2]` | **`14` ngày** | `Lv.14, +120%` | `+68` ngày | **`+87` ngày** | `101` ngày | `Lv.37, +235%` | `+10` |
| **`2h/ngày [60m×2]` *(chuẩn)*** | **`10` ngày** | `Lv.14, +120%` | **`+41` ngày** | **`+57` ngày** | `67` ngày | `Lv.36, +235%` | `+12` |
| **`2h/ngày [120m]` *(gộp phiên)*** | **`9` ngày** | `Lv.15, +120%` | **`+34` ngày** | **`+46` ngày** | `55` ngày | `Lv.36, +235%` | `+10` |
| `3h/ngày [45m×4]` | **`8` ngày** | `Lv.14, +120%` | `+36` ngày | **`+45` ngày** | `53` ngày | `Lv.36, +235%` | `+10` |
| `3h/ngày [60m×3]` | **`7` ngày** | `Lv.14, +120%` | `+28` ngày | **`+38` ngày** | `45` ngày | `Lv.36, +235%` | `+10` |
| `3h/ngày [180m]` | **`6` ngày** | `Lv.17, +120%` | `+17` ngày | **`+23` ngày** | `29` ngày | `Lv.37, +235%` | `+10` |

> **Kiểm tra mục tiêu:**
> - Bảng (a) tái lập chính xác tuyệt đối mốc `PRODUCT_SPEC.md`: **`6–8` ngày (`3h/ngày`) · `9–10` ngày (`2h/ngày`) · `14` ngày (`1.5h/ngày`) · `18` ngày (`1h/ngày`)**.
> - Bảng (b2) cho nhóm chuẩn **`2h/ngày`**: **`+46` đến `+57` ngày** sau khi lên Bronze Age — nằm chính giữa khung mục tiêu **`~45–60` ngày**.
> - Ghi chú thuật ngữ `(b1) Đạt sàn Bronze`: có tối thiểu `1×` mỗi công trình trang trí & hỗ trợ, `bronze_longhouse` đạt `Lv.5`, `2×` mỗi công trình kinh tế đạt `>= Lv.8`, và có ít nhất `1` người mỗi vai trò `smith`/`merchant`/`mason`.

**Độ nhạy thực tế (`90%` hoàn thành phiên + Quests) và Focus thuần (`100%`, không Quest):**

| Hồ sơ | S→B (`@90%`) | Floor (`@90%`) | Max sau Era (`@90%`) | S→B *(no Quest)* | Floor *(no Quest)* | Max sau Era *(no Quest)* |
|---|---:|---:|---:|---:|---:|---:|
| `1h/d [60]` | `20d` | `+90d` | `+119d` (`139d`) | — | — | — |
| `1.5h/d [45,45]` | `15d` | `+76d` | `+96d` (`111d`) | `16d` | `+74d` | `+95d` (`111d`) |
| `2h/d [60,60]` | `10d` | `+47d` | **`+63d`** (`73d`) | `11d` | `+44d` | **`+61d`** (`72d`) |
| `2h/d [120]` | `10d` | `+38d` | **`+51d`** (`61d`) | — | — | — |
| `3h/d [45,45,45,45]` | `9d` | `+37d` | `+50d` (`59d`) | — | — | — |
| `3h/d [60,60,60]` | `8d` | `+31d` | `+42d` (`50d`) | `7d` | `+30d` | `+41d` (`48d`) |
| `3h/d [180]` | `6d` | `+19d` | `+26d` (`32d`) | — | — | — |

---

### 4.3. Bảng (c): Tốc Độ Kiếm Coin / Giờ Focus Trước Và Sau Bronze (Kiểm Chứng Chống Lạm Phát)

Kết quả trích trực tiếp từ `RewardEngine.calculateReward(...)` với cấu hình thật của repo (`Countdown 1.5C/m`, `Stopwatch 1.0C/m`, `MultiplierRules` từ `×1.0` đến `×2.5`):

| Chế độ Focus (Hệ số thời lượng) | Stone Base (`+0%`) | Stone Entry (`+120%`) | Stone Max (`+150%`) | Bronze Optimal (`+235%`)* | Bronze Cap (`+250%`)** | Tăng vs Stone Max *(Optimal / Cap)* |
|---|---:|---:|---:|---:|---:|---:|
| `Stopwatch 25m` (`×1.0`) | `60.0` | `132.0` | `150.0` | `201.0` | `210.0` | **`+34.0%` / `+40.0%`** |
| `Stopwatch 60m` (`×1.4`) | `84.0` | `184.8` | `210.0` | `281.4` | `294.0` | **`+34.0%` / `+40.0%`** |
| `Countdown 25m` (`×1.0`) | `90.0` | `198.0` | `225.0` | `301.5` | `315.0` | **`+34.0%` / `+40.0%`** |
| `Countdown 45m` (`×1.2`) | `108.0` | `237.6` | `270.0` | `361.8` | `378.0` | **`+34.0%` / `+40.0%`** |
| `Countdown 60m` (`×1.4`) | `126.0` | `277.2` | `315.0` | `422.1` | `441.0` | **`+34.0%` / `+40.0%`** |
| `Countdown 120m` (`×1.8`) | `162.0` | `356.4` | `405.0` | `542.7` | `567.0` | **`+34.0%` / `+40.0%`** |
| `Countdown 180m` (`×2.5`) | `225.0` | `495.0` | `562.5` | `753.8` | `787.5` | **`+34.0%` / `+40.0%`** |

*\*Bronze Optimal (`+235%`): giữ `5 Elders + 5 Crafters + 1 Woodworker` (`+135%` Stone) để hưởng giảm `-30%` giá nâng cấp, cộng `+100%` Bronze.*  
*\*\*Bronze Cap (`+250%`): đội hình `8 Crafters + 1 Elder + 1 Woodworker` (`+150%` Stone) + `+100%` Bronze (`×3.50 / ×2.50 = +40.0%`).*  
*Không có bất kỳ sự bùng nổ Coin hay mất cân bằng nào giữa các chế độ; phần thưởng XP giữ nguyên `100%` không bị ảnh hưởng bởi `CoinBonus`.*

---

### 4.4. Bảng (d): Tổng Giây Focus Xây Dựng & Số Ngày Thực Tế Theo Số Thợ

Tính trên toàn bộ khối lượng công việc tiêu chuẩn của Bronze Age: **`17` công trình đặt mới (`122,400s`) + `94` lượt nâng cấp (`138,000s`, gồm `4` cấp Longhouse + `9×10 = 90` cấp `10` công trình kinh tế) + `7` lần mở đất Bronze** (`25,200s`, từ `3` lên `10` mở rộng theo hành vi đặt tuần tự của simulator), mô phỏng qua `assignJobsFifo` và `advanceJobs` (tôn trọng trần hệ thống **`MAX_ACTIVE_CONSTRUCTION_JOBS = 4`**). *(Nếu chỉ mở đúng mức tối thiểu từ bài toán nén `GridMap`: `4` lần Bronze ở `k=7 / 0% đệm` giảm `-10,800s` JobSec còn `274,800s` @ Mason=0 / `60,975s` WallFocus @ Mason=3, Crew=10 = `8.5d` tại `2h/ngày`; `5` lần Bronze ở `k=8 / 10.94% đệm` giảm `-7,200s` còn `278,400s` @ Mason=0 / `61,005s` WallFocus @ Mason=3, Crew=10 = `8.5d` tại `2h/ngày` — chênh dưới `0.2–0.3` ngày so với mốc `8.7d` của `7` lần mở đất Bronze.)*

| Mức giảm tốc `Mason` | Tổng công việc (`JobSeconds`) | Số thợ (`crew`) | Giờ Focus thực (`WallFocus`) | Song song hiệu dụng | `1h/ngày` | `1.5h/ngày` | `2h/ngày` | `3h/ngày` |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `Mason = 0` (`0%`) | `285,600s` (`79.33h`) | `4` thợ *(tối thiểu)* | `164,700s` (`45.75h`) | `1.73×` | `45.8d` | `30.5d` | `22.9d` | `15.3d` |
| `Mason = 0` (`0%`) | `285,600s` (`79.33h`) | `6` thợ | `110,100s` (`30.58h`) | `2.59×` | `30.6d` | `20.4d` | `15.3d` | `10.2d` |
| `Mason = 0` (`0%`) | `285,600s` (`79.33h`) | `8` thợ | `83,100s` (`23.08h`) | `3.44×` | `23.1d` | `15.4d` | `11.5d` | `7.7d` |
| `Mason = 0` (`0%`) | `285,600s` (`79.33h`) | `10..21` thợ *(bão hòa 4 slot)* | `72,300s` (`20.08h`) | `3.95×` | `20.1d` | `13.4d` | `10.0d` | `6.7d` |
| **`Mason = 3` (`-15%`)** | **`246,540s` (`68.48h`)** | `4` thợ | `142,155s` (`39.49h`) | `1.73×` | `39.5d` | `26.3d` | `19.7d` | `13.2d` |
| **`Mason = 3` (`-15%`)** | **`246,540s` (`68.48h`)** | `8` thợ | `71,715s` (`19.92h`) | `3.44×` | `19.9d` | `13.3d` | `10.0d` | `6.6d` |
| **`Mason = 3` (`-15%`)** | **`246,540s` (`68.48h`)** | **`10..21` thợ** | **`62,535s` (`17.37h`)** | **`3.94×`** | **`17.4d`** | **`11.6d`** | **`8.7d`** | **`5.8d`** |
| `Mason = 4` (`-20%` cap) | `233,520s` (`64.87h`) | `10..21` thợ | `59,280s` (`16.47h`) | `3.94×` | `16.5d` | `11.0d` | `8.2d` | `5.5d` |

> **Nhận xét cân bằng tốc độ xây:** Dù song song tối đa đạt `~17.4h` Wall-Focus (`~8.7` ngày ở `2h/ngày`), tổng thời gian thực để hoàn tất Bronze Age vẫn là `46–57` ngày ở `2h/ngày` vì nút thắt chính nằm ở **nguồn Coins** và **cổng Player Level** — đúng triết lý thiết kế Focus Quest (không bị kẹt hàng đợi xây dựng vô tận, nhưng vẫn cần gom đủ Focus Coins và Level). Ở đầu Bronze nếu người chơi chỉ có `4–6` thợ, thời gian xây `30–46h` đóng vai trò động lực rõ rệt để nâng Longhouse và tuyển thêm dân lên `>= 10` thợ.

---

## MỤC 5. CÁC QUYẾT ĐỊNH THIẾT KẾ ĐÃ CHỐT TRONG `5C-2c-1` & `5C-2c-2`

1. **Cách áp dụng `entryFloor = 5` của `ERA_LEVEL_RULES.BRONZE_AGE` lên công trình Stone Age mang sang (`stone_age_elder_hut`):**
   - *Bối cảnh:* `STONE_TO_BRONZE_ADVANCE_REQUIREMENTS` yêu cầu `Cave/Foraging/Granary >= Lv.5`, nhưng `Elder's Hut` chỉ cần `>= Lv.1`. Hàm `getEntryLevel('BRONZE_AGE', carriedLevel)` hiện trả về `max(carriedLevel, 5)`.
   - **ĐÃ CHỐT Ở `5C-2c-2`:** **Phương án (A) (`A_preserve_actual_level`)** — giữ nguyên cấp thực tế của công trình cũ khi bấm chuyển Era (`elder_hut` vẫn giữ `maxLevel = 5` để tự nâng tiếp bằng Coins/Focus nếu muốn; `ERA_LEVEL_RULES.BRONZE_AGE.entryFloor = 5` & `getEntryLevel` giữ làm quy tắc tham chiếu).

2. **Phạm vi giảm thời gian của `Mason` (`-5%/người`, trần `-20%`):**
   - **ĐÃ CHỐT Ở `5C-2c-2`:** **Phương án (A)** — chỉ áp dụng cho `place` và `upgrade` (giữ sàn tối thiểu `>= 60` giây, giữ `0s` cho công trình tức thì như Campfire, và giữ `expand = 3,600s` cố định để rạch ròi với `Woodworker`).

3. **Phạm vi giảm giá đặt mới của `Smith` (`-5%/người`, trần `-20%`):**
   - **ĐÃ CHỐT Ở `5C-2c-2`:** **Phương án (A)** — áp dụng cho mọi lệnh `PLACE_BUILDING` (giữ sàn `>= 1 Coin`, không chồng lên giảm giá nâng cấp `Elder` hay giảm giá mở đất `Woodworker`).

4. **Cách thực thi trần `CoinBonus` (`+150%` Stone vs `+250%` Bronze):**
   - **ĐÃ CHỐT Ở `5C-2c-1` / `5C-2c-2`:** **Phương án (A)** — dùng hàm chuẩn hóa `getEraCoinBonusCap(era)` (`1.50` cho `STONE_AGE`, `2.50` cho `BRONZE_AGE+`) trong `extractCappedCivilizationCoinBonuses` / `getCappedCivilizationCoinBonusRate` và `CivilizationCoordinator`.

5. **Phạm vi mở khóa UI thực tế của `bronze_scribe_hall` (`focus_metric_era_productivity`) & `bronze_town_hall` (`focus_preset_bronze_council`) trong `5C-2c`:**
   - **ĐÃ CHỐT & TRIỂN KHAI Ở `5C-2c-1`:** **Phương án (A)** — thẻ KPI `stats-era-productivity-card` ở `StatsView` + `3` preset chip `75m / 90m / 120m` (`BRONZE_COUNCIL_PRESETS`) mở khóa trong `DurationPresetChips` / `TimerView`.

---

## MỤC 6. LỘ TRÌNH TRIỂN KHAI 5C-2c (CHIA LÀM 3 CHẶNG: `5C-2c-1` ĐÃ XONG, `5C-2c-2` ĐÃ XONG, `5C-2c-3` KẾ TIẾP)

### 6.1. Chặng Đã Hoàn Tất (`5C-2c-1` — Công trình Bronze Age, `ERA_ADVANCE_ENABLED = false`)

1. **Core & Catalog (`src/core/civilization/` & `src/types/`):** đã mở rộng `BuildingUnlockRequirements` (`requiredVillagers`, `requiredRoles`, `prerequisiteBuildingIds`), bổ sung `10` công trình Bronze vào `BRONZE_AGE_BUILDING_DEFINITIONS` + `ALL_BUILDING_DEFINITIONS`, `CONSTRUCTION_PLACE_SPEC` (`16` mục), giới hạn đặt từng loại (`BRONZE_AGE_BUILDING_LIMITS`), `getEraCoinBonusCap` (`+150%` Stone / `+250%` Bronze), và `evaluateBuildingUnlockRequirements`.
2. **Coordinator, ErrorCodes & Simulator (`src/background/`, `src/i18n/`, `src/ui/`):** đã nối `civilizationCoordinator.ts`, `extensionClient.ts`, `139` ErrorCodes, `837` khóa EN/VI parity, sprite `bronzeSpriteData.ts` + `bronzeConstructionSpriteData.ts` qua `spriteRegistry.ts`, tab `Stone | Bronze` trong `BuildingCatalogPanel.tsx`, preview sức chứa `bronze_longhouse` trong `BuildingDetailsModal.tsx`, và hiệu ứng `bronze_scribe_hall` (`StatsView.tsx`) / `bronze_town_hall` (`DurationPresetChips.tsx` `[75, 90, 120]` + `TimerView.tsx`). Giữ nguyên `CURRENT_SCHEMA_VERSION = 7` và `ERA_ADVANCE_ENABLED = false`.

### 6.2. Chặng Đã Hoàn Tất (`5C-2c-2` — 3 Vai trò Dân làng Bronze, `ERA_ADVANCE_ENABLED = false` VẪN TẮT)

1. **Core Villagers, Buffs & Validation (`src/core/civilization/`, `src/types/`):** tách bể dân Bronze (`bronzeVillagers?: readonly BronzeVillager[]`, `BronzeVillagerRole = 'smith' | 'merchant' | 'mason'`, giữ `VILLAGER_ROLES` = Stone roles) đếm riêng tại `bronze_longhouse` (`120 × 1.28^n`, tối đa `10` dân ở Lv.5, **`BRONZE_VILLAGER_MAX_PER_ROLE = 4`**), khóa tuyển khi `era < BRONZE_AGE` (`CIV_BRONZE_VILLAGER_ERA_LOCKED`) hoặc vượt trần vai trò (`CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED`), chặn phá dỡ Longhouse còn dân (`CIV_LONGHOUSE_HAS_VILLAGERS`), gộp tổng crew tối đa `21` (`getTotalVillagerCount`), chốt `entryFloor` Phương án A (`entryFloorPolicy: 'A_preserve_actual_level'`), áp dụng `Smith` (`-5%`/trần `-20%` `baseCost` đặt mới, `>= 1C`), `Merchant` (`+5%`/trần `+20%` `CoinBonus`), `Bronze Guild` (`+10%`), `Mason` (`-5%`/trần `-20%` thời gian `place/upgrade`, sàn `>= 60s`), kẹp tổng `CoinBonus` theo `getEraCoinBonusCap` (`+150%` Stone / `+250%` Bronze+).
2. **Coordinator, Simulator & UI (`src/background/`, `src/ui/`, `src/i18n/`):** nối `recruitVillager`, `placeBuilding`, `upgradeBuilding`, `expandLand`, `assignJobs` (`RECRUIT_VILLAGER` hỗ trợ cả Stone/Bronze + `extensionClient.ts` simulator parity), giữ `CURRENT_SCHEMA_VERSION = 7` & `ERA_ADVANCE_ENABLED = false`; cập nhật `BuildingDetailsModal.tsx` (khu tuyển dân Bronze trong Longhouse có bộ đếm `x/4`, khóa Stone Era & đủ vai trò `4/4`), `BuildingCatalogPanel.tsx` (giá Smith, thời gian Mason, mở khóa `requiredRoles`), `RewardHelpModal.tsx` (mục Dân làng Bronze + Bronze Guild), `MapGridView.tsx`, `FocusJobAssignmentCard.tsx`, `FocusSceneArea.tsx` (hiển thị & gán việc cho dân Bronze cùng `smith.png`/`merchant.png`/`mason.png`), mở rộng lên **`144`** `ErrorCode` và **`862`** khóa i18n EN/VI parity.

### 6.3. Chặng Đã Hoàn Tất (`5C-2c-3` — UX Chuyển Era, Công cụ Preview & Nghiệm thu E2E; `ERA_ADVANCE_ENABLED = false` vẫn TẮT)

1. Kiểm chứng trọn vẹn luồng E2E Stone → Bronze (`eraAdvanceE2e5c2c3.test.ts` & `eraAdvanceUi5c2c3.test.ts`), bổ sung preset `era_ready`/`bronze_started` và công tắc Web Preview `DEV_SET_ERA_ADVANCE_OVERRIDE` trong `DevGodModePanel.tsx` (§5, tách khỏi `dist/` 100%), hoàn thiện phản ứng `EraAdvanceModal` / `BuildingCatalogPanel` / `FocusSceneArea`, gia cố `LevelSystem` O(1), và rà soát 100% bất biến Milestone 5C. **`ERA_ADVANCE_ENABLED = false` vẫn giữ nguyên TẮT trong `constants.ts` & `docs/design_numbers.json` cho tới khi người dùng phê duyệt mở khóa.**

#### Các tệp trọng tâm đã tác động ở `5C-2c-2`
- **Core:** `src/core/civilization/{civilizationState,constants,jobs,villager,villagerBuffs,villagerWander,civilizationBonusHelper,eraRules}.ts`.
- **Background, Simulator & Types:** `src/types/errors.ts`, `src/background/civilizationCoordinator.ts`, `src/background/sessionCoordinator.ts`, `src/ui/services/extensionClient.ts`.
- **UI & i18n:** `src/ui/components/civilization/{BuildingCatalogPanel,BuildingDetailsModal,MapGridView,VillagerSprite,spriteRegistry}.tsx/.ts`, `src/ui/components/{FocusJobAssignmentCard,FocusSceneArea,RewardHelpModal}.tsx`, `src/ui/utils/{focusSceneModel,focusWorkSceneModel,buildingI18n}.ts`, `src/i18n/{errorTranslator,locales/en,locales/vi}.ts`.

### 6.4. Rủi Ro Chính & Cách Giảm Thiểu

| Rủi ro | Ảnh hưởng | Biện pháp giảm thiểu |
|---|---|---|
| Công trình `4×3` / `4×2` khó tìm chỗ trống hoặc sai tọa độ âm trên `GridMap` | Không đặt được `Longhouse` / `Town Hall` dù đủ ô tổng | Đảm bảo `MapGridView` & `GridMap` giữ đúng bounding box âm; thêm test đặt footprint `4×3` qua ranh giới chunk âm/dương |
| Lỗi tính gộp `Elder` + `Smith` hoặc tràn trần `CoinBonus` `+250%` | Lạm phát Coins hoặc giá `0` Coin | Unit test ép biên `Smith 4 + Elder 5 + Crafter 8 + Merchant 4 + max buildings` luôn bị kẹp ở `-20% / -30% / +250%` |
| Save v7 hiện tại của người chơi bị reset mất bản đồ/dân khi nâng schema | Mất tiến độ Stone Age | Migration/sanitizer đọc phòng thủ mọi save v7; test migration giữ nguyên `buildings`, `villagers`, `founderRole`, `jobs`, `coins` |
| Tràn chiều rộng popup `400px` hoặc thiếu khóa i18n VI | Gãy UI / fail `i18nStaticGuard` | Tab hóa `Stone | Bronze` trong Catalog; test SSR & static i18n parity 100% |

### 6.5. Bộ Kiểm Thử Bắt Buộc Cho 5C-2c

1. **Core tests (`__tests__/core/`):** mở khóa đủ `10` công trình Bronze (prerequisites, roles, villager count), tính giá `Smith`/`Elder` tách bạch, `Mason` giảm giây giữ sàn `60s`, trần `+250%` toàn cục, `executeEraAdvance` nguyên tử và bất biến giữ Stone Age ở `maxLevel <= 5`.
2. **Storage & Background tests (`__tests__/storage/`, `__tests__/background/`):** migration từ save v7 có dữ liệu thật, `ADVANCE_ERA` dưới `StorageMutex` + rollback khi storage lỗi, `RECRUIT_VILLAGER` cho `smith`/`merchant`/`mason` với sức chứa `bronze_longhouse`, sync `cachedBonuses` sang `SessionCoordinator`.
3. **UI & Packaging tests (`__tests__/ui/`):** hiển thị Catalog `Stone | Bronze` tại `400px`, modal Tiến hóa Era, modal `Longhouse` tuyển 3 vai trò Bronze, `MapGridView` render `bronzeSpriteData` & `bronzeConstructionSpriteData`, `FocusSceneArea` chuyển sang công cụ Bronze (`row = 1`), giữ `0` God Mode / `jsxDEV` trong `dist/`.
