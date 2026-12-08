PHASE 7.5 — Nâng nhiều cấp +N & gợi ý hiệu quả thu nhập (ERA-5d)

> **Trạng thái nghiệm thu:** **HOÀN TẤT CODE, TEST, SIMULATOR & BUILD — CHƯA KIỂM CHỨNG THỦ CÔNG TRÊN CHROME THẬT (`ERA_ADVANCE_ENABLED = false` MẶC ĐỊNH).**
> - **Kiểm định thực tế:** `npm run lint` (`tsc --noEmit`) = **`0` lỗi** · `compile_applet` & `lint_applet` = **PASS** · `npm test` = **`933 / 933 PASS` trên `158` tệp** (`0` fail, `0` skipped; `+3` tệp mới `multiLevelUpgrade.test.ts`, `upgradeBuildingToLevel.test.ts`, `multiLevelUpgradeUi.test.ts`) · `VITE_ERA_ADVANCE=true npm run build` = **PASS (`1811` modules)** · `npm run clean && npm run build` (`ERA_ADVANCE=false` mặc định) = **PASS (`33` tệp / `1,816,600 B` trong `dist/`, `0` mã `GOD MODE` & `jsxDEV`, `0` audio cục bộ)** · `simulateEra5 / 4 / 2` = **EXIT 0**.
> - **Bất biến & Đổi thứ tự Roadmap:** Giữ nguyên công thức thưởng gốc, `Zero Passive Income`, `All-or-Nothing`, Hướng A, vòng đời dân `STAGGERED_240_420`, golden baseline Era 1–4 (`era1to3GoldenBaseline.json`), Schema **`v10`** (`fq_civilization: v5`), và `ERA_ADVANCE_ENABLED = false`. Đã cập nhật `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`: **`P7.5` = Nâng nhiều cấp (+N) & gợi ý Casual ✅🧪**, **`P7.6` = Era 6 Renaissance 🔄 kế tiếp**, `P7.3` / `P7.4` / `P8.1` = ✅🧪.

---

## 1. CHẶNG 0 — KIỂM TOÁN & DỌN CÁC ĐIỂM TỒN ĐỌNG TỪ P7.3 / P7.4

### 1.1. Tóm tắt kiểm toán cơ chế Job nâng cấp nối tầng (`docs/design_multilevel_upgrade.md`)
- **`getEffectiveTargetLevel` (`src/core/civilization/jobs.ts:456–476`):** Duyệt mọi job `kind === 'upgrade'` của `buildingId` và trả về `max(instance.level, max(job.targetLevel))` → cho phép nối chuỗi `L+1..L+N` mà không cần `instance.level` tăng ngay.
- **`evaluateBuildingUpgrade` (`src/core/civilization/buildingUpgrade.ts:394–641`):** Kiểm tra tuần tự `place` đang chạy, `expectedLevel === fromLevel`, category/Era unlock, `fromLevel < effectiveMaxLevel`, `requiredPlayerLevel`, `crew`, và `playerCoins >= cost`; áp chiết khấu từng cấp qua `getEffectiveUpgradeCostDiscountRate(effectSummary, targetLevel, def)` (quan trọng khi chuyển qua mốc Heavy `Lv.11+`).
- **Xếp lịch FIFO, thợ & giới hạn khe (`jobs.ts:347–386, 579–967`):** `getEffectiveMaxActiveJobs` = `min(14, 4 + councilBonusSlots)`. `assignJobsFifo` chỉ bật `ACTIVE` cho job có `targetLevel` nhỏ nhất của mỗi công trình; các job kế tiếp giữ `PENDING`, không giới hạn cứng độ dài hàng đợi trong `validateCivilizationState`. Trong phiên (`advanceJobs` `1065–1183`), `autoContinueJobs !== false` tự đẩy giây Focus dư sang job `targetLevel + 1` kế tiếp ngay khi job trước hoàn tất.
- **Hủy nối tầng & hoàn tiền (`civilizationCoordinator.ts:982–1086`):** Khi hủy job `targetJob.kind === 'upgrade'`, hệ thống hủy toàn bộ job có `j.targetLevel >= targetJob.targetLevel`, hoàn **`100%`** `paidCoins` cho từng job chưa chạy (`remainingSeconds === totalSeconds`) và **`50%`** cho từng job đã chạy `> 0s`.

