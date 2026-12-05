# MILESTONE ERA-3 — TIẾN ĐỘ & CHECKPOINT KIỂM TOÁN (`HƯỚNG A`)

> **Trạng thái hiện tại:** **HOÀN TẤT TOÀN BỘ CHẶNG 1–3 (`ERA-3a`, `ERA-3b`, `ERA-3c`) THEO HƯỚNG A (`line_provisions 4/4/4`, bỏ `slotCostMult`). `ERA_ADVANCE_ENABLED = false` mặc định — CHƯA KIỂM CHỨNG TRÊN CHROME THẬT — DỪNG CHỜ DUYỆT.**
> **Kiểm tra Nghiệm thu Cuối:** `npm run lint` = `0` lỗi · `npm run build` (`ERA_ADVANCE=false` mặc định) = PASS (`34` tệp, `1,591,946 B`, `0` dev/audio leak) · `VITE_ERA_ADVANCE=true npm run build` = PASS · Toàn suite = **`864 / 864 PASS`** (`140` tệp).

---

## 1. BẢNG CHECKPOINT CÁC CHẶNG

| Chặng | Trạng thái | `npm run lint` | `npm test` | `npm run build` | Ghi chú |
|---|---|---|---|---|---|
| **Chặng 0 — Kiểm toán & Cổng Mô phỏng (Hướng A)** | **PASS** | `0` lỗi | `847 / 847 PASS` | PASS (`dist/`) | Chốt Hướng A vào `design_unified_buildings.md`: `4/4/4` (`96` ô / `21` nhà, `20,381C`), bỏ `slotCostMult`, B1 `1h/2h/4h` đạt `>= 20%` (`2h/d`: `d5 vs d7` = `28.6%`), đồng ý dư địa thô `+19% / +33%` + bắt buộc UI cảnh báo kẹp trần |
| **Chặng 1 — ERA-3a (Data + Migration v8)** | **PASS** | `0` lỗi | `348/348` core+storage + `29/29` bg-3a PASS (`810/859` toàn repo) | Đợi Chặng 2 | Đủ `10` dòng, `12` lane + sub-cap `O4` + sàn `60s`, slot job `4→6`, schema `v8`/`civ v3` test đủ 8 ca (Stone/Bronze/Iron/rỗng/hỏng), `0` hồi quy `(b)` |
| **Chặng 2 — ERA-3b (Catalog + UI + Sprites)** | **PASS** | `0` lỗi | `265/265` UI + `4/4` `era3bUnifiedUi` PASS | PASS | `spriteRegistry` 1 điểm ghép (`UNIFIED_LINE_SPRITE_BANDS` + `12` slot `PLACEHOLDER_BUILDING_SKINS`), đa hiệu ứng, cảnh báo kẹp trần `O4`, `formatCompactCoins` `K/M/B`, Help/Stats/Map/Scene, `1,047` khóa EN/VI parity |
| **Chặng 3 — ERA-3c (Era Advance + QA Docs)** | **PASS** | `0` lỗi | `864 / 864 PASS` | PASS | `eraRules.ts` giản lược `2` điều kiện (`2,200C/480m`, `12,000C/2,100m`, `entryFloor = 1`), `devStateHelpers.ts`, `AwardsEngine`, Atomic flow, Kill-Switch `false`, cập nhật test nhóm `(a)` & QA docs |
| **Hoàn tất — Xoay vòng báo cáo & Nghiệm thu** | **PASS** | `0` lỗi | `864 / 864` (`3/3` lượt) | PASS (`dist/`) | Đồng bộ docs, xoay vòng `report_5c2c3.md` → `reports_archive/` & `respond.md` (`ERA-2c`) → `reports/report_era2c.md`, báo cáo `respond.md` (`ERA-3`) |

---

## 2. KẾT QUẢ CỔNG MÔ PHỎNG HƯỚNG A (`4/4/4` + BỎ `slotCostMult`)

