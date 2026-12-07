# Thiết kế Chu kỳ Ngày Đêm & Nguồn sáng Công trình (Milestone P8.1 / VIS-1)

> **Trạng thái:** Đặc tả thiết kế P8.1 (sau `P7.3 / ERA-5c-1`)  
> **Nguyên tắc bất biến:** **Thuần hình ảnh 100%** — Không đụng công thức thưởng (`RewardEngine`), `CoinBonus`, giá/hiệu ứng công trình, thời gian job, vòng đời dân làng, `Quests`, `Awards`, `EraRules`, hay `CURRENT_SCHEMA_VERSION` (`v10` / `civ v5`). **Zero Passive Income** giữ nguyên tuyệt đối.

---

## 1. Đồng hồ Bầu trời 24 phút & 6 Thời điểm trong Ngày

### 1.1 Quy ước thời gian
- **Chu kỳ 1 ngày trong game:** `DAY_CYCLE_DURATION_MS = 24 * 60 * 1000 = 1,440,000 ms` (`24` phút thực khi popup **đang mở và `document.visibilityState === 'visible'`**).
- **Độc lập hoàn toàn:** Không phụ thuộc giờ hệ thống, phiên Focus (`Start`/`Pause`/`Give Up`/`Finish`), hay tổng phút tập trung.
- **Khởi đầu & phục hồi lỗi:** Người chơi mới hoặc dữ liệu hỏng/âm/`NaN` luôn khởi đầu ở đầu pha **`morning`** (`accumulatedMs = 0`, bầu trời ban ngày sáng rõ, độ tối `0%`).

### 1.2 Bảng cấu hình 6 thời điểm (Data-Driven)
Thứ tự chu kỳ bắt đầu tại `accumulatedMs = 0`:

| # | Pha (`SkyPhaseId`) | Thời lượng (phút) | Thời lượng (ms) | Khoảng `wrappedMs` | Độ tối nền | Tông ánh sáng (`ambientTint`) | Hệ số đèn (`lightFactor`) |
|---:|---|---:|---:|---|---:|---|---:|
| 1 | `morning` (Buổi sáng) | `4.8m` | `288,000` | `[0, 288,000)` | `0.00` | Trung tính sáng (`#ffffff`, `a = 0.00`) | `0.00` |
| 2 | `afternoon` (Buổi chiều) | `4.8m` | `288,000` | `[288,000, 576,000)` | `0.05` | Vàng ấm nhẹ (`#f59e0b`, `a = 0.06`) | `0.00` |
| 3 | `dusk` (Hoàng hôn) | `2.4m` | `144,000` | `[576,000, 720,000)` | `0.25` | Cam tím (`#ea580c` / `#7c3aed`, `a = 0.14`) | `0.55` |
| 4 | `evening` (Buổi tối) | `3.2m` | `192,000` | `[720,000, 912,000)` | `0.45` | Xanh lam tối (`#1e3a8a`, `a = 0.22`) | `0.85` |
| 5 | `night` (Trời đêm) | `6.4m` | `384,000` | `[912,000, 1,296,000)` | `0.58` | Xanh đêm sâu (`#0b132b`, `a = 0.28`) | `1.00` |
| 6 | `dawn` (Bình minh) | `2.4m` | `144,000` | `[1,296,000, 1,440,000)` | `0.25` | Hồng cam ấm (`#fb7185` / `#fb923c`, `a = 0.14`) | `0.35` |

- **Tổng cộng:** `4.8 + 4.8 + 2.4 + 3.2 + 6.4 + 2.4 = 24.0` phút (`1,440,000 ms`).
- **Trần độ tối:** Luôn kẹp **`darkness <= 0.60`** (`MAX_SKY_DARKNESS = 0.60`) để bảo đảm mọi công trình, ô đất và dân làng vẫn nhìn rõ kể cả vùng không có đèn.
- **Nội suy chuyển pha mượt:** Trong **`PHASE_TRANSITION_WINDOW_MS = 18,000 ms`** (`18` giây cuối của mỗi pha), dùng đường cong `smoothstep(t) = t * t * (3 - 2 * t)` để nội suy `darkness`, màu `ambientTint`, gradient nền `FocusSceneArea`, và `lightFactor` sang pha kế tiếp (bao gồm vòng lặp `dawn -> morning`).

### 1.3 Hàm thuần `getTimeOfDay(accumulatedMs)`
Đặt tại `src/core/visuals/dayNightCycle.ts`:
- Trả về `{ phase, nextPhase, progress, cycleProgress, phaseRemainingMs, darkness, ambientTint, tintColor, skyGradientTop, skyGradientBottom, lightFactor, transitionT }`.
- An toàn với `NaN`, `±Infinity`, số âm, và số cực lớn (`>= 1,440,000` tự modulo gọn về `[0, 1,440,000)`).

---

## 2. Lưu trữ Đồng hồ & Chống Đếm Kép (`fq_sky_clock`)

