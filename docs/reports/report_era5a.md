# BÁO CÁO THIẾT KẾ & MÔ PHỎNG — MILESTONE ERA-5a: ERA 4–6 (`CLASSICAL / MEDIEVAL / RENAISSANCE`) & KHUNG MỞ RỘNG TỚI ERA 11 (`INTERPLANETARY`)

> **Xoay vòng báo cáo (`docs/WORKFLOW.md`):**
> - Báo cáo **Milestone ERA-4b** trước đó tại `/respond.md` đã được di chuyển nguyên văn sang [`docs/reports/report_era4b.md`](./docs/reports/report_era4b.md).
> - Báo cáo cũ nhất trong `docs/reports/` là [`report_doc1.md`](./docs/reports_archive/report_doc1.md) (đã có khối tóm tắt trong [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md)) đã được chuyển sang `docs/reports_archive/report_doc1.md` và cập nhật [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) (**`64`** báo cáo lưu trữ; `docs/reports/` giữ đúng **`6`** báo cáo gần nhất: `report_era2b.md`, `report_era2c.md`, `report_era3.md`, `report_qa_era3.md`, `report_era4a.md`, `report_era4b.md`).
>
> **Biên giới phạm vi (`CHỈ THIẾT KẾ + MÔ PHỎNG`):** **0 chỉnh sửa** đối với `src/`, `public/`, `__tests__/`; giữ nguyên `ERA_ADVANCE_ENABLED = false`, Schema `v9` (`civ v4`), và nền `881 / 881` tests xanh. **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT** trước khi mở các mốc code triển khai.

---

## 1. TỔNG QUAN TÀI LIỆU ĐÃ TẠO & CẬP NHẬT

