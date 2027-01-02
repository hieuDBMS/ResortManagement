# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

@AGENTS.md

## Project overview

ResortManagement is a resort management system for rooms, guests, bookings,
resort services and billing. Users are guests, receptionists, housekeeping
staff and managers. See [docs/architecture.md](docs/architecture.md) for the
domain modules and business rules, [docs/requirements.md](docs/requirements.md)
for what the system must do, and [docs/adr](docs/adr) for decisions.

## Requirements and documentation (always)

Whenever the user gives a new requirement, changes an existing one, or drops
one, record it in the docs **in the same change**, before or together with
the code. Do this even if the user does not ask for it.

1. Update [docs/requirements.md](docs/requirements.md): add a row with a new
   ID, or edit / mark `Changed` / mark `Removed` the existing row (never reuse
   IDs), and add a line to its "Change history" table with the date and who asked.
2. Add an entry under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for any
   user-visible change (Added / Changed / Fixed / Removed).
3. If the change affects design, the domain rules or the data model, update
   [docs/architecture.md](docs/architecture.md) and the "Domain rules" section
   below. For a significant technical decision, add an ADR in `docs/adr`.
4. When the requirement is implemented, set its status to `Done`.
5. Reference requirement IDs in commits and PRs, e.g. `feat(booking): add check-in (FR-B04)`.
6. If a request conflicts with an existing requirement, point out the conflict
   and ask before changing either.

## Tech stack

- **Next.js 16** (App Router, React 19, TypeScript strict), see ADR 0002
- **Supabase** (PostgreSQL, Auth, Storage) via `@supabase/ssr` and `@supabase/supabase-js`
- **Tailwind CSS 4** and **shadcn/ui** (components live in `src/components/ui`)
- **Vitest** and **Testing Library** for tests
- **ESLint** and **Prettier** (with the Tailwind class-sorting plugin)
- Node.js 22 (see `.nvmrc`), npm

## Commands

```bash
npm install            # install dependencies
npm run dev            # start the dev server on http://localhost:3000
npm run build          # production build
npm run lint           # ESLint
npm run typecheck      # generate route types, then tsc --noEmit
npm run format         # format with Prettier (format:check to verify)
npm test               # run all tests once
npx vitest run src/lib/env.test.ts   # run a single test file

npm run db:start       # start local Supabase (needs Docker)
npm run db:stop        # stop local Supabase
npm run db:migration -- <name>       # create a new SQL migration
npm run db:reset       # rebuild the local DB from migrations and seed
npm run db:types       # regenerate src/types/database.ts from the local DB
npm run db:push        # apply migrations to the linked hosted project
npm run db:types:remote  # regenerate src/types/database.ts from the hosted project
npm run test:e2e       # sign-up / approval / RLS check against the Supabase in .env.local
npm run test:e2e:finance  # incomes, expenses, reports, RLS on that Supabase; deletes its data
npm run test:e2e:menu  # QR menu: orders, kitchen, Realtime, pictures, 150 guests at once; deletes its data
npm run user:create -- --email a@b.vn --password "..." --role manager --name "..."
npm run drive:connect -- --client <file.json>  # the owner's Google Drive for photos of bills (docs/deployment.md 3.4)
```

Server Actions are unit-tested with the fake client in `src/test/fake-supabase.ts`.

Before saying a task is done, run `npm run format:check`, `npm run lint`,
`npm run typecheck` and `npm test`. CI runs the same checks plus `npm run build`.
CI also checks `.editorconfig` (`npx editorconfig-checker`): indent SQL inside strings by an even
number of spaces too.

## Repository layout

