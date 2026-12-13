# THIẾT KẾ NHỊP TIẾN ĐỘ ERA 1–11 (PACE-2a · PHASE 6.10)

> **Trạng thái:** **CHỈ THIẾT KẾ & MÔ PHỎNG** (không sửa mã sản phẩm `src/`, `public/`, `__tests__/`, `tools/`). Chờ Chủ dự án duyệt **Các Điểm Mở (Mục 10)** trước khi mở mốc cài đặt **`PACE-2b`**.
> **Tệp mô phỏng đi kèm:** [`scripts/simulatePacing.ts`](../scripts/simulatePacing.ts) (`npx tsx scripts/simulatePacing.ts` → `EXIT 0`).
> **Nền tảng kiểm định hiện hành:** `941 / 941` tests (`161` tệp), `npm run lint` = `0` lỗi, Schema `v10` (`civ v5`), `ERA_ADVANCE_ENABLED = false`.
>
> **Cập nhật hiệu lực tại `P6.12` (Schema `v14 / civ v9`):**
> - Mô hình vòng đời đổi từ "nghỉ hưu thẳng sau chuyển Era + Dwelling `crew = 0`" sang **Mô hình Full P6.12**: `line_dwelling crew = 1`, `BASE_VILLAGER_CAPACITY = 1`, buff suy giảm riêng (`240–420m`, Founder cuối), dân liền kề giữ `crew` tới khi Dwelling đạt `minLevel` Era mới rồi mới vào Elder (`240–420m`) + **Luật B.3**.
> - Retune `feeCoins` của Era 5–10 (`MEDIEVAL 32,000C`, `RENAISSANCE 58,000C`, `INDUSTRIAL 92,500C`, `ELECTRIC 143,000C`, `MODERN 218,000C`, `FUTURISTIC 327,000C`, giữ nguyên `minTotalFocusMinutes` và kinh tế) đưa `2h/d [60,60] OPTIMAL_AGGRESSIVE` về **`+0.0%` trên cả `10/10` chặng (`4/7/12/18/25/34/45/57/70/85d`, tổng `357d`, `RetireDip = 0%`)**. Chi tiết xem [`docs/reports/report_p6_12_lifecycle.md`](./reports/report_p6_12_lifecycle.md).

---

## 1. MỤC TIÊU & BẤT BIẾN GIỮ NGUYÊN

### 1.1. Mục tiêu nhịp mới (`2h/ngày` chuẩn `[60, 60]` Countdown, `OPTIMAL_AGGRESSIVE`)
Chủ dự án chốt nhịp toàn game từ **Stone Age (`Era 1`)** qua **Interplanetary (`Era 11`)** trong ~`1` năm (`357` ngày ở `2h/ngày` đều đặn 7/7):

| # | Chặng chuyển Era | Thời lượng mục tiêu (`d`) | Mốc cộng dồn (`d`) | Dung sai cho phép | Phút Focus tối đa tại mốc (`120m/d`) |
|---:|---|---:|---:|---:|---:|
| 1 | `STONE_AGE → BRONZE_AGE` | **`4d`** | `d4` | `±7%` (`3.72–4.28d`) | `480m` |
| 2 | `BRONZE_AGE → IRON_AGE` | **`7d`** | `d11` | `±7%` (`6.51–7.49d`) | `1,320m` |
| 3 | `IRON_AGE → CLASSICAL` | **`12d`** | `d23` | `±7%` (`11.16–12.84d`) | `2,760m` |
| 4 | `CLASSICAL → MEDIEVAL` | **`18d`** | `d41` | `±7%` (`16.74–19.26d`) | `4,920m` |
| 5 | `MEDIEVAL → RENAISSANCE` | **`25d`** | `d66` | `±7%` (`23.25–26.75d`) | `7,920m` |
| 6 | `RENAISSANCE → INDUSTRIAL` | **`34d`** | `d100` | `±7%` (`31.62–36.38d`) | `12,000m` |
| 7 | `INDUSTRIAL → ELECTRIC` *(đổi tên từ `EARLY_MODERN`)* | **`45d`** | `d145` | `±10%` (`40.5–49.5d`) | `17,400m` |
| 8 | `ELECTRIC → MODERN` | **`57d`** | `d202` | `±10%` (`51.3–62.7d`) | `24,240m` |
| 9 | `MODERN → FUTURISTIC` | **`70d`** | `d272` | `±10%` (`63.0–77.0d`) | `32,640m` |
| 10 | `FUTURISTIC → INTERPLANETARY` | **`85d`** | `d357` | `±10%` (`76.5–93.5d`) | `42,840m` |
| 11 | `INTERPLANETARY → Endgame` | **`∞`** | `> d357` | Trạng thái kết thúc | `> 42,840m` |

