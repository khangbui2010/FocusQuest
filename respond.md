PHASE Era7-1 — Industrial content & economy (data, villagers, awards, i18n)

Báo cáo P8.25 đã được xoay vòng nguyên văn sang **`docs/reports/report_p8_25_indexed_v3_era7_survey.md`** (SHA-256 `6ca6194fa174b1210ec33d9b1bd0e838a028bfa6bf21d6b53bafd8fb22afd3c8`) và cập nhật mục lục tại **`docs/reports_archive/INDEX.md`**. Không commit/push. Không tạo/đọc/đụng `keys/`, `*.pem` hay `release/` (vì vậy **bỏ qua `npm run package:beta`** để tuân thủ nghiêm ràng buộc header).

---

## 1. Bảng đối chiếu tích lũy (P7.6 → P8.25 → P-Era7-1)

| Mốc | Tệp test | Ca test (`node:test`) | `tsc --noEmit` | `simulatePacing` | `dist/` (production) | Dòng công trình | Band (Final / Placeholder) | Awards | EN/VI Keys | Schema | `RELEASE_MAX_ERA` |
|---|---:|---:|---|---|---|---|---|---:|---:|---|---|
| **P7.6 (Era 6)** | `176` | `1,011/1,011` | `0` lỗi | `10/10 +0.0%` | — | `16` | `65` (`23` / `42`) | `24` | — | `v14 / civ v9` | `'CLASSICAL'` |
| **P8.25** | `231` | `1,269/1,269` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,512,158 B` | `16` | `65` (`65` / `0`) | `24` | `1,610` | `v14 / civ v9` | `'RENAISSANCE'` |
| **P-Era7-1** | **`233`** | **`1,274/1,274` (`+5`)** | **`0` lỗi** | **`10/10` (Era 1–8 `+0.0%`)** | **`40` tệp / `2,567,236 B`** | **`18`** | **`83` (`65` / `18`)** | **`26`** | **`1,687`** | **`v14 / civ v9`** | **`'RENAISSANCE'`** |

---

## 2. Chặng 0 & Xác nhận quyết định đã duyệt (`docs/design_era_7_industrial.md` §5–§6)

- **Q1:** Band skin riêng `INDUSTRIAL` (`18` slot).
- **Q2:** Chủ đề Cách mạng Công nghiệp Anh/châu Âu `~1760–1870` (gạch đỏ, gang thép, hơi nước).
- **Q3:** **`+2` dòng mới** (`line_rail_depot` `3×2` `lim=1`, `line_conservatory` `2×2` `lim=2`) → **`18` dòng tổng**.
- **Q4:** `path_industrial` để **`P-Era7-3`** (`pathSprites.ts` không đụng; tạm dùng skin đường Renaissance).
- **Q5:** 3 vai trò dân Era 7: **`engineer`, `foreman`, `industrialist`** (không dùng `machinist`).
- **Q6:** Giữ nguyên **`RELEASE_MAX_ERA = 'RENAISSANCE'`** suốt quá trình triển khai Era 7.
- **`ERA_PALETTES_V3.industrial`:** **Chưa đăng ký** ở P-Era7-1 (để `P-Era7-2` cùng 18 sprite thật).
- **Ghi chú môi trường:** container không có kho `.git` và không có Chromium/Playwright nên không chạy `git diff --stat` hay browser capture.

---

## 3. Tóm tắt `18` dòng công trình & Đề xuất kinh tế `2` dòng mới (chờ chủ dự án duyệt)

Toàn bộ `16` dòng kế thừa được nối thêm band `INDUSTRIAL` (`+11` cấp, `line_council` `+1` lên `Lv.6`), giữ nguyên 100% chi phí, giới hạn, hiệu ứng và thời gian Era 1–6 (đã xác minh `real_cost_drops = 0` trên cả `18` dòng thật).

### Bảng đề xuất kinh tế `2` dòng mới (theo khung `Windmill / Keep / Printing Press / Observatory`)

| Dòng mới | Footprint | `buildLimit` | `maxLv` (Era 7) | `baseCost` | `mult` | Tổng nâng `Lv.1→11` | Place job (`crew / sec`) | Hiệu ứng tối đa tại `Lv.11` |
|---|---|---:|---:|---:|---:|---:|---|---|
| **`line_rail_depot`** *(Ga tàu hơi nước)* | `3×2` | `1` | `11` | **`420 C`** | **`1.04`** | **`5,244 C`** | `3` / `18,000s` (`5h`) | `COIN_BONUS +10.0%`, `ALL_JOB_TIME -1.0%`, `BUILD_TIME -0.8%` |
| **`line_conservatory`** *(Nhà kính Pha lê)* | `2×2` | `2` | `11` | **`360 C`** | **`1.04`** | **`4,495 C`** | `2` / `16,800s` (`4h40m`) | `COIN_BONUS +10.5%`, `LAND_COST -1.0%`, `EXPAND_TIME -0.8%` |

*(So với Era 5–6: `line_windmill` `220C` / `2×2` `lim=2`, `line_keep` `280C` / `3×3` `lim=1`, `line_printing_press` `280C` / `2×2` `lim=2` `16,800s`, `line_observatory` `340C` / `3×3` `lim=1` `18,000s`.)*

---

## 4. Dân làng Era 5 / Era 6 / Era 7 (`VILLAGER_ERA_REGISTRY`)

| Era | Dwelling band | Slots | Giá cơ sở & Hệ số | Vai trò (`maxPerRole = 4`) | Guild Synergy |
|---|---|---:|---|---|---|
| **Era 5 `MEDIEVAL`** | `Lv.23–30` | `10` | `180 × 1.12^n` | `knight`, `scribe`, `master_carpenter` | `+15%` |
| **Era 6 `RENAISSANCE`** | `Lv.31–39` | `10` | `230 × 1.10^n` | `banker`, `humanist`, `inventor` | `+20%` |
| **Era 7 `INDUSTRIAL`** | **`Lv.40–50`** | **`12`** | **`290 × 1.09^n`** | **`engineer`, `foreman`, `industrialist`** | **`+25%`** |

Buff `INDUSTRIAL`: `industrialist` (`+5%/dân`, trần `+20%` CoinBonus), `foreman` (`-5%/dân`, trần `-20%` phí tuyển dân), `engineer` (`-5%/dân`, trần `-20%` thời gian mọi job). Tạm tái sử dụng sprite sheet `mason.png` / `smith.png` / `merchant.png` kèm `cssFilter`.

---

## 5. Mô phỏng `scripts/simulateEra7.ts` (Era 5 vs Era 6 vs Era 7)

| Era | Width | Lines | `UpgrGross` | `NewPlace` | `VillSlots` | `VillCost` | `CoinCap` | `RawCoin` | `FeeOut` | `MaxJobM` | `EstDays@2h` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `MEDIEVAL` | `8` | `14` | `118,325` | `720` | `10` | `3,159` | `+625%` | `+1,392%` | `32,000` | `345m` | `49.4d` |
| `RENAISSANCE` | `9` | `16` | `215,607` | `900` | `10` | `3,664` | `+800%` | `+2,372%` | `58,000` | `360m` | `67.1d` |
| **`INDUSTRIAL`** | **`11`** | **`18`** | **`406,399`** | **`1,140`** | **`12`** | **`5,841`** | **`+1,000%`** | **`+3,973%`** | **`92,500`** | **`360m`** | **`92.1d`** |

- **`Industrial` max single-level step ratio:** `1.042x`.
- **Ước tính mid-era (`2h/d`):** `3,382 C/ngày`, net cần `311,591 C` (`~92.1d`).
- **Ghi chú `scripts/simulatePacing.ts`:** `ALL 10 TRANSITIONS WITHIN TOLERANCE: PASS` (`Era 1–8 +0.0%`, `Era 9 -0.7%`, `Era 10 +1.8%`, `RetireDip = 0%`). Dòng `All Monotonic: NO` & `Total lines modeled: 28` chỉ xảy ra do script ngoại suy cũ đã chứa sẵn một bản giả `line_rail_depot` (`baseCost: 520`) bên cạnh `line_rail_depot` thật (`baseCost: 420`) vừa thêm vào `UNIFIED_BUILDING_LINES`; kiểm tra trực tiếp cả `18` dòng thật xác nhận **`0` tụt giá**.

---

## 6. Hành vi Production vs QA Build (`RELEASE_MAX_ERA = 'RENAISSANCE'`)

- **Production (`npm run build`):** `GET_ERA_ADVANCE_STATUS` tại `RENAISSANCE` trả `nextEra: 'INDUSTRIAL'`, `cappedByRelease: true`, `releaseMaxEra: 'RENAISSANCE'`, `eligible: false`, `feeCoins: 0`. Gọi thẳng `ADVANCE_ERA` bị từ chối với `ERA_NOT_AVAILABLE_YET` (`{ targetEra: 'INDUSTRIAL', maxEra: 'RENAISSANCE' }`), không trừ Coin hay đổi trạng thái.
- **QA (`VITE_ERA_ADVANCE=true npm run build`):** Bỏ cap phát hành → tiến `RENAISSANCE → INDUSTRIAL` thành công (SW & mock), đặt/nâng `line_rail_depot` & `line_conservatory`, tuyển 3 vai trò dân Era 7, mở `industrial_magnate` / `industrial_titan`. `INDUSTRIAL → ELECTRIC` vẫn bị chặn `ERA_TARGET_INVALID`.

---

## 7. Danh sách tệp thêm / sửa

*(Container không có `.git` nên liệt kê trực tiếp.)*

- **Core & Storage:** `src/core/civilization/{buildingTypes,constants,jobs,villager,eraRules,villagerBuffs,civilizationBonusHelper,buildingCatalog}.ts`, `src/core/awards/{awardsCatalog,awardsEngine}.ts`, `src/storage/migrations/migrationRunner.ts` (giữ nguyên `v14 / civ v9`).
- **UI & Theme:** `src/ui/components/civilization/{spriteRegistry,BuildingCatalogPanel,BuildingDetailsModal,EraAdvanceModal,SpriteGallery}.tsx`, `src/ui/components/RewardHelpModal.tsx`, `src/ui/theme/eraAccent.ts`, `src/ui/utils/buildingI18n.ts`.
- **Dev QA:** `src/dev/{devTypes,devBackgroundService,devSimulatorPlugin,devStateHelpers}.ts`, `src/dev/DevGodModePanel.tsx`.
- **i18n:** `src/i18n/locales/{en,vi}.ts` (`1,687 / 1,687` khóa parity, bao gồm vá `line_dwelling.description` VI và `help.coinBonusBody` EN/VI → `18` dòng / `Lv.40–50`).
- **Scripts & Docs:** `scripts/simulateEra7.ts` *(mới, sửa `'BUILDING'` type)*, `docs/design_era_7_industrial.md`, `docs/design_numbers.json`, `PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/OPEN_ITEMS.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `docs/reports/report_p8_25_indexed_v3_era7_survey.md` *(xoay vòng từ `respond.md`)*, `docs/reports_archive/INDEX.md`, `respond.md`.
- **Tests mới:** `__tests__/core/industrialEra7.test.ts` (`+3` ca), `__tests__/ui/industrialEra7Ui.test.ts` (`+2` ca).
- **Tests cũ đồng bộ sang trạng thái Era 7** *(giữ nguyên 100% khóa hash & Golden Baseline Era 1–6)*: `bronzeBuildings5c2c1`, `betaEraCapP818`, `betaEraLiftP824`, `bronzeVillagers5c2c2`, `buildingCatalog`, `classicalEra5c1`, `designNumbersSync5c2c1c`, `era5bMultiEraFramework`, `eraRules`, `ironAgeCore5c3`, `jobs`, `medievalEra5c2`, `pace2bEraPacing`, `renaissanceEra5c3`, `unifiedLinesEra3a`, `villager`, `spriteExport`, `bronzeStardewP86`, `classicalEra5c1Ui`, `classicalStardewP88`, `constructionGenerator`, `eraAccentP810`, `eraAssets5g2`, `ironStardewP87`, `medievalEra5c2Ui`, `medievalStardewP819`, `renaissanceEra5c3Ui`, `renaissanceStardewP83`, `spriteBatch1Art2`.

