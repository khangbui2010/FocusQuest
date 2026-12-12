# Iron Age (`Band 3`) — Bộ 10 Sprite Stardew V2 (`P8.7 / ART-6`)

Phong cách: **Oblique Top-Down Stardew V2** (`docs/ART_DIRECTION.md`), ánh sáng từ trên-trái, viền nâu sẫm `#3a211f` (`0` pixel đen `#000000`), bóng đổ đất bán trong suốt `S` (`RGBA(34, 60, 26, 90)`), neo đáy tuyệt đối và nhô lên (`0 <= overflowTop <= 32`).

Thẩm mỹ lịch sử **Thời Đồ Sắt (Iron Age)** thuần túy: móng đá đẽo xám ấm (`RK1..4`), khung gỗ sồi sẫm (`WD1..4`), mái ngói đá phiến (`slate` `w/u/g/Z/T/N`), đai rèn sắt tán đinh, lò cao / họng rèn rực lửa, cầu dẫn nước vòm đá xám & bia mốc khắc chữ cổ ngữ (`0` cẩm thạch trắng Cổ Đại Hy–La).

| Sprite ID | Line (`Band 3`) | Footprint | Kích thước (`px`) | `overflowTop` | Neo đèn ban đêm (`anchorPx`) |
|---|---|---|---:|---:|---|
| `iron_line_provisions_l11_15` | `line_provisions` (`Lv.11–15`) | `2×2` | `32×48` | `+16` | *(không phát sáng)* |
| `iron_line_dwelling_l11_15` | `line_dwelling` (`Lv.11–15`) | `3×3` | `48×64` | `+16` | `{24, 52}` (cửa đại sảnh rực lửa) |
| `iron_line_wisdom_l11_15` | `line_wisdom` (`Lv.11–15`) | `2×2` | `32×56` | `+24` | `{11, 43}` (đèn lồng cạnh cổng vòm) |
| `iron_line_hearth_l11_15` | `line_hearth` (`Lv.11–15`) | `1×1` | `16×24` | `+8` | `{8, 17}` (họng lò luyện kim) |
| `iron_line_monument_l11_15` | `line_monument` (`Lv.11–15`) | `1×1` | `16×32` | `+16` | `{12, 14}` (đèn lồng treo trụ mốc) |
| `iron_line_survey_l6_10` | `line_survey` (`Lv.6–10`) | `2×3` | `32×64` | `+16` | *(không phát sáng)* |
| `iron_line_workshop_l6_10` | `line_workshop` (`Lv.6–10`) | `3×2` | `48×48` | `+16` | `{19, 35}` (lò rèn đang thổi bễ) |
| `iron_line_council_l2` | `line_council` (`Lv.2`) | `4×3` | `64×64` | `+16` | *(không phát sáng)* |
| `iron_line_aqueduct_l1_5` | `line_aqueduct` (`Lv.1–5`) | `3×2` | `48×48` | `+16` | *(không phát sáng)* |
| `iron_line_guildhouse_l1_5` | `line_guildhouse` (`Lv.1–5`) | `3×3` | `48×64` | `+16` | `{16, 48}` (cửa sổ lò thử kim thương hội) |

Sinh lại PNG: `npx tsx tools/generate-iron-stardew.ts`
Chuyển đổi ma trận (`0` lượng tử hóa): `npx tsx tools/png-to-matrix.ts --iron-stardew`
