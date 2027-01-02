# Changelog

All notable changes to ResortManagement are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- A revenue target in the report of the resort (FR-D17): what is left of the income after all that was spent, against
  what its people have to be paid, for a day, a week, a month or longer, on screen, on paper and in Excel. It says how
  much is over or short and, while the month runs, by how much every day to come has to bring in more than it costs. The Excel file has a sheet with everybody's pay and how each day came closer.
  Managers and the director see it.
- Questions in the look of the app (FR-M11): deleting, cancelling and closing without saving are asked about in a dialog
  that says what happens, with the safe answer chosen first. The browser's box, which some apps leave out, is gone.
  Cancelling a guest's order offers the usual reasons with one tap (FR-Q09).
- What is missing in a form is said in Vietnamese under every such field (FR-M11), and the first one comes into view. It
  was one bubble of the browser before, in the language of the phone.
- "Back" on a guest's phone closes the open dish, cart, order or search instead of leaving the menu (FR-Q15).
- A daily wage with paid days off (FR-H20): in "Mức lương", "Ngày" can have a number of days off that are paid. Such a
  person gets the same amount for every day in a short and in a long month, and the days off within the number too.
- "Nuôi cá" (FR-N01–N11): a crop of tilapia from the empty pond to the sale, made for acid soil. "Việc hôm nay" says
  what every pond needs, with the kilos of lime and feed for that pond; readings of the water are judged while they
  are typed in and come with what to do; a sample tells the size of the fish, the day they can be sold and the
  profit to expect. Costs, the cost of a kilo and the lessons of every crop stay, and the log prints as the
  resort's own form "Nhật ký nuôi". The overview says what waits at the ponds.
- A money book for every area (FR-F29): the restaurant with the rooms, the ponds (shrimp and fish), the garden, the
  rice fields, and the chickens and ducks each have their own report, incomes, expenses and profit or loss, and nothing
  adds them up any more. "Thu chi vườn", "Thu chi ruộng" and "Thu chi gà vịt" are new in the menu, "Thu chi cá" is
  "Thu chi tôm, cá" now, and a switch leads from one book to the same screen of another. What the farm had spent so
  far moved there; "Ruộng" starts empty, with "Bán lúa" and the usual kinds of expenses.
- A clear and smooth look (FR-M10): a softly lit ground, cards that let it through, and a bar of glass at the bottom
  of a phone. The mark of a choice glides to the new one, forms open and close with a short movement, and a sheet at
  the bottom of a phone can be pulled down with a finger. Weak phones and devices set to less transparency or motion
  get a solid, still version.
- One switch for the whole overview (FR-D16): "Ngày", "Tuần" or "Tháng", and a tap on a column for one of the days,
  weeks or months before. Income, expenses and profit or loss of the resort and of every department follow at once.
  A department opens to its days and leads to its own incomes and expenses in the lists.
- Profit or loss beside income and expenses (FR-D15), in words: "Lãi" or "Lỗ" on the overview, in the report and
  its days, on the paper of a day or a week and in Excel. "Lãi lỗ theo bộ phận" shows what each department
  brought in, spent and is left with. The overview also says what is left of the month after the pay, for those
  who may read pay.
- No fund is below zero any more (FR-F31): when the cash cannot pay an expense, the bank account pays it by itself.
  The expense is marked "(thay tiền mặt)" in the lists, the report and Excel, and a note gives their sum.
- What the boss pays back at the end of the month (FR-F30). Only the restaurant has funds, so an expense of the garden,
  the ponds, the chickens or the ducks names "Sếp trả cuối tháng" instead of a fund and changes no balance. The
  overview says how much that is for every department, and "Sếp đã trả" marks a month. "Đổi quỹ" in the list of
  expenses changes the fund of several expenses at once.
- Expenses from an Excel file (FR-E08), for departments that write down their costs by hand: "Nhập từ Excel" in the
  list of expenses. Every sheet is a department and every day one expense with its items. All of it is shown
  before it is saved, and what is in the books already is left out, so the same file can be sent again when it is longer.
- What every department brought in and spent this month on the overview (FR-D14), which opens to its days and what was
  bought.
- The pay of the month on the overview (FR-D13), for managers and the director: the total, the attendance behind
  it, the month before, and each department, which opens to its people with their days and pay. It is
  worked out from attendance, so it always says the same as "Bảng lương".
