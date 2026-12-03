# ĐẶC TẢ THIẾT KẾ LẠI HỆ THỐNG ERA & DÒNG CÔNG TRÌNH THỐNG NHẤT (`MILESTONE ERA-2c`)

> **Trạng thái tài liệu:** **BẢN THIẾT KẾ + MÔ PHỎNG (`ERA-2c`) — CHƯA SỬA MÃ GAME (`src/`, `public/`, `__tests__/`, `docs/design_numbers.json`, schema `v7`, `ERA_ADVANCE_ENABLED = false` giữ nguyên 100%).**
> **Kiểm chứng:** Toàn bộ số liệu kinh tế, Q2 & B1–B5 bên dưới khớp trực tiếp kết quả chạy `npx tsx scripts/simulateEra2.ts` (nhập thuần `RewardEngine`, `LevelSystem`, `QuestEngine`, `landExpansion`, `applyCostDiscount` từ `src/core/`). `npm run lint` = `0` lỗi toàn repo.
> **Bất biến bảo toàn:** `Zero Passive Income` · `All-or-Nothing` · công thức Focus (`Countdown 1.5C/5XP`, `Stopwatch 1.0C/3XP`, hệ số `1.0x..2.5x`) · trần Quest (`Daily 40C/100XP`, `Weekly 150C/370XP`) · lưu trữ `IEEE-754 float` / hiển thị làm tròn `half-up` · bảo toàn save `Stone Age` (`v7 -> v8` không mất tài sản).

---

## MỤC 0. TÓM TẮT QUYẾT ĐỊNH ĐÃ CHỐT (`ERA-2` → `ERA-2b` → `ERA-2c`)

### 0.1. Các quyết định đã chốt từ `ERA-2b` (không bàn lại)
- **`O1`:** Kế thừa toàn bộ 6 công trình Stone (`foraging_post + food_cache → line_provisions 2×2`), không xóa tài sản Stone.
- **`O3-A`:** Giữ `3` bể vai trò Stone / Bronze / Iron (`10/10/10 + 1` Founder = `31` dân tối đa) dùng chung `line_dwelling` (`3×3`, `Lv.1–5 / Lv.6–10 / Lv.11–15`).
- **`O4`:** Trần kết hợp Building + Villager theo từng làn (`+150% / +250% / +350%` `CoinBonus`; trần giảm giá & thời gian an toàn sàn `>= 60s`).
- **`O5-B (Medium)`:** Ngưỡng chuyển Era **`Stone → Bronze = 2,200C + 480 phút` (`8h`)**, **`Bronze → Iron = 12,000C + 2,100 phút` (`35h`)**.
- **`O6-B Slot-Scaled`:** Công trình kế thừa đặt mới ở Bronze/Iron luôn bắt đầu tại **`Lv.1`** với skin Band `Lv.1` (Stone) + huy hiệu tiến hóa + xem trước nâng cấp, kèm hệ số slot mở rộng (`line_provisions`: slot `#5 = 4×`, `#6 = 10×`) và **bắt buộc UI hiển thị rõ giá đã nhân hệ số slot trước khi đặt**.
- **Dòng #10 = `line_guildhouse` (`3×3`) & `line_council` Band 3 tái sử dụng `iron_senate` (`4×3`):** Giữ tổng diện tích toàn 3 Era ở **`104` ô** (`23` công trình).

### 0.2. Điều chỉnh cốt lõi của `ERA-2c` (`Q1`, `Q2`, `Q3`)
- **`Q1` — Chỉnh chủ đề `line_survey` & `line_hearth`:**
  - `line_survey` (`2×3`, mở ở Bronze): đổi tên thành **Nhà Thư Lại Đồng / Sở Địa Bạ Sắt** (*Bronze Scribe Hall* / *Iron Registry Hall*); Band Bronze tái sử dụng nguyên bản `bronze_scribe_hall` (`32×48`, khớp 100% `2×3`); hiệu ứng chính **`RECRUIT_COST_DISCOUNT`**, kết hợp hiệu ứng phụ **`LAND_COST_DISCOUNT`** ("đăng bạ đất đai") và **`EXPAND_TIME_REDUCTION`**.
  - `line_hearth` (`1×1`, mở ở Stone): tách bỏ giảm giá mở đất khỏi hiệu ứng chính — hiệu ứng chính thuần **`BUILD_COST_DISCOUNT`**, kết hợp hiệu ứng phụ **`BUILD_TIME_REDUCTION`**.
- **`Q2` — Đường cong mượt, không giảm khi tăng cấp, 0 cấp chết:**
  - Sửa toàn bộ `5` đường cong từng bị rơi/chết ở `ERA-2b` (`line_provisions` `+10/+10/+10/+2/+2`, `line_wisdom` `1.0→0.8%`, `line_hearth` `0%` Lv.1, `line_monument` `2→1→0.2%`, `line_workshop` `2.0→0.8%`).
  - Toàn bộ **`18/18` đường cong hiệu ứng** trên `10` dòng đạt: `monotonic = YES` (`rate(L+1) >= rate(L)`), `zero = NO` (`Lv.1 > 0`), và tỉ lệ bước kề nhau **`maxStep = 1.00×..1.25×`** (`<= 1.30×`).