---

## 8. Kết quả kiểm định

- `compile_applet`: **Build succeeded**.
- `lint_applet` (`tsc --noEmit`): **`0` lỗi**.
- `npm test`: **`233` tệp, `1,274 / 1,274 PASS`, `0` fail, `0` cancelled, `0` skipped**.
- `VITE_ERA_ADVANCE=true npm run build`: **PASS (`1.21s`)**.
- `npm run clean && npm run build` (production): **`dist/` `40` tệp / `2,567,236 B`**, quét rò rỉ (`GOD MODE`, `DEV_MEET_ERA_REQUIREMENTS`, `DEV_RECRUIT_FREE`, `VITE_ERA_ADVANCE`, `*.map`, `*.pem`, `*.key`, `BEGIN ... PRIVATE KEY`) = **`0` hits**.
- `npm run package:beta`: **Bỏ qua** theo ràng buộc header không đụng `keys/`, `*.pem`, `release/`.

---

## 9. Bất biến được bảo toàn

- Kinh tế Era 1–6 (`simulatePacing` `10/10` trong tolerance, Era 1–8 `+0.0%`), schema (`v14 / civ v9`), manifest/`version_name` (`1.0.0-beta.2`, `5` quyền), `RELEASE_MAX_ERA = 'RENAISSANCE'`, `65` hash sprite Era 1–6, hit-test, `<rect>` baseline, shaders, `MapLightingOverlay`, `pathSprites.ts`, `ERA_PALETTES_V3` chưa có `'industrial'`.