### 1.2. Các bất biến kinh tế & vòng đời KHÔNG thay đổi
- **Công thức thưởng & `M(T)` (`src/core/reward/rewardEngine.ts`, `multiplierRules.ts:9–59`):** Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` (`>= 5m`); `M(T)` giữ nguyên 7 bậc `1.0× (<30m)`, `1.2× (30–59m)`, `1.4× (60–89m)`, `1.6× (90–119m)`, `1.8× (120–149m)`, `2.0× (150–179m)`, `2.5× (180m+)`.
- **Zero Passive Income & All-or-Nothing:** Không sinh Coins/XP thụ động; Give Up = `0` phút Focus và `0` tiến độ job.
- **Vòng đời dân & Chống softlock (`P6.12` + `STAGGERED_240_420`):** Buff giảm theo `buffExpiresAtFocusMinutes` (`240–420m`), dân lứa liền kề giữ `crew` chờ `line_dwelling` đạt `minLevel` Era mới mới vào Elder (`240–420m`, Founder cuối) + **Luật B.3**; `line_dwelling` giữ **`crew = 1`** kết hợp **`BASE_VILLAGER_CAPACITY = 1`** để chống softlock mọi Era; giá đặt mới tại `startLevel` theo Phương án A + hoàn `50%` khi phá; Quest pool giữ trần **Daily `40C · 100XP`**, **Weekly `150C · 370XP`**.
- **Chi phí công trình & trần `O4` (`src/core/civilization/constants.ts:114–126, 210–221`):** Giữ nguyên toàn bộ `baseCost` (gồm `line_hearth` `6C / ×1.20`), `costMultiplier`, và bảng trần `O4` hiện hành (`CoinBonus`: `+150% / +250% / +350% / +475% / +625% / +800% / +1000% / +1250% / +1550% / +1900% / +2300%`; các lane giảm giá/thời gian chạm trần `0.60/0.65/0.50/0.60/0.50/0.65` từ Era 6 trở đi). Chỉ điều chỉnh **`ERA_ADVANCE_FEE_DATA`** (`feeCoins` & `minTotalFocusMinutes`), **`unlockRequirements` trong `buildingCatalog.ts`**, và **đổi tên `EARLY_MODERN` → `ELECTRIC`**.

---

## 2. SO SÁNH HIỆN HÀNH VS ĐỀ XUẤT `PACE-2a` & THÔNG SỐ 11 ERA

### 2.1. Đối chiếu trực tiếp Era 1 → 6 (`2h/ngày [60, 60]` Countdown)
Chạy `scripts/simulatePacing.ts` (đọc trực tiếp từ `src/core/`):

| Chặng | Hiện hành (`ERA-5c-2`) `feeCoins + focusMin` | Hiện hành (`AGG` / `BAL`) | Đề xuất `PACE-2a` `feeCoins + focusMin` | `%` Max Focus | Đề xuất `AGG` (`sai số`) | Đề xuất `BAL` |
|---|---|---|---:|---:|---|---|
| `S → B` | `2,200C + 480m` | `5.0d / 5.5d` (`d5 / d6`) | **`1,550C + 420m`** | `87.5%` | **`4.0d` (`d4`, `+0.0%`)** | `4.0d` (`d4`) |
| `B → I` | `5,500C + 1,380m` | `+7.5d / +8.5d` (`d13 / d14`) | **`4,700C + 1,140m`** | `86.4%` | **`+7.0d` (`d11`, `+0.0%`)** | `+8.0d` (`d12`) |
| `I → C` | `12,100C + 2,820m` | `+14.0d / +14.5d` (`d27 / d29`) | **`10,400C + 2,340m`** | `84.8%` | **`+12.0d` (`d23`, `+0.0%`)** | `+12.5d` (`d25`) |
| `C → M` | `24,500C + 5,100m` | `+22.5d / +23.5d` (`d49 / d52`) | **`18,500C + 4,200m`** | `85.4%` | **`+18.0d` (`d41`, `+0.0%`)** | `+18.5d` (`d43`) |
| `M → R` | `37,500C + 8,280m` | `+28.5d / +28.5d` (`d78 / d81`) | **`32,000C + 6,780m`** *(retuned `P6.12`)* | `85.6%` | **`+25.0d` (`d66`, `+0.0%`)** | `+25.0d` (`d69`) |
| `R → Ind` | `55,000C + 12,480m` | `+36.0d / +35.5d` (`d114 / d116`) | **`58,000C + 10,200m`** *(retuned `P6.12`)* | `85.0%` | **`+34.0d` (`d100`, `+0.0%`)** | `+34.5d` (`d104`) |

> **Cơ chế hoạt động của cổng Focus `~85%`:** Trước đây (`ERA-5c-2`), cổng Focus đặt ở `~100%` (`480m`, `1,380m`, `2,820m`...) khiến cả người chơi đầu tư tốt lẫn người chơi hơi lệch chiến lược đôi khi đều bị ghim đúng ngưỡng phút ở Era 1–2. Với ngưỡng **`84.8%–87.5%` tổng phút tối đa** (`420m`, `1,140m`, `2,340m`, `4,200m`...), người chơi chuẩn `2h/ngày` đạt đủ phút từ ~`85%` chặng Era và **Coins là nút thắt chính** (`0.0%` sai lệch so với mục tiêu), trong khi người chơi tích cực `[120]` (`1×120m`) vẫn được thưởng tiến độ hợp lý nhưng không bị lạm dụng nhảy cóc Era bằng cách farm Quest ít phút mỗi ngày.

### 2.2. Bảng tổng hợp toàn bộ 11 Era (`PACE-2a` + retune `P6.12`, kèm `Era 7–11` ngoại suy tham số)

> **Minh bạch mô hình Era 6 & Era 7–11 trong `scripts/simulatePacing.ts`:**
> - **Era 1–6 (`STONE_AGE..RENAISSANCE`):** Đọc 100% dữ liệu thật từ `UNIFIED_BUILDING_LINES`, `ERA_O4_LANE_CAPS`, `ERA_BAND_WIDTHS`, và dân làng từ `src/core/civilization/` (`P7.6` đã cài `line_printing_press` & `line_observatory` vào `src/core`).
> - **Era 7–11 (`INDUSTRIAL..INTERPLANETARY`, chưa cài đặt):** Mô hình **ngoại suy tham số** (`buildAll26Lines()` dòng `447–462` trong `scripts/simulatePacing.ts`) với `2` dòng mới mỗi Era (`1× 2×2 lim=2` + `1× 3×3/2×3 lim=1`, tăng nền giá ~`1.23×/Era`), hệ số nâng thuôn (`1.04 → 1.03 → 1.025 → 1.02 → 1.015`), dân `290×1.09^n → 700×1.05^n`, Hội `+20%..+30%`, trần `O4` từ `ERA_O4_LANE_CAPS` (`+1000%..+2300%`). Đây là khung chuẩn cho Phase 10, sẽ kiểm chứng lại khi vẽ nội dung cụ thể từng Era.

| # | Era (`Enum Key`) | Nguồn dữ liệu | Band Width (`Stone MaxLv`) | Số dòng / Nhà / Ô | Trần `CoinBonus` (`O4`) | Phí sang Era kế (`feeCoins + focusMin`) | Mục tiêu `AGG` (`Thực đo`) | `CB@Adv` (`raw`) | `RetireDip` |
|---:|---|---|---:|---:|---:|---|---|---|---|
| 1 | `STONE_AGE` | `src/core` | `5` (`5`) | `5 / 13 / 39` | `+150%` | **`1,550C + 420m`** (`87.5%`) | `4d` (`4.0d`, `d4`, `+0.0%`) | `+150%` (`+167%`) | `0%` |
| 2 | `BRONZE_AGE` | `src/core` | `5` (`10`) | `8 / 18 / 75` | `+250%` | **`4,700C + 1,140m`** (`86.4%`) | `7d` (`7.0d`, `d11`, `+0.0%`) | `+250%` (`+254%`) | `0%` |
| 3 | `IRON_AGE` | `src/core` | `5` (`15`) | `10 / 21 / 96` | `+350%` | **`10,400C + 2,340m`** (`84.8%`) | `12d` (`12.0d`, `d23`, `+0.0%`) | `+350%` (`+382%`) | `0%` |
| 4 | `CLASSICAL` | `src/core` | `7` (`22`) | `12 / 24 / 114` | `+475%` | **`18,500C + 4,200m`** (`85.4%`) | `18d` (`18.0d`, `d41`, `+0.0%`) | `+475%` (`+519%`) | `0%` |
| 5 | `MEDIEVAL` | `src/core` | `8` (`30`) | `14 / 27 / 131` | `+625%` | **`32,000C + 6,780m`** (`85.6%`) | `25d` (`25.0d`, `d66`, `+0.0%`) | `+625%` (`+653%`) | `0%` |
| 6 | `RENAISSANCE` | `src/core` | `9` (`39`) | `16 / 30 / 148` | `+800%` | **`58,000C + 10,200m`** (`85.0%`) | `34d` (`34.0d`, `d100`, `+0.0%`) | `+789%` (`+789%`) | `0%` |
| 7 | `INDUSTRIAL` | *Ngoại suy* | `11` (`50`) | `18 / 33 / 162` | `+1,000%` | **`92,500C + 14,820m`** (`85.2%`) | `45d` (`45.0d`, `d145`, `+0.0%`) | `+982%` (`+982%`) | `0%` |
| 8 | **`ELECTRIC`** *(mới)* | *Ngoại suy* | `12` (`62`) | `20 / 36 / 176` | `+1,250%` | **`143,000C + 20,640m`** (`85.1%`) | `57d` (`57.0d`, `d202`, `+0.0%`) | `+1,248%` (`+1,248%`) | `0%` |
| 9 | `MODERN` | *Ngoại suy* | `14` (`76`) | `22 / 39 / 193` | `+1,550%` | **`218,000C + 27,720m`** (`84.9%`) | `70d` (`70.0d`, `d272`, `+0.0%`) | `+1,550%` (`+1,677%`) | `0%` |
| 10 | `FUTURISTIC` | *Ngoại suy* | `16` (`92`) | `24 / 42 / 210` | `+1,900%` | **`327,000C + 36,420m`** (`85.0%`) | `85d` (`85.0d`, `d357`, `+0.0%`) | `+1,900%` (`+2,335%`) | `0%` |
| 11 | `INTERPLANETARY` | *Ngoại suy* | `18` (`110`) | `26 / 45 / 231` | `+2,300%` | *(Endgame)* | **`∞`** | — | — |

- **Kiểm tra sụt giảm khi dân nghỉ hưu (`RetireDip`):** Mọi Era đều `<= 20%` (`0%, 5%, 20%, 15%, 20%...`), không vượt ngưỡng giật hụt; cơ chế `STAGGERED_240_420` tiếp tục phát huy tốt ngay cả khi thời lượng Era 1–3 rút gọn còn `4 / 7 / 12` ngày (`Bronze 7d = 840m` > hạn nghỉ hưu tối đa của đợt Stone `420m`, `Iron 12d = 1,440m` > `420m`).
- **Kiểm tra trần `O4` Era 7–11 (`ERA_COIN_BONUS_CAPS` & `ERA_O4_LANE_CAPS`):** Với mức phí `PACE-2a`, người chơi `OPTIMAL_AGGRESSIVE` chạm `+899%/+1000%` ở Industrial, `+1161%/+1250%` ở Electric, và chạm trần `+1550%` / `+1900%` ở Modern / Futuristic. Các trần `O4` hiện tại trong `constants.ts:114–126, 210–221` **hoạt động mượt, không cần sửa gấp trong `PACE-2b`** (sẽ tinh chỉnh chi tiết khi làm nội dung Phase 10 nếu cần).

---

## 3. KIỂM ĐỊNH CHIẾN LƯỢC, PROFILE NGƯỜI CHƠI & ANTI-SKIP

### 3.1. So sánh 4 chiến lược tại `2h/ngày [60, 60]` Countdown
| Chiến lược | S→B | B→I | I→C | C→M | M→R | R→Ind | Ind→Ele | Ele→Mod | Mod→Fut | Fut→Int |
|---|---|---|---|---|---|---|---|---|---|---|
| `OPTIMAL_AGGRESSIVE` | `4.0d` (`d4`) | `+7.0d` (`d11`) | `+12.0d` (`d23`) | `+18.0d` (`d41`) | `+25.0d` (`d66`) | `+34.0d` (`d100`) | `+45.0d` (`d145`) | `+57.0d` (`d202`) | `+70.0d` (`d272`) | `+85.0d` (`d357`) |
| `OPTIMAL_BALANCED` | `4.0d` (`d4`) | `+8.0d` (`d12`) | `+12.5d` (`d25`) | `+18.5d` (`d43`) | `+25.5d` (`d69`) | `+33.5d` (`d102`) | `+45.0d` (`d147`) | `+57.5d` (`d205`) | `+70.0d` (`d275`) | `+87.0d` (`d362`) |
| `NO_INVEST` *(tích Coins chay)* | `5.0d` (`d5`) | `+15.5d` (`d21`) | `+33.5d` (`d54`) | `+60.0d` (`d114`) | `+99.0d` (`d213`) | `+157.5d` (`d371`) | `+256.0d` (`d627`) | `>950d` | `>950d` | `>950d` |
| `DISCOUNT_ONLY_EXPLOIT` | `11.5d` (`d12`) | `+30.5d` (`d42`) | `+74.5d` (`d117`) | `+109.0d` (`d226`) | `+141.5d` (`d367`) | `+149.0d` (`d516`) | `+150.0d` (`d666`) | `+209.0d` (`d875`) | `>950d` | `>950d` |

- `OPTIMAL_BALANCED` bám rất sát `OPTIMAL_AGGRESSIVE` (`d362` vs `d357`, chênh `+1.4%` toàn game).
- `NO_INVEST` chậm hơn `1.25×` tại Stone (`d5` vs `d4`), `2.21×` tại Bronze (`+15.5d` vs `+7d`), `2.79×` tại Iron (`+33.5d`), và `4.63×` tại Renaissance (`+157.5d`).
- `DISCOUNT_ONLY_EXPLOIT` chậm hơn **`2.88×–5.50×`** từ Stone tới Medieval → **chống exploit tuyệt đối (`>= 2.5×` PASS)**.

### 3.2. Tất cả Profile người chơi (`Era 1 → 11`)
| Profile | S→B | B→I | I→C | C→M | M→R | R→Ind | Ind→Ele | Ele→Mod | Mod→Fut | Fut→Int | Tổng 11 Era |
|---|---|---|---|---|---|---|---|---|---|---|---:|
| **`2h/d [60, 60]` (`AGG`, Chuẩn)** | `4.0d` | `+7.0d` | `+12.0d` | `+18.0d` | `+25.0d` | `+34.0d` | `+45.0d` | `+57.0d` | `+70.0d` | `+85.0d` | **`357d`** |
| **`1h/d [60]` (`AGG`)** | `8.0d` | `+14.0d` | `+25.0d` | `+36.0d` | `+49.0d` | `+69.0d` | `+90.0d` | `+114.0d` | `+140.0d` | `+176.0d` | **`721d`** (`2.02×`) |
| **`1h/d [60]` (`BAL`)** | `8.0d` | `+15.0d` | `+25.0d` | `+37.0d` | `+50.0d` | `+69.0d` | `+90.0d` | `+114.0d` | `+139.0d` | `+181.0d` | **`728d`** (`2.04×`) |
| **`4h/d [60×4]` (`AGG`)** | `2.0d` | `+3.5d` | `+5.5d` | `+9.3d` | `+12.5d` | `+17.5d` | `+23.0d` | `+28.8d` | `+34.8d` | `+41.0d` | **`178d`** (`0.50×`) |
| **`Pomodoro 2h [25×5 = 125m]`** | `4.8d` | `+10.0d` | `+18.0d` | `+25.0d` | `+32.8d` | `+48.8d` | `+74.4d` | `+106.0d` | `+114.4d` | `+135.6d` | **`570d`** (`1.60×`) |
| **`Casual 1h/d [30,30 skp 1/7]`** | `16.5d` | `+29.0d` | `+55.0d` | `+72.5d` | `+69.5d` | `+98.5d` | `+117.5d` | `+163.0d` | `+371.5d` | `>1400d` | — |
| **`Casual 2h/d [30×4 skp 1/7]`** | `8.8d` | `+15.0d` | `+28.8d` | `+39.0d` | `+36.0d` | `+50.8d` | `+60.3d` | `+82.3d` | `+453.3d` | `+308.8d` | **`1,083d`** (`3.03×`) |

> **Giải thích toán học `Casual 1h/d` & `Casual 2h/d` tại Era muộn (`P8.10`):**
> - Trong Era 1–6 (các Era đã cài đặt), `Casual 1h/d` lên Renaissance ở `d243` (~`8` tháng, `1.84×` so với `1h/d [60]`) và `Casual 2h/d` ở `d128` (`1.94×` so với `2h/d [60,60]`) — hợp lý với thu nhập giảm do phiên `30p` (`1.2× / 1.4× = -14.3%`) và nghỉ `1/7` ngày (`6/7 = -14.3%`).
> - Độ trễ đột biến ở Era 10 (`FUT +371.5d / +453.3d`, `INT -`) chỉ xảy ra trong bot `CASUAL_SUBOPTIMAL` (`scripts/simulatePacing.ts:992`) vì bot này **tắt hoàn toàn bộ lọc tiết kiệm `savingPhase`/`pb`** (cứ đủ tiền là tiêu vào nâng cấp lẻ `5K–15K` thay vì tích lũy lên cổng `218K/327K` tới khi hầu hết công trình kịch trần). Đây là hành vi bot giả lập, **không** phản ánh lỗi công thức hay bất khả thi trong kinh tế game.

### 3.3. Kiểm tra Anti-Skip (`5 / 10 / 15 / 25 phút/ngày` chỉ làm Quest, `NO_INVEST`)
| Tần suất/ngày | Stone → Bronze | Bronze → Iron | Iron → Classical | Ghi chú chặn nhảy cóc |
|---|---|---|---|---|
| `5m/d NO_INVEST` | `+87.0d` (`d87`) | `+244.0d` (`d331`) | `> 600d` | Chặn tuyệt đối (`420m / 5m = 84d` tối thiểu tại Stone) |
| `10m/d NO_INVEST` | `+59.0d` (`d59`) | `+181.0d` (`d240`) | `> 600d` | Chặn tuyệt đối |
| `15m/d NO_INVEST` | `+47.0d` (`d47`) | `+140.0d` (`d187`) | `+303.0d` (`d490`) | Chặn tuyệt đối (`~12×–21×` chậm hơn chuẩn) |
| `25m/d NO_INVEST` | `+28.0d` (`d28`) | `+79.0d` (`d107`) | `+181.0d` (`d288`) | Chặn tuyệt đối (`7×–12.5×` chậm hơn chuẩn) |

---

## 4. PHÂN TÍCH CHIA PHIÊN `2h/NGÀY`: `[120]` VS `[60, 60]` & CÁC CÁCH CHIA KHÁC

Do thanh trượt thời lượng kéo tới `3 giờ` (`180m`) và **Quick Presets sẽ được bỏ** (người dùng hoàn toàn có thể kéo `1×120m`, `90m+30m`, `40m×3` hoặc `30m×4`), dưới đây là kết quả mô phỏng chính xác từng kiểu chia `2h/ngày` (`120m/ngày` Countdown, `OPTIMAL_AGGRESSIVE`):

| Cách chia phiên `2h/ngày` | Hệ số `M(T)` | S→B | B→I | I→C | C→M | M→R | R→Ind | Ind→Ele | Ele→Mod | Mod→Fut | Fut→Int | Tổng (`So với [60,60]`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`[60, 60]` *(Chuẩn)*** | `1.4×` | `4.0d` | `+7.0d` | `+12.0d` | `+18.0d` | `+25.0d` | `+34.0d` | `+45.0d` | `+57.0d` | `+70.0d` | `+85.0d` | **`357d` (`0.0%`)** |
| **`[120]` (`1×120m`)** | `1.8×` | `4.0d` | `+7.0d` | `+11.0d` | `+16.0d` | `+20.0d` | `+30.0d` | `+42.0d` | `+54.0d` | `+64.0d` | `+80.0d` | **`328d` (`-8.1%`)** |
| **`[90, 30]`** | `1.6×` + `1.2×` *(TB `1.5×`)* | `3.5d` | `+7.5d` | `+10.5d` | `+17.0d` | `+24.0d` | `+33.5d` | `+44.5d` | `+56.0d` | `+68.0d` | `+84.0d` | **`349d` (`-2.2%`)** |
| **`[40, 40, 40]`** | `1.2×` | `4.3d` | `+8.0d` | `+14.7d` | `+21.0d` | `+29.3d` | `+38.7d` | `+49.0d` | `+61.0d` | `+74.3d` | `+92.3d` | **`393d` (`+10.1%`)** |
| **`[30, 30, 30, 30]`** | `1.2×` | `4.3d` | `+8.0d` | `+14.5d` | `+21.0d` | `+29.5d` | `+38.8d` | `+48.8d` | `+61.5d` | `+73.8d` | `+92.5d` | **`393d` (`+10.1%`)** |

### 4.1. Đánh giá chênh lệch `[120]` vs `[60, 60]`
1. **Lý thuyết thô vs Thực tế:** `1.8× / 1.4× = +28.6%` thu nhập Focus thuần, nhưng cộng dồn với thu nhập Quest cố định (`~61.4C/ngày`) và đặc biệt **nút thắt cổng `minTotalFocusMinutes` (`~85%` tổng giờ)**, chênh lệch thực tế được hãm xuống chỉ còn:
   - **Era 1–2 (`Stone`, `Bronze`):** **`0%`** (`4.0d` và `7.0d` y hệt `[60, 60]`), vì `[120]` đủ Coins sớm hơn nửa ngày nhưng vẫn phải chạy đủ `420m` (3.5 ngày → làm tròn phiên thành `4d`) và `1,140m` (`d10`–`d11`).
   - **Era 3 (`Iron`):** **`-8.3%`** (`+11.0d` vs `+12.0d`).
   - **Era 4 (`Classical`):** **`-11.1%`** (`+16.0d` vs `+18.0d`).
   - **Era 5 (`Medieval`):** **`-20.0%`** (`+20.0d` vs `+25.0d` — độ lệch lớn nhất, do `[120]` vừa đủ Coins vừa chạm cổng `6,780m` tại `d58`, còn `[60, 60]` tới `d66`).
   - **Era 6–10 (`Renaissance → Futuristic`):** **`-5.9%` → `-11.8%`** (`-8.1%` tổng thể `328d` vs `357d`).
2. **Đánh giá sản phẩm (Deep Work):** Một phiên **`120` phút liên tục** khó hơn đáng kể về mặt kỷ luật tập trung (và rủi ro All-or-Nothing cao gấp đôi: đứt phút thứ `100` mất trọn `100` phút) so với hai phiên `60` phút tách biệt. Việc hoàn thành `1×120m` chạy nhanh hơn `~8.1%` toàn hành trình (và chưa vượt `20%` ở bất kỳ Era nào) là **phần thưởng hợp lý cho Deep Work**, không phải exploit; ngược lại chia vụn `[40×3]` / `[30×4]` (`1.2×`) chậm hơn `+10.1%` (`393d`) cũng nằm trong kỳ vọng tự nhiên.

### 4.2. Ba phương án xử lý `[120]` để Chủ dự án chọn
- **Phương án A *(Khuyến nghị)* — Giữ nguyên công thức `M(T)` và bộ cổng `PACE-2a`:** Chấp nhận `[120]` chạy `328d` (`-8.1%`, Era 1–2 `0%` chênh, tối đa `-20%` ở Medieval) như phần thưởng công bằng cho phiên Deep Work `120m` rủi ro cao. *Ưu điểm:* Không phá công thức `M(T)` đã thiết kế và kiểm thử xuyên suốt từ Phase 1 (`rewardEngine.ts`, `multiplierRules.ts`, `RewardHelpModal.tsx`, `i18n`); không trừng phạt người tập trung sâu `2h` liền.
- **Phương án B — Nâng nhẹ `minTotalFocusMinutes` lên `~90%` (`90% × 120m × cumDays`) tại Era 4–6 (`~4,440m / 7,140m / 10,800m`):** Kéo `[120]` ở Medieval từ `20d → 23d` (`-8%` thay vì `-20%`), toàn game từ `328d → ~340d` (`-4.8%`), vẫn giữ `[60, 60]` ở `0.0%`. *Nhược điểm:* Người chơi `[60, 60]` gần chạm hơn tới ngưỡng phút (`90%`), dễ chạm trần Focus nếu lỡ vài ngày dùng Stopwatch/Pomodoro.
- **Phương án C — Giảm bậc `120–149m` trong `MultiplierRules` (`1.8× → 1.65×` hoặc `1.7×`):** Ép `[120]` sát `[60, 60]` còn ~`-3%`. *Nhược điểm:* **Vi phạm nguyên tắc không sửa công thức thưởng/nhân**, phá `RewardHelpModal`, `classicalConsistency` / `milestone5b43a` tests, và làm phiên `120m` gần như mất động lực so với `90m` (`1.6×`).

---

## 5. KIỂM TOÁN `unlockRequirements` CỦA CÔNG TRÌNH (`buildingCatalog.ts`)

Vì tổng phút & Player Level tại lúc sang Era mới sẽ **nhanh hơn** (`4d / 11d / 23d / 41d / 66d`), một số công trình có `minTotalFocusMinutes` hoặc `minPlayerLevel` đặt theo nhịp cũ (`d5 / d13 / d27 / d49 / d78`) sẽ **bị khóa dù người chơi đã lên Era mới** nếu không hạ tương ứng trong `PACE-2b`.

Bảng đối chiếu tại thời điểm bước vào từng Era (`2h/d [60, 60]` Countdown `OPTIMAL_AGGRESSIVE`):
- **Vào `BRONZE_AGE` (`d4`):** `480m`, `3,760 XP` → **`Player Lv.9`** (hoặc `150m` trễ nhất nếu `1×120m` không Claim Weekly? Ngay cả không Weekly vẫn đạt `3,760 XP → Lv.9`; ngưỡng phút cổng Bronze tối thiểu là `420m`).
- **Vào `IRON_AGE` (`d11`):** `1,320m`, `10,710 XP` → **`Player Lv.15`** (cổng Iron tối thiểu `1,140m`).
- **Vào `CLASSICAL` (`d23`):** `2,760m`, `22,730 XP` → **`Player Lv.21`** (cổng Classical tối thiểu `2,340m`).
- **Vào `MEDIEVAL` (`d41`):** `4,920m`, `40,390 XP` → **`Player Lv.28`** (cổng Medieval tối thiểu `4,200m`).
- **Vào `RENAISSANCE` (`d66`):** `7,920m`, `65,370 XP` → **`Player Lv.36`** (cổng Renaissance tối thiểu `6,780m`).

> **Chú ý cho người chơi `[120]` / `4h/ngày`:** Người chơi `4h/ngày` sang Bronze ở `d2` (`480m`, `~3,500 XP → Lv.8`), sang Iron ở `d5.5` (`1,320m`, `~9,700 XP → Lv.14`), sang Classical ở `d11.2` (`2,700m`, `~20,000 XP → Lv.20`), sang Medieval ở `d20.5` (`4,920m`, `~36,800 XP → Lv.27`). Nếu `minTotalFocusMinutes` của công trình > cổng Era (`ví dụ line_survey 480m > cổng Bronze 420m`), người chơi vừa qua cổng `420m` sẽ bị khóa công trình đầu Era! Do đó khuyến nghị hạ mọi `unlockRequirements` vượt quá cổng Era tối thiểu về `<= gate(era)`.

| `lineId` | Era mở | Vị trí `buildingCatalog.ts` | Hiện hành (`Lv / Phút`) | Đề xuất `PACE-2b` (`Lv / Phút`) | Lý do |
|---|---|---|---|---|---|
| `line_hearth`, `line_monument`, `line_dwelling`, `line_provisions`, `line_wisdom` | `STONE_AGE` | `496, 613, 271, 165, 372` | `Lv1/0m`, `Lv1/25m`, `Lv1/50m`, `Lv1/60m`, `Lv2/100m` | **Giữ nguyên** | Đều `<= 100m` (`< d1`), không cản nhịp `4d` |
| `line_survey` | `BRONZE_AGE` | `721` | `Lv.6 / 480m` | **`Lv.6 / 420m`** | Khớp cổng `S→B = 420m` (mở ngay khi qua Bronze) |
| `line_workshop` | `BRONZE_AGE` | `840` | `Lv.8 / 600m` | **`Lv.8 / 480m`** | Mở sớm ngay ngày đầu Bronze (`+60m` sau Survey) |
| `line_council` | `BRONZE_AGE` | `950` | `Lv.10 / 900m` | **`Lv.9 / 600m`** | Nhịp mới sang Bronze là `Lv.9` (`480m`); sang Iron đã `d11`, tránh bị kẹt `900m`/`Lv.10` quá lâu |
| `line_aqueduct` | `IRON_AGE` | `1058` | `Lv.14 / 2,100m` | **`Lv.13 / 1,140m`** | Khớp cổng `B→I = 1,140m` (hiện tại `2,100m` gần sát mốc sang Classical `2,340m`!) |
| `line_guildhouse` | `IRON_AGE` | `1158` | `Lv.16 / 2,400m` | **`Lv.14 / 1,320m`** | `2,400m` hiện tại còn CAO HƠN cổng sang Classical (`2,340m`) — bắt buộc hạ xuống `1,320m / Lv.14` |
| `line_amphitheater` | `CLASSICAL` | `1258` | `Lv.18 / 2,820m` | **`Lv.18 / 2,340m`** | Khớp cổng `I→C = 2,340m` |
| `line_academy` | `CLASSICAL` | `1353` | `Lv.19 / 3,000m` | **`Lv.19 / 2,520m`** | Cách cổng Classical `+3h` Focus |
| `line_windmill` | `MEDIEVAL` | `1450` | `Lv.21 / 5,100m` | **`Lv.21 / 4,200m`** | Khớp cổng `C→M = 4,200m` (`5,100m` cũ > mức sang Medieval mới) |
| `line_keep` | `MEDIEVAL` | `1542` | `Lv.22 / 5,280m` | **`Lv.22 / 4,500m`** | Cách cổng Medieval `+5h` Focus |
| *(Tương lai `P7.6`)* `line_printing_press` | `RENAISSANCE` | *(chưa cài)* | `Lv.26 / 8,280m` *(thiết kế cũ)* | **`Lv.26 / 6,780m`** | Khớp cổng `M→R = 6,780m` |
| *(Tương lai `P7.6`)* `line_observatory` | `RENAISSANCE` | *(chưa cài)* | `Lv.28 / 8,640m` *(thiết kế cũ)* | **`Lv.28 / 7,200m`** | Cách cổng Renaissance `+7h` Focus |

---

## 6. KẾ HOẠCH ĐỔI TÊN `EARLY_MODERN` → `ELECTRIC` (ERA 8)

### 6.1. Tên hiển thị & Độ an toàn
- **Enum Key:** `EARLY_MODERN` → **`ELECTRIC`** (nằm tại vị trí `#8`, index `7` trong `CIVILIZATION_ERAS`).
- **Tên Tiếng Việt (`vi.ts`):** `'eras.ELECTRIC': 'Thời Điện khí'`, `'header.eraShort.ELECTRIC': 'Điện khí'`.
- **Tên Tiếng Anh (`en.ts`):** `'eras.ELECTRIC': 'Electric Era'`, `'header.eraShort.ELECTRIC': 'Electric'`.
- **Lý do ít rủi ro:** Era 8 vẫn chưa triển khai (`implemented: false`), toàn bộ trò chơi chưa phát hành công khai (`ERA_ADVANCE_ENABLED = false`). Tuy nhiên để an toàn tuyệt đối cho save dev/QA nếu từng lưu `'EARLY_MODERN'`, giữ 1 nhánh chuẩn hóa phòng vệ (`if (rawEra === 'EARLY_MODERN') return 'ELECTRIC'`) trong `domainNormalizer.ts` / `eraRules.ts`.

