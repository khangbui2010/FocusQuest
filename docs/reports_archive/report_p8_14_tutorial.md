PHASE 8.14 — Guided Tutorial

> **Tóm tắt:** Hoàn tất **P8.14**: cài đặt **Hướng dẫn tương tác (`Guided Tutorial`)** gồm **18 bước / 4 phần**, kích hoạt theo hành động & trạng thái thật trên giao diện thật thông qua spotlight 4 mảnh khoét đúng vùng bấm xuyên + thẻ hướng dẫn gọn trong khung `400×600px`. Tuân thủ tuyệt đối **Phương án A** (giữ nguyên `100%` kinh tế, tốc độ Coin/XP, `M(T)`, giá công trình, `unlockRequirements`, phí cổng Era; `simulatePacing` vẫn `10/10 +0.0%` và `0` tặng Coin/XP/công trình miễn phí): gợi ý phiên đầu `5` phút (`00:05`, `+7.5 Coins / +25 XP`, vẫn cho chỉnh tự do), hướng dẫn mua & đặt **`Campfire` / Lửa trại (`line_hearth`, `6 Coins`, `0m` Focus, xây `0s`)**, giới thiệu mốc mở khóa kế tiếp **`Standing Stone` / Đá dựng (`25m`) & `Rock Shelter` / Hang đá (`50m`)**, và chỉ ra chi phí nâng cấp **`Campfire Lv.1 → Lv.2 = 7 Coins` (`+ cấp 2`)** đọc động từ `buildingCatalog`. **`0`** thêm nút Reset Data, **`0`** thay đổi schema chính (`v14 / fq_civilization v9`), sprite, vòng đời dân, quy tắc DNR, hay `public/manifest.json`.

---

## Chặng 0 — Mốc Bắt Đầu vs Mốc Cuối

| Cổng kiểm tra | Mốc đầu (Sau P8.13) | Mốc cuối (Sau P8.14) |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | `PASS` (`0` lỗi `tsc --noEmit`) | **`PASS` (`0` lỗi `tsc --noEmit`)** |
| **Automated Tests (`npm test`)** | `1,114 / 1,114 PASS` (`201` tệp, `1,110` tĩnh) | **`1,123 / 1,123 PASS` (`204` tệp, `1,119` tĩnh, `+9` ca)** |
| **Timezone Test (`TZ=Pacific/Honolulu npm test`)** | `1,114 / 1,114 PASS` | **`1,123 / 1,123 PASS` (`0 FAIL`)** |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | `10/10` Era `+0.0%` (`RetireDip = 0%`) | **`10/10` Era `+0.0%` (`RetireDip = 0%`)** |
| **QA Build (`VITE_ERA_ADVANCE=true npm run build`)** | `PASS` | **`PASS`** |
| **Production Build (`npm run clean && npm run build`)** | `34` tệp / `2,192,196 B` (`ERA_ADVANCE_ENABLED=false`) | **`34` tệp / `2,238,598 B` (`ERA_ADVANCE_ENABLED=false`, `hasDocs=false`, `0` rò rỉ)** |
| **Schema, ErrorCodes & i18n** | `v14 / civ v9` · `166` codes · `1,454` khóa EN/VI | **`v14 / civ v9` (lưu riêng `fq_tutorial`) · `166` codes · `1,525` khóa EN/VI (`+71` khóa, `100%` parity)** |

---

## Bảng Ánh Xạ `18` Bước Guided Tutorial (Phương Án A — Dữ Liệu & Nhãn UI Thật)

