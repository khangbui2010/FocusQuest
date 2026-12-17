# FOCUS QUEST — DANH SÁCH HẠNG MỤC CÒN MỞ (`OPEN ITEMS`, SAU `P8.15-FIX`)

> **Mốc cập nhật:** Sau **P8.15-FIX (`Tutorial Soft-lock & Reward Accuracy`)** · `schema v14 / fq_civilization v9` · `ERA_ADVANCE_ENABLED = false` trong production `dist/`.
> **Quy tắc:** Chỉ ghi nhận các hạng mục thật đã kiểm chứng trên mã nguồn hiện tại; không tự ý sửa kinh tế, sprite, vòng đời dân `P6.12`, Era 7–11, hay schema lưu trữ.

---

## 1. Hạng Mục Chờ Triển Khai Theo Roadmap (`P8.3`, `P8.4`, `P9–P11`)

| Hạng mục | Phase | Hiện trạng đo được trên đĩa | Việc cần làm tiếp |
|---|---|---|---|
| **`30` Sprite Công Trình Placeholder (`Medieval` & `Renaissance`)** | **`P8.3`** | **`35/35`** slot Era 1–4 (`Stone 5`, `Bronze 8`, `Iron 10`, `Classical 12`) đã dùng Stardew V2; còn **`30` placeholder** (`MEDIEVAL: 14`, `RENAISSANCE: 16`) trên tổng `65` Band Slots (`64 generated / 0 hand_drawn / 1 instant`). | Đặt vẽ & tích hợp **`14` sprite Medieval + `16` sprite Renaissance** theo [`docs/ART_DIRECTION.md`](./ART_DIRECTION.md) (`BUILDING_PALETTE_V2`, neo đáy `0 <= overflowTop <= 32`, `0` pixel lượng tử hóa). |
| **Nền Bản Đồ Theo Era & Tile Đường Kiểu Ray `64×64`** | **`P8.4`** | Bản đồ vẫn dùng nền cỏ cơ sở Tiny Town; Đường ray dùng renderer thủ tục `pathSprites.ts` (`64×64`, thân `8px` `[4..11]`, `16` biến thể `0..15`, không có Row 4) kèm hook `PATH_ERA_SPRITESHEET_HOOKS`. | Vẽ bộ nền địa hình theo Era (`ERA_GROUND_REGISTRY` Era 1–6 + khung 7–11, hài hòa lớp rừng tối `0.44` & ngày/đêm) và bộ PNG Đường **`64×64 px`** (`4×4` biến thể `conn 0..15`, thân `8px`, `TINY_TOWN_PALETTE`). |
| **Vòng QA Lớn & Kiểm Tay Chrome Unpacked (`>= 116`)** | **`P9.1–P9.4`** | Bộ test Node SSR (**`1,141/1,141 PASS`** trên `208` tệp), `tsc --noEmit` (`0` lỗi), `simulatePacing` (`10/10 +0.0%`), và checklist [`docs/QA_ERA_ADVANCE.md`](./QA_ERA_ADVANCE.md) (`Ca 1–37`) đã sẵn sàng. | Chạy QA E2E & kiểm tay trên Chrome thật với `VITE_ERA_ADVANCE=true npm run build` (`Ca 1–37`), gom/sửa lỗi phát sinh nếu có, rồi bật `ERA_ADVANCE_ENABLED = true` phát hành Beta (`P9.4`). |
| **Nội Dung Era 7–11 (`INDUSTRIAL` → `INTERPLANETARY`)** | **`P10`** | `ERA_CONFIG_TABLE` đã có dữ liệu nhịp `PACE-2b / P6.12` cho `10` chặng (`ELECTRIC` thay `EARLY_MODERN`), nhưng Era 7–11 đang giữ **`implemented: false`** (`ERA_TARGET_INVALID`). | Thiết kế → mô phỏng → cài đặt công trình, dân làng, awards, mở khóa Era 7–11 và tách thông điệp Endgame `INTERPLANETARY` khỏi màn "Coming soon". |
| **Ứng Dụng Chặn App/Game trên Windows** | **`P11`** | Chưa khởi tạo (dự kiến sau `Phase 9` và sau khi chốt Tauri/Rust, "Focus Chặt", native messaging). | Bắt đầu từ `K0` spike sau khi hoàn thành `Phase 9`. |

---

## 2. Ghi Nhận Từ Kiểm Toán Chặng F (`Audit-Only`, Không Sửa Code Trong `P8.10`)

