# 0029. Two money books: the resort's and the fish's

- Status: accepted, extended to a book for every area by [ADR 0033](0033-a-money-book-for-every-area.md)
- Date: 2026-12-30

## Context

The resort also raises fish and sells them to traders by the ton (FR-W01). One sale is worth more than a
month of rooms and meals. When the first lots were to be written down as incomes, the manager decided that the
income and expenses of the fish are kept apart and never added to those of the restaurant (FR-F29).

Until then everything was one book: every total, chart and balance came from `finance_entries` (ADR 0003), and
"Bán cá" was one of its income sources (FR-F24). Two later wishes hold here as well: only the restaurant has
funds, what the others spend is paid back by the boss at the end of the month (FR-F30), and apart from that
income and expenses are only written down, so that the boss knows (FR-F31).

## Decision

1. **A book is a property of what a record already points to.** `income_categories`, `expense_categories`,
   `money_accounts` and `departments` have a column `book` (`resort` or `fish`). An income or expense belongs
   to the book of its source or kind. There is no second set of tables and no column on the record itself that
   could say something else.
2. **The database refuses a record between two books**: a trigger checks that the account (and the department)
   of a record is of the same book as its source or kind, and another that the book of a source, kind, account
   or department never changes. So income, expenses and balances of one book always agree with each other.
3. **What the boss pays back is of no book.** "Sếp trả cuối tháng" and "Sếp đã trả" have a null there, so both
   books may name them: it is one debt, and one tap marks its month as paid. This list alone reads both books.
4. **The fish have no funds.** A paid expense must name an account, so one row, "Tiền bán cá", stands for the
   money that the fish brought in. No screen shows a balance of it. The forms ask an income only how it was
   paid, and an expense only who pays: the boss (at first), or the money of the fish.
5. **Every read names its book.** The functions of `src/lib/finance/data.ts` and `queries.ts` take it as their
   first argument, without a default: a new screen that forgets it does not compile. No figure adds up both.
   The overview has a line of its own for the fish under the departments, and says that it is in no total.
6. **The same screens serve both.** `src/lib/finance/books.ts` says what differs: addresses, titles, examples,
   and whether departments, funds and the stock mean anything. Forms and lists ask `useBook()`; everything
   under `/fish` is inside `<InBook book="fish">`. The fish has one item in the menu, "Thu chi cá", with its
   report, incomes and expenses as tabs.

Rejected:

- **A filter "without fish" on the one book**: every total, chart, balance and Excel file would have to
  remember it, and one that forgets shows a wrong profit without an error.
- **Tables of its own for the fish**: a second copy of the forms, scanning, photos, report and access rules,
  which would drift apart.
- **A `book` on each income and expense**: it could contradict its source and its account.
- **A department "Ao cá" inside the resort's book**: one sale of fish would hide what the rooms and the
  restaurant earned in the same month.
- **A cash and a bank fund for the fish**, as first built: nobody counts that money, and a balance that nobody
  checks is a wrong one.

## Consequences

- The report, the lists, the funds, the departments of the overview and the Excel file of the resort hold no
  money of the fish. Purchase requests, the stock and payroll are the resort's.
- A source "Bán cá ..." that had no income moves to the new book with the migration. One that had incomes
  stays in the book of the resort, because their money lies in its funds.
- What was spent on the fish and is recorded in the resort's book already, for example under the shrimp ponds,
  stays there until somebody records it anew.
- Farm income other than fish (rice, shrimp) stays in the resort's book (FR-F24).
- A file of costs (FR-E08) is read into the resort's book only; a sheet named "Ao cá" is refused with a hint.
- A third book needs a value of the type, its catalogues, an entry in `books.ts` and its pages.
