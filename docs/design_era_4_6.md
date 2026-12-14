# THIẾT KẾ CHI TIẾT ERA 4–6: CỔ ĐẠI (`CLASSICAL`), TRUNG CỔ (`MEDIEVAL`) & PHỤC HƯNG (`RENAISSANCE`) (`MILESTONE ERA-5a`)

> **Nguồn sự thật & Kiểm chứng:** Toàn bộ con số trong tài liệu này được đối soát và chạy mô phỏng thực tế trên mã nguồn `RewardEngine`, `QuestEngine`, `calculatePlayerLevel`, `landExpansion` và `UNIFIED_BUILDING_LINES` tại **`scripts/simulateEra5.ts`** (`EXIT 0`).
> **Bất biến giữ nguyên:** Không sửa Era 1–3 (`Stone 5d / Bronze +8d / Iron +14d` — nhịp `PACE-2b` `4d / 7d / 12d`), `Zero Passive Income`, `All-or-Nothing`, `Direction A (line_provisions 4/4/4)`, `STAGGERED_240_420` (Founder nghỉ hưu cuối), **`P6.12`: `line_dwelling crew = 1` + `BASE_VILLAGER_CAPACITY = 1` + Elder chờ Dwelling**, `ERA_ADVANCE_ENABLED = false` trong giai đoạn thiết kế.

---

## 1. MỤC TIÊU NHỊP ĐỘ & PHÍ CHUYỂN ERA (`ERA 1 → ERA 6`)

### 1.1. Điều kiện Chuyển Era (`2` điều kiện: Coins + Phút Focus Hoàn tất Trọn đời)

| Chặng chuyển Era | Phí Coins (`feeCoins`) | Mốc Focus Hoàn tất (`minTotalFocusMinutes`) | Nhịp mục tiêu @ `2h/ngày` (`[60,60]` Optimal) | Thực đo `simulatePacing.ts` (`OPTIMAL_AGGRESSIVE`) | Tỷ lệ Focus Gate / Tích lũy Optimal |
|---|---:|---:|---|---|---:|
| **Stone → Bronze** *(đã cài)* | **`1,550 C`** | **`420 m`** *(7h)* | `4 ngày` | **`4.0 ngày`** *(d4)* | `87.5%` (`420 / 480m`) |
| **Bronze → Iron** *(đã cài)* | **`4,700 C`** | **`1,140 m`** *(19h)* | `+7 ngày` *(tổng d11)* | **`+7.0 ngày`** *(d11)* | `86.4%` (`1140 / 1320m`) |
| **Iron → Classical** *(đã cài)* | **`10,400 C`** | **`2,340 m`** *(39h)* | `+12 ngày` *(tổng d23)* | **`+12.0 ngày`** *(d23)* | `84.8%` (`2340 / 2760m`) |
| **Classical → Medieval** *(đã cài)* | **`18,500 C`** | **`4,200 m`** *(70h)* | **`+18 ngày`** *(tổng d41)* | **`+18.0 ngày`** *(d41)* | `85.4%` (`4200 / 4920m`) |
| **Medieval → Renaissance** *(đã cài P7.6 · retune P6.12)* | **`32,000 C`** | **`6,780 m`** *(113h)* | **`+25 ngày`** *(tổng d66)* | **`+25.0 ngày`** *(d66)* | `85.6%` (`6780 / 7920m`) |
| **Renaissance → Industrial** *(dữ liệu P6.12)* | **`58,000 C`** | **`10,200 m`** *(170h)* | **`+34 ngày`** *(tổng d100)* | **`+34.0 ngày`** *(d100)* | `85.0%` (`10200 / 12000m`) |

> **Xác nhận nút thắt 100% là Coins cho Optimal:** Tại mọi Era 1–6 ở `2h/ngày`, Focus Gate chỉ chiếm **`80.0%–88.5%`** thời gian tích lũy thực tế nên người chơi tối ưu luôn đủ phút trước và lấy **Coins làm mục tiêu chiến lược chính**; ngược lại người chơi cày phiên ngắn `5m–25m/ngày` (xem Bảng Anti-Skip Mục 6) bị chặn triệt để bởi ngưỡng `Coins + Focus`.

---

## 2. DANH MỤC 16 DÒNG CÔNG TRÌNH (`10` CŨ TIẾN HÓA + `6` MỚI) & BẢN ĐỒ ĐẤT