### 1.2. Đối chiếu mâu thuẫn giữa tài liệu cũ và Prompt P7.5
1. **Gộp job (`docs/design_era_framework.md` §3.2) vs Chuỗi job nối tầng (Prompt P7.5):** Tài liệu framework từng nêu gộp `+N` thành 1 job kẹp trần `480m`. Triển khai **bám đúng Prompt P7.5**: tạo đúng `N` job `upgrade` nối tầng độc lập, không tạo luật kinh tế mới, giữ nguyên trần `360m`/`480m`, tổng giá = tổng giá từng cấp (đã áp giảm giá từng cấp), tổng thời gian = tổng thời gian từng job.
2. **Phạm vi gợi ý Casual (`docs/design_era_4_6.md` §6.2) vs Prompt P7.5:** Tài liệu cũ từng đề cập badge `"Hiệu quả thu nhập cao"` ở công trình và bảo vệ `Streak`. Triển khai **bám đúng Prompt P7.5**: chỉ hiển thị gợi ý hiệu quả thời lượng ở màn chọn thời lượng (`TimerView` & `RewardHelpModal`), **không** đổi công thức thưởng, **không** thêm bảo vệ Streak.

### 1.3. Kết quả dọn 3 điểm tồn đọng từ P7.3 / P7.4
1. **Giá nâng `line_hearth` (`6 × 1.20^L`):** Đã chạy trực tiếp `calculateUpgradeCost(getBuildingDefinition('line_hearth')!, level)` cho `L = 1..14`: thu được đúng `7, 9, 10, 12, 15, 18, 21, 26, 31, 37, 45, 53, 64, 77` (`baseCost = 6C` khi đặt `Lv.1`, nâng `Lv.1→15` là `7..77C`). Đã đính chính ghi chú nhầm `"6..30C Lv1–15"` tại `docs/MILESTONE_DIGEST.md:317` và thêm chú thích đính chính tại `docs/reports/report_era5c1.md:44`.
2. **Số tệp `dist/` giảm `34 → 33` (từ P7.3 sang P8.1/P7.4/P7.5):** Kiểm tra trực tiếp `dist/` thực tế gồm `25` tệp tĩnh copy từ `public/` + `8` tệp bundle do Vite 8 / Rolldown sinh (`index.html`, `blocked.js`, `offscreen.js`, `background.js`, `assets/popup-*.css`, `assets/popup-*.js`, `assets/storageKeys-*.js`, `assets/dateUtils-*.js`). Khi `P8.1` thêm `skyMode` vào `storageKeys.ts`, Rolldown gộp module `i18n` và `storageKeys` chung giữa `popup` / `blocked` vào `assets/storageKeys-*.js` (`187.75 KB`), giảm đúng `1` chunk phụ (`5 → 4` tệp trong `dist/assets/`), **0 mất bất kỳ sprite, CSS, font hay entrypoint nào**.
3. **Asset Era 5 & Đánh giá Kenney Tiny Town (`v1.1`):** Hiện `PLACEHOLDER_BUILDING_SKINS` (`spriteRegistry.ts`) có `38` slot giữ chỗ trong đó `MEDIEVAL` là `14/14` (`100%` placeholder khớp `1:1` footprint, `0` lỗi tải). Bộ `/public/assets/sprites/kenney-tiny-town/tilemap_packed.png` (`192×176px`, `132` tile `16×16`, **CC0 1.0** của Kenney, đã có `/CREDITS.md` và `/public/assets/sprites/CREDITS.md`) có đủ tường đá/mái ngói cho công trình dạng nhà `2×2..4×3` ở `P8.2/P8.3`, nhưng thiếu cánh quạt `line_windmill`, cầu `line_aqueduct` và các biểu tượng `1×1`; hơn nữa luồng sprite sau `5G-2` ưu tiên vẽ `PixelSpriteMatrix` để đồng bộ giàn gỗ 4 giai đoạn → đề xuất dùng bảng màu & cấu trúc Tiny Town làm tham chiếu cho đợt vẽ `P8.2/P8.3`.

---

## 2. KIẾN TRÚC NÂNG NHIỀU CẤP (`+N`) & GỢI Ý CASUAL

### 2.1. Chọn phương án thanh toán & chống xung đột (`UPGRADE_BUILDING_TO_LEVEL`)
- **Quyết định chọn:** Giữ nguyên mô hình **trả tiền khi tạo job** dưới dạng **1 transaction nguyên tử `UPGRADE_BUILDING_TO_LEVEL`** (`{ buildingId, expectedLevel, targetLevel }`) chạy trong `StorageManager.executeCivilizationTransaction` dưới `StorageMutex`.
- **Vì sao chọn phương án này (và lý do bác bỏ phương án khác):**
  - *So với gọi N lần `UPGRADE_BUILDING` liên tiếp từ UI:* Nếu SW bị Chrome kill hoặc popup đóng giữa chừng ở bước `k`, người chơi kẹt nửa chuỗi job và tốn `k` lần ghi `chrome.storage.local`. Với `UPGRADE_BUILDING_TO_LEVEL`, toàn bộ `N` `ConstructionJob` và tổng trừ Coins ghi xuống `chrome.storage.local` trong **đúng 1 lần `setMultiple`**; lỗi ghi tự rollback 100%.
  - *So với trả từng chặng khi job trước xong (`advanceJobs`):* Trả từng chặng tạo ra giao dịch trừ ví ngầm ngoài chủ ý lúc hoàn thành phiên, không thể hủy/hoàn tiền cả chuỗi trước khi chạy và phá mô hình trả trước của hệ thống job hiện tại.
  - *Chống bấm đúp, 2 popup & giới hạn quy mô:* UI khóa nút trong lúc gọi IPC + bắt buộc xác nhận 1 bước; backend so khớp khóa lạc quan `expectedLevel === getEffectiveTargetLevel(instance, jobs)` bên trong `StorageMutex` nên popup thứ 2 nhận `BUILDING_LEVEL_MISMATCH`. Số job tạo mỗi lần bị giới hạn tự nhiên bởi `effectiveMaxLevel` (`<= 29` bước tại `Lv.1→30` Era 5, dung lượng < `7 KB`).

