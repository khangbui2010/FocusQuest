# FOCUS QUEST — ROADMAP THEO PHASE DEV CHÍNH

> Nguồn sự thật duy nhất cho thứ tự phát triển. Mỗi milestone có **mã Phase chuẩn `P<phase>.<bước>`**; mã cũ (5B.5, 5C-2c-3, ERA-4b, UX-3...) giữ trong ngoặc để tra lịch sử, không đổi tên báo cáo cũ.
> Trạng thái: ✅ xong · 🔄 đang/kế tiếp · ⏳ chưa làm · 🧪 xong code, chờ QA Chrome thật.
> Số test mới nhất (đo trực tiếp trên đĩa sau `P-Era7-1`): **`233` tệp / `1,274` ca (`1,274/1,274` FULL PASS, `npm run lint` `0` lỗi)**, `dist/` `40` tệp / `2,567,236 B`, `1,687` khóa EN/VI, schema **v14**, civ **v9**, `ERA_ADVANCE_ENABLED=true` (`RELEASE_MAX_ERA='RENAISSANCE'`), `version_name: "1.0.0-beta.2"`. Cập nhật mục này sau mỗi milestone.

---

## BẢNG TỔNG QUAN 11 PHASE

| Phase | Tên | Nội dung chính | Trạng thái |
|---|---|---|---|
| **1–3** | Lõi & chặn web | Timer, state machine, service worker, chặn web (DNR), Pomodoro, khôi phục vòng đời | ✅ |
| **4** | Popup UI | Popup 400×600, allowlist, thống kê ngày | ✅ |
| **5** | Kinh tế & Văn minh Stone Age | Kinh tế/thưởng, bản đồ, công trình, dân làng, job, quest, awards, i18n, nhạc, asset | ✅ 🧪 |
| **6** | Hệ thống Era (Stone → Bronze → Iron) | Chuyển Era, công trình thống nhất đa hiệu ứng, vòng đời dân, retune nhịp | ✅ 🧪 |
| **7** | Mở rộng Era 4–6 | Classical, Medieval, Renaissance + nâng nhiều cấp | ✅ 🧪 |
| **8** | Không khí & Hình ảnh | Chu kỳ ngày đêm, nguồn sáng, sprite mới, icon | 🔄 |
| **9** | Cổng Beta | QA lớn, sửa lỗi, kiểm Chrome thật, bật cờ Era, phát hành bản beta | 🔄 |
| **10** | Era 7–11 | Industrial → Interplanetary (`P-Era7-1` ✅🧪 data/kinh tế/i18n) | 🔄 |
| **11** | Bản Windows | Ứng dụng chặn game/app, Tauri | ⏳ |

---

## PHASE 1–3 — LÕI & CHẶN WEB ✅
Timer Countdown/Stopwatch, service worker là nguồn sự thật (khôi phục bằng mốc thời gian thật), chặn web bằng DNR, Pomodoro (Countdown All-or-Nothing, Stopwatch theo interval), khôi phục khi service worker/trình duyệt khởi động lại. Nền công thức thưởng: Countdown 1,5C/5XP, Stopwatch 1,0C/3XP mỗi phút.

## PHASE 4 — POPUP UI ✅
Popup React 400×600, allowlist, thống kê ngày, giao thức `ExtensionClient`.
- **P4.x (`FOCUS-PRESET-1` ✅🧪):** Loại bỏ hoàn toàn Focus Preset mở khóa theo công trình (`focus_preset_*`) và hàng nút Quick Presets trên `TimerView` (chỉ giữ bộ chọn giờ/phút `HH:MM` + gợi ý hiệu quả theo bậc `M(T)` + Stopwatch + Pomodoro cơ bản).

## PHASE 5 — KINH TẾ & VĂN MINH STONE AGE ✅🧪
| Mã chuẩn | Nội dung | Mã cũ |
|---|---|---|
| P5.1 | Kinh tế chính xác, CoinBonus, Zero Passive Income | 5A |
| P5.2 | Lưới bản đồ, catalog, giao dịch nguyên tử | 5B.1–5B.4.3C |
| P5.3 | Thiết kế lại UI, i18n EN/VI, 5 tab, Stats, Quests | 5B.5 (1a–7) |
| P5.4 | Đất 8×8, chunk 4×4, mở đất liền kề | 4a-2, 5B.6a/b |
| P5.5 | Âm nhạc nền & thông báo | LOFI-1/2 |
| P5.6 | Trải nghiệm bản đồ/timer | UX-1…UX-6, UX-5.1 |
| P5.7 | Nâng cấp, hoàn tiền, giới hạn xây | 5C-1 |
| P5.8 | Dân làng Stone, vai trò, buff | Villager V1–V5.2, CLEANUP-1 |
| P5.9 | Quest pool 19 nhiệm vụ | 5D-1 |
| P5.10 | Job xây dựng theo giây Focus, Founder, hàng đợi | 5E-1…5E-2b |
| P5.11 | Awards Stone Age, dân vào hang | 5D-2 + 5E-3 |
| P5.12 | Tích hợp asset theo Era | 5G |

