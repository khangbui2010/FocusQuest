# Focus Quest — Technical Architecture Specification (Manifest V3)

**Version:** 1.40.0  
**Status:** MV3 Background, Offscreen LOFI Streaming, Civilization Engine (**P8.11** Kiểm toán toàn repo & gia cố bảo mật `senderGuard` / URL IDN-IPv6 / SW lifecycle & rollback / kinh tế & 1.800 fuzz / Era 6 villager entry-exit / React action-lock & `Escape` / Offscreen `AbortError` / timezone `getLocalDateKey`, **P8.10** Dọn gọn Header 2 hàng / `eraAccent` / số đầy đủ / bỏ gợi ý Casual / đọc `attribution` nhiều dòng / tên Classical La Mã, **P8.8 `ART-7`** `12` sprite Classical Hy–La Stardew V2, **P8.9** Credits trong `SettingsModal` & gọn hóa `MusicPlayerSheet`, **P6.12** vòng đời dân tách buff vs Elder gắn Dwelling + `crew = 1` + `BASE_VILLAGER_CAPACITY = 1` + Luật B.3 + retune Era 5–10, **P6.11 `PACE-2b`** nhịp 11 Era & `ELECTRIC`, **P7.6 `ERA-5c-3`** Era 6 `RENAISSANCE` `16` dòng / `30` nhà / `148` ô / `+800%`, **P7.8a `SHOP-1`** Shop/Inventory & hoàn tiền Era Advance, **P7.8b / FIX / FIX2 `BUILD-BAR`** nút `Xây dựng (N)`, `HorizontalBuildBar`, `fq_build_draft`, khóa Pan & cổng dân đặt ghost, **P7.9 + P7.9d `RAIL-CODE`** Đường kiểu ray `8px` nối theo nét kéo `conn`/`blocked` / `PathBitmapCanvas` `64×64` + `Cắt/Nối`, **P8.1b `VIS-1b`** Ngày Đêm `HH:MM` hợp `popup ∪ phiên`, **P8.5–P8.8** Sprite nhô lên `OVERFLOW`, `BUILDING_PALETTE_V2` (`82` màu), Y-sort & sprite Stardew Stone/Bronze/Iron/Classical `35/35`, **P4.x `FOCUS-PRESET-1`** bỏ Focus Preset, [Production **`ERA_ADVANCE_ENABLED = false`** Default OFF, QA Opt-In via `VITE_ERA_ADVANCE=true`]), Storage Schema **`v14`** (`v14_p612LifecycleSchema`, `fq_civilization: v9`), Quest Pool (`v5`), & Tiered Awards (`v7`, `24` thành tựu)  
**Target Platform:** Google Chrome Extension (Manifest V3, Chrome >= 116)  
**Language & Stack:** TypeScript, React 19 (Popup & Blocked UI), Tailwind CSS 4, Chrome Extension APIs (`declarativeNetRequest`, `alarms`, `notifications`, `offscreen`, `storage`, `runtime`, `action`, `i18n`)  

---

## 1. Executive Summary & Design Principles

Focus Quest là một Chrome Extension Manifest V3 kết hợp công cụ năng suất nghiêm ngặt và hệ thống game hóa tiến trình. Trong môi trường Manifest V3, **Service Worker là ephemeral (phù du - bị hủy/suspend khi không hoạt động sau ~30 giây)**. 

### Nguyên tắc Bắt buộc:
1. **Background Service Worker là Single Source of Truth:**
   - Mọi thao tác làm thay đổi trạng thái phiên (`START`, `PAUSE`, `RESUME`, `GIVE_UP`, `FINISH`) và trao thưởng tiền tệ/XP **bắt buộc** phải được điều phối tập trung qua Background Service Worker (`SessionCoordinator`).
   - Popup, side panel hoặc bất kỳ UI context nào tuyệt đối không được tự ý ghi đè trạng thái hay tự cộng Coins/XP. UI chỉ gửi Message Command và render State phản ánh từ Storage.
2. **State Hydration from Wall-Clock Timestamps:**
   - Không bao giờ dựa vào biến trong RAM hoặc vòng lặp `setInterval`. Mọi tính toán thời gian dựa trên `TimeCalculator` với mốc thời gian thực (`startedAt`, `totalPauseMs`, `currentPauseStartedAt`) được lưu bền vững trong `chrome.storage.local`.
   - Chrome Alarms chỉ là cơ chế đánh thức (wake-up signal); khi alarm kích hoạt, hệ thống luôn đọc lại timestamp thực tế để tính toán trạng thái.
3. **Idempotent Operations & Double-Action Protection:**
   - Cờ `rewardProcessed: true` và `notificationSent: true` được ghi bền vững ngay trong transaction đầu tiên để ngăn chặn việc trao thưởng trùng hoặc gửi thông báo lặp lại khi có retry hay restart.
4. **Resilient Allowlist Blocking:**
   - Sử dụng `chrome.declarativeNetRequest` để chuyển hướng điều hướng `main_frame` ngoài allowlist về trang nội bộ `/blocked.html`.
   - Khi phiên `IDLE`, `COMPLETED`, `ABANDONED`, hoặc `INTERRUPTED`, dynamic rules được xóa sạch 100%.

---

## 2. Chrome Extension Manifest & Permissions Model

File cấu hình Manifest V3 (`public/manifest.json`):
```json
{
  "manifest_version": 3,
  "name": "__MSG_extName__",
  "version": "1.0.0",
  "minimum_chrome_version": "116",
  "default_locale": "en",
  "description": "__MSG_extDescription__",
  "permissions": [
    "storage",
    "alarms",
    "notifications",
    "declarativeNetRequest",
    "offscreen"
  ],
  "host_permissions": [
    "http://*/*",
    "https://*/*"
  ],
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "action": {
    "default_popup": "index.html",
    "default_title": "__MSG_extName__"
  },
  "web_accessible_resources": [
    {
      "resources": ["blocked.html", "blocked.js", "assets/*"],
      "matches": ["<all_urls>"]
    }
  ]
}
```
*Ghi chú:* Vite đóng gói **4 entrypoint** (`index.html` → popup, `src/background/index.ts` → `dist/background.js`, `src/blocked/blocked.ts` → `dist/blocked.js`, `public/offscreen.html` + `src/offscreen/offscreen.ts` → `dist/offscreen.js` không có inline script theo CSP MV3) cùng thư mục `public/_locales/{en,vi}/messages.json`.

### Phân tích và Biện minh Quyền (Permissions Justification):
- `"storage"`: Lưu trữ bền vững dữ liệu session, profiles, ví kinh tế, thống kê ngày, trạng thái nhạc và cache danh mục bài hát trên máy người dùng.
- `"alarms"`: Đánh thức Service Worker khi Countdown chạm đích (`FQ_ALARM_COUNTDOWN_FINISH`) hoặc khi Pause chạm mốc 5 phút (`FQ_ALARM_PAUSE_AUTO_RESUME`).
- `"notifications"`: Phát Chrome Notification hệ thống khi hoàn thành phiên Countdown, Stopwatch (>= 5m), Pomodoro hoặc chuyển pha. (Hiệu ứng âm thanh chuông chuyển phase được thực hiện riêng bằng Web Audio API trong `soundEffects.ts` khi Popup mở).
- `"declarativeNetRequest"`: Chặn hoặc chuyển hướng các điều hướng `main_frame` không nằm trong Allowlist ở cấp độ network của trình duyệt.
- `"offscreen"`: Tạo Offscreen Document ẩn với reason `['AUDIO_PLAYBACK']` (Chrome >= 116 để hỗ trợ `chrome.runtime.getContexts`) nhằm duy trì phát nhạc nền `<audio>` liên tục ngay cả khi Popup đóng.
- `"host_permissions": ["http://*/*", "https://*/*"]`: Đã tồn tại sẵn cho `declarativeNetRequest` `redirect` sang `blocked.html`. **Không thêm bất kỳ `host_permissions` mới nào cho LOFI-1.** Việc tải `tracks.json` từ GitHub Pages chỉ thực hiện HTTPS `fetch()` tới CDN công khai hỗ trợ CORS.

