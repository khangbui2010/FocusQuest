PHASE 8.15-FIX — Tutorial Soft-lock & Reward Accuracy

> **Tóm tắt:** Sửa triệt để `3` lỗi phát hiện khi kiểm thử Chrome thật trên **Guided Tutorial (`19` bước)**: **(1)** khóa cứng nút **Tiếp (`Next`)** (`disabled` + `aria-disabled="true"` + gợi ý `finishSessionHint`) ở bước `c2_finish_session` (`9/19`) trong suốt thời gian phiên còn `RUNNING`/`PAUSED` ở **cả onboarding lẫn Replay** (chỉ mở khóa khi `COMPLETED`, và bấm `Next` tại `COMPLETED` gọi luôn `handleResetSession()`); **(2)** bổ sung các hàm thuần `canAffordTutorialPurchase`, `evaluateTutorialPurchaseReadiness`, `hasGridPlacementSpace` đọc trực tiếp catalog/unlock/ownership cap/`GridMap` thật, tự động lùi an toàn về `c2_focus_setup` (`retryReason: 'give_up' | 'insufficient_coins'`) kèm thời lượng gợi ý từ `computeSuggestedTutorialFocusMinutes` và nhánh thoát `map_full_no_space` khi hết ô trống; **(3)** truyền live `coinBonusRate` & `buildCostDiscountRate` vào `getTutorialDynamicValues` / `TutorialOverlay` / `App.tsx` để số thưởng & số dư hiển thị khớp chính xác UI thật (ví dụ **`7.88 Coin (+5%), 25 XP`**, dư **`1.88 Coins`** với Crafter Founder `+5%`). Giữ nguyên **`100%`** kinh tế (`simulatePacing`: `10/10 +0.0%`), Zero Passive Income, schema **`v14 / fq_civilization v9`**, sprite, vòng đời dân, DNR, và `5` quyền `public/manifest.json`.

---

## Chặng 0 — Mốc Bắt Đầu vs Mốc Cuối

| Cổng kiểm tra | Mốc đầu (Sau P8.15) | Mốc cuối (Sau P8.15-FIX) |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | `PASS` (`0` lỗi `tsc --noEmit`) | **`PASS` (`0` lỗi `tsc --noEmit`)** |
| **Automated Tests (`npm test`)** | `1,135 / 1,135 PASS` (`207` tệp, `1,131` tĩnh) | **`1,141 / 1,141 PASS` (`208` tệp, `1,137` tĩnh, `+6` ca)** |
| **Timezone Test (`TZ=Pacific/Honolulu npm test`)** | `1,135 / 1,135 PASS` | **`1,141 / 1,141 PASS` (`0 FAIL`)** |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | `10/10` Era `+0.0%` (`RetireDip = 0%`) | **`10/10` Era `+0.0%` (`RetireDip = 0%`)** |
| **QA Build (`VITE_ERA_ADVANCE=true npm run build`)** | `PASS` | **`PASS`** |
| **Production Build (`npm run clean && npm run build`)** | `35` tệp / `2,261,709 B` (`ERA_ADVANCE_ENABLED=false`) | **`35` tệp / `2,257,174 B` (`ERA_ADVANCE_ENABLED=false`, `0` rò rỉ)** |
| **Schema, ErrorCodes & i18n** | `v14 / civ v9` · `167` codes · `1,533` khóa EN/VI | **`v14 / civ v9` (`retryReason` tùy chọn trên `fq_tutorial`) · `167` codes · `1,539` khóa EN/VI (`+6` khóa, `100%` parity)** |

---

## 1. Khóa Cứng `c2_finish_session` (`9/19`) Trong Khi Phiên Đang Chạy

- **Nguyên nhân gốc ở Chrome QA (`03:53` Countdown):**
  - Trong `tutorialStateMachine.ts` (`resolveTutorialPresentation`), nhánh `isReplay` trước đây mở sẵn `canClickNext = true` cho `c2_finish_session` ngay cả khi `sessionStatus` là `'RUNNING'` / `'PAUSED'`, và văn bản `bodyRunning` chưa nhắc rõ điều kiện kết thúc phiên.