```text
src/
  app/                 # routes (App Router): pages, layouts, route handlers
    (manager)/         # manager console: layout with sidebar + one folder per screen
    login/             # sign-in page and auth Server Actions (signIn, signOut)
    m/[token]/         # the guest's QR menu (FR-Q01–Q18): outside the console and the proxy
    (manager)/fish/money/, garden/, field/, poultry/  # money books of the farm (FR-F29): the finance screens with their book
    (manager)/fish/ponds/  # "Nuôi cá" (FR-N01–N11): ponds, a crop, its log on paper
    fish/weigh/        # weighing fish (FR-W02): outside the console's layout, opens without a network
  components/
    ui/                # shadcn/ui components (owned code, edit freely); ReadySheet is built before it is opened
    manager/           # console building blocks: sidebar, NavLink, PageHeader, DataTable (rows or day groups),
                       # useRowLimit, SearchInput, StatTile, StatusBadge, skeletons, ErrorPanel,
                       # LiveStatus (refresh on return, offline), RetryButton, usePart,
                       # MobileTabBar, CardStrip (cards swiped sideways on a phone), CommandMenu ("Tìm nhanh"),
                       # NoAccess / FinanceReadersOnly (a screen that a role may not read),
                       # useNewParam ("?new=" opens a form), useOnceParam (any other; each only on its own address),
                       # ask, askReason, askToLeave (questions, FR-M11; AskHost shows them),
                       # AppearancePicker (light, dark, device), useWakeLock (a screen that stays lit),
                       # useGlide and useSettle (movements, FR-M10),
                       # useChosen (a tapped link is marked at once), useWhenIdle (what is not on screen yet, ADR 0032),
                       # Brand / BrandMark (logo, FR-M08; src/app/icon.svg is its copy), BrandScene (landscape)
    dashboard/         # the overview (FR-D11): Welcome, ResultBoard (reads) and Board (one period and area for AreaTiles,
                       # ResultCard and DepartmentsCard, FR-D16; useBoardPeriod keeps the period in the address;
                       # MoneyLists is the resort's), "Cần xử lý" (AttentionCard), one file per card
    inventory/         # stock, documents, items, suppliers; useDocumentEditor opens the document form
    purchasing/        # purchase requests: list, detail, editor, quick fill, decision,
                       # RequestAlerts (header bell and card: director FR-P07, managers FR-P08)
    attendance/        # day list, month grid, phone calendar, closing; useMarks holds unsaved changes;
                       # payroll-*: overview, salaries and rules
    menu/              # guest menu (guest-*, dish, cart and order sheets), kitchen screen, menu editor
                       # with its options editor, QR places
    receipts/          # photos of bills (FR-F26): usePictures gives a list its badge, menu entry and dialog,
                       # bill-view, PictureOutbox (header: what still waits on this phone)
    fish/              # "Sổ cân cá": the list, a lot and its cards, weigh-screen (keypad),
                       # FishOutbox (sends what a phone still holds, from any screen)
    ponds/             # "Nuôi cá": PondsView (all ponds), CropScreen with one card per file, EntrySheet (every form
                       # of the log), pond-forms (pond, start, stocking, end), LogbookPaper (print)
    charts/            # ColumnChart, CumulativeChart, BarList (client; hover tooltip + table view)
    finance/           # finance forms, tables, dialogs (client), period picker (PeriodControl and PeriodForm, for the report
                       # and the overview), lists by day (useDayGroups)
      report/          # the finance report: ReportBar, one file per part (*-part.tsx), the day book (day-*.tsx),
                       # a day or a week on paper (period-paper.tsx, FR-D12)
      exchange/        # currency converter, rates refreshed while open
  festive/             # holiday themes (FR-M07, ADR 0018): core/ picks the theme, components/ has the places
                       # it decorates, music/ is the player, themes/<id>/ is one theme; see its README.md
  lib/
    auth.ts            # getCurrentUser() for screens, managerClient() for Server Actions
    cache.ts           # cache tags and lifetimes (ADR 0007, 0008)
    freshness.ts       # how old a kept screen is; Arrivals has it loaded again behind its figures (ADR 0032)
    exchange/          # exchange rates: sources and shared copy (data), parsing and converting (rates)
    connection.ts      # useOnline, serverReachable, savesData (ADR 0009)
    open-dialog.ts     # dialogOpen: is one in sight? Never ask the page itself, hidden screens keep theirs
    back.ts            # useBackLayers: "Back" closes a sheet of the guest menu (FR-Q15)
    permissions.ts     # what a role may do besides the manager's writes
    request-id.ts      # id a form chooses for a new record (ADR 0010)
    domain.ts          # domain types and Vietnamese status labels
    format.ts          # VND, date and percent formatting
    calendar.ts        # weekdays and day names ("Hôm qua, 22/12")
    search.ts          # matching text without accents, and amounts, for every search box
    appearance.ts      # light or dark and the folded menu, set before the first paint (ADR 0023)
    dashboard.ts       # greeting, shortcuts per role, the lines of "Cần xử lý"
    navigation.ts      # sidebar sections (FR-M12) and items (keep in sync with PROTECTED_PREFIXES)
    finance/           # cached reads for screens (data), queries, form checks, report math, error messages,
                       # receipt scanning (scan.ts checks, scan-upright.ts turns photos,
                       # scan-reader.ts reads, gemini.ts calls the API,
                       # scan-client.ts sends (over Drive, scan-drive.ts), scan-documents.ts answers,
                       # scan-check.ts compares the readings of two models,
                       # scan-pages.ts joins the pages of one day),
                       # income sources (sources.ts), unsaved forms (drafts.ts), report periods (range.ts),
                       # items with prices (items.ts; amount-draft.ts while typing, sales.ts suggests dishes),
                       # expenses from Excel (expense-import.ts), what the boss pays back (boss.ts),
                       # who really paid (cash-first.ts), profit or loss (result.ts, department-book.ts),
                       # the revenue target against the pay (target.ts, target-data.ts, workbook-target.ts),
                       # the periods of the overview (board.ts),
                       # report figures (report-data.ts), days (day-book.ts, day-groups.ts), deeper analysis
                       # (analysis.ts), what stands out (insights.ts), a day or week with its funds and stock
                       # (period-sheet.ts, period-sheet-data.ts, funds.ts, workbook-day.ts), Excel file (workbook.ts;
                       # workbook-chart.ts and workbook-sheet-xml.ts write Excel's XML, export-client.ts downloads)
    inventory/         # stock: queries, cached reads (data), form checks, levels and units (stock.ts),
                       # a document being filled in (document-draft.ts), from a photo (receipt-scan.ts),
                       # items from Excel (import.ts, import-template.ts), report and Excel (report.ts, workbook.ts),
                       # goods sold with an income (sales.ts matches, sale-sync.ts takes them)
    purchasing/        # purchase requests: pasted text (paste.ts), product links (link-client.ts asks,
                       # fetch-page.ts opens, product-page.ts reads), form checks, Excel (workbook.ts),
                       # what the bell tells (alerts.ts, seen.ts)
    attendance/        # symbols, totals and "X+2" (days.ts), unsaved changes (draft.ts), form checks, Excel (workbook.ts),
                       # pay (payroll.ts, payroll-forms.ts, payroll-workbook.ts; pay-glance.ts for the overview,
                       # pay-due.ts for the revenue target)
    menu/              # QR menu: languages and guest copy (languages.ts, i18n.ts), cart, a dish's options
                       # (options.ts), prices (money.ts),
                       # pictures (images.ts, image-upload.ts), queries and cached reads (data), form checks,
                       # translation (translate.ts), ticket and printing (ticket*.ts, escpos.ts, printer.ts)
    fish/              # fish weighing (ADR 0025): the lot on this phone (store.ts, keep.ts, send.ts), numbers of
                       # boxes and the next basket (boxes.ts), merging and splitting (rearrange.ts), money.ts,
                       # the trader's figures (compare.ts), the page kept for later (shell.ts)
    ponds/             # fish farming (ADR 0034), pure functions with tests: water.ts (ranges, advice, doses),
                       # steps.ts (preparation, what is offered), growth.ts, feeding.ts, crop.ts (state, forecast),
                       # tasks.ts (today's jobs), view.ts (all of it for a screen), log.ts, lines.ts (charts), forms.ts
    drive/             # drive.ts: the only file that talks to Google Drive (server only)
    receipts/          # photos of bills: outbox.ts on the phone, store.ts on the server, cached reads (data)
    photo.ts           # makes a photo smaller before it is sent
    stored.ts          # a value in localStorage read with useSyncExternalStore
    env.ts             # reads and validates public Supabase env vars
    supabase/
      fetch.ts         # fetch with open connections, for every server-side client
      hedge.ts         # sends a stalled GET a second time (ADR 0008)
      client.ts        # Supabase client for Client Components
      server.ts        # Supabase client for Server Components / Actions / Route Handlers
      public.ts        # Supabase client without a session, for data shared by everybody ("use cache")
      admin.ts         # secret-key client (server only): create auth users after a role check
      proxy.ts         # session refresh + route protection, used by src/proxy.ts
    staff.ts           # staff roles and the new-account form check
    utils.ts           # cn() class-name helper
  proxy.ts             # Next.js proxy (formerly "middleware")
  types/database.ts    # generated Supabase types (npm run db:types)
public/                # sw.js and offline.html: the page shown without a network; festive/: music
scripts/               # admin scripts (create-user.mjs)
supabase/              # Supabase CLI config, migrations, seed; tests/ runs the migrations in PGlite (npm test)
docs/                  # requirements, architecture, deployment, plans (plan.md, database-plan.md), ADRs
```

