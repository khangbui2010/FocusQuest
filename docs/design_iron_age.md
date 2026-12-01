# ĐẶC TẢ THIẾT KẾ & MÔ PHỎNG CÂN BẰNG IRON AGE (MILESTONE 5C-3 — PHẦN C)

> **Trạng thái tài liệu:** **Đặc tả & triển khai Iron Age (Milestone 5C-3 — Phần C: `10` công trình Iron Age, `3` vai trò dân làng Iron `metallurgist` / `broker` / `architect`, trần `CoinBonus = +350%`, nâng cấp tối đa `Lv.15`, chuyển Era `BRONZE_AGE -> IRON_AGE`, `5` Awards Iron Age, giữ nguyên `ERA_ADVANCE_ENABLED = false` mặc định).**
> **Đồng bộ số liệu thật (`docs/design_numbers.json`):** Toàn bộ thông số công trình, dân làng, công thức nâng cấp, nén lưới `GridMap` 3 kỷ nguyên (`51` công trình / `289` ô) và bảng mô phỏng kinh tế khớp 100% với mã nguồn `src/core/civilization/` và kết quả chạy thật `npx tsx scripts/simulateBronzeAge.ts`.
> **Asset pixel (`Milestone 5C-3`):** `src/ui/components/civilization/ironSpriteData.ts` (`10` công trình Iron Age hoàn chỉnh), `ironConstructionSpriteData.ts` (`40` ma trận giai đoạn thi công `1..4`), và kế thừa bảng spritesheet dân làng / skin công cụ hiện có không cần thêm tệp PNG nhị phân hay quyền `manifest.json` mới.

---

## MỤC 1. ĐẶC TẢ 10 CÔNG TRÌNH IRON AGE

### 1.1. Bảng Tổng Hợp Thông Số 10 Công Trình

Toàn bộ `id` và `footprint` dưới đây khớp 100% với `IRON_AGE_BUILDING_DEFINITIONS` (`src/core/civilization/buildingCatalog.ts`) và `IRON_AGE_SPRITE_DATA` (`src/ui/components/civilization/ironSpriteData.ts`):

