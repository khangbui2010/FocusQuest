# Focus Quest — Đặc tả định dạng sprite `indexed-v3` (P8.25)

## 1. Mục đích

`BUILDING_PALETTE_V2` đã sử dụng **93/93** phím ASCII in được (`92` màu đặc + `'S'` bóng nền), nên không còn chỗ thêm màu mới cho các Era sau Renaissance (Era 7 Industrial trở đi).

Định dạng `indexed-v3` giải quyết giới hạn này mà **không sửa đổi dữ liệu hay SHA-256 hash** của 65 sprite Stone → Renaissance hiện có:
- Mỗi pixel mã hoá bằng **2 ký tự hex viết thường** (`00`–`ff`), tối đa **256 mục** mỗi palette.
- **2 token dành riêng** (`00` = trong suốt, `01` = bóng nền `rgba(34, 60, 26, 90)`).
- **254 slot màu đặc** (`02`–`ff`), trong đó **`02`–`5d`** kế thừa nguyên vẹn **92 màu đặc** của `BUILDING_PALETTE_V2` theo thứ tự cố định (`BASE_V2_ORDERED_HEXES`), còn **`5e`–`ff`** (**162 slot trống**) dành riêng cho màu bổ sung của từng Era.
- Mỗi palette định danh bởi `paletteId` trong `ERA_PALETTES_V3`.

## 2. Cấu trúc `PixelSpriteMatrix`

```ts
export interface PixelSpriteMatrix {
  readonly id: string;
  readonly width: number;          // px, bội số của 8 (thường 16/32/48/64)
  readonly height: number;         // px = footprint.height * 16 + overflowTop
  readonly overflowTop?: number;   // 0..32
  readonly palette?: 'tiny_town' | 'v2' | 'indexed-v3';
  readonly paletteId?: string;     // BẮT BUỘC khi palette === 'indexed-v3'
  readonly rows: readonly string[]; // height hàng; mỗi hàng dài đúng 2 * width ký tự hex thường
  readonly reusedTiles: readonly ReusedTileReference[];
}
```

## 3. Quy tắc token & bóng nền

| Token | Ý nghĩa | Ràng buộc |
|---|---|---|
| `00` | Trong suốt (tương đương `.` ở v2) | Hợp lệ ở mọi hàng. RGBA `(0, 0, 0, 0)`. |
| `01` | Bóng nền (tương đương `S` ở v2) | RGBA `(34, 60, 26, 90)` (`rgba(34, 60, 26, 0.352941)`). **Với sprite `indexed-v3` mới, CHỈ được phép ở hàng cuối cùng `y === height - 1`** (validator mặc định báo lỗi nếu sai). Riêng **23/65** sprite V2 cũ có `'S'` ở 2–6 hàng đáy nên kiểm chứng round-trip `v2 → v3` truyền cờ opt-in `allowShadowAnyRow: true` (không sửa dữ liệu/hash cũ). Animation frame-delta không được ghi hoặc ghi đè `01`. Khi `hideGroundShadow: true`, `computeSpriteRects` bỏ qua `01`. |
| `02`–`5d` | 92 màu đặc kế thừa từ `BUILDING_PALETTE_V2` | `arrayIndex = parseInt(token, 16) - 2` (`0..91`). Không được đổi thứ tự. |
| `5e`–`ff` | Màu riêng theo Era (`paletteId`) | `arrayIndex = parseInt(token, 16) - 2` (`92..253`). Tối đa **162 màu mở rộng** mỗi palette. |