---

## 3. Kiến trúc Background Service Worker & Message Protocol

```
┌────────────────────────────────────────────────────────────────────────┐
│                              UI CONTEXT                                │
│                     Popup / Blocked Page / Options                     │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ chrome.runtime.sendMessage(msg)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      BACKGROUND SERVICE WORKER                         │
│                                                                        │
│   ┌──────────────────────────────────────────────────────────────┐     │
│   │ MessageHandler (Validation, Routing, Standard Response)      │     │
│   └───────────────┬──────────────────────────────┬───────────────┘     │
│                   │                              │                     │
│                   ▼                              ▼                     │
│   ┌─────────────────────────────┐  ┌─────────────────────────────┐     │
│   │ SessionCoordinator         │  │ ProfileManager / QuestCoord.│     │
│   │ - startSession / pause/res.│  │ - Profile CRUD & allowlist  │     │
│   │ - completeCountdown        │  │ - getQuestState (rollover)  │     │
│   │ - finishStopwatch          │  │ - claimQuestReward (atomic) │     │
│   │ - giveUpCountdown          │  └──────────────┬──────────────┘     │
│   │ - recoverSession (startup) │                 │                    │
│   └──────┬──────────────┬──────┘                 │                    │
│          │              │                        │                    │
│          ▼              ▼                        ▼                    │
│   ┌─────────────┐ ┌─────────────┐ ┌──────────────────────────────┐     │
│   │ Alarms      │ │ Notify      │ │ BlockingCoordinator (DNR)    │     │
│   │ Adapter     │ │ Adapter     │ │ - applyAllowlistRules        │     │
│   └─────────────┘ └─────────────┘ │ - clearBlockingRules         │     │
│                                   │ - reconcile                  │     │
│                                   └───────────────┬──────────────┘     │
│                                                   │                    │
│   ┌───────────────────────────────────────────────┴──────────────┐     │
│   │ StorageManager & Mutex (chrome.storage.local)                │     │
│   │ - Atomic batch: Session, Economy, Daily Stats, Quests, Civ   │     │
│   └──────────────────────────────────────────────────────────────┘     │
└────────────────────────────────────────────────────────────────────────┘
```

