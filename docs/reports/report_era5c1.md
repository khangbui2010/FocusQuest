# BÁO CÁO NGHIỆM THU — P7.3 — Era 4 Classical (ERA-5c-1): Nội dung Era 4 (`CLASSICAL` / Cổ Đại) & Cân lại Giá Lửa trại (`line_hearth`)

> **Trạng thái công tắc Era:** **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:107`) **VẪN TẮT MẶC ĐỊNH** trong toàn bộ bản build production `dist/`; bản QA chỉ bật opt-in qua `VITE_ERA_ADVANCE=true npm run build`.
> **Trạng thái rào Era:** `ERA_CONFIG_TABLE` mở `implemented: true` cho **Era 1–4 (`STONE_AGE`, `BRONZE_AGE`, `IRON_AGE`, `CLASSICAL`)**; **Era 5–11 (`MEDIEVAL..INTERPLANETARY`) giữ nguyên `implemented: false`** (`getEraAdvanceRequirements('CLASSICAL') === null`, chặn bởi `ERA_TARGET_INVALID`).
> **Trạng thái kiểm định:** **`npm run lint` = `0` lỗi**, **`npm test` = `900 / 900 PASS` trên `149` tệp** (`0` fail, `0` skipped), **`VITE_ERA_ADVANCE=true npm run build` = PASS (`1802` modules)**, **`npm run clean && npm run build` = PASS (`34` tệp / `1,685,730 B`, `0` mã `GOD MODE` / `jsxDEV`)**, **`npx tsx scripts/simulateEra5.ts` = EXIT 0**, **`npx tsx scripts/simulateEra4.ts` = EXIT 0**, **`npx tsx scripts/simulateEra2.ts` = EXIT 0**, **`npx tsx scripts/simulateBronzeAge.ts` = EXIT 0 (`[DEPRECATED]`)**.

---

## 1. TÓM TẮT THỰC THI & SO SÁNH VỚI NGUỒN SỰ THẬT (`ERA-5a`)

Mốc `ERA-5c-1` hoàn thiện toàn bộ nội dung **Era 4 (`CLASSICAL` / Cổ Đại)** và cân lại `line_hearth` trên nền kiến trúc đa Era `ERA-5b` mà **không** phá vỡ Schema `v10` (`fq_civilization: v5`) hay bất biến sản phẩm:

1. **Cân lại giá `line_hearth` (`src/core/civilization/buildingCatalog.ts:423-424`):**
   - Cập nhật `baseCost: 2 → 6`, `upgradeCostMultiplier: 1.04 → 1.20` (Band 1..4 dùng hệ số mượt dần theo bảng `ERA-5a`).
   - Đặt mới tại Stone (`Lv.1`) = `6C / 0s`; tại Bronze (`Lv.6`) = `59C / 60m`; tại Iron (`Lv.11`) = `192C / 338m`; tại Classical (`Lv.16`) = `523C / 480m`.
   - Đã đồng bộ vào `docs/design_numbers.json`, `docs/design_unified_buildings.md`, và `__tests__/fixtures/era1to3GoldenBaseline.json`.
2. **Mở khóa Era 4 (`CLASSICAL`) & Band 4 cho `10` dòng cũ + `2` dòng mới (`buildingCatalog.ts`, `eraRules.ts`, `jobs.ts`):**
   - `ERA_CONFIG_TABLE.CLASSICAL.implemented = true`; `IRON_AGE → CLASSICAL` mở chính thức với **`12,100` Coins + `2,820` phút Focus hoàn tất** (`getEraAdvanceRequirements('IRON_AGE')` trả object thật, không còn `null`).
   - `10` dòng công trình cũ được bổ sung **Band 4 (`CLASSICAL`)**:
     - Nhóm Stone (`+7` cấp → `maxLv = 22`): `line_provisions`, `line_dwelling` (`Lv.16–22` cấp tối đa `14` slot dân Cổ Đại), `line_wisdom`, `line_hearth`, `line_monument`.
     - Nhóm Bronze (`+7` cấp → `maxLv = 17` trừ Council): `line_survey`, `line_workshop`, `line_council` (`maxLv = 3`, mở **`7` slot việc xây dựng đồng thời**).
     - Nhóm Iron (`+7` cấp → `maxLv = 12`): `line_aqueduct`, `line_guildhouse`.
   - `2` dòng công trình mới ở `CLASSICAL` (`12` dòng tổng cộng, bản đồ tối đa `24` công trình / **`114` ô**):
     - **`line_amphitheater`** (*Đấu Trường Cổ*, `2×3`, `lim = 1`, `Lv.1–7`, `180C / 180m`, `COIN_BONUS` Primary + `RECRUIT_COST_DISCOUNT` Secondary, `focusUnlock`: mở khóa mốc **`90m` Marathon**).
     - **`line_academy`** (*Học Viện Cổ Điển*, `3×2`, `lim = 1`, `Lv.1–7`, `150C / 180m`, `UPGRADE_COST_DISCOUNT` Primary + `EXPAND_TIME_REDUCTION` Secondary, `focusUnlock`: mở khóa thẻ **Nhịp Tập Trung 28 Ngày** trong `StatsView`).
   - Trần `O4` ở `CLASSICAL`: `CoinBonus` **`+475%`**, `bScale = 1.15`, `upgradeCost = 50%`, `upgradeCostHeavy = 55%`, `buildCost = 40%`, `landCost = 50%`, `recruitCost = 40%`, `jobTime = 55%`; trần job `360m` (nâng cấp đơn) / `480m` (đặt mới đồng bộ Era).
3. **Dân làng Cổ Đại (`villager.ts`, `villagerBuffs.ts`, `BuildingDetailsModal.tsx`):**
   - `VILLAGER_ERA_REGISTRY.CLASSICAL`: `philosopher` (`+5%/+20% CoinBonus`), `orator` (`-5%/-20% UpgradeCost`), `legion_engineer` (`-5%/-20% AllJobTime`), thang giá `140 × 1.14^n` (`maxPaid = 12`, `maxPerRole = 4`), **Hội Cổ Đại (`+10% CoinBonus`)**.
   - Tab bể dân thứ 4 `CLASSICAL` trên `BuildingDetailsModal.tsx` mặc định mở ở `dwellingTab = 'CLASSICAL'` khi xem `line_dwelling` đạt `Lv.16+` ở `CLASSICAL` (giữ mặc định `'STONE'` cho `Lv.1..15` và các Era trước để bảo toàn 100% tương thích UI/SSR Era 1–3).
4. **Tính năng Focus mới, Thành tựu & DevTools:**
   - `DurationPresetChips.tsx` + `constants`: mở khóa nút chọn **`90m` Marathon** (Countdown/Pomodoro) khi hoàn thành `line_amphitheater` (hoặc ở `CLASSICAL` theo điều kiện mở khóa công trình).
   - `src/core/stats/classicalConsistency.ts` + `StatsView.tsx`: mở khóa thẻ **Nhịp Tập Trung 28 Ngày** (*Classical Focus Consistency*: số ngày tập trung / `28`, tỷ lệ nhịp, ngày trong tuần năng suất nhất, biểu đồ cột `7` ngày) khi hoàn thành `line_academy`.
   - `src/core/awards/awardsCatalog.ts`: bổ sung `classical_patron` và `classical_scribe_master` → tổng **`20` thành tựu** (ẩn hoàn toàn trước `CLASSICAL`).
   - `src/dev/devStateHelpers.ts` + `DevGodModePanel.tsx`: bổ sung preset **`classical_ready`** và **`classical_started`**, hỗ trợ `DEV_MEET_ERA_REQUIREMENTS` tới `CLASSICAL`, `applyDevRecruitFree` cho vai trò Cổ Đại.

---

## 2. KHÁC BIỆT CÓ CHỦ ĐÍCH TRÊN ERA 1–3 SO VỚI `ERA-5b` GOLDEN BASELINE

Theo yêu cầu minh bạch ranh giới Era 1–3, ngoài **2 thay đổi có chủ đích** dưới đây, toàn bộ giá trị Era 1–3 (`line_provisions`, `line_dwelling`, `line_wisdom`, `line_monument`, `line_survey`, `line_workshop`, `line_council`, `line_aqueduct`, `line_guildhouse`, dân Stone/Bronze/Iron, công thức Coins/XP, Quests, Awards 1–18) giữ **0% sai lệch**:

| Hạng mục | Trước (`ERA-5b` Golden) | Sau (`ERA-5c-1` Live) | Vị trí & Ghi chú kiểm chứng |
|---|---|---|---|
| **`line_hearth`** | `baseCost = 2`, `mult = 1.04` (`2..3C`) | **`baseCost = 6`, `mult = 1.20`** (`6C` đặt `Lv.1`; nâng `Lv.1→15`: `7..77C` *(đã đính chính từ ghi chú nhầm `6..30C` ở P7.5)*) | `buildingCatalog.ts:423-424`, đã cập nhật `era1to3GoldenBaseline.json:1031`, `design_numbers.json`, `design_unified_buildings.md` |
| **`IRON_AGE` Advance & `maxLevel`** | `getEraAdvanceRequirements('IRON_AGE') === null`; `def.maxLevel` dừng ở Band 3 (`15/10/2/5`) | `getEraAdvanceRequirements('IRON_AGE')` trả **`{ feeCoins: 12100, minTotalFocusMinutes: 2820 }`**; `def.maxLevel` cộng thêm Band 4 (`+7`, hoặc `+1` với `line_council`) | `eraRules.ts` (`implemented: true` cho `CLASSICAL`), giữ nguyên `getEffectiveMaxLevel(def, 'IRON_AGE')` khớp Golden (`era5bMultiEraFramework.test.ts` PASS) |

---

## 3. KẾT QUẢ CHẠY THẬT CÁC SIMULATOR (SAU KHI CÂN LẠI `line_hearth`)

### 3.1. `npx tsx scripts/simulateEra5.ts` (`EXIT 0` — Đọc trực tiếp `line_hearth` 6C/1.20 từ `src/core/`)

```text
=== ERA 1-11 BAND SCALING & OVERFLOW CHECK ===
  Stone total levels by Era 11: 110 (> 100: YES)
  line_provisions Lv.110 upgrade cost: 4,858C (vs MAX_SAFE_INTEGER 9007199254740991)
  line_dwelling Lv.110 upgrade cost: 14,515C (safe margin 6.21e+11x)

