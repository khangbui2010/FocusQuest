# BÁO CÁO NGHIỆM THU — MILESTONE 5C — GIAI ĐOẠN 5C-2c-3: HOÀN THIỆN CHUYỂN ERA STONE → BRONZE, CÔNG CỤ XEM THỬ WEB PREVIEW, KIỂM ĐỊNH E2E & NGHIỆM THU TOÀN MILESTONE 5C

> **Lưu trữ báo cáo cũ:** Bản báo cáo **Milestone 5C-2c-2** trước đó đã được sao lưu nguyên vẹn từng byte tại `respond_5c2c3_prev.md` (`13,780` bytes); toàn bộ các tệp `respond_*_prev.md` trước đó (`respond_5c2c2_prev.md`, `respond_5c2c1c_prev.md`, `respond_5c2c1b_prev.md`, `respond_5c2c1_prev.md`, `respond_5c2a_prev.md`, `respond_5c2b_prev.md`, `respond_5g_prev.md`, v.v.) được giữ nguyên vẹn không chạm sửa.
> **Trạng thái công tắc Era:** **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:51`, `docs/design_numbers.json:5`) **VẪN TẮT MẶC ĐỊNH** trong bản phát hành chính thức; không thêm công trình/dân làng/thông số mới, không đổi công thức thưởng, Quests, Awards (tên/ngưỡng), nhạc LOFI, hay địa hình/camera.
> **Trạng thái nghiệm thu:** Đã hoàn tất đóng toàn bộ đầu mục Step 0 của `5C-2c-2`, hoàn thiện UX chuyển Era & công cụ xem thử Web Preview (`5C-2c-3`), đồng bộ 7 tài liệu & đối soát toàn bộ bất biến Milestone 5C. **`npm run lint` (`tsc --noEmit`) = `0` lỗi**, **`npm run clean && npm run build` = PASS (`789 ms`)** (**`34` tệp / `1,432,735 B`**, **`0` leak**), và **`npm test` = `828 / 828 PASS` qua `3/3` lượt chạy liên tiếp** trên **`131`** tệp (`824` tĩnh + `4` ca vòng lặp `lifecycleRecovery`). **DỪNG chờ duyệt trước khi quyết định bật `ERA_ADVANCE_ENABLED = true`.**

---

## 1. Đóng Các Đầu Mục Step 0 Từ `5C-2c-2`

1. **Khôi phục & gia cố `__tests__/core/levelSystem.test.ts` + O(1) hardening (`src/core/economy/levelSystem.ts`):**
   - Khôi phục đủ 4 ca kiểm thử chuẩn (`Lv.1 → Lv.5` exact boundaries, clamp âm/số thập phân, `xpPerLevelBase` tùy chỉnh, bất biến công thức tích lũy `((L-1)*L/2)*100` từ `Lv.1..Lv.25`) và bổ sung ca thứ 5 kiểm tra `NaN`, `Infinity`, `-Infinity`, `Number.MAX_SAFE_INTEGER`, cùng `xpPerLevelBase <= 0` hoặc `NaN` (`__tests__/core/levelSystem.test.ts:10-158`, `5/5 PASS`, `251 ms`).
   - Gia cố `LevelSystem.calculateLevel` (`src/core/economy/levelSystem.ts:27-72`): dùng nghiệm đóng `Math.floor((1 + Math.sqrt(1 + 8*safeXP/base)) / 2)` kèm vòng lặp tinh chỉnh bị chặn biên `stepGuard < 16` để bảo đảm O(1) xác định, không treo với mọi giá trị `Number.MAX_SAFE_INTEGER` hay cấu hình sai.
2. **Đóng đủ 11 hạng mục kiểm toán (trong đó làm rõ cơ chế đồng thời của `recruitVillager`):**
   - `CivilizationCoordinator.recruitVillager` (`src/background/civilizationCoordinator.ts:1063-1265`) thực thi toàn bộ bên trong `this.storage.executeCivilizationTransaction(...)` (`src/storage/storageManager.ts:562-765`), được bảo vệ bởi `this.mutex.runExclusive(...)` (`storageManager.ts:567`). Mọi lần đọc `economy`, `civilization`, `dailyStats` và tính toán giá `getBronzeVillagerRecruitCost(currentBronzeCount)` / kiểm tra sức chứa `Longhouse` / kiểm tra trần `4/vai trò` / tái cấp phát hàng đợi FIFO (`assignJobsFifo(existingJobs, nextTotalCrew)`) đều diễn ra tuần tự trên ảnh chụp mới nhất trong vùng tới hạn, nên không cần thêm `expectedCount` lên payload mà vẫn an toàn tuyệt đối trước race condition.
   - Đã bổ sung kiểm chứng thực tế hai cuộc đua `Promise.all` đồng thời (tranh suất cuối của `Longhouse` và tranh suất thứ 4 cùng vai trò `smith`), kiểm tra mã lỗi `CIV_INVALID_VILLAGER_ROLE`, kiểm tra bất biến không chạm `fq_daily_stats` / `fq_quests` / `fq_awards`, và kiểm chứng trực tiếp trần `CoinBonus` `+150%` (Stone) vs `+250%` (Bronze) qua `SessionCoordinator` (`__tests__/background/bronzeVillagers5c2c2.test.ts:500-672`, `4/4 PASS`, `595 ms`).
3. **Đồng bộ `PRODUCT_SPEC.md` §7:**
   - Cập nhật rõ cả hai quy tắc chặn phá dỡ công trình nhà ở khi còn dân: *Rock Shelter* (`CIV_CAVE_HAS_VILLAGERS`) và *Bronze Longhouse* (`CIV_LONGHOUSE_HAS_VILLAGERS`) tại `PRODUCT_SPEC.md:154`.

---

## 2. Tóm Tắt Triển Khai Giai Đoạn `5C-2c-3` (`file:line`)

| Hạng mục | Thực thi (`file:line`) | Chi tiết đã kiểm chứng |
|---|---|---|
| **Công cụ xem thử Web Preview (Dev Only)** | `src/dev/DevGodModePanel.tsx:30-31, 738-804`, `src/dev/devStateHelpers.ts:504-608, 1215-1310`, `src/dev/devSimulatorPlugin.ts:47, 59-65, 368-396, 481-522`, `src/dev/devBackgroundService.ts:450-462, 539-567`, `src/ui/services/devRuntimeBridge.ts:42, 89-101`, `src/ui/services/extensionClient.ts:503-518, 3100-3195` | Bổ sung preset `era_ready` (đạt đủ mọi điều kiện Stone → Bronze nhưng vẫn giữ `era: 'STONE_AGE'`) và `bronze_started` (`BRONZE_AGE`, Longhouse, 3 vai trò Bronze, Apiary, Market Stall); bổ sung mục **Era Readiness & Web Preview Switch** với `dev-meet-era-requirements` và `dev-toggle-era-override` nối qua `devRuntimeBridge` để xem thử luồng nâng Era ở Web Preview mà **không sửa `ERA_ADVANCE_ENABLED = false`** trên production/extension build. |
| **UX Chuyển Era (`EraAdvanceModal` & CSS)** | `src/ui/components/civilization/EraAdvanceModal.tsx:27, 61, 96-97, 165-175, 253, 367-380, 446-489`, `src/index.css:394-446` | Bản địa hóa vai trò dân làng qua `getLocalizedVillagerRoleName`; chống bấm đúp với `isConfirmInFlightRef`; banner báo trạng thái khi `ERA_ADVANCE_ENABLED = false`; panel xác nhận 2 bước cảnh báo tính vĩnh viễn + phí `500 Coins`; màn chúc mừng `.fq-era-celebrate` tự tắt hoàn toàn trong `@media (prefers-reduced-motion: reduce)`. |
| **Đồng bộ giao diện toàn cục theo Era** | `src/ui/components/Header.tsx:38-47, 113-119`, `src/ui/components/civilization/CivilizationHeader.tsx:53, 65-86`, `src/ui/components/civilization/BuildingCatalogPanel.tsx:180-192, 251-274`, `src/ui/components/FocusSceneArea.tsx:131`, `src/ui/components/DurationPresetChips.tsx:5`, `src/ui/components/TimerView.tsx:1278-1281`, `src/ui/components/StatsView.tsx:194-197` | Badge Era ở `Header` (`header-era-badge`) & `CivilizationHeader` (`civ-era-badge-btn` kèm chấm sẵn sàng khi vừa bật switch vừa đủ điều kiện), `BuildingCatalogPanel` tự chuyển sang tab `BRONZE_AGE` khi vừa mở khóa Bronze Age, `FocusSceneArea` đọc `toolEra` phản ứng tức thì (`civilizationState?.era ?? era ?? 'STONE_AGE'`), mở khóa preset `Bronze Council (75m/90m/120m)` khi xong *Town Hall* và `Era Focus Productivity` khi xong *Scribe Hall*. |
| **Kiểm định E2E & UI `5C-2c-3`** | `__tests__/background/eraAdvanceE2e5c2c3.test.ts` (`409` dòng, `2` ca, `538 ms`), `__tests__/ui/eraAdvanceUi5c2c3.test.ts` (`317` dòng, `4` ca, `1,566 ms`), `__tests__/background/devGodMode5e2b.test.ts` (`405` dòng, `5` ca, `595 ms`) | Bao phủ trọn vẹn vòng đời từ lúc công tắc OFF chặn `ADVANCE_ERA` & Stone Age chặn tuyển dân Bronze → bật thử chuyển Era `STONE_AGE -> BRONZE_AGE` → xây `bronze_longhouse`, tuyển đủ `smith`/`merchant`/`mason`, mở khóa `bronze_town_hall` → kiểm tra trần `+250%`, XP độc lập, rollback nguyên tử, cách ly dữ liệu, UI SSR & cô lập `Preview Era Switch`. |

---

## 3. Bảng Kiểm Toán Bất Biến Toàn Milestone 5C

| Bất biến | Nơi thực thi (`file:line`) | Bằng chứng kiểm thử |
|---|---|---|
| **`ERA_ADVANCE_ENABLED = false` mặc định** | `src/core/civilization/constants.ts:51`, `src/background/civilizationCoordinator.ts:1385-1390`, `src/ui/services/extensionClient.ts:503-518, 3116-3123` | `eraAdvance5c2a.test.ts` (#1, #3), `bronzeBuildings5c2c1.test.ts` (#1), `bronzeBuildingsHardening5c2c1b.test.ts` (#5), `eraAdvanceE2e5c2c3.test.ts` (#1), `eraAdvanceUi5c2c3.test.ts` (#1) |
| **Luật chuyển Era & Phương án A (`entryFloor`)** | `src/core/civilization/eraRules.ts:44-54, 78-98, 197-241, 247-417`, `docs/design_numbers.json:39` | `eraRules.test.ts` (`3/3`), `eraAdvance5c2a.test.ts` (#2), `bronzeAgeInvariants5c2c1b.test.ts` (#3), `eraAdvanceE2e5c2c3.test.ts` (#2) |
| **10 công trình Bronze & 3 vai trò Bronze tách biệt** | `src/core/civilization/buildingCatalog.ts:240-396`, `src/core/civilization/buildingUpgrade.ts:95-141, 599-686`, `src/core/civilization/villager.ts:264-411`, `src/core/civilization/civilizationState.ts:40, 51, 79` | `bronzeBuildings5c2c1.test.ts` (`5/5`), `bronzeBuildingsHardening5c2c1b.test.ts` (`5/5`), `bronzeVillagers5c2c2.test.ts` [core] (`4/4`), `designNumbersSync5c2c1c.test.ts` (`1/1`) |
| **Trần `CoinBonus` `+150%` (Stone) / `+250%` (Bronze+) & XP/Quests/Awards độc lập, 0 thu nhập thụ động** | `src/core/civilization/constants.ts:61-62`, `src/core/civilization/eraRules.ts:154-159`, `src/core/civilization/civilizationBonusHelper.ts:28-130` | `bronzeBuildings5c2c1.test.ts` (#4), `bronzeAgeInvariants5c2c1b.test.ts` (#4), `bronzeVillagers5c2c2.test.ts` [bg] (#2, #4 `571-672`), `eraAdvanceE2e5c2c3.test.ts` (#2) |
| **Không rò chéo buff (`Smith`/`Elder`/`Mason`/`Woodworker`) & sàn `60s` Mason** | `src/core/civilization/villagerBuffs.ts:191-346`, `src/background/civilizationCoordinator.ts:357-366, 727-746` | `villagerBuffs.test.ts` (`7/7`), `villagerBuffsIntegration.test.ts` (`3/3`), `bronzeVillagers5c2c2.test.ts` [core] (#3) & [bg] (#2) |
| **Chặn phá dỡ `Rock Shelter` & `Bronze Longhouse` khi còn dân** | `src/background/civilizationCoordinator.ts:506-513`, `src/ui/services/extensionClient.ts:2288-2378` | `recruitVillager.test.ts` (#1–2), `bronzeVillagers5c2c2.test.ts` [bg] (#1, #3) |
| **Tính nguyên tử `StorageMutex`, chỉ ghi `['fq_civilization','fq_economy']` khi `advanceEra` & rollback IEEE-754** | `src/storage/storageManager.ts:562-765`, `src/background/civilizationCoordinator.ts:1074-1257, 1380-1505` | `civilizationTransactionAudit.test.ts` (`13/13`), `eraAdvance5c2a.test.ts` (#4), `bronzeVillagers5c2c2.test.ts` [bg] (#1, #4 `504-553`), `eraAdvanceE2e5c2c3.test.ts` (#2) |
| **Cô lập Dev God Mode & `Preview Era Switch` khỏi production build** | `src/dev/devStateHelpers.ts:504-608`, `src/dev/devSimulatorPlugin.ts:47, 389-396`, `src/ui/services/devRuntimeBridge.ts:42, 89-101` | `devGodMode5e2b.test.ts` (#1, #5), kiểm toán `dist/` (`0` dấu vết God Mode / `DEV_*`) |
| **`prefers-reduced-motion` đứng yên & 100% EN/VI Parity** | `src/index.css:414-446`, `src/ui/components/civilization/EraAdvanceModal.tsx:253`, `src/i18n/locales/{en,vi}.ts`, `src/i18n/errorTranslator.ts` | `eraAdvanceUi5c2c3.test.ts` (#1–4), `i18n.test.ts` (`8/8`), `errorCodesAndTranslator.test.ts` (`4/4`) |

---

## 4. So Sánh Trước/Sau Bundle, Kiểm Toán `dist/`, Lint, Parity & `3/3` Lần `npm test`

### 4.1. So Sánh Bundle (`5C-2c-2` → `5C-2c-3`) & Kiểm Toán `dist/`

| Chỉ số | Trước (`5C-2c-2`) | Sau (`5C-2c-3`) | Ghi chú kiểm toán |
|---|---:|---:|---|
| Tổng số tệp trong `dist/` | `34` | **`34`** | Cấu trúc 4 entrypoint giữ nguyên |
| Tổng dung lượng `dist/` | `1,430,127 B` | **`1,432,735 B`** | Chênh `+2,608 B` (`+0.18%`) cho UX Era transition & i18n |
| `dist/background.js` | `134,277 B` | **`134,277 B`** | Không rò rỉ code dev |
| `dist/assets/popup-*.js` | `730,998 B` | **`733,059 B`** (`popup-DOjV_5J7.js`) | Production Vite bundle |
| `dist/assets/popup-*.css` | `123,037 B` | **`123,357 B`** (`popup-9x8hMTIv.css`) | Gồm `@keyframes fq-era-celebrate` + `@media (prefers-reduced-motion: reduce)` |
| `dist/blocked.js` / `dist/offscreen.js` | — | **`1,321 B` / `3,878 B`** | CSP-safe, 0 inline script |
| Kiểm toán rò rỉ `dist/` & build verify | `0` leak | **`0` leak · `npm run clean && npm run build` PASS (`789 ms`)** | `0` tệp audio, `0` `.zip/.py/.ts/.tsx`, `0` God Mode / `DEV_*`, `0` `jsxDEV`/`validateDOMNesting` |

### 4.2. Typecheck, Parity & `3/3` Lượt Chạy `npm test`

- **Typecheck & Applet Verify:** `npm run lint` (`tsc --noEmit`) = **`0` lỗi**; `compile_applet` + `lint_applet` xác nhận thành công.
- **Parity i18n & ErrorCodes:** `enKeys = 862`, `viKeys = 862`, `errorCodes = 144`, `ERA_ADVANCE_ENABLED = false`.
- **Tổng kiểm thử hiện trên đĩa (`docs/test_inventory.md`):** **`131`** tệp · **`824`** tĩnh / **`828`** ca thực thi (`+13` ca tĩnh so với `811` của `5C-2c-2`: `+5` từ `levelSystem.test.ts`, `+1` từ `bronzeVillagers5c2c2.test.ts` [bg], `+1` từ `devGodMode5e2b.test.ts`, `+2` từ `eraAdvanceE2e5c2c3.test.ts`, `+4` từ `eraAdvanceUi5c2c3.test.ts`, cộng `+4` vòng lặp tại `lifecycleRecovery.test.ts:719-769`).
- **Đo từng tệp tiêu biểu (`tsx --test`):** `levelSystem.test.ts` (`5/5`, `251 ms`), `bronzeVillagers5c2c2.test.ts` [bg] (`4/4`, `595 ms`), `devGodMode5e2b.test.ts` (`5/5`, `595 ms`), `eraAdvanceE2e5c2c3.test.ts` (`2/2`, `538 ms`), `eraAdvanceUi5c2c3.test.ts` (`4/4`, `1,566 ms`).

| Lượt chạy (`npm test`) | Kết quả | `duration_ms` |
|---|---|---:|
| **Run 1** | **`828 / 828 PASS` (`0` fail, `0` skipped, `0` cancelled)** | `40,457.70 ms` |
| **Run 2** | **`828 / 828 PASS` (`0` fail, `0` skipped, `0` cancelled)** | `38,058.37 ms` |
| **Run 3** | **`828 / 828 PASS` (`0` fail, `0` skipped, `0` cancelled)** | `37,408.31 ms` |

---

## 5. Đồng Bộ Tài Liệu & Backlog Sau Milestone 5C

- Toàn bộ **`7`** tài liệu kỹ thuật/sản phẩm đã được đối soát đồng bộ theo kết quả cuối cùng của `5C-2c-3`:
  - `PRODUCT_SPEC.md` (`1.17.0-synced`, đồng bộ §7 gồm `CIV_LONGHOUSE_HAS_VILLAGERS`, `Bronze Council`, `Era Focus Productivity`, và trạng thái `5C-2c-3`).
  - `ARCHITECTURE.md` (`1.22.0`).
  - `PROJECT_STATUS.md` (cập nhật trạng thái `828 / 828 PASS`, `131` tệp, `34` tệp / `1,432,735 B` `dist/`, `ERA_ADVANCE_ENABLED = false`).
  - `README.md`.
  - `docs/BRONZE_AGE_DESIGN.md` (trạng thái `5C-2c-3` & toàn Milestone 5C).
  - `docs/design_numbers.json` (`eraAdvanceEnabled: false`, đối soát bởi `designNumbersSync5c2c1c.test.ts`).
  - `docs/test_inventory.md` (`131` tệp · `824` tĩnh · `828` thực tế với bảng tên từng ca kiểm thử đầy đủ).
- **Backlog hậu Milestone 5C:** Kích hoạt chính thức `ERA_ADVANCE_ENABLED = true` (sau khi duyệt nghiệm thu & QA Chrome thật), các kỷ nguyên tiếp theo từ `IRON_AGE..INTERPLANETARY` (`provisional: true` trong `ERA_LEVEL_RULES`).

---

## 6. Trung Thực Phạm Vi Runtime & Hướng Dẫn QA Thủ Công

> **Giới hạn môi trường kiểm thử tự động:** Toàn bộ **`828`** ca kiểm thử ở trên chạy trên **Node.js (`tsx --test`)** bằng **React SSR (`renderToString`)**, mock Canvas 2D và mock Chrome adapters (`chromeMock.ts` / `MemoryStorageAdapter`). **Luồng UI tương tác, Service Worker MV3, Offscreen Document và DNR trên trình duyệt Chrome thật (`>= 116`) cho chuỗi `5C-1 .. 5C-2c-3` chưa được kiểm chứng trực tiếp ở môi trường tự động và đang chờ QA thủ công.**

### 6.1. Hướng dẫn xem thử trên Web Preview (`npm run dev` — không ảnh hưởng build thật)
1. Chạy `npm run dev` và mở giao diện Web Preview (`400×600`).
2. Mở bảng **`GOD MODE (dev)`**, kiểm tra mục **`Era Readiness & Web Preview Switch`**:
   - Bấm preset **`Era Ready`** (hoặc **`Meet Stone → Bronze Requirements (stays Stone Age)`**): xác minh bản đồ đạt đủ checklist lên Bronze nhưng vẫn ở **`STONE_AGE`**.
   - Bấm mở modal Era từ `CivilizationHeader` (`civ-era-badge-btn`) khi **`Preview Era Switch = Default (OFF)`**: xác minh banner khóa `ERA_ADVANCE_ENABLED = false` hiện lên và nút nâng Era bị vô hiệu hóa.
   - Bật **`Enable Preview Switch`** trong `GOD MODE (dev)` rồi mở lại modal Era → xác minh nút chuyển Era khả dụng, bấm bước 1 → xác nhận bước 2 (`500 Coins`) → kiểm tra màn chúc mừng `.fq-era-celebrate`, `Header` + `CivilizationHeader` đổi sang **Bronze Age**, `BuildingCatalogPanel` tự mở tab **Bronze Age**, đặt `Bronze Longhouse` / tuyển `Smith` / `Merchant` / `Mason`.
   - Hoặc bấm preset **`Bronze Started`** để kiểm tra nhanh toàn bộ công trình/dân làng Bronze, preset `75m / 90m / 120m` (sau khi xây *Town Hall*) và thẻ Productivity (sau khi xây *Scribe Hall*).

### 6.2. Hướng dẫn nạp Chrome Extension thật (`chrome://extensions`)
1. Chạy `npm run clean && npm run build` để tạo thư mục `dist/` sạch (`34` tệp, `0` God Mode).
2. Mở `chrome://extensions` trên Chrome `>= 116`, bật **Developer mode**, chọn **Load unpacked** và trỏ tới thư mục `dist/`.
3. Kiểm tra thực tế: popup `400×600`, modal Era báo công tắc tắt mặc định (`ERA_ADVANCE_ENABLED = false`), luồng Focus Countdown/Stopwatch/Pomodoro, Service Worker wake-up, DNR `blocked.html`, Offscreen LOFI audio, và lưu bền vững qua `chrome.storage.local` khi reload extension.

---

## 7. Điểm Dừng Chờ Duyệt

**ĐÃ HOÀN TẤT MILESTONE 5C — GIAI ĐOẠN 5C-2c-3 & NGHIỆM THU TOÀN MILESTONE 5C** (`ERA_ADVANCE_ENABLED = false` vẫn giữ TẮT ở bản phát hành). **DỪNG TẠI ĐÂY** chờ người dùng kiểm tra, QA thủ công và phê duyệt chính thức trước khi quyết định bật `ERA_ADVANCE_ENABLED = true`.
