# Product and implementation plan: Inventory, Expenses and Cash Flow

> Status: draft, awaiting approval (2026-12-17). Requested by: hieuminh.
> The requirements in this plan are recorded in
> [requirements.md](requirements.md) (IDs `FR-I`, `FR-E`, `FR-F`, `FR-D`;
> `FR-A04` was removed). The `FR-X` suggestions in section 6 are not yet
> requirements. The table design that supersedes section 5 is in
> [database-plan.md](database-plan.md).

## 1. Goals

Help the resort owner and managers answer three questions quickly, every day:

1. **What is in stock, how much is being lost, and what needs buying?**
2. **Where did the money go, are we over budget, and who approved it?**
3. **How much came in and went out by payment method (cash, bank transfer,
   card, e-wallet, OTA collect), and how much is in each fund right now?**

On top of that, add the features an experienced resort manager needs to run
the property with proper controls (section 6).

## 2. Scope and principles

- **Finance first, inventory second**: the owner needs to see cash flow as
  early as possible. At first, income is entered by hand (daily revenue, other
  income); later it is created automatically from invoice payments (FR-BL02)
  once the Bookings / Billing modules exist.
- **Ledgers, never edited balances**: every stock change is a row in
  `stock_movements`; every fund change is a row in `cash_transactions`.
  Balances are always computed from the ledger, so everything is traceable.
- **Posted documents are never deleted** (except incomes and expenses, see
  [ADR 0005](adr/0005-delete-money-records.md)): to correct one, void it and post a
  reversing document, with a reason and the user who did it.
- **Money is stored as integer VND** (`bigint`), never floating point.
  Reports use the `Asia/Ho_Chi_Minh` time zone.
- **Access control through Supabase RLS** on every table (NFR-01).

## 3. Users and roles

