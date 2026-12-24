PHASE 8.24 — Beta Era cap lift (CLASSICAL → RENAISSANCE)

Báo cáo P8.23b đã được xoay vòng nguyên văn sang **`docs/reports/report_p8_23b_work_grid_skies.md`** và cập nhật tham chiếu tại **`docs/reports_archive/INDEX.md`**. Không commit/push. Không tạo, đọc, hay lưu bất kỳ private key nào; không đụng `keys/`, `*.pem`.

---

## Bảng đối chiếu tích lũy (P8.23b → P8.24)

| Mốc | Tệp test | Ca test (`node:test`) | `tsc --noEmit` | `simulatePacing` | `dist/` (flag OFF) | Gói beta (`.zip`) | Schema | `RELEASE_MAX_ERA` |
|---|---:|---:|---|---|---|---|---|---|
| **P8.23b** | `229` | `1,259/1,259 PASS` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,511,952 B` | `1.0.0-beta.1` | `v14 / civ v9` | `'CLASSICAL'` |
| **P8.24** | **`230`** | **`1,264/1,264 PASS` (`+5`)** | **`0` lỗi** | **`10/10 +0.0%`** | **`40` tệp / `2,509,435 B`** | **`41` tệp / `587,005 B` (`1.0.0-beta.2`)** | **`v14 / civ v9`** | **`'RENAISSANCE'`** |

---

## Chặng 0 — Xác minh trước khi sửa

### 1. Danh sách `CIVILIZATION_ERAS` & `ERA_CONFIG_TABLE` / `ERA_ADVANCE_FEE_DATA`
- `1 | idx=0 | STONE_AGE | impl=true | feeCoins=1,550 | minFocusMin=420`
- `2 | idx=1 | BRONZE_AGE | impl=true | feeCoins=4,700 | minFocusMin=1,140`
- `3 | idx=2 | IRON_AGE | impl=true | feeCoins=10,400 | minFocusMin=2,340`
- `4 | idx=3 | CLASSICAL | impl=true | feeCoins=18,500 | minFocusMin=4,200`
- `5 | idx=4 | MEDIEVAL | impl=true | feeCoins=32,000 | minFocusMin=6,780`
- `6 | idx=5 | RENAISSANCE | impl=true | feeCoins=58,000 | minFocusMin=10,200` ← **Era cuối cùng đã hoàn thiện**
- `7 | idx=6 | INDUSTRIAL | impl=false | feeCoins=92,500 | minFocusMin=14,820` ← **bị chặn**
- `8..11` (`ELECTRIC`, `MODERN`, `FUTURISTIC`, `INTERPLANETARY`): `impl=false`.

### 2. Hoàn thiện nội dung Era 1–6 (`ALL_BUILDING_DEFINITIONS` / `spriteRegistry.ts`)
- `STONE_AGE`: `5` bands · `BRONZE_AGE`: `8` · `IRON_AGE`: `10` · `CLASSICAL`: `12` · `MEDIEVAL`: `14` · `RENAISSANCE`: `16`.
- **Tổng: `65/65` band Stardew V2 thật, `0` placeholder, `0` thiếu tên EN/VI**.
- Không có tham chiếu cứng `CLASSICAL`/`MEDIEVAL`/`RENAISSANCE`/`RELEASE_MAX_ERA` trong `src/core/tutorial/` hay `Tutorial*`.
- Copy `civ.era.betaCapDesc` trong `en.ts`/`vi.ts` đã tham số hóa động bằng `{era}`, không hardcode `"Classical"`.

### 3. Hai điểm kiểm cap (giữ nguyên cả hai, chỉ nâng mốc)
- `src/core/civilization/constants.ts:95` — `RELEASE_MAX_ERA = 'RENAISSANCE'` (đổi từ `'CLASSICAL'`).
- `src/background/civilizationCoordinator.ts:196-199, 2857-2863` (SW).
- `src/ui/services/extensionClient.ts:599-602, 4584-4591` (mock preview).
- **Phát hiện quan trọng từ test thật:** tại `RENAISSANCE`, `getEraAdvanceRequirements('RENAISSANCE')` trả `null` vì `INDUSTRIAL` có `implemented: false`. Do đó:
  - `GET_ERA_ADVANCE_STATUS` trả `nextEra: null`, `cappedByRelease: false`, `releaseMaxEra: 'RENAISSANCE'`, `eligible: false`, `feeCoins: 0`, `checks: []`.
  - `EraAdvanceModal` render `data-testid="era-already-advanced-view"` (EN: *"Your settlement is currently in Renaissance."* / *"Industrial Era: coming later"*, VI: *"Khu định cư của bạn hiện đang ở Thời Phục Hưng."* / *"Thời đại Công Nghiệp: sẽ có sau"*), **không** nút xác nhận, **không** hiện số phí `58,000`.
  - Gọi trực tiếp `ADVANCE_ERA` `{ fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' }` ở **cả SW lẫn mock client** đều chạm `isEraBeyondReleaseCap` trước và trả **`ERA_NOT_AVAILABLE_YET`** kèm **`{ targetEra: 'INDUSTRIAL', maxEra: 'RENAISSANCE' }`**.
  - Ở build QA (`VITE_ERA_ADVANCE=true`), cơ chế cap được bỏ qua và `evaluateEraAdvance` trả `ERA_TARGET_INVALID` (vì Era 7 chưa `implemented`).

---

## Tóm tắt thay đổi (không commit/push)

- **Lõi & đóng gói:**
  - `src/core/civilization/constants.ts`: nâng `RELEASE_MAX_ERA` `'CLASSICAL'` → `'RENAISSANCE'` và cập nhật comment.
  - `public/manifest.json`: nâng `version_name` `"1.0.0-beta.1"` → `"1.0.0-beta.2"` (giữ nguyên `version: "1.0.0"`, `5` quyền, `host_permissions`, **không** thêm `key`).
  - `scripts/package-beta.mjs`: cập nhật `buildBetaReadmeContent` (VI + EN) và log build cho mốc Era 6 (`Renaissance`), bổ sung cảnh báo không đổi tên/di chuyển thư mục khi chưa có `key`, hướng dẫn ghi đè đúng đường dẫn, Export/Import backup và `Copy diagnostics`.
- **Kiểm thử:**
  - Tạo mới `__tests__/core/betaEraLiftP824.test.ts` (`5` test):
    - Smoke Era 1 → 6 qua **cả SW (`CivilizationCoordinator`) lẫn `extensionClient` mock**, trừ đúng phí `1,550 / 4,700 / 10,400 / 18,500 / 32,000`, giữ nguyên Founder/dân/trạng thái, `0` `NaN`/âm, `0` `ErrorCode` lạ.
    - Chặn `RENAISSANCE → INDUSTRIAL` ở cả SW lẫn mock với `ERA_NOT_AVAILABLE_YET` và `{ targetEra: 'INDUSTRIAL', maxEra: 'RENAISSANCE' }`; bản uncapped bỏ qua cap và chạm `ERA_TARGET_INVALID`.
    - Quét `getAllBuildingSpritesForLine` trả đủ `65/65` sprite thật, `0` placeholder, `0` missing.
    - Round-trip Backup Era 6 (Export → storage trống → Import) bảo toàn `era: 'RENAISSANCE'`, `sky_clock` v2 (`accumulatedMs: 720_000`), `graphics.skyClockSpeed: 4`, `buildingAnimation: 'full'`, `mapAtmosphere: 'simple'`, `autoQuality: false`; save pre-P8.20 thiếu `graphics` rơi về mặc định `medium` (`skyClockSpeed: 1`).
    - SSR `EraAdvanceModal` cho `CLASSICAL` (đã mở nút bước 1) và `RENAISSANCE` (`era-already-advanced-view`, không nút xác nhận/không số `58.000`).
  - Cập nhật `__tests__/core/betaEraCapP818.test.ts`, `__tests__/ui/renaissanceStardewP83.test.ts`, `__tests__/ui/betaReadinessP818.test.ts`.
- **Tài liệu:** cập nhật `docs/RELEASE_ERA_ADVANCE.md`, `docs/QA_ERA_ADVANCE.md`, `docs/OPEN_ITEMS.md`, `PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/test_inventory.md`, `docs/reports_archive/INDEX.md`; xoay vòng P8.23b sang `docs/reports/report_p8_23b_work_grid_skies.md`.

---

## Smoke Era 1 → 6 & Chặn Era 7

| Chặng | Phí Coins | Focus Min | SW (`CivilizationCoordinator`) | Mock (`extensionClient`) | Kết quả |
|---|---:|---:|---|---|---|
| `STONE_AGE → BRONZE_AGE` | `1,550` | `420` | PASS | PASS | Mở Era 2 |
| `BRONZE_AGE → IRON_AGE` | `4,700` | `1,140` | PASS | PASS | Mở Era 3 |
| `IRON_AGE → CLASSICAL` | `10,400` | `2,340` | PASS | PASS | Mở Era 4 |
| `CLASSICAL → MEDIEVAL` | `18,500` | `4,200` | PASS | PASS | Mở Era 5 (mới mở ở P8.24) |
| `MEDIEVAL → RENAISSANCE` | `32,000` | `6,780` | PASS | PASS | Mở Era 6 (mới mở ở P8.24) |
| `RENAISSANCE → INDUSTRIAL` | *(chặn)* | *(chặn)* | `ERA_NOT_AVAILABLE_YET` (`maxEra: 'RENAISSANCE'`) | `ERA_NOT_AVAILABLE_YET` (`maxEra: 'RENAISSANCE'`) | Chặn an toàn, `0` trừ tiền |

---

## Kết quả build, test & đóng gói

- `compile_applet`: **Build succeeded**.
- `lint_applet` (`tsc --noEmit`): **`0` lỗi**.
- `npx tsx scripts/simulatePacing.ts`: **`EXIT 0` (`10/10` +0.0%)**.
- Full test suite (**`230` tệp, `1,264/1,264 PASS`, `0` fail, `0` skipped**):
  - `core + ui`: **`893/893 PASS`** (`193.3s`).
  - `background + storage + integration`: **`371/371 PASS`** (`85.8s`).
- `npm run package:beta`: **`ZIP_OK:41 | release/focusquest-beta-1.0.0-beta.2.zip (587,005 bytes)`**.
- `dist/` sau build production (không cờ QA): **`40` tệp / `2,509,435 B`**.
- Quét bảo mật `dist/` & zip: **`0` vi phạm** (`*.map`, `*.pem`, `*.key`, `VITE_ERA_ADVANCE`, `GOD MODE`, `DEV_*`, `BEGIN PRIVATE KEY`).
- **Danh sách tệp trong zip (`41` entries):** `background.js`, `backup.html`, `blocked.html`, `blocked.js`, `index.html`, `manifest.json`, `offscreen.html`, `offscreen.js`, `_locales/{en,vi}/messages.json`, `assets/{backup,errorRingBuffer,popup,saveBackup,senderGuard,src,storageKeys,theme-init,tutorialStateMachine}*`, `assets/sprites/**` (`CREDITS.md`, `clock_tiles_16.png`, `era/tool_skins_16.png`, Kenney Tiny Dungeon & Tiny Town, `6` villager PNG), `icons/icon{,.svg,16,32,48,128}.png`, **`README-BETA.md`**.

---

## Trả lời 5 câu hỏi sẵn sàng phát hành Beta

1. **Cập nhật ghi đè vs đổi thư mục (khi chưa có `key`):** Ghi đè trực tiếp vào **đúng thư mục cũ** giữ nguyên đường dẫn → Chrome giữ nguyên extension ID và toàn bộ `chrome.storage.local`. Đổi đường dẫn hoặc đổi tên thư mục sẽ tạo extension ID mới → dữ liệu cũ không tự chuyển sang; phải dùng **Sao lưu & Khôi phục (.json)** (đã ghi rõ cả VI + EN trong `README-BETA.md`).
2. **Round-trip Export/Import Era 6:** Đã kiểm chứng tự động trong `betaEraLiftP824.test.ts` — bảo toàn `era: 'RENAISSANCE'`, `sky_clock` v2, và đầy đủ `graphics` (`skyClockSpeed`, `buildingAnimation`, `mapAtmosphere`, `autoQuality`); save cũ thiếu `graphics` mặc định về `medium` (`skyClockSpeed: 1`) không cần bump schema.
3. **Fresh install & Tutorial:** Không có thay đổi nào tới `src/core/tutorial/` hay `src/core/civilization/eraRules.ts`; toàn bộ suite tutorial (`tutorialStateMachineP814`, `tutorialOverlayP814`, `tutorialOnboardingFlowP814`, `tutorialPolishP815`, `tutorialSoftlockMatrixP815Fix`, `buildingHitTestP816`) pass xanh trong `1,264/1,264`.
4. **Preset mặc định `medium` trên máy yếu (chỉ phân tích, KHÔNG đổi):** `DEFAULT_GRAPHICS_SETTINGS` hiện bật `medium`: `shadows: 'full'`, `sky: 'full'`, `mapAtmosphere: 'full'`, `buildingAnimation: 'full'`, `skyClockSpeed: 1`, `autoQuality: true`. Cả 4 hiệu ứng đều có **performance monitor tự hạ chất lượng theo phiên** (không ghi đè save). *Khuyến nghị:* giữ nguyên `medium` cho beta.2 để bạn bè thấy trọn chất lượng đồ họa đẹp; nếu có người dùng máy văn phòng cũ phản hồi nóng máy/giật khi mở 40+ công trình ở Era 5–6, có thể cân nhắc hướng dẫn chọn preset `Low` trong Settings hoặc hạ `medium.mapAtmosphere` sang `'simple'` ở beta.3.
5. **Rủi ro còn lại & giới hạn môi trường:**
   - Container không có binary Chromium/Playwright và không có kho `.git`, nên chưa chụp ảnh QA Chrome MV3 thật hoặc xuất `git diff --stat`.
   - `popup-*.js` (~`772 kB` minified / `172 kB` gzip) có cảnh báo chunk size Vite thông thường (không ảnh hưởng chức năng).
   - Chưa có `key` cố định trong manifest (để chủ dự án tự quyết định theo `scripts/generate-extension-key.mjs` nếu muốn ID cố định giữa các máy/thư mục).

---

## Bất biến được giữ nguyên

- Kinh tế & pacing: `simulatePacing` **`10/10 +0.0%`**, không đổi giá, `M(T)`, chi phí chuyển Era hay tuyển dân.
- Schema: **`v14 / fq_civilization v9`**, không bump, không migration mới.
- Manifest: đúng `5` quyền + `host_permissions`, `version: "1.0.0"`, chỉ đổi `version_name` → `"1.0.0-beta.2"`, không thêm `key`.
- Toàn bộ 65 sprite & SHA-256, `MapLightingOverlay`, `MapShadowsCanvas`, `MapAtmosphereOverlay`, shaders, hit-test không đổi.
- Không thêm dependency mới, không `eval`, giữ nguyên cả hai cơ chế kiểm cap.

---

## Checklist chủ dự án kiểm tay trên Chrome MV3 (`>= 116`)

1. Giải nén `release/focusquest-beta-1.0.0-beta.2.zip` vào một thư mục cố định và `Load unpacked` trên Chrome; mở **Cài đặt** kiểm tra footer hiển thị **`1.0.0-beta.2`**.
2. Kiểm tra luồng cập nhật từ `beta.1` → `beta.2`: **Export `.json`** trước, giải nén ghi đè đúng thư mục `beta.1`, bấm **Reload** ở `chrome://extensions`, xác nhận giữ nguyên Coins/Era/công trình/cài đặt đồ họa.
3. Chơi (hoặc dùng save mẫu) chuyển qua `CLASSICAL → MEDIEVAL → RENAISSANCE`, kiểm tra sprite, đèn đêm, animation lửa/nước/khói trên Era 5–6; mở `EraAdvanceModal` ở `RENAISSANCE` xác nhận chỉ hiện thông báo Thời đại Công Nghiệp sẽ có sau (không nút xác nhận, không hiện `58,000`).
4. Ở `RENAISSANCE`, mở DevTools SW thử gọi `ADVANCE_ERA` tới `INDUSTRIAL` xác nhận trả `ERA_NOT_AVAILABLE_YET` kèm `maxEra: 'RENAISSANCE'` và không trừ tiền.
5. Bấm **Copy diagnostics** xác nhận phiên bản `1.0.0-beta.2`, khối `graphics:` đủ thông số và **không** rò rỉ Allowlist/URL/tên profile.