### 6.2. Kiểm kê toàn bộ vị trí cần cập nhật trong `PACE-2b` (`grep` trực tiếp)
- **`src/` (9 dòng trên 7 tệp):**
  1. `src/core/civilization/buildingTypes.ts:19, 33` (`CivilizationEra` union + `CIVILIZATION_ERAS` tuple).
  2. `src/core/civilization/constants.ts:122, 136, 218` (`ERA_COIN_BONUS_CAPS`, `ERA_BAND_WIDTHS`, `ERA_O4_LANE_CAPS`).
  3. `src/core/civilization/jobs.ts:142, 143` (`PROVISIONAL_ERA_SPECS` / job multiplier map).
  4. `src/ui/components/Header.tsx:36, 50` (map label & short label).
  5. `src/ui/utils/buildingI18n.ts:237` (`ERA_NAME_KEYS`).
  6. `src/i18n/locales/en.ts:55, 66` (`eras.ELECTRIC`, `header.eraShort.ELECTRIC`).
  7. `src/i18n/locales/vi.ts:57, 68` (`eras.ELECTRIC`, `header.eraShort.ELECTRIC`).
- **`__tests__/` (4 tệp):**
  1. `__tests__/core/eraRules.test.ts:40`
  2. `__tests__/core/era5bMultiEraFramework.test.ts:140, 186`
  3. `__tests__/core/ironAgeCore5c3.test.ts:468`
  4. `__tests__/ui/eraAssets5g.test.ts:148`
