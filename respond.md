# BÁO CÁO NGHIỆM THU — MILESTONE ERA-3 (HƯỚNG A): HIỆN THỰC HÓA CÔNG TRÌNH THỐNG NHẤT, ĐA HIỆU ỨNG & CHUYỂN ERA MỚI

> **TRẠNG THÁI BẮT BUỘC:** **HOÀN TẤT TOÀN BỘ CHẶNG 1–3 (`ERA-3a`, `ERA-3b`, `ERA-3c`) THEO HƯỚNG A — `ERA_ADVANCE_ENABLED = false` MẶC ĐỊNH — CHƯA KIỂM CHỨNG TRÊN CHROME THẬT — DỪNG CHỜ DUYỆT.**
> - **Kiểm định cuối:** `npm run lint` (`tsc --noEmit`) = **`0` lỗi** · `npm test` = **`864 / 864 PASS`** trên **`140` tệp** (`860` tĩnh + `4` ca vòng lặp `lifecycleRecovery`) qua **`3/3` lượt liên tiếp (`0` fail, `0` skipped)** · `npm run clean && npm run build` (`ERA_ADVANCE=false`) = **PASS** (**`34` tệp / `1,591,946 B`**, `0` mã `GOD MODE`/`jsxDEV`, `0` audio) · `VITE_ERA_ADVANCE=true npm run build` = **PASS**.
> - **Bất biến được bảo toàn 100%:** Focus Countdown `1.5C / 5XP`, Stopwatch `1.0C / 3XP`, Zero Passive Income, All-or-Nothing, Quest Pool `40C·100XP` / `150C·370XP`, `18` Awards (`0C/0XP`), `ERA_ADVANCE_ENABLED = false` mặc định, `0` quyền `public/manifest.json` mới, `0` `localStorage` cho dữ liệu game, `0` kết nối mạng mới.

---

## 1. XÁC NHẬN MÔ PHỎNG HƯỚNG A (`scripts/simulateEra2.ts`)

Thực thi đầy đủ chốt **Hướng A** (`line_provisions = 4 / 4 / 4`, bỏ hoàn toàn `slotCostMult ×4/×10`, tổng bản đồ **`21` công trình / `96` ô**, `PLACE_GROSS = 914C`, `UPGRADE_GROSS = 19,467C`, **`ALL_GROSS = 20,381C`**) giữ nguyên phí chuyển Era (`Stone→Bronze 2,200C + 480m`, `Bronze→Iron 12,000C + 2,100m`):

### 1.1. Điều kiện `(i)` — `COIN_BONUS` thô `line_provisions` vs trần Era đầy đủ
| Era | Giới hạn (`4/4/4`) | Thô tối đa `line_provisions` | Trần Era đầy đủ (`+150/+250/+350%`) | Chênh lệch vs trần | Xử lý trong code & UI |
|---|---:|---:|---:|---|---|
| **Stone** | `4` | **`+142.0%`** | `+150.0%` | **`-5.3%`** | Đạt dưới trần (`+5%` Founder = `+147%`) |
| **Bronze** | `4` | **`+298.0%`** | `+250.0%` | **`+19.2%`** | Chấp nhận dư địa; kẹp tại `+250%` + UI cảnh báo kẹp trần `O4` |
| **Iron** | `4` | **`+464.0%`** | `+350.0%` | **`+32.6%`** | Chấp nhận dư địa; kẹp tại `+350%` + UI cảnh báo kẹp trần `O4` |

### 1.2. Điều kiện `(ii)` — Nhịp `B1` (`1h / 2h / 4h/ngày`)
| Hồ sơ | `NO_INVEST` (`S→B` / `B→I`) | `OPTIMAL` (`S→B` / `B→I`) | Chênh tốc độ (`>= 20%`) | Ghi chú |
|---|---|---|---|---|
| **`1h/ngày`** (`[60]`) | `d13` (`780m`) / `d78` (`dur=65d`) | `d10` (`600m`) / `d40` (`dur=30d`, `BALANCED`, `max d73`) | **`23.1%` / `53.8%` — PASS** | Đạt ngưỡng `>= 20%` |
| **`2h/ngày`** (`[60,60]`) | `d7` (`840m`) / `d45` (`dur=38d`) | **`d5`** (`600m`, `BALANCED`) / **`d21`** (`dur=15d`, `PAYBACK_GREEDY`, `max d39`) | **`28.6%` / `60.5%` — PASS** | **Đạt chính xác `d5 vs d7` Stone→Bronze!** Không cần đổi phí |
| **`4h/ngày`** (`[60×4]`) | `d4` (`3.75d`) / `d25` (`dur=21d`) | `d3` (`660m`) / `d11` (`dur=8d`, `max d20`) | **`25.0%` / `61.9%` — PASS** | Đạt ngưỡng `>= 20%` |

