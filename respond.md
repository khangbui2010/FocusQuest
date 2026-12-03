# BÁO CÁO NGHIỆM THU MILESTONE ERA-2c — CÔNG TRÌNH NHIỀU HIỆU ỨNG, ĐƯỜNG CONG MƯỢT, CHỈNH CHỦ ĐỀ

> **TRẠNG THÁI BẮT BUỘC:** **HOÀN TẤT THIẾT KẾ & MÔ PHỎNG (`ERA-2c`) — CHƯA SỬA MÃ GAME, CHƯA KIỂM CHỨNG TRÊN CHROME THẬT.**
> - **Phạm vi tuân thủ:** Tuyệt đối **không sửa** `src/`, `public/`, `__tests__/`, schema save, `i18n`, `package.json`, `public/manifest.json`, `docs/design_numbers.json`. Cờ `ERA_ADVANCE_ENABLED` vẫn giữ nguyên **`false`**.
> - **Tệp đã cập nhật:** `scripts/simulateEra2.ts`, `docs/design_unified_buildings.md`, `docs/ERA_ASSET_PLAN.md`, `docs/MILESTONE_DIGEST.md`, `docs/reports_archive/INDEX.md`, `PROJECT_STATUS.md`, xoay vòng báo cáo sang `docs/reports/report_era2b.md` & `docs/reports_archive/report_5c2c2.md`, và `/respond.md`.

---

## 1. TÓM TẮT ĐIỀU CHỈNH CỐT LÕI (`Q1` · `Q2` · `Q3`)

1. **`Q1` — Chỉnh chủ đề `line_survey` & `line_hearth`:**
   - `line_survey` (`2×3`, mở ở Bronze): định danh lại thành **Nhà Thư Lại Đồng / Sở Địa Bạ Sắt** (*Bronze Scribe Hall* / *Iron Registry Hall*), tái sử dụng nguyên bản sprite **`bronze_scribe_hall`** (`32×48`, khớp 100% `2×3`); hiệu ứng chính **`RECRUIT_COST_DISCOUNT`**, kèm 2 hiệu ứng phụ theo chủ đề hành chính/đăng bạ đất là **`LAND_COST_DISCOUNT`** và **`EXPAND_TIME_REDUCTION`**.
   - `line_hearth` (`1×1`, mở ở Stone): tách bỏ giảm giá mở đất; chuyển thành trạm nền móng thuần giảm xây: **`*BUILD_COST_DISCOUNT`** (`Primary`) + **`BUILD_TIME_REDUCTION`** (`Secondary`).
2. **`Q2` — Toàn bộ `18/18` đường cong mượt, đơn điệu tăng, `0` cấp chết:**
   - Sửa sạch toàn bộ `5` đường cong từng gãy/tụt ở `ERA-2b`: `line_provisions` (bỏ kiểu nhảy `10%→2%→3%`), `line_wisdom` (bỏ tụt `1.0%→0.8%`), `line_hearth` (bỏ `0%` tại `Lv.1`), `line_monument` (bỏ rơi `2.0%→1.0%→0.2%`), `line_workshop` (bỏ tụt `2.0%→0.8%`).
   - Kết quả kiểm tra từ simulator: **`18/18` đường cong** đều đạt `monotonic = YES`, `zero = NO` (`Lv.1 > 0`), và tỉ lệ bước kề **`maxStep = 1.00×..1.25×`**.