- Pay by the day (FR-H18): somebody can have a wage for each day worked instead of a monthly salary, half
  of it for half a day. "Mức lương" (before "Lương cứng") asks for each person which of the two it is.
- Days off that were not taken are time off in lieu in the next month, "Nghỉ bù" (FR-H17): who works 29 days out of 30
  has the whole salary and one more day to take. The payroll, its Excel file and the day list of the attendance show
  them. They do not add up over the months, and they replace the extra pay for unused days off.
- Pay by the session (FR-H19): "Buổi" in "Mức lương" is for who works one session a day. Each session worked is paid
  at the amount for it, and the payroll and its Excel file count sessions instead of half days.
- "Thu chi cá" (FR-F29): the fish ponds have a money book of their own, with a report (on paper and in Excel too),
  incomes and expenses. Nothing of it is in the figures of the resort. It has no funds: an expense says who pays,
  the boss at the end of the month or the money of the fish. "Ghi khoản thu" of a lot that was weighed writes into
  this book, and the overview has a line for it under the departments.
- Reports by day and by week (FR-D12): the balance of every fund before and after, every income and
  expense under its fund, and the stock. A day lists every dish with its quantity, price and amount, and says
  of every item in the stock what came and went, why, and what is left, in packs too. A week shows what was
  left on every evening, and the totals of every day. On screen, on a sheet of A4 or as PDF, and as an
  Excel file.
- Photos of bills are kept (FR-F26), in the owner's Google Drive. The photo that filled in a form stays
  with the income, expense or goods receipt; more can be added later, by camera or as PDF. "Xem hóa đơn"
  opens them from the lists, the report and the Excel file. Without a network they wait on the phone and
  are sent by themselves. They go straight from the phone to Google, which takes a few seconds.
- Every receipt is read twice, by two models at the same time, and the readings are compared (FR-F28). A
  date, an amount, a line or a way of paying that they read differently is shown with both values.
- A record saved with a date of another month says where to find it (FR-F27). Before, an old invoice seemed
  to be lost, because the list shows the month of now.
- Goods that are sold leave the stock by themselves (FR-I15): the drinks on a bill become a goods issue
  when the income is saved. The form shows what will leave and asks once about names that it does not
  know. Changing or deleting the income puts the stock right again. "Món trừ kho" in the list of incomes
  keeps the choices.
- "Sổ cân cá" (FR-W01–W14): weighing the fish that a trader buys, basket by basket, on a phone at the
  pond. The number of boxes goes up and down by itself: a box is full after 25 baskets (or at a number
  of kilos) and followed by the next one, an emptied box disappears, and a basket taken back lowers
  the number again. It works without a network and sends what it kept when the signal is back;
  nothing is recorded twice.
- Each lot has its money (price per grade, small fish as a share or in kilos, one sum for all, empty
  baskets and shrinkage taken off, whole kilos as traders settle, deposit and costs), the trader's
  figures beside each box with the likely reason of a difference, a check of the trader's scale, a
  message for Zalo, a slip to print and "Ghi khoản thu", which first points at an income of the same
  sum that was written down by hand.
- Boxes can be merged, split at a basket or divided again for a whole lot; every change can be undone.
  The weighings of the earlier app were moved over.
- Incomes list what was sold, each dish with quantity, unit price and amount (FR-F25), as expenses
  list what was bought. Names, units and prices are offered while typing, from the menu and earlier
  incomes. A photo of a restaurant bill fills every line; several bills in one photo are still
  one income each. The list of incomes opens the prices and finds an income by a dish.
- "Món đã bán" in the report (FR-F25, FR-D10): the dishes that brought in most and those sold most
  often, for each source, against the period before, with the discounts given. The Excel file has
  every dish sold with its price, and their totals per source.
- More sources of income (FR-F24): managers add their own, such as "Bán lúa", "Bán cá" and "Bán tôm",
  while writing down an income, from the list of incomes or from "Tìm nhanh", and rename or hide them.
  Receipts for farm produce are read into the right source.
- The report follows every source (FR-D05, FR-D10): "Tiền từ đâu, đi đâu" starts with the sources, and
  "Từng nguồn thu trong 12 tháng" shows which month brought what, so harvests stand out.
- A page for an address that does not exist, in Vietnamese, with the way back (FR-M09).
- A day book in "Báo cáo thu chi" (FR-D09): the new part "Theo ngày" puts everything taken in and
  paid out on one day together. A calendar of the month shows income, expenses or the difference of
  each day, one line per day has the running total, and a tap opens the day with its sources,
  categories, entries, suppliers and items, what is not paid yet, and arrows to the days around it.
