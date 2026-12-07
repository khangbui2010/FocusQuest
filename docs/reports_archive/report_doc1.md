# BÁO CÁO NGHIỆM THU MILESTONE DOC-1 — TÁI CẤU TRÚC TÀI LIỆU & LỊCH SỬ BÁO CÁO

> **Trạng thái:** **HOÀN TẤT MILESTONE DOC-1 (CHỈ TÀI LIỆU, KHÔNG SỬA MÃ).**
> **Xác nhận bất biến:** **0 file bị xóa, 0 dòng mã bị sửa, test/build không đổi.** Không chỉnh sửa `src/`, `public/`, `__tests__/`, `scripts/`, `docs/design_numbers.json`, `package.json`, `public/manifest.json` hay bất kỳ cờ/schema/asset nào (`ERA_ADVANCE_ENABLED = false`).

---

## 1. KẾT QUẢ KIỂM TOÁN CHẶNG 0

1. **Tổng số tệp `respond*.md` ở gốc trước khi dọn:** **`63` tệp** (`62` tệp cũ + `respond.md` của Milestone `ERA-2`). Phát hiện `3` cặp trùng nội dung SHA-256 100%:
   - `respond_plan_5B.4.3C.md` ≡ `respond_5B.4.3C_report.md` (`97b0c702fce5`)
   - `respond_6_7_prev.md` ≡ `respond_phase67_prev.md` (`f683c81dda39`)
   - `respond_5e2c_prev.md` ≡ `respond_5d2_5e3_prev.md` (`b7943a472e58`)
   - Ghi nhận hiện tượng lệch tên `*_prev.md` 1 nhịp phổ biến (ví dụ `respond_villager_v5_prev.md` thực chất là báo cáo Villager **V4**, `respond_5g2_prev.md` là báo cáo **5C-3**, `respond_era2_prev.md` là báo cáo **5G-2**). Tất cả đã được chuẩn hóa đặt tên mới theo **nội dung thật bên trong**.
2. **Kiểm tra tham chiếu tự động (`grep` toàn repo):** **`0`** bài test, script (`scripts/`, `package.json`) hay tài liệu (`README.md`, `ARCHITECTURE.md`, `PRODUCT_SPEC.md`, `docs/`) đọc hoặc phụ thuộc vào nội dung `PROJECT_STATUS.md` hay tên các tệp `respond*.md` cũ → đủ điều kiện triển khai tiếp Chặng 1–4 an toàn.
3. **Kiểm tra cấu trúc `PROJECT_STATUS.md` trước khi rút gọn:** `120,756 B` (`329` dòng), trong đó Mục 1 lịch sử (`§1`) chiếm **`100,643 B`** (`~83%` dung lượng) và `§2` chi tiết giai đoạn chiếm `~13 KB`.

---

## 2. KÍCH THƯỚC `PROJECT_STATUS.md` TRƯỚC / SAU

| Tệp | Kích thước trước | Kích thước sau | Ghi chú |
|---|---:|---:|---|
| `PROJECT_STATUS.md` | **`120,756 B`** (~`118 KB`) | **`8,116 B`** (~`7.9 KB`, giảm **`93.3%`**) | Giữ thuần Snapshot hiện tại (`<= 20 KB` mục tiêu) |
| `docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md` | — *(mới lưu)* | **`120,756 B`** | Bản chụp nguyên văn 100% (`cmp -s` xác nhận khớp từng byte) |

---

## 3. CẤU TRÚC TÀI LIỆU MỚI (CÂY THƯ MỤC)

