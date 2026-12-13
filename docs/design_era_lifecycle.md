# ĐẶC TẢ THIẾT KẾ ERA-4a: VÒNG ĐỜI DÂN LÀNG, CÔNG TRÌNH XÂY MỚI THEO ERA & RETUNE NHỊP CHƠI (`CHỈ THIẾT KẾ + MÔ PHỎNG`)

> **Trạng thái tài liệu:** **BẢN THIẾT KẾ + MÔ PHỎNG (`MILESTONE ERA-4a`) — CHƯA SỬA MÃ GAME (`src/`, `__tests__/`, `ERA_ADVANCE_ENABLED = false`, schema `v8` / `civ v3` giữ nguyên 100%).**
> **Công cụ kiểm chứng:** Toàn bộ số liệu kinh tế, nhịp độ `1h/2h/4h/ngày`, kịch bản Casual, Grace Period, Anti-Skip và Q2 đều chạy trực tiếp từ [`scripts/simulateEra4.ts`](../scripts/simulateEra4.ts) (`npx tsx scripts/simulateEra4.ts`), sử dụng thuần `RewardEngine`, `LevelSystem`, `QuestEngine`, `landExpansion` và `applyCostDiscount` từ `src/core/`.
> **Bất biến giữ nguyên 100%:** `Zero Passive Income` · `All-or-Nothing` · Công thức thưởng (`Countdown 1.5C/5XP`, `Stopwatch 1.0C/3XP`, `1.0×..2.5×`) · Trần Quest (`Daily 40C/100XP`, `Weekly 150C/370XP`) · Hướng A (`line_provisions = 4/4/4`, bỏ `slotCostMult`) · O4 sub-caps (`CoinBonus +150% / +250% / +350%`) · `10` dòng thống nhất / `96` ô / `12` làn · Phút mở khóa/chuyển Era chỉ tính phiên **HOÀN TẤT**.
>
> **Cập nhật ghi đè tại `P6.12` (Schema `v14 / civ v9`):**
> - Quy tắc `line_dwelling crewRequired = 0` trong Mục 1.3 và 2.2 đã được **thay thế bởi `P6.12`**: `line_dwelling` đặt mới & mọi cấp nâng (`Lv.1–39`) yêu cầu **`crew = 1`** (`DWELLING_CREW_REQUIRED = 1`), đi kèm **`BASE_VILLAGER_CAPACITY = 1`** độc lập với Dwelling để tài khoản `0` dân luôn tuyển được `1` dân Era hiện tại làm thợ xây/nâng Dwelling.
> - **Tách buff & Elder gắn Dwelling + Luật B.3:** Khi chuyển Era, dân Era trước có **buff** suy giảm bậc thang `240–420m` (`buffExpiresAtFocusMinutes`, Founder cuối), nhưng riêng lứa **liền kề trước** giữ nguyên tư cách thợ (`crew`) cho tới khi `line_dwelling` chạm `minLevel` của Era mới (`elderTriggeredEras`), rồi mới bước vào `Elder Quarters` (`240–420m`, Founder cuối); chuyển tiếp liên tiếp khi chưa xong Dwelling kích hoạt **Luật B.3** (đẩy thẳng các thế hệ `<= targetEraIdx - 2` sang Elder & siết hẹn giờ Elder đang chạy `min(existing, now + min(180, grace))`).
> - Các ngưỡng phí Era 5–10 đã được retune ở `P6.12` (`32,000 / 58,000 / 92,500 / 143,000 / 218,000 / 327,000C`; chi tiết xem [`docs/reports/report_p6_12_lifecycle.md`](./reports/report_p6_12_lifecycle.md)).

---

## CHẶNG 0 — KIỂM TOÁN HIỆN TRẠNG CODEBASE (`src/` HIỆN HÀNH)

### 0.1. Dân làng, Vai trò, Buff, Lưu trữ & Sức chứa
1. **Lưu trữ & `founderRole` (`src/core/civilization/civilizationState.ts:54-65`, `villager.ts:44-68`):**
   - `CivilizationState` tách `3` mảng riêng: `villagers?: readonly Villager[]` (Stone), `bronzeVillagers?: readonly BronzeVillager[]` (Bronze), `ironVillagers?: readonly IronVillager[]` (Iron), kèm `founderRole?: VillagerRole | null` (`elder | crafter | woodworker`).
   - `getEffectiveVillagersForDisplay` (`villager.ts:74-95`) tự chèn Founder (`id = 'founder_villager'`, `recruitedAt = 0`) vào đầu danh sách hiển thị; Founder **tốn `0` slot `line_dwelling`**, nhưng **tính `+1` vào công thức giá tuyển dân Stone** (`villager.ts:273`).
2. **Sức chứa (`villager.ts:236-249`, `378-394`, `571-587`, `constants.ts:68-70`):**
   - Dùng chung `line_dwelling` (`Lv.1..15`) chia `3` bể tách biệt:
     - `getVillagerCapacity`: `min(level, 5) * 2` → tối đa `10` dân Stone (`Lv.1..5`).
     - `getBronzeVillagerCapacity`: `max(0, min(level - 5, 5)) * 2` → tối đa `10` dân Bronze (`Lv.6..10`).
     - `getIronVillagerCapacity`: `max(0, min(level - 10, 5)) * 2` → tối đa `10` dân Iron (`Lv.11..15`).
   - Hiện tại `validateCivilizationState` (`civilizationState.ts:408-570`) chỉ kiểm tra sĩ số `<= capacity` và cho phép dân cả `3` Era tồn tại vĩnh viễn cùng lúc (`31` dân tối đa).
