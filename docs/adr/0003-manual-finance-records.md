# 0003. Invoices, incomes and expenses entered by hand, with one source of truth

- Status: accepted
- Date: 2026-12-17

> Update 2026-12-18: the invoices feature was removed (FR-M04) and its tables
> dropped. Point 1 and the invoice rules below no longer apply; the rest does.
> Point 2 was replaced the same day by [ADR 0005](0005-delete-money-records.md):
> "Xóa" now deletes for good.

## Context

The resort keeps invoices, incomes and expenses by hand: there is no booking
module yet to create invoices, and most income (restaurant, spa, tours) never
has an invoice. Managers asked to add, edit and delete these records, and
for every screen (lists, dashboard, report, fund balances) to show the same
numbers and charts (FR-BL03, FR-BL04, FR-F06, FR-E05, FR-D05).

Hand-entered money data drifts easily: an invoice marked paid while its
payment was deleted, a balance edited by hand, a report summing other rows
than the list it sits next to.

## Decision

1. **A payment is an income.** Collecting money on an invoice inserts an
   `incomes` row with `invoice_id`. `invoices.paid` is recomputed by a
   trigger from the non-cancelled incomes of the invoice, and
   `invoices.status` is a generated column. There is no separate
   `invoice_payments` table.
2. **"Delete" means cancel.** Invoices, incomes and expenses are never
   deleted (there is no delete policy). The "Xóa" action asks for a reason
   and sets `void_reason`; a trigger stamps who and when, blocks any later
   change, and the row drops out of every total. An invoice that has
   payments cannot be cancelled until its payments are.
3. **One reporting view.** `finance_entries` (non-cancelled incomes plus
   paid expenses) feeds the report, the dashboard and the fund balances
   (`money_account_balances`). The aggregation is one module of pure
   functions (`src/lib/finance/report.ts`).
4. **Rules live in the database.** Overpayment (`paid <= total`), paid
   expenses needing an account, the approval threshold, sequential numbers
   per month (`HD-`, `PT-`, `PC-`) and the audit log are enforced by
   constraints and triggers. Server Actions validate first only to give
   clear messages in Vietnamese.
5. Until the planned `cash_transactions` ledger and `account_transfers`
   exist, balances are computed from `finance_entries`; transfers are not
   counted yet.

## Consequences

- An invoice's status can never disagree with the income list, and fund
  balances can never be edited by hand.
- A mistyped record is fixed by editing it (logged in `audit_log`) or by
  cancelling it with a reason; nothing disappears from the audit trail.
- Writes are manager-only for now; receptionists read. Letting receptionists
  collect payments is a policy change, not a schema change.
- When bookings arrive, `create_invoice()` fills the same `invoices` and
  `invoice_lines` tables; manual invoices keep working.
- Adding transfers later means adding them to the balance view and the
  report, in one place.
