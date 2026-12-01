# BÁO CÁO NGHIỆM THU — MILESTONE 5C — GIAI ĐOẠN 5C-2c-2: DÂN LÀNG BRONZE AGE (`smith`, `merchant`, `mason`), BỂ TUYỂN `BRONZE LONGHOUSE` & CHỐT `entryFloor` PHƯƠNG ÁN A

> **Lưu trữ báo cáo cũ:** Bản báo cáo **Milestone 5C-2c-1c** trước đó đã được sao lưu nguyên vẹn từng byte tại `respond_5c2c2_prev.md` (`23,552` bytes, khớp nguyên gốc `respond.md` của `5C-2c-1c`); toàn bộ các tệp `respond_*_prev.md` trước đó (`respond_5c2c1c_prev.md`, `respond_5c2c1b_prev.md`, `respond_5c2c1_prev.md`, `respond_5c2a_prev.md`, `respond_5c2b_prev.md`, `respond_5g_prev.md`, v.v.) đều được giữ nguyên vẹn.
> **Trạng thái công tắc Era:** **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:51`) **VẪN TẮT MẶC ĐỊNH**; không động chạm `5C-2c-3`, danh mục Stone Age (`6` công trình, `VILLAGER_ROLES = ['elder', 'crafter', 'woodworker']`), `RewardEngine`/XP, `Quests`, `Awards` (tên/ngưỡng), nhạc LOFI, hay địa hình/camera.
> **Trạng thái nghiệm thu:** Đã hoàn tất toàn bộ cài đặt, đối soát simulator & tài liệu, **`npm run lint` (`tsc --noEmit`) = `0` lỗi**, **`npx tsx scripts/simulateBronzeAge.ts` EXIT 0**, **`npm run clean && npm run build` = PASS** (**`34` tệp / `1,430,127 B`**, **`0` leak**), **`compile_applet` + `lint_applet` PASS**, và **`npm test` = `815 / 815 PASS` qua `3/3` lượt chạy liên tiếp** trên **`128`** tệp (`811` tĩnh + `4` ca vòng lặp `lifecycleRecovery`). **DỪNG chờ duyệt trước khi sang `5C-2c-3`.**

---

## 1. Tóm Tắt Triển Khai & Các Chốt Thiết Kế Ở `5C-2c-2`

1. **Ba vai trò dân làng Bronze độc lập với Stone Age:**
   - Giữ nguyên `VILLAGER_ROLES = ['elder', 'crafter', 'woodworker']` (`src/ui/components/civilization/spriteRegistry.ts:89`); bổ sung riêng `BRONZE_VILLAGER_ROLES = ['smith', 'merchant', 'mason']`, `BRONZE_VILLAGER_SHEETS`, `ALL_VILLAGER_ROLES`, `isBronzeVillagerRole`, `isAnyVillagerRole`, `getAnyVillagerSheetUrl` (`src/ui/components/civilization/spriteRegistry.ts:120-155`).
   - Bổ sung bể dữ liệu riêng `bronzeVillagers?: readonly BronzeVillager[]` trên `CivilizationState` (`src/core/civilization/civilizationState.ts:51, 79`) và `BronzeVillager` (`src/core/civilization/villager.ts:47-53`), **giữ nguyên `CURRENT_SCHEMA_VERSION = 7` và `CURRENT_CIVILIZATION_SCHEMA_VERSION = 2`**, tương thích ngược save cũ thiếu trường `bronzeVillagers`.
2. **Sức chứa `Bronze Longhouse`, công thức tuyển độc lập & trần vai trò `BRONZE_VILLAGER_MAX_PER_ROLE = 4`:**
   - Hằng số: `BRONZE_VILLAGER_BASE_RECRUIT_COST = 120`, `BRONZE_VILLAGER_RECRUIT_COST_RATIO = 1.28`, `BRONZE_VILLAGER_MAX_PER_ROLE = 4` (`src/core/civilization/constants.ts:64-67`).
   - Công thức `getBronzeVillagerRecruitCost(currentBronzeCount) = Math.round(120 * 1.28^n)` (`src/core/civilization/villager.ts:302-312`): `n = 0..9` = **`[120, 154, 197, 252, 322, 412, 528, 676, 865, 1107]`** → tổng `10` dân = **`4,633 Coins`** (tách biệt hoàn toàn với đường cong Stone Cave & `Founder Villager`).
   - Sức chứa Longhouse: `getBronzeVillagerCapacity(longhouse) = level * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL` (`2..10` ở `Lv.1..5`, `villager.ts:283-295`).
   - `evaluateBronzeRecruitment` (`villager.ts:317-411`) kiểm tra theo thứ tự: `CIV_INVALID_VILLAGER_ROLE` → `CIV_BRONZE_VILLAGER_ERA_LOCKED` (`era < BRONZE_AGE`) → `CIV_NO_BRONZE_LONGHOUSE` → `CIV_BRONZE_VILLAGER_CAPACITY_REACHED` → `CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED` (`>= 4`) → `CIV_VILLAGER_INSUFFICIENT_COINS`.
3. **Buff của 3 vai trò Bronze & Hiệp đồng `Bronze Guild` (giữ ranh giới tuyệt đối với Stone Age):**
   - `Smith` (`-5%/người`, trần **`-20%`** tại `4` người, `constants.ts:68-69`): chỉ giảm `baseCost` đặt công trình mới (`PLACE_BUILDING`, sàn `>= 1 Coin` qua `applyCostDiscount`, `villagerBuffs.ts:226-229, 312-322`), **không** giảm giá nâng cấp (`Elder`) hay mở đất (`Woodworker`).
   - `Merchant` (`+5%/người`, trần **`+20%`** tại `4` người, `constants.ts:70-71`) + **`Bronze Guild Synergy`** (`>= 1 smith && >= 1 merchant && >= 1 mason` → **`+10%`**, `constants.ts:75`, `villagerBuffs.ts:180-185, 206-216`): cộng tuyến tính vào `CoinBonus` qua `extractVillagerCoinBonuses` (`villagerBuffs.ts:264-305`) và `extractCappedCivilizationCoinBonuses` / `getCappedCivilizationCoinBonusRate` (`civilizationBonusHelper.ts:78-130`) — chỉ nhân Coins phiên Focus hợp lệ, **không** đụng XP/Quests/Awards, và bị kẹp chung dưới trần Era (`+150%` Stone / `+250%` Bronze+).
   - `Mason` (`-5%/người`, trần **`-20%`** tại `4` người, sàn **`>= 60` giây**, `constants.ts:72-74`): chỉ giảm thời gian `place` và `upgrade` qua `applyDurationDiscount` (`villagerBuffs.ts:328-346`; giữ `0s` cho công trình tức thì như Campfire, giữ nguyên `3,600s` của `expand` để tách bạch `Woodworker`).
4. **Hàng đợi xây dựng `crew` tối đa `21` thợ & Hiển thị bản đồ / cảnh Focus:**
   - `getTotalVillagerCount(villagers, founderRole, bronzeVillagers)` (`src/core/civilization/jobs.ts:105-115`) cộng gộp `Stone (<= 10) + Founder (0|1) + Bronze (<= 10) = 21` thợ cho `assignJobsFifo` / `assignJobsWithSchedule` / `validateSessionJobAssignment` / `assignVillagersToActiveJobs` (`jobs.ts:246-771`).
   - `getEffectiveVillagersForDisplay(villagers, founderRole, bronzeVillagers)` (`villager.ts:59-76`) hợp nhất hiển thị trên `MapGridView.tsx:347-352`, `VillagerSprite.tsx:6-44`, `FocusJobAssignmentCard.tsx:86-137`, `focusSceneModel.ts:304-347`, và `focusWorkSceneModel.ts:119-176`.
5. **Chốt `entryFloor` — Phương án A (`entryFloorPolicy: "A_preserve_actual_level"`):**
   - `applyEraAdvance` (`src/core/civilization/eraRules.ts:413-416`) và `CivilizationCoordinator.advanceEra` giữ nguyên cấp thực tế của công trình Stone Age mang sang khi lên Bronze Age (`elder_hut` giữ nguyên cấp và trần `maxLevel = 5`), ghi nhận chính thức tại `docs/design_numbers.json:39` và `docs/BRONZE_AGE_DESIGN.md:151, 256-258`.

---

## 2. Bằng Chứng Từng Thành Phần (`file:line`)

| Hạng mục | Bằng chứng mã nguồn / tài liệu | Xác nhận |
|---|---|---|
| Kill switch `ERA_ADVANCE_ENABLED` | `src/core/civilization/constants.ts:51` | **`false`** (không đổi) |
| Hằng số Bronze villagers & buffs | `src/core/civilization/constants.ts:64-75` | `120 × 1.28^n`, `maxPerRole = 4`, Smith `-5%/-20%`, Merchant `+5%/+20%`, Mason `-5%/-20% (min 60s)`, Guild `+10%` |
| Engine tuyển dân, sức chứa, hợp nhất hiển thị | `src/core/civilization/villager.ts:47-76, 99-125, 264-421` | `evaluateBronzeRecruitment`, `applyBronzeRecruitment`, `findBronzeLonghouse`, `getBronzeVillagerCapacity`, `getBronzeVillagerRecruitCost`, `getEffectiveVillagersForDisplay` |
| Buff engine & tính toán kẹp trần | `src/core/civilization/villagerBuffs.ts:49-76, 133-346`, `src/core/civilization/civilizationBonusHelper.ts:78-130` | `getBronzeVillagerRoleCounts`, `hasBronzeGuildSynergy`, `getVillagerBuffSummary`, `extractVillagerCoinBonuses`, `applyDurationDiscount` |
| Validation & Schema backward compat | `src/core/civilization/civilizationState.ts:51, 79, 378-380, 436-490` | Cho phép save thiếu `bronzeVillagers`; kiểm tra `longhouse` + sức chứa + cap vai trò + `totalCrew` |
| Coordinator & Chặn phá dỡ Longhouse | `src/background/civilizationCoordinator.ts:357-366, 506-513, 730-733, 1079-1178`, `src/background/sessionCoordinator.ts:443-449` | `placeBuilding` (Smith + Mason), `removeBuilding` (`CIV_LONGHOUSE_HAS_VILLAGERS`), `upgradeBuilding` (Mason), `recruitVillager` (Bronze/Stone dưới `StorageMutex`), `SessionCoordinator` validate crew `bronzeVillagers` |
| Simulator Web Preview (`extensionClient.ts`) | `src/ui/services/extensionClient.ts:122-128, 981, 1105, 1149, 1248, 1584, 2090, 2192-2215, 2288-2378, 2445-2455` | Parity 100% `RECRUIT_VILLAGER`, Smith cost, Mason duration, Longhouse demolish guard, và crew assignment |
| UI `BuildingDetailsModal` (`Longhouse` & `Mason`) | `src/ui/components/civilization/BuildingDetailsModal.tsx:26, 138, 186-239, 789-818, 867-975, 1048-1077, 1245-1249` | Cụm tuyển `Smith | Merchant | Mason` (`0/4..4/4`), khóa Stone Era / đầy chỗ / trần `4/4`, tóm tắt buff Bronze & badge `upgrade-mason-discount-badge` |
| UI `BuildingCatalogPanel` & `RewardHelpModal` | `src/ui/components/civilization/BuildingCatalogPanel.tsx:73, 197, 303, 425-483`, `src/ui/components/RewardHelpModal.tsx:245-272` | Giá gạch ngang + badge Smith `catalog-smith-badge-*`, badge thời gian Mason `catalog-mason-badge-*`, luật Dân làng Bronze + Bronze Guild trong `?` Help |
| UI Map, Focus Job & Scene | `src/ui/components/civilization/MapGridView.tsx:347-352`, `VillagerSprite.tsx:6-44`, `FocusJobAssignmentCard.tsx:86-137`, `src/ui/utils/focusSceneModel.ts:304-347`, `focusWorkSceneModel.ts:119-176` | Sprite `smith.png` / `merchant.png` / `mason.png` hoạt động ở Map & cảnh Focus |
| ErrorCodes & i18n Parity | `src/types/errors.ts:107-111`, `src/i18n/errorTranslator.ts:142-146`, `src/i18n/locales/{en,vi}.ts` | **`144` `ErrorCode`** (`+5`: `CIV_NO_BRONZE_LONGHOUSE`, `CIV_BRONZE_VILLAGER_ERA_LOCKED`, `CIV_BRONZE_VILLAGER_CAPACITY_REACHED`, `CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED`, `CIV_LONGHOUSE_HAS_VILLAGERS`); **`862` khóa EN = `862` khóa VI** |
| Tài liệu & Số liệu thiết kế | `docs/design_numbers.json:39, 53`, `docs/BRONZE_AGE_DESIGN.md`, `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `README.md`, `docs/test_inventory.md` | Đồng bộ 100% số liệu thật sau chỉnh sửa cuối |

