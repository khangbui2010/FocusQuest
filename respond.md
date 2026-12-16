PHASE 8.15 — Tutorial Polish & Theme Mode

> **Tóm tắt:** Hoàn tất **P8.15**: (A) nâng cấp **Guided Tutorial (`19` bước)** với tự cuộn thông minh & thẻ tooltip không chồng lấn spotlight trong `400×600px`, bổ sung bước **Hồ sơ Tập trung (`c2_active_profiles`, bước `6/19`)** tự mở `ProfileBottomSheet` thu gọn vừa khung `390px` mà không bị màn tối chặn, và khóa cứng nút **Tiếp** (`disabled` + gợi ý) trên đúng **`7` bước hành động thật** (`c1_shop_preview`, `c1_nav_focus`, `c2_start_focus`, `c2_finish_session`, `c3_reopen_shop`, `c3_buy_campfire`, `c3_select_campfire`); (B) bổ sung **Chế độ giao diện Sáng / Tối / Theo hệ thống (`'system' | 'light' | 'dark'`)** lưu tùy chọn trên `UserSettings` (không tăng schema `v14 / fq_civilization v9`) + cache `fq_theme_mode` đồng bộ sớm bằng `theme-init.js` chuẩn MV3 CSP cho cả Popup lẫn `blocked.html`. Giữ nguyên **`100%`** kinh tế (`simulatePacing`: `10/10 +0.0%`), Phương án A (`Campfire 6C`, phiên đầu `5m`), pixel art bản đồ / bầu trời ngày đêm, vòng đời dân, quy tắc DNR, và `5` quyền `public/manifest.json`.

---

## Chặng 0 — Mốc Bắt Đầu vs Mốc Cuối

| Cổng kiểm tra | Mốc đầu (Sau P8.14) | Mốc cuối (Sau P8.15) |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | `PASS` (`0` lỗi `tsc --noEmit`) | **`PASS` (`0` lỗi `tsc --noEmit`)** |
| **Automated Tests (`npm test`)** | `1,123 / 1,123 PASS` (`204` tệp, `1,119` tĩnh) | **`1,135 / 1,135 PASS` (`207` tệp, `1,131` tĩnh, `+12` ca)** |
| **Timezone Test (`TZ=Pacific/Honolulu npm test`)** | `1,123 / 1,123 PASS` | **`1,135 / 1,135 PASS` (`0 FAIL`)** |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | `10/10` Era `+0.0%` (`RetireDip = 0%`) | **`10/10` Era `+0.0%` (`RetireDip = 0%`)** |
| **QA Build (`VITE_ERA_ADVANCE=true npm run build`)** | `PASS` | **`PASS`** |
| **Production Build (`npm run clean && npm run build`)** | `34` tệp / `2,238,598 B` (`ERA_ADVANCE_ENABLED=false`) | **`35` tệp / `2,261,709 B` (`+theme-init.js`, `ERA_ADVANCE_ENABLED=false`, `0` rò rỉ)** |
| **Schema, ErrorCodes & i18n** | `v14 / civ v9` · `166` codes · `1,525` khóa EN/VI | **`v14 / civ v9` (lưu tùy chọn `themeMode` + `fq_theme_mode`) · `167` codes (`+INVALID_THEME_MODE`) · `1,533` khóa EN/VI (`+8` khóa, `100%` parity)** |

---

## Phần A — Hoàn Thiện Guided Tutorial (`18 → 19` Bước)

### A1. Tự cuộn vào vùng nhìn & Thẻ tooltip không chồng lấn spotlight
- Tạo `src/ui/utils/tutorialScroll.ts`:
  - `findScrollableAncestors` & `scrollTargetIntoView`: tìm tổ tiên cuộn được bên trong Popup (`overflow-y: auto | scroll | overlay`), tính độ lệch tối ưu qua `computeScrollDeltaForRect`, tự cuộn phần tử mục tiêu vào vùng nhìn trước khi đo `getBoundingClientRect()`, tôn trọng `prefers-reduced-motion` (`behavior: 'auto'` vs `'smooth'`).
  - `computeTooltipPlacement`: đo chiều cao thực tế `tooltipCardRef.current?.offsetHeight` và chọn trên/dưới sao cho **không bao giờ chồng đè lên vùng spotlight** và luôn nằm gọn trong lề khung `400×600px`.
- `src/ui/components/TutorialOverlay.tsx`: đồng bộ đo lại qua `requestAnimationFrame`, `settleTimer`, `scroll` / `scrollend` (capture), `resize`, và `MutationObserver`.

