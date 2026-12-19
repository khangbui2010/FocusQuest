PHASE 8.18 — Beta Readiness

> **Mốc áp dụng:** Trên snapshot sau `P8.17` (`QA Round 1 Fixes`).
> **Mục tiêu:** Chuẩn bị bản Beta phát hành cho bạn bè (cài bằng giải nén `dist/` → `Load unpacked`, không đăng Chrome Web Store), giới hạn chơi đến hết **Classical (Era 4)**, thêm **Sao lưu & Khôi phục (`backup.html`)**, công cụ tạo **ID extension ổn định (`key`)**, nhãn **`1.0.0-beta.1`**, nút **Sao chép thông tin chẩn đoán** bảo mật quyền riêng tư, tài liệu **`docs/MIGRATION_POLICY.md`**, và lệnh đóng gói **`npm run package:beta`**.

---

## 1. Bất biến được giữ nguyên 100%

- **Kinh tế & Nhịp (`simulatePacing.ts`):** `EXIT 0`, **`10/10` Era `+0.0%`**, `RetireDip = 0%`, tổng `357d` (`4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85d`).
- **Zero Passive Income & Vòng đời dân (`P6.12`):** `0` thay đổi.
- **Schema lưu trữ:** **`v14` (`fq_civilization: v9`)** — `0` thay đổi schema chính (`fq_pre_import_backup` là khóa hoàn tác 1 khe tùy chọn, không buộc migration).
- **Quyền manifest (`dist/manifest.json`):** giữ nguyên tuyệt đối **`5` `permissions`** (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`) và **`host_permissions`** (`["http://*/*","https://*/*"]`). Không thêm `downloads`, `tabs`, `unlimitedStorage`.
- **Mạng, Telemetry, Khóa bí mật & CSP:** `0` request mạng mới, `0` telemetry, `0` private key tạo/commit trong repo, `0` inline script ở `dist/backup.html`.
- **Sprite & DNR rules:** `0` thay đổi.

---

## 2. Hai chế độ Build (`Production Beta` vs `QA Uncapped`)

| Chế độ | Lệnh build | `ERA_ADVANCE_ENABLED` | `ERA_ADVANCE_UNCAPPED` | Phạm vi Era |
|---|---|---|---|---|
| **Production Beta (mặc định)** | `npm run clean && npm run build` | **`true`** | **`false`** | Chơi `Stone → Bronze → Iron → Classical`; chặn `Classical → Medieval` bằng mã lỗi **`ERA_NOT_AVAILABLE_YET`** (UI không hiện nút xác nhận và không hiện con số phí). Save `Medieval`/`Renaissance` từ QA vẫn tải và chơi bình thường. |
| **QA Uncapped** | `VITE_ERA_ADVANCE=true npm run build` | **`true`** | **`true`** | Mở toàn bộ Era đã cài đặt (`Stone → Renaissance`) để test nội dung Era 5–6. |

*(Khóa cứng `allowEraAdvance: false` trong `CivilizationCoordinator` hoặc `setMockEraAdvanceEnabledForTest(false)` ở test/simulator vẫn hoạt động như kill-switch tường minh trả `ERA_ADVANCE_DISABLED`.)*

---

## 3. Bảng phân loại toàn bộ khóa `chrome.storage.local` (`18` khóa = `11` Export + `7` Skip)

| Khóa lưu trữ | Hành vi Backup | Lý do |
|---|---|---|
| `fq_schema_version` | **EXPORT** | Xác định phiên bản schema để chạy migration trong `MemoryStorageAdapter` hoặc từ chối save tương lai. |
| `fq_economy` | **EXPORT** | Dữ liệu ví Coin, XP và Level của người chơi. |
| `fq_profiles` | **EXPORT** | Hồ sơ tập trung và Allowlist *(UI `backup.html` hiện cảnh báo quyền riêng tư rõ ràng về tên miền Allowlist)*. |
| `fq_active_profile_id` | **EXPORT** | Profile đang chọn hiện tại. |
| `fq_daily_stats` | **EXPORT** | Lịch sử thống kê phút Focus / thưởng theo ngày. |
| `fq_settings` | **EXPORT** | Ngôn ngữ, chuông, Theme Mode và các tùy chọn người dùng. |
| `fq_civilization` | **EXPORT** | Bản đồ, công trình, Inventory, Đường, dân làng, Era và job xây dựng. |
| `fq_quests` | **EXPORT** | Tiến độ nhiệm vụ hằng ngày / hằng tuần. |
| `fq_awards` | **EXPORT** | Cấp thành tựu và bộ đếm tích lũy. |
| `fq_sky_clock` | **EXPORT** | Đồng hồ ngày/đêm thuần hình ảnh. |
| `fq_tutorial` | **EXPORT** | Trạng thái hướng dẫn *(khi nhập save đã có tiến độ, tự đặt `done` để không chạy lại tutorial từ đầu)*. |
| `fq_current_session` | **SKIP** | Trạng thái phiên Focus đang chạy — không được mang sang thiết bị khác hay ghi đè phiên hiện tại. |
| `fq_session_active_marker` | **SKIP** | Cờ tạm chống restart SW giữa phiên. |
| `fq_music_state` | **SKIP** | Trạng thái phát nhạc tạm thời (cục bộ từng máy). |
| `fq_music_catalog_cache` | **SKIP** | Bộ nhớ đệm catalog nhạc tải online. |
| `fq_build_draft` | **SKIP** | Bản nháp ghost đặt thử chưa xác nhận. |
| `fq_civilization_backup` | **SKIP** | Ảnh chụp nội bộ của cơ chế transaction/recovery văn minh. |
| `fq_pre_import_backup` | **SKIP** | Khe hoàn tác 1 lần ngay trước lần Import gần nhất (chỉ nằm cục bộ trên máy). |

### Bảo vệ khi Export / Import (`backup.html`)
- Mở tab riêng qua `chrome.tabs.create` (không cần quyền `"tabs"`); tải file `focusquest-save-YYYYMMDD-HHMM.json` qua `Blob` + `<a download>` (không cần quyền `"downloads"`).
- Envelope `{ app: 'focus-quest', format: 1, exportedAt, appVersion, schemaVersion, civilizationSchemaVersion, data, checksum }` kèm SHA-256 canonical JSON.
- Chặn: tệp `> 5 MB`, JSON hỏng, sai checksum, sai `app`, schema tương lai (`BACKUP_UNSUPPORTED_VERSION`), `__proto__` / `constructor` / `prototype`, mảng vượt giới hạn, độ sâu object quá lớn, Coin âm / `NaN` / `Infinity`.
- Migration save cũ (`v10..v13`) chạy cô lập trong `MemoryStorageAdapter`; khóa khi có phiên Focus đang chạy (`BACKUP_SESSION_ACTIVE`); xác nhận ghi đè 2 bước; lưu 1 khe `fq_pre_import_backup` rồi ghi nguyên tử bằng `setMultiple`; xóa khóa tạm, dọn alarm/DNR và `reinitializeFromStorage()`.
- `isStrictExtensionPageSender` chặn mọi sender không phải trang nội bộ của chính extension (`BACKUP_FORBIDDEN_SENDER`).

---

## 4. Phần C — Thứ tự bắt buộc cho Chủ dự án khi bật ID extension ổn định (`key`)

> **Không có private key nào được tạo hoặc commit trong repo.** Thư mục `keys/`, tệp `*.pem`, và `release/` đã được thêm vào `.gitignore`.

Khi chủ dự án muốn khóa ID cố định cho các bản beta sau, hãy làm **đúng thứ tự sau**:
1. **Xuất (Export) bản save hiện tại** từ extension đang dùng (trước khi đổi ID).
2. Chạy `node scripts/generate-extension-key.mjs` để tạo khóa RSA-2048 cục bộ tại `keys/extension-key.pem` (gitignored) và in ra public key base64 DER + ID Chrome `32` ký tự (`a`–`p`).
3. Đặt public key vào biến môi trường `FQ_EXTENSION_KEY` (hoặc lưu tại `public/extension-key.pub`) để `vite.config.ts` tự bơm `"key"` vào `dist/manifest.json`.
4. **Rebuild / đóng gói (`npm run package:beta`) và tải lại extension** (Chrome sẽ cấp ID mới cố định).
5. **Nhập (Import) lại tệp `.json`** vừa xuất ở bước 1 qua `backup.html`.

*(Lưu giữ `keys/extension-key.pem` ở nơi an toàn ngoài git để giữ nguyên ID cho mọi bản phát hành tương lai.)*

---

## 5. Phần D — Beta Polish & Gói phát hành

- **`public/manifest.json`:** `"version_name": "1.0.0-beta.1"`, giữ `"version": "1.0.0"`. `SettingsModal` ưu tiên hiển thị `version_name`.
- **Sao chép thông tin chẩn đoán (`SettingsModal`):** nút copy gồm version, schema, Era, số công trình/dân, kích thước storage, chế độ build, trình duyệt/OS, và 20 mã lỗi gần nhất đã lọc (`errorRingBuffer.ts`). **Tuyệt đối không** kèm Allowlist, URL, tên profile, hay nội dung save.
- **Tài liệu chính sách migration:** [`docs/MIGRATION_POLICY.md`](./docs/MIGRATION_POLICY.md) (đã ghi nhận mục hoãn snapshot tự động trước migration theo hạn mức `10 MB` trong [`docs/OPEN_ITEMS.md`](./docs/OPEN_ITEMS.md)).
- **Gói phát hành (`npm run package:beta`):** đã sửa `scripts/package-beta.mjs` dùng `execFileSync('python3', ...)` an toàn; quét sạch `dist/` (không có `*.map`, `*.pem`, `*.key`, `GOD MODE`, `DEV_*`); tạo **`release/focusquest-beta-1.0.0-beta.1.zip`** (`539,610 bytes`, `ZIP_OK:41`) kèm **`release/README-BETA.md`** song ngữ Việt/Anh.

---

## 6. Kết quả Cổng Kiểm Định (Sau `P8.18`)

| Cổng | Kết quả | Chi tiết |
|---|---|---|
| **`npm run lint` (`tsc --noEmit`)** | **`PASS` (`0` lỗi)** | Đã sửa 2 method mock ở `betaEraCapP818.test.ts` (`clear`, `setBadgeText`/`setBadgeBackgroundColor`/`clearBadge`). |
| **`npm test`** | **`1,169 / 1,169 PASS` (`0` FAIL)** | **`214` tệp** (`+3` tệp mới P8.18: `betaEraCapP818`, `backupImportExportP818`, `betaReadinessP818` = `+16` ca); đã cập nhật assertion contract P8.18 trên các test cũ và nâng `setMockEraAdvanceEnabledForTest` thành tri-state `boolean \| null`. |
| **`TZ=Pacific/Honolulu` (P8.18 + Date Audit)** | **`16 / 16 PASS` (`0` FAIL)** | Toàn bộ test P8.18 + kiểm tra múi giờ xanh. |
| **`npx tsx scripts/simulatePacing.ts`** | **`PASS` (`EXIT 0`)** | **`10/10` Era `+0.0%`**, `RetireDip = 0%`, `357d` tổng. |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS`** | Bản QA uncapped biên dịch sạch. |
| **`npm run clean && npm run build`** | **`PASS`** | `dist/`: **`40` tệp / `2,311,648 B`**, `backup.html` `0` inline script, `manifest.json` giữ nguyên `5` `permissions` & `host_permissions`, `hasKey: false`. |
| **`npm run package:beta`** | **`PASS`** | `ZIP_OK:41` · `release/focusquest-beta-1.0.0-beta.1.zip` (`539,610 B`) + `release/README-BETA.md` · `0` artifact cấm. |
| **i18n & ErrorCodes** | **`PASS`** | **`1,580`** khóa EN/VI khớp `100%` · **`177`** `ErrorCode`s. |

---

## 7. Tài liệu & Xoay vòng báo cáo (`docs/WORKFLOW.md`)

- Chuyển `docs/reports/report_p8_11_audit.md` → `docs/reports_archive/report_p8_11_audit.md` (`#98`).
- Chuyển `/respond.md` (`P8.17`) → `docs/reports/report_p8_17_qa_fixes.md`.
- Giữ đúng `6` báo cáo gần nhất tại `docs/reports/` + `/respond.md` mới (`P8.18`).
- Cập nhật `docs/reports_archive/INDEX.md`, `docs/QA_ERA_ADVANCE.md` (`Ca 1`, `Ca 40–46`), `PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, và `docs/OPEN_ITEMS.md`.
