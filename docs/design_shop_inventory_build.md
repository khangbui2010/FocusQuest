# THIẾT KẾ TỔNG THỂ: CỬA HÀNG, KHO (INVENTORY), CHẾ ĐỘ XÂY DỰNG, ĐƯỜNG (PATH) & NỀN THEO ERA

- **Mã mốc thiết kế:** **`P7.7 (DESIGN-SHOP)`**
- **Ngày lập:** `2026-12-08`
- **Trạng thái:** Đã duyệt và triển khai xong **`P7.8a (SHOP-1)`** + **`P7.8b / FIX / FIX2 (BUILD-BAR)`** + **`P7.9 (PATH-1)`** (`984 / 984` tests PASS, schema **`v12`** / civ **`v7`**, `ERA_ADVANCE_ENABLED = false`); còn **`P8.4` (Nền theo Era)**.
- **Nền tảng tham chiếu hiện hành:** `984 / 984` tests PASS (`171` tệp), `npm run lint` = `0` lỗi, `CURRENT_SCHEMA_VERSION = 12`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 7`, `ERA_ADVANCE_ENABLED = false`, Era 1–5 (`STONE_AGE` → `MEDIEVAL`) `implemented: true`.
- **Phạm vi ngoài luồng (OUT OF SCOPE cho P7.7–P7.9):** **Di dời (Move/Relocate) công trình đã đặt xuống bản đồ** KHÔNG thuộc mốc này; chỉ xử lý đặt mới từ Kho, xóa/dọn draft ghost trước khi xác nhận, và phá công trình hiện hữu như cũ (sẽ tách thành milestone riêng về sau nếu cần).

---

## MỤC LỤC
1. [Kiến trúc Dữ liệu & Migration Schema (`v10 → v11`)](#1-kiến-trúc-dữ-liệu--migration-schema-v10--v11)
2. [Giao thức Message, Giao dịch Nguyên tử & Mã lỗi](#2-giao-thức-message-giao-dịch-nguyên-tử--mã-lỗi)
3. [Luật Kiểm tra Hợp lệ, Ma trận Va chạm & Hàng đợi Thợ](#3-luật-kiểm-tra-hợp-lệ-ma-trận-va-chạm--hàng-đợi-thợ)
4. [Thiết kế Giao diện & Trải nghiệm (`400×600px` Popup)](#4-thiết-kế-giao-diện--trải-nghiệm-400600px-popup)
5. [Thiết kế Đường (`Path`) — Auto-Tiling, Drag Brush & Era Reskin](#5-thiết-kế-đường-path--auto-tiling-drag-brush--era-reskin)
6. [Kinh tế Đường & Kết quả Mô phỏng Ngân sách (Chỉ-Đọc)](#6-kinh-tế-đường--kết-quả-mô-phỏng-ngân-sách-chỉ-đọc)
7. [Thiết kế Nền theo Era (`Hướng B`) & Tương thích Địa hình/Ánh sáng](#7-thiết-kế-nền-theo-era-hướng-b--tương-thích-địa-hìnhánh-sáng)
8. [Lộ trình Triển khai Phân kỳ (`P7.8`, `P7.9`, `P8.4`)](#8-lộ-trình-triển-khai-phân-kỳ-p78-p79-p84)
9. [Ma trận Kiểm thử Tự động & QA Thủ công trên Chrome](#9-ma-trận-kiểm-thử-tự-động--qa-thủ-công-trên-chrome)
10. [Rủi ro, Giả định & Điểm mở Chờ Chủ dự án Chốt](#10-rủi-ro-giả-định--điểm-mở-chờ-chủ-dự-án-chốt)

---

## 1. Kiến trúc Dữ liệu & Migration Schema (`v10 → v11`)

### 1.1. Tách rõ 3 tầng sở hữu công trình
Hiện tại (`v10` / `civ v5`), luồng `Catalog → Click map → PLACE_BUILDING` vừa trừ tiền vừa đặt xuống đất trong một bước. Từ `P7.8`, hệ thống tách thành 3 tầng rõ ràng:
1. **Kho (`inventory` trong `fq_civilization`):** lưu công trình đã mua bằng Coins nhưng **chưa đặt xuống đất**. Thuộc trạng thái bền vững toàn cục (`fq_civilization`), đi theo save của người chơi.
2. **Bản nháp đặt thử (`fq_build_draft` trong `chrome.storage.local`):** lưu danh sách ghost công trình đang đặt thử (và đường đang vẽ nháp nếu dùng chế độ Confirm gộp) khi người chơi đang ở chế độ Xây dựng hoặc đóng/mở lại popup `400×600px`. **Không trừ thêm Coins** và **không trừ số lượng thật trong `inventory`** cho tới khi bấm **Xác nhận / Xây** (`CONFIRM_PLACEMENTS`).
3. **Bản đồ chính thức (`buildings[]`, `jobs[]`, `paths[]` trong `fq_civilization`):** công trình đã khởi công/hoàn thiện và các ô Đường đã xây xong.

### 1.2. Cấu trúc `InventoryItem` — So sánh Stack thuần vs `paidUnitCoins[]`
| Tiêu chí | Phương án 1: 1 object mỗi căn (`uuid` riêng) | Phương án 2: Stack gộp (`qty` + `unitPaidCoins` đơn giá) | **Phương án Chọn: Stack theo `definitionId` kèm `paidUnitCoins: readonly number[]`** |
|---|---|---|---|
| Hiển thị Build Bar | Phải gom nhóm mỗi lần render | Gọn 1 thẻ / dòng công trình | **Gọn 1 thẻ / dòng công trình (`×N`)** |
| Hoàn tiền 100% khi Era Advance (nếu Smith đổi giá giữa 2 lần mua) | Chính xác từng xu | Sai số nếu ghi đè `unitPaidCoins` mới | **Chính xác 100% (`sum(paidUnitCoins)` = đúng tổng Coins đã trừ)** |
| Phá công trình hoàn 50% về sau (`calculateTotalBuildingCoinsSpent`) | Chính xác | Sai lệch nếu tính theo giá hiện tại | **Pop chính xác `paidUnitCoins[0]` gán vào `BuildingInstance.totalCoinsSpent`** |
| Khóa Era (`startLevel` lúc mua) | Có | Có | **Có (`purchasedEra`, `startLevel`) — mọi item tồn đều tự hoàn 100% khi chuyển Era** |

```ts
// Đề xuất thêm vào src/core/civilization/buildingTypes.ts & civilizationState.ts

export interface InventoryItemStack {
  readonly definitionId: UnifiedLineId | string;
  readonly purchasedEra: CivilizationEra;
  readonly startLevel: number;
  /**
   * Mảng đơn giá thực tế đã trả cho từng căn/ô trong stack (length === quantity).
   * Với `'path'`, kết hợp `unitEras[]` FIFO để bảo toàn Era của từng ô Đường qua chuyển Era / hoàn trả Kho.
   */
  readonly paidUnitCoins: readonly number[];
  readonly unitEras?: readonly CivilizationEra[];
  readonly lastPurchasedAt: number;
}

export interface PathTileRecord {
  /** Tọa độ ô nguyên trên lưới 4x4 mở khóa (không lưu ô ngoài map hay trùng lặp) */
  readonly x: number;
  readonly y: number;
  /** Era khi mua ô Đường — giữ nguyên phong cách sau khi đặt dù người chơi lên Era mới (P7.9 / v12) */
  readonly era: CivilizationEra;
  /** Đơn giá đã trả để hoàn trả nguyên vẹn vào Kho khi tẩy hoặc bị nhà đè (0 Coin refund ra ví) */
  readonly paidCoins?: number;
  /** Thời điểm đặt (audit, không ảnh hưởng auto-tiling) */
  readonly placedAt?: number;
}
```

### 1.3. Mở rộng `CivilizationState` (Civ Schema `v5 → v6`)
```ts
export const CURRENT_CIVILIZATION_SCHEMA_VERSION = 6; // P7.8 (v5 -> v6)

export interface CivilizationState {
  // ... giữ nguyên toàn bộ các trường hiện có của v5 ...
  readonly schemaVersion: number; // = 6
  readonly era: CivilizationEra;
  readonly grid: GridMapSnapshot;
  readonly buildings: readonly BuildingInstance[];
  readonly villagers?: readonly Villager[];
  readonly jobs?: readonly ConstructionJob[];
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean;
  readonly founderLifecycle?: VillagerLifecycleTimestamps | null;
  readonly recruitedHistory?: RecruitedHistory;
  readonly eraAdvancedAtMinutes?: Partial<Record<CivilizationEra, number>>;
  readonly recentRetirements?: readonly RetiredVillagerRecord[];
  /** P7.8: Công trình đã mua nằm trong Kho (tối đa mỗi stack <= placementLimit) */
  readonly inventory?: readonly InventoryItemStack[];
  /** P7.9: Danh sách ô Đường 1x1 đã đặt (unique theo "x,y", tự reskin theo state.era) */
  readonly paths?: readonly PathTileRecord[];
  /** P7.8: Danh sách clientTxId gần nhất (ring buffer ~20 mục) chống double-purchase/double-confirm */
  readonly processedClientTxIds?: readonly string[];
  readonly lastUpdated: number;
}
```

**Lưu ý tối ưu dung lượng `chrome.storage.local`:**
- Với `150` ô Đường (`PathTileRecord` `{x, y}`), JSON chỉ tốn `~3 KB` (`chrome.storage.local` giới hạn `10 MB`). Vẫn áp dụng giới hạn an toàn `paths.length <= unlockedCellCount` trong `validateCivilizationState`.
- Không lưu `mask` (4-bit auto-tile bitmask) vào storage vì `mask` được tính thuần xác định từ tọa độ lân cận (`N/E/S/W`) khi render UI.

### 1.4. Schema `fq_build_draft` (`chrome.storage.local`)
Tại `src/storage/storageKeys.ts`, bổ sung khóa toàn cục **`BUILD_DRAFT: 'fq_build_draft'`** (khớp phạm vi toàn cục của `fq_civilization`, **không** gắn theo `profileId` vì cả Thành phố/Bản đồ dùng chung cho mọi Focus profile).

```ts
export interface DraftBuildingGhost {
  /** UUID phía UI để xóa từng ghost hoặc Delete bằng phím tắt */
  readonly ghostId: string;
  readonly definitionId: string;
  readonly position: GridCoordinate;
  readonly createdAt: number;
}