=== ERA 1-6 STEP RATIO CHECK (ALL 16 LINES) ===
  Global Max Step Ratio: 1.33x | Era 4-6 Max Step Ratio: 1.15x (<= 1.30x: YES) | All Monotonic: YES
  line_hearth | maxLv=39 | maxStep=1.29x | era4-6MaxStep=1.04x | mono=OK

=== ERA 5a FULL SIMULATION (ERA 1 -> ERA 6) ===
  Profile: 2h/d [60,60] Countdown
    NO_INVEST             | S->B:7.0d  | B->I:+18.0d (d25)  | I->C:+39.0d (d64)  | C->M:+80.0d (d144) | M->R:+121.5d (d266) | R->Ind:- (d-)
    OPTIMAL_BALANCED      | S->B:5.0d  | B->I:+8.0d (d13)   | I->C:+17.0d (d30)  | C->M:+24.0d (d54)  | M->R:+31.5d (d86)   | R->Ind:+42.0d (d128)
    OPTIMAL_AGGRESSIVE    | S->B:5.0d  | B->I:+8.0d (d13)   | I->C:+14.5d (d28)  | C->M:+23.0d (d51)  | M->R:+31.0d (d82)   | R->Ind:+41.0d (d123)
      CoinBonus@Adv: STON:+150% (raw +160%) | BRON:+250% (raw +270%) | IRON:+350% (raw +364%) | CLAS:+454% | MEDI:+538% | RENA:+633%
      RetireDip:     BRON=15% IRON=20% CLAS=10% MEDI=10% RENA=10%
    DISCOUNT_ONLY_EXPLOIT | S->B:13.5d | B->I:+33.0d (d47)  | I->C:+79.5d (d126) | C->M:+124.0d (d250)| M->R:+149.5d (d400) | R->Ind:- (d-)
  Profile: 1h/d [60] Countdown
    OPTIMAL_BALANCED      | S->B:10.0d | B->I:+15.0d (d25)  | I->C:+33.0d (d58)  | C->M:+50.0d (d108) | M->R:+68.0d (d176)  | R->Ind:+138.0d (d314)
    OPTIMAL_AGGRESSIVE    | S->B:10.0d | B->I:+15.0d (d25)  | I->C:+28.0d (d53)  | C->M:+51.0d (d104) | M->R:+71.0d (d175)  | R->Ind:+96.0d (d271)
  Profile: 4h/d [60x4] Countdown
    OPTIMAL_BALANCED      | S->B:2.5d  | B->I:+4.0d (d7)    | I->C:+7.8d (d14)   | C->M:+14.0d (d28)  | M->R:+17.5d (d46)   | R->Ind:+24.3d (d70)
    OPTIMAL_AGGRESSIVE    | S->B:2.5d  | B->I:+4.0d (d7)    | I->C:+6.5d (d13)   | C->M:+15.0d (d28)  | M->R:+19.8d (d48)   | R->Ind:+21.0d (d69)
  Profile: Pomodoro 2h/d [25x5=125m]
    OPTIMAL_AGGRESSIVE    | S->B:6.0d  | B->I:+10.0d (d16)  | I->C:+19.2d (d35)  | C->M:+30.0d (d65)  | M->R:+40.0d (d105)  | R->Ind:+51.2d (d156)
  Profile: Casual 2h/d [30x4, skip 1/7]
    CASUAL_SUBOPTIMAL     | S->B:9.5d  | B->I:+16.5d (d26)  | I->C:+31.3d (d57)  | C->M:+53.0d (d110) | M->R:+77.5d (d188)  | R->Ind:+100.0d (d288)