### 3.1. Message Protocol Contract (`src/types/messages.ts`)
Tất cả các tin nhắn đều có payload và response có cấu trúc chuẩn:
```typescript
export interface MessageResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorCode?: string;
  errorParams?: ErrorParams;
}
```
Các action được hỗ trợ:
- Session & Pomodoro: `GET_SESSION_STATE`, `START_SESSION`, `PAUSE_SESSION`, `RESUME_SESSION`, `GIVE_UP_SESSION`, `FINISH_STOPWATCH`, `SKIP_POMODORO_BREAK`, `ADVANCE_POMODORO_STAGE`, `RESET_SESSION`, `HEARTBEAT`.
- Profiles: `GET_PROFILES`, `GET_ACTIVE_PROFILE`, `SWITCH_PROFILE`, `CREATE_PROFILE`, `RENAME_PROFILE`, `DELETE_PROFILE`, `ADD_DOMAIN`, `REMOVE_DOMAIN`.
- Economy & Stats: `GET_ECONOMY`, `GET_DAILY_STATS`.
- Civilization, Quests & Awards (Storage Schema **`v14`**, `CURRENT_SCHEMA_VERSION = 14`): `fq_civilization` dùng `schemaVersion = 9` (`CURRENT_CIVILIZATION_SCHEMA_VERSION = 9`, lưới `8×8` / chunk `4×4` mở rộng theo `origin`, `Level >= k + 2`, nâng cấp qua `v8_unifiedBuildingsSchema.ts` → `v9_eraLifecycleSchema.ts` → `v10_unifiedVillagersSchema.ts` → `v11_shopInventoryAndPathsSchema.ts` → `v12_pathEraStyleSchema.ts` → `v13_pathRailConnSchema.ts` → **`v14_p612LifecycleSchema.ts`**), lưu **`elderTriggeredEras?: Partial<Record<CivilizationEra, boolean>>`**, **`buffExpiresAtFocusMinutes?: number | null`** trên từng `Villager` + `founderBuffExpiresAtFocusMinutes?` / `founderGraceStartedAtFocusMinutes?`, `inventory?: readonly InventoryItemStack[]` (chứa `paidUnitCoins[]` + `unitEras[]` FIFO), `paths?: readonly PathTileRecord[]` (kèm `era` lúc mua, `paidCoins`, **`conn` 4-bit tường minh & `blocked?` 4-bit**), `processedClientTxIds?: readonly string[]` (tối đa `20` ID chống lặp), và `fq_build_draft` (`STORAGE_KEYS.BUILD_DRAFT`, gồm `ghosts[]`, `draftPaths[]` có `conn`/`blocked?`, `pathUndoStack[]`); giữ nguyên `villagers[]` hợp nhất, `retiredVillagers[]`, `recruitedHistory`, `jobs[]`, `founderRole`, `founderRetired`; `fq_quests` dùng `CURRENT_QUEST_STATE_VERSION = 2` (`v5_questPoolSchema.ts`); `fq_awards` dùng `CURRENT_AWARDS_STATE_VERSION = 1` (`v7_awardsSchema.ts`).
  - **16 Dòng Công trình Thống nhất, Shop/Kho (`inventoryAndShop.ts`), Đặt mới Theo Era (`startLevel`), Band đa Era & Khung `11` Era (`ERA-3a` → `P6.11` / `P7.8a` / `P7.6` / `P6.12` — `buildingTypes.ts`, `buildingCatalog.ts`, `jobs.ts`, `buildingUpgrade.ts`, `civilizationBonusHelper.ts`, `eraRules.ts`, `formatters.ts`):**
    - `buildingTypes.ts` định nghĩa đủ `11` Era canonical (`CIVILIZATION_ERAS`: `STONE_AGE` .. `INTERPLANETARY`, đổi `EARLY_MODERN` → **`ELECTRIC`** kèm fallback chuẩn hóa save cũ ở `v10`/`eraRules`), hỗ trợ dãy bề rộng `[5,5,5,7,8,9,11,12,14,16,18]` (cộng dồn tới cấp `110`) và hậu tố `'T'` trong `formatters.ts`. `buildingCatalog.ts` quản lý **`16` dòng công trình** (mở Band 6 cho `14` dòng cũ + `line_printing_press` `2×2` & `line_observatory` `3×3`, đã hạ `unlockRequirements` theo `P6.11 / PACE-2b` và giữ nghiêm `FOCUS-PRESET-1` không tạo `focus_preset_*`), khởi tạo đặt mới tại `startLevel = band.minLevel`, thu tổng phí `Lv.1..startLevel` và `75%` tổng thời gian cộng dồn, áp dụng trần **`360m` / `480m`** từ Era 4 (`CLASSICAL`).
    - **Cửa hàng → Kho (`inventory[]`), Đường kiểu "ray" `conn`/`blocked` (`P7.9 + P7.9d`) & Hoàn tiền 100% khi `ADVANCE_ERA` (`inventoryAndShop.ts`, `pathPricing.ts`, `pathRules.ts`, `civilizationCoordinator.ts`):** `PURCHASE_BUILDINGS` kiểm tra giới hạn `placed + inventory` (với `'path'` mở từ `BRONZE_AGE`, giá Era 2–6 `2/4/6/8/10C`, tối đa `200` ô/lần), tính giá giảm giá theo từng đơn vị (`paidUnitCoins[]` + `unitEras[]`), khóa `expectedEra` & chống bấm đúp `clientTxId`; `CONFIRM_PLACEMENTS` kiểm tra toàn bộ `placements[]` & `paths[]` nguyên tử all-or-nothing theo `FIFO`, hợp nhất đối xứng `conn`/`blocked` với ô Đường cũ kề cạnh (`reconcileRailAdjacencyOnCommit`), nhà đè lên đường hoặc `REMOVE_PATHS` dọn bit `conn`/`blocked` ở hàng xóm (`clearNeighborRailBits`) và trả đường về Kho giữ nguyên `paidCoins`/`era` với **`0` Coin hoàn ví**; **`UPDATE_PATH_CONNECTIONS`** cập nhật cặp cạnh `placed ↔ placed` nguyên tử dưới `StorageMutex` + `clientTxId`; khi `ADVANCE_ERA` thành công, mọi công trình và ô Đường chưa đặt còn trong Kho được **hoàn 100% đúng số `paidUnitCoins`** vào ví người chơi, trong khi Đường đã đặt giữ nguyên `PathTileRecord.era`, `conn`, `blocked`.
    - **Hàng đợi Việc Xây dựng Động (`4→14` slot) & `12` Làn `O4`:** `getEffectiveMaxActiveJobs` đọc tổng `ACTIVE_JOB_SLOTS` từ `line_council` đã hoàn tất (`4 → 5 → 6 → 7 → 8 → 9` ở Era 1–6, chuẩn bị trần `14`), phối hợp `StorageManager.commitSessionOutcomeInternal`; giữ nghiêm sàn **`MIN_CONSTRUCTION_DURATION_SECONDS = 60s`** (trừ `line_hearth` `place = 0s` và `path` `0s` tức thì).
    - **Chuyển Era data-driven (`ERA_CONFIG_TABLE`) & Rào `implemented` (`PACE-2b` → `P7.6` → `P6.12` — `eraRules.ts`):** `ERA_ADVANCE_FEE_DATA` áp dụng bộ cổng `10` chặng đã retune ở `P6.12` (`S→B 1,550C+420m`, `B→I 4,700C+1,140m`, `I→C 10,400C+2,340m`, `C→M 18,500C+4,200m`, `M→R 32,000C+6,780m`, `R→Ind 58,000C+10,200m`, `Ind→Ele 92,500C+14,820m`, `Ele→Mod 143,000C+20,640m`, `Mod→Fut 218,000C+27,720m`, `Fut→Int 327,000C+36,420m`), cờ `implemented: true` cho Era 1–6 (`STONE_AGE..RENAISSANCE`, Era 7–11 `false` → chặn `ERA_TARGET_INVALID`), `ERA_ADVANCE_ENABLED = false` mặc định qua `__FQ_ERA_ADVANCE_ENABLED__`.
    - **Vòng đời Dân làng Gắn Dwelling (`P6.12`), `crew = 1`, `BASE_VILLAGER_CAPACITY = 1` & Hoàn tiền 50%/100% (`villager.ts`, `eraRules.ts`, `jobs.ts`, `civilizationCoordinator.ts`):** Toàn bộ dân dùng chung `villagers[]` mang `era`. **`line_dwelling` yêu cầu `DWELLING_CREW_REQUIRED = 1`** khi đặt mới và ở mọi cấp nâng (`Lv.1–39`); kết hợp **`BASE_VILLAGER_CAPACITY = 1`** độc lập với Dwelling để tài khoản `0` dân luôn tuyển được `1` dân Era hiện tại làm thợ chống softlock. Khi `ADVANCE_ERA`, buff của dân Era trước suy giảm theo lịch so le `STAGGERED_240_420` (`buffExpiresAtFocusMinutes`, Founder cuối), trong khi lứa liền kề trước giữ tư cách `crew` tới khi `line_dwelling` chạm `minLevel` Era mới (`triggerDwellingElderTransitionIfReady`, đánh dấu `elderTriggeredEras[era] = true`) mới chuyển sang **Elder Quarters** (`240..420m`, Founder cuối); chuyển tiếp liên tiếp khi chưa xong Dwelling kích hoạt **Luật B.3** (đẩy thẳng thế hệ `<= targetEraIdx - 2` sang Elder & siết timer Elder đang chạy `min(existing, now + min(180, grace))`). Phá công trình hoàn `50%` thực chi, hủy job hoàn `100%`/`50%`.
    - **Lưu ý khi đổi catalog/schema (`R1`) & Dự phòng dữ liệu lỗi (`R2`):** `MigrationRunner.runMigrations()` chạy **trước** `sanitizeCivilizationState` / `validateCivilizationState`; dữ liệu `fq_civilization` hỏng được sao lưu vào `STORAGE_KEYS.CIVILIZATION_BACKUP` trước khi reset an toàn.
  - **Quest Pool 3 Khe & Quyết toán Quest nguyên tử (`questCatalog.ts`, `questEngine.ts`, `StorageManager.commitSessionOutcomeInternal`):** Pool `19` nhiệm vụ theo `3` khe/kỳ (`Daily` cap `40C·100XP`, `Weekly` cap `150C·370XP`), ghi đồng thời với Economy/DailyStats/Civ dưới `StorageMutex`.
  - **`QuestCoordinator` & `AwardsCoordinator`:** `GET_QUEST_STATE` / `CLAIM_QUEST_REWARD` không ghi vào `fq_daily_stats`; `ALL_AWARDS_CATALOG` có `24` thành tựu (`13` Stone + `5` Iron + `2` Classical + `2` Medieval + `2` Renaissance, `0` Coins/`0` XP).
  - Messages: `GET_CIVILIZATION_STATE`, `PLACE_BUILDING`, **`PURCHASE_BUILDINGS`**, **`CONFIRM_PLACEMENTS`**, **`REMOVE_PATHS`**, **`UPDATE_PATH_CONNECTIONS`**, `REMOVE_BUILDING`, `UPGRADE_BUILDING`, **`UPGRADE_BUILDING_TO_LEVEL`**, `EXPAND_LAND`, `RECRUIT_VILLAGER`, `CANCEL_CONSTRUCTION_JOB`, `SELECT_FOUNDER`, `GET_ERA_ADVANCE_STATUS`, `ADVANCE_ERA`, `GET_QUEST_STATE`, `CLAIM_QUEST_REWARD`, `GET_AWARDS_STATE`, `MARK_AWARDS_SEEN`.
