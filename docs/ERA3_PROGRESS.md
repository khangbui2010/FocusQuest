# MILESTONE ERA-3 — TIẾN ĐỘ & CHECKPOINT KIỂM TOÁN (`HƯỚNG A`)

> **Trạng thái hiện tại:** **CHẶNG 0 ĐẠT (`PASS`) THEO HƯỚNG A (`line_provisions 4/4/4`, bỏ `slotCostMult`, đo `(i)` theo trần Era đầy đủ). ĐANG TRIỂN KHAI CHẶNG 1 (`ERA-3a`).**
> **Phạm vi kiểm tra baseline trước Chặng 1:** `npm run lint` = `0` lỗi · `npm test` = `847 / 847 PASS` · `npm run build` = PASS (`dist/`). Mô phỏng `./node_modules/.bin/tsx scripts/simulateEra2.ts` = PASS `100%` điều kiện `(ii)` trên cả `1h/2h/4h/ngày`.

---

## 1. BẢNG CHECKPOINT CÁC CHẶNG

| Chặng | Trạng thái | `npm run lint` | `npm test` | `npm run build` | Ghi chú |
|---|---|---|---|---|---|
| **Chặng 0 — Kiểm toán & Cổng Mô phỏng (Hướng A)** | **PASS** | `0` lỗi | `847 / 847 PASS` | PASS (`dist/`) | Chốt Hướng A vào `design_unified_buildings.md`: `4/4/4` (`96` ô / `21` nhà, `20,381C`), bỏ `slotCostMult`, B1 `1h/2h/4h` đạt `>= 20%` (`2h/d`: `d5 vs d7` = `28.6%`), đồng ý dư địa thô `+19% / +33%` + bắt buộc UI cảnh báo kẹp trần |
| **Chặng 1 — ERA-3a (Data + Migration v8)** | **Đang làm** | — | — | — | 10 dòng thống nhất, 12 lane + sub-cap `O4` + sàn `60s`, schema `v8` / `civ v3`, Awards, Villagers, `design_numbers.json` |
| **Chặng 2 — ERA-3b (Catalog + UI + Sprites)** | Chưa chạy | — | — | — | `spriteRegistry` 1 điểm ghép `12` sprite, đa hiệu ứng, **UI cảnh báo kẹp trần**, Help/Stats/Map/Scene, EN/VI i18n |
| **Chặng 3 — ERA-3c (Era Advance + QA Docs)** | Chưa chạy | — | — | — | `eraRules.ts` giản lược `2` điều kiện (`2,200C/480m`, `12,000C/2,100m`), Atomic flow, Kill-Switch `false`, God Mode, QA docs |
| **Hoàn tất — Xoay vòng báo cáo & Nghiệm thu** | Chưa chạy | — | — | — | `lint = 0`, `test × 3`, `build`, đồng bộ docs, xoay vòng `report_era2c.md`, báo cáo `respond.md` |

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
- **Tests (`__tests__/`):** `108` tệp (`847` ca) sẵn sàng cập nhật theo từng chặng (`3a` → `3b` → `3c`).