The UI is in Vietnamese. Show money with `formatVND` / `formatCompactVND` and
dates with `formatDate` from `@/lib/format`. A status is always a dot plus a
text label (`StatusBadge`), never colour alone.

## Working with Supabase

- Use `@/lib/supabase/server` in server code and `@/lib/supabase/client` in
  Client Components. Create a new server client per request; never share one.
- To check who is signed in on the server, use `supabase.auth.getClaims()`
  (verifies the JWT) or `getUser()`. Never trust `getSession()` on the server.
- Every schema change is a migration in `supabase/migrations` (never edit the
  database by hand). After a migration, run `npm run db:types` (or
  `npm run db:types:remote` after `npm run db:push`). The CLI needs
  `SUPABASE_ACCESS_TOKEN` (exported from `.env.local`) for the hosted project.
- Every table must have row level security enabled with explicit policies.
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  may be used in browser code. A secret / service-role key must only ever be
  used in server code and must never be prefixed with `NEXT_PUBLIC_`.
- Add routes that need a signed-in user to `PROTECTED_PREFIXES` in
  `src/lib/supabase/proxy.ts`.
- Roles live in `public.profiles` (`is_manager()`, `is_staff()` in SQL). Only
  active staff may sign in to the console. Create staff accounts with the
  Admin API and `email_confirm: true` (never a confirmation email), and only
  after checking `is_manager()`. A director (FR-A09, ADR 0019) reads everything and only decides on
  purchase requests: a new write must ask `is_manager()`, never `is_staff()`. A new screen shows its
  buttons with `user.isManager`; the few other rights are in `src/lib/permissions.ts`. Self sign-ups stay `guest` with
  `requested_role` set until a manager approves them (FR-A08); never grant
  a role at sign-up.

