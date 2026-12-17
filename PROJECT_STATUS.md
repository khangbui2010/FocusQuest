# FOCUS QUEST — PROJECT STATUS (SNAPSHOT)

- **Cập nhật lần cuối:** `2026-12-17`
- **Mốc hiện tại & Trạng thái duyệt:**
  - **`P8.15-FIX` (`Tutorial Soft-lock & Reward Accuracy`) ✅🧪:** Khóa cứng nút **Tiếp** (`disabled` + `aria-disabled="true"` + gợi ý `finishSessionHint`) ở bước `c2_finish_session` (`9/19`) trong suốt thời gian phiên còn `RUNNING`/`PAUSED` ở **cả onboarding lẫn Replay** (mở khóa khi `COMPLETED` hoặc `Exit & Return to Map`); bổ sung `canAffordTutorialPurchase` / `evaluateTutorialPurchaseReadiness` / `hasGridPlacementSpace` tự lùi an toàn về `c2_focus_setup` khi Give Up, Stopwatch ngắn `< 6C` hoặc tiêu bớt Coin và thoát sạch nếu bản đồ hết ô trống (`map_full_no_space`); đồng thời nối trực tiếp `coinBonusRate` & `buildCostDiscountRate` vào `getTutorialDynamicValues` / `TutorialOverlay` để khớp chính xác thưởng thực tế (ví dụ `7.88 Coin (+5%), 25 XP`, dư `1.88 Coins`).
  - **Các mốc kế cận đã hoàn tất:** **`P8.15` (`Tutorial Polish & Theme Mode`)**, **`P8.14` (`Guided Tutorial 18 bước — Phương án A`)**, **`P8.13` (`Stopwatch Sleep Mode 120m & ErrorBoundary`)**, **`P8.12` (`Audit follow-up`)**, **`P8.11` (`Full repo audit & fix`)**, **`P8.10` (`Pre-QA final cleanup`)**, **`P8.8` (`ART-7`)**, **`P8.9` (`Credits trong Cài đặt`)**, **`P6.12` (`Vòng đời dân gắn Dwelling`)**, **`P8.7-FIX` (`Iron Neo-Assyrian`)**, **`P8.6` (`ART-5`)**.
  - **Trạng thái build & cờ:** **`ERA_ADVANCE_ENABLED = false`** trong `dist/` production (`35` tệp / **`2,257,174 B`**, build QA `VITE_ERA_ADVANCE=true` cũng `PASS`); `exports/sprites/` **`728` entries / `1,456` PNGs / `0` zero-pixel / `30` placeholders** (`MEDIEVAL: 14`, `RENAISSANCE: 16`).
  - **Tài liệu (`WORKFLOW.md`):** Giữ đúng `1` `/respond.md` (`P8.15-FIX`) ở gốc + **`6` báo cáo** tại `docs/reports/` (`p8_10_pre_qa`, `p8_11_audit`, `p8_12_audit_followup`, `p8_13_sleep_errorboundary`, `p8_14_tutorial`, `p8_15_tutorial_theme`) + **`96` báo cáo** lưu trữ tại `docs/reports_archive/`.

---

## 1. KẾT QUẢ KIỂM ĐỊNH THỰC ĐO TRÊN ĐĨA HIỆN TẠI

