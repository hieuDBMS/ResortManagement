# Architecture

> Status: draft. Stack decided in [ADR 0002](adr/0002-tech-stack.md).

## Context

ResortManagement helps resort staff manage rooms, guests, bookings, services
and billing, and lets guests view and manage their reservations.

## Users

- **Guest**: searches availability, books, views and cancels bookings.
- **Receptionist**: checks guests in and out, manages bookings and room status.
- **Housekeeping**: updates room cleaning and maintenance status.
- **Manager / Admin**: manages rooms, rates, services, staff accounts and reports.
- **Accountant** (proposed, FR-A04): records income and expenses, reconciles, closes months.
- **Storekeeper** (proposed, FR-A04): receives, issues, transfers and counts stock.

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
- Documents in a locked month cannot be changed.
- Transfers between money accounts are neither income nor expense.

## High-level design

- **Next.js app** (`src/app`): Server Components render pages and read data
  from Supabase on the server; Server Actions handle mutations; Client
  Components are used only for interactive UI.
- **Proxy** (`src/proxy.ts`): refreshes the Supabase auth session on each
  request and redirects signed-out users away from protected routes.
- **Supabase**: PostgreSQL holds all data, with row level security on every
  table. Supabase Auth manages users; roles (guest, receptionist,
  housekeeping, manager) will be stored in a `profiles` table.
- **Deployment**: the Next.js app on Vercel (or any Node host) and a hosted
  Supabase project. Schema changes ship as migrations from `supabase/migrations`.

## Data model

A first sketch for Inventory, Expenses and Finance is in
[plan.md, section 5](plan.md#5-data-model-sketch-supabase--postgresql).
Money is stored as integer VND (`bigint`). Balances are computed from
append-only ledgers (`stock_movements`, `cash_transactions`). The final model
is defined by the migrations in `supabase/migrations`.