## Next.js notes

- This is Next.js 16: `middleware.ts` is now `src/proxy.ts`, and
  `cacheComponents` is enabled. Read the docs in `node_modules/next/dist/docs/`
  before using an API you are unsure about.
- `next dev` uses threads instead of child processes (`next.config.ts`): keep it, or screens such as
  `/purchasing/[id]` fail on Windows when the server's terminal is closed.
- Prefer Server Components; add `"use client"` only where interactivity needs it.
- Use Server Actions for mutations. Slow reads such as receipt scanning go through a
  route handler with a time limit (`sendScan`, FR-F20): Server Actions run one by one.
- Screens read through `src/lib/finance/data.ts` (`"use cache: private"`), never
  `queries.ts` directly. Start independent reads with `Promise.all`. A finance
  write must call `updateTag(FINANCE_TAG)`. Never use plain `"use cache"` for
  user data. Only the finance catalogues use it, after `getCurrentUser()`; a
  write to them must call `updateTag(CATALOG_TAG)` (ADR 0008). Public data from a
  rate-limited service uses `"use cache: remote"` (exchange rates, ADR 0012).
- Wrap each part that loads in `<Suspense>` with a skeleton from
  `manager/skeletons`; link to console screens with `NavLink`. Use its
  `preload="data"` only for small screens opened all day: it runs their queries on every
  page load. Vercel and Supabase are on free plans (NFR-12, ADR 0013): CPU time is scarce.