## PHASE 6 — HỆ THỐNG ERA (STONE → BRONZE → IRON) ✅🧪
| Mã chuẩn | Nội dung | Mã cũ |
|---|---|---|
| P6.1 | Thiết kế/mô phỏng Bronze, engine chuyển Era (cờ tắt) | 5C-2a, 5C-2b |
| P6.2 | 10 công trình Bronze, dân Bronze | 5C-2c-1…2c-3 |
| P6.3 | Iron Age, sẵn sàng chuyển Era | 5C-3 |
| P6.4 | Asset Bronze Cận Đông, dân Stone mới | 5G-2 |
| P6.5 | Thiết kế lại: 10 dòng công trình thống nhất, đa hiệu ứng | ERA-2, 2b, 2c |
| P6.6 | Cài đặt công trình thống nhất + chuyển Era bằng phí và phút (Hướng A) | ERA-3 |
| P6.7 | Sửa lỗi sau QA (phút Give Up, màn tổng kết) | Bản vá QA sau ERA-3 |
| P6.8 | Vòng đời dân, xây mới theo Era, retune 5/8/14 ngày (schema v9) | ERA-4a, ERA-4b |
| P6.9 | Tái cấu trúc tài liệu | DOC-1 |
| P6.10 | **Thiết kế & mô phỏng retune nhịp Era 1–11** (`docs/design_pacing_v2.md`, `scripts/simulatePacing.ts`) | **PACE-2a** *(✅ chỉ thiết kế)* |
| P6.11 | **Cài đặt retune nhịp Era 1–11** (`feeCoins`, `minTotalFocusMinutes`, `unlockRequirements`, đổi `EARLY_MODERN → ELECTRIC`) | **PACE-2b** *(✅🧪 đã cài)* |
| P6.12 | **Vòng đời dân làng gắn Dwelling** (`line_dwelling crew = 1`, `BASE_VILLAGER_CAPACITY = 1`, tách buff decay vs Elder chờ Dwelling, Luật B.3, retune Era 5–10 `32k..327kC`, `v14 / civ v9`, `1,035/1,035`) | **LIFECYCLE-DWELLING** *(✅🧪 đã cài)* |