```
- **Nhận xét cân bằng sau tăng giá `line_hearth` (`2C/1.04 → 6C/1.20`):** Nhịp `2h/ngày` vẫn giữ chính xác **`5.0d` (Stone) / `+8.0d` (Bronze, `d13`) / `+14.5d..+17.0d` (Iron, `d28..d30`) / `+23.0d..+24.0d` (Classical, `d51..d54`)**, độ dốc bước nhảy Era 4–6 = **`1.15× <= 1.30×`**, chống skip `5–25m/ngày` đạt 100%, không làm lệch đường cong tiến độ.
- **`scripts/simulateBronzeAge.ts`:** Đã thêm banner `[DEPRECATED SINCE ERA-3]` và nhánh thoát an toàn `EXIT 0` hướng dẫn chuyển sang `simulateEra2.ts` / `simulateEra4.ts` / `simulateEra5.ts` (không còn văng lỗi runtime khi gọi CLI, vẫn giữ sạch `tsc --noEmit`).

---

## 4. ASSET ERA 4 (`CLASSICAL`) & DANH SÁCH ĐẶT VẼ SPRITE

- **Bản Beta (`ERA-5c-1`):** `UNIFIED_LINE_SPRITE_BANDS` đã nối đủ `12` slot `CLASSICAL` (`PLACEHOLDER_BUILDING_SKINS`: **`24` slot toàn catalog**, gồm `12` slot Band 4 Cổ Đại) sử dụng fallback cùng kích thước (`16×16` / `32×32` / `32×48` / `48×32` / `48×48` / `64×48`) kèm stage thi công `0..3` và tag nhận diện; **`0` lỗi tải, `0` crash**.
- **Dân làng Era 4:** Tái sử dụng 3 mẫu sheet `64×64` sẵn có kết hợp bộ lọc màu CSS (`sepia/gold`) + huy hiệu vai trò (`0` PNG sheet mới).
- **Danh sách `12` file PNG cần đặt vẽ riêng cho Era 4** đã ghi chi tiết kích thước & fallback tại [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) Mục `5.3`:
  `line_provisions_classical.png` (`32×32`), `line_dwelling_classical.png` (`48×48`), `line_wisdom_classical.png` (`32×32`), `line_hearth_classical.png` (`16×16`), `line_monument_classical.png` (`16×16`), `line_survey_classical.png` (`32×48`), `line_workshop_classical.png` (`48×32`), `line_council_classical.png` (`64×48`), `line_aqueduct_classical.png` (`48×32`), `line_guildhouse_classical.png` (`48×48`), `line_amphitheater_classical.png` (`32×48`), `line_academy_classical.png` (`48×32`). Các stage `0..3` sinh 100% tự động bằng `gen_bronze_construction.py`.

---

## 5. KIỂM ĐỊNH KỸ THUẬT & QUẢN LÝ TÀI LIỆU (`WORKFLOW.md`)

| Hạng mục | Lệnh chạy | Kết quả | Chi tiết |
|---|---|---|---|
| **Typecheck / Lint** | `npm run lint` | **PASS (`0` lỗi)** | Sạch toàn bộ `src/`, `src/dev/`, `__tests__/`, `scripts/` |
| **Test Suite** | `npm test` | **PASS (`900 / 900`)** | **`149` tệp**, `0` fail, `0` skipped (`i18n`: `1,156` khóa EN/VI `5/5` guard; `154` `ErrorCode`s) |
| **QA Build** | `npm run clean && VITE_ERA_ADVANCE=true npm run build` | **PASS** | `1802` modules; bật công tắc chuyển Era để test Ca 2–5 |
| **Production Build** | `npm run clean && npm run build` | **PASS (`ERA_ADVANCE=false`)** | **`34` tệp / `1,685,730 B`** trong `dist/`; `0` `GOD MODE` / `jsxDEV` / MP3 |
| **Simulators** | `npx tsx scripts/simulateEra{5,4,2}.ts` & `simulateBronzeAge.ts` | **PASS (`EXIT 0`)** | Toàn bộ simulator xanh; `simulateBronzeAge.ts` đã đánh dấu deprecated an toàn |
| **Xoay vòng báo cáo** | `docs/WORKFLOW.md` | **Hoàn tất** | Chuyển `report_era2c.md` → `docs/reports_archive/` (`66` tệp), `respond.md` (`ERA-5b`) → `docs/reports/report_era5b.md` (`6` bản tại `docs/reports/`), cập nhật `INDEX.md`, `MILESTONE_DIGEST.md`, `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `ERA_ASSET_PLAN.md`, `QA_ERA_ADVANCE.md` |

---

## 6. RỦI RO TỒN ĐỌNG & MỤC CẦN QA TRÊN CHROME THẬT

1. **Sprite Era 1–4 đang dùng placeholder giữ chỗ (`24` slot):** Đã cô lập trong `PLACEHOLDER_BUILDING_SKINS` và có bảng shopping list cho họa sĩ; hoàn toàn an toàn vì `ERA_ADVANCE_ENABLED = false` ở production.
2. **Kiểm chứng thủ công Chrome MV3 (`>= 116`):** Toàn bộ chuỗi `Stage 5C-1 → ERA-5c-1` cần test tay trên popup `400px` với bản QA `VITE_ERA_ADVANCE=true npm run build` theo Ca 1–5 tại [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (đặc biệt: chuyển `Iron → Classical`, tab `CLASSICAL` trên Catalog & Dwelling Lv.16+, nút `90m` Marathon, thẻ Consistency 28 ngày, giá `line_hearth` `6C`, và chặn Era 5 `MEDIEVAL`).