- **B2 Anti-Skip (`5m/10m/15m/25m` + Real Quests / Worst-Case):** Không thể nhảy cóc sớm hơn `480m` (Stone→Bronze) hay `2,100m` (Bronze→Iron).

---

## 2. TỔNG HỢP TRIỂN KHAI 3 CHẶNG CODE (`ERA-3a` → `ERA-3b` → `ERA-3c`)

### 2.1. Chặng 1 (`ERA-3a`): Dữ liệu Dòng Thống nhất, Helper Đa Era & Migration `v7 → v8`
- **10 Dòng công trình & Thiết kế Đa Era (`src/core/civilization/buildingCatalog.ts`, `buildingTypes.ts`, `constants.ts`):**
  - Hợp nhất thành `line_provisions..line_guildhouse` với footprint cố định theo Stone (`2×2, 3×3, 2×2, 1×1, 1×1, 2×3, 3×2, 4×3, 3×2, 3×3`), `lim` Hướng A (`4/4/4` cho `line_provisions`, bỏ hẳn `slotCostMult`), `maxLv`, `placeJob`, và đủ `18/18` đường cong hiệu ứng kích hoạt ngay từ `Lv.1`.
  - Mô tả từng dòng bằng danh sách dải theo Era (`EraBandSpec`: `era`, `bandStartLevel`, `bandMaxLevel`, `upgradeCostMultiplier`, `effects`), kèm các helper nhận tham số **`(bandEra, levelInBand)`** để mở rộng lên Era thứ 4..11 (`> 100` cấp) chỉ bằng thêm dữ liệu dải mới mà không hardcode 1 hàm mũ toàn cục.
- **12 Làn, Trần Kết hợp `O4`, Sàn `60s` & `4→5→6` Slot Job (`civilizationBonusHelper.ts`, `villagerBuffs.ts`, `jobs.ts`, `civilizationCoordinator.ts`):**
  - Thực thi đủ `RECRUIT_COST_DISCOUNT` (`20%/35%`), `LAND_COST_DISCOUNT` (`25%/45%`), `BUILD_COST_DISCOUNT` (`20%/35%`), `UPGRADE_COST_DISCOUNT` (`25%/45%`), `IRON_HEAVY_UPGRADE_DISCOUNT` (`10%/50%` chỉ ở nâng cấp `Lv.11..15`), `BUILD/UPGRADE/EXPAND_TIME_REDUCTION` (`25%/40%`, đẩy lên `50%` ở Iron khi có `ALL_JOB_TIME_REDUCTION -15%`), giữ nghiêm **`MIN_CONSTRUCTION_DURATION_SECONDS = 60s`** (trừ `line_hearth` `place = 0s`), và mở khóa động `ACTIVE_JOB_SLOTS` từ `4 → 5 (line_council Lv.1) → 6 (Lv.2)`.
