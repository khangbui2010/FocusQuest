# MILESTONE DIGEST — LỊCH SỬ QUYẾT ĐỊNH & THÔNG SỐ CHỐT (FOCUS QUEST)

> Tài liệu này lưu toàn bộ lịch sử quyết định kỹ thuật, kinh tế và sản phẩm theo trình tự thời gian thực, tách khỏi `PROJECT_STATUS.md` để `PROJECT_STATUS.md` chỉ giữ ảnh chụp trạng thái hiện tại.
> Mọi thông tin dưới đây trích trực tiếp từ báo cáo nghiệm thu gốc (đã sắp xếp trong `docs/reports/` và `docs/reports_archive/INDEX.md`), đồng bộ nhãn Phase `[P<phase>.<bước>]` theo [`docs/ROADMAP.md`](./ROADMAP.md). Chi tiết không có trong báo cáo nguồn được ghi rõ là *"không xác định từ nguồn"*.

---

## 1. NỀN TẢNG PHASE 1 – PHASE 5B.4.3C

### [P1–3] Phase 1–3 — Core Timer, State Machine, DNR Blocker & Pomodoro Flow
- **Ngày:** không xác định từ nguồn | **Tests:** `67` PASS *(lịch sử)* | **Nguồn:** `PROJECT_STATUS.md` lưu trữ (`docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md`)
- **Quyết định & Lý do:** Chọn Background Service Worker làm Single Source of Truth và khôi phục thời gian bằng wall-clock timestamps (`startedAt`, `totalPauseMs`) vì MV3 Service Worker bị Chrome suspend sau ~30s; tách DNR blocking (`main_frame` redirect `/blocked.html`, `FOCUS_BLOCK_RULE_BASE_ID = 20000`) khỏi UI.
- **Con số chốt:** Pause tối đa `2` lần/phiên, `5` phút (`300,000ms`)/lần tự resume (`src/core/session/`).
- **Trạng thái / Ràng buộc:** Không giữ timer trong RAM; Allowlist rỗng mặc định cho 2 profile mẫu.

### [P4] Phase 4 — Popup UI, Allowlist & Daily Stats
- **Ngày:** không xác định từ nguồn | **Tests:** `72` PASS *(lịch sử)* | **Nguồn:** `docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md`
- **Quyết định & Lý do:** Dùng React 19 + Tailwind CSS cho popup `400×600px`, giao tiếp qua `ExtensionClient` message protocol để UI luôn mỏng và không tự cộng thưởng.
- **Con số chốt:** Base Countdown `1.5C / 5.0XP` mỗi phút; Stopwatch `1.0C / 3.0XP` mỗi phút (ngưỡng `>= 5` phút); Multiplier `×1.0..×2.5` (`<30m..180m+`); XP bậc `L→L+1` cần `L×100` XP (`src/core/reward/`, `src/core/economy/levelSystem.ts`).
- **Ràng buộc:** Không có nút mở khóa tạm thời ở `blocked.html`.

### [P5.1] Phase 5A — Economy Foundation & Precision
- **Ngày:** không xác định từ nguồn | **Tests:** `251` PASS *(lịch sử)* | **Nguồn:** `docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md`
- **Quyết định & Lý do:** Chốt lưu trữ số thực IEEE-754 đầy đủ (không cắt/floor non) để tích lũy chính xác các phiên nhỏ có `%` bonus; `CoinBonus` chỉ nhân Coins, XP độc lập tuyệt đối.
- **Con số chốt:** `Coins = T × R_c × M(T) × (1 + B)`, `XP = T × R_x × M(T)` (`src/core/reward/rewardEngine.ts`).
- **Ràng buộc:** **Zero Passive Income** (không sinh Coin/XP thụ động).

### [P5.2] Phase 5B.1 – 5B.3.2 — GridMap, Building Catalog v2 & Atomic Coordinator
- **Ngày:** không xác định từ nguồn | **Tests:** không xác định từ nguồn | **Nguồn:** `docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md`
- **Quyết định & Lý do:** Dùng `StorageMutex` + rollback compensation quanh `setMultiple` (`executeCivilizationTransaction`) và synchronous `onCommitted` hook để tránh race condition và sai lệch `cachedBonuses`; mô hình ban đầu `20×20` / chunk `10×10` *(về sau đổi ở 4a-2)*.
- **Con số chốt:** 3 nhóm công trình (`DECORATIVE`, `FOCUS_SUPPORT`, `ECONOMY_EFFECT`); `STORAGE_KEYS.CIVILIZATION = 'fq_civilization'`.
- **Ràng buộc:** Không để UI tự ghi storage.

### [P5.2] Phase 5B.4.3B — Lifecycle Recovery & Pomodoro Correctness
- **Ngày:** không xác định từ nguồn | **Tests:** không xác định từ nguồn | **Nguồn:** `docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md`
- **Quyết định & Lý do:** Phân biệt SW restart vs Browser restart vs Extension reload; áp dụng **All-or-Nothing** cho Pomodoro Countdown (ngắt giữa chừng = `0C / 0XP`) và **Incremental** theo interval hoàn thành trọn vẹn cho Pomodoro Stopwatch (vẫn ghi toàn bộ phút thực tế vào Daily Stats).
- **Trạng thái / Ràng buộc:** Idempotency guard `rewardProcessed = true`, `notificationSent = true` (`src/background/sessionCoordinator.ts`).

### [P5.2] Milestone 5B.4.3C — Civilization-First UI, Sync Docs & Template Cleanup
- **Ngày:** `2026-11-12` → `2026-11-14` | **Tests:** `371` → `382` PASS | **Nguồn:** `docs/reports_archive/report_plan_5b43c.md` (kế hoạch + bản trùng `report_plan_5b43c_dup.md`), `report_docs_sync_5b43c.md`, `report_5b43c_final.md`, `report_template_cleanup.md`
- **Quyết định & Lý do:** Chuẩn hóa build MV3 đa entrypoint (`vite.config.ts` với `import.meta.dirname`), thêm 6 UI civilization (`MapGridView`, `BuildingCatalogPanel`, v.v.), gỡ thư viện template dư (`@google/genai`, `express`, `dotenv`, `motion`), khóa nút Upgrade ghi `"Milestone 5C"`.
- **Con số chốt:** `382/382` tests sau khi đưa `civilizationView.test.ts` vào suite chuẩn (`package.json`).
- **Ràng buộc:** `metadata.json` `majorCapabilities: []`, không giữ key/secret mẫu.

---

## 2. MILESTONE 5B.5 — UI REDESIGN, I18N, SPRITES, STATS & QUESTS

### [P5.3] Kế hoạch tổng thể Milestone 5B.5
- **Ngày:** không xác định từ nguồn *(trước `2026-11-13`)* | **Tests:** nền `382` PASS | **Nguồn:** `docs/reports_archive/report_plan_5b5.md`
- **Quyết định & Lý do:** Triển khai cải tổ UI/UX, i18n, sprite CC0, Quest & Stats **trước Milestone 5C** (Era progression) với chuỗi điều chỉnh `ĐC-1..ĐC-12`.
- **Ràng buộc:** Không phá vỡ công thức kinh tế và storage hiện hành.

### [P5.3] 5B.5 — Giai đoạn 1a: Nền tảng i18n lõi & Công tắc chuông (`chimeEnabled`)
- **Ngày:** `2026-11-13` | **Tests:** `390` PASS | **Nguồn:** `docs/reports_archive/report_5b5_1a.md`
- **Quyết định & Lý do:** Xây `src/i18n/` song ngữ EN/VI (Node test fallback `'en'`); dùng `chimeEnabled?: boolean` (`undefined` = bật) thay cho `soundEnabled` deprecated.
- **Con số chốt:** Message mới `SET_LANGUAGE`, `SET_CHIME_ENABLED` (`src/types/messages.ts`).
- **Ràng buộc:** Chưa làm `blocked.html` hay `_locales` (để cho 1b).

### [P5.3] 5B.5 — Giai đoạn 5a: 3 Tab đáy, Header gọn & Home Bản đồ
- **Ngày:** `2026-11-14` | **Tests:** `396` PASS | **Nguồn:** `docs/reports_archive/report_5b5_5a.md`
- **Quyết định & Lý do:** Đặt Home mặc định là màn Bản đồ văn minh (`CivilizationScreen`), gom điều hướng xuống thanh đáy (lúc này 3 tab `Quest | Start Focus | Stats`, giữ chỗ `"Coming soon"` cho Quest/Awards).
- **Con số chốt:** Header 2 hàng gồm Era badge, Coins, `Lv. X`, `?`, `EN|VI`, khiên profile.
- **Ràng buộc:** Giữ nguyên logic đặt/gỡ công trình.

### [P5.3] 5B.5 — Giai đoạn 5b: Start Focus & `ProfileBottomSheet`
- **Ngày:** `2026-11-14` | **Tests:** `411` PASS | **Nguồn:** `docs/reports_archive/report_5b5_5b.md`
- **Quyết định & Lý do:** Thay `ProfileAllowlistView` bằng `ProfileBottomSheet` ngay trên luồng Focus, đổi thuật ngữ thành `Focus Session`, chuyển `package.json` test sang glob `__tests__/ui/*.test.ts`.
- **Con số chốt:** Preset `15m / 25m / 45m / 60m` (`DurationPresetChips.tsx`), khóa đổi profile khi `RUNNING`/`PAUSED`.
- **Ràng buộc:** Chưa đổi màn hình đang chạy `STATE 2`.

### [P5.3] 5B.5 — Giai đoạn 5b-2 & 5b-3: Màn hình Đang Tập trung & Vá 3 lỗi
- **Ngày:** `2026-11-14` | **Tests:** `425` → `433` PASS | **Nguồn:** `docs/reports_archive/report_5b5_5b2.md`, `report_5b5_5b3.md`
- **Quyết định & Lý do:** Thêm `FocusSceneArea.tsx` + `running-control-card` 3 hàng, tách `src/i18n/locale.ts` để giảm shared chunk xuống `21.97 kB`, tách `sessionActions.ts` sửa `onSkipBreak` và sửa hiển thị thưởng Pomodoro Countdown ở simulator.
- **Con số chốt:** `<svg>` khung `viewBox="0 0 360 220"` phủ 100% vùng cảnh.
- **Ràng buộc:** Giữ tương thích tạm `sr-only` cho tới Giai đoạn 6.

### [P5.4] 5B.5 — Giai đoạn 4a & Sync `PROJECT_STATUS`
- **Ngày:** `2026-11-14` / `2026-11-15 (UTC)` | **Tests:** `445` PASS | **Nguồn:** `docs/reports_archive/report_5b5_4a.md`, `report_status_sync_4a.md`
- **Quyết định & Lý do:** Giải nén CC0 Kenney Tiny Town & Tiny Dungeon vào `public/assets/sprites/`, dùng SVG `PixelSprite` (gom RLE `<rect>`) và `TileImage` cắt sheet `192×176` thay cho ô màu trơn, mở `#sprites` gallery chỉ ở Web Preview.
- **Con số chốt:** Bảng màu `26` hex Tiny Town, `6` ma trận công trình Stone Age (`src/ui/components/civilization/spriteData.ts`).
- **Ràng buộc:** Miễn phí quyền mới, giữ fallback Lucide.

### [P5.4] 5B.5 — Giai đoạn 4a-2 (V1 & V2 ĐC-12): Bản đồ `8×8`, Chunk `4×4` & Tán lá
- **Ngày:** `2026-11-14` / `2026-11-15 (UTC)` | **Tests:** `456` → `455` PASS | **Nguồn:** `docs/reports_archive/report_5b5_4a2_v1.md`, `report_5b5_4a2_v2.md`
- **Quyết định & Lý do:** Chuyển bản đồ khởi đầu từ `20×20` (`10×10` chunk) xuống **`8×8`** (`2×2` chunk **`4×4`** = `64` ô) cho hợp mật độ công trình Stone; gỡ cây khỏi state game (`TerrainFeature`), đưa 100% cảnh quan & rừng tối sang lớp UI xác định `terrainDecor.ts` (`TERRAIN_DECOR_SEED = 5202402`) để tránh va chạm dữ liệu.
- **Con số chốt:** `INITIAL_GRID_WIDTH/HEIGHT = 8`, `CHUNK_WIDTH/HEIGHT = 4`, `INITIAL_TOTAL_CELLS = 64`, `CELL_SIZE = 32` (`src/core/civilization/constants.ts`).
- **Ràng buộc:** State `10×10` cũ bị `sanitizeCivilizationState` seed lại `8×8`.

### [P5.4] Milestone 5B.6a — Kinh tế mở rộng đất & Chọn chunk liền kề
- **Ngày:** `2026-11-14` / `2026-11-15 (UTC)` | **Tests:** `467` PASS | **Nguồn:** `docs/reports_archive/report_5b6a.md`
- **Quyết định & Lý do:** Bỏ `ExpansionDirection`, cho mở chunk `4×4` liền kề theo tọa độ `origin` (hỗ trợ âm); dùng công thức tăng giá tích lũy + cổng Player Level để chống mua tràn bản đồ sớm *(về sau công thức chi phí đổi sang cấp số cộng ở 5E-1)*.
- **Con số chốt:** *(Lúc 5B.6a)* `LAND_EXPANSION_BASE_COST = 60`, `requiredLevel = k + 2` (`src/core/civilization/landExpansion.ts`).
- **Ràng buộc:** Mở đất độc lập với Multiplier & CoinBonus; không reset khi đổi Era.

### [P5.3–5.4] Lô 5 Chặng A → E (4b, 5B.6b, 5-tab Navbar, 1b)
- **Ngày:** `2026-11-16` *(theo `PROJECT_STATUS.md`)* | **Tests:** `483` PASS | **Nguồn:** `docs/reports_archive/report_batch_a_to_e.md`
- **Quyết định & Lý do:** Sửa tương thích Node/Windows (`isNodeRuntime`, `fs.rmSync`), chuẩn hóa rừng chunk `4×4` + animation rìu chém `127` + rung `1150ms` (`5B.6b`), mở rộng `Navbar` lên **5 tab** (`Quests | Focus | Map | Awards | Stats`), hoàn thiện cảnh trại `4b` (3 nhân vật Tiny Dungeon `86/88/100`), CSP `blocked.js`, `_locales` và từ điển `352` khóa EN/VI (`1b` — **ĐÃ DUYỆT trên Chrome thật**).
- **Con số chốt:** `EXPANSION_AXE_TILE_INDEX = 127`, `680ms` lộ đất / `340ms` rung / `1150ms` tổng (`src/ui/components/civilization/expansionReveal.ts`).
- **Ràng buộc:** Không thêm host/permission mới trong `manifest.json`.

### [P5.4] Milestone 5B.6a-fix & 5B.5 — Giai đoạn 4a-3: Sửa `npm install`, Flaky Test & Rừng 6 mẫu `M1–M6`
- **Ngày:** `2026-11-16` | **Tests:** `483` → `485` PASS | **Nguồn:** `docs/reports_archive/report_5b6a_fix.md`, `report_5b5_4a3.md`
- **Quyết định & Lý do:** Nâng `esbuild` lên `^0.28.0` sửa ERESOLVE; đổi assertion `>` thành `>=` ở `pomodoroAlarmValidation.test.ts:268` vì in-memory timestamp trùng ms; sửa `TileImage.tsx` (không xuất song song `relative` + `absolute`), ghép cây rừng vùng khóa theo 6 mẫu `M1–M6` hạ mật độ xuống `~31.6–31.8%` dùng bụi `5` làm filler duy nhất.
- **Con số chốt:** `LOCKED_FOREST_OVERLAY_OPACITY = 0.44` (`terrainDecor.ts`).
- **Ràng buộc:** Không chạm logic `GridMap` hay schema.