3. **Vai trò, Giá tuyển & Buff hiện hành (`constants.ts:66-79`, `129-152`, `villagerBuffs.ts:1-160`):**
   - **Stone Age** (`base = 25`, `ratio = 1.35`, `max = 10`, tổng `n=1..10` có Founder = `1,843C`):
     - `crafter`: `+5%` `CoinBonus` (cap `+40%`).
     - `elder`: `-6%` `UPGRADE_COST_DISCOUNT` (cap `-30%`).
     - `woodworker`: `-5%` `LAND_COST_DISCOUNT` (cap `-40%`).
     - *Complete Tribe (`>=1` mỗi vai):* `+10%` `CoinBonus`.
   - **Bronze Age** (`base = 120`, `ratio = 1.28`, `max = 10`, `maxPerRole = 4`, tổng `n=0..9` = `4,633C`):
     - `smith`: `-5%` `BUILD_COST_DISCOUNT` (cap `-20%`).
     - `merchant`: `+5%` `CoinBonus` (cap `+20%`).
     - `mason`: `-5%` `BUILD_TIME_REDUCTION` & `UPGRADE_TIME_REDUCTION` (cap `-20%`, sàn `>=60s`).
     - *Bronze Guild (`>=1` mỗi vai):* `+10%` `CoinBonus`.
   - **Iron Age** (`base = 200`, `ratio = 1.20`, `max = 10`, `maxPerRole = 4`, tổng `n=0..9` = `5,193C`):
     - `metallurgist`: `-5%` `RECRUIT_COST_DISCOUNT` mọi Era (cap `-20%`).
     - `broker`: `+5%` `CoinBonus` (cap `+20%`).
     - `architect`: `-5%` `EXPAND_TIME_REDUCTION` (cap `-20%`, sàn `>=60s`).
     - *Iron Guild (`>=1` mỗi vai):* `+10%` `CoinBonus`.

### 0.2. Cách tính Phút Focus cho Mở khóa & Chuyển Era
- Từ bản vá QA sau ERA-3, `calculateCompletedLifetimeFocusMinutes(dailyStats)` (`src/core/stats/statsAggregator.ts:238-249`) là **nguồn chân lý duy nhất** cho điều kiện chuyển Era (`evaluateEraAdvance` trong `eraRules.ts:82-107`, `373-378`), mở khóa công trình (`buildingUpgrade.ts:691-709`), và `AwardsEngine` (`awardsEngine.ts:115`).
- Cơ chế: **cộng dồn tích lũy từ đầu game, CHỈ tính phút của các phiên `COMPLETED`** (`Give Up` / ngắt quãng ghi `completedFocusMinutes += 0` mà vẫn giữ `totalFocusMinutes` cho thống kê `StatsView`; tương thích ngược record cũ qua `resolveRecordCompletedFocusMinutes` tại `statsAggregator.ts:210-231`).
- Ngưỡng chuyển Era hiện hành (`eraRules.ts:82-102`): `Stone → Bronze = 480m + 2,200C`; `Bronze → Iron = 2,100m + 12,000C` (mặc định `ERA_ADVANCE_ENABLED = false`).

### 0.3. Công trình Đặt mới ở `Lv.1` & Điểm Cần Vá cho Era Sau
| `lineId` | Era mở | Ô | `lim` (`S/B/I`) | `maxLv` (`S/B/I`) | `baseCost` | `mult` | `placeJob` (`crew · sec`) | Hiệu ứng kích hoạt ngay ở `Lv.1` |
|---|---|---:|---|---|---|---|---|---|
| `line_provisions` | `STONE_AGE` | `2×2` | `4/4/4` | `5/10/15` | `8C` | `1.24` | `1 · 600s` | `*COIN_BONUS +6.5%` |
| `line_dwelling` | `STONE_AGE` | `3×3` | `1/1/1` | `5/10/15` | `12C` | `1.32` | `1 · 3,600s` | `*VILLAGER_CAPACITY +2` (Stone) + `focus_preset_cave_retreat` |
| `line_wisdom` | `STONE_AGE` | `2×2` | `2/2/2` | `5/10/15` | `22C` | `1.24` | `2 · 7,200s` | `*UPGRADE_COST -0.7%` + `UPGRADE_TIME -0.25%` + `streak_analysis` |
| `line_hearth` | `STONE_AGE` | `1×1` | `3/3/3` | `5/10/15` | `6C` | `1.20` | `0 · 0s` | `*BUILD_COST -0.4%` + `BUILD_TIME -0.15%` |
| `line_monument` | `STONE_AGE` | `1×1` | `3/3/3` | `5/10/15` | `10C` | `1.18` | `1 · 900s` | `*BUILD_TIME -0.45%` + `EXPAND_TIME -0.3%` |
| `line_survey` | `BRONZE_AGE` | `2×3` | `0/2/2` | `0/5/10` | `25C` | `1.12` | `2 · 5,400s` | `*RECRUIT_COST -0.8%` + `LAND_COST -0.8%` + `EXPAND_TIME -0.5%` |
| `line_workshop` | `BRONZE_AGE` | `3×2` | `0/2/2` | `0/5/10` | `55C` | `1.22` | `3 · 9,000s` | `*UPGRADE_TIME -1.0%` + `UPGRADE_COST -0.25%` + `BUILD_TIME -0.25%` |
| `line_council` | `BRONZE_AGE` | `4×3` | `0/1/1` | `0/1/2` | `180C` | `1.24` | `4 · 14,400s` | `*ACTIVE_JOB_SLOTS +1` (`5` slot) + `focus_preset_bronze_council` |
| `line_aqueduct` | `IRON_AGE` | `3×2` | `0/0/2` | `0/0/5` | `160C` | `1.32` | `2 · 7,200s` | `*ALL_JOB_TIME -1.5%` + `LAND_COST -1.0%` |
| `line_guildhouse` | `IRON_AGE` | `3×3` | `0/0/1` | `0/0/5` | `130C` | `1.20` | `4 · 14,400s` | `*IRON_HEAVY_UPGRADE -2.0%` + `RECRUIT_COST -1.6%` |

