# Focus Quest Music Credits & Attribution

All background Lofi tracks in **Focus Quest** are streamed over HTTPS from the external online archive repository:

- **Archive Base URL:** https://khangbui2010.github.io/FocusQuest-LOFI-archive/tracks/
- **Dynamic Catalog Source:** https://khangbui2010.github.io/FocusQuest-LOFI-archive/tracks.json

No MP3 or binary audio files are bundled inside `public/` or `dist/`. The extension fetches metadata dynamically from `tracks.json` (cached locally with a 6-hour TTL) and streams audio via the Chrome MV3 Offscreen Document (`offscreen.html` + `offscreen.js`).

---

## Catalog Tracks & License Terms

### Purrple Cat — Creative Commons Attribution 4.0 International (`CC-BY-4.0`)
- **Attribution Required:** Music by Purrple Cat (https://purrplecat.com/) — Licensed under **CC-BY-4.0** (https://creativecommons.org/licenses/by/4.0/)
- **Modified:** `false` (unmodified originals)

| # | Track ID | Title | Album | Duration | Filename |
|---|---|---|---|---|---|
| 1 | `purrple-cat-twilight-market` | Twilight Market | City Nights 2 | 2:55 (`175s`) | `purrple-cat-city-nights-2-01-twilight-market_afce47e2.mp3` |
| 2 | `purrple-cat-rooftop-rendezvous` | Rooftop Rendezvous | City Nights 2 | 3:04 (`184s`) | `purrple-cat-city-nights-2-02-rooftop-rendezvous_25a6b224.mp3` |
| 3 | `purrple-cat-lonely` | Lonely | City Nights 2 | 2:56 (`176s`) | `purrple-cat-city-nights-2-07-lonely_26f60337.mp3` |
| 4 | `purrple-cat-walking-to-the-park-at-3am` | Walking to the Park at 3 A.M. | Indigo Dreams | 3:22 (`202s`) | `purrple-cat-indigo-dreams-07-walking-to-the-park-at-3-a-m_8fae33b8.mp3` |
| 5 | `purrple-cat-starlit-beach` | Starlit Beach | Sea of Stars 2 | 2:54 (`174s`) | `purrple-cat-sea-of-stars-2-10-starlit-beach_715e8b5f.mp3` |

### HoliznaCC0 — CC0 1.0 Universal Public Domain (`CC0-1.0`)
- **Source:** https://freemusicarchive.org/music/holiznacc0/public-domain-lofi
- **License:** **CC0-1.0** (https://creativecommons.org/publicdomain/zero/1.0/)
- **Modified:** `false` (unmodified originals)

| # | Track ID | Title | Album | Duration | Filename |
|---|---|---|---|---|---|
| 6 | `holizna-cc0-into-the-mist` | Into The Mist | Public Domain Lofi | 2:10 (`130s`) | `holizna-cc0-into-the-mist.mp3` |
| 7 | `holizna-cc0-before-everything` | Before Everything | Public Domain Lofi | 2:51 (`171s`) | `holizna-cc0-before-everything.mp3` |
| 8 | `holizna-cc0-theta-frequency` | Theta Frequency | Public Domain Lofi | 2:07 (`127s`) | `holizna-cc0-theta-frequency.mp3` |
| 9 | `holizna-cc0-birds` | Birds | Public Domain Lofi | 2:50 (`170s`) | `holizna-cc0-birds.mp3` |
| 10 | `holizna-cc0-when-time-called-me-darling` | When Time Called Me Darling | Public Domain Lofi | 3:35 (`215s`) | `holizna-cc0-when-time-called-me-darling.mp3` |

### ikkun (ex. Barradeen) — Creative Commons Attribution-ShareAlike 3.0 Unported (`CC-BY-SA-3.0`)
- **Source:** https://soundcloud.com/ikkunwastaken
- **License:** **CC-BY-SA-3.0** (https://creativecommons.org/licenses/by-sa/3.0/deed.en_US)
- **Modified:** `false` (unmodified original)

| # | Track ID | Title | Album | Duration | Filename |
|---|---|---|---|---|---|
| 11 | `ikkun-barradeen-whisper` | whisper | Free Stock Music | 1:06 (`66s`) | `ikkun-barradeen-whisper.mp3` |

---

## Visual & Pixel Art Credits

### Kenney Tiny Town & Tiny Dungeon (`CC0-1.0`)
- **Creator:** Kenney (https://kenney.nl/) — Tiny Town & Tiny Dungeon tile packs
- **License:** **CC0 1.0 Universal** (https://creativecommons.org/publicdomain/zero/1.0/)
- **Usage:** Terrain tiles, flora props, tool icons, villager base sprite sheets (`public/assets/sprites/`), and the 26-color `TINY_TOWN_PALETTE`.

### Project Original Building & Construction Pixel Art
- **Era 1–3 Batch 1 (`P8.2b / ART-2`, 12 building sprites in `src/ui/components/civilization/spriteDataBatch1.ts`):** Hand-drawn pixel art contributed by the Focus Quest project owner (`art_src/batch1/`), strictly constrained to the 26-color Kenney Tiny Town CC0 palette.
- **Era 1–3 Base & Legacy Building Sprites (`spriteData.ts`, `bronzeSpriteData.ts`, `ironSpriteData.ts` + 4-stage construction matrices):** Focus Quest project-original pixel-art matrices constrained to `TINY_TOWN_PALETTE`.

