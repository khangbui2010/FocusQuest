# ĐẶC TẢ THIẾT KẾ: ĐƯỜNG KIỂU "RAY" — ĐƯỜNG MẢNH, NỐI THEO NÉT KÉO (`P7.9c-DESIGN`)

> **Trạng thái:** Chỉ Thiết kế (`CHỈ THIẾT KẾ, KHÔNG CODE`). Dừng chờ Chủ dự án duyệt 6 Điểm quyết ở Mục 10 trước khi mở prompt code **`P7.9d`**.
> **Phạm vi thay thế:** Hủy bỏ hoàn toàn hướng **`P7.9b` (`PATH-CORNER`, `cornerMask`, `64×80` Row 4)**; thay bằng mô hình **đường mảnh kiểu ray (`Rail Path`)** nối theo nét kéo với mặt nạ **`conn` 4-bit lưu tường minh** (**Schema `v13` / Civilization `v8`**) và spritesheet **`64×64` (`16` ô `16×16`)**.
> **Tác động kinh tế & nhịp:** **`0`** thay đổi bảng giá Đường (`2/4/6/8/10 C` Era 2–6), **`0`** buff, **`0s`**, **`0` thợ**, **`0` đổi công thức Focus / Quest / Era Advance / `simulatePacing.ts` (`+0.0%`)**.

---

## 0. CHẶNG 0 — ĐỐI SOÁT HIỆN TRẠNG ĐĨA THẬT, KIỂM TOÁN `P7.9b` & KHẢ THI KIẾN TRÚC

### 0.1. Đối chiếu Hiện trạng Thực tế trên Đĩa Đã Khôi Phục vs Báo cáo Cũ (`P7.9b` / `P7.9` / `P4.x`)
Sau khi khôi phục đầy đủ các tệp bị thiếu từ snapshot trước, toàn bộ **`5` tệp nguồn Đường** (`pathRules.ts`, `v12_pathEraStyleSchema.ts`, `pathSprites.ts`, `pathBitmapRenderer.ts`, `PathBitmapCanvas.tsx`) và **`7` tệp kiểm thử liên quan** (`__tests__/core/pathSystem.test.ts`, `__tests__/storage/v12Migration.test.ts`, `__tests__/background/pathTransactions.test.ts`, `__tests__/ui/buildGhostInvalidFix.test.ts`, `__tests__/ui/buildGhostInvalidFix2.test.ts`, `__tests__/ui/pathCornerAutoTile.test.ts`, `__tests__/ui/pathUiAndPerf.test.ts`) **đã hiện diện đầy đủ trên đĩa** (`172` tệp `.test.ts`). Tuy nhiên, chạy kiểm định trực tiếp vẫn phát hiện **`4` sai lệch thật** so với báo cáo cũ:

| Hạng mục kiểm tra | Báo cáo cũ (`P7.9b` / `P4.x`) ghi nhận | Thực tế đo trực tiếp trên đĩa hiện tại |
|---|---|---|
| **`npm run lint` (`tsc --noEmit`)** | `0` lỗi toàn repo | **FAIL — `5` lỗi `TS2345`**, toàn bộ nằm trong tệp chết **`src/ui/components/DurationPresetChips.tsx`** (dòng `33, 61, 91, 122, 125` gọi 5 khóa `timer.setup.*Presets` đã xóa; báo cáo `P4.x FOCUS-PRESET-1` từng ghi đã xóa tệp này nhưng thực tế vẫn sót trên đĩa). Toàn bộ mã Đường, Migration và Test đều **`0` lỗi TS**. |
| **`npm test`** | `989 / 989 PASS` trên `172` tệp | **`985 / 989 PASS` (`4 FAIL`)** trên **`172`** tệp:<br>• `3` ca FAIL do **chưa có `dist/`** (`musicPackaging.test.ts:31`, `devGodModeBuildIsolation5e2b.test.ts:63`, `eraAssets5g.test.ts:421`).<br>• `1` ca FAIL (`i18nStaticGuard.test.ts:104`) do đúng `5` dòng sót trong `DurationPresetChips.tsx`.<br>• Toàn bộ **`985/985`** ca logic/UI/Migration/Đường (gồm cả `7/7` bộ test `P7.8b-FIX`/`P7.9`/`P7.9b`) đều **PASS**. |
| **Gói build (`dist/`)** | `33` tệp / `1,963,328 B` | **Chưa tồn tại** thư mục `dist/` trên snapshot đĩa (cần chạy `npm run build` trong `P7.9d`). |
| **Tên tệp Migration `v12`** | `MILESTONE_DIGEST.md:444` & `design_shop_inventory_build.md:543` ghi `v12_pathEraRetentionSchema.ts` | Tên thật trên đĩa (được `migrationRunner.ts:15` & `v12Migration.test.ts` import) là **`src/storage/migrations/v12_pathEraStyleSchema.ts`** (`75` dòng). |
| **Thư mục `docs/reports/`** | Tối đa `6` báo cáo gần nhất theo `WORKFLOW.md` | Snapshot khôi phục làm dư thành **`9` tệp** (`report_p8_2c_art3.md` & `report_design_shop_p77.md` trùng 100% SHA-256 với #79/#80 ở `docs/reports_archive/`, plus `report_pacing_p610.md` cần xoay vòng thành #81 để giữ `6` bản mới nhất). *(Đã dọn đồng bộ ngay trong đợt `P7.9c-DESIGN` này).* |

### 0.2. Hiện trạng `P7.9` và `P7.9b` Trên Đĩa & Kế hoạch Gỡ bỏ `P7.9b`
- **Các phần `P7.9` đã chạy xanh & tái sử dụng trọn vẹn trong `P7.9d`:**
  - `src/core/civilization/buildingTypes.ts:248–300`: `PATH_ITEM_ID = 'path'`, `InventoryItemStack.unitEras`, `PathTileRecord`, `DraftPathTile`, `BuildDraftState.draftPaths`, `PathPlacementSpec`.
  - `src/core/civilization/pathPricing.ts`: `PATH_UNIT_COST_BY_ERA` (`2/4/6/8/10 C` Era 2–6; `14/18/24/30/40 C` Era 7–11), `isPathEraUnlocked`, `getPathUnitCost`.
  - `src/core/civilization/pathRules.ts:106, 249–388`: `toPathCoordKey`, `interpolateManhattanPath`, `snapPathTargetCardinal`, `validatePathPlacementOnGrid`, `getNextPathBrushEra`, `PATH_BIT_*`, `PATH_BITMASK_VARIANTS`.
  - `src/core/civilization/inventoryAndShop.ts:233–376`: `overwritePathsUnderCoords`, `removePathsAtCoords` (trả Kho giữ nguyên `era` + `paidCoins`, **`0C` hoàn ví**).
  - `src/core/civilization/civilizationState.ts`: `CURRENT_CIVILIZATION_SCHEMA_VERSION = 7`, `paths?: PathTileRecord[]`.
  - `src/storage/migrations/migrationRunner.ts:15` + `src/storage/migrations/v12_pathEraStyleSchema.ts`: `CURRENT_SCHEMA_VERSION = 12` (giữ nguyên 100% chuỗi `v11 → v12`, `P7.9d` chỉ thêm `v13`).
  - `src/background/civilizationCoordinator.ts:890–1350`, `src/ui/services/extensionClient.ts`, `src/types/messages.ts`: `CONFIRM_PLACEMENTS` (`placements[]` + `paths[]`, max `500`, xóa `fq_build_draft`) & `REMOVE_PATHS`.
  - `src/ui/components/civilization/HorizontalBuildBar.tsx`, `MapGridView.tsx:1027–1495, 2088–2132`, `CivilizationScreen.tsx:1206–1514`, `buildKeyboardController.ts`, `PathBitmapCanvas.tsx`: Cọ Đường, Tẩy Đường, `Undo Stroke` (`Ctrl+Z`), `Delete`, Manhattan drag + `Shift` snap, khóa Pan thông minh, layer `<PathBitmapCanvas />` ở `z-[1]`.
- **Dấu vết `P7.9b` (`PATH-CORNER`) ĐANG CÀI ĐẦY ĐỦ trên đĩa & PHẢI GỠ BỎ ở `P7.9d` Chặng 0:**
  - `src/core/civilization/pathRules.ts:72–104, 126–151, 170–243`: `PATH_CORNER_NE/SE/SW/NW`, `PATH_CORNER_VARIANTS`, `PathAutoTileMask`, `computePathCornerMask`, `computePathCornerMaskMap`, `computePathAutoTileMasks`, `recomputePathNeighborhoodMasks` (quét vùng `3×3` theo ô kề).
  - `src/ui/components/civilization/pathSprites.ts:8–15, 33–115, 260–293, 343–352, 429–595`: `PATH_ERA_SPRITESHEET_HOOKS` (`cols: 4, rows: 5, 64×80, cornerRow: 4`), thân đường dày **`10px`** (`ROAD_MIN = 3, ROAD_MAX = 12`, chỉ chừa lề `3px` mỗi bên nên 2 đường song song hở tối đa `6px`), điền khít góc phần tư (`285–290`), `isCellFilled` kẹp biên (`343–352`), và `PathCornerSpriteSpec` (`curbSpans`, `cutoutSpans`, `buildCornerNotchMatrix`, `getPathCornerSpriteSpec`, `getAllPathCornerSpritesForEra`). *(Ghi chú: ở `P7.9d`, thu hẹp thân đường về **`8px`** `[4..11]` — `6px` mặt + `1px` viền — để lộ khe cỏ `4+4 = 8px` tách bạch tuyệt đối 2 đường song song).*
  - `src/ui/components/civilization/pathBitmapRenderer.ts:56–74, 124–280`: `sheetSupportsCornerRow`, đính `cornerMask` vào `contentKey`, `clearRect` `cutoutSpans` và đè lớp `Row 4`.
  - `src/ui/components/civilization/SpriteGallery.tsx:1448–1660` (`PathGallerySection`): demo `2×5 Parallel Strip (0 holes)`, `3×3 Solid Block`, `3×3 Hollow Ring`, `Row 4 Notches` (`64×80`).
  - Kiểm thử & tài liệu: `__tests__/ui/pathCornerAutoTile.test.ts` (`5` ca `P7.9b`), `__tests__/ui/pathUiAndPerf.test.ts` (`hook.rows = 5`), và mục `P7.9b` trong `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/design_shop_inventory_build.md`, `docs/QA_ERA_ADVANCE.md`, `docs/test_inventory.md`.
- **Kế hoạch xử lý trong Chặng 0 của `P7.9d`:**
  1. **Xóa tệp thừa `src/ui/components/DurationPresetChips.tsx`** → xóa sạch cả `5` lỗi `tsc --noEmit` lẫn lỗi `i18nStaticGuard.test.ts`.
  2. **HỦY & GỠ BỎ HOÀN TOÀN `P7.9b` (`PATH-CORNER`):** xóa `__tests__/ui/pathCornerAutoTile.test.ts`; gỡ `PATH_CORNER_*`, `cornerMask`, `computePathCornerMask*`, `recomputePathNeighborhoodMasks` khỏi `pathRules.ts`; gỡ `Row 4`, `curbSpans`, `cutoutSpans`, phần tư góc khít và kẹp biên khỏi `pathSprites.ts` + `pathBitmapRenderer.ts`; đưa `PATH_ERA_SPRITESHEET_HOOKS` về `rows: 4, 64×64`; cập nhật `SpriteGallery.tsx` & `pathUiAndPerf.test.ts` về **16 biến thể ray mảnh `64×64`** + demo 2 đường song song tách khe cỏ.
  3. Giữ nguyên `v12_pathEraStyleSchema.ts` trên đĩa để đảm bảo mạch migration `v11 → v12 → v13` (`P7.9d`) liền lạc trên mọi bản lưu cũ.

### 0.3. Khẳng định Khả thi Kiến trúc Giao dịch Nguyên tử (`CONFIRM_PLACEMENTS`)
- Đã kiểm toán `CivilizationCoordinator.confirmPlacements` (`src/background/civilizationCoordinator.ts:890–1255`) và đối tác mô phỏng tại `src/ui/services/extensionClient.ts`:
  - Toàn bộ hành động chạy bên trong **1 khối `executeCivilizationTransaction` duy nhất dưới `StorageMutex`**: đọc `civilization` hiện tại → trừ `inventory` → đặt `buildings` & `overwritePathsUnderCoords` → thêm `paths` → cập nhật `processedClientTxIds` → ghi `civilization` mới và xóa `[STORAGE_KEYS.BUILD_DRAFT]` trong **cùng một lần ghi/xóa nguyên tử**.
  - **Kết luận khả thi:** Mở rộng `CONFIRM_PLACEMENTS` để vừa chèn các ô Đường mới mang `(conn, blocked)` vừa cập nhật bit `conn` tương ứng trên các ô Đường cũ kề cạnh (nếu nét mới nối vào) là **khả thi 100%**, không cần đổi cơ chế lock hay tách thành 2 message riêng. **Không có điều kiện dừng.**

---

## 1. THUẬT TOÁN NỐI KHI RẢI (STROKE-TO-`conn`)

### 1.1. Quy ước Bit & Mặt nạ
Mỗi ô Đường lưu **mặt nạ nối 4-bit tường minh** `conn: number` (`0..15`) và (tùy chọn) mặt nạ **cạnh bị khóa nối thủ công** `blocked?: number` (`0..15`):

| Hướng | Bit (`1 << k`) | Giá trị | Vector `(dx, dy)` | Hướng đối diện `OPP[dir]` |
|---|---:|---:|---:|---:|
| **Bắc (`N`)** | `PATH_CONN_N = 1 << 0` | **`1`** | `(0, -1)` | **`4` (`S`)** |
| **Đông (`E`)** | `PATH_CONN_E = 1 << 1` | **`2`** | `(+1, 0)` | **`8` (`W`)** |
| **Nam (`S`)** | `PATH_CONN_S = 1 << 2` | **`4`** | `(0, +1)` | **`1` (`N`)** |
| **Tây (`W`)** | `PATH_CONN_W = 1 << 3` | **`8`** | `(-1, 0)` | **`2` (`E`)** |

**Bất biến đối xứng bắt buộc trên toàn bộ bản đồ (`placedPaths ∪ draftPaths`):**
- Với mọi cặp ô liền kề `A` và `B` cách nhau theo hướng `d = dir(A → B)`:
  1. `((A.conn & d) !== 0) ⇔ ((B.conn & OPP[d]) !== 0)` *(nối luôn 2 chiều — không bao giờ có nửa cạnh chỉ nối 1 phía)*.
  2. `((A.blocked & d) !== 0) ⇔ ((B.blocked & OPP[d]) !== 0)`.
  3. `(A.conn & A.blocked) === 0` *(một cạnh đã bị ngắt nối thủ công không thể đồng thời bật `conn`)*.
  4. Nếu theo hướng `d` không có ô Đường hợp lệ nào (ô trống / ô khóa / footprint công trình) thì `(A.conn & d) === 0` và `(A.blocked & d) === 0`.

### 1.2. Cách ghi nhận Dấu vết Nét kéo (`rawTrace`) thay cho Chỉ-lưu-ô-trống
Điểm cốt lõi khiến tự-nối theo ô kề thất bại ở `P7.9` là dùng tập hợp ô không có thứ tự. Với Đường kiểu ray, công cụ Cọ Đường (`paint`) phân tách **hai danh sách cùng sinh trong một nét kéo**:
1. **`rawTrace: GridCoordinate[]`**: Chuỗi bước đi **liên tiếp 4-hướng (`|dx| + |dy| === 1`)** từ điểm đặt chuột `pointerdown` tới điểm nhả chuột `pointerup`, nội suy qua `interpolateManhattanPath` (kể cả khi giữ `Shift` khóa trục). **`rawTrace` GHI CẢ những ô Đường đã có (`placedPaths ∪ draftPaths` hoặc ô vừa rải trong chính nét này) mà con trỏ đi qua** — miễn ô đó là ô Đường hợp lệ (không ghi ô khóa hay ô công trình/ghost).
2. **`addedCoords: GridCoordinate[]`**: Tập con của `rawTrace` chỉ gồm các ô trống hợp lệ tiêu tốn tồn kho (`remainingPathStock`), dừng thêm mới khi hết tồn kho.

**Quy tắc nối cạnh trong một nét kéo:**
- Duyệt từng cặp liên tiếp `(u = rawTrace[i], v = rawTrace[i + 1])` sao cho `|u.x - v.x| + |u.y - v.y| === 1`:
  - Kiểm tra cả `u` và `v` đều là ô Đường hợp lệ sau khi cắt theo tồn kho (tức tồn tại trong `existingPaths ∪ addedCoords`).
  - Kiểm tra cạnh `(u, v)` **không** nằm trong `blocked` của ô cũ (nếu `u` hoặc `v` đã có sẵn cạnh `blocked` giữa chúng → giữ nguyên ngắt nối, trừ khi chủ dự án chọn Điểm quyết #2B).
  - Bật đối xứng: `conn[u] |= dir(u → v)` và `conn[v] |= dir(v → u)`.

### 1.3. Chống tự dính khi Rải Song song & Xử lý Ngã rẽ
- Vì **chỉ các cặp bước liên tiếp `(u, v)` trong `rawTrace`** (cùng các quy tắc auto-junction ở Mục 2) mới tạo cạnh:
  - Khi người chơi rải hàng 0 từ `(0,0) → (3,0)` (`rawTrace = [(0,0),(1,0),(2,0),(3,0)]`), các bit tạo ra chỉ là `E/W`: `[2, 10, 10, 8]`.
  - Khi người chơi nhả chuột và rải hàng 1 từ `(0,1) → (3,1)` (`rawTrace = [(0,1),(1,1),(2,1),(3,1)]`), `rawTrace` không bao giờ bước qua ranh giới Bắc–Nam giữa hàng 0 và hàng 1. Kết quả hàng 1 là `[2, 10, 10, 8]`. **Hai hàng kề nhau giữ nguyên `0` nối dọc và hiển thị khe cỏ rõ ràng ở giữa.**
- **Kéo qua ô đã có để tạo cầu nối:** Khi con trỏ đặt tại `(1,0)` (đã có Đường) rồi kéo sang `(1,1)` → `(1,2)`, `rawTrace = [(1,0), (1,1), (1,2)]`. Bước đầu tiên `(1,0) → (1,1)` đi trực giao từ ô cũ sang ô mới nên nối luôn ngã ba `T` tại `(1,0)`.
- **Click đơn 1 ô (`rawTrace.length === 1` trên ô trống `c0`):**
  - Không tự nối vào cạnh hông của đường chạy ngang/dọc kề bên (tránh hỏng đường song song khi người chơi mới đặt viên gạch đầu tiên).
  - **Ngoại lệ "nối dài đầu mút thẳng hàng" (`collinear tip`):** Nếu một hàng xóm `p` đã có `popcount(p.conn) === 1` và hướng mở của `p` nằm đúng phía đối diện `c0` (ví dụ `p` ở Tây của `c0` và `p.conn === W (8)`, tức đường đang cụt hướng Đông-Tây chạy thẳng tới `c0`), và cạnh `(p, c0)` không `blocked` → tự nối `p ↔ c0`! Điều này giúp người chơi click từng ô một (`tap-tap-tap`) vẫn ghép thành một tuyến thẳng mượt mà không vỡ đường song song cạnh hông.
  - *(Ghi chú: Đưa trường hợp click 1 ô cạnh đường cô lập `conn === 0` vào **Điểm quyết #3** để Chủ dự án chốt rõ).*

### 1.4. Pseudo-code Thuật toán Lõi (`applyRailStroke`)

```ts
export function applyRailStroke(params: {
  existingTiles: ReadonlyMap<string, RailTileNode>; // placed + existing draft
  rawTrace: readonly GridCoordinate[];              // Manhattan-continuous, bao gồm ô đường đi qua
  maxNewTiles: number;                              // remainingPathStock
  isNewCellAllowed: (c: GridCoordinate) => boolean; // unlocked && !building && !ghost
  autoConnectHeadOnTip: boolean;                    // Rule J3 (Mục 2.1)
}): StrokeApplicationResult {
  const nodes = cloneNodeMap(params.existingTiles);
  const addedOrder: string[] = [];
  const validTrace: GridCoordinate[] = [];

  for (const step of params.rawTrace) {
    const k = toKey(step);
    const alreadyExists = nodes.has(k);
    if (alreadyExists) {
      validTrace.push(step);
      continue;
    }
    if (addedOrder.length < params.maxNewTiles && params.isNewCellAllowed(step)) {
      nodes.set(k, { x: step.x, y: step.y, conn: 0, blocked: 0, isNew: true });
      addedOrder.push(k);
      validTrace.push(step);
    }
    // Nếu không hợp lệ (ô khóa/nhà) hoặc hết tồn kho -> chặn đứt nét tại điểm đó bằng marker
  }

  // 1) Nối các bước liền kề trong nét kéo
  for (let i = 0; i < validTrace.length - 1; i++) {
    const a = validTrace[i];
    const b = validTrace[i + 1];
    const d = getCardinalDir(a, b);
    if (!d) continue; // Không nối nhảy qua ô bị khóa/công trình hoặc vượt tồn kho
    connectIfNotBlocked(nodes, a, b, d);
  }

  // 2) Auto-junction cho đầu mút (J2 / J3) - chi tiết tại Mục 2.1
  if (validTrace.length === 1 && addedOrder.length === 1) {
    connectCollinearSingleTap(nodes, validTrace[0]);
  } else if (params.autoConnectHeadOnTip && validTrace.length >= 2) {
    const tail = validTrace[validTrace.length - 1];
    const prev = validTrace[validTrace.length - 2];
    const heading = getCardinalDir(prev, tail);
    if (heading) {
      const ahead = stepInDir(tail, heading);
      if (nodes.has(toKey(ahead)) && isNewOrEntered(addedOrder, tail)) {
        connectIfNotBlocked(nodes, tail, ahead, heading);
      }
    }
  }

  return extractCreatedTilesAndNeighborConnPatches(nodes);
}
```

---

## 2. NGÃ BA (AUTO-JUNCTION) & CÔNG CỤ NGẮT NỐI THỦ CÔNG

### 2.1. Bốn Quy tắc Tự Nối (Auto-Junction) Khi Rải
1. **`J1 — Bắt đầu từ / Đâm vào / Xuyên qua ô Đường có sẵn`:**
   - Khi người chơi đặt chuột trên ô Đường cũ `(1,0)` và kéo xuống `(1,1)` → `rawTrace = [(1,0), (1,1)]` → nối `(1,0) ↔ (1,1)` tạo chữ **`T`**.
   - Khi người chơi kéo từ `(1,-1) → (1,0) [đã có] → (1,1)` → `rawTrace` xuyên qua `(1,0)` → nối cả Bắc và Nam vào `(1,0)` tạo **ngã tư `+`**.
2. **`J2 — Nối dài đầu mút khi click đơn (`1` ô)`:**
   - Khi click 1 ô trống `c0` ở ngay đầu mũi mở của một tuyến thẳng có sẵn (`popcount(neighbor.conn) === 1` và hướng `opp(dir)` trùng với bit đang bật của `neighbor`, hoặc `neighbor.conn === 0` nếu bật mở rộng ở Điểm quyết #3) → tự nối `neighbor ↔ c0`.
3. **`J3 — Đâm thẳng đầu mũi nét (`Head-on Stop`)`:**
   - Nếu người chơi kéo từ `(1,2) → (1,1)` (hướng lên Bắc) và nhả tay tại `(1,1)` ngay sát dưới `(1,0)`, vector bước cuối đang lao thẳng vào `(1,0)` → tự nối `(1,1) ↔ (1,0)` để đóng vòng / ghép chữ `T` mà không bắt người dùng kéo lố thêm 1 ô.
   - *An toàn song song:* Khi kéo ngang `(0,1) → (1,1) → (2,1)`, vector hướng Đông không bao giờ chĩa vào `(0,0)/(1,0)/(2,0)` ở phía Bắc nên **không bao giờ** gây dính song song.
4. **`J4 — Tôn trọng `blocked` tuyệt đối`:**
   - Trước khi bất kỳ quy tắc `J1–J3` nào hoặc bước nét kéo nào bật cạnh `(u, v)`, kiểm tra `(u.blocked & d) === 0 && (v.blocked & opp(d)) === 0`. Nếu cạnh đã bị **ngắt nối thủ công** trước đó → **không tự nối lại** khi người chơi rải thêm đường xung quanh.

### 2.2. Công cụ Ngắt nối / Nối lại Thủ công (`Edge Toggle Tool`)
- **Vị trí trên `HorizontalBuildBar`:** Đặt ngay bên cạnh **Cọ Đường** (`build-bar-path-brush`) và **Tẩy Đường** (`build-bar-path-eraser`), hiển thị khi `isPathEraUnlocked && (placedPathCount + draftPathCount > 0)`:
  - Nút **`Cắt/Nối`** (`Cut / Link`, icon `Scissors` hoặc `Unlink2`), `data-testid="build-bar-path-unlink-btn"`.
  - Khi bật nút này: tắt `selectedItemKey`, tắt `isPathEraserActive`, và **khóa Pan bản đồ (`shouldLockMapPan = true`)** để click/tap chuẩn xác không trôi camera.
- **Cơ chế bắt cạnh (`Edge Hit-Test`) chịu được Zoom `0.5×..2.0×` trên Popup `400×600`:**
  - Tại `clientToGridSubcell(clientX, clientY)` trong `MapGridView`, tính cả tọa độ ô `(gx, gy)` lẫn phần dư chuẩn hóa `(fx, fy) ∈ [0, 1) × [0, 1)`.
  - Tính khoảng cách tới 4 mép ô: `dN = fy`, `dE = 1 - fx`, `dS = 1 - fy`, `dW = fx`.
  - Lọc các cạnh `d ∈ {N, E, S, W}` thỏa:
    1. Cả ô `A = (gx, gy)` lẫn ô hàng xóm `B = step(A, d)` đều có Đường (`placedPaths ∪ draftPaths`).
    2. Khoảng cách tới mép `dist <= 0.42` *(hành lang bấm rộng `0.84 × CELL_SIZE` ở hai bên đường biên — ở zoom `50%` trên ô `16px`, vùng bấm vẫn rộng **`~13.4 px`**, rất dễ bấm bằng chuột lẫn trackpad, tránh phải ngắm đúng khe `2px`)*.
  - Chọn cạnh hợp lệ có `dist` nhỏ nhất làm **`hoveredEdge`**.
- **Hiển thị trực quan khi dùng công cụ `Cắt/Nối`:**
  - Khi rê chuột vào cạnh đang nối (`(conn & d) !== 0`): vẽ dải **đứt đoạn màu cam/đỏ + biểu tượng kéo nhỏ** nằm chính giữa đường ranh `A|B` kèm tooltip ngắn (`"Bấm để ngắt nối"`).
  - Khi rê chuột vào cạnh đang tách rời (`(conn & d) === 0`): vẽ dải **nét xanh lục nối cầu** ở đường ranh `A|B` (`"Bấm để nối lại"`).
  - Ngoài chế độ `Cắt/Nối` (khi chơi bình thường): **không vẽ icon kéo hay nét phụ gây rối mắt** — bản đồ chỉ hiển thị khe cỏ tự nhiên giữa hai đầu mút đã ngắt nối.
- **Hành vi khi bấm vào cạnh `(A, B)`:**
  - **Đang nối → Bấm → Ngắt nối:** Xóa bit `conn` đối xứng trên cả `A` và `B`, đồng thời bật bit `blocked` đối xứng trên cả `A` và `B` (`A.blocked |= d`, `B.blocked |= OPP[d]`).
  - **Đang tách rời → Bấm → Nối lại:** Bật bit `conn` đối xứng trên cả `A` và `B`, đồng thời xóa bit `blocked` đối xứng (`A.blocked &= ~d`, `B.blocked &= ~OPP[d]`). Tính năng 2 chiều này cũng cho phép nối tay 2 con đường song song chỉ bằng **1 cú click** mà không cần vẽ thêm ô!
- **Thời điểm lưu trạng thái Ngắt/Nối:**
  - Nếu **ít nhất 1 đầu (`A` hoặc `B`) nằm trong `draftPaths`**: cập nhật thẳng vào `fq_build_draft` (`draftPaths` + `draftEdgeOverrides` nêu ở Mục 3), hoàn toàn có thể `Clear All` / `Undo`.
  - Nếu **cả `A` và `B` đều là `placedPaths` đã đặt trước đó**: gọi giao dịch nhẹ nguyên tử **`UPDATE_PATH_CONNECTIONS`** ở SW ngay khi bấm (tương đồng 100% với `REMOVE_PATHS` đang chạy trực tiếp khi tẩy đường đã đặt; không đòi hỏi `draftCount > 0` mới bấm được `Confirm`) — xem **Điểm quyết #1**.

---

## 3. QUAN HỆ VỚI GHOST DRAFT (`fq_build_draft`) & XÁC NHẬN NGUYÊN TỬ

### 3.1. Mô hình Bản nháp Hợp nhất (`Draft` không sửa `civState.paths` trước khi Confirm)
Trong lúc người chơi đang vẽ thử ở Build Mode, **`civState.paths` tuyệt đối không bị đột biến** cho tới khi bấm `Xác nhận (K)` (`CONFIRM_PLACEMENTS`).
Mỗi `DraftPathTile` trong `fq_build_draft.draftPaths` mang trực tiếp `conn` (và `blocked?`) của riêng nó:

```ts
export interface DraftPathTile extends GridCoordinate {
  readonly conn: number;      // 0..15 bitmask của ô nháp (gồm cả bit hướng sang ô placed lân cận)
  readonly blocked?: number;  // 0..15 bitmask cạnh bị ngắt thủ công
  readonly era?: CivilizationEra;
  readonly strokeId?: string;
  readonly createdAt?: number;
}
```

- Nếu trong lúc chỉnh nháp, người chơi tạo ra một cạnh nối mới giữa ô nháp `D` và ô đã đặt `P` (hoặc dùng `Cắt/Nối` cắt cạnh giữa `D` và `P`):
  - **Không cần lưu mảng delta rời dễ lệch đồng bộ cho cạnh `D ↔ P`!** Chính bit trên `D.conn` (và `D.blocked`) hướng về `P` đã mang đủ thông tin hai chiều.
  - Để tính `effectiveConn(P)` lúc hiển thị `PathBitmapCanvas` khi đang mở Draft:
    `effectiveConn(P) = (P.conn & ~draftCutMaskFromNeighbors(P)) | draftConnMaskFromNeighbors(P)`.
- **Lợi ích quyết định cho `Undo Stroke` (`Ctrl+Z`), `Delete`, `Tẩy`, `Đặt nhà đè lên nháp`:**
  - Khi ô nháp `D` bị xóa bởi bất kỳ thao tác nào, bit `draftConnMaskFromNeighbors(P)` hướng từ `D` sang `P` tự động biến mất, nên **ô `P` đã đặt trên bản đồ lập tức trở lại đúng `P.conn` ban đầu** (`0` rác state, `0` lỗi rò rỉ bit).

### 3.2. Chu trình Nguyên tử của `CONFIRM_PLACEMENTS`
Mở rộng `PathPlacementSpec` trong `CONFIRM_PLACEMENTS`:

```ts
export interface PathPlacementSpec {
  readonly x: number;
  readonly y: number;
  readonly conn: number;      // 0..15 mong muốn từ nét vẽ nháp
  readonly blocked?: number;  // 0..15 nếu có cạnh ngắt thủ công đính kèm ô nháp
}
```

Bên trong **1 transaction duy nhất (`executeCivilizationTransaction` dưới `StorageMutex`)** tại `CivilizationCoordinator.confirmPlacements` và bộ mô phỏng `extensionClient.ts`:
1. Kiểm tra `clientTxId` (lũy đẳng) & `expectedEra` & quyền mở khóa Đường & đủ tồn kho cho `placements[]` và `paths[]`.
2. Đặt từng công trình trong `placements[]`: gọi `overwritePathsUnderCoords` để xóa các ô Đường bị đè (trả về `inventory['path']` `0C`, **đồng thời xóa bit `conn` & `blocked` trỏ vào các ô đó trên hàng xóm còn lại**).
3. Kiểm tra & chèn từng `PathPlacementSpec` trong `incomingPaths`:
   - Xác thực `isCellUnlocked`, không trùng công trình / đường đã đặt, `conn` là số nguyên `0..15`, `blocked` (nếu có) là `0..15`, `(conn & blocked) === 0`.
   - Rút tồn kho `popUnitFromInventory(tempInventory, PATH_ITEM_ID)` giữ nguyên `era` & `paidCoins`.
   - Tạo `PathTileRecord` tạm với `conn & 0b1111` và `blocked & 0b1111`.
4. **Hợp nhất & Bảo toàn Đối xứng Cạnh (`reconcileRailAdjacencyOnCommit`):**
   - Duyệt toàn bộ `incomingPaths` đối chiếu với `workingPaths` sau khi đã xử lý đè công trình:
     - Với mỗi hướng `d` bật trong `tile.conn`: kiểm tra ô láng giềng `nb` tại `step(tile, d)`:
       - Nếu `nb` **không tồn tại** (ví dụ bị công trình vừa đặt ở bước 2 đè mất hoặc draft lệch) hoặc `(nb.blocked & opp(d)) !== 0` hoặc `(tile.blocked & d) !== 0` → **gỡ sạch bit `d` khỏi `tile.conn`** (chống bit treo vĩnh viễn).
       - Ngược lại, nếu `nb` tồn tại trong `workingPaths` → **bật đối xứng `nb.conn |= opp(d)`** để `placed` cũ và `new` khớp `1:1` ngay lập tức.
     - Với mỗi hướng `d` bật trong `tile.blocked`: nếu `nb` tồn tại trong `workingPaths`, đồng bộ `nb.blocked |= opp(d)` và xóa bit `d / opp(d)` khỏi `conn` cả hai phía; nếu `nb` không tồn tại thì xóa bit `blocked` treo.
5. Chạy `sanitizeRailTopology(workingPaths)` đảm bảo mọi bất biến Mục 1.1 trước khi ghi.
6. Ghi `nextCivilization` và `keysToRemove: [STORAGE_KEYS.BUILD_DRAFT]` **trong cùng 1 giao dịch**. Nếu bất kỳ bước nào ném lỗi (`CIV_BATCH_PLACEMENT_CONFLICT`, `CIV_INVENTORY_INSUFFICIENT_STOCK`, `CIV_NOT_ENOUGH_VILLAGERS`), toàn bộ `buildings`, `paths`, `inventory`, `fq_build_draft` rollback `100%`.

---

## 4. XÓA / TẨY / ĐÈ BỞI CÔNG TRÌNH / UNDO

Mọi thao tác làm mất một tập ô Đường `R` (gồm: `REMOVE_PATHS` bằng Tẩy Đường, `overwritePathsUnderCoords` khi công trình đặt đè lên đường, hay xóa/undo ô nháp trong `fq_build_draft`) đều dùng **một hàm thuần xác định chung `clearNeighborRailBits(tiles, removedCoords)`**:

1. Với mỗi ô `p` bị xóa ở `(x, y)`:
   - Duyệt 4 hàng xóm trực giao `nb` ở hướng `d ∈ {N, E, S, W}`:
     - `nb.conn &= ~OPP[d]` *(cắt cụt đầu nối hướng về ô vừa xóa; các hướng còn lại của `nb` giữ nguyên!)*.
     - `nb.blocked &= ~OPP[d]` *(xóa luôn bit `blocked` hướng về ô đã trống, tránh để lại "vết cắt ma" nếu sau này người chơi rải lại ô Đường mới ở `(x, y)`)*.
2. **Hành vi các đầu còn lại:**
   - Ô hàng xóm vốn là `T` (`E+S+W = 14`) khi xóa nhánh `S` trở lại thành thẳng `E+W (10)`.
   - Ô hàng xóm vốn là thẳng `N+S (5)` khi xóa đầu `S` trở thành đầu cụt bo tròn `N (1)`.
   - Ô hàng xóm mất nốt nhánh duy nhất (`conn === 1` xóa `N`) trở thành ô Đường đơn `conn = 0`.
3. **Bất biến Kho & Hoàn tiền giữ nguyên 100% (`P7.9`):**
   - `REMOVE_PATHS` và `overwritePathsUnderCoords` trả ô Đường về `inventory['path']` theo đúng `paidCoins` & `era` lúc mua, **`0` Coins cộng lại vào ví** (chống exploit cày tiền xuyên Era).
   - Xóa ô Đường **không** làm thay đổi `conn` giữa các hàng xóm khác không chạm tới `p`.
4. **Undo (`Ctrl+Z` / nút `Undo`):**
   - Hoàn tác theo **`strokeId`** gần nhất trong `draftPaths`: loại bỏ toàn bộ ô nháp cùng `strokeId`, tự động thu hồi cả cạnh nối tạm sang `placedPaths` (do Mục 3.1 suy dẫn trực tiếp từ `DraftPathTile.conn`), và mở lại tồn kho Đường nháp tức thì.

---

## 5. DỮ LIỆU & MIGRATION (`Schema v13 / Civilization v8`)

### 5.1. Kiểu dữ liệu Mới & Mở rộng
```ts
// src/core/civilization/buildingTypes.ts
export interface PathTileRecord {
  readonly x: number;
  readonly y: number;
  /** Mặt nạ nối 4 hướng N=1, E=2, S=4, W=8 (tường minh, đối xứng giữa 2 ô kề). */
  readonly conn: number;
  /** Tùy chọn: mặt nạ cạnh bị ngắt nối thủ công (0..15). Bỏ qua nếu bằng 0 để gọn JSON. */
  readonly blocked?: number;
  readonly era?: CivilizationEra;
  readonly placedAt?: number;
  readonly paidCoins?: number;
}
```
- `ConfirmPlacementsPayload` bổ sung `paths?: readonly PathPlacementSpec[]` với `conn: number` (và `blocked?: number`).
- Action mới trên `ExtensionMessage` & `CivilizationCoordinator` + `extensionClient.ts`:
  - `UPDATE_PATH_CONNECTIONS`: `{ coordsA: GridCoordinate; coordsB: GridCoordinate; connected: boolean; expectedEra: CivilizationEra; clientTxId: string }` (hoặc batch `edges[]` tối đa `100` cạnh).

### 5.2. Chuỗi Migration `v11 → v12 → v13` (`CURRENT_SCHEMA_VERSION = 13`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 8`)
Do `src/storage/migrations/v12_pathEraStyleSchema.ts` đã hiện diện và vượt kiểm thử trên đĩa:
1. **`v12_pathEraStyleSchema.ts` (giữ nguyên từ `P7.9`):** Đảm bảo các save cũ từ `v11` điền đủ `era` cho `paths[]` & `unitEras` cho `inventory['path']` và đẩy `civ.schemaVersion = 7`.
2. **`v13_pathRailConnSchema.ts` (mới ở `P7.9d` Chặng B):**
   - Đặt **`CURRENT_SCHEMA_VERSION = 13`** (`migrationRunner.ts`) và **`CURRENT_CIVILIZATION_SCHEMA_VERSION = 8`** (`civilizationState.ts`).
   - **Quy tắc nâng cấp cho `paths[]` từ `v12` (chưa có `conn`):**
     - Với mọi `PathTileRecord` chưa có `conn` hợp lệ (hoặc save `civ.schemaVersion < 8`): **suy dẫn `conn` ban đầu bằng kề 4-hướng (`computeLegacyAdjacentConnMask(tile, allPaths)`)** và đặt không có `blocked` (`0`).
     - *Lý do:* Mọi bản đồ Đường cũ người chơi đã xây ở `P7.9` trước bản cập nhật vẫn giữ nguyên hình dạng liền mạch sau khi lên `v13`, **0 bị đứt gãy đường cũ**, đồng thời từ nét kéo kế tiếp trở đi được điều khiển hoàn toàn theo mô hình ray `conn`.
   - **Xử lý `fq_build_draft` khi migrate `v12 → v13`:**
     - Nếu có `draftPaths` cũ chưa có `conn`, nâng cấp từng ô nháp bằng kề 4-hướng trên `placedPaths ∪ draftPaths` (hoặc loại ô thiếu `conn` ở `sanitizeBuildDraftState` nếu không hợp lệ) để không mất nét nháp khi người dùng vừa cập nhật extension.
   - **Tính lũy đẳng:** Chạy `v13.up` hai lần liên tiếp cho kết quả giống hệt nhau (không ghi đè lại `conn` đã có nếu save đã ở `civ.schemaVersion >= 8`).

### 5.3. Phục hồi Save Lỗi & Bất biến `ADVANCE_ERA`
- **`validateCivilizationState`:** Kiểm tra mỗi `PathTileRecord` có `Number.isInteger(tile.conn) && tile.conn >= 0 && tile.conn <= 15`, `tile.blocked` (nếu định nghĩa) là số nguyên `0..15`, `(tile.conn & (tile.blocked ?? 0)) === 0`, và mọi cặp láng giềng đối xứng.
- **`sanitizeCivilizationState` (TUYỆT ĐỐI KHÔNG reset trắng save khi hỏng bit):**
  - Trước khi trả lỗi hủy state nếu chỉ lệch bit mặt nạ:
    - Tự chuẩn hóa `conn = (typeof p.conn === 'number' ? Math.trunc(p.conn) & 15 : legacyMask)`.
    - Xóa mọi bit `conn` và `blocked` trỏ ra ô trống / ô khóa / footprint công trình.
    - Với cặp láng giềng `(A, B)` bị bất đối xứng do sửa file tay hoặc crash: ưu tiên **lấy giao `(A→B) && (B→A)` cho `conn`** (hoặc tự vá đối xứng nếu một phía còn hợp lệ và không `blocked`), giữ **`union` cho `blocked`** rồi cắt `(conn & blocked)` — đảm bảo `sanitizeCivilizationState` luôn tự chữa lành sạch sẽ `100%`.
- **Chuyển Era (`ADVANCE_ERA`):**
  - Đường đã đặt trên bản đồ (`civState.paths`) **giữ nguyên `era`, `conn`, `blocked`, `paidCoins`**.
  - Đường chưa đặt nằm trong `inventory['path']` **hoàn `100% paidUnitCoins`**, xóa stack khỏi Kho và xóa `fq_build_draft`.

---

## 6. TILE & HOOK `P8.4` (`64×64`, ĐƯỜNG MẢNH RÕ KHE CỎ)

### 6.1. Bố cục Spritesheet `64×64 px` (`cols: 4, rows: 4, tileSize: 16`)
Gỡ bỏ hoàn toàn hàng 4 (`Row 4`, `64×80`) của `P7.9b`. Mỗi Era 2–6 dùng đúng **1 tấm `64×64 px`** chứa **`16` ô `16×16 px`** đánh số trực tiếp theo giá trị `conn = 0..15`:

| Hàng (`y`) | Cột `0` (`x=0..15`) | Cột `1` (`x=16..31`) | Cột `2` (`x=32..47`) | Cột `3` (`x=48..63`) |
|---|---|---|---|---|
| **Hàng 0 (`y=0..15`)** | `0 · isolated` (chấm/tấm đơn) | `1 · end_n` (cụt mở Bắc) | `2 · end_e` (cụt mở Đông) | `3 · corner_ne` (cua `N↔E`) |
| **Hàng 1 (`y=16..31`)** | `4 · end_s` (cụt mở Nam) | `5 · straight_ns` (thẳng `N↔S`) | `6 · corner_es` (cua `E↔S`) | `7 · tee_nes` (ngã ba mở `W` kín) |
| **Hàng 2 (`y=32..47`)** | `8 · end_w` (cụt mở Tây) | `9 · corner_nw` (cua `N↔W`) | `10 · straight_ew` (thẳng `E↔W`) | `11 · tee_new` (ngã ba mở `S` kín) |
| **Hàng 3 (`y=48..63`)** | `12 · corner_sw` (cua `S↔W`) | `13 · tee_nsw` (ngã ba mở `E` kín) | `14 · tee_esw` (ngã ba mở `N` kín) | `15 · cross_nesw` (ngã tư 4 chiều) |

### 6.2. Hình học Pixel Mảnh trong Ô `16×16` (`8px` Mặt + Viền / `4px` Lề mỗi bên)
Để **hai đường song song ở 2 hàng/cột kề nhau hiện rõ dải cỏ xanh ở giữa** mà vẫn đủ dày để đẹp ở `48px` (`100%` map zoom):
- **Trục giữa thân đường (`[4..11]`):** Tổng bề rộng **`8 px`** gồm **`6 px` lòng đường `[5..10]`** và **`1 px` viền tối (`curb`) ở `4` và `11`**.
- **Khoảng lề trong suốt (lộ nền cỏ `TerrainBitmapCanvas`):** **`4 px` ở mỗi phía (`0..3` và `12..15`)**.
  - Khi hai đường thẳng song song nằm trên hàng `0` và hàng `1` không nối dọc: phần hở giữa viền dưới của hàng `0` (`y=11`) và viền trên của hàng `1` (`y=4` của hàng `1`) có đúng **`4 + 4 = 8 px` cỏ xanh** (`50%` chiều cao ô) — **phân tách tuyệt đối 2 con đường song song, `0` cảm giác dải đặc 2 ô**!
- **Quy tắc vẽ từng biến thể:**
  - Tâm lõi `[5..10] × [5..10]` luôn tô vật liệu mặt đường; mỗi hướng `d ∈ {N, E, S, W}` nếu **bật bit** sẽ vươn lòng `[5..10]` tới tận mép ngoài (`0` hoặc `15`) với 2 đường viền song song ở cạnh (`4` và `11`); nếu **tắt bit** sẽ khép kín bằng cạnh viền `1 px` tại `4` hoặc `11` (bo vát `1 px` tại 4 góc ngoài không nối như `(4,4)`, `(11,4)`, `(4,11)`, `(11,11)` để đầu cụt & góc cua `L` tròn trịa, êm mắt).
  - Tại các giao điểm `L`, `T`, `+`, đặt đúng `1 px` điểm chốt góc trong tại giao điểm viền (`(4,4)`, `(11,4)`, `(4,11)`, `(11,11)` tương ứng cặp cánh kề đang mở) giúp giữ độ sắc của ngã ba/ngã tư.
  - **Không bao giờ lấp đầy `[0..15] × [0..15]` ở bất kỳ biến thể nào** — mọi góc thừa luôn là `.` (trong suốt) để hòa 100% vào nền cỏ từng Era ở `P8.4` và chịu bóng tối / ánh đèn `P8.1`.

### 6.3. Bảng Màu Era 2–6 (`26` màu `TINY_TOWN_PALETTE`) & Hook `P8.4`
Mỗi Era dùng thuần bộ 26 màu chuẩn (không thêm hex mới), tương ứng spec xuất PNG cho họa sĩ ở `P8.4`:

| Era | `styleKey` | Chất liệu đường ray / lát mỏng (`6px` + `1px` viền) | Hook asset `P8.4` (`PATH_ERA_SPRITESHEET_HOOKS`) |
|---|---|---|---|
| **Era 2 `BRONZE_AGE`** | `packed_earth` | Lối đất nện vàng ấm (`o`, `t`, `c`, viền `d`) | `/assets/sprites/paths/path_bronze_packed.png` (`64×64`) |
| **Era 3 `IRON_AGE`** | `cobble_gray` | Lối đá cuội xám sẫm ghép sát (`g`, `S`, `s`, viền `k`) | `/assets/sprites/paths/path_iron_packed.png` (`64×64`) |
| **Era 4 `CLASSICAL`** | `limestone_flag` | Lối phiến đá vôi sáng viền đá xanh (`w`, `S`, `g`, viền `k`) | `/assets/sprites/paths/path_classical_packed.png` (`64×64`) |
| **Era 5 `MEDIEVAL`** | `moss_paver` | Lối đá rêu cổ lát hẹp (`S`, `g`, `G`, viền `k`) | `/assets/sprites/paths/path_medieval_packed.png` (`64×64`) |
| **Era 6 `RENAISSANCE`** | `terracotta_promenade` | Lối gạch nung lát chỉ sáng (`w`, `r`, `o`, viền `d`) | `/assets/sprites/paths/path_renaissance_packed.png` (`64×64`) |

*(Khi có PNG thật trong `P8.4`, `pathBitmapRenderer.ts` vẽ trực tiếp 16 ô `16×16` từ sheet `64×64`; lúc chưa có PNG, dùng bộ ma trận fallback thuần `TINY_TOWN_PALETTE` cho kết quả cùng kích thước đường mảnh `8px`).*

---

## 7. CA BIÊN & MINH HỌA ASCII (`9` TÌNH HUỐNG BẮT BUỘC)

*(Ký hiệu: `─` `│` `┌` `┐` `└` `┘` `├` `┤` `┬` `┴` `┼` `●` là đường mảnh `conn`; khoảng trắng `·` là khe cỏ xanh; số trong ngoặc là giá trị `conn` thập phân theo `N=1, E=2, S=4, W=8`.)*

### (a) Hai đường song song kề nhau (`2` nét riêng trên 2 hàng liền kề)
```text
Nét 1: (0,0) -> (1,0) -> (2,0) -> (3,0)
Nét 2: (0,1) -> (1,1) -> (2,1) -> (3,1)

Hàng 0:  ●═══●═══●═══●   (0,0):2(E)   (1,0):10(EW) (2,0):10(EW) (3,0):8(W)
          ·   ·   ·   ·   <-- 8px khe cỏ xanh liên tục, 0 nối N<->S
Hàng 1:  ●═══●═══●═══●   (0,1):2(E)   (1,1):10(EW) (2,1):10(EW) (3,1):8(W)
```

### (b) Góc cua chữ L
```text
Nét: (0,0) -> (1,0) -> (2,0) -> (2,1) -> (2,2)

(0,0):2(E) ══ (1,0):10(EW) ══ (2,0):12(SW)
                                  ║
                              (2,1):5(NS)
                                  ║
                              (2,2):1(N)
```

### (c) Ngã ba chữ T
```text
Đã có: Hàng 0 [(0,0):2, (1,0):10, (2,0):8]
Nét mới bắt đầu từ (1,0) kéo xuống (1,1) -> (1,2) (hoặc kéo (1,2)->(1,1) đâm đầu vào (1,0)):

(0,0):2(E) ══ (1,0):14(ESW) ══ (2,0):8(W)
                  ║
              (1,1):5(NS)
                  ║
              (1,2):1(N)
```

### (d) Ngã tư 4 chiều (`+`)
```text
Đã có: Hàng 1 [(0,1):2, (1,1):10, (2,1):8]
Nét mới kéo xuyên qua từ (1,0) -> (1,1) -> (1,2):

              (1,0):4(S)
                  ║
(0,1):2(E) ══ (1,1):15(NESW) ══ (2,1):8(W)
                  ║
              (1,2):1(N)
```

### (e) Vòng kín (`2×2` và `3×3` rỗng ruột)
```text
Vòng 2×2 (kéo (0,0)->(1,0)->(1,1)->(0,1)->(0,0)):
  (0,0):6(ES)  ══ (1,0):12(SW)
      ║               ║
  (0,1):3(NE)  ══ (1,1):9(NW)

Vòng 3×3 (kéo quanh chu vi tới (0,0)):
  (0,0):6(ES) ══ (1,0):10(EW) ══ (2,0):12(SW)
      ║             · (cỏ) ·          ║
  (0,1):5(NS)                     (2,1):5(NS)
      ║             · (cỏ) ·          ║
  (0,2):3(NE) ══ (1,2):10(EW) ══ (2,2):9(NW)
```
*(Nếu chỉ kéo `(0,0)→(1,0)→(1,1)→(0,1)` mà KHÔNG kéo lại lên `(0,0)`, cạnh `(0,0)↔(0,1)` giữ mở thành chữ `U`: `(0,0):2`, `(0,1):2`)*

### (f) Đường cụt chạm rìa công trình (`[Nhà]` ở `(2,0)`)
```text
Nét kéo hướng về [Nhà] tại (2,0) — ô (2,0) bị chặn, rawTrace dừng ở (1,0):

(0,0):2(E) ══ (1,0):8(W)   [  NHÀ  ]   <-- (1,0) bo tròn đầu cụt phía Đông, 0 đâm vào nhà
```

### (g) Hai đường song song, sau đó vẽ một cầu nối vuông góc ở giữa
```text
Ban đầu: Hàng 0 [(0,0):2, (1,0):10, (2,0):10, (3,0):8]
         Hàng 1 [(0,1):2, (1,1):10, (2,1):10, (3,1):8]
Dùng Cọ kéo cầu nối dọc từ (1,0) -> (1,1) (hoặc dùng công cụ Cắt/Nối bấm vào ranh (1,0)|(1,1)):

Hàng 0:  (0,0):2(E) ══ (1,0):14(ESW) ══ (2,0):10(EW) ══ (3,0):8(W)
             ·              ║                ·             ·
Hàng 1:  (0,1):2(E) ══ (1,1):11(NEW) ══ (2,1):10(EW) ══ (3,1):8(W)
```
*(Chỉ đúng cột `x=1` tạo cầu nối; cột `0, 2, 3` vẫn giữ khe cỏ tách biệt hoàn toàn!)*

### (h) Xóa một ô ở giữa
```text
Trước xóa (hàng 1 trong ca g, hoặc dải (0,0)-(1,0)-(2,0) nối (1,1)):
  (0,0):2(E) ══ (1,0):14(ESW) ══ (2,0):8(W)
                    ║
                (1,1):1(N)

Sau khi Tẩy / Nhà đè xóa (1,0):
  (0,0):0(iso)    [trống]    (2,0):0(iso)
                    ·
                (1,1):0(iso)
```
*(Nếu `(1,1)` trước đó có `(1,2)` ở dưới, `(1,1)` đổi từ `5(NS)` thành `4(S)`, giữ nguyên nối xuống `(1,2)`.)*

### (i) Undo sau khi đã nối với đường có sẵn (`placedPaths`)
```text
1. Trước Draw (đã Confirm): (0,0):2 ══ (1,0):10 ══ (2,0):8
2. Trong Build Mode, kéo 1 nét nháp (1,0) -> (1,1) -> (1,2):
   - Dữ liệu thật civState.paths KHÔNG ĐỔI: (1,0).conn vẫn = 10.
   - Dữ liệu nháp draftPaths chứa: [(1,1){conn:5, strokeId:'s1'}, (1,2){conn:1, strokeId:'s1'}].
   - Preview trên Canvas suy dẫn động: (1,0) hiển thị 10 | 4 = 14 (ngã ba T mượt).
3. Bấm Undo (Ctrl+Z):
   - Xóa strokeId:'s1' -> draftPaths = [].
   - Preview của (1,0) lập tức quay về đúng 10 (đường thẳng E-W ban đầu, 0 vết nối thừa!).
```

---

## 8. HIỆU NĂNG (`< 20 ms` CHO `250 / 500` Ô)

1. **Không còn `O(N)` quét lại hàng xóm khi render khung hình:** Vì `conn` đã được lưu trực tiếp trong `PathTileRecord.conn` và `DraftPathTile.conn`, hàm render `renderPathBitmap` đọc thẳng `tile.conn` trong **`O(1)` mỗi ô** (chỉ khi `draftPaths.length > 0` mới chạy 1 vòng `O(|draftPaths|)` cập nhật map `effectiveConn` cục bộ cho tối đa 4 hàng xóm của các ô nháp — vài micro-giây).
2. **Chi phí cập nhật khi rải/xóa/ngắt nối:** Chạm tối đa `|rawTrace| + 4` ô lân cận — **`O(|stroke|)`**.
3. **Cache vẽ `<PathBitmapCanvas />`:**
   - `computePathRenderSignature` băm `renderBox`, `currentEra`, và chuỗi `(x, y, effectiveConn, era)` của từng ô Đường.
   - **Khi Pan hoặc Zoom camera:** `renderSignature` **không đổi → `0` lần vẽ lại canvas (`0.0 ms`)**.
   - **Đo ngưỡng ngân sách `< 20 ms`:** Toàn bộ bitmap `250` và `500` ô vẽ 1 pass trên offscreen/2D canvas với mỗi sprite `16×16` tối đa vài chục `fillRect` (hoặc 1 lệnh `drawImage` khi dùng PNG `P8.4`), ước tính **`< 4 ms` (`250` ô)** và **`< 8 ms` (`500` ô)** — thấp hơn ngưỡng `20 ms` hơn `2.5×`.

---

## 9. KẾ HOẠCH CHIA CHẶNG CODE (`P7.9d`) & MA TRẬN KIỂM THỬ

| Chặng | Phạm vi công việc chính | Tệp dự kiến tạo / sửa | Cổng xanh bắt buộc trước khi sang chặng sau |
|---|---|---|---|
| **Chặng 0 — Dọn nền & Gỡ `P7.9b`** | 1. Xóa tệp chết `src/ui/components/DurationPresetChips.tsx` (dứt điểm `5` lỗi `tsc` + `i18nStaticGuard`).<br>2. Gỡ bỏ hoàn toàn **`P7.9b` (`PATH-CORNER`)**: xóa `__tests__/ui/pathCornerAutoTile.test.ts`; gỡ `PATH_CORNER_*`, `cornerMask`, `computePathCornerMask*`, `recomputePathNeighborhoodMasks` khỏi `pathRules.ts`; gỡ `Row 4`, `curbSpans`, `cutoutSpans`, phần tư góc khít khỏi `pathSprites.ts` & `pathBitmapRenderer.ts`; đưa `PATH_ERA_SPRITESHEET_HOOKS` về `rows: 4, 64×64`; dọn `SpriteGallery.tsx` & `pathUiAndPerf.test.ts`.<br>3. Giữ nguyên `v12_pathEraStyleSchema.ts` & hạ tầng `P7.9` sẵn có, dựng sạch `npm run lint` = **`0` lỗi**. | `DurationPresetChips.tsx` *(xóa)*, `pathCornerAutoTile.test.ts` *(xóa)*, `pathRules.ts`, `pathSprites.ts`, `pathBitmapRenderer.ts`, `SpriteGallery.tsx`, `pathUiAndPerf.test.ts` | `tsc --noEmit` **`0` lỗi**, không còn tham chiếu `cornerMask` / `64×80` Row 4; sẵn sàng xây mới lõi ray ở Chặng A. |
| **Chặng A — Lõi Đường Ray & Sprite `64×64`** | 1. Nâng cấp `src/core/civilization/pathRules.ts`: giữ các helper `P7.9` (`interpolateManhattanPath`, `snapPathTargetCardinal`, `validatePathPlacementOnGrid`, `getNextPathBrushEra`) và thêm `PATH_CONN_*`, `applyRailStroke`, `toggleRailEdge`, `clearNeighborRailBits`, `reconcileRailAdjacencyOnCommit`, `sanitizeRailTopology`, `computeEffectiveRailPathsForPreview`.<br>2. Nâng cấp `src/ui/components/civilization/pathSprites.ts` về **`16` biến thể ray mảnh `8px` (`[4..11]`) trong `16×16` (`64×64`, thuần `TINY_TOWN_PALETTE`, `rows: 4`)**. | `pathRules.ts`, `pathSprites.ts`, `__tests__/core/pathRailRules.test.ts` *(mới)*, cập nhật `pathSystem.test.ts` | Test **đầy đủ 9 ca biên (a–i)**, `blocked` persistence, bất biến đối xứng, `8px` khe cỏ song song, và `26`-màu palette sạch. |
| **Chặng B — Schema `v13 / civ v8`, Migration & SW/Client Parity** | 1. Nâng `buildingTypes.ts` (`conn`, `blocked?` trên `PathTileRecord` & `DraftPathTile` & `PathPlacementSpec`), `civilizationState.ts` (`civ v8`, validate + tự chữa save), `migrationRunner.ts` + `v13_pathRailConnSchema.ts`.<br>2. Mở rộng `CONFIRM_PLACEMENTS`, `REMOVE_PATHS`, `overwritePathsUnderCoords`, `UPDATE_PATH_CONNECTIONS` ở `civilizationCoordinator.ts`, `messageHandler.ts`, `messages.ts`, `errors.ts`, `extensionClient.ts`. | `buildingTypes.ts`, `civilizationState.ts`, `inventoryAndShop.ts`, `buildDraft.ts`, `migrationRunner.ts`, `v13_pathRailConnSchema.ts`, `civilizationCoordinator.ts`, `messageHandler.ts`, `messages.ts`, `errors.ts`, `extensionClient.ts` | Test `v11→v12→v13` & `v12→v13`, save hỏng tự chữa, atomicity `CONFIRM_PLACEMENTS` + `REMOVE_PATHS` + `UPDATE_PATH_CONNECTIONS` + `ADVANCE_ERA`, parity SW vs `extensionClient.ts`, `errorCodesAndTranslator`. |
| **Chặng C — Canvas Renderer, UI Cắt/Nối, Gallery, i18n & Perf** | 1. Cập nhật `pathBitmapRenderer.ts` & `PathBitmapCanvas.tsx` đọc `tile.conn` (`O(1)`/`64×64`, `z-[1]`, Zoom/Pan & `P8.1` Day/Night).<br>2. Mở rộng `MapGridView.tsx` (`rawTrace` gồm ô cũ đi qua, Edge Hit-Test + hover `cut/link`), `HorizontalBuildBar.tsx` (nút `Cắt/Nối`), `CivilizationScreen.tsx`, `SpriteGallery.tsx` (Section 8 `64×64` + demo song song/T/cầu nối/ngắt nối), i18n EN/VI.<br>3. Cập nhật `docs/QA_ERA_ADVANCE.md`, `docs/design_shop_inventory_build.md`, `docs/test_inventory.md` & benchmark `< 20ms`. | `pathBitmapRenderer.ts`, `PathBitmapCanvas.tsx`, `MapGridView.tsx`, `HorizontalBuildBar.tsx`, `CivilizationScreen.tsx`, `SpriteGallery.tsx`, `src/i18n/locales/{en,vi}.ts`, `pathUiAndPerf.test.ts` | `npm test` **100% PASS**, `npm run lint` **`0` lỗi**, benchmark `250/500` ô `< 20ms`, `i18nStaticGuard` + `fullBilingual`, `npm run build` (`ERA_ADVANCE_ENABLED=false`) & `VITE_ERA_ADVANCE=true` PASS. |

---

## 10. ĐIỂM CẦN CHỦ DỰ ÁN QUYẾT (`6` ĐIỂM CHỐT TRƯỚC `P7.9d`)

1. **Thời điểm lưu thao tác Công cụ `Cắt/Nối` (`Edge Toggle`) giữa hai ô đã đặt (`placed ↔ placed`):**
   - **Phương án A *(Khuyến nghị)*:** Với cạnh chạm `draftPaths`, lưu ngay trong `fq_build_draft` (Undo được); với cạnh giữa hai ô `placedPaths` đã xây, gọi ngay `UPDATE_PATH_CONNECTIONS` tại SW (y hệt cơ chế `Tẩy Đường` `REMOVE_PATHS` đang dùng), nên dù không còn ô nháp nào (`Confirm (0)`) vẫn cắt/nối được ngay lập tức.
   - **Phương án B:** Gom cả các lần cắt/nối giữa hai ô `placedPaths` vào `fq_build_draft.edgePatches` và chỉ lưu khi bấm `Xác nhận` (cho phép Undo bằng `Clear All`, nhưng phải mở khóa nút `Xác nhận` ngay cả khi `draftCount = 0`).

2. **Khi đang rải Cọ Đường mà kéo trực tiếp băng qua một cạnh đã bị `Cắt/Nối` (`blocked = 1`) từ trước:**
   - **Phương án A *(Khuyến nghị)*:** **Giữ nguyên trạng thái ngắt nối (`blocked` thắng `brush`)** — cọ mới chỉ nối các ô khác nhưng không tự hàn lại khe đã cắt tay; muốn nối lại thì bấm chính cạnh đó bằng `Cắt/Nối` (chống lỡ tay làm hỏng hai đường song song từng tốn công tách).
   - **Phương án B:** Nếu người chơi kéo nét trực tiếp đâm xuyên qua đúng cạnh `A ↔ B` bị `blocked`, coi đó là chủ ý nối lại và tự gỡ `blocked`.

3. **Click đơn `1` ô trống (`không kéo`) nằm sát ngay cạnh ô Đường có sẵn:**
   - **Phương án A *(Khuyến nghị)*:** Chỉ tự nối nếu ô hàng xóm đó là **đầu mút cụt thẳng hàng** (`popcount(conn) === 1` mở đúng về phía ô mới click — tiện click từng ô nối dài đường thẳng mà không dính vào hông đường song song); nếu chạm ô cô lập (`conn === 0`) hoặc cạnh hông đường đang chạy (`E─W`), giữ `conn = 0` (hoặc chờ người dùng kéo qua / bấm nối).
   - **Phương án B:** Click đơn `1` ô luôn tạo ô cô lập `conn = 0`; chỉ khi **kéo** từ ô này sang ô kia mới tạo nối (chuẩn ray tuyệt đối, 0 bất ngờ).

4. **Độ rộng khe hở giữa 2 đường song song kề nhau trong `16×16` (`8px` vs `6px`):**
   - **Phương án A *(Khuyến nghị)*:** Tổng bề rộng đường **`8px`** (`[4..11]` = `6px` mặt + `1px` viền 2 bên) → để lộ **`8px` khe cỏ (`50%` ô)** giữa hai đường song song.
   - **Phương án B:** Đường siêu mảnh **`6px`** (`[5..10]` = `4px` mặt + `1px` viền) → khe cỏ **`10px`** (thoáng hơn nữa ở song song, nhưng nét hơi mảnh khi thu nhỏ `50%`).

5. **Tự nối đầu mũi nét (`J3 — Head-on Stop`, ví dụ kéo lên từ `(1,2)→(1,1)` rồi thả chuột ngay trước `(1,0)`):**
   - **Phương án A *(Khuyến nghị)*:** **Bật `J3`** — nếu hướng bước kéo cuối lao thẳng vuông góc vào một ô Đường có sẵn phía trước và không bị `blocked`, tự nối vào ô đó (rất tự nhiên khi nối vào đường ngang hoặc khép vòng mà thả chuột sớm 1 ô, và không bao giờ dính khi kéo song song).
   - **Phương án B:** Tắt `J3` — bắt buộc con trỏ phải chạm hẳn vào ô Đường đích `(1,0)` mới nối chữ `T` / khép vòng.

6. **Tẩy một ô Đường ở giữa có giữ lại dấu vết ngắt nối cũ (`blocked`) hay xóa sạch?**
   - **Phương án A *(Khuyến nghị)*:** **Xóa sạch cả bit `conn` lẫn `blocked`** hướng về ô vừa bị xóa trên 4 hàng xóm (tránh hiện tượng sau này đặt lại một ô Đường mới ở chỗ trống cũ mà lại bị kẹt "không nối được" một cách khó hiểu do vết cắt cũ từ trước).
   - **Phương án B:** Giữ nguyên `blocked` trên hàng xóm dù ô bên cạnh đã bị xóa.