## PHASE 7 — MỞ RỘNG ERA 4–6 🔄
| Mã chuẩn | Nội dung | Mã cũ | Trạng thái |
|---|---|---|---|
| P7.1 | Thiết kế Era 4–6 + khung tới Era 11 | ERA-5a | ✅ |
| P7.2 | Refactor đa Era (11 Era, dân hợp nhất, schema v10) | ERA-5b | ✅🧪 |
| P7.3 | **Era 4 Classical (Cổ Đại)** + cân lại giá Lửa trại (`line_hearth` `6C / ×1,20`) | ERA-5c-1 | ✅🧪 |
| P7.4 | **Era 5 Medieval (Trung Cổ)** (`line_windmill`, `line_keep`, `925/925`) | ERA-5c-2 | ✅🧪 |
| P7.5 | **Nâng nhiều cấp (+N)** & gợi ý **"Hiệu quả thu nhập"** cho Casual (`933/933`) | ERA-5d | ✅🧪 |
| P7.6 | **Era 6 Renaissance (Phục Hưng)** (`line_printing_press`, `line_observatory`, `16` dòng / `30` công trình / `148` ô, `banker`/`humanist`/`inventor`, `+800%` CoinBonus, `24` thành tựu, `1,011/1,011`, giữ `FOCUS-PRESET-1`) | ERA-5c-3 | ✅🧪 |
| P7.7 | **Thiết kế Cửa hàng, Kho (Inventory), Chế độ Xây dựng, Đường & Nền theo Era** (`docs/design_shop_inventory_build.md`) | DESIGN-SHOP *(chỉ thiết kế)* | ✅ |
| P7.8a | **Cửa hàng, Kho (Inventory) & giao dịch nguyên tử** (`PURCHASE_BUILDINGS`, `CONFIRM_PLACEMENTS`, `inventory[]`, hoàn 100% khi Era Advance, migration `v11` / civ `v6`) | SHOP-1 *(từ P7.7)* | ✅🧪 |
| P7.8b | **Chế độ Xây dựng ngang trên bản đồ** (`HorizontalBuildBar`, nút `Xây dựng (N)`, `fq_build_draft`, ghost đặt thử, khóa Pan thông minh + `P7.8b-FIX`/`FIX2` cổng dân & cặp trùng `GHOST_OVERLAP`, `969/969`) | BUILD-BAR + FIX/FIX2 *(từ P7.7)* | ✅🧪 |
| P7.9 | **Đường (`Path`)**, Kho FIFO (`2/4/6/8/10C`), Auto-tiling `4-bit`, kéo vẽ Manhattan + `Shift`, Tẩy `0C` trả Kho, giữ `era` đặt (`v12` / `civ v7`, `984/984`) | PATH-1 *(từ P7.7)* | ✅🧪 |
| P7.9b | **Đường: Mảnh góc (`cornerMask`)**, `16` nền khít + `4` mảnh góc đè (`64×80`) — **ĐÃ HỦY & GỠ SẠCH ở `P7.9d` Chặng 0** | PATH-CORNER *(từ P7.9)* | ❌ Đã hủy |
| P7.9c-DESIGN | **Thiết kế Đường kiểu "ray" (`Rail Path`)**: đường mảnh `8px`, `conn` 4-bit + `blocked` theo nét kéo, công cụ `Cắt/Nối`, `64×64`, dự kiến `v13 / civ v8` (`docs/design_path_rail.md`) | *(chỉ thiết kế, 0 sửa code)* | ✅ Đã duyệt (6 điểm Phương án A) |
| P7.9d | **Cài đặt Đường kiểu "ray" (`RAIL-CODE`)** & gỡ sạch `P7.9b` + xóa `DurationPresetChips.tsx` (`Chặng 0 → C` theo `docs/design_path_rail.md`, `Schema v13 / civ v8`, `UPDATE_PATH_CONNECTIONS`, `1,001/1,001 PASS`) | RAIL-CODE *(sau P7.9c-DESIGN)* | ✅🧪 |

Nhịp mục tiêu hiện hành trong code (`PACE-2b` → `P6.12`): Stone 4, Bronze 7, Iron 12, Classical 18, Medieval 25, Renaissance 34 ngày (tổng `357d` qua 10 chặng `4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d`; Phí hiện hành: S→B `1.550C+420m`, B→I `4.700C+1.140m`, I→C `10.400C+2.340m`, C→M `18.500C+4.200m`, M→R `32.000C+6.780m`, R→Ind `58.000C+10.200m`).

