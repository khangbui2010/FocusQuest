PHASE 8.17 — QA Round 1 Fixes

> **Tóm tắt:** Xử lý toàn bộ các phát hiện từ vòng QA tự động lần 1 (`P9.1` Playwright/Chromium: `58` mục, `48 PASS / 0 FAIL / 2 BLOCKED / 8 NEEDS-OWNER`, `0` lỗi `S0/S1`): **(A) `QA-001` (`S2`)** bổ sung cờ `hasAuthoredSheet: false` cho 5 hook PNG đường chưa vẽ (`0` `ERR_FILE_NOT_FOUND`, `0` `console.error`, giữ nguyên hình đường thủ tục, giữ negative cache/warn-once khi bật thật + thêm cổng kiểm tra asset `dist/`); **(B) `QA-002` (`S3`)** tách `src/background/tabUpdateWatcher.ts` kiểm `isWebsiteBlockingActive(session)` trước khi đọc profile & xử lý an toàn `NO_PROFILES_IN_STORAGE` tối đa `1` warn/SW; **(C) `Ca 24`** gỡ nhánh chết chuyển hướng `data:` ở `BlockingCoordinator` khớp `5` quyền `public/manifest.json` (không xin `"tabs"`/`"webNavigation"`); **(D)** ổn định benchmark `pathUiAndPerf` bằng JIT warmup + trung vị `9` lượt (`< 50ms`); **(E)** xác minh sạch `fq_build_draft.era` (E1) và vắng hoàn toàn gợi ý Casual EN/VI (E2); **(F)** xoay vòng báo cáo và đồng bộ toàn bộ tài liệu dự án. Giữ nguyên **`100%`** kinh tế (`simulatePacing`: `10/10 +0.0%`, `RetireDip = 0%`), Zero Passive Income, schema **`v14 / fq_civilization v9`**, sprite đã tích hợp, vòng đời dân, DNR cốt lõi, `5` quyền manifest, và lộ trình Guided Tutorial `19` bước.

---

## Chặng 0 — Mốc Bắt Đầu vs Mốc Cuối

| Cổng kiểm tra | Mốc đầu (Sau P8.16) | Mốc cuối (Sau P8.17) |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | `PASS` (`0` lỗi `tsc --noEmit`) | **`PASS` (`0` lỗi `tsc --noEmit`)** |
| **Automated Tests (`npm test -- --run`)** | `1,148 / 1,148 PASS` (`209` tệp, `1,144` tĩnh) | **`1,153 / 1,153 PASS` (`211` tệp, `1,149` tĩnh, `+5` ca)** |
| **Timezone Test (`TZ=Pacific/Honolulu npm test -- --run`)** | `1,148 / 1,148 PASS` | **`1,153 / 1,153 PASS` (`0 FAIL`)** |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | `10/10` Era `+0.0%` (`RetireDip = 0%`) | **`10/10` Era `+0.0%` (`RetireDip = 0%`)** |
| **QA Build (`VITE_ERA_ADVANCE=true npm run build`)** | `PASS` | **`PASS`** |
| **Production Build (`npm run clean && npm run build`)** | `35` tệp / `2,262,388 B` (`ERA_ADVANCE_ENABLED=false`) | **`35` tệp / `2,261,743 B` (`ERA_ADVANCE_ENABLED=false`, `0` rò rỉ)** |
| **Schema, ErrorCodes & i18n** | `v14 / civ v9` · `167` codes · `1,542` khóa EN/VI | **`v14 / civ v9` · `167` codes · `1,542` khóa EN/VI (`100%` parity)** |

---

## A. QA-001 (`S2`) — Thiếu Sprite Đường `path_*_packed.png` Trong `dist/`

- **Điều tra nguyên nhân gốc:**
  - **(a) Khai báo hook chưa có tệp ảnh thật:** `PATH_ERA_SPRITESHEET_HOOKS` trong `src/ui/components/civilization/pathSprites.ts` khai báo đường dẫn `assets/sprites/paths/path_{bronze,iron,classical,medieval,renaissance}_packed.png`, nhưng `public/assets/sprites/paths/` chưa có các tệp PNG này (thuộc hạng mục vẽ nghệ thuật `P8.4`).
  - **(b) Lặp ~350 request lỗi mỗi lần mở/render Bản đồ:** `PathBitmapCanvas.tsx` gọi `loadOptionalPathEraSheet(resolved)` mỗi lượt render khi sheet chưa có trong cache, phát sinh `new Image().src = ...` tới file không tồn tại → `net::ERR_FILE_NOT_FOUND` + `console.error`.