export interface BuildDraftState {
  readonly schemaVersion: 1;
  /** Bắt buộc khớp civilization.era; nếu khác Era -> auto-discard khi đọc */
  readonly era: CivilizationEra;
  /** Item đang chọn trong Build Bar ('path' | definitionId | null) */
  readonly selectedItemKey: string | null;
  readonly ghosts: readonly DraftBuildingGhost[];
  /** P7.9 (nếu chọn Đường dạng draft-then-confirm; hoặc dùng cho preview stroke) */
  readonly draftPaths?: readonly GridCoordinate[];
  readonly updatedAt: number;
}
```

**Quy tắc tự làm sạch (`reconcileBuildDraft`):**
- Khi mở popup hoặc quay lại tab Map: đọc `fq_build_draft`.
- Nếu `draft.era !== civilization.era`: **xóa trắng draft** (vì chuyển Era đã hoàn tiền toàn bộ Kho).
- Nếu trong `draft.ghosts` có item vượt quá số lượng còn trong `civilization.inventory` (do tab/cửa sổ khác đã đặt trước) hoặc vị trí bị chiếm bởi job mới: tự động giữ đúng `N` ghost hợp lệ đầu tiên và loại ghost dư/hết hiệu lực, đồng thời hiện toast thông báo nhẹ 1 dòng.

### 1.5. Migration `v10 → v11` Không Mất Dữ Liệu & `validateCivilizationState`
- Nâng `CURRENT_SCHEMA_VERSION = 11` (`src/storage/migrations/migrationRunner.ts`) và `CURRENT_CIVILIZATION_SCHEMA_VERSION = 6` (`src/core/civilization/civilizationState.ts`).
- **Migration step `v10 → v11` (`v11_shopInventoryAndPathsSchema.ts`):**
  1. Đọc `fq_civilization` bản `v5` (tất cả `buildings`, `villagers`, `jobs`, `grid`, `recruitedHistory`, `founderRole`, `founderRetired`, `eraAdvancedAtMinutes`, `recentRetirements` giữ nguyên **100%**).
  2. Gán mặc định `inventory: state.inventory ?? []`, `paths: state.paths ?? []`, `processedClientTxIds: state.processedClientTxIds ?? []`, nâng `schemaVersion: 6`.
  3. **Xóa sạch `fq_build_draft` nếu tồn tại** (không để bản nháp cũ/lỗi lọt qua migration).
  4. Không đụng `fq_economy`, `fq_daily_stats`, `fq_quests`, `fq_awards`, `fq_sky_clock`.
  5. Cập nhật detector legacy `v1` tại `migrationRunner.ts:44-51` và bộ test migration giữ nguyên toàn bộ save cũ từ `v7 → v11`.
- **Cập nhật `validateCivilizationState` (phòng vệ tránh reset save):**
  - Nhắc lại bài học `civilizationStorage`: nếu `validateCivilizationState` trả `isValid: false`, `CivilizationCoordinator` sẽ coi dữ liệu hỏng và khởi tạo lại! Do đó ở `v6`:
    - `inventory`: kiểm tra từng stack `definitionId` hợp lệ, `isValidEra(purchasedEra)`, `startLevel >= 1`, `paidUnitCoins` là mảng số nguyên `>= 0` không rỗng (`paidUnitCoins.length >= 1`), không có 2 stack trùng `definitionId`, và **`placedCount(line) + inventoryCount(line) <= getBuildingPlacementLimit(def, state.era)`**.
    - `paths`: kiểm tra từng tọa độ nguyên thuộc `reconstructedMap.isCellUnlocked(x, y)`, không trùng `(x, y)` (từ `P7.9`; giai đoạn `P7.8` chấp nhận `undefined` hoặc `[]`).
    - Nếu người chơi đang trong Era `E`: mọi item trong `inventory` phải thỏa `purchasedEra === state.era` (vì Era Advance luôn hoàn tiền hết Kho trước khi chuyển Era).

---

## 2. Giao thức Message, Giao dịch Nguyên tử & Mã lỗi

### 2.1. Danh sách Message mới & Cập nhật (`src/types/messages.ts`)
| `MessageAction` | Phase | Payload chính | Kết quả trả về (`data`) | Ghi chú |
|---|---|---|---|---|
| `PURCHASE_BUILDINGS` | `P7.8` | `{ definitionId, quantity, expectedEra, clientTxId }` | `{ civilizationState, economy, purchasedCount, totalCoinsSpent, item }` | Mua `N` căn vào `inventory` |
| `CONFIRM_PLACEMENTS` | `P7.8` | `{ placements: readonly { definitionId, position }[], expectedEra, clientTxId }` | `{ civilizationState, placedBuildings, createdJobs }` | Đặt toàn bộ danh sách ghost từ Kho xuống map & tạo job FIFO (nguyên tử all-or-nothing) |
| `SAVE_BUILD_DRAFT` / `GET_BUILD_DRAFT` *(hoặc storage helper trực tiếp từ UI)* | `P7.8` | `BuildDraftState \| null` | `BuildDraftState \| null` | **Khuyến nghị:** UI đọc/ghi `fq_build_draft` qua helper `chrome.storage.local` có debounce `150ms` (giống `cameraSnapshot`), không bắt buộc đi qua SW trừ khi cần clear trong `ADVANCE_ERA` |
| `PLACE_PATHS` | `P7.9` | `{ coordinates: readonly GridCoordinate[], expectedEra, clientTxId }` | `{ civilizationState, economy, placedCount, totalCost }` | Đặt hàng loạt ô Đường `1×1` (tức thì `0s`, `0` thợ) |
| `REMOVE_PATHS` | `P7.9` | `{ coordinates: readonly GridCoordinate[] }` | `{ civilizationState, economy, removedCount, refundCoins }` | Xóa hàng loạt ô Đường (chế độ Tẩy / Eraser) |
| `ADVANCE_ERA` *(cập nhật)* | `P7.8` | `{ fromEra, targetEra }` *(giữ nguyên)* | `{ previousEra, newEra, civilizationState, economy, cost, inventoryRefundCoins, refundedItemCount }` | Hoàn `100%` Coins Kho + dọn `fq_build_draft` cùng lúc chuyển Era |
| `PLACE_BUILDING` *(di sản)* | `P7.8` | `{ definitionId, position }` | Giữ tương thích backend ở `P7.8` cho các test cũ, gắn `@deprecated`, UI ngừng gọi trực tiếp | Chỉ dọn bỏ khi chuyển hết test sang `PURCHASE + CONFIRM` (hoặc giữ như internal helper dùng chung) |

### 2.2. Đặc tả chi tiết từng Giao dịch Nguyên tử (`StorageMutex`)

#### A. `PURCHASE_BUILDINGS` (`P7.8`)
1. **Guard đầu vào (`messageHandler.ts`):** `definitionId` không rỗng, `Number.isInteger(quantity) && quantity >= 1 && quantity <= 20`, `isValidEra(expectedEra)`, `clientTxId` chuỗi `1..64` ký tự.
2. **Bên trong `executeCivilizationTransaction` (`['fq_civilization', 'fq_economy']`, `skipAwardsEvaluation: true`):**
   - Kiểm tra idempotency: nếu `clientTxId` đã có trong `civilization.processedClientTxIds`, trả về kết quả hiện trạng mà **không trừ tiền lại** (tránh bấm đúp hoặc retry SW wakeup trừ 2 lần).
   - Kiểm tra `civilization.era === expectedEra` (ngăn giao dịch bị trễ khi vừa chuyển Era).
   - Lấy `def = getBuildingDefinition(definitionId)`; kiểm tra unlock requirements (`evaluateBuildingUnlockRequirements`: level, `completedFocusMinutes`, era, villagers, prerequisite — lưu ý **building đã nằm trong Kho chưa xây xong vẫn chưa tính là prerequisite hoàn thành** cho công trình khác, giống rule `isBuildingUnderConstruction`).
   - Kiểm tra hạn mức đặt tổng hợp: `placedCount + inventoryCount + quantity <= getBuildingPlacementLimit(def, civilization.era)` (nếu vượt -> `CIV_INVENTORY_LIMIT_REACHED` hoặc `CIV_BUILDING_PLACEMENT_LIMIT_REACHED`).
   - Tính `startLevel = getEraMatchedPlaceJobSpec(def, civilization.era).startLevel`.
   - Tính đơn giá thật phía server (`gross = calculateGrossPlacementCost(def, startLevel)`, `unitCost = applyCostDiscount(gross, effectSummary.buildCostDiscount)`), **tuyệt đối không nhận giá từ UI**. `totalCost = unitCost * quantity`.
   - Kiểm tra `economy.focusCoins >= totalCost` (nếu thiếu -> `CIV_INSUFFICIENT_BUILDING_COINS`).
   - Kiểm tra thợ tối thiểu (`crewRequired`): **cân nhắc quan trọng** — khi *mua vào Kho* chỉ cần kiểm tra sơ bộ hay lúc *đặt xuống*? **Quyết định khuyến nghị:** cho phép mua vào Kho kể cả khi dân đang bận job khác (bận ≠ thiếu tổng dân), và kiểm tra `totalCrew >= placeSpec.crewRequired` lúc `CONFIRM_PLACEMENTS` (hoặc cảnh báo nhẹ trên Shop nếu `totalCrew < crewRequired`), để không chặn người chơi mua tích trữ khi dân chưa xong job hoặc sắp tuyển.
   - Ghi nhận: đẩy `quantity` bản sao `unitCost` vào `stack.paidUnitCoins`, trừ `totalCost` Coins, ghi `clientTxId` vào `processedClientTxIds` (giữ tối đa 20 mục gần nhất).

#### B. `CONFIRM_PLACEMENTS` (`P7.8`) — Nguyên tử All-or-Nothing
1. **Guard đầu vào:** `Array.isArray(placements) && placements.length >= 1 && placements.length <= 20`, mọi phần tử có `definitionId` và `isValidCoordinate(position)`, `expectedEra`, `clientTxId`.
2. **Bên trong `executeCivilizationTransaction` (`['fq_civilization', 'fq_awards']` hoặc `skipAwardsEvaluation` — giữ đánh giá Awards vì vừa xây nhà mới!):**
   - Kiểm tra idempotency (`processedClientTxIds`).
   - Kiểm tra `civilization.era === expectedEra`.
   - Đếm số lượng cần đặt theo từng `definitionId`; xác nhận `inventory` có đủ `quantity` cho mọi dòng (thiếu -> `CIV_INVENTORY_INSUFFICIENT_STOCK`).
   - **Cổng dân cộng dồn (`P7.8b-FIX2`):** Tính tổng `batchRequiredCrew = sum(max(0, getEraMatchedPlaceJobSpec(def, era).crewRequired))` trên toàn bộ `placements`; nếu `totalCrew < batchRequiredCrew`, ném **`CIV_NOT_ENOUGH_VILLAGERS`** (`{ requiredCrew: batchRequiredCrew, totalVillagers: totalCrew }`) ngay trước khi mutate (`line_hearth`/`line_dwelling` có `crewRequired = 0` luôn qua ngay cả khi `0` dân; dân đang bận `ACTIVE` job hiện có không bị trừ khỏi `totalCrew`, nên job mới vượt slot hoặc dân đang bận vẫn xếp hàng `PENDING` FIFO hợp lệ).
   - Tạo bản sao tạm `tempGridMap = GridMap.fromSnapshot(civilization.grid)` và `tempBuildings = [...civilization.buildings]`, `tempJobs = [...(civilization.jobs ?? [])]`, `tempInventory = clone(civilization.inventory)`.
   - Duyệt tuần tự `placements[0..k-1]` (thứ tự người chơi đặt ghost trên bản đồ = thứ tự **FIFO** vào hàng đợi job):
     1. Kiểm tra `tempGridMap.canPlaceBuilding(p.position, def.footprint)` (tự động bắt luôn va chạm giữa 2 ghost cùng batch vì `tempGridMap.placeBuilding` cập nhật ngay từng bước!). Nếu bất kỳ ghost nào đụng rìa, ô khóa, nhà có sẵn hoặc ghost trước -> **ném `AppError` hủy toàn bộ batch (`0` ghost được đặt, `0` job tạo, Kho giữ nguyên)**.
     2. Xử lý ô Đường nằm dưới footprint nếu có (xem luật va chạm Mục 3 & Điểm mở #1 Mục 10).
     3. Lấy `paidCost = popPaidUnitCoin(tempInventory, def.id)`. Tạo `BuildingInstance` với `level: startLevel`, `totalCoinsSpent: paidCost`, `constructedAtEra: civilization.era`.
     4. Nếu `effectiveDurationSeconds > 0`, tạo `ConstructionJob` (`kind: 'place'`, `status: 'PENDING'`) và đẩy vào `tempJobs`.
   - Sau vòng lặp, gọi **`assignJobsFifo(tempJobs, totalCrew, maxActiveJobs)`** **1 lần duy nhất** trên toàn bộ mảng `tempJobs`: tự động kích hoạt các job đủ thợ lên tới `maxActiveJobs` (`4..14`), phần còn lại giữ `PENDING` chuẩn FIFO.
   - Commit nguyên tử `fq_civilization` + `fq_awards`, và trong `onCommitted` xóa `fq_build_draft` (hoặc trả tín hiệu để UI xóa draft ngay).

#### C. `PLACE_PATHS` & `REMOVE_PATHS` (`P7.9`)
- `PLACE_PATHS`: chạy dưới `StorageMutex` (`['fq_civilization', 'fq_economy']`, `skipAwardsEvaluation: true`):
  - Khóa Era: yêu cầu `isEraUnlocked(civilization.era, 'BRONZE_AGE')` (nếu `STONE_AGE` -> `CIV_PATH_ERA_LOCKED`).
  - Lọc bỏ trùng tọa độ trong payload & tọa độ đã có Đường sẵn (idempotent: đặt đè lên ô đã có Đường không tính tiền lần 2!).
  - Với các ô mới thực sự: kiểm tra mỗi ô đều `isCellUnlocked(x, y)` và **không** nằm dưới footprint bất kỳ `BuildingInstance` nào (`!occupiedCellMap.has(key)`). Nếu có ô không hợp lệ -> hủy toàn bộ batch (`CIV_PATH_INVALID_CELL`).
  - Tính `totalCost = newTiles.length * getPathUnitCost(civilization.era)` (xem Mục 6; không áp dụng giảm giá xây công trình để giữ công thức đơn giản tuyệt đối).
  - Kiểm tra `economy.focusCoins >= totalCost` -> trừ tiền & nối vào `civilization.paths`. Không tạo `ConstructionJob`, không dùng thợ.
- `REMOVE_PATHS`: xóa các tọa độ có trong `civilization.paths`, hoàn `refundPerTile` (mặc định đề xuất `100%` hoặc `50%` — xem Điểm mở #2 Mục 10).

#### D. `ADVANCE_ERA` Cập nhật (`P7.8`)
- Tính `inventoryRefundCoins = sum(item.paidUnitCoins)` trên toàn bộ `civilization.inventory ?? []`.
- **Kiểm tra điều kiện Coins (xem Điểm mở #3 Mục 10):**
  - *Phương án khuyến nghị (Net Check / Hoàn trước trừ sau):* Cho phép chuyển Era nếu **`economy.focusCoins + inventoryRefundCoins >= evaluation.feeCoins`** (hoặc giữ chặt `economy.focusCoins >= evaluation.feeCoins` rồi cộng thêm hoàn Kho — phân tích rõ ở Mục 10).
- Trong giao dịch nguyên tử `['fq_civilization', 'fq_economy']`:
  - `nextCivilization = { ...applyEraAdvance(...), inventory: [] }`
  - Cập nhật `economy.focusCoins = economy.focusCoins + inventoryRefundCoins - evaluation.feeCoins`.
  - Xóa `fq_build_draft` trong `chrome.storage.local` cùng transaction / `onCommitted` so không còn ghost Era cũ.
- Trả về `inventoryRefundCoins` và `refundedItemCount` trong `AdvanceEraResponseData` để toast/banner chúc mừng Era mới hiển thị rõ (ví dụ: *"Đã hoàn 100% +420 Coins từ 3 công trình còn trong Kho"*).

### 2.3. Bảng Mã lỗi Mới (`src/types/errors.ts` & `src/i18n/errorCodes.ts`)
Hiện tại đang có `156` `ErrorCode` (`P7.5`). Dự kiến bổ sung `10` mã mới (đạt **`166` `ErrorCode`s**, kèm `errorTranslator` EN/VI đầy đủ `0` khóa thô):

| Mã `ErrorCode` | Phase | Điều kiện kích hoạt |
|---|---|---|
| `CIV_INVALID_PURCHASE_PAYLOAD` | `P7.8` | Thiếu `definitionId`, `quantity` ngoài `1..20`, hoặc thiếu `clientTxId` |
| `CIV_PURCHASE_ERA_MISMATCH` | `P7.8` | `expectedEra !== civilization.era` khi mua |
| `CIV_INVENTORY_LIMIT_REACHED` | `P7.8` | `placed + inventory + qty` vượt `getBuildingPlacementLimit` của dòng/Era |
| `CIV_INVALID_CONFIRM_PAYLOAD` | `P7.8` | Mảng `placements` rỗng / sai format / `> 20` |
| `CIV_INVENTORY_INSUFFICIENT_STOCK` | `P7.8` | Số lượng ghost xác nhận vượt số còn trong Kho |
| `CIV_BATCH_PLACEMENT_CONFLICT` | `P7.8` | Ghost đụng rìa, đụng ô khóa, đụng nhà khác hoặc đụng ghost khác trong cùng lô |
| `CIV_PATH_ERA_LOCKED` | `P7.9` | Đặt Đường khi đang ở `STONE_AGE` |
| `CIV_PATH_INVALID_CELL` | `P7.9` | Ô Đường nằm ở vùng rừng khóa hoặc đè lên công trình đang có |
| `CIV_PATH_INSUFFICIENT_COINS` | `P7.9` | Thiếu Coins khi vẽ lô Đường |
| `CIV_INVALID_PATH_PAYLOAD` | `P7.9` | Tọa độ Đường không hợp lệ hoặc vượt giới hạn mảng |

---

## 3. Luật Kiểm tra Hợp lệ, Ma trận Va chạm & Hàng đợi Thợ

### 3.1. Công thức Thống nhất Đếm Giới hạn Công trình (`Không Đếm Kép`)
Sửa lỗi tiềm ẩn đếm kép giữa `inventory` và `draft.ghosts`:
- **Tổng sở hữu hiện tại của một dòng (`ownedCount(lineId)`):**
  ```ts
  ownedCount(lineId) = countIn(buildings, lineId) + countIn(inventory, lineId)
  ```
  - Công trình đang xây dở (`place` job) **đã nằm trong `buildings[]`** -> được tính.
  - Ghost đặt thử trong `fq_build_draft` **chỉ là hình chiếu của món trong `inventory[]`** -> **KHÔNG cộng thêm** vào `ownedCount` (nếu cộng sẽ bị đếm đúp!).
- **Trên giao diện Build Bar:** hiển thị `remainingInBar = inventoryCount - draftGhostCount` (để người chơi biết còn bao nhiêu căn chưa đặt ghost lên bản đồ).
- **Trong Shop (`BuildingCatalogPanel`):** hiển thị `Còn có thể mua = maxLimit - (placedCount + inventoryCount)`, kèm badge nhỏ `"Trong Kho: X"` nếu `inventoryCount > 0`.

### 3.2. Ma trận Va chạm 5 Lớp
| Đối tượng đang đặt thử ↓ \ Ô đích chứa → | Rừng khóa / Ngoài map | Đất trống mở khóa | Công trình hoàn thiện / Đang `place` / Đang `upgrade` | Ghost công trình khác (trong cùng draft) | Ô Đường (`Path`) đã đặt | Ô Đang khai hoang (`expand` job) |
|---|---|---|---|---|---|---|
| **Ghost Công trình (`w×h`)** | ❌ Đỏ (`CELL_LOCKED` / `OUT_OF_BOUNDS`) | ✅ Xanh | ❌ Đỏ (`CELL_OCCUPIED`) | ❌ Đỏ (`GHOST_OVERLAP`) | ⚠️ **Theo Điểm mở #1:** Khuyến nghị **✅ Xanh (cho đặt & tự dọn ô Đường bên dưới khi Xác nhận)** | ❌ Đỏ (`CELL_LOCKED`) |
| **Cọ vẽ Đường (`1×1`)** | ❌ Đỏ (bỏ qua khi kéo) | ✅ Xanh | ❌ Đỏ (không vẽ dưới nhà) | ❌ Đỏ (nhường ghost công trình) | ⏭️ No-op (không trừ tiền lại) | ❌ Đỏ |

**Ghi chú về Dân làng đang đi bộ (`map-villagers-layer`):**
- Dân làng chỉ là lớp trình diễn thuần UI (`VillagerWalker`), đi trên mọi ô mở khóa. Đặt công trình hoặc vẽ Đường **không bị chặn** bởi vị trí đứng tức thời của dân làng; khi ô trở thành `building`, AI đi dạo tự né ở bước kế tiếp như hiện tại; **riêng ô Đường `Path` có thể gán trọng số ưu tiên đi bộ cao hơn** ở P7.9 để dân làng thích dạo dọc đường phố!

### 3.3. Luật Hàng đợi Thợ (`FIFO`) & Bất biến Kinh tế Khi Đặt Nhiều Công trình
- Giả sử người chơi đặt `4` ghost công trình A, B, C, D cùng lúc và bấm **Xác nhận / Xây**:
  - Thứ tự `placements[]` giữ nguyên thứ tự đặt ghost (`A → B → C → D`).
  - Lệch tài nguyên thợ & khe:
    - Ví dụ `maxActiveJobs = 6` (`line_council`), đang có `4` dân rảnh, mỗi công trình cần `2` thợ:
      - `A` dùng `2` thợ → **`ACTIVE`** (còn `2` thợ)
      - `B` dùng `2` thợ → **`ACTIVE`** (còn `0` thợ)
      - `C`, `D` vào **`PENDING`** theo đúng thứ tự `FIFO`.
  - Khi người chơi đặt `line_hearth` ở `STONE_AGE` (`0s`, `0` thợ): hoàn thành ngay trong `CONFIRM_PLACEMENTS` (`0` job).
  - **Không có giảm giá/thưởng gộp khi đặt nhiều căn:** giá mỗi căn là tổng chi phí chuẩn ở `startLevel` tại thời điểm mua (đã áp dụng Smith discount đúng như mua lẻ 1 căn); thời gian mỗi job bằng đúng `getEraMatchedPlaceJobSpec` + Mason discount (giữ nguyên trần **`480m`** đặt mới và **`360m`** nâng cấp).
  - **Hủy job sau khi Xác nhận:** hủy một job `'place'` đã xác nhận giữ nguyên luật cũ (`CANCEL_CONSTRUCTION_JOB` xóa công trình dở dang và hoàn tiền theo luật hủy job hiện hành — không đẩy ngược lại vào Inventory để tránh vòng lặp rửa tiền/rửa giảm giá).

---

## 4. Thiết kế Giao diện & Trải nghiệm (`400×600px` Popup)

### 4.1. Cửa hàng (`BuildingCatalogPanel.tsx` & `CivilizationHeader.tsx`)
1. **`CivilizationHeader.tsx`:**
   - Nút chính **`"Xây dựng" / "Build"`** (`civ.header.buildBtn`) đổi thành **`"Mua công trình" / "Purchase Buildings"`** (`civ.header.shopBtn`), icon `ShoppingBag` / `Store` (khác với nút Xây dựng ở thanh nav để không nhầm 2 nút trùng tên).
   - Bỏ `"Placement Mode Active"` banner ở trên đầu header (vì việc chọn/đặt ghost nay nằm ở **Thanh Xây dựng ngang sát đáy**!).
2. **`BuildingCatalogPanel.tsx`:**
   - Tiêu đề đổi thành **`Cửa hàng Công trình / Building Shop`**.
   - Mỗi thẻ công trình giữ nguyên thông tin sprite, `startLevel`, chi phí, thời gian, đa hiệu ứng, cảnh báo trần `O4`, và bổ sung ở góc phải dưới:
     - **Chỉ số còn hạn mức + trong Kho:** ví dụ `Đã đặt 1/4 · Trong Kho: 1` (chỉ hiện `Trong Kho` khi `> 0`).
     - **Bộ chọn số lượng (`Quantity Stepper`):** `[-] [ 1 ] [+] [MAX]`, bị kẹp trong `[1, remainingQuota]`, cập nhật tức thì **`Tổng giá = unitCost × qty`** và vô hiệu hóa nút mua nếu `playerCoins < totalCost`.
     - **Nút CTA:** đổi `"Xây" / "Build"` → **`"Mua vào Kho (×N · 450C)"`** (khi mua xong giữ panel mở + hiện banner/toast nhanh *"Đã thêm ×N vào Kho — mở Xây dựng ở bản đồ để đặt"* + nút tắt **"Đặt ngay →"** đóng Shop và mở Build Bar!).

```
+----------------------------------------------+  <- Popup width = 400px
| Cửa hàng Công trình            [x]           |
| Lv.14 · 3,450C · 1,240m                      |
+----------------------------------------------+
| [Stone][Bronze][Iron][Classical][Medieval]   |
| [Tất cả] [Trang trí] [Hỗ trợ] [Kinh tế]      |
+----------------------------------------------+
| +------------------------------------------+ |
| | [32x32] Kho Lương Sàn [Lv.23]   3,029C   | |
| |  Kinh tế · 2x2 · Max Lv.30 · 2 thợ · 480m| |
| |  ★ Thưởng Coin +184%                     | |
| |  Đã có: 2/4 (Trong Kho: 1)               | |
| |  Số lượng: [-] [2] [+] [MAX]             | |
| |           [ Mua vào Kho · 6,058C ]       | |
| +------------------------------------------+ |
|  ...                                         |
+----------------------------------------------+
```

### 4.2. Nút `Xây dựng / Build` trên Tab Map & Popup Ngang Sát Bottom Nav
Xem lại cấu trúc `PopupShell` (`src/App.tsx:258`, `400×580..600px`) và `Navbar.tsx` (`h-[64px]` với `5` cột `[Quests, Focus, Map (giữa, 1.6fr), Awards, Stats]`):
- **Nút `Xây dựng / Build`:** đặt **chính giữa ngay phía trên nút `Map` của `Navbar`** (`bottom-[68px] left-1/2 -translate-x-1/2 z-20`, chỉ hiển thị khi `activeTab === 'map'` và **ẩn** khi đang ở Expansion mode `isExpansionMode` hoặc modal đang mở).
  - Nút hiển thị icon `Hammer` + chữ **`Xây dựng`** + **badge số lượng tổng trong Kho** (ví dụ `3`) hoặc chấm nhỏ nếu có draft chưa xác nhận (`Nháp: 2`).
- **Popup Ngang Xây dựng (`HorizontalBuildBar`):** khi bấm nút **Xây dựng**, popup bung mượt theo chiều ngang sát trên `Navbar` (`bottom-[64px] inset-x-0 z-25`, cao khoảng `~104px` gồm hàng công cụ + hàng item cuộn ngang), nhường trọn `~350px` phía trên cho bản đồ nhìn rõ để đặt ghost!
- **Phối hợp vị trí với Camera Toolbar (`map-controls-toolbar` ở `bottom-2.5 right-2.5`):**
  - Khi Build Bar **đóng**: `map-controls-toolbar` nằm ở `bottom-2.5 right-2.5` như cũ, nút `Xây dựng` nằm gọn ở `bottom-2.5 left-1/2 -translate-x-1/2` (không đè lên toolbar góc phải vì popup rộng `400px`, toolbar rộng `~136px`, nút Xây dựng rộng `~110px`).
  - Khi Build Bar **mở**: `map-controls-toolbar` tự động nâng lên `bottom-[112px] right-2.5` (`transition-[bottom] duration-150`) để luôn bấm Zoom/Recenter được trong khi đang đặt công trình!

```
+----------------------------------------------+ 400px wide
| [Era] +454% · 3.45K · 2,820m · 6/12 [Mở][Mua]| <- CivilizationHeader (~52px)
+----------------------------------------------+
| [4 chunks · 12 nhà]           [☀ Ban ngày]   | <- Top HUDs
|                                              |
|         BẢN ĐỒ ĐẤT & CÔNG TRÌNH              |
|     +--------+     +--------+                |
|     | [Ghost]| [x] | Đường  |                | <- Ghost mờ + nút [x] xóa từng ô
|     |  mờ    |     | nháp   |                |
|     +--------+     +--------+                |
|                                  [-][100%][+]| <- map-controls-toolbar tự đẩy lên
+----------------------------------------------+
| [Nháp: 2] [Xóa hết]  [Hủy] [Xác nhận Xây(2)] | <- Thanh thao tác Build Bar (~34px)
| < [Lò(×1)] [*Kho(×2)] [Đường 4C] [Tẩy] >     | <- Danh sách Kho cuộn ngang (~68px)
+----------------------------------------------+
|  Nhiệm vụ | Tập trung | [Bản đồ] | Thành tựu | <- Navbar (64px)
+----------------------------------------------+
```

**Khi Build Bar ĐÓNG (mặc định trên tab Map):**
```
|                                  [-][100%][+]| <- bottom-2.5 right-2.5
|                [ 🔨 Xây dựng (3) ]           | <- Ngay trên tab Bản đồ (bottom-2.5 center)
+----------------------------------------------+
|  Nhiệm vụ | Tập trung | [Bản đồ] | Thành tựu | <- Navbar (64px)
+----------------------------------------------+
```

### 4.3. Luồng Tự động Chọn, Bấm Lại Để Bỏ Chọn, và Khóa Pan Bản đồ
1. **Mở Build Bar:**
   - Nếu `draft.selectedItemKey` vẫn hợp lệ (`remainingInBar > 0` hoặc `'path'` đã mở khóa): khôi phục lựa chọn đó.
   - Nếu chưa chọn gì: **tự động chọn item đầu tiên còn số lượng `> 0`** trong Kho (nếu Kho rỗng nhưng Đường đã mở ở Era 2+ -> vẫn để `null` hoặc chọn Đường? **Khuyến nghị:** chỉ auto-select công trình trong Kho; nếu Kho = `0`, hiện gợi ý *"Kho đang trống — Bấm để mở Cửa hàng"* + thẻ Đường bên cạnh để người chơi chủ động bấm nếu muốn vẽ Đường).
2. **Bấm vào thẻ đang chọn lần nữa (Toggle Deselect):**
   - Chuyển `selectedItemKey = null` -> **Mở khóa pan/kéo bản đồ** để người chơi kéo sang vùng đất khác hoặc chỉnh góc nhìn!
3. **Bấm vào thẻ khác hoặc khi số lượng item đang chọn giảm về `0` sau khi đặt ghost cuối cùng:**
   - Khi vừa đặt xong ghost cuối cùng của công trình A (`remainingInBar === 0`): tự động nhảy sang công trình tiếp theo còn `> 0` trong Kho (hoặc `null` nếu đã đặt hết sạch, tự mở lại pan bản đồ).
4. **Hành vi Ghost trên Bản đồ (`MapGridView`):**
   - Khi đang chọn item (`selectedItemKey !== null`):
     - Rê chuột trên ô map hiện khung **footprint (`green` hợp lệ / `red` vi phạm + tooltip ngắn lý do)**.
     - Bấm chuột (`pointerup` không kéo) đặt **1 ghost mờ** (`opacity-60`, viền nét đứt sáng + sprite công trình đúng level band + nút nhỏ **`×` ở góc trên phải ghost** để xóa riêng từng ghost).
     - Bấm thẳng vào một ghost đã đặt (khi đang chọn công trình khác hoặc không chọn gì) cho phép chọn ghost đó rồi nhấn **`Delete` / `Backspace`** để xóa, hoặc bấm trực tiếp nút `×` trên góc ghost.
     - Click vào **chữ/nút công trình đã xây sẵn** khi đang trong Build mode: chặn mở modal chi tiết lúc đang giữ item đặt (tránh nhầm), hoặc cho hover hiện đỏ `CELL_OCCUPIED`.
5. **Bấm ra ngoài Popup / Đóng Extension (`Click Outside / Close`):**
   - Lưu `fq_build_draft` xuống `chrome.storage.local` -> **bảo toàn nguyên vẹn 100% các ghost đang đặt thử** khi mở lại popup Chrome hoặc chuyển qua tab `Focus` rồi quay lại `Map`!
   - Nút **`Đóng / Thu gọn`** đóng Build Bar (vẫn giữ ghost nếu muốn, hoặc hiển thị badge `"Nháp: N"` trên nút `Xây dựng` ở trên tab Map để người chơi thấy ngay mình còn bản nháp chưa xác nhận!).
   - Nút **`Hủy` / `Xóa hết`**: xóa toàn bộ ghost về lại số lượng sẵn có trong Kho (không hoàn Coins vì đồ vẫn thuộc Kho).

### 4.4. Bảng Phản hồi Tương tác Con trỏ & Bàn phím

| Trạng thái Build Mode | Kéo chuột (`Pointer Drag`) trên Map | Bấm chuột (`Tap / Click`) trên Map | Cuộn chuột (`Wheel`) | Phím `Esc` | Phím `Delete / Backspace` | Phím `Enter` |
|---|---|---|---|---|---|---|
| **Build Bar ĐÓNG** | ✅ Pan bản đồ bình thường | Bấm mở chi tiết công trình | ✅ Zoom | — | — | — |
| **Build Bar MỞ · Không chọn item (`null`)** | ✅ **Pan bản đồ bình thường** | Chọn ghost (nếu bấm trúng ghost) | ✅ Zoom | Đóng Build Bar (giữ draft) | Xóa ghost đang focus (nếu có) | Confirm nếu có draft |
| **Build Bar MỞ · Đang chọn Công trình** | ❌ **Tắt Pan** (drag bị bỏ qua an toàn, không làm trôi map) | Đặt ghost tại tọa độ con trỏ (nếu xanh) | ✅ Zoom | Bỏ chọn item → nếu đã `null` thì đóng Build Bar | Xóa ghost gần nhất / đang chọn | Confirm (`CONFIRM_PLACEMENTS`) |
| **Build Bar MỞ · Đang chọn Đường (`Path`)** | ❌ **Tắt Pan · Kéo để vẽ Đường liên tục** | Đặt `1` ô Đường | ✅ Zoom | Bỏ chọn Đường | — | Confirm (nếu đang draft) |
| **Build Bar MỞ · Đang chọn Tẩy Đường (`Eraser`)** | ❌ **Tắt Pan · Kéo để xóa Đường liên tục** | Xóa `1` ô Đường | ✅ Zoom | Bỏ chọn Tẩy | — | — |

**Khả năng tiếp cận (`Accessibility`) & Phóng to/thu nhỏ:**
- Thanh Build Bar dùng `role="toolbar"`, các thẻ dùng `aria-pressed`, số lượng và lỗi dùng `aria-live="polite"`.
- Tận dụng `pointerdown / pointermove / pointerup / setPointerCapture` thay cho cặp `mouse*` rời rạc để mượt trên cả chuột, trackpad laptop và màn hình cảm ứng.

### 4.5. Cảnh báo `EraAdvanceModal` (Hoàn tiền 100% Kho khi Chuyển Era)
Trong `EraAdvanceModal.tsx` bước xác nhận 2 (`isConfirmStep`):
- Nếu `inventory.length > 0` hoặc có `draft.ghosts.length > 0`, chèn khung thông báo rõ ngay dưới `era-confirm-grace-note`:
  - **Tiếng Việt:** *"Chuyển sang {targetEra} sẽ tự động hoàn 100% Coins (+{refundCoins}C) cho {itemCount} công trình chưa đặt trong Kho và xóa bản nháp đặt thử hiện tại."*
  - **English:** *"Advancing to {targetEra} will automatically refund 100% Coins (+{refundCoins}C) for {itemCount} unplaced building(s) in your Inventory and clear any draft placements."*

---

## 5. Thiết kế Đường (`Path`) — Auto-Tiling, Drag Brush & Era Reskin

### 5.1. Thuộc tính Cốt lõi
- **Mở khóa:** Từ **Era 2 (`BRONZE_AGE`)** (`STONE_AGE` chưa có đường lát, giữ đúng thẩm mỹ tiền sử cỏ/đất nện tự nhiên).
- **Kinh tế & Chỉ số:** `0` CoinBonus, `0` giảm giá, `0` XP, `0` slot thợ, `0` slot xây dựng (`ACTIVE_JOB_SLOTS`), `0` giới hạn đặt tối đa riêng (giới hạn tự nhiên = tổng số ô đất trống đã mở khóa).
- **Thi công:** `1×1`, **đặt tức thì (`0s`, `0` thợ, không tạo `ConstructionJob`)**. Mua vào Kho (`PATH_ITEM_ID = 'path'`) trước rồi rải kéo qua `fq_build_draft.draftPaths` và chốt cùng công trình bằng **`CONFIRM_PLACEMENTS`**.
- **Lưu phong cách theo Era khi đặt (`P7.9` đã chốt):** Khác với phác thảo P7.7 tự reskin toàn bộ, quyết định chốt ở `P7.9` (`schema v12 / civ v7`) giữ **nguyên `era` của từng ô `PathTileRecord` đã đặt** sau khi chuyển Era (tôn vinh dấu ấn từng thời kỳ trên bản đồ), trong khi **đường chưa đặt trong Kho được hoàn 100% Coins khi `ADVANCE_ERA`**, và tẩy/ghi đè đường đã đặt (`REMOVE_PATHS` hoặc nhà đè) trả tile về lại Kho với **0 Coin hoàn ra ví**.

### 5.2. Chủ đề Mỹ thuật Đường qua Era 2–6 (và Hướng Era 7–11)
Toàn bộ sprite Đường tuân thủ bảng màu **26 màu `TINY_TOWN_ALLOWED_HEXES`** (`spriteData.ts:10`) ở kích thước gốc `16×16 px` / ô (lưu ý: `tilemap_packed.png` hiện tại của Tiny Town chưa có đầy đủ 16 biến thể đường nối ngã tư cho mọi chất liệu, nên cần vẽ bộ tile Đường riêng sạch sẽ hoặc ghép 1 sheet chuẩn cho mỗi Era):

| Era | Chất liệu & Tên Đường | Chủ đạo màu (trong 26 màu Tiny Town) | Thẩm mỹ đặc trưng |
|---|---|---|---|
| **Era 1: Stone** | *(Chưa mở khóa)* | — | Chỉ có mảng đất/cỏ tự nhiên `M1–M6` |
| **Era 2: Bronze** | **Đường đất nện viền sỏi** (*Beaten Earth & Pebble Track*) | `c` (`#cf8254`), `t` (`#eaa56c`), `b` (`#bd6c4a`), điểm hạt `g` (`#8b9bb4`) | Mềm mại, mép không quá thẳng, hòa vào kiến trúc gạch bùn Cận Đông |
| **Era 3: Iron** | **Đường đá dăm đầm** (*Iron Dressed Cobble*) | `g` (`#8b9bb4`), `S` (`#5a6988`), `w` (`#c0cbdc`), khe đất `d` | Lát đá tảng thô màu xám xanh sắc nét, khớp đại sảnh & cầu dẫn nước |
| **Era 4: Classical** | **Đường phiến đá La Mã có bó vỉa** (*Roman Flagstone Road*) | `w` (`#c0cbdc`), `g` (`#8b9bb4`), `W` (`#ffffff`), viền `S` (`#5a6988`) | Phiến đá chữ nhật sáng màu, hai bên có lề bó vỉa nổi rõ |
| **Era 5: Medieval** | **Đường lát cuội Trung Cổ** (*Medieval Cobblestone Street*) | `g` (`#8b9bb4`), `T` (`#52607c`), `S` (`#5a6988`), điểm đất `b` | Đá cuội tròn đan xen dày đặc kiểu quảng trường phố cổ |
| **Era 6: Renaissance** | **Đại lộ gạch xương cá / cẩm thạch** (*Renaissance Brick Promenade*) | `r` (`#c34b35`), `a` (`#f28462`), viền `w` (`#c0cbdc`), `W` (`#ffffff`) | Gạch nung đỏ đất nung xếp họa tiết + dải cẩm thạch trắng sáng |
| **Era 7–11** *(Định hướng)* | Industrial (Đá bazan/ray sắt nhỏ), Early Modern (Nhựa đường vạch trắng), Modern (Vỉa hè bê tông + nhựa mịn), Futuristic (Sàn hợp kim led mảnh), Interplanetary (Lối đi hợp kim trắng viền cam/cyan) | Mở rộng `PATH_TILE_SHEET_REGISTRY` theo nguyên tắc **2 Era / 1 skin** từ Era 7–11 giống công trình | Giữ nguyên hệ bitmask `0..15`, chỉ thay bảng tile nguồn |

