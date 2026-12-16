PHASE 8.9 — Credits rework

> **Trạng thái:** **HOÀN TẤT & NGHIỆM THU 100%** · `npm test` **`1,040 / 1,040 PASS`** (`183` tệp, `0` FAIL) · `npm run lint` **`0` lỗi** · `npx tsx scripts/simulatePacing.ts` **`10/10 +0.0%` (`357d`, `RetireDip = 0%`)** · Schema **`v14 / civ v9`** · **`ERA_ADVANCE_ENABLED = false`** trong production `dist/` (`33` tệp / **`2,133,282 B`**; `VITE_ERA_ADVANCE=true` cũng `PASS`).

---

## 1. Mục Tiêu & Phạm Vi Thực Hiện (`P8.9`)

Chuyển toàn bộ phần ghi công âm nhạc (License & Attribution), pixel art và liên kết bản quyền vào màn hình phụ **Credits** trong `SettingsModal`, làm gọn trình phát nhạc `MusicPlayerSheet`, xóa `CREDITS.md` ở gốc repo và giữ nguyên 100% kinh tế, sprite, vòng đời dân (`P6.12`), logic phát nhạc, cơ chế tải/kiểm tra `tracks.json` và schema lưu trữ (`v14 / civ v9`).

---

## 2. Chi Tiết Thay Đổi Theo Từng Hạng Mục

### A. Màn hình phụ Credits trong `SettingsModal.tsx`
- Thêm điều hướng màn hình nội bộ (`section: 'main' | 'credits'`, nhận prop `initialSection?: 'main' | 'credits'`, đồng bộ lại khi mở modal, giữ state UI thuần cục bộ không lưu storage) bên trong kích thước chuẩn `max-w-[360px] max-h-[540px]`, cuộn dọc gọn, không tràn ngang.
- Màn hình chính vẫn giữ đầy đủ điều khiển **Session Chime** và **Language (EN/VI)**, đồng thời thêm thẻ mở màn hình phụ Credits (`settings-credits-open-btn`); màn hình Credits có nút quay lại (`settings-credits-back-btn`).
- **Mục Âm nhạc (`LOFI`):**
  - Lấy toàn bộ bản nhạc trực tiếp từ `musicCatalog` hiện có (không fetch thêm trong modal), gom nhóm theo cặp `creator::license` (`formatTrackCount`) kèm đầy đủ tên bài (`title`), nghệ sĩ (`artist`), dòng `attribution` (hiển thị với các giấy phép cần ghi công theo `isAttributionRequired(license)` như `CC-BY*`/`CC-BY-SA*`, không áp nhãn này cho `CC0-1.0`), nhãn bản gốc / đã chỉnh sửa (`isModified`), và các liên kết `https:` kiểm tra nghiêm ngặt qua `isValidHttpsUrl` (`target="_blank" rel="noopener noreferrer"`).
  - Mọi chuỗi lấy từ `tracks.json` được render qua text JSX mặc định của React (escape an toàn, không dùng raw HTML).
  - Khi danh mục nhạc chưa tải xong hoặc ngoại tuyến (`musicCatalog.length === 0`), hiển thị trạng thái fallback (`settings-credits-empty-music`) kèm liên kết tới `LOFI_ARCHIVE_URL` (`https://khangbui2010.github.io/FocusQuest-LOFI-archive/`, xuất tại `src/data/musicCatalog.ts`) và nút **Làm mới danh mục** (`settings-credits-refresh-btn`) gọi lại `onRefreshCatalog`.
- **Mục Nghệ thuật & Pixel Art:**
  - Ghi công bộ nền/pixel Kenney Tiny Town & Tiny Dungeon (`CC0-1.0`, liên kết `https://kenney.nl/` và `https://creativecommons.org/publicdomain/zero/1.0/`).
  - Ghi công phần pixel art tự vẽ của dự án (tập trung rõ nguồn đóng góp gốc, không nhắc các ràng buộc bảng màu nội bộ).

