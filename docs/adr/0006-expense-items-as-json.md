# 0006. Store the items of an expense as JSON on the expense

- Status: accepted; incomes store their items in the same way since [ADR 0024](0024-income-items.md)
- Date: 2026-12-18

## Context

The owner wants the price of every item bought, not only the total of an
expense (FR-E06). An expense and its items must be saved together, and the
amount, which every report and fund balance uses, must not differ from the
items.

## Decision

1. `expenses.items` is a JSON list of `{name, quantity, unit, unit_price}`. A
   discount is an item with a negative price. When only the line total is a
   round number, `unit_price` is that total divided by the quantity, kept with
   six decimals so that the rounded product is the exact total (FR-E07).
2. A check constraint (`expense_items_valid`) accepts an empty list, or items
   whose total equals `amount`. The app computes the amount from the items and
   ignores any amount sent with them.
3. A separate `expense_items` table was rejected for now: it needs a database
   function to save both tables at once, its own policies and audit trigger,
   and nothing reads items without their expense yet.

## Consequences

- One insert or update saves everything. Row level security, the audit log and
  deletes already cover the items.
- Reports keep using `amount` and need no change. Older expenses stay valid
  with an empty list.
- Reports per item (price history, spending per item) need
  `jsonb_array_elements`. When the inventory module brings an item catalogue,
  move the items to a table.
