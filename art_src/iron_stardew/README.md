# Iron Age (`Band 3`) — Bộ 10 Sprite Stardew V2 (`P8.7-FIX / ART-6`)

Phong cách: **Oblique Top-Down Stardew V2** (`docs/ART_DIRECTION.md`), ánh sáng từ trên-trái, viền nâu sẫm `#3a211f` (`0` pixel đen `#000000`), bóng đổ đất bán trong suốt `S` (`RGBA(34, 60, 26, 90)`), neo đáy tuyệt đối và nhô lên (`0 <= overflowTop <= 24`).

Thẩm mỹ lịch sử **Tân Assyria / Lưỡng Hà Thời Đồ Sắt (Neo-Assyrian Iron Age)** thuần túy từ bộ tệp đính kèm chuẩn (`iron_matrices.md` + 10 PNG `sprites/iron_*.png`): tường gạch bùn có lỗ châu mai bậc thang (stepped crenellation), dải gạch men xanh lam–ngọc lam (turquoise/cobalt glazed brick frieze), chân tường đá vôi xám đẽo, tượng bò có cánh Lamassu ở Cổng cung điện (`Palace Gate`), và bia đá đen (`Black Obelisk`).

| Sprite ID | Line (`Band 3`) | Tên EN / VI | Footprint | Kích thước (`px`) | `overflowTop` | Neo đèn ban đêm (`anchorPx`, `radius`) |
|---|---|---|---:|---:|---:|---|
| `iron_line_provisions_l11_15` | `line_provisions` (`Lv.11–15`) | `Pillared Storehouse` / `Kho cột đá` | `2×2` | `32×40` | `+8` | *(không phát sáng)* |
| `iron_line_dwelling_l11_15` | `line_dwelling` (`Lv.11–15`) | `Assyrian House` / `Nhà Assyria` | `3×3` | `48×56` | `+8` | `(14, 48)`, `r=6/16` (`0.375` ô) |
| `iron_line_wisdom_l11_15` | `line_wisdom` (`Lv.11–15`) | `Tablet Library` / `Thư viện bảng đất sét` | `2×2` | `32×48` | `+16` | `(15, 40)`, `r=6/16` (`0.375` ô) |
| `iron_line_hearth_l11_15` | `line_hearth` (`Lv.11–15`) | `Bloomery Furnace` / `Lò luyện sắt` | `1×1` | `16×24` | `+8` | `(8, 19)`, `r=12/16` (`0.75` ô) |
| `iron_line_monument_l11_15` | `line_monument` (`Lv.11–15`) | `Black Obelisk` / `Tháp bia đen` | `1×1` | `16×32` | `+16` | *(không phát sáng)* |
| `iron_line_survey_l6_10` | `line_survey` (`Lv.6–10`) | `Frontier Watchtower` / `Tháp canh biên giới` | `2×3` | `32×64` | `+16` | *(không phát sáng)* |
| `iron_line_workshop_l6_10` | `line_workshop` (`Lv.6–10`) | `Ironsmith's Forge` / `Lò rèn sắt` | `3×2` | `48×48` | `+16` | `(36, 40)`, `r=14/16` (`0.875` ô) |
| `iron_line_council_l2` | `line_council` (`Lv.2`) | `Palace Gate` / `Cổng cung điện` | `4×3` | `64×72` | `+24` | `(32, 52)`, `r=12/16` (`0.75` ô) |
| `iron_aqueduct` | `line_aqueduct` (`Lv.1–5`) | `Limestone Aqueduct` / `Cầu máng đá` | `3×2` | `48×40` | `+8` | *(không phát sáng)* |
| `iron_guildhouse` | `line_guildhouse` (`Lv.1–5`) | `Merchants' Hall` / `Sảnh thương nhân` | `3×3` | `48×64` | `+16` | *(không phát sáng)* |

Nguồn chuẩn: `art_src/iron_stardew/iron_matrices.md` & `art_src/iron_stardew/sprites/iron_*.png` (`0` diff).
Chuyển đổi ma trận (`0` lượng tử hóa): `npx tsx tools/png-to-matrix.ts --iron-stardew`
