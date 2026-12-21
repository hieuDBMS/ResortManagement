# 0014. Stock ledger written by database functions

- Status: accepted
- Date: 2026-12-21
- Builds on: [ADR 0003](0003-manual-finance-records.md),
  [ADR 0010](0010-slow-network-and-safe-resave.md)

## Context

The inventory (FR-I01 to FR-I10) must answer what is in stock, what it is worth
and where it went. Several people can write at the same moment, on slow networks,
and documents are often entered days late. Stock that is stored as a number and
edited drifts away from the documents, and nobody can say why.

## Decision

- **A ledger.** `stock_movements` has one row per item, warehouse and lot that
  moved, with quantity and value. Stock on hand is the sum of it (views
  `stock_balances`, `stock_lots`); no balance is stored.
- **Only two ways to write.** `post_stock_document()` and
  `void_stock_document()` are `security definer` functions that check
  `is_manager()`, lock the items, and do everything in one transaction. No role may
  write the ledger or the documents directly, not even a manager.
- **Never below zero, on any day.** After each write the running total of every
  item and warehouse it touched is checked over all dates, not only today's sum, so
  an issue dated before its receipt is refused.
- **Weighted average cost** per item and warehouse. The last unit takes the
  value that is left, so rounding never leaves value without goods. Value is
  whole VND, as in the finance tables.
- **First expired, first out.** An issue takes from the lots in the order of their
  expiry date, unless a lot is chosen.
- **Posted documents do not change.** Deleting one adds the opposite movements on
  the same date and keeps the document, out of the lists, with its reason if any. It is refused when the
  goods are already gone. Both sides keep the direction of the document, so
  a cancelled document leaves nothing in the report.
- **Editing posts a new version** (FR-I11). `post_stock_document()` with `replaces`
  undoes the old document and posts the new one in one transaction, so stock is only
  checked on the result: a receipt of which part was used can still be raised.
  Goods that had left keep the cost they left with; those still there take
  the corrected price. Saving a receipt without a change changes nothing. The expense
  stays the same record. Counts are not edited: they compare with one moment.
- **Counts are dated today** and send the booked quantity that was on the sheet. When
  the stock has changed since, the count is refused and the sheet shows the new
  figure, because the difference would be wrong.
- **Saving twice is safe.** The form chooses the id of the document. The same id
  with the same contents returns the first document; with other contents it is refused.
- **Purchases and money.** A receipt can write its expense in the same
  transaction: `draft` is owed to the supplier, `paid` leaves a fund. What is owed
  is the sum of the unpaid expenses of a supplier; there is no second ledger.
- **Tests on a real Postgres.** `supabase/tests` runs all migrations in
  PGlite, Postgres compiled to run inside the test process, so functions and row level
  security are tested by `npm test` without Docker or the hosted project.

## Consequences

- Any figure can be traced to its documents, and the report always adds up:
  opening + in − out = closing.
- A receipt entered late with another price does not change the cost of issues that were
  posted before. This is usual for a moving average, and keeps old reports as they were.
- An edited document has a new number; the old one says which.
- After the price of a receipt was corrected, what came in during a period can differ
  from the sum of its documents by the part that had already left at the old price.
- An edited issue or transfer takes the average cost of the moment of the edit. A transfer
  can only be edited while its goods are still in the receiving warehouse.
- Sums run over the whole ledger. That is fast for the thousands of rows of a resort;
  a monthly closing balance can be added if it ever is not.
- A receipt that writes an expense is limited to 100 lines and 2 decimals, as the
  items of an expense are (FR-E06).
- PGlite is a development dependency only; it is not part of the app.
