# BÁO CÁO NGHIỆM THU MILESTONE 5C-3 — ERA ADVANCE READINESS (PHẦN B) & THIẾT KẾ / TRIỂN KHAI IRON AGE (PHẦN C)

> **Lưu ý sao lưu:** Báo cáo `5C-2c-3` trước đó (`17,644 B`) đã được sao lưu nguyên vẹn sang `respond_5c3_prev.md` (giữ nguyên toàn bộ `respond_5c2c3_prev.md` và mọi tệp `respond_*_prev.md` khác trong repo).
> **Trạng thái nghiệm thu trình duyệt:** **Chưa kiểm chứng trên Chrome thật** *(toàn bộ kết quả dưới đây được xác minh qua `tsc --noEmit`, `vite build`, kiểm toán gói `dist/` và `3` lượt chạy liên tiếp toàn bộ bộ kiểm thử `tsx --test` với `ERA_ADVANCE_ENABLED = false` mặc định ở bản production).*

---

## 1. Tóm tắt kết quả Milestone 5C-3

- **Công tắc phát hành (`ERA_ADVANCE_ENABLED`):** Mặc định vẫn giữ **`false`** trong `src/core/civilization/constants.ts`, `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`), `docs/design_numbers.json` và bản build `dist/`.
- **Phần B (Era Advance Readiness):** Hoàn thiện khóa build-time qua `VITE_ERA_ADVANCE`, ma trận kiểm thử cờ `false/true`, kiểm chứng nguyên tử đồng thời `advanceEra + placeBuilding` dưới `StorageMutex`, kiểm chứng kịch bản **"Đường lui"** khi tắt lại cờ trên save `BRONZE_AGE`/`IRON_AGE`, và ban hành bộ tài liệu `docs/QA_ERA_ADVANCE.md` + `docs/RELEASE_ERA_ADVANCE.md`.
- **Phần C (Iron Age Design & Implementation):** Hoàn thiện đặc tả (`docs/design_iron_age.md`), đồng bộ số liệu (`docs/design_numbers.json` & `scripts/simulateBronzeAge.ts`), triển khai **`10` công trình Iron Age**, **`3` vai trò dân làng Iron** (`metallurgist`, `broker`, `architect`), trần `CoinBonus = +350%`, `upgradeCap = 15`, điều kiện `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS`, **`5` thành tựu Iron Age** (tổng `18` trong `ALL_AWARDS_CATALOG`), bộ pixel sprite Iron (`ironSpriteData.ts`, `ironConstructionSpriteData.ts` + bộ lọc màu `hue-rotate(195deg)`, **0 PNG mới**), **`941` khóa EN/VI** parity 100%, **`149` mã lỗi**, và preset xem thử Web Preview (`iron_ready`, `iron_started`).
- **Bảo toàn tuyệt đối kinh tế & bất biến:** Không thay đổi bất kỳ hằng số đã chốt của Stone Age (`+150%`, `6` công trình) và Bronze Age (`+250%`, `10` công trình, `3` vai trò Bronze); giữ nguyên RewardEngine, Quest caps (`40C/ngày`, `150C/tuần`), Zero Passive Income, All-or-Nothing, `CURRENT_SCHEMA_VERSION = 7`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 2` và **0 quyền mới** trong `public/manifest.json`.

---

## 2. Kiểm toán (Audit)

### 2.1. Điểm đọc `ERA_ADVANCE_ENABLED` & hành vi khi `flag = false` vs `flag = true`

| Lớp / Thành phần | Vị trí đọc trong mã nguồn | Hành vi khi `flag = false` *(mặc định production)* | Hành vi khi `flag = true` *(QA / phát hành)* |
|---|---|---|---|
| **Build-time define** | `vite.config.ts:13-14` (`__FQ_ERA_ADVANCE_ENABLED__`) | `JSON.stringify(false)` khi không đặt `VITE_ERA_ADVANCE=true` | `JSON.stringify(true)` khi build với `VITE_ERA_ADVANCE=true` |
| **Core SSOT** | `src/core/civilization/constants.ts:51-68` (`resolveDefaultEraAdvanceEnabled`, `ERA_ADVANCE_ENABLED`) | Trả `false` trong bản build mặc định (`gt(){return!1}` trong `dist/`), đọc `process.env.VITE_ERA_ADVANCE === 'true'` trên Node | Trả `true` ở cả bundle trình duyệt lẫn Node nếu env bật `true` |
| **Background Coordinator** | `src/background/civilizationCoordinator.ts:102, 129-133, 1519, 1540` (`isEraAdvanceEnabled`, `getEraAdvanceStatus`, `advanceEra`) | `GET_ERA_ADVANCE_STATUS` trả `enabled: false` cùng checklist tiến độ đầy đủ; mọi lệnh `ADVANCE_ERA` ném lỗi có cấu trúc `ERA_ADVANCE_DISABLED` trước khi đụng storage | Cho phép `ADVANCE_ERA` kiểm tra đủ điều kiện, trừ `feeCoins` IEEE-754 và ghi nguyên tử |
| **UI (`EraAdvanceModal` & Header)** | `src/ui/components/civilization/EraAdvanceModal.tsx:378-383, 505-506` | Nút bấm khóa với nhãn `disabledBtn`, hiển thị banner cảnh báo `disabledNoticeTitle`/`disabledNoticeBody` (`ERA_ADVANCE_DISABLED`), nhưng vẫn hiển thị đầy đủ checklist tiến độ | Mở khóa nút xác nhận Bước 1 khi `eligible === true`, hỗ trợ xác nhận 2 lớp vĩnh viễn + hiệu ứng `.fq-era-celebrate` |
| **Web Simulator** | `src/ui/services/extensionClient.ts:86, 510-525, 3260-3280` (`isMockEraAdvanceEnabled`) | Mặc định `ERA_ADVANCE_ENABLED` (`false`) trừ khi test gọi `setMockEraAdvanceEnabledForTest(true)` hoặc dev server bật override | Đồng bộ 100% logic kiểm tra điều kiện, `ERA_ADVANCE_DISABLED`, trừ Coins và nâng Era |
| **Dev Tools (Dev Server Only)** | `src/dev/DevGodModePanel.tsx`, `src/dev/devSimulatorPlugin.ts`, `src/dev/devBackgroundService.ts` | Bị loại bỏ **100%** khỏi bản build production `dist/` (`0` byte, `0` chuỗi `DEV_GOD_MODE` / `DEV_*`); khi chạy `npm run dev` có thêm công tắc thử `Preview Era Switch` | Chỉ phục vụ xem thử cục bộ ở `vite` dev server |

### 2.2. Điểm đọc `civilization.era` & An toàn Giao dịch / Rollback ("Đường lui")

- **Storage & Migration (`src/storage/migrations/v4_villagersSchema.ts:188`, `storageManager.ts`):** Khi đọc/migrate save từ `v1..v7`, trường `era` hợp lệ (`STONE_AGE` | `BRONZE_AGE` | `IRON_AGE` | ...) luôn được bảo toàn nguyên vẹn; không bao giờ tự động hạ Era người chơi.
- **Background (`civilizationCoordinator.ts:142, 247, 283, 447, 662, 709, 1133, 1234, 1505-1652`, `awardsCoordinator.ts:61`):**
  - Toàn bộ thao tác `PLACE_BUILDING`, `UPGRADE_BUILDING`, `RECRUIT_VILLAGER`, `RECRUIT_BRONZE_VILLAGER`, `RECRUIT_IRON_VILLAGER`, `ADVANCE_ERA` chạy nối tiếp trong `StorageMutex` qua `executeCivilizationTransaction`.
  - Riêng `advanceEra` đặt `skipAwardsEvaluation: true` để **chỉ ghi đúng 2 khóa `['fq_civilization', 'fq_economy']`** kèm rollback compensation nếu ghi storage thất bại, không làm sai lệch `fq_daily_stats`, `fq_quests`, hay `fq_awards`.
- **UI & Simulator (`Header.tsx`, `CivilizationHeader.tsx`, `BuildingCatalogPanel.tsx`, `BuildingDetailsModal.tsx`, `CivilizationScreen.tsx`, `FocusSceneArea.tsx`, `AwardsView.tsx`, `extensionClient.ts`):**
  - Tab Catalog (`STONE_AGE` / `BRONZE_AGE` / `IRON_AGE`) lọc nghiêm ngặt theo các Era đã đạt; công trình Iron Age và 5 thành tựu Iron Age được ẩn hoàn toàn khi người chơi chưa lên `IRON_AGE`.
  - **Đường lui ("Rollback Safety"):** Khi tắt `ERA_ADVANCE_ENABLED = false` trên một save đã ở `BRONZE_AGE` hoặc `IRON_AGE`, popup và service worker không crash, toàn bộ công trình, dân làng, tab Catalog, skin công cụ, trần `CoinBonus`, cấp công trình và thành tựu đã mở **vẫn hoạt động bình thường** — hệ thống chỉ chặn thao tác lên Era tiếp theo (`ERA_ADVANCE_DISABLED`).
- **Quyền `public/manifest.json`:** Giữ nguyên đúng 5 quyền cũ `["storage", "alarms", "notifications", "declarativeNetRequest", "offscreen"]`, không thêm bất kỳ quyền mới nào.

---

## 3. Chi tiết triển khai Phần B — Era Advance Readiness

1. **Cơ chế cờ build-time an toàn:** `vite.config.ts` định nghĩa `'__FQ_ERA_ADVANCE_ENABLED__': JSON.stringify(process.env.VITE_ERA_ADVANCE === 'true')`, còn `resolveDefaultEraAdvanceEnabled()` trong `src/core/civilization/constants.ts` đọc biến toàn cục này (hoặc `process.env.VITE_ERA_ADVANCE === 'true'` trên Node). Bản build mặc định `npm run build` khóa cứng trả về `false` (`function gt(){return!1}` trong `dist/`).
2. **Kiểm định ma trận cờ & Race Condition (`__tests__/background/eraAdvanceHardening5c3.test.ts`, `__tests__/ui/eraAdvanceReadiness5c3.test.ts`):**
   - Kiểm chứng cả hai nhánh `false` và `true` trên cả `CivilizationCoordinator` lẫn `extensionClient` simulator (`5C-3 B2`).
   - Kiểm chứng `Promise.all([coordinator.advanceEra(...), coordinator.placeBuilding(...)])` được tuần tự hóa chuẩn xác qua `StorageMutex`, không xảy ra double-spend Coins hay ghi đè trạng thái (`5C-3 B3`).
   - Kiểm chứng migration `v1 → v7` với dữ liệu cũ kết hợp đọc `bronzeVillagers` trong `awardsEngine` không lỗi (`5C-3 B3`).
   - Kiểm chứng kịch bản **"Đường lui"** cả ở backend lẫn UI (`BuildingCatalogPanel` giữ nguyên tab Era đã mở, `EraAdvanceModal` chặn an toàn khi tắt cờ) (`5C-3 B4`).
3. **Tài liệu vận hành phát hành:**
   - `docs/QA_ERA_ADVANCE.md`: Checklist QA thủ công trên Chrome thật (`400px` popup, MV3 SW reload, kịch bản Stone → Bronze và Bronze → Iron với `VITE_ERA_ADVANCE=true npm run build`).
   - `docs/RELEASE_ERA_ADVANCE.md`: Quy trình bật phát hành và kế hoạch rollback khẩn cấp không làm hỏng save người chơi.

---

## 4. Chi tiết triển khai Phần C — Thiết kế & Triển khai Iron Age

### 4.1. Đặc tả & Mô phỏng Cân bằng (`docs/design_iron_age.md`, `docs/design_numbers.json`, `scripts/simulateBronzeAge.ts`)

- **Đóng gói bản đồ 3 kỷ nguyên (`GridMap`):** Tổng `51` công trình tối đa (`17` Stone `63` ô + `17` Bronze `108` ô + `17` Iron `118` ô = **`289` ô**). Kiểm chứng thực nghiệm qua `GridMap.canPlaceBuilding` cho thấy mở đất `k = 16` (`320` ô, đệm `9.69%`) và `k = 17` (`336` ô, đệm `13.99%`) xếp gọn đủ chỗ đi lại cho tối đa `31` dân làng.
- **Mô phỏng cân bằng (`npx tsx scripts/simulateBronzeAge.ts`):** Người chơi chuẩn `2h/ngày [60m×2]` đạt mốc lên Iron Age ở ngày `68` (lối vào `Lv.37, +235%`) và hoàn tất 100% Iron Age (`Lv.15` toàn bộ công trình kinh tế + `10` dân Iron, `Lv.50`, `+337% CoinBonus`) sau **`+58 ngày`** (tổng `126` ngày từ Ngày 1), không gây lạm phát Coins.

### 4.2. Catalog 10 Công trình & 3 Vai trò Dân làng Iron Age

- **`10` công trình Iron Age (`IRON_AGE_BUILDING_DEFINITIONS`, `buildingCatalog.ts`, `jobs.ts`):**
  - *Decorative (`0` CoinBonus):* `iron_aqueduct` (`3×2`, giới hạn `2`), `iron_milestone_arch` (`2×2`, giới hạn `2`).
  - *Focus Support:* `iron_hall` (`4×2`, giới hạn `1`, `Lv.1..5`, mở `2×level` = tối đa `10` suất dân Iron), `iron_chronicle_archive` (`3×2`, giới hạn `1`, mở thẻ Iron Mastery trong `StatsView`), `iron_senate` (`4×3`, giới hạn `1`, mở preset tập trung `60m` & `90m` tại `DurationPresetChips`/`TimerView`).
  - *Economy Effect (`Lv.1..15`, `upgradeCostMultiplier = 1.19`, giới hạn `2`/loại):* `iron_watermill` (`2×3`, `+0.4%/cấp`), `iron_quarry` (`3×3`, `+0.4%/cấp`), `iron_canal_wharf` (`3×2`, `+0.5%/cấp`), `iron_foundry` (`3×2`, `+0.5%/cấp`), `iron_guildhouse` (`3×3`, `+0.6%/cấp`). Tổng catalog toàn game = **`26` định nghĩa công trình**.
- **`3` vai trò dân làng Iron (`ironVillagers?: readonly IronVillager[]`, `villager.ts`, `villagerBuffs.ts`):**
  - Tuyển tại `iron_hall`, công thức giá `Math.round(200 × 1.20^n)` (`n = 0..9`, tổng gốc `5,193C`, sau `-20%` Metallurgist là `4,155C`), trần `IRON_VILLAGER_MAX_PER_ROLE = 4`, tổng trần dân số toàn làng = **`31`** (`10` Stone + `1` Founder + `10` Bronze + `10` Iron).
  - **`metallurgist` (Thợ luyện kim):** `-5%` chi phí Coins `RECRUIT_VILLAGER` mỗi người (tối đa **`-20%`**, sàn `>= 1 Coin`) cho cả 3 kỷ nguyên; không chồng lấn `Smith`/`Elder`/`Woodworker`.
  - **`broker` (Người môi giới):** `+5%` `CoinBonus` mỗi người (tối đa **`+20%`**) + hiệp đồng **`Iron Guild +10%`** khi đủ 3 vai trò Iron (chỉ nhân Coins, 0 tác động lên XP/Quests).
  - **`architect` (Kiến trúc sư):** `-5%` thời gian job mở rộng đất (`expand`) mỗi người (tối đa **`-20%`**, sàn `60s`); tách biệt hoàn toàn với `Mason` (`place/upgrade`) và `Woodworker` (chi phí Coins `expand`).
- **Luật Era & Trần `CoinBonus` (`eraRules.ts`, `villagerBuffs.ts`):**
  - `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS`: `feeCoins = 2,000`, `minPlayerLevel = 27`, `minTotalFocusMinutes = 3,600`, `minLandExpansions = 8`, đủ 10 công trình Bronze (`1/5/10`), đủ 6 vai trò Stone+Bronze.
  - `ERA_LEVEL_RULES.IRON_AGE = { upgradeCap: 15, entryFloor: 1, provisional: false }`; Stone giữ trần `Lv.5`, Bronze giữ trần `Lv.10`.
  - Trần `CoinBonus` theo Era: `+150%` (Stone) / `+250%` (Bronze) / **`+350%` (Iron)**.

### 4.3. Awards, Assets Pixel, UI, i18n & Dev Tools

- **Iron Age Awards (`awardsCatalog.ts`):** Bổ sung **`5` thành tựu Iron Age** (`iron_pioneer`, `iron_hall_architect`, `iron_guild`, `iron_senate`, `iron_master` → tổng **`18`** thành tựu trong `ALL_AWARDS_CATALOG`), vẫn tuân thủ **`0` Coins / `0` XP / `0` buff thụ động**, ẩn hoàn toàn trước khi đạt `IRON_AGE`.
- **Pixel Assets (0 PNG nhị phân mới):** Bổ sung `ironSpriteData.ts` (`10` công trình) & `ironConstructionSpriteData.ts` (`40` ma trận 4 giai đoạn thi công), đăng ký qua `spriteRegistry.ts` (`getIronBuildingSprite`, `getIronConstructionSprite`, `IRON_VILLAGER_ROLES`), và tái sử dụng sheet dân làng hiện có kèm CSS `hue-rotate(195deg)` trong `VillagerSprite.tsx`.
- **UI, Simulator, i18n & Error Codes:** Nâng `EN_MESSAGES`/`VI_MESSAGES` lên **`941 / 941` khóa** parity 100% và `ALL_KNOWN_ERROR_CODES` lên **`149` mã lỗi** (bổ sung 5 mã `CIV_NO_IRON_HALL`, `CIV_IRON_VILLAGER_ERA_LOCKED`, `CIV_IRON_VILLAGER_CAPACITY_REACHED`, `CIV_IRON_VILLAGER_ROLE_CAP_REACHED`, `CIV_IRON_HALL_HAS_VILLAGERS`); cập nhật đồng bộ `BuildingCatalogPanel`, `BuildingDetailsModal`, `LandExpansionModal`, `DurationPresetChips`, `StatsView`, `RewardHelpModal`, `EraAdvanceModal`, `extensionClient.ts`, và thêm preset `iron_ready` + `iron_started` trong `src/dev/` (cô lập dev-only).

---

## 5. Kết quả kiểm định thực tế & Đồng bộ tài liệu

1. **Typecheck / Lint (`npm run lint` — `tsc --noEmit`):** **PASS (`0` lỗi)**.
2. **Production Build & Kiểm toán gói `dist/` (`npm run clean && npm run build`):**
   - **PASS** — `34` tệp, tổng **`1,514,362 B`** (`dist/background.js`: `136,935 B`, `dist/assets/popup-*.js`: `759,279 B`, `dist/assets/dateUtils-*.js`: `321,355 B`, `dist/assets/translator-*.js`: `123,793 B`, `dist/assets/popup-*.css`: `126,238 B`, `dist/blocked.js`: `1,321 B`, `dist/offscreen.js`: `3,878 B`).
   - Kiểm tra trực tiếp trong `dist/`: **`0`** dấu vết `src/dev`, `DEV_GOD_MODE`, `GOD MODE`, `jsxDEV`, `validateDOMNesting`, `import.meta.env`, **`0`** tệp âm thanh; `ERA_ADVANCE_ENABLED` biên dịch thành `false` (`function gt(){return!1}`); `dist/manifest.json` giữ nguyên 5 quyền cũ.
3. **Toàn bộ Test Suite (`npm test` — chạy `3` lượt liên tiếp, `0` lỗi):**
   - **Lượt 1:** **`843 / 843` PASS** (`0` fail, `0` skipped, `0` cancelled) · `136` tệp · `duration_ms = 41380.985751` (`~41.38s`).
   - **Lượt 2:** **`843 / 843` PASS** (`0` fail, `0` skipped, `0` cancelled) · `136` tệp · `duration_ms = 41154.852121` (`~41.15s`).
   - **Lượt 3:** **`843 / 843` PASS** (`0` fail, `0` skipped, `0` cancelled) · `136` tệp · `duration_ms = 40723.111355` (`~40.72s`).
   - *5 tệp test mới của `5C-3` (`+15` test):* `eraAdvanceHardening5c3.test.ts` (`5`), `ironAgeCoordinator5c3.test.ts` (`2`), `ironAgeCore5c3.test.ts` (`3`), `eraAdvanceReadiness5c3.test.ts` (`2`), `ironAgeUi5c3.test.ts` (`3`) — kèm cập nhật đồng bộ `10` tệp test hiện có (`0` xóa test cũ).
4. **Kiểm tra AI Studio Build & Lint (`compile_applet` + `lint_applet`):** Đã xác nhận xanh trước khi hoàn tất bàn giao.
5. **Tài liệu đã đồng bộ:** `PRODUCT_SPEC.md` (`1.18.0-synced`), `ARCHITECTURE.md` (`1.23.0`), `PROJECT_STATUS.md`, `README.md`, `docs/test_inventory.md`, `docs/design_iron_age.md`, `docs/design_numbers.json`, `docs/QA_ERA_ADVANCE.md`, `docs/RELEASE_ERA_ADVANCE.md`, và `respond.md` (giữ nguyên `respond_5c3_prev.md`, `respond_5c2c3_prev.md` và mọi `respond_*_prev.md`).

---

## 6. Trạng thái bàn giao

- **Chưa kiểm chứng trên Chrome thật** (mọi tính năng từ `Stage 5C-1` đến `Milestone 5C-3` mới kiểm chứng trên Node.js, React SSR, Web Simulator và kiểm toán bundle `dist/`; khi cần QA trên Chrome thật vui lòng làm theo `docs/QA_ERA_ADVANCE.md`).
- **DỪNG CHỜ DUYỆT Milestone 5C-3.**
