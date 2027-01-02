# Architecture

> Status: draft. Stack decided in [ADR 0002](adr/0002-tech-stack.md).

## Context

ResortManagement helps resort staff manage rooms, guests, bookings, services
and billing, and lets guests view and manage their reservations.

## Users

- **Guest**: searches availability, books, views and cancels bookings.
- **Receptionist**: checks guests in and out, manages bookings and room status.
- **Housekeeping**: updates room cleaning and maintenance status.
- **Director** ("Giám đốc", FR-A09): reads everything and approves or rejects purchase
  requests; writes nothing else (ADR 0019).
- **Manager / Admin**: manages rooms, rates, services, staff accounts and
  reports; also does the accounting (income, expenses, funds) and
  stock work (receipts, issues, transfers, counts). Accountant and
  Storekeeper roles were considered and dropped (FR-A04).

## Domain modules

| Module   | Responsibility                                               |
|----------|--------------------------------------------------------------|
| Rooms    | Room types, rates, capacity, status                          |
| Guests   | Guest profiles and contact details                           |
| Bookings | Reservations, availability, check-in and check-out           |
| Auth     | Staff and guest accounts, roles and permissions              |
| Inventory | Items, warehouses, suppliers, stock documents and the stock ledger |
| Purchasing | Purchase requests and their approval                       |
| Attendance | Employee records, attendance symbols, holidays, days worked, closing a month |
| Restaurant | QR menu, dishes, tables and rooms, guest orders, kitchen tickets (ADR 0021) |
| Payroll | Fixed salaries, days off per month, overtime rates, pay worked out per month |
| Fish weighing | Fish sold to traders: lots, boxes and baskets, the money of a lot, the trader's figures (ADR 0025) |
| Expenses | Expense categories, expenses, budgets, payables              |
| Finance  | Payment methods, money accounts, income, transfers, cash book, shifts |
| Reports  | Dashboards and exports by period, payment method and category |

The plan for Inventory, Expenses, Finance and Reports is in [plan.md](plan.md).

## Key business rules

- A room cannot have two bookings with overlapping dates.
- Check-in is only possible on or after the booking start date, for a confirmed booking.
- A room must be marked clean before it can be assigned to a new guest.
- Stock on hand can never go negative; stock changes only through posted stock documents (ADR 0014).
- Goods on an income leave the stock as one goods issue that belongs to it, and come back when it is deleted.
  A shortage never stops an income: its goods are taken later (FR-I15, ADR 0027).
- A guest order records dishes for the kitchen only: no payment, income or stock. Its prices
  and names are copied from the menu when it is placed, and it changes only through the
  kitchen's status (ADR 0021).
- The number of a box of fish is its place among the boxes that have baskets, worked out and never
  stored. A closed lot takes no more weights or prices until it is opened again (ADR 0025).
- A lot of fish is not an income: its money counts once a manager records it as one.
- A pond has one crop at a time. A crop has a log of events; fish alive, size, feed, cost and reminders are worked
  out from it and never stored, and it writes no income or expense (FR-N01–N11, ADR 0034).
- Every area has a money book (FR-F29, ADR 0033): the resort (restaurant and rooms, one business), the ponds, the garden,
  the rice fields, the poultry. A record belongs to the book of its source or kind, its fund and department must be
  of the same one, and no figure adds up two of them. Only the resort has funds.
- Expenses need no approval; they are unpaid (`draft`) or `paid`.
- A purchase request is approved or rejected only by a manager, and does not change once approved (ADR 0015).
- An employee is not an account. A day without a symbol is "not marked yet", never absent.
  A closed month of attendance cannot change until a manager opens it again with a reason (ADR 0016).
- Managers may delete incomes and expenses for good; the audit log keeps the
  deleted row (ADR 0005). Posted stock documents are never erased, only
  voided with a reason.
- Only paid expenses count as spending and reduce a fund; non-cancelled
  incomes count as income. All reports read this one set of rows.
- Documents in a locked month cannot be changed.
- Transfers between money accounts are neither income nor expense.
- Income sources are a list that managers keep (FR-F24). A source is hidden, never deleted, so
  what was recorded keeps it.

## High-level design

