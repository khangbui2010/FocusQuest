PHASE 7.6 — Era 6 Renaissance (ERA-5c-3)

> **Trạng thái:** Hoàn tất trọn vẹn **Era 6 (`RENAISSANCE` / Phục Hưng)** theo đúng nhịp `PACE-2b`, giữ nguyên **`FOCUS-PRESET-1`** (`0` `focus_preset_*`), giữ nguyên Storage Schema **`v13`** (`fq_civilization: v8`), giữ **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/`, và chặn an toàn từ `INDUSTRIAL` trở lên (`implemented: false` → `ERA_TARGET_INVALID`).

---

## 1. Tổng hợp Thực hiện theo Từng Mảng

| Mảng | Thay đổi chính đã cài đặt & kiểm chứng | Tệp / Phạm vi chính |
|---|---|---|
| **Mở khóa Era 6 & Công trình (`PACE-2b` + `FOCUS-PRESET-1`)** | Bật `RENAISSANCE.implemented = true` (`MEDIEVAL → RENAISSANCE = 30,500C + 6,780m`, `RENAISSANCE → INDUSTRIAL = 48,500C + 10,200m`, `bScale = 1.45`, trần `CoinBonus = +800%`, trần O4 Era 6); mở Band 6 (`Lv.31–39` / `26–34` / `Lv.5` Council `9` slot / `21–29` / `16–24` / `10–18`) cho `14` dòng cũ + thêm `line_printing_press` (`2×2`, `280C / 280m`) & `line_observatory` (`3×3`, `340C / 300m`, **`0` `focus_preset_*`**); cả 2 dòng mới có `lightSource` ban đêm (`11` dòng phát sáng) → **`16` dòng / `30` công trình / `148` ô** | `src/core/civilization/{eraRules,buildingCatalog,constants}.ts`, `docs/design_numbers.json` |
| **Dân làng Phục Hưng & Thành tựu** | Thêm `banker` (`+6%/+24% CoinBonus`), `humanist` (`-5%/-20% RecruitCost`), `inventor` (`-5%/-20% AllJobTime`) với thang `230 × 1.10^n` (`max 12` paid / `4` per role) + **Hội Phục Hưng (`+15% CoinBonus`)**; `line_dwelling` Band 6 (`Lv.31..39`, `crew = 0`); hoàn `100%` Kho chưa đặt khi `MEDIEVAL → RENAISSANCE`; thêm `2` thành tựu `renaissance_polymath` & `renaissance_enlightenment` (**`24`** tổng cộng, `0` Coins/`0` XP) | `src/core/civilization/{villager,villagerBuffs}.ts`, `src/core/awards/{awardsCatalog,awardsEngine}.ts` |
| **Sprites, UI, i18n & DevTools** | Nối **`16` placeholder Renaissance** đúng footprint `1:1` (`65` Band Slots = `57` generated / `7` hand_drawn / `1` instant, `42` tổng `PLACEHOLDER_BUILDING_SKINS`); dân Renaissance dùng tint `hue-rotate(305deg)` (`0` PNG mới); thêm Section `7g` trên `SpriteGallery`, tab 6 `RENAISSANCE` trên `BuildingCatalogPanel` & `BuildingDetailsModal`, hiển thị `Industrial Era: coming later` (`ERA_TARGET_INVALID` khi ở Renaissance) trên `EraAdvanceModal`, `+73` khóa EN/VI (**`1,414`** parity `100%`, `166` `ErrorCode`s); thêm preset `renaissance_ready` / `renaissance_started` & `+banker`/`+humanist`/`+inventor` trong `src/dev/` | `src/ui/components/civilization/{spriteRegistry,BuildingCatalogPanel,BuildingDetailsModal,EraAdvanceModal,VillagerSprite,SpriteGallery}.ts/.tsx`, `src/ui/components/RewardHelpModal.tsx`, `src/i18n/locales/{en,vi}.ts`, `src/dev/*` |
| **Pacing Sim, Kiểm thử & Tài liệu** | Đồng bộ `scripts/simulatePacing.ts` đọc trực tiếp đủ `16` dòng thật từ `UNIFIED_BUILDING_LINES`; thêm `__tests__/core/renaissanceEra5c3.test.ts` (`+5`) & `__tests__/ui/renaissanceEra5c3Ui.test.ts` (`+5`), cập nhật `7` test file bị ràng buộc bởi Era/số band (`spriteExport`, `eraAssets5g2`, `spriteBatch1Art2`, `constructionGenerator`, `classicalEra5c1Ui`, `medievalEra5c2Ui`, `eraAdvanceUi5c2a`); xoay vòng `/respond.md` (`P7.9d`) → `docs/reports/report_p7_9d_rail.md` & dọn `docs/reports/` về đúng `6` báo cáo (`report_p7_8b_fix.md` → `docs/reports_archive/` #84), cập nhật `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `MILESTONE_DIGEST.md`, `ERA_ASSET_PLAN.md`, `QA_ERA_ADVANCE.md`, `test_inventory.md`, `INDEX.md` | `scripts/simulatePacing.ts`, `__tests__/*`, `docs/*`, `PROJECT_STATUS.md`, `ARCHITECTURE.md` |

---

## 2. Kết quả Kiểm định Sau Lần Sửa Cuối Cùng

| Lệnh kiểm tra | Kết quả thực đo | Ghi chú |
|---|---|---|
| **`npm run lint`** (`tsc --noEmit`) | **`PASS` (`0` lỗi)** | Toàn bộ `src/`, `scripts/`, `__tests__/` đều sạch |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS` (`997ms`)** | `1,827` modules transformed |
| **`npm run clean && npm run build`** | **`PASS` (`33` tệp / `2,055,161 B`, `929ms`)** | **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev code / `art_src/` / `exports/` |
| **`npx tsx scripts/simulatePacing.ts`** | **`EXIT 0` (`10/10` Era PASS)** | `BRO +0.0% (4d)` · `IRO +0.0% (7d)` · `CLA +0.0% (12d)` · `MED +0.0% (18d)` · **`REN +0.0% (25d)`** · **`IND +0.0% (34d)`** |
| **`npm test`** (`__tests__/{background,core,storage,integration,ui}/*.test.ts`) | **`1,011 / 1,011 PASS` (`0` FAIL)** trên **`176`** tệp (`81,525 ms`) | `1,007` `test(` tĩnh + `+4` `lifecycleRecovery`; `i18nStaticGuard` `1,414 / 1,414` khóa parity) |

---

## 3. Rủi ro & Checklist Kiểm tay Chrome (`>= 116`)

- **Chưa có runtime Chrome thật trên môi trường tự động:** Mọi kiểm chứng UI/SW hiện chạy qua SSR (`renderToStaticMarkup`), `ExtensionClient` simulator và `CivilizationCoordinator` integration tests; chủ dự án cần kiểm Ca 12 trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) trên Chrome unpacked (`VITE_ERA_ADVANCE=true npm run build` hoặc bản Dev Preview) đối với chuyển `MEDIEVAL → RENAISSANCE` (`30,500C + 6,780m`), `line_printing_press` / `line_observatory` (đèn đêm & `0` focus preset), `banker` / `humanist` / `inventor` (`hue-rotate(305deg)`), `24` thành tựu, và thông báo chặn `INDUSTRIAL`.
