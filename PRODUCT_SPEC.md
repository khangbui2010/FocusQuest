# Focus Quest — Product Specification

**Document Version:** 1.20.0-synced  
**Target Release:** MVP v1.0  
**Role:** Senior Product Architect & Product Manager  
**Status:** Formal Product Specification (Synced through Milestone 5B.5..ERA-3, QA Post-ERA-3, & **Milestone ERA-4b [`STAGGERED_240_420` Vòng đời Dân làng, Đặt mới `startLevel` theo Era, Retune `Bronze→Iron 5,500C+1,380m` & `60×1.24^n`, `line_dwelling crew=0`, Schema `v9`/`civ v4` — `ERA_ADVANCE_ENABLED = false` Mặc định OFF]**)  

---

## 1. Product Vision
**Focus Quest** là một Chrome Extension hỗ trợ học tập và làm việc sâu (Deep Work), biến nỗ lực duy trì sự tập trung hằng ngày thành một hành trình phiêu lưu thăng tiến (Gamified Journey).

Sản phẩm áp dụng triết lý **Positive Reinforcement (Khen thưởng tích cực)**:
- Tôn trọng từng phút nỗ lực thực tế của người dùng: Thời gian học thực tế luôn được ghi nhận vào thống kê, không bị xóa sổ.
- Ngăn chặn cám dỗ xao nhãng bằng cơ chế Allowlist nghiêm ngặt, tự động.
- Chuyển hóa thời gian tập trung hợp lệ thành tiền tệ (Focus Coins) và kinh nghiệm (XP) để tăng Level.

---

## 2. Problem Statement
1. **Cám dỗ vô thức (Digital Distraction Loop):** Phản xạ vô thức mở tab sang mạng xã hội, giải trí khi gặp bài khó. Bộ lọc Blacklist không thể ngăn chặn vì danh sách web giải trí là vô hạn.
2. **Cảm giác thất bại và bỏ cuộc (Guilt-driven Disengagement):** Các ứng dụng trừng phạt mất sạch tiến độ khi người dùng buộc phải dừng phiên làm nản lòng người học.
3. **Sự đơn điệu của Timer truyền thống:** Thiếu cảm giác thành tựu hữu hình dài hạn để duy trì thói quen bền vững.

---

## 3. Target Users & User Needs
- **Học sinh / Sinh viên:** Cần ôn thi, làm bài tập; cần môi trường web sạch và động lực tích lũy tiến trình mỗi ngày.
- **Lập trình viên / Tri thức trẻ:** Tự học chuyên ngành, cần làm việc sâu theo phiên 45–90 phút liên tục; cần tùy biến danh sách website tài liệu theo ngữ cảnh.
- **Người có xu hướng trì hoãn nhẹ / ADHD:** Cần cấu trúc rõ ràng, tính kỷ luật cao và dopamine lành mạnh qua thành quả Level/Coins sau mỗi phiên.

---

## 4. Core Gameplay Loop
```
  [BẮT ĐẦU PHIÊN TẬP TRUNG]
            │
            ▼
  [HOÀN THÀNH / TÍCH LŨY THỜI GIAN] 
  (Allowlist bảo vệ tuyệt đối)
            │
            ▼
  [NHẬN THƯỞNG: FOCUS COINS & XP]
  (Dựa trên thời gian hợp lệ + Multiplier)
            │
            ▼
  [THĂNG CẤP (LEVEL UP) & TÍCH LŨY TIỀN TỆ]
            │
            ▼
  [TỰ HÀO VỚI THỐNG KÊ NGÀY & TIẾP TỤC PHIÊN MỚI]
```

---

## 5. Hai Chế độ Tập trung (Official Rules)

### 5.1. Chế độ Countdown (Pomodoro / Target)
- **Thiết lập:** Người dùng chọn thời lượng mục tiêu trước khi bắt đầu (preset 15, 25, 45, 60 phút hoặc tùy chỉnh). Multiplier được xác định trước và khóa cố định trong suốt phiên.
- **Mức thưởng:** Base reward cao hơn Stopwatch (khen thưởng cho sự cam kết mục tiêu).
- **Điều kiện nhận thưởng:** Phải hoàn thành đủ 100% thời lượng mục tiêu đã chọn.
- **Xử lý Give Up & Gián đoạn:** Nếu bấm Give Up giữa chừng hoặc phiên bị gián đoạn, người dùng không nhận Focus Coins và XP của phiên đó. **Tuy nhiên**, thời gian tập trung thực tế đã trải qua vẫn được lưu đầy đủ vào bảng thống kê ngày.
- **Pause/Resume:** Hoàn toàn tách biệt với Give Up.

### 5.2. Chế độ Stopwatch (Open-ended / Flow)
- **Thiết lập:** Bắt đầu tự do không cần chọn trước thời gian kết thúc.
- **Mức thưởng:** Base reward thấp hơn Countdown (do tính linh hoạt cao).
- **Quy tắc ngưỡng 5 phút (Threshold Rule):**
  - **Dưới 5 phút (< 5 phút):** Không nhận Focus Coins và XP. Thời gian tập trung thực tế vẫn được ghi nhận vào thống kê ngày.
  - **Từ 5 phút trở lên (>= 5 phút):** Nhận thưởng cho **toàn bộ số phút tập trung hợp lệ thực tế (`actualFocusMinutes`)**. Multiplier được xác định tại thời điểm kết thúc, dựa trên **bảng Session Multiplier thống nhất** theo tổng thời lượng thực tế (ví dụ: 30 phút nhận ×1.2, 60 phút nhận ×1.4; không làm tròn về mốc 10 phút).
- **Không áp dụng quy tắc Give Up của Countdown cho Stopwatch.** Bấm kết thúc là hoàn thành phiên thành công.