- Call a read-only SQL function with `{ get: true }` so a stalled call is retried.
- Wrap placeholders in `Loading` (explains a long wait). Insert money records through
  `insertOnce` with the form's `request_id`; tell "no answer" from "refused" with
  `isUnanswered`. Use `useOfflineGuard` on a form with `action={...}` (ADR 0010).
- Photos of bills are not money: `outbox.ts` resends them by itself, after the record is saved. Saving never waits for one.
- Never resend a Server Action automatically, and do not enable
  `experimental.useOffline`: the manager must see what happens to money (ADR 0009, 0010). Catch a failed
  call (`useSubmit`) so the form stays. Check `serverReachable()` before a
  `router.refresh()`. Load large forms with `usePart`, not `next/dynamic`
  (its placeholder flashes, so a sheet slides in twice).

## UI

- Add shadcn/ui components with `npx shadcn@latest add <component>`.
- Use the theme tokens (`bg-background`, `text-muted-foreground`, ...) from
  `src/app/globals.css` instead of raw colours. The `brand-*` colours (sun, clay, mist, hill,
  deep) are for the logo and pictures only, never for figures or status. Titles use `font-display`
  (Fraunces); write the resort's name as `RESORT_NAME` ("Retreat Tây Ninh").
- Combine classes with `cn()` from `@/lib/utils`.
- One look for all screens (FR-M09, ADR 0023): a card is `panel`, a bar over the content `floating-bar`,
  the main button of a list on a phone `floating-button`; at most one leading card per screen has
  `data-surface="feature"`. Income is `--chart-1`, spending `--chart-2` everywhere. Check light and dark.
  Never a coloured line, bar or area along the bottom of a tile, card or cell: the owner does not want it.
- Never `window.confirm`, `alert` or `prompt` (FR-M11): `await ask({ title, text, yes, destructive })`, or `askReason`.
  Put every control of a form in a `Field`, or in `Checked` where there is no label above it: it says in Vietnamese what
  is missing. A search needs words for "nothing found".
- Phones first (NFR-11): check 320, 390 and 768 px, a phone on its side, and 1440. Give every `DataTable`
  column a `phone` place, use `pointer-coarse:` for 44 px controls, put the save button of a
  form in `FormFooter`, and keep fixed elements above `--tab-bar`. A table becomes blocks by its own width:
  style that with `stacked:` / `unstacked:`, not `md:`. One that scrolls sideways shows whole columns
  only (`MonthTable`): half a number reads as another one. `tiny:` is a 320 px phone, `short:` one on its side.
- Glass (FR-M10, ADR 0031, `src/app/glass.css`): only the bar at the bottom of a phone blurs (`glass`). Whatever else
  floats is a solid `pane`: a second blur stutters. A `panel` is clear without a blur: give it no `bg-card` of its own.
  Text on glass needs 4.5:1 with the darkest card behind it. Weak phones (`data-solid`) get a solid bar.
- Movements come from `src/app/motion.css` (`glide` with `useGlide`, `pressable`) and `useSettle` (figures that somebody
  changed). A screen, a part or a period is simply there: no fade on arrival, no transition of colours on navigation, no
  view transitions, and no `group-has-*` on something big (use `loading:` / `no-access:`). ADR 0032 says how to
  measure. Never count a figure up. A choice of a few is `switch-box` with `switch-option`.
- Nothing may jump on a phone (NFR-13): a skeleton has the shape and place of what replaces it
  (`PanelSkeleton`, `ControlSkeleton`, `TabsSkeleton`; change both together), and animate only `transform` and `opacity`.
- No sample data or screens without tables (FR-M06).
- Holiday decoration stays in `src/festive`; a theme is one folder and one entry in `registry.ts`.
  It never touches status or chart colours, covers figures, or shows on paper. The resort is in
  Tây Ninh: no sea in the pictures. Only recordings in the public domain
  or licensed (say where they are from); other songs through `videos` (official YouTube video).
