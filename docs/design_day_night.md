# Thiết kế Chu kỳ Ngày Đêm & Nguồn sáng Công trình (Milestone P8.1 / VIS-1 & P8.1b / VIS-1b)

> **Trạng thái:** Đặc tả cập nhật theo **P8.1b / VIS-1b** *(nâng cấp từ P8.1 / VIS-1)*  
> **Nguyên tắc bất biến:** **Thuần hình ảnh 100%** — Không đụng công thức thưởng (`RewardEngine`), `CoinBonus`, giá/hiệu ứng công trình, thời gian job, vòng đời dân làng, `Quests`, `Awards`, `EraRules`, hay `CURRENT_SCHEMA_VERSION` (`fq_sky_clock` lưu ở khóa riêng biệt ngoài schema game). **Zero Passive Income** giữ nguyên tuyệt đối.

---

## 1. Đồng hồ Game 24 Giờ (`HH:MM`, 24 phút = 1 ngày) & 6 Thời điểm trong Ngày

### 1.1 Quy ước thời gian (`P8.1b / VIS-1b`)
- **Chu kỳ 1 ngày trong game:** `GAME_MINUTES_PER_DAY = 1,440` phút game (`00:00..23:59`) ánh xạ tuyến tính **`1` giây thật = `1` phút game** (`GAME_MINUTE_MS = 1,000 ms`, `DAY_CYCLE_DURATION_MS = 1,440,000 ms` = `24` phút thật).
- **Quy tắc trôi thời gian (Phép hợp toán học — Union Tracking):** Đồng hồ bầu trời tiến lên theo **hợp** của hai tập khoảng thời gian:
  1. Popup đang mở & hiển thị (`document.visibilityState === 'visible'`), có thuê bao single-leader `SKY_CLOCK_LEASE_TTL_MS = 12,000 ms` tránh đếm kép giữa 2 popup.
  2. Phiên Focus đang chạy tích cực (`RUNNING` — gồm Countdown, Stopwatch, Pomodoro Focus & Break; **loại trừ** thời gian `PAUSED` và dừng đúng `completedAt` khi kết thúc `COMPLETED` / `ABANDONED` / `INTERRUPTED`).
  - Khi **vừa mở popup vừa chạy phiên**, phần giao nhau **chỉ tính đúng `1×`** (không bao giờ `2×`). Nếu người chơi tắt popup hoàn toàn rồi chạy phiên Focus và mở lại, `SessionCoordinator` & `reconcileSkyClockRecord` cộng bù đúng khoảng phiên đã chạy mà vẫn 100% lũy đẳng (`lastReconciledAt`).
- **Luôn có chu kỳ Ngày/Đêm:** Loại bỏ hoàn toàn tùy chọn `skyMode` / `always_day` và action `SET_SKY_MODE` từ P8.1 cũ (dữ liệu `skyMode` cũ trong `fq_settings` được bỏ qua an toàn khi đọc, không cần tăng schema chung).
- **Khởi đầu & phục hồi lỗi:** Người chơi mới hoặc dữ liệu hỏng/âm/`NaN` luôn khởi đầu ở **`08:00`** (`DEFAULT_GAME_TIME_MINUTES = 480`, `DEFAULT_SKY_CLOCK_MS = 480,000 ms`, pha **`morning`**, độ tối `0%`). Dữ liệu P8.1 v1 (`accumulatedMs`) tự nâng cấp mượt sang `version: 2` tại cùng tỷ lệ pha (`accumulatedMs = 0` → `08:00`).

### 1.2 Bảng cấu hình 6 thời điểm theo Giờ Game 24h (`SKY_PHASE_SCHEDULE`)
Chu kỳ `00:00..23:59` quấn qua nửa đêm liên tục:

| # | Pha (`SkyPhaseId`) | Khung giờ game | Thời lượng | Khoảng `wrappedMs` | Độ tối nền | Tông ánh sáng (`ambientTint`) | Hệ số đèn (`lightFactor`) |
|---:|---|---|---:|---|---:|---|---:|
| 1 | `dawn` (Bình minh) | `05:00 → 07:00` | `120m` (`2.0m` thật) | `[300,000, 420,000)` | `0.25` | Hồng cam ấm (`#fb7185` / `#fb923c`, `a = 0.14`) | `0.35` |
| 2 | `morning` (Buổi sáng) | `07:00 → 12:00` | `300m` (`5.0m` thật) | `[420,000, 720,000)` | `0.00` | Trung tính sáng (`#ffffff`, `a = 0.00`) | `0.00` |
| 3 | `afternoon` (Buổi chiều) | `12:00 → 17:00` | `300m` (`5.0m` thật) | `[720,000, 1,020,000)` | `0.05` | Vàng ấm nhẹ (`#f59e0b`, `a = 0.06`) | `0.00` |
| 4 | `dusk` (Hoàng hôn) | `17:00 → 19:00` | `120m` (`2.0m` thật) | `[1,020,000, 1,140,000)` | `0.25` | Cam tím (`#ea580c` / `#7c3aed`, `a = 0.14`) | `0.55` |
| 5 | `evening` (Buổi tối) | `19:00 → 22:00` | `180m` (`3.0m` thật) | `[1,140,000, 1,320,000)` | `0.45` | Xanh lam tối (`#1e3a8a`, `a = 0.22`) | `0.85` |
| 6 | `night` (Trời đêm) | `22:00 → 05:00` | `420m` (`7.0m` thật) | `[1,320,000, 1,440,000) ∪ [0, 300,000)` | `0.58` | Xanh đêm sâu (`#0b132b`, `a = 0.28`) | `1.00` |

- **Tổng cộng:** `120 + 300 + 300 + 120 + 180 + 420 = 1,440` phút game (`1,440,000 ms` = `24` phút thật).
- **Trần độ tối:** Luôn kẹp **`darkness <= 0.60`** (`MAX_SKY_DARKNESS = 0.60`) để bảo đảm mọi công trình, ô đất và dân làng vẫn nhìn rõ kể cả vùng không có đèn.
- **Nội suy chuyển pha mượt:** Trong **`PHASE_TRANSITION_WINDOW_MS = 18,000 ms`** (`18` phút game cuối mỗi pha), dùng đường cong `smoothstep(t) = t * t * (3 - 2 * t)` để nội suy `darkness`, màu `ambientTint`, gradient nền `FocusSceneArea`, và `lightFactor` sang pha kế tiếp (bao gồm qua nửa đêm `23:59 → 00:00` giữ ổn định vùng cao nguyên `night` và `dawn -> morning`).

### 1.3 Hàm thuần `getTimeOfDay(accumulatedMs)` & `resolveSkyState`
Đặt tại `src/core/visuals/dayNightCycle.ts`:
- `getTimeOfDay` trả về `{ phase, nextPhase, gameMinutes, formattedTime ('HH:MM'), progress, cycleProgress, phaseRemainingMs, darkness, ambientTint, tintColor, skyGradientTop, skyGradientBottom, lightFactor, transitionT }`.
- `resolveSkyState(accumulatedMs, forcedPhase?)` luôn chạy chu kỳ 24h thật trừ khi có `forcedPhase` từ `DevTools`.
- An toàn với `NaN`, `±Infinity`, số âm, và số cực lớn (`>= 1,440,000` tự modulo gọn về `[0, 1,440,000)`).

---

## 2. Lưu trữ Đồng hồ, Đối soát Phiên & Chống Đếm Kép (`fq_sky_clock` v2)

- **Khóa lưu trữ riêng:** `STORAGE_KEYS.SKY_CLOCK = 'fq_sky_clock'` (tự quản lý trường `version: 2`, độc lập hoàn toàn với schema game).
- **Dạng dữ liệu (`SkyClockRecord` v2):**
  ```ts
  {
    version: 2,
    accumulatedMs: number;      // [0, +inf), mặc định 480_000 (08:00)
    lastReconciledAt: number;   // mốc thời gian thực đã đối soát union
    lastSeenAt: number;         // mốc flush cuối
    activeOwnerId?: string;     // ID phiên popup đang giữ quyền ghi đồng hồ
    ownerHeartbeatAt?: number;  // nhịp tim thuê bao chống đếm kép
  }
  ```