- **Ghi nhận kỹ thuật qua kiểm toán trước khi sửa code ở `ERA-4b`:**
  1. `civilizationState.ts:311` đang kiểm tra cứng `if (b.level !== 1)` cho `'place'` job → phải mở sang `b.level !== getExpectedStartLevel(def, era)` (hoặc `b.level < 1`) khi triển khai Mục 2.
  2. `jobs.ts:125-146` (`resolveUpgradeJobBand`) đang suy Band thời gian chỉ từ `currentLevel` (`1..5 = Stone`) → khiến `line_aqueduct` (`Lv.1..5`, mở ở Iron) và `line_survey` (`Lv.1..5`, mở ở Bronze) nhận nhầm thời gian nâng cấp Stone (`5–20m`) thay vì Band thật trong `skinBands`. `ERA-4b` phải tra `resolveBuildingBandAtLevel(def, targetLevel)`.

---

## MỤC 1 — THIẾT KẾ CHI TIẾT VÒNG ĐỜI DÂN LÀNG (`VILLAGER LIFECYCLE`)

### 1.1. Quy tắc Cốt lõi & Dữ liệu Bền vững (`civ v4` / `schema v9` dự kiến ở `ERA-4b`)
1. **Không có nâng cấp / promote dân:** Dân thuộc Era nào giữ nguyên vai trò và sprite của Era đó. Khi chuyển sang Era `E_new`, mọi dân thuộc Era `E_old < E_new` bước vào **Trạng thái Ân hạn (`ELDER` / `RETIRING`)** và rời khỏi bản đồ khi hết hạn.
2. **Đo tuổi thọ bằng Phút Focus Hoàn tất (`completedLifetimeFocusMinutes`):**
   - Không có `lastSeenAt` hay timer theo giờ thực (giữ bất biến `Zero Passive Income`, người chơi nghỉ `7–30` ngày quay lại không mất dân).
   - Phiên `GIVE_UP_SESSION` hoặc ngắt quãng (`+0` `completedFocusMinutes`) **không làm tiêu hao tuổi thọ dân**.
3. **Đề xuất mở rộng kiểu dữ liệu (`villager.ts` & `civilizationState.ts` ở `ERA-4b`):**
```ts
export interface VillagerLifecycleFields {
  readonly recruitedAtFocusMinutes?: number;     // completedLifetimeFocusMinutes lúc tuyển (Founder = 0)
  readonly graceStartedAtFocusMinutes?: number | null; // mốc chuyển Era kích hoạt đếm ngược nghỉ hưu
  readonly retiresAtFocusMinutes?: number | null;      // mốc rời map = graceStarted + graceMinutes
}

export interface VillagerRetirementSummary {
  readonly stone: number;  // tổng dân Stone đã từng tuyển (hoặc đã nghỉ hưu) để giữ công thức giá không thụt lùi
  readonly bronze: number;
  readonly iron: number;
  readonly founderRetired: boolean;
}
```
   - **Quan trọng về giá tuyển dân sau khi nghỉ hưu:** Công thức chi phí tuyển thuộc Era `E` phải dựa trên `recruitedHistory[E]` (chỉ tăng đơn điệu khi tuyển mới, không tụt về `25C`/`60C`/`100C` khi dân về hưu), riêng mỗi Era dùng thang giá độc lập nên tuyển dân Bronze đầu tiên không bị đội bởi `10` dân Stone cũ.
   - **Founder Villager (`founderRole`):** Không bất tử qua nhiều Era; thuộc nhóm Stone Age, ở lại suốt Stone Age (`retiresAtFocusMinutes = null`), và nhận ân hạn khi sang Bronze Age (**sắp xếp nghỉ hưu cuối cùng** trong đợt dân Stone để tri ân người sáng lập). Lưu `founderRetired: true` để ngăn `getEffectiveVillagersForDisplay` sinh lại Founder sau khi đã nghỉ hưu.

### 1.2. Đánh giá & Chốt Cơ chế Ân hạn (`Grace Period`: Cố định vs Xoay vòng)
Kết quả chạy trực tiếp trên `scripts/simulateEra4.ts` (`2h/ngày Optimal`, `S→B = 2,200C/480m`, `B→I = 5,500C/1,380m`, `I→E4 = 12,100C/2,820m`):

| Phương án Ân hạn (`Grace Mode`) | Quy tắc tính `retiresAtFocusMinutes` | `S→B` | `B→I` (`+dur`) | `I→E4` (`+dur`) | `DipS` (tụt CoinBonus Stone→Bronze) | `DipB` (tụt CoinBonus Bronze→Iron) | Tác động tâm lý & vận hành |
|---|---|---:|---:|---:|---:|---:|---|
| **`FIXED_240`** (`240m` = 2 ngày @ 2h/d) | Mọi dân cũ +`240m` | `d5` | `+8d` | `+14d` | **`-25%`** | `-20%` | Hơi gấp; người chơi bận chưa kịp nâng `line_dwelling Lv.6` đã mất dân |
| **`FIXED_360`** (`360m` = 3 ngày @ 2h/d) | Mọi dân cũ +`360m` | `d5` | `+8d` | `+14d` | **`-4%`** | `-20%` | Đủ `3` ngày nâng Dwelling `Lv.6` trước khi hết hạn; nhược điểm: toàn bộ `5–10` dân biến mất **trong cùng 1 phiên** |
| **`FIXED_480`** (`480m` = 4 ngày @ 2h/d) | Mọi dân cũ +`480m` | `d5` | `+8d` | `+14d` | `-4%` | `-20%` | Sống quá lâu (nửa chặng Bronze 8d!), vi phạm nhẹ mục tiêu "không sống chung lâu dài" |
| **`STAGGERED_240_420` (ĐỀ XUẤT)** | Xếp dân cũ theo `recruitedAtFocusMinutes` tăng dần (**Founder cuối cùng**): `240 + min(10, index) × 20` phút (`240m..420m`, TB `~330m`) | **`d5`** | **`+8d`** | **`+14d`** | **`-15%`** *(nhẹ ở đầu Bronze, hết ngay khi tuyển dân Bronze)* | **`-20%`** *(đúng 1 phiên trước khi tuyển Iron)* | **Tối ưu UX:** mỗi ngày chỉ `1–2` lão làng chia tay, vừa giữ động lực thay thế dần vừa tránh cú sốc "trống bản đồ sau 1 phiên" |