- **Cách sửa (`src/ui/components/civilization/{pathSprites.ts,pathBitmapRenderer.ts,PathBitmapCanvas.tsx}`):**
  - **(c)** Bổ sung trường `readonly hasAuthoredSheet: boolean` trên `PathEraSheetHook` và đặt `hasAuthoredSheet: false` cho cả `5` mục `PATH_ERA_SPRITESHEET_HOOKS` (`Bronze` → `Renaissance`).
  - `loadOptionalPathEraSheet(visualEra, hookOverride?)` trả ngay `Promise.resolve(null)` khi `!hook.hasAuthoredSheet` (`0` lần cấp phát/tải `Image()`); `PathBitmapCanvas.tsx` cũng bỏ qua việc lên lịch gọi loader khi `!PATH_ERA_SPRITESHEET_HOOKS[resolved].hasAuthoredSheet`. Giữ nguyên toàn bộ hình đường thủ tục trên canvas.
  - Khi bật `hasAuthoredSheet: true` (hoặc inject `hookOverride`) mà tải thật thất bại: giữ negative cache `failedEraSheets` và hàm `warnFailedPathSheetOnce` (`loggedFailedEraSheets`) chỉ ghi `console.warn` tối đa `1` lần/phiên (kèm `resetPathEraSheetLoaderCacheForTests()` cho test).
- **Cổng kiểm tra asset `dist/` (`__tests__/integration/spriteAssetsDistP817.test.ts`, `+2` ca):**
  - Quét mọi đường dẫn `/assets/...` và `assets/...` tĩnh trong `src/`, `index.html`, `public/{blocked,offscreen}.html`, `public/manifest.json` cùng toàn bộ sprite trong `VILLAGER_VISUAL_REGISTRY`, đối chiếu tồn tại thật cả trong `public/` lẫn `dist/` (`paths/*` chỉ được phép không có file khi `hasAuthoredSheet === false`).
  - Kiểm chứng `0` request `Image()` qua cả `5` Era đường chưa vẽ PNG, và xác nhận cơ chế negative cache + warn-once khi mock lỗi tải ở trạng thái `hasAuthoredSheet: true`.

---

## B. QA-002 (`S3`) — `No profiles found in storage` Trong `tabs.onUpdated`

- **Nguyên nhân & Cách sửa (`src/background/tabUpdateWatcher.ts`, `src/background/index.ts`):**
  - Tách logic listener thành `createTabsUpdatedHandler(...)` trong `src/background/tabUpdateWatcher.ts` và nối vào `tabsAdapter.onUpdated` ở `src/background/index.ts`.
  - Kiểm tra `isWebsiteBlockingActive(session)` **trước** khi gọi `profileManager.getActiveProfile()` — khi `IDLE` / `PAUSED` / `SHORT_BREAK` / `LONG_BREAK` / terminal sẽ thoát sớm với `0` lượt đọc profile.
  - Nếu phiên đang chặn (`RUNNING` / Pomodoro `FOCUS`) mà storage chưa có profile (`AppError` mã `NO_PROFILES_IN_STORAGE`), bắt an toàn không ném unhandled rejection và chỉ log `console.warn` **tối đa 1 lần** trên mỗi vòng đời Service Worker (`hasWarnedMissingProfile`), vẫn giữ nguyên chặn web bình thường ngay khi có profile hợp lệ.
- **Kiểm thử hồi quy (`__tests__/background/tabsWatcherP817.test.ts`, `+3` ca):**
  - (1) `IDLE` + storage rỗng (`0` lượt đọc profile, `0` warn); (2) `RUNNING` + trống profile gọi `4` lần liên tiếp (`0` throw, đúng `1` warn); (3) `RUNNING` + có profile hợp lệ vẫn chuyển hướng URL ngoài allowlist và giữ nguyên allowlist.

---

## C. Ca 24 — Top-Level `data:` URLs Trên Chromium & Chính Sách `5` Quyền

- **Thay đổi trong code & test (`src/background/blockingCoordinator.ts`, `__tests__/background/{blockingCoordinator,blockingAndUrlAuditP811}.test.ts`):**
  - Gỡ bỏ `isTopLevelDataUrl` và đoạn code chết trong `BlockingCoordinator.isProtectedOrInternalUrl` từng cố chuyển hướng `data:` ở `handleTabUpdate` / `redirectAlreadyOpenBlockedTabs`.
  - Toàn bộ non-`http://`/`non-https://` (gồm `EXEMPT_URL_SCHEMES` và `data:`) được giữ nguyên hoàn toàn; vẫn giữ chặt hostname chính xác `chromewebstore.google.com`, tránh bypass `/blocked.html`, và chặn mọi `http://`/`https://` ngoài allowlist.
  - Cập nhật `docs/AUDIT_P8_11.md`, `docs/QA_ERA_ADVANCE.md` (`Ca 24`), và `docs/OPEN_ITEMS.md`.