---

## 3. Kết Quả Mô Phỏng (`npx tsx scripts/simulateBronzeAge.ts`)

- Chạy lệnh `npx tsx scripts/simulateBronzeAge.ts` sau khi cập nhật `BRONZE_VILLAGER_MAX_PER_ROLE` (`scripts/simulateBronzeAge.ts:35, 871-887`): **EXIT 0**.
- **Chi phí tuyển 10 dân Bronze (`n = 0..9`):** `[120, 154, 197, 252, 322, 412, 528, 676, 865, 1107]` → **`4,633 Coins`**.
- **Nhóm chuẩn `2h/ngày [60m×2]` (100% + Quests):** `S→B = 10d (Lv.14, +120%) | Floor = +41d | Max = +57d (Total 67d, Lv.36, +235%) | Exp = 12`.
- **Tổng hợp công việc xây dựng (Table D):** `Mason=0`: `285,600s (79.33h)`, bão hòa 4 slot tại `10..21` thợ = `72,300s (20.08h)`; `Mason=3 (-15%)`: `246,540s (68.48h)` → `62,535s (17.37h)`; `Mason=4 (-20% cap)`: `233,520s (64.87h)` → `59,280s (16.47h)`.

---

## 4. Kiểm Định Build, Lint, Parity & `3/3` Lần `npm test`

