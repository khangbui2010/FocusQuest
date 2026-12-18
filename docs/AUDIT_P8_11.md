# AUDIT P8.11 — Full Repo Audit Ledger

Mốc bắt đầu (Chặng 0):
- `npm run lint`: 0 lỗi
- `npm test` (lần 1 lúc 23:54 UTC): 1.058 pass / 1 fail (`AUD-001`); (lần 2 lúc 00:05 UTC): 1.059 / 1.059 pass trên 188 tệp
- `VITE_ERA_ADVANCE=true npm run build`: PASS
- `npm run clean && npm run build`: PASS (`33` tệp / `2.169.604 B`, `ERA_ADVANCE_ENABLED=false`)
- `npx tsx scripts/simulatePacing.ts`: PASS (`10/10` chuyển Era `+0.0%`, `RetireDip=0%`)
- i18n EN/VI: `1.442 / 1.442` khóa | `ErrorCode`: `166` | Schema: `v14 / fq_civilization v9`
- Dependency audit (`bun audit` + `npm audit --prefix /tmp`): `0` lỗ hổng trên `145` gói.

---

## Chặng 0 & Chặng 1 — Đóng gói, Manifest, Bảo mật & Đầu vào

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-001` | `S2` | `__tests__/background/questCoordinator.test.ts:825-923` (`Stage 2b ExtensionClient Simulator`) | Chạy `npm test` trong khoảng 23:25–23:59 giờ địa phương/UTC: `simStartClock = Date.now()` cộng `+35m` vượt qua 00:00 làm `GET_QUEST_STATE` rollover sang ngày mới, khiến `daily[slotBDef.id]` thành `undefined` ở dòng 916. | **Đã sửa** | `__tests__/background/questCoordinator.test.ts` (ghim đồng hồ giả giữa trưa theo `dailyDateKey`) |
| `AUD-002` | `S2` | `src/background/messageHandler.ts` (`START_SESSION`, `SWITCH_PROFILE`, `CREATE_PROFILE`, `RENAME_PROFILE`, `DELETE_PROFILE`, `ADD_DOMAIN`, `REMOVE_DOMAIN`, `MUSIC_PLAY`), `src/core/profiles/profileManager.ts:37-105` | Gửi `CREATE_PROFILE` với `name: 123` hoặc `initialDomains: "github.com"`, hoặc `RENAME_PROFILE` với `newName: 456` gây `TypeError: name.trim is not a function` (`ACTION_FAILED`) thay vì mã lỗi hợp lệ; hoặc gửi `profileId`/`domainPattern`/`trackId` không phải `string`. | **Đã sửa** | `__tests__/background/securityAndInputAuditP811.test.ts` |
| `AUD-003` | `S2` | `src/background/index.ts:194`, `src/offscreen/offscreen.ts:323` | `chrome.runtime.onMessage.addListener` dùng `_sender` và không kiểm tra `sender.id` / `sender.origin` / `sender.url` khớp `chrome.runtime.id`. | **Đã sửa** (`src/chrome/senderGuard.ts`) | `__tests__/background/securityAndInputAuditP811.test.ts` |
| `AUD-004` | `S3` | `index.html:10,14` | Popup HTML còn sót thẻ `<meta property="og:image">` và `<meta name="twitter:image">` trỏ tới URL mẫu bên ngoài `https://bolt.new/static/og_default.png`. | **Đã sửa** | Kiểm tra build `dist/index.html` không còn URL `bolt.new` |
| `AUD-005` | `S3` | `public/manifest.json:39-44` | `web_accessible_resources` mở `assets/*` cho `<all_urls>` do `dist/blocked.js` import chunk chia sẻ `./assets/storageKeys-*.js` (và được khóa bởi `__tests__/core/manifestLocales.test.ts:36`), có thể cho phép trang web phát hiện asset của extension. | **Chỉ báo cáo** | `__tests__/core/manifestLocales.test.ts` |

