# BÁO CÁO NGHIỆM THU MILESTONE ERA-2b — CHỈNH LẠI THIẾT KẾ ERA & SIMULATOR (CHỈ THIẾT KẾ + MÔ PHỎNG)

> **Trạng thái:** **HOÀN TẤT THIẾT KẾ & MÔ PHỎNG B1–B5 — CHƯA SỬA MÃ GAME, CHƯA KIỂM CHỨNG TRÊN CHROME THẬT.**
> **Xác nhận bất biến & phạm vi:** **`0`** dòng mã bị sửa trong `src/`, `public/`, `__tests__/`, `package.json`, `public/manifest.json` và `docs/design_numbers.json`; giữ nguyên schema **`v7`** và **`ERA_ADVANCE_ENABLED = false`**. Chỉ cập nhật `scripts/simulateEra2.ts` và hệ thống tài liệu theo quy ước `docs/WORKFLOW.md`.

---

## 1. QUYẾT ĐỊNH ĐÃ CHỐT & KẾT QUẢ KIỂM KÊ CẤU TRÚC (`104` Ô · `23` SPRITE)

- **Các quyết định từ Chủ dự án đã khóa vào thiết kế & simulator:**
  - **`O1`, `O2`:** Giữ nguyên toàn bộ `6` công trình Stone qua `5` dòng kế thừa; cố định footprint Stone qua cả `3` Era.
  - **`O3-A`:** Giữ `3` bể vai trò Stone / Bronze / Iron (`10/10/10 + 1` Founder = `31` dân tối đa) dùng chung `line_dwelling` (`3×3`, `Lv.1–5 / Lv.6–10 / Lv.11–15`).
  - **`O4`:** Chấp nhận bảng trần kết hợp Building + Villager theo làn (bổ sung nâng trần Iron ở `UPGRADE_COST` `-45% → -50%` cho `Lv.11–15` và `ALL_JOB_TIME` `-40% → -50%` giữ sàn `>= 60s`).
  - **`O5-B (Medium)` & `O6-B`:** Giữ khung nhịp độ Trung bình và quy tắc đặt mới ở `Lv.1` dùng sprite Stone `Lv.1` + huy hiệu tiến hóa + xem trước, đi kèm hiệu chỉnh kinh tế & hệ số slot qua kiểm toán **B1–B5**.
  - **Dòng #10 = `line_guildhouse` (`3×3`) & `line_council` Band 3 tái sử dụng `iron_senate` (`4×3`):**
    - Tổng diện tích lưới toàn `3` Era giảm **`107 → 104` ô** (`23` công trình; lọt 100% trong `k = 3` mở đất = `112` ô, hoặc ở `k = 4` = `128` ô còn dư **`24` ô** lối đi).
    - Tiết kiệm trọn **`1` sprite lớn `64×48`**: **`12` sprite hoàn thiện tái sử dụng sẵn + `11` sprite nhỏ/vừa vẽ mới = `23` sprite hoàn thiện** (`docs/ERA_ASSET_PLAN.md`).

---

## 2. MỤC A — SỬA LỖI LINT `TS2367` TRONG `scripts/simulateEra2.ts`

- **Nguyên nhân gốc ở `ERA-2`:** Biến cục bộ `let era: EraStage = 'STONE_AGE'` được gán lại bên trong closure `tryUpgradeOrBuild`, khiến TypeScript thu hẹp sai kiểu ngoài closure thành hằng `'STONE_AGE'` và báo `TS2367` tại `918, 922, 927`.
- **Cách xử lý:** Đưa `era` thành thuộc tính trong object trạng thái mô phỏng `simState = { era: 'STONE_AGE' as EraStage, ... }`.
- **Kết quả:** `npm run lint` (`tsc --noEmit`) đạt **`0` lỗi toàn repo** (cả `src/`, `__tests__/` và `scripts/`).

---

## 3. MỤC B1 — KIỂM ĐỊNH `>= 20%` TỐC ĐỘ HOÀN THÀNH ERA (`BEFORE [ERA-2]` vs `AFTER [ERA-2b]`)