- Preferences: `SET_LANGUAGE`, `SET_CHIME_ENABLED`, `SET_MUSIC_PLAYER_EXPANDED` *(đã bỏ `SET_SKY_MODE` ở `P8.1b`)*.
- Focus Music Player: `MUSIC_GET_STATE`, `MUSIC_GET_CATALOG`, `MUSIC_REFRESH_CATALOG`, `MUSIC_PLAY_TRACK`, `MUSIC_PAUSE`, `MUSIC_RESUME`, `MUSIC_STOP`, `MUSIC_NEXT`, `MUSIC_PREVIOUS`, `MUSIC_SEEK`, `MUSIC_SET_VOLUME`, `MUSIC_SET_SHUFFLE`, `MUSIC_SET_REPEAT`.
- SW ↔ Offscreen Document (lọc bằng `target: 'offscreen' | 'background'`): `MUSIC_PLAY`, `MUSIC_PAUSE`, `MUSIC_STOP`, `MUSIC_SEEK`, `MUSIC_SET_VOLUME`, `MUSIC_GET_STATUS` ↔ `MUSIC_POSITION`, `MUSIC_ENDED`, `MUSIC_ERROR`.
- **Lỗi có cấu trúc & Bản địa hóa (`src/types/errors.ts`, `src/i18n/errorTranslator.ts`):** Các coordinator và `MessageHandler` ném/trả `AppError` kèm **`166`** `ErrorCode` chuẩn hóa + `errorParams` (gồm nhóm Shop/Inventory `CIV_INVALID_PURCHASE_PAYLOAD`..`CIV_INVALID_CLIENT_TX_ID`, nhóm Đường `CIV_PATH_ERA_LOCKED`, `CIV_INVALID_REMOVE_PATHS_PAYLOAD`, `CIV_NO_PATHS_AT_COORDS`, **`CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD`**, và `CIV_UPGRADE_TARGET_EXCEEDS_MAX`). `localizeErrorMessage` dịch đủ **`166`** mã trong EN/VI.
- **Thông báo & Hiển thị (`src/background/notificationFormatter.ts`, `src/core/reward/rewardPreview.ts`):** Chrome Notifications chạy qua `formatSessionNotificationContent`; `getSessionRewardPreview` dùng chung cho UI tổng kết/dự kiến (riêng `getDurationEfficiencyHint` chỉ còn ở lõi/test và đã được gỡ khỏi `TimerView` / `RewardHelpModal` trong `P8.10`, đồng bộ với việc đã bỏ `bestUnlockedPreset*` trong `FOCUS-PRESET-1`).

### 3.2. Idempotent Reward Processing & Session Persistence
1. **Idempotency Guard:**
   - Khi phiên hoàn thành (`completeCountdown` hoặc `finishStopwatch`), hệ thống kiểm tra cờ `rewardProcessed`.
   - Nếu `rewardProcessed === true`, hàm trả về session hiện tại ngay lập tức, không cộng thêm tiền vào `economy` và không tăng số đếm trong `dailyStats`.
2. **Khôi phục Phiên khi Khởi động lại (Recovery Mechanism):**
   - Khi Service Worker khởi động (`chrome.runtime.onStartup` hoặc script evaluation), `sessionCoordinator.recoverSession()` được gọi tự động:
     - Nếu Countdown đang `RUNNING` và thời gian hiện tại đã vượt quá thời điểm kết thúc mục tiêu (do máy tính sleep hoặc worker suspend): tự động gọi `completeCountdown()` để chốt thưởng và dọn dẹp.
     - Nếu Countdown đang `RUNNING` và chưa hết giờ: tái tạo `COUNTDOWN_FINISH_ALARM` với thời gian còn lại chính xác, kích hoạt lại DNR rules.
     - Nếu đang `PAUSED`: nếu thời gian pause đã vượt quá 5 phút -> tự động kích hoạt `resumeSession(true)` (auto-resume); nếu chưa quá 5 phút -> đặt lại alarm `PAUSE_AUTO_RESUME` cho khoảng thời gian còn lại.
     - Nếu phiên ở trạng thái kết thúc (`COMPLETED`, `ABANDONED`, `INTERRUPTED`): dọn sạch DNR rules và badge để không chặn web nhầm.

---

## 4. DeclarativeNetRequest (DNR) Blocking Coordinator & Blocked-Tab Auto-Return (P10.1)

### 4.1. Quy tắc Sinh Dynamic Rules & Định dạng `?u=`
- **Rule ID cơ sở:** `FOCUS_BLOCK_RULE_BASE_ID = 20000`, `priority: 1`, `resourceTypes: ['main_frame']`.
- **Excluded Domains:** Trích xuất từ `activeProfile.allowedDomains`. Ví dụ `['wikipedia.org', '*.github.com']` -> `excludedRequestDomains: ['wikipedia.org', 'github.com']`. Allowlist rỗng (`allowedDomains: []`) chặn toàn bộ web bên ngoài (`excludedRequestDomains: undefined`).
- **Chế độ mặc định (`regex_substitution`):** Khi có `extensionId` và `useRegexSubstitution !== false`, sinh rule dùng `regexFilter: '^https?://.+$'` (không kèm `urlFilter`) và `redirect.regexSubstitution: 'chrome-extension://<extensionId>/blocked.html?u=\\0'` để giữ nguyên URL gốc ngay trong URL của tab bị chặn (**0 ghi storage, 0 permission mới**).
- **Dự phòng tự động (`extension_path`):** Nếu `updateDynamicRules` ném lỗi với `regexSubstitution`, `BlockingCoordinator` lập tức thử lại với rule cũ (`urlFilter: '|http*'`, `redirect.extensionPath: '/blocked.html'`) và ghi nhận `redirectMode: 'extension_path'` (không crash, các tab được JS chuyển hướng bởi `redirectAlreadyOpenBlockedTabs`/`handleTabUpdate` vẫn mang `?u=`).
- **Định dạng & an toàn URL (`src/core/blocking/blockedReturn.ts`):**
  - `buildBlockedPageUrl(extensionId, originalUrl)` nối nguyên văn `?u=<originalUrl>` (bỏ `?u=` nếu URL không hợp lệ hoặc dài `> 8192` ký tự).
  - `parseBlockedReturnUrl(href, extensionId)` cắt mọi thứ sau `?u=` **đầu tiên** (không dùng `URLSearchParams` để bảo toàn `?`, `&`, `#fragment`, `%`), kiểm soát chặt chỉ chấp nhận `http:`/`https:`, có hostname, không ký tự điều khiển/khoảng trắng biên, dài `<= 8192`, không lồng `blocked.html` và trả về `new URL(...).href`.
  - Trang `public/blocked.html` (`src/blocked/blocked.ts`) chỉ hiển thị `hostname` (qua `textContent`) dưới huy hiệu trạng thái; tuyệt đối không hiển thị đường dẫn/query và không tự điều hướng.

### 4.2. Thứ tự Tắt Chặn & Khôi Phục Tab (`restoreBlockedTabs`)
- Khi `isWebsiteBlockingActive(session) === false` (`COMPLETED`, `ABANDONED`, `INTERRUPTED`, `IDLE`, `PAUSED`, Pomodoro `BREAK`, hoặc khởi động lại khi không còn phiên), `BlockingCoordinator.syncBlocking(false, null)` thực hiện nghiêm ngặt:
  1. **`clearBlockingRules(version)` trước** để gỡ sạch DNR rule, đảm bảo tab vừa khôi phục không bị chặn lại.
  2. Kiểm tra lại `intentVersion` vẫn hiện hành và `!desiredBlocking`, sau đó mới chạy **`restoreBlockedTabs(version)`**.