### [P5.5] Kế hoạch & Milestone LOFI (`LOFI-1`, `LOFI-2` v1 & v2)
- **Ngày:** `2026-11-16` → `2026-11-17` | **Tests:** `490` (nền 4b) → `515` → `527` → `530` PASS | **Nguồn:** `docs/reports_archive/report_plan_music_player.md`, `report_lofi1.md`, `report_lofi2_v1.md`, `report_lofi2.md`
- **Quyết định & Lý do:** Kế hoạch ban đầu dự kiến đóng gói MP3 cục bộ (`report_plan_music_player.md`), nhưng ở `LOFI-1` **đổi sang stream HTTPS online** từ `FocusQuest-LOFI-archive` qua Chrome Offscreen Document (`Chrome >= 116`) để `dist/` giữ `0` file audio; lưu `positionSec` mỗi `5s` thay cho silent-audio keepalive; đến `LOFI-2` khóa mini-player chỉ hiện khi phiên `RUNNING`/`PAUSED`, bỏ checkbox auto-stop/play-during-break (nhạc dừng hẳn khi kết thúc phiên, không tự phát khi start, Pause/Break không ngắt nhạc), chuyển trời `FocusSceneArea` sang ban ngày sáng.
- **Con số chốt:** `minimum_chrome_version: "116"`, cache catalog TTL `6h`, `max 200` tracks, SPDX whitelist (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-3.0`, `CC-BY-SA-3.0`, `CC-BY-SA-4.0`).
- **Trạng thái / Ràng buộc:** `LOFI-1/1b/2` **ĐÃ DUYỆT trên Chrome thật**; gọi LOFI hooks ngoài `StorageMutex`; `0` audio trong `public/` & `dist/`.

### [P5.6] Milestone UX — Giai đoạn `UX-1`, `UX-2`, `UX-3`, `UX-4`
- **Ngày:** `2026-11-17` → `2026-11-18` | **Tests:** `531` (`UX-1`) → `551` (`UX-2`) → `554` (`UX-3`) → `561` (`UX-4`) PASS | **Nguồn:** `docs/reports_archive/report_ux1.md`, `report_ux2.md`, `report_ux3.md`, `report_ux4.md`
- **Quyết định & Lý do:**
  - `UX-1`: `isInFocusSession` thuần theo snapshot, ẩn `Navbar` khi trong phiên, thay nút kết thúc bằng `Exit`/`Thoát` gọi `RESET_SESSION`, chọn profile 1 chạm.
  - `UX-2`: Sửa màn kết thúc `POMODORO_COUNTDOWN` `ABANDONED/INTERRUPTED` luôn hiện `+0C / +0XP`, đổi nhãn khi chạy thành `"Projected Reward"` / `"Thưởng dự kiến"`.
  - `UX-3`: Đưa lớp tối lên trên cây (`LOCKED_TREE_DARKEN_FACTOR = 1.0`), bỏ viền từng ô mở, snap zoom bội `1/16` chống seam.
  - `UX-4`: Tạo `getSessionRewardPreview` dùng chung cho 4 trạng thái UI, hàm `formatRewardAmount` half-up max 2 chữ số thập phân (chuỗi thuần), tách `notificationFormatter.ts` khỏi `ui/`.
- **Trạng thái / Ràng buộc:** Toàn bộ `UX-1..UX-4` **ĐÃ DUYỆT trên Chrome thật**; 0 thay đổi công thức `RewardEngine` hay lưu trữ IEEE-754.

### [P5.3 / P5.6] 5B.5 — Giai đoạn 3 (`Stats Engine` & `StatsBarChart`), 2a (`Pure Quest Engine`), `UX-5`, `2b`, `5c`, `6+7` (Đóng 5B.5)
- **Ngày:** `2026-11-18` → `2026-11-19` | **Tests:** `545` (`3`) → `574` (`2a`) → `579` (`UX-5`) → `595` (`2b`) → `604` (`5c`, +bản trùng `report_5b5_5c_dup.md`) → `605` (`6+7`) PASS | **Nguồn:** `docs/reports_archive/report_5b5_3.md`, `report_5b5_2a.md`, `report_ux5.md`, `report_5b5_2b.md`, `report_5b5_5c.md`, `report_5b5_6_7.md`
- **Quyết định & Lý do:**
  - `Giai đoạn 3`: Số học lịch Gregory thuần (hỗ trợ 29/02, neo ngày địa phương) + `<StatsBarChart>` SVG thuần không cài lib chart.
  - `Giai đoạn 2a & 2b`: Lưu `fq_quests` (`CURRENT_SCHEMA_VERSION = 3`), reset Thứ Hai/00:00 địa phương, anti-clock-rollback (`recentClaimedKeys` ring `14`), claim thưởng phẳng không ghi vào `fq_daily_stats`, quyết toán nguyên tử `SESSION + ECONOMY + DAILY_STATS + QUESTS` dưới `StorageMutex`.
  - `UX-5`: Vẽ toàn bộ địa hình vào **1 `<canvas>` duy nhất** (`TerrainBitmapCanvas`) triệt tiêu 100% sub-pixel hairline ở mọi DPR `1..3` / zoom / pan.
  - `5c & 6+7`: Bật tab `Quests` & `StatsView` (`Day/Month/Year`, khóa `Focus Streak` theo `elder_hut`), badge `unclaimedQuestCount` (`0 / 1..9 / 9+`), `98` ErrorCodes chuẩn hóa, `RewardHelpModal` động `533` khóa EN/VI, sửa `POMODORO_STOPWATCH` `EXTENSION_DISABLED` hiển thị `+0`.
- **Con số chốt:** Cap Quest bất biến: **Daily `40C · 100XP`**, **Weekly `150C · 370XP`** (`src/core/quests/questCatalog.ts`).
- **Trạng thái:** Toàn bộ **Milestone 5B.5 (`1a..7`) & `UX-5` ĐÃ DUYỆT trên Chrome thật & ĐÓNG CHÍNH THỨC**.

### [P5.6] Milestone `UX-6` & `UX-5.1`
- **Ngày:** `2026-11-19` → `2026-11-20` | **Tests:** `609` (`UX-6`) → `614` (`UX-5.1`) PASS | **Nguồn:** `docs/reports_archive/report_ux6.md`, `report_ux51.md`
- **Quyết định & Lý do:** `UX-6` thêm `finalFocusMinutes?` tùy chọn trên `SessionSnapshot` và `getFrozenSessionFocusMinutes` để đóng băng số phút/thưởng màn kết thúc khi máy sleep trước khi bấm `Exit`; `UX-5.1` giữ nguyên pan/zoom khi vào Expansion Mode, trượt camera mượt `600ms` (`easeInOutCubic`) tới chunk và bù độ lệch world sau mở đất về Tây/Bắc.
- **Trạng thái / Ràng buộc:** `UX-6` & `UX-5.1` **ĐÃ DUYỆT trên Chrome thật**; 0 thay đổi schema v3 hoặc công thức thưởng.

---

## 3. MILESTONE 5C-1, VILLAGER V1–V5.2, CLEANUP-1, 5D & 5E (CHƯA QA CHROME THẬT)

### [P5.7] Milestone 5C — Giai đoạn 5C-1: Nâng cấp, Hoàn tiền 50% & Build Limit
- **Ngày:** `2026-11-20` | **Tests:** `625` PASS | **Nguồn:** `docs/reports_archive/report_5c1.md`
- **Quyết định & Lý do:** Mở `UPGRADE_BUILDING` (với khóa lạc quan `expectedLevel`) cho nhóm `ECONOMY_EFFECT` (`maxLevel = 5`, Level gate `minPlayerLevel + L`), hoàn tiền phá dỡ `50%`, và giới hạn `MAX_ECONOMY_EFFECT_BUILDINGS = 4` mỗi loại để chặn spam vô hạn.
- **Con số chốt:** `BUILDING_DEMOLISH_REFUND_RATE = 0.5`, `MAX_ECONOMY_EFFECT_BUILDINGS = 4`, `543` khóa EN/VI, `107` ErrorCodes (`src/core/civilization/constants.ts`, `buildingUpgrade.ts`).
- **Trạng thái:** Hoàn tất, chưa QA trên Chrome thật.

### [P5.8] Milestone Villager V1–V5 (gồm V2 revert theo V2-E & V3/V4/V5)
- **Ngày:** `2026-11-22` *(V1 revert ngày không xác định từ nguồn)* | **Tests:** `632` (V1/revert) → `650` (V2) → `658` (V3) → `664` (V4) → `683/692` (`107/107` V5) | **Nguồn:** `docs/reports_archive/report_villager_v1.md`, `report_villager_v2.md`, `report_villager_v3.md`, `report_villager_v4.md`, `report_villager_v5.md`
- **Quyết định & Lý do:** V1 tích hợp 3 sprite `64×64` (`elder`, `crafter`, `woodworker`), V2 từng dừng revert theo nguyên tắc allowlist V2-E rồi triển khai lại hoàn chỉnh với **`stone_age_study_cave` (`3×3`, `48×48`, `MAX_VILLAGE_CAVES = 1`, `Lv.1..5` chứa `2..10` dân, chặn phá khi còn dân `CIV_CAVE_HAS_VILLAGERS`)** + Schema **v4** (`v4_villagersSchema.ts`); V3 thêm đi lại thuần UI trong RAM (`BFS <= 12` bước, interval `700ms`, không ghi storage); V4/V5 triển khai buff vai trò (`Crafter`, `Woodworker`, `Elder`, `Complete Tribe`) & cân bằng lần 1 (`V5`).
- **Con số chốt:** `CURRENT_SCHEMA_VERSION = 4` (`v4_villagersSchema.ts`). *(Hằng số kinh tế V5 được thay bởi V5.2 ngay sau CLEANUP-1).*

### [P5.8] Milestone CLEANUP-1 — Xanh toàn Repo & Rào chắn Tĩnh i18n
- **Ngày:** `2026-11-22` | **Tests:** `693` PASS (`0` fail) | **Nguồn:** `docs/reports_archive/report_cleanup1.md`
- **Quyết định & Lý do:** Sửa `9` test fail pre-existing + lỗi TS `header.levelShort` + chuỗi hardcode `Lv.{inst.level}` từ 5C-1 + placeholder lặp ở V2; bổ sung **`i18n Static Key-Usage Guard`** (`__tests__/ui/i18nStaticGuard.test.ts`) ép parity EN/VI mọi `t(...)` và đặt kỷ luật `lint = 0`, `test = 100% PASS` cho mọi mốc sau.
- **Con số chốt:** `582 / 582` khóa EN/VI parity.

### [P5.8] Milestone Villager V5.2 — Tái cân bằng Nhịp độ Stone Age & Điều kiện Bronze
- **Ngày:** `2026-11-23` | **Tests:** `693` PASS | **Nguồn:** `docs/reports_archive/report_villager_v5_2.md`
- **Quyết định & Lý do:** Hạ ~×0.5 `baseCost` Stone và giá tuyển dân `25 × 1.35^n` để người chơi đạt điều kiện Stone → Bronze trong `~5–7 ngày` (3h/d) hoặc `~2 tuần` (1–2h/d) thay vì quá lâu ở V5; tăng buff để việc tuyển đủ 3 vai trò rút ngắn `1–3` ngày.
- **Con số chốt (`buildingCatalog.ts`, `constants.ts`, `villagerBuffs.ts`, `eraRules.ts`):** `Campfire 4`, `Totem 8`, `Cave 12 (×1.75)`, `Elder's Hut 20`, `Foraging 15 (×1.6)`, `Granary 30 (×1.8)`; tuyển dân `round(25 × 1.35^n)`; `Crafter +5%/max +40%`, `Elder -6%/max -30%`, `Woodworker -5%/max -40%`, `Complete Tribe +10%` → trần Stone `+150%`; điều kiện Bronze (`chưa bật`): `500m`, `Lv.9`, `500C`, `3` mở đất, đủ `3` vai trò, sàn công trình (`3,907 + 500 = 4,407C`); `entryFloor = 5`.
- **Trạng thái / Ràng buộc:** `era = 'STONE_AGE'`, giữ nguyên không kích hoạt chuyển Era.

### [P5.9] Milestone 5D-1 — Quest Pool 19 Nhiệm vụ theo 3 Khe & Schema v5
- **Ngày:** `2026-11-23` | **Tests:** `698` PASS | **Nguồn:** `docs/reports_archive/report_5d1.md`
- **Quyết định & Lý do:** Nâng cấp `QuestEngine` lên pool **19 nhiệm vụ** (Daily `9` = 3/khe; Weekly `10` = 3+3+4) chọn xác định bằng FNV-1a + Murmur3 (`0` reroll tay, không lặp kỳ trước); đổi `daily_two_sessions_30` sang `daily_deep_hour` (`>=60m`) để hồ sơ `1×60m`/ngày qua 100% Khe A & B, gắn nhãn `Hard` cho `weekly_tenacity_10`.
- **Con số chốt:** `CURRENT_SCHEMA_VERSION = 5`, `CURRENT_QUEST_STATE_VERSION = 2` (`v5_questPoolSchema.ts`); `616 / 616` khóa EN/VI; giữ nguyên trần `40C/100XP` Daily & `150C/370XP` Weekly.

### [P5.10] Milestone 5E-1, 5E-1b, 5E-1c — Công việc Xây dựng theo Đội dân làng, Schema v6 & Hàng rào Công trường
- **Ngày:** `2026-11-25` | **Tests:** `715` (`5E-1`) → `712` (`5E-1b`) → `715` (`5E-1c`) PASS | **Nguồn:** `docs/reports_archive/report_5e1.md`, `report_5e1b.md`, `report_5e1c.md`
- **Quyết định & Lý do:**
  - `5E-1`: Đưa xây dựng/nâng cấp/mở đất vào hàng đợi FIFO (`MAX_ACTIVE_CONSTRUCTION_JOBS = 4`) tiến triển **chỉ bằng giây Focus hoàn thành** (`Zero Passive Income`); thêm **Founder Villager** miễn phí (`SELECT_FOUNDER`, 0 chỗ Hang) để giải quyết bế tắc `0` thợ đầu game; đổi mở đất sang **cấp số cộng bậc thang** (`30, 40, ..., k=20 -> 355`); đổi tên hiển thị Cave → **`Rock Shelter` / `Hang trú ẩn`**.
  - `5E-1b & 5E-1c`: Thêm giàn gỗ nâng cấp `.fq-construction-scaffold`, đồng hồ `clock_tiles_16.png`, chiếu `1s` UI (`projectJobs`), và `ConstructionFence` 4 cọc gỗ viền rìa trong suốt để lộ sprite 4 giai đoạn bên trong.
- **Con số chốt (`jobs.ts`, `v6_constructionJobsSchema.ts`, `landExpansion.ts`):** `CURRENT_SCHEMA_VERSION = 6`; hủy việc hoàn `100%` chưa chạy / `50%` đã chạy (hủy nối tầng upgrade trên cùng công trình); `122` ErrorCodes; `666` khóa EN/VI.

### [P5.10] Milestone 5E-2 & 5E-2b — Dọn Map, Giao việc Trước phiên, Cảnh Focus `1–4` Ô & GOD MODE Dev-Only
- **Ngày:** `2026-11-25` | **Tests:** `725` (`5E-2`) → `738` (`5E-2b`) PASS | **Nguồn:** `docs/reports_archive/report_5e2.md`, `report_5e2b.md` (cộng bản trùng `report_5e2b_dup.md`)
- **Quyết định & Lý do:** Gỡ dụng cụ lơ lửng khỏi Map về `FocusSceneArea` (chỉ vung khi đang Focus & không reduced-motion); thêm thẻ `Giao việc` (`assignedJobIds`, `autoContinueJobs`, `validateSessionJobAssignment`) trước phiên để ưu tiên job thay cho FIFO cứng; ở `5E-2b` chuẩn hóa tỉ lệ dân `1` ô = `32px` + cầm công cụ trên tay (`civilizationScale.ts`) và tách toàn bộ `GOD MODE (dev)` vào `src/dev/` để Vite production build strip `100%` (`0 B` trong `dist/`).
- **Con số chốt:** `128` ErrorCodes (`6` mã `SESSION_*`); `689` khóa EN/VI; `vite.config.ts` ép `NODE_ENV = 'production'` khi build chuẩn.

### [P5.11] Milestone 5D-2 + 5E-3 (Gộp) — Hệ thống `Awards` Thật, Schema v7 & Hoạt ảnh Dân vào Hang
- **Ngày:** `2026-11-26` | **Tests:** `768` PASS | **Nguồn:** `docs/reports_archive/report_5d2_5e3.md`
- **Quyết định & Lý do:** Thay `"Coming soon"` tab Awards bằng **`13` thành tựu Stone Age** (nhiều bậc `Lv.1..Lv.5` + `2` đơn bậc `Achieved`, mở khóa một chiều vĩnh viễn, **`0` Coins / `0` XP / `0` thu nhập thụ động**, backfill `seen: true` qua Schema v7); sửa `Builder` chỉ tăng khi xây hoàn thành và chặn spam công trình rẻ bằng cap `Campfire <= 3`, `Totem <= 3`, `Elder's Hut <= 2` (`17` nhà tổng >= ngưỡng `Lv.5 = 15`); `5E-3` thêm hoạt ảnh dân mới tuyển đi vào cửa Hang (`<= 3000ms`, `<= 3` luồng, offscreen guard, `0` ghi storage).
- **Con số chốt (`awardsCatalog.ts`, `constants.ts`, `v7_awardsSchema.ts`):** `CURRENT_SCHEMA_VERSION = 7`; `MAX_CAMPFIRE_BUILDINGS = 3`, `MAX_TOTEM_BUILDINGS = 3`, `MAX_ELDER_HUT_BUILDINGS = 2`; `player_level` `3/5/10/15/20`, `builder` `1/3/6/10/15`; `131` ErrorCodes; `756` khóa EN/VI.
- **Ràng buộc:** Không cộng bất kỳ buff/tiền nào từ Awards.

---

## 4. MILESTONE 5G, 5C-2, 5C-3, 5G-2 & ERA-2 (CHUỖI TÍCH HỢP ERA & ASSET)

### [P5.12] Milestone 5G — Tích hợp Bộ Asset theo Era & Đổi tên Totem
- **Ngày:** `2026-11-26` | **Tests:** `775` PASS | **Nguồn:** `docs/reports_archive/report_5g.md`
- **Quyết định & Lý do:** Tích hợp asset Era (`tool_skins_16.png` 4×3, 3 dân Bronze `smith`/`merchant`/`mason`, 10 công trình Bronze đầu tiên) ở chế độ **cô lập chỉ xem/hiển thị** mà chưa kích hoạt luật Bronze Age; đổi tên `stone_age_totem` → **`Standing Stone` / `Đá dựng`**.
- **Con số chốt:** `public/assets/sprites/era/tool_skins_16.png`, `EraToolTileIcon` (`TileImage.tsx`), `0` thay đổi luật chơi/kinh tế/schema `v7`, `civilization.era` vẫn `'STONE_AGE'`.

### [P6.1] Milestone 5C-2b — Thiết kế & Mô phỏng Cân bằng Bronze Age
- **Ngày:** `2026-11-27` | **Tests:** `771` *(ghi nhận trong báo cáo; nguyên nhân giảm nhẹ từ `775`: không xác định chi tiết từ nguồn — có thể do cách chạy/đếm trước/sau 5G)* | **Nguồn:** `docs/reports_archive/report_5c2b.md`
- **Quyết định & Lý do:** Lập đặc tả `docs/BRONZE_AGE_DESIGN.md` & simulator `scripts/simulateBronzeAge.ts` cho 10 công trình Bronze + 3 dân làng Bronze + trần `+250%` trước khi viết code `src/`.
- **Con số chốt:** Đặt mục tiêu Bronze tổng ~`108` ô, `5` câu hỏi mở để chủ dự án chốt ở `5C-2a`/`5C-2c`.

### [P6.1] Milestone 5C-2a — Engine & UI Chuyển Era `Stone → Bronze` (Công tắc TẮT)
- **Ngày:** `2026-11-28` | **Tests:** `780` PASS | **Nguồn:** `docs/reports_archive/report_5c2a.md`
- **Quyết định & Lý do:** Tạo công tắc **`ERA_ADVANCE_ENABLED = false`** khóa mặc định để chuẩn bị cơ chế chuyển Era an toàn cho bản production; giao dịch `ADVANCE_ERA` ghi nguyên tử đúng `['fq_civilization', 'fq_economy']` (`skipAwardsEvaluation: true`) dưới `StorageMutex`.
- **Con số chốt (`eraRules.ts`, `constants.ts`):** `ERA_ADVANCE_ENABLED = false`, `136` ErrorCodes, `790` khóa EN/VI.

### [P6.2] Milestone 5C-2c-1, 5C-2c-1b, 5C-2c-1c — Tích hợp 10 Công trình Bronze, Hardening & Đối soát Số liệu
- **Ngày:** `2026-11-28` → `2026-11-30` | **Tests:** `789` (`5C-2c-1`) → `805` (`5C-2c-1b`) → `808` (`5C-2c-1c`) PASS | **Nguồn:** `docs/reports_archive/report_5c2c1.md`, `report_5c2c1b.md`, `docs/reports_archive/report_5c2c1c.md`
- **Quyết định & Lý do:** Tích hợp 10 công trình Bronze (`2` Decorative + `3` Focus Support incl. `bronze_longhouse`, `bronze_scribe_hall`, `bronze_town_hall` preset `[75,90,120]` + `5` Economy tới `Lv.10`), vá sai số tổng công trình Bronze trong doc (`16 → 17` công trình / `108` ô) và tổng phí tuyển 10 dân Stone (`1,365C` `n=0..9` / `1,843C` có Founder `n=1..10`), đồng bộ `docs/design_numbers.json` bằng test tự động `designNumbersSync5c2c1c.test.ts` và lập `docs/test_inventory.md`.
- **Con số chốt:** Trần `CoinBonus` theo Era (`+150%` Stone / `+250%` Bronze+ trong `eraRules.ts`); `139` ErrorCodes; `837` khóa EN/VI; `ERA_ADVANCE_ENABLED = false`.

### [P6.2] Milestone 5C-2c-2 — Dân làng Bronze Age & Chốt `entryFloor` Phương án A
- **Ngày:** `2026-11-30` | **Tests:** `815` PASS | **Nguồn:** `docs/reports_archive/report_5c2c2.md`
- **Quyết định & Lý do:**
  - Chọn **Phương án A (`A_preserve_actual_level`)** cho `entryFloor`: giữ nguyên cấp thực tế công trình cũ khi sang Era thay vì nâng miễn phí hoặc khóa cứng, để bảo toàn công bằng đầu tư và đơn giản migration.
  - Tách riêng `bronzeVillagers?: readonly BronzeVillager[]` tuyển tại `bronze_longhouse` (`2×Lv`, `120×1.28^n`, max `10`, `maxPerRole = 4`, tổng thợ `21`), buff không chồng lấn (`Smith` `-5%..-20%` `place` cost, `Merchant` `+5%..+20%` `CoinBonus`, `Mason` `-5%..-20%` thời gian `place/upgrade` sàn `60s`, `Bronze Guild +10%`).
- **Con số chốt:** `144` ErrorCodes, `862` khóa EN/VI, `CURRENT_SCHEMA_VERSION = 7`, `ERA_ADVANCE_ENABLED = false`.

### [P6.2] Milestone 5C-2c-3 — Hoàn thiện Chuyển Era `Stone → Bronze`, Web Preview & Nghiệm thu 5C
- **Ngày:** `2026-11-30` | **Tests:** `828` PASS | **Nguồn:** `docs/reports_archive/report_5c2c3.md`
- **Quyết định & Lý do:** Gia cố `LevelSystem.calculateLevel` theo nghiệm đóng O(1); thêm `.fq-era-celebrate` (tôn trọng `prefers-reduced-motion`) và công cụ xem thử `era_ready`, `bronze_started`, `Preview Era Switch` (`DEV_SET_ERA_ADVANCE_OVERRIDE`) cô lập trong `src/dev/` để QA trên Web Preview mà không cần bật cờ thật ở production.
- **Trạng thái:** `ERA_ADVANCE_ENABLED = false` mặc định; `0 B` dev code trong `dist/` (`34` tệp, `1,432,735 B`).

### [P6.3] Milestone 5C-3 — Era Advance Readiness (B) & Thiết kế/Triển khai Iron Age (C)
- **Ngày:** `2026-12-01` | **Tests:** `843` PASS (`136` tệp) | **Nguồn:** `docs/reports_archive/report_5c3.md`
- **Quyết định & Lý do:**
  - **Phần B (Readiness):** Gắn biến build-time `__FQ_ERA_ADVANCE_ENABLED__` (`vite.config.ts`) từ `VITE_ERA_ADVANCE === 'true'` (`false` mặc định ở production), chứng minh **"Đường lui"** an toàn (tắt cờ không tụt Era hay hỏng save `BRONZE_AGE`/`IRON_AGE`), phát hành `docs/QA_ERA_ADVANCE.md` & `docs/RELEASE_ERA_ADVANCE.md`.
  - **Phần C (Iron Age):** Bổ sung `10` công trình Iron (`5` Economy tới `Lv.15`, `iron_hall` chứa `10` dân Iron, `iron_chronicle_archive` mở `Iron Mastery`, `iron_senate` preset `60/90m`), `3` dân Iron (`metallurgist` `-5%..-20%` phí tuyển mọi Era, `broker` `+5%..+20%` CoinBonus, `architect` `-5%..-20%` thời gian mở đất sàn `60s`, `Iron Guild +10%`, tuyển `200×1.20^n`, tổng thợ `31`), **`5` thành tựu Iron (`18` tổng)**, chia trần `CoinBonus` theo 3 Era **`+150% / +250% / +350%`** để giữ động lực nâng cấp qua từng kỷ nguyên mà không lạm phát quá mức, và dùng filter `hue-rotate(195deg)` cho dân Iron (`0` PNG mới).
- **Con số chốt (`design_iron_age.md`, `design_numbers.json`, `eraRules.ts`):** `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS` (`2,000C`, `Lv.27`, `3,600m`, `8` exp, `10` Bronze, `6` roles); `upgradeCap = 15`; `941` khóa EN/VI; `149` ErrorCodes; `ERA_ADVANCE_ENABLED = false`.

### [P6.4] Milestone 5G-2 — Thay Bộ Asset Bronze Age (Cận Đông) & Dân làng Stone Age Đồng bộ Phong cách
- **Ngày:** `2026-12-01` | **Tests:** `847` PASS (`137` tệp) | **Nguồn:** `docs/reports_archive/report_5g2.md`
- **Quyết định & Lý do:** Tích hợp nguyên vẹn gói vẽ tay Cận Đông gạch bùn thay cho bộ nhà trung cổ trong `bronzeSpriteData.ts` (`reusedTiles: []`) + `bronzeConstructionSpriteData.ts`, cập nhật hàng 1 `tool_skins_16.png` (khóa SHA-256 hàng 0 & 2), và thay 6 sheet dân `64×64` (`elder`, `crafter`, `woodworker`, `smith`, `merchant`, `mason`) với góc nhìn nghiêng `walk_right` lật chính xác sang `walk_left`.
- **Con số chốt:** `eraAssets5g2.test.ts` (`+4` tests); `dist/` `34` tệp (`1,510,733 B`); `ERA_ADVANCE_ENABLED = false`; `0` quyền `manifest.json` mới.

### [P6.5] Milestone ERA-2 — Thiết kế lại Hệ thống Era & Dòng Công trình Thống nhất (Chỉ Thiết kế + Mô phỏng)
- **Ngày:** `2026-12-02` *(ước theo mtime / phiên nối tiếp; báo cáo không ghi trường ngày)* | **Tests:** `847` PASS *(không đụng `src/`/`__tests__/`)* | **Nguồn:** `docs/reports/report_era2.md`
- **Quyết định & Lý do:** Trước khi bật `ERA_ADVANCE_ENABLED`, thiết kế gộp `26` công trình rời rạc (trùng `COIN_BONUS`) thành **`10` dòng công trình thống nhất** mỗi dòng 1 hiệu ứng duy nhất, giữ footprint cố định theo Stone (`O2`), hợp nhất `foraging_post + food_cache → line_provisions 2×2` (kèm hoàn tiền 100% khi migrate `v7→v8`), bỏ checklist Era phức tạp sang **2 điều kiện `Coins + minTotalFocusMinutes` (`D1`)**, áp dụng `Level-Band` skin (`D4`), và đặt trần kết hợp Building+Villager theo làn (`O4`).
- **Con số đề xuất trình duyệt (chưa code):** `107` ô (`10` dòng), 3 phương án nhịp độ `O5` (`SHORT 1,200C/6,000C`, `MEDIUM 1,600C/12,000C`, `LONG 2,000C/20,000C`), các lựa chọn `O3` (dân làng) & `O6` (đặt mới `Lv.1` ở Era sau); xuất bộ PNG tham chiếu Stone tại `docs/assets/stone_buildings/` và simulator `scripts/simulateEra2.ts` *(lưu ý tồn đọng từ ERA-2: `scripts/simulateEra2.ts` có 3 lỗi `TS2367` khi chạy `tsc --noEmit`)*.
- **Trạng thái:** **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT các điểm mở `O1–O6`**; `src/`, `public/`, `__tests__/`, schema `v7`, `ERA_ADVANCE_ENABLED = false` giữ nguyên 100%.

### [P6.9] Milestone DOC-1 — Tái cấu trúc Tài liệu & Lịch sử Báo cáo (Chỉ Tài liệu)
- **Ngày:** `2026-12-02` | **Tests:** `847` PASS *(3 lượt)* · `dist/` `34` tệp (`1,510,800 B`) | **Nguồn:** `docs/reports/report_doc1.md`
- **Quyết định & Lý do:** Rút gọn `PROJECT_STATUS.md` từ `120,756 B → 8,116 B` thành bản Snapshot, lưu nguyên văn bản đầy đủ vào `docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md`, tổng hợp lịch sử vào `docs/MILESTONE_DIGEST.md`, lập quy ước `docs/WORKFLOW.md` (chỉ giữ `1` `/respond.md` ở gốc + tối đa `6` báo cáo gần nhất ở `docs/reports/` + kho lưu trữ `docs/reports_archive/` có `INDEX.md`).
- **Ràng buộc:** `0` xóa file, `0` sửa mã nguồn (`src/`, `public/`, `__tests__/`, `scripts/`).

### [P6.5] Milestone ERA-2b — Chỉnh lại Thiết kế Era & Simulator (Chỉ Thiết kế + Mô phỏng)
- **Ngày:** `2026-12-02` | **Tests:** `847` PASS · `npm run lint` **`0` lỗi toàn repo** | **Nguồn:** `docs/reports_archive/report_era2b.md`
- **Quyết định đã chốt từ Chủ dự án (`O1–O6`):** Giữ `O1`, `O2`; chốt **`O3-A`** (3 bể dân dùng chung `line_dwelling`), **`O4`** (trần kết hợp theo làn), **`O5-B (Medium)`**, **`O6-B`** (đặt mới ở `Lv.1` + badge & preview); chốt **`#10 = line_guildhouse (3×3)`** + `line_council` Band 3 tái sử dụng `iron_senate (4×3)` → **`104` ô**, tiết kiệm `1` sprite `64×48` (`12` tái sử dụng + `11` vẽ mới = `23` sprite).
- **Điều chỉnh kỹ thuật qua kiểm toán B1–B5 (`scripts/simulateEra2.ts`):**
  - Sửa `3` lỗi `TS2367` (`era` lưu trong `simState`) → `npm run lint` xanh 100% repo.
  - **B1/B2:** Điều chỉnh `line_provisions` (`base=16`, `20m` place, `+10%/lv` Lv1–3 / `+2%` Lv4–5 / `+3%` Lv6–15, slot `#5=4×`, `#6=10×`) và ngưỡng `MEDIUM` sang **`2,200C + 480m` (S→B)**, **`12,000C + 2,100m` (B→I)** → mọi hồ sơ `1h/2h/4h/d` đạt **`25.0%–30.8%` (S→B)** và **`49.2%–57.1%` (B→I)** (`>= 20%` PASS), và **Coins luôn là nút thắt 100%**.
  - **B3/B4:** `line_hearth` (`2C/1.04`, gộp giảm đặt+mở đất `net=+153C`), `line_survey` (`RECRUIT_COST` `net=+1,091C`), `line_council` (`maxLv=1/2`, `403C`, `0` cấp chết), `line_guildhouse` (`IRON_HEAVY_UPGRADE -10%`, `net=+2,474C`), `line_monument` (`15m`, giảm `place+expand` `-24%/-25%`), `line_aqueduct` (`ALL_JOB_TIME -15%`, đẩy trần Iron `40%→50%` sàn `>=60s`, cứu `~21` phiên `60m`).
  - **B5:** Đính chính `"~205C"` (`sum Lv1→6 = 248C`; `Lv5→6 = 67C`; `Lv10→11 = 205C`) và khóa lệch biên `O6-B` bằng hệ số slot (`#5=4×`, `#6=10×`: `15.41` vs `16.33 C/+1%`).
- **Trạng thái:** Đã được Chủ dự án phản hồi định hướng tiếp sang `ERA-2c` (đa hiệu ứng, đường cong mượt, chủ đề Cận Đông/Iron).

### [P6.5] Milestone ERA-2c — Công trình Nhiều Hiệu ứng, Đường cong Mượt, Chỉnh Chủ đề (Chỉ Thiết kế + Mô phỏng)
- **Ngày:** `2026-12-03` | **Tests:** `847` PASS · `npm run lint` **`0` lỗi toàn repo** | **Nguồn:** `docs/reports/report_era2c.md` *(đã duyệt & triển khai sang `ERA-3` Hướng A)*
- **Quyết định & Lý do (`Q1–Q3`, `B1–B5`):**
  - **Đường cong mượt (`Q2`):** Thay đường cong `line_provisions` giật bậc (`10%→2%→3%`) bằng `[6.5, 7.0, 7.0, 7.5, 7.5 | 7.5, 7.5, 8.0, 8.0, 8.0 | 8.0, 8.0, 8.5, 8.5, 8.5]%` (tổng `+116%/cụm`, `maxStep = 1.08×`, `0` tụt bậc) với `baseCost = 8C`, `mult = 1.24`, `placeSeconds = 600` (10m), giữ hệ số slot `O6-B Slot-Scaled` (`#5 = 4×`, `#6 = 10×`). Toàn bộ `18` đường cong hiệu ứng của `10` dòng đều `monotonic = YES`, `zero = NO`, `maxStep = 1.00×..1.25×`.
  - **Công trình nhiều hiệu ứng từ `Lv.1` (`Q3`):** `7/10` dòng mang `2–3` hiệu ứng kích hoạt ngay từ `Lv.1` (`*Primary` luôn là làn khác với `Secondary`), `3/10` dòng giữ `1` hiệu ứng thuần số (`line_provisions`, `line_dwelling`, `line_council`); `line_hearth` làm **Trạm Nền Móng** thuần giảm xây (`BUILD_COST -20.2%` + `BUILD_TIME -25.1%`), `line_survey` gộp giảm `RECRUIT_COST -26%` + `LAND_COST -27%` + `EXPAND_TIME -26.8%`. Tổng cộng dồn tôn trọng `12` làn sub-cap (`O4`) không làn nào chạm trần quá sớm hay triệt tiêu nhau (`line_workshop` chỉ thu `coinGain 1,686C` so với `line_wisdom 7,356C`).
  - **B1–B5 Verified:** `1h/2h/4h/d` đạt **`23.1% / 28.6% / 25.0%` (S→B)** và **`52.3% / 57.9% / 61.9%` (B→I)** (`>= 20%` PASS); Anti-Skip `5m/10m/15m/25m` không nhảy cóc; `O6-B Slot-Scaled` giữ giá biên `#5` (`4.92–7.21 C/+1%`) cao hơn `Lv.5→6` (`3.07 C/+1%`).
  - **Kiểm toán Asset & Chủ đề (`Q1` + `ERA_ASSET_PLAN.md`):** Kiểm toán trực quan bộ Stone thực tế dẫn tới quyết định **không dùng `stone_age_foraging_post` (`1×1`) phóng/căn giả** mà **vẽ mới `Kho Lương Sàn` (`2×2` `32×32`)**; chốt danh sách **`11` tái sử dụng + `12` vẽ mới = `23` sprite hoàn thiện** (`104` ô giữ nguyên).
- **Trạng thái:** Đã được Chủ dự án duyệt kèm điều chỉnh **Hướng A** (cố định `line_provisions 4/4/4`, bỏ `slotCostMult`) → triển khai ở **Milestone ERA-3**.

### [P6.6] Milestone ERA-3 — Hiện thực hóa Công trình Thống nhất, Đa hiệu ứng & Chuyển Era Mới (Hướng A)
- **Ngày:** `2026-12-04` | **Tests:** `864 / 864` PASS (`140` tệp) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports_archive/report_era3.md`
- **Quyết định & Lý do (`Hướng A`, Chặng 1→3):**
  - **Chốt Hướng A & Mô phỏng (`scripts/simulateEra2.ts`):** Đặt giới hạn `line_provisions` thành **`4/4/4`** (bỏ hoàn toàn `slotCostMult ×4/×10`, tổng bản đồ `21` công trình / **`96` ô**, `ALL_GROSS = 20,381C`), chấp nhận dư địa thô `+19.2%` Bronze / `+32.6%` Iron bị kẹp tại trần Era `+250%/+350%` kèm cảnh báo UI. Nhịp B1 đạt `23.1% / 28.6% / 25.0%` (`S→B`, đúng mục tiêu **`d5 vs d7` ở `2h/d`**) và `53.8% / 60.5% / 61.9%` (`B→I`).
  - **ERA-3a (Data, Helper Đa Era & Migration `v8`):** Hợp nhất `buildingCatalog.ts` thành `10` dòng (`line_provisions..line_guildhouse`) dùng cấu trúc `EraBandSpec` nhận `(bandEra, levelInBand)` sẵn sàng cho nhiều Era sau; giữ toàn bộ `12` làn sub-cap `O4` + sàn `60s`; nâng `ACTIVE_JOB_SLOTS` lên `4→5→6` qua `line_council`; migration `v7→v8` (`CURRENT_SCHEMA_VERSION = 8`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 3`) gộp công trình cũ + hoàn tiền 100% khi cắt vượt `4` căn `line_provisions` hoặc dòng bỏ; thêm `formatCompactNumber` / `formatCompactCoins` (`K/M/B` cho `>= 10,000`).
  - **ERA-3b (Catalog + UI + Sprites):** `spriteRegistry.ts` định nghĩa `UNIFIED_LINE_SPRITE_BANDS` & danh sách ghép chính xác **`12` placeholder skins (`PLACEHOLDER_BUILDING_SKINS`)** dùng fallback đúng footprint `1:1`; UI hiển thị đa hiệu ứng (`*Primary` / `Secondary`), **huy hiệu/cảnh báo kẹp trần `O4`**, chuyển tab skin Band (`Lv.1–5` / `6–10` / `11–15`), và `formatCompactCoins`.
  - **ERA-3c (Era Advance giản lược & QA Docs):** `eraRules.ts` giản lược còn **2 điều kiện** (`Stone→Bronze: 2,200C + 480m`, `Bronze→Iron: 12,000C + 2,100m`, `entryFloor = 1`), cập nhật `devStateHelpers.ts`, `AwardsEngine`, `EraAdvanceModal`, `1,047` khóa EN/VI (`0` lệch parity), `149` ErrorCodes, giữ **`ERA_ADVANCE_ENABLED = false`** mặc định (`dist/`: `34` tệp, `1,591,946 B`, `0` code dev).