### 2.1. Điều kiện `(i)` — Đo `COIN_BONUS` thô `line_provisions` so với trần Era đầy đủ
| Era | Giới hạn (`4/4/4`) | Thô tối đa `line_provisions` | Trần Era đầy đủ (`+150/+250/+350%`) | Chênh lệch vs trần Era | Trạng thái (`Hướng A`) |
|---|---:|---:|---:|---|---|
| **Stone** | `4` | `+142.0%` | `+150.0%` | **`-5.3%`** | **ĐẠT** (dưới trần; `+5%` Founder = `+147%`) |
| **Bronze** | `4` | `+298.0%` | `+250.0%` | **`+19.2%`** | **CHẤP NHẬN DƯ ĐỊA** (kẹp tại `+250%` + UI báo kẹp trần) |
| **Iron** | `4` | `+464.0%` | `+350.0%` | **`+32.6%`** | **CHẤP NHẬN DƯ ĐỊA** (kẹp tại `+350%` + UI báo kẹp trần) |

### 2.2. Điều kiện `(ii)` — Nhịp `B1` (`Stone→Bronze 2,200C/480m`, `Bronze→Iron 12,000C/2,100m`)
| Hồ sơ | `NO_INVEST` (`S→B` / `B→I`) | `OPTIMAL` (`S→B` / `B→I`) | Chênh tốc độ `>= 20%`? |
|---|---|---|---|
| **`1h/ngày`** (`60`) | `d13` (`780m`) / `d78` (`65d`) | `d10` (`600m`) / `d40` (`30d` Bronze, `BALANCED`, max `d73`) | **`23.1%` / `53.8%` — PASS** |
| **`2h/ngày`** (`60×2`) | `d7` (`840m`) / `d45` (`38d`) | `d5` (`600m`, `BALANCED`) / `d21` (`15d` Bronze, `PAYBACK_GREEDY`, `BALANCED max d39`) | **`28.6%` / `60.5%` — PASS (`d5 vs d7` chính xác!)** |
| **`4h/ngày`** (`60×4`) | `d4` (`3.75d`) / `d25` (`21d`) | `d3` (`660m`) / `d11` (`8d` Bronze, max `d20`) | **`25.0%` / `61.9%` — PASS** |

---

## 3. TÓM TẮT KIỂM TOÁN MÃ NGUỒN (CHẶNG 0)
- **Core Civilization (`11` tệp):** `buildingTypes.ts`, `constants.ts`, `buildingCatalog.ts`, `buildingUpgrade.ts`, `civilizationBonusHelper.ts`, `eraRules.ts`, `jobs.ts`, `villager.ts`, `villagerBuffs.ts`, `villagerWander.ts`, `civilizationState.ts`.
- **Background / Storage / Awards (`6` khu vực):** `civilizationCoordinator.ts`, `sessionCoordinator.ts`, `storageManager.ts`, `migrationRunner.ts`, `v8_unifiedBuildingsSchema.ts` (mới), `core/awards/{awardsCatalog.ts, awardsEngine.ts}`.
- **UI / Dev / i18n (`20` tệp):** `spriteRegistry.ts`, `BuildingCatalogPanel.tsx`, `BuildingDetailsModal.tsx`, `MapGridView.tsx`, `FocusSceneArea.tsx`, `focusSceneModel.ts`, `focusWorkSceneModel.ts`, `focusStatUnlock.ts`, `StatsView.tsx`, `RewardHelpModal.tsx`, `FocusJobAssignmentCard.tsx`, `TimerView.tsx`, `EraAdvanceModal.tsx`, `CivilizationScreen.tsx`, `extensionClient.ts`, `devStateHelpers.ts`, `errorTranslator.ts`, `en.ts`, `vi.ts`, `buildingI18n.ts`.
- **Tests (`__tests__/`):** `139` tệp (`859` ca chạy thực tế tại Checkpoint 1).

---

## 4. KIỂM TOÁN CHẶNG 1 (`ERA-3a`) & PHÂN LOẠI `49` CA FAIL