- A deeper analysis in the report (FR-D10), the new part "Phân tích": where the income went down to
  what is left, costs against income (food against the restaurant, salaries, energy), who was paid,
  the items that cost most and whose price changed, and what each weekday brings in. The report also
  points out a day that spent far more than the others and days without any income.
- "Phân tích sâu" in the Excel file of the report (FR-D08): costs against income, income per weekday and
  the price of every item against the period compared with. Suppliers are compared too.
- Incomes and expenses stand under one heading per day with the total of the day (FR-F23). Days
  open and close, the two latest are open.
- The overview opens with today, or yesterday until something is written down, against an average
  day, with the last 7 days (FR-D11); "Cần xử lý" lists in one card what waits: requests, unpaid
  expenses, stock, guest orders and attendance; four buttons lead to what each role does most.
- "Tìm nhanh" (FR-M09): Ctrl K, or the search field at the top, opens any screen or starts a new
  record, typed without accents.
- A light, a dark and an automatic appearance, in the menu of the account (FR-M09).

- Each dish has its own options (FR-Q16): managers set groups such as size, spice level, ice,
  sugar or extras on a dish, required or optional, one or several, with a price for a choice, or
  copy them from another dish. Guests see only the dish's options and the price follows them; the
  kitchen screen and the ticket print them in Vietnamese. The restaurant's menu starts with
  fitting free options.
- Guests see again what they ordered (FR-Q17): each order of today opens with its progress,
  dishes, choices, notes and total, with the total so far and "Order these again".
- A search box on the guest menu (FR-Q15): a guest finds a dish typed without accents,
  in their language, in Vietnamese or in English; "ga" finds "Gà".
- A QR menu for guests (FR-Q01–Q14): every table and room has a code; guests scan it, read the
  menu with pictures in 20 languages, see prices in VND and about in their own currency at the
  current rate, and send orders from their own phones, with a name if they like. They see what
  happened to their orders. Several people at a table or in a room order at the same time.
- "Nhà hàng" in the console: the kitchen screen ("Đơn gọi món") shows new orders with a sound and
  prints them by itself on a Bluetooth receipt printer, or through the browser; dishes can be
  marked sold out and ordering paused. "Thực đơn" edits dishes and categories with photos and
  translations by Gemini; "Bàn, phòng & mã QR" adds places and prints their QR cards.
- Scanning a QR code opens the menu with a choice of 20 languages, the phone's own first;
  the choice is remembered and the next visit opens straight in it (FR-Q04).
- The restaurant's printed menu is in the system (FR-Q14): 14 categories and 81 dishes and drinks,
  each named in 20 languages, ready for pictures.
- New Year and Tết themes (FR-M07), also on the guest menu with a greeting in the guest's language.

- The pay of a person opens into steps the director can follow (FR-H16): a sentence with the
  result, the days of each symbol, the days off allowed, taken and over, and the pay for
  work and overtime.

- The resort's own look (FR-M08): a Retreat Tây Ninh logo with núi Bà Đen, the sun and a
  sugar palm, also as the browser icon; warm ivory and forest green colours; titles in a
  serif face; a landscape of Tây Ninh on the home and sign-in pages and under the menu. Scroll bars are
  thin and rounded, without arrows. The open screen in the menu is marked with a bar, and the home page lists every part of the console.

- The director is told about new purchase requests (FR-P07): a bell with the number waiting on
  every screen, a card with "Xem và duyệt" for a new one, a panel with all of them, and
  "Xem đề xuất tiếp theo" after a decision.
- Managers are told in the same way when a purchase request is approved (FR-P08).
- New role "Giám đốc" (FR-A09): sees every screen and approves or rejects purchase
  requests, and can change nothing else. Managers create the account under "Tài khoản".
- An account can have a sign-in name instead of an email (FR-A10).
- Holiday decoration (FR-M07), starting with Christmas: a string of lights under the
  header, snow behind the cards, and a night over núi Bà Đen on the overview and the
  sign-in page. It comes and goes with the calendar (1 to 26 December). The new
  button in the header picks a theme, turns it off, and plays four carols,
  or "Last Christmas" from YouTube in a small window.
