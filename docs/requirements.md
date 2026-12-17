# Requirements

The single source of truth for what ResortManagement must do. Every new or
changed requirement is recorded here **before or together with** the code
that implements it. See "How to update this document" at the end.

Status values: `Proposed` · `Accepted` · `In progress` · `Done` · `Changed` · `Removed`

## Functional requirements

### Rooms

| ID     | Requirement                                                                        | Priority | Status   | Added      |
|--------|------------------------------------------------------------------------------------|----------|----------|------------|
| FR-R01 | Managers can create, edit and deactivate room types with name, capacity and rate.  | Must     | Proposed | 2026-12-17 |
| FR-R02 | Managers can create, edit and deactivate rooms and assign each to a room type.     | Must     | Proposed | 2026-12-17 |
| FR-R03 | Staff can see and update each room's status: available, occupied, cleaning, maintenance. | Must | Proposed | 2026-12-17 |

### Guests

| ID     | Requirement                                                              | Priority | Status   | Added      |
|--------|--------------------------------------------------------------------------|----------|----------|------------|
| FR-G01 | Guests can sign up and sign in with email.                               | Must     | Proposed | 2026-12-17 |
| FR-G02 | Staff can create and edit guest profiles with contact details.           | Must     | Proposed | 2026-12-17 |
| FR-G03 | Staff can view a guest's stay history.                                   | Should   | Proposed | 2026-12-17 |

### Bookings

| ID     | Requirement                                                                            | Priority | Status   | Added      |
|--------|----------------------------------------------------------------------------------------|----------|----------|------------|
| FR-B01 | Guests can search room availability by date range and number of guests.                | Must     | Proposed | 2026-12-17 |
| FR-B02 | Guests and staff can create, view and cancel bookings.                                 | Must     | Proposed | 2026-12-17 |
| FR-B03 | A room can never have two bookings with overlapping dates.                             | Must     | Proposed | 2026-12-17 |
| FR-B04 | Receptionists can check in a confirmed booking on or after its start date.             | Must     | Proposed | 2026-12-17 |
| FR-B05 | Receptionists can check out a guest; the room then moves to "cleaning".                | Must     | Proposed | 2026-12-17 |
| FR-B06 | A room must be marked clean before it can be assigned to a new guest.                  | Must     | Proposed | 2026-12-17 |

### Services

| ID     | Requirement                                                                     | Priority | Status   | Added      |
|--------|---------------------------------------------------------------------------------|----------|----------|------------|
| FR-S01 | Managers can define resort services (dining, spa, activities) with prices.      | Should   | Proposed | 2026-12-17 |
| FR-S02 | Staff can add services used by a guest to their stay.                           | Should   | Proposed | 2026-12-17 |

### Billing

| ID      | Requirement                                                                 | Priority | Status   | Added      |
|---------|-----------------------------------------------------------------------------|----------|----------|------------|
| FR-BL01 | The system creates an invoice for each stay with room charges and services. | Must     | Proposed | 2026-12-17 |
| FR-BL02 | Staff can record payments against an invoice and see the remaining balance. | Must     | Done     | 2026-12-17 |
| FR-BL03 | Managers create, edit and cancel invoices by hand: guest name, optional booking code, date and lines (room, service, discount, other) with quantity and unit price; the total is computed. Each invoice gets a number per month (`HD-YYMM-NNNN`). | Must | Done | 2026-12-17 |
| FR-BL04 | Collecting money on an invoice records an income linked to it. The invoice's paid amount and status (unpaid, partial, paid) are always computed from its non-cancelled incomes; a payment can never exceed what is due, and an invoice with payments cannot be cancelled until they are. | Must | Done | 2026-12-17 |

### Access control

| ID     | Requirement                                                                                  | Priority | Status   | Added      |
|--------|----------------------------------------------------------------------------------------------|----------|----------|------------|
| FR-A01 | Users have one role: guest, receptionist, housekeeping or manager.                           | Must     | Proposed | 2026-12-17 |
| FR-A02 | Each role only sees and changes the data it needs (enforced by row level security).          | Must     | Proposed | 2026-12-17 |
| FR-A03 | Signed-out users are redirected to the login page from protected pages.                      | Must     | Done     | 2026-12-17 |
| FR-A04 | Add Accountant and Storekeeper roles. Dropped: the four roles of FR-A01 stay; managers do accounting and stock work. | Could | Removed | 2026-12-17 |
| FR-A05 | Staff sign in with email and password at `/login` and can sign out. Staff accounts are created by a manager, or by the staff member through sign-up with manager approval (FR-A08). | Must | Done | 2026-12-17 |
| FR-A06 | Managers create staff accounts (name, email, phone, role, initial password) on the Staff screen. Accounts are confirmed on creation: no confirmation email. | Must | Done | 2026-12-17 |
| FR-A08 | Staff can sign up on the `/login` page ("Đăng ký" tab) with name, email, phone, password and a role chosen from a fixed list (manager, receptionist, housekeeping). No confirmation email. The account cannot sign in until a manager approves it on the Staff screen; a manager can also reject it, which deletes it. | Must | Done | 2026-12-17 |
| FR-A07 | Only active staff (receptionist, housekeeping, manager) can sign in to the console; guests, pending sign-ups and locked accounts are refused with a clear message, and such a session is signed out if it opens a console page. The first manager is created with `npm run user:create`. | Must | Done | 2026-12-17 |

