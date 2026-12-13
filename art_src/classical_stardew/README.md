# Classical Age (Era 4) Stardew Sprites (P8.8 / ART-7)

- **Authoritative pixel source:** `art_src/classical_stardew/classical_matrices.md` (archived pixel-for-pixel from user-supplied `classical_matrices.md`, zero hand-drawn or synthetic generation).
- **Materialized PNGs:** `sprites/classical_*.png` (1×) and `sprites/x4/classical_*.png` (4× nearest-neighbor), plus `comparison.png` visual verification sheet.
- **Pipeline:** `npx tsx tools/png-to-matrix.ts --classical-stardew` -> `src/ui/components/civilization/classicalStardewSpriteData.ts` (`CLASSICAL_STARDEW_SPRITE_DATA`, `BUILDING_PALETTE_V2`, 82 entries total including `+9` Classical hexes).
- **12 Slots (Classical Age / Greco-Roman):**
  1. `classical_line_provisions_l16_22` (`provisions_l16_22`, 32×40, ov=8)
  2. `classical_line_dwelling_l16_22` (`dwelling_l16_22`, 48×64, ov=16)
  3. `classical_line_wisdom_l16_22` (`wisdom_l16_22`, 32×48, ov=16)
  4. `classical_line_hearth_l16_22` (`hearth_l16_22`, 16×24, ov=8)
  5. `classical_line_monument_l16_22` (`monument_l16_22`, 16×48, ov=32)
  6. `classical_line_survey_l11_17` (`survey_l11_17`, 32×72, ov=24)
  7. `classical_line_workshop_l11_17` (`workshop_l11_17`, 48×40, ov=8)
  8. `classical_line_aqueduct_l6_12` (`aqueduct_l6_12`, 48×56, ov=24)
  9. `classical_line_guildhouse_l6_12` (`guildhouse_l6_12`, 48×64, ov=16)
  10. `classical_line_academy_l1_7` (`academy_l1_7`, 48×40, ov=8)
  11. `classical_line_amphitheater_l1_7` (`amphitheater_l1_7`, 32×56, ov=8)
  12. `classical_line_council_l3` (`council_l3`, 64×72, ov=24)