### 5.3. Hệ thống Auto-Tiling `4-bit Cardinal Bitmask (16 Tile Nền) + 4 Mảnh Góc (Corner Notch Overlay · P7.9b)`
Dùng mặt nạ 4 hướng kề trực giao (North/East/South/West) cho 16 tile nền khít góc + 4 mảnh góc phụ (`NE = 1, SE = 2, SW = 4, NW = 8`) để dải đường `2×N` / `3×3` liền khối không lỗ cỏ, đồng thời giữ bo góc trong cho góc cua chữ L, ngã ba T, ngã tư và vòng rỗng:

```ts
// Quy ước bitmask: Bắc = 1, Đông = 2, Nam = 4, Tây = 8
export function computePathBitmask(coord, occupiedPathKeys): PathBitmask { ... }

// P7.9b: Mảnh góc vẽ đè lên nền khít IFF 2 hướng kề cùng là Đường VÀ ô chéo KHÔNG phải Đường
// NE=1 (N && E && !NE), SE=2 (E && S && !SE), SW=4 (S && W && !SW), NW=8 (W && N && !NW)
export function computePathCornerMask(coord, occupiedPathKeys, bitmask?): PathCornerMask { ... }
```

| Bitmask | Kết nối | Hình dạng ô | Bitmask | Kết nối | Hình dạng ô |
|---:|---|---|---:|---|---|
| `0` | Không | Ô đá/đất tròn đơn lẻ | `8` | W | Đầu cụt mở sang Tây |
| `1` | N | Đầu cụt mở lên Bắc | `9` | N + W | Góc cua Bắc–Tây (góc nền khít + notch NW nếu thiếu ô chéo) |
| `2` | E | Đầu cụt mở sang Đông | `10` | E + W | **Đường thẳng Ngang** |
| `3` | N + E | Góc cua Bắc–Đông (góc nền khít + notch NE nếu thiếu ô chéo) | `11` | N + E + W | **Ngã ba chữ T** (hướng Bắc) |
| `4` | S | Đầu cụt mở xuống Nam | `12` | S + W | Góc cua Nam–Tây (góc nền khít + notch SW nếu thiếu ô chéo) |
| `5` | N + S | **Đường thẳng Dọc** | `13` | N + S + W | **Ngã ba chữ T** (hướng Tây) |
| `6` | E + S | Góc cua Đông–Nam (góc nền khít + notch SE nếu thiếu ô chéo) | `14` | E + S + W | **Ngã ba chữ T** (hướng Nam) |
| `7` | N + E + S | **Ngã ba chữ T** (hướng Đông) | `15` | N + E + S + W | **Ngã tư / Ruột khối đặc** (`256px` mặt đường, 0 viền trong) |