### 3.1. Tại sao bản `ERA-2` trước bị FAIL điều kiện `>= 20%`?
1. **Ở Stone Age (`S→B`):** Ngưỡng `1,600C` cho phép `NO_INVEST` xong chỉ trong `5` ngày (`2h/d`) / `10` ngày (`1h/d`) / `3` ngày (`4h/d`). Trong thời gian quá ngắn này, `line_provisions` cũ (`22C`, đặt mất `1h` Focus, chỉ tăng `+5%/lv`) **không kịp hoàn vốn** nên `OPTIMAL` hoàn thành đúng bằng `NO_INVEST` (**`0.0%` nhanh hơn — FAIL cả `1h/2h/4h/d`**).
2. **Ở Bronze Age (`B→I` tại `1h/d`):** Ngưỡng `minTotalFocusMinutes = 4,200m` (`70` giờ Focus) chặn cứng hồ sơ `1h/d` ở ngày `70` ngay cả khi đã đủ `12,000C`, khiến `OPTIMAL` (`70d`, Bronze `60d`) chỉ nhanh hơn `NO_INVEST` (`75d`, Bronze `65d`) đúng **`7.7%`** (**FAIL `< 20%`**) — tức người chơi bị kẹt thời gian Focus chứ không phải kẹt kinh tế Coins!

### 3.2. Các chỉnh sửa ở `ERA-2b` & Bảng so sánh toàn diện (Preset `MEDIUM`, `npx tsx scripts/simulateEra2.ts`)
- **Điều chỉnh thông số:**
  - `line_provisions`: `baseCost = 16`, `placeSeconds = 1,200s` (`20m`), hiệu suất **`+10%/lv` (`Lv.1–3`), `+2%/lv` (`Lv.4–5` → `+34%/nhà` Stone), `+3%/lv` (`Lv.6–15`)**, kèm hệ số slot `#5 = 4×`, `#6 = 10×` (B5).
  - Ngưỡng `MEDIUM`: **`Stone → Bronze = 2,200C + 480m` (`8h`)**; **`Bronze → Iron = 12,000C + 2,100m` (`35h`)**.

| Hồ sơ | Trạng thái | `NO_INVEST` (`S→B` / `B→I`) | `PAYBACK_GREEDY` | `COIN_LANE_FIRST` | `BALANCED` | `DISCOUNT_ONLY` | `OPTIMAL` vs `NO_INVEST` | Đạt `>= 20%`? |
|---|---|---|---|---|---|---|---|---|
| **`1h/d`** (`60`) | **BEFORE (`ERA-2`)** | `d10` (`600m`) / `d75` (`65d`, `4500m`) | `d10` / `d70` (`60d`, `4200m`) | `d10` / `d70` (`60d`, `4200m`) | `d10` / `d70` (`60d`, `4200m`) | `d22` / `d122` (`100d`) | `0.0%` / `7.7%` | **FAIL 2/2** |
| **`1h/d`** (`60`) | **AFTER (`ERA-2b`)** | `d13` (`780m`) / `d78` (`65d`, `4680m`) | `d10` / `d43` (`33d`, `2580m`) | **`d9` (`540m`) / `d42` (`33d`, `2520m`)** | `d10` / `d44` (`34d`, `2640m`) | `d24` / `d118` (`94d`) | **`30.8%` / `49.2%`** | **PASS 2/2** |
| **`2h/d`** (`60×2`) | **BEFORE (`ERA-2`)** | `d5` (`600m`) / `d43` (`38d`, `5100m`) | `d5` / `d35` (`30d`, `4200m`) | `d5` / `d35` (`30d`, `4200m`) | `d5` / `d35` (`30d`, `4200m`) | `d12` / `d69` (`57d`) | `0.0%` / `21.1%` | **FAIL Stone** |
| **`2h/d`** (`60×2`) | **AFTER (`ERA-2b`)** | `d7` (`840m`) / `d45` (`38d`, `5340m`) | **`d5` (`600m`) / `d22` (`17d`, `2580m`)** | **`d5` (`600m`) / `d22` (`17d`, `2580m`)** | `d5` / `d22` (`17d`, `2640m`) | `d14` / `d66` (`52d`) | **`28.6%` / `55.3%`** | **PASS 2/2** |
| **`4h/d`** (`60×4`) | **BEFORE (`ERA-2`)** | `d3` (`660m`) / `d24` (`21d`, `5580m`) | `d3` / `d18` (`15d`, `4200m`) | `d3` / `d18` (`15d`, `4200m`) | `d3` / `d18` (`15d`, `4200m`) | `d7` / `d37` (`30d`) | `0.0%` / `28.6%` | **FAIL Stone** |
| **`4h/d`** (`60×4`) | **AFTER (`ERA-2b`)** | `d4` (`900m`) / `d25` (`21d`, `5820m`) | **`d3` (`600m`) / `d12` (`9d`, `2760m`)** | **`d3` (`600m`) / `d12` (`9d`, `2700m`)** | `d4` / `d13` (`9d`, `3120m`) | `d8` / `d36` (`28d`) | **`25.0%` / `57.1%`** | **PASS 2/2** |

