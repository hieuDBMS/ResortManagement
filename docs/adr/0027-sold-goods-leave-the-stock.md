# 0027. Goods on a bill leave the stock through a goods issue of the income

- Status: accepted
- Date: 2026-12-26
- Builds on: [ADR 0014](0014-stock-ledger.md), [ADR 0024](0024-income-items.md)

## Context

Bills list every can and bottle sold (FR-F25), and the stock counts the same cans (FR-I03). Somebody had to
write a goods issue by hand for what the bills already say. The owner asked for the stock to go down by itself
when a bill is photographed (FR-I15).

## Decision

- **An income has at most one goods issue**, with the reason "Bán hàng" and `stock_documents.income_id`. It is
  an ordinary document of the ledger: numbered, listed, in the stock report, valued at average cost.
- **Only `set_income_stock(income, lines)` writes it.** It makes the issue say the given lines: new, changed (a
  new version, as for any edit, FR-I11), taken back, or untouched when nothing differs. Calling it again does
  no harm. A trigger puts the goods back when the income is deleted, from any screen.
- **The app decides what a line is** (`src/lib/inventory/sales.ts`): the same name with accents and a unit
  that the item knows is that item. A name that only looks alike is a question, never a guess. The answer is
  remembered in `sale_items` for every bill to come, also "không trừ kho" and how much one sold takes.
- **Money first**: the income is saved, then the stock. If there is not enough, nothing leaves, the income
  stays, and the list says "Chưa trừ kho" with a button to do it later. The stock is still never negative.
- **Bills from before a start day are left alone** (`app_settings.sale_stock_from`, the day of the migration
  until a manager changes it): what they sold was never in the book, or is already out of it.

Rejected:

- **A trigger on `incomes` that does it all**: it would have to match names in SQL, and a shortage would make
  an income fail that was paid.
- **A link from a sold line to an item** in `incomes.items`: a bill keeps what was charged (ADR 0024), and a
  correction of one name would have to rewrite old bills.
- **Taking the ingredients of a dish**: it needs a recipe per dish. A hot pot changes nothing in the stock.

## Consequences

- Drinks must no longer be issued by hand for sales, or they leave twice. "Dùng" stays for what the resort
  uses itself.
- Goods must be received in the app before they are sold; the list shows what waits until then.
- The app sends one more request per saved income that lists goods.