- **Khóa lưu trữ riêng:** `STORAGE_KEYS.SKY_CLOCK = 'fq_sky_clock'` (nằm ngoài schema game `v10`, không sửa `fq_civilization`, `fq_economy`, `fq_quests`, `fq_awards`, `fq_schema_version`).
- **Dạng dữ liệu (`SkyClockRecord`):**
  ```ts
  {
    accumulatedMs: number;      // [0, +inf), số ms hiển thị hợp lệ đã tích lũy
    lastSeenAt: number;         // mốc thời gian lần flush cuối
    activeOwnerId?: string;     // ID phiên popup đang giữ quyền ghi đồng hồ
    ownerHeartbeatAt?: number;  // nhịp tim thuê bao chống đếm kép
  }
  ```
- **Quy tắc đếm & chống đếm kép:**
  1. **Chỉ đếm khi hiển thị:** Chỉ cộng `deltaMs` khi `document.visibilityState === 'visible'` và chế độ bầu trời là `'clock'`. Khi popup đóng hoặc tab bị ẩn, đồng hồ tạm dừng ngay (không bù khoảng thời gian đóng popup khi mở lại).
  2. **Không `setInterval` trong Service Worker:** `src/background/index.ts` không chạy timer nào cho chu kỳ ngày đêm.
  3. **Throttle & Flush an toàn:** Popup đồng bộ UI mỗi `1,000 ms` trong RAM (hoặc dừng hẳn nếu `always_day`), ghi lưu trữ tiết kiệm mỗi **`8,000 ms`** (`SKY_CLOCK_SAVE_INTERVAL_MS = 8_000`), và xả (flush) + nhả khóa `activeOwnerId` ngay tại `visibilitychange` (`hidden`), `pagehide`, và unmount.
  4. **Chống 2 popup mở cùng lúc đếm gấp đôi:** Mỗi popup giữ `instanceId` duy nhất và xin quyền lease (`SKY_CLOCK_LEASE_TTL_MS = 12_000`). Nếu `record.activeOwnerId` còn hạn (`now - ownerHeartbeatAt <= 12_000`) và thuộc instance khác, popup thứ hai chỉ đọc/theo dõi đồng hồ qua `chrome.storage.onChanged` / `BroadcastChannel` (`'fq_sky_clock_sync'`) mà **không cộng thêm `deltaMs`**. Mỗi bước cộng đều bị kẹp trần `MAX_CLOCK_TICK_STEP_MS = 15_000` để tránh nhảy cóc khi máy ngủ hoặc đổi giờ hệ thống.

---

## 3. Nguồn sáng của Công trình (`BuildingDefinition.lightSource`)

### 3.1 Cấu trúc khai báo trong Catalog
Trong `src/core/civilization/buildingTypes.ts`:
```ts
export interface BuildingLightSourceSpec {
  readonly radiusTiles: number;
  readonly color: string;
  readonly intensity: number;
  readonly flicker: boolean;
  readonly activeFromPhase: 'dusk' | 'evening' | 'night';
  readonly scaleWithLevel: boolean;
  readonly requiresResidents?: boolean;
  readonly kind?: 'hearth' | 'torch' | 'window' | 'forge' | 'lamp';
}
```

### 3.2 Danh sách gán ban đầu (Era 1–4, mở rộng được cho Era 5+)
| Dòng công trình | Nguồn sáng | `radiusTiles` (Lv.1) | Màu | `intensity` | `flicker` | `activeFromPhase` | Điều kiện riêng |
|---|---|---:|---|---:|:---:|---|---|
| `line_hearth` | Lửa trại / Lò sưởi | `2.8` | `#ff9238` | `0.92` | `true` | `dusk` | Tầm ấm lớn nhất thời Đồ Đá |
| `line_monument` | Đuốc đá dựng / Bia đá | `1.5` | `#ffb35c` | `0.55` | `true` | `evening` | Ánh đuốc nhẹ quanh tượng đài |
| `line_dwelling` | Cửa hang / Cửa sổ nhà | `2.0` | `#ffbe6b` | `0.62` | `false` | `dusk` | **Chỉ phát sáng khi có dân đang sinh sống** (`activeResidents > 0`) |
| `line_workshop` | Lò rèn Đồ Đồng / Xưởng | `2.3` | `#ff7438` | `0.78` | `true` | `dusk` | Ánh lò rèn cam đỏ |
| `line_guildhouse` | Đuốc & Lò Hội Quán | `2.4` | `#ff8547` | `0.75` | `true` | `evening` | Đuốc + cửa lò |
| `line_amphitheater` | Vòng đuốc Đấu Trường | `2.6` | `#ffa94d` | `0.76` | `true` | `dusk` | Đuốc vòng Cổ Đại |
| `line_academy` | Đèn dầu Học Viện | `2.1` | `#ffd178` | `0.64` | `false` | `evening` | Ánh đèn dầu ấm ổn định |