> **Đề xuất chốt:** Chọn **`STAGGERED_240_420`** (`240m + idx × 20m`, `Founder` luôn là người cuối cùng ở mốc max `min(420, 240 + count*20)`) làm mặc định — hoặc **`FIXED_360`** nếu muốn luật đếm ngược đơn giản tuyệt đối (`360m` đồng nhất cho mọi dân). Cả 2 đều đạt chính xác **`5d / 8d / 14d`**.

### 1.3. Chống Softlock `Pop = 0` & Cơ chế Sức chứa Chuyển giao (**Phát hiện Quan trọng từ Mô phỏng**)
1. **Lỗ hổng phát hiện trực tiếp khi mô phỏng:** Trong lần chạy thử `Candidate C2` của `simulateEra4.ts`, nếu người chơi lên Bronze với `line_dwelling < Lv.6` (ví dụ `Lv.1..3`) và dân Stone nghỉ hưu hết ở mốc `360m`, tổng dân hoạt động về **`Pop = 0`**. Mọi nâng cấp `line_dwelling Lv.2→6` (trước đây yêu cầu `crew = 1..2`) bị đóng băng vĩnh viễn: không có thợ để nâng nhà ở → không mở được slot Bronze → không tuyển được dân Bronze → **kẹt cứng toàn bộ tài khoản**.
2. **Quy tắc bắt buộc (`ERA-4b`):**
   - **`line_dwelling` (`place` lẫn `upgrade` mọi cấp `Lv.1..15`) bắt buộc có `crewRequired = 0`** (*"Khu cư trú nền tảng do chính nhân vật người chơi tự dựng"*). Khi đó ngay cả trong tình huống xấu nhất `Pop = 0`, người chơi vẫn luôn tự nâng cấp được `line_dwelling` lên `Lv.6` / `Lv.11` để tuyển thế hệ dân mới.
   - Đồng bộ `applyEraAdvance`: khi người chơi bước vào Era `E_new`, các dân Era cũ đang trong giai đoạn ân hạn **ngồi ở "Khu Lão Làng / Elder Quarters" (`0` chiếm slot Era mới)** — tức không chặn slot Bronze (`Lv.6..10`) hay slot Iron (`Lv.11..15`), đồng thời vẫn tiếp tục đóng góp buff & `crew` cho tới đúng phút `retiresAtFocusMinutes`.
   - Sau khi sang Era mới, **khóa tuyển mới** mọi vai trò của Era cũ (`CIV_ROLE_ERA_RETIRED` hoặc ẩn khỏi tab tuyển dân).

### 1.4. Phân tích Tụt Buff (`Buff Dip Analysis`) & Thứ tự Kết thúc Phiên
1. **Tác động từng làn `O4` khi dân Era trước về hưu:**
   - **`COIN_BONUS`:** Ở `2h/ngày Optimal`:
     - *Stone → Bronze:* Stone `Crafter + Complete Tribe` rút tối đa `-35%` (với 5 dân), nhưng do `line_dwelling` đặt mới/nâng lên `Lv.6` mở `Bronze Merchant` (`+5%/dân` + `+10% Bronze Guild`), mức giảm ròng thực tế chỉ là **`-4%` (`FIXED_360`)** đến **`-15%` (`STAGGERED`)** trong 1 ngày rồi vượt lên `+250%` ngay ngày D8–D9.
     - *Bronze → Iron:* Bronze `Merchant + Guild` rút `-30%`, gây tụt tạm **`-20%`** (D15–D16: `+305% → +285%/+290%`) trong đúng `1` ngày trước khi `Iron Broker + Iron Guild` bù lại.
   - **`UPGRADE_COST_DISCOUNT` & `LAND_COST_DISCOUNT`:** Khi Stone `Elder` (`-30%`) và `Woodworker` (`-40%`) về hưu, trần kết hợp thực tế giảm từ `-45% → -25%` (`-35%` ở Iron với `line_guildhouse` `Lv.11–15`). **Đây là tác động tích cực:** loại bỏ tình trạng dư thừa công trình `line_wisdom` và `line_survey` như ở ERA-3 (làm công trình Bronze/Iron lấy lại đúng giá trị chiến lược).
   - **`BUILD_COST` / `BUILD_TIME` / `UPGRADE_TIME`:** Khi Bronze `Smith`/`Mason` về hưu ở Iron, `line_hearth`, `line_workshop`, `line_monument`, `line_aqueduct` tiếp tục giữ mức giảm `-20%..40%`, không bao giờ về `0%`.