- **`Q3` — Đa hiệu ứng `1–3` kích hoạt ngay từ `Lv.1` & Đánh giá lại Footprint (`O2`):**
  - Mỗi dòng có **`1` hiệu ứng chính duy nhất** (không hai dòng nào trùng Primary) + **`0–2` hiệu ứng phụ theo chủ đề**, **tất cả đều kích hoạt ngay từ `Lv.1`** (không giấu hiệu ứng phụ lên cấp cao) và tăng mượt theo cấp.
  - Tổng cộng `7/10` dòng mang `2–3` hiệu ứng kinh tế; `3` dòng giữ `1` hiệu ứng số (`line_provisions`, `line_dwelling` + unlock Focus, `line_council` + unlock Focus), phủ đủ toàn bộ `12` lane yêu cầu.

---

## MỤC 1. BẢNG `10` DÒNG CÔNG TRÌNH THỐNG NHẤT (`ERA-2c`)

> Quy ước ký hiệu: **`*Primary`** = hiệu ứng chính duy nhất của dòng; **`Secondary`** = hiệu ứng phụ kích hoạt ngay từ `Lv.1`. Cột `Tỉ lệ mỗi cấp` ghi giá trị tăng thêm ở mỗi bậc `Lv.1–5` / `Lv.6–10` / `Lv.11–15` (cộng dồn qua các cấp).