- Attendance (FR-H01 to FR-H05, FR-H08 to FR-H10), for managers:
  - "Chấm công", by day: one tap per person, and one button for everybody who
    is not marked yet. By month: a grid with keyboard, copy and paste (also from Excel)
    and undo; on a phone, a calendar per person.
  - Symbols such as X, X/2, P and OFF, with overtime ("X+2"), times in and out and
    a note. Own symbols and public holidays are under "Ký hiệu, ngày lễ".
  - Changes are saved together, survive a reload, and never overwrite what somebody
    else changed meanwhile.
  - "Chốt công" locks a month; opening it again needs a reason. "Xuất Excel" and a
    printed form with places to sign.
  - "Hồ sơ nhân viên": employees need no account to sign in.
  - The overview shows who is marked, absent or not marked yet today.
  - Filling in from an Excel file is not there yet.
- Payroll (FR-H11 to FR-H15), for managers: "Bảng lương" works out the pay of a month from
  attendance.
  - "Lương cứng": the monthly salary of everybody in one list. "Quy tắc": paid days
    off per month (2 by default) and overtime rates. Both hold from a month on.
  - An overview with the total, what it is made of and each department; then every
    person, with the steps of the calculation. "Xuất Excel" has a place to sign.
  - Marking a day shows the days off each person has taken this month.
  - Closing a month keeps its salaries and rules.
  - New departments "Vườn" and "Ao tôm".
- Editing an income is easier (FR-F06): the "⋯" menu stays on the screen next to
  a long description, and tapping the description edits too. The form shows the old value next to each change, has "Hoàn tác",
  asks before closing with unsaved changes, and does not overwrite an edit that
  somebody else made in the meantime.
- "Đề xuất mua hàng" (FR-P01 to FR-P06), for all staff:
  - Paste product links, a list from a message or cells from Excel, or pick an
    Excel file: "Điền tự động" fills in names, quantities, prices, pictures and
    links. Some shops, such as Shopee, do not give a price; type it then.
  - The manager approves with one tap, or rejects with a reason, and can take
    it back. What waits for approval is on the overview.
  - "Gửi link", "Xuất Excel" and "In / PDF" on every request. Whoever opens the
    link without being signed in lands on the request after signing in.
- Inventory (FR-I01 to FR-I10), a new group "Kho" in the menu:
  - "Tồn kho": what is in each warehouse and its value, what has to be bought
    and what is about to expire. Opening an item shows its lots and stock card.
  - "Phiếu kho": goods in, goods out, transfers and stock counts. Find an item
    by typing its name without accents, press Enter, type the quantity, Enter
    again. More than there is cannot go out. A purchase can record its expense
    at the same time, owed or paid. A wrong document is edited in one step or
    deleted; old versions stay readable under "Đã xóa" (FR-I11).
  - A photo or PDF of the supplier's receipt fills the goods receipt; names that
    are not in the catalogue are matched with one tap or added (FR-I13).
  - Many items at once, with the goods that are there, from an Excel file (FR-I14).
  - Items, suppliers, warehouses and categories that nothing uses can be deleted;
    the others can be taken out of use (FR-I12).
  - On a phone the round button "Lập phiếu" is on the stock screen too.
  - "Nhập xuất tồn": opening stock, in, out and closing stock per month, for one
    warehouse or all, with an Excel file of every line.
  - "Mặt hàng" and "Nhà cung cấp": purchase units such as "1 thùng = 24 lon",
    minimum stock, expiry dates, and what is owed to each supplier.
- The overview shows items to buy and goods about to expire (FR-D04).
- A day of the purchase book written over several pages becomes one expense:
  photos with only one date among them are put together, with every item and a
  check against the written total. "Tách lại từng trang" undoes it. A date on a
  neighbouring page in the photo is no longer taken for the date of the items,
  and items without a price, or with a total that does not fit, are pointed out
  (FR-F22).
- "Đổi ngoại tệ": convert between VND and 18 currencies in both directions with
  Vietcombank's prices, which update by themselves while the screen is open. If
  the bank does not answer, a daily middle rate is shown and named as such (FR-F21).
- Excel report with every detail (FR-D08): "Xuất Excel" now asks for a month,
  quarter or year. The file has an overview with a chart and the comparison,
  income and expenses by month and by day, where the money came from and went
  to, every income, expense and item bought, unpaid expenses, and a sheet for
  each month of a quarter or year.
- A bar at the bottom of the screen on phones and tablets: overview, report,
  incomes, expenses and menu in one tap (FR-M05).