1. **Đếm Founder đã nghỉ hưu trong công thức giá tuyển dân Stone (`src/core/civilization/villager.ts:614-615`):**
   - `getNextVillagerRecruitCost` cộng `+1` vào `n` khi `spec.founderCountsForCost && founderRole && isVillagerRole(founderRole)` — tức **tính cả Founder dù đã nghỉ hưu** vào biến `n` của `round(25 × 1.35^n)` cho pool Stone (`5` dân trả phí ở `n = 1..5`).
   - Giữ nguyên ở `P8.10` (thuộc phạm vi bất biến `P6.12` không được đụng); ghi nhận để cân nhắc nếu chủ dự án muốn đổi chính sách ở bản vá sau.
2. **Nhánh mô phỏng `CASUAL_SUBOPTIMAL` không kích hoạt `savingPhase` (`scripts/simulatePacing.ts:992`):**
   - Dòng `992` (`if (params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && params.strategy !== 'CASUAL_SUBOPTIMAL')`) khiến bot Casual bỏ qua ngưỡng tiết kiệm trước cổng Era (`coins >= feeTarget * 0.75`), dẫn tới việc tiếp tục tiêu tiền nâng công trình thay vì gom **`218,000 C`** ở `MODERN → FUTURISTIC` (gây bước nhảy `+371.5d / d993` ở `Casual 1h/d` và `+453.3d / d774` ở `Casual 2h/d`, trong khi `OPTIMAL_AGGRESSIVE` vẫn giữ chuẩn `+70.0d / d272`).
   - Chỉ là logic bot mô phỏng (không ảnh hưởng game thật hay người chơi); ghi nhận cho lần tinh chỉnh `simulatePacing.ts` thuộc Phase 10 nếu cần.
3. **`unifiedModel` di sản trong `docs/design_numbers.json`:**
   - Phần `ERA_ADVANCE_FEE_DATA` và các nhánh hiện đại trong `docs/design_numbers.json` khớp chuẩn `P6.12` / `P7.6`; riêng khối tóm tắt `unifiedModel` cũ cho Bronze/Iron vẫn được giữ nguyên để không làm gãy test tương thích `__tests__/core/designNumbersSync5c2c1c.test.ts`.
4. **Cảnh báo biên dịch phụ khi bật `--noUnusedLocals --noUnusedParameters` ở các tệp ngoài `TimerView.tsx`:**
   - `TimerView.tsx` đã được dọn sạch (`ArrowRight` và `progressPercent` dư sau Chặng C đã được gỡ). Một vài biến/import không dùng từ các mốc cũ vẫn tồn tại không gây lỗi dưới cấu hình chuẩn (`BuildingDetailsModal.tsx:28,45`, `MapGridView.tsx:37`, `extensionClient.ts:114` và một số file `__tests__/` / `scripts/`), để dành dọn riêng nếu dự án siết `tsconfig` sau `P8.11`.
5. **Các mục mức nhẹ (`S3`) chỉ báo cáo ở kiểm toán `P8.11–P8.13` (`docs/AUDIT_P8_11.md` & Phụ lục `B5`):**
   - `AUD-005` (`manifest.json` `web_accessible_resources` `assets/*`), `AUD-017` (`EraO4LaneCaps` dùng chung fallback `buildTimeBuildingCap`), `AUD-021` (chunk `popup-*.js` ~`1,028 kB`), `AUD-024` (`Escape` khi `SettingsModal` mở chồng lên `MusicPlayerSheet`), `AUD-027` (`src/types/index.ts` không được import). Riêng **`AUD-015` (allowlist `localhost`) đã được giải quyết trong `P8.12` (`A1`)** và **`AUD-030` (`ErrorBoundary`) + `AUD-031` (Stopwatch Sleep Mode) đã được giải quyết trong `P8.13`**.
6. **Ghi nhận thiết kế thời gian Stopwatch khi ngủ máy / nhảy ngày (`P8.12` `B4` → Đã xử lý ở `P8.13` `AUD-031`):**
   - **Đã giải quyết ở `P8.13`:** Stopwatch áp dụng **Sleep Mode** với dung sai **`STOPWATCH_AWAY_TOLERANCE_MIN = 120` phút** dựa trên `chrome.alarms` heartbeat `1m` (ngưỡng phát hiện `3m`, **không** xin quyền `chrome.idle`). Khoảng gián đoạn `<= 120m` giữ nguyên `RUNNING`; vượt `120m` tự chuyển `PAUSED` (`reason: 'SLEEP_GAP'`) tại `anchor + 120m`, gỡ DNR, giữ nguyên `pauseCount`, đóng băng đồng hồ/skyClock/jobProjection và hiện banner EN/VI có nút Tiếp tục hoặc Kết thúc ngay. Mức `M(T)` giữ nguyên trần `×2.5` từ `180m+`.
   - Trên Chrome thật, `public/manifest.json` giữ tối thiểu `5` quyền (không xin `"tabs"`, không xin `"idle"`), nên tab non-HTTP (`data:`/`chrome://`) có thể trả `tab.url === undefined` cho API tab query trừ khi cấp URL qua điều hướng.