- **Cách sửa (`src/core/tutorial/tutorialStateMachine.ts`, `src/ui/components/TutorialOverlay.tsx`, `src/App.tsx`):**
  - Khi `sessionStatus === 'RUNNING' || sessionStatus === 'PAUSED'`, **`c2_finish_session` luôn đặt `subPhase = 'session_still_running'`, `targetId = 'focus-running-timer'`, `canClickNext = false`, `requiresInteraction = true` ở cả `onboarding` lẫn `replay`**. Nút `tutorial-next-btn` có đủ `disabled`, `aria-disabled="true"` và dòng gợi ý `tutorial.common.finishSessionHint`.
  - Khi phiên đạt `COMPLETED`: chuyển sang `subPhase = 'session_completed_exit'`, `targetId = 'focus-outcome-exit-btn'`, `canClickNext = true`. Nếu người chơi bấm `Next` ở `TutorialOverlay` tại `COMPLETED`, `handleTutorialNext` trong `App.tsx` tự chuyển sang `c2_map_coins` đồng thời gọi `void handleResetSession()` đưa giao diện về Bản đồ sạch sẽ.

---

## 2. Chống Softlock Đủ Mọi Nhánh (Catalog, Give Up, Stopwatch Ngắn, Tiêu Coin & Bản Đồ Đầy)

- **Các hàm thuần mới dựa trên dữ liệu game thật (`src/core/tutorial/tutorialStateMachine.ts`, `src/core/tutorial/tutorialCatalog.ts`):**
  - `evaluateTutorialPurchaseReadiness(input)` & `canAffordTutorialPurchase(input)`: tính giá đặt thật qua `getPlacementStartLevel`, `calculateGrossPlacementCost`, `applyCostDiscount`; kiểm tra điều kiện mở khóa `evaluateBuildingUnlockRequirements` (`minTotalFocusMinutes`, `minPlayerLevel`, `minEra`, prerequisites) và trần sở hữu `getOwnershipLimitCheck`.
  - `hasGridPlacementSpace(grid, footprint)`: dựng `GridMap.fromSnapshot(grid)` quét ô hợp lệ cho footprint `1×1` (tránh kẹt khi bản đồ đầy `0` ô trống).
  - `computeSuggestedTutorialFocusMinutes({ targetCoins, currentCoins, coinBonusRate })`: quét theo nấc `5m` (`5..180m`) bằng `RewardEngine` thật để gợi ý số phút đủ bù phần thiếu `shortfallToCampfire`.
- **Cơ chế tự phục hồi trong `reconcileTutorialWithSignals` & `App.tsx`:**
  - Nếu ở `c2_finish_session`, `c2_map_coins`, `c3_reopen_shop`, `c3_buy_campfire` hoặc `c3_select_campfire` (chế độ `onboarding`) mà người chơi chưa có `Campfire` trên map/kho và `!canAffordCampfire` (ví dụ chạy Stopwatch `5m` chỉ được `5C < 6C`, hoặc tiêu bớt Coin ở Shop), state machine tự lùi về `c2_focus_setup` với `retryReason: 'insufficient_coins'` (`giveUpRetryNotice` giữ cho `'give_up'`), `App.tsx` tự đóng modal đang mở và chuyển sang tab `focus`.
  - Nếu `Campfire` nằm trong Kho nhưng bản đồ đầy `0` ô trống (`!hasMapSpace`), `c3_buy_campfire` / `c3_select_campfire` chuyển sang `subPhase = 'map_full_no_space'` (`canClickNext = true`) thay vì khóa người chơi.

### Bảng Ma Trận Trạng Thái Chống Softlock (Kiểm Chứng Tự Động `1,560 / 1,560` Tổ Hợp)

