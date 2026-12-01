# Iron Age Pixel Art Asset Request (Milestone 5C-3)

This document records the canonical visual specification for the **Iron Age** sprites so that future dedicated hand-crafted pixel-art PNGs (if commissioned) align 1:1 with the shipped `5C-3` code-defined matrices and reused spritesheets.

## 1. Current Shipped Assets (`5C-3`, Zero New Binary PNGs)
- **Buildings (`src/ui/components/civilization/ironSpriteData.ts` & `ironConstructionSpriteData.ts`):**
  - Pure `PixelSpriteMatrix` definitions quantized strictly to `TINY_TOWN_PALETTE` (`#3f2631` outlines; slate/iron `#52607c`, `#5a6988`, `#8b9bb4`, `#c0cbdc`; water `#009adc`, `#76e4ff`; forge/hearth glow `#e38628`, `#fdbe53`, `#e84537`).
  - 4-stage construction sprites (`0..3`: blueprint + 35%/65%/90% bottom-up scaffolding reveal).
- **Villagers (`VillagerSprite.tsx` + `spriteRegistry.ts`):**
  - Reuses existing `64x64` (`4x4` grid of `16x16` cells) villager PNG sheets (`smith.png`, `merchant.png`, `mason.png`) with deterministic CSS iron-slate filter differentiation (`metallurgist` -> steel tint on `smith.png`, `broker` -> indigo-gold guild tint on `merchant.png`, `architect` -> slate-draftsman tint on `mason.png`).
- **Tool Skins (`public/assets/sprites/era/tool_skins_16.png`):**
  - Row `2` (y = `32px`) already contains the 4 Iron Age `16x16` tools (`axe`, `pickaxe`, `sickle`, `hammer`).

## 2. Optional Future Binary Upgrade Specs
If binary PNG replacements are provided later in `public/assets/sprites/`:

### A. 10 Iron Age Buildings (`16px` per grid cell)
| ID | English Name | Footprint | Target Dimensions | Palette / Visual Motif |
|---|---|---|---|---|
| `iron_aqueduct` | Aqueduct | 3x2 | `48x32` px | Double-arched dressed stone & iron viaduct with blue water channel |
| `iron_milestone_arch` | Milestone Arch | 2x2 | `32x32` px | Carved stone & iron triumphal arch with gilded keystone |
| `iron_hall` | Iron Hall | 4x2 | `64x32` px | Timber-and-iron guild hall with steep slate gable roofs |
| `iron_chronicle_archive` | Chronicle Archive | 3x2 | `48x32` px | Domed stone archive hall with slate wings & scroll banners |
| `iron_senate` | Iron Senate | 4x3 | `64x48` px | Colonnaded stone-and-slate civic hall with central pediment |
| `iron_watermill` | Watermill | 2x3 | `32x48` px | Stone millhouse with iron-rimmed waterwheel over millrace |
| `iron_quarry` | Stone Quarry | 3x3 | `48x48` px | Stepped stone pit, timber crane derrick, iron rails & blocks |
| `iron_canal_wharf` | Canal Wharf | 3x2 | `48x32` px | Stone canal quay, blue basin, timber pier & cargo crates |
| `iron_foundry` | Iron Foundry | 3x2 | `48x32` px | Tall blast-furnace stack, brick & slate roof, glowing hearth |
| `iron_guildhouse` | Iron Guildhouse | 3x3 | `48x48` px | Twin-gable fortified guild complex with central archway |

### B. 3 Iron Age Villagers (`64x64` PNG sheets: 4 cols x 4 rows of `16x16` px)
Row 0: `idle` (2 frames), Row 1: `walk_down` (4 frames), Row 2: `walk_right` (4 frames), Row 3: `walk_left` (4 frames).
- `metallurgist.png`: dark apron, iron tongs/tunic accent.
- `broker.png`: indigo-slate coat, guild ledger/scale accent.
- `architect.png`: slate-blue cloak, drafting square/scroll accent.
