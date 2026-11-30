# BÁO CÁO NGHIỆM THU — MILESTONE 5C — GIAI ĐOẠN 5C-2c-1: CÔNG TRÌNH BRONZE AGE (10 CÔNG TRÌNH), CÔNG TẮC `ERA_ADVANCE_ENABLED` VẪN TẮT

> **Lưu trữ báo cáo cũ:** Bản báo cáo **Milestone 5C-2a** trước đó đã được sao lưu nguyên vẹn từng byte tại `respond_5c2c1_prev.md` (`cmp -s respond.md respond_5c2c1_prev.md` PASS); mọi tệp `respond_*_prev.md` khác trong repo được giữ nguyên vẹn.
>
> **Trạng thái nghiệm thu:** Đã hoàn tất trọn vẹn **Milestone 5C — Giai đoạn 5C-2c-1**: tích hợp đầy đủ **10 công trình Bronze Age** (catalog, giới hạn đặt, nâng cấp, job xây đặt, mở khóa theo điều kiện, hiệu ứng thật trên UI Focus & giới hạn CoinBonus theo Era `150%` Stone / `250%` Bronze+, nối sprite `bronzeSpriteData.ts` + `bronzeConstructionSpriteData.ts`, i18n EN/VI parity `837/837` khóa, `139` mã lỗi, tab Era trên `BuildingCatalogPanel`) đồng thời giữ **`ERA_ADVANCE_ENABLED = false`**, giữ nguyên **3 vai trò dân làng Stone Age** (`elder`, `crafter`, `woodworker` — chưa thêm dân làng Bronze `5C-2c-2`), giữ nguyên **6 công trình Stone Age**, và vượt qua toàn bộ kiểm định (**`compile_applet` + `lint_applet` PASS**, **`npm run lint` = `0` lỗi**, **`npm run clean && npm run build` = PASS** với **`34` tệp / `1,399,852 B`**, **`npx tsx scripts/simulateBronzeAge.ts` EXIT 0**, **`npm test` = `789 / 789 PASS` qua `3/3` lượt chạy liên tiếp**).

---

## 1. Đối Chiếu Bước 0 & Tuân Thủ Phạm Vi `5C-2c-1`

1. **Rà soát số liệu thiết kế (`docs/BRONZE_AGE_DESIGN.md:15-28`):**
   - Số ô tối đa của Stone Age là **`63` ô** (`3×1 + 3×1 + 2×4 + 1×9 + 4×4 + 4×6 = 63` — khớp chính xác, không phải lỗi tính toán) và của Bronze Age là **`108` ô** (`2×4 + 2×6 + 1×8 + 1×6 + 1×12 + 2×4 + 2×9 + 2×6 + 2×6 + 2×6 = 108`), tổng cộng **`171` ô**.
   - Ghi chú sai số nhỏ trong tài liệu gốc: `docs/BRONZE_AGE_DESIGN.md:28` ghi "`16` công trình đặt mới tối đa" cho Bronze Age, trong khi tổng giới hạn đặt 10 công trình (`2+2+1+1+1+2+2+2+2+2`) thực tế là **`17` công trình Bronze Age** (mỗi công trình vẫn giữ đúng giới hạn đặt của bảng 1.1).