- **Phân tích phương án thay thế không cần thêm `"tabs"` & đánh đổi (CHỈ GHI NHẬN, KHÔNG TRIỂN KHAI):**
  1. **Thêm quyền `"tabs"` (hoặc `"webNavigation"`):** Giúp `tab.url` hiển thị cả URL `data:`/`chrome://`, **nhưng** làm tăng cảnh báo quyền truy cập lịch sử duyệt web trên Chrome Web Store và bị cấm theo ràng buộc manifest `5` quyền.
  2. **Content script với `"match_origin_as_fallback": true` + `<all_urls>`:** Có thể chạy trong trang `data:` tạo từ web, **nhưng** vẫn đòi quyền host `<all_urls>` rộng tương đương `"tabs"` và vẫn không bao phủ trang `data:` gõ trực tiếp ở thanh địa chỉ hoặc tab nội bộ trình duyệt.
  3. **Quyết định giữ nguyên (`5` quyền + `http://*/*`, `https://*/*` + DNR `|http*` `main_frame`):** Tối giản quyền riêng tư tối đa, không cảnh báo nâng quyền CWS, và tránh code chết không vận hành được trên Chromium thật.

---

## D. Ổn Định Perf Test Flaky (`__tests__/ui/pathUiAndPerf.test.ts`)

- Cải tiến phép đo `"250 & 500 path tiles"` để miễn nhiễm nhiễu CPU khi `npm test` chạy song song đa tiến trình:
  - Khởi động nóng (JIT warmup) trước ở các kích thước `[64, 250, 500]` tiles.
  - Đo `9` lượt chạy độc lập và kiểm tra giá trị trung vị (`median`) dưới ngân sách `MEDIAN_BUDGET_MS = 50` ms, đồng thời ghi log chuẩn `[P7.9-BENCH]`:
    - `tiles=250 median=1.005ms min=0.954ms max=4.738ms fillRects=17432`
    - `tiles=500 median=2.038ms min=1.910ms max=3.284ms fillRects=34963`

---

## E. Xác Minh 2 Bằng Chứng QA

1. **E1 — `fq_build_draft.era === "IRON_AGE"` khi đang ở `STONE_AGE` (Ca 12):**
   - Kiểm tra toàn bộ đường ghi `fq_build_draft` trong `src/` đều truyền đúng `civState.era`; `sanitizeBuildDraftState` và `reconcileBuildDraft` loại bỏ hoàn toàn bản nháp khác Era (đã phủ test ở `v11Migration.test.ts` & `pathSystem.test.ts`). Kết luận: đây là save giả lập do bộ test QA tự nạp vào `chrome.storage.local`, không phải lỗi app.
2. **E2 — Gợi ý Casual trong `RewardHelpModal` & `TimerView`:**
   - Rà soát toàn bộ `src/`: `0` kết quả `casual`/`Casual` còn sót lại.
   - Bổ sung & sửa assertion HTML render thực tế cho cả EN (`Reward Formula`, `Base Rates by Mode`) lẫn VI (`Công thức Phần thưởng`, `Mức Cơ bản theo Chế độ`) và khẳng định vắng `duration-efficiency-hint` trong `__tests__/ui/settingsAttributionP810.test.ts`.

---

## F. Xoay Vòng Báo Cáo & Đồng Bộ Tài Liệu (`docs/WORKFLOW.md`)

- **Xoay vòng báo cáo:**
  - Chuyển `docs/reports/report_p8_10_pre_qa.md` → `docs/reports_archive/report_p8_10_pre_qa.md` (`#97`, đã có tóm tắt trong `docs/MILESTONE_DIGEST.md`).
  - Chuyển `/respond.md` (`PHASE 8.15-FIX`) → `docs/reports/report_p8_15_fix.md` (giữ đúng `6` báo cáo tại `docs/reports/`).
  - Ghi mới `/respond.md` cho `PHASE 8.17 — QA Round 1 Fixes`.
- **Cập nhật tài liệu:** `docs/reports_archive/INDEX.md` (`97` mục), `docs/AUDIT_P8_11.md` (`AUD-013`, `QA-001`, `QA-002`, Phụ lục `Ca 24`), `docs/QA_ERA_ADVANCE.md` (`Ca 24` & ghi nhận `P9.1 → P8.17`), `docs/OPEN_ITEMS.md`, `docs/ROADMAP.md` (`P8.16`, `P8.17`, `Phase 9`), `docs/MILESTONE_DIGEST.md` (`[P8.16]`, `[P8.17]`), `docs/test_inventory.md` (`211` tệp / `1,149` tĩnh / `1,153` thực tế), và `PROJECT_STATUS.md`.