### Ghi nhận đã kiểm tra sạch ở Chặng 1
- Không có rò rỉ `GOD_MODE`, `DEV_SET_ERA`, `__FQ_ERA_ADVANCE`, `art_src`, `exports/sprites`, hay `.map` trong `dist/`.
- Không có `eval(`, `new Function`, `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `window.open`, hay secret trong `.env.example` / `metadata.json` / `src/`.
- Mọi `<a target="_blank">` trong `src/ui/components/SettingsModal.tsx` đều dùng `isValidHttpsUrl(...)` + `rel="noopener noreferrer"`.
- Không tìm thấy lỗ hổng phụ thuộc (`bun audit`: 0 vulnerabilities / 145 packages).

---

## Chặng 2 — Service Worker, Thời gian, Lưu trữ, Migration & Đồng thời

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-006` | `S1` | `src/background/sessionCoordinator.ts:1163-1171` (`finishStopwatch` nhánh `STOPWATCH`) | Bắt đầu Stopwatch, tập trung `1m` (`< 5m`), bấm Pause rồi chờ `4m`, bấm Finish khi đang `PAUSED`. Dòng 1166 cộng `now - lastCheckpointAt` vào `accumulatedFocusMs` mà không trừ `currentPauseDurationMs`, tính nhầm thành `5m` và thưởng Coin/XP cho thời gian pause. | **Đã sửa** | `__tests__/background/lifecycleTimeConcurrencyAuditP811.test.ts` |
| `AUD-007` | `S0` | `src/background/sessionCoordinator.ts:1280` (`completeCountdown`) | Gọi `completeCountdown()` khi Countdown đang `PAUSED` (`rewardProcessed === false`). Chỉ kiểm tra `rewardProcessed || status === 'COMPLETED'`, khiến phiên đang tạm dừng bị hoàn thành sớm và cộng thưởng đầy đủ. | **Đã sửa** (`status !== 'RUNNING'`) | `__tests__/background/lifecycleTimeConcurrencyAuditP811.test.ts` |
| `AUD-008` | `S1` | `src/background/sessionCoordinator.ts:668-669, 763-764, 2339, 2377, 2396-2397, 2416-2417, 2451, 2458-2459, 2490-2491` | Khi đồng hồ hệ thống lùi tạm thời (`now < lastCheckpointAt`), `processHeartbeat` / `updateHeartbeat` / `pauseSession` ghi lùi `lastCheckpointAt = now`; khi đồng hồ phục hồi, khoảng `[now, oldLastCheckpoint]` bị cộng trùng vào `accumulatedFocusMs`. | **Đã sửa** (giữ `lastCheckpointAt` / `lastHeartbeatAt` đơn điệu tăng qua `Math.max`) | `__tests__/background/lifecycleTimeConcurrencyAuditP811.test.ts` |
| `AUD-009` | `S0` | `src/storage/migrations/migrationRunner.ts:48-52`, `v1_initialSchema.ts:82-84` .. `v8_unifiedBuildingsSchema.ts:157-159` | Nếu `fq_schema_version` bị hỏng (`"corrupt"`, `NaN`, `-3`, `1.5`, `[14]`), `MigrationRunner` bỏ qua toàn bộ migration (`m.version > NaN` là `false`) hoặc ép kiểu JS (`[14] >= 1` là `true`), bỏ lọt schema mới. | **Đã sửa** (chuẩn hóa integer `>= 0` ở `MigrationRunner` và `v1..v8`, vẫn giữ nguyên future version `> 14`) | `__tests__/background/lifecycleTimeConcurrencyAuditP811.test.ts` |
| `AUD-010` | `S1` | `src/background/sessionCoordinator.ts:513-635` (`startSession`) | Nếu `alarms.create` hoặc `blockingCoordinator.syncBlocking` ném lỗi sau khi đã ghi `CURRENT_SESSION`, `SESSION_LIFECYCLE_MARKER`, và `ACTIVE_PROFILE_ID`, phiên `RUNNING` mồ côi bị kẹt trong storage gây softlock không thể start phiên mới. | **Đã sửa** (rollback snapshot, marker, profile, alarm, blocking & badge trong `catch`) | `__tests__/background/lifecycleTimeConcurrencyAuditP811.test.ts` |
| `AUD-011` | `S2` | `src/storage/storageManager.ts:260-325`, `src/background/sessionCoordinator.ts:930, 1940, 1983, 2020, 2574, 2654, 2737, 2828` | (a) `commitSessionOutcomeInternal` không chặn `economyDelta`/`dailyStatDelta` chứa `NaN`/`Infinity`; (b) một số nhánh abandon/recovery gọi `getTodayDateKey()` không truyền `now`, có thể lệch ngày giữa `completedAt` và `dailyStatDelta.date` qua nửa đêm. | **Đã sửa** | `__tests__/background/lifecycleTimeConcurrencyAuditP811.test.ts` |

### Ghi nhận đã kiểm tra sạch ở Chặng 2
- Không đổi bất kỳ số kinh tế hay phiên bản schema lưu trữ (`CURRENT_SCHEMA_VERSION = 14`, `fq_civilization v9`).
- Khi storage ném lỗi `QUOTA_BYTES`, `commitSessionOutcomeInternal` không ghi phần nào vào `fq_economy`, `fq_daily_stats`, hay `fq_current_session` (`setMultiple` nguyên tử).
- Chuỗi migration `v1 -> v14` từ save cũ bảo toàn 100% Economy, Profiles, DailyStats và khởi tạo đủ kho v14.

---

## Chặng 3 — Chặn trang web (`BlockingCoordinator`, DNR, Tabs, URL)

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-012` | `S1` | `src/core/profiles/domainNormalizer.ts:30-75` (`normalizeHostname`) | Khi allowlist có `wikipedia.org`, truy cập `https://www.youtube.com/@wikipedia.org`, `https://evil.com/login?next=user@wikipedia.org`, hoặc `https://reddit.com/#@github.com`: mã cũ cắt userinfo `@` **trước** `/`, `?`, `#`, trả về `wikipedia.org` khiến `isUrlAllowed(...) === true` (vượt qua `handleTabUpdate` và `redirectAlreadyOpenBlockedTabs`). Đồng thời IPv6 `[::1]:3000` bị cắt ở `:` thành `[`, và tên miền Unicode IDN như `münchen.de` không đổi sang Punycode. | **Đã sửa** (tách path/query/hash trước `@`, giữ IPv6 `[...]`, chuẩn hóa IDN sang Punycode) | `__tests__/background/blockingAndUrlAuditP811.test.ts` |
| `AUD-013` | `S1` | `src/background/blockingCoordinator.ts:185-279` (`redirectAlreadyOpenBlockedTabs`, `handleTabUpdate`) | (a) Kiểm tra chuỗi con `url.includes('chromewebstore.google.com')` và `url.endsWith('/blocked.html')` cho phép URL bị chặn như `https://www.youtube.com/?ref=chromewebstore.google.com` hay `https://reddit.com/blocked.html` thoát khỏi chuyển hướng; (b) `handleTabUpdate` chỉ miễn `chrome://`, `chrome-extension://`, `about:`, `edge://` (phân biệt hoa/thường), khiến scheme nội bộ dễ bị xử lý nhầm. | **Đã sửa** (chỉ áp dụng cho `http://`/`https://`, kiểm tra hostname chính xác cho `chromewebstore.google.com`, miễn scheme nội bộ không phân biệt hoa/thường; ở `P8.17` gỡ nhánh chết chuyển hướng `data:` vì không có quyền `"tabs"`) | `__tests__/background/blockingAndUrlAuditP811.test.ts` |
| `AUD-014` | `S2` | `src/background/sessionCoordinator.ts:2298-2320` (`reconcileActiveSession` nhánh Pomodoro `FOCUS`) | Khi SW thức dậy sau khi khoảng `FOCUS` đã hết hạn (`now >= targetFinishTime`), code gọi `blockingCoordinator.syncBlocking(true, activeProfile)` trước khi chuyển sang `SHORT_BREAK`, vô tình bật DNR và redirect tab đang mở của người dùng ngay trước khi vào Break. | **Đã sửa** (kiểm tra `now >= targetFinishTime` trước `syncBlocking`) | `__tests__/background/blockingAndUrlAuditP811.test.ts` |
| `AUD-015` | `S3` | `src/core/profiles/domainNormalizer.ts:97` (`validateAllowlistPattern`) | Regex yêu cầu tối thiểu một dấu chấm (`.`), nên `localhost` không thể thêm vào allowlist (chỉ `127.0.0.1` được chấp nhận). | **Đã xử lý ở `P8.12` (Mục `A1`)** | `__tests__/core/domainNormalizer.test.ts` |