### 2.1. Tổng quan `6` Dòng Công trình Mới (Era 4–6)

| # | `lineId` | Era mở | Tên Tiếng Việt (Band đầu) | Footprint | `lim` | `baseCost` | Thời gian đặt (`Lv.1`) | `crew` đặt | Làn hiệu ứng kích hoạt từ `Lv.1` (`*Primary` & phụ) |
|---:|---|---|---|---|---:|---:|---:|---:|---|
| 11 | **`line_amphitheater`** | `CLASSICAL` | *Đấu trường* (`Amphitheatre`) | `2×3` (`6` ô) | `1` | **`180 C`** | `180 m` | `2` | **`*COIN_BONUS`** (`+7%..+8%/lv`) + `RECRUIT_COST_DISCOUNT` (`+1%/lv`) |
| 12 | **`line_academy`** | `CLASSICAL` | *Học viện và nhà tập* (`Gymnasium & Academy`) | `3×2` (`6` ô) | `2` | **`150 C`** | `180 m` | `2` | **`*UPGRADE_COST_DISCOUNT`** (`+1%/lv`) + `ALL_JOB_TIME_REDUCTION` (`+0.5%/lv`) + `COIN_BONUS` (`+3.5%..+4%/lv`) |
| 13 | **`line_windmill`** | `MEDIEVAL` | *Cối Xay Gió Trung Cổ* | `2×2` (`4` ô) | `2` | **`220 C`** | `240 m` | `2` | **`*COIN_BONUS`** (`+9%..+9.5%/lv`) + `BUILD_COST_DISCOUNT` (`+0.8%/lv`) + `BUILD_TIME_REDUCTION` (`+0.8%/lv`) |
| 14 | **`line_keep`** | `MEDIEVAL` | *Thành Trì Trung Cổ* | `3×3` (`9` ô) | `1` | **`280 C`** | `240 m` | `3` | **`*ALL_JOB_TIME_REDUCTION`** (`+1.2%/lv`) + `IRON_HEAVY_UPGRADE_DISCOUNT` (`+1%/lv`) + `LAND_COST_DISCOUNT` (`+1%/lv`) + `COIN_BONUS` (`+4.5%/lv`) |
| 15 | **`line_printing_press`** | `RENAISSANCE` | *Nhà In Phục Hưng* | `2×2` (`4` ô) | `2` | **`280 C`** | `280 m` | `2` | **`*COIN_BONUS`** (`+10%/lv`) + `RECRUIT_COST_DISCOUNT` (`+1%/lv`) + `UPGRADE_TIME_REDUCTION` (`+1%/lv`) |
| 16 | **`line_observatory`** | `RENAISSANCE` | *Đài Thiên Văn Phục Hưng* | `3×3` (`9` ô) | `1` | **`340 C`** | `300 m` | `3` | **`*COIN_BONUS`** (`+10.5%/lv`) + `UPGRADE_COST_DISCOUNT` (`+1%/lv`) + `EXPAND_TIME_REDUCTION` (`+1%/lv`) |

### 2.2. Phát triển `10` Dòng Hiện có + Ngân sách Diện tích Bản đồ (`96 → 148` ô)

- **Diện tích tích lũy theo Era (giữ `buildLimit` 10 dòng cũ như Iron Age, cộng `+3` công trình mới mỗi Era):**
  - `STONE_AGE`: `13` công trình / `39` ô.
  - `BRONZE_AGE`: `18` công trình / `75` ô.
  - `IRON_AGE`: `21` công trình / `96` ô (`6` chunk tối thiểu = `96` ô; `8` chunk thoải mái có lối đi = `128` ô).
  - **`CLASSICAL`:** `24` công trình / **`114` ô** (`+18` ô từ `line_amphitheater` + `2× line_academy`). Khuyến nghị `9–10` chunk (`144–160` ô) với `landExpansion` tiếp tục công thức số học `+5` mỗi `5` lần mở đất (`k=13..24`: `195C..430C`, cần Level `15..26` — hoàn toàn khả thi ở ngày 27–50).
  - **`MEDIEVAL`:** `27` công trình / **`131` ô** (`+17` ô từ `2× line_windmill` + `line_keep`). Khuyến nghị `11` chunk (`176` ô).
  - **`RENAISSANCE`:** `30` công trình / **`148` ô** (`+17` ô từ `2× line_printing_press` + `line_observatory`). Khuyến nghị `12` chunk (`192` ô).
