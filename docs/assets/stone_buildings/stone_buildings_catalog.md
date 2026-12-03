# Bảng Tổng Hợp Asset Công Trình Stone Age (Chặng 0b)

- Bảng tổng hợp xuất trực tiếp từ `STONE_AGE_BUILDING_DEFINITIONS`, `STONE_AGE_SPRITE_DATA`, `CONSTRUCTION_SPRITE_STAGES` và `CONSTRUCTION_PLACE_SPEC`.
- Toàn bộ 6 công trình Stone Age hiện sử dụng **1 sprite cho mọi cấp** (`spritePerLevelStatus: "một sprite cho mọi cấp"`).
- Contact sheet tổng hợp: [`stone_buildings_contact_sheet.png`](./stone_buildings_contact_sheet.png) (nền cỏ `#84c669` + nền đất `#bd6c4a` + lưới `16px`) & [`stone_construction_contact_sheet.png`](./stone_construction_contact_sheet.png) (4 giai đoạn thi công).

| `id` | Tên | Category | Footprint | Sprite (px) | Nguồn asset | Giai đoạn thi công | `maxLevel` (Catalog / Thực tế) | Giới hạn đặt | `baseCost` | `mult` | `placeJob` | Hiệu ứng | Trạng thái sprite/cấp |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---|---|---|
| `stone_age_campfire` | Campfire | `DECORATIVE` | `1×1` (1 ô) | `16×16` | hand-drawn + Tiny Town tile refs [#106] | 0 | 3 *(thực tế: 1)* | 3 | 4 | 1.5 | 0 crew · 0s | Không (Trang trí) | một sprite cho mọi cấp |
| `stone_age_totem` | Standing Stone | `DECORATIVE` | `1×1` (1 ô) | `16×16` | hand-drawn (Tiny Town palette) | 4 | 3 *(thực tế: 1)* | 3 | 8 | 1.6 | 1 crew · 3600s | Không (Trang trí) | một sprite cho mọi cấp |
| `stone_age_study_cave` | Rock Shelter | `FOCUS_SUPPORT` | `3×3` (9 ô) | `48×48` | hand-drawn (Tiny Town palette) | 4 | 5 | 1 | 12 | 1.75 | 1 crew · 3600s | FOCUS_FEATURE_UNLOCK: focus_preset_cave_retreat | một sprite cho mọi cấp |
| `stone_age_elder_hut` | Elder's Hut | `FOCUS_SUPPORT` | `2×2` (4 ô) | `32×32` | hand-drawn (Tiny Town palette) | 4 | 5 *(thực tế: 1)* | 2 | 20 | 1.8 | 2 crew · 7200s | FOCUS_STAT_UNLOCK: focus_metric_streak_analysis | một sprite cho mọi cấp |
| `stone_age_foraging_post` | Foraging Post | `ECONOMY_EFFECT` | `2×2` (4 ô) | `32×32` | hand-drawn + Tiny Town tile refs [#5, #107, #130] | 4 | 5 | 4 | 15 | 1.6 | 1 crew · 3600s | COIN_BONUS +2.0%/lv | một sprite cho mọi cấp |
| `stone_age_food_cache` | Primitive Granary | `ECONOMY_EFFECT` | `2×3` (6 ô) | `32×48` | hand-drawn + Tiny Town tile refs [#107, #130] | 4 | 5 | 4 | 30 | 1.8 | 2 crew · 7200s | COIN_BONUS +3.0%/lv | một sprite cho mọi cấp |