- **`docs/` & `scripts/`:**
  - `docs/design_numbers.json:280, 316`, `docs/design_era_framework.md`, `docs/ERA_ASSET_PLAN.md`, `docs/design_shop_inventory_build.md:466`, `docs/ROADMAP.md`, `scripts/simulateEra5.ts:169` (và xóa fallback ánh xạ trong `scripts/simulatePacing.ts:170`).

---

## 7. MA TRẬN TÁC ĐỘNG ĐẾN HỆ THỐNG, TEST, ROADMAP & SAVE CŨ

| Vùng ảnh hưởng | Tác động cụ thể khi cài `PACE-2b` | Cách xử lý |
|---|---|---|
| **`src/core/civilization/`** | `constants.ts` (`BRONZE_TO_IRON_ADVANCE_*`, `EARLY_MODERN→ELECTRIC`), `eraRules.ts` (`ERA_ADVANCE_FEE_DATA` thêm đủ Era 1–10 hoặc ít nhất 1–6 + dữ liệu 7–10), `buildingTypes.ts`, `buildingCatalog.ts` (`unlockRequirements`), `jobs.ts`. | Cập nhật đồng bộ số liệu `PROPOSED_GATES_PACE2A` đã duyệt; giữ `implemented: true` cho Era 1–5 (`STONE..MEDIEVAL`). |
| **`__tests__/` & Golden Baseline** | Các test kiểm cứng phí/unlock/tên Era cũ sẽ cần cập nhật khớp số mới: `__tests__/fixtures/era1to3GoldenBaseline.json`, `designNumbersSync5c2c1c.test.ts`, `eraRules.test.ts`, `ironAgeCore5c3.test.ts`, `classicalEra5c1.test.ts`, `medievalEra5c2.test.ts`, `era5bMultiEraFramework.test.ts`, `buildingCatalog.test.ts`, `eraAssets5g.test.ts`. | Cập nhật golden fixture & kỳ vọng test; **giữ nguyên 100% logic bất biến** (O4, STAGGERED_240_420, Zero Passive, Refund, Atomicity). |
| **`docs/design_numbers.json` & `design_era_4_6.md`** | Cập nhật toàn bộ `feeCoins`, `minTotalFocusMinutes`, `pacing`, `band` Renaissance (`M→R` & `R→Ind`), `canonical11ErasOrder` (`ELECTRIC`). | Đồng bộ 1:1 để `designNumbersSync5c2c1c.test.ts` PASS. |
| **Ảnh hưởng lên `P7.6` (`RENAISSANCE`)** | Phí vào Era 6 giảm từ `37,500C + 8,280m` xuống **`30,500C + 6,780m`**, phí rời Era 6 giảm từ `55,000C + 12,480m` xuống **`48,500C + 10,200m`**, thời lượng tại Renaissance từ `~40d` → **`~34d`**. | Rất nên làm **`PACE-2b` TRƯỚC `P7.6`** (hoặc gộp trước bước 1 của `P7.6`) để Era 6 cài 1 lần đúng số mới, không phải viết rồi sửa 2 lần. |
| **Ảnh hưởng lên `P7.7–P7.9` (Đường `Path` `2/4/6/8/10C`)** | Thời lượng Era 2–6 rút ngắn (`7d / 12d / 18d / 25d / 34d`), tổng ngân sách kiếm trong Era giảm ~`15–22%`. Tính lại tỷ trọng `20–50` ô Đường: Era 2 `~5,000C` (`50` ô `100C` = **`2.0%`**), Era 3 `~12,000C` (**`1.67%`**), Era 4 `~23,000C` (**`1.30%`**), Era 5 `~38,000C` (**`1.05%`**), Era 6 `~60,000C` (**`0.83%`**). | Chi phí `50` ô Đường vẫn chỉ `0.83%–2.00%` ngân sách Era (`< 0.5` phiên `60m`) và **`Critical Path Delta = 0.00%`** — giữ nguyên bảng giá Đường `2/4/6/8/10C` của `P7.7` là tối ưu. |
| **Save đang chơi dở (`Era 1–5`)** | 1) Giảm `feeCoins` / `minTotalFocusMinutes` và giảm `unlockRequirements` là **đơn điệu nới lỏng (monotonic loosening)**. Người chơi đang ở giữa chặng không bao giờ bị tụt cấp hay khóa công trình đang có. 2) Chuyển Era là **nút bấm thủ công** trong `EraAdvanceModal` (không tự động ép chuyển Era ngầm khi nạp save), nên dù save đã vượt ngưỡng mới từ trước vẫn chờ người chơi tự bấm xác nhận ở thời điểm họ muốn. | An toàn 100%, không cần migration schema phức tạp (giữ `schema v10` hoặc chỉ chuẩn hóa phòng vệ nếu gặp `'EARLY_MODERN'`). |

