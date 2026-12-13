# Thiết kế Nâng nhiều cấp (`+N`) & Gợi ý hiệu quả thu nhập (`P7.5` / `ERA-5d`)

> **Tài liệu thiết kế Chặng 0** — Ghi nhận trước khi cài đặt `P7.5`, dựa trên kiểm toán trực tiếp codebase hiện hành (`schema v10`, `civ v5`, `925` tests xanh trên `155` tệp).

---

## 1. Kiểm toán cơ chế Job nâng cấp nối tầng hiện có

| Thành phần | Vị trí (File & dòng) | Hành vi hiện hành đã kiểm toán |
|---|---|---|
| **Tính cấp mục tiêu đang xếp hàng** | `src/core/civilization/jobs.ts:456–476` (`getEffectiveTargetLevel`) | Duyệt mọi `job` có `kind === 'upgrade'` và `buildingId === instance.id`, trả về `max(instance.level, max(job.targetLevel))`. Nhờ đó khi đã có job nâng `L → L+1`, lần đánh giá kế tiếp tự lấy `fromLevel = L+1` mà không cần `instance.level` tăng trước. |
| **Đánh giá điều kiện nâng cấp** | `src/core/civilization/buildingUpgrade.ts:394–641` (`evaluateBuildingUpgrade`) | Kiểm tra theo thứ tự: tồn tại instance/def → `instance.level >= 1` → không đang xây mới (`isBuildingUnderConstruction`, `place` job) → khóa lạc quan `expectedLevel === fromLevel` → `isBuildingDefinitionUpgradeable` → `isBuildingEraUnlockedForUpgrade` → `fromLevel < effectiveMaxLevel` → `playerLevel >= requiredPlayerLevel(fromLevel)` → `totalVillagers >= getUpgradeJobSpec(fromLevel, def).crew` → `playerCoins >= cost`. Chiết khấu từng bước gọi `getEffectiveUpgradeCostDiscountRate(effectSummary, fromLevel + 1, def)` (quan trọng khi bước qua ngưỡng Heavy Lv.11+). |
| **Luật băng tầng thời gian & thợ** | `src/core/civilization/jobs.ts:113–274` (`UPGRADE_JOB_BAND_RULES`, `getUpgradeJobSpec`) | Đọc theo `(bandEra, levelInBand)` của cấp đích `L+1`. Era 1–3 giữ nguyên thông số gốc; Era 4+ kẹp thời gian thô mỗi job ở `MAX_SINGLE_UPGRADE_JOB_MINUTES = 360m`. |
| **Giới hạn khe job đồng thời** | `src/core/civilization/jobs.ts:347–386` (`getEffectiveMaxActiveJobs`), `src/core/civilization/constants.ts:45–48` | Công thức `min(14, 4 + activeCouncilBonusSlots)` (bản cập nhật `ERA-5b`, nới trần cũ 6 lên `MAX_ACTIVE_CONSTRUCTION_JOBS_CAP = 14`). Hội trường (`line_council`) phải hoàn thành (`!isBuildingUnderConstruction`) mới cộng thêm khe. |
| **Xếp lịch FIFO & tuần tự cùng công trình** | `src/core/civilization/jobs.ts:579–699` (`buildLowestUpgradeTargetMap`, `assignJobsFifo`) | Với mọi job `upgrade` có cùng `buildingId`, chỉ job có `targetLevel` **nhỏ nhất** trong nhóm mới được phép ở trạng thái `ACTIVE`; các job `targetLevel` lớn hơn trên cùng công trình bắt buộc ở `PENDING`. Trong một lần gọi `assignJobsFifo`, tối đa `maxActiveJobs` job hợp lệ được bật `ACTIVE` và tổng `crewRequired` của các job `ACTIVE` không vượt `totalCrew`. |
| **Xếp lịch ưu tiên phiên Focus** | `src/core/civilization/jobs.ts:705–815` (`assignJobsWithSchedule`) & `838–967` (`validateSessionJobAssignment`) | Khi người chơi chọn tay job ở thẻ `FocusJobAssignmentCard` trước phiên: `assignedJobIds` cấm chọn trùng building hoặc chọn `targetLevel` cao hơn `lowestTarget` (`SESSION_JOB_UPGRADE_ORDER`). `autoContinueJobs !== false` cho phép giây Focus dư tự chuyển sang job `targetLevel` kế tiếp ngay khi job trước hoàn thành giữa phiên. |
| **Thực thi job theo giây Focus** | `src/core/civilization/jobs.ts:1065–1183` (`advanceJobs`), `src/storage/storageManager.ts:355–405` | Chạy event-step: trừ `dt = min(timeLeft, minActiveRemaining)`, khi job `upgrade` xong thì nâng `building.level = max(level, job.targetLevel)`, xóa job xong rồi gọi lại `assignJobsWithSchedule` ngay trong vòng lặp `while (timeLeft > 0)` nên job `targetLevel + 1` tiếp theo tự bật `ACTIVE` và tiêu thụ phần Focus còn lại của phiên (nếu `autoContinue !== false`). |
| **Hủy job & hoàn tiền nối tầng** | `src/background/civilizationCoordinator.ts:982–1086` (`cancelConstructionJob`) | Nếu `targetJob.kind === 'upgrade'`, lọc tất cả job `upgrade` của cùng `buildingId` có `j.targetLevel >= targetJob.targetLevel`. Hoàn `100%` `paidCoins` cho từng job chưa chạy (`remainingSeconds === totalSeconds`) và `50%` (`BUILDING_DEMOLISH_REFUND_RATE`) cho từng job đã chạy `> 0s`. Sau đó chạy lại `assignJobsFifo`. |
| **Ràng buộc dữ liệu & Transaction** | `src/core/civilization/civilizationState.ts:307–451` (`validateCivilizationState`), `src/storage/storageManager.ts:633–799` (`executeCivilizationTransaction`) | `validateCivilizationState` kiểm tra tính duy nhất của `job.id` và cặp `(buildingId, targetLevel)`, tối đa 1 job `ACTIVE` mỗi công trình, tổng `ACTIVE <= maxActiveJobs`. **Không có giới hạn cứng cho độ dài mảng `jobs` `PENDING`.** Mọi ghi xuống `chrome.storage.local` đều đi qua `StorageMutex` + `setMultiple` (cập nhật `fq_civilization` + `fq_economy` cùng một batch) và có rollback bồi hoàn nếu ghi lỗi. |

