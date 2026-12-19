# FOCUS QUEST — DANH SÁCH HẠNG MỤC CÒN MỞ (`OPEN ITEMS`, SAU `P8.18`)

> **Mốc cập nhật:** Sau **P8.18 (`Beta Readiness`)** · `schema v14 / fq_civilization v9` · `ERA_ADVANCE_ENABLED = true`, `RELEASE_MAX_ERA = 'CLASSICAL'` trong production `dist/`.
> **Quy tắc:** Chỉ ghi nhận các hạng mục thật đã kiểm chứng trên mã nguồn hiện tại; không tự ý sửa kinh tế, sprite, vòng đời dân `P6.12`, Era 7–11, hay schema lưu trữ.

---

## 1. Hạng Mục Chờ Triển Khai Theo Roadmap (`P8.3`, `P8.4`, `P9–P11`)

| Hạng mục | Phase | Hiện trạng đo được trên đĩa | Việc cần làm tiếp |
|---|---|---|---|
| **`30` Sprite Công Trình Placeholder (`Medieval` & `Renaissance`)** | **`P8.3`** | **`35/35`** slot Era 1–4 (`Stone 5`, `Bronze 8`, `Iron 10`, `Classical 12`) đã dùng Stardew V2; còn **`30` placeholder** (`MEDIEVAL: 14`, `RENAISSANCE: 16`) trên tổng `65` Band Slots (`64 generated / 0 hand_drawn / 1 instant`). | Đặt vẽ & tích hợp **`14` sprite Medieval + `16` sprite Renaissance** theo [`docs/ART_DIRECTION.md`](./ART_DIRECTION.md) (`BUILDING_PALETTE_V2`, neo đáy `0 <= overflowTop <= 32`, `0` pixel lượng tử hóa). |
| **Nền Bản Đồ Theo Era & Tile Đường Kiểu Ray `64×64`** | **`P8.4`** | Bản đồ vẫn dùng nền cỏ cơ sở Tiny Town; Đường ray dùng renderer thủ tục `pathSprites.ts` (`64×64`, thân `8px` `[4..11]`, `16` biến thể `0..15`, không có Row 4) kèm hook `PATH_ERA_SPRITESHEET_HOOKS` (`hasAuthoredSheet: false` từ `P8.17` để không gọi file PNG chưa có). | Vẽ bộ nền địa hình theo Era (`ERA_GROUND_REGISTRY` Era 1–6 + khung 7–11, hài hòa lớp rừng tối `0.44` & ngày/đêm) và bộ PNG Đường **`64×64 px`** (`4×4` biến thể `conn 0..15`, thân `8px`, `TINY_TOWN_PALETTE`), rồi bật `hasAuthoredSheet: true` khi tích hợp. |
| **Vòng QA Lớn & Kiểm Tay Chrome Unpacked (`>= 116`)** | **`P9.1–P9.4`** | Đã hoàn tất **`P8.18` (`Beta Readiness`)**: bật chuyển Era tới `CLASSICAL`, `backup.html`, ID ổn định, `1.0.0-beta.1`, chẩn đoán ẩn PII, gói `release/focusquest-beta-1.0.0-beta.1.zip` (`539,610 B`, `ZIP_OK:41`); bộ test (**`1,169/1,169 PASS`** trên `214` tệp), `tsc --noEmit` (`0` lỗi), `simulatePacing` (`10/10 +0.0%`), và checklist [`docs/QA_ERA_ADVANCE.md`](./QA_ERA_ADVANCE.md) (`Ca 1–46`) đã sẵn sàng. | Kiểm tay `Ca 1–46` (đặc biệt `Ca 40–46` Beta) & `8` mục `NEEDS-OWNER` trên Chrome thật trước khi gửi gói `.zip` cho bạn bè. |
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
   - `AUD-005` (`manifest.json` `web_accessible_resources` `assets/*`), `AUD-017` (`EraO4LaneCaps` dùng chung fallback `buildTimeBuildingCap`), `AUD-021` (chunk `popup-*.js` ~`1,059 kB`), `AUD-024` (`Escape` khi `SettingsModal` mở chồng lên `MusicPlayerSheet`), `AUD-027` (`src/types/index.ts` không được import). Riêng **`AUD-015` (allowlist `localhost`) đã được giải quyết trong `P8.12` (`A1`)**, **`AUD-030` (`ErrorBoundary`) + `AUD-031` (Stopwatch Sleep Mode) đã được giải quyết trong `P8.13`**, và **`QA-001` + `QA-002` + `Ca 24` đã được giải quyết trong `P8.17`**.
6. **Ghi nhận thiết kế thời gian Stopwatch khi ngủ máy / nhảy ngày (`P8.12` `B4` → Đã xử lý ở `P8.13` `AUD-031`) & Phạm vi quyền Chrome (`Ca 24` → Chuẩn hóa ở `P8.17`):**
   - **Đã giải quyết ở `P8.13`:** Stopwatch áp dụng **Sleep Mode** với dung sai **`STOPWATCH_AWAY_TOLERANCE_MIN = 120` phút** dựa trên `chrome.alarms` heartbeat `1m` (ngưỡng phát hiện `3m`, **không** xin quyền `chrome.idle`). Khoảng gián đoạn `<= 120m` giữ nguyên `RUNNING`; vượt `120m` tự chuyển `PAUSED` (`reason: 'SLEEP_GAP'`) tại `anchor + 120m`, gỡ DNR, giữ nguyên `pauseCount`, đóng băng đồng hồ/skyClock/jobProjection và hiện banner EN/VI có nút Tiếp tục hoặc Kết thúc ngay. Mức `M(T)` giữ nguyên trần `×2.5` từ `180m+`.
   - **Chuẩn hóa `Ca 24` ở `P8.17`:** `public/manifest.json` giữ tối thiểu `5` quyền (không xin `"tabs"`, không xin `"idle"`), nên Chromium ẩn `tab.url` của các tab non-HTTP (`data:`/`chrome://`); `BlockingCoordinator` đã gỡ code chết chuyển hướng `data:` và chỉ xử lý chặt `http://` / `https://`.
7. **Hoãn ảnh chụp tự động trước migration (`pre-migration single-slot snapshot`, ghi nhận tại `P8.18`):**
   - Xem phân tích chi tiết trong [`docs/MIGRATION_POLICY.md`](./MIGRATION_POLICY.md): `chrome.storage.local` có hạn mức `10 MB` (không xin `"unlimitedStorage"`). Bản `P8.18` đã có khe hoàn tác `fq_pre_import_backup` riêng cho Import; việc tự chụp thêm bản dự phòng trước mỗi lần migration schema khi nâng cấp phiên bản lớn sẽ triển khai ở Phase sau (kèm kiểm tra dung lượng trống trước khi ghi).
