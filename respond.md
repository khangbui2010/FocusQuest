PHASE 9.1 — Synthesized ambience mixer (Web Audio)

Báo cáo P-Era7-1 trước đó đã được xoay vòng nguyên bản vào `docs/reports/report_p_era7_1_industrial_content.md` (SHA-256 `d13702b4c49002d17150f075cf25857a7c36350c951eaae3c67ce95799567f70`) và cập nhật `docs/reports_archive/INDEX.md`. Không commit/push, không chạm `keys/`, `*.pem`, `release/`.

---

## 0. Chặng 0 — Kiểm tra hiện trạng & quyết định thiết kế (6 mục)

1. **Đường phát lofi & offscreen:** Nhạc lofi phát qua `<audio id="lofi-audio">` trong `public/offscreen.html` + `src/offscreen/offscreen.ts` (`OffscreenMusicCommand`); giữ nguyên 100%, không chạm luồng phát/resume/error lofi hay `soundEffects.ts`.
2. **Quy tắc đóng offscreen document:** Chrome MV3 tự đóng offscreen document `AUDIO_PLAYBACK` sau ~30 giây không có output âm thanh; Web Audio `AudioContext` đang chạy tới `destination` giữ document sống. Dùng **shared close guard** `canCloseSharedOffscreen = () => !musicCoordinator.isDocumentNeeded() && !ambienceCoordinator.isDocumentNeeded()` để tắt nhạc không cắt ambience và ngược lại. (Đã phát hiện & sửa lỗi thứ tự `persistState` trước `maybeCloseDocument` tại 3 điểm gọi trong `src/background/musicCoordinator.ts`.)
3. **Quy tắc theo phiên Focus (`deriveAmbienceIntent`):** Khớp `MusicCoordinator` mặc định (`RUNNING`/`PAUSED` → `'play'`, `null`/`IDLE`/`COMPLETED`/`ABANDONED`/`INTERRUPTED` → `'stop'`). Khi bật `onlyWhileFocus: true`, Break/Pause chuyển sang `'mute_pause'` (fade out nhẹ, giữ nguyên cấu hình kênh) và tự bật lại khi quay về Focus. Vẫn cho phép người dùng bấm nghe thử thủ công ngoài phiên (giống lofi).
4. **Lưu trữ & Schema:** Lưu độc lập dưới `STORAGE_KEYS.AMBIENCE_STATE = 'fq_ambience_state'`, mặc định **OFF**, **không** tăng schema (`v14 / civ v9`). Đã thêm vào `EXCLUDED_STORAGE_KEYS` và `TRANSIENT_KEYS_TO_CLEAR_ON_IMPORT` nên bản sao lưu cũ không chứa key này sẽ tự mặc định OFF.
5. **Ngân sách bộ nhớ & tài sản:** `0` byte tệp âm thanh mới (`public/` & `dist/` đều `0` file `.mp3/.ogg/.wav/.m4a/.flac`). Tất cả 8 kênh đồng thời ở `44.1 kHz` float32 chiếm **`23,990,400 B` (`22.88 MiB`) < `24 MiB`** cap cứng.
6. **Kiến trúc mở rộng Tier B:** `AmbienceChannelSpec.sourceKind: 'synth' | 'stream'` sẵn sàng cắm bản ghi âm CC0/CC-BY thật sau này mà không phá state/coordinator/UI (chi tiết ở `docs/design_ambience.md`).

---

## 1. Bảng DSP thực đo (Node.js probe, `44,100 Hz`, deterministic seed `20260901`)