| # | `stepId` | Phần | Mục tiêu spotlight (`data-tutorial-target`) | Nhãn UI & Số liệu thật (`buildingCatalog` / `RewardEngine`) | Điều kiện chuyển bước & hành vi biên |
|---:|---|---|---|---|---|
| 1 | `c1_welcome` | 1 | Thẻ trung tâm (`null`) | Chào mừng Focus Quest · nhấn mạnh **Zero Passive Income** | Mở tự động với save trắng (`0C / 0XP / 0m / 0 nhà / 0 kho`); nút **Bắt đầu / Start Tour** |
| 2 | `c1_header_stats` | 1 | `header-stats-row` | Hiển thị Coin, Cấp độ (`Lv.1`) & thanh XP ở `Header` | Nút **Tiếp / Next** (hoặc **Quay lại / Back**) |
| 3 | `c1_shop_preview` | 1 | `civ-shop-btn` | `Purchase Buildings / Mua Công Trình` (giá động `6` Coins Campfire, `25m` Standing Stone) | Cập nhật lời thoại khi Shop đang mở (`bodyShopOpen`) hoặc nút **Tiếp** |
| 4 | `c1_nav_focus` | 1 | `nav-focus` | Thẻ `Focus / Tập trung` ở thanh đáy (`Navbar`) | Tự chuyển sang bước 5 ngay khi `activeTab === 'focus'` |
| 5 | `c2_focus_setup` | 2 | `focus-duration-picker` | Gợi ý **`00:05` Countdown** (**`+7.5 Coins`**, **`+25 XP`**), vẫn cho chỉnh giờ & profile/allowlist | Tự cài `Countdown 5m` 1 lần trên `TimerView`; nếu vừa Give Up hiện `bodyGiveUpRetry` |
| 6 | `c2_start_focus` | 2 | `focus-start-btn` | Nút `Start Focus Session / Bắt đầu Phiên Tập trung` | Tự sang bước 7 ngay khi `sessionStatus === 'RUNNING'`; nếu vừa đặt phiên đang chạy ở tab Focus vẫn chạy tiếp |
| 7 | `c2_running_overview` | 2 | `focus-running-timer` | Đồng hồ, giới hạn tạm dừng (`2 × 5m`), Multiplier (`×1.0..×2.5`) & lưu ý mất thưởng nếu Give Up | Nếu Give Up (`null`/`ABANDONED` + `0C`) → **tự lùi về `c2_focus_setup`** kèm nhắc nhở; hoàn tất → nhảy bước 8 |
| 8 | `c2_finish_session` | 2 | `focus-outcome-exit-btn` | Đợi hoàn tất (`bodyRunning`) rồi trỏ `Exit & Return to Map / Thoát & Về Bản đồ` (`bodyCompleted`) | Nếu Give Up → lùi về `c2_focus_setup`; khi `activeTab === 'map'` & có Coin/completed → sang bước 9 |
| 9 | `c2_map_coins` | 2 | `header-coin-chip` | Đọc động ví thực tế (`7.5 Coins` từ phiên 5m), khẳng định không đẻ Coin thụ động | Nếu đã đặt sẵn Campfire có thể nhảy qua phần mua; nút **Tiếp** sang Phần 3 |
| 10 | `c3_reopen_shop` | 3 | `civ-shop-btn` | Mở `Purchase Buildings / Mua Công Trình` để mua `Campfire / Lửa trại` (`6 Coins`) | Nếu `playerCoins < 6` và chưa có Campfire → `missing_coins_recovery` + nút **Sang thẻ Focus**; mở Shop (`isCatalogOpen`) → bước 11 |
| 11 | `c3_buy_campfire` | 3 | `shop-buy-line_hearth` → `shop-banner-place-now-btn` → `open-build-bar-btn` → `build-bar-item-line_hearth` → `map-grid-canvas` → `build-bar-confirm-btn` | **`Campfire / Lửa trại` (`line_hearth`, `6 Coins`, `0m` Focus, xây `0s`)** | Tự chuyển target từng sub-phase khi mua xong vào Kho → bấm Đặt ngay / mở Thanh Xây dựng → chọn Campfire → chạm ô cỏ → Bấm Xác nhận → tự sang bước 12 khi `hasCampfirePlaced`; Replay hoặc `<6C` vẫn vượt an toàn |
| 12 | `c3_repeat_loop` | 3 | `civ-era-badge-btn` | Vòng lặp cốt lõi: Focus → Coin & phút tích lũy → Xây & Nâng cấp → Buff & Mở rộng đất | Nút **Tiếp** sang bước 13 |
| 13 | `c3_next_goals` | 3 | Thẻ trung tâm (`null`) | **Standing Stone / Đá dựng (`25m` Focus)** & **Rock Shelter / Hang đá (`50m` Focus, chiêu mộ dân)** đọc động từ `buildingCatalog` | Nút **Tiếp** sang bước 14 |
| 14 | `c3_select_campfire` | 3 | `map-building-campfire` | Chạm trực tiếp vào **`Campfire / Lửa trại`** vừa đặt trên bản đồ | Tự sang bước 15 ngay khi `inspectedBuildingDefId === 'line_hearth'`; nếu đang Replay & map chưa có Campfire → cho bấm **Tiếp** |
| 15 | `c3_building_actions` | 3 | `building-details-actions` | Thẻ thông tin cấp độ, hiệu ứng giảm chi phí/thời gian xây, Nâng cấp & Phá bỏ hoàn `50%` | Nếu người chơi đóng modal giữa chừng → nhắc chạm lại Campfire (`modal_closed_reopen`) hoặc nút **Tiếp** |
| 16 | `c3_upgrade_cost` | 3 | `building-details-upgrade` | Chi phí nâng cấp **`Campfire Lv.1 → Lv.2 = 7 Coins` (`+ yêu cầu cấp 2`)** lấy từ `calculateUpgradeCost` | Động lực cho phiên Focus kế tiếp; nút **Tiếp** sang Phần 4 |
| 17 | `c4_quests` | 4 | `nav-quests` / `quests-view-root` | Thẻ `Quests / Nhiệm vụ` (nhiệm vụ ngày `40C/100XP` & cột mốc `150C/370XP`) | Nút **Tiếp** sang bước 18 |
| 18 | `c4_awards_settings` | 4 | `nav-awards` / `header-settings-btn` | `Awards / Thành tựu` (`24` huy hiệu) & `Settings / Cài đặt` (EN/VI, chuông, **Xem lại hướng dẫn**) | Nút **Hoàn tất / Finish** đặt `status = 'done'` vào `fq_tutorial` |