- `restoreBlockedTabs` chỉ tác động lên tab đang ở đúng `chrome-extension://<extensionId>/blocked.html?u=...`, bỏ qua (`skipped++`) các tab thiếu hoặc hỏng `?u=` (không gọi `tabs.update`), giãn cách `RESTORE_STAGGER_MS = 120ms`, giới hạn `MAX_RESTORE_TABS_PER_PASS = 50` tab/lượt, bắt lỗi từng tab (`failed++`) để không làm dừng cả lượt, dừng ngay giữa lượt nếu có intent chặn mới, và chỉ cập nhật `lastRestore`/`lastRestoreAt` khi có ít nhất 1 tab `restored | skipped | failed`.
- Chẩn đoán (`GET_BLOCKING_DIAGNOSTICS` → `errorRingBuffer.ts`) chỉ xuất enum và số đếm (`redirectMode`, `lastRestore: restored/skipped/failed`, `lastRestoreAt`), tuyệt đối không chứa URL hay hostname.

### 4.3. Ranh giới & Giới hạn Kỹ thuật (DNR Boundaries & §2.6 Known Limitations)
1. **Các trang bảo vệ của Chrome:** Chrome tuyệt đối cấm extension can thiệp vào `chrome://*`, `chrome-extension://*`, `about:*` và Chrome Web Store (`chromewebstore.google.com`).
2. **Sub-resources & LOFI Streaming Non-Interference:** Cơ chế chặn chỉ áp dụng nghiêm ngặt cho `resourceTypes: ['main_frame']` (chỉ chặn điều hướng tab). Yêu cầu `fetch(LOFI_CATALOG_URL)` từ Background Service Worker và luồng `<audio>` HTTPS từ Offscreen Document thuộc `xmlhttprequest`/`media` trong context extension (`chrome-extension://*`), hoàn toàn **không bao giờ bị DNR chặn** ngay cả khi Allowlist của người dùng đang rỗng (`allowedDomains: []`).
3. **Giới hạn đã biết (Known Limitations):**
   - Không có quyền `tabs`/`history`, các tab `POST` form hoặc trạng thái SPA trong bộ nhớ khi quay lại sẽ tải lại như `GET` mới tới URL đã lưu.
   - URL dài hơn `8192` ký tự sẽ bị cắt bỏ `?u=` và ở lại `blocked.html` (đếm vào `skipped`).
   - Giới hạn khôi phục tối đa `50` tab mỗi lượt; nếu Chrome thật từ chối `regexSubstitution` khi chuyển hướng trực tiếp ở tầng network, hệ thống tự hạ về `extension_path` (xem `docs/QA_BLOCKED_TAB_RETURN.md` Ca 1 để xác minh trên Chrome for Testing).
   - Các tab `blocked.html` mở trước khi cập nhật lên P10.1 (không có `?u=`) sẽ giữ nguyên và không tự điều hướng.

---

## 5. Chrome Alarms & Notifications Boundary

1. **Alarms:**
   - Chrome Alarms có độ trễ nhỏ (không cam kết chính xác đến từng mili-giây, thông thường sai số từ 1–10 giây tùy tải của hệ điều hành). Do đó, khi Alarm kích hoạt, hệ thống luôn lấy `Date.now()` và chạy qua `TimeCalculator` để tính toán chính xác, không dùng Alarm làm thước đo thời gian có thẩm quyền.
2. **Notifications:**
   - Sử dụng cho thông báo hoàn thành Countdown / Stopwatch (>= 5m) / Pomodoro, chuyển sang giờ nghỉ (Short / Long Break), và hết giờ nghỉ quay lại pha Focus.
   - `SessionCoordinator` đọc `settings.language` từ storage (`resolveLocale`) và gọi `translate(...)` để phát thông báo song ngữ EN/VI nhất quán.
   - Bọc trong try/catch an toàn; nếu người dùng tắt quyền thông báo hoặc bật Do Not Disturb, lỗi notification chỉ được ghi log và **không làm gián đoạn** giao dịch trao thưởng trong storage.
   - Cờ `notificationSent: true` đảm bảo notification hoàn thành chỉ được bắn đúng một lần duy nhất cho mỗi session ID.

---

