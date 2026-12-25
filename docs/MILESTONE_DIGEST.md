
---

### [P10.1] P-Era7-1 — Nội dung & kinh tế Era 7 (`INDUSTRIAL`, sprite placeholder, giữ beta cap Era 6)
- **Ngày:** `2026-12-24` | **Tests:** `1,274 / 1,274` PASS (`233` tệp) · `tsc --noEmit` `0` lỗi · `dist/` `40` tệp / `2,567,236 B` (`0` rò rỉ) | **Nguồn:** `/respond.md`, `docs/design_era_7_industrial.md`
- **Quyết định duyệt (Q1–Q6):** Skin band riêng `INDUSTRIAL` (`18` slot); chủ đề Cách mạng Công nghiệp Anh/châu Âu `~1760–1870`; `+2` dòng mới (`line_rail_depot` `3×2` `lim=1`, `line_conservatory` `2×2` `lim=2`, tổng `18` dòng); `path_industrial` để `P-Era7-3`; `3` dân làng `engineer` / `foreman` / `industrialist` (không dùng `machinist`, Guild `+25%`, `12` slots tại Dwelling `Lv.40–50`, `290 × 1.09^n`); giữ nguyên `RELEASE_MAX_ERA = 'RENAISSANCE'`.
- **Chi tiết chính:** Bổ sung `INDUSTRIAL_AGE_AWARDS_CATALOG` (`industrial_magnate`, `industrial_titan` → `26` tổng), `eraAccent` `INDUSTRIAL` (WCAG AA), UI (`BuildingCatalogPanel` `7` tab, `BuildingDetailsModal` `Lv.40–50`, `EraAdvanceModal`, `RewardHelpModal`, `SpriteGallery` `7h`), Dev QA presets (`industrial_ready`/`industrial_started`), `1,687` khóa EN/VI parity, `scripts/simulateEra7.ts`. Sprite giữ **placeholder** (`65` final Era 1–6 + `18` Industrial placeholders = `83` bands); chưa đăng ký `ERA_PALETTES_V3.industrial`.
- **Bất biến giữ nguyên:** Kinh tế Era 1–6 (`simulatePacing` `10/10` trong tolerance, Era 1–8 `+0.0%`), schema `v14 / civ v9`, `RELEASE_MAX_ERA = 'RENAISSANCE'`, `manifest.json` (`1.0.0-beta.2`, `5` quyền), `65` hash sprite Era 1–6.


---

### [P9.1] P9.1 — Bộ trộn âm thanh nền tổng hợp (Web Audio, 0 byte asset)
- **Ngày:** `2026-12-25` | **Tests:** `236` tệp / `1,289` ca (full run `1,286/1,289` → sửa `errorTranslator.ts` + `AmbienceMixerSection.tsx` → rerun `18/18` PASS) · `tsc --noEmit` `0` lỗi · `dist/` `42` tệp / `2,618,678 B` (`+51,442 B`, `0` audio assets, `0` rò rỉ) | **Nguồn:** `/respond.md`, `docs/design_ambience.md`
- **Chi tiết chính:** 8 kênh tổng hợp hoàn toàn bằng Web Audio (`white`, `pink`, `brown`, `rain`, `wind`, `ocean`, `campfire`, `fan`) chạy song song với lofi `<audio id="lofi-audio">` trong offscreen document; giới hạn bộ nhớ cứng `24 MiB` (8 kênh tối đa `22.88 MiB`), limiter `-6 dB / 12:1`, ramp `0.45 s` / `0.06 s`, lưu độc lập `fq_ambience_state` (mặc định OFF), shared close guard với `MusicCoordinator` (đã sửa thứ tự `persistState` trước `maybeCloseDocument` ở 3 chỗ trong `musicCoordinator.ts`), UI `AmbienceMixerSection` (collapsible, 4 presets, Only while Focus, Stop all) nhúng trong `MusicPlayerSheet`, `ambience:` diagnostics block, `1,728` khóa EN/VI parity (`+41`).
- **Bất biến giữ nguyên:** Kinh tế / `simulatePacing` (`10/10`, Era 1–8 `+0.0%`), schema `v14 / civ v9`, `RELEASE_MAX_ERA = 'RENAISSANCE'`, `manifest.json` (`1.0.0-beta.2`, `5` quyền), `0` tệp audio trong `public/` & `dist/`, lofi `<audio>` & chuông `soundEffects.ts`.