### A2. Bước `c2_active_profiles` (Bước `6/19`, trước `c2_start_focus`)
- `src/core/tutorial/tutorialCatalog.ts` & `tutorialTypes.ts`: thêm `c2_active_profiles` tại `order: 6, chapter: 2, defaultTarget: 'profile-sheet-overview', requiresInteraction: false, preferredTab: 'focus'`; đánh số lại các bước `7..19` (`TUTORIAL_STEPS.length === 19`).
- `src/ui/components/ProfileBottomSheet.tsx`: chuyển từ `fixed inset-0` sang **`absolute inset-0`** để bám khít khung Popup, hỗ trợ `compactForTutorial?: boolean` (`h-[390px] max-h-[390px]` chừa `~190–210px` phía trên cho thẻ hướng dẫn và nút `X`), gắn `data-tutorial-target="profile-sheet-overview"`.
- `src/App.tsx`: tự mở `ProfileBottomSheet` khi vào `c2_active_profiles` (bảo vệ bằng `autoOpenedProfilesStepRef` nên nếu người chơi chủ động bấm `X` đóng thì không tự mở lại vòng lặp; rơi về trỏ `data-tutorial-target="focus-edit-profiles-btn"` trên `TimerView.tsx`), và tự đóng sheet khi chuyển bước / Next / Back / Skip / Later / Replay.
- `TutorialOverlay.tsx` & `tutorialStateMachine.ts`: cho phép overlay hiển thị ở `z-[60]`/`z-[61]` trên `c2_active_profiles` mà **bỏ scrim che tối chặn chuột** (`!isProfileSheetSpotlight`), để người chơi bấm đổi/tạo/xem allowlist trực tiếp trên sheet.

### A3. Khóa nút Tiếp ở đúng `7` bước bắt buộc làm thật
- **`7` bước bắt buộc (`requiresInteraction = true` trong onboarding):**
  1. `c1_shop_preview`: khóa Tiếp cho tới khi người chơi bấm mở **Cửa hàng (`isCatalogOpen = true`)** (`wasShopOpenInPreviewRef` tự chuyển sang `c1_nav_focus` khi đóng Shop).
  2. `c1_nav_focus`: khóa Tiếp cho tới khi người chơi bấm thẻ **Focus** (`activeTab === 'focus'`).
  3. `c2_start_focus`: khóa Tiếp cho tới khi bấm **Bắt đầu phiên Focus** thật (`RUNNING`/`PAUSED`).
  4. `c2_finish_session`: khóa Tiếp khi đang chạy hoặc vừa xong phiên cho tới khi thoát tổng kết về Bản đồ (`c2_map_coins`).
  5. `c3_reopen_shop`: khóa Tiếp cho tới khi mở lại Cửa hàng (nếu `< 6C` thì hiện CTA sang Focus).
  6. `c3_buy_campfire`: khóa Tiếp qua các sub-phase cho tới khi mua & đặt `Campfire` hoàn tất (`hasCampfirePlaced`).
  7. `c3_select_campfire`: khóa Tiếp cho tới khi chạm vào `Campfire` trên bản đồ (`inspectedBuildingDefId === 'line_hearth'`).
- **`12` bước thông tin (`canClickNext = true`):** `c1_welcome`, `c1_header_stats`, `c2_focus_setup`, `c2_active_profiles`, `c2_running_overview`, `c2_map_coins`, `c3_repeat_loop`, `c3_next_goals`, `c3_building_actions`, `c3_upgrade_cost`, `c4_quests`, `c4_awards_settings`.
- Luôn render `data-testid="tutorial-next-btn"` (`disabled` + `aria-disabled="true"` + gợi ý `tutorial-action-hint` khi đang khóa) để người chơi thấy rõ bước tiếp cần thao tác gì; hỗ trợ fallback `data-tutorial-target="nav-map"` (`Navbar.tsx`) khi rời tab Bản đồ; chế độ **Replay** vẫn giữ bước điều hướng `c1_shop_preview` / `c1_nav_focus` có tương tác nhưng mở khóa an toàn các bước tốn Coin / không lặp lại.

---

## Phần B — Chế Độ Giao Diện (`System | Light | Dark`)

- **Core & Lưu trữ không tăng Schema (`src/core/theme/themeMode.ts`):**
  - Định nghĩa `ThemeMode = 'system' | 'light' | 'dark'` (mặc định `'system'`), `sanitizeThemeMode`, `resolveEffectiveTheme`, `applyThemeToDocument`, `subscribeSystemDarkPreference`.
  - Lưu tùy chọn `themeMode?: ThemeMode` trong `UserSettings` (`STORAGE_KEYS.SETTINGS`), lọc sạch giá trị hỏng tại `sanitizeStoredSettings` (`src/storage/storageManager.ts`) — **giữ nguyên schema `v14 / fq_civilization v9`**.
  - Đồng bộ tức thì sang `localStorage` (`fq_theme_mode`) và phát `public/assets/theme-init.js` (IIFE không inline `<script>`, đúng MV3 CSP `script-src 'self'`) trên cả `index.html` và `public/blocked.html` để chống nháy trắng/đen trước khi React mount.