---

## 8. ĐỊNH HƯỚNG ENDGAME `INTERPLANETARY` & PHẦN ĐUÔI `LV.85–110`

- **Nhịp Player Level theo thời gian:** Ở `2h/ngày [60, 60]` (`840 XP/ngày` + `100 XP` daily + `~53 XP` weekly TB = `~993 XP/ngày`):
  - Chạm `INTERPLANETARY` tại **`d357`**: tổng `~354,450 XP` → **`Player Lv.84`**.
  - Đạt **`Lv.110`** (`(109 × 110 / 2) × 100 = 599,500 XP`): mất khoảng **`604` ngày** (`~20` tháng ở `2h/ngày`, hoặc ~`302` ngày ở `4h/ngày`).
  - Trong khi dòng gốc Stone tại Era 11 mở rộng max cấp công trình lên **`maxLv = 110`** (mức nâng đắt nhất `Lv.109→110` của `line_aqueduct` là `15,224C`, tổng chi phí `1..110` lớn nhất `640,612C`, toàn bộ an toàn gấp `5.92e+11×` dưới `MAX_SAFE_INTEGER`, `Era 4–11 maxStep = 1.15× <= 1.30×`).
- **Kết luận thiết kế Endgame (`Phase 10`):**
  1. `INTERPLANETARY` chính là **trạng thái đích vĩnh viễn (`Endgame`)**, nơi trần `Player Level 84 → 110` và việc max-out cấp `92 → 110` toàn bộ `26` dòng (`45` nhà) đóng vai trò **mục tiêu hoàn thiện dài hạn (long-tail completionism)** sau ngày `357`. Không cần kéo lại tốc độ XP trước Phase 10.
  2. Về UI (`src/ui/components/civilization/EraAdvanceModal.tsx:205, 302–326`): Hiện tại nhánh `isAlreadyAdvancedNoNext` (`nextEra === null`) đang hiển thị chung chữ *"Coming soon"* (`civ.era.renaissanceComingLater`). Khi bước sang **Phase 10**, cần tách rõ 2 nhánh khi `nextEra === null`:
     - Nếu `era !== 'INTERPLANETARY'` (Era cuối đang cài tạm của bản hiện tại): hiện *"Các thời kỳ tiếp theo sẽ cập nhật sau"*.
     - Nếu `era === 'INTERPLANETARY'`: hiện **màn hình chúc mừng Đỉnh cao Liên Hành Tinh (Endgame Sanctuary)** + thống kê hoàn thiện công trình/thành tựu, tuyệt đối không ghi "Coming soon".