- Every screen reworked for phones (NFR-11): rows of a table become blocks with
  nothing off-screen, forms and dialogs use the full width with the save button
  always in reach, charts show their figures under the finger, the period of the
  report stays at the top and opens a calendar, and controls are larger.
- Slow networks, on every device: a long wait says "Mạng chậm", data that does
  not arrive within 10 seconds gives a "Thử lại" button, and without a network
  the app shows its own page and opens again by itself. An unsaved new
  income or expense is offered again after a reload or a closed tab. Saving
  again after a lost connection no longer risks recording it twice. The header
  also shows when the server does not answer (NFR-10).
- Screens stay current: coming back to the tab after a minute, or getting the
  network back, loads the figures again without hiding the old ones. The header
  shows "Mất mạng". A save cut off by the network keeps what was typed,
  figures that could not be read have a "Thử lại" button, and the month arrows
  show that they are loading (NFR-09).
- Redesigned "Báo cáo thu chi": see a month, quarter, year or any dates,
  compared with the previous period or last year. New are the running total
  against the other period, what stands out, the largest incomes and expenses,
  a table by month, and rows that open to show the entries behind a total
  (FR-D05, FR-D06, FR-D07). "Xuất Excel" and "In / PDF" save it (FR-D08).
- "Chụp hóa đơn": in the new expense and new income forms, take
  a photo of a receipt (or pick an image or PDF e-invoice) and the form is
  filled for you: date, amount, description, supplier, category,
  department and payment method. Check the values, then save
  as usual; doubtful readings are listed as warnings (FR-F08). Needs
  `GEMINI_API_KEY` on the server. Handwritten notes win over the print:
  "CK" selects bank transfer, "giảm 10%, 539K" fills 539.000 ₫,
  and the form shows what was written.
- One receipt with several income sources (e.g. room and food) is recorded as
  one income per source in a single save. Scanning fills the split, sharing
  any discount in proportion; "Tách nhiều nguồn thu" does it by hand (FR-F09).
- Reading receipts uses fewer Gemini requests: three photos per request, none
  for a file already read, and a batch stops at a quota limit; "Đọc lại" then
  reads the rest. Short overloads are retried automatically. Handwritten totals,
  printed discounts and dates are read more reliably (FR-F13).
- Delete several incomes or expenses at once: tick the rows (or all of them)
  and confirm. "Xóa" now removes a record for good instead of cancelling it
  with a reason; only the audit log keeps a copy (FR-F12, NFR-07). Needs the
  `delete_money_records` migration.
- Restaurant bills read from a photo are described as "Thanh toán hóa đơn nhà
  hàng" (FR-F11); their dishes are filled in with prices (FR-F25).
- One photo can show several receipts: each is read and becomes its own income
  or expense, checked and saved one by one. A handwritten deposit ("đã cọc")
  gives a warning so that it is not counted twice (FR-F14).
- Room charges read from a photo start with the room on the bill, e.g.
  "Phòng VIP 2 · Lưu trú thêm giờ"; every description read from a photo starts
  with a capital letter (FR-F15).
- A photo of the handwritten purchase book fills one expense per day on the
  page, with that day's total, without listing every cell as a "handwritten
  note" (FR-F16).
- New expenses start with "Tiền mặt" and the cash fund, like incomes; changing
  the method changes the fund (FR-F18).
- Expenses list the items bought with quantity, unit and price; the amount is
  their total. Open the prices under a row of "Khoản chi"
  and search by item name. A photo of a receipt fills the items, and a
  difference with its total must be settled before saving. "Chỉ ghi tổng tiền"
  keeps the old way for salaries or bills. The line total can be typed too:
  6 for 190.000 ₫ gives 31.666,67 ₫ each, and nothing is lost to rounding
  (FR-E06, FR-E07, FR-F17). Needs the
  `expense_items` migration.
- Pick up to 20 receipt images or PDFs at once in the new income and new
  expense forms. Check and save (or skip) the receipts one
  by one, with a list showing what is read, saved or unreadable (FR-F10).
- `npm run test:e2e:finance`: checks incomes, expenses,
  approvals, cancelling, reports, fund balances, audit log and access rights
  against the real Supabase project, then deletes all its test data.