- **Trạng thái:** Đã bổ sung 2 bản vá QA + 2 phòng vệ ở mốc tiếp theo.

### [P6.7] Bản vá QA sau ERA-3 — Sửa lỗi Phút Give Up, Hiển thị CoinBonus lúc Tổng kết & Phòng vệ R1/R2
- **Ngày:** `2026-12-06` | **Tests:** `870 / 870` PASS (`141` tệp) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_qa_era3.md` *(chưa kiểm chứng trên Chrome thật)*
- **Quyết định & Lý do:**
  - **Lỗi 1 (P1):** Bổ sung `completedFocusMinutes?: number` trên `DailyStatRecord` và `calculateCompletedLifetimeFocusMinutes` (phân tách riêng với `totalFocusMinutes` của StatsView; giữ tương thích bản ghi cũ), chuyển toàn bộ kiểm tra điều kiện mở khóa công trình, tuyển dân, chuyển Era và thành tựu sang chỉ tính phiên hoàn tất (`Give Up` / ngắt quãng ghi `completedFocusMinutes += 0`).
  - **Lỗi 2 (P2):** Chốt và lưu `coinBonusRateApplied?: number` vào `SessionSnapshot` trước khi chạy `commitSessionOutcomeInternal`; `getSessionRewardPreviewFromSnapshot` và `TimerView` ưu tiên đọc `coinBonusRateApplied` cho phiên terminal để màn tổng kết và thông báo khớp 100% số Coin cộng vào ví dù có job hoàn thành trong phiên.
  - **Phòng vệ R1 & R2:** Ghi chú quy tắc chạy `MigrationRunner` trước sanitizer trong `ARCHITECTURE.md` + test hồi quy `R1`, và thêm `STORAGE_KEYS.CIVILIZATION_BACKUP` (`fq_civilization_backup`) + `console.warn` 1 dòng khi `fq_civilization` bị hỏng.
- **Bất biến giữ nguyên:** Giá, công thức thưởng, `ERA_ADVANCE_ENABLED = false`, schema `v8` (`civ v3`), `BUILDING_CATALOG`.

### [P6.8] Milestone ERA-4a — Thiết kế Vòng đời Dân làng, Đặt mới Theo Era & Retune Nhịp chơi (`Chỉ Thiết kế + Mô phỏng`)
- **Ngày:** `2026-12-06` | **Tests:** `870 / 870` PASS *(không sửa `src/`/`__tests__/`)* · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_era4a.md`, `docs/design_era_lifecycle.md`, `scripts/simulateEra4.ts`
- **Quyết định thiết kế đề xuất (đã duyệt & triển khai ở `ERA-4b`):**
  - **Vòng đời Dân làng:** Dân Era cũ (kể cả Founder ở chặng cuối cùng) bước vào trạng thái `ELDER` ân hạn theo **Phút Focus hoàn tất** (khuyến nghị `STAGGERED_240_420`: `240..420m`, hoặc `FIXED_360`), ngồi ở khu Elder Quarters (`0` chiếm slot Era mới), rồi chạy animation walk-off rời map (`0` PNG mới). Ép `line_dwelling` (`place` + `upgrade`) có **`crewRequired = 0`** để triệt tiêu hoàn toàn nguy cơ kẹt `Pop = 0`, giữ `recruitedHistory[E]` để giá tuyển không tụt lùi, và vá `AwardsEngine` (`tribe`, `tribe_complete`) tránh mất thành tựu.
  - **Công trình Xây mới Đồng bộ Era:** Đặt mới ở Era `E` sinh tại `startLevel = band.minLevel` (`Lv.6` Bronze / `Lv.11` Iron cho dòng Stone; `Lv.6` Iron cho dòng Bronze; `Lv.2` cho `line_council`), tính `grossPlaceCost` = tổng phí cộng dồn `Lv.1..startLevel` (`0` exploit phá-xây), thời gian thi công = `75%` tổng thời gian cộng dồn, sinh stage `0..3` bằng `gen_bronze_construction.py` (`0` sprite vẽ tay mới).
  - **Retune Nhịp độ (`2h/ngày Optimal = 5d / 8d / 14d`):** Giữ `Stone→Bronze = 2,200C + 480m`, chỉnh **`Bronze→Iron = 5,500C + 1,380m`**, mốc tham chiếu **`Iron→Era 4 (Medieval) = 12,100C + 2,820m`**, và hạ thang dân Bronze **`60 × 1.24^n`** + Iron **`100 × 1.20^n`**; mô phỏng đạt **`d5 (5.00d) / d13 (+8.00d) / d27 (+14.00d)`** tại `2h/d`, ~`2×` ở `1h/d`, ~`0.5×` ở `4h/d`, nhanh hơn `28.6%–64.1%` vs `NO_INVEST`.