## 6. Giao diện Popup, Cảnh quan UI, Quests & Stats (Stages B–E, UX-5 & 5c)
- **Điều hướng Popup 400×600px:** `Navbar.tsx` dùng 5 tab đáy (`Quests | Focus | Map | Awards | Stats`), mặc định mở `map` (`CivilizationScreen`), hỗ trợ huy hiệu phần thưởng chưa nhận (`quest-unclaimed-badge` ẩn khi `0`, `1..9`, `9+` khi `>=10`) trên tab `Quests`, và đóng/mở `ProfileBottomSheet`, `RewardHelpModal`, `MusicPlayerSheet` và `SpriteGallery` (`#sprites` chỉ ở Web Preview).
- **Tab Quests, Stats & Stage 6–7 Polish (Giai đoạn 5c + 6–7):**
  - `src/ui/components/quests/QuestView.tsx` + `src/ui/utils/questFormatting.ts`: đọc động bộ nhiệm vụ đang hiệu lực (`getActiveQuestDefinitions`) và cap bất biến từ `questCatalog.ts`, hiển thị nhãn khe `quests.slot.*`, nhãn `Hard`/`Khó` cho nhiệm vụ vượt mức `1×60m`, 4 trạng thái thẻ (`IN_PROGRESS`, `READY`, `CLAIMED`, `EXPIRED`), đếm ngược `New quests in {time}` / `Nhiệm vụ mới sau {time}` auto-refetch 1 lần khi chạm `0`, **không có nút reroll**, khóa chống bấm đúp khi gọi `CLAIM_QUEST_REWARD`, thẻ Quest Streak (0 Coin thụ động), và thông báo lỗi bản địa hóa qua `errorTranslator.ts`.
  - `src/ui/components/StatsView.tsx` + `src/ui/utils/statsPeriod.ts` + `src/ui/utils/focusStatUnlock.ts` + `src/core/stats/classicalConsistency.ts` + `src/core/stats/medievalRoi.ts`: nâng cấp 3 chế độ `Day | Month | Year` trên nền `statsAggregator.ts` & `StatsBarChart.tsx`, kèm thẻ `Focus Streak` (`stone_age_elder_hut`), `Era Focus Productivity` (`bronze_scribe_hall`), `Iron Focus Mastery` (`iron_chronicle_archive`), `Classical Focus Consistency` 28 ngày (`line_academy`), và **`Medieval Rolling 4-Week ROI & Era Contributions` (`line_keep` — `stats-medieval-roi-card`, `stats-medieval-roi-weeks`, `stats-medieval-roi-era-contribs`, `ERA-5c-2`)**.
  - `src/ui/components/awards/{AwardsView,AwardDetailsModal,AwardIcon,awardFormatting}.tsx` (**`Milestone 5D-2`**, **`5G`**, **`5C-3`**, **`ERA-5c-1`**, **`ERA-5c-2`**, **`P7.6 / ERA-5c-3`**): quản lý `13` thành tựu Stone + `5` Iron + `2` Classical + `2` Medieval + **`2` Renaissance (`24` tổng cộng khi lên `RENAISSANCE`; thành tựu Era cao hơn ẩn trước khi đạt Era đó)** có bậc số `Lv.1 → Lv.N`, 4 tab lọc `All / Focus / Quests / Civilization`, đồng bộ badge `awards-unseen-badge` & toast không chặn, `0` Coins/`0` XP/`0` thu nhập thụ động.
  - `src/ui/components/RewardHelpModal.tsx`: đọc động hệ số từ `DEFAULT_REWARD_CONFIG`, `MultiplierRules` và `constants.ts` (giải thích `CoinBonus` trần `+150%`/`+250%`/`+350%`/`+475%`/`+625%`/`+800%`, bảng `12` làn & trần `O4`, buff dân làng Stone/Bronze/Iron/Classical/Medieval/Renaissance, All-or-Nothing/Settlement, Quests Pool 3 khe, đặt mới `startLevel`, vòng đời tách buff `STAGGERED_240_420` vs Elder gắn Dwelling + Luật B.3 + `BASE_VILLAGER_CAPACITY = 1` trong EN/VI, đã gỡ mẹo tối ưu thời lượng Casual ở `P8.10`; **`1,442`** khóa i18n parity được bảo vệ bởi `fullBilingual` + `i18n Static Key-Usage Guard`).
  - `src/ui/components/SettingsModal.tsx` (**`P8.9` + `P8.10`**): giữ Chuông & Ngôn ngữ ở màn hình chính, hiển thị chân trang phiên bản khớp động `manifest.json` (`1.0.0`), và bổ sung màn hình phụ `Credits / Ghi công` (`initialSection?: 'main' | 'credits'`, nút `Quay lại`), đọc toàn bộ bài hát từ `musicCatalog` (không fetch mới), hiển thị đầy đủ bản quyền/nguồn/chuỗi ghi công `CC-BY*` hỗ trợ xuống dòng chuẩn (`whitespace-pre-line`, thoát HTML qua React) cùng fallback khi offline (`LOFI_ARCHIVE_URL` + nút làm mới) và phần ghi công Kenney (`CC0-1.0`) + pixel art gốc; mọi URL kiểm `https:` qua `isValidHttpsUrl`; không giữ `CREDITS.md` ở gốc repo (giữ `public/assets/sprites/CREDITS.md`).
  - `Header.tsx` (`eraAccent.ts`, `formatters.ts`), `BuildingDetailsModal.tsx`, `BuildingCatalogPanel.tsx`, `HorizontalBuildBar.tsx`, `LandExpansionModal.tsx`, `ClearingChunkModal.tsx`, `FounderPickerModal.tsx`, `EraAdvanceModal.tsx`, `CivilizationHeader.tsx`, `MapGridView.tsx` (`mapPointerController.ts`, `buildKeyboardController.ts`, `buildDraft.ts`, `buildingRenderMath.ts`, `{stone,bronze,iron,classical}StardewSpriteData.ts`, `PathBitmapCanvas.tsx`, `pathBitmapRenderer.ts`, `pathSprites.ts`) + `villagerExitAnimation.ts` + `SpriteGallery.tsx` & `CivilizationScreen.tsx`: Header gọn 2 hàng không `FOCUS QUEST`/top-bar language/`header.xpLabel` kèm bảng màu nhấn theo Era (`Era 1–6` sắc riêng, `Era 7–11` trung tính), `formatCoins` giữ đủ chữ số tới `999,999,999,999+` không rút gọn `K/M/B`; giao diện **16 dòng công trình thống nhất** kèm thẻ **`catalog-card-path`** (`PATH_ITEM_ID = 'path'`, mở từ `BRONZE_AGE`) mua vào Kho (`PURCHASE_BUILDINGS`); hỗ trợ **sprite nhô lên (`0 <= overflowTop <= 32`) neo đáy** theo phong cách Stardew V2 (`BUILDING_PALETTE_V2` **`82`** entries giữ 26 màu Tiny Town với `S→Z`, thêm bảng màu Stone/Bronze/Iron/Classical Stardew và `S = RGBA(34,60,26,90)`, tích hợp đầy đủ **`35/35`** sprite Era 1–4 không mất pixel + `constructionGenerator.ts` sinh đủ 4 giai đoạn full-height cho `64` slot Band trên `65` tổng), **Y-sort thống nhất** giữa công trình & dân làng (`computeYSortZIndex`, `map-villagers-layer` dùng `contents`), **hit-test theo pixel đục (`hitTestBuildingAtMapPixel`)** bỏ qua `.` & bóng `S` (tắt con trỏ khi mở Build/Path/Expansion), và giữ đúng tỉ lệ khung hình thực tại `FocusSceneArea`, `HorizontalBuildBar`, `BuildingDetailsModal`. Trên màn Bản đồ dùng nút **`Xây dựng (N)` / `Build (N)`** mở **`HorizontalBuildBar`** gồm dải Kho + Cọ Đường / Tẩy Đường / **`Cắt/Nối`** (`Edge Toggle`) + Hoàn tác `Ctrl+Z`, vẽ đường ray mảnh `8px` (`[4..11]`, khe cỏ `8px`, `64×64`), lưu `fq_build_draft`, chốt nguyên tử qua `CONFIRM_PLACEMENTS` hoặc `UPDATE_PATH_CONNECTIONS`, và hoàn thiện `TimerView.tsx` chọn `HH:MM` (không còn `duration-efficiency-hint`).
  - `FocusJobAssignmentCard.tsx` (`TimerView.tsx` IDLE) & `FocusSceneArea.tsx` + `focusSceneModel.ts` + `focusWorkSceneModel.ts`: hỗ trợ **`4→14` việc** (`line_council`, hiện `4→5→6→7→8→9` ở Era 1–6), hiển thị skin Band đúng cấp công trình (`buildingLevel`) giữ tỉ lệ `width : height` neo đáy, đồng hồ `1s`, và công cụ (`tool_skins_16.png` hàng `2` cho Iron/Classical/Medieval/Renaissance) chỉ vung khi `sceneState === 'working' && !reducedMotion`.
  - **Chu kỳ Ngày Đêm `HH:MM` & Nguồn sáng Công trình Thuần Hình ảnh (`src/core/visuals/{dayNightCycle,buildingLights,skyClock}.ts`, `useSkyClock.ts`, `MapLightingOverlay.tsx`, `SessionCoordinator.ts` — `P8.1` / `P8.1b` / `P8.5`):**
    - `dayNightCycle.ts` (`1` ngày game = `1,440` phút = `1,440,000 ms`, **`1s` thật = `1m` game**, khởi đầu `08:00` = `480,000 ms`, `MAX_SKY_DARKNESS = 0.60`, `PHASE_TRANSITION_WINDOW_MS = 18,000 ms`) điều khiển `6` pha (`dawn 05–07`, `morning 07–12`, `afternoon 12–17`, `dusk 17–19`, `evening 19–22`, `night 22–05`) và nội suy `smoothstep`.
    - `SkyClockController` (`STORAGE_KEYS.SKY_CLOCK = 'fq_sky_clock'` `version: 2`, độc lập khỏi schema game `v14`) tiến theo **hợp toán học (`popupVisible ∪ sessionRunning`)**: popup tick `1s` (thuê bao lease `12s` + `BroadcastChannel` + `chrome.storage.onChanged` chống đếm kép), còn phiên Focus chạy ngầm khi đóng popup được `SessionCoordinator` → `StorageManager.reconcileSkyClockWithSession` cộng bù theo timestamp thực (`startedAt`, bỏ `pauseHistory`), **`0` `setInterval` trong Background SW**.
    - `BuildingDefinition.lightSource` gắn cho **`11` dòng** (`line_hearth`, `line_monument` bật từ `minLevel: 16`, `line_dwelling` cần `activeResidents > 0`, `line_wisdom` kèm đèn lồng mặt tiền `anchorPx`, `line_workshop`, `line_guildhouse` `minLevel: 6`, `line_amphitheater`, `line_academy`, `line_keep`, `line_printing_press`, `line_observatory` với `bandAnchors` cho Bronze/Iron) định vị đúng tọa độ pixel trên sprite nhô lên (`buildingLights.ts`); `resolveActiveBuildingLights` loại trừ job `place` chưa hoàn thành & ô ngoài `unlockedChunks`, kẹp `radius <= 4.2` ô. `MapLightingOverlay.tsx` (`z-[800]` nằm trên công trình/dân đã Y-sort) luôn bật ngày/đêm, vẽ `<canvas>` (`destination-out` + warm glow alpha `<= 0.42`), lượng tử hóa qua `computeLightingRenderSignature`. HUD `map-sky-hud` hiển thị `HH:MM` gọn (`tabular-nums`).
  - **Trạng thái công tắc Era (`P6.11` / `P7.8a` / `P8.1b` / `P7.6`):** Toàn bộ nội dung Era 6 (`RENAISSANCE` `implemented: true`) và `16` dòng công trình đã hoàn thiện (Era 7–11 giữ `implemented: false`); bản build production mặc định giữ **`ERA_ADVANCE_ENABLED = false`** (có thể bật bản QA bằng `VITE_ERA_ADVANCE=true npm run build` theo `docs/QA_ERA_ADVANCE.md` & `docs/RELEASE_ERA_ADVANCE.md`).