- **Tăng theo cấp có trần (capped):**
  - `effectiveRadius = min(4.2, radiusTiles * (1 + min(level - 1, 15) * 0.025))`
  - `effectiveIntensity = min(1.0, intensity * (1 + min(level - 1, 15) * 0.015))`
  - Đảm bảo không làm tràn ánh sáng toàn bản đồ ở cấp cao.
- **Loại trừ phát sáng:**
  - Công trình đang xây mới (`place` job trong `effectiveJobs` / hàng rào gỗ) **không phát sáng**.
  - Công trình nằm ngoài vùng đất đã mở (`unlockedChunks`) **không phát sáng**.
  - `line_dwelling` khi số dân sống hoạt động (`activeResidents`) bằng `0` **không phát sáng**.
- **Cộng dồn nhiều nguồn sáng:** Lớp tối dùng `<canvas>` với phép `destination-out` cộng dồn độ xuyên sáng của từng radial-gradient (tự nhiên không vượt 100% độ trong suốt) + lớp ánh sáng ấm nhẹ có clamp alpha (`<= 0.42`) để tránh cháy sáng khi đặt sát nhau.

---

## 4. Kiến trúc Hiển thị, Hiệu năng & Tương tác UI

### 4.1 Lớp Bản đồ (`MapGridView.tsx`)
- `MapLightingOverlay` (`z-[14]`, `pointer-events-none`) nằm bên trong `map-shake-layer` (cùng hệ tọa độ `renderBox`, phủ trên địa hình `z:0`, công trình `z:10`, dân làng `z:11`; nằm dưới nhãn HUD/controls và banner mở đất `z:20`).
- **Tối ưu không vẽ lại mỗi frame:**
  - **Không dùng vòng `requestAnimationFrame` để vẽ lại `<canvas>`.**
  - `<canvas>` chỉ vẽ lại khi `lightingRenderSignature` thay đổi: lượng tử hóa bước chuyển tối theo nấc (`~2s` hoặc bước `0.02` darkness), thay đổi `phase`, `skyMode`, `renderBox`, hoặc danh sách nguồn sáng đang bật.
  - Hiệu ứng bập bùng ngọn lửa (`flicker: true`) dùng phần tử CSS nhỏ `.fq-light-flicker` (`opacity`/`scale` nhẹ) và tắt hoàn toàn khi `prefers-reduced-motion: reduce`.
- **Dân làng trong vùng sáng:** Vì `MapLightingOverlay` khoét tối tại vùng bán kính nguồn sáng, dân làng đi vào vùng đèn sẽ sáng rõ hơn tự nhiên; đồng thời đánh dấu trạng thái `data-lit="true"` với độ sáng dịu (`brightness-105`) khi trời tối.

### 4.2 Màn hình Tập trung (`FocusSceneArea.tsx`)
- Nhận chung trạng thái `skyState` (theo `settings.skyMode` và `fq_sky_clock`).
- Khi `skyMode === 'always_day'` hoặc ở pha `morning`: giữ nguyên hoàn toàn bầu trời ban ngày / hoàng hôn nghỉ ngơi như trước (`resting` giữ sắc ấm chiều/hoàng hôn không đổi).
- Khi `skyMode === 'clock'` chuyển sang `dusk` / `evening` / `night`: phủ lớp khí quyển (dưới các chip HUD trên cùng `z-10` để giữ nguyên tương phản `bg-slate-900/75 text-white`) cùng quầng sáng ấm tại lửa trại (`line_hearth`), hang có dân (`line_dwelling`), công trình phát sáng tương ứng.

### 4.3 Cài đặt & HUD
- **`UserSettings.skyMode?: 'clock' | 'always_day'`** trong `fq_settings` (mặc định `'clock'` khi `undefined`). Action mới `SET_SKY_MODE` trong `MessageHandler` + `extensionClient` simulator (đồng bộ qua `GET_SESSION_STATE`).
- **Map HUD (`data-testid="map-sky-hud"`):** Góc trên bên phải `MapGridView` (tự trượt xuống `top-12` trong chế độ mở đất để không đè banner), hiện icon + tên pha bản địa hóa EN/VI (hoặc `"Luôn ban ngày"` / `"Always Day"` khi tắt chu kỳ). Không làm dịch chuyển nút `Expand` / `Build` / Camera Toolbar.
- **Công tắc Cài đặt:** Có nút bật nhanh ngay thanh tiêu đề Bản đồ (`data-testid="sky-mode-toggle-btn"`) và trong `SettingsModal` (`data-testid="settings-btn"` trên Header) để người dùng đổi được bất cứ lúc nào kể cả khi đang chạy phiên Focus.
- **DevTools (`src/dev/`):** Bổ sung điều khiển xem nhanh 6 pha (`Morning`, `Afternoon`, `Dusk`, `Evening`, `Night`, `Dawn`), tua nhanh đồng hồ bầu trời, và đặt lại về chu kỳ tự nhiên — cô lập 100% trong `src/dev/` (`0 B` trong `dist/`).