- **Bố cục Sheet PNG `64×80 px` (`PATH_ERA_SPRITESHEET_HOOKS`, cập nhật cho `P8.4`):**
  - Hàng `0..3` (`y = 0..63`): `16` tile nền `16×16` nối kề khít góc (mọi cặp hướng kề nối cùng lúc điền vuông góc phần tư góc chung, không vẽ viền nối).
  - Hàng `4` (`y = 64..79`): `4` mảnh góc đè (`cột 0 = NE`, `1 = SE`, `2 = SW`, `3 = NW`), gồm phần cắt cỏ `6` pixel khớp biên hàng xóm + viền bo `borderChar` + vát `trimChar`. Hỗ trợ fallback an toàn cho sheet cũ `64×64`.
  - `cornerMask` tính động hoàn toàn (giống `bitmask`), **không lưu xuống storage** (`schema v12 / civ v7` giữ nguyên).

*Lưu ý về giao tiếp với Công trình:* Tương tự các game pixel city-builder (Townscaper / Tiny Town), có thể cân nhắc thêm rule tùy chọn ở UI (chỉ visual, không đổi data): nếu ngay phía trên `(x, y - 1)` là mặt tiền cửa một công trình đang tồn tại, không cần nối bit, vì 16 mẫu đường đã ôm sát viền rất đẹp và **0 tạo ngoại lệ phức tạp**.