- **Next.js app** (`src/app`): Server Components render pages and read data
  from Supabase on the server; Server Actions handle mutations; Client
  Components are used only for interactive UI.
- **Manager console** (`src/app/(manager)`): one layout with a sidebar and
  the signed-in user (streamed behind `<Suspense>`, as Cache Components
  requires); the navigation lives in `src/lib/navigation.ts`. A module
  gets its screens once its tables exist; there is no sample data (FR-M06).
  One frame serves every size (FR-M09, ADR 0023): `CommandMenu` ("Tìm nhanh", Ctrl K)
  finds screens and actions in the browser, `?new=1` in an address opens the form of a new
  record (`useNewParam`), and `appearance.ts` sets the light or dark appearance and the folded
  menu on `<html>` before the first paint, from `localStorage`. The look of glass is in `src/app/glass.css`
  and all movements are in `src/app/motion.css` (FR-M10, ADR 0031). A tapped link is marked before its screen comes
  (`useChosen`), the phone's menu is ready before it is opened (`ReadySheet`), and what is not on screen follows
  when the device is idle (`useWhenIdle`, ADR 0032).
  Questions go through `ask()` to one `AskHost` in the layout, and `Field` / `Checked` turn what the browser finds missing
  into a message under the field (FR-M11). Next keeps screens that were left in the page, hidden, with a dialog that was open
  on them: whether one is in sight is asked with `dialogOpen()`, never with a selector.
- **Overview** (FR-D01 to FR-D04, FR-D11, FR-D13 to FR-D16): `src/components/dashboard`. The period
  is in the address (`readRange()`, as in the report). `loadFinanceOverview()` reads the `finance_entries` of the days that
  `boardWindow()` names once for each money book: the last six months, or those around an older period. `ResultBoard` turns them into one row
  per department and day (`departmentDays()` in `department-book.ts`) and sends those along. `Board` runs in the
  browser: `boardPeriods()` (`board.ts`) and `departmentsIn()` add up any period of them, and an area is always the sum
  of its departments. `useBoardPeriod()` shows a choice at once when its days came along and lets the server follow,
  which the other cards wait for; an older one is announced in `BoardPeriodBar` with the old figures greyed. Without a
  network only the address changes. `PeriodControl` and `PeriodForm` are shared with the report. `AreaTiles` has the five
  areas; the cards below show the area that was tapped. Things bought are named for this month and the last one, or from
  the month of an older period on (`namedFrom()`), to keep the page small. "Cần xử lý" and the funds are of now.
  `src/lib/dashboard.ts` words the lines of "Cần xử lý" and picks the shortcuts of a role. Each
  line has its own `<Suspense>` of a fixed height. Who may not read finance (`readFinance`) gets
  no finance parts: the database would answer with no rows, which reads as zero. Whole screens show
  `FinanceReadersOnly` or `NoAccess` (`manager/no-access.tsx`) for the same reason.
  The pay of the month (`payroll-card.tsx`) takes its words and amounts from `payGlance()` in
  `src/lib/attendance/pay-glance.ts`, which uses `payrollOf()` like the payroll screen. It is the last card, so
  that nothing moves for staff who may not read pay.
  `MonthResult` under the departments has the month after the pay. What the boss has to pay back (`getOwed()`) is a line
  of "Cần xử lý" (`owed-months.tsx`). A link with `?department=` or `?source=` sets the filter of a list (`useOnceParam`).
- **Finance** (`src/lib/finance`, ADR 0003): `queries.ts` reads with the
  user's session, `forms.ts` validates the forms, `report.ts` aggregates
  `finance_entries` for every chart and total, `errors.ts` turns database
  errors into Vietnamese. All writes are Server Actions in
  `src/app/(manager)/finance/actions.ts`; business rules are enforced again
  by constraints and triggers in the `finance_core` migration.
  Finance lists pick a month with `?month=YYYY-MM` and put their rows under one heading
  per day (`useDayGroups`, `day-groups.ts`, FR-F23).
- **Income sources** (FR-F24): rows of `income_categories`, written only by `saveIncomeSource`
  (add, rename, hide, bring back; an existing name gives that source). `SourceSelect` adds one from
  within the income form, `IncomeSources` shows the whole list. `sources.ts` has the three names
  that code looks up, which cannot be renamed, and the farm's sources that are offered.