- **Quy tắc đếm, đối soát & chống đếm kép:**
  1. **Chỉ tính union (popup mở ∪ phiên RUNNING):** Popup gọi `controller.tick(session)` mỗi `1,000 ms` khi `visibilityState === 'visible'` và xả (`flush`) mỗi `8,000 ms` (`SKY_CLOCK_SAVE_INTERVAL_MS = 8_000`) + tại `visibilitychange`/`pagehide`/unmount. Bước cộng popup kẹp trần `MAX_SKY_CLOCK_STEP_MS = 15_000`.
  2. **Không `setInterval` trong Service Worker:** `src/background/index.ts` tuyệt đối không chạy loop timer nền cho bầu trời. Thay vào đó, `SessionCoordinator` gọi `StorageManager.reconcileSkyClockWithSession` tại các mốc sự kiện có sẵn (`startSession`, `pauseSession`, `resumeSession`, `completeCountdown`, `finishStopwatch`, `giveUp`, `heartbeat`, `recoverSession`, `Pomodoro` phase transitions) dựa trên `startedAt`, `pauseHistory`, `currentPauseStartedAt`, `completedAt` (kẹp an toàn `MAX_SESSION_RECONCILE_SPAN_MS = 12h`).
  3. **Chống 2 popup mở cùng lúc đếm gấp đôi:** Mỗi popup giữ `instanceId` duy nhất và xin quyền lease (`SKY_CLOCK_LEASE_TTL_MS = 12_000`). Nếu `record.activeOwnerId` còn hạn và thuộc instance khác, popup thứ hai chỉ đọc/theo dõi đồng hồ qua `chrome.storage.onChanged` / `BroadcastChannel` (`'fq_sky_clock_sync'`).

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
- `MapLightingOverlay` (`z-[14]`, `pointer-events-none`) luôn được bật theo chu kỳ 24h thực bên trong `map-shake-layer` (cùng hệ tọa độ `renderBox`, phủ trên địa hình `z:0`, công trình `z:10`, dân làng `z:11`; nằm dưới nhãn HUD/controls và banner mở đất `z:20`).
- **Tối ưu không vẽ lại mỗi frame:**
  - **Không dùng vòng `requestAnimationFrame` để vẽ lại `<canvas>`.**
  - `<canvas>` chỉ vẽ lại khi `lightingRenderSignature` thay đổi: lượng tử hóa bước chuyển tối theo nấc (`~2s` hoặc bước `0.02` darkness), thay đổi `phase`, `renderBox`, hoặc danh sách nguồn sáng đang bật. Trong vùng cao nguyên đêm qua nửa đêm `23:59 → 00:00`, chữ ký không đổi nên không vẽ lại thừa.
  - Hiệu ứng bập bùng ngọn lửa (`flicker: true`) dùng phần tử CSS nhỏ `.fq-light-flicker` (`opacity`/`scale` nhẹ) và tắt hoàn toàn khi `prefers-reduced-motion: reduce`.
- **Dân làng trong vùng sáng:** Vì `MapLightingOverlay` khoét tối tại vùng bán kính nguồn sáng, dân làng đi vào vùng đèn sẽ sáng rõ hơn tự nhiên; đồng thời đánh dấu trạng thái `data-lit="true"` với độ sáng dịu (`brightness-105`) khi trời tối.

### 4.2 Màn hình Tập trung (`FocusSceneArea.tsx`)
- Nhận chung trạng thái `skyState` từ `useSkyClock` (luôn theo đồng hồ 24h `fq_sky_clock`, gồm `formattedTime` `HH:MM`).
- Ở pha `morning` (`07:00–12:00`): bầu trời ban ngày sáng rõ. Khi chuyển sang `dusk` / `evening` / `night` / `dawn`: phủ lớp khí quyển (dưới các chip HUD trên cùng `z-10` để giữ nguyên tương phản `bg-slate-900/75 text-white`) cùng quầng sáng ấm tại lửa trại (`line_hearth`), hang có dân (`line_dwelling`), công trình phát sáng tương ứng.

### 4.3 HUD `HH:MM` & DevTools (`P8.1b / VIS-1b`)
- **Map HUD (`data-testid="map-sky-hud"`):** Góc trên bên phải `MapGridView` (tự trượt xuống `top-12` trong chế độ mở đất để không đè banner), hiển thị **đồng hồ 24h `HH:MM` (`tabular-nums`, không giây, không chữ pha)** cùng icon pha theo giờ game. Không hiển thị nút tắt `sky-mode-toggle-btn` hay mục "Luôn ban ngày" trong `SettingsModal.tsx` (`SettingsModal` chỉ giữ Chime & Language).
- **DevTools (`src/dev/`):** Bổ sung điều khiển nhảy nhanh theo giờ `HH:MM` (`06:00`, `08:00`, `13:00`, `18:00`, `20:30`, `23:30` + tua nhanh `+30m / +60m / +3h`), 6 nút pha xem trước và đặt lại về `08:00` — cô lập 100% trong `src/dev/` (`0 B` trong `dist/`).