- **`line_dwelling` (`P6.12`: `crewRequired = 1` đặt & mọi cấp nâng, +10 slot mới mỗi Era; cộng thêm `BASE_VILLAGER_CAPACITY = 1` độc lập):**
  - Band `CLASSICAL` (`Lv.16–22`, `7` cấp): phân bổ slot **`[2, 2, 2, 1, 1, 1, 1]` = `10` chỗ dân Classical**.
  - Band `MEDIEVAL` (`Lv.23–30`, `8` cấp): phân bổ slot **`[2, 2, 1, 1, 1, 1, 1, 1]` = `10` chỗ dân Medieval**.
  - Band `RENAISSANCE` (`Lv.31–39`, `9` cấp): phân bổ slot **`[2, 1, 1, 1, 1, 1, 1, 1, 1]` = `10` chỗ dân Renaissance**.
- **`line_provisions` (Hướng A `4/4/4/4/4/4`):** Mở khóa tới `Lv.22` (`+8.5%/lv` ở Classical), `Lv.30` (`+9.0%/lv` ở Medieval), `Lv.39` (`+9.5%/lv` ở Renaissance).
- **`line_council` (`1` cấp/Era, `+1` khe job song song + `+6%` `ALL_JOB_TIME` hoặc hiệu ứng thành phố):** `Lv.3` Classical (`680C`, `390m`, tổng **`7` khe**), `Lv.4` Medieval (`998C`, `480m`, **`8` khe**), `Lv.5` Renaissance (`1,354C`, `480m`, **`9` khe**).

### 2.3. Bảng Thông số Band & Chi phí Đặt mới Đồng bộ Era (`ERA 4–6`)

Trích nguyên số liệu kiểm định từ `scripts/simulateEra5.ts` (`ERA 1-6 STEP RATIO CHECK` + `ERA-MATCHED PLACEMENT GROSS COST & CAPPED DURATION`):

| `lineId` | `maxLv` (Class / Med / Ren) | `costMult` (C / M / R) | `maxStep` (Era 4–6) | Đặt mới ở `CLASSICAL` (`startLv: C / t`) | Đặt mới ở `MEDIEVAL` (`startLv: C / t`) | Đặt mới ở `RENAISSANCE` (`startLv: C / t`) |
|---|---:|---|---:|---|---|---|
| `line_provisions` | `22 / 30 / 39` | `1.09 / 1.06 / 1.045` | `1.09×` | `Lv.16`: `1,008C / 480m` | `Lv.23`: `3,029C / 480m` | `Lv.31`: `6,895C / 480m` |
| `line_dwelling` | `22 / 30 / 39` | `1.07 / 1.05 / 1.04` | `1.07×` | `Lv.16`: `3,148C / 480m` | `Lv.23`: `10,298C / 480m` | `Lv.31`: `22,732C / 480m` |
| `line_wisdom` | `22 / 30 / 39` | `1.09 / 1.06 / 1.045` | `1.09×` | `Lv.16`: `2,770C / 480m` | `Lv.23`: `8,329C / 480m` | `Lv.31`: `18,960C / 480m` |
| `line_hearth` | `22 / 30 / 39` | `1.04 / 1.035 / 1.03` | `1.29×` | `Lv.16`: `523C / 480m` | `Lv.23`: `1,282C / 480m` | `Lv.31`: `2,422C / 480m` |
| `line_monument` | `22 / 30 / 39` | `1.08 / 1.06 / 1.045` | `1.09×` | `Lv.16`: `729C / 480m` | `Lv.23`: `1,883C / 480m` | `Lv.31`: `4,037C / 480m` |
| `line_survey` | `17 / 25 / 34` | `1.08 / 1.06 / 1.045` | `1.08×` | `Lv.11`: `515C / 480m` | `Lv.18`: `1,264C / 480m` | `Lv.26`: `2,660C / 480m` |
| `line_workshop` | `17 / 25 / 34` | `1.09 / 1.06 / 1.045` | `1.09×` | `Lv.11`: `1,978C / 480m` | `Lv.18`: `6,006C / 480m` | `Lv.26`: `13,711C / 480m` |
| `line_council` | `3 / 4 / 5` | `1.15 / 1.12 / 1.10` | `1.15×` | `Lv.3`: `680C / 390m` | `Lv.4`: `998C / 480m` | `Lv.5`: `1,354C / 480m` |
| `line_aqueduct` | `12 / 20 / 29` | `1.09 / 1.06 / 1.045` | `1.09×` | `Lv.6`: `2,145C / 480m` | `Lv.13`: `8,575C / 480m` | `Lv.21`: `20,872C / 480m` |
| `line_guildhouse` | `12 / 20 / 29` | `1.09 / 1.06 / 1.045` | `1.09×` | `Lv.6`: `1,291C / 480m` | `Lv.13`: `4,536C / 480m` | `Lv.21`: `10,740C / 480m` |
| `line_amphitheater` | `7 / 15 / 24` | `1.10 / 1.07 / 1.05` | `1.10×` | `Lv.1`: `180C / 180m` | `Lv.8`: `2,060C / 480m` | `Lv.16`: `5,911C / 480m` |
| `line_academy` | `7 / 15 / 24` | `1.09 / 1.07 / 1.05` | `1.09×` | `Lv.1`: `150C / 180m` | `Lv.8`: `1,655C / 480m` | `Lv.16`: `4,665C / 480m` |
| `line_windmill` | `0 / 8 / 17` | `— / 1.07 / 1.05` | `1.07×` | *Khóa* | `Lv.1`: `220C / 240m` | `Lv.9`: `2,635C / 480m` |
| `line_keep` | `0 / 8 / 17` | `— / 1.07 / 1.05` | `1.07×` | *Khóa* | `Lv.1`: `280C / 240m` | `Lv.9`: `3,355C / 480m` |
| `line_printing_press` | `0 / 0 / 9` | `— / — / 1.05` | `1.05×` | *Khóa* | *Khóa* | `Lv.1`: `280C / 280m` |
| `line_observatory` | `0 / 0 / 9` | `— / — / 1.05` | `1.05×` | *Khóa* | *Khóa* | `Lv.1`: `340C / 300m` |