---

## Kiến Trúc & Các Tệp Đã Tạo / Cập Nhật

1. **Lõi State Machine, Danh Mục & Lưu Trữ (`0` đổi schema chính `v14 / civ v9`):**
   - `src/storage/storageKeys.ts` & `src/storage/tutorialStorage.ts`: thêm `STORAGE_KEYS.TUTORIAL = 'fq_tutorial'`, đọc/ghi tương thích cả `chrome.storage.local` (Extension MV3) lẫn `localStorage` (Web Preview) kèm kiểm tra cấu trúc an toàn.
   - `src/core/tutorial/tutorialTypes.ts`, `src/core/tutorial/tutorialCatalog.ts`, `src/core/tutorial/tutorialStateMachine.ts`:
     - `getTutorialDynamicValues()` lấy trực tiếp từ `getBuildingDefinition('line_hearth' | 'line_monument' | 'line_dwelling')`, `calculateUpgradeCost(campfire, 1)`, và `RewardEngine.calculateReward`.
     - `resolveInitialTutorialState`: hồ sơ trắng (`0C / 0XP / 0m / 0 nhà / 0 kho`) tự khởi chạy `c1_welcome`; hồ sơ đã có tiến trình tự động đánh dấu `'done'` để không làm phiền người chơi cũ.
     - Hỗ trợ đầy đủ: **Để sau (`deferTutorial` → `'deferred'`)**, **Bỏ qua (`skipTutorial` → `'skipped'`, có khung xác nhận 2 chạm & phím `Esc`)**, **Tiếp tục (`resumeDeferredTutorial`)**, **Xem lại (`startTutorialReplay` — an toàn không kẹt ngay cả khi đã có hoặc chưa có Campfire)**, tự lùi `c2_focus_setup` khi Give Up, và **tự nhường modal hệ thống** (`FounderPickerModal`, `SettingsModal`, `RewardHelpModal`, `ProfileBottomSheet`, `EraAdvanceModal`).
