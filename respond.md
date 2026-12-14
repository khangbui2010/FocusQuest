PHASE 8.10 — Pre-QA final cleanup

> **Tóm tắt:** Hoàn tất toàn bộ chặng dọn dẹp, đối chiếu kiểm toán (`Chặng F`), chuẩn hóa tên lịch sử La Mã Classical (`Chặng J`), làm mới checklist Chrome QA (`Ca 1–18`, `Chặng G`), lập danh sách hạng mục còn mở (`docs/OPEN_ITEMS.md`) và đồng bộ toàn bộ tài liệu cốt lõi (`Chặng I`) trên nền code đã có sẵn `P6.12`, `P8.9`, `P8.8` và các phần `Chặng A–E, H` (**`0` thay đổi** kinh tế, sprite, vòng đời dân `P6.12`, Era 7–11, schema `v14 / civ v9`, hay logic phát nhạc).

---

## 1. Chặng 0 — Xác Nhận Hiện Trạng & Số Đo Thật Trên Đĩa

| Hạng mục kiểm chứng | Kết quả thực đo sau P8.10 | Chi tiết |
|---|---|---|
| **Mốc nền bắt buộc (`P6.12`, `P8.9`, `P8.8`)** | **Đầy đủ & Xác nhận trên đĩa** | `v14_p612LifecycleSchema.ts` (`BASE_VILLAGER_CAPACITY=1`, `DWELLING_CREW_REQUIRED=1`), `SettingsModal` subview Credits (`P8.9`), và `classicalStardewSpriteData.ts` + `BUILDING_PALETTE_V2` (`82` màu, `30` placeholders `MEDIEVAL:14 / RENAISSANCE:16`, `P8.8`) đều đã tích hợp sạch. |
| **Automated Tests (`npm test`)** | **`1,059 / 1,059 PASS` (`0 FAIL`)** | **`188`** tệp (`background: 40/264`, `core: 56/370`, `storage: 19/55`, `integration: 3/7`, `ui: 70/363`), gồm `1,055` `test(` tĩnh + `+4` vòng lặp tại `lifecycleRecovery.test.ts`. |
| **Typecheck & Lint (`npm run lint`)** | **`PASS` (`0` lỗi `tsc --noEmit`)** | Đã dọn import `ArrowRight` & biến `progressPercent` dư trong `src/ui/components/TimerView.tsx`. |
| **Production Build (`npm run clean && npm run build`)** | **`PASS` — `33` tệp / `2,169,604 B`** | **`ERA_ADVANCE_ENABLED = false`** mặc định; `0 B` dev code / `art_src/` / `exports/`. Build QA `VITE_ERA_ADVANCE=true npm run build` **`PASS`**. |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | **`EXIT 0` (`10/10` Era `+0.0%`)** | `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d` (`357d` tổng, **`RetireDip = 0%`** toàn bộ 10 chặng). |
| **Schema, i18n, ErrorCode & Manifest** | **`v14 / civ v9` · `1,442` khóa · `166` mã** | EN/VI parity `100%` (`1,442` khóa); `public/manifest.json` `version: "1.0.0"`, `minimum_chrome_version: "116"`. |

---

## 2. Xác Nhận Chặng A–E & H (Đã Cài Sẵn + Dọn Mã Dư)