- **Kết luận B1:** Cả `3` hồ sơ `1h / 2h / 4h` đều vượt xa mốc `>= 20%` ở **cả 2 Era** (`25.0%–30.8%` tại Stone; `49.2%–57.1%` tại Bronze); ở `2h/d`, `OPTIMAL` vào Bronze đúng **`d5`** (nhanh hơn `NO_INVEST d7` tròn `28.6%`), vào Iron đúng **`d22`** (`17d` trong Bronze vs `38d` của `NO_INVEST`), max Iron tại **`d54`**, và chiến lược `DISCOUNT_ONLY_EXPLOIT` chậm gấp ~`3×` (`66d` vs `22d`).

---

## 4. MỤC B2 — KIỂM TRA ANTI-SKIP & ĐẢM BẢO COINS LÀ NÚT THẮT (`480m` / `2,100m`)

1. **Với người chơi thật (`1h/2h/4h/d` `OPTIMAL`):** Thời điểm chạm đủ `2,200C` / `12,000C` lần lượt có `totalFocusMinutes` là **`540m / 600m / 600m`** (`>= 480m`) ở Stone và **`2,520–2,580m / 2,580m / 2,700–2,760m`** (`>= 2,100m`) ở Bronze → **`100%` trường hợp hoàn thành bằng Coins, không bao giờ bị `minTotalFocusMinutes` cản đường người chơi chăm chỉ.**
2. **Với kịch bản ít Focus / cày Quest tối thiểu:**

| Kịch bản | `ERA-2` (`600m / 4,200m`) | `ERA-2b` (`480m / 2,100m`) | Kết quả chống nhảy cóc |
|---|---|---|---|
| `5m/ngày` Countdown + Real Quests | `S→B d120`, `B→I d>400` | `S→B d123 (615m)`, `B→I d>400` | Quest thật đòi phiên `15–60m`; mất `123` ngày |
| `10m/ngày` Countdown + Real Quests | `S→B d62`, `B→I d>400` | `S→B d85 (850m)`, `B→I d>400` | Không thể nhảy cóc |
| `15m/ngày` Countdown + Real Quests | `S→B d49`, `B→I d387` | `S→B d67 (1005m)`, `B→I d>400` | Chậm gấp `13.4×` so với `2h/d` |
| `25m/ngày` Countdown + Real Quests | `S→B d29`, `B→I d228` | `S→B d38 (950m)`, `B→I d239 (5975m)` | Hoàn toàn tự nhiên |
| **Worst-case giả định `68.9 C/d` (`5m/d` + full Quest `61.4C/d`)** | — | Đủ Coins `S→B` tại `d32` (`160m < 480m`) | **BỊ KHÓA CỨNG tới `d96` (`S→B`) / `d420` (`B→I`)** |
| **Worst-case giả định `76.4 C/d` (`10m/d` + full Quest `61.4C/d`)** | — | Đủ Coins `S→B` tại `d29` (`290m < 480m`), `B→I d186` (`1860m < 2100m`) | **BỊ KHÓA CỨNG tới `d48` (`S→B`) / `d210` (`B→I`)** |

---

## 5. MỤC B3 — KIỂM TOÁN GIÁ TRỊ TỪNG DÒNG & TỪNG BAND (`BEFORE` vs `AFTER`)