### Finance: income and money accounts

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-F01 | Managers configure payment methods (cash, bank transfer, card, e-wallet, OTA collect), each with a default money account. | Must | Proposed | 2026-12-17 |
| FR-F02 | Managers keep money accounts (cash funds, bank accounts, e-wallets); balances are computed from transactions, never edited. | Must | Proposed | 2026-12-17 |
| FR-F03 | Income is recorded by hand or created from invoice payments, with category, payment method and account. | Must | Done | 2026-12-17 |
| FR-F04 | Managers record transfers between money accounts; transfers are neither income nor expense. | Must | Proposed | 2026-12-17 |
| FR-F05 | Each money account has a cash book: opening balance, ins, outs and closing balance per day. | Should | Proposed | 2026-12-17 |
| FR-F06 | Managers edit and cancel incomes. Incomes are listed per month with search and filters, totals and breakdowns by source and payment method. | Must | Done | 2026-12-17 |
| FR-F07 | Incomes and expenses get a number per month (`PT-YYMM-NNNN`, `PC-YYMM-NNNN`), assigned by the database so two users never get the same one. | Should | Done | 2026-12-17 |
| FR-F08 | Besides typing, a manager can take a photo of a receipt or invoice (or pick an image / PDF e-invoice) in the expense, income and new-invoice forms; the system reads it (Claude vision) and fills date, amount, description, supplier / guest, category, department, payment method and invoice lines. Nothing is saved until the manager checks the form and saves it; unreadable fields stay empty, doubtful ones are listed as warnings. | Should | Done | 2026-12-17 |

### Expenses

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-E01 | Managers keep a tree of expense categories (USALI-based) and departments. | Must | Proposed | 2026-12-17 |
| FR-E02 | Staff record expenses with date, amount, category, department, supplier and the account paid from. Changed: managers only for now; receptionists read. | Must | Done | 2026-12-17 |
| FR-E03 | Receipts and invoices can be attached to an expense (Supabase Storage). | Should | Proposed | 2026-12-17 |
| FR-E04 | Expenses at or above the approval threshold must be approved by a manager before they are paid. | Must | Done | 2026-12-17 |
| FR-E05 | Managers edit and cancel expenses and move them through draft → pending approval → approved → paid, or reject them with a reason. Only paid expenses count as spending and reduce a fund. | Must | Done | 2026-12-17 |

### Inventory

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-I01 | Managers keep an item catalogue with SKU, category, base unit and purchase-unit conversions. | Must | Proposed | 2026-12-17 |
| FR-I02 | Stock is kept per warehouse (main store, kitchen, bar, housekeeping, maintenance). | Must | Proposed | 2026-12-17 |
| FR-I03 | Goods receipts from suppliers record quantity, unit cost and, for tracked items, lot and expiry date. | Must | Proposed | 2026-12-17 |
| FR-I04 | Goods issues to departments and write-offs record a reason. | Must | Proposed | 2026-12-17 |
| FR-I05 | Stock can be transferred between warehouses. | Should | Proposed | 2026-12-17 |
| FR-I06 | Stock counts compare counted and booked quantities and post adjustments after manager approval. | Should | Proposed | 2026-12-17 |
| FR-I07 | Each item has a minimum stock level; items below it and lots near expiry are flagged. | Must | Proposed | 2026-12-17 |
| FR-I08 | Managers keep suppliers with tax code, contact details, payment terms and amount owed. | Must | Proposed | 2026-12-17 |

### Dashboard

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-D01 | The overview shows month-to-date income, expenses, profit and total fund balance, compared with the same days of last month. | Must | Done | 2026-12-17 |
| FR-D02 | The overview shows income by payment method. | Must | Done | 2026-12-17 |
| FR-D03 | The overview shows income and expenses per month for the last 6 months. | Should | Done | 2026-12-17 |
| FR-D04 | The overview shows room status, today's arrivals and departures, expenses awaiting approval and items below minimum stock. | Should | Proposed | 2026-12-17 |
| FR-D05 | A finance report screen, for any month: income, expenses and their difference compared with the previous month, income and expenses per day and over 6 months, breakdowns by income source, payment method, expense category and department, and the age of unpaid invoices. Every figure comes from the same records as the lists and fund balances. | Must | Done | 2026-12-17 |