### 4.1. Build, Typecheck, Parity & Kiểm toán `dist/`

| Kiểm tra | Lệnh / Công cụ | Kết quả đo thật |
|---|---|---|
| Typecheck | `npm run lint` (`tsc --noEmit`) | **PASS — `0` lỗi TypeScript** |
| Applet verify | `compile_applet` + `lint_applet` (chạy đồng thời) | **PASS — cả 2 thành công** |
| Production bundle | `npm run clean && npm run build` | **PASS (746 ms)** — **`34` tệp, `1,430,127 B`** (`dist/background.js`: `134,277 B`, `dist/assets/popup-*.js`: `730,998 B`, `dist/assets/popup-*.css`: `123,037 B`) |
| Kiểm toán tài sản & leak `dist/` | Node audit trên `dist/` & `public/` | `0` tệp âm thanh, `0` tệp `.zip/.py/.ts/.tsx`, `0` dấu vết God Mode / `DEV_*`, `0` `jsxDEV`/`validateDOMNesting`, đủ `3` sheet `dist/assets/sprites/villagers/{mason,merchant,smith}.png` |
| Parity i18n & ErrorCodes | `npx tsx -e ...` | `enKeys: 862`, `viKeys: 862`, `errorCodes: 144` |

### 4.2. Kiểm Kê Suite & `3/3` Lượt Chạy Toàn Repo (`npm test`)