| Dòng | `BEFORE (ERA-2)` (`cost · base · maxSave · net`) | `AFTER (ERA-2b)` (`cost · base · maxSave · net`) | Thay đổi đã xử lý triệt để |
|---|---|---|---|
| `line_hearth` | `528C · 1,020C · 204C ·` **`-324C [FLAG]`** | **`117C · 1,350C · 270C · +153C [OK]`** | Hạ `base=2, mult=1.04` + gộp `BUILD_AND_LAND_COST_DISCOUNT` |
| `line_survey` | `874C · 180C · 45C ·` **`-829C [FLAG]`** | **`874C · 9,826C · 1,965C · +1,091C [OK]`** | Đổi sang `RECRUIT_COST_DISCOUNT` (`-1.2%/lv`, max `-20%` cho dân Bronze+Iron) |
| `line_council` | `5,696C` · `10` cấp (**`8` cấp chết = `5,293C` [NO]**) | **`403C`** · `2` cấp (`Lv.1` Bronze `180C`, `Lv.2` Iron `223C`; **`0` cấp chết [YES]**) | Cắt bỏ hoàn toàn `8` cấp nâng tiền không tăng slot |
| `line_guildhouse` | `968C · 5,193C · 1,039C · +71C` *(âm nếu tuyển trước)* | **`968C · 34,416C · 3,442C · +2,474C [OK]`** | Đổi sang `IRON_HEAVY_UPGRADE_DISCOUNT` (`-2%/lv`, max `-10%` riêng cho nâng cấp nặng `Lv.11–15`, đẩy trần tổng Iron `-45%→-50%`) |
| `line_wisdom` | `4,432C · 37,048C · 9,262C · +4,830C [OK]` | `4,432C · 47,571C · 11,893C ·` **`+7,461C [OK]`** | Giữ nguyên, lợi ích tăng thêm theo tổng nâng cấp mới |

*(Tổng gross `10` dòng trên cùng `104` ô: `ERA-2 Baseline = 1,020C place + 37,048C upgrade = 38,068C`; `ERA-2b Proposed = 1,170C place + 47,571C upgrade = 48,741C`.)*

---

## 6. MỤC B4 — KIỂM TOÁN LÀN GIẢM THỜI GIAN FOCUS & ĐỘ CẢM NHẬN

**Tiêu chí cảm nhận:** `(1)` Tại trần giảm thời gian của làn, công việc điển hình giảm **`>= 1` phiên `60m` (`>= 3,600s`)**, HOẶC `(2)` tổng thời gian tiết kiệm sau khi mở khóa đạt **`>= 10` phiên `60m` (`>= 36,000s`)** và **`> buildSelf`**.

| Dòng | `BEFORE (ERA-2)` | `AFTER (ERA-2b)` | Giá trị thực tế đối chiếu phiên `25/45/60/90/120m` |
|---|---|---|---|
| `line_monument` | `BUILD_TIME_REDUCTION` (`buildSelf=180m`, `-9%` Stone = `-5.4m` / `60m`) | **`BUILD_AND_EXPAND_TIME_REDUCTION`** (`buildSelf=45m`, `-2%/lv` Lv1–3 → `-24%` Stone, `-25%` Bronze/Iron, `-40%/-50%` w/ Mason+Aqueduct; tiết kiệm `~426m = ~7.1` phiên `60m` = **`9.5× buildSelf`**) | Cắt `place 240m` xuống **`180m / 144m / 120m`** (`-1` đến `-2` phiên `60m`/nhà) — **PASS (1)** |
| `line_workshop` | `UPGRADE_TIME_REDUCTION` (`buildSelf=300m`, tiết kiệm `74` phiên `60m` / `~294h`) | `UPGRADE_TIME_REDUCTION` (`buildSelf=300m`, `-2%/lv` Lv1–5 → tiết kiệm **`72` phiên `60m`** [`115` w/ Mason] trên `~288h` nâng cấp) | Cắt `180m` upgrade xuống **`135m / 108m / 90m`** (`-45m`..`-90m`) — **PASS (1) & (2)** |
| `line_aqueduct` | `EXPAND_TIME_REDUCTION` (`buildSelf=240m`, còn `1–2` mở đất tiết kiệm chỉ **`15–30m`**) **[FAIL B4]** | **`ALL_JOB_TIME_REDUCTION`** (`buildSelf=240m`, `-15%` toàn bộ job Focus, nâng trần tổng Iron `40%→50%` giữ sàn `>= 60s`; tiết kiệm **`~21` phiên `60m`** trên `~175h` việc Iron) | Giảm thực tế mọi công trình & nâng cấp nặng ở Iron thêm `10%–15%` — **PASS (1) & (2)** |

