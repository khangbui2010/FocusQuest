# Quy Trình Phát Hành & Rollback Chuyển Era — Focus Quest

## 1. Nguyên tắc một nguồn sự thật (Single Source of Truth)
- Cờ mặc định `ERA_ADVANCE_ENABLED` nằm tại `src/core/civilization/constants.ts` (giá trị mặc định: `false`).
- `vite.config.ts` inject giá trị build-time `__FQ_ERA_ADVANCE_ENABLED__` từ `process.env.VITE_ERA_ADVANCE === 'true'` (`false` mặc định).
- `public/manifest.json` **không** thay đổi quyền qua các bước bật/rollback.

## 2. Quy trình bật chuyển Era khi phát hành
1. Đảm bảo toàn bộ checklist trong `docs/QA_ERA_ADVANCE.md` đã pass trên Chrome thật bằng bản build `VITE_ERA_ADVANCE=true npm run build`.
2. Đổi mặc định phát hành (`constants.ts` / biến môi trường CI phát hành `VITE_ERA_ADVANCE=true`), chạy:
   - `npm run lint` (0 lỗi)
   - `npm run clean && npm run build`
   - `npm test` (0 fail, kiểm tra cả isolation `dist/`)
3. Đóng gói `dist/` và kiểm tra bản build cuối cùng trên Chrome trước khi gửi Chrome Web Store.

## 3. Đường lui an toàn (Rollback Plan)
Nếu phát hiện sự cố sau khi bật switch và cần tắt khẩn cấp:
1. Đưa `ERA_ADVANCE_ENABLED` về `false` (hoặc build không có `VITE_ERA_ADVANCE=true`), giữ nguyên toàn bộ schema (`v8` / `civ schema 2`), 10 dòng công trình thống nhất và state của `BRONZE_AGE` / `IRON_AGE`.
2. Đảm bảo hành vi sau rollback:
   - Người chơi đã ở `BRONZE_AGE` hoặc `IRON_AGE` **không** bị tụt Era, **không** mất công trình/dân làng/awards/CoinBonus, vẫn xây/nâng cấp/tuyển dân làng thuộc Era đã mở bình thường.
   - Hệ thống chỉ chặn thao tác **lên Era mới** (`ERA_ADVANCE_DISABLED`), không gây crash popup hay service worker.
3. Build lại `npm run clean && npm run build`, chạy `npm test` xác nhận toàn bộ test rollback ("Đường lui") pass trước khi phát hành bản vá.
