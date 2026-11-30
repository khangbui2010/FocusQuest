# BÁO CÁO NGHIỆM THU — MILESTONE 5C — GIAI ĐOẠN 5C-2c-1c: HOÀN TẤT ĐỐI SOÁT THIẾT KẾ BRONZE AGE

> **Lưu trữ báo cáo cũ:** Bản báo cáo **Milestone 5C-2c-1b** trước đó đã được sao lưu nguyên vẹn từng byte tại `respond_5c2c1c_prev.md` (`cmp -s respond.md respond_5c2c1c_prev.md` exit `0`); toàn bộ các tệp `respond_*_prev.md` trước đó (`respond_5c2c1b_prev.md`, `respond_5c2c1_prev.md`, `respond_5c2a_prev.md`, `respond_5c2b_prev.md`, `respond_5g_prev.md`, v.v.) đều được giữ nguyên vẹn.
>
> **Tuân thủ phạm vi `5C-2c-1c` (`0` sửa đổi `src/`):** Tuyệt đối không sửa bất kỳ tệp nào trong `src/`, giữ nguyên **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:51`), `CURRENT_SCHEMA_VERSION = 7` (`src/storage/migrations/migrationRunner.ts:12`), `CURRENT_CIVILIZATION_SCHEMA_VERSION = 2` (`src/core/civilization/civilizationState.ts:35`), `VILLAGER_ROLES = ['elder', 'crafter', 'woodworker']` (`src/ui/components/civilization/spriteRegistry.ts:89`), và không sửa bất kỳ tệp kiểm thử đang PASS nào trước đó. Chỉ cập nhật `scripts/`, `docs/`, `__tests__/`, `PROJECT_STATUS.md`, và `respond.md`.
>
> **Trạng thái nghiệm thu:** Đã hoàn tất đủ **7 hạng mục đối soát** với bằng chứng `file:line` và số liệu đo thật (**`npx tsx scripts/simulateBronzeAge.ts` EXIT 0**, **`npm run lint` = `0` lỗi**, **`npm run clean && npm run build` = PASS** với **`34` tệp / `1,399,852 B`**, **`0` leak**, **`npm test` = `808 / 808 PASS` qua `3/3` lượt chạy liên tiếp** trên **`126`** tệp, **`compile_applet` + `lint_applet` PASS**).

---

## 1. Script Mô Phỏng Đọc Dữ Liệu Thật (`scripts/simulateBronzeAge.ts`)

### 1.1. Danh sách mọi thông số từng khai báo riêng & phần đã thay bằng import thật từ `src/`

| Hạng mục từng khai báo cục bộ ở `5C-2b`/`5C-2c-1b` | Đã thay bằng nguồn thật từ `src/` (`file:line`) | Mục đích & ghi chú |
|---|---|---|
| `BRONZE_SIM_META_BY_ID` (baseCost, category, footprint, maxLevel, limit, mult, unlockRequirements, rate, nameVi, placeSec, placeCrew) | `BRONZE_AGE_BUILDING_DEFINITIONS`, `getBuildingDefinition` (`buildingCatalog.ts:160-416`), `getBuildingPlacementLimit` (`buildingUpgrade.ts:111-141`), `getPlaceJobSpec` (`jobs.ts:81-83`), `getLocalizedBuildingName('vi', def)` (`buildingI18n.ts:67-83`) | Không còn bản sao thông số hay tên công trình Bronze trong script (`scripts/simulateBronzeAge.ts:12-27, 62, 97, 160-177`) |
| `PROPOSED_BRONZE_GLOBAL_COIN_BONUS_CAP = 2.5` | `BRONZE_AGE_COIN_BONUS_CAP` (`constants.ts:62`) & `getEraCoinBonusCap(era)` (`eraRules.ts:154-159`) | Nối qua `REAL_BRONZE_GLOBAL_COIN_BONUS_CAP` và `getTotalCoinBonusRate()` (`scripts/simulateBronzeAge.ts:30, 50, 114, 404-407`) |
| `PROPOSED_BRONZE_BUILDING_COIN_BONUS_CAP = 0.7` | Tính động `REAL_BRONZE_BUILDING_COIN_BONUS_CAP` từ `BRONZE_AGE_BUILDING_DEFINITIONS` + `getBuildingPlacementLimit` + `getBuildingCoinBonusRateAtLevel` + `getEffectiveMaxLevel` | Khẳng định trực tiếp tổng bonus `+70.0%` từ danh mục thật (`scripts/simulateBronzeAge.ts:115-121`) |
| `PROPOSED_BRONZE_HOUSING_SLOTS_PER_LEVEL = 2` | `BRONZE_LONGHOUSE_SLOTS_PER_LEVEL` (`constants.ts:60`) | Tính `MAX_BRONZE_VILLAGERS = getEffectiveMaxLevel(...) * 2 = 10` (`scripts/simulateBronzeAge.ts:31, 181-183`) |
| `PROPOSED_BRONZE_IRON_FEE_COINS = 1500` *(chưa dùng)* | Đã gỡ bỏ hoàn toàn | Không có `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS` trong `src/` |
| Hằng số job / lưới / schema / yêu cầu Stone→Bronze rải rác | `INITIAL_CHUNK_COUNT`, `CHUNK_WIDTH`, `CHUNK_HEIGHT`, `VILLAGER_*_CAP`, `STONE_TO_BRONZE_ADVANCE_REQUIREMENTS`, `EXPAND_JOB_SPEC`, `getUpgradeJobSpec`, `getBuildingUpgradeRequiredPlayerLevel`, `CURRENT_CIVILIZATION_SCHEMA_VERSION`, `extractCivilizationCoinBonuses` | Nhập trực tiếp tại `scripts/simulateBronzeAge.ts:26-80` |
| Tiêu chí "Floor Bronze" riêng của simulator | Cô lập vào `BRONZE_FLOOR_TARGET_BY_ID` (`scripts/simulateBronzeAge.ts:142-158`) | Chỉ phục vụ mốc báo cáo `(b1)` vì chưa có Era kế tiếp sau Bronze |
| Đề xuất dân làng Bronze chưa làm (`5C-2c-2`) | Cô lập rõ trong `BRONZE_VILLAGER_5C2C2_PROPOSAL` (`scripts/simulateBronzeAge.ts:127-138`) | `120 × 1.28^n`, Merchant `+5%/+20%`, Bronze Guild `+10%`, Smith `-5%/-20%` đặt mới, Mason `-5%/-20%` giây `>= 60s` |

### 1.2. Đối chiếu kết quả chạy lại Simulator (`5C-2b` cũ vs `5C-2c-1c` mới)

Chạy thật `npx tsx scripts/simulateBronzeAge.ts` (`EXIT 0`):

| Hạng mục / Hồ sơ | Số liệu cũ (`5C-2b` — `respond_5c2a_prev.md`) | Số liệu mới (`5C-2c-1c`) | Chênh lệch | Nguyên nhân |
|---|---|---|---|---|
| **Quy mô đặt mới & ô Bronze** | Báo cáo ghi `16` công trình (`108` ô Bronze + `73` ô Stone = `181` ô) | **`17` công trình Bronze** (`108` ô + `63` ô Stone = **`34` công trình / `171` ô**) | `+1` công trình / `-10` ô | `5C-2b` cộng nhầm số lượng công trình (`16` vs `17`) và diện tích Stone (`73` vs `63`); danh mục thật `src/` là `34` / `171` |
| **Tổng chi phí Bronze catalog** | `floorNet ~= 22,757C`, `maxGross = 54,836C`, `maxNet ~= 38,743C` | `floorNet ~= 22,757C`, `maxGross = 54,836C`, **`maxNetExact = 38,752C`** (`maxNet ~= 38,743C`), `buildingBonusMax = +70.0%` | `0` (`+9C` giữa tính từng bậc `applyCostDiscount` vs `×0.7`) | Thông số `src/core/civilization/buildingCatalog.ts` của `5C-2c-1` khớp 1:1 thiết kế `5C-2b` |
| **Dân làng Bronze (`5C-2c-2`)** | `4,633C` (`120 × 1.28^n`, `n=0..9`) | **`4,633C`** (`[120, 154, 197, 252, 322, 412, 528, 676, 865, 1107]`) | `0C` | Công thức cô lập trong `BRONZE_VILLAGER_5C2C2_PROPOSAL` khớp nguyên bản |
| **`1h/d [60]` (100% + Quests)** | `S->B=18d (Lv.14, +120%) \| Floor=+80d \| Max=+108d (126d, Lv.37, +235%)` | `S->B=18d (Lv.14, +120%) \| Floor=+80d \| Max=+108d (126d, Lv.37, +235%) \| Exp=11` | `0d` | `STONE_AGE` + `BRONZE_AGE` catalog, quest & buff trong `src/` khớp 1:1 với bản mô phỏng `5C-2b` |
| **`1.5h/d [45,45]`** | `S->B=14d \| Floor=+68d \| Max=+87d (101d, Lv.37)` | `S->B=14d \| Floor=+68d \| Max=+87d (101d, Lv.37, +235%) \| Exp=10` | `0d` | Như trên |
| **`2h/d [60,60]` *(chuẩn)*** | `S->B=10d \| Floor=+41d \| Max=+57d (67d, Lv.36)` | `S->B=10d \| Floor=+41d \| Max=+57d (67d, Lv.36, +235%) \| Exp=12` | `0d` | Như trên |
| **`2h/d [120]` *(gộp)*** | `S->B=9d \| Floor=+34d \| Max=+46d (55d, Lv.36)` | `S->B=9d \| Floor=+34d \| Max=+46d (55d, Lv.36, +235%) \| Exp=10` | `0d` | Như trên |
| **`3h/d [45,45,45,45]`** | `S->B=8d \| Floor=+36d \| Max=+45d (53d, Lv.36)` | `S->B=8d \| Floor=+36d \| Max=+45d (53d, Lv.36, +235%) \| Exp=10` | `0d` | Như trên |
| **`3h/d [60,60,60]`** | `S->B=7d \| Floor=+28d \| Max=+38d (45d, Lv.36)` | `S->B=7d \| Floor=+28d \| Max=+38d (45d, Lv.36, +235%) \| Exp=10` | `0d` | Như trên |
| **`3h/d [180]`** | `S->B=6d \| Floor=+17d \| Max=+23d (29d, Lv.37)` | `S->B=6d \| Floor=+17d \| Max=+23d (29d, Lv.37, +235%) \| Exp=10` | `0d` | Như trên |
| **Độ nhạy `@90%` & `noQ`** | `@90% [60,60]: +63d`, `[120]: +51d`; `noQ [60,60]: +61d` | `@90% [60,60]: S->B=10d, Floor=+47d, Max=+63d`; `[120]: +51d`; `noQ [60,60]: S->B=11d, Max=+61d` | `0d` | Khớp 100% |
| **Bảng (C) Coin/giờ Focus** | `+34.0%` (`+235%`) / `+40.0%` (`+250%`), ví dụ `CD 60m`: `315.0 -> 422.1 / 441.0` | `CD 60m`: `315.0 -> 422.1 / 441.0` (`+34.0% / +40.0%`) | `0` | Đọc trực tiếp `RewardEngine` & `getEraCoinBonusCap` |
| **Bảng (D) Construction Seconds** | Ghi `16 place + 94 upgrades + 7 exp`, `285,600s` (`Mason=0`), `246,540s` (`Mason=3`) | **`17 place + 94 upgrades + 7 exp`**, `285,600s` (`Mason=0`, `62,535s` @ `Mason=3, Crew>=10` = `8.7d` @ `2h/d`) | `+1` nhãn `place`, `0s` thời lượng | `5C-2b` đếm sót nhãn text `16` dù vòng lặp đã chạy đủ `17` công trình (`122,400s + 138,000s + 25,200s = 285,600s`) |
| **Độ nhạy `compactExpansion` *(mới ở `5C-2c-1c`)*** | *(Chưa có)* | `[60]: Exp 10 (d=0d) · [45,45]: Exp 8 (d=-1d) · [60,60]: Exp 10 (d=-1d) · [120]: Exp 8 (d=0d) · [45×4]: Exp 9 (d=0d) · [60×3]: Exp 8 (d=0d) · [180]: Exp 10 (d=0d)` | Rút `-1..2` lần mở đất, `0..-2d` tiến độ | Dùng `findCompactPlacement` + `selectExpansionSlot` ưu tiên gom quanh tâm `(4,4)` thay vì fallback `<16` ô trống |

---

## 2. Kiểm Toán Sức Chứa Bản Đồ & Xếp Lưới (`GridMap` + `canPlaceBuilding`)

Kiểm chứng trực tiếp qua bộ nén `GridMap` + `canPlaceBuilding` tại `__tests__/core/designNumbersSync5c2c1c.test.ts:118-219, 377-419` và `src/core/civilization/landExpansion.ts:48-73`:

1. **Ngưỡng lý thuyết:**
   - Tổng diện tích đặt tối đa toàn game tới Bronze Age: `17` Stone (`63` ô) + `17` Bronze (`108` ô) = **`34` công trình / `171` ô**.
   - Khởi đầu có `4` chunks (`64` ô), mỗi lần mở đất thêm `1` chunk `4×4 = 16` ô → tối thiểu lý thuyết là `ceil((171 - 64) / 16) = 7` lần mở đất (`11` chunks = `176` ô).
2. **Xếp thực tế bằng `GridMap` + `canPlaceBuilding` (`34` công trình / `171` ô):**
   - **Giả định `0%` đệm trống (`k = 7` lần mở đất):** Đặt lọt toàn bộ `34` công trình trên **`11` chunks = `176` ô**, chiếm `171` ô, dư **`5` ô (`2.84%`)**; tổng phí mở đất Bronze (`k = 4..7`) = **`305C`** gộp (`290C` với `1` Woodworker, `244C` với `4` Woodworkers), cổng Player Level cao nhất là **`Lv.9`**.
   - **Giả định `10–15%` đệm trống cho dân làng đi lại (`k = 8` lần mở đất):** Đặt lọt toàn bộ `34` công trình trên **`12` chunks = `192` ô**, chiếm `171` ô, dư **`21` ô (`10.94%`)** — vừa bằng `21` ô riêng cho trần `21` dân làng; tổng phí mở đất Bronze (`k = 4..8`) = **`415C`** gộp (`395C` / `332C`), cổng Level cao nhất là **`Lv.10`**.
   - **Nếu mở thêm tới `>15%` đệm (`k = 9`):** `13` chunks = `208` ô, dư **`37` ô (`17.79%`)**, phí Bronze `540C`, cổng **`Lv.11`**.
   - **Bảng giá & Level cổng `k = 1..12` thật (`landExpansion.ts:48-73`):**
     - `expansionCostsGross_1to12 = [30, 40, 50, 60, 70, 80, 95, 110, 125, 140, 155, 175]`
     - `expansionRequiredLevels_1to12 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]`
3. **Giải thích chênh lệch giữa simulator (`7` lần mở Bronze / `10..12` tổng), test `16×16` (`k=12`) và `compactExpansion`:**
   - **Test `16×16` (`__tests__/core/bronzeAgeInvariants5c2c1b.test.ts:102-137`):** Chủ ý dựng lưới vuông `4×4` chunk (`16` chunks = `256` ô, tức `k = 12`) để tiện kiểm tra hàm quét `[0..15] × [0..15]`, **không phải** ngưỡng tối thiểu cần thiết.
   - **Simulator tiêu chuẩn (`Exp = 10..12` tổng, tức `7..9` lần Bronze):** Trong `spendStoneOptimal`/`spendBronzeOptimal`, điều kiện fallback kích hoạt mở đất sớm mỗi khi ô trống `< 16` hoặc đặt tuần tự theo `findFirstValidPlacement` không nén cạnh nên dư ra `2–4` chunk dự phòng (`k = 10..12`). Ngay cả khi giữ `7` lần Bronze trong Bảng (D), chỉ tốn thêm `3` chunk (`+7,200s..+10,800s` JobSec) so với `k = 7..8` (`8.5d` vs `8.7d` ở `Mason=3, Crew>=10, 2h/d`).
   - **Chế độ `compactExpansion` mới (`scripts/simulateBronzeAge.ts:1596-1606`):** Rút xuống **`8..10` lần tổng** (chỉ `5..7` lần Bronze) mà tiến độ đổi tối đa `0..-2` ngày.
   - **Kết luận khả thi:** Vì mọi hồ sơ vào Bronze Age đều đã đạt **`Lv.14–17`** (`>= Lv.10..11`) và chi phí `305C–415C` chỉ bằng ~`1 ngày` Focus đầu Bronze, **bản đồ hoàn toàn khả thi và không có điểm nghẽn sức chứa hay tài nguyên**.

---

## 3. Kiểm Toán Chi Phí Tuyển Dân (`villager.ts` & `docs/BRONZE_AGE_DESIGN.md`)

Kiểm chứng trực tiếp `getVillagerRecruitCost` và `evaluateRecruitment` (`src/core/civilization/villager.ts:128-200`):

- **Công thức thật:** `getVillagerRecruitCost(n) = Math.round(25 * Math.pow(1.35, n))` (`villager.ts:135-136`).
- **Tính `n` khi có `Founder` (`villager.ts:147-149`):**
  ```ts
  const totalForCost = currentCount + (founderRole && isVillagerRole(founderRole) ? 1 : 0);
  const cost = getVillagerRecruitCost(totalForCost);
  ```
  - **Lối chơi thật CÓ Founder (`n = 1..10`):** `[34, 46, 62, 83, 112, 151, 204, 276, 372, 503]` = **`1,843 Coins`** (do Founder tuy miễn phí và tốn `0` chỗ trong Hang trú ẩn nhưng vẫn tăng biến đếm dân số `totalForCost` lên `+1`).
  - **Không có Founder (`n = 0..9`):** `[25, 34, 46, 62, 83, 112, 151, 204, 276, 372]` = **`1,365 Coins`** — **đính chính lỗi đánh máy `1,369C` cũ** trong `docs/BRONZE_AGE_DESIGN.md:104, 107` (và `respond_5c2c1c_prev.md:26`).
  - **Đề xuất dân làng Bronze `5C-2c-2` (`120 × 1.28^n`, `n = 0..9`):** `[120, 154, 197, 252, 322, 412, 528, 676, 865, 1,107]` = **`4,633 Coins`** (nếu đếm riêng bể dân Longhouse độc lập với Stone/Founder).
- Toàn bộ bảng tóm tắt kinh tế/sức chứa trong `docs/BRONZE_AGE_DESIGN.md:28, 103-115, 237` đã được đồng bộ 100% với `docs/design_numbers.json` và xác nhận bởi `__tests__/core/designNumbersSync5c2c1c.test.ts:262-306, 340-375`.

---

## 4. Tương Thích Save Cũ & Lý Do Không Cần Schema Migration (`legacySaveCompat5c2c1c.test.ts`)

1. **Bộ kiểm thử mới `__tests__/storage/legacySaveCompat5c2c1c.test.ts` (`2` tests, `328` dòng):**
   - **Test 1 (`v2`, `v4`, `v6`, `v7` Stone Age đầy đủ):** Giả lập save đủ 6 loại công trình Stone Age, nâng cấp dở + mở đất `PENDING`, Founder + `villagers`, `fq_quests`, `fq_economy` đi qua `MigrationRunner` lên `CURRENT_SCHEMA_VERSION = 7` và tải qua `StorageManager`: bảo toàn 100% tài sản, `0` lỗi, `0` công trình Bronze, các thao tác Stone (`evaluateBuildingUpgrade`, `evaluateRecruitment`, `evaluateEraAdvance`) tiếp tục chạy bình thường.
   - **Test 2 (Save lai `era: 'STONE_AGE'` nhưng có `definitionId` Bronze `bronze_forge`):**
     - *Khi `bronze_forge` ở `Lv.3 <= 5`:* `validateCivilizationState` tra cứu từ `ALL_BUILDING_DEFINITIONS` và kiểm tra trần `getEffectiveMaxLevel(forgeDef, 'STONE_AGE') = min(10, 5) = 5` → **giữ nguyên an toàn (0 mất dữ liệu)** qua `sanitizeCivilizationState` và migration `v6→v7`; đồng thời các cổng nghiệp vụ vẫn khóa đặt thêm công trình Bronze (`CIV_REQUIRES_ERA`), khóa nâng cấp (`ERA_LOCKED`), và kẹp `CoinBonus` theo `STONE_AGE_COIN_BONUS_CAP` (`<= +150%`).
     - *Khi `bronze_forge` ở `Lv.6 >= 6` lúc `era = 'STONE_AGE'`:* Vượt trần `5` → `validateCivilizationState` trả `false` (`out of range [1, 5]`) và `sanitizeCivilizationState` trả `null`.
2. **Vì sao KHÔNG cần schema migration cho `5C-2c-1` / `5C-2c-1c`:**
   - `fq_civilization` dùng chung schema nội bộ `CURRENT_CIVILIZATION_SCHEMA_VERSION = 2` (`civilizationState.ts:35`) cùng chuỗi migration tích lũy `v2` → `v4` (`villagers`) → `v6` (`jobs`, `founderRole`) → `v7` (`fq_awards`, `CURRENT_SCHEMA_VERSION = 7` tại `migrationRunner.ts:12`).
   - Toàn bộ danh mục Bronze dùng chung cấu trúc `BuildingInstance { id, definitionId, position, level, placedAt }` và mảng `jobs` hiện có — **không thêm trường dữ liệu hay storage key mới**.

---

## 5. Đối Soát `entryFloor = 5` Của `BRONZE_AGE`

- **Mọi vị trí trong codebase sử dụng `entryFloor` / `getEntryLevel`:**
  1. `src/core/civilization/eraRules.ts:46`: `BRONZE_AGE: Object.freeze({ era: 'BRONZE_AGE', upgradeCap: 10, entryFloor: 5, provisional: false })`.
  2. `src/core/civilization/eraRules.ts:197-206`: hàm thuần `getEntryLevel(era, carriedLevel)` kẹp về `[entryFloor, upgradeCap]`.
  3. `__tests__/core/eraRules.test.ts:72, 105-119`: unit test kiểm tra `ERA_LEVEL_RULES.BRONZE_AGE.entryFloor === 5` và biên hàm `getEntryLevel`.
  4. `__tests__/core/designNumbersSync5c2c1c.test.ts:355`: khẳng định đồng bộ với `docs/design_numbers.json`.
- **Xác nhận hành vi chuyển Era hiện tại:**
  - `applyEraAdvance` (`src/core/civilization/eraRules.ts:371-417`), `CivilizationCoordinator.advanceEra` (`src/background/civilizationCoordinator.ts:1201-1336`), và simulator `extensionClient.ts:3039` **KHÔNG gọi `getEntryLevel`** — khi chuyển Era chỉ cập nhật `era: targetEra`, giữ nguyên cấp hiện tại của toàn bộ công trình Stone Age.
- **Điểm quyết định cho `5C-2c-2` (ghi rõ tại `docs/BRONZE_AGE_DESIGN.md:148-151, 256-259`):** Vì `STONE_TO_BRONZE_ADVANCE_REQUIREMENTS` (`eraRules.ts:85-92`) đã bắt buộc `Cave / Foraging Post / Granary` đạt `Lv.5`, công trình duy nhất có thể ở `Lv.1..4` là `stone_age_elder_hut` (và `Campfire / Standing Stone` kẹp trần `3`). Khi mở `5C-2c-2`, phải chốt dứt khoát Phương án A *(khuyến nghị: giữ nguyên cấp thực tế, coi `entryFloor` là mức tham chiếu)* hoặc Phương án B *(nâng miễn phí `elder_hut` lên `Lv.5` lúc bấm Tiến hóa Era)*.

---

## 6. Tệp Số Liệu Chuẩn Hóa `docs/design_numbers.json` & Test Đồng Bộ

- **Tệp tạo mới:** `docs/design_numbers.json` (`74` dòng) chốt toàn bộ thông số `schema`, `stoneAge` (`buildingFloorGross=3907`, `buildingFullGross=4951`, tuyển dân `1843`/`1365`), `bronzeAge` (`17` công trình / `108` ô, `maxGross=54836`, `maxNetExact=38752`, `longhouseGross=1734`, `totalBuildingJobSeconds=260400`, tuyển dân đề xuất `4633`), và `combinedSettlement` (`34` công trình / `171` ô, `k=7` -> `176` ô, `k=8` -> `192` ô / `21` ô trống, giá & cổng mở đất `1..12`).
- **Test đồng bộ tự động:** `__tests__/core/designNumbersSync5c2c1c.test.ts` (`1` test, `421` dòng) đọc trực tiếp `docs/design_numbers.json`, tính lại toàn bộ số liệu từ `src/core/` và chạy thuật toán nén `GridMap` + `canPlaceBuilding` thực tế để bảo đảm không trôi số liệu giữa tài liệu và mã nguồn.
- **Tham chiếu:** Đã gắn liên kết trực tiếp ngay đầu & trong các bảng của `docs/BRONZE_AGE_DESIGN.md:4, 28, 112`.

---

## 7. Điều Tra Chênh Lệch Kích Thước Popup Bundle (`5G` vs `5C-2b`)

- **Kết luận trung thực:** **Không xác định** được nguyên nhân định lượng giữa `popup-DU2Aw12i.js` = `682,182 B` ở báo cáo `5G` (`respond_5c2b_prev.md:71`) và `681,639 B` được nhắc tới cho `5C-2b` (`-543 B`), dựa hoàn toàn trên các sự kiện kiểm chứng được trong repo:
  1. Thư mục làm việc **không có kho `.git`** (`fs.existsSync('.git') === false`), nên không thể diff lịch sử commit giữa thời điểm `5G` và `5C-2b`.
  2. Các bản build `dist/` lịch sử của `5G`, `5C-2b`, `5C-2a`, `5C-2c-1` **không được lưu trữ** trong repo (chỉ còn báo cáo text `respond_*_prev.md` và `PROJECT_STATUS.md`). Lưu ý `respond_5c2a_prev.md:71` (`5C-2b`) chỉ ghi tổng `dist/` (`34` tệp, `1,341,836 B`, tăng `+736 B` so với `1,341,100 B` của `5G`) chứ không ghi riêng kích thước tệp `popup-*.js`.
  3. `package.json:20` khai báo phiên bản mở `"vite": "^8.3.0"`: thời điểm `5G` (`respond_5c2b_prev.md:71`) chạy `Vite 8.3.8`, còn môi trường hiện tại chạy `vite/8.4.0` (đã đối chiếu qua `./node_modules/.bin/vite --version`), nên không thể tách rạch ròi tác động của cập nhật Vite minor/patch (`^8.3.0` → `8.3.8` → `8.4.0`), tên hash chunk hay thay đổi khác nếu không có `.git` hoặc artifact `dist/` cũ.

---

## 8. Tổng Hợp Kiểm Định & Bảng Kiểm Kê `docs/test_inventory.md`

### 8.1. Tệp tạo mới / cập nhật trong `5C-2c-1c` (`0` tệp `src/`)

- **Tạo mới (4):**
  - `respond_5c2c1c_prev.md` (sao lưu nguyên vẹn từng byte báo cáo `5C-2c-1b`)
  - `docs/design_numbers.json`
  - `__tests__/core/designNumbersSync5c2c1c.test.ts` (`+1` test)
  - `__tests__/storage/legacySaveCompat5c2c1c.test.ts` (`+2` tests)
- **Cập nhật (4):**
  - `scripts/simulateBronzeAge.ts`
  - `docs/BRONZE_AGE_DESIGN.md`
  - `docs/test_inventory.md` (`126` tệp · `804` tĩnh · `808` thực tế)
  - `PROJECT_STATUS.md` & `respond.md`

### 8.2. Kết quả Typecheck, Simulator & Production Build (`dist/`)

| Hạng mục | Lệnh / Công cụ | Kết quả đo được thực tế | Ghi chú |
|---|---|---|---|
| **Typecheck & Lint** | `npm run lint` (`tsc --noEmit`) & `lint_applet` | **PASS (`0` lỗi)** | Sạch toàn bộ `src/`, `scripts/`, `__tests__/` |
| **Simulator CLI** | `npx tsx scripts/simulateBronzeAge.ts` | **PASS (`EXIT 0`)** | Nhập 100% thông số thật từ `src/`; đầy đủ Bảng `(a)-(d)`, `@90%`, `noQ`, `compactExpansion` |
| **Production Build** | `npm run clean && npm run build` & `compile_applet` | **PASS (`34` tệp, `1,399,852 B`)** | `dist/background.js`: **`131,847 B`** · `dist/assets/popup-BRnz7UcZ.js`: **`713,578 B`** · `dist/assets/popup-BnjZHVpI.css`: **`121,764 B`** |
| **Kiểm tra sạch `dist/`** | Quét toàn bộ `dist/` | **PASS (`0` leak)** | `devUnderscore: 0`, `godMode: 0`, `jsxDEV: 0`, `srcDev: 0`, `0` tệp audio/`.ts`/`.zip`/`.py` |

### 8.3. Bộ kiểm thử toàn repo (`npm test` — `3` lượt chạy liên tiếp, `126` tệp)

- **Kiểm kê chi tiết theo suite (`docs/test_inventory.md`):** `__tests__/background/` (`30` tệp · `226` tĩnh / **`230`** thực tế từ vòng lặp `+4` tại `lifecycleRecovery.test.ts:719-769`), `__tests__/core/` (`39` tệp · `294` / `294`), `__tests__/storage/` (`12` tệp · `34` / `34`), `__tests__/integration/` (`2` tệp · `6` / `6`), `__tests__/ui/` (`43` tệp · `244` / `244`) → Tổng **`126` tệp · `804` tĩnh / `808` ca chạy thực tế**.

| Lượt chạy | Kết quả (`tests / pass / fail / skipped`) | Thời lượng Node (`duration_ms`) |
|---|---|---|
| **Run 1** | **`808 / 808 PASS` (`0` fail, `0` skipped)** | `35,277.77 ms` |
| **Run 2** | **`808 / 808 PASS` (`0` fail, `0` skipped)** | `38,257.88 ms` |
| **Run 3** | **`808 / 808 PASS` (`0` fail, `0` skipped)** | `42,018.56 ms` |

> **Giới hạn môi trường kiểm thử:** Toàn bộ `808` ca kiểm thử tự động chạy trên Node.js (`tsx --test`) bằng React SSR (`renderToString`), mock canvas 2D và mock Chrome storage/messaging adapters; **chưa kiểm chứng thủ công trực tiếp trong popup / Service Worker của Chrome thật (`>= 116`)** do môi trường headless không mở trình duyệt Chrome.

---

## 9. Điểm Chốt Trước Khi Phê Duyệt Mở `5C-2c-2`

1. Giữ nguyên **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:51`) và **`VILLAGER_ROLES = ['elder', 'crafter', 'woodworker']`** (`spriteRegistry.ts:89`).
2. Xác nhận chốt phương án xử lý **`entryFloor = 5`** (`docs/BRONZE_AGE_DESIGN.md` Mục 5.1 — khuyến nghị **Phương án A**: giữ cấp thực tế công trình Stone mang sang) cùng cấu hình dân làng Bronze trong `BRONZE_VILLAGER_5C2C2_PROPOSAL` (`120 × 1.28^n`, tổng `4,633C`) trước khi triển khai `5C-2c-2`.

**DỪNG — CHỜ DUYỆT MILESTONE 5C — GIAI ĐOẠN 5C-2c-1c.**