---

## 7. MỤC B5 — KIỂM TOÁN RỦI RO `O6-B` & ĐÍNH CHÍNH `"~205C"`

1. **Đính chính lỗi ghi `"~205C"` từ báo cáo `ERA-2`:** Với `base=22, mult=1.25`, dãy 6 bậc là `[22, 28, 34, 43, 54, 67]` → **tổng tích lũy `Lv.1→6 = 248C`**; nâng đơn lẻ `Lv.5→6 = 67C`; còn **`205C` chính xác là giá nâng đơn lẻ `Lv.10→11` (`round(22 × 1.25^10)`)**.
2. **Phát hiện rủi ro nếu chạy `O6-B raw` (`baseCost=16` không hệ số slot):**
   - Đặt mới `#5` ở Bronze tốn `16C` cho `+10%` (**`1.60 C/+1%`**), nâng `Lv.1→5` tốn `131C` cho `+34%` (**`3.85 C/+1%`**) — rẻ hơn **`~10×`** ở `Lv.1` (`~4.2×` gộp `Lv.1–5`) so với nâng nhà cũ `Lv.5→6` (`49C` cho `+3%` = **`16.33 C/+1%`**) → dễ làm người chơi bỏ nâng nhà lên diện mạo Bronze mà spam ô mới giá rẻ.
3. **Giải pháp đề xuất giữ trọn `O6-B` (`O6-B Slot-Scaled`):**
   - Mọi công trình kế thừa đặt mới ở Bronze/Iron **vẫn bắt đầu tại `Lv.1` với sprite Stone `Lv.1` + huy hiệu tiến hóa + xem trước UI** (giữ 100% quyết định `O6-B`), nhưng **slot mở rộng `#5` nhân `4×` (`64C`) và `#6` nhân `10×` (`160C`)**.
   - Khi đó `#5 Lv.1→5 = 524C` cho `+34%` (**`15.41 C/+1%`**) khớp trực tiếp với nâng nhà cũ `Lv.5→6` (**`16.33 C/+1%`**); tiến độ `2h/d` qua Iron gần như y hệt (`d22` vs `d21` của `O6_C_FLOOR_LV6`) mà không phá tính thống nhất `D4`.

---

## 8. BẢNG NGƯỠNG CHUYỂN ERA ĐỀ XUẤT CUỐI CÙNG (`ERA-2b`)

| Phương án | `Stone → Bronze` | `Bronze → Iron` | `1h/ngày` (`OPT` vs `NO_INV`) | **`2h/ngày` *(chuẩn)* (`OPT` vs `NO_INV`)** | `4h/ngày` (`OPT` vs `NO_INV`) |
|---|---|---|---|---|---|
| **`SHORT`** | `1,800C` + `420m` (`7h`) | `6,000C` + `1,440m` (`24h`) | `S→B d8 vs d10 (20.0%)` · `B→I 18d vs 33d (45.5%)` | `S→B d5 vs d6 (16.7%)` · `B→I 9d vs 19d (52.6%)` | `S→B d3 vs d4 (25.0%)` · `B→I 4d vs 10d (60.0%)` |
| **`MEDIUM` *(Khuyến nghị)*** | **`2,200C` + `480m` (`8h`)** | **`12,000C` + `2,100m` (`35h`)** | **`S→B d9 vs d13 (30.8%)` · `B→I 33d vs 65d (49.2%)`** *(IronMax `d102`)* | **`S→B d5 vs d7 (28.6%)` · `B→I 17d vs 38d (55.3%)`** *(IronMax `d54`)* | **`S→B d3 vs d4 (25.0%)` · `B→I 9d vs 21d (57.1%)`** *(IronMax `d29`)* |
| **`LONG`** | `2,600C` + `540m` (`9h`) | `20,000C` + `3,000m` (`50h`) | `S→B d11 vs d15 (26.7%)` · `B→I 50d vs 110d (54.5%)` | `S→B d6 vs d8 (25.0%)` · `B→I 26d vs 63d (58.7%)` | `S→B d3 vs d5 (40.0%)` · `B→I 13d vs 34d (61.8%)` |

