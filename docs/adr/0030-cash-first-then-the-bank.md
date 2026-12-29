# 0030. Cash pays first, then the bank, and no fund is below zero

- Status: accepted
- Date: 2026-12-29

## Context

Expenses start with the cash fund (FR-F18), and nobody writes down when money is taken from the bank to pay at the
market. After a few weeks the cash fund stood below zero while the bank account held more than there was. The
owner does not want a negative fund: when the cash is used up, the bank pays, without anybody having to
change the fund of an expense (FR-F31).

## Decision

1. **The rule.** Entries are taken day by day; the incomes of a day come before its expenses, then their numbers
   decide. An expense of a cash fund that cannot be paid **whole** from the cash there is counts at the first bank
   account in use. It is never split, and the cash stays for the next expense that it can pay.
2. **It is worked out, never stored.** The record keeps the fund that was chosen. `fundBook()` in
   `src/lib/finance/cash-first.ts` goes through the cash entries since the books began each time, so a late,
   corrected or deleted record puts all later days right by itself.
3. **One place.** `getEntries()`, `getExpenses()` and `getBalances()` in `src/lib/finance/data.ts` apply it. Lists,
   the overview, the funds, the report, the paper and Excel read only through them, so they cannot disagree. Nothing
   may read `money_account_balances` for a screen in another way.
4. **It says so.** Such an expense is shown as "Tài khoản ngân hàng (thay tiền mặt)", and a note gives their number
   and sum. The total of all funds, all incomes and all expenses stay what they were.
5. **What the bank cannot pay either** is said in words, "Đã chi nhiều hơn tiền ghi trong quỹ …", beside a balance of 0.
   It happens when an opening balance was not entered.

Rejected:

- **Showing 0 instead of the minus**: the funds would no longer add up, day by day or together.
- **Paying the rest of an expense from the bank**: one bill would stand in two funds, and no list has room for that.
- **Changing the fund of the record when it is saved**: a record entered late would need others to be changed with it,
  and what the manager typed would be lost.
- **A transfer from the bank to the cash fund, written by the system**: a movement of money that nobody made.
- **The rule in SQL**: the view and the reads would need a migration for the same result. It is worth it when the
  cash entries are too many to read at once (some thousand a year now, in pages of 1000).

## Consequences

- Reading any finance figure also reads the cash entries since the books began, once per person and change; they are a
  few columns and are kept with the other reads (ADR 0007).
- An expense may be shown at another account than its form has. The form says so under "Chi từ quỹ".
- Entering the opening balance of the cash fund can bring expenses back to it. That is right: the money was there.