| Kênh | Ch | Loop (s) | PCM (MiB) | Gen (ms) | RMS | Peak (`<= 0.89125`) | DC offset | Slope (dB/oct) | Seam Δ | RMS ratio | Events |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `white` | 1 | 10.0 | 1.68 | 50.8 | 0.1100 | 0.5182 | `8.5e-10` | `+0.01` | 0.0955 | 1.00 | 0 |
| `pink` | 1 | 10.0 | 1.68 | 36.3 | 0.1400 | 0.6116 | `-1.7e-9` | `-3.01` | 0.0024 | 0.83 | 0 |
| `brown` | 1 | 10.0 | 1.68 | 59.3 | 0.1700 | 0.7824 | `8.0e-8` | `-5.65` | 0.0201 | 0.93 | 0 |
| `rain` | 2 | 12.0 | 4.04 | 223.4 | 0.1400 | 0.6290 | `-3.0e-10` | `0.47` | 0.0007 | 1.04 | 726 |
| `wind` | 2 | 12.0 | 4.04 | 148.2 | 0.1500 | 0.7244 | `-3.3e-8` | `-7.32` | 0.0139 | 1.24 | 0 |
| `ocean` | 2 | 12.0 | 4.04 | 145.1 | 0.1600 | 0.8161 | `8.8e-7` | `-5.54` | 0.0009 | 0.90 | 0 |
| `campfire` | 2 | 12.0 | 4.04 | 217.1 | 0.1500 | 0.8807 | `-4.2e-7` | `-10.57` | 0.0033 | 0.70 | 182 |
| `fan` | 1 | 10.0 | 1.68 | 101.9 | 0.1500 | 0.6615 | `1.5e-9` | `-8.16` | 0.0048 | 1.21 | 0 |

---

## 2. Sơ đồ đồ thị Web Audio & giao thức lệnh

```text
Popup (MusicPlayerSheet -> AmbienceMixerSection)
  │  AMBIENCE_GET_STATE / AMBIENCE_SET_STATE / AMBIENCE_STOP (debounce 250ms)
  ▼
Background SW (MessageHandler -> AmbienceCoordinator)
  │  Lưu: fq_ambience_state | Guard: !music.isDocumentNeeded() && !ambience.isDocumentNeeded()
  ▼
Offscreen Document (src/offscreen/offscreen.ts -> createAmbienceAudioEngine)
  ├── Lofi (giữ nguyên): <audio id="lofi-audio"> ──────────────────────────> speakers
  └── Ambience: [AudioBufferSourceNode (loop)] -> [Channel Gain]
                  -> [Master Gain] -> [DynamicsCompressor (-6 dB, knee 6, 12:1)] -> destination
```

- Lệnh offscreen mới: `AMBIENCE_SET_STATE`, `AMBIENCE_GET_STATUS`, `AMBIENCE_STOP`; sự kiện lỗi: `AMBIENCE_ERROR` (`context_unavailable`, `autoplay_blocked`, `suspended`, `gen_error`, `memory_limit`, `unknown`).
- Ramp chuyển tiếp: fade-in/out `0.45 s`, đổi volume `0.06 s`; kênh tắt giải phóng ngay `AudioBuffer` sau khi fade xong.
- Khối chẩn đoán `ambience:` (không PII) được thêm vào `buildDiagnosticReportText`.

---

## 3. Tệp thêm mới & sửa đổi

**Thêm mới:**
- `src/types/ambience.ts`
- `src/core/audio/ambience/{prng.ts,presets.ts,dsp.ts,generators.ts,index.ts}`
- `src/offscreen/ambienceEngine.ts`
- `src/background/ambienceCoordinator.ts`
- `src/ui/components/AmbienceMixerSection.tsx`
- `__tests__/core/ambienceDspP91.test.ts`, `__tests__/background/ambienceCoordinatorP91.test.ts`, `__tests__/ui/ambienceUiP91.test.ts`
- `docs/design_ambience.md`