| Hạng mục | Thực tế đo sau P8.15-FIX | Ghi chú |
|---|---|---|
| **Automated Tests (`npm test`)** | **`1,141 / 1,141 PASS` (`0 FAIL`)** trên **`208`** tệp | `1,137` `test(` tĩnh + `+4` `lifecycleRecovery`; thêm **`+6` ca `P8.15-FIX`** (`tutorialSoftlockMatrixP815Fix.test.ts` gồm ma trận `1,560` tổ hợp không dead-end) + cập nhật `tutorialPolishP815.test.ts`; xanh cả dưới `TZ=Pacific/Honolulu`. |
| **Typecheck & Lint (`npm run lint`)** | **`PASS` (`0` lỗi `tsc --noEmit`)** | Toàn repo + `scripts/` + `tools/` + `__tests__/` đều xanh. |
| **Production Build (`npm run build`)** | **`35` tệp / `2,257,174 B`** | **`ERA_ADVANCE_ENABLED = false`**, `0 B` dev code / `art_src/` / `exports/` / `bolt.new`; `VITE_ERA_ADVANCE=true npm run build` **`PASS`**. |
| **Pacing (`scripts/simulatePacing.ts`)** | **`EXIT 0` (`10/10` Era `+0.0%`)** | `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d` (`357d` tổng, **`RetireDip = 0%`** toàn bộ 10 chặng). |
| **Storage Schema** | **`v14` (`fq_civilization: v9`)** | `0` thay đổi schema chính (`retryReason` tùy chọn trên `fq_tutorial`, tương thích ngược `100%`). |
| **Bản địa hóa & Lỗi** | **`1,539` khóa EN/VI · `167` `ErrorCode`s** | `+6` khóa EN/VI (`tutorial.common.finishSessionHint`, `c2_focus_setup.bodyWithBonus`/`bodyInsufficientCoins*`, `c3_*_bodyMapFull`); `i18nStaticGuard`, `fullBilingual` & `errorCodesAndTranslator` **100% PASS**. |
| **Chrome Unpacked (`>= 116`)** | **Sẵn sàng vòng QA lớn (`P9.1–P9.4`)** | Chuỗi `P8.5 → P7.9d → P7.6 → P8.6 → P8.7-FIX → P6.12 → P8.9 → P8.8 → P8.10 → P8.11 → P8.12 → P8.13 → P8.14 → P8.15 → P8.15-FIX` sẵn sàng kiểm tay trên Chrome thật theo [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (`Ca 1–37`). |

---

## 2. CỜ, KILL SWITCH & CẤU HÌNH ĐANG BẬT / TẮT

| Cờ / Cơ chế | Giá trị mặc định (`dist/`) | Vị trí nguồn & Ghi chú |
|---|---|---|
| **`ERA_ADVANCE_ENABLED`** | **`false` (TẮT)** | `src/core/civilization/constants.ts` + `vite.config.ts` (`__FQ_ERA_ADVANCE_ENABLED__`). Bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build`. |
| **Rào `ERA_CONFIG_TABLE.implemented`** | **`true` Era 1–6** | `src/core/civilization/eraRules.ts`: `STONE_AGE` → `RENAISSANCE` (`implemented: true`); Era 7–11 giữ `implemented: false` (Era 8 là `ELECTRIC`). |
| **`GOD MODE (dev)`** | **Chỉ bật ở `npm run dev`** | Cô lập trong `src/dev/`; `0 B` lọt vào `dist/`. |
| **Chrome Manifest & LOFI** | **5 quyền gốc · Online Stream** | `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`; `0` MP3 đóng gói. |

---

## 3. CÁC BẤT BIẾN SẢN PHẨM & KINH TẾ ĐANG HIỆU LỰC

- **Zero Passive Income & All-or-Nothing:** Không có thu nhập thụ động hay bộ đếm xây dựng/tuổi thọ dân chạy ở SW theo đồng hồ thật; mọi job và lịch `STAGGERED_240_420` (cả suy giảm buff lẫn Elder sau Dwelling) chỉ chạy bằng giây/phút Focus hoàn tất (Give Up `= 0m`). Trần `360m` (nâng) / `480m` (đặt mới) từ Era 4 (`CLASSICAL`). Chu kỳ ngày/đêm `fq_sky_clock` v2 (`HH:MM`, `1s` = `1m`) chỉ là hiệu ứng hình ảnh thuần túy.
- **Chống Softlock & Anti-Exploit (`P6.12`):** `line_hearth` giữ `crew = 0`, `line_dwelling` yêu cầu **`crew = 1`** ở mọi cấp `Lv.1–39`; tài khoản `0` dân luôn tuyển được **`1` dân Era hiện tại** nhờ **`BASE_VILLAGER_CAPACITY = 1`** độc lập với Dwelling; đặt mới tại `startLevel` theo Phương án A, hoàn `50%` khi phá; mua vào `inventory[]` (`paidUnitCoins[]`) không khóa thợ, hoàn `100%` (gồm cả Đường chưa đặt) khi `ADVANCE_ERA` (ngay cả khi `0` dân); `REMOVE_PATHS` & nhà đè đường hoàn **`0` Coins** ra ví (trả Kho nguyên `paidCoins`/`era` + xóa sạch `conn`/`blocked` ở hàng xóm); `fq_build_draft` đối soát `availableCrew` trước và khi `CONFIRM_PLACEMENTS`; `recruitedHistory` đơn điệu; `24` thành tựu (`0` Coins/`0` XP).
- **Công thức Focus, Quest Caps & Dòng Công trình:** Countdown `1.5C / 5.0XP`, Stopwatch `1.0C / 3.0XP` (`>= 5m`), Multiplier `×1.0..×2.5` (chọn tự do qua `HH:MM` `5..180m`, không còn `focus_preset_*` và không còn gợi ý hiệu quả Casual), Quest Daily `40C · 100XP` / Weekly `150C · 370XP`, `16` dòng công trình (`30` nhà / `148` ô), `12` làn `O4` (`CoinBonus` `+150%..+800%`), Đường `1×1` thuần trang trí (`0` ảnh hưởng kinh tế/nhịp), sprite `OVERFLOW` `<= 32px` neo đáy & Y-sort chung với dân làng (`35/35` Era 1–4 đã dùng Stardew V2).

---

## 4. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Nghiệm thu Chrome Unpacked (`>= 116`) & `#sprites`:** Kiểm tra toàn bộ `Ca 1–37` trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (Header 2 hàng + số đủ 12 chữ số, Đường ray `P7.9d`, `OVERFLOW` `P8.5`, Era 6 `RENAISSANCE` `P7.6`, Bronze `P8.6`, Iron `P8.7-FIX`, vòng đời dân `P6.12`, Credits/attribution `P8.9/P8.10`, 12 công trình Classical `P8.8/P8.10` với bản `VITE_ERA_ADVANCE=true`, nhóm bảo mật/chặn trang `localhost`/`data:`/clock jump/corrupt schema `P8.11–P8.12`, Stopwatch Sleep Mode 120m + `ErrorBoundary` `P8.13`, Guided Tutorial `19` bước + tự cuộn + `c2_active_profiles` + khóa cứng `7` bước + chống softlock `c2_finish_session` & thưởng động `+5%` `P8.14–P8.15-FIX`, và **Chế độ giao diện Sáng / Tối / Theo hệ thống `P8.15`**).
2. **Đặt vẽ đợt art tiếp theo (`P8.3` & `P8.4`):** Xem chi tiết tại [`docs/OPEN_ITEMS.md`](./docs/OPEN_ITEMS.md) — đặt vẽ **`30` placeholder công trình còn lại** (`Medieval: 14`, `Renaissance: 16`) theo `docs/ART_DIRECTION.md` (Palette V2 `82` entries) và bộ PNG Đường **`64×64 px`** (`4×4` biến thể `conn 0..15`, thân mảnh `8px` `[4..11]`, không dùng Row 4).

---

## 5. BACKLOG & BƯỚC TIẾP THEO

1. **`P8.4` & `P8.3`:** Nền bản đồ theo Era (`64×64` cho đường ray) và thay `30` sprite placeholder Medieval / Renaissance.
2. **Phase 9 (`P9.1–P9.4`) & Phase 10 (`Era 7–11`):** QA tổng thể trước khi bật `ERA_ADVANCE_ENABLED = true`, rồi phát hành Beta trước khi bước sang `INDUSTRIAL`.

---

## 6. BẢNG LIÊN KẾT TÀI LIỆU CỐT LÕI

| Tài liệu | Vai trò |
|---|---|
| [`docs/design_era_4_6.md`](./docs/design_era_4_6.md) & [`docs/design_era_framework.md`](./docs/design_era_framework.md) | **Đặc tả chi tiết Era 4–6 (`CLASSICAL`, `MEDIEVAL`, `RENAISSANCE`) & Khung 11 Era** |
| [`docs/design_path_rail.md`](./docs/design_path_rail.md) | **Đặc tả Đường kiểu "ray" (`P7.9c-DESIGN` → đã cài ở `P7.9d`, `6` Điểm quyết Phương án A)** |
| [`docs/ART_DIRECTION.md`](./docs/ART_DIRECTION.md) | **Hướng dẫn Nghệ thuật V2 (`P8.5` + `P8.6` + `P8.7-FIX` + `P8.8` Classical Hy–La `82` màu + `P7.9d` Rail `64×64` `8px`)** |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | **Roadmap chuẩn `P1..P11`** (nguồn sự thật thứ tự phát triển, trạng thái, số test/schema) |
| [`respond.md`](./respond.md) | **Báo cáo mới nhất: `PHASE 8.15-FIX — Tutorial Soft-lock & Reward Accuracy`** |
| [`docs/AUDIT_P8_11.md`](./docs/AUDIT_P8_11.md) | **Nhật ký kiểm toán toàn repo `P8.11–P8.13` (`AUD-001..AUD-031`, Chặng 0–8 + Phụ lục phạm vi)** |
| [`docs/OPEN_ITEMS.md`](./docs/OPEN_ITEMS.md) | **Danh sách hạng mục còn mở (`P8.3`, `P8.4`, `P9–P11`) & ghi nhận kiểm toán (`P8.10–P8.15-FIX`)** |
| [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) | **Checklist QA toàn diện trên Chrome MV3 thật (`Ca 1–37`)** |
| [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) | **Đặc tả nhịp Era 1–11 (`P6.10 / P6.11 / P6.12`)** & [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts) |
| [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) | **Đặc tả Shop / Kho / Build Bar / Đường & Nền (`P7.7..P7.9d`)** |
| [`docs/design_day_night.md`](./docs/design_day_night.md) | **Đặc tả Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng (`P8.1 / P8.1b`)** |
| [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) | Lịch sử quyết định & hằng số chốt từ Phase 1 → **`P8.15-FIX`** |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Quy ước quản lý `respond.md`, `docs/reports/` (`6` bản gần nhất), `docs/reports_archive/` & digest |
| [`docs/reports/`](./docs/reports/) | `6` báo cáo gần nhất (`p8_10_pre_qa`, `p8_11_audit`, `p8_12_audit_followup`, `p8_13_sleep_errorboundary`, `p8_14_tutorial`, `p8_15_tutorial_theme`) |
| [`docs/reports_archive/INDEX.md`](./docs/reports_archive/INDEX.md) | Mục lục ánh xạ `96` báo cáo lịch sử cũ & bản lưu `PROJECT_STATUS_full_2026-12-02.md` |
| [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) & [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Đặc tả sản phẩm, kiến trúc Chrome MV3, Schema **`v14`**, Message Protocol |
| [`docs/design_numbers.json`](./docs/design_numbers.json) & [`docs/ERA_ASSET_PLAN.md`](./docs/ERA_ASSET_PLAN.md) | Nguồn chân lý số liệu hiện hành & kế hoạch sprite |