| # | `lineId` | Era mở | Tên theo Skin Band (`Stone` / `Bronze` / `Iron`) | Footprint | `lim` (`S/B/I`) | `maxLv` (`S/B/I`) | `base` / `mult` | `placeJob` | Hiệu ứng kích hoạt từ `Lv.1` & Tỉ lệ/cấp (`Lv.1–5` · `Lv.6–10` · `Lv.11–15`) |
|---:|---|---|---|---|---:|---:|---:|---|---|
| 1 | `line_provisions` | `STONE_AGE` | **Kho Lương Sàn** *(vẽ mới `2×2`)* / **Kho Ngũ Cốc Đồng** / **Xưởng Tiếp Tế Sắt** | `2×2` (`4`) | `4/5/6` | `5/10/15` | **`8`** *(slot `#5=4×`, `#6=10×`)* / `1.24` | `1 · 600s` *(10m)* | **`*COIN_BONUS`**: **`+6.5%/7.0%/7.0%/7.5%/7.5%`** (`Lv.1–5` = `+35.5%`) · **`+7.5%/7.5%/8.0%/8.0%/8.0%`** (`Lv.6–10` = `+74.5%`) · **`+8.0%/8.0%/8.5%/8.5%/8.5%`** (`Lv.11–15` = `+116.0%`; kẹp trần Era `+150%/+250%/+350%`) |
| 2 | `line_dwelling` | `STONE_AGE` | **Hang Trú Ẩn** / **Nhà Dài Gạch** / **Đại Sảnh Sắt** | `3×3` (`9`) | `1/1/1` | `5/10/15` | `12` / `1.32` | `1 · 3,600s` | **`*VILLAGER_CAPACITY`**: `+2` dân/cấp (`10 / 20 / 30` dân + `1` Founder = `31`) · **`FOCUS_FEATURE_UNLOCK`**: `focus_preset_cave_retreat` (`Lv.1`) |
| 3 | `line_wisdom` | `STONE_AGE` | **Lều Trưởng Lão** / **Phòng Hiền Giả** / **Kho Biên Niên Sử** | `2×2` (`4`) | `2/2/2` | `5/10/15` | `22` / `1.24` | `2 · 7,200s` | **`*UPGRADE_COST_DISCOUNT`**: `0.70% / 0.80% / 0.90%` (`2` nhà = **`-24.0%`** thô) · **`UPGRADE_TIME_REDUCTION`** *(Sec)*: `0.25% / 0.30% / 0.35%` (`2` nhà = `-9.0%`) · **`FOCUS_STAT_UNLOCK`** (`Lv.1` Streak / `Lv.6` Bronze / `Lv.11` Iron) |
| 4 | `line_hearth` | `STONE_AGE` | **Bếp Lửa Trại** / **Lò Rèn Đồng** / **Lò Luyện Kim Sắt** | `1×1` (`1`) | `3/3/3` | `5/10/15` | `2` / `1.04` | `0 · 0s` *(tức thì)* | **`*BUILD_COST_DISCOUNT`** *(Q1 thuần phí đặt)*: `0.40% / 0.45% / 0.50%` (`3` nhà = **`-20.25%`** thô, kẹp `-20%`) · **`BUILD_TIME_REDUCTION`** *(Sec)*: `0.15% / 0.18% / 0.21%` (`3` nhà = `-8.1%`) |
| 5 | `line_monument` | `STONE_AGE` | **Đá Dựng** / **Bia Đồng** / **Trụ Mốc Sắt** | `1×1` (`1`) | `3/3/3` | `5/10/15` | `10` / `1.18` | `1 · 900s` *(15m)* | **`*BUILD_TIME_REDUCTION`**: `0.45% / 0.50% / 0.55%` (`3` nhà = **`-22.5%`** thô) · **`EXPAND_TIME_REDUCTION`** *(Sec)*: `0.30% / 0.35% / 0.40%` (`3` nhà = `-15.75%`) |
| 6 | `line_survey` | `BRONZE_AGE` | *(—)* / **Nhà Thư Lại Đồng** *(dùng `bronze_scribe_hall`)* / **Sở Địa Bạ Sắt** | `2×3` (`6`) | `0/2/2` | `0/5/10` | `25` / `1.12` | `2 · 5,400s` | **`*RECRUIT_COST_DISCOUNT`**: `0.80% / 1.00%` (`2` nhà = **`-18.0%`**) · **`LAND_COST_DISCOUNT`** *(Sec)*: `0.80% / 0.90%` (`-17.0%`) · **`EXPAND_TIME_REDUCTION`** *(Sec)*: `0.50% / 0.60%` (`-11.0%`) |
| 7 | `line_workshop` | `BRONZE_AGE` | *(—)* / **Xưởng Thủ Công Đồng** / **Công Xưởng Đúc Sắt** | `3×2` (`6`) | `0/2/2` | `0/5/10` | `55` / `1.22` | `3 · 9,000s` | **`*UPGRADE_TIME_REDUCTION`**: `1.00% / 1.20%` (`2` nhà = **`-22.0%`**) · **`UPGRADE_COST_DISCOUNT`** *(Sec)*: `0.25% / 0.30%` (`-5.5%`) · **`BUILD_TIME_REDUCTION`** *(Sec)*: `0.25% / 0.30%` (`-5.5%`) |
| 8 | `line_council` | `BRONZE_AGE` | *(—)* / **Nhà Hội Đồng** / **Nghị Viện Sắt** | `4×3` (`12`) | `0/1/1` | `0/1/2` | `180` / `1.24` | `4 · 14,400s` | **`*ACTIVE_JOB_SLOTS`**: `+1` slot/cấp (`5` Bronze `Lv.1`, `6` Iron `Lv.2`, `0` cấp chết) · **`FOCUS_FEATURE_UNLOCK`**: `focus_preset_bronze_council` (`Lv.1`: 75m; `Lv.2`: 60/90/120m) |
| 9 | `line_aqueduct` | `IRON_AGE` | *(—)* / *(—)* / **Cầu Dẫn Nước** | `3×2` (`6`) | `0/0/2` | `0/0/5` | `160` / `1.32` | `2 · 7,200s` | **`*ALL_JOB_TIME_REDUCTION`**: `1.50%` (`2` nhà = **`-15.0%`** mọi job Focus; nâng trần Iron `40%→50%`, sàn `>=60s`) · **`LAND_COST_DISCOUNT`** *(Sec)*: `1.00%` (`2` nhà = `-10.0%`) |
| 10 | `line_guildhouse` | `IRON_AGE` | *(—)* / *(—)* / **Thương Hội Sắt** | `3×3` (`9`) | `0/0/1` | `0/0/5` | `130` / `1.20` | `4 · 14,400s` | **`*IRON_HEAVY_UPGRADE_DISCOUNT`**: `2.00%` (`-10.0%` nâng cấp `Lv.11–15`; nâng trần Iron `45%→50%`) · **`RECRUIT_COST_DISCOUNT`** *(Sec)*: `1.60%` (`-8.0%`) |

- **Tổng diện tích tối đa (`104` ô / `23` công trình):** `6×4 + 1×9 + 2×4 + 3×1 + 3×1 + 2×6 + 2×6 + 1×12 + 2×6 + 1×9 =` **`104` ô** (vừa trong `7` chunks = `112` ô, ở `8` chunks = `128` ô dư `24` ô lối đi).
- **Tổng chi phí gross tối đa (`104` ô):** `PLACE_GROSS = 1,026C`, `UPGRADE_GROSS = 30,648C` (trong đó nâng cấp tại Iron `IronUpg = 22,368C`), **`ALL_GROSS = 31,674C`**.

---

## MỤC 2. ĐƯỜNG CONG CHI TIẾT `Lv.1..15` (`line_provisions` & CÁC DÒNG ĐÃ CHỈNH Q2)

### 2.1. Bảng `Lv.1..15` của `line_provisions` (`baseCost=8`, `mult=1.24`, `10m` đặt)