- **Money books** (FR-F29, ADR 0029, 0033): `books.ts` says what differs between the resort's screens under
  `/finance` and those of the farm under `/fish/money`, `/garden`, `/field` and `/poultry`; all are the same
  components (`incomes-screen.tsx`, `expenses-screen.tsx`, `report/report-screen.tsx`,
  `report/sheet-screen.tsx`, `export-report.ts`). Every read takes the book as its first argument; client
  components ask `useBook()`, which the layout of each area sets (`InBook`) together with `BookBar`, the switch
  between the areas. Farm areas have no funds and mostly no departments to compare: `books.ts` has a flag for
  each, and the report, the paper and the Excel file leave those parts out. An Excel file of costs may hold
  several areas: `importContext` gives the departments and kinds of all of them.
- **Finance report** (FR-D05 to FR-D10, ADR 0023): `range.ts` reads the period, the
  comparison and the part from the URL (`?date=`, `?week=`, `?month=`, `?quarter=`, `?year=`, `?from=&to=`,
  `&compare=`, `&view=`); `report-data.ts` works out every figure from one read of
  `finance_entries`, for the screen and for the Excel file (`workbook.ts`,
  ADR 0011, served by `finance/reports/export/route.ts` for any period picked in
  `export-dialog.tsx`). `queries.ts` reads page by page,
  because Supabase returns at most 1000 rows per request. The four parts come together and
  are shown one at a time (`ReportSection`). `day-book.ts` adds up days, for the calendar, the
  ledger and the sheet of one day; `DayBookProvider` keeps the open day in the address
  (`&day=`) without asking the server, and any part opens a day with `useDayOpener`.
  `analysis.ts` has the flow of money, costs against income, what each source sold
  (`soldBySource`), the prices of items bought and which sources only pay now and then
  (`occasionalSources`); `insights.ts` words what stands out.
- **Revenue target** (FR-D17, the resort only: `target` in `BOOKS`): `payDue()` in `src/lib/attendance/pay-due.ts`
  says what the people of an area have to be paid for a month, from `payrollOf()`, or what is expected before the
  month is over. `target.ts` sets what is left of the income after the expenses against it for the card and the paper
  (both show `TargetFigures`) and the Excel file (`workbook-target.ts`). `loadTarget()` reads the months at once (`getSheets()`) and is called
  only for who may read the pay; nothing is stored.
- **A day or a week on paper** (FR-D12): `period-sheet.ts` puts together the funds (`funds.ts`: the balance now
  minus what was written down after the period), the entries under their funds and the stock. `periodStock()`
  works out what was left on every evening from `stock_report()` and the movements of the period (without
  voided documents and transfers), so the last evening is always the balance of the stock itself;
  `period-sheet-data.ts` reads for it. `/finance/reports/sheet` shows it for the screen and for A4
  (`PeriodPaper`), `workbook-day.ts` writes the same parts into the Excel file. A report of one day lists
  its entries where a longer one has its days (`OneDay`).
- **Photos of bills** (FR-F26, ADR 0026): `src/lib/receipts/outbox.ts` keeps the pictures of a saved record on
  the phone. `/finance/receipts/start` gives it an address on Drive, it sends the picture there by itself, and
  `/finance/receipts/done` checks what arrived and writes its rows in `receipt_files` and `receipt_links`
  (`store.ts`, with `src/lib/drive/drive.ts`). A browser that cannot reach Google posts the picture to
  `/finance/receipts` instead.
  `/finance/receipts/<id>` streams a picture back, `/finance/bill/<record>` is the page that reports and Excel
  files link to. `usePictures` gives a list its badge, menu entry and dialog; `PictureOutbox` in the header
  says what still waits. Google is called with plain `fetch`, without a library.
- **Goods sold** (FR-I15, ADR 0027): `src/lib/inventory/sales.ts` matches the lines of an income with items
  (`planSale`), for the form (`SaleStockPanel`) and on the server; `sale-sync.ts` sends the result to
  `set_income_stock()` after an income was saved. `sale_items` remembers the choices.