2. **Thứ tự Settlement cuối phiên (Bắt buộc giữ bất biến Lỗi 2 QA):**
   - Trong `SessionCoordinator` & `CivilizationCoordinator`:
     1. Chốt `coinBonusRateApplied` & tính `RewardEngine` trước khi cập nhật job/dân.
     2. Cộng `completedFocusMinutes` vào `fq_daily_stats`.
     3. Gọi `advanceJobs(focusSeconds)` để các job hoàn tất trong phiên cộng tiến độ bằng lực thợ **của phiên vừa chạy**.
     4. **Cuối cùng** mới gọi `settleVillagerRetirements(newCompletedLifetimeFocusMinutes)` để cho các dân đã chạm ngưỡng `>= retiresAtFocusMinutes` nghỉ hưu (nếu có job đang chạy dở nhưng sau khi dân về hưu làm `busyCrew > remainingCrew`, giữ các job `ACTIVE` đang dở tiếp tục hoàn thành bình thường hoặc đẩy job `PENDING` chờ đủ crew — không hủy ngang job của người chơi!).

### 1.5. Giao diện Ân hạn, Hiệu ứng Rời Map (`0` PNG mới) & Sửa `Awards` / `QA`
- **Trạng thái hiển thị (`VillagerSprite.tsx` & `VillagerPanel`):**
  - Dân trong grace mang nhãn **`ELDER` / `Nghỉ hưu sau X phút Focus`** (màu hổ phách nhẹ + thanh progress nhỏ trong `VillagerPanel`). Không tạo PNG mới — dùng badge UI + icon đồng hồ cát có sẵn (`CLOCK_TILE_INDEX`).
  - Khi một phiên kết thúc khiến dân `A` chạm ngưỡng `retiresAtFocusMinutes`: ghi sự kiện `recentlyRetiredVillagers` (lưu tạm trong session result / UI state) → khi người chơi mở tab Làng, dân `A` chạy animation **walk-off `1.5s`** bằng chính hàng **`walk_left` / `walk_right` có sẵn** trong `/assets/sprites/villagers/*.png` về phía rìa bản đồ và mờ dần (`opacity: 1 → 0`), kèm 1 toast thông báo không chặn thao tác (*"Trưởng lão X đã nghỉ hưu sau chặng đường dài đồng hành!"*).
- **Vá `AwardsEngine` (`src/core/awards/awardsEngine.ts`) tránh thành tựu bị khóa vĩnh viễn:**
  - `tribe` (`1/3/5/8/10 dân`): Đổi metric từ `totalVillagers` hiện tại sang **`Math.max(counters.totalVillagersRecruited, activeTotalVillagers)`** (cộng dồn một chiều giống `builder` khi phá nhà).
  - `tribe_complete`: Đổi sang **bộ vai trò đủ 3 loại của Era đang sống HOẶC từng đạt trước đó** (`hasCompleteTribe || hasBronzeGuild || hasIronGuild || counters.everCompletedCohort`), đảm bảo người chơi lên Bronze/Iron khi dân Stone đã về hưu vẫn có thể mở khóa thành tựu này bằng `Bronze Guild` hoặc `Iron Guild`.
- **Cập nhật `docs/QA_ERA_ADVANCE.md` (ERA-4b):** Đảo ngược kỳ vọng ở mục `22` & `Ca 2/Ca 3` từ *"dân làng cũ giữ nguyên vĩnh viễn"* sang kiểm chứng *"dân Era cũ chuyển trạng thái Elder ân hạn, biến mất đúng mốc `retiresAtFocusMinutes`, `Give Up` không trừ tuổi thọ dân, và `line_dwelling` vẫn nâng cấp được khi `Pop = 0`"*.

---

## MỤC 2 — CÔNG TRÌNH XÂY MỚI ĐỒNG BỘ ERA (`ERA-MATCHED PLACEMENT`)

### 2.1. Quy tắc Sinh cấp (`startLevel`) Khi Đặt Mới ở Era `E`
Sau khi chuyển lên Era `E`, người chơi không còn đặt công trình mới ở cấp & diện mạo của Era trước:
- Công trình **đã có sẵn** trên map từ Era trước: giữ nguyên cấp (`entryFloor = 1`) và **nâng cấp xuyên Era** như hiện nay (`buildingCatalog.ts`).
- Công trình **đặt mới** khi đang ở Era `E`: tìm Band khớp với `E` trong `def.skinBands`:
  - `startLevel = bandMatching(E).minLevel` (nếu `E` vượt `IRON_AGE`, rơi về `lastBand.minLevel`).

| Nhóm dòng | Đặt ở `STONE_AGE` | Đặt ở `BRONZE_AGE` | Đặt ở `IRON_AGE` |
|---|---|---|---|
| `5` dòng gốc Stone (`line_provisions`, `dwelling`, `wisdom`, `hearth`, `monument`) | **`Lv.1`** (Stone skin) | **`Lv.6`** (Bronze skin) | **`Lv.11`** (Iron skin) |
| `line_survey`, `line_workshop` (mở ở Bronze) | *(khóa)* | **`Lv.1`** (Bronze skin) | **`Lv.6`** (Iron skin) |
| `line_council` (`maxLv = 1/2`) | *(khóa)* | **`Lv.1`** (Nhà Hội Đồng) | **`Lv.2`** (Nghị Viện Sắt) |
| `line_aqueduct`, `line_guildhouse` (mở ở Iron) | *(khóa)* | *(khóa)* | **`Lv.1`** (Iron skin) |

### 2.2. Công thức Giá, Thời gian Thi công & Hoàn tiền Phá dỡ (**Chứng minh Anti-Exploit**)
1. **Giá đặt mới (`placeCost` — áp dụng `BUILD_COST_DISCOUNT`):**
   $$\text{grossPlaceCost}(def, startLevel) = def.baseCost + \sum_{L=1}^{startLevel - 1} \text{calculateUpgradeCost}(def, L)$$
   - **Kiểm tra cân bằng với tự nâng từ `Lv.1`:** Với mọi dòng, giá `gross` đặt thẳng ở `Lv.6`/`Lv.11` bằng **chính xác 100%** tổng giá đặt `Lv.1` + nâng từng cấp lên `startLevel`. So sánh giữa giảm giá `BUILD_COST_DISCOUNT` (cap `-35%`) vs `UPGRADE_COST_DISCOUNT` (cap `-45%..-50%`): xây sớm ở Stone và tự nâng bằng `UPGRADE_COST` thực tế vẫn rẻ hơn một chút (~`10–15%`) so với xây muộn ở Iron, triệt tiêu hoàn toàn động cơ *"chờ lên Iron mới đập đi xây lại"*.