| Cấp (`Lv`) | Band | `ERA-2b` cũ (`/lv` · tổng) | **`ERA-2c` mới (`/lv` · tổng)** | Tỉ lệ bước (`step`) | Giá slot `#1–4` | Giá slot `#5` (`4×`) | Giá slot `#6` (`10×`) |
|---:|---|---|---|---|---:|---:|---:|
| `1` | Stone | `+10.0%` (`+10.0%`) | **`+6.5%` (`+6.5%`)** | `—` | `8C` | `32C` | `80C` |
| `2` | Stone | `+10.0%` (`+20.0%`) | **`+7.0%` (`+13.5%`)** | `1.08×` | `10C` | `40C` | `100C` |
| `3` | Stone | `+10.0%` (`+30.0%`) | **`+7.0%` (`+20.5%`)** | `1.00×` | `12C` | `48C` | `120C` |
| `4` | Stone | `+2.0%` *(gãy)* (`+32.0%`) | **`+7.5%` (`+28.0%`)** | `1.07×` | `15C` | `60C` | `150C` |
| `5` | Stone | `+2.0%` (`+34.0%`) | **`+7.5%` (`+35.5%`)** | `1.00×` | `19C` | `76C` | `190C` |
| `6` | Bronze | `+3.0%` (`+37.0%`) | **`+7.5%` (`+43.0%`)** | `1.00×` | `23C` | `92C` | `230C` |
| `7` | Bronze | `+3.0%` (`+40.0%`) | **`+7.5%` (`+50.5%`)** | `1.00×` | `29C` | `116C` | `290C` |
| `8` | Bronze | `+3.0%` (`+43.0%`) | **`+8.0%` (`+58.5%`)** | `1.07×` | `36C` | `144C` | `360C` |
| `9` | Bronze | `+3.0%` (`+46.0%`) | **`+8.0%` (`+66.5%`)** | `1.00×` | `45C` | `180C` | `450C` |
| `10` | Bronze | `+3.0%` (`+49.0%`) | **`+8.0%` (`+74.5%`)** | `1.00×` | `55C` | `220C` | `550C` |
| `11` | Iron | `+3.0%` (`+52.0%`) | **`+8.0%` (`+82.5%`)** | `1.00×` | `69C` | `276C` | `690C` |
| `12` | Iron | `+3.0%` (`+55.0%`) | **`+8.0%` (`+90.5%`)** | `1.00×` | `85C` | `340C` | `850C` |
| `13` | Iron | `+3.0%` (`+58.0%`) | **`+8.5%` (`+99.0%`)** | `1.06×` | `106C` | `424C` | `1,060C` |
| `14` | Iron | `+3.0%` (`+61.0%`) | **`+8.5%` (`+107.5%`)** | `1.00×` | `131C` | `524C` | `1,310C` |
| `15` | Iron | `+3.0%` (`+64.0%`) | **`+8.5%` (`+116.0%`)** | `1.00×` | `163C` | `652C` | `1,630C` |

```text
Độ dốc COIN_BONUS/cấp (ERA-2b gãy vs ERA-2c mượt):
ERA-2b: [10.0, 10.0, 10.0] \__ [2.0, 2.0] / [3.0 .. 3.0]   (tụt 5x tại Lv.4!)
ERA-2c: [6.5, 7.0, 7.0, 7.5, 7.5, 7.5, 7.5, 8.0, 8.0, 8.0, 8.0, 8.0, 8.5, 8.5, 8.5]  (maxStep = 1.08x)
```

### 2.2. Đối chiếu khắc phục lỗi Q2 trên 4 dòng còn lại (`ERA-2b → ERA-2c`)
1. `line_wisdom`: `1.0% → 0.8%` *(giảm khi sang Bronze)* → đổi thành **`0.70% → 0.80% → 0.90%`** (`UPGRADE_COST`, `maxStep = 1.14×`) + **`0.25% → 0.30% → 0.35%`** (`UPGRADE_TIME`, `maxStep = 1.20×`).
2. `line_hearth`: `0%` tại `Lv.1` *(cấp chết)* → đổi thành **`0.40% → 0.45% → 0.50%`** (`BUILD_COST`, `Lv.1 > 0`, `maxStep = 1.13×`) + **`0.15% → 0.18% → 0.21%`** (`BUILD_TIME`, `maxStep = 1.20×`).
3. `line_monument`: `2.0% → 1.0% → 0.2%` *(rơi 10×)* → đổi thành **`0.45% → 0.50% → 0.55%`** (`BUILD_TIME`, `maxStep = 1.11×`) + **`0.30% → 0.35% → 0.40%`** (`EXPAND_TIME`, `maxStep = 1.17×`).
4. `line_workshop`: `2.0% → 0.8%` *(giảm 2.5× ở Lv.6)* → đổi thành **`1.00% → 1.20%`** (`UPGRADE_TIME`, `maxStep = 1.20×`) + **`0.25% → 0.30%`** (`UPGRADE_COST` & `BUILD_TIME`, `maxStep = 1.20×`).

---

## MỤC 3. CHÍNH SÁCH FOOTPRINT (`a` vs `b` vs `c`) & KIỂM SOÁT TRẦN `O4`