- **Chặng A (Header gọn 2 hàng & Màu nhấn Era — `Header.tsx`, `eraAccent.ts`):** Đã có sẵn và giữ nguyên; `Header.tsx` (`data-testid="compact-header"`) bỏ `FOCUS QUEST`, bỏ nút đổi ngôn ngữ top-bar và bỏ `header.xpLabel` (riêng khóa `header.xpLabel` trong `en.ts`/`vi.ts` được giữ lại vì `StatsView.tsx:755,849` và `QuestView.tsx:207` đang dùng); `eraAccent.ts` cấp màu nhấn riêng cho Era 1–6 (Sáng/Tối) và tông trung tính cho Era 7–11 (`__tests__/ui/eraAccentP810.test.ts`).
- **Chặng B (Số Coins & XP đầy đủ tới 12 chữ số — `formatters.ts`):** Đã có sẵn; `formatCoins(amount, locale)` hiển thị đủ chữ số tới `999,999,999,999+` với dấu `,`/`.` theo ngôn ngữ và làm tròn half-up, tuyệt đối không viết tắt `K/M/B/T` (`__tests__/ui/headerAndCoinsP810.test.ts`).
- **Chặng C (Bỏ hoàn toàn gợi ý hiệu quả Casual — `TimerView.tsx`, `RewardHelpModal.tsx`):** Đã gỡ hộp `duration-efficiency-hint` và mẹo Casual khỏi `TimerView` & `RewardHelpModal`; trong đợt P8.10 này đã dọn thêm import `ArrowRight` (`line 12`) và biến `progressPercent` dư trong `TimerView.tsx` còn sót sau khi gỡ UI gợi ý.
- **Chặng D (Đồng bộ Phiên bản `SettingsModal`):** Đã có sẵn; `getExtensionVersion()` đọc động `chrome.runtime.getManifest()?.version` (fallback `'1.0.0'`) khớp `manifest.json` (`1.0.0`).
- **Chặng E (Đọc & Escape `track.attribution` nhiều dòng — `musicCatalog.ts`, `SettingsModal.tsx`):** Đã có sẵn; `sanitizeRemoteAttribution` (`musicCatalog.ts:182-197`) chuẩn hóa `\r\n/\r → \n`, loại ký tự điều khiển, giới hạn `500` ký tự, fallback khi thiếu; `SettingsModal.tsx` render bằng JSX `<p className="... whitespace-pre-line">{track.attribution}</p>` thoát HTML an toàn và kiểm `https:` qua `isValidHttpsUrl` (`__tests__/ui/settingsAttributionP810.test.ts`).
- **Chặng H (Khớp `400px` & Độ dài nhãn):** Đã rà bộ tên mới `Chặng J` (gồm `Gymnasium & Academy`, `Học viện và nhà tập`, `Bronze Tripod Brazier`, `Đỉnh đồng đốt lửa`) đảm bảo gói gọn trong popup `400×600px` và đưa vào checklist kiểm trực quan ở `Ca 3` (`docs/QA_ERA_ADVANCE.md`).

---

## 3. Chặng J — Đổi 12 Tên & Mô Tả Lịch Sử La Mã Classical (`CLASSICAL`)

Đã cập nhật đồng bộ **12 cặp tên EN/VI + mô tả lịch sử** trong `src/i18n/locales/{en,vi}.ts`, `src/core/civilization/buildingCatalog.ts`, `src/ui/components/civilization/spriteRegistry.ts`, `SpriteGallery.tsx`, `__tests__/ui/classicalStardewP88.test.ts`, `__tests__/core/buildingLights.test.ts`, và toàn bộ tài liệu liên quan:

| # | `lineId` | Tên Tiếng Anh (`en`) | Tên Tiếng Việt (`vi`) |
|---:|---|---|---|
| 1 | `line_provisions` | **Horreum** | **Kho thóc La Mã** |
| 2 | `line_dwelling` | **Insula** | **Nhà ở tập thể La Mã** |
| 3 | `line_wisdom` | **Library** | **Thư viện** |
| 4 | `line_hearth` | **Bronze Tripod Brazier** | **Đỉnh đồng đốt lửa** |
| 5 | `line_monument` | **Triumphal Column** | **Cột chiến thắng** |
| 6 | `line_survey` | **Pharos Lighthouse** | **Hải đăng Pharos** |
| 7 | `line_workshop` | **Officina** | **Xưởng gốm gạch La Mã** |
| 8 | `line_council` | **Curia** | **Viện nguyên lão** |
| 9 | `line_aqueduct` | **Roman Aqueduct** | **Cầu máng La Mã** |
| 10 | `line_guildhouse` | **Basilica** | **Bazilica** |
| 11 | `line_amphitheater` | **Amphitheatre** | **Đấu trường** |
| 12 | `line_academy` | **Gymnasium & Academy** | **Học viện và nhà tập** |