### Quy ước nghiêm ngặt
- Chỉ chấp nhận hex **viết thường** khớp `/^[0-9a-f]{2}$/`. Ký tự hoa (`0A`, `FF`), khoảng trắng, `.` hoặc `S` đều bị từ chối.
- `row.length === sprite.width * 2` cho mọi hàng `y ∈ [0, height - 1]`.
- `sprite.rows.length === sprite.height`.
- `overflowTop` nguyên trong đoạn `[0, 32]`.
- Không vượt quá **254** phần tử trong `ERA_PALETTES_V3[paletteId]`. Mọi giá trị màu phải là hex 6 chữ số `/^#[0-9a-fA-F]{6}$/`.
- `paletteId` phải tồn tại trong `ERA_PALETTES_V3` (hoặc `paletteRegistry` truyền vào khi test/tooling).

## 4. Bảng chỉ mục kế thừa `BASE_V2_ORDERED_HEXES` (`02`–`5d`)

Thứ tự khớp **100% runtime** của `Object.entries(BUILDING_PALETTE_V2)` sau khi loại `'S'` (do chuẩn ECMAScript xếp khoá số `'0'..'9'` lên trước):

| Token | Index mảng | Phím v2 | Hex | Token | Index mảng | Phím v2 | Hex |
|---|---|---|---|---|---|---|---|
| `02` | `0` | `0` | `#ffc84a` | `30` | `46` | `V` | `#6f4029` |
| `03` | `1` | `1` | `#f6ecd0` | `31` | `47` | `X` | `#4f4c49` |
| `04` | `2` | `2` | `#8f6a46` | `32` | `48` | `Y` | `#68a043` |
| `05` | `3` | `3` | `#d95b3a` | `33` | `49` | `e` | `#783422` |
| `06` | `4` | `4` | `#fff3b0` | `34` | `50` | `f` | `#e6c590` |
| `07` | `5` | `5` | `#9ccc54` | `35` | `51` | `h` | `#ff8a2a` |
| `08` | `6` | `6` | `#a83a2c` | `36` | `52` | `i` | `#c88a52` |
| `09` | `7` | `7` | `#e0a838` | `37` | `53` | `j` | `#a37649` |
| `0a` | `8` | `8` | `#34322f` | `38` | `54` | `l` | `#3a221e` |
| `0b` | `9` | `9` | `#d9442a` | `39` | `55` | `m` | `#c49a6c` |
| `0c` | `10` | `k` | `#3f2631` | `3a` | `56` | `n` | `#cda26c` |
| `0d` | `11` | `K` | `#3d212d` | `3b` | `57` | `q` | `#427236` |
| `0e` | `12` | `N` | `#262b44` | `3c` | `58` | `v` | `#34201c` |
| `0f` | `13` | `G` | `#84c669` | `3d` | `59` | `x` | `#e8c9a0` |
| `10` | `14` | `D` | `#479f4a` | `3e` | `60` | `z` | `#d9c9a0` |
| `11` | `15` | `M` | `#65a556` | `3f` | `61` | `!` | `#7a5434` |
| `12` | `16` | `L` | `#8bd87d` | `40` | `62` | `@` | `#472719` |
| `13` | `17` | `t` | `#eaa56c` | `41` | `63` | `#` | `#55302a` |
| `14` | `18` | `b` | `#bd6c4a` | `42` | `64` | `$` | `#966e46` |
| `15` | `19` | `d` | `#763b36` | `43` | `65` | `%` | `#beb8ae` |
| `16` | `20` | `c` | `#cf8254` | `44` | `66` | `&` | `#1c6084` |
| `17` | `21` | `o` | `#e38628` | `45` | `67` | `*` | `#2f9cbc` |
| `18` | `22` | `y` | `#fdbe53` | `46` | `68` | `=` | `#86dce0` |
| `19` | `23` | `p` | `#fcbc8f` | `47` | `69` | `^` | `#a8946a` |
| `1a` | `24` | `s` | `#fec99c` | `48` | `70` | `~` | `#aaa69e` |
| `1b` | `25` | `a` | `#f28462` | `49` | `71` | `;` | `#bebab2` |
| `1c` | `26` | `w` | `#c0cbdc` | `4a` | `72` | `(` | `#3c2822` |
| `1d` | `27` | `g` | `#8b9bb4` | `4b` | `73` | `)` | `#46342c` |
| `1e` | `28` | `Z` | `#5a6988` | `4c` | `74` | `+` | `#6e2e26` |
| `1f` | `29` | `T` | `#52607c` | `4d` | `75` | `-` | `#963428` |
| `20` | `30` | `u` | `#8c9cb5` | `4e` | `76` | `/` | `#968260` |
| `21` | `31` | `r` | `#c34b35` | `4f` | `77` | `:` | `#be4634` |
| `22` | `32` | `R` | `#e84537` | `50` | `78` | `<` | `#c85438` |
| `23` | `33` | `W` | `#ffffff` | `51` | `79` | `>` | `#ec7850` |
| `24` | `34` | `B` | `#009adc` | `52` | `80` | `?` | `#ece4d0` |
| `25` | `35` | `C` | `#76e4ff` | `53` | `81` | `,` | `#34414e` |
| `26` | `36` | `A` | `#c6bfae` | `54` | `82` | `[` | `#4a5a6a` |
| `27` | `37` | `E` | `#3a211f` | `55` | `83` | `]` | `#666d72` |
| `28` | `38` | `F` | `#9d9788` | `56` | `84` | `_` | `#66798a` |
| `29` | `39` | `H` | `#746f66` | `57` | `85` | `{` | `#8396a6` |
| `2a` | `40` | `I` | `#7e4528` | `58` | `86` | `\|` | `#8c9396` |
| `2b` | `41` | `J` | `#2e1c1e` | `59` | `87` | `}` | `#b4b9bc` |
| `2c` | `42` | `O` | `#dba043` | `5a` | `88` | `"` | `#d3d6d6` |
| `2d` | `43` | `P` | `#b06c32` | `5b` | `89` | `'` | `#2f6a5c` |
| `2e` | `44` | `Q` | `#f4d06a` | `5c` | `90` | `` ` `` | `#4f9a86` |
| `2f` | `45` | `U` | `#a06238` | `5d` | `91` | `\` | `#8ccab0` |