| Nhóm bước (`stepId`) | Điều kiện trạng thái (Coin / Session / Map / Ownership) | Kết quả `reconcile` & `presentation` | Hành động thoát khả dụng (0 Dead-end) |
|---|---|---|---|
| `c1_shop_preview` | `isCatalogOpen = false` / `true` | `canClickNext = false` khi đóng → `true` khi mở Shop; đóng Shop tự sang `c1_nav_focus` | Bấm `nav-map` → `civ-shop-btn` → `shop-close-btn` hoặc `Next` |
| `c1_nav_focus` | `activeTab !== 'focus'` / `=== 'focus'` | Trỏ `nav-focus` (khóa `Next`) → tự sang `c2_focus_setup` (hoặc `running`/`finish` nếu phiên đang chạy) | Bấm tab `Focus` (`nav-focus`) |
| `c2_focus_setup` | `null` / `ABANDONED` / `insufficient_coins` / `COMPLETED` | Trỏ `focus-outcome-exit-btn` nếu còn màn `ABANDONED`; gợi ý `suggestedFocusMinutes` theo shortfall & bonus | `Next`, hoặc `Exit` màn Give Up, hoặc bắt đầu Focus |
| `c2_active_profiles` | Allowlist rỗng `[]` hoặc có domain; sheet mở/đóng | Tự mở `ProfileBottomSheet` `390px` (rơi về `focus-edit-profiles-btn` nếu đóng `X`); `canClickNext = true` | Tương tác sheet hoặc bấm `Next` |
| `c2_start_focus` | `onboarding` vs `replay`, `ABANDONED` vs sẵn sàng | Bắt đầu phiên tự nhảy `c2_running_overview`; `replay` cho `Next` | Bấm `focus-start-btn` (hoặc `focus-outcome-exit-btn` nếu vừa Give Up) |
| `c2_running_overview` | `RUNNING`/`PAUSED` vs `COMPLETED` vs `ABANDONED` | Cho phép `Next`; tự sang `c2_finish_session` khi `COMPLETED`, lùi `c2_focus_setup` (`give_up`) nếu Give Up `< 6C` | Bấm `Next` hoặc hoàn tất/Give Up |
| `c2_finish_session` | `RUNNING`/`PAUSED` (onboarding & replay) vs `COMPLETED` vs exited `< 6C` | Khóa cứng `Next` suốt `RUNNING`/`PAUSED`; mở `Next` khi `COMPLETED`; thoát `< 6C` lùi `c2_focus_setup` | Chờ/kết thúc phiên; khi `COMPLETED` bấm `Exit` hoặc `Next` |
| `c2_map_coins` | `< 6C` không có Campfire vs `>= 6C` | `< 6C` (onboarding) tự lùi `c2_focus_setup` (`insufficient_coins`); `>= 6C` mở `Next` | Bấm `Next` sang Chapter 3 |
| `c3_reopen_shop` / `c3_buy_campfire` | `>= 6C` vs `< 6C` vs `inInventory` vs `hasMapSpace = false` vs `placed` | Đã đặt tự nhảy `c3_repeat_loop`; `< 6C` tự lùi `c2_focus_setup`; hết ô map vào `map_full_no_space` (`canClickNext = true`) | Mở Shop/Build Bar đặt, hoặc quay Focus, hoặc `Next` nếu map đầy / replay |
| `c3_select_campfire` | `placed` vs `0` nhà + `inInventory` vs `< 6C` vs `inspected` | Bấm Campfire tự nhảy `c3_building_actions`; không còn Campfire tự lùi `c3_buy_campfire`/`c2_focus_setup`; hết ô map mở `map_full_no_space` | Chạm `map-building-campfire`, CTA Focus, hoặc `Next` khi `replay` / `map_full_no_space` |
| `c3_building_actions` / `c3_upgrade_cost` | Modal mở hoặc bị đóng (`inspectedBuildingDefId = null`) | Nếu modal đóng rơi về `modal_closed_reopen` trỏ lại `Campfire`; `canClickNext = true` | Xem thông tin & bấm `Next` |

---

## 3. Đồng Bộ Chính Xác Thưởng & Chi Phí Theo Bonus Thực Tế

- **Nguyên nhân chênh lệch `7.88 Coin (+5%)` vs `7.5 Coins`:**
  - Người chơi mới chọn **Crafter Founder (`+5%`)** nhận `coinBonusRate = 0.05`, nên phiên Countdown `5m` cho ra `5 × 1.5 × 1.05 = 7.875` → UI `TimerView` / `Outcome` hiển thị **`7.88 Coin (+5%), 25 XP`**, còn `getTutorialDynamicValues()` trước đây không nhận `coinBonusRate` và `buildCostDiscountRate`.