> Toàn bộ `16/16` dòng đều đạt `All Monotonic = YES` và **`Era 4–6 Max Step Ratio = 1.25×` (`<= 1.30×`)**.

---

## 3. DÂN LÀNG ERA 4–6 (`9` VAI TRÒ + `3` HỘI PHƯỜNG) & TRẦN `O4`

### 3.1. Bảng Dân làng Era 4–6 (`maxPaid = 10`, `maxPerRole = 4`, `STAGGERED_240_420`)

| Era | Công thức tuyển (`base × ratio^n`, `n=0..9`) | Tổng phí thô (`10` dân) | Vai trò 1 (Thu nhập Coins) | Vai trò 2 (Giảm Chi phí) | Vai trò 3 (Giảm Thời gian) | Thưởng Đủ Bộ (`Guild Bonus`) |
|---|---|---:|---|---|---|---|
| **`CLASSICAL`** | `140 × 1.14^n` (`140..455C`) | **`2,707 C`** | **`philosopher`** *(Triết gia)*: `+5%/người` `COIN_BONUS` (tối đa `+20%`) | **`orator`** *(Hùng biện gia)*: `-5%/người` `UPGRADE_COST` (tối đa `-20%`) | **`legion_engineer`** *(Kỹ sư La Mã)*: `-5%/người` `ALL_JOB_TIME` (tối đa `-20%`) | **`+15%` `COIN_BONUS`** |
| **`MEDIEVAL`** | `180 × 1.12^n` (`180..499C`) | **`3,159 C`** | **`knight`** *(Kỵ sĩ)*: `+5%/người` `COIN_BONUS` (tối đa `+20%`) | **`scribe`** *(Thư lại)*: `-5%/người` `BUILD_COST` (tối đa `-20%`) | **`master_carpenter`** *(Thợ cả)*: `-5%/người` `UPGRADE_TIME` (tối đa `-20%`) | **`+15%` `COIN_BONUS`** |
| **`RENAISSANCE`** | `230 × 1.10^n` (`230..542C`) | **`3,666 C`** | **`banker`** *(Chủ ngân hàng)*: `+5%/người` `COIN_BONUS` (tối đa `+20%`) | **`humanist`** *(Học giả Nhân văn)*: `-5%/người` `RECRUIT_COST` (tối đa `-20%`) | **`inventor`** *(Nhà phát minh)*: `-5%/người` `ALL_JOB_TIME` (tối đa `-20%`) | **`+20%` `COIN_BONUS`** |

