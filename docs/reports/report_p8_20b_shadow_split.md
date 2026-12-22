PHASE 8.20b — Terrain shadow split + shadow telemetry + academy shadow row (VIS-2b)

## 0. Mốc nền & Kết quả kiểm định sau chỉnh sửa
| Hạng mục | Trước (Chặng 0) | Sau P8.20b (đo thật) |
|---|---|---|
| Số tệp test | `219` | **`219`** |
| Tổng ca test (full `npm test`) | `1,204` | **`1,208 / 1,208 PASS`** (`0` fail, `0` skipped, `144.9s`) |
| `npm run lint` (`tsc --noEmit`) | PASS | **PASS (`0` lỗi)** |
| `simulatePacing.ts` | `10/10 +0.0%` | **`10/10 +0.0%` (`RetireDip = 0%`)** |
| Build QA (`VITE_ERA_ADVANCE=true`) | — | **PASS** |
| Build Production (`dist/`, cờ OFF) | missing | **`40` tệp / `2,427,716 B` (`ERA_ADVANCE_ENABLED=true`, `RELEASE_MAX_ERA='CLASSICAL'`)** |
| Schema | `v14 / fq_civilization v9` | **`v14 / fq_civilization v9` (không đổi)** |
| Khóa i18n EN / VI | `1,597 / 1,597` | **`1,597 / 1,597` (không đổi)** |
| `ErrorCode`s | `178` | **`178` (không đổi)** |
| Quyền manifest | `5` | **`5` (không đổi)** |
| `public/assets/aistudio/` | có tệp tạm đính kèm | **Đã dọn sạch (`0` lọt vào `dist/`)** |

---

## 1. Chặng A — Tách 3 lớp địa hình & Trần chu kỳ vẽ lại mặt trời

### Thứ tự lớp & `z-index` (trong `map-shake-layer`, độ phân giải pixel nghệ thuật nguyên `cols×16 × rows×16`, `image-rendering: pixelated`)
1. **Nền đất tĩnh** (`<canvas data-testid="map-terrain-bitmap" data-terrain-layer="ground">`, `z: auto`): chỉ vẽ lại khi `contentKey` hoặc `sheetState` đổi.
2. **Bóng cây/bụi động** (`<canvas data-testid="map-terrain-bitmap-tree-shadows" data-terrain-layer="tree-shadows">`, `z: auto`, `absolute inset-0`): **chỉ được mount và cấp buffer offscreen khi `shadowsEnabled === true`**. Khi bóng OFF, component unmount canvas và xóa `shadowBufferRef.current = null`.
3. **Tán cây/bụi & lớp phủ tối rừng** (`<canvas data-testid="map-terrain-bitmap-canopy" data-terrain-layer="canopy">`, `z: auto`, `absolute inset-0`): chỉ vẽ lại khi `contentKey` hoặc `sheetState` đổi. Nằm **trên** bóng cây nên bóng cây **không bao giờ** làm tối thân hoặc tán cây.
4. **Đường ray** (`<PathBitmapCanvas data-testid="map-path-bitmap">`, **`z-[1]`**).
5. **Bóng công trình** (`<MapShadowsCanvas data-testid="map-shadows-canvas">`, **`z-[2]`**).
6. **Lưới tương tác** (`map-interaction-grid`, **`z-[2]`**).
7. **Công trình & dân làng DOM** (Y-sort **`zIndex >= 10`**; bóng dân dùng CSS vars `--shadow-dx/dy/len/alpha`).
8. **Ánh sáng đêm** (`MapLightingOverlay`, **`z-[800]`**).

### Kết quả đếm lượt vẽ (`TerrainLayerDrawCounters`, không mock timer)
Trong test `P8.20b split terrain layers`:
- Vẽ lần đầu: `{ ground: 1, treeShadows: 1, canopy: 1 }`.
- Sau **5 lần đổi khóa mặt trời lượng tử** (`540, 660, 780, 900, 1020`): **`{ ground: 1, treeShadows: 6, canopy: 1 }`** (`0` lượt vẽ lại nền đất, `0` lượt vẽ lại tán cây).
- Sau **1 lần đổi nội dung bản đồ** (mở rộng vùng đất): **`{ ground: 2, treeShadows: 7, canopy: 2 }`**.

### Throttle vẽ lại theo mặt trời (`SHADOW_MIN_REDRAW_INTERVAL_MS = 400`)
- Khai báo trong `SUN_TUNING` (`src/core/visuals/sunModel.ts`) + hàm thuần `evaluateShadowRedrawGate`.
- Trong `MapGridView.tsx`, chỉ áp dụng cho thay đổi do mặt trời; thay đổi cấu trúc (xây/phá công trình, đổi mức bóng, đổi kích thước bản đồ/chunk) bypass ngay lập tức.
- Khi bị hoãn trong cửa sổ `400 ms`, `setTimeout(delayMs)` vẽ bù luôn đọc `latestSunStateRef.current` (áp trạng thái mặt trời mới nhất).

---

## 2. Chặng B — Đo hiệu năng bóng đầy đủ & Copy diagnostics

### Công thức tổng chi phí & Auto-quality
- `MapGridView.tsx` gom thời gian của 2 lượt bóng trong cùng commit (microtask coalescing) và gửi một mẫu duy nhất `{ buildingMs, treeMs, level, atMs }`.
- **`totalMs = buildingMs + treeMs`** — `ShadowPerformanceMonitor` áp ngưỡng `SHADOW_BUDGET_MS = 4 ms` cho **tổng chi phí**, giữ nguyên hạ mức **chỉ theo phiên** `full → simple → off` (không ghi vào `chrome.storage`).
- Thống kê chỉ lưu RAM: trung vị trượt `60` mẫu cho `building`, `tree`, `total`; `redrawsPerMin` (cửa sổ `60s`); `shadowLevel` hiệu lực; `autoReduced`; và `longTaskCount` (`> 50 ms` khi tab Bản đồ đang mở, qua `PerformanceObserver({ type: 'longtask' })` có feature detection, tự bỏ qua nếu trình duyệt không hỗ trợ).