- **Cách sửa (`src/core/tutorial/tutorialCatalog.ts`, `src/ui/components/TutorialOverlay.tsx`, `src/App.tsx`, `src/i18n/locales/{en,vi}.ts`):**
  - `getTutorialDynamicValues(options)` tính trực tiếp từ `RewardEngine` + `applyCostDiscount` theo `coinBonusRate`, `buildCostDiscountRate`, `playerCoins` và `era` thật (`remainingCoinsAfterCampfire`, `shortfallToCampfire`, `coinBonusPercent`, `campfireUpgradeLv1To2Cost`).
  - `App.tsx` truyền `coinBonusRate={civBonusRate}` & `buildCostDiscountRate={civBuildCostDiscountRate}` vào cả `suggestedFocusMinutesForTutorial` lẫn `<TutorialOverlay />`.
  - Bổ sung `+6` khóa EN/VI (`1,539` tổng khóa, `100%` parity): hiển thị **`+7.88 Coin (+5%), +25 XP`** (hoặc `+7.5 Coin, +25 XP` khi `0%`), thông báo thiếu Coin kèm shortfall & thời lượng gợi ý, và số Coin còn lại chính xác (`1.88 Coins` / `1.5 Coins`) ở bước `c3_buy_campfire`.

---

## 4. Kiểm Thử & Đồng Bộ Tài Liệu

- **Bộ test mới (`__tests__/core/tutorialSoftlockMatrixP815Fix.test.ts` · `6` ca) & cập nhật (`__tests__/ui/tutorialPolishP815.test.ts`):**
  1. `c2_finish_session` khóa cứng `Next` khi `RUNNING`/`PAUSED` (tái lập mốc `03:53` Countdown) ở cả `onboarding` & `replay` + SSR `TutorialOverlay` EN/VI có `finishSessionHint`; mở khóa khi `COMPLETED`.
  2. Auto-recovery khi Give Up (`0C`), Stopwatch `5m` (`5C < 6C`), và tiêu Coin xuống `< 6C` đều lùi sạch về `c2_focus_setup` với thông báo chính xác.
  3. Kiểm chứng `canAffordTutorialPurchase`, `evaluateTutorialPurchaseReadiness` (`buildCostDiscountRate`, unlock `line_monument 25m`, ownership cap `3` Campfires), và `hasGridPlacementSpace` trên `GridMap` `8×8` đầy (`map_full_no_space`).
  4. Ma trận vét cạn **`1,560` tổ hợp** (`2 modes × 13 steps × 4 coinBuckets × 5 sessionStatuses × 3 ownership × 2 mapSpace`) khẳng định **`0` dead-end**.
  5. Khớp thưởng động `7.88C (+5%) / 25XP / 1.88C còn lại` với `RewardEngine` & `getSessionRewardPreview` vs `7.5C / 25XP / 1.5C` khi `0%`.
  6. Static quality gate (`0` `: any`, `as any`, `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, `t(\``).
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`) & Tài liệu:**
  - Chuyển `docs/reports/report_p8_8_classical.md` → `docs/reports_archive/report_p8_8_classical.md` (`#96`); lưu `P8.15` → `docs/reports/report_p8_15_tutorial_theme.md`; giữ đúng `6` báo cáo tại `docs/reports/` + `/respond.md` (`P8.15-FIX`).
  - Cập nhật `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/ROADMAP.md`, `docs/test_inventory.md`, `docs/OPEN_ITEMS.md`, `docs/reports_archive/INDEX.md`, và `docs/QA_ERA_ADVANCE.md` (**Ca 30, 31, 34, 37**).

---

## Kiểm Thử Thủ Công Chrome (`docs/QA_ERA_ADVANCE.md` · Ca 30, 31, 34, 37)

1. Nạp lại `dist/` vào `chrome://extensions/` (`Load unpacked`) và kiểm tra **Ca 30, 31, 34, 37** trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md): chọn Crafter Founder (`+5%`) xác nhận Tutorial hiển thị **`+7.88 Coins (+5%), +25 XP`** & dư **`1.88 Coins`**, kiểm tra bước `9/19` (`c2_finish_session`) khóa `Next` khi đồng hồ đang chạy `03:53` (cả onboarding & Replay), và kiểm tra Stopwatch `5m` / bản đồ đầy `0` ô không gây softlock.