- **Cảnh quan Canvas Tổng hợp Một Tấm (`UX-5`), Persistent Camera (`UX-5.1`) & Hiệu ứng mở đất:**
  - `terrainDecor.ts` giữ nguyên thuật toán đặt cảnh quan mở & 6 mẫu rừng tối M1–M6 xác định (không lưu trong storage, không cản đặt công trình).
  - Toàn bộ nền địa hình của `MapGridView` được `terrainBitmapRenderer.ts` (`buildTerrainBitmapPlan`, `renderTerrainBitmap`, `renderTerrainBitmapIfNeeded`) + `TerrainBitmapCanvas.tsx` ghép sẵn vào **một `<canvas>` duy nhất** kích thước gốc `(cols × 16) × (rows × 16)` (`imageSmoothingEnabled = false`, `image-rendering: pixelated`), vẽ đúng thứ tự UX-3 (`nền -> lớp bù tối tùy chọn -> cây -> lớp phủ #020617` dùng `computeLockedForestOpacities`), có fallback màu phẳng khi ảnh spritesheet lỗi, và **chỉ vẽ lại khi `contentKey` đổi** (mở đất / hết hiệu ứng che / đổi seed — không bao giờ vẽ lại khi pan hoặc zoom), giúp triệt tiêu 100% khe sáng/lưới sub-pixel ở mọi mức DPR (`1..3`), zoom (kể cả Expansion auto-fit) và pan.
  - Phía trên `<canvas>` là lưới ô tương tác trong suốt (`map-interaction-grid`, `0` thẻ `<img>` địa hình), giữ nguyên hover đặt công trình, khung chunk, công trình (`PixelSprite`), slot mở rộng, và hiệu ứng rìu chém rừng `127` (`ExpansionRevealOverlay.tsx` + `expansionReveal.ts`, lộ đất ở `680ms`, rung `340ms`, tổng `1150ms`). Sân khấu camera (`getMapStageClassName`) tắt `transition-transform` và `shadow-sm` trong khi kéo/tĩnh (chỉ bật `160ms` ngắn khi bấm nút zoom). Camera Expansion Mode (`expansionCamera.ts`) giữ nguyên pan/zoom khi mở chế độ, trượt `600ms` (`easeInOutCubic`) tới tâm chunk khi chọn và trượt về vị trí cũ kèm bù `renderBox`.
- **Blocked Page CSP-Safe:** `public/blocked.html` ẩn thẻ bằng opacity anti-flash cho tới khi `blocked.js` (`src/blocked/blocked.ts`) đọc `fq_settings` từ `chrome.storage.local` để áp dụng ngôn ngữ EN/VI và lắng nghe `chrome.storage.onChanged`.

---

## 7. Milestone LOFI — Kiến trúc Offscreen Streaming & Quy tắc Đồng bộ Phiên (LOFI-1 / LOFI-2)

### 7.1. Kiến trúc Offscreen & Quy tắc 30 giây của Chrome
- `ChromeOffscreenAdapter` quản lý single-flight (`creatingPromise`) cho `chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })` (Chrome >= 116) và `chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'] })`.
- `public/offscreen.html` + `src/offscreen/offscreen.ts` chạy `<audio id="lofi-audio" preload="metadata">` ngoài vòng đời Popup, tuân thủ CSP MV3 (không inline script).
- **Xử lý tự đóng sau 30 giây im lặng (`AUDIO_PLAYBACK`):** Hệ thống **không** dùng âm thanh im lặng giả hay mẹo keepalive. Trong khi phát, Offscreen gửi `MUSIC_POSITION` mỗi `5s` và khi pause/seek/ended về `MusicCoordinator` lưu bền vững vào `STORAGE_KEYS.MUSIC_STATE`. Nếu Chrome đóng Offscreen Document khi không hoạt động quá 30 giây trong lúc còn phiên đang chạy/tạm dừng, lần đồng bộ hoặc điều khiển tiếp theo tự kiểm tra `hasDocument()` và tái tạo document qua `ensureDocument()` với `MUSIC_PLAY { startAtSec: savedPosition }`.