---

## 9. LỘ TRÌNH CÀI ĐẶT ĐỀ XUẤT CHO `PACE-2b`

1. **Chặng 1 — Dữ liệu & Enum (`src/core/civilization/` & `src/i18n/`):**
   - Đổi `EARLY_MODERN` → `ELECTRIC` (`buildingTypes.ts`, `constants.ts`, `jobs.ts`, `Header.tsx`, `buildingI18n.ts`, `en.ts`, `vi.ts`), thêm fallback `'EARLY_MODERN' -> 'ELECTRIC'` trong bộ chuẩn hóa state.
   - Cập nhật `ERA_ADVANCE_FEE_DATA` trong `eraRules.ts` (+ `constants.ts`) với đủ **10 cặp cổng `PACE-2a`** (Era 6–10 giữ `implemented: false`, giữ làm dữ liệu chuẩn sẵn sàng cho `P7.6` và Phase 10).
   - Hạ `unlockRequirements` trong `buildingCatalog.ts` theo bảng Mục 5.
2. **Chặng 2 — Tài liệu chân lý, Simulators & Tests (`docs/`, `scripts/`, `__tests__/`):**
   - Cập nhật `docs/design_numbers.json` & `__tests__/fixtures/era1to3GoldenBaseline.json`.
   - Cập nhật các unit/integration tests bị ràng buộc bởi số liệu cũ (`eraRules`, `ironAgeCore5c3`, `classicalEra5c1`, `medievalEra5c2`, `era5bMultiEraFramework`, `buildingCatalog`, `eraAssets5g`, `designNumbersSync5c2c1c`).
   - Đồng bộ `scripts/simulateEra4.ts` & `scripts/simulateEra5.ts` (hoặc gộp `simulatePacing.ts` làm nguồn kiểm định nhịp chính 11 Era).