- **Trạng thái:** Đã được Chủ dự án duyệt chuyển sang triển khai tại **Milestone ERA-4b**.

### [P6.8] Milestone ERA-4b — Cài đặt Vòng đời Dân làng, Đặt mới Theo Era & Retune Nhịp chơi (`ERA_ADVANCE_ENABLED = false`)
- **Ngày:** `2026-12-06` | **Tests:** `881 / 881` PASS (`145` tệp, `+11` ca mới `ERA-4b`) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_era4b.md`, `docs/ERA4B_PROGRESS.md`, `docs/design_era_lifecycle.md`, `scripts/simulateEra4.ts`
- **Quyết định & Lý do triển khai (`Chặng 1 → Chặng 3`):**
  - **Vòng đời Dân làng `STAGGERED_240_420` (`villager.ts`, `eraRules.ts`, `civilizationCoordinator.ts`):** `assignStaggeredGraceOnEraAdvance` sắp dân Era cũ theo `(isFounder ? 1 : 0, recruitedAtFocusMinutes ?? recruitedAt, id)` sao cho **Founder nghỉ hưu cuối cùng** (`founderRetired: true`, giữ nguyên `founderRole`), gán `retiresAtFocusMinutes = graceStartedAtFocusMinutes + 240 + min(10, idx) × 20` tính theo `calculateCompletedLifetimeFocusMinutes` (Give Up / gián đoạn `= 0m`). Dân trong **Elder Quarters** giữ nguyên buff suốt thời gian ân hạn, chiếm `0` slot `line_dwelling` Era mới và không chặn phá `line_dwelling`; tuyển lại dân Era cũ bị khóa (`CIV_STONE_VILLAGER_ERA_LOCKED` / `CIV_BRONZE_VILLAGER_ERA_LOCKED`), đồng thời `recruitedHistory` đơn điệu ngăn tụt phí tuyển sau khi dân nghỉ hưu.
  - **Đặt mới Theo Era & Chống Softlock `line_dwelling` (`buildingCatalog.ts`, `jobs.ts`, `buildingUpgrade.ts`):** Công trình đặt mới ở Era `E` khởi tạo tại `startLevel = band.minLevel` (`getEraMatchedPlaceJobSpec`, `calculateGrossPlacementCost` tổng phí `Lv.1..startLevel`, thời gian `75%` tổng thời gian cộng dồn trừ `line_hearth = 0s`, phá công trình hoàn `50%` tổng chi thực tế `calculateTotalBuildingCoinsSpent`). `line_dwelling` ép **`crew = 0`** cho cả đặt mới và mọi nâng cấp `1..14` để cứu kẹt `Pop = 0`.
  - **Retune & Đối soát làm tròn (`eraRules.ts`, `design_numbers.json`):** `BRONZE_TO_IRON_ADVANCE_COINS = 5500`, `BRONZE_TO_IRON_ADVANCE_MINUTES = 1380`; dân Bronze `60 × 1.24^n` (`n=9 → 416C`, tổng `1,897C` — sửa typo `415/1896` trong `design_numbers.json`), dân Iron `100 × 1.20^n` (tổng `2,596C`). `simulateEra4.ts` nhập trực tiếp catalog/cost/grace từ `src/core/civilization/` và đạt chính xác `d5 / +8d / +14d` (`0%` lệch) ở `2h/ngày`.
  - **Schema `v9` (`civ v4`), Awards & UI (`v9_eraLifecycleSchema.ts`, `awardsEngine.ts`, `villagerExitAnimation.ts`, `src/dev/`):** Nâng `CURRENT_SCHEMA_VERSION = 9`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 4` (tạo staggered grace + backfill `recruitedHistory` + `AwardCounters`); bổ sung `totalVillagersRecruited` & `everCompletedCohort` chống tụt thành tựu; UI thêm huy hiệu `startLevel`, khu Elder Quarters, walk-off `1.5s` / fade `300ms` kèm chống toast giả lúc mở popup (`seenRetirementIdsRef`), `150` `ErrorCode`s, `1,063` khóa EN/VI parity, và God Mode (`deltaMinutes`, `+240m`/`+420m`, Elder Quarters presets).
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`34` tệp, `1,627,461 B`, `0` code dev); **chưa kiểm chứng thủ công trên Chrome thật**, **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT**.

### [P7.1] Milestone ERA-5a — Thiết kế Era 4–6 (Cổ Đại / Trung Cổ / Phục Hưng) & Khung Mở rộng tới Era 11 (`Chỉ Thiết kế + Mô phỏng`)
- **Ngày:** `2026-12-06` | **Tests:** `881 / 881` PASS *(0 sửa `src/`, `public/`, `__tests__/`)* · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_era5a.md`, `docs/design_era_framework.md`, `docs/design_era_4_6.md`, `docs/ERA_ASSET_PLAN.md`, `docs/design_numbers.json`, `scripts/simulateEra5.ts`
- **Quyết định & Kết quả thiết kế đề xuất (đã duyệt sang `ERA-5b`):**
  - **Khung `11` Era (`design_era_framework.md`):** Chốt thứ tự `STONE_AGE..INTERPLANETARY` (bổ sung `CLASSICAL`, `RENAISSANCE`, `INDUSTRIAL`; làm rõ `EARLY_MODERN` = Điện khí); dãy bề rộng `[5, 5, 5, 7, 8, 9, 11, 12, 14, 16, 18]` đưa dòng gốc Stone đạt **`110 > 100` cấp** tại Era 11; thuôn `costMultiplier` (`1.09→1.015`) giữ giá nâng `Lv.110` tối đa **`14,515C`** (`6.21e+11×` dưới `MAX_SAFE_INTEGER`), kiểm toán đủ `10` nhóm phụ thuộc `"3 Era"` trong `src/` (gồm tách 3 mảng dân làng, trần thời gian `360m / 480m`, khe `line_council 4→14`, nâng cấp nhiều cấp `+N`, Tier `'T'` ở `formatters.ts`, và phương án gộp `2 Era / 1 skin` từ Era 7–11 giảm `50%` asset).
  - **Era 4–6 & Mô phỏng (`design_era_4_6.md` + `scripts/simulateEra5.ts`):** Thiết kế `6` dòng công trình mới (`line_amphitheater`, `line_academy`, `line_windmill`, `line_keep`, `line_printing_press`, `line_observatory`) → `16` dòng (`24/27/30` công trình, `114/131/148` ô), `9` vai trò dân + `3` Hội phường (`140×1.14^n`, `180×1.12^n`, `230×1.10^n`), trần `CoinBonus` **`+475% / +625% / +800%`**, phí chuyển Era **`I→C 12,100C + 2,820m`**, **`C→M 24,500C + 5,100m`**, **`M→R 37,500C + 8,280m`**, **`R→Ind 55,000C + 12,480m`**. Thực đo `2h/d OPTIMAL_AGGRESSIVE` đạt **`5.0d / +8.0d / +14.0d / +23.0d (d50) / +31.5d (d82) / +40.0d (d122)`**, `Era 4–6 maxStep = 1.25× <= 1.30×`, chặn hoàn toàn anti-skip `5–25m/d`.
- **Trạng thái:** Đã được Chủ dự án duyệt chuyển sang chặng code đầu tiên (**Milestone ERA-5b**).

### [P7.2] Milestone ERA-5b — Refactor Đa Era (Nền tảng cho Era 4–11; Chưa thêm nội dung Era 4–6)
- **Ngày:** `2026-12-07` | **Tests:** `890 / 890` PASS (`147` tệp) · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `docs/ERA5B_PROGRESS.md`, `docs/design_era_framework.md`, `scripts/simulateEra4.ts`, `scripts/simulateEra5.ts`
- **Quyết định & Lý do triển khai (`Chặng 0 → Chặng 3`):**
  - **Golden Snapshot & Không trôi số liệu Era 1–3 (`Chặng 0`):** Đóng băng `__tests__/fixtures/era1to3GoldenBaseline.json` trước khi đụng `src/`; toàn bộ kiểm định `era5bMultiEraFramework.test.ts`, `simulateEra4.ts` (`5d / +8d / +14d`), và `simulateEra5.ts` (`5.0d / +8.0d / +14.0d / +23.0d / +31.5d / +40.0d`) giữ lệch `0%`.
  - **Khung `11` Era Data-Driven (`buildingTypes.ts`, `constants.ts`, `eraRules.ts`, `jobs.ts`, `formatters.ts`):** Mở đủ `11` Era trong `CIVILIZATION_ERAS` (`ERA_BAND_WIDTHS` cộng dồn `110` cấp), gom vào `ERA_CONFIG_TABLE` với `implemented: true` chỉ cho Era 1–3 (chặn Era 4–11 qua `ERA_TARGET_INVALID`), thêm trần thời gian **`360m`** (single upgrade) / **`480m`** (era-matched place) từ Era 4, `line_council` mở động **`4→14`** (`MAX_ACTIVE_CONSTRUCTION_JOBS_CAP = 14`), và hậu tố `'T'` (`10^12`) trong `formatters.ts`.
  - **Gộp 1 mảng `villagers[]` + Migration `v9→v10` (`villager.ts`, `villagerBuffs.ts`, `civilizationState.ts`, `v10_unifiedVillagersSchema.ts`):** Loại bỏ `bronzeVillagers` & `ironVillagers` khỏi state (`CURRENT_SCHEMA_VERSION = 10`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 5`), chuyển `recruitedHistory` sang `Partial<Record<CivilizationEra, number>>`, dùng `VILLAGER_ERA_REGISTRY` + bộ mã lỗi thống nhất (`155` `ErrorCode`s + fallback ánh xạ mã cũ), `1,069` khóa EN/VI parity (`5/5` guard), đồng bộ `src/dev/` đọc động `CIVILIZATION_ERAS`, và cập nhật `docs/design_numbers.json` (`FRAMEWORK_IMPLEMENTED_IN_ERA5B`).
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`34` tệp, `1,627,314 B`, `0` mã `GOD MODE` / `jsxDEV`); sẵn sàng sang **`ERA-5c-1`** (nội dung Era 4 Cổ Đại).