| # | `definitionId` | Tên EN / VI | Footprint | Nhóm (`Category`) | Giới hạn đặt | `baseCost` | Hệ số nâng (`mult`) | `maxLevel` | `minPlayerLevel` | `minTotalFocusMinutes` | Thời gian xây đặt (`placeJob`) | Hiệu ứng theo cấp |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| 1 | `iron_aqueduct` | **Aqueduct** / **Cầu Dẫn Nước** | `3×2` (`6`) | `DECORATIVE` | `2` | `220` | `1.00` *(không nâng)* | `1` | `26` | `3,600` | `2` thợ · `7,200s` (`2.0h`) | Trang trí, `0` CoinBonus, `0` XP |
| 2 | `iron_milestone_arch` | **Milestone Arch** / **Khải Hoàn Môn** | `2×2` (`4`) | `DECORATIVE` | `2` | `300` | `1.00` *(không nâng)* | `1` | `30` | `4,500` | `2` thợ · `9,000s` (`2.5h`) | Trang trí, `0` CoinBonus, `0` XP |
| 3 | `iron_hall` | **Iron Hall** / **Đại Sảnh Sắt** | `4×2` (`8`) | `FOCUS_SUPPORT` | `1` | `320` | `1.50` | `5` | `26` | `3,600` | `3` thợ · `10,800s` (`3.0h`) | `FOCUS_FEATURE_UNLOCK`: `iron_villager_housing` (`+2` suất dân Iron / cấp, tối đa `10` dân Iron ở Lv.5) |
| 4 | `iron_chronicle_archive` | **Chronicle Archive** / **Kho Biên Niên Sử** | `3×2` (`6`) | `FOCUS_SUPPORT` | `1` | `450` | `1.00` *(không nâng)* | `1` | `29` | `4,200` | `3` thợ · `10,800s` (`3.0h`) | `FOCUS_STAT_UNLOCK`: `focus_metric_iron_mastery` (thẻ chất lượng hoàn tất & phiên sâu Iron trong `StatsView`) |
| 5 | `iron_senate` | **Iron Senate** / **Nghị Viện Sắt** | `4×3` (`12`) | `FOCUS_SUPPORT` | `1` | `900` | `1.00` *(không nâng)* | `1` | `36` | `6,000` | `4` thợ · `18,000s` (`5.0h`) | `FOCUS_FEATURE_UNLOCK`: `focus_preset_iron_deep` (mở khóa preset phiên sâu `60m` & `90m` tại `TimerView`) |
| 6 | `iron_watermill` | **Watermill** / **Cối Xay Nước** | `2×3` (`6`) | `ECONOMY_EFFECT` | `2` | `85` | `1.19` | `15` | `26` | `3,600` | `2` thợ · `7,200s` (`2.0h`) | `COIN_BONUS`: `+0.4%/cấp` (`+6.0%` tại Lv.15; `2` cái = `+12.0%`) |
| 7 | `iron_quarry` | **Stone Quarry** / **Mỏ Đá** | `3×3` (`9`) | `ECONOMY_EFFECT` | `2` | `90` | `1.19` | `15` | `28` | `4,000` | `2` thợ · `9,000s` (`2.5h`) | `COIN_BONUS`: `+0.4%/cấp` (`+6.0%` tại Lv.15; `2` cái = `+12.0%`) |
| 8 | `iron_canal_wharf` | **Canal Wharf** / **Bến Kênh Đào** | `3×2` (`6`) | `ECONOMY_EFFECT` | `2` | `105` | `1.19` | `15` | `30` | `4,500` | `3` thợ · `10,800s` (`3.0h`) | `COIN_BONUS`: `+0.5%/cấp` (`+7.5%` tại Lv.15; `2` cái = `+15.0%`) |
| 9 | `iron_foundry` | **Iron Foundry** / **Xưởng Đúc Sắt** | `3×2` (`6`) | `ECONOMY_EFFECT` | `2` | `110` | `1.19` | `15` | `33` | `5,200` | `3` thợ · `12,600s` (`3.5h`) | `COIN_BONUS`: `+0.5%/cấp` (`+7.5%` tại Lv.15; `2` cái = `+15.0%`) |
| 10 | `iron_guildhouse` | **Iron Guildhouse** / **Hội Quán Thợ Sắt** | `3×3` (`9`) | `ECONOMY_EFFECT` | `2` | `130` | `1.19` | `15` | `36` | `6,000` | `4` thợ · `14,400s` (`4.0h`) | `COIN_BONUS`: `+0.6%/cấp` (`+9.0%` tại Lv.15; `2` cái = `+18.0%`) |

> **Quy mô tổng thể Iron Age (`docs/design_numbers.json`):** **`17` công trình đặt mới tối đa** (`2+2+1+1+1+2+2+2+2+2 = 17` công trình, tổng **`118` ô** bản đồ; gộp cả 3 kỷ nguyên = **`51` công trình / `289` ô**).
> - Tổng chi phí đặt + nâng toàn bộ Iron Age ở mức gốc (`maxGross`) là **`75,522 Coins`**; sau giảm giá đặt mới Smith `-20%` và nâng cấp Elder `-30%` theo đúng `applyCostDiscount` từng bậc (`maxNetExact`) là **`53,242 Coins`**.
> - Tổng chi phí tối thiểu ở mức sàn Iron Age (giả định đặt đủ nhóm công trình nền tảng) là **`22,570 Coins`**.
> - Tổng thời gian công thợ xây dựng (`JobSeconds` gốc trước Mason): đặt mới `180,000s` (`50.00h`) + nâng cấp `318,000s` (`88.33h`) = **`498,000s` (`138.33h`)**.

### 1.2. Kiểm Định Hoàn Vốn `Lv.1` (`Payback <= 60 ngày` tại `378` Coins nền / ngày)