---

## 10. Bước tiếp theo & Checklist kiểm tay QA

- **`P-Era7-2`:** Đăng ký `ERA_PALETTES_V3.industrial`, vẽ & tích hợp `18` sprite `indexed-v3` thật + ánh sáng + animation khói/lửa/hơi nước + khóa hash mới.
- **`P-Era7-3`:** `path_industrial`, sprite dân thật cho `engineer` / `foreman` / `industrialist`, dọn dòng ngoại suy trùng trong `scripts/simulatePacing.ts`, chuẩn bị nâng trần `beta.3`.
- **Kiểm tay nhanh (chủ dự án):**
  1. Bản production: mở `EraAdvanceModal` tại `RENAISSANCE` → hiện thông báo giới hạn beta, không có nút xác nhận/trừ Coin.
  2. Bản QA (`VITE_ERA_ADVANCE=true`): chạy preset `industrial_ready` → nâng lên `INDUSTRIAL`, kiểm tra tab `Công Nghiệp` (`7` tab) trong Shop, đặt `line_rail_depot` & `line_conservatory`, mở `line_dwelling` `Lv.40–50`, tuyển đủ 3 vai trò dân kiểm tra Guild `+25%`, mở `SpriteGallery` mục `7h` & `18` placeholder, kiểm tra đổi ngôn ngữ EN/VI và Dark/Light mode.