### 3.1. So sánh 3 phương án Footprint (`O2`)
| Phương án | Cơ chế | Tổng diện tích max | Hệ quả GridMap & UX nâng cấp | Số sprite mới cần vẽ | Kết luận |
|---|---|---:|---|---|---|
| **`(a)` Cố định theo max Footprint (`Đề xuất giữ O2`)** | Cả `5` dòng Stone giữ nguyên `2×2 / 3×3 / 2×2 / 1×1 / 1×1` qua mọi Band | **`104` ô** | Nâng cấp `Lv.5→6` và `Lv.10→11` **không bao giờ kẹt va chạm**; vị trí `(x, y)` ổn định tuyệt đối | `12` (`1` Stone `2×2` + `11` Bronze/Iron) | **CHỌN `(a)`** |
| **`(b)` Phình kích thước tại Lv.6/11 + tự dời chỗ** | Ví dụ cho `line_dwelling` `3×3→4×2` hoặc `line_provisions` `2×2→2×3`, `line_wisdom` `2×2→2×3` | `117–123` ô | Nâng cấp xong phiên Focus có thể **tự nhảy vị trí hoặc chặn nâng cấp** nếu quanh nhà đã xây kín | Giảm `1–3` sprite nhưng phá quy hoạch bản đồ | **LOẠI** |
| **`(c)` Bắt đầu `Lv.1` bằng footprint lớn nhất (`2×3`, `4×2`)** | Đặt trước footprint Bronze/Iron từ Stone | `123` ô | Ép Stone đặt công trình `2×3`/`4×2` làm `stone_age_*` cũ sai tọa độ & vượt ngân sách đất Stone (`48–64` ô) | `9–10` nhưng làm hỏng save Stone `O1` | **LOẠI** |

### 3.2. Kiểm toán cộng dồn Lane Building Sub-Caps (`104` ô, `ERA-2c`)
- Kết quả trực tiếp từ `npx tsx scripts/simulateEra2.ts` kiểm tra toàn bộ `Primary + Secondary`:
  - `COIN_BONUS`: `raw = 696.0%` → kẹp trần Era **`+150% / +250% / +350%`** (lưu ý `4` nhà Stone `Lv.5` = `+142%` + Founder `+5%` = `+147%` khớp `+150%` Stone; nhiều mức ở Bronze/Iron tạo nhiều lộ trình đạt trần qua nâng cấp hoặc slot `#5/#6` + dân làng).
  - `UPGRADE_COST_DISCOUNT`: `line_wisdom (24.0%) + line_workshop (5.5%) = 29.5%` → sub-cap **`25.0%`** (+ Elder `-30%` → `-45%`, + `line_guildhouse` `-10%` `Lv.11–15` → **`-50%`**).
  - `UPGRADE_TIME_REDUCTION`: `line_workshop (22.0%) + line_wisdom (9.0%) = 31.0%` → sub-cap **`25.0%`** (+ Mason `-20%` → `-40%`).
  - `BUILD_COST_DISCOUNT`: `line_hearth (20.25%)` → sub-cap **`20.0%`** (+ Smith `-20%` → **`-35%`**).
  - `BUILD_TIME_REDUCTION`: `line_monument (22.5%) + line_hearth (8.1%) + line_workshop (5.5%) = 36.1%` → sub-cap **`25.0%`** (+ Mason `-20%` → `-40%`).
  - `EXPAND_TIME_REDUCTION`: `line_monument (15.75%) + line_survey (11.0%) = 26.8%` → sub-cap **`25.0%`** (+ Architect `-20%` → `-40%`).
  - `RECRUIT_COST_DISCOUNT`: `line_survey (18.0%) + line_guildhouse (8.0%) = 26.0%` → sub-cap **`20.0%`** (+ Metallurgist `-20%` → **`-35%`**).
  - `LAND_COST_DISCOUNT`: `line_survey (17.0%) + line_aqueduct (10.0%) = 27.0%` → sub-cap **`25.0%`** (+ Woodworker `-40%` → **`-45%`**).
  - `ALL_JOB_TIME_REDUCTION`: `line_aqueduct (15.0%)` → **`15.0%`** (nâng trần tổng thời gian Iron `40% → 50%`, sàn cứng `>= 60s`).
  - `ACTIVE_JOB_SLOTS`: `4` mặc định + `line_council (+2)` = **`6` slot song song**.
  - **Không một hiệu ứng phụ nào vượt mặt hoặc lấn át hiệu ứng chính chuyên biệt** (`Primary` luôn lớn hơn `2.1×–3.3×` so với `Secondary` trên cùng làn, và tổng thô nằm gọn ở mức `20%–36%` sát trần `20–25%`).

---

## MỤC 4. MÔ HÌNH DỮ LIỆU ĐA HIỆU ỨNG, HIỂN THỊ UI & TÁC ĐỘNG CODEBASE