---

## 4. Chặng F — Kiểm Toán 5 Điểm Trước QA (Chỉ Kiểm Toán & Ghi Tài Liệu)

1. **Chống softlock `0` dân từ Stone → Renaissance (`BASE_VILLAGER_CAPACITY = 1`, `DWELLING_CREW_REQUIRED = 1`):**
   - `BASE_VILLAGER_CAPACITY = 1` (`src/core/civilization/constants.ts` & `villager.ts`) độc lập hoàn toàn với `line_dwelling`, kết hợp `DWELLING_CREW_REQUIRED = 1` cho đặt mới và mọi cấp nâng `line_dwelling` (`Lv.1–39`). Tài khoản có `0` dân ở bất kỳ Era 1–6 nào luôn tuyển được tối thiểu `1` dân Era hiện tại làm thợ xây/nâng `line_dwelling`, được khóa bởi `__tests__/core/zeroVillagerAntiSoftlockP810.test.ts` + `p612LifecycleAndAntiSoftlock.test.ts`.
2. **`advanceEra()` hoàn `100%` Inventory ngay cả khi `0` dân (Trích dẫn chính xác):**
   - Trong `src/background/civilizationCoordinator.ts` (`advanceEra()`, dòng **`2780–2928`**), giao dịch mở `executeCivilizationTransaction` (`2781`), tính `inventoryRefundCoins = calculateInventoryRefundCoins(civilization.inventory)` (`2846`) và `refundedItemCount = countInventoryUnitsTotal(civilization.inventory)` (`2847`), truyền vào `evaluateEraAdvance({ ..., inventoryRefundCoins })` (`2849–2861`), kiểm `fee_coins` trên `economy.focusCoins + inventoryRefundCoins` (`2874–2884`), và trả `{ nextCivilization: { ...advancedCiv, inventory: [] }, refundCoins: inventoryRefundCoins, deductCoins: evaluation.feeCoins, keysToRemove: [STORAGE_KEYS.BUILD_DRAFT] }` (`2902–2920`). Không hề có điều kiện chặn theo số dân sống cả trong `advanceEra()` lẫn `evaluateEraAdvance()` (`src/core/civilization/eraRules.ts:430–547`).
3. **Căn nguyên số liệu `Casual 1h/d (+371.5d, d993)` & `2h/d (+453.3d, d774)` ở `Modern → Futuristic` (`scripts/simulatePacing.ts:992`):**
   - Tại `scripts/simulatePacing.ts:992`, điều kiện `if (params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && params.strategy !== 'CASUAL_SUBOPTIMAL')` cho phép nhánh `CASUAL_SUBOPTIMAL` **bỏ qua toàn bộ bộ lọc hoàn vốn (`pb`) và cờ `savingPhase` (`coins >= feeTarget * 0.75 || ...`)**. Do đó bot Casual tiếp tục mua các nâng cấp đắt dần ở `MODERN` thay vì dừng lại tích tiền cho cổng **`218,000 C`** của `MODERN → FUTURISTIC`, tạo bước nhảy `+371.5d` (`1h/d`) và `+453.3d` (`2h/d`) trong khi `OPTIMAL_AGGRESSIVE` giữ chuẩn **`+70.0d (d272)`**. Đây là đặc tính của script mô phỏng, không ảnh hưởng logic game thật.
