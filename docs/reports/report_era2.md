# BÁO CÁO MILESTONE ERA-2 — THIẾT KẾ LẠI HỆ THỐNG ERA & DÒNG CÔNG TRÌNH THỐNG NHẤT

> **Trạng thái thực thi:** **CHỈ THIẾT KẾ + MÔ PHỎNG + XUẤT ASSET THAM CHIẾU.**
> **Chưa sửa mã game (`src/`, `public/`, `__tests__/`, schema `v7`, `i18n`, `manifest.json`, `package.json`, `dist/` giữ nguyên 100%, `ERA_ADVANCE_ENABLED = false`), chưa kiểm chứng trên Chrome thật.**
> **Sao lưu báo cáo trước:** Bản `respond.md` của Milestone `5G-2` đã được sao lưu nguyên vẹn sang `respond_era2_prev.md`; mọi tệp `respond_*_prev.md` cũ khác được giữ nguyên.

---

## 1. TỔNG HỢP SẢN PHẨM ĐÃ TẠO TRONG MỐC ERA-2

| Chặng | Tệp đầu ra | Mô tả ngắn | Kiểm chứng thực tế |
|---|---|---|---|
| **Chặng 0b** | `scripts/exportStoneBuildingPngs.ts` | Script Node thuần (`node:zlib`, font bitmap `5×7`, 0 thư viện ngoài) xuất PNG & contact sheet cho 6 công trình Stone | `npx tsx scripts/exportStoneBuildingPngs.ts` (exit 0) |
| **Chặng 0b** | `docs/assets/stone_buildings/*` | `12` PNG trong suốt (`1×` & `4×` cho 6 công trình Stone), `stone_buildings_contact_sheet.png` (`3×`, nền Cỏ `#84c669` + Đất `#bd6c4a` + lưới 16px), `stone_construction_contact_sheet.png` (`2×`, stage `0..3` + hoàn thiện), `stone_buildings_catalog.json`, `stone_buildings_catalog.md` | Đã mở kiểm tra trực quan 2 contact sheet + `.md` — sạch, rõ nhãn, đúng lưới |
| **Chặng 1** | `docs/design_unified_buildings.md` | Đặc tả đầy đủ `8` mục: kiểm toán mã hiện hành, `10` dòng thống nhất, hợp nhất `foraging_post + food_cache` & migration `v7→v8`, `O4` Lane Caps, `D1` chuyển Era + UI mới, `D4` Skin theo khoảng cấp & `O6`, `O3` dân làng, `O5` 3 phương án nhịp độ | Đối chiếu trực tiếp với code & output simulator |
| **Chặng 2** | `scripts/simulateEra2.ts` | Simulator kinh tế/tiến độ dùng trực tiếp `RewardEngine`, `calculatePlayerLevel`, `applyCompletedSession`, `getActiveQuestDefinitions`, `claimQuest`, `rolloverQuestState`, `applyCostDiscount`, `getExpansionCost`, `getExpansionRequiredLevel` | `npx tsx scripts/simulateEra2.ts` (exit 0) |
| **Chặng 3** | `docs/ERA_ASSET_PLAN.md` | Bảng mapping `(lineId, band)` đầy đủ, phân loại tái sử dụng vs vẽ mới, xử lý `4` giai đoạn thi công và tối ưu cặp `line_council` / `line_senate` | Đối chiếu footprint thực tế trong `spriteData`, `bronzeSpriteData`, `ironSpriteData` |

---

## 2. KẾT QUẢ KIỂM TOÁN MÃ NGUỒN (CHẶNG 0)