### 4.1. Cấu trúc dữ liệu `UnifiedBuildingLine` đề xuất (bổ sung cho `src/core/civilization/`)
```ts
export interface LineEffectDefinition {
  readonly lane: EffectLane;
  readonly isPrimary: boolean;
  readonly rateAtLevel: (level: number) => number; // Áp dụng từ Lv.1..maxLevel, monotonic non-decreasing
  readonly labelKey: string;
}

export interface SkinBandSpec {
  readonly bandId: 'STONE' | 'BRONZE' | 'IRON';
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly nameKey: string;
  readonly spriteId: string;
}

export interface UnifiedBuildingLine {
  readonly lineId: string;
  readonly unlockEra: CivilizationEra;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly baseCost: number;
  readonly costMultiplier: number;
  readonly slotCostMult?: (slotIndex1Based: number) => number; // line_provisions: #1..4=1x, #5=4x, #6=10x
  readonly buildLimitByEra: Record<CivilizationEra, number>;
  readonly maxLevelByEra: Record<CivilizationEra, number>;
  readonly placeJob: { readonly crew: number; readonly durationSeconds: number };
  readonly effects: readonly LineEffectDefinition[]; // 1..3 hieu ung kich hoat ngay tu Lv.1
  readonly skinBands: readonly SkinBandSpec[];
  readonly functionalUnlocks?: readonly { readonly level: number; readonly unlockId: string }[];
}
```

### 4.2. Yêu cầu hiển thị UI (`BuildingCatalogPanel`, Inspector & `O6-B Slot-Scaled`)
1. **Hiển thị đa hiệu ứng tại cấp hiện tại & cấp kế tiếp:** Thẻ công trình liệt kê đầy đủ `1–3` hiệu ứng đang có ở `Lv.1+`: gắn nhãn/ngôi sao **`Primary`** cho hiệu ứng chính lên dòng đầu, các **`Secondary`** phía dưới; khi nâng cấp hiển thị rõ từng dòng `+X% → +Y%` (hoặc tổng đóng góp hiện tại của căn nhà + phần tăng ở cấp tiếp theo) và biểu tượng Band kế tiếp (`Lv.6` / `Lv.11`) khi sắp lên ngưỡng tiến hóa hình ảnh.
2. **Hiển thị minh bạch giá nhân hệ số slot (`O6-B Slot-Scaled`) để tránh gây bất ngờ:**
   - Trong `BuildingCatalogPanel` và hộp thoại xác nhận đặt mới `line_provisions`, **nút Đặt luôn hiện đúng số Coins thực tế phải trả cho slot tiếp theo** (ví dụ slot `#5` hiện **`32C`** — hoặc sau giảm giá `applyCostDiscount`), kèm huy hiệu/chú thích nhỏ ngay cạnh giá: **`Slot #5 (×4)`** / **`Slot #6 (×10)`** và giải thích 1 dòng *"Slot mở rộng ở Era sau áp hệ số chi phí tương ứng cân bằng nâng cấp"*.
   - Nâng cấp từng căn nhà cũng dùng đúng `slotMult` của căn nhà đó và hiển thị rõ mức giá từng cấp trên nút `Upgrade`.

### 4.3. Kế hoạch Migration `v7 → v8`, `Awards`, `StatsView` & `RewardHelpModal`
1. **Migration (`CURRENT_SCHEMA_VERSION: 7 → 8`, `CURRENT_CIVILIZATION_SCHEMA_VERSION: 2 → 3`):**
   - Stone: `study_cave → line_dwelling`, `elder_hut → line_wisdom`, `campfire → line_hearth`, `totem → line_monument`, hợp nhất `foraging_post + food_cache → line_provisions` (`2×2`, giữ nguyên `(x, y)` giải phóng `2` ô dưới mỗi `food_cache`; nếu tổng số > `4`, giữ `4` căn cấp cao nhất, hoàn trả `100% paidOld + job.paidCoins` cho mọi chênh lệch/căn dư).
   - Dev/test save Bronze/Iron cũ: `bronze_watchtower / bronze_scribe_hall → line_survey`, `bronze_craft_workshop / bronze_forge / iron_foundry → line_workshop`, `bronze_town_hall / iron_senate → line_council` (clamp `level <= 2` + hoàn tiền phần dư), `iron_aqueduct → line_aqueduct`, `iron_guildhouse → line_guildhouse`. Các nhà trang trí/kinh tế trùng lặp cũ (`bronze_market_stall`, `bronze_apiary`, `bronze_grain_silo`, `bronze_irrigated_field`, `iron_milestone_arch`, `iron_watermill`, `iron_quarry`, `iron_canal_wharf`) hoàn `100%` Coins đã chi vào `economy.focusCoins`.