## PHASE 8 — KHÔNG KHÍ & HÌNH ẢNH 🔄
| Mã chuẩn | Nội dung | Ghi chú | Trạng thái |
|---|---|---|---|
| P8.1 | Chu kỳ ngày đêm + nguồn sáng công trình | VIS-1; đồng hồ riêng `fq_sky_clock`, 24 phút thực = 1 ngày game | ✅🧪 |
| P8.1b | **Đồng hồ game `HH:MM` + luôn có ngày/đêm + trôi cả trong phiên tập trung** | VIS-1b; `1s` thật = `1m` game (`08:00` mặc định), hợp `popup ∪ phiên`, bỏ `always_day`/`skyMode` | ✅🧪 |
| P8.2a | **Công cụ xuất toàn bộ sprite (`ART-1`)** | `npm run export:sprites` (chỉ-đọc `tools/` → `exports/`): `1×`/`x4/` PNG, contact sheets, `manifest.json`/`MANIFEST.md`, `.zip` | ✅ |
| P8.2b | **Tích hợp sprite Batch 1 (`ART-2`)** | Thay `12/12` placeholder Era 1–3 (`Stone 1, Bronze 5, Iron 6`) vào `spriteDataBatch1.ts` (`938/938`); còn `26` placeholder Classical + Medieval | ✅🧪 |
| P8.2c | **Khung thi công tự động `_c0.._c3` (`ART-3`)** | Bộ sinh thuần xác định `constructionGenerator.ts` cho **12 Batch 1** (gồm `line_hearth` Bronze/Iron) + **26 placeholder** Era 4–5 (`941/941`, `0` khung vẽ tay mới) | ✅🧪 |
| P8.3 | **16 sprite Renaissance Age Stardew V2 (Phục Hưng châu Âu, `ART-9`)** | Trích nguyên bản từ `art_src/renaissance_stardew/renaissance_matrices.md` (`renaissanceStardewSpriteData.ts`, `16/16` SHA-256 RGBA khớp gốc, `'S'` chỉ là bóng đổ đáy); mở rộng `BUILDING_PALETTE_V2` **`90 → 93`** (đầy 93/93 ASCII); giảm placeholder **`16 → 0` (`65/65` band hoàn tất Era 1–6)**; đèn đêm đúng **`7` sáng / `9` tối** (`Campanile` `r=1.375` lớn nhất, `Observatory` `5` điểm bán kính riêng); tên/mô tả EN/VI Phục Hưng; xóa `public/assets/aistudio/`; **`1,184/1,184 PASS` (`216` tệp)** | ✅🧪 |
| P8.4 | **Nền bản đồ theo Era (Hướng B)** | Từ P7.7 (`ERA_GROUND_REGISTRY`, Era 1–6 + khung 7–11, hài hòa rừng tối `0.44` & ngày đêm `P8.1/P8.1b`; **P8.4 vẽ tile đường kiểu ray theo layout `64×64`** — `4×4` biến thể `conn 0..15` đường mảnh `8px`) | ⏳ |
| P8.5 | **Sprite nhô lên (`OVERFLOW`) + Stone Age Stardew (`ART-4`)** | Neo đáy (`0 <= overflowTop <= 32`), `BUILDING_PALETTE_V2` (`64` entries + bóng `S`), tích hợp `5` sprite Stone Stardew (`0` quantized), Y-sort thống nhất, pixel hit-test, neo ánh sáng `anchorPx`, `docs/ART_DIRECTION.md` (`996/997 PASS`) | ✅🧪 |
| P8.6 | **8 sprite Bronze Age Stardew V2 (`ART-5`)** | Lưỡng Hà + Ai Cập (`bronzeStardewSpriteData.ts`, `67` màu Palette V2, `0` diff vs `bronze_matrices.md`), thay trọn `8` Bronze Band (`60` generated / `4` hand_drawn / `1` instant), ánh sáng đa điểm `bandAnchors` (`line_council` Lv.1 dual braziers, `line_monument` `minLevel: 11`), tên lịch sử EN/VI (`1,018/1,018 PASS`) | ✅🧪 |
| P8.7-FIX | **10 sprite Iron Age Stardew V2 (Neo-Assyrian)** | Thay thế bản tự vẽ P8.7 bằng đúng **10 PNG + `iron_matrices.md`** đính kèm của chủ dự án (`ironStardewSpriteData.ts`, `73` màu Palette V2, `0` diff, `64` generated / `0` hand_drawn / `1` instant), ánh sáng đêm đúng 5 slot Iron (`hearth`, `workshop`, `dwelling`, `wisdom`, `council`), tên lịch sử EN/VI (`10` Iron + `2` Bronze), xóa `generate-iron-stardew.ts` & `public/assets/aistudio/` (`1,026/1,026 PASS`) | ✅🧪 |
| P8.8 | **12 sprite Classical Age Stardew V2 (Hy Lạp–La Mã, `ART-7`)** | Tích hợp đúng **12 PNG + `classical_matrices.md`** (`classicalStardewSpriteData.ts`, `82` màu Palette V2, `0` diff, `0` quantized, giảm placeholder `42 → 30`, giữ `64/0/1`), ánh sáng đêm đúng **5 sáng / 7 tối** (Pharos `line_survey` `minLevel: 11..17` `r=20/16`, `line_council` Lv.3 chậu lửa đôi), tên lịch sử Hy–La EN/VI, xuất `728 / 1,456` PNGs (`1,047/1,047 PASS`) | ✅🧪 |
| P8.9 | **Credits trong Cài đặt, bỏ khung Attribution ở trình phát nhạc & xóa `/CREDITS.md`** | Màn hình phụ `Credits` trong `SettingsModal.tsx` (đọc từ `musicCatalog`, nhóm tác giả/giấy phép, fallback offline + link kho nhạc/Refresh, Kenney CC0 + pixel art gốc, kiểm `https:` & thoát HTML); `MusicPlayerSheet.tsx` thay `music-credits-section` bằng nút `music-credits-open-settings-btn`; xóa `/CREDITS.md` (giữ `public/assets/sprites/CREDITS.md`); `1,448` khóa EN/VI (`1,040/1,040 PASS`) | ✅🧪 |
| P8.10 | **Dọn dẹp & chốt trước vòng QA lớn (`Pre-QA final cleanup`)** | Header gọn `2` hàng + màu nhấn `eraAccent`, `formatCoins` hiển thị đủ `12` chữ số (không `K/M/B`), bỏ gợi ý Casual ở `TimerView`/`RewardHelpModal`, đồng bộ `SettingsModal` version (`1.0.0`) & `track.attribution` nhiều dòng an toàn HTML, kiểm toán Chặng F (`0` dân / hoàn Kho / mô phỏng Casual / cổng `eraRules` / `villager.ts:614-615`), làm mới `docs/QA_ERA_ADVANCE.md` (`Ca 1–18`), lập `docs/OPEN_ITEMS.md`, cập nhật `12` tên lịch sử Classical La Mã (`1,059/1,059 PASS`, `1,442` khóa EN/VI) | ✅🧪 |
| P8.11 | **Kiểm toán toàn bộ repo & sửa ngay lỗi tìm được (`Full repo audit & fix`)** | Kiểm toán 9 chặng (`docs/AUDIT_P8_11.md`): phát hiện `27` mục `AUD-001..AUD-027` (**`21` Đã sửa + test hồi quy**, **`6` Chỉ báo cáo `S3`**) gồm bảo mật `senderGuard`, bypass URL `@`/scheme/IDN, SW Pause/Restart/Rollback/Migration, chặn `NaN`/`Infinity` + 1.800 fuzz/invariant, Era 6 villager entry/exit, React UI action-lock/`Escape`, race `AbortError` offscreen/music, timezone `getLocalDateKey()` (`1,088/1,088 PASS`, `197` tệp, `0` đổi kinh tế/schema) | ✅🧪 |
| P8.12 | **Hậu kiểm P8.11: allowlist `localhost`, top-level `data:` & 6 xác minh (`Audit follow-up`)** | Cho phép `localhost` trong allowlist (bỏ qua cổng, không khớp `127.0.0.1`/`[::1]`/subdomain giả), giữ miễn `9` scheme bảo vệ không phân biệt hoa/thường & redirect top-level `data:` khi đang chặn, giải trình `senderGuard-*.js` (`236 B`), vá `AUD-028` (`inferSchemaVersionFromStorage` bảo toàn save `v14` khi `fq_schema_version` hỏng/thiếu) & `AUD-029` (bypass `\`/`lastIndexOf('@')` trong `normalizeHostname`), kiểm chứng 6 kịch bản sleep/clock jump (`B4`), ghi nhận `AUD-030` (thiếu `ErrorBoundary`) & Phụ lục `docs/AUDIT_P8_11.md`, thêm `Ca 19–27` vào `docs/QA_ERA_ADVANCE.md` (`1,103/1,103 PASS`, `199` tệp) | ✅🧪 |
| P8.13 | **Stopwatch "Sleep Mode" (dung sai 120 phút, tự Pause `SLEEP_GAP` + banner) & `ErrorBoundary` (`AUD-031`, `AUD-030`)** | Bảo vệ Stopwatch trước ngủ máy/nhảy đồng hồ dài qua `chrome.alarms` heartbeat `1m` (`FQ_ALARM_HEARTBEAT`, ngưỡng phát hiện `3m`, không xin `chrome.idle`), dung sai **`120` phút** (`<= 120m` chạy bình thường, `> 120m` tự `PAUSED` `SLEEP_GAP` tại `anchor + 120m`, dừng DNR, giữ nguyên `pauseCount`, đóng băng đồng hồ/skyClock/jobProjection, đồng bộ `lastCheckpointAt` khi Finish, banner EN/VI Tiếp tục/Kết thúc ngay & hướng dẫn Help `?`); bổ sung React `ErrorBoundary` bọc `<App />` (`src/main.tsx`) và cô lập tab Bản đồ (`src/App.tsx`); giữ nguyên kinh tế & schema `v14 / civ v9` (`1,114/1,114 PASS`, `201` tệp, `1,454` khóa EN/VI) | ✅🧪 |
| P8.14 | **Guided Tutorial tương tác (`18` bước, Phương án A — Kinh tế gốc, `Campfire 6C`, `5m` Focus)** | Spotlight khoét vùng bấm xuyên + tooltip gọn `400×600`, kích hoạt theo hành động/trạng thái thật (`5m` → `7.5C/25XP`, mua & đặt `Campfire` `6C` `0s`, mở khóa `Standing Stone 25m` & `Rock Shelter 50m`, chi phí nâng cấp `Lv.1→2 = 7C`), hỗ trợ `Later`/Resume, `Skip` có xác nhận, `Replay` ở `SettingsModal` (`0` thêm Reset Data), lùi `Give Up`, lưu riêng tại `STORAGE_KEYS.TUTORIAL = 'fq_tutorial'` (`0` đổi schema `v14 / civ v9`), `+71` khóa EN/VI (`1,525` parity, `1,123/1,123 PASS`, `204` tệp) | ✅🧪 |
| P8.15 | **Hoàn thiện Tutorial (`19` bước) & Chế độ giao diện (`System \| Light \| Dark`)** | Tự cuộn tổ tiên (`tutorialScroll.ts`) + né spotlight trong `400×600px`, bước `6/19` `c2_active_profiles` mở `ProfileBottomSheet` thu gọn `390px` ở `z-[60]/z-[61]`, khóa cứng Tiếp ở đúng `7` bước hành động thật (`disabled` + `tutorial-action-hint`); bổ sung Theme Mode `'system' \| 'light' \| 'dark'` (`UserSettings.themeMode`, `fq_theme_mode`, `theme-init.js` MV3 CSP, Tailwind v4 `@custom-variant dark`, `SettingsModal`, `SET_THEME_MODE` / `INVALID_THEME_MODE`, `blocked.html` + `matchMedia` live, độc lập map/skyClock), `1,533` khóa EN/VI, `167` `ErrorCode`s (`1,135/1,135 PASS`, `207` tệp, `0` đổi schema `v14 / civ v9`) | ✅🧪 |
| P8.15-FIX | **Tutorial chống softlock & Khớp thưởng động (`03:53` lock + `7.88C +5%`)** | Khóa cứng `Next` (`disabled` + `finishSessionHint`) ở `c2_finish_session` suốt `RUNNING`/`PAUSED` cả onboarding & Replay (mở khi `COMPLETED` & nhấn `Next` thoát về Map); thêm `canAffordTutorialPurchase` / `evaluateTutorialPurchaseReadiness` / `hasGridPlacementSpace` tự lùi an toàn về `c2_focus_setup` (`retryReason: 'give_up' \| 'insufficient_coins'`) khi Give Up/Stopwatch `< 6C`/tiêu Coin và xử lý `map_full_no_space`; truyền `coinBonusRate` & `buildCostDiscountRate` động vào `getTutorialDynamicValues` / `TutorialOverlay` / `App.tsx` (`7.88 Coin (+5%), 25 XP`, dư `1.88C`); kiểm chứng ma trận `1,560` trạng thái không dead-end, `1,539` khóa EN/VI (`1,141/1,141 PASS`, `208` tệp, `0` đổi kinh tế/schema) | ✅🧪 |
| P8.16 | **Hit-test 3 tầng chọn công trình & Khóa whitelist 7 bước Tutorial (`ABANDONED` lùi tức thì)** | `hitTestBuildingAtMapPixel` 3 tầng (`Opaque pixel > Footprint/Khung thi công _c0.._c3 > Vùng chạm 44×44 px theo zoom`), benchmark `10k × 30` ~`1.9 µs/call`; đảo logic khóa `Next` ở `7` bước bắt buộc sang whitelist (`canClickNext` mặc định `false`), đồng bộ tooltip theo `sessionStatus` thật, khi `ABANDONED` lùi ngay về `c2_focus_setup` trước khi bấm Exit; `1,542` khóa EN/VI (`1,148/1,148 PASS`, `209` tệp) | ✅🧪 |
| P8.17 | **Sửa lỗi sau vòng QA tự động P9.1 (`QA-001`, `QA-002`, `Ca 24`, Perf median & E1/E2)** | Thêm `hasAuthoredSheet: false` trên 5 hook đường chưa vẽ PNG để chấm dứt ~350 lỗi `ERR_FILE_NOT_FOUND` + giữ negative cache/warn-once + cổng kiểm tra asset `dist/`; tách `src/background/tabUpdateWatcher.ts` kiểm phiên đang chặn trước khi đọc profile & nuốt an toàn `NO_PROFILES_IN_STORAGE` tối đa `1` warn/SW; gỡ nhánh chết `data:` ở `BlockingCoordinator` khớp `Ca 24` dưới `5` quyền `manifest.json`; ổn định benchmark `pathUiAndPerf` (`9`-run median `1.005ms / 2.038ms < 50ms`); xác minh E1 (`fq_build_draft.era`) & E2 (sạch gợi ý Casual EN/VI); **`1,153/1,153 PASS` (`211` tệp)** | ✅🧪 |
| P8.18 | **Chuẩn bị bản Beta (`Beta Readiness`: trần `CLASSICAL`, `backup.html`, ID ổn định, `1.0.0-beta.1`, `.zip`)** | Bật `ERA_ADVANCE_ENABLED=true` mặc định với trần `RELEASE_MAX_ERA='CLASSICAL'` (`ERA_NOT_AVAILABLE_YET`, QA build `VITE_ERA_ADVANCE=true` mở không trần, save Era cao giữ nguyên); thêm trang sao lưu/khôi phục riêng **`backup.html`** (`11` Export / `7` Skip, SHA-256 canonical, `5 MB`, chặn prototype pollution, migration in-memory, khóa phiên đang chạy, xác nhận 2 bước, hoàn tác 1 khe `fq_pre_import_backup`, `isStrictExtensionPageSender`); thêm `scripts/generate-extension-key.mjs` (0 tạo/commit key) + `vite.config.ts` bơm `key`; thêm `version_name: "1.0.0-beta.1"`, nút **Sao chép thông tin chẩn đoán** ẩn PII (`errorRingBuffer.ts`), `docs/MIGRATION_POLICY.md`, và `npm run package:beta` (`release/focusquest-beta-1.0.0-beta.1.zip`, `ZIP_OK:41`, `539,610 B`); **`1,169/1,169 PASS` (`214` tệp)** | ✅🧪 |
| P8.19 | **14 sprite Medieval Age Stardew V2 (châu Âu Trung Cổ, `ART-8`)** | Trích nguyên bản từ `art_src/medieval_stardew/medieval_matrices.md` (`medievalStardewSpriteData.ts`, `14/14` SHA-256 RGBA khớp gốc, xử lý va chạm key `'S'` nội thất `#cda26c` → `'n'` vs đáy bóng → `'S'`); mở rộng `BUILDING_PALETTE_V2` **`82 → 90`** (còn `3` ASCII key); giảm placeholder **`30 → 16`** (`RENAISSANCE: 16`); đèn đêm đúng **`6` sáng / `8` tối** (Beacon Tower `r=1.375` lớn nhất); tên/mô tả EN/VI chuẩn châu Âu Trung Cổ; xóa `public/assets/aistudio/`; **`1,176/1,176 PASS` (`215` tệp)** | ✅🧪 |
| P8.20 | **Mục Graphics trong Settings + bóng đổ động theo mặt trời (`VIS-2`)** | Phương án A (Hybrid Canvas 2D + DOM/SVG): `sunModel.ts` liên tục theo `fq_sky_clock` (`05:00–19:00`), `graphicsSettings.ts` registry mở rộng + preset `off\|low\|medium\|high\|custom` (mặc định `medium`, auto-reduce phiên `4 ms`), `MapShadowsCanvas` (`z-[2]`), bóng cây trong `terrainBitmapRenderer` trước tán cây, bóng dân DOM CSS vars, ẩn `'S'` chỉ với `palette === 'v2'`; `1,597` khóa EN/VI, `178` `ErrorCode`s, `+20` ca kiểm thử (`219` tệp / `1,204` ca) | ✅🧪 |
| P8.20b | **Tách lớp bóng cây, telemetry bóng đầy đủ & sửa dòng bóng `academy` (`VIS-2b`)** | `TerrainBitmapCanvas` tách 3 canvas (`ground` → `tree-shadows` có điều kiện → `canopy`/scrim), `SHADOW_MIN_REDRAW_INTERVAL_MS=400` + vẽ bù `sunState` mới nhất, `ShadowPerformanceMonitor` tính `total = building + tree` (rolling 60, redraws/min 60s, `longtask`), khối `graphics:` chỉ gồm số/boolean/enum trong Copy diagnostics, sửa `academy_l16_24` (`153b5380 → 4205ed8e`); **`1,208/1,208 PASS`** (`219` tệp) | ✅🧪 |
| P8.21 | **Shader / hậu kỳ WebGL tùy chọn (`VIS-3`: bloom, chỉnh màu)** | Cắm thêm vào registry `GRAPHICS_EFFECTS` mà không đổi cấu trúc Settings | ⏳ |

## PHASE 9 — CỔNG BETA 🔄
| Mã chuẩn | Nội dung |
|---|---|
| P9.1 | **✅ Đã chạy vòng QA tự động lần 1 (Playwright/Chromium):** `58` mục (`48 PASS / 0 FAIL / 2 BLOCKED / 8 NEEDS-OWNER`, `0` lỗi `S0/S1`) |
| P9.2 | **✅ Gom lỗi & sửa sau QA:** Đã xử lý dứt điểm `QA-001`, `QA-002`, `Ca 24` và ổn định test ở **`P8.17`** |
| P9.3 | Kiểm tay `8` mục `NEEDS-OWNER` & `Ca 40–46` Beta trên Chrome thật (phiên Focus, Sleep `120m`, toast Windows, đổi giờ, 125%/150%, Export/Import/Undo, chẩn đoán) |
| P9.4 | **🧪 Đã nâng trần beta lên `RENAISSANCE` tại `P8.24`** (`ERA_ADVANCE_ENABLED=true`, `RELEASE_MAX_ERA='RENAISSANCE'`, `release/focusquest-beta-1.0.0-beta.2.zip` `587,005 B`); chờ chủ dự án kiểm tay trên Chrome MV3 rồi phát hành cho bạn bè |

## PHASE 10 — ERA 7–11 🔄
- **`P-Era7-1` (`Industrial content & economy` ✅🧪):** `INDUSTRIAL` (`implemented: true`, `Lv.40–50`, `18` dòng công trình với `line_rail_depot` & `line_conservatory`, `3` dân `engineer`/`foreman`/`industrialist` + Guild `+25%`, `2` awards → `26`, `1,687` khóa EN/VI, Dev QA presets, placeholder sprites; giữ `RELEASE_MAX_ERA = 'RENAISSANCE'`). Chờ chủ dự án duyệt bảng đề xuất kinh tế 2 dòng mới trước khi sang **`P-Era7-2`** (palette & 18 sprite `indexed-v3`, ánh sáng/animation) và **`P-Era7-3`** (`path_industrial`, sprite dân thật, mở cap beta.3).
- **Era 8–11 (`ELECTRIC` → `INTERPLANETARY` ⏳):** Mỗi Era lặp chu kỳ thiết kế → code → sprite; tách UI Endgame `INTERPLANETARY` khỏi thông báo "Coming soon".

## PHASE 11 — BẢN WINDOWS ⏳
Chặn game/ứng dụng gây mất tập trung (đóng/thu nhỏ cửa sổ ngoài allowlist, không dùng desktop riêng), extension vẫn chặn web qua native messaging. Điều kiện bắt đầu: hoàn tất Phase 9 và chủ dự án chốt 3 điều (Rust/Tauri, "Focus Chặt" theo phiên, cách xử lý vi phạm). Chặng: K0 spike → K1 tách lớp `platform` → K2 vỏ Tauri → K3 giám sát cửa sổ → K4 native messaging → K5 bộ cài → K6 QA.

---

## QUY ƯỚC
1. **Mã chuẩn `P<phase>.<bước>`** dùng cho mọi prompt/báo cáo mới; thêm mã cũ trong ngoặc nếu cần. Ví dụ tiêu đề: `P7.3 — Era 4 Classical (ERA-5c-1)`.
2. Mỗi milestone chỉ thuộc **một Phase**. Việc nhỏ phát sinh (sửa lỗi, tài liệu) đặt vào Phase đang chạy dưới bước `.x` mới, không tạo mã ngoài bảng này.
3. Thứ tự bắt buộc: thiết kế → mô phỏng (nếu liên quan số liệu) → duyệt → code → báo cáo → (gom QA ở P9.1).
4. Báo cáo cũ giữ nguyên tên file trong `docs/reports_archive/`; `docs/MILESTONE_DIGEST.md` thêm cột/nhãn Phase.
5. Cập nhật file này sau mỗi milestone: trạng thái, số test, schema.

- **`P9.1` (`Synthesized ambience mixer — Web Audio` ✅🧪):** 8 kênh tổng hợp trực tiếp trong offscreen document (`0` byte audio asset, `fq_ambience_state` mặc định OFF, shared close guard với `MusicCoordinator`, `AmbienceMixerSection` trong `MusicPlayerSheet`, `1,728` khóa EN/VI, `236` tệp / `1,289` ca test, `dist/` `42` tệp / `2,618,678 B`). Chờ chủ dự án nghe thử trên Chrome thật (`docs/design_ambience.md`).