### [P7.3] Milestone ERA-5c-1 — Nội dung Era 4 (`CLASSICAL` / Cổ Đại) + Cân lại Giá Lửa trại (`line_hearth`)
- **Ngày:** `2026-12-07` | **Tests:** `900 / 900` PASS (`149` tệp) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports_archive/report_era5c1.md`, `docs/design_era_4_6.md`, `docs/design_numbers.json` (`CLASSICAL_IMPLEMENTED_IN_ERA5C1`), `docs/ERA_ASSET_PLAN.md`, `scripts/simulateEra5.ts`
- **Quyết định & Lý do triển khai:**
  - **Cân lại `line_hearth` (`buildingCatalog.ts` + `design_numbers.json` + `era1to3GoldenBaseline.json`):** Đổi `baseCost: 2 → 6`, `upgradeCostMultiplier: 1.04 → 1.20` (`baseCost` đặt mới `Lv.1 = 6C`, nâng từng bước `Lv.1→15`: **`7..77C`** [`7, 9, 10, 12, 15, 18, 21, 26, 31, 37, 45, 53, 64, 77`]; đặt mới `Lv.6` Bronze = `59C / 60m`, `Lv.11` Iron = `192C / 338m`, Stone vẫn `0s`); giữ nguyên toàn bộ thông số Era 1–3 khác trong `era1to3GoldenBaseline.json` (`0%` trôi). *(Đã đính chính từ ghi chú nhầm `6..30C` cũ trong báo cáo P7.3.)*
  - **Mở khóa Era 4 (`CLASSICAL`, `implemented: true`) & Band 4 cho `12` dòng (`eraRules.ts`, `buildingCatalog.ts`):** `IRON_AGE → CLASSICAL` yêu cầu **`12,100C + 2,820m`** (`getEraAdvanceRequirements('IRON_AGE')` trả object thật; `CLASSICAL` giữ `implemented: true`, Era 5–11 giữ `implemented: false`). Mở Band 4 cho `10` dòng kế thừa + thêm `line_amphitheater` (`2×3`, `180C / 180m`, `COIN_BONUS + RECRUIT_COST_DISCOUNT`) và `line_academy` (`3×2`, `150C / 180m`, `UPGRADE_COST_DISCOUNT + EXPAND_TIME_REDUCTION`) → `12` dòng, tối đa `24` công trình / `114` ô, `line_council` Lv.3 mở **`7` slot việc**, trần `CoinBonus = +475%`, `bScale = 1.15`, trần O4 Era 4.
  - **Dân làng Cổ Đại, Tính năng Focus mới & Thành tựu (`villager.ts`, `villagerBuffs.ts`, `classicalConsistency.ts`, `awardsCatalog.ts`):** Thêm `philosopher` (`+5%/+20% CoinBonus`), `orator` (`-5%/-20% UpgradeCost`), `legion_engineer` (`-5%/-20% AllJobTime`) với thang `140 × 1.14^n` (`max 12` / `4` per role) + Hội Cổ Đại (`+10% CoinBonus`). Xây `line_amphitheater` mở khóa mốc **`90m` Marathon** (`DurationPresetChips.tsx`); xây `line_academy` mở khóa thẻ **Nhịp Tập Trung 28 Ngày** (`StatsView.tsx` + `classicalConsistency.ts`); thêm `2` thành tựu `classical_patron` & `classical_scribe_master` (`20` tổng cộng).
  - **Asset Beta & Mô phỏng (`spriteRegistry.ts`, `VillagerSprite.tsx`, `scripts/simulateEra5.ts`, `scripts/simulateBronzeAge.ts`):** Nối **`12` placeholder Classical (`24` total)** kèm danh sách đặt vẽ tại `docs/ERA_ASSET_PLAN.md` §5.3 (`0` PNG dân mới, `0` lỗi tải); cập nhật deprecation banner/exit sạch cho `scripts/simulateBronzeAge.ts`; `simulateEra5.ts` đạt `5.0d / +8.0d / +14.5d / +23.0d (d51) / +31.0d (d82) / +41.0d (d123)` (`OPTIMAL_AGGRESSIVE`) và `5.0d / +8.0d / +17.0d / +24.0d (d54)` (`OPTIMAL_BALANCED`) ở `2h/ngày`.
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`34` tệp, `1,685,730 B`, `0` mã `GOD MODE` / `jsxDEV`); **`1,156`** khóa EN/VI (`5/5` guard), **`154`** `ErrorCode`s; sẵn sàng QA trên Chrome thật & bước tiếp sang **`ERA-5c-2` (`MEDIEVAL`)**.

### [P8.1] Milestone P8.1 (VIS-1) — Chu kỳ Ngày Đêm & Nguồn sáng Công trình (`Thuần hình ảnh`)
- **Ngày:** `2026-12-07` | **Tests:** `915 / 915` PASS (`153` tệp, `+15` ca mới `P8.1`) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_p8_1_vis1.md`, `docs/design_day_night.md`
- **Quyết định & Lý do triển khai:**
  - **Chu kỳ `24` phút thực & `6` pha (`src/core/visuals/dayNightCycle.ts`):** Khởi đầu từ `morning` (`0ms`, độ tối `0%`) qua `afternoon` (`4.8m`) → `dusk` (`2.4m`) → `evening` (`3.2m`) → `night` (`6.4m`) → `dawn` (`2.4m`) = `1,440,000 ms`, nội suy `smoothstep` `18s` cuối mỗi pha và luôn kẹp trần `MAX_SKY_DARKNESS = 0.60`.
  - **Đồng hồ `fq_sky_clock` chỉ đếm khi Popup mở & chống đếm kép (`src/core/visuals/skyClock.ts`):** Độc lập hoàn toàn với giờ hệ thống và phiên Focus; chỉ cộng khi `visibilityState === 'visible'` và `skyMode === 'clock'`, dùng thuê bao `SKY_CLOCK_LEASE_TTL_MS = 12_000` (BroadcastChannel + `chrome.storage.onChanged`) tránh đếm kép khi mở `2` popup, ghi throttle `8s`, kẹp bước `<= 15s`, `0` `setInterval` trong Service Worker.
  - **Nguồn sáng công trình & `<canvas>` tối ưu (`src/core/visuals/buildingLights.ts`, `MapLightingOverlay.tsx`):** Gán `lightSource` cho `7` dòng (`line_hearth`, `line_monument`, `line_dwelling` chỉ sáng khi có dân hoạt động, `line_workshop`, `line_guildhouse`, `line_amphitheater`, `line_academy`); công trình đang `place` hoặc nằm ở chunk khóa không phát sáng; bán kính/cường độ tăng có trần `MAX_LIGHT_RADIUS_TILES = 4.2` (`0.025` / cấp, cap `15`). `MapLightingOverlay` dùng `destination-out` + warm glow alpha `<= 0.42`, lượng tử hóa qua `computeLightingRenderSignature` (`0` rAF vẽ lại mỗi frame; benchmark `0.0353 ms/tick`, `1` lần vẽ suốt `60s` nền ổn định).
  - **Cài đặt, HUD & Đồng bộ `FocusSceneArea` (`SettingsModal.tsx`, `MapGridView.tsx`, `FocusSceneArea.tsx`, `src/dev/`):** Thêm `UserSettings.skyMode?: 'clock' | 'always_day'` + `SET_SKY_MODE` (`INVALID_SKY_MODE`), HUD góc phải trên `MapGridView`, nút tắt nhanh & `SettingsModal` dùng được cả khi đang chạy phiên Focus, đồng bộ khí quyển `FocusSceneArea` dưới HUD chip (`z-10`), và mục `Sky Preview (P8.1)` cô lập trong `src/dev/`.
- **Bất biến giữ nguyên:** Thuần hình ảnh `100%`; `CURRENT_SCHEMA_VERSION = 10` (`fq_civilization: v5`), `RewardEngine`, `Quests`, `Awards` (`20`), `ERA_ADVANCE_ENABLED = false` mặc định (`dist/` `33` tệp, `1,720,077 B`, `0` code dev).

### [P7.4] Milestone ERA-5c-2 — Nội dung Era 5 (`MEDIEVAL` / Trung Cổ)
- **Ngày:** `2026-12-07` | **Tests:** `925 / 925` PASS (`155` tệp, `+10` ca mới `ERA-5c-2`) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_era5c2.md`, `docs/design_era_4_6.md`, `docs/design_numbers.json` (`MEDIEVAL_IMPLEMENTED_IN_ERA5C2`), `docs/ERA_ASSET_PLAN.md`, `scripts/simulateEra5.ts`
- **Quyết định & Lý do triển khai:**
  - **Mở khóa Era 5 (`MEDIEVAL`, `implemented: true`) & Band 5 cho `14` dòng (`eraRules.ts`, `buildingCatalog.ts`):** `CLASSICAL → MEDIEVAL` yêu cầu **`24,500C + 5,100m`** (`getEraAdvanceRequirements('CLASSICAL')` trả object thật; `MEDIEVAL` giữ `implemented: true`, `RENAISSANCE` trở lên giữ `implemented: false` và chặn bằng `ERA_TARGET_INVALID`). Mở Band 5 (`Lv.23–30` cho Stone, `Lv.18–25` Survey/Workshop, `Lv.4` Council cho **`8` slot việc**, `Lv.13–20` Iron lines, `Lv.8–15` Classical lines) cho `12` dòng kế thừa + thêm `line_windmill` (`2×2`, `220C / 240m`, `COIN_BONUS + BUILD_COST_DISCOUNT + BUILD_TIME_REDUCTION`) và `line_keep` (`3×3`, `280C / 240m`, `ALL_JOB_TIME_REDUCTION + IRON_HEAVY_UPGRADE_DISCOUNT + LAND_COST_DISCOUNT + COIN_BONUS`, có `lightSource`) → **`14` dòng, tối đa `27` công trình / `131` ô**, trần `CoinBonus = +625%`, `bScale = 1.30`, trần O4 Era 5; `MEDIEVAL → RENAISSANCE` chỉ lưu dữ liệu `37,500C + 8,280m`.
  - **Dân làng Trung Cổ, Thống kê ROI & Thành tựu (`villager.ts`, `villagerBuffs.ts`, `medievalRoi.ts`, `awardsCatalog.ts`):** Thêm `knight` (`+5%/+20% CoinBonus`), `scribe` (`-5%/-20% BuildCost`), `master_carpenter` (`-5%/-20% UPGRADE_TIME_REDUCTION` riêng biệt, tuyệt đối không giảm `place`/`expand`) với thang `180 × 1.12^n` + Hội Trung Cổ (`+15% CoinBonus`), `line_dwelling` Band 5 `[2, 2, 1, 1, 1, 1, 1, 1]` = `10` chỗ (`crew = 0`); xây xong `line_keep` mở khóa thẻ **ROI 4 tuần & Đóng góp theo Era (`StatsView`)**; thêm `focus_streak tier 6` (`100` ngày) + `2` thành tựu `medieval_guild_lord` & `medieval_citadel` (`22` tổng cộng).
  - **Asset Beta, i18n & DevTools (`spriteRegistry.ts`, `VillagerSprite.tsx`, `SpriteGallery.tsx`, `src/dev/`):** Nối **`14` placeholder giữ chỗ Medieval** đúng footprint `1:1` (`38` tổng `PLACEHOLDER_BUILDING_SKINS`), tái sử dụng sprite dân `hue-rotate(15deg)` (`0` PNG mới), thêm Section 7f trên `SpriteGallery`, `1,271` khóa EN/VI (`5/5` guard), `155` `ErrorCode`s, preset `medieval_ready` / `medieval_started` trong `src/dev/`.
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp, `1,778,116 B`, `0` mã `GOD MODE` / `jsxDEV`), bản QA `VITE_ERA_ADVANCE=true` PASS (`1810` modules); sẵn sàng QA trên Chrome thật & chuyển thứ tự sang **`P7.5` (`+N` & gợi ý Casual)** trước **`P7.6 / ERA-5c-3` (`RENAISSANCE`)**.

### [P7.5] Milestone ERA-5d — Nâng nhiều cấp (`+N`) & Gợi ý hiệu quả thu nhập Casual
- **Ngày:** `2026-12-07` | **Tests:** `933 / 933` PASS (`158` tệp, `+8` ca mới `P7.5`) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_era5d.md`, `docs/design_multilevel_upgrade.md`, `scripts/simulateEra5.ts`
- **Quyết định & Lý do triển khai:**
  - **Đổi thứ tự Roadmap (`P7.5 ↔ P7.6`):** Đẩy **Nâng nhiều cấp (`+N`) & gợi ý Casual (`ERA-5d`)** lên thành **`P7.5`** và dời **Era 6 Renaissance (`ERA-5c-3`)** xuống **`P7.6`** để giảm thao tác nâng Lv.1→30 trước khi mở Era 6.
  - **Lõi nâng nhiều cấp `+N` & Giao dịch nguyên tử (`src/core/civilization/multiLevelUpgrade.ts`, `civilizationCoordinator.ts`, `messageHandler.ts`, `errors.ts`):** Giữ nguyên mô hình **trả tiền khi tạo job nối tầng** dưới `StorageMutex` + khóa lạc quan `expectedLevel`, tạo chuỗi `ConstructionJob` tuần tự (`ACTIVE` nếu cấp đầu chạy ngay / `PENDING` nối đuôi) qua **`UPGRADE_BUILDING_TO_LEVEL`** + mã lỗi **`CIV_UPGRADE_TARGET_EXCEEDS_MAX`** (`156` `ErrorCode`s). **Không tạo luật kinh tế mới:** tổng giá = tổng giá từng cấp đã áp giảm giá (kể cả ranh giới Heavy Lv.11+), tổng thời gian = tổng thời gian từng job (giữ trần `360m`/`480m`), kiểm tra gate Player Level, thợ, `effectiveMaxLevel`, hoàn tiền `100%`/`50%` nối tầng nguyên vẹn; chứng minh tương đương 1:1 với `N` lần `UPGRADE_BUILDING` bằng unit + integration tests.
  - **UI Nâng tới Lv.X (`BuildingDetailsModal.tsx`, `CivilizationScreen.tsx`):** Bổ sung điều khiển **"Nâng tới Lv.X"** (stepper + dropdown, phím nhanh **`+1 / +5 / MAX`**), bảng xem trước từng cấp + tổng giá/thời gian/thợ + hiệu ứng trước → sau + cảnh báo kẹp trần **`O4`**, nút **"Nâng tối đa trong khả năng"** khi thiếu Coins (hoặc tối đa trong ngưỡng Level khi chạm gate), và hộp **xác nhận 1 bước** trước khi trả tiền (`+1` giữ nguyên bấm trực tiếp tương thích 100%).
  - **Gợi ý hiệu quả thu nhập Casual (`rewardPreview.ts`, `TimerView.tsx`, `RewardHelpModal.tsx`, `src/i18n/`):** Bổ sung `getDurationEfficiencyHint` đọc động từ `SESSION_MULTIPLIER_TIERS` & `getSessionRewardPreview` (không hardcode, không đổi công thức thưởng, không bảo vệ Streak), hiển thị bậc nhân `M(T)`, số phút còn lại tới bậc kế tiếp kèm nút chọn nhanh, làm nổi bật mốc Coins/phút cao nhất đang mở khóa (gồm `90m` nếu đã mở `line_amphitheater`), và đồng bộ **`1,300`** khóa EN/VI (`5/5` guard).
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp, `1,816,600 B`, `0` mã `GOD MODE` / `jsxDEV`), bản QA `VITE_ERA_ADVANCE=true` PASS (`1811` modules); sẵn sàng QA Chrome thật & bước tiếp sang **`P7.6 / ERA-5c-3` (`RENAISSANCE`)**.

### [P8.2a] Milestone ART-1 — Xuất Toàn bộ Sprite Extension ra File Ảnh (`Chỉ-đọc`, Ngoài Bundle)
- **Ngày:** `2026-12-07` | **Tests:** `934 / 934` PASS (`159` tệp, `+1` ca mới `spriteExport.test.ts`) · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `tools/export-sprites.ts`
- **Quyết định & Kết quả triển khai:**
  - **Công cụ thuần TypeScript/Node chỉ-đọc (`tools/`):** Tạo `tools/export-sprites.ts` + `tools/lib/{pngCodec,zipWriter,vectorRenderers,registryBridge}.ts` chạy trực tiếp bằng **`npm run export:sprites`** (`~1.9s` chạy lõi / `~3.5s` cả khởi động `tsx`, **0 cần Chrome/mạng**, **0 dependency ngoài**). Đọc động 100% từ registry code thật (`UNIFIED_BUILDING_LINES`, `PLACEHOLDER_BUILDING_SKINS`, `VILLAGER_VISUAL_REGISTRY`, `VILLAGER_ROLES_BY_ERA`, `ALL_AWARDS_CATALOG`, `REUSED_TINY_TOWN_TILES`, `FOREST_UNIT_TEMPLATES`, `CLOCK_TILE_INDEX`, `TOOL_SKIN_COLS`) — không hardcode danh sách.
  - **Xuất ảnh `1×`, `x4/` nearest-neighbor, Contact Sheets, Manifest & ZIP (`exports/`):** Xuất **`500`** mục manifest (`1,000` PNG `1×` & `x4/`, **`0`** ảnh 0 pixel), **`14`** contact sheets nền caro kèm khung đỏ **`PLACEHOLDER`** (`38` slot: `12` Band 1–3 + `12` Classical + `14` Medieval trong tổng `49` Band Slots) và khung cam **`LEGACY`/`RETIRED`**, `exports/sprites/manifest.json` + `MANIFEST.md`, và gói nén **`exports/focusquest_sprites.zip`** (**`928,150 B`**, **`1,016`** tệp).
  - **Cô lập 100% với sản phẩm:** Không đụng `src/`, `public/`, schema `v10`, hay logic game; đặt `exports/` trực tiếp tại root (không ẩn trong `.gitignore`); `dist/` giữ nguyên `33` tệp (`0` tệp `exports/` lọt vào gói Chrome, `ERA_ADVANCE_ENABLED = false`).