- **Định dạng số lớn `K / M / B` (`src/core/utils/numberFormat.ts`):** Bổ sung `formatCompactNumber` & `formatCompactCoins` áp dụng cho ngưỡng `>= 10,000` (giữ nguyên IEEE-754 trong storage/lõi) và đồng bộ trên toàn bộ UI hiển thị Coins/giá.
- **Migration `v7 → v8` (`src/storage/migrations/v8_unifiedBuildingsSchema.ts`, `CURRENT_SCHEMA_VERSION = 8`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 3`):** Tự động hợp nhất công trình cũ (`foraging_post + food_cache → line_provisions`, `study_cave + bronze_longhouse + iron_hall → line_dwelling`, v.v.), di dời va chạm footprint (`4×2 → 3×3`), cắt tối đa `4` căn `line_provisions` và hoàn **100%** Coins phần cắt giảm/dòng bỏ, an toàn lũy đẳng với save rỗng/Stone/Bronze/Iron/hỏng.

### 2.2. Chặng 2 (`ERA-3b`): UI Đa Hiệu ứng, Cảnh báo Kẹp trần `O4`, `SkinBand` & `spriteRegistry.ts`
- **Huy hiệu & Cảnh báo Kẹp trần (`BuildingCatalogPanel.tsx`, `BuildingDetailsModal.tsx`, `CivilizationHeader.tsx`, `RewardHelpModal.tsx`):** Hiển thị `*Primary` / `Secondary` cho mọi hiệu ứng của 10 dòng, hiển thị dấu trừ giảm giá/thời gian chuẩn xác, và hiển thị badge/cảnh báo rõ khi tổng hiệu ứng vượt trần làn công trình hoặc trần kết hợp `O4` (bao gồm phần dư địa `+19% / +33%` của `line_provisions` ở Bronze/Iron).
- **SkinBand & Đồng bộ toàn cục (`spriteRegistry.ts`, `MapGridView.tsx`, `FocusSceneArea.tsx`, `StatsView.tsx`, `ClearingChunkModal.tsx`, `SpriteGallery.tsx`):**
  - Cập nhật `StatsView` & `focusStatUnlock.ts` mở khóa theo `line_wisdom` (`Lv.1 / Lv.6 / Lv.11`); đồng bộ preset sâu theo `line_dwelling` / `line_council`; `FocusSceneArea` & `MapGridView` dùng `getBuildingSpriteForLine(lineId, level)` đổi skin đúng theo `SkinBand` (`Lv.1–5` / `6–10` / `11–15`).
  - `BuildingDetailsModal` có tab xem trước 3 `SkinBand`; `ClearingChunkModal`, `Header`, `BuildingCatalogPanel`, `BuildingDetailsModal`, `EraAdvanceModal`, `LandExpansionModal` dùng `formatCompactCoins` (`K/M/B`).

### 2.3. Chặng 3 (`ERA-3c`): Luật Chuyển Era Giản lược `2` Điều Kiện, Dev Tools, QA Docs & Kiểm toán Test
- **Chuyển Era 2 điều kiện (`eraRules.ts`, `EraAdvanceModal.tsx`, `AwardsEngine`, `devStateHelpers.ts`):**
  - `STONE_TO_BRONZE_ADVANCE_REQUIREMENTS`: **`2,200 Coins + 480 phút tập trung`** (`buildingRequirements = []`, `villagerRequirements = []`, `entryFloor = 1`).
  - `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS`: **`12,000 Coins + 2,100 phút tập trung`** (`entryFloor = 1`).
  - Giữ nguyên Phương án A (`A_preserve_actual_level`), bảo toàn "Đường lui" khi `ERA_ADVANCE_ENABLED = false`, và cập nhật `src/dev/devStateHelpers.ts` (`era_ready`, `bronze_started`) sang bộ 10 dòng thống nhất.
- **Bản địa hóa (`src/i18n/locales/{en,vi}.ts`):** **`1,047`** khóa EN/VI đạt parity 100% (`i18nStaticGuard.test.ts` PASS), giữ nguyên `149` `ErrorCode`s (`errorCodesAndTranslator.test.ts` PASS).

---

## 3. ĐIỂM GHÉP SPRITE CHỜ VẼ (`12` SLOT TRONG `PLACEHOLDER_BUILDING_SKINS`)

Mọi slot dưới đây được gom vào `UNIFIED_LINE_SPRITE_BANDS` / `PLACEHOLDER_BUILDING_SKINS` trong [`src/ui/components/civilization/spriteRegistry.ts`](./src/ui/components/civilization/spriteRegistry.ts) với fallback tạm khớp **1:1 footprint** (`0` bịa asset, `reusedTiles: []`). Khi có pixel art thật của chủ dự án/Claude, chỉ cần thay `spriteId` tương ứng và đổi `isPlaceholder: false`:

| # | `slotKey` | `lineId` | Band (`Lv`) | Kích thước (`px` · footprint) | Tên dự kiến (`VI` / `EN`) | `fallbackSpriteId` hiện tại |
|---:|---|---|---|---|---|---|
| 1 | `line_provisions:STONE` | `line_provisions` | Stone (`Lv.1–5`) | `32×32` (`2×2`) | **Kho Lương Sàn** / *Stilt Granary* | `stone_age_foraging_post` |
| 2 | `line_provisions:BRONZE` | `line_provisions` | Bronze (`Lv.6–10`) | `32×32` (`2×2`) | **Kho Ngũ Cốc Đồng** / *Bronze Granary* | `bronze_market_stall` |
| 3 | `line_provisions:IRON` | `line_provisions` | Iron (`Lv.11–15`) | `32×32` (`2×2`) | **Xưởng Tiếp Tế Sắt** / *Iron Supply Depot* | `iron_milestone_arch` |
| 4 | `line_dwelling:BRONZE` | `line_dwelling` | Bronze (`Lv.6–10`) | `48×48` (`3×3`) | **Nhà Dài Gạch** / *Mudbrick Longhouse* | `bronze_irrigated_field` |
| 5 | `line_dwelling:IRON` | `line_dwelling` | Iron (`Lv.11–15`) | `48×48` (`3×3`) | **Đại Sảnh Sắt** / *Iron Great Hall* | `iron_quarry` |
| 6 | `line_wisdom:BRONZE` | `line_wisdom` | Bronze (`Lv.6–10`) | `32×32` (`2×2`) | **Phòng Hiền Giả** / *Bronze Scholar's Chamber* | `bronze_apiary` |
| 7 | `line_wisdom:IRON` | `line_wisdom` | Iron (`Lv.11–15`) | `32×32` (`2×2`) | **Kho Biên Niên Sử** / *Iron Chronicle Archive* | `iron_milestone_arch` |
| 8 | `line_hearth:BRONZE` | `line_hearth` | Bronze (`Lv.6–10`) | `16×16` (`1×1`) | **Lò Rèn Đồng** / *Bronze Kiln* | `stone_age_campfire` |
| 9 | `line_hearth:IRON` | `line_hearth` | Iron (`Lv.11–15`) | `16×16` (`1×1`) | **Lò Luyện Kim Sắt** / *Iron Smelter* | `stone_age_campfire` |
| 10 | `line_monument:BRONZE` | `line_monument` | Bronze (`Lv.6–10`) | `16×16` (`1×1`) | **Bia Đồng** / *Bronze Stele* | `stone_age_totem` |
| 11 | `line_monument:IRON` | `line_monument` | Iron (`Lv.11–15`) | `16×16` (`1×1`) | **Trụ Mốc Sắt** / *Iron Milestone Pillar* | `stone_age_totem` |
| 12 | `line_survey:IRON` | `line_survey` | Iron (`Lv.6–10`) | `32×48` (`2×3`) | **Sở Địa Bạ Sắt** / *Iron Registry Hall* | `iron_watermill` |

*(Ghi chú: 11 slot còn lại gồm `4` Stone `study_cave/elder_hut/campfire/totem`, `3` Bronze `scribe_hall/craft_workshop/town_hall`, và `4` Iron `foundry/senate/aqueduct/guildhouse` đều tái sử dụng `isPlaceholder: false` khớp 100% footprint.)*

---

## 4. PHÂN LOẠI KIỂM THỬ (`(a)/(b)/(c)`), LINT, BUILD & XOAY VÒNG TÀI LIỆU

### 4.1. Kết quả kiểm toán test (`847 → 864` PASS)
- **Test mới bổ sung (`+17` ca, `3` tệp mới):**
  - `__tests__/core/unifiedLinesEra3a.test.ts` (`6` ca): 10 dòng Hướng A (`4/4/4`, không `slotCostMult`), `ALL_GROSS = 20,381C`, `O4` sub-cap & `IRON_HEAVY >= Lv.11`, sàn `60s`, slot job `4→5→6`, helper `(bandEra, levelInBand)` và `formatCompactCoins`.
  - `__tests__/storage/v8Migration.test.ts` (`7` ca): đầy đủ nhánh Stone/Bronze/Iron/rỗng/hỏng/trên `4` provisions/di dời va chạm footprint `4×2→3×3` & lũy đẳng.
  - `__tests__/ui/era3bUnifiedUi.test.ts` (`4` ca): Primary/Secondary pills, cảnh báo kẹp trần `O4`, 3 tab `SkinBand`, `K/M/B`, dịch chuyển sprite `FocusSceneArea` qua Stone/Bronze/Iron.
- **Nhóm `(b)` Hồi quy thật:** **`0` ca**.
- **Nhóm `(a)` Cập nhật test cũ do thay đổi hợp lệ của `ERA-3` (ghi đầy đủ vào `docs/ERA3_PROGRESS.md`):**
  - `awardsIntegration.test.ts`, `awardsEngine.test.ts`, `eraAdvanceUi5c2a.test.ts`: cập nhật `buildingRequirements = []`, `feeCoins = 2,200`, `480m`, và giới hạn đặt `3/3/2`.
  - `economyBalance.test.ts`: cập nhật tổng đầu tư sàn Stone thay cho `buildingRequirements` rỗng và kiểm chứng ưu thế `[45,45]` qua `daysToEligible <= noBuff && finalCoins > noBuff` (discrete Day 8 đạt đúng `2,200C`, bản buff dư `+149C`).
  - `eraAdvanceHardening5c3.test.ts`: đồng bộ Coin race `2,201.5` (`line_hearth = 2C`), thêm `line_dwelling Lv.1` vào fixture rollback Bronze để 2 dân Stone hợp lệ theo `validateCivilizationState`.
  - `ironAgeCoordinator5c3.test.ts`: kiểm tra chặn phá `line_dwelling` trước khi dọn sạch dân Stone/Bronze để test `CIV_IRON_HALL_HAS_VILLAGERS`, và đồng bộ `expandLandClient` `3,366s` (`-5% architect - 1.5% line_aqueduct Lv.1 = -6.5%`).

### 4.2. Kiểm định Lệnh & Ma trận Cờ
| Kiểm tra | Kết quả | Chi tiết đo thực tế |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS (`0` lỗi)** | Toàn bộ `src/`, `__tests__/`, `scripts/simulateEra2.ts` |
| `VITE_ERA_ADVANCE=true npm run build` | **PASS** | Bản QA bật công tắc Era build sạch |
| `npm run clean && npm run build` (`ERA_ADVANCE=false` mặc định) | **PASS** | **`34` tệp**, **`1,591,946 B`**, `0` MP3/audio, `0` mã `GOD MODE`/`DEV_*`/`jsxDEV` |
| `npm test` (lần 1, 2, 3 liên tiếp) | **PASS `864 / 864` × 3** | `140` tệp (`34` bg · `42` core · `13` storage · `2` integration · `49` ui), `0` fail, `0` skipped |

### 4.3. Xoay vòng báo cáo & Đồng bộ Tài liệu (`docs/WORKFLOW.md`)
- Lưu trữ báo cáo cũ nhất trong `docs/reports/` (`report_5c2c3.md`, đã có digest trong `docs/MILESTONE_DIGEST.md`) → `docs/reports_archive/report_5c2c3.md`; cập nhật `docs/reports_archive/INDEX.md` (`59 → 60` báo cáo lưu trữ).
- Di chuyển `/respond.md` (`ERA-2c`) → `docs/reports/report_era2c.md` (giữ đúng `6` báo cáo gần nhất trong `docs/reports/`: `report_5c3.md`, `report_5g2.md`, `report_era2.md`, `report_doc1.md`, `report_era2b.md`, `report_era2c.md`).
- Cập nhật đồng bộ: `docs/ERA3_PROGRESS.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `PROJECT_STATUS.md`, và ghi báo cáo hiện tại vào `/respond.md`.

---

> **Ghi chú cuối:** Toàn bộ các kiểm tra tự động (`lint`, `build`, `simulateEra2.ts`, `864` tests × 3 lượt) đã đạt 100%, **nhưng chưa kiểm chứng trên Chrome thật**. **DỪNG CHỜ DUYỆT.**
