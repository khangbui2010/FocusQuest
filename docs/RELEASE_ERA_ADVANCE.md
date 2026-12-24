# Quy Trình Phát Hành & Rollback Chuyển Era — Focus Quest

## 1. Nguyên tắc một nguồn sự thật (Single Source of Truth)
- Cờ mặc định tại `src/core/civilization/constants.ts`:
  - `ERA_ADVANCE_ENABLED = true` (mặc định production bật chuyển Era).
  - `RELEASE_MAX_ERA = 'RENAISSANCE'` (**Era 6**, nâng từ `'CLASSICAL'` ở `P8.24`).
  - `ERA_ADVANCE_UNCAPPED = resolveDefaultEraAdvanceUncapped()` (đọc cờ build-time `__FQ_ERA_ADVANCE_ENABLED__` từ `process.env.VITE_ERA_ADVANCE === 'true'`, mặc định `false`).
- Cơ chế chặn cap được giữ nguyên ở **hai nơi**: `src/background/civilizationCoordinator.ts` (SW) và `src/ui/services/extensionClient.ts` (web preview mock). Cả hai trả `ERA_NOT_AVAILABLE_YET` kèm `{ targetEra, maxEra: RELEASE_MAX_ERA }` khi vượt trần Era.
- Schema hiện hành: **`v14 / fq_civilization v9`**.
- `public/manifest.json` giữ nguyên **`5` quyền** (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`) + `host_permissions`, `version: "1.0.0"`, `version_name: "1.0.0-beta.2"`.

## 2. Quy trình đóng gói bản Beta (`1.0.0-beta.2`)
1. Đảm bảo đã hoàn thành kiểm thử tự động & checklist trong `docs/QA_ERA_ADVANCE.md`:
   - `npm run lint` (`0` lỗi `tsc --noEmit`)
   - `npx tsx scripts/simulatePacing.ts` (`10/10 +0.0%`)
   - `npm test` (`0` fail)
2. Chạy `npm run package:beta` (`scripts/package-beta.mjs`):
   - Tự động xóa `VITE_ERA_ADVANCE` khỏi env, build production mặc định (`npm run clean && npm run build`).
   - Quét `dist/` chặn `*.map`, `*.pem`, `*.key`, `GOD MODE`, `DEV_*`, private key header.
   - Đóng gói `release/focusquest-beta-1.0.0-beta.2.zip` kèm `README-BETA.md` (hướng dẫn `Load unpacked`, sao lưu/khôi phục, cảnh báo không đổi đường dẫn thư mục khi chưa có `key`, `Copy diagnostics`).

## 3. Đường lui an toàn (Rollback Plan)
Nếu phát hiện sự cố sau khi nâng trần lên `RENAISSANCE` và cần hạ trần hoặc tắt khẩn cấp:
1. Hạ `RELEASE_MAX_ERA` về `'CLASSICAL'` (hoặc đặt `ERA_ADVANCE_ENABLED = false` nếu cần khóa toàn bộ tiến Era), giữ nguyên toàn bộ schema (`v14 / civ v9`), `16` dòng công trình và dữ liệu người chơi Era 1–6.
2. Hành vi sau rollback:
   - Người chơi đã ở `MEDIEVAL` hoặc `RENAISSANCE` **không** bị tụt Era, **không** mất công trình/dân làng/awards/CoinBonus, vẫn xây/nâng cấp/tuyển dân thuộc Era đã mở bình thường.
   - Hệ thống chỉ chặn thao tác **lên Era mới** (`ERA_NOT_AVAILABLE_YET` hoặc `ERA_ADVANCE_DISABLED`), không gây crash popup hay service worker.
3. Chạy lại `npm run lint`, `npm test`, và `npm run package:beta` trước khi gửi bản vá.