3. **`Q3` — Đa hiệu ứng (`1–3`) kích hoạt ngay từ `Lv.1`:**
   - **`7/10` dòng** có `2–3` hiệu ứng kinh tế kích hoạt ngay từ `Lv.1`; **`3/10` dòng** giữ `1` hiệu ứng số (`line_provisions`, `line_dwelling` + unlock preset, `line_council` + unlock preset).
   - Phủ đủ toàn bộ **`12` làn** yêu cầu (`COIN_BONUS`, `VILLAGER_CAPACITY`, `UPGRADE_COST_DISCOUNT`, `UPGRADE_TIME_REDUCTION`, `BUILD_COST_DISCOUNT`, `BUILD_TIME_REDUCTION`, `EXPAND_TIME_REDUCTION`, `RECRUIT_COST_DISCOUNT`, `LAND_COST_DISCOUNT`, `ALL_JOB_TIME_REDUCTION`, `IRON_HEAVY_UPGRADE_DISCOUNT`, `ACTIVE_JOB_SLOTS`), mỗi dòng giữ đúng **`1` `*Primary` duy nhất** không trùng nhau và mọi `Secondary` có giá trị hợp lý, không lấn át dòng chuyên biệt.

---

## 2. BẢNG `10` DÒNG CÔNG TRÌNH THỐNG NHẤT (`ERA-2c`)

> Tổng diện tích tối đa: **`104` ô (`23` công trình)** · `PLACE_GROSS = 1,026C` · `UPGRADE_GROSS = 30,648C` (`IronUpg = 22,368C`) · **`ALL_GROSS = 31,674C`**.