- **Inventory** (FR-I01 to FR-I10, ADR 0014): the rules live in the database
  functions `post_stock_document()` and `void_stock_document()`; the movements
  they write are the only source of stock and value. `src/lib/inventory`:
  `queries.ts` reads, `data.ts` caches (`INVENTORY_TAG`), `forms.ts` checks the
  forms, `stock.ts` works out levels, expiry and units, `document-draft.ts` is a
  document while it is filled in, `report.ts` and `workbook.ts` make the report.
  `useDocumentEditor` opens the one form for all four kinds of document from any
  screen, loaded on demand. The stock card is read when it is opened.
  Editing posts a new version that `replaces` the old one, in one transaction
  (FR-I11). `receipt-scan.ts` turns a receipt read by the expense scanner into
  lines of a goods receipt (FR-I13). `import.ts` checks an Excel file in the
  browser, read with `read-excel-file`; `import-template.ts` writes its template (FR-I14).
- **Purchase requests** (FR-P01 to FR-P06, ADR 0015): `purchase_requests` and its
  trigger keep the rules (who decides, total, `version`). `src/lib/purchasing`:
  `paste.ts` reads pasted text in the browser; `link-client.ts` asks
  `/purchasing/links`, where `fetch-page.ts` opens a product page safely and
  `product-page.ts` finds name, price and picture; `forms.ts` checks a request on
  both sides; `draft.ts` is a request while it is typed; `workbook.ts` makes the
  Excel file. Screens read through `data.ts` (`PURCHASING_TAG`).
  `RequestAlerts` in the console header tells the director what waits (FR-P07) and managers what was approved (FR-P08, ADR 0020): an
  open screen asks `/purchasing/alerts` every minute, `seen.ts` remembers per
  browser what was shown.
- **Phones** (NFR-11, FR-M05): `DataTable` turns rows into blocks where the table itself is
  narrower than 56rem (`stacked:`), each column with its `phone` place; `MobileTabBar` is the
  floating bar with the four screens a role opens most, and opens the board of all screens;
  `Sheet` fills the width and `Dialog` rises from the bottom; charts are read with `useScrub`
  and show their figures above the plot. The markup is the same on every device.
- **Reading data** (NFR-08, ADR 0007): screens call `getCurrentUser()`
  (`src/lib/auth.ts`) and `src/lib/finance/data.ts`, which wrap the queries in
  `"use cache: private"`. Writes refresh them with `updateTag(FINANCE_TAG)`.
  Each part of a screen has its own `<Suspense>` with a skeleton, and starts its
  reads together. The browser keeps a screen for five minutes (`SCREEN_LIFE`); one older than a
  minute opens at once and is loaded again behind its figures (`freshness.ts`, `Arrivals`, ADR 0032).
  Server-side clients share open connections (`supabase/fetch.ts`).
  The finance catalogues are one server copy for all staff, stalled reads are
  sent twice (ADR 0008). To stay within the free plans only incomes and expenses
  load ahead; other links load when pointed at (NFR-12, ADR 0013).
- **Exchange rates** (FR-F21, ADR 0012): `src/lib/exchange/data.ts` reads
  Vietcombank, else ExchangeRate-API, into one copy shared by all server
  instances (`"use cache: remote"`, 5 minutes); `rates.ts` checks the answers and
  converts. An open screen reads that copy every two minutes from the public,
  CDN-cached `/api/exchange-rates`. Rates are never stored; money records stay in VND.
- **Open screens** (NFR-09, ADR 0009): `LiveStatus` in the console header refreshes
  the screen when the user or the network comes back or a kept screen is old, and shows a lost network.
  Saves are never sent again automatically, as that could record money twice.
- **Slow networks** (NFR-10, ADR 0010): reads give up after 10 s (`supabase/hedge.ts`),
  `Loading` explains a long wait, `useDraft` keeps a new record until it is
  saved, and its `request_id` becomes the record's id, so `insertOnce` cannot
  record it twice. `public/sw.js` only shows `offline.html` for a failed page load.
- **Lists and forms**: `RecordEditor` is the shared side sheet with scanning;
  `IncomeEditor` and `ExpenseEditor` add their form and are loaded on demand.