- **Kiểm kê chi tiết theo suite (`docs/test_inventory.md`):**
  - `__tests__/background/`: **`31`** tệp · `229` tĩnh / **`233`** thực tế (`+4` từ vòng lặp `lifecycleRecovery.test.ts:719-769`; thêm `bronzeVillagers5c2c2.test.ts` `3` ca, `828 ms`).
  - `__tests__/core/`: **`39`** tệp · `294` tĩnh / **`294`** thực tế (`0` chênh lệch; thêm `bronzeVillagers5c2c2.test.ts` `4` ca, `729 ms`; ghi chú `__tests__/core/levelSystem.test.ts` `4` ca từ bảng `5C-2c-1c` không hiện diện trên đĩa ở workspace này nên `38 + 1 = 39` tệp).
  - `__tests__/storage/`: **`12`** tệp · `34` / **`34`** thực tế.
  - `__tests__/integration/`: **`2`** tệp · `6` / **`6`** thực tế.
  - `__tests__/ui/`: **`44`** tệp · `248` tĩnh / **`248`** thực tế (thêm `bronzeVillagersUi5c2c2.test.ts` `4` ca, `1886 ms`).
  - **Tổng toàn repo hiện trên đĩa:** **`128`** tệp · **`811`** tĩnh / **`815`** ca kiểm thử thực thi (`+11` ca mới từ `3` tệp `5C-2c-2` cộng vào `800` tĩnh / `804` thực tế hiện có trên đĩa).

| Lượt chạy | Kết quả (`npm test`) | `duration_ms` |
|---|---|---:|
| **Run 1** | **`815 / 815 PASS` (`0` fail, `0` skipped, `0` cancelled)** | `44,736.69 ms` |
| **Run 2** | **`815 / 815 PASS` (`0` fail, `0` skipped, `0` cancelled)** | `41,460.05 ms` |
| **Run 3** | **`815 / 815 PASS` (`0` fail, `0` skipped, `0` cancelled)** | `43,170.92 ms` |

> **Giới hạn môi trường kiểm thử:** Toàn bộ `815` ca kiểm thử chạy trên Node.js (`tsx --test`) bằng React SSR (`renderToString`), mock canvas 2D và mock Chrome adapters; **luồng UI/Service Worker trên trình duyệt Chrome thật (`>= 116`) chưa được kiểm chứng trực tiếp trong phiên này**.

---

## 5. Điểm Dừng

**ĐÃ HOÀN TẤT MILESTONE 5C — GIAI ĐOẠN 5C-2c-2** (`ERA_ADVANCE_ENABLED = false` vẫn TẮT). **DỪNG TẠI ĐÂY** chờ người dùng nghiệm thu và duyệt trước khi mở khóa sang **`5C-2c-3`** (`ERA_ADVANCE_ENABLED = true`).