2. **Spotlight UI & Gắn Mục Tiêu Không Phá Vỡ Giao Diện Hiện Có:**
   - `src/ui/components/TutorialOverlay.tsx`: scrim 4 mảnh tạo ô spotlight **bấm xuyên được đúng phần tử mục tiêu** (`pointer-events-none` ở khe trống, `pointer-events-auto` trên phần che tối ngoài vùng chọn & thẻ tooltip), theo dõi vị trí động qua `getBoundingClientRect` + `MutationObserver` + `ResizeObserver` trong khung `400×600`, vị trí thẻ tự đảo trên/dưới theo tâm mục tiêu.
   - `src/ui/components/SettingsModal.tsx`: thêm mục **`Hướng dẫn tương tác / Guided Tutorial`** (`settings-tutorial-section`) với **Xem lại hướng dẫn (`Replay Tutorial`)** và **Tiếp tục hướng dẫn (`Resume Tutorial`)** khi đang `'deferred'` — **không thêm nút Reset Data**.
   - `src/ui/components/TimerView.tsx`: nhận `suggestedTargetMinutes` gợi ý `00:05` Countdown 1 lần khi vào từ bước 5, người chơi vẫn tự đổi giờ và bộ lọc web bình thường.
   - Gắn `data-tutorial-target` & đồng bộ tín hiệu ở `App.tsx`, `Header.tsx`, `Navbar.tsx`, `CivilizationScreen.tsx`, `CivilizationHeader.tsx`, `BuildingCatalogPanel.tsx`, `HorizontalBuildBar.tsx`, `MapGridView.tsx`, `BuildingDetailsModal.tsx`, `QuestView.tsx`.
3. **Bản địa hóa EN/VI (`1,525` khóa, `100%` parity):**
   - `src/i18n/locales/en.ts` & `src/i18n/locales/vi.ts`: bổ sung `+71` khóa `settings.tutorial.*`, `tutorial.common.*`, `tutorial.step.*` bằng khóa tĩnh 100%, chuẩn thuật ngữ thật của Phương án A (`Campfire / Lửa trại`, `Standing Stone / Đá dựng`, `Rock Shelter / Hang đá`).

---

## Kiểm Thử & Đồng Bộ Tài Liệu

- **Kiểm thử mới (`+3` tệp / `+9` ca, toàn bộ `1,114` ca cũ tiếp tục PASS → `1,123 / 1,123` dưới cả TZ mặc định lẫn `TZ=Pacific/Honolulu`):**
  - `__tests__/core/tutorialStateMachineP814.test.ts` (`4` ca): danh mục 18 bước & giá trị động Phương án A, phân biệt save trắng vs save cũ & lọc dữ liệu hỏng, state machine theo hành động (Focus, Give Up rollback, Shop, Build Bar, Details Inspection), Defer/Skip/Back/Replay/thiếu Coin & nhường `FounderModal`.
  - `__tests__/ui/tutorialOverlayP814.test.ts` (`4` ca): `TutorialOverlay` EN/VI (`Campfire 6C / 0s`, `Standing Stone 25m`, `Rock Shelter 50m`, `Lv.1→2 = 7 Coins`), `SettingsModal` Replay/Resume + không Reset Data, `TimerView` pre-fill `05m (+7.5C / +25XP)`, i18n parity & guard không `any` / `@ts-ignore` / dynamic `t()`.
  - `__tests__/integration/tutorialOnboardingFlowP814.test.ts` (`1` ca): mô phỏng nối tiếp từ save trắng (`0C / 0XP`) → `5m Countdown` (`RewardEngine`: `7.5C / 25XP`) → mua & đặt `Campfire` (`6C`, `0s`, còn `1.5C`) → kiểm tra cổng nâng cấp `Lv.1 → Lv.2` thật từ `evaluateBuildingUpgrade` (`PLAYER_LEVEL_REQUIRED` tại Lv.1, `INSUFFICIENT_COINS` tại Lv.2 với giá `7C`).
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`) & Tài liệu:**
  - Chuyển `docs/reports/report_p6_12_lifecycle.md` → `docs/reports_archive/report_p6_12_lifecycle.md` (`#94`); chuyển `P8.13` → `docs/reports/report_p8_13_sleep_errorboundary.md`; giữ đúng `6` báo cáo tại `docs/reports/` + duy nhất `/respond.md` (`P8.14`) ở gốc.
  - Cập nhật đồng bộ `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `docs/OPEN_ITEMS.md`, `docs/ROADMAP.md`, `docs/reports_archive/INDEX.md`, `docs/QA_ERA_ADVANCE.md` (thêm **Phần 9 — Ca 30–33**), và `README.md`.

---

## Kiểm Thử Thủ Công Chrome (`docs/QA_ERA_ADVANCE.md` · Ca 30–33)

1. Mở [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) **Phần 9 (`Ca 30–33`)** sau khi nạp lại `dist/` (`Load unpacked`) trên một Chrome profile mới để kiểm tra luồng 18 bước Phương án A, Give Up & thiếu Coin, `Later`/`Skip`/`Replay` trong Cài đặt, và chuyển EN/VI offline.