2. **Thời gian đặt mới (`placeDurationSeconds` — áp dụng `BUILD_TIME_REDUCTION` + `ALL_JOB_TIME_REDUCTION`):**
   - Với `startLevel === 1`: giữ `def.placeJob.durationSeconds`.
   - Với `startLevel > 1`:
     $$\text{grossPlaceSeconds}(def, startLevel) = \text{roundToMin}\Big(\Big(def.placeJob.durationSeconds + \sum_{L=2}^{startLevel} \text{getUpgradeJobDuration}(def, L)\Big) \times 0.75\Big)$$
   - `crewRequired`: theo Band đích (`Lv.6..10` lấy `max(def.placeJob.crew, 2)`; `Lv.11..15` lấy `max(def.placeJob.crew, 3)`; **riêng `line_dwelling` giữ cứng `crewRequired = 0`**).
3. **Bảng Giá & Thời gian Đặt mới Đầy đủ (Kết quả trực tiếp từ `scripts/simulateEra4.ts`):**

| `lineId` | Đặt Stone (`Lv.1`) | Đặt Bronze (`startLv` · Giá · Thời gian · Hoàn 50%) | Đặt Iron (`startLv` · Giá · Thời gian · Hoàn 50%) |
|---|---|---|---|
| `line_provisions` | `Lv.1` · `8C` · `10m` | `Lv.6` · `87C` · `68m` (`ref=43C`) | `Lv.11` · `321C` · `345m` (`ref=160C`) |
| `line_dwelling` | `Lv.1` · `12C` · `60m` | `Lv.6` · `161C` · `105m` (`ref=80C`) | `Lv.11` · `758C` · `383m` (`ref=379C`) |
| `line_wisdom` | `Lv.1` · `22C` · `120m` | `Lv.6` · `241C` · `150m` (`ref=120C`) | `Lv.11` · `884C` · `428m` (`ref=442C`) |
| `line_hearth` | `Lv.1` · `6C` · `0m` | `Lv.6` · `59C` · `60m` (`ref=29.5C`) | `Lv.11` · `192C` · `338m` (`ref=96C`) |
| `line_monument` | `Lv.1` · `10C` · `15m` | `Lv.6` · `94C` · `71m` (`ref=47C`) | `Lv.11` · `287C` · `349m` (`ref=143C`) |
| `line_survey` | *(khóa)* | `Lv.1` · `25C` · `90m` (`ref=12C`) | `Lv.6` · `202C` · `345m` (`ref=101C`) |
| `line_workshop` | *(khóa)* | `Lv.1` · `55C` · `150m` (`ref=27C`) | `Lv.6` · `575C` · `390m` (`ref=287C`) |
| `line_council` | *(khóa)* | `Lv.1` · `180C` · `240m` (`ref=90C`) | `Lv.2` · `403C` · `255m` (`ref=201C`) |
| `line_aqueduct` | *(khóa)* | *(khóa)* | `Lv.1` · `160C` · `120m` (`ref=80C`) |
| `line_guildhouse` | *(khóa)* | *(khóa)* | `Lv.1` · `130C` · `240m` (`ref=65C`) |

4. **Phá dỡ & Hoàn tiền (`buildingUpgrade.ts:303-360`):**
   - Công trình đặt ở `Lv.6`/`Lv.11` đã mang đúng `instance.level = 6`/`11`. `calculateTotalBuildingCoinsSpent(def, level)` tính `baseCost + sum(Lv.1..level-1)` → hoàn 50% khớp 100% giá `grossPlaceCost` (và vì `netPaid >= 65%` nhờ cap `-35% BUILD_COST`, số hoàn `50%` luôn nhỏ hơn số thực trả → **0 exploit mua-bán kiếm lời**). Khi hủy job lúc đang thi công, dùng `placeJob.paidCoins * 0.5`.
5. **Tác động `ERA_ASSET_PLAN.md` & `spriteRegistry.ts`:**
   - Khi đặt mới `Lv.6` / `Lv.11` trên bản đồ đang xây, `getConstructionSprite(id, remaining, total, instance.level)` (`spriteRegistry.ts:760`) tự giải qua `UNIFIED_LINE_SPRITE_BANDS` tới `constructionSourceId` của Band `BRONZE` / `IRON`!
   - Vì vậy chỉ cần chạy lại `gen_bronze_construction.py` trên **chính `12` sprite Band mới đã lên kế hoạch ở `ERA-2c`** để sinh đủ `4` stage `0..3` cho các Band đặt mới ở Bronze/Iron (và dùng `iron_senate_construction_0..3` cho `line_council Lv.2`) — **`0` sprite vẽ tay mới cần thêm**.

---

## MỤC 3 — TÁI CÂN BẰNG NHỊP ĐỘ DÀI HẠN (`5d / 8d / 14d` Ở `2h/NGÀY TỐI ƯU`)

### 3.1. Bảng So sánh Số liệu (`ERA-3` Hiện hành vs `ERA-4a` Đề xuất)

