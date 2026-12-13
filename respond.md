PHASE 8.9 — Credits rework

> **Trạng thái:** **HOÀN TẤT & NGHIỆM THU 100%** · `npm test` **`1,040 / 1,040 PASS`** (`183` tệp, `0` FAIL) · `npm run lint` **`0` lỗi** · `npx tsx scripts/simulatePacing.ts` **`10/10 +0.0%` (`357d`, `RetireDip = 0%`)** · Schema **`v14 / civ v9`** · **`ERA_ADVANCE_ENABLED = false`** trong production `dist/` (`33` tệp / **`2,133,282 B`**; `VITE_ERA_ADVANCE=true` cũng `PASS`).

---

## 1. Xác Nhận Baseline & Phạm Vi

- Đọc nhanh codebase/tests trên snapshot P6.12 (`1,035` ca / `182` tệp / `v14 / civ v9` / `ERA_ADVANCE_ENABLED = false`); không chỉnh sửa kinh tế, sprite, vòng đời dân (`P6.12`), logic phát nhạc, cơ chế tải/validate `tracks.json` hay schema lưu trữ.
- Toàn bộ yêu cầu A–D của `P8.9` được triển khai mới trên nhánh giao diện `SettingsModal`, `MusicPlayerSheet`, `App.tsx` (`PopupShell`), từ điển `en.ts`/`vi.ts`, dọn `/CREDITS.md` và cập nhật tài liệu/kiểm thử tương ứng.

---

## 2. Tóm Tắt Thực Hiện A–D

### A. Màn hình phụ Credits trong `src/ui/components/SettingsModal.tsx`
- Bổ sung trạng thái điều hướng cục bộ (`section: 'main' | 'credits'`, không lưu persistence) và prop `initialSection?: 'main' | 'credits'` vừa khung popup `max-w-[360px] max-h-[540px]`, cuộn dọc sạch không tràn ngang; giữ nguyên điều khiển **Session Chime** và **Language** ở màn hình chính và bổ sung nút quay lại `settings-credits-back-btn` ở màn hình Credits.
- Hiển thị toàn bộ bản nhạc từ `musicCatalog` hiện có, gom nhóm theo `creator::license`, kèm `attribution` đầy đủ và nhãn *Attribution Required* chỉ cho giấy phép cần ghi công (`isAttributionRequired(license)` đối với `CC-BY*`/`CC-BY-SA*`, không hiện với `CC0-1.0`), phân biệt bản gốc / đã chỉnh sửa (`isModified`), render text thuần React-escaped và kiểm tra mọi đường dẫn `https:` bằng `isValidHttpsUrl` (`target="_blank" rel="noopener noreferrer"`).
- Khi danh mục trống hoặc offline (`musicCatalog.length === 0`), hiển thị `settings-credits-empty-music` kèm liên kết tới `LOFI_ARCHIVE_URL` (`https://khangbui2010.github.io/FocusQuest-LOFI-archive/`, export từ `src/data/musicCatalog.ts`) và nút làm mới `settings-credits-refresh-btn` gọi `onRefreshCatalog`.
- Hiển thị mục Pixel Art ghi công **Kenney Tiny Town & Tiny Dungeon (`CC0-1.0`)** với liên kết `https://kenney.nl/` và `https://creativecommons.org/publicdomain/zero/1.0/`, cùng ghi công pixel art gốc của dự án (không nhắc ràng buộc bảng màu nội bộ).

### B. Làm gọn `src/ui/components/MusicPlayerSheet.tsx` & nối `src/App.tsx`
- Gỡ khung nội tuyến cũ trong `MusicPlayerSheet.tsx` (`music-credits-section`, `music-credits-toggle-btn`, `isCreditsOpen`, `attributionEntries`, `defaultCreditsOpen`, cùng các import thừa `ExternalLink`, `ShieldCheck`, `isAttributionRequired`).
- Thay bằng nút chân trang `music-credits-open-settings-btn` kích hoạt `onOpenCredits` để `PopupShell` (`src/App.tsx`) mở `SettingsModal` thẳng ở `'credits'` mà không dừng/ảnh hưởng bài nhạc đang phát; giữ nguyên bộ đếm bài chân trang (`music.playlistHeading`) và nhãn giấy phép ngắn `music-track-license-*` trên từng dòng nhạc.

### C. Gỡ `/CREDITS.md` & đồng bộ tài liệu
- Xóa tệp `/CREDITS.md` ở gốc repo (giữ nguyên `/public/assets/sprites/CREDITS.md` và hai tệp `License.txt` của Kenney Tiny Town & Tiny Dungeon).
- Cập nhật `/README.md` và `/docs/design_multilevel_upgrade.md` để không còn trỏ về `/CREDITS.md` gốc.
- Lưu trữ `report_p7_9c_design.md` sang `docs/reports_archive/` (`INDEX.md` `#89`), thêm `docs/reports/report_p8_9_credits.md` (giữ đúng `6` báo cáo tại `docs/reports/`), đồng bộ `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, và bổ sung **Ca 16** vào `docs/QA_ERA_ADVANCE.md`.

### D. Bản địa hóa & Kiểm thử
- Xóa `9` khóa `music.credits*` hết dùng và thêm `29` khóa `settings.credits.*` + cập nhật `header.settingsTitle` trong `src/i18n/locales/en.ts` và `vi.ts`: tổng **`1,448` khóa**, đối xứng EN/VI 100% (`i18nStaticGuard` & `fullBilingual` PASS).
- Cập nhật `__tests__/ui/lofi2MusicUi.test.ts` & `__tests__/ui/musicPlayerSheet.test.ts`; tạo mới `__tests__/ui/creditsSettingsP89.test.ts` (`+5` ca).

---

## 3. Kết Quả Kiểm Định Cuối (`EXIT 0`)

- `npm run lint` (`tsc --noEmit`): **0 lỗi (PASS)**.
- `VITE_ERA_ADVANCE=true npm run build`: **PASS** (`1.10s`).
- `npm run clean && npm run build`: **PASS** (`1.10s`, `ERA_ADVANCE_ENABLED = false`, `dist/` **`33` tệp / `2,133,282 B`**).
- `npx tsx scripts/simulatePacing.ts`: **EXIT 0 · `10/10` Era đạt `+0.0%`**.
- `npm test`: **`1,040 / 1,040 PASS` (`0 FAIL`, `183` tệp = `1,036` `test(` tĩnh + `4` ca động `lifecycleRecovery.test.ts`)** (`background`: `40/260/264`, `core`: `55/368/368`, `storage`: `19/55/55`, `integration`: `3/7/7`, `ui`: `66/346/346`).
- Ghi chú QA Chrome MV3: thao tác kiểm tra popup trực tiếp xem tại **Ca 16** trong `docs/QA_ERA_ADVANCE.md`.