---

## 2. Xác nhận 2 mâu thuẫn giữa Tài liệu cũ & Prompt P7.5

1. **Mâu thuẫn #1 — Gộp job vs Chuỗi job nối tầng (`docs/design_era_framework.md` mục 3.2):**
   - Tài liệu `design_era_framework.md` trước đây đề xuất gộp `+N` thành *một job duy nhất* kẹp tổng thời gian ở `480m`.
   - **Quyết định chốt của Prompt P7.5:** KHÔNG tạo luật kinh tế mới hay gộp job làm tắt trần `360m`. Nâng `+N` phải tạo đúng **`N` job `upgrade` nối tầng độc lập** (`targetLevel = L+1 .. L+N`), tổng giá = tổng giá từng cấp (có áp chiết khấu từng cấp đúng như nâng lẻ), tổng thời gian = tổng thời gian từng job. Nhờ vậy kết quả cuối cùng (ví Coins, `building.level`, danh sách job, thời gian thi công, hoàn tiền `100% / 50%` khi hủy giữa chuỗi) **giống hệt 100%** thao tác bấm nâng `+1` lặp `N` lần.
2. **Mâu thuẫn #2 — Phạm vi hỗ trợ Casual (`docs/design_era_4_6.md` mục 6.2):**
   - Tài liệu `design_era_4_6.md` từng đề xuất thêm badge `"Hiệu quả thu nhập cao"` trên công trình và đệm bảo vệ `Streak` (`1 ngày nghỉ/tuần`).
   - **Quyết định chốt của Prompt P7.5:** Không đụng công thức thưởng hay cơ chế bảo vệ `Streak`. Gợi ý Casual trong P7.5 giới hạn ở **màn hình chọn thời lượng phiên** (`TimerView` / `RewardHelpModal`): hiển thị bậc nhân thưởng thời lượng hiện tại `M(T)` (`×1.0..×2.5`), `"Còn X phút để lên bậc kế tiếp (×Y)"`, và làm nổi bật mốc thời lượng đang mở khóa có tốc độ Coins/phút tốt nhất, đọc 100% động từ `MultiplierRules` / `RewardEngine` / `getSessionRewardPreview`.

---

## 3. Quyết định kiến trúc thanh toán & hàng đợi cho `+N`

### Phương án được chọn: **1 Transaction nguyên tử `UPGRADE_BUILDING_TO_LEVEL` (Trả tiền một lần khi xếp hàng, khóa lạc quan `expectedLevel`, không chia chặng nợ)**