### 2.2. Giao diện Chi tiết Công trình (`BuildingDetailsModal.tsx`) & Chứng minh Tương đương `1:1`
- **Điều khiển `"Nâng tới Lv.X"` + Phím nhanh (`+1 / +5 / MAX`):**
  - Chỉ hiện khi `isCategoryUpgradeable && !isUnderConstruction && fromLevel < maxLevel && maxLevel - fromLevel >= 2`.
  - Hỗ trợ stepper `−` / `+`, `<select>` chọn đích `Lv.(fromLevel+1)..Lv.maxLevel`, cùng `3` phím nhanh `+1`, `+5` (disable khi `fromLevel + 5 > maxLevel`), và `MAX` (`maxLevel` theo `effectiveMaxLevel` của Era hiện tại).
  - Bảng xem trước hiển thị: tổng giá, giá gốc gạch ngang khi có chiết khấu, tổng thời gian, thợ tối đa cần, delta từng `EffectLane` & sức chứa `line_dwelling` trước → sau, cảnh báo kẹp trần **`O4`** (`upgrade-clamp-warning`), danh sách chi tiết từng bước `Lv.k → Lv.k+1`, và đề xuất **"Nâng tối đa trong khả năng"** (`apply-max-affordable-btn`, hoặc `apply-max-gate-btn` khi vướng Player Level).
  - **Xác nhận 1 bước trước khi trả tiền:** Chọn `+2` trở lên phải đi qua hộp xác nhận `multi-upgrade-confirm-box` trước khi trừ tiền; chọn `+1` giữ hành vi bấm 1 bước để tương thích ngược 100%.
- **Kiểm chứng tương đương (`multiLevelUpgrade.test.ts`, `upgradeBuildingToLevel.test.ts`):** Đã chứng minh nâng `1 → 30` một lần qua `UPGRADE_BUILDING_TO_LEVEL` (đi qua ngưỡng Heavy `Lv.11+` cùng `line_guildhouse`, `line_council`, `mason`, `master_carpenter`) cho **cùng từng đồng Coins, từng giây thời gian job, từng cấp job (`ACTIVE` + `PENDING`), thời điểm hoàn thành và hoàn tiền hủy nối tầng `50%`/`100%`** y hệt `29` lần gọi `UPGRADE_BUILDING` tuần tự.

### 2.3. Gợi ý "Hiệu quả thu nhập" Casual (`rewardPreview.ts`, `TimerView.tsx`, `RewardHelpModal.tsx`)
- `getDurationEfficiencyHint` (`src/core/reward/rewardPreview.ts`) đọc trực tiếp `SESSION_MULTIPLIER_TIERS`, `MultiplierRules.getSessionMultiplier`, và `getSessionRewardPreview` — **0 giá trị hardcode**.
- Tại màn setup Countdown (`TimerView.tsx`, `data-testid="duration-efficiency-hint"`): hiển thị bậc nhân `M(T)` hiện tại (`×1.0..×2.5`), tốc độ `Coins/phút`, dòng `"Còn X phút để lên bậc kế tiếp (×Y)"` kèm nút nhảy nhanh sang bậc kế tiếp (hoặc nhãn đã đạt đỉnh `×2.5`), và nút làm nổi bật mốc có hiệu suất `Coins/phút` cao nhất đang mở khóa (bao gồm `90m` Marathon khi đã hoàn thành `line_amphitheater`).
- `RewardHelpModal.tsx` bổ sung mục giải thích ngắn (`data-testid="help-casual-efficiency-tip"`) ở phần Cơ chế Multiplier, EN/VI đồng bộ `100%`.

---

## 3. DANH SÁCH TỆP TẠO MỚI / CẬP NHẬT