- **Trạng thái:** Hoàn tất công cụ kiểm kê art; sẵn sàng làm nền cho đợt vẽ thay thế **`38`** placeholder tại `P8.2 / P8.3`.

### [P8.2b] Milestone ART-2 — Tích hợp Sprite Batch 1 (Era 1–3, `12` Slot) vào Game
- **Ngày:** `2026-12-08` | **Tests:** `938 / 938` PASS (`160` tệp, `+4` subtests trong `__tests__/ui/spriteBatch1Art2.test.ts`) · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `art_src/batch1/`, `tools/png-to-matrix.ts`, `src/ui/components/civilization/spriteDataBatch1.ts`
- **Quyết định & Kết quả triển khai:**
  - **Lưu trữ nguồn art ngoài bundle (`art_src/batch1/`) & Converter xác định (`tools/png-to-matrix.ts`, `npm run art:convert`):** Giải nén `12` PNG gốc (`1×`) + `x4/` + `README.md` vào `art_src/batch1/` (khớp 100% với bảng slot của `UNIFIED_LINE_SPRITE_BANDS`). Công cụ `tools/png-to-matrix.ts` xác thực kích thước khớp tuyệt đối `footprint × 16px`, kiểm tra từng pixel đối chiếu `TINY_TOWN_PALETTE` (`26` hex + `.`), đạt **`0 / 13,056` pixel ngoài bảng màu (`0%`)** và xuất tệp `src/ui/components/civilization/spriteDataBatch1.ts` với SHA-256 cố định qua các lần chạy.
  - **Tích hợp & Giảm Placeholder (`38 → 26`) (`spriteRegistry.ts`, `SpriteGallery.tsx`, `tools/export-sprites.ts`):** Giữ nguyên toàn bộ ma trận di sản `STONE_AGE_SPRITE_DATA`, `BRONZE_AGE_SPRITE_DATA`, `IRON_AGE_SPRITE_DATA` để tương thích ngược, bổ sung `BATCH1_SPRITE_DATA` vào `lookupRawSpriteMatrix`, và thay trọn **`12` slot giữ chỗ Era 1–3** (`STONE: 1` `line_provisions`, `BRONZE: 5`, `IRON: 6`). Era 1–3 hiện còn **`0` placeholder**, tổng còn **`26`** (`CLASSICAL: 12`, `MEDIEVAL: 14`).
  - **Kiểm toán stage thi công (`_c0.._c3`):** Không tự vẽ mới; ghi nhận `10` slot Batch 1 đang gắn `constructionSourceId` tới ma trận cũ khác dáng, còn `line_hearth` (`BRONZE`/`IRON`) đang thiếu `constructionSourceId` (chỉ hiển thị hàng rào `ConstructionFence`).
  - **Bất biến & Build:** Giữ nguyên `100%` logic game, kinh tế, schema `v10`, footprint, level band, nguồn sáng `P8.1` và `ERA_ADVANCE_ENABLED = false` (`dist/` `33` tệp / `1,831,626 B`, `0` tệp từ `art_src/` hay `exports/`).
- **Trạng thái:** Sẵn sàng chủ dự án nghiệm thu thị giác `exports/sheets/ALL_overview.png` + kiểm Chrome thật; tiếp tục `P7.6` (Era 6) hoặc `P8.2c` (stage thi công) & `P8.3` (`26` sprite Era 4–5).

### [P8.2c] Milestone ART-3 — Sinh Tự Động Khung Thi Công 4 Giai Đoạn (`_c0.._c3`) từ Sprite Thật
- **Ngày:** `2026-12-08` | **Tests:** `941 / 941` PASS (`161` tệp, `+3` subtests trong `__tests__/ui/constructionGenerator.test.ts` + cập nhật `__tests__/ui/constructionJobsUi.test.ts` & `__tests__/integration/spriteExport.test.ts`) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_p8_2c_art3.md`, `src/ui/components/civilization/constructionGenerator.ts`, `src/ui/components/civilization/spriteRegistry.ts`, `tools/export-sprites.ts`
- **Quyết định & Kết quả triển khai:**
  - **Bộ sinh thuần xác định (`src/ui/components/civilization/constructionGenerator.ts`):** `generateConstructionStages(matrix, opts?)` phân tích hộp bao pixel đục thực tế `[minX..maxX, minY..maxY]`, cắt tiến độ từ dưới lên (`standard`: `[14%, 42%, 76%, 100%]`; `compact1x1 <= 16×16`: `[20%, 48%, 78%, 100%]`), tỉa phần nhô không có chân đỡ (`copyRevealedAndPruneOverhangs`), vẽ nền đất/đá móng + cọc gỗ (`_c0`), giàn giáo gỗ (`b`, `c`, `t`, `d`, `k`, `S`, `g`, `s`, `p` thuộc 26 màu `TINY_TOWN_PALETTE`, `0` màu mới) phủ thấp → cao (`_c1`, `_c2`), và thang hoàn thiện / bạt góc (`_c3`), đảm bảo đơn điệu tuyệt đối số pixel thật được giữ (`preserved(c0) < preserved(c1) < preserved(c2) < preserved(c3)`).
  - **Phạm vi nối `49` Band Slots (`spriteRegistry.ts`):** Gán `constructionMode: 'generated'` (có cache theo `spriteId`) cho toàn bộ **`12` slot Batch 1** (sửa `10` slot dùng sai khung cũ + bổ sung `line_hearth` Bronze/Iron trước đây bị `undefined`) và **`26` placeholder Era 4–5** (`38` slot); giữ nguyên **`10`** slot vẽ tay cũ chưa đổi sprite cuối và giữ **`line_hearth:STONE`** trả `null` (`0s` tức thì), bảo toàn 100% ma trận thi công di sản trong `{construction,bronzeConstruction,ironConstruction}SpriteData.ts`.
  - **Cập nhật Exporter & Contact Sheet (`tools/export-sprites.ts`):** Xuất thêm **`84`** khung tự sinh (`21` sprite gốc duy nhất × `4` giai đoạn, gán `group: 'building_construction_generated'`, `status: 'derived'`) tách bạch với **`100`** khung vẽ tay, tạo contact sheet **`exports/sheets/construction_generated.png`** (`21` hàng × `5` cột: `c0..c3 + Final`) và kiểm tra thị giác trực tiếp trên toàn bộ kích thước `16×16` → `64×48`.
- **Bất biến & Build:** Giữ nguyên `100%` logic game, thời gian/giá job, schema `v10`, footprint, ánh sáng `P8.1` và `ERA_ADVANCE_ENABLED = false` (`dist/` `33` tệp / `1,839,446 B`, `0` tệp từ `art_src/` hay `exports/`).
- **Trạng thái:** Sẵn sàng chủ dự án duyệt `exports/sheets/construction_generated.png` & chuyển sang `P7.6` (Era 6) hoặc `P8.3` (`26` sprite Era 4–5).

### [P7.7] Milestone DESIGN-SHOP — Thiết kế Cửa hàng, Kho (Inventory), Chế độ Xây dựng, Đường & Nền theo Era (`Chỉ Thiết kế + Mô phỏng`)
- **Ngày:** `2026-12-08` | **Tests:** `941 / 941` PASS (`161` tệp, `0` sửa mã sản phẩm) · `npm run lint` **`0` lỗi** | **Nguồn:** `docs/reports/report_design_shop_p77.md`, `docs/design_shop_inventory_build.md`
- **Quyết định thiết kế đề xuất (chờ Chủ dự án duyệt 6 Điểm mở):**
  - **Cửa hàng → Kho → Xây dựng (`P7.8`, schema `v11` / civ `v6`):** Đổi CTA `"Build"` thành **`Mua công trình`** vào **`inventory[]`** (`paidUnitCoins[]` từng căn chống sai số giảm giá & tính đúng hoàn tiền); nút **`Xây dựng`** ngay trên nút `Map` của `Navbar` mở **Popup ngang sát đáy** (`HorizontalBuildBar`) tự chọn item, đặt thử **ghost mờ** lưu ở **`fq_build_draft`** (bền qua đóng popup), xóa từng ghost / xóa hết, chốt bằng **`CONFIRM_PLACEMENTS`** nguyên tử all-or-nothing theo `FIFO`; không hoàn Coins Kho ngoại trừ **hoàn 100% khi Era Advance** (cảnh báo trước trên `EraAdvanceModal`).
  - **Đường (`Path`, `P7.9`):** Mở từ Era 2 Bronze, `1×1`, `0s / 0` thợ / `0` buff, tự reskin miễn phí khi sang Era, auto-tiling **`4-bit` (`16` biến thể)** + nội suy **Manhattan 4-hướng** khi kéo vẽ + **khóa Pan bản đồ** khi đang chọn bất kỳ item/Đường nào (`null` = pan lại bình thường). Giá đề xuất **`2 / 4 / 6 / 8 / 10 C`** (Era 2–6) = **`0.26%–1.54%`** ngân sách Era (`20–50` ô), lệch critical path **`0.00%`**.
  - **Nền theo Era (`P8.4`, Hướng B):** Kiến trúc `ERA_GROUND_REGISTRY` cho Era 1–6 (+ định hướng 7–11), đề xuất **đổi nền toàn bản đồ** hòa sắc cùng rừng khóa `0.44` và chu kỳ ngày đêm `P8.1`.
  - **Ngoài phạm vi:** Di dời công trình đã xây nằm ngoài phạm vi `P7.7–P7.9`.
- **Trạng thái:** **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT 6 ĐIỂM MỞ** trước khi triển khai **`P7.8`**, **`P7.9`**, **`P8.4`**; giữ nguyên `100%` `src/`, `public/`, `__tests__/`, `tools/`, schema `v10`, `ERA_ADVANCE_ENABLED = false`.

### [P6.10] Milestone PACE-2a — Thiết kế & Mô phỏng Retune Nhịp Era 1–11 (`Chỉ Thiết kế + Mô phỏng`)
- **Ngày:** `2026-12-08` | **Tests:** `941 / 941` PASS (`161` tệp, `0` sửa mã sản phẩm) · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `docs/design_pacing_v2.md`, `scripts/simulatePacing.ts`
- **Quyết định thiết kế đề xuất (chờ Chủ dự án duyệt 5 Điểm mở trước khi code `PACE-2b`):**
  - **Bảng cổng `feeCoins + minTotalFocusMinutes` mới cho 10 chuyển Era (`~85–87.5%` phút tối đa, giữ Coins là nút thắt chính):** `S→B 1,550C+420m`, `B→I 4,700C+1,140m`, `I→C 10,400C+2,340m`, `C→M 18,500C+4,200m`, `M→R 30,500C+6,780m`, `R→Ind 48,500C+10,200m`, `Ind→Ele 79,000C+14,820m`, `Ele→Mod 123,000C+20,640m`, `Mod→Fut 193,000C+27,720m`, `Fut→Int 309,000C+36,420m`. Thực đo `2h/d [60, 60]` Countdown `OPTIMAL_AGGRESSIVE` đạt chính xác **`+0.0%`** sai số tại mọi Era (`4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d`, cộng dồn `d4..d357`), `RetireDip <= 20%`, chặn `5–25m/d` anti-skip và `DISCOUNT_ONLY_EXPLOIT` (`2.88×–5.50×`).
  - **Phân tích `[120]` (`1×120m` @ `1.8×`) vs `[60, 60]` (`1.4×`):** `[120]` chạy `328d` (`-8.1%` toàn game; Era 1–2 `0%`, tối đa `-20%` tại Medieval); đề xuất Phương án A giữ nguyên `M(T)` & bộ cổng `PACE-2a` (thưởng hợp lý cho Deep Work rủi ro cao).
  - **Kiểm toán `buildingCatalog.ts` & Đổi tên Era 8 (`EARLY_MODERN → ELECTRIC`):** Đề xuất hạ `unlockRequirements` cho `9` công trình Era 2–5 (`Survey 420m..Keep 4,500m`) + Era 6 (`6,780m / 7,200m`) để không bị kẹt sau Era mới; lập danh sách đổi `EARLY_MODERN` → `ELECTRIC` (*Thời Điện khí / Electric Era*) trên `src/` (7 tệp), `__tests__/` (4 tệp), `docs/` & `scripts/`; xác nhận giá Đường `P7.7` (`2/4/6/8/10C`) giữ tỷ trọng `0.83%–2.00%` ngân sách mới (`0.00%` critical path).
- **Trạng thái:** **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT 5 ĐIỂM MỞ** trước khi cài **`PACE-2b`** (khuyến nghị chạy **`PACE-2b` trước `P7.6`**); giữ nguyên `100%` `src/`, `public/`, `__tests__/`, `tools/`, schema `v10`, `ERA_ADVANCE_ENABLED = false`.

### [P6.11] Milestone PACE-2b — Cài đặt Retune Nhịp Era 1–11 & Đổi tên Era 8 (`ELECTRIC`)
- **Ngày:** `2026-12-08/09` | **Tests:** `__tests__/core/pace2bEraPacing.test.ts` (`PASS` trong chuỗi `955 / 955`) · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `docs/design_pacing_v2.md`, `src/core/civilization/{eraRules,buildingCatalog,buildingTypes,constants}.ts`
- **Quyết định & Kết quả triển khai:**
  - **Cổng `feeCoins + minTotalFocusMinutes` mới trên 10 chuyển Era (`eraRules.ts`, `constants.ts`):** Áp dụng trọn bộ `PACE-2a` (`S→B 1,550C+420m`, `B→I 4,700C+1,140m`, `I→C 10,400C+2,340m`, `C→M 18,500C+4,200m`, `M→R 30,500C+6,780m` ... `Fut→Int 309,000C+36,420m`), `scripts/simulatePacing.ts` đạt `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85` ngày (`+0.0%` sai số mọi Era).
  - **Hạ `unlockRequirements` (`buildingCatalog.ts`):** Hạ mốc cho `9` công trình Era 2–5 (`line_survey 420m`, `line_workshop 480m`, `line_council 600m`, `line_aqueduct 1,140m`, `line_guildhouse 1,320m`, `line_amphitheater 2,340m`, `line_academy 2,520m`, `line_windmill 4,200m`, `line_keep 4,500m`) để không kẹt sau Era mới.
  - **Đổi tên `EARLY_MODERN → ELECTRIC` (*Thời Điện khí / Electric Era*):** Cập nhật đồng bộ trên `buildingTypes.ts` (kèm chuẩn hóa fallback `EARLY_MODERN` → `ELECTRIC` cho save cũ), `jobs.ts`, `i18n`, `docs/design_numbers.json`, và toàn bộ `__tests__/`.

### [P7.8a] Milestone SHOP-1 — Cửa hàng, Kho (`Inventory`), Giao dịch Nguyên tử & Schema `v11`
- **Ngày:** `2026-12-08/09` | **Tests:** `shopInventoryAndConfirm.test.ts` + `v11Migration.test.ts` (`PASS` trong `955 / 955`) · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `docs/design_shop_inventory_build.md`, `src/core/civilization/inventoryAndShop.ts`, `src/storage/migrations/v11_shopInventoryAndPathsSchema.ts`
- **Quyết định & Kết quả triển khai:**
  - **Schema `v11` (`CURRENT_SCHEMA_VERSION = 11`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 6`):** Thêm `inventory: InventoryItemStack[]` (`paidUnitCoins[]` từng căn chống sai số giảm giá), `paths: PathTileRecord[]`, `processedClientTxIds: string[]` (vòng đệm chống bấm đúp `<= 20` ID) vào `CivilizationState`, và `fq_build_draft` (`STORAGE_KEYS.BUILD_DRAFT`).
  - **Action mới (`PURCHASE_BUILDINGS`, `CONFIRM_PLACEMENTS`):** Mua trực tiếp từ Catalog vào `inventory[]` dưới `StorageMutex` + khóa `expectedEra` + `clientTxId` lũy đẳng; đặt công trình từ Kho nguyên tử all-or-nothing theo `FIFO`; **hoàn 100% giá đã mua của công trình chưa đặt trong Kho khi `ADVANCE_ERA`** (cảnh báo trước trên `EraAdvanceModal.tsx`). Chừa nguyên `P7.8b` (Build Bar ngang + ghost) và `P7.9` (Path brush).

### [P8.1b] Milestone VIS-1b — Đồng hồ Game `HH:MM`, Luôn Ngày/Đêm & Trôi trong Phiên Tập trung
- **Ngày:** `2026-12-09` | **Tests:** `dayNightCycle.test.ts`, `skyClockTracker.test.ts`, `dayNightUi.test.ts` (`PASS` trong `955 / 955`) · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `docs/design_day_night.md`, `src/core/visuals/{dayNightCycle,skyClock}.ts`, `src/ui/hooks/useSkyClock.ts`
- **Quyết định & Kết quả triển khai:**
  - **Đồng hồ `HH:MM` 24h (`1s` thật = `1m` game, khởi đầu `08:00` = `480,000 ms`):** `SKY_PHASE_SCHEDULE` phủ `00:00..23:59` (`dawn 05–07`, `morning 07–12`, `afternoon 12–17`, `dusk 17–19`, `evening 19–22`, `night 22–05`); nâng cấp mượt bản ghi `fq_sky_clock` v1 → `version: 2`.
  - **Hợp khoảng thời gian (`popupVisible ∪ sessionRunning`):** Tiến đều khi popup mở (`BroadcastChannel` + `12s` lease) **hoặc** khi phiên Focus đang `RUNNING` (tính cả Break, loại trừ Pause, dừng tại `completedAt`), phần giao nhau tính đúng `1×`, đối soát từ `SessionCoordinator` → `StorageManager.reconcileSkyClockWithSession` với `0` `setInterval` trong SW.
  - **Loại bỏ hoàn toàn `skyMode` / `always_day` / `SET_SKY_MODE`:** Luôn hiển thị ngày/đêm & nguồn sáng; HUD `map-sky-hud` chỉ hiển thị `HH:MM` (`tabular-nums`, không giây, không chữ pha); `SettingsModal` bỏ công tắc bầu trời; bỏ qua an toàn trường `skyMode` cũ trong `fq_settings` mà không cần đổi schema.