2. **Tuân thủ ranh giới phạm vi nghiêm ngặt:**
   - **`ERA_ADVANCE_ENABLED = false`** giữ nguyên tại `src/core/civilization/constants.ts:51`.
   - **Dân làng giữ nguyên 3 vai trò Stone Age:** `VILLAGER_ROLES = ['elder', 'crafter', 'woodworker']` tại `src/ui/components/civilization/spriteRegistry.ts:89` (chưa cho phép tuyển hay áp buff `smith`, `merchant`, `mason` — dành cho `5C-2c-2`).
   - **6 công trình Stone Age & `maxLevel` giữ nguyên (`§5.1A`),** trần thưởng Coin Stone Age `+150%` giữ nguyên (`1.5`), hệ thống `RewardEngine`/XP/Quests/Awards/Music/Schema (`CURRENT_SCHEMA_VERSION = 7`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 2`) không đổi.

---

## 2. Tóm Tắt Triển Khai & Tham Chiếu Mã Nguồn (`file:line`)

### 2.1. Dữ liệu công trình, giới hạn & luật mở khóa (`src/core/civilization/`)
- **`constants.ts:51-62`:** `ERA_ADVANCE_ENABLED = false`; giới hạn đặt Bronze (`BRONZE_AGE_BUILDING_LIMITS`), `BRONZE_LONGHOUSE_SLOTS_PER_LEVEL = 2`, `STONE_AGE_COIN_BONUS_CAP = 1.5` (`+150%`), `BRONZE_AGE_COIN_BONUS_CAP = 2.5` (`+250%`).
- **`buildingTypes.ts:83-85`:** mở rộng `BuildingUnlockRequirements` với `requiredRoles?: readonly string[]` và `prerequisiteBuildingIds?: readonly string[]`.
- **`buildingCatalog.ts:160-405`:** định nghĩa `BRONZE_AGE_BUILDING_DEFINITIONS` (`10` công trình: `bronze_apiary`, `bronze_watchtower`, `bronze_longhouse`, `bronze_scribe_hall`, `bronze_town_hall`, `bronze_market_stall`, `bronze_irrigated_field`, `bronze_grain_silo`, `bronze_craft_workshop`, `bronze_forge`) và gộp `ALL_BUILDING_DEFINITIONS` (`16` công trình: `6` Stone + `10` Bronze) với thông số chuẩn từ `docs/BRONZE_AGE_DESIGN.md`.
- **`buildingUpgrade.ts:101, 127, 565, 598-660`:**
  - `bronze_longhouse` mở nâng cấp tới Lv.5 (`2 × level` suất chỗ ở Bronze).
  - `getBuildingMaxActiveCount` trả đúng giới hạn đặt của từng công trình Bronze.
  - `evaluateBuildingUnlockRequirements` kiểm tra đồng thời `requiredEra`, `minPlayerLevel`, `minTotalFocusMinutes`, `requiredVillagers`, `requiredRoles` (nếu có) và `prerequisiteBuildingIds` (công trình tiền đề phải đã có trên bản đồ và không đang thi công).
- **`jobs.ts:51-82`:** `CONSTRUCTION_PLACE_SPEC` mở rộng đủ `16` mục (`6` Stone + `10` Bronze) khớp `crew` và `durationSeconds` (`3,600s`–`14,400s`).
- **`eraRules.ts:154-159` & `civilizationBonusHelper.ts:94-126`:** `getEraCoinBonusCap(era)` trả `1.5` cho `STONE_AGE` và `2.5` cho `BRONZE_AGE+`; `extractCappedCivilizationCoinBonuses` và `getCappedCivilizationCoinBonusRate` được dùng thống nhất tại `App.tsx:558`, `TimerView.tsx:266`, `CivilizationScreen.tsx:551`, `civilizationCoordinator.ts:116`, và `extensionClient.ts:962, 1128, 1226, 1561`.

### 2.2. Coordinator, mã lỗi, i18n & simulator client
- **`src/types/errors.ts:75-76` & `src/i18n/errorTranslator.ts`:** bổ sung `CIV_REQUIRES_VILLAGER_ROLES`, `CIV_REQUIRES_PREREQUISITE_BUILDING`, `CIV_BUILDING_PLACEMENT_LIMIT_REACHED`, nâng tổng `ALL_KNOWN_ERROR_CODES` từ `136` lên **`139`** với thông điệp song ngữ EN/VI đầy đủ.
- **`src/background/civilizationCoordinator.ts` & `src/ui/services/extensionClient.ts`:**
  - Hỗ trợ kiểm tra điều kiện mở khóa Bronze đầy đủ (bao gồm `prerequisiteBuildingIds`, `requiredVillagers`, giới hạn từng công trình Bronze) trên cả background coordinator thật và mock simulator; đồng thời giữ nguyên khóa chuyển Era khi `ERA_ADVANCE_ENABLED = false`.
  - `extensionClient.ts:3674-3688`: bổ sung tham số tùy chọn `lifetimeFocusMinutes` trên `seedMockCivilizationForTest(...)` để kiểm thử tích hợp parity với simulator.
- **`src/i18n/locales/en.ts` & `src/i18n/locales/vi.ts`:** bổ sung đầy đủ tên/mô tả 10 công trình Bronze Age, nhãn tab Era (`civ.catalog.era.STONE_AGE`, `civ.catalog.era.BRONZE_AGE`), thông báo mở khóa, năng suất theo Era và preset Hội đồng Bronze — nâng từ điển từ `790` lên **`837` khóa**, **EN/VI parity 100%** (bao gồm mô tả `bronze_scribe_hall` khớp `buildingCatalog.ts:228`).

### 2.3. Sprite & Giao diện (`src/ui/`)
- **`src/ui/components/civilization/spriteRegistry.ts:192-253`:** nối `getBuildingSprite` và `getConstructionSprite` sang `bronzeSpriteData.ts` (`10` công trình Bronze) và `bronzeConstructionSpriteData.ts` (`40` sprite giai đoạn thi công `0..3`), kiểm tra toàn diện không còn ô trống/thiếu sprite.
- **`src/ui/components/civilization/BuildingCatalogPanel.tsx:250-252, 357+` & `BuildingDetailsModal.tsx`:** phân tab `Stone Age | Bronze Age` dùng khóa dịch tĩnh (pass `i18nStaticGuard`), hiển thị badge khóa Era, công trình tiền đề, số lượng đặt hiện tại/tối đa, và hiệu ứng thật của từng công trình Bronze.
- **Hiệu ứng 3 công trình `FOCUS_SUPPORT` Bronze (§5.5A):**
  - `bronze_scribe_hall` (`focus_metric_era_productivity`): `src/ui/utils/focusStatUnlock.ts:15` + `src/ui/components/StatsView.tsx:832` hiển thị thẻ `stats-era-productivity-rate` (bị khóa với `—` trước khi xây, mở số liệu Coin/giờ & hiệu suất theo Era khi hoàn tất).
  - `bronze_town_hall` (`focus_preset_bronze_council`): `src/ui/utils/focusStatUnlock.ts:17` + `src/ui/components/DurationPresetChips.tsx:5` + `src/ui/components/TimerView.tsx` mở các chip preset `[75, 90, 120]` phút cho phiên Countdown khi `bronze_town_hall` hoàn thành.
  - `bronze_longhouse`: mở `2 × level` suất dân làng Bronze trên `BuildingDetailsModal` / `BuildingCatalogPanel` (tối đa `10` suất ở Lv.5; sẵn sàng cho tuyển dân Bronze ở `5C-2c-2`).

---

## 3. Danh Sách Tệp Tạo Mới & Sửa Đổi

### Tệp mã nguồn sản phẩm (`src/`)
- **Sửa đổi:**
  - `src/App.tsx`
  - `src/core/civilization/constants.ts`
  - `src/core/civilization/buildingTypes.ts`
  - `src/core/civilization/buildingCatalog.ts`
  - `src/core/civilization/buildingUpgrade.ts`
  - `src/core/civilization/eraRules.ts`
  - `src/core/civilization/civilizationBonusHelper.ts`
  - `src/core/civilization/jobs.ts`
  - `src/types/errors.ts`
  - `src/i18n/errorTranslator.ts`
  - `src/i18n/locales/en.ts`
  - `src/i18n/locales/vi.ts`
  - `src/background/civilizationCoordinator.ts`
  - `src/ui/services/extensionClient.ts`
  - `src/ui/utils/buildingI18n.ts`
  - `src/ui/utils/focusStatUnlock.ts`
  - `src/ui/components/StatsView.tsx`
  - `src/ui/components/DurationPresetChips.tsx`
  - `src/ui/components/TimerView.tsx`
  - `src/ui/components/civilization/spriteRegistry.ts`
  - `src/ui/components/civilization/BuildingCatalogPanel.tsx`
  - `src/ui/components/civilization/BuildingDetailsModal.tsx`
  - `src/ui/components/civilization/CivilizationScreen.tsx`
  *(Giữ nguyên hoàn toàn `VILLAGER_ROLES` = `['elder', 'crafter', 'woodworker']`, `STONE_AGE_BUILDING_DEFINITIONS`, `RewardEngine`, `QuestCoordinator`, `AwardsEngine`, `MigrationRunner` v7, và `ERA_ADVANCE_ENABLED = false`.)*

### Tệp kiểm thử (`__tests__/`)
- **Tạo mới (2):**
  - `__tests__/background/bronzeBuildings5c2c1.test.ts` (`5` tests — catalog/specs/caps `150%` vs `250%`/prereqs/limits/simulator parity)
  - `__tests__/ui/bronzeBuildingsUi5c2c1.test.ts` (`4` tests — catalog tabs EN/VI, sprites/details, `bronze_scribe_hall` stat unlock, `bronze_town_hall` `[75, 90, 120]` presets)
- **Sửa đổi test hiện có (3):**
  - `__tests__/core/jobs.test.ts` (cập nhật tổng `CONSTRUCTION_PLACE_SPEC` từ `6` → `16`)
  - `__tests__/background/errorCodesAndTranslator.test.ts` (bổ sung tham số mẫu cho `3` mã lỗi mới, tổng `139`)
  - `__tests__/ui/fullBilingual.test.ts` (bổ sung mẫu tham số song ngữ, kiểm tra `837` khóa EN/VI)

### Tài liệu & Báo cáo
- **Tạo mới (1):** `respond_5c2c1_prev.md` (sao lưu báo cáo `5C-2a`)
- **Sửa đổi (5):** `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `README.md`, `respond.md`

---

## 4. Kết Quả Kiểm Định Toàn Repo Sau Chỉnh Sửa Cuối

### 4.1. Simulator, Typecheck & Production Build (`dist/` trước vs sau `5C-2c-1`)

| Hạng mục | Trước `5C-2c-1` (Baseline `5C-2a`) | Sau `5C-2c-1` (Thực tế đo được) | Ghi chú |
|---|---|---|---|
| **`compile_applet` & `lint_applet`** | PASS | **PASS** | Chạy song song thành công, `tsc --noEmit` `0` lỗi |
| **Typecheck (`npm run lint`)** | `0` lỗi | **PASS (`0` lỗi TypeScript)** | Toàn bộ `src/` & `__tests__/` |
| **Simulator (`npx tsx scripts/simulateBronzeAge.ts`)** | `EXIT 0` | **PASS (`EXIT 0`)** | `cells=108, buildingBonusMax=+70.0%, floorNet~=22757, maxGross=54836, maxNet~=38743` |
| **Build (`npm run clean && npm run build`)** | **PASS (`34` tệp, `1,369,518 B`)** | **PASS (`34` tệp, `1,399,852 B`)** | `+30,334 B` tổng `dist/` |
| **`dist/background.js`** | `130,945 B` | **`131,847 B`** | `+902 B` (`ERA_ADVANCE_ENABLED = false`) |
| **`dist/assets/popup-*.js`** | `699,973 B` | **`713,578 B`** | `+13,605 B` |
| **`dist/assets/popup-*.css`** | `120,875 B` | **`121,764 B`** | `+889 B` |
| **Kiểm tra sạch `dist/`** | `0` leak | **PASS (`0` leak)** | `0` `DEV_*`, `0` `GOD_MODE`, `0` `jsxDEV`, `0` tệp audio/ts |

### 4.2. Toàn Bộ Bộ Kiểm Thử (`npm test` — `3` lượt chạy liên tiếp)

| Lượt chạy | Kết quả (`tests / pass / fail / skipped`) | Thời lượng (`duration_ms`) |
|---|---|---|
| **Run 1** | **`789 / 789 PASS` (`0` fail, `0` skipped)** | `39,948.84 ms` |
| **Run 2** | **`789 / 789 PASS` (`0` fail, `0` skipped)** | `40,285.32 ms` |
| **Run 3** | **`789 / 789 PASS` (`0` fail, `0` skipped)** | `38,708.76 ms` |

> **Phạm vi kiểm thử tự động:** Các bài kiểm thử chạy trên Node.js (`tsx --test`) bằng React SSR (`renderToString`), mock canvas 2D và mock Chrome storage/messaging adapters; **chưa chạy trực tiếp trong popup/Service Worker Chrome thật**.

---

## 5. Checklist Nghiệm Thu Thủ Công Trên Chrome Unpacked (`dist/`)

1. Mở `chrome://extensions/` → bật **Developer mode** → **Load unpacked** thư mục `dist/`.
2. Mở popup extension (`400×600px`), vào tab `Map` → mở `BuildingCatalogPanel`: kiểm tra 2 tab `Stone Age` (`6` công trình cũ giữ nguyên) và `Bronze Age` (`10` công trình mới hiển thị đúng icon pixel từ `bronzeSpriteData.ts`, badge khóa yêu cầu `Bronze Age`, điều kiện dân số & công trình tiền đề).
3. Kiểm tra nút Era trên `CivilizationHeader`: xác nhận công tắc **`ERA_ADVANCE_ENABLED` vẫn TẮT** (`EraAdvanceModal` báo khóa tính năng, không cho chuyển sang Bronze Age trong bản chạy thật này).
4. Vào tab `Stats` và `Focus`: xác nhận thẻ năng suất theo Era (`stats-era-productivity-rate`) hiển thị trạng thái khóa `—` và chưa mở preset `[75, 90, 120]` khi chưa có `bronze_scribe_hall` / `bronze_town_hall`.
5. Đổi ngôn ngữ `EN | VI` trên `Header` để xác nhận toàn bộ tên, mô tả 10 công trình Bronze, nhãn tab Era và thông báo điều kiện đều song ngữ đầy đủ không có khóa thô.

**DỪNG — CHỜ DUYỆT MILESTONE 5C — GIAI ĐOẠN 5C-2c-1.**