| Tham số | `ERA-3` Hiện hành | **`ERA-4a` Đề xuất** | Lý do chỉnh |
|---|---|---|---|
| **Stone → Bronze (`fee` / `minFocus`)** | `2,200 C` / `480m` (`8h`) | **`2,200 C` / `480m` (`8h`)** *(GIỮ NGUYÊN)* | Đã đạt chuẩn **`5.00d` (`600m`)** ở `2h/d Optimal`; giữ nguyên ổn định trải nghiệm đầu game |
| **Bronze → Iron (`fee` / `minFocus`)** | `12,000 C` / `2,100m` (`35h`) | **`5,500 C` / `1,380m` (`23h` tích lũy)** | Ở trần `+250%` + mất dân Stone + chỉ ở Bronze `8` ngày (`~960m`), tổng Coins tối đa có thể kiếm trong `8` ngày ở Bronze là `~6,000–6,500C`; phí cũ `12,000C` và mốc `2,100m` khiến `8d` bất khả thi về mặt toán học |
| **Iron → Era 4 (`MEDIEVAL` dự kiến)** | *(chưa mở)* | **`12,100 C` / `2,820m` (`47h` tích lũy)** | Diện mạo kinh tế `14` ngày ở Iron (`+350%`, `~1,195C/d` max khi chạm trần) cho mức tích lũy tối ưu đúng `14.00d` (`+1,680m`, tổng `3,240m`) |
| **Thang giá Dân Bronze (`base × ratio^n`)** | `120 × 1.28^n` (`120..1,107C`) | **`60 × 1.24^n` (`60..415C`)** | Với `120C`, `1 Merchant (+5% = +12.6C/d)` cần **`9.5 ngày > 8 ngày Bronze`** để hoàn vốn → người chơi tối ưu sẽ bỏ tuyển dân! `60C` hoàn vốn sau **`4.7 ngày < 8 ngày`** |
| **Thang giá Dân Iron (`base × ratio^n`)** | `200 × 1.20^n` (`200..1,032C`) | **`100 × 1.20^n` (`100..516C`)** | Với `200C`, `1 Broker (+5%)` cần **`15.9 ngày > 14 ngày Iron`**; `100C` hoàn vốn sau **`7.9 ngày < 14 ngày`** |
| **`bandCosts` & Đường cong hiệu ứng 10 dòng** | Giữ như `ERA-3 Hướng A` | **Giữ 100% (`0` thay đổi)** | `18/18` đường cong đều `monotonic = YES`, `zero = NO`, `maxStep <= 1.25×` (trừ làm tròn `+1C` của `line_hearth` `2C→3C`) |

### 3.2. Kết quả Mô phỏng Đầy đủ (`npx tsx scripts/simulateEra4.ts`)

| Hồ sơ Focus / Ngày | Chiến lược (`Strategy`) | `Stone → Bronze` | `Bronze → Iron` (`+thời lượng tại Bronze`) | `Iron → Era 4` (`+thời lượng tại Iron`) | Mức nhanh hơn vs `NO_INVEST` (`S→B` / `B→I` / `I→E4`) | Tụt buff lớn nhất (`DipS` / `DipB`) |
|---|---|---|---|---|---|---|
| **`1h/ngày [60]`** | `NO_INVEST` | `d13` (`780m`) | `d44` (**`+31.0d`**, `2,640m`) | `d113` (**`+69.0d`**, `6,780m`) | `—` | `5% / 0%` |
| **`1h/ngày [60]`** | `OPTIMAL_BALANCED` | `d10` (`600m`) | `d25` (**`+15.0d`**, `1,500m`) | `d59` (**`+34.0d`**, `3,540m`) | `23.1% / 51.6% / 50.7%` | `15% / 0%` |
| **`1h/ngày [60]`** | **`OPTIMAL_AGGRESSIVE`** | **`d10 (10.00d)`** | **`d25 (+15.00d)`** | **`d54 (+29.00d)`** | **`23.1% / 51.6% / 58.0%`** *(~`2.0×`)* | `5% / 20%` |
| **`2h/ngày [60,60]`** | `NO_INVEST` | `d7` (`840m`) | `d25` (**`+18.0d`**, `3,000m`) | `d64` (**`+39.0d`**, `7,680m`) | `—` | `5% / 0%` |
| **`2h/ngày [60,60]`** | `OPTIMAL_BALANCED` | `d6` (`5.50d`, `660m`) | `d14` (**`+8.00d`**, `1,620m`) | `d32` (**`+18.00d`**, `3,780m`) | `21.4% / 55.6% / 53.8%` | `10% / 5%` |
| **`2h/ngày [60,60]`** | **`OPTIMAL_AGGRESSIVE`** | **`d5 (5.00d, 600m)`** | **`d13 (+8.00d, 1,560m)`** | **`d27 (+14.00d, 3,240m)`** | **`28.6% / 55.6% / 64.1%` (ĐẠT `5 / 8 / 14`)** | `15% / 20%` |
| **`2h/ngày [60,60]`** | `DISCOUNT_ONLY_EXPLOIT` | `d15` (`15.00d`) | `d48` (`+32.50d`) | `d124` (`+76.00d`) | Chậm `3×–5×` *(không có exploit)* | `0% / 0%` |
| **`4h/ngày [60×4]`** | `NO_INVEST` | `d4` (`3.75d`, `900m`) | `d14` (**`+9.75d`**, `3,240m`) | `d36` (**`+21.75d`**, `8,460m`) | `—` | `5% / 0%` |
| **`4h/ngày [60×4]`** | **`OPTIMAL_AGGRESSIVE`** | **`d3 (2.50d, 600m)`** | **`d7 (+4.00d, 1,560m)`** | **`d13 (+6.50d, 3,120m)`** | **`33.3% / 59.0% / 70.1%`** *(~`0.5×`)* | `15% / 15%` |
| **`Casual 1h/d [30,30, nghỉ 1/7]`** | `CASUAL_SUBOPTIMAL` | `d20` (`1,080m`) | `d51` (`+31.00d`, `2,640m`) | `d108` (`+57.00d`, `5,580m`) | *Nhịp tự nhiên ~3.5 tháng* | `20% / 20%` |
| **`Casual 2h/d [30×4, nghỉ 1/7]`** | `CASUAL_SUBOPTIMAL` | `d11` (`1,110m`) | `d27` (`+16.00d`, `2,790m`) | `d57` (`+30.25d`, `5,820m`) | *Nhịp tự nhiên ~2 tháng* | `17% / 4%` |
| **`Pomodoro 2h/d [25×5 = 125m]`** | `OPTIMAL_AGGRESSIVE` | `d6` (`6.00d`, `750m`) | `d17` (`+10.20d`, `2,025m`) | `d35` (`+18.40d`, `4,325m`) | *Đúng tỉ lệ hệ số Reward `1.0× vs 1.4×`* | `10% / 10%` |