Áp dụng chuẩn đánh giá kinh tế tại sản lượng nền **`378 Coins/ngày`** (`2h/ngày [60m×2]`, `Countdown ×1.4 = 126 Coins/giờ` × `1.5`? -> `126 × 2 = 252` ở `0%` hoặc `378` ở mốc nền tham chiếu `2h/d`):

| Công trình kinh tế Iron | `baseCost` | Hệ số nâng (`mult`) | Cộng/cấp | Tổng 2 cái `Lv.15` | Chi phí 1 cái `Lv.1→15` (`gross`) | Tổng 2 cái `netAll` | Hoàn vốn `Lv.1` (`@378C/d`) | Chi phí bậc `Lv.14→15` (`Lv.15` payback) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `iron_watermill` | `85` | `1.19` | `+0.4%` | `+12.0%` | `5,631` | `7,900` | **`56.2d`** *(<= 60d)* | `642.2d` *(đích cuối kỳ)* |
| `iron_quarry` | `90` | `1.19` | `+0.4%` | `+12.0%` | `5,965` | `8,370` | **`59.5d`** *(<= 60d)* | `679.9d` |
| `iron_canal_wharf` | `105` | `1.19` | `+0.5%` | `+15.0%` | `6,959` | `9,764` | **`55.6d`** *(<= 60d)* | `634.4d` |
| `iron_foundry` | `110` | `1.19` | `+0.5%` | `+15.0%` | `7,287` | `10,222` | **`58.2d`** *(<= 60d)* | `664.6d` |
| `iron_guildhouse` | `130` | `1.19` | `+0.6%` | `+18.0%` | `8,614` | `12,088` | **`57.3d`** *(<= 60d)* | `654.8d` |

> Toàn bộ `5` công trình kinh tế Iron Age đều hoàn vốn bậc đầu `<= 60 ngày` (`55.6d – 59.5d`), nhờ đó người chơi đặt công trình mới là sinh lợi thực rõ rệt ngay, trong khi hệ số `×1.19` đẩy các cấp cao `Lv.12–15` thành mục tiêu tiêu thụ Coins dài hạn suốt `~50–60 ngày` của Iron Age.

### 1.3. Điều Kiện Mở Khóa & Vai Trò Thiết Kế Từng Công Trình

- **Công thức nâng cấp (tái sử dụng `buildingCatalog.ts` & `buildingUpgrade.ts`):**
  - Chi phí nâng cấp `L -> L+1` (`1 <= L < effMaxLv`): `Math.round(baseCost * Math.pow(upgradeCostMultiplier, L))`.
  - Cổng cấp người chơi khi nâng cấp (`getBuildingUpgradeRequiredPlayerLevel`): `minPlayerLevel + currentLevel * 1`. Ví dụ `iron_guildhouse` (`minPlayerLevel = 36`) lên `Lv.15` cần `Player Level 36 + 14 = 50` — khớp chính xác mốc `Lv.50` của người chơi `2h/ngày` cuối Iron Age.
  - `iron_senate` mở `focus_preset_iron_deep` (`[60, 90]` phút trong `DurationPresetChips` / `TimerView`), và `iron_chronicle_archive` mở `focus_metric_iron_mastery` (`stats-iron-mastery-card` trong `StatsView`).
- **Tiền đề chuỗi công trình:**
  - `iron_hall`: hoàn thành `bronze_longhouse`.
  - `iron_chronicle_archive`: hoàn thành `bronze_scribe_hall`.
  - `iron_senate`: hoàn thành `iron_hall` + `iron_chronicle_archive`, đủ `25` dân làng tổng, và có đủ cả `3` vai trò Iron (`metallurgist`, `broker`, `architect`).
  - `iron_watermill`: hoàn thành `iron_hall`.
  - `iron_canal_wharf`: hoàn thành `iron_quarry`.
  - `iron_foundry`: có tối thiểu `1 metallurgist`.
  - `iron_guildhouse`: tối thiểu `24` dân làng tổng + `1 metallurgist`.

---

## MỤC 2. ĐẶC TẢ 3 VAI TRÒ DÂN LÀNG IRON AGE & TRẦN `CoinBonus`