### Manager console

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-M01 | Managers use one console with a sidebar grouped by Overview, Rooms & bookings, Finance, Inventory, and Staff & settings; on mobile the sidebar opens as a drawer. | Must | Done | 2026-12-17 |
| FR-M02 | The console has screens for overview, room board, room types, bookings, guests, services, invoices, incomes, expenses, approvals, money accounts, transfers, stock, items, stock documents, suppliers, staff and settings. They show sample data until each module's tables exist (see [database-plan.md](database-plan.md)). | Must | In progress | 2026-12-17 |
| FR-M03 | The UI is in Vietnamese; money is shown in VND and dates as dd/mm/yyyy in the Asia/Ho_Chi_Minh time zone. | Must | Done | 2026-12-17 |

## Non-functional requirements

| ID     | Requirement                                                                  | Status   | Added      |
|--------|------------------------------------------------------------------------------|----------|------------|
| NFR-01 | Data is stored in Supabase (PostgreSQL) with RLS enabled on every table.     | Accepted | 2026-12-17 |
| NFR-02 | The web app is built with Next.js, TypeScript, Tailwind CSS and shadcn/ui.  | Done     | 2026-12-17 |
| NFR-03 | Pages are responsive and usable on mobile, tablet and desktop.               | Accepted | 2026-12-17 |
| NFR-04 | Every change passes formatting, lint, type-check, tests and build in CI.     | Done     | 2026-12-17 |
| NFR-05 | No secrets are committed; configuration comes from environment variables.    | Done     | 2026-12-17 |
| NFR-06 | The app can be deployed to Vercel with a hosted Supabase project by following a documented guide with pre-deploy checks ([deployment.md](deployment.md)). | Done | 2026-12-17 |
| NFR-07 | Money records (invoices, incomes, expenses) are never deleted: "Xóa" cancels with a reason, the record is kept and excluded from all totals. Every insert, change and cancel is written to an audit log with who and when. | Done | 2026-12-17 |

## Change history

Record every change to the requirements above, newest first.

| Date       | IDs | Change                                   | Requested by |
|------------|-----|------------------------------------------|--------------|
| 2026-12-17 | FR-F08, FR-BL04 | Added FR-F08: fill the expense, income and invoice forms from a photo of a receipt / invoice, besides typing. Fixed FR-BL04: the database now ignores any value a client writes to `invoices.total` / `invoices.paid` and always recomputes them. Asked for all finance tests to run against the hosted Supabase project, removing their data afterwards (`npm run test:e2e:finance`). | hieuminh |
| 2026-12-17 | FR-BL02–BL04, FR-F03, FR-F06, FR-F07, FR-E02, FR-E04, FR-E05, FR-D01–D03, FR-D05, NFR-07 | Added: invoices, incomes and expenses are entered by hand, and managers can add, edit and delete them; all screens must agree and be visualised. "Delete" is implemented as cancel-with-reason (database plan: money documents are never deleted). Changed FR-E02: managers write, receptionists read, for now. | hieuminh |
| 2026-12-17 | NFR-06 | Added: deployment guide for Vercel and Supabase, with a pre-deploy test checklist. | hieuminh |
| 2026-12-17 | FR-A07 | Changed: a non-staff session that reaches a console page is signed out, not only refused at sign-in. | hieuminh |
| 2026-12-17 | FR-A05, FR-A08 | Changed FR-A05: was "no self sign-up"; staff may now sign up and choose a role, but a manager must approve before they can sign in. Added FR-A08. | hieuminh |
| 2026-12-17 | FR-A06, FR-A07 | Added: managers create staff accounts without email confirmation; only active staff can sign in; script for the first manager. | hieuminh |
| 2026-12-17 | FR-M01–M03, FR-A05 | Added: manager console (UI first, sample data), Vietnamese UI, staff sign-in page. | hieuminh |
| 2026-12-17 | FR-A04 | Removed: keep four roles; no Accountant or Storekeeper role. | hieuminh |
| 2026-12-17 | FR-F01–F05, FR-E01–E04, FR-I01–I08, FR-D01–D04 | Recorded the finance, expense, inventory and dashboard requirements that [plan.md](plan.md) referred to. | hieuminh |
| 2026-12-17 | all | Initial requirements captured.           | hieuminh     |

## How to update this document

1. **New requirement**: add a row with the next free ID in its section, status
   `Proposed` (or `Accepted` if agreed), and today's date.
2. **Changed requirement**: edit the row in place, set status `Changed` until
   implemented, and describe the old and new behaviour in "Change history".
3. **Removed requirement**: keep the row, set status `Removed`, never reuse its ID.
4. **Implemented**: set status `Done` in the same PR as the code.
5. Add a line to "Change history" for every change, and a user-facing entry to
   [CHANGELOG.md](../CHANGELOG.md) when behaviour changes.
6. Reference requirement IDs in issues, PRs and commits, e.g. `feat(booking): add check-in (FR-B04)`.