### Ghi nhận đã kiểm tra sạch ở Chặng 3
- Quy tắc DNR chỉ nhắm `resourceTypes: ['main_frame']`, giữ nguyên iframe (`sub_frame`), media, audio, stylesheet, script.
- Mọi trạng thái nghỉ (`SHORT_BREAK`, `LONG_BREAK`), tạm dừng (`PAUSED`), kết thúc (`COMPLETED`, `ABANDONED`, `INTERRUPTED`, `RESET`) và trường hợp race condition giữa `syncBlocking(true)` và `syncBlocking(false)` đều gỡ sạch rule DNR.
- `ProfileManager` khóa sửa đổi profile/allowlist (`assertNoActiveSession` trong `runExclusive`) xuyên suốt khi phiên đang hoạt động.

---

## Chặng 4 — Kinh tế lõi, Thưởng, Quest, Awards, Giao dịch Văn minh & Fuzz Invariants

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-016` | `S1` | `src/core/reward/multiplierRules.ts:39-101`, `src/core/reward/rewardEngine.ts:22-292`, `src/core/reward/rewardPreview.ts:47-395` | (a) `MultiplierRules.getSessionMultiplier(NaN)` trả về `2.5` (mức trần cao nhất) thay vì `1.0` do `NaN < 30..180` đều là `false`; (b) `RewardEngine.calculateReward` (Stopwatch `NaN < 5` là `false`, Countdown `0 >= 0` tự hoàn thành khi `RUNNING`), `calculatePomodoroCumulativeReward`, `calculatePomodoroIntervalReward`, `calculateInterruptedStopwatchReward` không chặn `NaN`/`Infinity`/số âm/`targetMinutes <= 0`, tạo ra `coinsEarned: NaN`/`Infinity`; (c) `getSessionRewardPreview` dùng `lockedMultiplier > 0` và `pomodoroState.accumulatedCoins/totalCompletedFocusMinutes` chưa kiểm `Number.isFinite` (bị phát hiện thêm ở trial 20 của seeded fuzz khi `lockedMultiplier = Infinity`). | **Đã sửa** (chuẩn hóa hữu hạn & `> 0`, giữ nguyên độ chính xác IEEE-754 với mọi đầu vào hợp lệ) | `__tests__/core/economyAndRewardAuditP811.test.ts` & `__tests__/core/economyInvariantsFuzzP811.test.ts` |
| `AUD-017` | `S3` | `src/core/civilization/civilizationBonusHelper.ts:382-384` | `upTimeBuildingCap` và `expTimeBuildingCap` đều đọc fallback `o4Caps?.buildTimeBuildingCap` vì `EraO4LaneCaps` (`constants.ts:168-183`) chỉ khai báo một trường `buildTimeBuildingCap`; hiện cả ba trần gốc (`BUILDING_BUILD_TIME_REDUCTION_CAP`, `BUILDING_UPGRADE_TIME_REDUCTION_CAP`, `BUILDING_EXPAND_TIME_REDUCTION_CAP`) đều bằng `0.25` nên kết quả số giống hệt nhau. | **Chỉ báo cáo** (không đổi số kinh tế hay công thức O4) | — |

### Ghi nhận đã kiểm tra sạch ở Chặng 4
- **Seeded Property-Based Fuzz (`__tests__/core/economyInvariantsFuzzP811.test.ts`):**
  - `1.500` phép thử ngẫu nhiên có seed (`mulberry32`) qua `RewardEngine`, `MultiplierRules`, `getSessionRewardPreview`, `LevelSystem` (500 mẫu đơn điệu), và `QuestEngine` (120 bước ngày/tuần): mọi kết quả hữu hạn, không âm, cấp độ đơn điệu, claim idempotent.
  - `300` giao dịch tuần tự ngẫu nhiên trên `CivilizationCoordinator` (`allowEraAdvance: true`, gồm mua, rải công trình/đường, gỡ đường, nâng cấp 1 cấp & nhiều cấp, hủy job, tháo công trình, mở rộng đất, tuyển dân, chuyển Era và cộng phút tập trung): sau MỌI thao tác (kể cả khi `AppError` từ chối), `economy.focusCoins >= 0`, đối soát bảo toàn Coin sai số `< 1e-6`, `level === calculatePlayerLevel(totalXP)`, `validateCivilizationState(civ).isValid === true`, không có `NaN`/`Infinity`.
- `npx tsx scripts/simulatePacing.ts`: giữ nguyên `10/10` chuyển Era `+0.0%`, `Dip=0%`.

---

## Chặng 5 — Bản đồ Văn minh, Đường kiểu Ray, Vòng đời Dân làng (P6.12) & Ngày/Đêm

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-018` | `S2` | `src/ui/components/civilization/CivilizationScreen.tsx:307-415, 458-475` (`enqueueVillagerCaveEntry`, `enqueueVillagerExit`), trích xuất sang `villagerEntryAnimation.ts:449-517` & `villagerExitAnimation.ts:118-155` | (a) Khi tuyển dân Era 6 (`RENAISSANCE`: `humanist`, `banker`, `inventor`), `enqueueVillagerCaveEntry` chỉ rẽ nhánh `BRONZE_AGE`, `IRON_AGE`, `CLASSICAL`, `MEDIEVAL` rồi rơi vào nhánh `else` (`STONE_AGE` Hang Đá), khiến dân Phục Hưng đi nhầm vào Hang Đá thay vì Nhà Phục Hưng (`line_dwelling` Lv.31–39); (b) khi dân nghỉ hưu (`enqueueVillagerExit`), danh sách tìm nhà bỏ sót `RENAISSANCE` và bỏ qua `roleEra` của chính dân đó, khiến dân Era 6 xuất phát từ nhà Medieval/cấp thấp hoặc dân Era thấp không ưu tiên nhà cùng Era. | **Đã sửa** (`resolveVillagerEntryPlan`, `resolveVillagerExitDwelling`, `resolveVillagerExitStartCell`; vẫn giữ guard `isCaveVisibleInViewport` cho `STONE_AGE`) | `__tests__/ui/civMapAndVillagersAuditP811.test.ts` |