### [P4.x] Milestone FOCUS-PRESET-1 — Bỏ Toàn Bộ Focus Preset (Công trình & Quick Presets)
- **Ngày:** `2026-12-09` | **Tests:** **`955 / 955` PASS (`164` tệp)** · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `src/core/civilization/buildingCatalog.ts`, `src/core/reward/rewardPreview.ts`, `src/ui/components/TimerView.tsx`, `docs/design_era_4_6.md`
- **Quyết định & Kết quả triển khai:**
  - **Loại bỏ Focus Preset mở khóa theo công trình:** Xóa toàn bộ `focus_preset_*` khỏi `functionalUnlocks` và `effects` trên `line_dwelling` (`focus_preset_cave_retreat`), `line_council` (`focus_preset_bronze_council`, `focus_preset_iron_deep`), và `line_amphitheater` (`focus_preset_classical_marathon` — giữ nguyên `{ type: 'COIN_BONUS', rate: 0.07 }` + hiệu ứng dòng `RECRUIT_COST_DISCOUNT`); gạch bỏ `focus_preset_renaissance_flow` khỏi `docs/design_era_4_6.md` kèm ghi chú chặn `P7.6` (`line_observatory`) không tạo lại.
  - **Loại bỏ Quick Presets khỏi `TimerView` & `rewardPreview.ts`:** Xóa `DurationPresetChips.tsx`, `bestUnlockedPreset*` trong `getDurationEfficiencyHint`, và nút chọn nhanh preset trên `TimerView.tsx`; giữ nguyên bộ chọn giờ/phút `HH:MM`, gợi ý bậc nhân `M(T)` kế tiếp (`efficiency-jump-next-tier-btn`), Stopwatch, Pomodoro cơ bản, và đạt parity tuyệt đối **`1,291` khóa EN/VI**.
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp, `1,871,950 B`, `0` mã `GOD MODE` / `jsxDEV`).

### [P7.8b] Milestone BUILD-BAR — Chế độ Xây dựng Ngang, Ghost `fq_build_draft` & Khóa Pan Thông minh
- **Ngày:** `2026-12-09` | **Tests:** **`961 / 961` PASS (`165` tệp, `+6` ca mới trong `horizontalBuildBar.test.ts`)** · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `docs/design_shop_inventory_build.md`, `src/core/civilization/buildDraft.ts`, `src/ui/components/civilization/{HorizontalBuildBar,MapGridView,CivilizationScreen,BuildingCatalogPanel,mapPointerController,buildKeyboardController}.tsx/.ts`
- **Quyết định & Kết quả triển khai:**
  - **Nút `Xây dựng (N)` / `Build (N)` & `HorizontalBuildBar` (`CivilizationScreen.tsx`, `HorizontalBuildBar.tsx`):** Đặt nút mở chế độ xây dựng căn giữa ngay trên tab `Map` của `Navbar` (`open-build-bar-btn`), mở popup ngang cuộn được sát phía trên `Navbar`; tự chọn item đầu có tồn kho khi mở, bấm lại để bỏ chọn (`null`), tự nhảy item tiếp theo khi hết bản sao (hoặc `null`), an toàn trước `PATH_ITEM_ID` (và chừa `extraToolSlot` / `isPathToolActive` cho `P7.9`), có CTA mở Shop khi kho trống, `Xóa hết`, `Đóng` (giữ nguyên draft), và `Xác nhận (K)`. Nâng `.map-controls-toolbar` linh hoạt (`bottom-12` khi nút mở đóng, `bottom-[118px]` khi thanh xây dựng mở) tránh chồng lấn hoàn toàn ở popup `400×600px` & zoom `125%/150%`.
  - **Gỡ cầu nối tạm & Giữ banner sau mua (`BuildingCatalogPanel.tsx`, `CivilizationHeader.tsx`):** Gỡ nút tạm `"Đặt ngay"` (`shop-place-now-${def.id}`) trên từng thẻ Kho của Shop (cập nhật khẳng định ngược trong `shopInventoryAndConfirm.test.ts`) và giữ nút tiện ích `"Đặt ngay →"` trên banner vừa mua xong để mở thẳng `HorizontalBuildBar` với công trình đó đang chọn; tắt hẳn banner `"Đang đặt công trình"` ở header (`isPlacementMode={false}` trong `CivilizationScreen`, giữ prop tương thích `CivilizationHeader` cho unit test cũ).
  - **Ghost Map, Unified Pointer Events & Khóa Pan Thông minh (`mapPointerController.ts`, `MapGridView.tsx`, `buildDraft.ts`):** Hợp nhất kéo/thả/hover bản đồ sang Pointer Events có `setPointerCapture` trì hoãn sau ngưỡng `MAP_DRAG_THRESHOLD_PX = 4`; khóa pan ngay khi `selectedBuildDef !== null` hoặc `isPathToolActive` trong khi vẫn giữ zoom/recenter/hover 2 bước, mở pan lại ngay khi bỏ chọn (`null`); kiểm tra va chạm ghost-vs-ghost (`GHOST_OVERLAP`), render `map-draft-ghosts-layer` kèm nút xóa góc `×`, cảnh báo đỏ khi conflict, chặn inspect nhà đã xây khi đang mở Build Mode, và thêm điều khiển bàn phím ưu tiên `Esc` → `Delete`/`Backspace` → `Enter` (`buildKeyboardController.ts`).
  - **Lưu bền `fq_build_draft` & Xác nhận Nguyên tử (`extensionClient.ts`, `CivilizationScreen.tsx`, `src/i18n/`):** Debounce `150ms` + flush on unmount ghi `fq_build_draft`, bảo vệ `onStorageChange` bỏ qua thay đổi chỉ gồm `BUILD_DRAFT`/`SKY_CLOCK`, đối soát `reconcileBuildDraft` & `revalidateAllDraftGhosts` khi tồn kho giảm / ô bị chiếm / đổi Era, gọi `CONFIRM_PLACEMENTS` nguyên tử (`0s` `line_hearth` hoàn thành ngay + FIFO queued jobs), bổ sung `22` khóa i18n EN/VI (**`1,313`** khóa parity `100%`).
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp, **`1,897,664 B`**, `0` mã `GOD MODE` / `jsxDEV`); sẵn sàng sang **`P7.9` (Đường 4-bit)** hoặc **`P7.6` (Era 6 Renaissance)**.


### [P7.8b-FIX] Bản vá hồi quy — Mọi Ghost Đều Báo Không Hợp Lệ & Hàng Đợi FIFO Khi Thiếu Thợ
- **Ngày:** `2026-12-09` | **Tests:** **`966 / 966` PASS (`166` tệp, `+5` ca mới trong `buildGhostInvalidFix.test.ts`, dọn 3 test nháp `09:58`)** · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `src/core/civilization/buildDraft.ts`, `src/ui/components/civilization/{HorizontalBuildBar,CivilizationScreen}.tsx`, `src/background/civilizationCoordinator.ts`, `src/ui/services/extensionClient.ts`
- **Nguyên nhân gốc rễ kép (`P7.8b` UI + `P7.8a` SW):**
  - `revalidateAllDraftGhosts` (`buildDraft.ts`) gộp `totalCrew < placeSpec.crewRequired` vào `conflictingGhostIds`, khiến mọi ghost ở `IRON_AGE` `Crew 0/1` (`crewRequired = 3/4`) đều bị viền đỏ nét đứt, che khuất cảnh báo thiếu thợ, và khóa nút `Confirm (K)` trên `HorizontalBuildBar` / `CivilizationScreen`.
  - Đồng thời, `CivilizationCoordinator.confirmPlacements` và `extensionClient.ts` (`CONFIRM_PLACEMENTS` của `P7.8a`) ném `CIV_NOT_ENOUGH_VILLAGERS` dù `assignJobsFifo` đã hỗ trợ xếp hàng `PENDING` FIFO.
- **Quyết định & Kết quả sửa:** Tách bạch hoàn toàn `crewInsufficient` (banner riêng `build-bar-crew-warning`, không chặn Confirm) khỏi `conflictingGhostIds`; dùng `cellToGhostIds` đánh dấu cả 2 ghost trùng `GHOST_OVERLAP`; cho phép `CONFIRM_PLACEMENTS` xếp hàng `PENDING` FIFO ở cả SW & simulator (vẫn giữ nguyên các kiểm tra `CELL_LOCKED`, `OUT_OF_BOUNDS`, `CELL_OCCUPIED`, tồn kho, sai Era); vá `3` lỗi `tsc --noEmit` pre-existing (`ELECTRIC`, `buildingTotalCoinsSpent`, gỡ `line_path`) & dọn `6` tệp nháp `09:58` dư trên đĩa (`ERA_ADVANCE_ENABLED = false`, `dist/` `33` tệp / **`1,899,318 B`**).

### [P7.8b-FIX2] Cổng dân khi đặt ghost — Trừ dân ngay theo ghost & chặn thiếu dân tại UI + `CONFIRM_PLACEMENTS`
- **Ngày:** `2026-12-09` | **Tests:** **`969 / 969` PASS (`167` tệp, `+3` ca mới trong `buildGhostInvalidFix2.test.ts` + cập nhật `buildGhostInvalidFix.test.ts`, `shopInventoryAndConfirm.test.ts`, `horizontalBuildBar.test.ts`)** · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `src/core/civilization/buildDraft.ts`, `src/ui/components/civilization/{HorizontalBuildBar,MapGridView,CivilizationScreen}.tsx`, `src/background/civilizationCoordinator.ts`, `src/ui/services/extensionClient.ts`, `src/i18n/locales/{en,vi}.ts`
- **Quyết định chủ dự án đã chốt sau Chặng 0 STOP (`1A, 2A, 3A, 4A, 5A`):**
  1. **Kiểm từng công trình & cộng dồn (`1A`):** Công trình chỉ được chọn/đặt ghost khi `dân còn dùng được >= crewRequired` của chính nó (`availableCrew = totalCrew - sum(draftGhost.crewRequired)`). Ghost đặt thành công trừ ngay vào `availableCrew` (xóa ghost hoàn trả ngay), luôn giữ **viền xanh hợp lệ** và không bao giờ đỏ vì dân; `CONFIRM_PLACEMENTS` kiểm lại tổng `totalCrew >= sum(crewRequired)` tại SW & `extensionClient.ts` (`CIV_NOT_ENOUGH_VILLAGERS`).
  2. **Công thức nền dân (`2A`) & Giữ nguyên `PLACE_BUILDING` (`5A`):** `availableCrew` trừ theo tổng dân toàn khu (`getTotalVillagerCount`), **không** trừ `busyCrew` đang chạy `ACTIVE` job (giữ đồng bộ `PLACE_BUILDING` cũ, `UPGRADE`, `EXPAND`, `PURCHASE_BUILDINGS` vẫn mua được khi thiếu dân, và giữ `PENDING` FIFO khi chạy nối tiếp).
  3. **Build Bar, Auto-Select (`3A`–`4A`) & Chống kẹt `0` thợ:** Hiển thị badge **`Crew left: {available}/{total}` / `Còn thợ: {available}/{total}`** (`build-bar-crew-badge`); thẻ thiếu dân mờ/khóa (`data-crew-locked="true"`, `build-bar-crew-lock-{id}` `Need {req} · {avail} left`), tự chọn (`pickInitialBuildBarSelection` / `pickNextBuildBarSelectionAfterPlace`) bỏ qua thẻ thiếu dân (`null` = mở pan); `line_hearth` & `line_dwelling` (`0` thợ) vẫn đặt & xác nhận bình thường ngay cả ở `Crew 0/0`; `reconcileBuildDraft` cắt ghost thừa theo thứ tự đặt khi dân giảm (giữ nguyên `P7.8b-FIX` `GHOST_OVERLAP`, `113%` zoom, tách banner; **`1,317`** khóa EN/VI; `ERA_ADVANCE_ENABLED = false`, `dist/` `33` tệp / **`1,904,174 B`**).