- Incomes and expenses are now real records that managers add,
  edit and delete ("Xóa" deletes for good; the audit log keeps a copy) (FR-F06, FR-E05, NFR-07):
  - Incomes and expenses per month with search, filters, totals and
    breakdown charts; expenses move through draft, pending approval,
    approved and paid; the approvals screen approves and rejects for real
    (FR-E04).
  - Numbers per month: `PT-`, `PC-` (FR-F07).
- "Báo cáo thu chi" screen (`/finance/reports`): month picker, income,
  expenses and difference against the previous month, daily and 6-month
  charts, breakdowns by source, payment method, category and department
  (FR-D05).
- Finance tables are now created on the hosted Supabase project; document
  numbers can be left out of an insert (`doc_number_default` migration) and
  `src/types/database.ts` is generated from the real schema
  (`npm run db:types:remote`).
- `finance_core` migration: finance catalogues with default values,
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

- The revenue target of the resort is much easier to read (FR-D17): one large figure says how much is still missing for
  the pay or how much is over, a bar shows how much there is of what is needed, and one line says what each day that is
  left has to bring. The report of a day or a week has that day or week by itself below. Before, it was a table of two
  columns, each set against another pay. The screen, the paper and the Excel file use the same words.
- The overview shows any period (FR-D16, FR-D02, FR-D03, FR-D13): a day, week, month, quarter, year or dates of your own, from a
  calendar at its top, with arrows to the one before and after and a button back to now. It showed the last 7 days, 6 weeks
  or 6 months only. All areas, their details, the chart of the months, the payment methods and the pay follow it; the
  period stays after a reload and on the way back from another screen. "Cần xử lý" and the funds are always those of now.
- The restaurant and the rooms are one item, "Resort" (FR-F29, FR-M12, FR-H21): one profit or loss, divided into
  "Thu từ đâu" and "Chi vào việc gì", on the overview, in the report, on paper and in Excel. Attendance and payroll have
  their people as one group. The menu has a section for each side of the business (Resort, Nông trại, Kho & mua hàng, Nhân
  viên), and departments are chosen under their area. A new expense of any department of the resort starts with a fund;
  those of the rooms started with "Sếp trả cuối tháng" (FR-F30). Nothing that was recorded has changed.
- The overview starts with the four areas side by side (FR-D16, FR-D14, FR-F29), each with its profit or loss, income and
  expenses for the same day, week or month. A tap on one shows its result, its columns, its departments and its days
  below. There is no total of the areas any more. What the boss pays back is told, and marked as paid, for each area (FR-F30).
- An Excel file of costs (FR-E08) goes into the book of each sheet's area, from whichever list of expenses it is opened.
- Screens no longer stutter (FR-M10, NFR-08, NFR-13): a tap marks its tab at once, the menu of a phone opens about six
  times as fast, a screen seen in the last five minutes opens without waiting and is loaded again behind its figures,
  and a screen that is new shows its cards in their places first, then fills them in. A reload keeps the old picture until
  the new one is ready. Whole screens, periods and columns no longer fade or slide in.
- Confetti, snow and flowers of a holiday theme fall once and then rest, instead of keeping the device busy (FR-M07).
- The overview starts with the result and the departments (FR-D11, FR-D14). Each department has its income, expenses and
  profit or loss in one line; before, they stood near the end of the page, for this month only. What the boss has to pay
  back is a line of "Cần xử lý" that opens to the departments.
- Two days off a month are paid (FR-H11): only more than that is taken off the pay, by the day or half day.
  "Quy tắc" says from which month on; earlier months keep the pay they had.
- Reading a receipt no longer waits for a slow upload (FR-F28): the photo goes straight from the phone to
  Google, as it is, and is deleted there once it was read. Upright photos are read at once.
- Photos of incomes are turned upright before they are read, like those of expenses, so the names
  of the dishes keep their accents; a name known from the menu puts a misread accent right (FR-F09, FR-F25).
- The whole console is redesigned for every device and size (FR-M09): one frame, one style of cards,
  tables, tabs and forms, calmer colours and larger figures. On a phone the bar at the bottom floats
  and "Menu" opens a board of all screens (FR-M01, FR-M05); on a wide screen the menu folds to icons. A
  table turns into blocks where its columns do not fit, also on a tablet (NFR-11).
- Income that only comes now and then, such as a harvest, no longer changes the average of a weekday,
  on screen and in Excel, and less of it is mentioned instead of warned about (FR-D07, FR-D10).
- The period of the report and what it is compared with are chosen in one dialog, with arrows to the
  period before and after (FR-D05).