- **Catalog hiện hành (`26` định nghĩa rời rạc):** `6` Stone + `10` Bronze (`5` công trình trùng lặp `COIN_BONUS`, `2` trang trí, `3` hỗ trợ) + `10` Iron (`5` công trình trùng lặp `COIN_BONUS`, `2` trang trí, `3` hỗ trợ).
- **Thời gian thi công 100% theo Focus (`Zero Passive Income`):** `jobs.ts` và `storageManager.ts:315` xác nhận mọi job `place` / `upgrade` / `expand` chỉ tiến triển qua `advanceJobs(..., validJobSeconds)` khi phiên Focus hoàn thành — không có bộ đếm thời gian thực. Do đó mọi hiệu ứng giảm thời gian đều giảm **giây Focus yêu cầu** (sàn `>= 60s`).
- **`stone_age_elder_hut`:** Trong `buildingCatalog.ts` khai báo `maxLevel: 5`, nhưng `isBuildingDefinitionUpgradeable` (`buildingUpgrade.ts:101-110`) đang khóa mọi `FOCUS_SUPPORT` trừ `study_cave / bronze_longhouse / iron_hall`, nên `Elder's Hut` thực tế bị kẹt ở `Lv.1`. Thiết kế mới mở khóa nâng cấp `line_wisdom` (`Lv.1..15`) với giảm giá nâng cấp và mở Focus Stats theo band.
- **Độ phủ tham chiếu `stone_age_* | bronze_* | iron_*`:** **`28` tệp trong `src/`**, **`67` tệp trong `__tests__/`**, **`6` tệp trong `docs/`**.

---

## 3. TÓM TẮT THIẾT KẾ `10` DÒNG CÔNG TRÌNH THỐNG NHẤT & MIGRATION `v7 → v8`

### 3.1. Bảng `10` dòng công trình (`O1`, `O2`, `D2`, `D3`, `D4`)
- **Tổng diện tích tối đa cả 3 Era (`O2` giữ footprint Stone cố định):** **`107` ô (`23` công trình)** (giảm từ `289` ô / `51` công trình cũ). Sau `k = 3` lần mở đất (`112` ô) đặt lọt 100%; sau `k = 4` lần (`128` ô) dư `21` ô (`16.4%`) cho dân làng đi lại.
- **Tổng chi phí xây + nâng cấp tối đa cả 10 dòng:** **`38,142 Coins` (gross)**.

| # | `lineId` | Era mở | Tên theo Band (`Stone` / `Bronze` / `Iron`) | Footprint | Giới hạn (`S/B/I`) | `maxLv` (`S/B/I`) | `baseCost` / `mult` | Hiệu ứng chuyên biệt duy nhất (`D3`) |
|---|---|---|---|---|---:|---:|---:|---|
| 1 | `line_provisions` | `STONE_AGE` | Trại Thu Hái / Kho Ngũ Cốc Đồng / Xưởng Tiếp Tế Sắt | `2×2` | `4/5/6` | `5/10/15` | `22` / `1.25` | `COIN_BONUS`: `+5%/lv` (`1–5`), `+2.5%/lv` (`6–10`), `+2%/lv` (`11–15`) |
| 2 | `line_dwelling` | `STONE_AGE` | Hang Trú Ẩn / Nhà Dài Đồng / Đại Sảnh Sắt | `3×3` | `1/1/1` | `5/10/15` | `12` / `1.32` | `VILLAGER_CAPACITY`: `+2` suất dân/cấp (`10/20/30` + `1` Founder) + preset Cave |
| 3 | `line_wisdom` | `STONE_AGE` | Lều Trưởng Lão / Nhà Ghi Chép / Kho Biên Niên Sử | `2×2` | `2/2/2` | `5/10/15` | `22` / `1.24` | `UPGRADE_COST_DISCOUNT`: `-1%/lv` (`1–5`), `-0.8%/lv` (`6–15`), trần `-25%` + Stats |
| 4 | `line_hearth` | `STONE_AGE` | Bếp Lửa Trại / Lò Rèn Đồng / Lò Luyện Kim Sắt | `1×1` | `3/3/3` | `5/10/15` | `4` / `1.14` | `BUILD_COST_DISCOUNT`: `0%` tại Lv.1 (`0s`), `-0.5%/lv` từ Lv.2..15, trần `-20%` |
| 5 | `line_monument` | `STONE_AGE` | Cột Đá Đứng / Đài Tưởng Niệm / Khải Hoàn Môn | `1×1` | `3/3/3` | `5/10/15` | `10` / `1.22` | `BUILD_TIME_REDUCTION`: `-0.6%/lv` Focus s job `place`, trần `-25%` |
| 6 | `line_survey` | `BRONZE_AGE` | — / Chòi Đo Đạc / Đài Thiên Văn | `2×3` | `0/2/2` | `0/5/10` | `25` / `1.12` | `LAND_COST_DISCOUNT`: `-1.5%/lv` chi phí `EXPAND_LAND`, trần `-25%` |
| 7 | `line_workshop` | `BRONZE_AGE` | — / Xưởng Cơ Khí / Công Xưởng Đúc | `3×2` | `0/2/2` | `0/5/10` | `55` / `1.22` | `UPGRADE_TIME_REDUCTION`: `-1.5%/lv` Focus s job `upgrade`, trần `-25%` |
| 8 | `line_council` | `BRONZE_AGE` | — / Nhà Hội Đồng / Hội Quán Sắt | `4×3` | `0/1/1` | `0/5/10` | `180` / `1.24` | `ACTIVE_JOB_SLOTS`: `+1/+2` ô job song song (`4→5→6`) + preset Bronze |
| 9 | `line_aqueduct` | `IRON_AGE` | — / — / Cầu Dẫn Nước | `3×2` | `0/0/2` | `0/0/5` | `160` / `1.32` | `EXPAND_TIME_REDUCTION`: `-2.5%/lv` Focus s job `expand`, trần `-25%` |
| 10 | `line_senate` *(hoặc `line_guildhouse`)* | `IRON_AGE` | — / — / Nghị Viện Sắt *(hoặc Hội Quán Sắt)* | `4×3` *(hoặc `3×3`)* | `0/0/1` | `0/0/5` | `140` / `1.20` | `RECRUIT_COST_DISCOUNT`: `-4.0%/lv` chi phí tuyển dân (`-20%` tại Lv.5) + preset Iron |