### [P7.9] Milestone PATH-1 — Đường (`Path`): Mua vào Kho, Rải Kéo 4-bit, Khóa Pan & Phong Cách Theo Era
- **Ngày:** `2026-12-09` | **Tests:** **`984 / 984` PASS (`171` tệp, `+15` ca mới qua `pathSystem.test.ts`, `v12Migration.test.ts`, `pathTransactions.test.ts`, `pathUiAndPerf.test.ts`)** · `npm run lint` **`0` lỗi** | **Nguồn:** `/respond.md`, `src/core/civilization/{pathPricing,pathRules,inventoryAndShop,buildDraft}.ts`, `src/storage/migrations/v12_pathEraStyleSchema.ts`, `src/ui/components/civilization/{pathSprites,pathBitmapRenderer,PathBitmapCanvas,HorizontalBuildBar,BuildingCatalogPanel,MapGridView,CivilizationScreen,SpriteGallery}.ts/.tsx`
- **Quyết định đã chốt & Kết quả triển khai:**
  - **Kinh tế, Mở khóa & Kho FIFO (`pathPricing.ts`, `inventoryAndShop.ts`, `v12_pathEraStyleSchema.ts`):** Mở khóa từ **`BRONZE_AGE`** (`STONE_AGE` trả `CIV_PATH_ERA_LOCKED`), `1×1`, **`0s`**, **`0` thợ**, **`0`** thưởng/giảm giá/tính hạn mức; giá theo Era 2→6 là **`2 / 4 / 6 / 8 / 10 C`** (7–11: `14/18/24/30/40C`). Mua qua `PURCHASE_BUILDINGS` (`PATH_ITEM_ID = 'path'`, max `200`/lần) lưu vào `inventory['path']` kèm `paidUnitCoins[]` + `unitEras[]` FIFO; `Migration v11 → v12` (`CURRENT_SCHEMA_VERSION = 12`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 7`) tự điền `era` cho mọi `PathTileRecord` & `unitEras` cũ.
  - **Auto-Tiling `4-bit` (`0..15`), Drag-Paint & Draft Hợp nhất (`pathRules.ts`, `buildDraft.ts`):** Mặt nạ 4 hướng `N=1, E=2, S=4, W=8` tính động trên hợp `placedPaths ∪ draftPaths` (không lưu bitmask xuống storage). Kéo vẽ dùng nội suy **Manhattan supercover 4-hướng** + giữ **`Shift`** khóa trục dọc/ngang, tự bỏ qua ô khóa/nhà/ghost/đường sẵn và dừng sạch khi hết tồn kho; lưu `draftPaths` + lịch sử nét (`Undo Last Stroke` / `Ctrl+Z`) trong `fq_build_draft`, xóa hết bằng Clear All / `Delete` / `×`, khóa pan bản đồ khi Cọ Đường hoặc Tẩy Đường đang bật.
  - **Ghi đè, `REMOVE_PATHS` (0 Coins) & Giữ Era Sau Khi Đặt (`civilizationCoordinator.ts`, `extensionClient.ts`, `eraRules.ts`):** `CONFIRM_PLACEMENTS` nhận đồng thời `placements[]` và `paths[]` (tối đa `500`), ưu tiên xóa/trả về Kho (`0C` hoàn) mọi ô đường bị nhà đè; **`REMOVE_PATHS`** trả ô đường đã đặt về `inventory['path']` giữ nguyên `paidCoins` & `era` (`0C` hoàn ví). Khi **`ADVANCE_ERA`**, chỉ đường **chưa đặt trong Kho** được hoàn **100% Coins**, còn đường **đã đặt trên map giữ nguyên `PathTileRecord.era`** (hiển thị đúng chất liệu Era lúc mua).
  - **Single-Canvas Memoized & Hook `P8.4` (`pathSprites.ts`, `pathBitmapRenderer.ts`, `PathBitmapCanvas.tsx`):** Tổng hợp `16×16` × `16` biến thể × `5` phong cách Era 2–6 (`26` màu `TINY_TOWN_PALETTE`), kèm `PATH_ERA_SPRITESHEET_HOOKS` (`/assets/sprites/paths/path_<era>_packed.png`) cho `P8.4`. Đo thực tế render `< 20ms` (`250` tiles `~3ms`, `500` tiles `~9ms`, `0` redraw khi pan/zoom); giữ `line_dwelling` `crew = 0`, `simulatePacing.ts` `10/10 (+0.0%)`, **`1,336`** khóa EN/VI, **`165`** `ErrorCode`s, **`ERA_ADVANCE_ENABLED = false`** (`dist/` `33` tệp / **`1,955,929 B`**).

### [P7.9b] Milestone PATH-CORNER — Đường: 16 Tile Nền Khít Góc + 4 Mảnh Góc (`cornerMask`, Layout `64×80`) *(❌ ĐÃ HỦY Ở `P7.9c-DESIGN`)*
- **Ngày:** `2026-12-09` | **Tests (báo cáo lúc đóng mốc):** `989 / 989` PASS (`172` tệp) | **Nguồn:** `docs/reports/report_p7_9b_path_corner.md`
- **Nguyên nhân gốc rễ & Giải pháp Hướng B (đã cài trên đĩa, nhưng đi ngược yêu cầu tách 2 đường song song nên bị HỦY để gỡ ở `P7.9d` Chặng 0):**
  - **Sửa 16 tile nền (`pathSprites.ts`):** Điền vuông góc phần tư góc chung khi 2 hướng kề nối (`ROAD_MIN=3..12`) kèm `Row 4 cornerMask` (`NE/SE/SW/NW`, `64×80`) đục góc chữ `L`/`3×3` rỗng và giữ dải `2×N` / `3×3` thành mảng đặc không lỗ cỏ.
  - **Lý do hủy:** Chủ dự án muốn hai đường rải song song trên hai hàng kề là **hai con đường mảnh tách biệt có khe cỏ**, không gộp thành dải đặc 2 ô.

### [P7.9c-DESIGN] Đường Kiểu "Ray" (`Rail Path`) — Kiểm Toán Đĩa Khôi Phục & Đặc Tả Thiết Kế (`Chỉ Thiết kế`)
- **Ngày:** `2026-12-09` | **Tests thực đo trên đĩa khôi phục:** **`985 / 989` PASS (`172` tệp)** (`3` fail thiếu `dist/` + `1` fail `i18nStaticGuard`) · `npm run lint` **`5` lỗi** (cùng ở file chết `src/ui/components/DurationPresetChips.tsx`, `0` lỗi ở mã Đường/Test) · `0` sửa `src/` / `__tests__/` / schema | **Nguồn:** `/respond.md`, `docs/design_path_rail.md`
- **Kết quả đối chiếu đĩa khôi phục vs báo cáo cũ:**
  - `5` tệp nguồn Đường + `7` tệp test liên quan đều có đủ và chạy xanh; `v12_pathEraStyleSchema.ts` là tên thật trên đĩa; `P7.9b` (`PATH-CORNER`) hiện đang cài đầy đủ trong `pathRules.ts`, `pathSprites.ts`, `pathBitmapRenderer.ts`, `SpriteGallery.tsx`, `pathCornerAutoTile.test.ts` (phải gỡ sạch ở `P7.9d` Chặng 0 cùng với xóa `DurationPresetChips.tsx` dư từ `P4.x`).
  - Thư mục `docs/reports/` bị dư thành `9` tệp sau sync snapshot đã được dọn về đúng `6` tệp + lưu trữ `report_pacing_p610.md` (#81).
- **Thiết kế chốt kiến trúc cho `P7.9d` (`docs/design_path_rail.md` — chờ duyệt `6` Điểm quyết):**
  - **Nối theo nét kéo (`conn` 4-bit tường minh + `blocked?` 4-bit, `Schema v13 / civ v8`):** `rawTrace` ghi cả ô Đường đã có mà con trỏ đi qua (`applyRailStroke`), chỉ nối các bước liên tiếp + auto-junction `J1–J4` (`head-on stop`, nối dài đầu mút, tôn trọng `blocked`); hai đường song song `2` nét riêng giữ `0` nối dọc.
  - **Ngắt/Nối thủ công & Nguyên tử `CONFIRM_PLACEMENTS`:** Nút `Cắt/Nối` cạnh Cọ/Tẩy trên `HorizontalBuildBar` (vùng bấm biên `dist <= 0.42`, `UPDATE_PATH_CONNECTIONS` cho `placed ↔ placed`); giữ `draftPaths.conn` độc lập với `civState.paths` nên `Undo Ctrl+Z` / `Tẩy` / `CONFIRM_PLACEMENTS` (`reconcileRailAdjacencyOnCommit`) luôn bảo toàn đối xứng 2 phía; migration `v12 → v13` tự suy dẫn `conn` cũ từ kề 4-hướng (`0` đứt đường cũ).
  - **Sprite ray mảnh `64×64` (`16` ô, bỏ `Row 4`):** Thân `8px` (`[4..11]` = `6px` lòng + `1px` viền) lộ **`8px` khe cỏ (`50%` ô)** giữa hai đường song song, thuần `TINY_TOWN_PALETTE`, `< 20ms` ở `250/500` ô (`O(1)` lookup).
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** · Dừng chờ Chủ dự án duyệt **`6` Điểm quyết** ở Mục 10 `docs/design_path_rail.md` trước khi code **`P7.9d`**.

### [P8.5] Milestone ART-4 — Sprite Nhô Lên (`OVERFLOW`), Bảng Màu V2 & `5` Sprite Stone Age Stardew
- **Ngày:** `2026-12-10` | **Tests:** **`996 / 997` PASS (`173` tệp, `+8` ca mới trong `__tests__/ui/stardewOverflowP85.test.ts` + cập nhật 10 file test ảnh hưởng; duy nhất 1 fail pre-existing ở `DurationPresetChips.tsx`)** · `npm run lint` **`0` lỗi P8.5** (`5` lỗi pre-existing `DurationPresetChips.tsx`) | **Nguồn:** `/respond.md`, `docs/ART_DIRECTION.md`, `src/ui/components/civilization/{spriteData,stoneStardewSpriteData,buildingRenderMath,constructionGenerator,spriteRegistry,MapGridView,HorizontalBuildBar,SpriteGallery}.ts/.tsx`, `tools/{png-to-matrix,export-sprites}.ts`
- **Quyết định & Kết quả triển khai:**
  - **Cơ chế Neo Đáy & Nhô Lên (`0 <= overflowTop <= 32` — `spriteData.ts`, `buildingRenderMath.ts`):** `PixelSpriteMatrix` hỗ trợ `overflowTop?: number` và `palette?: 'tiny_town' | 'v2'`; chiều cao hợp lệ `height === footprint.height * 16 + overflowTop`. `computeBuildingRenderRect` giữ đáy sprite khớp khít đáy footprint, phần `overflowTop` trồi hướng Bắc không chạm `GridMap`/giới hạn đặt sát biên bắc `(x, 0)`. `constructionGenerator.ts` sinh đủ 4 giai đoạn `_c0.._c3` ở chiều cao đầy đủ (`41` generated / `7` hand_drawn / `1` instant).
  - **`BUILDING_PALETTE_V2` & `5` Sprite Stone Age Stardew (`stoneStardewSpriteData.ts`, `png-to-matrix.ts`):** Bảo toàn nguyên vẹn `26` hex `TINY_TOWN_PALETTE` (ánh xạ `S → Z` `#5a6988` trong V2 để dành `'S'` cho bóng đổ đất `RGBA(34, 60, 26, 90)`), bổ sung `37` hex từ `art_src/stone_stardew/palette_v2_stone_pilot.json` (`64` key). `npx tsx tools/png-to-matrix.ts --stone-stardew` chuyển đổi **`0` pixel lượng tử hóa** cho `stone_line_dwelling_l1_5` (`48×64`, `ov=16`), `stone_line_provisions_l1_5` (`32×48`, `ov=16`), `stone_line_wisdom_l1_5` (`32×56`, `ov=24`), `stone_line_hearth_l1_5` (`16×16`, `ov=0`), `stone_line_monument_l1_5` (`16×32`, `ov=16`) và giữ nguyên di sản Legacy/Bronze/Iron/Villagers.
  - **Y-Sort Thống nhất, Pixel Hit-Test & Light Anchors (`MapGridView.tsx`, `buildingCatalog.ts`, `buildingLights.ts`, `FocusSceneArea.tsx`, `HorizontalBuildBar.tsx`, `SpriteGallery.tsx`):** Công trình & dân làng dùng chung `map-shake-layer` stacking context qua `computeYSortZIndex` (`map-villagers-layer` đổi sang `contents pointer-events-none`, overlay nâng lên `z-[800..960]`); `hitTestBuildingAtMapPixel` chọn công trình trên pixel đục (bỏ `.` và `S` V2, tắt pointer trong Build/Path/Expansion); `lightSource.anchorPx` + `minLevel` (thêm đèn `line_wisdom`, tắt đèn `line_monument < Lv.6`); giữ tỉ lệ khung hình thực ở `FocusSceneArea` & `HorizontalBuildBar`; xuất **`591` entries (`1,182` PNGs, `0` zero-pixel)** và build `dist/` (`33` tệp / **`1,983,269 B`**, `ERA_ADVANCE_ENABLED = false`). Không chạm bất kỳ mã/test/doc Đường `P7.9/P7.9c`.

### [P7.9d] Milestone RAIL-CODE — Đường Kiểu "Ray" (`Rail Path`), `Cắt/Nối`, `64×64` `8px` & Gỡ `P7.9b`
- **Ngày:** `2026-12-10` | **Tests:** **`1,001 / 1,001 PASS` (`174` tệp, `0` FAIL)** · `npm run lint` **`0` lỗi** · `simulatePacing.ts` **`10/10 +0.0%`** | **Nguồn:** `/respond.md`, `docs/design_path_rail.md`, `src/core/civilization/{pathRules,buildingTypes,civilizationState,buildDraft,inventoryAndShop}.ts`, `src/storage/migrations/v13_pathRailConnSchema.ts`, `src/background/{civilizationCoordinator,messageHandler}.ts`, `src/types/{messages,errors}.ts`, `src/i18n/locales/{en,vi}.ts`, `src/ui/components/civilization/{pathSprites,pathBitmapRenderer,HorizontalBuildBar,buildKeyboardController,SpriteGallery,MapGridView,CivilizationScreen}.ts/.tsx`
- **Quyết định chủ dự án (`6` Phương án A) & Kết quả triển khai (`Chặng 0 → C`):**
  - **Chặng 0 (Dọn nền & Gỡ sạch `P7.9b`):** Xác minh 0 import và xóa `DurationPresetChips.tsx` (`0` lỗi `tsc --noEmit`, `i18nStaticGuard` xanh); gỡ bỏ hoàn toàn `P7.9b` (`__tests__/ui/pathCornerAutoTile.test.ts`, `PATH_CORNER_*`, `cornerMask`, `Row 4`, `curbSpans`, `cutoutSpans`, phần tư góc khít, kẹp biên); giữ nguyên `v12_pathEraStyleSchema.ts` và xoay vòng báo cáo `docs/WORKFLOW.md` (`report_p8_5_overflow.md` + #83 `report_p7_8b_build_bar.md`).
  - **Chặng A (Thuật toán Nối theo Nét kéo & Sprite `64×64` `8px`):** `applyRailStroke` đọc `rawTrace` (ghi cả ô Đường cũ đi qua), nối liên tiếp các bước + `J1–J4` (`J2` single-tap chỉ nối đầu mút cụt thẳng hàng `popcount(conn)===1`, `J3` Head-on Stop bật, `blocked` thắng `brush`, `clearNeighborRailBits` xóa cả `conn` + `blocked`), `toggleRailEdge`, `reconcileRailAdjacencyOnCommit`, `sanitizeRailTopology`. `pathSprites.ts` thu hẹp thân đường về **`8px` (`[4..11]` = `6px` lòng + `1px` viền)** trên **`64×64` (`16` ô, thuần `26` màu `TINY_TOWN_PALETTE`)**, chừa **`8px` khe cỏ** giữa hai đường song song.
  - **Chặng B (Schema `v13 / civ v8` & Giao dịch Nguyên tử):** Nâng `CURRENT_SCHEMA_VERSION = 13` / `CURRENT_CIVILIZATION_SCHEMA_VERSION = 8` (`v13_pathRailConnSchema.ts`, nâng mượt `v11→v12→v13` suy `conn` từ 4 hướng & tự chữa bất đối xứng), thêm `UPDATE_PATH_CONNECTIONS` + `CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD` (`166` `ErrorCode`s) trên cả SW & `extensionClient.ts` (`StorageMutex` + `clientTxId`); `CONFIRM_PLACEMENTS` gộp đối xứng `conn`/`blocked` sang hàng xóm đặt trước; `REMOVE_PATHS` & nhà đè đường xóa bit hai chiều (Quyết định #6).
  - **Chặng C (UI `Cắt/Nối`, Render `< 20ms`, i18n & Build):** `HorizontalBuildBar` thêm nút **`Cắt/Nối`** (`build-bar-path-unlink-btn`, `Escape` tắt), `MapGridView` hỗ trợ `hitTestRailEdgeAtFraction` (`<= 0.42`, hover `Cắt` cam / `Nối` xanh, `data-pan-locked="true"`), `SpriteGallery` Section 8 hiển thị `5` demo mới + `64×64`; `+5` khóa EN/VI (**`1,341`** parity); benchmark `250` ô **`3.028 ms`** / `500` ô **`9.425 ms`** (`0` redraw khi pan/zoom); `ERA_ADVANCE_ENABLED = false` (`dist/` `33` tệp / **`2,003,212 B`**, `VITE_ERA_ADVANCE=true` `PASS`).

### [P7.6] Milestone ERA-5c-3 — Nội dung Era 6 (`RENAISSANCE` / Phục Hưng)
- **Ngày:** `2026-12-11` | **Tests:** **`1,011 / 1,011` PASS (`176` tệp, `+10` ca mới qua `renaissanceEra5c3.test.ts` `5` & `renaissanceEra5c3Ui.test.ts` `5`)** · `npm run lint` **`0` lỗi** · `simulatePacing.ts` **`10/10 +0.0%`** | **Nguồn:** `/respond.md`, `docs/design_era_4_6.md`, `docs/design_numbers.json` (`RENAISSANCE_IMPLEMENTED_IN_ERA5C3`), `src/core/civilization/{buildingCatalog,eraRules,villager,villagerBuffs,constants}.ts`, `src/core/awards/{awardsCatalog,awardsEngine}.ts`, `src/ui/components/civilization/{spriteRegistry,constructionGenerator,BuildingCatalogPanel,BuildingDetailsModal,EraAdvanceModal,VillagerSprite,SpriteGallery}.ts/.tsx`, `src/dev/`
- **Quyết định & Kết quả triển khai:**
  - **Mở khóa Era 6 (`RENAISSANCE`, `implemented: true`) theo nhịp `PACE-2b` (`eraRules.ts`, `buildingCatalog.ts`):** `MEDIEVAL → RENAISSANCE` yêu cầu **`30,500C + 6,780m`** (`RENAISSANCE → INDUSTRIAL` giữ dữ liệu `48,500C + 10,200m`, `INDUSTRIAL`..`INTERPLANETARY` giữ `implemented: false` chặn bằng `ERA_TARGET_INVALID`). Mở Band 6 (`Lv.31–39` cho Stone, `Lv.26–34` Survey/Workshop, `Lv.5` Council cho **`9` slot việc**, `Lv.21–29` Iron lines, `Lv.16–24` Classical lines, `Lv.10–18` Medieval lines) cho `14` dòng kế thừa + thêm `line_printing_press` (`2×2`, `280C / 280m`, `COIN_BONUS + RECRUIT_COST_DISCOUNT + UPGRADE_TIME_REDUCTION`) và `line_observatory` (`3×3`, `340C / 300m`, `COIN_BONUS + UPGRADE_COST_DISCOUNT + EXPAND_TIME_REDUCTION`, giữ nghiêm **`FOCUS-PRESET-1` = `0` `focus_preset_*`**) → **`16` dòng, tối đa `30` công trình / `148` ô**, cả 2 dòng mới có `lightSource` (`11` dòng phát sáng ban đêm), trần `CoinBonus = +800%`, `bScale = 1.45`, trần O4 Era 6 (`UPGRADE_COST 60%`, `ALL_JOB_TIME 65%`, `LAND_COST 55%`).
  - **Dân làng Phục Hưng & Thành tựu (`villager.ts`, `villagerBuffs.ts`, `awardsCatalog.ts`, `awardsEngine.ts`):** Thêm `banker` (`+6%/+24% CoinBonus`), `humanist` (`-5%/-20% RecruitCost`), `inventor` (`-5%/-20% AllJobTime`) với thang `230 × 1.10^n` (`max 12` / `4` per role) + Hội Phục Hưng (`+15% CoinBonus`), `line_dwelling` Band 6 (`Lv.31..39`, tổng `24` chỗ thêm = `72` tổng cộng, `crew = 0`), hoàn `100%` Kho chưa đặt khi chuyển `MEDIEVAL → RENAISSANCE`; thêm `2` thành tựu `renaissance_polymath` & `renaissance_enlightenment` (**`24`** tổng cộng, `0` Coins/`0` XP).
  - **Asset Beta, i18n, DevTools & Pacing (`spriteRegistry.ts`, `VillagerSprite.tsx`, `SpriteGallery.tsx`, `src/dev/`, `simulatePacing.ts`):** Nối **`16` placeholder giữ chỗ Renaissance** đúng footprint `1:1` (`65` Band Slots = `57` generated / `7` hand_drawn / `1` instant, `42` tổng `PLACEHOLDER_BUILDING_SKINS`), tái sử dụng sprite dân `hue-rotate(305deg)` (`0` PNG mới), thêm Section `7g` trên `SpriteGallery`, **`1,414`** khóa EN/VI (`5/5` guard, **`166`** `ErrorCode`s), preset `renaissance_ready` / `renaissance_started` & `+banker`/`+humanist`/`+inventor` trong `src/dev/`, cập nhật `scripts/simulatePacing.ts` đọc trực tiếp đủ `16` dòng thật (`BRO +0.0% 4d`, `IRO +0.0% 7d`, `CLA +0.0% 12d`, `MED +0.0% 18d`, `REN +0.0% 25d`, `IND +0.0% 34d`).
- **Trạng thái:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp, **`2,055,161 B`**, `0` mã `GOD MODE` / `jsxDEV`), `VITE_ERA_ADVANCE=true` `PASS`; Schema giữ **`v13` (`civ v8`)**; sẵn sàng sang `P8.3` / `P8.4` / Phase 9 QA Chrome thật.