### 2.1. Nhà Ở (`iron_hall`), Sức Chứa & Bảng Giá Tuyển

| Thuộc tính | Stone Age (giữ nguyên) | Bronze Age (giữ nguyên) | Iron Age (`5C-3`) |
|---|---|---|---|
| Công trình nhà ở | `stone_age_study_cave` (`3×3`, `Lv.1..5`) | `bronze_longhouse` (`4×2`, `Lv.1..5`) | `iron_hall` (`4×2`, `max 1`, `Lv.1..5`) |
| Suất tuyển mới | `2` suất / cấp (`10` dân Stone) | `2` suất / cấp (`10` dân Bronze) | `2` suất / cấp (`10` dân Iron ở `Lv.5`) |
| Tổng trần dân số | `11` (`10` + `Founder`) | `21` (`11` + `10`) | **`31`** (`10` Stone + `1` Founder + `10` Bronze + `10` Iron) |
| Công thức giá tuyển | `round(25 × 1.35^n)` | `round(120 × 1.28^n)` (`maxPerRole = 4`) | **`round(200 × 1.20^n)`** (`n = 0..9`, `IRON_VILLAGER_MAX_PER_ROLE = 4`) |
| Bảng giá `n = 0..9` | `[34..503]` (`1,843C`) | `[120..1,107]` (`4,633C`) | **`[200, 240, 288, 346, 415, 498, 597, 717, 860, 1,032]`** (Tổng gốc **`5,193C`**; sau giảm giá `Metallurgist -20%`: **`4,155C`**) |

- Người Môi giới thứ `10` (`n = 9`, giá `1,032 Coins`) có thời gian hoàn vốn tại `378` Coins nền / ngày là `1032 / (0.05 * 378) = 54.6 ngày <= 60 ngày`.

### 2.2. Vai Trò, Buff & Nguyên Tắc Không Chồng Lấn

1. **`metallurgist` (Thợ Luyện Kim / Metallurgist):**
   - **Buff:** `-5%` (`-0.05`) **chi phí Coins tuyển dân làng (`RECRUIT_VILLAGER`)** trên toàn bộ `3` bể dân (`Stone`, `Bronze`, `Iron`), tối đa **`-20%`** ở `4` người (`IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP = 0.20`), giữ sàn tối thiểu `>= 1 Coin`.
   - **Không chồng lấn:** Không giảm giá `PLACE_BUILDING` (`Smith`), không giảm `UPGRADE_BUILDING` (`Elder`), không giảm `EXPAND_LAND` (`Woodworker`).
2. **`broker` (Người Môi Giới / Broker):**
   - **Buff:** `+5%` (`+0.05`) `CoinBonus` cộng dồn mỗi người (tối đa **`+20%`** ở `4` người) chỉ cho Coins của phiên Focus hoàn thành.
   - **Synergy `Iron Guild`:** Khi có tối thiểu `1 metallurgist`, `1 broker`, `1 architect` → cộng thêm cố định **`+10%`** (`+0.10`) `CoinBonus` (độc lập với `Complete Tribe +10%` và `Bronze Guild +10%`).
3. **`architect` (Kiến Trúc Sư / Architect):**
   - **Buff:** `-5%` (`-0.05`) **thời gian Focus cho job mở rộng đất (`expand`)** mỗi người, tối đa **`-20%`** ở `4` người (từ `3,600s` xuống `2,880s`, sàn `>= 60s`).
   - **Không chồng lấn:** `Mason` chỉ giảm thời gian `place` & `upgrade`; `Architect` chỉ giảm thời gian `expand`; `Woodworker` chỉ giảm chi phí Coins `expand`.