**Slot trống cho mỗi palette Era mới:** `5e` (`92`) .. `ff` (`253`) = **162 màu**.

## 5. Ví dụ sprite `8×8` hoàn chỉnh

Giả sử palette `'example_v3'` mở rộng `BASE_V2_ORDERED_HEXES` với `5e = '#6b2c24'` (gạch đỏ đậm) và `5f = '#c9a24b'` (đồng thau):

- `00` = trong suốt
- `01` = bóng nền (chỉ hàng `y = 7`)
- `27` = outline `#3a211f`
- `5e` = `#6b2c24`
- `5f` = `#c9a24b`

```ts
const EXAMPLE_8X8: PixelSpriteMatrix = {
  id: 'example_indexed_v3_8x8',
  width: 8,
  height: 8,
  overflowTop: 0,
  palette: 'indexed-v3',
  paletteId: 'example_v3',
  rows: [
    '0000272727270000', // y=0 mái
    '00275e5e5e5e2700', // y=1
    '275e5e5f5f5e5e27', // y=2 viền đồng thau
    '275e5e5e5e5e5e27', // y=3
    '275e270202275e27', // y=4 cửa sổ sáng (02=#ffc84a)
    '275e270202275e27', // y=5
    '2727272727272727', // y=6 nền gạch
    '0001010101010100', // y=7 bóng nền (chỉ hợp lệ ở hàng cuối!)
  ],
  reusedTiles: [],
};
```

## 6. Cách thêm màu mới mà không làm hỏng chỉ mục cũ