### Ghi nhận đã kiểm tra sạch ở Chặng 5
- `MapGridView.tsx`: Y-sort `zIndex`, `hitTestBuildingAtMapPixel` (pixel-accurate), chế độ Đường (`Shift` thẳng hàng, nội suy Manhattan, `computeEffectiveRailPathsForPreview`, cut/link edge, `MapLightingOverlay` + `.fq-light-flicker`).
- `GridMap`: mở rộng chunk âm Tây `(-4,0)` & Bắc `(0,-4)` và rollback nguyên tử khi đặt công trình lỗi.
- `pathRules.ts`: tách biệt hai nét rải song song, cut/link bit `blocked`, xóa ô kề hoàn nguyên `blocked`, đối xứng bit khi commit.
- `villagerWander.ts`: 0 va chạm và 0 hoán đổi trực diện qua 200+ tick; `buildingLights.ts` tắt ánh sáng khi công trình đang xây mới.

---

## Chặng 6 — React UI, Kích thước Bundle, A11y, i18n & Popup `400×600px`

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-019` | `S2` | `src/App.tsx:755-825`, `src/ui/services/sessionActions.ts:18-48`, `src/ui/components/TimerView.tsx:485-498, 1197-1230` | (a) `handlePauseSession`, `handleResumeSession`, `handleGiveUpSession`, `handleFinishStopwatch` không kiểm tra `!res.success` nên nuốt lỗi từ service worker, khiến `TimerView.actionError` không bao giờ hiện khi điều khiển phiên thất bại; (b) các thao tác Pause/Resume/GiveUp/Finish/SkipBreak thiếu khóa chống double-click và `isLoading`; (c) 3 nút tab chế độ ở `TimerView.tsx` thiếu `type="button"`. | **Đã sửa** (`executeSessionControlAction`, `runLockedSessionControl`, `actionLockRef`, `type="button"`) | `__tests__/ui/uiA11yAndSessionActionsAuditP811.test.ts` |
| `AUD-020` | `S2` | `src/ui/components/SettingsModal.tsx:87-96`, `src/ui/components/RewardHelpModal.tsx:85-103` | Hai modal `role="dialog" aria-modal="true"` ở cấp `PopupShell` không đóng khi nhấn phím `Escape` (`RewardHelpModal` cũng chưa đóng khi bấm nền mờ), khác với `ProfileBottomSheet`, `MusicPlayerSheet`, `AwardDetailsModal`, `EraAdvanceModal`. | **Đã sửa** (gắn `keydown` `Escape` khi `isOpen`; cho phép đóng `RewardHelpModal` khi bấm backdrop) | `__tests__/ui/uiA11yAndSessionActionsAuditP811.test.ts` |
| `AUD-021` | `S3` | `dist/assets/popup-*.js` (kết quả `npm run build`: `1,012.96 kB │ gzip: 235.10 kB`) | Vite cảnh báo chunk `popup-*.js` vượt `500 kB` chưa nén vì dữ liệu sprite pixel-art các Era được bundle trực tiếp vào entrypoint popup. | **Chỉ báo cáo** (giữ nguyên đồng bộ tải sprite hiện tại trước QA) | — |

### Ghi nhận đã kiểm tra sạch ở Chặng 6
- i18n EN/VI: khớp tuyệt đối `1.442 / 1.442` khóa, 0 khóa rỗng, 0 lệch tham số `{param}`, 0 chuỗi lọt kiểm tra tĩnh (`i18nStaticGuard.test.ts`), `formatCoins` hiển thị số đầy đủ theo locale `en`/`vi`.
- Mọi `<button>` trong `src/**/*.tsx` đều khai báo `type` tường minh; mọi `role="dialog"` có `aria-modal="true"` và `aria-label`/`aria-labelledby` đầy đủ; cấu trúc modal trong `CivilizationScreen` dùng `resolveBuildKeyAction` xử lý `Escape` theo thứ tự ưu tiên chuẩn.
- `PopupShell` khóa khung `w-[400px] min-h-[580px] max-h-[600px]`, khóa tab `focus` xuyên suốt phiên (`RUNNING`/`PAUSED`/Break/Terminal) và mở đủ 5 tab khi `IDLE`.

---

## Chặng 7 — Offscreen Audio, Nhạc Lofi, Catalog & Ghi công (Credits)

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-022` | `S2` | `src/offscreen/offscreen.ts:97-249` (`createOffscreenAudioController`) | (a) Khi `MUSIC_PLAY` đang chờ `await audio.play()` mà nhận `MUSIC_STOP` hoặc `MUSIC_PLAY` bài khác, Chromium hủy lời gọi cũ bằng `AbortError`; khối `catch (playErr)` vẫn phát `MUSIC_ERROR` với `trackId: currentTrackId` (khiến bài mới hoặc trạng thái `STOPPED` bị đẩy sang `ERROR`); (b) khi phát lại cùng nguồn từ `startAtSec = 0` trên track ngắn (`duration <= 1.5s`) đã `ended` (`paused: true`), điều kiện `Math.abs(currentTime - safePos) > 1.5 \|\| !audio.paused` bỏ qua việc đưa `audio.currentTime` về `0`. | **Đã sửa** (thêm bộ đếm `commandGeneration` chặn `AbortError`/lệnh cũ; luôn đặt `currentTime = 0` khi `safePos === 0 && currentTime > 0`) | `__tests__/background/musicAndCreditsAuditP811.test.ts` |
| `AUD-023` | `S2` | `src/background/musicCoordinator.ts:429-450, 634-650, 991-1008` | (a) Trong `ensureInitialized()`, `this.ensureCatalogLoaded(false)` tải xong catalog và ghi `catalogUpdatedAt` / `catalogSkippedCount` vào `this.state`, nhưng dòng kế tiếp gọi `this.normalizeStateAgainstCatalog(persisted, ...)` dùng bản `persisted` cũ khiến `catalogUpdatedAt`/`catalogSkippedCount` bị xóa về `null`/`0` ở lần khởi tạo đầu; (b) `getState()` đồng bộ `status` từ `MUSIC_GET_STATUS` (`PLAYING` → `PAUSED`) nhưng quên cập nhật `musicEnabled`; (c) `handleOffscreenEvent('MUSIC_ERROR')` không kiểm tra `event.trackId` hay trạng thái `STOPPED`/`IDLE`, nên lỗi trễ của bài cũ ghi đè trạng thái đang phát/đã dừng. | **Đã sửa** (giữ nguyên metadata catalog qua `ensureInitialized()`, đồng bộ `musicEnabled: nextStatus === 'PLAYING'` trong `getState()`, chặn `MUSIC_ERROR` sai track hoặc khi `STOPPED`/`IDLE`) | `__tests__/background/musicAndCreditsAuditP811.test.ts` |
| `AUD-024` | `S3` | `src/App.tsx:413-473`, `src/ui/components/MusicPlayerSheet.tsx:118-127`, `src/ui/components/SettingsModal.tsx:87-96` | Khi mở `SettingsModal` (mục Credits) từ footer của `MusicPlayerSheet` đang mở, cả hai component đều lắng nghe `window` `keydown` (`Escape`), nên nhấn `Escape` sẽ đóng cả `SettingsModal` lẫn `MusicPlayerSheet` cùng lúc thay vì chỉ đóng lớp trên cùng. | **Chỉ báo cáo** (mô hình modal độc lập, mức nhẹ, không làm mất dữ liệu) | — |