### 3.2. Hợp nhất `foraging_post` + `food_cache` & Migration `v7 → v8` (Bảo toàn save Stone)
- Chọn `2×2` (`line_provisions`) để giữ nguyên tọa độ `(x, y)` mà **không bao giờ va chạm lưới**: mọi `food_cache` (`2×3`) co footprint lên `2×2` và trả lại `2` ô trống phía dưới.
- Tính tổng Coins thực tế người chơi đã trả cho từng nhà cũ (`sumPaidLevels + activeUpgradeJob.paidCoins`), quy đổi sang `newLevel <= 5` tương ứng và **hoàn trả 100% phần chênh lệch vào `economy.focusCoins`**.
- Nếu save cũ có `5..8` nhà (gồm cả `foraging_post` và `food_cache`), sắp xếp theo `(level giảm dần, placedAt tăng dần)`, giữ **`4` nhà cao nhất** (`buildLimit` Stone Age) và **hoàn trả 100% Coins + `paidCoins` job** của các nhà dư vào `economy.focusCoins`, không trừ `totalBuildingsBuilt` trong Awards.
- **Rủi ro migration cần lưu ý:** (1) Người chơi có job `UPGRADE` đang chạy dở trên nhà bị cắt do vượt limit `4` → phải hủy job an toàn và hoàn đủ `job.paidCoins` + giải phóng worker `crew`; (2) Nếu có save dev/test `5C-3` đang ở Bronze/Iron (`ERA_ADVANCE_ENABLED=false` nên chưa có người chơi thật), viết rule phụ hoàn tiền/quy đổi cho các định danh Bronze/Iron cũ để tránh crash.

---

## 4. KẾT QUẢ MÔ PHỎNG KINH TẾ (`npx tsx scripts/simulateEra2.ts`)

### 4.1. Hoàn vốn `line_provisions` & Giảm giá (Chuẩn `2h/ngày` Countdown = `252` base Coins/ngày)
- `line_provisions`:
  - `Lv.1` (`22C`, `+5%`): **`1.7` ngày** gross / **`1.0` ngày** net (`-45%`)
  - `Lv.5` (`54C`, `+5%`): **`4.3` ngày** gross / **`2.4` ngày** net
  - `Lv.6` (`67C`, `+2.5%`): **`10.6` ngày** gross / **`5.9` ngày** net
  - `Lv.10` (`164C`, `+2.5%`): **`26.0` ngày** gross / **`14.3` ngày** net
  - `Lv.11` (`205C`, `+2.0%`): **`40.7` ngày** gross / **`22.4` ngày** net
  - `Lv.15` (`500C`, `+2.0%`): `99.2` ngày gross / **`54.6` ngày net** *(<= 60 ngày)*