### 5.3. Chế độ Pomodoro (Pomodoro Countdown & Pomodoro Stopwatch)
- **Pomodoro Countdown:** Multiplier được xác định và khóa cố định ngay từ khi bắt đầu dựa trên **tổng thời lượng Focus dự kiến của toàn bộ phiên** (`intervalsPerCycle × cycles × intervalDuration`). Áp dụng **All-or-Nothing**: phần thưởng chỉ được **quyết toán và cộng một lần duy nhất** vào ví/thống kê khi hoàn thành **100% toàn bộ các pha và chu kỳ dự kiến**. Trong lúc phiên đang chạy, con số hiển thị là **Thưởng dự kiến** (`Projected Reward`) kèm ghi chú điều kiện hoàn thành đủ 100%. Nếu **Give Up** hoặc bị **gián đoạn (`INTERRUPTED`)** trước khi hoàn thành hết toàn bộ các pha và chu kỳ, phiên nhận **0 Coins và 0 XP** (dù đã xong một phần số pha); màn hình kết thúc hiển thị `+0` Coin / `+0` XP và giải thích rõ chưa hoàn thành tất cả các pha và chu kỳ, đồng thời vẫn lưu số phút tập trung hợp lệ thực tế vào thống kê ngày (`fq_daily_stats`).
- **Pomodoro Stopwatch:**
  - **Quy tắc Thưởng (Reward Rule):** Thưởng Focus Coins và XP được tính **độc quyền trên các focus intervals đã hoàn thành trọn vẹn 100%** (`T = completedIntervals × intervalDuration`). Nếu người dùng kết thúc khi chưa hoàn thành trọn vẹn interval đầu tiên (`N = 0`), phiên nhận 0 Coins và 0 XP. Khi dừng giữa chừng trong một interval đang diễn ra, interval đó không được tính vào thưởng.
  - **Quy tắc Thống kê Ngày (Daily Stats Rule):** Daily Stats ghi nhận **toàn bộ số phút tập trung thực tế (`actualFocusMinutes`)**, bao gồm cả số phút của focus interval đang dang dở (ví dụ: hoàn thành 1 interval 25 phút và tập trung thêm 15 phút ở interval thứ 2 rồi kết thúc -> nhận thưởng 25 phút, nhưng thống kê ngày ghi nhận 40 phút).

---

## 6. Cấu hình Kinh tế & Quy tắc Multiplier (Canonical Economic Config)

### 6.1. Tham số Cơ sở Ban đầu
- **Countdown & Pomodoro Countdown Base:** 1.5 Coins/phút và 5.0 XP/phút.
- **Stopwatch & Pomodoro Stopwatch Base:** 1.0 Coin/phút và 3.0 XP/phút.
- **Ngưỡng nhận thưởng Stopwatch:** Tối thiểu 5 phút.

### 6.2. Multiplier Tiers (Bảng Session Multiplier Thống nhất)
Áp dụng nhất quán cho cả Countdown, Stopwatch, Pomodoro Countdown và Pomodoro Stopwatch:

| Focus duration | Multiplier |
|---|---:|
| Dưới 30 min (< 30 min) | ×1.0 |
| 30–59 min | ×1.2 |
| 60–89 min | ×1.4 |
| 90–119 min | ×1.6 |
| 120–149 min | ×1.8 |
| 150–179 min | ×2.0 |
| Từ 180 min trở lên (180, 200, 240, 300+ min) | ×2.5 |

*Ghi chú: Mốc 180 phút trở lên có hệ số ×2.5 (không phải ×2.2). Mọi mốc thời lượng từ 180 phút trở lên (180m, 200m, 240m, 300m+) đều được áp dụng mức trần ×2.5.*

### 6.3. Additive CoinBonus & XP Independence
- **CoinBonus Cộng dồn (Additive) & `12` Làn Hiệu ứng Hợp nhất (`Milestone ERA-3`):** Tổng hiệu ứng `COIN_BONUS` từ dòng công trình kinh tế (`line_provisions`, tối đa `4/4/4` không nhân giá theo slot) cùng buff dân làng Stone (**`Crafter`** `+5%/người` trần `+40%`, **`Complete Tribe`** `+10%`), dân làng Bronze (**`Merchant`** `+5%/người` trần `+20%`, **`Bronze Guild`** `+10%`), và dân làng Iron (**`Broker`** `+5%/người` trần `+20%`, **`Iron Guild`** `+10%`) mang lại bonus cộng dồn dạng tỷ lệ `B = tổng rate`, bị giới hạn theo trần toàn cục của Era (`getEraCoinBonusCap(era)`: **`+150%`** cho `STONE_AGE`, **`+250%`** cho `BRONZE_AGE`, **`+350%`** cho `IRON_AGE+`; mọi phần vượt trần thô ở Bronze/Iron đều bị kẹp và UI hiển thị cảnh báo rõ), nhân vào số tiền thưởng cơ sở sau multiplier:
  `Coins = T × R_c × M(T) × (1 + B)`
  Trong đó:
  - `T`: Thời lượng tập trung hợp lệ tính thưởng (phút).
  - `R_c`: Base rate Coins/phút (1.5 cho Countdown / Pomodoro Countdown, 1.0 cho Stopwatch / Pomodoro Stopwatch).
  - `M(T)`: Session Multiplier theo bảng tiers.
  - `B`: Tổng CoinBonus cộng dồn từ các công trình văn minh đang hoạt động (`B >= 0`).
- **XP Độc lập Tuyệt đối:** XP không chịu bất kỳ ảnh hưởng nào từ CoinBonus của Civilization, bảo đảm thăng cấp Level phản ánh trung thực nỗ lực Focus:
  `XP = T × R_x × M(T)`
  Trong đó `R_x` là Base rate XP/phút (5.0 cho Countdown / Pomodoro Countdown, 3.0 cho Stopwatch / Pomodoro Stopwatch).