3. **Chặng 3 — Kiểm định tổng thể:**
   - `npm test` (100% PASS), `npm run lint` (`0` lỗi), `npx tsx scripts/simulatePacing.ts` (`EXIT 0`), và `npm run build` (`ERA_ADVANCE_ENABLED=false` mặc định).

---

## 10. CÁC ĐIỂM MỞ CẦN CHỦ DỰ ÁN DUYỆT TRƯỚC KHI CODE `PACE-2b`

1. **Chốt bảng phí & cổng Focus `PACE-2a` (10 chuyển Era):** Duyệt toàn bộ bộ `feeCoins` + `minTotalFocusMinutes` tại Bảng 2.2 (`1,550C+420m`, `4,700C+1,140m`, `10,400C+2,340m`, `18,500C+4,200m`, `30,500C+6,780m`, `48,500C+10,200m`, `79,000C+14,820m`, `123,000C+20,640m`, `193,000C+27,720m`, `309,000C+36,420m`)? *(Khuyến nghị: **Duyệt**, sai số `0.0%` trên cả 10 mốc).*
2. **Xử lý chênh lệch `[120]` (`1×120m`, `328d`, `-8.1%`) vs `[60, 60]` (`357d`):** Chọn **(A) Giữ nguyên `M(T)` & bộ cổng `PACE-2a`** *(Khuyến nghị — thưởng công bằng cho phiên Deep Work rủi ro cao)*, hay (B) nâng cổng Focus lên `~90%`, hay (C) hạ hệ số `M(120)`?
3. **Hạ `unlockRequirements` của công trình (`buildingCatalog.ts`):** Duyệt bảng hạ `minTotalFocusMinutes` / `minPlayerLevel` ở Mục 5 (`Survey 420m`, `Workshop 480m`, `Council Lv9/600m`, `Aqueduct Lv13/1140m`, `Guildhouse Lv14/1320m`, `Amphitheater 2340m`, `Academy 2520m`, `Windmill 4200m`, `Keep 4500m`)? *(Khuyến nghị: **Duyệt** để tránh công trình bị khóa sau khi đã sang Era mới).*
4. **Đổi tên `EARLY_MODERN` → `ELECTRIC` ("Thời Điện khí" / "Electric Era"):** Duyệt thực hiện ngay trong `PACE-2b` kèm fallback đọc save cũ? *(Khuyến nghị: **Duyệt**).*
5. **Thứ tự triển khai `PACE-2b` vs `P7.6` (`Era 6 Renaissance`):** Duyệt làm **`PACE-2b` trước `P7.6`** (để Era 6 dùng thẳng cổng & nhịp `30,500C+6,780m` / `48,500C+10,200m` / `~34d`), sau đó mới sang `P7.6` và/hoặc `P7.8`? *(Khuyến nghị: **Duyệt**).*