- Break-even các dòng giảm giá: `line_wisdom` (`4,432C` → hòa vốn sau `17,728C` nâng cấp), `line_hearth` (`528C` → sau `2,640C` đặt mới), `line_survey` (`874C` → sau `3,496C` mở đất), `line_senate` (`1,042C` → sau `5,210C` tuyển dân).

### 4.2. So sánh `3` Phương Án Nhịp Độ (`O5`) & Chứng minh ngưỡng `D1`
- Với quy ước thu nhập chuẩn của Focus Quest (`2h/ngày` = `252` base Focus Coins + Daily/Weekly Quest + `CoinBonus`), con số minh họa **`20,000 Coins` cho Stone → Bronze** chạy thực tế mất **`55 ngày` (`6,600` phút Focus = `110h`)** — quá dài so với mục tiêu `~1 tuần`, nên phù hợp hơn làm ngưỡng **Bronze → Iron** (`29–43` ngày ở `2h/ngày`).

| Phương án `O5` | `Stone → Bronze` (`Coins` + `Focus`) | `Bronze → Iron` (`Coins` + `Focus`) | `1h/ngày` (`S→B` / `B→I` / `IronMax`) | **`2h/ngày` (`S→B` / `B→I` / `IronMax`)** | `4h/ngày` (`S→B` / `B→I` / `IronMax`) |
|---|---|---|---|---|---|
| **A — Ngắn (`SHORT`)** | `1,200C` + `480m` (`8h`) | `6,000C` + `2,400m` (`40h`) | `8d` / `41d` *(B: `33d`)* / `85d` | **`4d` / `20d` *(B: `16d`)* / `49d`** | `2d` / `13d` *(B: `11d`)* / `33d` |
| **B — Trung bình (`MEDIUM`)** *(Đề xuất)* | `1,600C` + `600m` (`10h`) | `12,000C` + `4,200m` (`70h`) | `11d` / `70d` *(B: `59d`)* / `101d` | **`6d` / `35d` *(B: `29d`)* / `56d`** | `3d` / `18d` *(B: `15d`)* / `34d` |
| **C — Dài (`LONG`)** | `2,000C` + `720m` (`12h`) | `20,000C` + `6,000m` (`100h`) | `13d` / `100d` *(B: `87d`)* / `134d` | **`7d` / `50d` *(B: `43d`)* / `66d`** | `4d` / `25d` *(B: `21d`)* / `41d` |

### 4.3. Kiểm chứng Độ nhạy & Chống Exploit Giảm giá (`MEDIUM`, `2h/ngày`, `260` ngày)

| Chiến lược | `S→B` / `B→I` / `IronMax` (`2h/d`) | Tổng thu Coins (`2h/d`) | `Peak CoinBonus` | Kết luận |
|---|---|---|---|---|
| **`OPTIMAL`** | `6d` / `35d` / `56d` | **`293,356C`** | **`+350%`** | Thống trị rõ rệt cả tốc độ lẫn thu nhập |
| **`NON_OPTIMAL_NO_ECON`** | `5d` / `43d` / `—` | `83,356C` | `+5%` | Thu nhập kém **`3.52×`**, không thể max làng |
| **`DISCOUNT_ONLY_EXPLOIT`** | `6d` / `69d` / `—` | `89,706C` | `+15%` | Chậm gấp **`2×`** lên Iron (`69d` vs `35d`), thu kém **`3.27×`** |

- **Kiểm tra Trần Lane (`O4`) trong mô phỏng:** `CoinBonus <= +350%`, `UpgradeCost <= -45%`, `BuildCost <= -35%`, `LandCost <= -30% (<= -45%)`, `RecruitCost <= -35%`, `BuildTime <= -40%`, `UpgradeTime <= -40%`, `ExpandTime <= -40%`, `ActiveSlots <= 6` — **100% tuân thủ trần kết hợp.**

---

## 5. KẾ HOẠCH ASSET (CHẶNG 3 — `docs/ERA_ASSET_PLAN.md`)