---

## 9. TÀI LIỆU ĐÃ CẬP NHẬT & XOAY VÒNG BÁO CÁO (`docs/WORKFLOW.md`)

- **Cập nhật đặc tả & mô phỏng:** `scripts/simulateEra2.ts`, `docs/design_unified_buildings.md`, `docs/ERA_ASSET_PLAN.md`, `docs/MILESTONE_DIGEST.md` (thêm khối `DOC-1` & `ERA-2b`), `PROJECT_STATUS.md`.
- **Xoay vòng báo cáo đúng quy chuẩn (`0` xóa file):**
  - `docs/reports/report_5c2c1c.md` → `docs/reports_archive/report_5c2c1c.md` (`#58` trong `docs/reports_archive/INDEX.md`).
  - `/respond.md` cũ (`DOC-1`) → `docs/reports/report_doc1.md` (giữ đủ `6` báo cáo gần nhất trong `docs/reports/`: `report_5c2c2.md`, `report_5c2c3.md`, `report_5c3.md`, `report_5g2.md`, `report_era2.md`, `report_doc1.md`).
  - Báo cáo `ERA-2b` hiện tại nằm tại `/respond.md`.

---

## 10. KIỂM ĐỊNH TOÀN DIỆN & XÁC NHẬN AN TOÀN

- **`npm run lint` (`tsc --noEmit`):** **PASS — `0` lỗi toàn repo** (bao gồm `src/`, `__tests__/`, `scripts/simulateEra2.ts`).
- **`npm test` (`3` lượt liên tiếp):**
  - Lượt 1: **`847 / 847 PASS`** (`0` fail, `0` skipped, `42.86s`)
  - Lượt 2: **`847 / 847 PASS`** (`0` fail, `0` skipped, `41.27s`)
  - Lượt 3: **`847 / 847 PASS`** (`0` fail, `0` skipped, `42.78s`)
- **`npm run clean && npm run build`:** **PASS** — **`34` tệp, `1,510,800 B`** trong `dist/` (`0` tài liệu `docs/` / `reports/` lọt vào bản build).
- **Xác nhận không chạm mã sản phẩm:** `src/`, `public/`, `__tests__/`, `package.json`, `public/manifest.json`, `docs/design_numbers.json` giữ nguyên **`0` chỉnh sửa**, `ERA_ADVANCE_ENABLED = false`.
- **Lưu ý bắt buộc:** **Chưa sửa mã game và chưa kiểm chứng trên Chrome thật.**

---

## 11. CHECKLIST CHỜ CHỦ DỰ ÁN DUYỆT TRƯỚC KHI MỞ MỐC CODE

1. Duyệt bộ điều chỉnh B1–B4 (`line_provisions` `16C / 20m / +10% Lv1–3`, `line_hearth` `2C/1.04` gộp `BUILD+LAND`, `line_survey` `RECRUIT`, `line_council` `maxLv = 1/2`, `line_guildhouse` `IRON_HEAVY_UPGRADE -10%`, `line_monument` `15m BUILD+EXPAND`, `line_aqueduct` `ALL_JOB_TIME -15%` đẩy trần Iron `50%`).
2. Duyệt áp dụng **`O6-B Slot-Scaled`** (`#5 = 4×`, `#6 = 10×`) hay muốn giữ `O6-B raw` / đổi sang `O6-C`.
3. Chốt mức phí Era chính thức (**khuyến nghị `MEDIUM`: `2,200C + 480m` Stone→Bronze và `12,000C + 2,100m` Bronze→Iron**).

**DỪNG CHỜ DUYỆT.**