4. **Đối soát cổng `eraRules.ts` với toàn bộ tài liệu:**
   - `ERA_ADVANCE_FEE_DATA` (`src/core/civilization/eraRules.ts:69–131`: `1,550/420m`, `4,700/1,140m`, `10,400/2,340m`, `18,500/4,200m`, `32,000/6,780m`, `58,000/10,200m`, `92,500/14,820m`, `143,000/20,640m`, `218,000/27,720m`, `327,000/36,420m`) và `IMPLEMENTED_ERAS` (`141–148`: Era 1–6 `implemented: true`, Era 7–11 `false`) khớp **`10/10`** với `docs/design_pacing_v2.md`, `docs/design_era_4_6.md`, `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `docs/QA_ERA_ADVANCE.md`, và phần phí cổng của `docs/design_numbers.json` *(nhóm tóm tắt `unifiedModel` cũ trong `design_numbers.json` giữ nguyên để không làm gãy `designNumbersSync5c2c1c.test.ts`)*.
5. **Ghi nhận cách đếm Founder đã nghỉ hưu tại `src/core/civilization/villager.ts:614–615`:**
   - `paidForCost + (spec.founderCountsForCost && founderRole && isVillagerRole(founderRole) ? 1 : 0)` vẫn đếm cả Founder dù đã nghỉ hưu vào `n` khi tính giá tuyển dân Stone (`round(25 × 1.35^n)`). Giữ nguyên hành vi theo ràng buộc không đụng vòng đời dân ở `P8.10` và ghi nhận vào `docs/OPEN_ITEMS.md`.

---

## 5. Chặng G & I — Tài Liệu Mới, Đồng Bộ & Quy Ước `WORKFLOW.md`

- **Tạo mới:** `docs/OPEN_ITEMS.md` (liệt kê `30` placeholder `Medieval 14 / Renaissance 16` chờ `P8.3`, nền bản đồ + tile đường ray `64×64` chờ `P8.4`, QA Chrome `Ca 1–18` + bật `ERA_ADVANCE_ENABLED` ở `P9`, Era 7–11 ở `P10`, Windows Tauri ở `P11`, và 4 ghi nhận kiểm toán `Chặng F`).
- **Làm mới checklist QA:** `docs/QA_ERA_ADVANCE.md` (`Ca 1–18`, hộp chọn `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`, bổ sung tên Classical La Mã mới và kiểm tra tràn ngang `400px` với tên dài ở `Ca 3`).
- **Đồng bộ toàn repo:** `README.md`, `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md` (`[P8.10]`), `docs/test_inventory.md` (`188` tệp / `1,055` tĩnh / `1,059` runtime), `docs/ART_DIRECTION.md`, `docs/design_era_4_6.md`, và `docs/ERA_ASSET_PLAN.md`.
- **Quản lý báo cáo (`docs/WORKFLOW.md`):** Thư mục `docs/reports/` đang giữ đúng **`6` tệp** (`report_p6_12_lifecycle.md`, `report_p7_6_era6.md`, `report_p7_9d_rail.md`, `report_p8_6_bronze.md`, `report_p8_8_classical.md`, `report_p8_9_credits.md`) và `/respond.md` ở gốc giữ báo cáo mới nhất `P8.10`.

---

## 6. Việc Chủ Dự Án Kiểm Tay Trên Chrome Thật & Rủi Ro Còn Lại

1. **Checklist chạy tay (`docs/QA_ERA_ADVANCE.md` `Ca 1–18`):** Nạp bản `npm run clean && npm run build` kiểm `Ca 1` (`ERA_ADVANCE_ENABLED=false`) + `Ca 2–4` (Header 2 hàng, số `999,999,999,999`, nhãn Classical La Mã dài trên `400px`), rồi nạp `npm run clean && VITE_ERA_ADVANCE=true npm run build` kiểm `Ca 5–18` (chuyển Era 1–6, chặn `INDUSTRIAL`, vòng đời `P6.12`, không còn gợi ý Casual ở `TimerView`/`RewardHelpModal`, Đường ray `P7.9d`, `OVERFLOW` `P8.5–P8.8`, `v13→v14` migration, Credits/`attribution` nhiều dòng `<script>` & offline).
2. **Rủi ro không chặn:** `30` skin placeholder Medieval/Renaissance giữ dạng khung chữ cho tới `P8.3`; kiểm thử tự động hiện tại chạy bằng Node SSR + mock Chrome API nên vẫn cần lượt nghiệm thu thực tế trên Chrome Unpacked (`>= 116`) ở Phase 9 trước khi bật `ERA_ADVANCE_ENABLED = true`.