### 4.1. Đối soát Mã Nguồn vs `docs/design_unified_buildings.md` & `docs/design_numbers.json`
- **10 dòng công trình (`src/core/civilization/buildingCatalog.ts`):** Khớp 100% ID (`line_provisions..line_guildhouse`), footprint `(a)` cố định (`2×2, 3×3, 2×2, 1×1, 1×1, 2×3, 3×2, 4×3, 3×2, 3×3` = `96` ô / `21` công trình), `lim` Hướng A (`4/4/4` cho `line_provisions`, bỏ hoàn toàn `slotCostMult`), `maxLv` (`5/10/15` Stone, `0/5/10` survey/workshop, `0/1/2` council, `0/0/5` aqueduct/guildhouse), giá & hệ số nhân (`8/1.24`, `12/1.32`, `22/1.24`, `2/1.04`, `10/1.18`, `25/1.12`, `55/1.22`, `180/1.24`, `160/1.32`, `130/1.20`), `placeJob` & toàn bộ `18/18` đường cong hiệu ứng kích hoạt từ `Lv.1`, `skinBands` `Stone/Bronze/Iron`.
- **12 làn & Trần `O4` (`constants.ts`, `civilizationBonusHelper.ts`, `villagerBuffs.ts`, `civilizationCoordinator.ts`):** Đủ cả `RECRUIT_COST_DISCOUNT` (`20%/35%`), `LAND_COST_DISCOUNT` (`25%/45%`), `BUILD_COST_DISCOUNT` (`20%/35%`), `UPGRADE_COST_DISCOUNT` (`25%/45%`), `IRON_HEAVY_UPGRADE_DISCOUNT` (`10%/50%` ở `Lv.11..15`), `BUILD/UPGRADE/EXPAND_TIME_REDUCTION` (`25%/40%`, `50%` Iron khi có `ALL_JOB_TIME_REDUCTION` `15%`), sàn `MIN_CONSTRUCTION_DURATION_SECONDS = 60s`, và `ACTIVE_JOB_SLOTS` (`4→5→6` qua `line_council`).
- **Migration `v7→v8` (`src/storage/migrations/v8_unifiedBuildingsSchema.ts`, `__tests__/storage/v8Migration.test.ts`):** Đã bao phủ đầy đủ save Stone-only, Bronze-only, Iron-only, rỗng, hỏng (`NaN`/duplicate/grid lỗi), gộp `foraging_post + food_cache → line_provisions` (`2×2`), cắt vượt `4` căn và hoàn trả 100%, di dời khi đổi footprint `4×2→3×3` (`bronze_longhouse`), và tính bất biến lũy đẳng.
- **Test background đã cập nhật đúng luật 3a trong Chặng 1:**
  - `bronzeBuildings5c2c1.test.ts` (`requiredRoles`, `isBuildingDefinitionUpgradeable`, thời gian nâng cấp `1796s` khi có `line_wisdom` `-0.25%`).
  - `bronzeBuildingsHardening5c2c1b.test.ts` (`foraging_post Lv.2`, clamp `line_workshop Lv.5` ở Bronze).
  - `constructionJobsIntegration.test.ts` (`3595s`/`1795s` khi có `line_hearth` `-0.15%`).
  - `civilizationTransactionAudit.test.ts`, `recruitVillager.test.ts`, `sessionJobAssignment5e2.test.ts`, `upgradeBuilding.test.ts`, `villagerBuffsIntegration.test.ts` (đồng bộ `line_*` ID & schema `civ v3`).