### B. Làm gọn `MusicPlayerSheet.tsx` & nối luồng `App.tsx`
- Gỡ hoàn toàn khung mở rộng nội tuyến trong `MusicPlayerSheet.tsx`: xóa `music-credits-section`, nút chân trang `music-credits-toggle-btn`, `isCreditsOpen`, `attributionEntries`, prop `defaultCreditsOpen`, cùng các import thừa (`ExternalLink`, `ShieldCheck`, `isAttributionRequired`).
- Giữ nguyên bộ đếm tổng bài (`music.playlistHeading`) và badge giấy phép ngắn (`music-track-license-*`) trên từng hàng bài hát để hiển thị nhanh trong sheet.
- Thay nút chân trang bằng `music-credits-open-settings-btn` gọi `onOpenCredits` để `PopupShell` (`src/App.tsx`) chuyển thẳng sang `SettingsModal` tại mục `'credits'` mà không dừng hay làm gián đoạn nhạc đang phát (`settingsInitialSection` + trạng thái fallback nội bộ).

### C. Xóa `/CREDITS.md` & dọn tài liệu liên quan
- Xóa `/CREDITS.md` ở gốc repo (giữ nguyên `/public/assets/sprites/CREDITS.md` và hai tệp `License.txt` trong `public/assets/sprites/kenney-tiny-town/` và `kenney-tiny-dungeon/`).
- Cập nhật `/README.md` (mục Assets & Credits) và `/docs/design_multilevel_upgrade.md` bỏ tham chiếu hỏng tới `/CREDITS.md` ở gốc repo.
- Xoay vòng báo cáo đúng quy trình `docs/WORKFLOW.md`: lưu trữ `/docs/reports/report_p7_9c_design.md` → `/docs/reports_archive/report_p7_9c_design.md` (`INDEX.md` `#89`) và lưu `/docs/reports/report_p8_9_credits.md` để `docs/reports/` giữ đúng `6` tệp hiện hành; cập nhật `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, và bổ sung **Ca 16** vào `docs/QA_ERA_ADVANCE.md` để kiểm tra thủ công trên Chrome MV3.

### D. Bản địa hóa (i18n) & Bộ kiểm thử (`1,040` ca)
- Gỡ `9` khóa `music.credits*` không còn dùng (`music.creditsFooterBtn`, `music.creditsHeading`, `music.licenseLabel`, `music.creatorLabel`, `music.modifiedYes`, `music.modifiedNo`, `music.sourceLink`, `music.licenseLink`, `music.attributionRequiredBadge`) và thêm `29` khóa `settings.credits.*` mới + cập nhật `header.settingsTitle` trong `src/i18n/locales/en.ts` và `vi.ts` (`1,428 - 9 + 29 = 1,448` khóa, đối xứng EN/VI 100%, khớp placeholder và vượt qua kiểm tra `i18nStaticGuard` / `fullBilingual`).
- Cập nhật `__tests__/ui/lofi2MusicUi.test.ts` & `__tests__/ui/musicPlayerSheet.test.ts`; bổ sung tệp mới `__tests__/ui/creditsSettingsP89.test.ts` (`+5` ca kiểm tra sub-screen Credits, gom nhóm creator/license, `isAttributionRequired` vs `CC0-1.0`, lọc `https:`, fallback offline + nút Refresh, và chuyển trang từ `MusicPlayerSheet`).

---

## 3. Kết Quả Kiểm Định Cuối (`EXIT 0`)

- `npm run lint` (`tsc --noEmit`): **0 lỗi (PASS)**.
- `VITE_ERA_ADVANCE=true npm run build`: **PASS** (`1.10s`).
- `npm run clean && npm run build`: **PASS** (`1.10s`, `ERA_ADVANCE_ENABLED = false`, `dist/` trên đĩa: **`33` tệp / `2,133,282 B`**).
- `npx tsx scripts/simulatePacing.ts`: **EXIT 0 · `10/10` Era đạt `+0.0%`**.
- `npm test`: **`1,040 / 1,040 PASS` (`0 FAIL`, `183` tệp = `1,036` `test(` tĩnh + `4` ca động `lifecycleRecovery.test.ts`)** — cụ thể `background`: `40/260/264`, `core`: `55/368/368`, `storage`: `19/55/55`, `integration`: `3/7/7`, `ui`: `66/346/346`.
- Kiểm thử thủ công Chrome MV3: xem hướng dẫn đối chiếu tại **Ca 16** trong `docs/QA_ERA_ADVANCE.md`.