- After a change to `workbook*.ts`, open an exported file in Excel (ADR 0011).

## Domain rules to respect

- No overlapping bookings for the same room.
- Check-in only for confirmed bookings, on or after the start date.
- A room must be clean before it is assigned to a new guest.
- There are no guests, services or invoices features (FR-M04): an income
  stands on its own, and the invoice tables were dropped.
- A scanned receipt (FR-F08) only fills a form; the manager saves it.
  Handwriting on the receipt wins over print (amount, payment method).
- Two models read every photo at once (FR-F28, ADR 0028) and `scan-check.ts` compares them. Never send a smaller
  photo or drop the second reading to save time; a warning that a figure may be wrong ends with `LOOK_AGAIN`.
- "CK" on a receipt is a bank transfer, "TM" is cash; only "CK" with a percentage is a discount.
- Several files picked together (FR-F10), or several receipts in one photo
  (FR-F14), are separate receipts (except FR-F22), each checked and saved on its own; never save a batch without the manager's check.
- A page of the handwritten purchase book (FR-F16) is one expense per day. A day can
  go on over several photos with one date (FR-F22): `joinDays` joins them by fixed rules,
  never the model, and never into a record that may be saved. Unclear pages stay apart.
- A receipt with several income sources (FR-F09) is one income per source,
  inserted in one statement; the parts add up to the amount paid.
- Income sources (FR-F24) are `income_categories`: managers add, rename or hide them with `saveIncomeSource`,
  never delete (then `updateTag(CATALOG_TAG)`). Look one up by name only through `src/lib/finance/sources.ts`:
  those names are fixed. A source that only pays now and then (`occasionalSources`) is no weekday average.
- An edit of an income sends the `updated_at` that was on screen and saves only over that
  version (FR-F06, `updateIncome`); expenses do not check this yet.
- Expenses need no approval (FR-E04 removed): write only `draft` ("Chưa chi") or `paid`.
- Only the resort has funds (FR-F30): what the other areas spend is paid back by the boss at the end of the month.
  Its account is "Sếp trả cuối tháng", then "Sếp đã trả" (fixed names, `src/lib/finance/boss.ts`): spending in every
  total, never a fund or a balance (`loadFundBook` leaves both out). Never set it for an income.
- No fund is below zero (FR-F31, ADR 0030): an expense that the cash cannot pay whole counts at the bank account.
  `cash-first.ts` works it out each time and nothing is stored: read entries, expenses and balances only through
  `getEntries`, `getExpenses` and `getBalances`, and name a fund with `fundOf()`.
- Profit or loss (FR-D15) is incomes less all expenses, said as "Lãi" or "Lỗ" with `result.ts`, never as a minus or
  "Chênh lệch". Pay is not in it unless it was written down: say so, and show its amount only to `readPeople`.
- The revenue target of the resort (FR-D17, `target.ts`): income less expenses, set against the pay of its people from
  `payDue()`; never income alone, a figure typed in or a percentage nobody gave. Wages written down as an expense
  count once, in the pay. Load it only with `can(role, "readPeople")`; to others it is left out.
  The answer comes first and every figure says what it is (`TargetFigures`): the boss reads it in seconds, on a phone.
- The overview has one period, in the address, for all areas and what they are divided into (FR-D16), added up in the browser
  from `departmentDays()`: a figure there follows that choice, or says that it is of now ("hiện nay"). Which days are
  read is decided by `boardWindow()` only.
- An Excel file of costs (FR-E08) becomes ordinary expenses, one per sheet and day, only after the manager has seen
  them. Never guess a day or an amount, and never drop a row without saying so (`problems`). "gà" there means
  the cost of keeping chickens ("Nuôi gà"): never link farm costs to the menu or to dishes.