```text
/
├── respond.md                             ← Báo cáo của riêng mốc hiện tại (DOC-1)
├── PROJECT_STATUS.md                      ← Snapshot trạng thái hiện tại (~8.1 KB)
├── PRODUCT_SPEC.md
├── ARCHITECTURE.md
├── README.md
└── docs/
    ├── MILESTONE_DIGEST.md                ← Digest lịch sử quyết định & số chốt (37 khối)
    ├── WORKFLOW.md                        ← Quy ước xoay vòng báo cáo từ DOC-1 trở đi
    ├── design_numbers.json
    ├── design_iron_age.md
    ├── design_unified_buildings.md
    ├── BRONZE_AGE_DESIGN.md
    ├── ERA_ASSET_PLAN.md
    ├── QA_ERA_ADVANCE.md
    ├── RELEASE_ERA_ADVANCE.md
    ├── test_inventory.md
    ├── assets/ & sprites/
    ├── reports/                           ← Đúng 6 báo cáo gần nhất (theo nội dung thật)
    │   ├── report_5c2c1c.md
    │   ├── report_5c2c2.md
    │   ├── report_5c2c3.md
    │   ├── report_5c3.md
    │   ├── report_5g2.md
    │   └── report_era2.md
    └── reports_archive/                   ← 57 báo cáo cũ + bản chụp PROJECT_STATUS + INDEX
        ├── INDEX.md
        ├── PROJECT_STATUS_full_2026-12-02.md
        └── report_*.md (57 tệp lịch sử)
```

*(Thư mục gốc không còn bất kỳ tệp `respond_*_prev.md` hay `respond_*_report.md` / `respond_plan_*.md` nào; chỉ còn đúng `respond.md`.)*

---

## 4. BẢNG ÁNH XẠ ĐẦY ĐỦ `63` TỆP BÁO CÁO CŨ → TÊN MỚI

### 4.1. `6` Báo cáo gần nhất → `docs/reports/`

| # | Tên file cũ (ở gốc) | Tên mới (`docs/reports/`) | Mốc thật | Ngày | Tests |
|---:|---|---|---|---|---:|
| 58 | `respond_5c2c2_prev.md` | `docs/reports/report_5c2c1c.md` | Milestone 5C — Giai đoạn 5C-2c-1c | `2026-11-30` | `808` |
| 59 | `respond_5c2c3_prev.md` | `docs/reports/report_5c2c2.md` | Milestone 5C — Giai đoạn 5C-2c-2 | `2026-11-30` | `815` |
| 60 | `respond_5c3_prev.md` | `docs/reports/report_5c2c3.md` | Milestone 5C — Giai đoạn 5C-2c-3 | `2026-11-30` | `828` |
| 61 | `respond_5g2_prev.md` | `docs/reports/report_5c3.md` | Milestone 5C-3 (Readiness + Iron Age) | `2026-12-01` | `843` |
| 62 | `respond_era2_prev.md` | `docs/reports/report_5g2.md` | Milestone 5G-2 (Asset Cận Đông + Dân Stone) | `2026-12-01` | `847` |
| 63 | `respond.md` *(trước DOC-1)* | `docs/reports/report_era2.md` | Milestone ERA-2 (Thiết kế & Mô phỏng) | *(chờ duyệt)* | `847` |

### 4.2. `57` Báo cáo cũ hơn → `docs/reports_archive/`