- **Độ chính xác Số học (IEEE-754 Precision) & Chuẩn Hiển thị Số (`UX-4` + `ERA-3`):**
  - **Trong storage và tính toán lõi (`RewardEngine`, `Economy`, `DailyStats`, `SessionCoordinator`):** Số dư Focus Coins, XP và lịch sử thưởng được tính và lưu theo độ chính xác IEEE-754 đầy đủ (ví dụ `+7.875` Coin từ Countdown 5 phút có công trình `+5%`), **tuyệt đối không** làm tròn non hoặc cắt tỉa trước khi cộng dồn vào ví hay thống kê ngày.
  - **Tại ranh giới hiển thị UI & Thông báo hệ thống (`formatRewardAmount` & `formatCompactCoins`):** Mọi giá trị số Coin, XP, % bonus sử dụng helper chuẩn hóa **làm tròn thập phân half-up tối đa 2 chữ số thập phân** (`7.875` → `7.88`, `63.375` → `63.38`, `1.005` → `1.01`), bỏ `.0`/số `0` vô nghĩa ở cuối, luôn dùng dấu `.` và không bao giờ hiện `-0`, `NaN` hay `Infinity`; đồng thời từ **ERA-3**, mọi số Coins và giá công trình `>= 10,000` được rút gọn chuẩn xác qua `formatCompactCoins` / `formatCompactNumber` (`K / M / B`).
  - **Đồng bộ Một Nguồn Chân Lý (`getSessionRewardPreview`):** Cả 4 màn hình Setup (`IDLE`), Running/Paused, Finish Confirm Modal và Outcome (`COMPLETED` / `ABANDONED` / `INTERRUPTED`) cùng đọc từ hàm preview thuần `getSessionRewardPreview` dùng chung công thức với `RewardEngine` và `SessionCoordinator` (áp dụng đúng `CoinBonus` đang hoạt động, ngưỡng `< 5 phút` của Stopwatch, và quy tắc All-or-Nothing của Pomodoro Countdown). Khi xây hoặc gỡ công trình văn minh trong lúc phiên đang chạy, `CoinBonus` hiển thị ở màn đang chạy đồng bộ theo trạng thái mới nhất khớp với số tiền sẽ quyết toán khi hoàn thành.

### 6.4. Công thức Cấp độ (Level Progression)
- Để thăng từ Level `N` lên Level `N + 1`, người chơi cần `N × 100` XP riêng cho cấp đó:
  - Level 1 → Level 2: Cần 100 XP (Tổng tích lũy: 100 XP).
  - Level 2 → Level 3: Cần 200 XP (Tổng tích lũy: 300 XP).
  - Level 3 → Level 4: Cần 300 XP (Tổng tích lũy: 600 XP).
  - Level 4 → Level 5: Cần 400 XP (Tổng tích lũy: 1000 XP).
  - Tổng XP tích lũy đạt Level `L`: `((L - 1) × L / 2) × 100`.

---

## 7. Civilization Metagame & 8 Kỷ nguyên Lịch sử
- **8 Kỷ nguyên Lịch sử (`CivilizationEra`):**
  1. `STONE_AGE` (Thời tiền sử / Đồ đá)
  2. `BRONZE_AGE` (Thời kỳ đồ đồng)
  3. `IRON_AGE` (Thời kỳ đồ sắt)
  4. `MEDIEVAL` (Thời kỳ trung cổ)
  5. `EARLY_MODERN` (Thời kỳ cận đại)
  6. `MODERN` (Thời kỳ hiện đại)
  7. `FUTURISTIC` (Thời kỳ tương lai)
  8. `INTERPLANETARY` (Liên hành tinh)