- An expense or income with `items` (FR-E06, FR-F25, ADR 0006, 0024) has `amount` = their total, checked
  by the database; compute it with `src/lib/finance/items.ts`. No items = total only. Never turn an old
  description into items, and never link a sold dish to `menu_items`: a bill keeps what was charged.
  Dishes sold are added up by `sold_item_totals()`; say how much of the income they cover.
- Sold goods (FR-I15, ADR 0027): an income has at most one goods issue, written only by `set_income_stock()` through
  `sale-sync.ts`, after the income is saved; a shortage never stops the income. An item is matched by itself only on the
  same name with accents (`matchSale`); anything alike is asked, and `sale_items` keeps the answer.
- Photos of bills (FR-F26, ADR 0026) are in the owner's Google Drive, scope `drive.file`; the database keeps only whose they
  are. Show one through `/finance/receipts/<id>`, never by a Drive link. Without the `GOOGLE_` values the app says so and works.
  The browser sends a photo straight to Google (`start`, then `done`): uploads to Vercel are slow from the resort, so put
  no large body through our server.
- "Xóa" deletes incomes and expenses for good, one or many (FR-F12, ADR 0005);
  never remove the `audit_log` entry. `void_reason` marks older cancelled ones.
- Stock changes only through `post_stock_document()` and `void_stock_document()`
  (ADR 0014): never write `stock_movements` or a balance from the app. Stock is never
  negative on any day. A rule of theirs that changes needs a test in `supabase/tests`.
- Posted stock documents never change in place: "Sửa" posts a new version with `replaces`
  in one transaction (FR-I11, not for counts), "Xóa" voids; both stay under "Đã xóa".
  Items, suppliers, warehouses and categories are deleted only while unused (FR-I12).
- A photo or Excel file only fills a goods receipt (FR-I13, FR-I14). Match an item by itself
  only on the same name with accents; never guess a unit or its factor.
- An inventory write calls `updateTag(INVENTORY_TAG)`, and `FINANCE_TAG` if it touches an expense.
- A purchase request (FR-P01–P06, ADR 0015) is decided only by a manager or director, for the `version` on
  screen, and is locked once approved. It writes no expense or stock. An unknown price is
  `null` ("Chưa có giá"), never 0. A write calls `updateTag(PURCHASING_TAG)`.
- Attendance (FR-H01–H10, ADR 0016): managers write, directors read. An employee is not an account. No row = "Chưa chấm",
  never absent. Days change only through `save_attendance()`, with the `version` on screen, never in a
  closed month. A symbol's values are fixed once used. A write calls `updateTag(ATTENDANCE_TAG)`.
- Payroll (FR-H11–H20, ADR 0017): amounts are computed by `payrollOf()`, never stored. Groups of people come from `byDepartment()` (FR-H21). Rules and salaries
  hold from a month on; a closed month uses its own copy (`payroll_month()`). A missing salary or rule
  is "Chưa tính", never 0. Payroll writes no expense: say so where the overview shows it (FR-D13).
  Days off: 2 a month unless rules or the person say otherwise (`allowanceOf`). They are paid if the rules of the
  month have `days_off_paid` (from December 2026 on); more are taken off the pay by the half day. Those not taken
  are time off in the next month only (FR-H17): never money, and they do not add up over the months.
  `days_off_carried()` and `saved` of `payrollOf()` must make the same sums.
  A person has a monthly salary or a daily wage (FR-H18): the wage pays days worked only, no day off, leave or holiday,
  and "Điền ô trống" writes a day off for them, never a full day (`isPaidByDay`). A wage with `days_off` (FR-H20) is not
  that: it pays those days off and is counted like a salary, only the daily pay is fixed. Ask `row.byDay`, not `wage`.
  Who works one session a day (`half_day`, FR-H19) has a `daily_wage` for the session and half a day as a whole one
  (`shareOf`): use `row.daily` in sums, which stay in days; the screen and Excel say "buổi" (`inTurns`).