### 5.4. Drag-to-Paint (`4-Connected Interpolation`) & Quy trình Vẽ Đường
Khi người chơi kéo chuột nhanh qua màn hình (`pointermove`), browser thường nhảy cách tọa độ ô (tạo lỗ hổng chéo). Thuật toán nội suy **Manhattan 4-hướng** nối liền giữa `(prevCell)` và `(currCell)`:
```ts
function interpolateManhattanPath(from: GridCoordinate, to: GridCoordinate): GridCoordinate[] {
  const result: GridCoordinate[] = [];
  let x = from.x;
  let y = from.y;
  while (x !== to.x || y !== to.y) {
    if (Math.abs(to.x - x) >= Math.abs(to.y - y)) {
      x += Math.sign(to.x - x);
    } else {
      y += Math.sign(to.y - y);
    }
    result.push({ x, y });
  }
  return result;
}
```
- **Hai mô hình commit Đường (trình bày quyết định ở Mục 10 #4):**
  - **Phương án Khuyến nghị A (Live Drag + Commit khi thả chuột `pointerup`):** Trong lúc giữ chuột kéo, UI hiển thị nét Đường + auto-tile tạm thời + badge giá trực tiếp (ví dụ `+12 ô · 48C`, đỏ nếu vượt số Coins đang có). Ngay khi nhả chuột, gọi `PLACE_PATHS` (hoặc `REMOVE_PATHS`) — vì Đường xây `0s`, `0` thợ nên phản hồi ngay lập tức giúp người chơi chỉnh sửa tự nhiên.
  - **Phương án Thay thế B (Gộp chung vào Draft Ghost + Nút Xác nhận Xây):** Đường giữ ở `fq_build_draft.draftPaths` cho tới khi bấm `Xác nhận Xây` chung với công trình. Ưu điểm là 100% thống nhất nút Xác nhận/Hủy; nhược điểm là thao tác lát đường + xóa thử nhiều nét nhỏ sẽ chậm thêm 1 bước bấm Xác nhận.

### 5.5. Thứ tự Lớp Render & Hiệu năng (`TerrainBitmapCanvas`)
- Đường được vẽ **bên trong chính `TerrainBitmapCanvas`** (hoặc canvas thứ 2 nằm ngay trên `TerrainBitmapCanvas` ở `z-[0.5]`, **dưới `map-interaction-grid` (`z-[1]`), dưới `Buildings` (`z-10`), dưới `map-villagers-layer` (`z-[11]`), và dưới `MapLightingOverlay` (`z-[14]`)**).
- **Lợi ích quyết định:**
  1. Giữ nguyên nguyên tắc **`0` đường nứt seam khi zoom `0.5×..2.0×`** vì vẽ chung không gian integer `16×16` pixel của bitmap.
  2. Đường **chịu đúng chu kỳ Ngày/Đêm `P8.1`** (tối lại tự nhiên vào ban đêm và hửng sáng trong quầng đèn của `line_hearth`, `line_dwelling`, `line_keep` ở `MapLightingOverlay`).
  3. **Cache key:** bổ sung hash danh sách `paths` vào `TerrainBitmapPlan.contentKey` để kéo/zoom camera không bao giờ vẽ lại bitmap (`0` lag).

---

## 6. Kinh tế Đường & Kết quả Mô phỏng Ngân sách (Chỉ-Đọc)

### 6.1. Bảng Giá Đường Đề xuất (Era 2–11)
Thiết kế giá mỗi ô Đường (`1×1`) theo nguyên tắc **đồ trang trí nhẹ nhàng (~0.3%–1.5% ngân sách Era cho `20–50` ô)** — đủ có giá trị lựa chọn (không spam miễn phí vô hạn từ giây đầu Bronze), nhưng không bao giờ làm chậm tiến độ Era.

| Era | Tên Era | Giá đề xuất (`C` / ô) | Chi phí `20` ô | Chi phí `50` ô | Chi phí `100` ô | Ghi chú hoàn tiền khi Tẩy (`100%` / `50%`) |
|---|---|---:|---:|---:|---:|---|
| **1** | `STONE_AGE` | *(Khóa)* | — | — | — | Chưa mở khóa Đường |
| **2** | `BRONZE_AGE` | **`2C`** | `40C` | `100C` | `200C` | `2C` / `1C` |
| **3** | `IRON_AGE` | **`4C`** | `80C` | `200C` | `400C` | `4C` / `2C` |
| **4** | `CLASSICAL` | **`6C`** | `120C` | `300C` | `600C` | `6C` / `3C` |
| **5** | `MEDIEVAL` | **`8C`** | `160C` | `400C` | `800C` | `8C` / `4C` |
| **6** | `RENAISSANCE` | **`10C`** | `200C` | `500C` | `1,000C` | `10C` / `5C` |
| **7** | `INDUSTRIAL` *(dự kiến)* | **`14C`** | `280C` | `700C` | `1,400C` | Tự reskin miễn phí khi sang Era |
| **8** | `ELECTRIC` *(dự kiến)* | **`18C`** | `360C` | `900C` | `1,800C` | Tự reskin miễn phí khi sang Era |
| **9** | `MODERN` *(dự kiến)* | **`24C`** | `480C` | `1,200C` | `2,400C` | Tự reskin miễn phí khi sang Era |
| **10** | `FUTURISTIC` *(dự kiến)* | **`30C`** | `600C` | `1,500C` | `3,000C` | Tự reskin miễn phí khi sang Era |
| **11** | `INTERPLANETARY` *(dự kiến)* | **`40C`** | `800C` | `2,000C` | `4,000C` | Tự reskin miễn phí khi sang Era |

### 6.2. Kết quả Mô phỏng Độc lập từ `scripts/simulateEra5.ts` & Ngân sách Thực tế
Đã chạy kiểm chứng trực tiếp `npx tsx scripts/simulateEra5.ts` (giữ nguyên toàn bộ sản phẩm) và chạy tính toán đối chiếu chỉ-đọc với `ERA_CONFIG_TABLE`:
- **Baseline Golden hiện hành (`2h/ngày` `OPTIMAL_AGGRESSIVE`):**
  - `S→B: 5.0d | B→I: +8.0d (d13) | I→C: +14.5d (d28) | C→M: +23.0d (d51) | M→R: +31.0d (d82) | R→Ind: +41.0d (d123)`
- **Tác động lên Đường tới hạn (`Critical Path Delta`):** **`0.00%` (lệch `0` ngày)** — do Đường có `0` buff/thu nhập, lộ trình tối ưu không mua Đường nên giữ nguyên 100% mốc `5.0d / +8.0d / +14.5d / +23.0d / +31.0d / +41.0d`.
- **Tỷ trọng Ngân sách khi người chơi trang trí thực tế (`2h/ngày`, mỗi phiên `60m` Countdown):**

| Era | Giá / ô | Thu nhập TB phiên `60m` | Tổng ngân sách ước tính suốt Era (`OPTIMAL`) | `20` ô (% Era) | `50` ô (% Era) | `100` ô (% Era) | Quy đổi `50` ô thành số phiên `60m` |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Era 2 Bronze** (`8.0d`) | `2C` | `405C` | `~6,480C` | **`0.62%`** | **`1.54%`** | **`3.09%`** | `0.25` phiên (`~15p`) |
| **Era 3 Iron** (`14.5d`) | `4C` | `540C` | `~15,660C` | **`0.51%`** | **`1.28%`** | **`2.55%`** | `0.37` phiên (`~22p`) |
| **Era 4 Classical** (`23.0d`) | `6C` | `678C` | `~31,188C` | **`0.38%`** | **`0.96%`** | **`1.92%`** | `0.44` phiên (`~26p`) |
| **Era 5 Medieval** (`31.0d`) | `8C` | `805C` | `~49,910C` | **`0.32%`** | **`0.80%`** | **`1.60%`** | `0.50` phiên (`~30p`) |
| **Era 6 Renaissance** (`41.0d`) | `10C` | `925C` | `~75,850C` | **`0.26%`** | **`0.66%`** | **`1.32%`** | `0.54` phiên (`~32p`) |

**Biện pháp chống người chơi lỡ tiêu sạch Coins sát giờ chuyển Era:**
- Trên Cửa hàng (`BuildingCatalogPanel`) và khi kéo cọ Đường: nếu `isEraAdvanceMinutesMet && playerCoins < feeCoins`, hiện dải nhắc mềm 1 dòng: *"Còn thiếu {gap}C để chuyển sang {nextEra} ({coins}/{feeCoins}C)"* (chỉ thông tin, không khóa quyền mua).

---

## 7. Thiết kế Nền theo Era (`Hướng B`) & Tương thích Địa hình/Ánh sáng

### 7.1. Kiến trúc `ERA_GROUND_REGISTRY` & Nguyên tắc Hướng B
Hiện tại `terrainDecor.ts` và `terrainBitmapRenderer.ts` vẽ cứng 1 bộ cỏ/đất Tiny Town (`REUSED_TINY_TOWN_TILES`: `0/1/2` grass, `12-14/24-26/36-38` dirt patch, `17` sprout, `29` mushroom, `43` mossy stone, `5` bush, và cây rừng khóa `M1–M6` phủ `LOCKED_FOREST_DARKEN_OPACITY = 0.44`).
Hướng B nâng cấp nền theo Era mà **giữ nguyên 100% logic chunk `4×4`, hạt giống `TERRAIN_DECOR_SEED = 5202402`, và cảm giác nhất quán toàn bản đồ**.

### 7.2. Bảng Nền Theo Era (`Era 1–6` Chi tiết + `Era 7–11` Định hướng)
| Era | Nền chính (Unlocked Ground) | Viền & Chuyển tiếp Rừng Khóa | Chi tiết trang trí rải rác (Micro-decor) |
|---|---|---|---|
| **Era 1: Stone** | **Giữ nguyên 100% Tiny Town hiện tại** (cỏ xanh `#84c669`, cụm cỏ `1`, hoa `2`, mảng đất `12-42`) | Rừng cây xanh + mùa thu `M1–M6` + scrim tối `0.44` | Mầm `17`, nấm `29`, đá rêu `43`, bụi `5` |
| **Era 2: Bronze** | **Đồng cỏ Địa Trung Hải ấm hơn / thảo nguyên vàng nắng** (cỏ olive nhạt `#84c669`/`#65a556` pha mảng đất khô `c`/`t`) | Rừng khóa giữ cây Tiny Town, nền dưới cây chuyển tông olive sẫm cho khỏi lệch biên | Sỏi cát, bụi cỏ khô nhỏ, giữ mảng đất dưới chân nhà màu `c`/`t` |
| **Era 3: Iron** | **Cỏ thảo nguyên ôn đới đầm sắc & đá xám rải** (xanh lá đậm `#65a556` xen cỏ `#84c669` + vệt đá `g`) | Cây rừng giữ độ tối `0.44`, thêm mảng đá rêu ở rìa vùng mở | Đá cuội nhỏ, dương xỉ xanh đậm |
| **Era 4: Classical** | **Đồng cỏ sáng kiểu Ý–Hy Lạp & mảng đá vôi trắng** (xanh tươi `#8bd87d`/`#84c669` sạch sẽ, mảng đất lát thưa nhạt) | Cây rừng tỉa gọn/bụi oliu sáng hơn chút ở rìa tiếp giáp | Hoa trắng/vàng nhỏ, phiến đá vôi vỡ |
| **Era 5: Medieval** | **Thảm cỏ xanh sẫm kiểu châu Âu Trung Cổ & lối đất ẩm** (`#479f4a`/`#65a556` tạo độ tương phản với lâu đài đá xám `w`/`g`) | Rừng thông/sồi sẫm đậm chất cổ tích khớp `M1–M6` | Nấm, hoa dại, cụm rêu |
| **Era 6: Renaissance** | **Cỏ công viên Phục Hưng tỉa gọn** (`#84c669`/`#8bd87d` với mảng lát sỏi sáng `#c0cbdc` quanh trục) | Hàng rào cây xanh + rừng ngoài phủ scrim tối `0.44` giữ nguyên khung sâu | Khóm hoa cân đối, đá trang trí sáng |
| **Era 7–11** *(Định hướng)* | **Era 7–8 (Industrial / Electric):** cỏ sẫm + bụi than đá/đất xám lát; **Era 9 (Modern):** bãi cỏ đô thị + vỉa đá sạch; **Era 10 (Futuristic):** nền xám xanh công nghệ + thảm thực vật thủy canh; **Era 11 (Interplanetary):** đất đỏ/regolith xám-tím ngoại hành tinh + vòm cây | Rừng khóa tự chuyển thành rừng thông công nghiệp → dải đá/địa hình ngoài khí quyển (`terrainTint` / sheet riêng `2 Era / 1 skin`) | Đinh tán/cụm đá thiên thạch/tinh thể nhỏ |

### 7.3. Hai Phương án Chuyển tiếp Nền Khi Chuyển Era (`So sánh & Đề xuất`)
| Tiêu chí | **Phương án A (KHUYẾN NGHỊ): Đổi nền toàn map + giữ rừng tối `0.44` hòa sắc** | Phương án B: Chỉ đổi nền ở các chunk đã mở khóa (phần rừng khóa giữ xanh Stone) |
|---|---|---|
| Thẩm mỹ tổng thể | **Hòa quyện 100%, không bị "vá hình chữ nhật" quanh ranh giới rừng** | Ở Bronze/Classical/Medieval bị lộ đường viền gắt giữa đất vàng/đá mới và thảm cỏ xanh nguyên thủy bên ngoài |
| Chi phí vẽ & code | Chỉ 1 ground lookup theo `era`, `renderTerrainBitmap` vẫn chạy 1 pass | Phải vẽ thêm tile biên (border autotile) giữa 2 hệ nền khác nhau (`+16` tile chuyển tiếp mỗi Era!) |
| Câu chuyện game | Toàn vùng đất bước sang kỷ nguyên mới (khí hậu/canh tác/cảnh quan thay đổi) | "Vùng khai hoang" văn minh hóa dần từng ô |
| Tương thích `MapLightingOverlay` | **100% tương thích**, không xuất hiện khung sáng/tối vuông quanh vùng đất mở | Tương thích nhưng ban đêm lộ ranh giới màu nền |

→ **Khuyến nghị mặc định:** Chọn **Phương án A (Đổi nền toàn bản đồ theo `era`)**, kết hợp giữ `LOCKED_FOREST_DARKEN_OPACITY = 0.44` và cây rừng Tiny Town (với Era 1–6 chỉ cần thay bộ grass/dirt/stone base tiles hoặc shader/palette tint nhẹ là đồng bộ ngay). Nếu Chủ dự án muốn cảm giác "khai phá tới đâu văn minh hóa tới đó", **Phương án B** vẫn sẵn sàng bằng `isUnlocked ? getEraGroundDecor(...) : getStoneForestDecor(...)` ở `terrainDecor.ts` và thêm dải viền cỏ chuyển tiếp.

### 7.4. Ngân sách Art (`Art Budget`) cho Chủ dự án (`P7.9` + `P8.4`)
- **Với Đường (`P7.9` — Era 2–6):**
  - Mỗi Era cần `16` biến thể `16×16 px` (có thể đóng gói gọn thành **1 tấm ảnh `64×64 px` (`4×4` ô `16×16`) hoặc `256×16 px`** mỗi Era → **5 tệp nhỏ cho Era 2–6**).
  - **Trong lúc chờ Chủ dự án vẽ sprite Đường thật:** dùng bộ sinh **matrix fallback theo bảng màu 26 màu `TINY_TOWN_PALETTE`** (giống cách `P8.2c` hay placeholder trước đây) để `P7.9` hoạt động & test được 100% ngay lập tức, sau đó ghép PNG thật vào không sửa 1 dòng logic!
- **Với Nền theo Era (`P8.4` — Era 2–6):**
  - Era 1 giữ 100% Tiny Town hiện tại (`0` vẽ thêm).
  - Mỗi Era 2–6 cần khoảng **`6–8` ô `16×16 px`**: `3` biến thể nền chính (`plain`, `tuft`, `accent`), `2` micro-decor (`pebble/flower`, `stone`), `1–3` ô mảng nền chuyển tiếp (`dirt/plaza patch`). Tổng cộng **`~30–40` ô `16×16`** cho cả 5 Era (hoặc dùng `palette-remapped Tiny Town` làm fallback hoàn toàn miễn phí ngay trong `P8.4`, thay thế dần bằng PNG vẽ tay!).

---

## 8. Lộ trình Triển khai Phân kỳ (`P7.8`, `P7.9`, `P8.4`)

Đề xuất giữ thành **3 mốc độc lập** trên Roadmap (không dồn chung vào 1 PR khổng lồ), giúp kiểm soát rủi ro migration, test và QA Chrome từng bước:

| Mốc | Nội dung trọng tâm | Đề xuất chia nhỏ? | Tệp dự kiến chạm tới | Kiểm định & Rủi ro chính |
|---|---|---|---|---|
| **`P7.8a` (`✅🧪`)** | **Cửa hàng (Shop) + Kho (`inventory[]`) + `PURCHASE_BUILDINGS` / `CONFIRM_PLACEMENTS` + Hoàn 100% Era Advance + Schema `v11` / civ `v6`** | Đã hoàn tất trước `P7.8b` | `storageKeys.ts`, `migrationRunner.ts` (`v11`), `v11_*.ts`, `civilizationState.ts`, `inventoryAndShop.ts`, `civilizationCoordinator.ts`, `messageHandler.ts`, `eraRules.ts`, `errors.ts`, `BuildingCatalogPanel.tsx`, `EraAdvanceModal.tsx` | Đã kiểm chứng migration `v7..v10→v11`, idempotency `clientTxId`, và `100%` refund khi `ADVANCE_ERA`. |
| **`P7.8b` + `FIX / FIX2` (`✅🧪`)** | **Chế độ Xây dựng ngang (`HorizontalBuildBar`) + Nút `Xây dựng (N)` + Ghost `fq_build_draft` + Smart Pan Lock + Cổng dân từng công trình & cộng dồn (`FIX2`)** | Đã hoàn tất | `buildDraft.ts`, `HorizontalBuildBar.tsx`, `MapGridView.tsx`, `mapPointerController.ts`, `buildKeyboardController.ts`, `CivilizationScreen.tsx`, `BuildingCatalogPanel.tsx`, `civilizationCoordinator.ts`, `extensionClient.ts`, `src/i18n/` | Đã kiểm chứng draft persistence/reconciliation, khóa pan thông minh, cổng dân trừ dần khi đặt ghost & hoàn trả khi xóa ghost (`0` thợ cho `line_hearth`/`line_dwelling`), cặp trùng `GHOST_OVERLAP`, không chồng lấn `400×600`, và atomic `CONFIRM_PLACEMENTS`. |
| **`P7.9` (`✅🧪`)** | **Đường (`Path`) + Kho FIFO + Auto-Tiling 4-bit + Drag-to-Paint + Tẩy + Pan Lock + Giữ Era đặt (`v12 / civ v7`)** | Hoàn tất | `buildingTypes.ts`, `pathPricing.ts`, `pathRules.ts`, `inventoryAndShop.ts`, `buildDraft.ts`, `v12_pathEraStyleSchema.ts`, `civilizationCoordinator.ts`, `messageHandler.ts`, `extensionClient.ts`, `PathBitmapCanvas.tsx`, `pathBitmapRenderer.ts`, `pathSprites.ts`, `HorizontalBuildBar.tsx`, `BuildingCatalogPanel.tsx`, `MapGridView.tsx`, `CivilizationScreen.tsx` | Đã kiểm chứng Stone lock, 200-batch purchase, 16 bitmask, Manhattan supercover + Shift snap, pan lock, Undo `Ctrl+Z`, building overwrite + `REMOVE_PATHS` trả Kho `0C` refund, Era Advance hoàn 100% Kho / giữ Era đã đặt, `< 20ms` cho 250/500 ô. |
| **`P7.9d` (`✅🧪`)** | **Đường kiểu "ray" (`Rail Path`) + `conn`/`blocked` 4-bit + `Cắt/Nối` + `64×64` `8px` (`v13 / civ v8`, thay thế `P7.9b`)** | Hoàn tất *(xem `docs/design_path_rail.md`)* | `pathRules.ts`, `pathSprites.ts`, `pathBitmapRenderer.ts`, `buildingTypes.ts`, `civilizationState.ts`, `buildDraft.ts`, `inventoryAndShop.ts`, `v13_pathRailConnSchema.ts`, `civilizationCoordinator.ts`, `messageHandler.ts`, `messages.ts`, `errors.ts`, `extensionClient.ts`, `HorizontalBuildBar.tsx`, `MapGridView.tsx`, `CivilizationScreen.tsx`, `SpriteGallery.tsx` | Gỡ sạch `P7.9b` (`cornerMask`, `64×80`) & `DurationPresetChips.tsx`; nối theo `rawTrace` (`J1–J4`), 2 đường song song giữ khe cỏ `8px`, `UPDATE_PATH_CONNECTIONS`, `v11/v12→v13`, `< 20ms`. |
| **`P8.4`** | **Nền theo Era (`Hướng B`)** *(chạy sau `P7.8`/`P7.9` hoặc song song với `P8.3` đặt vẽ art)* | Không cần chia nhỏ | `terrainDecor.ts`, `terrainBitmapRenderer.ts`, `TerrainBitmapCanvas.tsx`, `eraGroundRegistry.ts` (mới), `MapGridView.tsx` | Rủi ro: lệch độ tương phản với `0.44` rừng khóa hoặc làm mờ nét sprite nhà ban đêm `P8.1` → kiểm soát chặt trong `26` màu `TINY_TOWN_PALETTE`. |

**Thứ tự so với `P7.6` (Era 6 Renaissance):**
- Giữ **`P7.6` (`Era 6 Renaissance`)** làm mốc tiếp theo ngay nếu Chủ dự án muốn hoàn tất trọn chuỗi Era 4–6 trước, **HOẶC** đẩy `P7.8 → P7.9` lên ngay sau `P7.7` rồi mới tới `P7.6` (nếu làm `P7.6` trước thì `P7.8` tự động áp dụng ngay cho cả 16 dòng tới Renaissance). Trạng thái này được ghi rõ ở Roadmap để Chủ dự án linh hoạt chọn.

---

## 9. Ma trận Kiểm thử Tự động & QA Thủ công trên Chrome

### 9.1. Automated Unit / Integration / UI Tests (`Vitest`)
1. **Migration & Schema `v10 → v11` (`P7.8`):**
   - Khôi phục bản snapshot save `v10` đủ Era 1–5 (có `buildings`, `villagers`, `jobs`, `recruitedHistory`, `founderRetired`, `grid` mở rộng) → chạy `runMigrations` lên `v11` → kiểm tra 100% trường cũ khớp nguyên vẹn, `inventory = []`, `paths = []`, `validateCivilizationState` trả `true`.
2. **Purchase & Inventory Invariants (`P7.8`):**
   - `PURCHASE_BUILDINGS` tính đúng Smith cost discount server-side, lưu chính xác từng đơn giá trong `paidUnitCoins[]` kể cả khi Smith discount thay đổi giữa 2 lần mua.
   - Chặn vượt hạn mức kết hợp: `placed = 2, inventory = 2, limit = 4` -> mua thêm `1` trả `CIV_INVENTORY_LIMIT_REACHED`.
   - Idempotency: gửi cùng `clientTxId` 2 lần -> chỉ trừ Coins 1 lần và không nhân đôi hàng trong Kho.
3. **Confirm Placements Atomicity & FIFO (`P7.8`):**
   - Lô 3 ghost `[valid, valid, invalid_overlap]` -> **reject toàn bộ batch**, `buildings.length`, `jobs.length`, `inventory` giữ nguyên `100%`.
   - Lô 4 ghost hợp lệ với `maxActiveJobs = 6`, `crew = 4` -> gán `ACTIVE` đúng 2 job đầu, `PENDING` 2 job sau theo thứ tự FIFO, pop chính xác `paidUnitCoins` vào `BuildingInstance.totalCoinsSpent`, xóa `fq_build_draft`.
   - Kiểm chứng tương đương kinh tế: mua `N` căn + Confirm đặt cho tổng Coins, `totalCoinsSpent`, thời gian job, và buff **khớp 1:1** với cơ chế đặt lẻ cũ.
4. **Era Advance 100% Refund (`P7.8`):**
   - Có `2` nhà trong Kho (mua giá `100C` và `90C`) + `1` draft ghost -> gọi `ADVANCE_ERA` -> `economy.focusCoins` tăng thêm đúng `+190C` (sau khi trừ `feeCoins`), `inventory` rỗng `[]`, `fq_build_draft` bị xóa sạch.
5. **Paths & Auto-Tiling (`P7.9`):**
   - Chặn `PLACE_PATHS` ở `STONE_AGE` (`CIV_PATH_ERA_LOCKED`).
   - Test đầy đủ `16` tổ hợp bitmask `0..15` của `computePathBitmask`, nội suy Manhattan 4-hướng giữa 2 điểm chéo `(0,0) → (3,2)` không sót ô nào, đặt trùng ô không trừ tiền lần 2, đặt đè lên công trình hiện có bị từ chối sạch (`0` sửa state), và chuyển Era đổi skin không mất tiền.
6. **UI / SSR / Pointer Lock (`P7.8`, `P7.9`):**
   - Khi `selectedItemKey !== null`, kéo chuột trên `MapGridView` **không làm đổi `data-camera-pan-x`/`y`**; khi bấm bỏ chọn (`selectedItemKey = null`), kéo chuột pan bình thường.
   - Test `Esc` (bỏ chọn → đóng bar), `Delete` (xóa ghost), click outside giữ nguyên `fq_build_draft` khi mount lại `CivilizationScreen`.
   - Test `i18nStaticGuard` (100% parity khóa EN/VI) + `errorCodesAndTranslator` (0 mã lỗi thiếu bản dịch).

### 9.2. Kịch bản E2E (Playwright) & Checklist Kiểm tay Chrome (`>= 116`)
- **Playwright E2E:**
  1. Mở Cửa hàng (`Mua công trình`), mua `×2` Kho Lương, đóng Shop → bấm nút **`Xây dựng`** trên tab Map → kéo chuột kiểm tra map không trôi → đặt 2 ghost → đóng popup giả lập mất focus → mở lại kiểm tra **2 ghost vẫn còn** → xóa 1 ghost bằng `×` → bấm **Xác nhận Xây** → kiểm tra `jobs` chạy và `inventory` còn `1`.
  2. Sang Bronze Age → mở Build Bar → chọn `Đường` → kéo 1 đường chữ L và 1 ngã tư → kiểm tra không trôi map, `bitmask` nối góc đúng, bấm chuyển Era (QA build `VITE_ERA_ADVANCE=true`) thấy Đường tự đổi sang đá Iron Age và Kho hoàn 100% Coins.
- **Chrome thật (`400×600px`, zoom 125%/150%):** kiểm tra thanh Build Bar ngang không che nút Zoom/Recenter góc phải, không chèn lên `Navbar`, kéo Path mượt `60fps` không giật.

---

## 10. Rủi ro, Giả định & Điểm mở Chờ Chủ dự án Chốt

Mỗi mục dưới đây có phương án ảnh hưởng trực tiếp tới UX/kinh tế; đề nghị Chủ dự án chốt 1 lựa chọn trước khi sang **`P7.8`**:

### Điểm mở #1: Đặt công trình mới đè lên ô đã lát Đường (`Path`)?
- **Phương án A *(Khuyến nghị)*:** **Cho phép đặt trực tiếp & tự động xóa các ô Đường bị che khi bấm `Xác nhận Xây`** (hoàn `100%` hay `50%` tiền Đường tùy Điểm mở #2, kèm nhãn nhỏ trên preview: `"Sẽ dọn X ô đường"`).
  - *Ưu:* Không bắt người chơi phải chuyển qua Tẩy Đường xóa từng ô trước khi đặt nhà mới; mượt trên popup `400×600`.
  - *Nhược:* Nếu người chơi đặt nhầm đè lên đường cũ thì ô đường bên dưới biến mất (nhưng đã được hoàn Coins).
- **Phương án B:** **Chặn đặt công trình lên ô có Đường** (`CELL_OCCUPIED` màu đỏ) và yêu cầu dùng Tẩy xóa Đường trước.
  - *Ưu:* Bảo toàn quy hoạch đường, chống đặt đè nhầm. *Nhược:* Nhiều thao tác thừa khi muốn tái bố trí khu đất.

### Điểm mở #2: Chính sách hoàn Coins khi Tẩy Đường (`REMOVE_PATHS` / bị nhà đè)?
- **Phương án A *(Khuyến nghị)*:** **Hoàn `100%` Coins** của ô Đường (theo giá Era hiện tại, hoặc lưu `cost` lúc đặt? Thực tế hoàn `100%` giá Era hiện tại đơn giản, nhưng lưu ý **anti-exploit**: nếu mua Bronze `2C` rồi sang Iron xóa hoàn `4C` sẽ lãi `2C`!! Do đó nếu hoàn `100%` thì **PHẢI lưu `paidCoins` trong `PathTileRecord` hoặc hoàn đúng `50%` như phá công trình, hoặc `0%` (miễn phí vẽ thử bằng draft, xác nhận rồi xóa không hoàn)**!).
  - *Chỉnh lại đối chiếu anti-exploit ngay tại đây:*
    - **Phương án 2A *(Khuyến nghị — Chống exploit tuyệt đối & đơn giản)*:** Hoàn **`50%` giá tại Era hiện tại** — Bronze xóa được `1C` (không bằng giá mua `2C`), Iron xóa được `2C` (`= Bronze cost`, **hoàn toàn triệt tiêu lãi mua rẻ bán đắt xuyên Era**! Kiểm tra công thức: ở Era `k`, mọi Era trước có `cost <= 0.5 * cost(k)` trừ Classical `4C -> 6C` và Medieval `6C -> 8C`, nên cần kẹp: **lưu `paidCoins?: number` (nhỏ gọn 1 số) trên `PathTileRecord`** và hoàn `100%` hoặc `50%` đúng `paidCoins`, HOẶC **hoàn `0%` sau khi đã đặt chính thức** nếu kết hợp chế độ Vẽ thử-Xác nhận!).
    - **Phương án 2B *(Gợi ý tốt nhất về cả UX & Anti-Exploit)*:** Lưu thêm 1 số gọn `c?: number` (`paidCoins`) trong mỗi ô Đường (mặc định bằng giá Era lúc đặt), khi Tẩy hoàn **`100% paidCoins`** (`0` lỗ khi chỉnh sửa đường phố, `0%` khả năng farm tiền xuyên Era!).
- **Phương án 2C:** Không hoàn tiền (`0%`) khi Tẩy Đường đã chốt.

### Điểm mở #3: Điều kiện Coins khi Chuyển Era (`ADVANCE_ERA`) có tính trước tiền hoàn Kho 100% không?
- **Phương án A *(Khuyến nghị)*:** **Tính gộp (Hoàn Kho trước → kiểm tra/trừ phí Era sau):** người chơi chỉ cần `focusCoins + inventoryRefundCoins >= feeCoins`. Trong `EraAdvanceModal` hiện rõ: *"Ví: 2,050C + Hoàn Kho: +200C = 2,250C (Đủ 2,200C)"*.
  - *Ưu:* Tránh tình huống ức chế khi người chơi có dư tài sản nhưng thiếu vài chục Coins lẻ nằm trong Kho mà lại không thể tự bán Kho (vì luật chung cấm hoàn tiền Kho lẻ).
- **Phương án B:** Bắt buộc `focusCoins >= feeCoins` độc lập trước, rồi mới cộng thêm `inventoryRefundCoins` sau khi chuyển Era.
  - *Ưu:* Thanh tiến trình Era ở HUD khớp cứng số dư ví hiện tại.

### Điểm mở #4: Đường (`Path`) khi kéo chuột trên Build Mode — Commit ngay khi thả chuột hay gộp nút `Xác nhận`?
- **Phương án A *(Khuyến nghị)*:** **Live Drag Preview → Commit ngay khi thả chuột (`pointerup` gọi `PLACE_PATHS` / `REMOVE_PATHS`)**. Thanh Build Bar có riêng 2 nút `[🖌️ Vẽ Đường (cost/ô)]` và `[🧽 Tẩy Đường]`. Vì Đường xây `0s`/`0` thợ, vẽ xong ăn liền từng nét rất sướng tay và không bị mất nét nếu quên bấm Confirm.
- **Phương án B:** Gom cả nét Đường vào bản nháp `fq_build_draft` và chỉ trừ tiền khi bấm nút `Xác nhận Xây` chung với công trình. (Nhất quán 100% quy trình 2 bước, nhưng phải thêm nút chuyển/xóa từng nét Đường nháp phức tạp hơn).

### Điểm mở #5: Nền theo Era (`P8.4`) — Toàn bộ bản đồ hay chỉ các Chunk đã mở khóa?
- **Phương án A *(Khuyến nghị)*:** **Đổi nền toàn bản đồ theo Era** + giữ nguyên cây rừng khóa và scrim tối `0.44` (vừa hòa sắc liền mạch `0` đường cắt vuông, vừa tốn `0` tile chuyển tiếp biên).
- **Phương án B:** Chỉ đổi nền ở các chunk đã mở khóa, rừng khóa ngoài rìa giữ nền cỏ tối Stone Age (nhấn mạnh ranh giới đất đã khai hoang, nhưng cần thêm bộ tile chuyển tiếp viền cho đỡ thô).

### Điểm mở #6: Giá Đường (`2 / 4 / 6 / 8 / 10 C` cho Era 2–6) & Phân tách `P7.8`?
- Giá `2C → 10C` / ô ở Era 2–6 chiếm `0.3%–1.5%` ngân sách Era cho `20–50` ô — Chủ dự án duyệt giữ bảng giá này hay muốn tăng/giảm (ví dụ giữ đồng giá `2C/4C` hoặc đắt hơn)?
- Đề nghị triển khai **`P7.8`** (Shop + Inventory + Build Mode + `v11`), **`P7.9`** (Đường + Auto-tiling + Pan Lock), và **`P8.4`** (Nền theo Era) thành **3 milestone tuần tự** (trong đó `P7.8` chạy `2` chặng `P7.8a` backend/Shop và `P7.8b` Build Bar/Map UI để kiểm soát chất lượng); đồng thời chốt xem làm **`P7.6` (Era 6 Renaissance)** trước hay **`P7.8`–`P7.9`** trước.