2. **Tác động `Awards` (`src/core/awards/awardsCatalog.ts`):**
   - `builder` (`1/3/6/10/15` nhà): không đổi ngưỡng; tổng tối đa mới `23` công trình vẫn vượt `15`.
   - `master_builder` (`1/3/5/7/9` nhà đạt `Lv.5`): giữ nguyên ngưỡng (nhiều dòng đạt `Lv.5–15`).
   - `5` thành tựu Iron: ánh xạ `iron_hall_architect` → nâng `line_dwelling` lên Band Iron (`Lv >= 11`) hoặc xây `line_aqueduct`; `iron_guild` → `line_guildhouse`; `iron_senate` → nâng `line_council` lên `Lv.2`; `iron_master` → đạt trần Iron / tổng cấp dòng Iron. Thành tựu đã mở ở `v7` được bảo toàn một chiều.
3. **Tác động `StatsView` & `RewardHelpModal`:**
   - `StatsView`: kiểm tra `line_wisdom` đạt `Lv.1 / Lv.6 / Lv.11` thay cho kiểm tra `id` tách rời `elder_hut / scribe_hall / chronicle_archive`.
   - `RewardHelpModal`: cập nhật phần `Section 4` đọc trực tiếp bảng hằng số unified lines + trần `O4` (`+150% / +250% / +350%`, trần giảm phí/thời gian và sàn `60s`), bỏ chữ nhắc `foraging_post`/`food_cache` cũ.

---

## MỤC 5. KẾT QUẢ KIỂM ĐỊNH MÔ PHỎNG (`ERA-2b` vs `ERA-2c`, `MEDIUM`: `2,200C/480m` & `12,000C/2,100m`)

### 5.1. `B1` — Kiểm định tốc độ hoàn thành Era `>= 20%` (`OPTIMAL` vs `NO_INVEST`)

| Hồ sơ | Bản | `NO_INVEST` (`S→B` / `B→I`) | `PAYBACK_GREEDY` | `COIN_LANE_FIRST` | `BALANCED` | `DISCOUNT_ONLY` | `OPTIMAL` vs `NO_INVEST` (`S→B` / `B→I`) | Kết quả `>= 20%` |
|---|---|---|---|---|---|---|---|---|
| **`1h/d`** (`60`) | **`ERA-2b`** | `d13` (`780m`) / `d78` (`65d`) | `d10` / `d43` (`33d`) | **`d9` / `d42` (`33d`)** | `d10` / `d44` (`34d`) | `d24` / `d118` (`94d`) | `30.8%` / `49.2%` | PASS |
| **`1h/d`** (`60`) | **`ERA-2c`** | `d13` (`780m`) / `d78` (`65d`) | **`d10` (`600m`) / `d41` (`31d`, `2460m`)** | `d10` / `d41` (`31d`) | `d10` / `d41` (`31d`, max `d82`) | `d25` / `d119` (`94d`) | **`23.1%` / `52.3%`** | **PASS 2/2** |
| **`2h/d`** (`60×2`) | **`ERA-2b`** | `d7` (`840m`) / `d45` (`38d`) | **`d5` / `d22` (`17d`)** | `d5` / `d22` (`17d`) | `d5` / `d22` (`17d`) | `d14` / `d66` (`52d`) | `28.6%` / `55.3%` | PASS |
| **`2h/d`** (`60×2`) | **`ERA-2c`** | `d7` (`840m`) / `d45` (`38d`) | `d6` (`5.5d`) / `d22` (`16d`) | `d6` (`5.5d`) / `d22` (`16d`) | **`d5` (`600m`) / `d21` (`16d`, `2520m`)** *(max `d43`)* | `d14` / `d67` (`53d`) | **`28.6%` / `57.9%`** | **PASS 2/2** |
| **`4h/d`** (`60×4`) | **`ERA-2b`** | `d4` (`3.75d`) / `d25` (`21d`) | **`d3` (`2.5d`) / `d12` (`9d`)** | `d3` / `d12` (`9d`) | `d4` / `d13` (`9d`) | `d8` / `d36` (`28d`) | `25.0%` / `57.1%` | PASS |
| **`4h/d`** (`60×4`) | **`ERA-2c`** | `d4` (`3.75d`) / `d25` (`21d`) | **`d3` (`2.75d`, `660m`) / `d11` (`8d`, `2640m`)** | `d3` / `d11` (`8d`) | `d3` / `d12` (`9d`) | `d8` / `d36` (`28d`) | **`25.0%` / `61.9%`** | **PASS 2/2** |

- **Nhận xét quan trọng:** Ở `2h/d`, chiến lược **`BALANCED`** (phối hợp `line_dwelling` + Crafter + `line_provisions` + `line_wisdom`) dẫn đầu cả `S→B` (`d5`) lẫn `B→I` (`d21`, Bronze `16d`, max Iron `d43`), chứng minh thiết kế đa hiệu ứng mượt khuyến khích đầu tư cân bằng thay vì thuần 1 nút bấm; `DISCOUNT_ONLY_EXPLOIT` vẫn chậm hơn `~3×`.