- QR menu (FR-Q01–Q15, ADR 0021): an order records dishes for the kitchen only, never income, payment or
  stock. Guests act only through `place_menu_order()`, `menu_place()` and `menu_order_status()` with the
  place's code; prices and names come from the database, never the phone. Orders change only through
  `set_menu_order_status()` and `claim_menu_order()` (managers and receptionists, `can_handle_orders()`);
  cancelling needs a reason. A dish is written in Vietnamese; other languages may be missing (`textIn`).
  A menu write calls `updateTag(MENU_TAG)`. Every guest text has every language of `languages.ts` in `i18n.ts`.
  Write a guest's numbers, prices and times with `src/lib/menu/money.ts`, never `Intl` in what the server
  renders: phones carry other number rules than Node, and the page would be drawn again (FR-Q15).
- A dish's options (FR-Q16, ADR 0022) are JSON on the dish, checked by `is_menu_options()` and `readOptions()`.
  The phone sends only `"<group>/<choice>"` ids; `menu_line_choices()` checks them and adds their prices.
  A choice adds 0 or more: the dish's price is its cheapest form. A required single group starts on its first choice.
- Fish weighing (FR-W01–W14, ADR 0025): managers write, whoever reads finance reads. Rows change only through
  `sync_fish_lot()`, `split_fish_lot()` and `merge_fish_lots()`, never in a closed lot. A box has no stored
  number: `boxViews()` counts those that have baskets. The phone chooses ids and versions, keeps a basket before
  showing it (`keep.ts`) and resends by itself: only here, never for money. `/fish/weigh` must open without a
  network: no server reads and no figures in it. A lot is no income until "Ghi khoản thu", saved under the lot's id.
  Kilos are settled whole unless `pricing.exact`; the source is `fishSource()`, never a fixed name.
- Fish farming (FR-N01–N11, ADR 0034): managers write, whoever reads finance reads. `fish_entries` is a log; fish
  alive, size, feed, FCR, cost, forecast and jobs are worked out by `cropView()` and never stored. A range or a dose
  changes only with its test and its source in [docs/fish-farming.md](docs/fish-farming.md); advice never comes from a
  model. The log writes no income or expense: say so beside its costs. A sale is a lot of the weighing book
  (`lot_id`); no sale is offered before `withdrawal.until`. A write calls `updateTag(PONDS_TAG)`.
- Open an address that a user gave only through `src/lib/purchasing/fetch-page.ts` (SSRF checks).
- What is owed to a supplier is the sum of its unpaid expenses; there is no second ledger.
- Every finance total, chart and balance comes from `finance_entries`
  through `src/lib/finance/report.ts` (ADR 0003). A day is worked out, never stored (ADR 0023).
- Staff without `readFinance` get no rows, not an error: leave finance parts out for them, never show zero;
  a whole screen shows `FinanceReadersOnly`.
- Five money books (FR-F29, ADR 0029, 0033): `resort` ("Resort": restaurant and rooms, one business with one result,
  never a profit or loss for each; `divided` in `books.ts`), `fish` (ponds: shrimp and fish),
  `garden`, `field` (rice), `poultry`. A record is of the book of its source or kind, and its account and
  department must be too (triggers). Every read of `data.ts` takes the book first; never add up two books, on no
  screen and in no text.
  What differs is in `src/lib/finance/books.ts`: screens are shared, forms and lists ask `useBook()`, never write
  `/finance/...` in them, and `BookBar` leads from one book to another. Only the resort has funds: never show a balance
  of "Tiền bán ...". What the boss pays back (`getOwed()`) is a line for each book. Stock and purchasing serve
  all areas: they take their departments from `getDepartments()`.
- A list query must read every page (`readAll` in `queries.ts`): Supabase cuts
  an answer at 1000 rows without an error.
- Compare a running period with the same number of days, and leave entries
  dated after today out of both sides.

## How to work in this repo

- Work on a branch (`feat/...`, `fix/...`, `chore/...`) and merge through a PR.
- Use Conventional Commits: `feat(booking): add check-in endpoint`.
- Add or update tests with every behaviour change.
- Follow `.editorconfig`; Markdown must pass markdownlint.
- Never commit secrets; use `.env.local` (git-ignored). Keep `.env.example` up to date.
- Record significant technical decisions as an ADR in `docs/adr`.
- Update this file and the README when commands, stack or structure change.