### 4.2. Phân loại `49` ca fail tại Checkpoint 1 (`810 / 859 PASS`)
- **Nhóm `(b)` Hồi quy thật (Focus reward, Quest, Award thresholds, Storage v8, Coordinator):** **`0` ca**.
- **Nhóm `(a) / (c)` Chặng 2 — UI, Sprite, `dist/` & Simulator client (`42` ca):**
  - `__tests__/ui/` (`41` ca across `awardsView.test.ts:393`, `bronzeBuildingsUi5c2c1`, `bronzeBuildingsUiHardening5c2c1b`, `bronzeVillagersUi5c2c2`, `civilizationView`, `constructionJobsUi`, `devGodModeBuildIsolation5e2b`, `eraAdvanceUi5c2c3`, `eraAssets5g`, `eraAssets5g2`, `focusWorkSceneScaleAndTools5e2b`, `fullBilingual`, `ironAgeUi5c3`, `spriteRegistry`, `statsViewUpgrade`, `upgradeBuildingUi`, `ux3MapAndForestUi`, `ux51ExpansionCamera`, `ux5TerrainBitmap`, `villagerBuffsUi`, `villagerMapUi`): phụ thuộc `spriteRegistry.ts`, `BuildingCatalogPanel.tsx`, `BuildingDetailsModal.tsx`, `focusStatUnlock.ts`, `StatsView.tsx`, `RewardHelpModal.tsx`, `buildingI18n.ts`, `extensionClient.ts` và `dist/` của **Chặng 2 (`ERA-3b`)**.
  - `__tests__/integration/musicPackaging.test.ts:30` (`1` ca): yêu cầu `dist/` từ `npm run build` (**Chặng 2/3**).
- **Nhóm `(c)` Chặng 3 — Era Advance & Dev God Mode (`7` ca background):**
  - `eraAdvance5c2a.test.ts:290` (`1` ca), `eraAdvanceE2e5c2c3.test.ts:171` (`1` ca), `eraAdvanceHardening5c3.test.ts:211` (`1` ca), `ironAgeCoordinator5c3.test.ts:175,311` (`2` ca): chờ giản lược `eraRules.ts` (`2` checks `2,200C/480m`, `12,000C/2,100m`, `entryFloor=1`) và ID thống nhất ở **Chặng 3 (`ERA-3c`)**.
  - `devGodMode5e2b.test.ts:247,301` (`2` ca): `src/dev/devStateHelpers.ts` còn dùng `stone_age_*`/`bronze_*` cho `DEV_SEED_DEMO_DATA` và preset `bronze_started` (cập nhật ở **Chặng 3**).

---

## 5. TỔNG KẾT XỬ LÝ CHẶNG 2 (`ERA-3b`) & CHẶNG 3 (`ERA-3c`)

- **Phân loại & Cập nhật nhóm `(a)` (không sửa mù, ghi nhận lý do rõ):**
  - `awardsIntegration.test.ts`, `awardsEngine.test.ts`: cập nhật theo `buildingRequirements = []` của ERA-3c, phí nâng Era `2,200C`, và giới hạn đặt mới (`3/3/2`).
  - `economyBalance.test.ts`: tính tổng đầu tư sàn Stone qua chỉ số sàn hợp lệ thay cho `buildingRequirements`, và kiểm chứng lợi thế `[45,45]` qua `daysToEligible <= noBuff && finalCoins > noBuff` (vì mốc discrete Day 8 đạt đúng `2,200C`, bản buff dư `+149C`).
  - `eraAdvanceHardening5c3.test.ts`: đồng bộ coin test mutex `2,201.5` (`line_hearth` `baseCost = 2`), thêm `line_dwelling Lv.1` vào fixture rollback Bronze để giữ 2 dân Stone hợp lệ khi `validateCivilizationState` kiểm tra sức chứa.
  - `ironAgeCoordinator5c3.test.ts`: kiểm tra chặn phá `line_dwelling` trước khi xóa sạch `villagers`/`bronzeVillagers` để kiểm tra `CIV_IRON_HALL_HAS_VILLAGERS`, và đồng bộ thời gian mở đất `3,366s` (`-5% architect - 1.5% line_aqueduct Lv.1 = -6.5%`).
  - `eraAdvanceUi5c2a.test.ts`: cập nhật mẫu UI `buildSampleChecks` theo 2 điều kiện ERA-3c (`2,200C + 480m`).
- **Tất cả bất biến sản phẩm giữ nguyên 100%:** Focus Countdown `1.5C/5XP`, Stopwatch `1.0C/3XP`, Zero Passive Income, All-or-Nothing, `ERA_ADVANCE_ENABLED = false` mặc định, `0` quyền `manifest.json` mới, `0` `localStorage` cho dữ liệu game, `0` `GOD MODE` trong `dist/`.
