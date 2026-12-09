# PHASE 6.11 — Cài nhịp Era mới (PACE-2b)

> **Tóm tắt:** Đã cài đặt trọn bộ bảng cổng retune **11 Era** từ `docs/design_pacing_v2.md` vào mã sản phẩm, hạ `unlockRequirements` cho `9` công trình Era 2–5, và đổi tên Era 8 `EARLY_MODERN → ELECTRIC` (*Thời Điện khí / Electric Era*) kèm fallback save cũ.

- **Bảng cổng `feeCoins + minTotalFocusMinutes` (`src/core/civilization/eraRules.ts`, `src/core/civilization/constants.ts`):** Áp dụng `10` chặng (`S→B 1,550C+420m`, `B→I 4,700C+1,140m`, `I→C 10,400C+2,340m`, `C→M 18,500C+4,200m`, `M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `Ind→Ele 79,000C+14,820m`, `Ele→Mod 123,000C+20,640m`, `Mod→Fut 193,000C+27,720m`, `Fut→Int 309,000C+36,420m`). `scripts/simulatePacing.ts` đạt **`+0.0%` sai số** (`4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d`, tổng `357d`).
- **Hạ `unlockRequirements` (`src/core/civilization/buildingCatalog.ts`):** Hạ ngưỡng mở khóa cho `9` công trình (`line_survey 420m`, `line_workshop 480m`, `line_council 600m`, `line_aqueduct 1,140m`, `line_guildhouse 1,320m`, `line_amphitheater 2,340m`, `line_academy 2,520m`, `line_windmill 4,200m`, `line_keep 4,500m`) để không bị kẹt sau chuyển Era mới.
- **Đổi tên Era 8 (`EARLY_MODERN → ELECTRIC`):** Đồng bộ trên `buildingTypes.ts` (kèm chuẩn hóa fallback `'EARLY_MODERN' → 'ELECTRIC'`), `jobs.ts`, `i18n`, `docs/design_numbers.json` và `__tests__/core/pace2bEraPacing.test.ts` (`4` ca).

---

# PHASE 7.8a — Shop + Inventory + giao dịch + v11 (SHOP-1)

> **Tóm tắt:** Hoàn tất luồng mua công trình vào Kho (`inventory[]`), đặt từ Kho qua giao dịch nguyên tử all-or-nothing, hoàn 100% giá Kho khi `ADVANCE_ERA`, và migration Schema **`v11` (`fq_civilization: v6`)**; tách sạch phần Build Bar ngang + ghost (`P7.8b`) và Đường 4-bit (`P7.9`).

- **Schema `v11` (`src/storage/migrations/v11_shopInventoryAndPathsSchema.ts`, `src/core/civilization/civilizationState.ts`):** Bổ sung `inventory: InventoryItemStack[]` (lưu mảng `paidUnitCoins[]` theo từng căn chống sai số giảm giá), `paths: PathTileRecord[]`, `processedClientTxIds: string[]` (vòng đệm chống bấm đúp tối đa `20` ID), và dọn khóa tạm `fq_build_draft` (`STORAGE_KEYS.BUILD_DRAFT`).
- **Backend & Shop UI (`src/core/civilization/inventoryAndShop.ts`, `src/background/civilizationCoordinator.ts`, `src/ui/components/civilization/BuildingCatalogPanel.tsx`, `EraAdvanceModal.tsx`):** Bổ sung `PURCHASE_BUILDINGS` và `CONFIRM_PLACEMENTS` dưới `StorageMutex` + `expectedEra` + `clientTxId` lũy đẳng; nâng `ErrorCode` lên **`162`** mã; hoàn **100% số `paidUnitCoins`** cho mọi công trình chưa đặt trong Kho khi `ADVANCE_ERA` thành công (kèm cảnh báo trước trên `EraAdvanceModal`); kiểm định bằng `shopInventoryAndConfirm.test.ts` (`4` ca) + `v11Migration.test.ts` (`3` ca).

---

# PHASE 8.1b — Đồng hồ HH:MM + luôn ngày/đêm + trôi trong phiên (VIS-1b)

> **Tóm tắt:** Nâng cấp đồng hồ bầu trời `fq_sky_clock` v2 sang chuẩn **`HH:MM` 24h (`1s` thật = `1m` game, khởi đầu `08:00`)**, tiến đều theo hợp của lúc mở popup và lúc chạy phiên Focus, và loại bỏ hoàn toàn chế độ tắt ngày/đêm (`skyMode` / `always_day`).

- **Chu kỳ 24h `HH:MM` (`src/core/visuals/dayNightCycle.ts`):** `SKY_PHASE_SCHEDULE` phủ `00:00..23:59` (`dawn 05–07`, `morning 07–12`, `afternoon 12–17`, `dusk 17–19`, `evening 19–22`, `night 22–05`), `DEFAULT_SKY_CLOCK_MS = 480,000 ms` (`08:00`), nâng cấp mượt bản ghi `fq_sky_clock` v1 → `version: 2`, benchmark `resolveSkyState` 10.000 ticks đạt **`0.0073 ms/tick`** (`73.32 ms` tổng).
- **Hợp khoảng thời gian `popupVisible ∪ sessionRunning` (`src/core/visuals/skyClock.ts`, `src/background/sessionCoordinator.ts`, `src/storage/storageManager.ts`, `src/ui/hooks/useSkyClock.ts`):** Tính union chính xác (tính Break, loại Pause, dừng tại `completedAt`, phần trùng giữa popup mở và phiên chạy chỉ tính `1×`), `SessionCoordinator` gọi `reconcileSkyClockWithSession` tại các mốc vòng đời với **`0` `setInterval`** trong Service Worker.
- **Loại bỏ `always_day` & HUD `HH:MM` (`MapGridView.tsx`, `SettingsModal.tsx`, `FocusSceneArea.tsx`):** Bỏ `UserSettings.skyMode`, `SET_SKY_MODE`, nút `sky-mode-toggle-btn` và tùy chọn trong `SettingsModal`; HUD `map-sky-hud` chỉ hiển thị giờ `HH:MM` (`tabular-nums`, không giây, không chữ pha); giữ ổn định vùng cao nguyên qua `23:59 → 00:00`.

---

# PHASE 4.x — Bỏ Focus Preset (FOCUS-PRESET-1)

> **Tóm tắt:** Gỡ bỏ hoàn toàn cả Focus Preset mở khóa theo công trình (`focus_preset_*`) lẫn hàng nút Quick Presets trên màn Tập trung, bảo toàn chọn tự do giờ/phút `HH:MM`, gợi ý bậc nhân `M(T)`, Stopwatch và Pomodoro cơ bản.

- **Xóa Preset công trình & Cập nhật thiết kế (`src/core/civilization/buildingCatalog.ts`, `src/ui/utils/focusStatUnlock.ts`, `BuildingDetailsModal.tsx`, `BuildingCatalogPanel.tsx`, `docs/design_era_4_6.md`):** Xóa `focus_preset_cave_retreat`, `focus_preset_bronze_council`, `focus_preset_iron_deep`, `focus_preset_classical_marathon` (giữ nguyên `+7% CoinBonus` và hiệu ứng dòng `RECRUIT_COST_DISCOUNT` trên `line_amphitheater`), đồng thời loại bỏ `focus_preset_renaissance_flow` khỏi `docs/design_era_4_6.md` với ghi chú chặn `P7.6` (`line_observatory`) không tạo lại.
- **Xóa Quick Presets (`DurationPresetChips.tsx` đã xóa, `src/ui/components/TimerView.tsx`, `src/core/reward/rewardPreview.ts`, `src/i18n/locales/{en,vi}.ts`):** Gỡ bỏ `DurationPresetChips.tsx`, `bestUnlockedPreset*` khỏi `getDurationEfficiencyHint`, và `14` khóa i18n dư thừa; giữ đồng bộ **`1,291` khóa EN/VI (`100%` parity)** và nút chuyển nhanh tới bậc nhân kế tiếp (`efficiency-jump-next-tier-btn`).

---

## Kiểm định Toàn Hệ thống & Đóng gói Cuối

| Hạng mục kiểm chứng | Kết quả thực đo | Ghi chú |
|---|---|---|
| **`npm test`** | **`955 / 955 PASS`** (`164` tệp, `0` fail, `0` skipped) | `951` tĩnh + `+4` subtests tại `lifecycleRecovery.test.ts` |
| **`npm run lint` (`tsc --noEmit`)** | **`0` lỗi** | Sạch trên toàn bộ `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **`npx tsx scripts/simulatePacing.ts`** | **`EXIT 0`** (`10/10` chặng `+0.0%`) | `4..85d` (`357d` tổng `11` Era) |
| **`npx tsx scripts/simulateEra5.ts`** | **`EXIT 0`** | `maxStep 1.15x <= 1.30x`, `Lv.110` max `14,515C` |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS`** (`1,816` modules, `1.08s`) | Bản QA build thành công trước khi clean |
| **`npm run clean && npm run build`** | **`PASS`** (`33` tệp, **`1,871,950 B`**) | **`ERA_ADVANCE_ENABLED = false`** mặc định trong `src/` & `dist/` |
| **Benchmark `resolveSkyState` (10k ticks)** | **`0.0073 ms/tick`** (`73.32 ms` tổng) | Đáp ứng nhẹ mượt cho canvas ngày/đêm |
| **Đồng bộ tài liệu (`docs/WORKFLOW.md`)** | Hoàn tất | Cập nhật `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/design_day_night.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`; xoay vòng `/respond.md` (`P6.10`) → `docs/reports/report_pacing_p610.md` & `report_era5c2.md` → `docs/reports_archive/` (`75` bản lưu, `6` tệp trong `docs/reports/`) |
