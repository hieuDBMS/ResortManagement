# 0023. A day book inside the report, and one frame for every screen

- Status: accepted
- Date: 2026-12-22
- Builds on: [ADR 0003](0003-manual-finance-records.md), [ADR 0011](0011-detailed-excel-with-native-chart.md),
  [ADR 0013](0013-fit-the-free-plans.md)

## Context

Money is written down several times a day, but the lists and the report showed single entries or
a whole month. Managers and the boss think in days: what came in on Saturday, what was paid that
day (FR-F23, FR-D09), and why a month differs from the one before (FR-D10). The boss reads it on a
phone. At the same time every screen had grown its own look, and the console had to work from
320 px to a wide screen (FR-M09, NFR-11).

## Decision

- **A day is worked out, not stored.** `day-book.ts` and `analysis.ts` add up the same
  `finance_entries` as every other figure (ADR 0003). There is no table of days, no migration and
  nothing that could disagree.
- **The day book is a part of the report**, not a screen of its own: "Tổng quan", "Theo ngày",
  "Phân tích" and "Theo tháng" share one period and one comparison. All parts come with the page, so
  changing between them asks nothing from the server, and printing gives the whole report.
- **What is open is in the address**: the period, the comparison, the part (`?view=`) and the day
  (`?day=2026-12-05`). "Back" closes a day, and a link to a day can be sent. The overview and the
  charts open days in the same way.
- **A period of up to 62 days carries its entries along**, so a day opens at once; a longer one is a
  picture of the months, and a day opens in the report of its month. Suppliers and items follow a
  little later and never hold up the page.
- **Costs are compared with income by the names of the categories** ("Thực phẩm" against "Nhà hàng"),
  as "Đầu tư tài sản" already was. A renamed category drops out of its line instead of showing a
  wrong one. The three income sources that count this way cannot be renamed (`sources.ts`, FR-F24).
- **A source that only pays now and then is told apart by its entries**, not by a setting: since its
  first income it is missing in more than half of the weeks in which the resort took in anything, as a
  harvest is. It is left out of the average of a weekday, by name, and less of it is no warning. It
  counts in every total.
- **One frame, one set of parts.** Cards, floating bars and round buttons are utilities in
  `globals.css` (`panel`, `floating-bar`, `floating-button`), and a screen has at most one leading card
  (`data-surface="feature"`).
- **A table looks at its own width, not the window's**: it becomes blocks when its columns do not fit
  (`stacked:`), also in a narrow column of a wide screen.
- **Light, dark or the device's appearance is a choice of the browser**, set on `<html>` by a small
  script before the first paint, like the holiday theme (ADR 0018). Pages stay prerendered.
- **"Tìm nhanh" searches screens and actions in the browser** and asks nothing from the server. It
  does not search records: each list has its own search.

Rejected:

- **Closing the cash of a day** (FR-F05): it needs opening balances, counting and a locked day. The
  day book only reads.
- **A forecast, donut charts and a second axis**, as decided on 2026-12-18.

## Consequences

- A record dated wrongly shows up as a strange day, which is easier to notice than in a month.
- The page of one month is a little larger, because its entries come along. A year is not.
- The expense categories named in `RATIOS` (`analysis.ts`) have to follow when one is renamed.
- A new screen takes its look from the shared parts. Colours written into a screen would break the
  dark appearance.