### 7.2. Quy tắc Hiển thị & Phát/Dừng Nhạc (LOFI-2)
- **Hiển thị theo phiên tập trung (`App.tsx`, `MusicPlayerSheet.tsx`):** Mini-player (`56px`, thanh tiến độ `3px` ở mép trên) và Bottom Sheet mở rộng (`rounded-t-[22px]`, backdrop mờ) **chỉ render ở đáy màn Tập trung khi phiên đang ở trạng thái `RUNNING` hoặc `PAUSED`** (bao gồm focus, `SHORT_BREAK`, `LONG_BREAK`). Không hiển thị ở ngoài phiên (`null`/`IDLE`), không hiển thị ở các tab khác, và không hiển thị ở màn kết quả sau khi phiên đã kết thúc (`COMPLETED`/`ABANDONED`/`INTERRUPTED`). Chân trang Bottom Sheet đặt nút `Ghi công` (`music-credits-open-settings-btn`) mở thẳng màn hình phụ `Credits` trong `SettingsModal` mà không làm gián đoạn nhạc đang phát (giữ nguyên badge giấy phép ngắn từng bài `music-track-license-*`, đã gỡ khung `music-credits-section` cũ ở `P8.9`).
- **Quy tắc Phát/Dừng (`deriveMusicIntent` & `MusicCoordinator.syncInternal`):**
  - `deriveMusicIntent(snapshot)` trả về `'keep'` khi `snapshot.status` là `'RUNNING'` hoặc `'PAUSED'`, và `'stop'` cho mọi trạng thái còn lại (`null`, `'IDLE'`, `'COMPLETED'`, `'ABANDONED'`, `'INTERRUPTED'`).
  - **Pause phiên, Resume phiên, nghỉ ngắn, nghỉ dài không làm thay đổi trạng thái phát nhạc** (nhạc đang phát tiếp tục phát, nhạc đang tạm dừng thủ công giữ nguyên tạm dừng).
  - **Không tự động phát** khi bắt đầu phiên (`START_SESSION`); người dùng tự bấm phát, giữ nguyên `currentTrackId`, `volume`, `muted`, `shuffle`, `repeatMode`.
  - **Dừng hẳn (`STOPPED`, đóng Offscreen Document, `positionSec = 0`, giữ nguyên bài & tùy chọn đã chọn)** ngay khi phiên kết thúc vì bất cứ lý do gì (hoàn thành, `Give Up`, `INTERRUPTED`, `RESET_SESSION`, recovery không còn phiên hoạt động) hoặc khi `MUSIC_GET_STATE` / sự kiện từ offscreen phát hiện nhạc còn phát mà không có phiên hoạt động.
  - Gỡ bỏ các message/tùy chọn cũ `MUSIC_SET_SYNC_WITH_SESSION`, `MUSIC_SET_PLAY_DURING_BREAK`, `stopMusicOnSessionEnd`, `musicPlayDuringBreak`, `pausedBySession`; dữ liệu cũ trong storage được bỏ qua an toàn khi chuẩn hóa state.

### 7.3. Catalog Online Động, Kiểm tra An toàn & Cô lập Mutex
- **Không đóng gói audio trong repo/extension:** `LOFI_CATALOG_URL` (`https://khangbui2010.github.io/FocusQuest-LOFI-archive/tracks.json`) được `MusicCoordinator` fetch từ Background Service Worker (cache TTL `6` giờ ở `STORAGE_KEYS.MUSIC_CATALOG_CACHE`), dựng URL HTTPS từ `LOFI_BASE_URL`, và fallback cache cũ nếu mạng lỗi hoặc JSON hỏng.
- **Phòng vệ Catalog không đáng tin cậy:** `parseRemoteCatalog` từ chối payload không phải object, `schemaVersion !== 1`, mảng `tracks > 200`, chuỗi/URL quá dài; bỏ qua và đếm (`skippedCount`) các bài thiếu `title`/`artist`/`license`/`licenseUrl`/`sourceUrl`, sai định dạng/trùng `id` (`^[a-z0-9-]+$`), URL không phải `https://`, `file` chứa `..`/`/`/`\`, hoặc giấy phép ngoài danh sách SPDX cho phép (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-3.0`, `CC-BY-SA-3.0`, `CC-BY-SA-4.0`). Nếu bài đang chọn biến mất khi refresh, tự động chuyển về bài đầu tiên (`positionSec: 0`). Nếu lần đầu mở offline chưa có cache, UI hiển thị hàng gọn `"Chưa tải được nhạc"` + nút Thử lại (`music-mini-retry-btn` / `music-retry-catalog-btn`) mà không crash.
- **Đồng bộ `SessionCoordinator` & Cô lập Mutex:** Các điểm chuyển trạng thái phiên gọi `onSessionSyncHook` / `onSessionEndedHook` **sau khi giải phóng `StorageMutex`** và bọc `try/catch` để không bao giờ giữ lock khi gọi Offscreen IPC hay làm sai lệch Coin/XP/commit thưởng.

### 7.4. Ghi chú Quyền riêng tư (Privacy Note)
- Khi fetch `tracks.json` hoặc stream file `.mp3` từ `https://khangbui2010.github.io/FocusQuest-LOFI-archive/`, kết nối HTTPS trực tiếp từ trình duyệt người dùng tới GitHub Pages CDN sẽ để lộ **địa chỉ IP và HTTP headers chuẩn (như `User-Agent`)** cho máy chủ host tĩnh (`github.io`). Extension không gửi cookie theo dõi, không gửi telemetry và không gửi bất kỳ dữ liệu phiên tập trung nào ra ngoài.

---

## 8. Chế độ Nhà phát triển Cô lập (`src/dev/` & `vite.config.ts` — Milestone 5E-2b)

- **Cô lập hoàn toàn khỏi bản build phát hành (`dist/`):**
  - Toàn bộ UI, kiểu dữ liệu, bộ điều khiển background và plugin simulator của **GOD MODE** nằm gọn trong `src/dev/` (`devTypes.ts`, `devStateHelpers.ts`, `devBackgroundService.ts`, `devBackground.ts`, `devSimulatorPlugin.ts`, `DevGodModePanel.tsx`, `DevGodModeMount.tsx`).
  - Các điểm nối production (`src/App.tsx`, `src/ui/services/extensionClient.ts`, `src/ui/components/TimerView.tsx`, `src/background/index.ts`) chỉ dùng cầu nối trung tính `src/ui/services/devRuntimeBridge.ts` và dynamic `import(...)` được rào chặt bằng `import.meta.env.DEV === true` (không chứa bất kỳ chuỗi `'GOD MODE'`, `'GOD_MODE'` hay `'DEV_*'`).
  - `vite.config.ts` gán `process.env.NODE_ENV = 'production'` trước khi khởi tạo plugin React và ép `import.meta.env.DEV = 'false'`, `import.meta.env.PROD = 'true'`, `process.env.NODE_ENV = '"production"'` cho mọi `vite build` mặc định (`command === 'build' && mode !== 'development'`) nhằm bảo đảm Vite/Rolldown loại bỏ 100% mã chết, chunk `src/dev/` và `jsxDEV` khỏi `dist/`, bất kể biến môi trường `NODE_ENV` bên ngoài.
- **Bảo toàn bất biến nghiệp vụ & Preview Era Switch (`5C-2c-3` → `P7.6` → `P6.12`):** Mọi thao tác trong `devBackgroundService.ts` / `devSimulatorPlugin.ts` (gồm đọc động `CIVILIZATION_ERAS` / `isEraImplemented`, preset `era_ready`, `bronze_started`, `iron_ready`, `iron_started`, `classical_ready`, `classical_started`, `medieval_ready`, `medieval_started`, `renaissance_ready`, `renaissance_started`, công cụ nhảy nhanh giờ `HH:MM` bầu trời, và công tắc `DEV_SET_ERA_ADVANCE_OVERRIDE` trong `DevGodModePanel.tsx` giúp thử luồng chuyển Era trên Web Preview mà **không** sửa `ERA_ADVANCE_ENABLED = false` trong mã nguồn) đều đi qua `StorageManager`, `CivilizationCoordinator`, `AwardsCoordinator`, và `SessionCoordinator`. Giá thật, công thức Coins/XP, All-or-Nothing, và `CURRENT_SCHEMA_VERSION = 14` (`fq_civilization: v9`) được giữ nguyên 100%; bản build `dist/` hoàn toàn không chứa bất kỳ mã hay chuỗi `src/dev/` nào.