- Tổng slot `(lineId, band)`: **`23` sprite hoàn thiện** (`5×3 + 3×2 + 2×1`).
- **Tái sử dụng nguyên vẹn (`12` hoặc `13` sprite):** `5` sprite Stone + `3` sprite Bronze 5G-2 (`bronze_watchtower`, `bronze_craft_workshop`, `bronze_town_hall`) + `3`–`4` sprite Iron 5C-3 (`iron_foundry`, `iron_aqueduct`, `iron_senate`, `iron_guildhouse`) + **tất cả `20` giai đoạn thi công** của `5` dòng mới Bronze/Iron.
- **Mẹo tối ưu asset (`-1` sprite lớn `64×48`):** Nếu cho `line_council` (`4×3`) ở Band 3 Iron dùng **`iron_senate` (`4×3`)** có sẵn, và dòng #10 mới ở Iron là **`line_guildhouse` (`3×3`, tái sử dụng `iron_guildhouse`)**, sẽ tiết kiệm thêm 1 sprite `64×48` và giảm tổng đất từ `107 → 104` ô.
- **Cần vẽ mới (`10–11` sprite nhỏ/trung bình để khớp footprint Stone):** `2` sprite `16×16` (`line_hearth` B/I), `2` sprite `16×16` (`line_monument` B/I), `2` sprite `32×32` (`line_provisions` B/I), `2` sprite `32×32` (`line_wisdom` B/I), `2` sprite `48×48` (`line_dwelling` B/I), `1` sprite `32×48` (`line_survey` Iron).

---

## 6. CÁC ĐIỂM MỞ (`O1–O6`) CẦN CHỦ DỰ ÁN CHỐT TRƯỚC KHI CODE

1. **`O1` & `O2` (Kế thừa 6 công trình Stone & cố định footprint Stone):** Đã thiết kế theo đúng chỉ dẫn (`foraging_post + food_cache → line_provisions 2×2`). Xác nhận giữ nguyên?
2. **`O3` (Dân làng — chọn 1 trong 3 phương án tại Mục 6 `docs/design_unified_buildings.md`):**
   - **O3-A *(ít rủi ro nhất)*:** Giữ `3` bể vai trò Stone/Bronze/Iron (`10/10/10 + 1 Founder`) dùng chung mái nhà `line_dwelling` (`Lv.1–5 / 6–10 / 11–15`).
   - **O3-B:** Nâng cấp trực tiếp dân Stone lên Bronze/Iron (`~11` dân tối đa — rủi ro phá cân bằng `crew`).
   - **O3-C:** `1` bể sức chứa chung `x/30`, mở vai trò mới theo Era (`<= 4`/vai trò).
3. **`O4` (Lane Caps kết hợp Building + Villager + Award):** Xác nhận bảng trần kết hợp (`CoinBonus +150/+250/+350%`, `UpgradeCost -45%`, `LandCost -45%`, `BuildCost -35%`, `RecruitCost -35%`, `Time -40%`, `Slots = 6`)?
4. **`O5` (Nhịp độ chuyển Era `D1` — chọn 1 trong 3):**
   - **A (`SHORT`):** `S→B: 1,200C + 480m` · `B→I: 6,000C + 2,400m` (`2h/d`: `4d / 20d / 49d`)
   - **B (`MEDIUM` — đề xuất):** `S→B: 1,600C + 600m` · `B→I: 12,000C + 4,200m` (`2h/d`: `6d / 35d / 56d`)
   - **C (`LONG`):** `S→B: 2,000C + 720m` · `B→I: 20,000C + 6,000m` (`2h/d`: `7d / 50d / 66d`)
5. **`O6` (Khi đang ở Bronze/Iron đặt mới nhà kế thừa từ `Lv.1`):**
   - **O6-A:** Thuần `D4` (đặt `Lv.1` dùng sprite Stone, `22C`, nâng tới `Lv.6` đổi sang Bronze).
   - **O6-B *(khuyên dùng)*:** Như O6-A + gắn nhãn UI & nút xem trước các Band tiến hóa rõ ràng.
   - **O6-C:** Đặt mới ở Bronze bắt đầu thẳng `Lv.6` (`~205C`).
6. **Tối ưu Asset dòng #8 / #10:** Chọn giữ `line_senate` (`4×3`, vẽ mới `Hội Quán Sắt 4×3` cho `line_council` Band 3) hay đổi dòng #10 sang `line_guildhouse` (`3×3`, tái sử dụng 100% `iron_guildhouse` & `iron_senate`)?

---

**DỪNG CHỜ CHỦ DỰ ÁN DUYỆT.**