- **Tài liệu & Thiết kế:** `docs/design_multilevel_upgrade.md` *(mới)*, `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/MILESTONE_DIGEST.md`, `docs/QA_ERA_ADVANCE.md` (`Ca 8`), `docs/test_inventory.md`, `docs/reports_archive/INDEX.md`, `docs/reports/report_era5c1.md` *(đính chính `line_hearth`)*; xoay vòng `/respond.md` (`P7.4`) → `docs/reports/report_era5c2.md` & `docs/reports/report_era4a.md` → `docs/reports_archive/report_era4a.md`.
- **Core, Background & Protocol:** `src/core/civilization/multiLevelUpgrade.ts` *(mới)*, `src/core/reward/rewardPreview.ts`, `src/types/errors.ts`, `src/i18n/errorTranslator.ts`, `src/types/messages.ts`, `src/background/civilizationCoordinator.ts`, `src/background/messageHandler.ts`, `src/ui/services/extensionClient.ts`.
- **UI & i18n (`1,300` khóa EN/VI):** `src/i18n/locales/en.ts`, `src/i18n/locales/vi.ts`, `src/ui/components/RewardHelpModal.tsx`, `src/ui/components/TimerView.tsx`, `src/ui/components/civilization/CivilizationScreen.tsx`, `src/ui/components/civilization/BuildingDetailsModal.tsx`.
- **Kiểm thử mới (`+3` tệp, `+8` ca):** `__tests__/core/multiLevelUpgrade.test.ts`, `__tests__/background/upgradeBuildingToLevel.test.ts`, `__tests__/ui/multiLevelUpgradeUi.test.ts`.

---

## 4. BẢNG KIỂM ĐỊNH KỸ THUẬT & HƯỚNG DẪN TEST TRÊN CHROME THẬT

| Hạng mục | Lệnh / Phạm vi đo | Kết quả | Chi tiết |
|---|---|---|---|
| **Typecheck / Lint** | `npm run lint` (`tsc --noEmit`) & `lint_applet` | **PASS (`0` lỗi)** | Sạch toàn repo (`src/`, `src/dev/`, `__tests__/`, `scripts/`) |
| **Compile Applet** | `compile_applet` | **PASS** | Biên dịch Vite + TS sạch |
| **Full Test Suite** | `npm test` | **PASS (`933 / 933`)** | **`158` tệp** (`929` tĩnh + `4` vòng lặp `lifecycleRecovery`; `+3` tệp mới P7.5), `0` fail, `0` skipped |
| **i18n & ErrorCodes** | `i18nStaticGuard` + `errorCodesAndTranslator` | **PASS (`100%`)** | **`1,300` khóa EN/VI** (`5/5` subtests), **`156` `ErrorCode`s** |
| **Simulators** | `simulateEra5.ts`, `simulateEra4.ts`, `simulateEra2.ts` | **PASS (`EXIT 0`)** | Golden baseline Era 1–4 & pacing Era 5 giữ nguyên `0%` sai lệch |
| **QA Flag Build** | `npm run clean && VITE_ERA_ADVANCE=true npm run build` | **PASS (`1811` modules)** | Tạo gói QA kiểm tra Era 1–5 + `+N` |
| **Production Build** | `npm run clean && npm run build` | **PASS (`ERA_ADVANCE=false`)** | **`33` tệp / `1,816,600 B`** trong `dist/`; `0` `GOD MODE`, `0` `jsxDEV`, `0` MP3 |

### Hướng dẫn kiểm chứng thủ công trên Chrome thật (`>= 116`)
1. Chạy `npm run clean && VITE_ERA_ADVANCE=true npm run build` (hoặc giữ build mặc định nếu chỉ test ở Stone Age), nạp `dist/` tại `chrome://extensions` → **Load unpacked**.
2. Thực hiện **Ca 8** trong `docs/QA_ERA_ADVANCE.md`: thử chọn `Nâng tới Lv.X` và `+1 / +5 / MAX` trên công trình mở khóa nhiều cấp, xác nhận bảng dự toán + cảnh báo `O4` + đề xuất `"Nâng tối đa trong khả năng"` + hộp xác nhận 1 bước; kiểm tra đóng/mở lại popup và reload Service Worker sau khi xếp chuỗi job nối tầng rồi hủy job đầu để xác nhận hoàn `50%` / `100%`.
3. Ở tab Focus (Countdown setup), chuyển lần lượt các mốc `5m → 25m → 45m → 60m → 90m`, kiểm tra hộp gợi ý `M(T)`, số phút tới bậc kế tiếp, nút chọn mốc tối ưu, và xác nhận `RewardHelpModal` + ngôn ngữ EN/VI khớp `100%`.
4. Trước khi lưu hoặc đóng gói production mặc định, chạy lại `npm run clean && npm run build` để bảo đảm `ERA_ADVANCE_ENABLED = false` trong `dist/`.