4. **Cơ cấu trần `CoinBonus` toàn cục Iron Age (`IRON_AGE_COIN_BONUS_CAP = 3.50` = `+350%`):**
   - Stone Age max: `+150%` (tối ưu thực dụng `+135%` khi giữ `5 Elders + 5 Crafters + 1 Woodworker`).
   - Bronze Age max: `+100%` (`+70%` công trình + `+20%` `4 Merchant` + `+10%` `Bronze Guild`).
   - Iron Age đóng góp tối đa: `+72%` công trình + `+20%` (`4 Broker`) + `+10%` (`Iron Guild`) = `+102%`.
   - Tổng gộp tối đa lý thuyết = `+352%` → bị kẹp cứng bởi `getEraCoinBonusCap('IRON_AGE') = 3.50` (**`+350%`**). Hệ số thu Coin tối đa tăng từ `×3.50` (Bronze max) lên `×4.50` (Iron max), tức **`+28.6%`** sản lượng/giờ — hoàn toàn không gây lạm phát lũy tiến; `XP` và `Quests` (`40C/ngày`, `150C/tuần`) giữ nguyên 100%.

---

## MỤC 3. ĐIỀU KIỆN CHUYỂN ERA `BRONZE_AGE -> IRON_AGE` & LUẬT CẤP ĐỘ

### 3.1. Điều Kiện Mở Khóa `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS`

- **Phí nâng Era (`feeCoins`):** **`2,000 Coins`** (bảo toàn 100% công trình, lưới đất, dân làng, XP/Level, Streak, Quests, Awards).
- **Cổng tiến độ:** `Player Level >= 27`, `totalFocusMinutes >= 3,600` (`60` giờ Focus), `landExpansions >= 8`.
- **Công trình hoàn tất yêu cầu:**
  - `1× bronze_apiary >= Lv.1`, `1× bronze_watchtower >= Lv.1`, `1× bronze_scribe_hall >= Lv.1`, `1× bronze_town_hall >= Lv.1`, `1× bronze_longhouse >= Lv.5`.
  - `2× bronze_market_stall >= Lv.10`, `2× bronze_irrigated_field >= Lv.10`, `2× bronze_grain_silo >= Lv.10`, `2× bronze_craft_workshop >= Lv.10`, `2× bronze_forge >= Lv.10`.
- **Dân làng yêu cầu:** tối thiểu `1` người ở mỗi vai trò trong cả `6` vai trò (`crafter`, `elder`, `woodworker`, `smith`, `merchant`, `mason`).

### 3.2. Luật `upgradeCap = 15` & `entryFloor = 1` (`ERA_LEVEL_RULES.IRON_AGE`)

- `ERA_LEVEL_RULES.IRON_AGE = { era: 'IRON_AGE', upgradeCap: 15, entryFloor: 1, provisional: false }`.
- Công trình Stone Age vẫn bị chặn bởi `def.maxLevel <= 5`, công trình Bronze Age vẫn bị chặn bởi `def.maxLevel <= 10` (thông qua `getEffectiveMaxLevel(def, era) = min(def.maxLevel, getEraUpgradeCap(era))`). Chỉ 5 công trình kinh tế Iron Age nâng tới `Lv.15`.
- `entryFloorPolicy = 'A_preserve_actual_level'`: giữ nguyên cấp thực tế công trình cũ khi chuyển Era.

---

## MỤC 4. KIỂM TOÁN BẢN ĐỒ 3 KỶ NGUYÊN & MÔ PHỎNG KINH TẾ (`simulateBronzeAge.ts`)

### 4.1. Xếp Lưới `GridMap` cho `51` Công Trình / `289` Ô (`Stone + Bronze + Iron`)

- Tổng diện tích chiếm dụng tối đa: `63` (Stone) + `108` (Bronze) + `118` (Iron) = **`289` ô** (`51` công trình).
- Ngưỡng lý thuyết tối thiểu: `ceil((289 - 64)/16) = 15` lần mở rộng (`19` chunks = `304` ô), nhưng khi chạy nén thực tế bằng `GridMap.canPlaceBuilding` với footprint lớn (`4×3`, `4×2`, `3×3`), **`k = 15` không đủ chỗ (`ok = false`)**.
- **Kết quả chạy thật (`GridMap` packing):**
  - **`k = 16` lần mở đất (`20` chunks = `320` ô):** `ok = true`, trống `31` ô (**`9.69%`** đệm).
  - **`k = 17` lần mở đất (`21` chunks = `336` ô):** `ok = true`, trống `47` ô (**`13.99%`** — nằm trọn trong chuẩn `10–15%` đệm đi lại cho tối đa `31` dân làng).
