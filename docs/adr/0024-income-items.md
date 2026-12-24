# 0024. Items with prices on incomes, stored like those of expenses

- Status: accepted
- Date: 2026-12-24
- Builds on: [ADR 0003](0003-manual-finance-records.md), [ADR 0006](0006-expense-items-as-json.md),
  [ADR 0013](0013-fit-the-free-plans.md)

## Context

An income said in one line of text what was sold: "Thanh toán hóa đơn nhà hàng (Lẩu cá lăng x1, ...)".
The owner wants the price of every dish (FR-F25), as on the printed bills of the restaurant. A year
holds a few thousand bills with five to ten lines each, and the report has to say which dishes sell
best without sending all of them to a phone.

## Decision

- **`incomes.items` has the shape and the check of `expenses.items`** (`expense_items_valid`): a JSON list
  of `{name, quantity, unit, unit_price}`, empty or adding up to `amount`. One statement saves an income
  with its items; its policies, the audit log and deleting cover them without anything new.
- **The migration only adds**: a column with a default, a check and a function. No income is rewritten,
  not even its `updated_at`. The dishes in older descriptions are not turned into items, because the
  text has no prices. They are offered as the first lines when somebody opens such an income to add them.
- **Dishes are added up in the database**: `sold_item_totals(from, to)` returns one row per source, name
  and unit, with the rights of the caller. The report merges different capitals and never different
  accents or units. A discount stays apart from the dishes.
- **A sold item is not linked to a dish of the QR menu.** The menu only offers names and prices while
  typing. A bill keeps what was charged that day, also when the dish is renamed, dearer or gone, and an
  order on the QR menu is still for the kitchen only (ADR 0021).
- **Two periods are compared only when both list about the same share of their income.** The first weeks
  after this change would otherwise look like a jump of every dish.

Rejected:

- **A table `income_items`**: it needs a database function to save two tables at once, its own policies
  and audit trigger, and it would have to be kept equal to the amount by triggers. The sums of a year
  take about 30 ms from the JSON.
- **Turning old descriptions into items by guessing the prices** from the menu: it would write figures
  that nobody charged.

## Consequences

- Reports, fund balances and the day book keep using `amount` and cannot disagree with the items.
- The figures about dishes cover only the incomes that list them. The report says how much that is.
- The form of an income and of an expense share one editor (`items-editor.tsx`, `amount-draft.ts`).
- If stock should go down with every dish sold, a recipe per dish is needed first, and then a table.

## Update 2026-12-24: the older incomes of December 2026

The owner asked for the dishes of the incomes written before this change and sent the printed menu.
The menu alone does not explain the totals: the bills of these days charge other prices for coffee, juice
and some hot pots. So the rule above stays for the app, and the correction was made once by hand:

- For 17 of 24 restaurant bills nothing had to be guessed: the bill itself, prices seen on other bills of
  these days or on the menu that add up exactly, or a single dish whose price follows from the total.
- For 5 more several prices fit. The owner saw the estimates and chose them, as long as the total is right
  (PT-2612-0028, 0032, 0036, 0044, 0047): do not take single prices from these five.
- In one transaction that changes only `items`, only of incomes still as they were read, and rolls back when
  one of them is not. The check of the column and the audit log worked as for any other change.
- Two keep their total: the same bill number with the same dishes and two amounts, perhaps recorded twice.