1. **Chỉ nối thêm (append-only):** luôn đặt màu mới ở cuối mảng palette (`[...BASE_V2_ORDERED_HEXES, ...existingEraColors, '#newhex']`). Tuyệt đối không chèn giữa hay xoá phần tử cũ, nếu không toàn bộ token phía sau sẽ đổi màu.
2. **Không trùng lặp vô ích:** kiểm tra màu đã có trong `02`–`5d` hoặc nhóm Era trước khi cấp slot mới.
3. **Màu outline chuẩn:** ưu tiên tái dùng `27` (`#3a211f`) để đồng bộ viền 1px với Era 1–6.
4. **Hàm kiểm tra trước khi merge:** chạy `validatePixelSpriteData(sprite, { footprint, paletteRegistry })` và `validateSpriteAnimationDef(def, sprite, paletteRegistry)`.

## 7. API đọc pixel thống nhất (`spriteData.ts`)

Mọi module render/bóng/hit-test/animation/export dùng chung các helper trong `src/ui/components/civilization/spriteData.ts`:
- `isIndexedV3Sprite(sprite)`
- `getIndexedV3Palette(paletteId, registry?)`
- `getSpriteRowPixelCount(sprite, row)`
- `getSpritePixelToken(sprite, x, y)`
- `resolveSpriteTokenColor(sprite, token, registry?)`
- `getSpritePixelColor(sprite, x, y, registry?)`
- `iterateSpritePixels(sprite, registry?)`
- `convertV2MatrixToIndexedV3(sprite)` (dùng kiểm chứng round-trip trong bộ nhớ, không ghi đè dữ liệu v2)

## 8. Giới hạn & tương thích ngược

- `tiny_town` và `v2` đi theo nhánh xử lý cũ, **0 thay đổi** về số lượng `<rect>` và SHA-256 hash.
- `computeSpriteRects`, `PixelSprite`, `getSpriteShadowMaskMetrics`, `hitTestBuildingAtMapPixel`, `generateConstructionStages`, `validateSpriteAnimationDef`, `computeAnimationFrameRects`, `rasterizePixelMatrix`, và `tools/png-to-matrix.ts` (`--palette-id <id> --input <png> --sprite-id <id>`) đều hỗ trợ đầy đủ `indexed-v3`.
- Lưu ý: `resolvePixelCycleCssVar(spriteId, x, y, token)` nhận chuỗi token trực tiếp (1 ký tự cho v2, 2 ký tự hex cho `indexed-v3`). Khi khai báo `SPRITE_CYCLE_MASKS` cho sprite `indexed-v3`, truyền `chars: ['0b', '35', '02', '06']` (tương ứng lửa) hoặc token nước tương ứng.

## 9. Mẫu `*_matrices.md` dành cho artist / Claude

```markdown
# <Era Name> Stardew Sprites — `indexed-v3` (`paletteId: <id>`)

- Format: `indexed-v3` (2 ký tự hex viết thường mỗi pixel)
- Width/Height: bội số của 8, `overflowTop <= 32`
- Outline: `27` (`#3a211f`)
- Shadow: `01` (`rgba(34, 60, 26, 90)`) — **chỉ ở hàng cuối cùng**
- Transparent: `00`

## Legend mở rộng (`5e`..`ff`, kế thừa `02`..`5d` từ `BASE_V2_ORDERED_HEXES`)
- `5e` = `#6b2c24` (brick dark)
- `5f` = `#c9a24b` (brass trim)

## <sprite_id> (32x48, ov=16, footprint=2x2)
```
<32*2 = 64 ký tự hex mỗi hàng, đúng 48 hàng>
```
```

### Quy trình chuyển PNG 1× sang `indexed-v3`

```bash
npx tsx tools/png-to-matrix.ts \
  --palette-id <palette_id> \
  --input path/to/sprite.png \
  --sprite-id <sprite_id>
```

Công cụ báo cáo nghiêm ngặt (không âm thầm lượng tử hoá):
- Số pixel ngoài palette (`outOfPaletteCount`)
- Số pixel bóng `(34,60,26,90)` đặt sai trên hàng cuối (`shadowAboveLastRowCount`)
- Kết quả `validatePixelSpriteData`.