- Phần mở đất `k = 13..24` tiếp nối mượt công thức cấp số cộng `LAND_EXPANSION_BASE_COST = 30`, bậc tăng `+5` mỗi nhóm `5` chunks, cổng cấp `getExpansionRequiredLevel(k) = k + 2` (`k = 17` chỉ cần `Lv.19`, đã vượt xa khi vào Iron Age).

### 4.2. Bảng Tiến Độ Thực Nghiệm (`npx tsx scripts/simulateBronzeAge.ts`)

**Kịch bản chuẩn (`100%` hoàn thành phiên + Daily/Weekly Quests, chiến lược giữ `5 Elders + 5 Crafters + 1 Woodworker` + `4 Merchants + 3 Smiths + 3 Masons` + `4 Brokers + 3 Metallurgists + 3 Architects`):**

| Hồ sơ Focus / ngày | `S -> B` | `B -> I` *(từ đầu)* | Entry Iron | `Iron Floor` *(sau lên Iron)* | `Iron Max 100%` *(sau lên Iron)* | Tổng ngày từ Ngày 1 | Trạng thái cuối | Mở đất |
|---|---:|---:|---|---:|---:|---:|---|---:|
| `1h/ngày [60m]` | `18d` | `129d` | `Lv.37, +235%` | `+103d` | **`+109d`** | `238d` | `Lv.51, +337%` (`551 C/hr`) | `+20` |
| `1.5h/ngày [45m×2]` | `14d` | `103d` | `Lv.37, +235%` | `+82d` | **`+87d`** | `190d` | `Lv.50, +337%` (`472 C/hr`) | `+19` |
| **`2h/ngày [60m×2]` *(chuẩn)*** | **`10d`** | **`68d`** | `Lv.37, +235%` | **`+57d`** | **`+58d`** | **`126d`** | **`Lv.50, +337%` (`551 C/hr`)** | **`+19`** |
| `3h/ngày [60m×3]` | `7d` | `47d` | `Lv.36, +235%` | `+37d` | **`+41d`** | `88d` | `Lv.50, +337%` (`551 C/hr`) | `+19` |
| `4h/ngày [60m×4]` | `5d` | `36d` | `Lv.36, +235%` | `+27d` | **`+32d`** | `68d` | `Lv.50, +337%` (`551 C/hr`) | `+20` |

**Độ nhạy giả định (`90%` hoàn thành phiên + Quests & `100%` Focus thuần không Quest):**

| Hồ sơ | `S -> B` (`@90%`) | `B -> I` (`@90%`) | `Iron Max` (`@90%`) | Tổng `@90%` | `B -> I` *(noQ)* | `Iron Max` *(noQ)* | Tổng *(noQ)* |
|---|---:|---:|---:|---:|---:|---:|---:|
| `1.5h/d [45,45]` | `15d` | `114d` | `+96d` | `210d` (`Lv.50`) | — | — | — |
| `2h/d [60,60]` | `10d` | `75d` | **`+64d`** | `139d` (`Lv.50`) | `74d` | **`+73d`** | `147d` (`Lv.50`) |
| `3h/d [60,60,60]` | `8d` | `52d` | `+45d` | `97d` (`Lv.50`) | `49d` | `+49d` | `98d` (`Lv.50`) |

> **Kết luận cân bằng:** Nhóm người chơi chuẩn `2h/ngày` đi trọn Iron Age mất **`+58 ngày`** (`+45–75 ngày` mục tiêu) sau Bronze Age (`Tổng 126 ngày` từ Ngày 1), đạt chính xác `Lv.50`, kích hoạt trọn bộ công trình `Lv.15` & `10` dân Iron without runaway inflation. Các thông số Stone Age (`+150%`, `6–18d`) và Bronze Age (`+250%`, `23–108d`) bảo toàn **100%** không sai lệch một ngày nào.