- The breakdowns of incomes and expenses are round filter buttons with their amounts; a second tap
  shows everything again (FR-F06). Tiles, cards and cells have no coloured line along their bottom (FR-M09).
- The bar at the bottom of a phone has purchase requests, stock and stock documents for staff who may
  not read incomes and expenses (FR-M05).
- The kitchen screen says how long an order has waited in hours, and has its printer settings in one
  tidy block (FR-Q08).
- The open dish on the guest menu is redesigned (FR-Q18): a large photo, marks with signs, options
  as large rows, a note that opens when wanted, the name in a bar while scrolling, and the price on
  the add button. A dish in the cart opens again to be changed (FR-Q03). The same six requests
  for every dish are no longer offered.
- The kitchen ticket reads as a bill (FR-Q08): the resort and "Phiếu gọi món" at the top, the
  table or room in large letters, each dish in bold with its quantity, unit price and amount
  in a column at the right, dashed lines between dishes, the number of plates and the total in
  large figures. The same layout prints on the Bluetooth printer (picture and fast text) and from
  the browser. The kitchen screen shows each dish's amount and the total in bold.
- The guest menu has a new look (FR-Q15): the menu rises over the landscape as a sheet, the
  search field is always in sight, dishes have a solid + button and a tint once chosen, the cart
  bar shows the number of dishes and the total and bounces when one is added, and phones that
  can buzz do so under the finger. The order says which table or room it goes to, a bin takes
  away the last plate of a line, and each order shows how far it has come in three steps.
- In November 2026 days off are not paid (FR-H11): the 2 days are allowed leave, a full month of
  work earns the salary and each day off is a day's pay less, as in the resort's own file.
- Phones no longer jerk (NFR-13): placeholders have the size of the real
  content, Vietnamese letters no longer change font after the page appears,
  forms slide in once instead of twice, and ticking a row shows its buttons at
  the bottom instead of pushing the list down. Scrolling past a chart no longer
  picks a column; tapping or sliding sideways does. Figures in small tiles are
  larger. A form that cannot be downloaded says so and can be tried again.
- Screens nobody opens are no longer loaded ahead, which about halves the server
  time used (NFR-12). The overview, the report and the previous month now load
  when their link is pointed at or touched; incomes and expenses still load ahead.
- Expense receipts are read faster and more accurately, also from sideways
  photos: the photo is turned upright first, and a second Gemini model takes
  over when the first is slow or overloaded (FR-F19).
- The dashboard, "Báo cáo thu chi", "Khoản thu", "Khoản chi" and the previous
  month or period load before they are clicked. Incomes and expenses need two
  requests instead of seven, and a stalled request is sent again instead of
  holding up the screen (NFR-08).
- Vercel runs the app in Singapore, next to the database (NFR-06, NFR-08).
- Faster console: connections to Supabase stay open, screens load their data
  in one step, and a screen seen in the last minute opens at once. Changes made
  by other people can take up to a minute to appear (NFR-08).
- Long lists of incomes and expenses show 50 rows, then "Hiện thêm" or "Hiện
  tất cả". "Chọn tất cả" ticks only the rows shown (NFR-08).
- Loading placeholders match the screen, and a screen that fails shows "Thử
  lại" (NFR-08).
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

- On a phone the overview shows the whole name of every item and of the week on screen, a day of the attendance all of what
  it says about a person, and a line no longer breaks between a number and its unit. The parts of the report and the days of
  a week's paper are easier to hit with a finger (NFR-11).
- The Excel report of the poultry named "Trong đó sếp trả cuối tháng" once for each department without saying which; it is
  one line with the sum now (FR-F30).
- After "Bắt đầu cân" the form of the new lot stayed open out of sight (FR-W02): a keyboard typed nothing on the weighing
  screen, and the form was there again on the way back to the book. For the same reason "Tìm nhanh" could stay
  shut and old figures were not loaded again after a screen was left with a form open (FR-M09, NFR-08).
- A guest whose order was refused because a dish had sold out is told which dish, in the cart where it can be taken out, and
  no longer waits without end when the phone has lost its network (FR-Q03, FR-Q11, FR-Q17).
- The buttons and texts of the guest menu fit in every language and on a phone on its side, and the button of the cart
  stays above the keyboard (FR-Q15, FR-Q18).
