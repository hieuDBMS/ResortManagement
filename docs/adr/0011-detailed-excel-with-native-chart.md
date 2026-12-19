# 0011. Detailed Excel report with a chart drawn by Excel

- Status: accepted
- Date: 2026-12-19
- Builds on: [ADR 0003](0003-manual-finance-records.md)

## Context

The Excel file had two sheets: a table by month and a list of entries. The owner
asked for every detail of each month, or of a quarter or year, to hand over and
to read, also on a phone. `write-excel-file` writes cells, filters and data bars
but has no charts.

## Decision

- `workbook.ts` builds the sheets: overview, by month, by day, analysis of
  incomes and of expenses, every income, every expense, every item bought,
  unpaid expenses, and one sheet per month when the period has several.
- It uses the same `loadFinanceReport()` as the screen, so the two cannot
  disagree. Expenses are read again only for what `finance_entries` does not
  have: supplier, items, who wrote it down. If any read fails there is no file.
- Totals are values, not formulas. Phone previews show a formula without a
  stored result as an empty cell.
- The chart is a native Excel chart, added through the library's `features`
  hook (`workbook-chart.ts`). It stays sharp and can be edited.
- `workbook-sheet-xml.ts` sets what the library has no option for: fit to the
  width of the page when printing, and data bars that start at zero.

Rejected:

- `exceljs`: much larger, no charts either.
- A picture of the chart: needs a browser or canvas on the server.
- Formulas for the totals: empty in phone previews.

## Consequences

- Changing a number by hand in Excel does not change the totals.
- The two feature files write Excel's XML directly. After an update of
  `write-excel-file`, open an exported file in Excel: it refuses a file with a
  mistake in it, and unit tests do not notice that.