- **Receipt scanning** (FR-F08): `ScanReceipt` (client) shrinks a photo to
  2000 px JPEG and `sendScan` has it, or a PDF, read by the route
  `/finance/scan` (manager only, 4 MB). It is a route
  and not a Server Action because Next.js runs Server Actions one after
  another and they cannot be given up on (FR-F20). Limits: 10 s for turning a
  photo, 42 s for reading, 55 s in the browser, 60 s `maxDuration`.
  `scan-reader.ts` (server only) asks Gemini (`gemini-3.1-flash-lite` for
  expenses, `gemini-3.5-flash-lite` for incomes, or `GEMINI_MODEL`; Interactions API with `store: false`, ADR 0004; structured
  JSON output whose enums are the active catalogue names) to read it;
  `scan.ts` checks every value (real date, amount range, names mapped to
  catalogue ids, lines against the total) and returns form defaults. The
  form is re-mounted with them; nothing is saved until the manager saves.
  Handwriting wins over print (amount paid, payment method); `scan.ts` adds
  a handwritten discount as a line and warns with the notes and both totals.
  Reading stores nothing: the photo is kept only with a record that was saved (FR-F26). Needs
  `GEMINI_API_KEY` on the server.
- **The way of a photo to be read** (FR-F28, ADR 0028): opening the camera asks `/finance/scan/start` for an
  address on Drive (`prepareScan`), the browser puts the photo there unchanged, and `/finance/scan` gets only
  its id. `scan-drive.ts` takes files with the mark `use: scan` only, deletes them after reading, and
  sweeps those left behind for an hour. When any of this fails, `sendScan` posts the photo itself.
- **Two readings** (FR-F28, ADR 0028): `readReceipts` asks both models at once and gives both answers. The
  first one waits for the other, 3 s when `provesItself()` holds and 9 s when not. `scan-check.ts` picks
  the better reading and adds a warning for each difference.
- **Saving Gemini quota** (FR-F13, ADR 0004): `scan-reader.ts` returns `stop`
  for a limit, overload or bad key, and the queue then sends nothing more. A group answer that does not match the files
  is read again one by one. The browser remembers results per file until reload.
- **Fast, accurate reading** (FR-F19, ADR 0004): `scan-upright.ts` shows the
  model four small copies of each photo, asks which one is upright and turns the
  photo with `sharp`; if that fails the photo is read as it is. Expense lines come back as short strings
  ("Giá hẹ|2|kg|14000|28000") that `scan.ts` parses. A single photo is
  read while its direction is asked, and again only when it had to be turned. When a model refuses or
  is silent, the other one's reading is used. `gemini.ts` makes the calls.
- **Restaurant bills** (FR-F11, FR-F25): `scan.ts` words the description of a scanned
  restaurant income itself (fixed text, guest and number), so it does not depend on the
  model's summary. The lines become its items: the model copies quantity, unit price and
  amount of each line apart, and `scan.ts` checks that they agree. Free dishes stay. The form
  then puts accents right (`withKnownNames`): only for a dish known at the same price.
- **Room charges** (FR-F15): the model copies the room from the "Bàn" line and
  `scan.ts` puts it first in the description of the room income only.
- **Several receipts at once** (FR-F10): `useScanQueue` (client) keeps the
  picked files and calls `sendScan` with up to
  `SCAN_GROUP` (3) photos that fit 4 MB together, one request after another,
  so a save never waits for more than one. A PDF goes alone. The form is re-mounted for
  each receipt in turn; the queue lives only in the open sheet.
- **Items bought and sold** (FR-E06, FR-F17, FR-F25, ADR 0006, ADR 0024): `scan.ts` turns
  the lines into `LineItem`s for the form. They are stored in `expenses.items` and
  `incomes.items` (JSON); a check constraint keeps `amount` equal to their total.
  `items.ts` has the math and the checks, `amount-draft.ts` the list or total while a form is
  filled in, `items-editor.tsx` the fields of both forms. `sales.ts` offers names with their
  prices, from `getDishes()` and the incomes of the month, and words the description of a sale.
  The report asks `sold_item_totals()` for sums; only a short period and the Excel file read
  every line.