### 5.2. `B2` — Kiểm tra Anti-Skip (`480m` Stone / `2,100m` Bronze)
- Giữ nguyên hiệu lực 100%: `5m/d` (`S→B d123`), `10m/d` (`d85`), `15m/d` (`d67`), `25m/d` (`d38`), kịch bản worst-case `68.9C/d @ 5m/d` bị khóa cứng đến `d96` (`S→B`) / `d420` (`B→I`). Người chơi thật ở `1h/2h/4h/d` đạt `600m / 600m / 660m >= 480m` và `2,460–2,640m >= 2,100m` nên **Coins luôn là nút thắt 100%**.

### 5.3. `B3 + B4` — Kiểm toán Giá trị Tổng hợp Đa hiệu ứng (`10` dòng, `104` ô)

| Dòng | Chi phí (`1u` / tất cả) | Tổng tiết kiệm / thu `Coins` | Lời ròng `Coins` (`net`) | Thời gian tiết kiệm (`60m` sessions vs `buildSelf`) | Ghi chú `B3/B4` |
|---|---:|---:|---:|---|---|
| `line_provisions` (`6u`) | `806C` / `14,517C` | `26,460C` | **`+11,943C`** | `—` (`buildSelf=60m`) | B3 PASS mạnh; `+696%` thô kẹp sạch theo trần Era |
| `line_dwelling` (`1u`) | `2,376C` / `2,376C` | `0C` *(chứa 30 dân)* | `-2,376C` | `—` (`60m`) | Mở khóa toàn bộ `30` dân tuyển + buff `+110%` Coin + preset |
| `line_wisdom` (`2u`) | `2,216C` / `4,432C` | `7,356C` | **`+2,924C`** | **`1,557m` (`25.9` phiên vs `240m`)** | B3 + B4 PASS; `UPGRADE_COST -24%` + `UPGRADE_TIME -9%` |
| `line_hearth` (`3u`) | `39C` / `117C` | `205C` | **`+88C`** | **`130m` (`2.2` phiên vs `0m`)** | B3 + B4 PASS dù đã bỏ giảm mở đất (`Q1`) |
| `line_monument` (`3u`) | `609C` / `1,827C` | `0C` | `-1,827C` | **`408m` (`6.8` phiên vs `45m`, `9.1×`)** | B4 PASS (giảm build `-22.5%` + expand `-15.8%`) |
| `line_survey` (`2u`) | `437C` / `874C` | `1,811C` | **`+937C`** | `33m` (`expand -11%`) | B3 PASS (`RECRUIT 1,769C` + `LAND 42C` + `EXPAND_TIME`) |
| `line_workshop` (`2u`) | `1,576C` / `3,152C` | `1,686C` *(không lấn `line_wisdom`)* | `-1,466C` *(dòng thời gian)* | **`3,895m` (`64.9` phiên vs `300m`, `13×`)** | B4 PASS; secondary `UPGRADE_COST` hỗ trợ vừa phải (`5.5%`) |
| `line_council` (`1u`) | `403C` / `403C` | `0C` *(+2 job slots)* | `-403C` | `—` (`240m`) | `0` cấp chết (`Lv.1` Bronze, `Lv.2` Iron) |
| `line_aqueduct` (`2u`) | `1,504C` / `3,008C` | `25C` | `-2,983C` | **`1,850m` (`30.8` phiên vs `240m`, `7.7×`)** | B4 PASS (`ALL_JOB_TIME -15%` + `LAND_COST -10%`) |
| `line_guildhouse` (`1u`) | `968C` / `968C` | `3,023C` | **`+2,055C`** | `—` (`240m`) | B3 PASS (`IRON_HEAVY_UPG 2,237C` + `RECRUIT 786C`) |

### 5.4. `B5` — Kiểm toán `O6-B Slot-Scaled` trên đường cong mới (`ERA-2c`)
- `line_provisions` (`base=8`, `mult=1.24`): `Lv.1` gốc = `8C` (`+6.5%`, `1.23 C/+1%`), `Lv.1→5` = `64C` (`+35.5%`, `1.80 C/+1%`) vs nâng cấp `Lv.5→6` = `23C` (`+7.5%`, `3.07 C/+1%`).
- Khi áp dụng **`O6_B_SLOT_SCALED` (`#5 = 4× = 32C`, `#6 = 10× = 80C`)**: slot `#5` tại `Lv.1` = **`32C`** (`4.92 C/+1%`), `Lv.1→5` = **`256C`** (**`7.21 C/+1%`**, cao hơn `Lv.5→6` `3.07 C/+1%`), đảm bảo người chơi ưu tiên nâng nhà cũ sang diện mạo Bronze trước khi mở ô `#5`. Tiến độ `2h/d COIN_LANE_FIRST`: `O6_B_SLOT_SCALED` đạt `S→B d6`, `B→I d22`, chạm trần `+250%` ở `d10`, `IronMax d44` (gần như tương đương `O6_B_RAW` `d43` và `O6_C_FLOOR_LV6` `d21`/`d43`).