1. **[`docs/design_era_framework.md`](./docs/design_era_framework.md):** Khung mở rộng từ Era 1 tới **Era 11 (`INTERPLANETARY`)** — thứ tự canonical `11` Era (bổ sung `CLASSICAL`, `RENAISSANCE`, `INDUSTRIAL`), dãy bề rộng band `[5, 5, 5, 7, 8, 9, 11, 12, 14, 16, 18]` đưa dòng gốc Stone lên **`110` cấp (`> 100`)**, công thức thuôn `costMultiplier`, chứng minh không tràn số tới `Lv.110`, trần job `360m / 480m`, khe `line_council` mở rộng `4→14`, thiết kế nâng cấp nhiều cấp (`+N`), gộp `2 Era / 1 skin`, và kiểm toán đầy đủ 10 nhóm phụ thuộc `"3 Era"` trong `src/`.
2. **[`docs/design_era_4_6.md`](./docs/design_era_4_6.md):** Thiết kế chi tiết **Era 4 (`CLASSICAL` — Cổ Đại)**, **Era 5 (`MEDIEVAL` — Trung Cổ, khớp mỹ thuật Tiny Town)**, **Era 6 (`RENAISSANCE` — Phục Hưng)** — `6` dòng công trình mới (`line_amphitheater`, `line_academy`, `line_windmill`, `line_keep`, `line_printing_press`, `line_observatory`), `10` dòng cũ tiến hóa lên `16` dòng (`24 / 27 / 30` công trình; `114 / 131 / 148` ô), `9` vai trò dân + `3` Hội phường, trần `O4` 12 làn, mở khóa chức năng & thành tựu mới, chống exploit, phân tích khoảng cách Casual + đề xuất thu hẹp, và lộ trình 4 chặng code tiếp theo.
3. **[`scripts/simulateEra5.ts`](./scripts/simulateEra5.ts):** Bộ mô phỏng độc lập nhập trực tiếp `RewardEngine`, `QuestEngine`, `calculatePlayerLevel`, `landExpansion`, `UNIFIED_BUILDING_LINES`, Era 1–3 rules/costs từ `src/core/` và mô phỏng trọn vẹn từ Era 1 → Era 6 kèm kiểm tra `Lv.110` ở Era 11.
4. **[`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) & [`docs/design_numbers.json`](./docs/design_numbers.json):** Bổ sung Mục 5 (kế hoạch sprite Era 4–6 + Tiny Town + 2-Era-per-skin) và khối `"era5aProposed"` (bảo toàn 100% 6 khối gốc được `designNumbersSync5c2c1c.test.ts` kiểm tra).

---

## 2. XÁC NHẬN CHẶNG 0 — KIỂM TOÁN MÃ NGUỒN HIỆN HÀNH (CÓ FILE/DÒNG CỤ THỂ)

1. **Enum Era & SkinBandId (`src/core/civilization/buildingTypes.ts:11–31, 78, 90–105`):**
   - `CIVILIZATION_ERAS` hiện chỉ có `8` phần tử (`STONE_AGE, BRONZE_AGE, IRON_AGE, MEDIEVAL, EARLY_MODERN, MODERN, FUTURISTIC, INTERPLANETARY`) — **thiếu `CLASSICAL`, `RENAISSANCE`, `INDUSTRIAL`**.
   - `SkinBandId` khóa cứng `'STONE' | 'BRONZE' | 'IRON'`.
2. **Luật Era, Trần & Phí chuyển (`src/core/civilization/eraRules.ts:50–60, 106–109, 164–172, 214–220`):**
   - `ERA_LEVEL_RULES` đặt `INTERPLANETARY.upgradeCap = 60` (`< 100`).
   - `ERA_ADVANCE_REQUIREMENTS_MAP` chỉ map `STONE_AGE` và `BRONZE_AGE`; `getEraCoinBonusCap` chỉ chia `STONE_AGE / BRONZE_AGE / else IRON_AGE`; `getEffectiveMaxLevel` fallback về `IRON_AGE`.
3. **Hằng số `O4` & `ACTIVE_JOB_SLOTS` (`src/core/civilization/constants.ts:42–43, 102–126, 155–163`):**
   - Trần `MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL = 6` khóa cứng; hằng số dân & CoinBonus dừng ở 3 Era đầu.
4. **Catalog & Hệ số Band (`src/core/civilization/buildingCatalog.ts:59–92, 1207–1261`):**
   - `buildEraBands` tính `runningBandBaseCost *= mult^levelCount`; nếu giữ `costMultiplier = 1.28–1.32` tới `Lv.110` sẽ bùng lên $10^{14}$. Chuyển sang hệ số thuôn (`1.09 → 1.015`) giải quyết triệt để.
5. **Giới hạn xây & Ngưỡng nặng (`src/core/civilization/buildingUpgrade.ts:14, 138–149`):**
   - `getBuildingPlacementLimit` fallback cứng về `IRON_AGE`; `heavy` cứng ở `nextLevel >= 11`.
6. **Job Time Bùng nổ (`src/core/civilization/jobs.ts:114–124, 273–279, 330`):**
   - `UPGRADE_JOB_BAND_RULES` tăng tới `INTERPLANETARY: 1110 + 75*(lv-1)` phút (`~18.5h–39.7h`/cấp!), `getEraMatchedPlaceJobSpec` chưa có trần `480m`, `maxActiveJobs` kẹp tại `6`.
7. **Tách `3` mảng Dân làng (`src/core/civilization/villager.ts:59–131`, `villagerBuffs.ts`, `civilizationState.ts:63–71, 104, 297, 464–635`):**
   - `villagers`, `bronzeVillagers`, `ironVillagers` và `recruitedHistory: { stone, bronze, iron }` tách 3 mảng riêng. Phải gom thành 1 mảng `villagers` mang `era: CivilizationEra` + bảng `VILLAGER_ERA_REGISTRY[era]` trong mốc Refactor Đa Era trước khi thêm Era 4.
8. **Sprite, Awards, Unlocks, Formatter, ErrorCodes & Dev Tools:**
   - `src/ui/components/civilization/spriteRegistry.ts:99–189, 236–571` (chỉ map 3 Era skin & 3 sprite dân); `src/core/awards/awardsCatalog.ts:6–283` (đã có `availableFrom`, sẵn sàng nhận Era 4–6); `src/ui/utils/focusStatUnlock.ts:14–21`; `src/ui/utils/formatters.ts:137–205` (`COMPACT_TIERS` `B/M/K` có sẵn, chỉ cần thêm `'T'` `1e12`); `src/i18n/errorTranslator.ts:1007–1448`; `src/dev/devStateHelpers.ts` & `DevGodModePanel.tsx`.

---

## 3. KẾT QUẢ CHẠY THỰC TẾ `npx tsx scripts/simulateEra5.ts` (NGUYÊN VĂN)

```text
=== ERA 1-11 BAND SCALING & OVERFLOW CHECK ===
  Stone total levels by Era 11: 110 (> 100: YES)
  line_provisions Lv.110 upgrade cost: 4,858C (vs MAX_SAFE_INTEGER 9007199254740991)
  line_dwelling Lv.110 upgrade cost: 14,515C (safe margin 6.21e+11x)

=== ERA 1-6 STEP RATIO CHECK (ALL 16 LINES) ===
  line_provisions      | maxLv=39 | maxStep=1.27x | era4-6MaxStep=1.09x | mono=OK
  line_dwelling        | maxLv=39 | maxStep=1.33x | era4-6MaxStep=1.07x | mono=OK
  line_wisdom          | maxLv=39 | maxStep=1.26x | era4-6MaxStep=1.09x | mono=OK
  line_hearth          | maxLv=39 | maxStep=1.50x | era4-6MaxStep=1.25x | mono=OK
  line_monument        | maxLv=39 | maxStep=1.21x | era4-6MaxStep=1.09x | mono=OK
  line_survey          | maxLv=34 | maxStep=1.13x | era4-6MaxStep=1.08x | mono=OK
  line_workshop        | maxLv=34 | maxStep=1.22x | era4-6MaxStep=1.09x | mono=OK
  line_council         | maxLv= 5 | maxStep=1.24x | era4-6MaxStep=1.15x | mono=OK
  line_aqueduct        | maxLv=29 | maxStep=1.32x | era4-6MaxStep=1.09x | mono=OK
  line_guildhouse      | maxLv=29 | maxStep=1.20x | era4-6MaxStep=1.09x | mono=OK
  line_amphitheater    | maxLv=24 | maxStep=1.10x | era4-6MaxStep=1.10x | mono=OK
  line_academy         | maxLv=24 | maxStep=1.09x | era4-6MaxStep=1.09x | mono=OK
  line_windmill        | maxLv=17 | maxStep=1.07x | era4-6MaxStep=1.07x | mono=OK
  line_keep            | maxLv=17 | maxStep=1.07x | era4-6MaxStep=1.07x | mono=OK
  line_printing_press  | maxLv= 9 | maxStep=1.05x | era4-6MaxStep=1.05x | mono=OK
  line_observatory     | maxLv= 9 | maxStep=1.05x | era4-6MaxStep=1.05x | mono=OK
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

## 4. CÁC QUYẾT ĐỊNH CHỦ DỰ ÁN CẦN CHỐT TRƯỚC KHI CODE

1. **Chốt phí chuyển Era 4–6 (`feeCoins + minTotalFocusMinutes`):**
   - `Iron → Classical`: `12,100C + 2,820m` (khớp ERA-4a/4b)
   - `Classical → Medieval`: **`24,500C + 5,100m`** (đạt **`+23.0d`** @ `2h/d`, giữa khung `21–24d`)
   - `Medieval → Renaissance`: **`37,500C + 8,280m`** (đạt **`+31.5d`** @ `2h/d`, mục tiêu `~30d`)
   - `Renaissance → Industrial`: **`55,000C + 12,480m`** (đạt **`+40.0d`** @ `2h/d`, tăng đơn điệu)
2. **Chốt danh sách `6` dòng mới Era 4–6 & Diện tích (`24 → 27 → 30` nhà / `114 → 131 → 148` ô)** cùng `9` vai trò dân + `3` Hội phường (`design_era_4_6.md`).
3. **Chốt Chiến lược Asset (`docs/ERA_ASSET_PLAN.md` Mục 5):**
   - Dùng bộ **Tiny Town có sẵn** cho các công trình Era 5 (`MEDIEVAL`), và áp dụng **gộp `2 Era / 1 skin`** từ Era 7–11 (`INDUSTRIAL+EARLY_MODERN`, `MODERN+FUTURISTIC`) để tiết kiệm `~50%` công vẽ & dung lượng PNG.
   - Dân làng Era 4–6: giữ `0` PNG sheet mới bằng tint/badge từ `3` mẫu gốc, hay đặt vẽ `3` bộ trang phục riêng?
4. **Chốt đề xuất hỗ trợ nhóm `Casual` (`design_era_4_6.md` Mục 6.2):** có áp dụng gợi ý `"Hiệu quả thu nhập cao"` + bảo vệ Streak `1 ngày/tuần` ở phase code sau hay giữ nguyên độ khó hiện tại (`~2.3×` chậm hơn Optimal)?
5. **Thứ tự mở mốc code tiếp theo:** Duyệt chạy **Mốc Refactor Đa Era (`ERA-5b`)** trước → nối tiếp Era 4 → Era 5 → Era 6 (+ tính năng Nâng cấp nhiều cấp `+N`).

---

## 5. KIỂM ĐỊNH BIÊN GIỚI & RÀNG BUỘC (`ERA-5a`)

- **`npm run lint` (`tsc --noEmit`):** PASS (`0` lỗi trên toàn bộ `src/`, `__tests__/`, `scripts/simulateEra5.ts`).
- **`npm test`:** PASS (`881 / 881` ca kiểm thử trên `145` tệp, gồm `designNumbersSync5c2c1c.test.ts`).
- **`git status`:** Không có bất kỳ chỉnh sửa nào trong `src/`, `public/`, `__tests__/`. **`ERA_ADVANCE_ENABLED = false`**.