- **Expenses from Excel** (FR-E08): `expense-import.ts` works on plain rows, so the browser reads
  the file and nothing of it is uploaded. `readExpenseBook()` finds the table of every sheet by its headings;
  `planExpenses()` makes a day of a sheet one expense, leaves out the lines that the department has on that day
  with the same name, quantity and amount, and points at other entries of that day with the same amount and a word in common.
  `importExpenses()` checks every expense like the form does, adds missing departments and the category, and
  inserts all of them in one statement under ids from the file's request id: a second try records nothing twice.
- **Cash first, then the bank** (FR-F31, ADR 0030): `cash-first.ts` goes through the cash entries since the books began
  and gives the expenses that the bank paid because the cash was short. `getEntries`, `getExpenses` and
  `getBalances` apply it, and screens read only through them. Nothing of it is stored.
- **Profit or loss** (FR-D15): `result.ts` has the words. `BOOKS[book].divided` says what an area is divided into:
  `"items"` is one business with one result, shown by source and kind of expense (the resort); `"departments"` gives each
  a result of its own (chickens and ducks), with `resultsByDepartment()` for the overview, the report, the paper and
  Excel; `null` is not divided. A result counts every expense, also what the boss pays back. Pay is in it only when somebody wrote it down as "Lương & bảo hiểm".
- **Paid back by the boss** (FR-F30): only the resort has funds. A paid expense must name an account, so two rows of
  `money_accounts` (kind `clearing`) stand for what is no fund: "Sếp trả cuối tháng" and "Sếp đã trả". The server
  adds them when they are first needed; `boss.ts` knows them by name, and `BOOKS[book].funds` says which area
  uses the funds. `loadFundBook()` leaves them out, so no balance, tile or total of the funds contains them, while
  `finance_entries` has the expenses like all others. `settleMonth()` moves a month from the first to the second in one
  statement, if its total is the one on screen. In the report of a day or a week, the days and balances are those of
  the funds; `besideFunds()` is the rest, by department.
- **Handwritten purchase book** (FR-F16): for expenses, the instructions ask for
  one receipt per day on the page, so each day becomes its own expense through
  the same path as several receipts in one photo.
- **A day on several pages** (FR-F22): photos can be read in different requests,
  so the model never joins pages. It reports per page where the date is
  (`date_place`) and the total line as written (`total_note`). `scan.ts` drops
  a date on the right of the items: it is on the next sheet, and only says that
  this page is older. `scan-pages.ts` (`joinDays`) then finds the day of a page
  without a date, in this order: the pages add up to the written total; the date
  in the total line; the only day there is; the page before it, if the dates
  ascend. Otherwise it stays apart with a warning. `useScanQueue` shows a day
  only after all photos are read, and takes it out of the form with its
  corrections when more are picked, unless it was sent to be saved.
- **Several receipts in one photo** (FR-F14): the model returns a flat list of
  receipts, each with the number of its file; `scan-reader.ts` groups them by
  file and refuses an answer that leaves a file out. The queue replaces the
  file's item with one item per receipt. A receipt that failed next to readable
  ones has no "Đọc lại", because that would repeat the others.
- **Split incomes** (FR-F09): for an income the model also labels each line
  with an income source. `scan.ts` groups the lines into `parts` only when
  they add up to the amount paid, each with its items; `IncomeParts` edits them, and `saveIncome`
  inserts them in one statement (all or nothing). The incomes are not linked
  in the database; they share the receipt number in the description.
- **Attendance** (FR-H01 to FR-H10, ADR 0016): `useMarks` holds the unsaved changes of
  a month with undo and a copy in `sessionStorage`; the day list, the grid and the phone
  calendar all write to it. `saveMarks` sends them to `save_attendance()` with the
  version of each day. `days.ts` reads and writes "X+2" and has the totals, also for the
  Excel file and the printed form. Reads use `ATTENDANCE_TAG`.
- **Payroll** (FR-H11 to FR-H15, ADR 0017): `payroll_month()` gives the rules and salaries
  that hold in a month, for a closed one those of its closing. `payrollOf()` in
  `payroll.ts` works out the pay from them and the marked days, for the screen and the Excel
  file. Amounts are never stored. The days off that the month before left (FR-H17) come with
  the rules, from `days_off_carried()`.
  A person has a monthly salary or a daily wage (FR-H18); the wage pays only the days worked,
  or also as many days off as `days_off` says beside it (FR-H20).
  With `half_day` the wage is for a session, one a day (FR-H19).