- **Payload:** `{ buildingId: string; expectedLevel: number; targetLevel: number }` (với `targetLevel > expectedLevel` và `targetLevel <= effectiveMaxLevel`).
- **Vì sao chọn phương án này (và bác bỏ 2 phương án thay thế)?**
  1. *So với gọi N lần IPC `UPGRADE_BUILDING` liên tiếp từ UI:* Nếu gọi N lần IPC rời rạc mà Service Worker chết hoặc popup đóng ở bước `k`, người chơi bị trừ tiền & kẹt nửa chuỗi job (`L+1..L+k`), dễ sinh trạng thái lỡ dở và không rollback tự nhiên. Một transaction duy nhất `UPGRADE_BUILDING_TO_LEVEL` chạy trong `StorageManager.executeCivilizationTransaction` dưới `StorageMutex` bảo đảm **tất cả `N` job & tổng `totalCost` ghi xuống `chrome.storage.local` trong đúng 1 lần `adapter.setMultiple`**, hoặc không gì thay đổi cả nếu bất kỳ bước nào không đủ điều kiện.
  2. *So với cơ chế "chỉ tạo 1 job, xong mới tự tạo job sau & trừ tiền sau" (trả từng chặng):* Cơ chế trả từng chặng tạo ra một nguồn tiền trừ ngầm trong `advanceJobs` (khác hoàn toàn luật trả trước khi tạo job hiện tại), có thể làm người chơi âm/thiếu Coins giữa phiên khi job trước hoàn thành, phá vỡ tương tác với `cancelConstructionJob` (người chơi không thể thấy trước và hủy hoàn tiền chuỗi `L+k..L+N` trong hàng đợi), và không tương thích với `Upgrade = N lần nâng 1 cấp` ngay tại thời điểm xếp hàng.
  3. *Chống bấm đúp & xung đột 2 popup:* Giao diện giữ lock `inFlight` + yêu cầu xác nhận 1 bước trước khi gửi; backend kiểm tra `expectedLevel === getEffectiveTargetLevel(instance, existingJobs)` bên trong `StorageMutex` — popup thứ 2 bấm chậm hơn 1ms sẽ lập tức nhận lỗi `BUILDING_LEVEL_MISMATCH` mà không trừ tiền lần hai.
  4. *Giới hạn quy mô hàng đợi an toàn:* Số cấp tăng tối đa mỗi lần bị chặn tự nhiên bởi `effectiveMaxLevel` hiện tại của Era (tối đa `30` ở Era 5; `1` lần gọi tối đa `<= 29` job trong `Line` dài nhất). Mỗi object `ConstructionJob` chỉ ~`220 B` (29 job ~ `6.4 KB`, hoàn toàn không ảnh hưởng hạn mức `chrome.storage.local`). `assignJobsFifo` kích hoạt đúng job thấp nhất (nếu rảnh khe & thợ), giữ `N-1` job sau ở `PENDING`.

---

## 4. Đặc tả Gợi ý "Hiệu quả thu nhập" (`Casual`)

- Đặt tại màn hình cài đặt phiên **Countdown** trong `TimerView.tsx` (ngay sát `Target Rewards Preview` / `DurationPresetChips`), cùng bản giải thích tương ứng trong `RewardHelpModal.tsx`.
- **Nguồn dữ liệu thuần (không hardcode):**
  - Đọc trực tiếp `SESSION_MULTIPLIER_TIERS` (`src/core/reward/multiplierRules.ts`), `MultiplierRules.getSessionMultiplier`, `DEFAULT_REWARD_CONFIG` (`src/core/reward/rewardEngine.ts`), và `getSessionRewardPreview` (`src/core/reward/rewardPreview.ts`).
- **Thông tin hiển thị (`EN / VI`):**
  1. Bậc nhân thời lượng hiện tại: `×{M(T)}` và tốc độ thu nhập dự kiến `Coins/phút` (`countdownBaseCoinPerMinute * M(T) * (1 + activeBonusRate)`).
  2. Gợi ý bậc kế tiếp: khi `T` chưa chạm đỉnh `>= 180m`, hiện `"Còn X phút để lên bậc kế tiếp (×Y)"` (trong đó `X = nextTier.minMinutes - targetMinutes`, `Y = nextTier.multiplier`); khi ở đỉnh `>= 180m`, hiện nhãn đã đạt bậc tối đa (`×2.5`).
  3. Mốc tối ưu đang mở khóa: chọn từ tập mốc sẵn có (`DEFAULT_DURATION_PRESETS` + `councilPresets` `[75,90,120]` + `ironPresets` `[60,90]` + `classicalPresets` `[90]`) mốc có `M(preset)` / `Coins/min` cao nhất (hiện nút bấm nhanh chọn mốc đó nếu chưa chọn), giúp người chơi ít thời gian tối đa hóa hiệu suất mà không cần nhẩm bảng bậc thang.