- **Kiểm định Anti-Skip (phiên ngắn cày Quest Daily, `NO_INVEST`):**
  - `5m/ngày`: `S→B = d123 (615m)`, `B→I > d365`, `I→E4 > d365`.
  - `10m/ngày`: `S→B = d85 (850m)`, `B→I = d290 (2,900m)`, `I→E4 > d365`.
  - `15m/ngày`: `S→B = d67 (1,005m)`, `B→I = d230 (3,450m)`, `I→E4 > d365`.
  - `25m/ngày`: `S→B = d38 (950m)`, `B→I = d133 (3,325m)`, `I→E4 = d342 (8,550m)`.
  - Ngay cả khi sở hữu vô hạn Coins, cổng `minTotalFocusMinutes` (`480 / 1,380 / 2,820m`) khóa cứng không thể nhảy cóc dưới `96 / 276 / 564` ngày ở `5m/ngày`.

### 3.3. Quy tắc Ngoại suy Cho Các Era Sau (`MEDIEVAL` → `INTERPLANETARY`, tham khảo)
- Để giữ nhịp mục tiêu dài hạn (~`22d`, `35d`, `55d`, `85d`, `130d` ở `2h/ngày`):
  - Trần `CoinBonus` Era `k` (`k = 0 Stone..7 Interplanetary`): `1.50 + 1.00 * k` (`+150% / +250% / +350% / +450% / +550% ...`) hoặc thu hẹp bước tăng trần sau Iron (`+80%/Era`) kết hợp mở rộng dải `Lv.16–20`, `21–25` trong `skinBands`.
  - Cổng `minTotalFocusMinutes` chuyển Era `k → k+1`: tăng lũy tiến theo thời lượng mục tiêu Era `k` (`T_k * 120 * 0.85`), đảm bảo `2h/ngày` không bao giờ nhảy cóc bằng Quest tích lũy nhưng cũng không làm `Optimal` bị kẹt bởi Focus Gate thay vì Coins.

---

## MỤC 4 — LỘ TRÌNH CODE `ERA-4b` (SAU KHI CHỦ DỰ ÁN DUYỆT)

1. **Chặng 4b-1 (Core Lifecycle & Retune):**
   - Cập nhật `constants.ts` & `eraRules.ts` (`BRONZE_TO_IRON = 5,500C + 1,380m`, `BRONZE_VILLAGER = 60 × 1.24^n`, `IRON_VILLAGER = 100 × 1.20^n`).
   - Thêm trường tuổi thọ dân + `VillagerRetirementSummary` (`villager.ts`), hàm `settleVillagerRetirements` & `applyEraAdvanceGrace`, ép `line_dwelling` `crew = 0` (`jobs.ts`), vá `resolveUpgradeJobBand` đọc theo `skinBands`, vá `AwardsEngine` (`tribe`, `tribe_complete`).
   - Migration `v8 → v9` (`civ v3 → v4`): giữ nguyên tài sản hiện có; với save đã ở `BRONZE_AGE`/`IRON_AGE`, gán grace `retiresAtFocusMinutes = currentCompletedMinutes + grace` cho dân Era cũ thay vì xóa tức thì.
2. **Chặng 4b-2 (Era-Matched Placement & UI):**
   - Cập nhật `placeBuilding` / `BuildingCatalogPanel` / `civilizationState.ts` đặt mới ở `startLevel = band.minLevel`, tính `grossPlaceCost` & `75%` `durationSeconds`.
   - Thêm badge `ELDER / Nghỉ hưu sau X phút Focus`, animation walk-off rời map dùng `walk_left`/`walk_right`, toast chia tay, và đồng bộ `100%` EN/VI i18n + `docs/QA_ERA_ADVANCE.md` + `docs/design_numbers.json`.

---

## CÂU HỎI / ĐIỂM CẦN CHỦ DỰ ÁN CHỐT TRƯỚC KHI CODE `ERA-4b`

1. **Chế độ Ân hạn dân làng (`Grace Mode`):** Anh chọn **`STAGGERED_240_420`** (khuyến nghị: chia tay từng người `240m..420m`, Founder cuối cùng, dịu tâm lý) hay **`FIXED_360`** (đơn giản tuyệt đối: mọi dân cũ rời cùng lúc sau `360m`, `DipS = 4%`)?
2. **Phí & cổng `Bronze → Iron` (`5,500C + 1,380m`):** Chấp nhận hạ từ `12,000C + 2,100m` xuống `5,500C + 1,380m` (và `Bronze V=60×1.24^n`, `Iron V=100×1.20^n`) để đạt chính xác **`5d / 8d / 14d`** tại `2h/ngày`?
3. **Ngưỡng tham chiếu `Iron → Era 4 (Medieval)` (`12,100C + 2,820m`):** Lưu vào `docs/design_numbers.json` (`era4aProposed`) làm mốc định chuẩn ngay bây giờ, hay chỉ thêm code khi mở triển khai Era 4?