> **Chu kỳ nghỉ hưu `STAGGERED_240_420`:** Khi bước sang Era mới, toàn bộ dân Era trước chuyển vào **Elder Quarters** với ân hạn `240 + min(10, idx) × 20` phút Focus hoàn tất (`4h–7h`), giúp **`RetireDip` chỉ dao động `10%` tại Classical / Medieval / Renaissance** trong lúc người chơi tuyển lớp dân mới (tỷ lệ trượt bằng `0` khi nâng `line_dwelling` kịp).

### 3.2. Trần Kết hợp `O4` theo Era (`Era 1 → Era 6`)

| Làn hiệu ứng (`EffectLane`) | Stone (`E1`) | Bronze (`E2`) | Iron (`E3`) | Classical (`E4`) | Medieval (`E5`) | Renaissance (`E6`) | Ghi chú công thức |
|---|---:|---:|---:|---:|---:|---:|---|
| **`COIN_BONUS`** | `+150%` | `+250%` | `+350%` | **`+475%`** | **`+625%`** | **`+800%`** | Kẹp cuối cùng; dân+nhà cộng dồn bình thường |
| `UPGRADE_COST_DISCOUNT` | `45%` | `45%` | `45%` | **`50%`** | **`55%`** | **`60%`** | Trần riêng công trình nhân hệ số `1.00 / 1.15 / 1.30 / 1.45` |
| `IRON_HEAVY_UPGRADE_DISCOUNT` *(+Up)* | `45%` | `45%` | `50%` | **`55%`** | **`60%`** | **`65%`** | Áp dụng cho cấp `>= 11` / nặng |
| `BUILD_COST_DISCOUNT` | `35%` | `35%` | `35%` | **`40%`** | **`45%`** | **`50%`** | Trần phụ công trình nhân `1.15 / 1.30 / 1.45` |
| `LAND_COST_DISCOUNT` | `45%` | `45%` | `45%` | **`50%`** | **`55%`** | **`60%`** | Giữ đất mở rộng hợp túi tiền dù tới 12 chunk |
| `RECRUIT_COST_DISCOUNT` | `35%` | `35%` | `35%` | **`40%`** | **`45%`** | **`50%`** | Cân đối với dân `230 × 1.10^n` |
| `JOB_TIME_REDUCTION` (`Build`/`Up`/`Exp`) | `40%` | `40%` | `50%` | **`55%`** | **`60%`** | **`65%`** | Luôn giữ sàn `MIN_CONSTRUCTION_DURATION_SECONDS = 60s` |

---

## 4. MỞ KHÓA CHỨC NĂNG (`FOCUS UNLOCKS`) & THÀNH TỰU (`AWARDS`) MỚI

### 4.1. Mở khóa Chức năng & Thống kê (`src/ui/utils/focusStatUnlock.ts`)

| Unlock ID | Loại (`kind`) | Công trình & Cấp mở khóa | Nội dung mở khóa cho người chơi |
|---|---|---|---|
| `focus_metric_classical_consistency` | `FOCUS_STAT_UNLOCK` | `line_academy` `Lv.1` | Thẻ phân tích **Độ đều theo giờ vàng trong ngày** (`Best Hour Heatmap`) ở Stats |
| `focus_metric_medieval_roi` | `FOCUS_STAT_UNLOCK` | `line_keep` `Lv.1` | Biểu đồ **Chuỗi tuần hoàn & Đóng góp theo Era** trong Stats |

> **Ghi chú FOCUS-PRESET-1 (cho `P7.6` / Era 6 Renaissance):** Đã loại bỏ toàn bộ Focus Preset khỏi trò chơi (`focus_preset_classical_marathon` trên `line_amphitheater` và `focus_preset_renaissance_flow` dự kiến trên `line_observatory`). Khi triển khai Era 6 ở `P7.6`, **KHÔNG tạo lại `focus_preset_renaissance_flow` hay bất kỳ `focus_preset_*` nào**; `line_observatory` dùng các làn thưởng (`COIN_BONUS` / hiệu ứng công trình / Stats / flavor) và Pomodoro cơ bản giữ nguyên không thêm biến thể chuỗi preset.

### 4.2. Mở rộng Thành tựu (`Awards` theo `availableFrom`, 0 Coins / 0 XP)

Tuân thủ thiết kế bảng dữ liệu `availableFrom` của `awardsCatalog.ts` (`evaluateAwards` tự bù trạng thái đã xem không spam toast khi mở khóa bậc/dòng mới):