### Mẫu khối `graphics:` trong Copy diagnostics (chỉ số/boolean/enum, `0` URL/allowlist/profile/PII)
```text
graphics:
  shadowLevel: full
  autoQuality: true
  autoReduced: false
  budgetMs: 4
  sampleCount: 30
  buildingMedianMs: 0.42
  treeMedianMs: 0.18
  totalMedianMs: 0.6
  redrawsPerMin: 24
  longTaskCount: 0
```

### Benchmark (Node mock canvas — **không thay thế đo Chromium thật**)
```text
[P8.20b BENCHMARK — Node mock canvas] 40 buildings + 83 tree/bush anchors (24x24):
  buildingMedian = 0.522 ms
  treeMedian     = 0.170 ms
  totalMedian    = 0.692 ms
  budget         = 4 ms
  drawCalls      = 240, cachedMasks = 12, maskMemBytes = 73,728
```
> **Lưu ý:** Kết quả `0.692 ms` trên canvas giả lập trong Node **không phản ánh** chi phí rasterize/composite thật của Skia/GPU trên Chromium. Cần đo xác nhận bằng DevTools Performance + Copy diagnostics trong Chrome thật.

---

## 3. Chặng C — Sửa `renaissance_line_academy_l16_24` (CHỈ 1 SPRITE)

| Sprite | Kích thước | `overflowTop` | Footprint | Màu mới | SHA-256 RGBA (8 ký tự đầu) cũ → mới |
|---|---|---|---|---|---|
| `renaissance_line_academy_l16_24` | `48×48` | `16` | `3×2` | **`0`** | `153b5380` → **`4205ed8e`** |

- Chỉ 2 dòng đáy đổi (`y=46`: viền tối `E`, `y=47`: dải bóng `'S'`).
- Đã cập nhật `art_src/renaissance_stardew/renaissance_matrices.md`, `src/ui/components/civilization/renaissanceStardewSpriteData.ts`, `__tests__/ui/renaissanceStardewP83.test.ts` (bỏ ngoại lệ không có `'S'`), `docs/ART_DIRECTION.md`, `docs/MILESTONE_DIGEST.md`.
- Đã xóa tệp tạm `public/assets/aistudio/renaissance_academy_fix_matrix_14408663.md` và thư mục rỗng `public/assets/aistudio/`.
- `15/15` sprite Renaissance còn lại và toàn bộ Stone/Bronze/Iron/Classical/Medieval **giữ nguyên hash** (đã xác nhận bằng `renaissanceStardewP83.test.ts`).

---

## 4. Tệp thay đổi chính
- `src/core/visuals/sunModel.ts`
- `src/core/graphics/graphicsSettings.ts`
- `src/core/diagnostics/errorRingBuffer.ts`
- `src/ui/components/civilization/{terrainBitmapRenderer.ts,TerrainBitmapCanvas.tsx,MapShadowsCanvas.tsx,MapGridView.tsx,CivilizationScreen.tsx,renaissanceStardewSpriteData.ts}`
- `src/ui/components/SettingsModal.tsx`
- `src/App.tsx`
- `art_src/renaissance_stardew/renaissance_matrices.md`
- `__tests__/ui/{shadowProjectionP820.test.ts,renaissanceStardewP83.test.ts}`
- `__tests__/core/graphicsSettingsP820.test.ts`
- Tài liệu xoay vòng: `report_p8_15_tutorial_theme.md` → `docs/reports_archive/`, `respond.md` (`P8.20`) → `docs/reports/report_p8_20_graphics_shadows.md`, cập nhật `INDEX.md`, `PROJECT_STATUS.md`, `ROADMAP.md`, `MILESTONE_DIGEST.md`, `ART_DIRECTION.md`, `test_inventory.md`.

## 5. Rủi ro & Checklist kiểm tay Chrome thật
- **Rủi ro nhẹ:** Nếu người dùng bật `shadows` rồi đổi nhanh giữa `full`/`simple`/`off`, `tree-shadows` canvas unmount/remount theo state; đã giải phóng `shadowBufferRef` và reset signature để tránh rò rỉ bộ nhớ hoặc khung hình cũ.
- **Checklist Chrome thật (chủ dự án):**
  1. Load unpacked `dist/` (`>= 116`), mở tab Bản đồ ban ngày (vd. `09:00` → `12:00` → `16:00`), xác nhận nền đất & tán cây **không nháy/tối đè** khi mặt trời di chuyển, bóng cây đổ dưới tán cây.
  2. Vào **Settings → Graphics → Off**: kiểm tra DevTools Elements thấy không còn `<canvas data-testid="map-terrain-bitmap-tree-shadows">`.
  3. Mở **DevTools Performance** ghi ~10 giây ở tab Bản đồ ban ngày để đo chi phí rasterize/composite thật của 2 lượt bóng + kiểm tra `longtask`.
  4. Bấm **Copy diagnostics** và kiểm tra khối `graphics:` chỉ có số/boolean/enum (không chứa domain/allowlist/profile/PII).
  5. Ở bản QA (`VITE_ERA_ADVANCE=true`), kiểm tra **University College (`academy_l16_24`)** của Renaissance có dải bóng chân chuẩn khi bóng động tắt (`shadows: off`) và ẩn sạch khi bóng động bật.