- A forgotten comma is noticed from the first basket on (FR-W05): 400 kg after baskets of 40 kg was kept without a question.
- A price written as plain digits at the end of a pasted line is read as a price (FR-P02); it became part of the name.
- On a phone fields keep letters large enough that the page is not magnified while typing, the editor of a dish's options
  fits 320 px, and the names of the areas on the overview are shown whole (NFR-11, FR-D16).
- Searching the menu for a dish that is not there says so instead of showing an empty page (FR-M11).
- The kitchen screen missed an order that a guest sent in the first seconds after it was opened, and showed it up to two
  minutes later (FR-Q09). It is there at once now, or within a few seconds while the connection is being made.
  The sound for a new order works after the first tap anywhere on the screen.
- On a computer the head of the side menu stood lower than the bar beside it, and scroll bars pushed parts aside
  (NFR-11). The menu, the bar and the content stand on one line now.
- After a new version of the app, the weighing page that a phone keeps for the pond opened with a weak
  signal but answered no key: its files are taken from the phone first now (FR-W02).
- The table of months in the report shows whole columns only and moves from month to month (FR-D05,
  NFR-11): on a phone half a column could be read as another amount, "2,2" for "22,2". Amounts in the
  cells of the calendars no longer touch the edges.
- Housekeeping staff saw incomes, expenses and funds as zero, because the database gives them no
  rows. The overview leaves those parts out for them, and the finance screens, suppliers and staff
  accounts say who may read them (FR-D11).
- The kitchen screen drew its printer button differently on the server and in the browser (FR-Q08).
- The guest menu no longer throws its page away and draws it again in some languages
  (Khmer, and others on iPhones): prices and the rate's time were written by each device's
  own number rules, which differ between the server and phones; they are now written the
  same everywhere (FR-Q06, FR-Q15).
- Choosing dishes on a phone (FR-Q15): + turns into − n + in the list, so a plate is taken
  off without opening the order; a dish's picture sits beside it with + on its corner; the
  header is shorter, so the dishes start higher; tapping a category marks it at once; the
  close button shows on any dish photo; language names in the language list are no longer
  cut.
- The guest menu on a phone (FR-Q02, NFR-11): dishes are a list with their whole name, so
  "(regular)" and "(large)" no longer look the same, and a phone shows six or more dishes
  instead of two empty picture frames; a picture shows small beside the dish when it has one.
  The language and money buttons stay on one row at 320 px, the category row fades at its edges
  to show it scrolls, a dish without a picture opens without an empty frame, its "Add to order"
  button stays on screen at 320 px, and the page no longer jumps when it finishes loading (NFR-13).
- The month buttons no longer stick out of a 320 px screen when another month
  than this one is open (NFR-11).
- Receipts waiting in the income and expense form no longer overlap on a phone
  (NFR-11).
- Reading a receipt can no longer run without end: it stops within a minute
  and says why, and a stuck reading does not block saving (FR-F20).
- A handwritten "CK 500K" on a receipt is a bank transfer and no longer
  checked as a discount (FR-F19).
- Finance totals left out the newest records when a period had more than 1000
  of them: Supabase returns at most 1000 rows per request. All are read now
  (FR-D05).
- The comparison with the previous month counted records dated after today on
  one side only (FR-D01, FR-D05).
- Sign-up and staff creation no longer crash the page when
  `SUPABASE_SECRET_KEY` is missing; the form shows a setup message instead.
- Sign-in and sign-up say the database is not set up (migrations not applied)
  instead of a vague "cannot read profile" error.
- Console pages no longer raise the Next.js "`Date.now()` while prerendering"
  error: the server Supabase client waits for `io()` before auth checks.

### Removed

- All sample data, and the screens that showed nothing else: rooms, room types,
  bookings, stock, items, stock documents, suppliers, transfers and settings,
  with their cards on the overview (FR-M06). Incomes, expenses, funds, reports
  and staff accounts are untouched.
- Approval of expenses: no threshold, no "Duyệt chi" screen and no approve or
  reject step. An expense is "Chưa chi" (was "Nháp") or "Đã chi" (FR-E04,
  FR-E05). The dashboard lists unpaid expenses instead.
- The guests, services and invoices screens, with the invoice form, invoice
  payments and unpaid-invoice figures, to focus on incomes and expenses
  (FR-M04). The empty invoice tables and `incomes.invoice_id` are
  dropped from the database (migration `drop_invoices`).
- Proposed Accountant and Storekeeper roles (FR-A04); the four existing roles stay.