| # | `lineId` | Era mở | Tên 3 Band (`Stone` / `Bronze` / `Iron`) | Footprint | `lim` (`S/B/I`) | `maxLv` | `base / mult` · `place` | Hiệu ứng kích hoạt từ `Lv.1` & Tỉ lệ/cấp (`Lv.1–5` · `Lv.6–10` · `Lv.11–15`) | Asset |
|---:|---|---|---|---|---:|---:|---|---|---|
| 1 | `line_provisions` | `STONE_AGE` | **Kho Lương Sàn** (*Stilt Granary*) / **Kho Ngũ Cốc Đồng** (*Bronze Granary*) / **Xưởng Tiếp Tế Sắt** (*Iron Supply Depot*) | `2×2` | `4/5/6` | `5/10/15` | `8C` (`#5=4×`, `#6=10×`) / `1.24` · `1·600s` | **`*COIN_BONUS`**: `+6.5/7.0/7.0/7.5/7.5%` · `+7.5/7.5/8.0/8.0/8.0%` · `+8.0/8.0/8.5/8.5/8.5%` (`+116%/cụm`) | Vẽ mới cả 3 Band (`32×32`) |
| 2 | `line_dwelling` | `STONE_AGE` | **Hang Trú Ẩn** (*Study Cave*) / **Nhà Dài Gạch** (*Mudbrick Longhouse*) / **Đại Sảnh Sắt** (*Iron Great Hall*) | `3×3` | `1/1/1` | `5/10/15` | `12C` / `1.32` · `1·3,600s` | **`*VILLAGER_CAPACITY`**: `+2` dân/cấp (`10/20/30` + `1` Founder = `31`) · `focus_preset_cave_retreat` (`Lv.1`) | Tái dùng Stone (`study_cave`); vẽ mới B & I (`48×48`) |
| 3 | `line_wisdom` | `STONE_AGE` | **Lều Trưởng Lão** (*Elder Hut*) / **Phòng Hiền Giả** (*Scholar's Chamber*) / **Kho Biên Niên Sử** (*Chronicle Archive*) | `2×2` | `2/2/2` | `5/10/15` | `22C` / `1.24` · `2·7,200s` | **`*UPGRADE_COST_DISCOUNT`**: `0.70% / 0.80% / 0.90%` (`-24.0%`) · **`UPGRADE_TIME_REDUCTION`** *(Sec)*: `0.25% / 0.30% / 0.35%` (`-9.0%`) · `FOCUS_STAT_UNLOCK` | Tái dùng Stone (`elder_hut`); vẽ mới B & I (`32×32`) |
| 4 | `line_hearth` | `STONE_AGE` | **Bếp Lửa Trại** (*Campfire*) / **Lò Rèn Đồng** (*Bronze Forge-Hearth*) / **Lò Luyện Kim Sắt** (*Iron Smelter*) | `1×1` | `3/3/3` | `5/10/15` | `2C` / `1.04` · `0·0s` | **`*BUILD_COST_DISCOUNT`**: `0.40% / 0.45% / 0.50%` (`-20.25%`) · **`BUILD_TIME_REDUCTION`** *(Sec)*: `0.15% / 0.18% / 0.21%` (`-8.1%`) | Tái dùng Stone (`campfire`); vẽ mới B & I (`16×16`) |
| 5 | `line_monument` | `STONE_AGE` | **Đá Dựng** (*Standing Stone*) / **Bia Đồng** (*Bronze Stele*) / **Trụ Mốc Sắt** (*Iron Milestone Pillar*) | `1×1` | `3/3/3` | `5/10/15` | `10C` / `1.18` · `1·900s` | **`*BUILD_TIME_REDUCTION`**: `0.45% / 0.50% / 0.55%` (`-22.5%`) · **`EXPAND_TIME_REDUCTION`** *(Sec)*: `0.30% / 0.35% / 0.40%` (`-15.75%`) | Tái dùng Stone (`totem`); vẽ mới B & I (`16×16`) |
| 6 | `line_survey` | `BRONZE_AGE` | *(—)* / **Nhà Thư Lại Đồng** (*Bronze Scribe Hall*) / **Sở Địa Bạ Sắt** (*Iron Registry Hall*) | `2×3` | `0/2/2` | `0/5/10` | `25C` / `1.12` · `2·5,400s` | **`*RECRUIT_COST_DISCOUNT`**: `0.80% / 1.00%` (`-18.0%`) · **`LAND_COST_DISCOUNT`** *(Sec)*: `0.80% / 0.90%` (`-17.0%`) · **`EXPAND_TIME_REDUCTION`** *(Sec)*: `0.50% / 0.60%` (`-11.0%`) | Tái dùng B (`bronze_scribe_hall`); vẽ mới I (`32×48`) |
| 7 | `line_workshop` | `BRONZE_AGE` | *(—)* / **Xưởng Thủ Công Đồng** (*Bronze Craft Workshop*) / **Công Xưởng Đúc Sắt** (*Iron Foundry*) | `3×2` | `0/2/2` | `0/5/10` | `55C` / `1.22` · `3·9,000s` | **`*UPGRADE_TIME_REDUCTION`**: `1.00% / 1.20%` (`-22.0%`) · **`UPGRADE_COST_DISCOUNT`** *(Sec)*: `0.25% / 0.30%` (`-5.5%`) · **`BUILD_TIME_REDUCTION`** *(Sec)*: `0.25% / 0.30%` (`-5.5%`) | **Tái dùng 100%** B & I (`48×32`) |
| 8 | `line_council` | `BRONZE_AGE` | *(—)* / **Nhà Hội Đồng** (*Bronze Town Hall*) / **Nghị Viện Sắt** (*Iron Senate*) | `4×3` | `0/1/1` | `0/1/2` | `180C` / `1.24` · `4·14,400s` | **`*ACTIVE_JOB_SLOTS`**: `+1`/cấp (`5` Bronze, `6` Iron, `0` cấp chết) · `focus_preset_bronze_council` (`Lv.1` 75m; `Lv.2` 60/90/120m) | **Tái dùng 100%** B & I (`64×48`) |
| 9 | `line_aqueduct` | `IRON_AGE` | *(—)* / *(—)* / **Cầu Dẫn Nước** (*Iron Aqueduct*) | `3×2` | `0/0/2` | `0/0/5` | `160C` / `1.32` · `2·7,200s` | **`*ALL_JOB_TIME_REDUCTION`**: `1.50%` (`-15.0%` mọi job, trần Iron `50%`, sàn `>=60s`) · **`LAND_COST_DISCOUNT`** *(Sec)*: `1.00%` (`-10.0%`) | **Tái dùng 100%** I (`48×32`) |
| 10 | `line_guildhouse` | `IRON_AGE` | *(—)* / *(—)* / **Thương Hội Sắt** (*Iron Guildhouse*) | `3×3` | `0/0/1` | `0/0/5` | `130C` / `1.20` · `4·14,400s` | **`*IRON_HEAVY_UPGRADE_DISCOUNT`**: `2.00%` (`-10.0%` nâng cấp `Lv.11–15`) · **`RECRUIT_COST_DISCOUNT`** *(Sec)*: `1.60%` (`-8.0%`) | **Tái dùng 100%** I (`48×48`) |

---

## 3. ĐƯỜNG CONG `Lv.1..15` (`line_provisions`) & KIỂM ĐỊNH ĐỘ DỐC (`Q2`)

### 3.1. Bảng `Lv.1..15` của `line_provisions` (`baseCost=8`, `mult=1.24`, đặt `10m`)
| `Lv` | Band | `ERA-2b` cũ (`/lv` · tổng) | **`ERA-2c` mới (`/lv` · tổng)** | `step` | Giá slot `#1–4` | Giá `#5` (`4×`) | Giá `#6` (`10×`) |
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

### 3.2. Biểu đồ độ dốc & 4 đường cong khác đã sửa lỗi Q2
```text
ERA-2b: [10.0, 10.0, 10.0] \__ [2.0, 2.0] / [3.0 .. 3.0]         (tụt 5x tại Lv.4)
ERA-2c: [6.5, 7.0, 7.0, 7.5, 7.5, 7.5, 7.5, 8.0, 8.0, 8.0, 8.0, 8.0, 8.5, 8.5, 8.5]  (maxStep = 1.08x)
```
- `line_wisdom`: bỏ tụt `1.0% → 0.8%` → **`0.70% → 0.80% → 0.90%`** (`UPGRADE_COST`, `maxStep = 1.14×`) + **`0.25% → 0.30% → 0.35%`** (`UPGRADE_TIME`, `maxStep = 1.20×`).
- `line_hearth`: bỏ `0%` Lv.1 → **`0.40% → 0.45% → 0.50%`** (`BUILD_COST`, `maxStep = 1.13×`) + **`0.15% → 0.18% → 0.21%`** (`BUILD_TIME`, `maxStep = 1.20×`).
- `line_monument`: bỏ rơi `2.0% → 1.0% → 0.2%` → **`0.45% → 0.50% → 0.55%`** (`BUILD_TIME`, `maxStep = 1.11×`) + **`0.30% → 0.35% → 0.40%`** (`EXPAND_TIME`, `maxStep = 1.17×`).
- `line_workshop`: bỏ tụt `2.0% → 0.8%` → **`1.00% → 1.20%`** (`UPGRADE_TIME`, `maxStep = 1.20×`) + **`0.25% → 0.30%`** (`UPGRADE_COST` & `BUILD_TIME`, `maxStep = 1.20×`).

---

## 4. KẾT QUẢ SIMULATOR (`ERA-2b` vs `ERA-2c`) & HIỂN THỊ UI (`O6-B SLOT-SCALED`)

### 4.1. `B1` — Tốc độ hoàn thành Era (`MEDIUM`: `2,200C/480m`, `12,000C/2,100m`)
| Hồ sơ | Bản | `NO_INVEST` (`S→B` / `B→I`) | `PAYBACK_GREEDY` | `COIN_LANE_FIRST` | `BALANCED` | `DISCOUNT_ONLY` | `OPTIMAL` vs `NO_INVEST` (`S→B` / `B→I`) | `>= 20%` |
|---|---|---|---|---|---|---|---|---|
| `1h/d` | `ERA-2b` | `d13` / `d78` (`65d`) | `d10` / `d43` (`33d`) | `d9` / `d42` (`33d`) | `d10` / `d44` (`34d`) | `d24` / `d118` | `30.8%` / `49.2%` | PASS |
| **`1h/d`** | **`ERA-2c`** | `d13` (`780m`) / `d78` (`65d`) | **`d10` (`600m`) / `d41` (`31d`, `2460m`)** | `d10` / `d41` (`31d`) | `d10` / `d41` (`31d`, max `d82`) | `d25` / `d119` (`94d`) | **`23.1%` / `52.3%`** | **PASS** |
| `2h/d` | `ERA-2b` | `d7` / `d45` (`38d`) | `d5` / `d22` (`17d`) | `d5` / `d22` (`17d`) | `d5` / `d22` (`17d`) | `d14` / `d66` | `28.6%` / `55.3%` | PASS |
| **`2h/d`** | **`ERA-2c`** | `d7` (`840m`) / `d45` (`38d`) | `d6` / `d22` (`16d`) | `d6` / `d22` (`16d`) | **`d5` (`600m`) / `d21` (`16d`, `2520m`)** *(max `d43`)* | `d14` / `d67` (`53d`) | **`28.6%` / `57.9%`** | **PASS** |
| `4h/d` | `ERA-2b` | `d4` / `d25` (`21d`) | `d3` / `d12` (`9d`) | `d3` / `d12` (`9d`) | `d4` / `d13` (`9d`) | `d8` / `d36` | `25.0%` / `57.1%` | PASS |
| **`4h/d`** | **`ERA-2c`** | `d4` (`3.75d`) / `d25` (`21d`) | **`d3` (`2.75d`, `660m`) / `d11` (`8d`, `2640m`)** | `d3` / `d11` (`8d`) | `d3` / `d12` (`9d`) | `d8` / `d36` (`28d`) | **`25.0%` / `61.9%`** | **PASS** |

- Ở `2h/d`, **`BALANCED`** vượt cả `PAYBACK_GREEDY` & `COIN_LANE_FIRST` (`S→B d5`, `B→I d21`, Bronze `16d`, max Iron `d43`), xác nhận thiết kế đa hiệu ứng mượt khuyến khích đầu tư cân bằng thay vì dồn một nút.

### 4.2. `B2` — Anti-Skip (`480m` / `2,100m`)
- `5m/d`: `S→B d123 (615m)`, `B→I d>400` · `10m/d`: `d85 (850m)` · `15m/d`: `d67 (1,005m)` · `25m/d`: `d38 (950m)`, `B→I d239 (5,975m)`.
- Kịch bản cực đoan `68.9C/d @ 5m/d` đạt Coins ở `d32 (160m < 480m)` vẫn bị khóa thời gian tới **`d96`** (`S→B`) / **`d420`** (`B→I`); `76.4C/d @ 10m/d` bị khóa tới **`d48`** / **`d210`**. Người chơi thật đạt `600–660m` (Stone) & `2,460–2,640m` (Bronze) → **Coins luôn là nút thắt 100%**.

### 4.3. `B3 + B4` — Giá trị từng dòng & Cộng dồn `12` Lane Sub-Caps (`104` ô)
| Dòng | Chi phí (`1u` / tất cả) | Thu / Tiết kiệm `Coins` | Lời ròng (`net`) | Thời gian tiết kiệm (`60m` sessions vs `buildSelf`) |
|---|---:|---:|---:|---|
| `line_provisions` (`6u`) | `806C` / `14,517C` | `26,460C` | **`+11,943C`** | `—` (`60m`) |
| `line_dwelling` (`1u`) | `2,376C` / `2,376C` | `0C` *(30 dân)* | `-2,376C` | `—` (`60m`) |
| `line_wisdom` (`2u`) | `2,216C` / `4,432C` | `7,356C` | **`+2,924C`** | **`1,557m` (`25.9` phiên vs `240m`)** |
| `line_hearth` (`3u`) | `39C` / `117C` | `205C` | **`+88C`** | **`130m` (`2.2` phiên vs `0m`)** |
| `line_monument` (`3u`) | `609C` / `1,827C` | `0C` | `-1,827C` | **`408m` (`6.8` phiên vs `45m`, `9.1×`)** |
| `line_survey` (`2u`) | `437C` / `874C` | `1,811C` | **`+937C`** | `33m` (`expand -11%`) |
| `line_workshop` (`2u`) | `1,576C` / `3,152C` | `1,686C` *(không lấn `line_wisdom`)* | `-1,466C` | **`3,895m` (`64.9` phiên vs `300m`, `13×`)** |
| `line_council` (`1u`) | `403C` / `403C` | `0C` *(+2 slots)* | `-403C` | `—` (`240m`) |
| `line_aqueduct` (`2u`) | `1,504C` / `3,008C` | `25C` | `-2,983C` | **`1,850m` (`30.8` phiên vs `240m`, `7.7×`)** |
| `line_guildhouse` (`1u`) | `968C` / `968C` | `3,023C` | **`+2,055C`** | `—` (`240m`) |

- **Kiểm tra cộng dồn `12` làn Building Sub-Caps:**
  `COIN_BONUS: 696.0% → 350.0%` · `VILLAGER_CAPACITY: 30` · `UPGRADE_COST: 29.5% → 25.0%` · `UPGRADE_TIME: 31.0% → 25.0%` · `BUILD_COST: 20.2% → 20.0%` · `BUILD_TIME: 36.1% → 25.0%` · `EXPAND_TIME: 26.8% → 25.0%` · `RECRUIT_COST: 26.0% → 20.0%` · `LAND_COST: 27.0% → 25.0%` · `ACTIVE_JOB_SLOTS: 2` · `ALL_JOB_TIME: 15.0%` · `IRON_HEAVY_UPGRADE: 10.0%`. Mọi `Secondary` đều nhỏ hơn `Primary` cùng làn `2.1×–3.3×`.

### 4.4. `B5` — `O6-B Slot-Scaled` & Yêu cầu Hiển thị UI
- Với `line_provisions` (`base=8C`, `mult=1.24`): nếu không nhân slot, slot `#5` ở `Lv.1` chỉ tốn `8C` (`1.23 C/+1%`) và `Lv.1→5` tốn `64C` (`1.80 C/+1%`), rẻ hơn `Lv.5→6` (`23C`, `3.07 C/+1%`). Khi áp **`O6-B Slot-Scaled` (`#5=4×`, `#6=10×`)**, slot `#5` tốn **`32C` (`4.92 C/+1%`)** ở `Lv.1` và **`256C` (`7.21 C/+1%`)** cho `Lv.1→5` (`> 3.07 C/+1%`), triệt tiêu lệch biên; nhịp `2h/d` hầu như giữ nguyên (`S→B d6 | B->I d22 | Cap+250% d10 | IronMax d44` vs `d43` bản raw).
- **Yêu cầu UI rõ ràng khi code:**
  1. Thẻ catalog & inspector hiển thị đủ `1–3` hiệu ứng từ `Lv.1` (gắn sao/nhãn **`Primary`** ở dòng đầu, **`Secondary`** bên dưới, hiện rõ `+X% → +Y%` khi nâng cấp và badge tiến hóa Band ở `Lv.6 / Lv.11`).
  2. Nút Đặt / Nâng cấp `line_provisions` slot `#5`/`#6` **luôn ghi đúng giá thực tế đã nhân `4×` / `10×` (sau giảm giá)** kèm huy hiệu **`Slot #5 (×4)` / `Slot #6 (×10)`** và 1 dòng giải thích ngắn để người chơi không bị bất ngờ.

---

## 5. PHÂN TÍCH FOOTPRINT (`(a)/(b)/(c)`) & TÁC ĐỘNG `v7 → v8`, `Awards`, `StatsView`, `RewardHelpModal`

- **Chính sách Footprint:** Chọn **`(a)` cố định theo Stone (`104` ô)**:
  - `(a)` giữ `2×2 / 3×3 / 2×2 / 1×1 / 1×1` qua cả 3 Era → nâng `Lv.5→6` và `Lv.10→11` **không bao giờ kẹt va chạm** hay tự dời nhà, ổn định tọa độ `(x, y)` của save Stone cũ.
  - `(b)` (phình kích thước tại `Lv.6/11`: `117–123` ô) có rủi ro chặn nâng cấp nếu quanh nhà đã xây kín; `(c)` (đặt trước `2×3 / 4×2` từ Stone: `123` ô) làm vỡ tọa độ save Stone `O1` và quá chật cho đất Stone.
- **Tác động migration & hệ thống (`v7 → v8`):**
  - `CURRENT_SCHEMA_VERSION: 7 → 8`, `CURRENT_CIVILIZATION_SCHEMA_VERSION: 2 → 3`: gộp `foraging_post + food_cache → line_provisions` (`2×2`), ánh xạ các nhà Stone/Bronze/Iron cũ và **hoàn trả `100%` Coins** cho nhà/cấp dư hoặc công trình trang trí/trùng lặp cũ (`bronze_market_stall`, `bronze_apiary`, `bronze_grain_silo`, `bronze_irrigated_field`, `iron_milestone_arch`, `iron_watermill`, `iron_quarry`, `iron_canal_wharf`).
  - `Awards`: giữ nguyên ngưỡng `builder` (`1/3/6/10/15`, vì tổng `23` nhà) và `master_builder` (`1/3/5/7/9` nhà đạt `Lv.5`); `5` thành tựu Iron ánh xạ sang `line_dwelling >= Lv.11` / `line_aqueduct` / `line_guildhouse` / `line_council Lv.2` và bảo toàn một chiều thành tựu `v7`.
  - `StatsView` & `RewardHelpModal`: kiểm tra `line_wisdom` (`Lv.1 / 6 / 11`) thay cho `id` tách rời; cập nhật Section 4 của `RewardHelpModal` đọc bảng hằng số `10` dòng & trần `O4`.

---

## 6. KẾ HOẠCH ASSET `ERA-2c` (`11` TÁI SỬ DỤNG + `12` VẼ MỚI = `23` SPRITE)

Chi tiết đầy đủ trong [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md):
- **Kiểm toán Stone thực tế (`6` → `4` giữ + `1` vẽ mới):** giữ `stone_age_study_cave` (`48×48`), `stone_age_elder_hut` (`32×32`), `stone_age_campfire` (`16×16`), `stone_age_totem` (`16×16`); **không dùng lại** `stone_age_foraging_post` vì quá thưa nét mà **vẽ mới `2×2` (`32×32`) *Kho Lương Sàn* (*Stilt Granary*)** lấy cảm hứng từ `food_cache` (đồng thời tái sinh `4` stage thi công `0..3`), rồi đưa `foraging_post` & `food_cache` vào nhóm tham chiếu.
- **Đối soát pixel `Bronze` & `Iron` thực tế:**
  - **Bronze tái dùng (`3`):** `bronze_scribe_hall` (`32×48` → `line_survey`), `bronze_craft_workshop` (`48×32` → `line_workshop`), `bronze_town_hall` (`64×48` → `line_council`).
  - **Iron tái dùng (`4`):** `iron_foundry` (`48×32` → `line_workshop`), `iron_senate` (`64×48` → `line_council`), `iron_aqueduct` (`48×32` → `line_aqueduct`), `iron_guildhouse` (`48×48` → `line_guildhouse`).
  - **Vẽ mới (`12` sprite, toàn bộ dùng bảng 26 màu Tiny Town, `reusedTiles: []`):** `1` Stone (`line_provisions` `32×32`) + `5` Bronze Cận Đông gạch bùn mái bằng (`provisions 32×32`, `dwelling 48×48`, `wisdom 32×32`, `hearth 16×16`, `monument 16×16`) + `6` Iron đá xám/sắt (`provisions 32×32`, `dwelling 48×48`, `wisdom 32×32`, `hearth 16×16`, `monument 16×16`, `survey 32×48`).
  - **Sprite đưa sang kho tham chiếu / lưu trữ (`15`):** `2` Stone + `7` Bronze (`bronze_longhouse 4×2`, `grain_silo 2×3`, `irrigated_field 3×3`, `watchtower 2×3`, `forge 3×2`, `market_stall 2×2`, `apiary 2×2`) + `6` Iron (`iron_hall 4×2`, `chronicle_archive 3×2`, `watermill 2×3`, `milestone_arch 2×2`, `quarry 3×3`, `canal_wharf 3×2`).

---

## 7. XOAY VÒNG TÀI LIỆU & KIỂM ĐỊNH KỸ THUẬT

- **Xoay vòng báo cáo theo `docs/WORKFLOW.md`:**
  - Chuyển `docs/reports/report_5c2c2.md` → `docs/reports_archive/report_5c2c2.md`; đưa báo cáo `ERA-2b` cũ → `docs/reports/report_era2b.md`.
  - Hiện trạng sạch: **`1` `/respond.md`** ở gốc, **`6` tệp** trong `docs/reports/` (`report_5c2c3`, `report_5c3`, `report_5g2`, `report_era2`, `report_doc1`, `report_era2b`), **`59` báo cáo lưu trữ** (+ `INDEX.md` + `PROJECT_STATUS_full_2026-12-02.md` = `61` mục) trong `docs/reports_archive/`, cập nhật `docs/MILESTONE_DIGEST.md` & `PROJECT_STATUS.md` (`8,245 B <= 20 KB`).
- **Kiểm định chạy thực tế sau chỉnh sửa cuối:**
  - `npm run lint` (`tsc --noEmit`): **`0` lỗi** toàn repo.
  - `npx tsx scripts/simulateEra2.ts`: exit `0`, toàn bộ bảng `Q2`, `B1–B5` khớp 100%.
  - `npm run clean && npm run build`: **`34` tệp, `1,510,800 B`** trong `dist/` (**trùng khớp từng byte** với bản gốc `DOC-1`, xác nhận không đổi bundle game).
  - `npm test` **× 3 lượt liên tiếp** *(sau khi build `dist/` để `3` test đóng gói MV3/5E-2b/5G đọc `dist/` hợp lệ)*:
    - Lượt 1: **`847 / 847 PASS`** (`0 fail`, `44.75s`)
    - Lượt 2: **`847 / 847 PASS`** (`0 fail`, `45.43s`)
    - Lượt 3: **`847 / 847 PASS`** (`0 fail`, `47.25s`)

---

## 8. CÁC QUYẾT ĐỊNH CHỦ DỰ ÁN CẦN CHỐT TRƯỚC KHI SANG MỐC CODE

1. **Chốt bảng thông số & đường cong `ERA-2c` (`10` dòng đa hiệu ứng từ `Lv.1`, `104` ô, `ALL_GROSS = 31,674C`):** đồng ý đưa nguyên bộ thông số này vào `docs/design_numbers.json` và triển khai ở mốc code tiếp theo?
2. **Chốt chính sách Footprint `(a)` cố định theo Stone (`2×2 / 3×3 / 2×2 / 1×1 / 1×1`) + vẽ mới `12` sprite (`1` Stone *Kho Lương Sàn `2×2`* + `5` Bronze + `6` Iron):** có cần đổi thứ tự ưu tiên hoặc kích thước nào không?
3. **Chốt quy tắc hiển thị UI `O6-B Slot-Scaled` (`#5 = 4×`, `#6 = 10×`) & hiển thị đa hiệu ứng `Primary / Secondary`:** đồng ý cách trình bày giá đã nhân slot kèm huy hiệu `Slot #5 (×4)` / `Slot #6 (×10)` trên nút Đặt & Nâng cấp?
4. **Phân chia nhịp triển khai sau duyệt:** Bạn muốn làm **(i) Vẽ/chuẩn bị `12` sprite trước** hay **(ii) Code logic + schema `v7→v8` + `10` dòng + UI + simulator test trước (dùng tạm sprite fallback trong lúc chờ art)**?

**DỪNG CHỜ DUYỆT.**