- **Tailwind v4, Message Protocol & Settings UI:**
  - `src/index.css`: khai báo `@custom-variant dark (&:where(.dark, .dark *));` và `color-scheme` + màu nền mặc định `html.dark` / `:root`.
  - `src/types/messages.ts`, `src/types/errors.ts`, `src/background/messageHandler.ts`, `src/ui/services/extensionClient.ts`, `src/i18n/errorTranslator.ts`: bổ sung action `SET_THEME_MODE` & mã lỗi `INVALID_THEME_MODE` (`167` codes) có bản địa hóa EN/VI đầy đủ.
  - `src/ui/components/SettingsModal.tsx` & `src/App.tsx`: thêm mục **Giao diện (`settings-theme-section`)** 3 nút `Hệ thống | Sáng | Tối` (`aria-pressed`), lắng nghe trực tiếp `window.matchMedia('(prefers-color-scheme: dark)')` khi ở chế độ `'system'`.
  - `public/blocked.html` & `src/blocked/blocked.ts`: áp dụng CSS `html.dark` rõ nét, đồng bộ `storage.local.get`, `chrome.storage.onChanged`, và `matchMedia` live listener trên tab bị chặn.
- **Độc lập hoàn toàn với Pixel Art & Chu kỳ Ngày/Đêm:** `MapGridView.tsx`, `FocusSceneArea.tsx` và `skyClock.ts` hoàn toàn không đọc hay phụ thuộc `themeMode`.

---

## Kiểm Thử & Đồng Bộ Tài Liệu

- **Kiểm thử mới & cập nhật (`+3` tệp / `+12` ca → `1,135 / 1,135 PASS` trên `207` tệp dưới cả TZ mặc định & `TZ=Pacific/Honolulu`):**
  - `__tests__/core/themeModeP815.test.ts` (`5` ca): mặc định `'system'`, `sanitizeThemeMode`, ma trận `resolveEffectiveTheme`, `applyThemeToDocument`, lưu trữ `StorageManager` không tăng schema (`v14 / civ v9`), đối xứng `MessageHandler` + `extensionClient` `SET_THEME_MODE` / `INVALID_THEME_MODE`, `initBlockedPage` + `onChanged` + `matchMedia` live, và kiểm tra CSP MV3 / `manifest.json`.
  - `__tests__/ui/tutorialPolishP815.test.ts` (`4` ca): hình học tự cuộn + né spotlight trong `400×600`, bước `6/19` `c2_active_profiles` + `ProfileBottomSheet` `390px` + `z-[60]/z-[61]`, ma trận `7` bước bắt buộc vs `12` bước thông tin + `tutorial-next-btn` (`disabled` + `tutorial-action-hint`) + an toàn Replay, và static quality guard trên `tutorialScroll.ts` & `themeMode.ts`.
  - `__tests__/ui/themeModeUiP815.test.ts` (`3` ca): 3 nút chọn giao diện trong `SettingsModal` (`en`/`vi`, `aria-pressed`), `@custom-variant dark` + lớp tối/sáng `ErrorBoundary`, và tính độc lập của bản đồ / bầu trời `skyClock`.
  - Cập nhật `__tests__/core/tutorialStateMachineP814.test.ts`, `__tests__/ui/tutorialOverlayP814.test.ts`, `__tests__/integration/tutorialOnboardingFlowP814.test.ts` sang `19` bước (`c2_active_profiles`).
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`) & Tài liệu:**
  - Chuyển `docs/reports/report_p8_9_credits.md` → `docs/reports_archive/report_p8_9_credits.md` (`#95`); lưu `P8.14` → `docs/reports/report_p8_14_tutorial.md`; giữ đúng `6` báo cáo tại `docs/reports/` + `/respond.md` (`P8.15`).
  - Cập nhật `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/ROADMAP.md`, `docs/test_inventory.md`, `docs/OPEN_ITEMS.md`, `docs/reports_archive/INDEX.md`, `docs/QA_ERA_ADVANCE.md` (**Ca 34–36**), và `README.md`.

---

## Kiểm Thử Thủ Công Chrome (`docs/QA_ERA_ADVANCE.md` · Ca 34–36)

1. Nạp lại `dist/` vào `chrome://extensions/` (`Load unpacked`) và kiểm tra **Ca 34–36** trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md): tự cuộn & vị trí tooltip tutorial, bước `6/19` Hồ sơ Tập trung (`390px`) & khóa cứng `7` bước bắt buộc, và chuyển **Hệ thống / Sáng / Tối** trên Popup + `blocked.html` ngay cả khi mở offline không chớp nháy.