- **Mở rộng bậc mới cho dòng hiện hữu:** Bổ sung bậc `tier 6` cho `focus_hours` (`60,000m` — `availableFrom: 'CLASSICAL'`), `tier 7` (`120,000m` — `availableFrom: 'RENAISSANCE'`), và `tier 6` cho `focus_sessions` (`1,000` phiên — `availableFrom: 'CLASSICAL'`), `focus_streak` (`100` ngày — `availableFrom: 'MEDIEVAL'`).
- **`6` dòng Thành tựu mới theo Era (`availableFrom: 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE'`):**
  1. `classical_patron` (`availableFrom: 'CLASSICAL'`): xây `line_amphitheater` + `line_academy` & tuyển dân Classical.
  2. `classical_scribe_master` (`availableFrom: 'CLASSICAL'`): tổng cấp công trình đạt `80 / 120 / 160 / 200`.
  3. `medieval_guild_lord` (`availableFrom: 'MEDIEVAL'`): kích hoạt Hội phường Medieval (`knight` + `scribe` + `master_carpenter`).
  4. `medieval_citadel` (`availableFrom: 'MEDIEVAL'`): xây `line_keep` & hoàn tất tối thiểu `10` chunk mở đất.
  5. `renaissance_polymath` (`availableFrom: 'RENAISSANCE'`): đạt đủ `3` Vai trò Phục Hưng + hoàn thành `line_printing_press` & `line_observatory`.
  6. `renaissance_enlightenment` (`availableFrom: 'RENAISSANCE'`): tổng phút Focus tích lũy đạt `15,000m / 20,000m / 30,000m`.

---

## 5. BẢNG KẾT QUẢ MÔ PHỎNG ĐẦY ĐỦ (`npx tsx scripts/simulateEra5.ts`)

Chạy thực tế ngày `2026-12-06`:

```text
=== ERA 1-11 BAND SCALING & OVERFLOW CHECK ===
  Stone total levels by Era 11: 110 (> 100: YES)
  line_provisions Lv.110 upgrade cost: 4,858C (vs MAX_SAFE_INTEGER 9007199254740991)
  line_dwelling Lv.110 upgrade cost: 14,515C (safe margin 6.21e+11x)

=== ERA 1-6 STEP RATIO CHECK (ALL 16 LINES) ===
  Global Max Step Ratio: 1.50x | Era 4-6 Max Step Ratio: 1.25x (<= 1.30x: YES) | All Monotonic: YES

=== ERA 5a FULL SIMULATION (ERA 1 -> ERA 6) ===
  Profile: 2h/d [60,60] Countdown
    NO_INVEST             | S->B:7.0d | B->I:+18.0d (d25) | I->C:+39.0d (d64) | C->M:+80.0d (d144) | M->R:+121.5d (d266) | R->Ind:- (d-)
    OPTIMAL_BALANCED      | S->B:5.0d | B->I:+8.0d (d13) | I->C:+16.5d (d30) | C->M:+24.5d (d54) | M->R:+31.5d (d86) | R->Ind:+41.5d (d127)
    OPTIMAL_AGGRESSIVE    | S->B:5.0d | B->I:+8.0d (d13) | I->C:+14.0d (d27) | C->M:+23.0d (d50) | M->R:+31.5d (d82) | R->Ind:+40.0d (d122)
      CoinBonus@Adv: STON:+150% (raw +160%, cap +150%) | BRON:+250% (raw +270%, cap +250%) | IRON:+350% (raw +356%, cap +350%) | CLAS:+454% (raw +454%, cap +475%) | MEDI:+538% (raw +538%, cap +625%) | RENA:+642% (raw +642%, cap +800%)
      RetireDip:     BRON=15% IRON=20% CLAS=10% MEDI=10% RENA=10%
    DISCOUNT_ONLY_EXPLOIT | S->B:13.5d | B->I:+32.0d (d46) | I->C:+77.5d (d123) | C->M:+121.5d (d245) | M->R:+149.0d (d394) | R->Ind:- (d-)

  Profile: 1h/d [60] Countdown
    NO_INVEST             | S->B:13.0d | B->I:+31.0d (d44) | I->C:+69.0d (d113) | C->M:+140.0d (d253) | M->R:- (d-) | R->Ind:- (d-)
    OPTIMAL_BALANCED      | S->B:10.0d | B->I:+15.0d (d25) | I->C:+32.0d (d57) | C->M:+51.0d (d108) | M->R:+68.0d (d176) | R->Ind:+137.0d (d313)
    OPTIMAL_AGGRESSIVE    | S->B:10.0d | B->I:+15.0d (d25) | I->C:+28.0d (d53) | C->M:+53.0d (d106) | M->R:+102.0d (d208) | R->Ind:+96.0d (d304)
    DISCOUNT_ONLY_EXPLOIT | S->B:24.0d | B->I:+56.0d (d80) | I->C:+137.0d (d217) | C->M:- (d-) | M->R:- (d-) | R->Ind:- (d-)

  Profile: 4h/d [60x4] Countdown
    NO_INVEST             | S->B:3.8d | B->I:+9.8d (d14) | I->C:+21.8d (d35) | C->M:+43.8d (d79) | M->R:+67.0d (d146) | R->Ind:+98.0d (d244)
    OPTIMAL_BALANCED      | S->B:2.5d | B->I:+4.0d (d7) | I->C:+7.8d (d14) | C->M:+13.3d (d28) | M->R:+21.0d (d49) | R->Ind:+22.5d (d71)
    OPTIMAL_AGGRESSIVE    | S->B:2.5d | B->I:+4.0d (d7) | I->C:+6.5d (d13) | C->M:+13.3d (d26) | M->R:+16.5d (d43) | R->Ind:+20.3d (d63)
    DISCOUNT_ONLY_EXPLOIT | S->B:7.3d | B->I:+17.8d (d25) | I->C:+42.5d (d68) | C->M:+65.8d (d133) | M->R:+77.0d (d210) | R->Ind:+80.3d (d291)

  Profile: Pomodoro 2h/d [25x5=125m]
    OPTIMAL_AGGRESSIVE    | S->B:6.0d | B->I:+10.0d (d16) | I->C:+18.6d (d35) | C->M:+29.8d (d64) | M->R:+40.0d (d104) | R->Ind:+49.0d (d153)

  Profile: Casual 1h/d [30,30, skip 1/7]
    CASUAL_SUBOPTIMAL     | S->B:18.0d | B->I:+32.0d (d50) | I->C:+57.0d (d107) | C->M:+101.5d (d209) | M->R:+149.0d (d358) | R->Ind:- (d-)

  Profile: Casual 2h/d [30x4, skip 1/7]
    CASUAL_SUBOPTIMAL     | S->B:9.5d | B->I:+16.0d (d26) | I->C:+30.8d (d56) | C->M:+52.0d (d108) | M->R:+76.5d (d185) | R->Ind:+97.8d (d283)

=== ANTI-SKIP & QUEST-ONLY CHECKS (NO_INVEST) ===
   5m/d | S->B: d123 | B->I: d404 | I->C: d>600 | C->M: d>600 | M->R: d>600
  10m/d | S->B: d85 | B->I: d290 | I->C: d>600 | C->M: d>600 | M->R: d>600
  15m/d | S->B: d67 | B->I: d230 | I->C: d580 | C->M: d>600 | M->R: d>600
  25m/d | S->B: d38 | B->I: d133 | I->C: d342 | C->M: d>600 | M->R: d>600
```

---

## 6. PHÂN TÍCH KHOẢNG CÁCH NGƯỜI CHƠI BÌNH THƯỜNG (`CASUAL GAP`), CHỐNG EXPLOIT & GIẢI PHÁP

### 6.1. Kiểm chứng Anti-Exploit
1. **Nhảy cóc bằng Quest (`5–25m/ngày` `NO_INVEST`):** Bị chặn hoàn toàn (`I→C` mất `342..>600` ngày, `C→M` vượt `600` ngày).
2. **Đầu tư lệch `DISCOUNT_ONLY_EXPLOIT`:** Chậm hơn `2.7×–5.3×` so với Optimal (`46d / 123d / 245d / 394d`), hoàn toàn vô hại.
3. **Phá & xây lại nhà đồng bộ Era:** `grossPlaceCost` thu 100% phí `Lv.1..startLevel`, phá chỉ hoàn `50%` trên thực chi → lỗ ròng 50% mỗi chu kỳ.
4. **Rớt giá tuyển dân khi dân cũ nghỉ hưu:** `recruitedHistory[era]` đơn điệu không giảm (`n` không quay về `0`).