---

## 5. Tổng hợp kết quả kiểm toán 3 điểm tồn đọng từ P7.3 / P7.4

1. **`line_hearth` giá nâng cấp Lv.1–15 (`6 × 1.20^L`):**
   - Đã chạy trực tiếp `calculateUpgradeCost(getBuildingDefinition('line_hearth')!, level)` cho `L = 1..15`:
     `7, 9, 10, 12, 15, 18, 21, 26, 31, 37, 45, 53, 64, 77, 92`.
   - Code (`buildingCatalog.ts`) và Golden Baseline (`era1to3GoldenBaseline.json`) đã khớp chính xác (`7..77C` cho 14 bước `Lv.1→15`, còn `6C` là `baseCost` đặt Lv.1). Chỉ hai dòng tài liệu (`docs/MILESTONE_DIGEST.md:317` và `docs/reports/report_era5c1.md:44`) ghi nhầm `"6..30C Lv1–15"` — sẽ chỉnh lại thành `6C Lv.1; nâng Lv.1→15: 7..77C`.
2. **Số tệp `dist/` giảm từ `34` (`P7.3`) xuống `33` (`P8.1`, `P7.4`):**
   - Đã kiểm tra cấu trúc `dist/` thực tế: `25` tệp tĩnh copy nguyên vẹn từ `public/` + `8` tệp bundle do Vite 8 / Rolldown sinh (`index.html`, `blocked.js`, `offscreen.js`, `background.js`, `assets/popup-*.css`, `assets/popup-*.js`, `assets/storageKeys-*.js`, `assets/dateUtils-*.js`).
   - Ở `P7.3` có `5` tệp trong `dist/assets/` (2 CSS/JS chunk riêng nhỏ hơn); sang `P8.1`, khi thêm cấu hình `skyMode` vào `storageKeys.ts` & chia sẻ module giữa `blocked.ts` / `popup`, Rolldown gộp module `i18n` + `storageKeys` chung thành `assets/storageKeys-*.js` (`182.8 KB`), giảm đúng `1` chunk phụ (`5 → 4` tệp trong `dist/assets/`), tổng số tệp giảm `34 → 33` nhưng không hề mất asset, sprite, audio hay runtime chunk nào.
3. **Asset Era 5 & Khả thi sử dụng Kenney Tiny Town (`v1.1`):**
   - Thống kê `PLACEHOLDER_BUILDING_SKINS` trong `spriteRegistry.ts:1075`: tổng cộng **`38` entry**, trong đó **`MEDIEVAL` chiếm `14/14` (`100%`)** (mượn hình các footprint tương ứng từ Stone/Bronze/Iron).
   - License & Credit: `/public/assets/sprites/kenney-tiny-town/License.txt` là **CC0 1.0 Universal**, tác giả **Kenney (`www.kenney.nl`)**, bộ **Tiny Town (v1.1)** gồm `132` ô `16×16` (`tilemap_packed.png` kích thước `192×176px`), đã ghi công trong `/public/assets/sprites/CREDITS.md` và mục Ghi công trong Cài đặt (`Settings → Credits`).
   - Đánh giá khả thi cho `P8.2/P8.3`: Tiny Town có đầy đủ tường đá, mái ngói đỏ/xám, cửa gỗ, cổng vòm (`tiles 48–126`) đủ ghép các công trình Medieval dạng nhà/thành (`2×2..4×3` như `line_keep`, `line_dwelling`, `line_council`, `line_guildhouse`), **nhưng** thiếu chi tiết đặc trưng cho `line_windmill` (cánh quạt gió), `line_aqueduct` (cầu dẫn nước `3×2`), và biểu tượng `1×1` Medieval; đồng thời kiến trúc sprite sau `5G-2` chuyển sang `PixelSpriteMatrix` tự vẽ (với `reusedTiles: []`) để đồng bộ viền/đổ bóng/4 giai đoạn giàn giáo. Vì vậy `P8.2/P8.3` nên lấy bảng màu & bố cục mái/tường từ Tiny Town làm tham chiếu (hoặc chuyển thành ma trận pixel) thay vì cắt dán trực tiếp `TileImage` `16×16` rời rạc.