- **Nguyên tắc Cốt lõi:**
  - **Zero Passive Income:** Không có sản xuất thụ động, không có idle production. Coins chỉ được tạo ra khi người dùng hoàn thành phiên Focus thực tế.
  - **Lưới bản đồ & Mở rộng đất (`Milestone 5E-1`):** Khởi đầu `8 × 8` ô (`64` ô, gồm 4 chunks `4 × 4`). Người chơi mở rộng từng chunk `4 × 4` (`+16` ô) liền kề biên giới theo danh sách ô khả dụng động (`getAvailableExpansionSlots`), hỗ trợ tọa độ âm. Từ **Milestone 5E-1**, chi phí mở rộng đất chuyển sang **cấp số cộng bậc thang**: `cost(1) = 30`, `cost(k) = 30 + Σ_{j=1}^{k-1} (10 + 5 × ⌊(j - 1) / 5⌋)` (`30, 40, 50, 60, 70, 80, 95, 110, ...`; `k = 20` là `355`), yêu cầu `Player Level >= k + 2` (`Lv. 3, 4, 5, ...`) và cần đội **`2` dân làng + `60` phút Focus** dọn rừng (`EXPAND_LAND` tạo job `expand` tại ô `origin` cho tới khi hoàn thành).
  - **Cảnh quan & Rừng (Lớp hiển thị UI thuần):** Vùng đất đã mở hiển thị cỏ, mảng đất, đá rêu, mầm/nấm và bụi thưa; vùng chưa mở xung quanh hiển thị rừng tối (`40%` lớp phủ tối) với các cụm tán lá `2×2`, chữ thập `3×3`, cây `1×2` và `1×1` sinh xác định theo chunk `4×4`, kèm animation rìu chém rừng + rung nhẹ sau khi job mở đất hoàn thành. Cảnh quan không lưu dữ liệu game và không chặn đặt công trình.
  - **Hệ thống `10` Dòng Công trình Thống nhất, Đa hiệu ứng & Band theo Era (`Milestone ERA-3`, `docs/design_unified_buildings.md`, Hướng A):**
    - Thay vì tách công trình rời rạc giữa các Era gây trùng `COIN_BONUS`, toàn bộ bản đồ hợp nhất thành **`10` dòng công trình** (`21` công trình tối đa / **`96` ô**, tổng chi phí đầu tư thô `ALL_GROSS = 20,381C`) với **footprint cố định** xuyên suốt các Era (không va chạm khi nâng cấp đổi Band):
      1. `line_provisions` (`2×2`, mở Stone, `lim 4/4/4`, `maxLv 5/10/15`, `8C/×1.24`, không nhân giá slot): `*COIN_BONUS` (`+116%/cụm` ở `Lv.15`, thô `4× = +142%/+298%/+464%`, bị kẹp bởi trần Era `+150/+250/+350%` kèm cảnh báo UI).
      2. `line_dwelling` (`3×3`, mở Stone, `lim 1/1/1`, `maxLv 5/10/15`, `12C/×1.32`): `*VILLAGER_CAPACITY` (`+2` dân/cấp, tối đa `30` dân tuyển + `1` Founder = `31` thợ; `focus_preset_cave_retreat` tại `Lv.1`).
      3. `line_wisdom` (`2×2`, mở Stone, `lim 2/2/2`, `maxLv 5/10/15`, `22C/×1.24`): `*UPGRADE_COST_DISCOUNT` + `UPGRADE_TIME_REDUCTION` + mở thẻ thống kê (`Focus Streak` từ `Lv.1`, `Era Focus Productivity` từ `Lv.6`, `Iron Focus Mastery` từ `Lv.11`).
      4. `line_hearth` (`1×1`, mở Stone, `lim 3/3/3`, `maxLv 5/10/15`, `2C/×1.04`, `0s` tức thì): `*BUILD_COST_DISCOUNT` + `BUILD_TIME_REDUCTION`.
      5. `line_monument` (`1×1`, mở Stone, `lim 3/3/3`, `maxLv 5/10/15`, `10C/×1.18`): `*BUILD_TIME_REDUCTION` + `EXPAND_TIME_REDUCTION`.
      6. `line_survey` (`2×3`, mở Bronze, `lim 0/2/2`, `maxLv 0/5/10`, `25C/×1.12`): `*RECRUIT_COST_DISCOUNT` + `LAND_COST_DISCOUNT` + `EXPAND_TIME_REDUCTION`.
      7. `line_workshop` (`3×2`, mở Bronze, `lim 0/2/2`, `maxLv 0/5/10`, `55C/×1.22`): `*UPGRADE_TIME_REDUCTION` + `UPGRADE_COST_DISCOUNT` + `BUILD_TIME_REDUCTION`.
      8. `line_council` (`4×3`, mở Bronze, `lim 0/1/1`, `maxLv 0/1/2`, `180C/×1.24`): `*ACTIVE_JOB_SLOTS` (`+1`/cấp, nâng tổng khe việc từ **`4 → 5` (Lv.1) → `6` (Lv.2)**) + mở preset tập trung (`Lv.1` 75m; `Lv.2` 60/90/120m).
      9. `line_aqueduct` (`3×2`, mở Iron, `lim 0/0/2`, `maxLv 0/0/5`, `160C/×1.32`): `*ALL_JOB_TIME_REDUCTION` (giảm tối đa `-15%` mọi việc, đẩy trần giảm thời gian Iron từ `40% → 50%` trên sàn `60s`) + `LAND_COST_DISCOUNT`.
      10. `line_guildhouse` (`3×3`, mở Iron, `lim 0/0/1`, `maxLv 0/0/5`, `130C/×1.20`): `*IRON_HEAVY_UPGRADE_DISCOUNT` (áp dụng riêng cho nâng cấp `Lv.11..15` với trần kết hợp `50%`) + `RECRUIT_COST_DISCOUNT`.
    - **Thiết kế sẵn sàng Đa Era (`EraBandSpec`):** Mỗi dòng mô tả bằng danh sách dải theo Era (`era`, `bandStartLevel`, `bandMaxLevel`, `upgradeCostMultiplier`, `effects`), và mọi hàm tính giá/thời gian/hiệu ứng nhận tham số `(bandEra, levelInBand)` để mở rộng lên các Era tiếp theo mà không hardcode một hàm mũ toàn cục.
    - **Trần kết hợp `O4` (`12` làn) & Sàn `60s`:** Kết hợp buff công trình và buff dân làng bị kẹp dưới trần làn công trình & trần kết hợp (`COIN_BONUS 150/250/350%`, `UPGRADE_COST 25%/45%` hoặc `50%` ở Iron Heavy, `BUILD_COST 20%/35%`, `LAND_COST 25%/45%`, `RECRUIT_COST 20%/35%`, `BUILD/UPGRADE/EXPAND_TIME 25%/40%` và `50%` khi có `ALL_JOB_TIME_REDUCTION 15%`), thời gian tối thiểu mỗi job `MIN_CONSTRUCTION_DURATION_SECONDS = 60s` (trừ `line_hearth` `place = 0s`).
    - **Đặt mới Công trình Đồng bộ Era (`Milestone ERA-4b`):** Đặt mới một dòng công trình ở Era `E` sẽ khởi tạo trực tiếp tại `startLevel = band.minLevel` (`Lv.6` ở Bronze / `Lv.11` ở Iron cho dòng Stone; `Lv.6` ở Iron cho dòng Bronze; `Lv.2` cho `line_council` ở Iron), tính `grossPlaceCost` = tổng phí cộng dồn `Lv.1..startLevel` (`0` exploit phá-xây), thời gian thi công = `75%` tổng thời gian cộng dồn (trừ `line_hearth` `0s`), và hoàn tiền phá dỡ `50%` trên tổng Coins thực chi. Riêng `line_dwelling` giữ **`crew = 0`** cho cả đặt mới lẫn nâng cấp `Lv.1..14` để chống softlock `Pop = 0`.
    - **Migration bảo toàn `v7 → v8 → v9` (`CURRENT_SCHEMA_VERSION = 9`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 4`):** `v8` hợp nhất công trình cũ (`foraging_post + food_cache → line_provisions 2×2`, `study_cave + bronze_longhouse + iron_hall → line_dwelling`, v.v.), giải quyết va chạm footprint (`4×2 → 3×3`), cắt giữ tối đa `4` căn `line_provisions` và hoàn tiền **100%** theo tính lũy đẳng; `v9` khởi tạo `recruitedHistory` đơn điệu và `retiredVillagers` bảo toàn dân cũ.
  - **Luật chuyển Era giản lược & Retune (`Milestone ERA-3c → ERA-4b`, công tắc `ERA_ADVANCE_ENABLED = false` mặc định OFF):** Chốt **Phương án A** (`entryFloor = 1`, bảo toàn cấp công trình thực tế, hỗ trợ `"Đường lui"` an toàn) với đúng **2 điều kiện** mỗi lần lên Era:
    1. `STONE_AGE → BRONZE_AGE`: **2,200 Coins** + **480 phút tập trung hoàn tất** (`buildingRequirements = []`, `villagerRequirements = []`).
    2. `BRONZE_AGE → IRON_AGE`: **5,500 Coins** + **1,380 phút tập trung hoàn tất** *(retuned ở `ERA-4b` từ `12,000C + 2,100m` để đạt nhịp `5d / 8d / 14d` @ `2h/ngày`)*.
  - **3 Bể Dân làng & Vòng đời `STAGGERED_240_420` trên `line_dwelling` (`ERA-4b`):** Stone (`crafter`, `elder`, `woodworker`; `25×1.35^n`), Bronze (`smith`, `merchant`, `mason`; `60×1.24^n`, tổng `1,897C`), Iron (`metallurgist`, `broker`, `architect`; `100×1.20^n`, tổng `2,596C`). Khi lên Era mới, toàn bộ dân Era cũ (Founder nghỉ hưu cuối cùng, chốt `founderRetired: true`) bước vào khu **Elder Quarters** với thời hạn ân hạn `graceStartedAtFocusMinutes + 240 + min(10, idx) × 20` **phút Focus hoàn tất**, không chiếm chỗ `line_dwelling` Era mới, tự rời bản đồ qua animation walk-off khi chạm ngưỡng và ghi lịch sử `recruitedHistory` đơn điệu để giá tuyển không giảm. Tuyển dân Era cũ sau khi đã qua Era bị khóa (`CIV_STONE_VILLAGER_ERA_LOCKED` / `CIV_BRONZE_VILLAGER_ERA_LOCKED`), các công trình khác hoàn `50%` Coins thực đầu tư (`BUILDING_DEMOLISH_REFUND_RATE = 0.5`).

---

## 8. Quy tắc Tạm dừng (Pause Rule)
- **Số lần tối đa:** 2 lần trong một phiên tập trung.
- **Thời lượng tối đa mỗi lần:** 5 phút (300.000 ms).
- **Quy tắc thời gian:** Thời gian Pause **không được tính** vào thời gian tập trung thực tế hay thời gian tính thưởng.
- **Tự động tiếp tục (Auto-Resume):** Khi hết 5 phút Pause, phiên tập trung tự động chuyển về trạng thái tiếp tục chạy (`Running`).

---

## 9. Xử lý Gián đoạn & Tắt Trình duyệt Đột ngột (Approved Decision)
- **Phương án A:** Ghi nhận thời gian tập trung hợp lệ thực tế trước khi tắt dựa trên mốc `startedAt`, thời gian pause và `lastHeartbeatAt` (`lastCheckpointAt`), sau đó đóng phiên bị gián đoạn (`INTERRUPTED`).
- **Countdown & Pomodoro Countdown gián đoạn:** Không tính là hoàn thành, **nhận 0 Coins và 0 XP** (kể cả khi Pomodoro Countdown đã hoàn thành một phần số pha trước khi gián đoạn). Số phút tập trung hợp lệ thực tế đã học vẫn được lưu vào thống kê ngày.
- **Stopwatch gián đoạn:** Khi bị gián đoạn bởi tắt trình duyệt hoặc tắt/tải lại extension, nhận **0 Coins và 0 XP**; số phút tập trung hợp lệ thực tế được ghi nhận vào thống kê ngày (`isAbandoned = true`).
- **Pomodoro Stopwatch gián đoạn:** Khi đóng/mở lại trình duyệt (`BROWSER_CLOSED`), bảo toàn và trao thưởng cho các focus intervals đã hoàn thành trọn vẹn (`completedFocusCount >= 1`), không thưởng cho interval đang dở dang và ghi toàn bộ số phút hợp lệ vào thống kê ngày; nếu bị tắt/tải lại extension (`EXTENSION_DISABLED` / `EXTENSION_RELOADED`), nhận 0 Coins và 0 XP (khớp đồng bộ với màn hình kết thúc trên `TimerView` via `getSessionRewardPreview` hiển thị `+0` và thông báo hủy thưởng) nhưng vẫn ghi nhận số phút tập trung hợp lệ.
- **Chống thưởng trùng:** Đánh dấu `rewardProcessed = true` ngay khi khôi phục để bảo đảm tính idempotency tuyệt đối.

---

## 10. Focus Profiles & Allowlist Management (CRUD Domain Rules)
- Người dùng có toàn quyền:
  1. Tạo Profile mới (tên hợp lệ 1-50 ký tự, không rỗng, không trùng tên).
  2. Đổi tên Profile (giữ nguyên ID ổn định và danh sách domain).
  3. Thêm domain vào allowlist của Profile (chuẩn hóa hostname, chống trùng lặp, từ chối wildcard nguy hiểm).
  4. Xóa domain khỏi allowlist của Profile (chỉ xóa đúng domain của Profile đó, không ảnh hưởng Profile khác).
  5. Cập nhật toàn bộ allowlist của Profile.
  6. Xóa Profile:
     - Nếu xóa Profile đang hoạt động (Active): chuyển sang Profile thay thế được chỉ định, hoặc tự động fallback sang Profile còn lại.
     - Từ chối xóa nếu chỉ còn 1 Profile duy nhất trong hệ thống.
  7. Chọn Active Profile: Chỉ cho phép chọn Profile thực sự tồn tại.
- **Hai Profile mẫu ban đầu:**
  - `Study & Research`
  - `Deep Work / Coding`
  - **Quy tắc bắt buộc:** Hai Profile này được khởi tạo với **Allowlist hoàn toàn rỗng `[]`**.
  - Không tự động kích hoạt bất kỳ domain mặc định nào. Mọi domain đều do người dùng tự nhập và tùy biến.
- **Allowlist-only:** Trong suốt phiên tập trung, chỉ các website nằm trong Allowlist của Profile đang kích hoạt mới được phép truy cập. Mọi website khác mặc định bị chặn.
- **Không có nút mở khóa tùy ý:** Màn hình chặn kiên quyết không cung cấp nút mở khóa tạm thời trong phiên.

---

## 11. Thông báo Khi Hoàn thành & Hiệu ứng Âm thanh (Notification & Sound Rules)
- **Kênh thông báo hệ thống (Bilingual EN/VI — 7 nhánh):** Sử dụng **Chrome Notification** hệ thống cho mốc hoàn thành `COUNTDOWN`, `STOPWATCH` (`>= 5` phút), `POMODORO_COUNTDOWN` 100%, chuyển sang `SHORT_BREAK` / `LONG_BREAK`, hết giờ nghỉ quay lại Focus (`BREAK_ENDED`), và nghỉ/kết thúc `POMODORO_STOPWATCH`; định dạng số Coin/XP qua `formatSessionNotificationContent` (half-up tối đa 2 chữ số thập phân), tự động chọn ngôn ngữ theo `settings.language` hoặc locale trình duyệt và tôn trọng `settings.notificationsEnabled`.
- **Hiệu ứng âm thanh (Web Audio API):**
  - Sử dụng Web Audio API (bộ dao động tổng hợp âm thanh không phụ thuộc file ngoài) để phát tiếng chuông báo khi bắt đầu phiên Focus hoặc khi chuyển sang Break (bật/tắt qua `chimeEnabled`, mặc định bật).
  - Âm thanh chỉ phát khi cửa sổ popup của extension đang mở.
  - **Xử lý lỗi âm thanh:** Nếu AudioContext không khả dụng, bị chặn bởi autoplay policy hoặc gặp lỗi thiết bị, lỗi chỉ được bỏ qua êm (graceful fallback) và **tuyệt đối không làm sai lệch** trạng thái phiên, chu kỳ Pomodoro hay phần thưởng của người dùng.
- **Xử lý sự cố quyền thông báo:** Nếu người dùng từ chối quyền hoặc Chrome Notification bị lỗi, sự cố này chỉ được ghi log và **tuyệt đối không làm sai lệch** trạng thái hoàn thành hay phần thưởng của phiên.

---

## 12. Phong cách & Kiến trúc Giao diện (UI Architecture)
- **Công nghệ UI:** **React 19 + Tailwind CSS 4** cho Popup (`index.html`), Blocked Page (`blocked.html` + module `blocked.js` tuân thủ CSP MV3) và Chrome `_locales` (`en`, `vi`).
- **Điều hướng & Song ngữ:** Thanh điều hướng đáy 5 tab cố định (`Quests | Focus | Map | Awards | Stats`), mặc định mở màn hình bản đồ `Map` ở giữa; song ngữ 100% EN/VI trên UI (**`1,063`** khóa parity), **`150`** mã lỗi có cấu trúc (`AppError` / `errorTranslator.ts`), `RewardHelpModal` đọc động công thức/`12` làn & trần kết hợp `O4`/buff dân làng Stone, Bronze & Iron/settlement/precision/đặt mới `startLevel`/vòng đời `STAGGERED_240_420`, `EraAdvanceModal` (mở từ badge Era trên `CivilizationHeader` với `2` điều kiện giản lược + lưu ý ân hạn dân cũ), `BuildingCatalogPanel` & `BuildingDetailsModal` (huy hiệu `*Primary`/`Secondary`, `startLevel`, khu Elder Quarters, cảnh báo kẹp trần `O4`, tab xem trước 3 `SkinBand`, số gọn `K/M/B`), thông báo Chrome, và trang chặn `blocked.html`. Toàn bộ 5 tab (`Quests`, `Focus`, `Map`, `Awards`, `Stats`) hoạt động đầy đủ không còn màn giữ chỗ `"Coming soon"`.
- **Ranh giới:** UI là view/controller mỏng; **tuyệt đối không trực tiếp quyết định thời gian tập trung chính thức hoặc tự trao Coins/XP**.

---

## 13. Hệ thống Nhiệm vụ Hàng ngày & Hàng tuần (Quest Pool — Stages 2b, 5c, 6–7 & Milestone 5D-1)
> **Trạng thái tích hợp:** Nền tảng **Milestone 5B.5** (domain thuần `src/core/quests/`, `QuestCoordinator`, `QuestView`, badge `Navbar`) đã được nâng cấp ở **Milestone 5D-1 (`Quest Pool`, `CURRENT_QUEST_STATE_VERSION = 2` tại schema v5; hiện repo dùng `CURRENT_SCHEMA_VERSION = 7` với `v7_awardsSchema.ts` cho 5D-2)** để mỗi kỳ (`00:00` Daily / `00:00` Thứ Hai Weekly) chọn ngẫu nhiên xác định 1 nhiệm vụ mỗi khe từ pool `19` nhiệm vụ trong khi **giữ nguyên bất biến 100% trần thưởng (`40C·100XP` Daily / `150C·370XP` Weekly)**. Phần thưởng khi Claim chỉ cộng phẳng Coins/XP vào `ECONOMY` (dùng đúng `calculatePlayerLevel`, **không ghi vào `fq_daily_stats`**). **Giai đoạn `5C-2` (Bronze Age):** thiết kế `5C-2b` (`docs/BRONZE_AGE_DESIGN.md`), engine & UI chuyển Era `5C-2a`, **`10` công trình Bronze Age (`5C-2c-1`)**, **`3` vai trò dân làng Bronze Age (`5C-2c-2`: `smith`, `merchant`, `mason`)**, và **kiểm chứng E2E + công cụ xem thử Web Preview + rà soát toàn bộ bất biến Milestone 5C (`5C-2c-3`)** đều đã hoàn tất trong khi **`ERA_ADVANCE_ENABLED = false` vẫn giữ TẮT** chờ nghiệm thu cuối cùng.

- **Cơ chế 3 Khe & Quest Pool Hàng ngày (Daily Pool — `9` nhiệm vụ, Cap cố định `40 Coins · 100 XP / ngày`):**
  - **Khe A — Khởi động (`10 Coins · 25 XP`):**
    1. `daily_first_spark` (*First Spark*): Hoàn thành `1` phiên Focus hợp lệ (giữ legacy).
    2. `daily_warm_up` (*Warm Up*): Hoàn thành `1` phiên Focus `>= 25` phút.
    3. `daily_quick_start` (*Quick Start*): Tích lũy `25` phút Focus trong ngày.
  - **Khe B — Nhịp độ (`15 Coins · 35 XP`):**
    1. `daily_steady_rhythm` (*Steady Rhythm*): Tích lũy `60` phút Focus trong ngày (giữ legacy).
    2. `daily_forty_five` (*Solid Block*): Tích lũy `45` phút Focus trong ngày.
    3. `daily_deep_hour` (*Full Hour*): Hoàn thành `1` phiên Focus `>= 60` phút *(thay cho đề xuất `2×30m` để bảo đảm hồ sơ `1×60m`/ngày hoàn thành được 100% Khe A & B)*.
  - **Khe C — Thử thách (`15 Coins · 40 XP`):**
    1. `daily_double_tap` (*Double Tap*): Hoàn thành `2` phiên Focus hợp lệ trong ngày (giữ legacy).
    2. `daily_deep_dive` (*Deep Dive*): Hoàn thành `1` phiên Focus `>= 45` phút.
    3. `daily_pomodoro_pair` (*Pomodoro Pair*): Hoàn thành `>= 2` chu kỳ Focus của chế độ Pomodoro trong ngày (`POMODORO_FOCUS_INTERVALS`; **không** đếm interval dở dang của Pomodoro Stopwatch).
- **Cơ chế 3 Khe & Quest Pool Hàng tuần (Weekly Pool — `10` nhiệm vụ, Cap cố định `150 Coins · 370 XP / tuần`):**
  - **Khe A — Đều đặn (`50 Coins · 120 XP`):**
    1. `weekly_habit_builder` (*Habit Builder*): Tập trung trên `4` ngày phân biệt trong tuần (giữ legacy).
    2. `weekly_five_days` (*Five-Day Streak*): Tập trung trên `5` ngày phân biệt trong tuần.
    3. `weekly_three_days` (*Steady Trio*): Đạt tối thiểu `25` phút Focus mỗi ngày trên `3` ngày phân biệt trong tuần (`minDailyMinutes: 25`, theo dõi qua `weeklyDailyMinutes`).
  - **Khe B — Chiều sâu (`60 Coins · 150 XP`):**
    1. `weekly_deep_diver` (*Deep Diver*): Hoàn thành `3` phiên sâu `>= 45` phút (giữ legacy).
    2. `weekly_two_long_60` (*Long-Form Pairs*): Hoàn thành `2` phiên dài `>= 60` phút.
    3. `weekly_five_half_hour` (*Five Blocks*): Hoàn thành `5` phiên `>= 30` phút.
  - **Khe C — Khối lượng (`40 Coins · 100 XP`):**
    1. `weekly_tenacity_10` (*Weekly Tenacity*): Hoàn thành `10` phiên Focus hợp lệ (giữ legacy; gắn nhãn `difficulty: 'hard'` — hồ sơ `1×60m/ngày` đạt tối đa 7 phiên/tuần).
    2. `weekly_six_sessions` (*Steady Six*): Hoàn thành `6` phiên Focus hợp lệ (`standard`).
    3. `weekly_seven_sessions` (*Full-Week Seven*): Hoàn thành `7` phiên Focus hợp lệ (`standard`).
    4. `weekly_three_hundred_minutes` (*300-Minute Mark*): Tích lũy `300` phút Focus trong tuần (`standard`).
- **Quy tắc Chọn ngẫu nhiên, Chống Reroll & Bảo vệ Kinh tế (`5D-1`):**
  - **Xác định theo Seed & Chống lặp liên tiếp:** `selectQuestsForPeriod(period, periodKey, salt, previousSelection)` dùng hàm băm FNV-1a + Murmur3 thuần (`hashQuestSeed`, `0` lời gọi `Date.now()` / `Math.random()`) trên `(salt, period, periodKey, slot)` để chọn đúng 1 nhiệm vụ mỗi khe và loại nhiệm vụ kỳ trước nếu khe có `>= 2` lựa chọn. Không đổi/reroll giữa kỳ khi Service Worker khởi động lại hoặc đồng hồ lùi, **không có nút Reroll cho người dùng**, và không dùng nhiệm vụ theo khung giờ trong ngày hay lịch sử web.
  - **Migration Schema v4 → v5 (`v5_questPoolSchema.ts`):** Sinh `salt` cho người dùng nâng cấp, giữ nguyên nguyên vẹn bộ 3+3 nhiệm vụ legacy đang chạy dở giữa ngày/tuần (tiến độ, claim, ledger, streak) và bắt đầu xoay sang Quest Pool ở lần rollover `00:00` / Thứ Hai tiếp theo.
  - **Thưởng cố định (Flat Rewards) & Manual Claim:** Thưởng Quest không nhân với Session Multiplier hay Civilization `CoinBonus`; người dùng bấm nhận thủ công và phần thưởng chưa nhận sẽ hết hạn khi rollover qua `00:00` (Daily) hoặc `00:00` Thứ Hai (Weekly).
  - **All-or-Nothing Session Eligibility (`toQuestOutcomeDelta`):** Chỉ phiên `COMPLETED` mới cộng tiến độ Quest (Countdown / Pomodoro Countdown Give Up hoặc `INTERRUPTED` = `0`; Stopwatch `< 5 phút` hoặc `INTERRUPTED` = `0`; Pomodoro Stopwatch chỉ tính `completedFocusCount` đã xong trọn vẹn và `completedFocusCount × intervalDuration`, **không** cộng interval đang dở dang).
  - **Streak & Chống tua đồng hồ (Anti-Clock-Rollback):** Chuỗi ngày tập trung (`currentDays`, `longestDays`) chỉ tăng khi hoàn thành phiên ở ngày mới kế tiếp (nhiều phiên cùng ngày giữ nguyên, gián đoạn >= 2 ngày reset về `1`) và **không sinh Coin thụ động**; hệ thống lưu `lastSettledTimestamp`, `processedPeriodKeys` và `recentClaimedKeys` (ring buffer tối đa `14` mục) để chặn reset ngoài ý muốn hoặc claim trùng khi đồng hồ hệ thống lùi lại.

---

## 14. Hệ thống Thành tựu (`Awards` — Milestone 5D-2)
- **Mục tiêu & Quy tắc Kinh tế:** Tab `Awards` ghi nhận vĩnh viễn các cột mốc nỗ lực thực tế của người chơi thông qua **`13` thành tựu Thời đại Đồ Đá** (`STONE_AGE_AWARDS_CATALOG`: 3 nhóm `focus` [4 mục], `quests` [2 mục], `civilization` [7 mục]) cộng thêm **`5` thành tựu Thời đại Đồ Sắt** (`IRON_AGE_AWARDS_CATALOG`, **5C-3**: `iron_pioneer`, `iron_hall_architect`, `iron_guild`, `iron_senate`, `iron_master` — ẩn hoàn toàn trước `IRON_AGE`, tổng **`18`** thành tựu trong `ALL_AWARDS_CATALOG`). Các thành tựu nhiều bậc mở rộng động **`Lv.1 → Lv.N`** (`Lv.1..Lv.5` trong Stone Age, tự mở `Lv.6+` khi Era sau thêm tier) và các thành tựu 1 bậc (`tribe_complete`, `era_ready` và 5 thành tựu Iron Age) hiển thị **`Achieved` / `Not achieved`** [`Đã đạt` / `Chưa đạt`], không gắn `Lv.N`. Thành tựu chưa mở bậc nào hiển thị **`Lv.0`**. Hệ thống Awards trao **`0` Coins, `0` XP, `0` thu nhập thụ động**, không lore/chữ kể chuyện và không tạo file ảnh nhị phân mới (dùng lại sprite sheets CC0 & `clock_tiles_16.png` kèm khung viền CSS phân tầng `locked`, `single`, `Lv.1–2`, `Lv.3`, `Lv.4`, `Lv.5`, `Lv.6+`).
- **Ngưỡng & Giới hạn Thực tế Thời đại Đồ Đá (`awardsCatalog.ts`):**
  - **Nhóm Focus (không có cap Stone Age):** `focus_hours` (`60 / 600 / 3000 / 6000 / 30000` phút), `focus_sessions` (`1 / 10 / 50 / 100 / 500` phiên hoàn thành), `long_haul` (`25 / 45 / 60 / 90 / 120` phút/phiên), `focus_streak` (`3 / 7 / 14 / 30 / 60` ngày liên tiếp).
  - **Nhóm Quests (không có cap Stone Age):** `quest_keeper` (`1 / 10 / 30 / 75 / 150` nhiệm vụ đã claim), `perfect_day` (`1 / 5 / 15 / 30 / 60` ngày claim đủ cả 3 Daily Quests).
  - **Nhóm Civilization:** `player_level` (**`3 / 5 / 10 / 15 / 20`** — không có cap cứng ở `LevelSystem`, `minPlayerLevel = 9` chỉ là sàn tối thiểu lên Bronze Age), `builder` (`1 / 3 / 6 / 10 / 15` — giới hạn đặt đồng thời trên bản đồ Stone Age là **`17`** công trình [`3` Campfire + `3` Totem + `2` Elder's Hut + `1` Rock Shelter + `4` Foraging Post + `4` Primitive Granary], đủ lớn hơn ngưỡng `Lv.5 = 15` mà không cần phá/xây lại; **chỉ tăng khi xây hoàn thành** — `Campfire` 0s tăng ngay khi đặt, công trình bất đồng bộ chỉ tăng `1` lần khi job `place` hoàn tất trong `commitSessionOutcomeInternal`, hủy job đang chờ/chưa chạy không tăng), `master_builder` (`1 / 3 / 5 / 7 / 9` — **cap thực tế = `9`** vì chỉ `1` *Rock Shelter* + `4` *Foraging Post* + `4` *Primitive Granary* nâng cấp được lên `Lv.5`), `land_clearer` (`1 / 3 / 6 / 10 / 15` — không có cap số lượng chunk cứng ở `landExpansion.ts`), `tribe` (`1 / 3 / 5 / 8 / 10` — **cap thực tế = `11`** gồm tối đa `10` dân tuyển từ *Rock Shelter* `Lv.5` + `1` Founder), `tribe_complete` (`1` bậc), `era_ready` (`1` bậc, giữ nguyên `era === 'STONE_AGE'`).
- **Mở khóa Vĩnh viễn một chiều, Sắp xếp & Đồng bộ Lịch sử (`fq_awards`, Schema v7):** Hàm thuần `evaluateAwards` trả `levels` (`{ level, nextThreshold }`) và gắn `level`, `isSingleLevel`, `nextThreshold` lên từng `AwardViewModel`. Bậc đã mở (`unlockedAt`, `seen`) được bảo toàn vĩnh viễn ngay cả khi người chơi phá hủy công trình về sau. Migration `v7_awardsSchema.ts` tự động đánh giá lại lịch sử `Economy`, `DailyStats`, `Quests`, `Civilization` và gắn `seen: true` cho các bậc sẵn có; mọi bậc mới mở trong phiên chạy về sau hiện huy hiệu chưa xem trên `Navbar` (`awards-unseen-badge`), toast thông báo nhẹ trong popup và tự đánh dấu đã xem (`MARK_AWARDS_SEEN`) khi mở tab `Awards` (`AwardsView.tsx` phân nhóm `Focus → Quests → Civilization`, sắp xếp trong từng nhóm theo `level` giảm dần rồi tên tăng dần, kèm `AwardDetailsModal.tsx`).
