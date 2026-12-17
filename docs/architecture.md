# Architecture

> Status: draft. Stack decided in [ADR 0002](adr/0002-tech-stack.md).

## Context

ResortManagement helps resort staff manage rooms, guests, bookings, services
and billing, and lets guests view and manage their reservations.

## Users

- **Guest**: searches availability, books, views and cancels bookings.
- **Receptionist**: checks guests in and out, manages bookings and room status.
- **Housekeeping**: updates room cleaning and maintenance status.
- **Manager / Admin**: manages rooms, rates, services, staff accounts and
  reports; also does the accounting (income, expenses, approvals, funds) and
  stock work (receipts, issues, transfers, counts). Accountant and
  Storekeeper roles were considered and dropped (FR-A04).

## Domain modules

| Module   | Responsibility                                               |
|----------|--------------------------------------------------------------|
| Rooms    | Room types, rates, capacity, status                          |
| Guests   | Guest profiles and contact details                           |
| Bookings | Reservations, availability, check-in and check-out           |
| Services | Extra services (dining, spa, activities) and their bookings  |
| Billing  | Invoices and payments for stays and services                 |
| Auth     | Staff and guest accounts, roles and permissions              |
| Inventory | Items, warehouses, suppliers, stock documents and the stock ledger |
| Expenses | Expense categories, expenses, approvals, budgets, payables   |
| Finance  | Payment methods, money accounts, income, transfers, cash book, shifts |
| Reports  | Dashboards and exports by period, payment method and category |

The plan for Inventory, Expenses, Finance and Reports is in [plan.md](plan.md).

## Key business rules

- A room cannot have two bookings with overlapping dates.
- Check-in is only possible on or after the booking start date, for a confirmed booking.
- A room must be marked clean before it can be assigned to a new guest.
- The invoice for a stay includes the room charges plus all services used.
- Stock on hand can never go negative; stock changes only through posted stock documents.
- Expenses above the approval threshold must be approved before they are paid.
- Posted money and stock documents are never deleted, only voided with a reason.
- An invoice payment is an income linked to the invoice; the invoice's paid
  amount and status are computed from those incomes, never typed.
- Only paid expenses count as spending and reduce a fund; non-cancelled
  incomes count as income. All reports read this one set of rows.
- Documents in a locked month cannot be changed.
- Transfers between money accounts are neither income nor expense.

## High-level design

- **Next.js app** (`src/app`): Server Components render pages and read data
  from Supabase on the server; Server Actions handle mutations; Client
  Components are used only for interactive UI.
- **Manager console** (`src/app/(manager)`): one layout with a sidebar and
  the signed-in user (streamed behind `<Suspense>`, as Cache Components
  requires); the navigation lives in `src/lib/navigation.ts`. Until a
  module's tables exist, its screens read `src/lib/sample-data.ts`.
- **Finance** (`src/lib/finance`, ADR 0003): `queries.ts` reads with the
  user's session, `forms.ts` validates the forms, `report.ts` aggregates
  `finance_entries` for every chart and total, `errors.ts` turns database
  errors into Vietnamese. All writes are Server Actions in
  `src/app/(manager)/finance/actions.ts`; business rules are enforced again
  by constraints and triggers in the `finance_core` migration;
  `invoice_computed_columns` makes `invoices.total` and `invoices.paid`
  always computed. Finance screens pick a month with `?month=YYYY-MM`.
- **Receipt scanning** (FR-F08): `ScanReceipt` (client) shrinks a photo to
  2000 px JPEG and sends it, or a PDF, to the `scanFinanceDocument` Server
  Action (manager only, 4 MB, `serverActions.bodySizeLimit` 5 MB).
  `scan-reader.ts` (server only) asks Claude (`claude-opus-5-5`, structured
  JSON output whose enums are the active catalogue names) to read it;
  `scan.ts` checks every value (real date, amount range, names mapped to
  catalogue ids, lines against the total) and returns form defaults. The
  form is re-mounted with them; nothing is saved until the manager saves.
  The image is not stored. Needs `ANTHROPIC_API_KEY` on the server.
- **Proxy** (`src/proxy.ts`): refreshes the Supabase auth session on each
  request and redirects signed-out users away from protected routes.
- **Supabase**: PostgreSQL holds all data, with row level security on every
  table. Supabase Auth manages users; each user's role (guest, receptionist,
  housekeeping, manager) is stored in `profiles`, created by a trigger on
  `auth.users`. Staff accounts are created already confirmed through the
  Auth Admin API (`src/lib/supabase/admin.ts`, secret key, server only), by a
  manager on `/staff`, with `npm run user:create`, or by the staff member on
  the `/login` sign-up tab. A self sign-up keeps the guest role and stores
  the chosen role in `profiles.requested_role` until a manager approves it;
  there is never a confirmation email.
- **Deployment**: the Next.js app on Vercel (or any Node host) and a hosted
  Supabase project. Schema changes ship as migrations from `supabase/migrations`.
  Steps and settings: [deployment.md](deployment.md).

## Data model

The planned tables for every module, their migration order and the access
of each role are in [database-plan.md](database-plan.md).
Money is stored as integer VND (`bigint`). Balances are computed, never
stored: fund balances from `finance_entries` (until `cash_transactions`
and transfers exist), stock from `stock_movements`. Overlapping
bookings are prevented by an exclusion constraint on `booking_rooms`. The
final model is defined by the migrations in `supabase/migrations`.