**Sửa đổi:**
- `src/types/{music.ts,errors.ts,messages.ts}`
- `src/chrome/offscreenAdapter.ts`, `src/offscreen/offscreen.ts`
- `src/storage/{storageKeys.ts,storageManager.ts}`, `src/core/backup/saveBackup.ts`
- `src/background/{index.ts,messageHandler.ts,musicCoordinator.ts}`
- `src/core/diagnostics/errorRingBuffer.ts`
- `src/i18n/{errorTranslator.ts,locales/en.ts,locales/vi.ts}`
- `src/ui/services/extensionClient.ts`, `src/ui/components/{MusicPlayerSheet.tsx,SettingsModal.tsx}`, `src/App.tsx`
- `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `docs/reports_archive/INDEX.md`

---

## 4. Kết quả kiểm định & bất biến

| Hạng mục | Kết quả |
| --- | --- |
| `tsc --noEmit` (`lint_applet`) | **PASS** (`0` lỗi) |
| `vite build` (`compile_applet` + `npm run clean && npm run build`) | **PASS** (`1.47s`) |
| `dist/` size & file count | **`42` tệp / `2,618,678 B`** (so với P-Era7-1 `40` / `2,567,236 B`: **`+2` tệp / `+51,442 B`**) |
| Audio asset count (`public/` / `dist/`) | **`0` / `0`** (`.mp3`, `.ogg`, `.wav`, `.m4a`, `.flac`) |
| Leak scan (`dist/`) | **0** `.map`/`.pem`/`.key`, **0** `GOD MODE`/`VITE_ERA_ADVANCE`/`PRIVATE KEY`/`DEV_FORCE_` |
| `manifest.json` | `"version_name": "1.0.0-beta.2"`, **`5` quyền gốc** |
| i18n EN/VI | **`1,728` / `1,728`** khóa (`+41`, `100%` parity, `i18nStaticGuard` PASS) |
| `scripts/simulatePacing.ts` | **PASS** (`10/10` trong tolerance, Era 1–8 `+0.0%`) |
| Automated tests (`node:test` via `tsx`) | **`236` tệp / `1,289` ca**: full run `1,286/1,289` PASS → phát hiện & sửa 2 lỗi (`errorTranslator.ts` thiếu `case` cho 3 mã `AMBIENCE_*`; `AmbienceMixerSection.tsx` gọi `t(...)` động) → rerun **`18/18` PASS** (gồm toàn bộ `errorCodesAndTranslator`, `i18nStaticGuard`, `i18nCoverageAndSanitization`, `ambienceUiP91`, `ambienceCoordinatorP91`). Đã chạy riêng `ambienceDspP91` + `ambienceCoordinatorP91` + `ambienceUiP91`: **`15/15` PASS**. |
| `package:beta` | **Bỏ qua** theo ràng buộc không chạm `release/`. |

**Lưu ý môi trường:** Container không có Chromium/Playwright và không có `.git`; toàn bộ kiểm thử Web Audio chạy bằng Node DSP thực + fake `AudioContext`.

**Bất biến giữ nguyên:** Kinh tế/pacing Era 1–7, sprite & hash Era 1–6, schema `v14 / civ v9`, `RELEASE_MAX_ERA = 'RENAISSANCE'`, `1.0.0-beta.2`, `5` quyền manifest, `0` npm dependency mới, `0` `eval`, lofi `<audio>` & chuông chuyển pha `soundEffects.ts`.

---

## 5. Checklist nghe thử trên Chrome thật (dành cho chủ dự án)

- [ ] Load `dist/` unpacked trên Chrome >= 116; mở popup → mở rộng sheet nhạc → thấy mục **Ambience Mixer / Âm thanh nền** mặc định **thu gọn** và **Tắt**.
- [ ] Bật từng preset (`Rain Focus`, `Hearthside`, `Seashore`, `Quiet Office`): âm lượng cân bằng, chuyển cảnh êm không tiếng "cạch" (click/pop), không rè/clip dù bật cả 8 kênh cùng lúc.
- [ ] Nghe kỹ điểm nối vòng lặp (10–12 s) của `rain`, `ocean`, `campfire`, `wind`, `fan`: không nghe thấy vết cắt/im lặng đột ngột.
- [ ] Bật **song song nhạc lofi + mưa**: cả hai trộn mượt; bấm **Dừng lofi** → mưa **vẫn tiếp tục**; bấm **Tắt tất cả** ambience khi lofi đang phát → lofi **vẫn tiếp tục**.
- [ ] Đóng popup Chrome khi ambience đang chạy > 45 giây: âm thanh vẫn duy trì trong offscreen document (không bị Chrome đóng sau 30 s).
- [ ] Bật **Chỉ phát khi Focus** trong phiên Pomodoro: vào giờ nghỉ / Pause tự giảm âm êm, quay lại Focus tự lên lại; kết thúc phiên tự tắt sạch.
- [ ] Mở **Settings → Copy Diagnostics**: thấy khối `ambience:` gọn, không chứa PII hay URL/domain.
- [ ] Kiểm tra giao diện sáng/tối & EN/VI, đảm bảo không có chữ tràn hoặc thanh trượt khó kéo trên khung popup hẹp.