- **Holiday themes** (FR-M07, ADR 0018): `src/festive`. A script in `<head>` sets
  `data-festive` on `<html>` before the first paint, from the date and the user's
  choice; the theme's CSS changes the colour tokens and reserves the room for its
  pictures. The art is loaded only while the theme is on and fills the places in
  `festive-parts.tsx`. Music is public domain MP3 files in
  `public/festive`, played only after a tap.
- **QR menu** (FR-Q01–Q18, ADR 0021, ADR 0022): the guest page `/m/<code>` is outside the console and the
  proxy. The menu and the place are one shared cached copy (`"use cache"`, `MENU_TAG`) read with
  the publishable key; the phone sends its order straight to `place_menu_order()`, which checks
  the code, prices and limits. The guest's list (`guest-menu.tsx`) groups and searches dishes in
  the browser (`search.ts`); prices are written by `money.ts` with fixed rules, so the server and
  every phone render the same text and React never redraws the page. The kitchen screen
  (`/orders`) follows `menu_orders` through Supabase Realtime (`use-live-orders.ts`): it counts as live only once
  Realtime confirms that it follows the table, asks every 4 s until then and every 20 s after. It prints on a
  Bluetooth printer from
  the browser (Web Bluetooth, ESC/POS, `src/lib/menu/printer.ts`). Dish photos are in the
  public Storage bucket `menu-images` in three sizes. Each dish carries its own options as
  JSON (`menu_items.options`, `src/lib/menu/options.ts`); the cart keeps the ids of the choices
  and `place_menu_order()` prices them through `menu_line_choices()` (ADR 0022). The guest's past
  orders come from `menu_order_status()`, which returns their lines (FR-Q17). Every sheet and the
  search are a step in the browser's history (`useBackLayers`), so "Back" closes them one by one before it leaves the page.
- **Fish weighing** (FR-W01 to FR-W14, ADR 0025): `src/lib/fish`. The phone at the pond has no reliable
  network, so the book lives in the browser first. `store.ts` holds an open lot, `keep.ts` writes every
  unsent basket to `localStorage` as an item of its own before the screen shows it, and `send.ts` calls
  `sync_fish_lot()` straight from the browser: it takes the changes, each of which may arrive twice or
  late, and answers with what others changed since the last call. The same call every 10 seconds keeps a
  second phone up to date. `boxes.ts` works out the numbers of the boxes and where the next basket goes,
  `rearrange.ts` merges, splits and divides them, `money.ts` has the money and `compare.ts` the trader's
  figures. The weighing page (`/fish/weigh`) is outside the console's layout and holds no figures, so
  that the service worker can open the copy kept by `shell.ts` without a network. The income of a lot
  is saved under the id of the lot, and a trigger ties the two.
- **Fish farming** (FR-N01 to FR-N11, ADR 0034): `src/lib/ponds`. Three tables: `fish_ponds`, `fish_crops` and
  `fish_entries`, the log. `fish_crop_board()` adds up a crop in the database, for one or for all of them. From that
  `crop.ts` works out where the crop stands and where it leads (`growth.ts` has the size on a day, `feeding.ts` the
  feed), `water.ts` judges readings and gives doses, `steps.ts` has the preparation, `tasks.ts` what is to be done
  today, and `view.ts` puts it all together on the server, so screens only show. The ranges and doses have their
  sources in [fish-farming.md](fish-farming.md). Entries are saved with Server Actions, unlike baskets: a sale is
  tied to its lot of the weighing book by `lot_id`, which gives its kilos and money.
- **Proxy** (`src/proxy.ts`): refreshes the Supabase auth session on each
  request and redirects signed-out users away from protected routes.
- **Supabase**: PostgreSQL holds all data, with row level security on every
  table. Supabase Auth manages users; each user's role (guest, receptionist,
  housekeeping, manager, director) is stored in `profiles`, created by a trigger on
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
and transfers exist), stock from `stock_movements`, the kilos of a box from its baskets. Overlapping
bookings are prevented by an exclusion constraint on `booking_rooms`. The
final model is defined by the migrations in `supabase/migrations`.