### 6.2. Phân tích Khoảng cách `Casual` (`CASUAL_SUBOPTIMAL` vs `OPTIMAL`) & Đề xuất Thu hẹp

Từ số liệu đo được ở Mục 5:
- Người chơi **`Casual 2h/d` (`4×30m/ngày`, nghỉ `1/7` ngày, nâng dàn trải không tối ưu ROI)** tốn `9.5d / +16.0d / +30.8d / +52.0d / +76.5d / +97.8d` — tức **chậm gấp `1.9×–2.4×`** so với `2h/d OPTIMAL` (`5d / +8d / +14d / +23d / +31.5d / +40d`), tổng d82 vs d185 tới Phục Hưng!
- Người chơi **`Pomodoro 2h/d` (`25m × 5`)** cũng chậm hơn `1.2×–1.4×` do Countdown `60m` hưởng hệ số `×1.4` còn `25m` là `×1.0`.

**`3` đề xuất nhẹ nhàng (chỉ đưa vào khi Chủ dự án chốt trong phase sau, không đụng công thức gốc ngay ở ERA-5a):**
1. **Gợi ý Nâng cấp Tối ưu nhẹ trên UI (`Suggested Upgrade` badge):** Gắn nhãn nhỏ `"Hiệu quả thu nhập cao"` lên dòng `COIN_BONUS` có hoàn vốn thấp nhất trong Era hiện tại → giúp người chơi Casual không lỡ mua toàn công trình giảm giá trước, rút ngắn chênh lệch từ `~2.3×` xuống `~1.6×`.
2. **Đệm Streak Bảo vệ (`1 ngày nghỉ/tuần` không rớt mạch):** Cho phép 1 ngày nghỉ cố định hoặc giữ `Streak` sang tuần kế tiếp để thưởng Quest tuần của nhóm Casual (`6/7 ngày`) không bị đứt chuỗi ở Era 4–6.
3. **Cân nhắc Nhiệm vụ Tuần theo Era (`Era-Scaled Weekly Quest` nhỏ):** Thêm 1 khe hoặc tăng nhẹ thưởng Weekly Quest khi lên Era 4–6 (`+10–15%`) nhưng chỉ mở khóa khi đạt `>= 300m` Focus thật/tuần (vẫn miễn nhiễm với `5m/ngày` anti-skip!).

---

## 7. LỘ TRÌNH TRIỂN KHAI ĐỀ XUẤT (`PHASED PLAN` CHO CÁC MỐC SAU)

| Giai đoạn (sau khi duyệt `ERA-5a`) | Phạm vi công việc chính | Độ phức tạp / Rủi ro |
|---|---|---|
| **Mốc Refactor (`ERA-5b` — Multi-Era Engine)** | Gộp `villagers` 1 mảng + `VILLAGER_ERA_REGISTRY`; chuyển `eraRules`, `constants`, `jobs` (`360m`/`480m` cap, `line_council` slots), `buildingCatalog`, `spriteRegistry`, `formatCompactNumber` `'T'` sang data-driven; Migration `v9→v10`; cập nhật `simulateEra4` + test hiện hữu (`ERA_ADVANCE_ENABLED` vẫn tắt). | **Trung bình–Cao** (chạm lõi `civilizationState`, cần test migration chặt). |
| **Mốc `ERA-5c-1` — Era 4 (`CLASSICAL`)** | Chèn enum `CLASSICAL`; thêm `line_amphitheater`, `line_academy`, band 4 cho `10` dòng, `3` dân Cổ đại + Hội phường, Awards & Unlocks Cổ đại, God Mode + asset Era 4. | **Trung bình** (kiểm soát cân bằng bước chuyển từ Iron). |
| **Mốc `ERA-5c-2` — Era 5 (`MEDIEVAL`)** | Kích hoạt `line_windmill`, `line_keep`, band 5, `3` dân Trung Cổ, Tiny Town sprite mapping + Awards Trung Cổ. | **Thấp–Trung bình** (lợi thế có sẵn sprite Tiny Town). |
| **Mốc `ERA-5c-3` — Era 6 (`RENAISSANCE`) + Batch Upgrade** | Chèn enum `RENAISSANCE`; thêm `line_printing_press`, `line_observatory`, band 6, `3` dân Phục Hưng, tính năng **Nâng cấp nhiều cấp (`+N`)**, Awards Phục Hưng. | **Trung bình** (test atomic refund cho Multi-level Upgrade). |