The four roles of `FR-A01` stay. Accountant and Storekeeper roles were
proposed (`FR-A04`) and dropped on 2026-12-17: the manager does that work.
Access per table is in [database-plan.md, section 4](database-plan.md#4-roles-and-access-row-level-security).

| Role         | Inventory                                       | Expenses / Funds                                                   | Dashboard  |
|--------------|-------------------------------------------------|--------------------------------------------------------------------|------------|
| Manager      | Everything: receive, issue, transfer, count, approve | Record income/expenses, approve, pay, transfers, reconcile, close month | Everything |
| Receptionist | None                                            | Take payments, close cashier shift, request expenses               | Own shift  |
| Housekeeping | Request supplies                                | Request expenses                                                   | None       |

## 4. Modules

### 4.1. Inventory (`FR-I`)

| Feature | Description |
|---------|-------------|
| Item catalogue | SKU, name, category (food, beverage/bar, guest amenities, housekeeping supplies, linen, chemicals, maintenance parts, office), base unit, purchase units with conversion factors (case → bottle). |
| Multiple warehouses | Main store, kitchen, bar, housekeeping store, maintenance store. Each user is assigned the warehouses they manage. |
| Goods receipt | From a supplier (optionally against a purchase order): quantity, unit cost, lot / expiry date (for F&B). Can create an expense or a supplier payable. |
| Goods issue | Issue to a department (kitchen, housekeeping, spa...), or write-off (damaged, expired) with a reason. |
| Transfer | From the main store to a department store, in two steps: send and receive. |
| Stock count | Count sheet per warehouse; enter counted quantities; the system computes differences; on manager approval it posts adjustments. |
| Minimum stock | Minimum level per item and warehouse; alert when below; suggested reorder quantity. |
| Suppliers | Contact details, tax code, payment terms, price history. |
| Purchase orders | Purchase request → approval → order → receipt (partial or full). |
| Costing | Weighted average cost per item; stock value per warehouse. |
| Consumption standards | Amenity / minibar standards per room night; compare actual issues with the standard to spot losses. |
| Expiry | Alerts for lots close to expiry (F&B, chemicals). |

### 4.2. Expenses (`FR-E`)

| Feature | Description |
|---------|-------------|
| Expense categories | Category tree by department, based on USALI: Rooms, F&B, Spa, Payroll (salaries, social insurance), Utilities, Repairs & maintenance, Marketing & OTA commission, Administration, Taxes & fees, Capital expenditure. |
| Expense | Date, amount, category, department, supplier / payee, payment method, money account paid from, note. |
| Attachments | Photo or upload of invoices and receipts to Supabase Storage, viewable on the expense. |
| Approval (removed 2026-12-18, FR-E04) | Expenses below a threshold are auto-approved; above it (configurable, e.g. 5,000,000 VND) a manager must approve before the payment is posted to a fund. |
| Recurring expenses | Templates for repeating costs (electricity, internet, land lease, payroll) that create draft expenses each period. |
| Budgets | Budget per month × category; alerts at 80% and 100%. |
| Payables | Unpaid supplier invoices, due dates, partial payments. |
| Staff advances | Cash advances to staff for market runs or purchases, settled later with expenses. |

### 4.3. Income, funds and payment methods (`FR-F`)

| Feature | Description |
|---------|-------------|
| Payment methods | Configurable list: Cash, Bank transfer, Card (POS), E-wallet (MoMo, ZaloPay, VNPay QR...), OTA collect (Booking.com, Agoda...), Company credit. |
| Money accounts | Cash funds (front desk float, main safe), each bank account, each e-wallet. Each payment method has a default account. |
| Income | Room, services, F&B and other income; income source (rooms, restaurant, spa, tours...). Entered by hand at first; later created from invoice payments. |
| Transfers | Cash deposits to the bank, withdrawals, moves between accounts (not counted as income or expense). |
| Cash book | Detail per account: opening balance, ins, outs and closing balance per day. |
| Cashier shifts | Front desk counts cash at the end of a shift; the system compares it with the book and records the difference and reason. |
| Bank reconciliation | Import bank statements (CSV/Excel), auto-match by amount and date, mark transactions as reconciled. |
| Month close | The accountant locks a month; after that nobody can change documents in that period. |

### 4.4. Dashboards (`FR-D`)

One overview page for managers, with a period filter (today, week, month,
quarter, year, custom) and comparison with the previous period.

| Block | Content | Chart |
|-------|---------|-------|
| Key figures | Total income, total expenses, profit (income − expenses), total fund balance, % change vs previous period | Stat tiles |
| Income / expenses by payment method | Cash, bank transfer, card, e-wallet, OTA | Stacked or grouped bars |
| Trend | Income, expenses and profit per day / month (last 12 months) | Line / bars |
| Expense mix | Expenses by category and department | Ranked horizontal bars |
| Income mix | Income by source (rooms, F&B, spa, other) | Horizontal bars |
| Budget | Actual vs budget per category | Progress bars |
| Fund balances | Balance of each account (cash, each bank, e-wallets) | Table + sparklines |
| Inventory | Stock value, items below minimum, lots near expiry, write-off value | Tiles + list |
| Industry KPIs (once bookings exist) | Occupancy, ADR, RevPAR, cost per occupied room (CPOR), F&B cost % | Tiles + lines |

All reports can be exported to Excel and PDF (FR-D05).

## 5. Data model sketch (Supabase / PostgreSQL)

Money: `bigint` (VND). Quantities: `numeric(14,3)`. Every table has
`id uuid`, `created_at`, `created_by` and RLS enabled.

```text
-- Foundation
profiles(id → auth.users, full_name, role, is_active)
departments(id, code, name)                      -- Rooms, F&B, Spa, Maintenance...

-- Funds and payment methods
payment_methods(id, code, name, kind[cash|bank|card|ewallet|ota|credit],
                default_account_id, is_active)
money_accounts(id, name, kind[cash|bank|ewallet|clearing], bank_name,
               account_no, opening_balance, opening_date, is_active)
cash_transactions(id, account_id, txn_date, direction[in|out],
                  amount > 0, payment_method_id,
                  source_type[income|expense|transfer|invoice_payment|shift_adjust],
                  source_id, description, reconciled_at, voided_at, void_reason)
account_transfers(id, from_account_id, to_account_id, amount, txn_date, note)
cashier_shifts(id, account_id, opened_by, opened_at, closed_at,
               expected_amount, counted_amount, difference, note)
period_locks(period_month, locked_by, locked_at)

-- Income
income_categories(id, parent_id, name)           -- Rooms, F&B, Spa, Tours, Other
incomes(id, income_date, category_id, department_id, amount,
        payment_method_id, account_id, guest_id?, invoice_id?, note, status)

-- Expenses
expense_categories(id, parent_id, code, name, department_id?)
suppliers(id, name, tax_code, phone, email, address, payment_terms_days)
expenses(id, expense_date, category_id, department_id, supplier_id?,
         amount, payment_method_id?, account_id?, status
         [draft|pending_approval|approved|paid|rejected|void],
         approved_by, approved_at, due_date?, goods_receipt_id?, note)
expense_attachments(id, expense_id, storage_path, mime_type)
expense_payments(id, expense_id, amount, paid_at, account_id, payment_method_id)
recurring_expenses(id, template jsonb, rrule, next_run_date, is_active)
budgets(id, period_month, category_id, department_id?, amount)
approval_rules(id, min_amount, approver_role)
staff_advances(id, staff_id, amount, account_id, settled_at)

-- Inventory
items(id, sku, name, category_id, base_unit, min_stock, track_expiry, is_active)
item_categories(id, parent_id, name)
item_units(item_id, unit, factor_to_base)        -- 1 case = 24 bottles
warehouses(id, code, name, department_id, manager_id)
stock_documents(id, doc_no, doc_type[receipt|issue|transfer|adjustment|count],
                doc_date, warehouse_id, to_warehouse_id?, supplier_id?,
                department_id?, status[draft|posted|void], posted_by, note)
stock_document_lines(id, document_id, item_id, unit, qty, qty_base,
                     unit_cost, lot_no?, expiry_date?, reason?)
stock_movements(id, item_id, warehouse_id, movement_date, qty_base (+/−),
                unit_cost, document_line_id)    -- stock ledger, append-only
stock_balances  (VIEW: sum per item × warehouse, value, average cost)
purchase_orders(id, supplier_id, status, order_date, expected_date)
purchase_order_lines(id, po_id, item_id, qty, unit_price, received_qty)
consumption_standards(id, item_id, per[room_night|guest_night], qty)

-- Controls
audit_log(id, table_name, row_id, action, old jsonb, new jsonb, actor, at)
```

Key data rules (also recorded in [architecture.md](architecture.md)):

- Stock can never go negative when an issue or transfer is posted (checked in
  a Postgres function `post_stock_document()` that runs in one transaction).
- Expenses need no approval (FR-E04 was removed on 2026-12-18).
- Posted documents cannot be deleted, only voided with a reason.
- Documents in a locked month cannot be changed.
- Transfers between accounts do not change total income or total expenses.

Dashboard aggregates come from **Postgres views / RPC functions** (for
example `report_cashflow(from, to, group_by)`), so Server Components only read
pre-aggregated results. When data grows, move to materialized views refreshed
on a schedule.

## 6. Expert suggestions for running the resort

Ordered by value (IDs `FR-X`, all `Proposed`):

| # | Feature | Why it matters |
|---|---------|----------------|
| 1 | **Daily close (night audit)** with a daily report sent to the owner by email / Zalo | The owner sees revenue, spending and funds every morning without opening the app. |
| 2 | **Audit log** for every money and stock document | Deters fraud; shows who changed or voided what. |
| 3 | **Profit and loss by department** in USALI format | Compare Rooms, F&B and Spa performance; the hotel industry standard. |
| 4 | **Maintenance work orders**: report a fault, assign, parts used, cost per room / asset | Links to inventory and expenses; shows which rooms cost the most to repair. |
| 5 | **Preventive maintenance** (air conditioning, pumps, pool, fire safety) with reminders | Avoids breakdowns during high season. |
| 6 | **Assets and small tools**: linen par levels, furniture, equipment, depreciation | Linen and small tools are a major source of loss at resorts. |
| 7 | **Cash flow forecast** for 30 / 60 / 90 days from payables, recurring costs and deposits | Plan payroll and high-season purchasing ahead. |
| 8 | **Receivables** (OTAs, companies, tour agents) with reminders | OTAs often pay late; commission reconciliation is easy to forget. |
| 9 | **Basic HR**: staff list, shifts, attendance, payroll, advances | Payroll is the largest cost and should flow into expenses. Attendance: see [attendance-plan.md](attendance-plan.md). |
| 10 | **E-invoices** under current Vietnamese rules (via an e-invoice provider) | Required for tax; avoids double entry. |
| 11 | **Receipt scanning (OCR / AI)** to pre-fill expenses | Cuts the accountant's data entry time. |
| 12 | **Mobile web app (PWA)** for storekeepers and housekeeping: barcode scanning, receipt photos | Entry on the spot, fewer mistakes. |
| 13 | **Guest feedback and reviews** collected from OTAs, satisfaction score | Service quality drives room rates. |
| 14 | **Multiple properties** | In case more resorts are added later. |

## 7. Screens (routes)

All screens are behind sign-in (add them to `PROTECTED_PREFIXES`).

| Route | Screen |
|-------|--------|
| `/dashboard` | Finance and inventory overview (section 4.4) |
| `/finance/incomes` | List / create income |
| `/finance/expenses` | Expense list, filter by status, category, period |
| `/finance/expenses/new` | Create an expense, upload attachments |
| `/finance/accounts` | Money accounts and balances; `/finance/accounts/[id]` cash book |
| `/finance/transfers` | Transfers, bank deposits |
| `/finance/shifts` | Open / close cashier shifts |
| `/finance/reconcile` | Bank statement reconciliation |
| `/finance/budgets` | Budgets per month × category |
| `/finance/payables` | Supplier payables |
| `/inventory/items` | Item catalogue |
| `/inventory/stock` | Stock per warehouse, low-stock and expiry alerts |
| `/inventory/documents` | Receipts / issues / transfers / adjustments; `/new?type=...` |
| `/inventory/counts` | Stock counts |
| `/inventory/purchase-orders` | Purchase orders |
| `/inventory/suppliers` | Suppliers |
| `/reports` | Cash flow, P&L, stock movement, expenses by category; Excel / PDF export |
| `/settings` | Payment methods, categories, departments, warehouses, approval threshold, users and roles |

UI: shadcn/ui (`table`, `form`, `dialog`, `chart` built on Recharts,
`date-picker`, `sheet` on mobile). Money is formatted with
`Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`.

## 8. Roadmap and priorities

| Phase | Content | Requirements | Estimate |
|-------|---------|--------------|----------|
| **0. Foundation** | `profiles` table + roles, admin layout, role-based menu, departments, payment methods, money accounts, audit log | FR-A01, FR-A02, FR-A04, FR-F01, FR-F02, FR-X02 | 1–2 weeks |
| **1. Finance MVP** | Income, expenses + attachments + approval, transfers, cash book, dashboard by payment method | FR-E01–E04, FR-F03–F05, FR-D01–D04 | 2–3 weeks |
| **2. Inventory** | Items, warehouses, receipts / issues / transfers, stock on hand, minimum stock, suppliers, stock counts; receipts create expenses / payables | FR-I01–I08 | 3 weeks |
| **3. Controls** | Budgets, recurring expenses, payables, cashier shifts, bank reconciliation, month close, Excel/PDF export, daily report | FR-E05–E08, FR-F06–F08, FR-D05, FR-X01 | 2–3 weeks |
| **4. Operations link** | Income from invoice payments (FR-BL02), consumption per room night, Occupancy / ADR / RevPAR, P&L by department, purchase orders, expiry | FR-I09–I11, FR-D06, FR-X03 | 3–4 weeks |
| **5. Extensions** | Maintenance, assets, cash flow forecast, receivables, HR, e-invoices, OCR, PWA | FR-X04–X14 | As needed |

The existing Rooms / Guests / Bookings modules (FR-R, FR-G, FR-B) can be
built in parallel or after phase 2; phase 4 depends on them.

## 9. Testing and quality

- Unit tests (Vitest) for money formatting, unit conversion, weighted average
  cost and dashboard aggregation.
- SQL tests for the posting functions (no negative stock, approval, month
  lock) and for RLS policies per role.
- Sample seed data (`supabase/seed.sql`): 3 money accounts, 6 payment
  methods, 30 items and 2 months of income and expenses to exercise the
  dashboard.

## 10. Open questions for the owner

1. How many rooms, warehouses and departments does the resort have?
2. Above what amount must a manager approve an expense?
3. Which banks / e-wallets are used, and is automatic statement
   reconciliation needed?
4. ~~Should Accountant and Storekeeper roles be added?~~ Answered 2026-12-17: no, keep four roles (FR-A04 removed).
5. Is entering daily revenue by hand acceptable at first, or should the
   Bookings / Billing module come first?