### Ghi nhận đã kiểm tra sạch ở Chặng 7
- `src/data/musicCatalog.ts`: giữ nguyên chặt chẽ `ALLOWED_REMOTE_LICENSES` (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-3.0`, `CC-BY-3.0`, `CC-BY-SA-4.0`), `isValidHttpsUrl`, `isSafeRemoteTrackFilename`, `sanitizeRemoteAttribution`, không nới quy tắc kiểm duyệt, `public/` không chứa tệp âm thanh nội bộ.
- `src/chrome/offscreenAdapter.ts`: single-flight `creatingPromise` ngăn tạo trùng Offscreen Document; `public/offscreen.html` + `src/offscreen/offscreen.ts` dùng `isTrustedExtensionSender`.
- `src/ui/components/SettingsModal.tsx` & `src/ui/components/MusicPlayerSheet.tsx`: thoát hiểm XSS React text bình thường, `isValidHttpsUrl` cho `sourceUrl`/`licenseUrl`, hỗ trợ cả `attribution` từ remote lẫn fallback, và `npm run lint` + `38/38` test Chặng 7 PASS.

---

## Chặng 8 — Chất lượng Kiểm thử, Scripts Mô phỏng, Công cụ & Mã Chết

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-025` | `S2` | `src/ui/components/civilization/BuildingDetailsModal.tsx:316`, `src/ui/components/awards/awardFormatting.ts:61`, và `10` tệp test (`sessionCoordinator`, `pomodoroStopwatchCountdown`, `phase3Integration`, `economyBonusIntegration`, `civilizationMessages`, `civilizationConcurrency`, `civilizationBonusIntegration`, `civilizationTransactionAudit`, `constructionJobsIntegration`, `sessionJobAssignment5e2`) | Khi ngày giờ địa phương lệch với ngày UTC (tái hiện trực tiếp với `TZ=Pacific/Honolulu` khi đồng hồ là `23:20` ngày `13/12` địa phương nhưng `09:20` ngày `14/12` UTC): code sản xuất (`SessionCoordinator`, `StatsAggregator`) lưu `dailyStats` theo `getLocalDateKey()`, trong khi `10` tệp test tra bằng `new Date().toISOString().slice(0, 10)` khiến **`6` ca kiểm thử gãy `TypeError: Cannot read properties of undefined`**. Đồng thời `BuildingDetailsModal.tsx:316` hiển thị `placedDate` theo ngày UTC thay vì ngày địa phương. | **Đã sửa** (chuyển toàn bộ sang `getLocalDateKey`) | `__tests__/core/dateKeyTimezoneAuditP811.test.ts` + toàn bộ `10/10` tệp test PASS dưới `TZ=Pacific/Honolulu` |
| `AUD-026` | `S3` | `__tests__/ui/pathUiAndPerf.test.ts:532-555` | Lần lặp đầu tiên (`count = 250`) chạy `buildPathBitmapPlan` + `renderPathBitmapIfNeeded` khi V8 chưa warmup JIT giữa lúc `npm test` chạy song song nhiều tiến trình, gây dao động thời gian cold-start (`~23.76ms` > ngưỡng `< 20ms`). | **Đã sửa** (thêm 16-tile JIT warmup trước vòng đo thời gian, **giữ nguyên ngưỡng `< 20ms`**; đo lại `2.515ms` / `5.218ms`) | `__tests__/ui/pathUiAndPerf.test.ts` |
| `AUD-027` | `S3` | `src/types/index.ts:1-8` | Tệp barrel re-export `session.ts..awards.ts` không được module nào trong `src/` hay `__tests__/` import trực tiếp. | **Chỉ báo cáo** (giữ nguyên trước vòng QA để tránh xáo trộn import không cần thiết) | — |

### Ghi nhận đã kiểm tra sạch ở Chặng 8
- Độ phủ glob `package.json` `test`: **`197 / 197`** tệp `*.test.ts` dưới `__tests__/` đều nằm trong glob chạy mặc định (**`0`** tệp bị bỏ sót), `0` `.skip` / `.only` / `.todo`, `0` tệp `0` assertion, `0` `TODO`/`FIXME`, `0` `@ts-ignore`/`@ts-nocheck`, `0` `eslint-disable` mới (chỉ `2` chỉ thị có sẵn ở `MapGridView.tsx`), và `1,088/1,088 PASS` ngay cả dưới `TZ=Pacific/Honolulu`.
- Kiểm toán `5/5` script mô phỏng (`simulateBronzeAge.ts`, `simulateEra2.ts`, `simulateEra4.ts`, `simulateEra5.ts`, `simulatePacing.ts`): toàn bộ thoát mã `0`; `simulatePacing.ts` giữ nguyên `10/10 +0.0%` (`RetireDip = 0%`).

---

## Hậu kiểm P8.12–P8.17 — Phát hiện mới (`AUD-028..AUD-031`, `QA-001..QA-002`)

| ID | Mức | Vị trí & Bằng chứng | Cách tái hiện | Trạng thái | Kiểm thử hồi quy |
|---|---|---|---|---|---|
| `AUD-028` | `S0` | `src/storage/migrations/migrationRunner.ts:57-146` (`MigrationRunner`, kế tiếp `AUD-009`) | Khi người dùng đang có save `v14` hợp lệ (`buildings`, `villagers`, `paths`, `inventory`, `quests`, `awards`, `economy`), nếu `fq_schema_version` bị xóa hoặc hỏng (`"corrupt"`, `NaN`, `-3`, `1.5`, `[14]`, `"14"`, `null`, `""`), bản vá `AUD-009` ép `currentVersion = 0` và chạy lại từ `v1..v8` khiến `v1`/`v2`/`v8` ghi đè hoặc tái khởi tạo dữ liệu `v14`. | **Đã sửa** (`P8.12`, `inferSchemaVersionFromStorage`) | `__tests__/storage/corruptSchemaMarkerB2P812.test.ts` |
| `AUD-029` | `S1` | `src/core/profiles/domainNormalizer.ts:41, 48` (`normalizeHostname`, kế tiếp `AUD-012`) | Với `wikipedia.org` trong allowlist, URL `https://evil.com\@wikipedia.org`: Chrome/WHATWG coi `\` là dấu phân cách đường dẫn của `http:`/`https:`, nên trình duyệt đi tới host **`evil.com`**; nhưng `normalizeHostname` cũ chỉ tách `[/?#]` mà bỏ qua `\`, rồi cắt `indexOf('@')` từ trái sang phải, trả về `wikipedia.org` → cho phép vượt chặn `handleTabUpdate`/`redirectAlreadyOpenBlockedTabs`. Ngoài ra `indexOf('@')` khi authority có nhiều `@` (`user@wikipedia.org@evil.com`) cắt sai phần userinfo thay vì `lastIndexOf('@')`. | **Đã sửa** (`P8.12`, tách `[/?#\\]` và `lastIndexOf('@')`) | `__tests__/core/domainNormalizer.test.ts`, `__tests__/background/blockingCoordinator.test.ts` |
| `AUD-030` | `S3` | `src/main.tsx`, `src/App.tsx`, `src/ui/components/ErrorBoundary.tsx` | Không có React `ErrorBoundary` (`getDerivedStateFromError` / `componentDidCatch`) bọc root `<App />` hoặc vùng nội dung; nếu component UI ném ngoại lệ render bất ngờ thì popup có nguy cơ trắng trang cho tới khi mở lại. | **Đã sửa ở `P8.13`** (`<ErrorBoundary scope="app">` bọc `<App />` tại `src/main.tsx`, `<ErrorBoundary scope="section">` bọc `<CivilizationScreen />` giữ nguyên `Header`/`Navbar`) | `__tests__/ui/sleepModeAndErrorBoundaryP813.test.ts` |
| `AUD-031` | `S1` | `src/core/timer/stopwatchSleep.ts`, `src/background/sessionCoordinator.ts`, `src/ui/services/extensionClient.ts`, `src/ui/components/TimerView.tsx`, `src/core/timer/timeCalculator.ts`, `src/core/visuals/skyClock.ts`, `src/ui/components/civilization/jobProjection.ts` | Phiên **Stopwatch** trước đây tính thưởng hoàn toàn theo wall-clock từ lúc Start tới Finish (chỉ trừ `PAUSED`), khiến máy ngủ `2h+` (`130m`) hoặc đồng hồ nhảy `+1 ngày` (`1,440m` → `3,600C / 10,800XP`) đều được cộng trọn vào Coins/XP/Quests/Civ (`P8.12` B4). Ngoài ra khi `finishStopwatch` kết thúc lúc đang `SLEEP_GAP`, `lastCheckpointAt` chưa đồng bộ về `now` dễ khiến `toQuestOutcomeDelta` cộng dư sau `accumulatedFocusMs`. | **Đã sửa ở `P8.13`** (dung sai `STOPWATCH_AWAY_TOLERANCE_MIN = 120` phút qua `chrome.alarms` heartbeat `1m` / ngưỡng `3m`; vượt `120m` tự `PAUSED` `SLEEP_GAP` tại `anchor + 120m`, gỡ DNR, đóng băng đồng hồ/skyClock/jobProjection, giữ `pauseCount`, đồng bộ `lastCheckpointAt`/`lastHeartbeatAt` khi finish, banner EN/VI Tiếp tục / Kết thúc ngay) | `__tests__/background/stopwatchSleepModeP813.test.ts`, `__tests__/background/clockJumpAndSleepB4P812.test.ts`, `__tests__/ui/sleepModeAndErrorBoundaryP813.test.ts` |
| `QA-001` | `S2` | `src/ui/components/civilization/{pathSprites.ts,pathBitmapRenderer.ts,PathBitmapCanvas.tsx}` | Khi mở tab Bản đồ, `PathBitmapCanvas` gọi `loadOptionalPathEraSheet` cố tải `assets/sprites/paths/path_{bronze,iron,classical,medieval,renaissance}_packed.png` chưa có tệp PNG thật trong `public/`/`dist/`, phát sinh ~350 `net::ERR_FILE_NOT_FOUND` và `console.error` lặp lại mỗi lần render. | **Đã sửa ở `P8.17`** (`hasAuthoredSheet: false` trên 5 hook chưa có sheet, bỏ qua tải mạng + giữ negative cache `failedEraSheets` & `console.warn` tối đa 1 lần khi thất bại thật + cổng kiểm tra asset `dist/`) | `__tests__/integration/spriteAssetsDistP817.test.ts` |
| `QA-002` | `S3` | `src/background/index.ts`, `src/background/tabUpdateWatcher.ts` | Khi storage chưa có profile (`fq_profiles` trống) mà `tabs.onUpdated` bắn sự kiện (trước lúc người chơi tạo/nạp profile), handler gọi `getActiveProfile()` trước khi kiểm tra trạng thái phiên khiến log lỗi `No profiles found in storage` (`NO_PROFILES_IN_STORAGE`). | **Đã sửa ở `P8.17`** (tách `createTabsUpdatedHandler`: kiểm `isWebsiteBlockingActive(session)` trước khi đọc profile, bắt `NO_PROFILES_IN_STORAGE` không throw và chỉ `console.warn` tối đa 1 lần mỗi vòng đời SW) | `__tests__/background/tabsWatcherP817.test.ts` |

---

## Phụ lục — Phạm vi và giới hạn (`P8.12` cập nhật `P8.17`)

### 1. Các vùng chưa rà hoặc chưa chạy trực tiếp trong kiểm toán Node
- **Hành vi trình duyệt Google Chrome MV3 thật:** Các luồng phụ thuộc engine Chromium (bộ lọc DNR thực của `chrome.declarativeNetRequest`, `chrome.offscreen` phát audio stream thật, `chrome.alarms` thức dậy sau sleep thật của hệ điều hành, đổi đồng hồ hệ điều hành, kích thước thật `400×600px` với DevTools) được kiểm qua checklist [`docs/QA_ERA_ADVANCE.md`](./QA_ERA_ADVANCE.md) (`Ca 1–39`; vòng QA tự động `P9.1` đã chạy `58` mục, `48 PASS / 0 FAIL / 2 BLOCKED / 8 NEEDS-OWNER`, các lỗi phát hiện đã vá ở `P8.17`).
- **Tương tác DOM React trên trình duyệt (E2E UI):** Bộ test `__tests__/ui/` trong `npm test` kiểm qua `renderToStaticMarkup` (SSR HTML), model/controller thuần và đối chiếu mã nguồn, kết hợp với vòng QA Playwright/Chromium bên ngoài (`P9.1`).
- **Tài nguyên mạng thật & `scripts/simulate*.ts` phụ:** `tracks.json` và file MP3 từ CDN `FocusQuest-LOFI-archive` kiểm bằng mock fetch & schema guard (`musicCatalog.ts`); nhánh bot `CASUAL_SUBOPTIMAL` ở `scripts/simulatePacing.ts:992` giữ nguyên như ghi nhận `docs/OPEN_ITEMS.md`.

### 2. Giới hạn của môi trường kiểm thử giả lập (mock vs Chrome thật)
- **Storage & Alarms:** `MemoryStorageAdapter` mô phỏng serialize JSON của `chrome.storage.local` nhưng không giới hạn dung lượng `QUOTA_BYTES` thật ngoại trừ các test cố ý inject lỗi quota; `chromeAlarmsAdapter` giả lập chỉ khớp logic tên/thời điểm do ta kiểm soát, không kiểm thử độ trễ alarm `>= 30s` khi Service Worker ngủ đông trong Chromium.
- **Tabs API & khác biệt quyền `manifest.json` (`Ca 24` — đã chuẩn hóa ở `P8.17`):** `public/manifest.json` chỉ khai báo `host_permissions: ["http://*/*", "https://*/*"]` và **không** khai báo quyền `"tabs"` (giữ nguyên `5` quyền tối thiểu để tránh cảnh báo nâng quyền Chrome Web Store). Trên Chromium thật, `tabs.onUpdated` / `tabs.query` chỉ nhận `tab.url` cho các trang `http://` và `https://`, còn `chrome://`, `file://`, hoặc top-level `data:` có `tab.url === undefined`. Vì vậy ở `P8.17`, `BlockingCoordinator` đã gỡ bỏ đoạn code chết từng thử chuyển hướng `data:` và chỉ xử lý chặt `http://` / `https://`.
- **Audio, Canvas & Layout:** `new Audio()` và `ResizeObserver` trong test chỉ chạy qua mock/controller (`offscreen.ts` test controller), chưa kiểm chứng độ trễ giải mã codec MP3 hay vẽ bitmap pixel trên GPU Chromium.

### 3. Đề xuất xử lý cho 6 mục `Chỉ báo cáo` ban đầu (`AUD-005`, `AUD-015`, `AUD-017`, `AUD-021`, `AUD-024`, `AUD-027`) + `AUD-030`
1. **`AUD-005` (`manifest.json` `web_accessible_resources` `assets/*`):** Hậu QA có thể cấu hình Rollup inline phần import `STORAGE_KEYS` vào riêng `dist/blocked.js` để thu hẹp `web_accessible_resources` chỉ còn `["blocked.html", "blocked.js"]`, chặn web ngoài thăm dò thư mục `assets/`.
2. **`AUD-015` (Allowlist `localhost`):** **Đã giải quyết ở `P8.12 (A1)`** — chấp nhận ngoại lệ đúng từ khóa `localhost` tại `validateAllowlistPattern`.
3. **`AUD-017` (`EraO4LaneCaps` dùng chung `buildTimeBuildingCap`):** Giữ nguyên cho Era 1–6 (đều bằng `0.25`); khi mở Era 7–11 nếu muốn trần giảm thời gian nâng cấp/mở đất khác với đặt mới thì bổ sung trường `upgradeTimeBuildingCap` & `expandTimeBuildingCap` vào `EraO4LaneCaps`.
4. **`AUD-021` (`dist/assets/popup-*.js` ~`1,013 kB` > `500 kB`):** Sau vòng QA có thể dùng `React.lazy` tách riêng `#sprites` (`SpriteGallery`) và bảng ma trận pixel Era 4–6 sang chunk động để hạ kích thước tải ban đầu của popup.
5. **`AUD-024` (`Escape` đóng đồng thời `SettingsModal` và `MusicPlayerSheet`):** Khi dọn UX hậu QA, thêm cờ `suppressEscape` cho `MusicPlayerSheet` khi `SettingsModal` đang mở phía trên (hoặc hợp nhất ngăn xếp modal về 1 `keydown` listener dùng chung).
6. **`AUD-027` (`src/types/index.ts` barrel chưa dùng):** Xóa tệp barrel ở đợt dọn mã hậu QA (rủi ro bằng 0).
7. **`AUD-030` (Thiếu React `ErrorBoundary`):** **Đã giải quyết ở `P8.13`** — bổ sung `src/ui/components/ErrorBoundary.tsx` (`scope="app"` bọc `<App />` ở `src/main.tsx` và `scope="section"` bọc `<CivilizationScreen />` ở `src/App.tsx`).

### 4. Bằng chứng kiểm tra chi tiết từng mục kỹ thuật
- **`public/manifest.json` (`46` dòng):**
  - `permissions` (`5` quyền): `storage` (`chromeStorageAdapter.ts`, `buildDraft.ts`, `useSkyClock.ts`, `extensionClient.ts`), `alarms` (`alarmsAdapter.ts`), `notifications` (`notificationsAdapter.ts`), `declarativeNetRequest` (`dnrAdapter.ts`), `offscreen` (`offscreenAdapter.ts`) → **`0` quyền thừa**; không xin `"tabs"`, không xin `"idle"`.
  - `host_permissions`: `["http://*/*", "https://*/*"]` (bắt buộc cho DNR `main_frame`, cập nhật tab `http/https`, và tải `tracks.json`/MP3 HTTPS).
  - `web_accessible_resources`: `["blocked.html", "blocked.js", "assets/*"]` cho `<all_urls>` (`AUD-005`).
  - `content_security_policy`: giữ nguyên mặc định MV3 nghiêm ngặt (không `'unsafe-eval'`, không `'unsafe-inline'`).
- **Rà soát `useEffect` cleanup & `ErrorBoundary` trên toàn `src/` (`27` tệp + `ErrorBoundary` đã đọc kiểm chứng):**
  - Đã kiểm: `src/main.tsx` *(đã bọc `<ErrorBoundary scope="app">` ở `P8.13`)*, `src/App.tsx` *(bọc `<ErrorBoundary scope="section">` quanh `<CivilizationScreen />` ở `P8.13`)*, `src/ui/components/ErrorBoundary.tsx`, `src/ui/components/TimerView.tsx`, `src/ui/components/FocusSceneArea.tsx`, `src/ui/components/StatsView.tsx`, `src/ui/components/quests/QuestView.tsx`, `src/ui/components/awards/{AwardsView,AwardDetailsModal}.tsx`, `src/ui/components/{Header,SettingsModal,RewardHelpModal,ProfileBottomSheet,MusicPlayerSheet}.tsx`, `src/ui/components/civilization/{MapGridView,CivilizationScreen,BuildingCatalogPanel,BuildingDetailsModal,ClearingChunkModal,EraAdvanceModal,MapLightingOverlay,PathBitmapCanvas,TerrainBitmapCanvas,useVillagerWander}.ts/.tsx`, `src/ui/hooks/useSkyClock.ts`, `src/ui/services/extensionClient.ts` (`previewAudio`), `src/dev/{DevGodModeMount,DevGodModePanel}.tsx`, `src/blocked/blocked.ts`, `src/offscreen/offscreen.ts`.
  - Kết quả: mọi `setInterval`, `setTimeout`, `requestAnimationFrame`, `ResizeObserver`, `window`/`document`/`BroadcastChannel` listener đều có teardown cleanup hoặc cờ unmount (`isMountedRef` / `active` / `cancelled`) — không phát hiện timer rò rỉ.
- **Kiểm kê cấu trúc toàn bộ `__tests__/` (`readFileSync` tĩnh/lai vs hành vi thuần, tổng `201` tệp sau `P8.13`):**
  - `__tests__/background/`: **`46`** tệp (`45` hành vi thuần, `1` lai hành vi + đọc file tĩnh, `0` tĩnh thuần).
  - `__tests__/core/`: **`59`** tệp (`49` hành vi thuần, `9` lai, `1` tĩnh thuần: `manifestLocales.test.ts`).
  - `__tests__/storage/`: **`20`** tệp (`20` hành vi thuần, `0` lai, `0` tĩnh thuần).
  - `__tests__/integration/`: **`3`** tệp (`1` hành vi thuần, `1` lai, `1` tĩnh thuần: `musicPackaging.test.ts`).
  - `__tests__/ui/`: **`73`** tệp (`42` hành vi thuần — model/SSR HTML/controller, `31` lai vừa chạy logic vừa đọc file kiểm tra props/CSS/A11y, `0` tĩnh thuần).
  - **Tổng:** **`201` tệp** (`157` hành vi thuần `78.1%`, `42` lai `20.9%`, `2` tĩnh thuần `1.0%`). Nhóm rủi ro cao (`background/`, `storage/`, `core/`) có `114 / 125` tệp (`91.2%`) thuần hành vi thực thi.
- **Kiểm tra `tsconfig.json`:**
  - Dùng `"target": "ES2022"`, `"moduleResolution": "bundler"`, `"isolatedModules": true`, `"allowJs": true`, `"skipLibCheck": true`, `"noEmit": true`.
  - **`"strict"` chưa bật** (`strictNullChecks`, `noImplicitAny`, `strictFunctionTypes`, `noUncheckedIndexedAccess` đều chưa kích hoạt; không bật `--noUnusedLocals` / `--noUnusedParameters`), nên các lỗi null/undefined tiềm ẩn cần tiếp tục phòng vệ bằng runtime validation và unit tests.