| # | Tên file cũ | Tên mới (`docs/reports_archive/`) | Mốc thật | Ghi chú |
|---:|---|---|---|---|
| 1 | `respond_plan_5B.4.3C.md` | `report_plan_5b43c.md` | Kế hoạch 5B.4.3C (`2026-11-12`) | — |
| 2 | `respond_5B.4.3C_report.md` | `report_plan_5b43c_dup.md` | Kế hoạch 5B.4.3C *(trùng #1)* | Trùng SHA-256 `97b0c702fce5`, giữ nguyên |
| 3 | `respond_docs_sync_report.md` | `report_docs_sync_5b43c.md` | Đồng bộ tài liệu sau 5B.4.3C | `371` tests |
| 4 | `respond_5B.4.3C_final_report.md` | `report_5b43c_final.md` | Hoàn tất Milestone 5B.4.3C | `382` tests |
| 5 | `respond_template_cleanup_report.md` | `report_template_cleanup.md` | Dọn tàn dư template AI Studio | `382` tests |
| 6 | `respond_plan_5B.5.md` | `report_plan_5b5.md` | Kế hoạch Milestone 5B.5 | `ĐC-1..ĐC-12` |
| 7 | `respond_phase1a_report.md` | `report_5b5_1a.md` | 5B.5 Giai đoạn 1a | `390` tests |
| 8 | `respond_phase5a_report.md` | `report_5b5_5a.md` | 5B.5 Giai đoạn 5a | `396` tests |
| 9 | `respond_phase5b_report.md` | `report_5b5_5b.md` | 5B.5 Giai đoạn 5b | `411` tests |
| 10 | `respond_phase5b2_report.md` | `report_5b5_5b2.md` | 5B.5 Giai đoạn 5b-2 | `425` tests |
| 11 | `respond_phase5b3_report.md` | `report_5b5_5b3.md` | 5B.5 Giai đoạn 5b-3 | `433` tests |
| 12 | `respond_phase4a_report.md` | `report_5b5_4a.md` | 5B.5 Giai đoạn 4a | `445` tests |
| 13 | `respond_status_sync_report.md` | `report_status_sync_4a.md` | Sync `PROJECT_STATUS.md` sau 4a | `445` tests |
| 14 | `respond_phase4a2_v1_report.md` | `report_5b5_4a2_v1.md` | 5B.5 Giai đoạn 4a-2 V1 | `456` tests |
| 15 | `respond_phase4a2_v2_report.md` | `report_5b5_4a2_v2.md` | 5B.5 Giai đoạn 4a-2 V2 + tán lá | `455` tests |
| 16 | `respond_before_batch_report.md` | `report_5b6a.md` | Milestone 5B.6a | `467` tests |
| 17 | `respond_phase5b6a_report.md` | `report_batch_a_to_e.md` | Tổng hợp Lô 5 Chặng A→E | `483` tests |
| 18 | `respond_phase4a3_prev.md` | `report_5b6a_fix.md` | 5B.6a-fix | `483` tests |
| 19 | `respond_phase4b_prev.md` | `report_5b5_4a3.md` | 5B.5 Giai đoạn 4a-3 | `485` tests |
| 20 | `respond_plan_music_player.md` | `report_plan_music_player.md` | Kế hoạch Music Player (bản MP3 đầu) | `490` tests nền 4b |
| 21 | `respond_lofi1_prev.md` | `report_lofi1.md` | Milestone LOFI-1 | `515` tests |
| 22 | `respond_ux1_prev.md` | `report_lofi2_v1.md` | Milestone LOFI-2 (bản 1) | `527` tests |
| 23 | `respond_lofi2_prev.md` | `report_ux1.md` | Milestone UX-1 | `531` tests |
| 24 | `respond_phase3_prev.md` | `report_lofi2.md` | Milestone LOFI-2 (bản 2) | `530` tests |
| 25 | `respond_ux2_prev.md` | `report_5b5_3.md` | 5B.5 Giai đoạn 3 | `545` tests |
| 26 | `respond_ux3_prev.md` | `report_ux2.md` | Milestone UX-2 | `551` tests |
| 27 | `respond_ux4_prev.md` | `report_ux3.md` | Milestone UX-3 | `554` tests |
| 28 | `respond_2a_prev.md` | `report_ux4.md` | Milestone UX-4 | `561` tests |
| 29 | `respond_ux5_prev.md` | `report_5b5_2a.md` | 5B.5 Giai đoạn 2a & đồng bộ | `574` tests |
| 30 | `respond_2b_prev.md` | `report_ux5.md` | Milestone UX-5 | `579` tests |
| 31 | `respond_5c_prev.md` | `report_5b5_2b.md` | 5B.5 Giai đoạn 2b | `595` tests |
| 32 | `respond_6_7_prev.md` | `report_5b5_5c.md` | 5B.5 Giai đoạn 5c | `604` tests |
| 33 | `respond_phase67_prev.md` | `report_5b5_5c_dup.md` | 5B.5 Giai đoạn 5c *(trùng #32)* | Trùng SHA-256 `f683c81dda39`, giữ nguyên |
| 34 | `respond_ux6_prev.md` | `report_5b5_6_7.md` | 5B.5 Giai đoạn 6 + 7 (đóng 5B.5) | `605` tests |
| 35 | `respond_ux51_prev.md` | `report_ux6.md` | Milestone UX-6 | `609` tests |
| 36 | `respond_5c1_prev.md` | `report_ux51.md` | Milestone UX-5.1 | `614` tests |
| 37 | `respond_villager_prev.md` | `report_5c1.md` | Milestone 5C-1 | `625` tests |
| 38 | `respond_villager_v2_prev.md` | `report_villager_v1.md` | Villager V1 đạt · V2 revert | `632` tests |
| 39 | `respond_villager_v3_prev.md` | `report_villager_v2.md` | Milestone Villager V2 | `650` tests |
| 40 | `respond_villager_v4_prev.md` | `report_villager_v3.md` | Milestone Villager V3 | `658` tests |
| 41 | `respond_villager_v5_prev.md` | `report_villager_v4.md` | Milestone Villager V4 | `664` tests |
| 42 | `respond_cleanup1_prev.md` | `report_villager_v5.md` | Milestone Villager V5 (bản 3) | `683/692` (`107/107` V5) |
| 43 | `respond_v5_2_prev.md` | `report_cleanup1.md` | Milestone CLEANUP-1 | `693` tests |
| 44 | `respond_5d1_prev.md` | `report_villager_v5_2.md` | Milestone Villager V5.2 | `693` tests |
| 45 | `respond_5e1_prev.md` | `report_5d1.md` | Milestone 5D-1 | `698` tests |
| 46 | `respond_5e1b_prev.md` | `report_5e1.md` | Milestone 5E-1 | `715` tests |
| 47 | `respond_5e1c_prev.md` | `report_5e1b.md` | Milestone 5E-1b | `712` tests |
| 48 | `respond_5e2_prev.md` | `report_5e1c.md` | Milestone 5E-1c | `715` tests |
| 49 | `respond_5e2b_prev.md` | `report_5e2.md` | Milestone 5E-2 | `725` tests |
| 50 | `respond_5e2c_prev.md` | `report_5e2b.md` | Milestone 5E-2b | `738` tests |
| 51 | `respond_5d2_5e3_prev.md` | `report_5e2b_dup.md` | Milestone 5E-2b *(trùng #50)* | Trùng SHA-256 `b7943a472e58`, giữ nguyên |
| 52 | `respond_5g_prev.md` | `report_5d2_5e3.md` | Milestone 5D-2 + 5E-3 gộp | `768` tests |
| 53 | `respond_5c2b_prev.md` | `report_5g.md` | Milestone 5G | `775` tests |
| 54 | `respond_5c2a_prev.md` | `report_5c2b.md` | Milestone 5C-2b | `771` tests |
| 55 | `respond_5c2c1_prev.md` | `report_5c2a.md` | Milestone 5C-2a | `780` tests |
| 56 | `respond_5c2c1b_prev.md` | `report_5c2c1.md` | Milestone 5C-2c-1 | `789` tests |
| 57 | `respond_5c2c1c_prev.md` | `report_5c2c1b.md` | Milestone 5C-2c-1b | `805` tests |

---

## 5. DANH SÁCH MỐC TRONG `docs/MILESTONE_DIGEST.md` & ĐIỂM KHÔNG CHẮC CHẮN

- **`docs/MILESTONE_DIGEST.md`** chứa **`37` khối** theo đúng trình tự thời gian, phủ **100%** lịch sử từ nền gốc đến thiết kế mới nhất:
  1. `Phase 1–3`, `Phase 4`, `Phase 5A`, `Phase 5B.1–5B.3.2`, `Phase 5B.4.3B`, `Milestone 5B.4.3C` (`plan`, `docs_sync`, `final`, `template_cleanup`).
  2. `Kế hoạch 5B.5`, `5B.5 1a`, `5a`, `5b`, `5b-2 & 5b-3`, `4a & status_sync`, `4a-2 (V1 & V2)`, `5B.6a`, `Lô 5 Chặng A→E (4b, 5B.6b, 5-tab, 1b)`, `5B.6a-fix & 4a-3`, `LOFI (plan, LOFI-1, LOFI-2 v1/v2)`, `UX-1..UX-4`, `5B.5 3 / 2a / UX-5 / 2b / 5c / 6+7`, `UX-6 & UX-5.1`.
  3. `5C-1`, `Villager V1–V5`, `CLEANUP-1`, `Villager V5.2`, `5D-1`, `5E-1 / 1b / 1c`, `5E-2 & 5E-2b`, `5D-2 + 5E-3`.
  4. `5G`, `5C-2b`, `5C-2a`, `5C-2c-1 / 1b / 1c`, `5C-2c-2`, `5C-2c-3`, `5C-3`, `5G-2`, `ERA-2`.
- **Các điểm không chắc chắn (đã ghi rõ *"không xác định từ nguồn"* trong digest):**
  1. Ngày thực hiện cụ thể của các giai đoạn tiền-5B.4.3C (`Phase 1–3`, `Phase 4`, `Phase 5A`, `Phase 5B.1–5B.3.2`, `Phase 5B.4.3B`) và số test riêng của `5B.1–5B.4.3B`.
  2. Ngày lập chính xác của `report_plan_5b5.md` (không có trường ngày trong tiêu đề).
  3. Ngày của bản dừng/revert `report_villager_v1.md` (báo cáo không ghi trường ngày).
  4. Nguyên nhân chi tiết số test trong báo cáo `5C-2b` ghi `771` trong khi báo cáo `5G` ngay trước ghi `775` (không giải thích trong báo cáo `5C-2b`).
  5. Ngày chính thức trên tiêu đề báo cáo `ERA-2` (`2026-12-02` suy theo phiên nối tiếp sau `5G-2`, không có dòng ngày trong file).

---

## 6. KIỂM ĐỊNH CHẶNG 4 & XÁC NHẬN AN TOÀN

- **Kiểm đếm tệp (0 xóa):**
  - Trước DOC-1: `63` tệp `respond*.md` ở gốc + `PROJECT_STATUS.md`.
  - Sau DOC-1: `6` tệp trong `docs/reports/` + `57` tệp trong `docs/reports_archive/` (= đủ `63` tệp gốc, **0 file bị xóa**) + `5` tệp mới tạo (`docs/MILESTONE_DIGEST.md`, `docs/reports_archive/PROJECT_STATUS_full_2026-12-02.md`, `docs/reports_archive/INDEX.md`, `docs/WORKFLOW.md`, và `respond.md` hiện tại).
  - Kiểm tra mtime trên `src/`, `public/`, `__tests__/`, `scripts/`, `docs/design_numbers.json`, `package.json`: **`0` tệp bị sửa (`0` dòng mã bị sửa)**.
  - Kiểm tra liên kết nội bộ markdown trong toàn bộ tài liệu đã đụng: **`0` broken links**.
- **Automated Tests (`npm test`) — 3 lượt liên tiếp:**
  - Lượt 1: **`847 / 847 PASS`** (`0` fail, `42.1s`)
  - Lượt 2: **`847 / 847 PASS`** (`0` fail, `40.9s`)
  - Lượt 3: **`847 / 847 PASS`** (`0` fail, `44.5s`)
- **Production Build (`npm run clean && npm run build`):**
  - Trước & Sau DOC-1 giống hệt từng byte: **`34` tệp, `1,510,800 B`**, `0` tệp `reports/` / `reports_archive/` / `MILESTONE_DIGEST` / `WORKFLOW` lọt vào `dist/`.
- **Typecheck / Lint (`npm run lint` — `tsc --noEmit`):**
  - **`0` lỗi trong toàn bộ `src/` và `__tests__/`**.
  - Lưu ý minh bạch về lỗi **tồn đọng có sẵn từ Milestone ERA-2** (cũng xuất hiện y hệt khi kiểm tra baseline trước khi DOC-1 bắt đầu): `scripts/simulateEra2.ts(918,9)`, `(922,9)`, `(927,9)` báo `TS2367` (vì DOC-1 cấm sửa `scripts/`, nên giữ nguyên hoàn toàn không đụng `scripts/simulateEra2.ts`).

---

## 7. VIỆC CHỦ DỰ ÁN CẦN LÀM TAY

1. **Sao lưu ngoại vi `docs/reports_archive/`:** Chép thư mục `docs/reports_archive/` (chứa 57 báo cáo lịch sử + `PROJECT_STATUS_full_2026-12-02.md`) lên lưu trữ ngoài repo (ví dụ Google Drive) nếu muốn giữ bản sao lưu độc lập.
2. **Duyệt `O1–O6` cho Milestone ERA-2** tại `docs/reports/report_era2.md` & `docs/design_unified_buildings.md` (và cho phép sửa 3 dòng `TS2367` trong `scripts/simulateEra2.ts` ở lượt code kế tiếp nếu muốn `npm run lint` xanh lại 100%).
3. **QA trên Chrome thật (`>= 116`)** cho chuỗi `5C-1 → 5C-3 → 5G-2` (`docs/QA_ERA_ADVANCE.md`) trước khi quyết định bật `ERA_ADVANCE_ENABLED = true`.

---

**DỪNG CHỜ DUYỆT.**
