# Fish farming: where the figures come from

"Nuôi cá" (FR-N01 to FR-N11, [ADR 0034](adr/0034-fish-farming-from-a-log.md)) tells people at the pond what to do and
how much of it. This page says where each range, dose and forecast comes from, and which file has it. Change a figure
only together with its test and its line here.

The advice is a help for daily work. It does not replace the label of a product, a fisheries officer or a
veterinarian, and a test kit is only as good as its last check.

## Water (`src/lib/ponds/water.ts`)

| Reading | Good | Watch | Dangerous | Good range from |
|---|---|---|---|---|
| pH | 7.5–8.5 | 6.5–9 | outside | Resort's form |
| Alkalinity (kiềm) | 80–130 mg/L | 50–180 | outside | Resort's form |
| Dissolved oxygen | above 5 mg/L | 3–5 | below 3 | Resort's form |
| Iron | below 0.25 mg/L | to 1 | above 1 | Resort's form |
| Total ammonia, nitrite | below 0.5 mg/L | to 1 | above 1 | Resort's form |
| Temperature | 25–32 °C | 22–35 | outside | [1] up to 30 °C |
| Clarity | 30–40 cm | 20–60 | outside | [2] |

[1] gives pH 6.8–8 for ordinary ponds; the form is stricter, which leaves room for a night of rain on acid soil.
"Watch" and "dangerous" are ours: how far off a reading may be before feed is cut and something has to be done today.

| Advice | Dose | Source |
|---|---|---|
| Regular lime in the water | 1–2 kg for 100 m³ every two weeks | [2] |
| Lime against acid water | 2–3 kg for 100 m³, in two parts | [3] |
| Change of water | 20–30 % | [3] |
| Lime on the banks, before and after heavy rain | 10–15 kg for 1,000 m² | [4] |
| Lime on new banks (first crop) | 50–70 kg for 1,000 m² | [4] |
| No well water, no canal water with a yellow film | | [3] |
| When to read pH | 8–9 h and 16–17 h | [4] |
| Baking soda | 1.68 mg/L for each mg/L of alkalinity | Chemistry: 84 g of NaHCO₃ for 50 g of CaCO₃ |
| Quicklime never with fish in the pond, no lime while ammonia is high | | [7] |

The poisonous part of the ammonia follows Emerson and others (1975): it grows with pH and warmth.

## Preparation (`src/lib/ponds/steps.ts`)

- Lime on the bottom: 7–10 kg for 100 m² [1], 15–20 kg where the soil is acid [2].
- Acid soil is washed out under water and never dried until it cracks: pyrite turns into sulphuric acid as soon as air
  reaches it [5]. It is soaked for 3–5 days instead, and the layer below is not turned up [2]. Ordinary soil dries for
  5–7 days [2].
- Colour of the water: 3–4 kg for 1,000 m³ a day, three days, of 2 parts rice bran, 1 fish meal, 2 soy [2].
- Stocking: 2–3 fish for a square metre [1], 2–4 [2]; from 4 on the app asks for aeration.
- A trial with a few young fish in a net for a day is common practice; we have read no source for it.

## Feed and growth (`feeding.ts`, `growth.ts`, `crop.ts`)

- Feed as a share of the body weight: 11 % at 1 g, 3 % at 60 g, 1.8 % at 300 g, 1.3 % from 700 g [6]. The
  guides say more for large fish, 2–3 % [1] [2]; the app keeps the lower figures, so that no feed is left in the water.
- Less of it in bad water: half when pH, ammonia, nitrite or heat are dangerous, 70 % after heavy rain or with little
  oxygen, none below 3 mg/L of oxygen, below pH 5.5 or under 20 °C. Ours.
- Vitamin C: 3–5 g for a kilo of feed, once a month [2].
- Growth: the cube root of the weight goes up by 0.0318 a day, which is 2 g to half a kilo in seven months; [1] expects
  more than half a kilo in 6–8 months, [2] 700 g in 5–6. Two weighings at least a week apart replace it with the
  growth of the pond.
- A sample every 15 days [1].
- FCR (kilos of feed for a kilo of fish): up to 1.6 good, up to 2.0 a little high, more is too high. Ours.
- Losses: what was counted, but at least what the plan expects by that day (85 % alive at the sale unless changed).

## Before the sale (`tasks.ts`)

- No sale before the withdrawal days of a medicine are over. The days are those on its label.
- Fresh water several times in the last 1–2 weeks against a muddy taste [2].
- No feed in the last 24 hours and the net early in the morning: common practice, we have read no source for it.

## Sources

1. National extension service: [Kỹ thuật nuôi cá rô phi thương phẩm](https://khuyennongvn.gov.vn/ky-thuat-thuy-san/ky-thuat-nuoi-ca-ro-phi-thuong-pham-15838.html)
2. Provincial extension: [Nuôi cá rô phi thương phẩm trong ao an toàn thực phẩm](https://banquanlyrungvakhuyennong.gov.vn/huong-dan-ky-thuat-nuoi-ca-ro-phi-thuong-pham-trong-ao-an-toan-thuc-pham-tt14215.html)
3. Thủy sản Việt Nam: [Xử lý nước ao nuôi nhiễm phèn](https://thuysanvietnam.com.vn/xu-ly-nuoc-ao-nuoi-nhiem-phen/)
4. Nông nghiệp và Môi trường: [Quản lý pH lúc giao mùa](https://nongnghiepmoitruong.vn/quan-ly-ph-luc-giao-mua-d141962.html)
5. FAO: [Acid sulphate soils](https://www.fao.org/4/E7171E/E7171E13.htm)
6. FAO: [Feeding tables for Nile tilapia](https://fao.org/fileadmin/user_upload/affris/img/Niletilapia_table/table_26.pdf) (tables 24, 26 and 28)
7. Southern Regional Aquaculture Center, fact sheets on liming and on ammonia in fish ponds

The resort's form is the paper "Nhật ký nuôi" that the farm has always used; the printed logbook (FR-N11) keeps its
three parts and its columns.
