# Changelog

All notable changes to ResortManagement are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- "Chụp hóa đơn": in the new expense, new income and new invoice forms, take
  a photo of a receipt (or pick an image or PDF e-invoice) and the form is
  filled for you: date, amount, description, supplier or guest, category,
  department, payment method and invoice lines. Check the values, then save
  as usual; doubtful readings are listed as warnings (FR-F08). Needs
  `ANTHROPIC_API_KEY` on the server.
- `npm run test:e2e:finance`: checks invoices, payments, incomes, expenses,
  approvals, cancelling, reports, fund balances, audit log and access rights
  against the real Supabase project, then deletes all its test data.

- Invoices, incomes and expenses are now real records that managers add,
  edit and delete ("Xóa" cancels with a reason and keeps the record for the
  audit trail) (FR-BL03, FR-F06, FR-E05, NFR-07):
  - Invoices by hand with room, service, discount and other lines; "Thu tiền"
    records a payment as an income, and the invoice's paid amount and status
    follow automatically (FR-BL02, FR-BL04). New invoice page `/invoices/[id]`.
  - Incomes and expenses per month with search, filters, totals and
    breakdown charts; expenses move through draft, pending approval,
    approved and paid; the approvals screen approves and rejects for real
    (FR-E04).
  - Numbers per month: `HD-`, `PT-`, `PC-` (FR-F07).
- "Báo cáo thu chi" screen (`/finance/reports`): month picker, income,
  expenses and difference against the previous month, daily and 6-month
  charts, breakdowns by source, payment method, category and department, and
  the age of unpaid invoices (FR-D05).
- Finance tables are now created on the hosted Supabase project; document
  numbers can be left out of an insert (`doc_number_default` migration) and
  `src/types/database.ts` is generated from the real schema
  (`npm run db:types:remote`).
- `finance_core` migration: finance catalogues with default values, invoices,
  incomes, expenses, audit log, the `finance_entries` and
  `money_account_balances` views, row level security
  ([ADR 0003](docs/adr/0003-manual-finance-records.md)).

- Deployment guide for Vercel and Supabase ([docs/deployment.md](docs/deployment.md)):
  pre-deploy checks and smoke test, environment variables, the first
  manager, rollback and known issues (NFR-06).

- Approve / reject buttons on pending sign-ups show the result, and rejecting
  asks for confirmation first (FR-A08).
- Tests for sign-up, sign-in, approval and staff creation, and
  `npm run test:e2e`, which checks sign-up, approval and row level security
  against a real Supabase project with throw-away accounts.
- "Đăng ký" tab on `/login`: staff sign up with their own email and password
  and pick a role from a list; a manager approves or rejects the request in
  the new "Chờ duyệt" section of the Staff screen. No confirmation email
  (FR-A08).
- Managers create staff accounts on the Staff screen ("Thêm nhân viên"); the
  account can sign in at once, with no confirmation email (FR-A06).
- `npm run user:create` creates the first manager (or any staff account)
  with the secret key, and `npm run db:push` applies migrations to the hosted
  project (FR-A07).
- `profiles` migration: user roles, a profile for every auth user, role
  helpers and row level security.
- Manager console in Vietnamese with a sidebar (drawer on mobile) and 18 screens:
  overview dashboard, room board, room types, bookings, guests, services,
  invoices, incomes, expenses, approvals, money accounts, transfers, stock,
  items, stock documents, suppliers, staff and settings. The screens show
  sample data until the database tables exist (FR-M01, FR-M02, FR-M03).
- Sign-in page at `/login` and a sign-out button for staff (FR-A05).
- Database plan with tables, migration order and access per role
  ([docs/database-plan.md](docs/database-plan.md)).
- Requirement rows for finance, expenses, inventory and the dashboard.
- Requirements document ([docs/requirements.md](docs/requirements.md)) and this changelog.
- Rule that every new or changed requirement is recorded in the docs.
- Next.js 16 app with TypeScript, Tailwind CSS 4 and shadcn/ui.
- Supabase clients and a session-refreshing proxy that protects signed-in pages.
- Vitest and Testing Library tests, Prettier, ESLint and a CI workflow.
- Project docs: README, CLAUDE.md, CONTRIBUTING, SECURITY, architecture and ADRs.
- MIT license.

### Changed

- The dashboard's finance tiles and charts, the approvals list and the money
  account balances read the database instead of sample data (FR-D01–D03).
- Money fields refuse a comma ("1,5"): in Vietnamese it is a decimal mark,
  and VND has no decimals.

- A pending, locked or guest session that opens a console page is signed out
  (FR-A07).
- Staff may now sign up themselves (with manager approval) instead of only
  being created by a manager (FR-A05). Signing in before approval shows
  "đang chờ quản lý duyệt".
- Sign-in refuses guests and locked accounts, and explains an unconfirmed
  email instead of reporting a wrong password (FR-A07).
- The Staff screen lists real accounts from `profiles` instead of sample data;
  the header shows the signed-in user's name and role.
- All manager routes now require sign-in; signed-in users who open `/login`
  go to `/dashboard`.
- The home page is in Vietnamese and links to the manager console.

### Fixed

- An invoice's total and paid amount can no longer be written directly
  through the API (which could mark an invoice paid with no income behind
  it); the database always recomputes them from its lines and its
  non-cancelled incomes (FR-BL04, migration `invoice_computed_columns`).
- Sign-up and staff creation no longer crash the page when
  `SUPABASE_SECRET_KEY` is missing; the form shows a setup message instead.
- Sign-in and sign-up say the database is not set up (migrations not applied)
  instead of a vague "cannot read profile" error.
- Console pages no longer raise the Next.js "`Date.now()` while prerendering"
  error: the server Supabase client waits for `io()` before auth checks.

### Removed

- Proposed Accountant and Storekeeper roles (FR-A04); the four existing roles stay.
