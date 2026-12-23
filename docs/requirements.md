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
| FR-G02 | Staff can create and edit guest profiles with contact details.           | Must     | Removed | 2026-12-17 |
| FR-G03 | Staff can view a guest's stay history.                                   | Should   | Removed | 2026-12-17 |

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
| FR-S01 | Managers can define resort services (dining, spa, activities) with prices.      | Should   | Removed | 2026-12-17 |
| FR-S02 | Staff can add services used by a guest to their stay.                           | Should   | Removed | 2026-12-17 |

### Billing

| ID      | Requirement                                                                 | Priority | Status   | Added      |
|---------|-----------------------------------------------------------------------------|----------|----------|------------|
| FR-BL01 | The system creates an invoice for each stay with room charges and services. | Must     | Removed | 2026-12-17 |
| FR-BL02 | Staff can record payments against an invoice and see the remaining balance. | Must     | Removed     | 2026-12-17 |
| FR-BL03 | Managers create, edit and cancel invoices by hand: guest name, optional booking code, date and lines (room, service, discount, other) with quantity and unit price; the total is computed. Each invoice gets a number per month (`HD-YYMM-NNNN`). | Must | Removed | 2026-12-17 |
| FR-BL04 | Collecting money on an invoice records an income linked to it. The invoice's paid amount and status (unpaid, partial, paid) are always computed from its non-cancelled incomes; a payment can never exceed what is due, and an invoice with payments cannot be cancelled until they are. | Must | Removed | 2026-12-17 |

### Access control

| ID     | Requirement                                                                                  | Priority | Status   | Added      |
|--------|----------------------------------------------------------------------------------------------|----------|----------|------------|
| FR-A01 | Users have one role: guest, receptionist, housekeeping, manager or director.                 | Must     | Proposed | 2026-12-17 |
| FR-A02 | Each role only sees and changes the data it needs (enforced by row level security).          | Must     | Proposed | 2026-12-17 |
| FR-A03 | Signed-out users are redirected to the login page from protected pages.                      | Must     | Done     | 2026-12-17 |
| FR-A04 | Add Accountant and Storekeeper roles. Dropped: the four roles of FR-A01 stay; managers do accounting and stock work. | Could | Removed | 2026-12-17 |
| FR-A05 | Staff sign in with email and password at `/login` and can sign out. Staff accounts are created by a manager, or by the staff member through sign-up with manager approval (FR-A08). | Must | Done | 2026-12-17 |
| FR-A06 | Managers create staff accounts (name, email, phone, role, initial password) on the Staff screen. Accounts are confirmed on creation: no confirmation email. | Must | Done | 2026-12-17 |
| FR-A08 | Staff can sign up on the `/login` page ("Đăng ký" tab) with name, email, phone, password and a role chosen from a fixed list (manager, receptionist, housekeeping). No confirmation email. The account cannot sign in until a manager approves it on the Staff screen; a manager can also reject it, which deletes it. | Must | Done | 2026-12-17 |
| FR-A07 | Only active staff (receptionist, housekeeping, manager, director) can sign in to the console; guests, pending sign-ups and locked accounts are refused with a clear message, and such a session is signed out if it opens a console page. The first manager is created with `npm run user:create`. | Must | Done | 2026-12-17 |
| FR-A09 | The director ("Giám đốc") sees everything the console shows, including attendance, pay and staff accounts, and may approve or reject purchase requests. Nothing else can be written: no create, edit, delete, close or import, enforced by the database. A manager creates the account; the role cannot be asked for at sign-up. | Must | Done | 2026-12-21 |
| FR-A10 | A manager can give an account a plain sign-in name (4 to 30 letters, digits, ".", "_", "-") instead of an email. Self sign-up still needs an email. | Should | Done | 2026-12-21 |

### Finance: income and money accounts

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-F01 | Managers configure payment methods (cash, bank transfer, card, e-wallet, OTA collect), each with a default money account. | Must | Proposed | 2026-12-17 |
| FR-F02 | Managers keep money accounts (cash funds, bank accounts, e-wallets); balances are computed from transactions, never edited. | Must | Proposed | 2026-12-17 |
| FR-F03 | Income is recorded by hand, with category, payment method and account. | Must | Done | 2026-12-17 |
| FR-F04 | Managers record transfers between money accounts; transfers are neither income nor expense. | Must | Proposed | 2026-12-17 |
| FR-F05 | Each money account has a cash book: opening balance, ins, outs and closing balance per day. | Should | Proposed | 2026-12-17 |
| FR-F06 | Managers edit and delete incomes (FR-F12). "Sửa" is in the "⋯" menu of every income, in view without scrolling sideways, and tapping the description opens it too. The form shows the saved value next to each changed field, can undo the changes, asks before it closes with unsaved ones, keeps a source, method or fund that is no longer in use, and never overwrites an edit made elsewhere in the meantime. The number stays the same. Incomes are listed per month, by day (FR-F23), with search, filters and totals; the breakdowns by source and payment method are round filter buttons that carry their amounts: a tap leaves only those incomes, a second tap brings the others back. | Must | Done | 2026-12-17 |
| FR-F07 | Incomes and expenses get a number per month (`PT-YYMM-NNNN`, `PC-YYMM-NNNN`), assigned by the database so two users never get the same one. | Should | Done | 2026-12-17 |
| FR-F08 | Besides typing, a manager can take a photo of a receipt or invoice (or pick an image / PDF e-invoice) in the expense and income forms; the system reads it (Gemini vision) and fills date, amount, description, supplier, category, department and payment method. Nothing is saved until the manager checks the form and saves it; unreadable fields stay empty, doubtful ones are listed as warnings. Handwritten notes win over the printed text ("CK" = bank transfer, "giảm 10%, 539K" = 539.000 ₫ paid) and are shown to the manager. | Should | Done | 2026-12-17 |
| FR-F09 | One receipt can cover several income sources (e.g. room and food). Scanning it fills one row per source, with discounts shared in proportion; a manager can also split by hand, change or merge the rows. Saving records one income per source, all or none, with the same date, payment method and account, so reports by source are right. | Must | Done | 2026-12-18 |
| FR-F10 | A manager can pick several receipt images / PDFs at once (up to 20) in the income or expense form. A file holds one receipt or several (FR-F14), or a page of a longer day (FR-F22); they are read one after another, then checked and saved (or skipped) one by one in the same form. An unreadable one can be read again or typed by hand; closing with unsaved receipts asks first. | Should | Changed | 2026-12-18 |
| FR-F11 | A scanned income whose source is the restaurant is always described as "Thanh toán hóa đơn nhà hàng", followed by a note of the dishes ordered with their quantities, then the guest and receipt number. On a split receipt this applies to the restaurant part. The manager can edit it before saving. | Should | Done | 2026-12-18 |
| FR-F12 | A manager ticks several incomes or several expenses (or all rows on screen) and deletes them at once, after one confirmation. Deleting is permanent: the records leave every list and total and cannot be restored in the app. | Must | Done | 2026-12-18 |
| FR-F13 | Reading receipts uses as few Gemini requests as possible without losing accuracy: up to three photos per request, no request for a file already read or picked twice, a batch stops at a quota limit, and a model that refused for quota is not asked again. Changed by FR-F19: expense photos need one more small request for their direction, and a slow or refused request goes to a second model. Photos are sent at full resolution, and a handwritten discount that does not fit the amount paid gives a warning. | Should | Changed | 2026-12-18 |
| FR-F14 | One photo (or PDF) can show several receipts, all incomes or all expenses; the manager sorts them first and opens the matching form. Every receipt in the photo is read, also when the photo is turned sideways, and becomes its own record, checked and saved (or skipped) one by one as in FR-F10. A receipt that cannot be read is shown, not dropped. A handwritten deposit ("đã cọc") does not change the amount but gives a warning. | Must | Done | 2026-12-18 |
| FR-F15 | A scanned income whose source is room charges starts its description with the room printed on the bill, e.g. "Phòng VIP 2 · Lưu trú thêm giờ". Scanned descriptions start with a capital letter. On a split receipt this applies to the room part only. Dining tables and groups are not rooms. The manager can edit it before saving. | Should | Done | 2026-12-18 |
| FR-F16 | A scanned page of the handwritten purchase book (date, item, quantity, unit price, total) becomes one expense per day on the page, with that day's total; a day without a total line gets the sum of its items. Rows without a date belong to the last date above. The cells of the table are not shown as "handwritten notes". | Must | Done | 2026-12-18 |
| FR-F17 | The items bought are read from the photo of an expense and kept with their prices (FR-E06); the list of expenses shows their names under the description. Changed: they were a note in the description. | Should | Changed | 2026-12-18 |
| FR-F18 | A new income or expense starts with cash ("Tiền mặt") as payment method and the cash fund as account. A receipt that names another method, or the manager, changes both. | Should | Done | 2026-12-18 |
| FR-F19 | Reading an expense receipt is fast and accurate, also from a photo taken sideways or upside down: the photo is turned upright before it is read, and an overloaded or slow Gemini model is replaced by a second one. One page of the purchase book usually takes 3 to 5 seconds. Notes such as "CK" (bank transfer) and "TM" (cash) are used only when they are on the paper; "CK 500K" is a transfer, not a discount. | Must | Done | 2026-12-18 |
| FR-F20 | Reading receipts always ends: within a minute the form shows the values or says what went wrong, so that the manager can try again or type. A stuck reading does not hold up saving or the rest of the screen. | Must | Done | 2026-12-18 |
| FR-F21 | Staff convert between VND and foreign currencies (USD, KRW, JPY, CNY, EUR and 13 more) on the "Đổi ngoại tệ" screen, typing either amount. It uses Vietcombank's prices for buying notes, buying transfers or selling, shows their time, and keeps them current while open (a change appears within about 10 minutes). When the bank does not answer, a daily middle rate is used and named as such. Nothing is recorded (ADR 0012). | Should | Done | 2026-12-19 |
| FR-F22 | A day in the purchase book can go on over several pages, where the date is written only once. Photos sent together, or one after another before saving, become one expense with all items when only one date is written on them, in any order. With several dates, a page without one belongs to the day of the page before it. The written day total ("Tổng chi tiêu 8/12/2026: 26.082K") is checked against all pages together. A date on a neighbouring page that shows in the photo is never used as the date of the items. Pages that are unclear, photographed twice or whose day is already saved are not joined and say why; the manager can take joined pages apart. | Must | Done | 2026-12-19 |
| FR-F23 | The incomes and the expenses of a month stand under one heading per day, with the weekday, how many there are, the total of the day and a bar that sets the days against each other. The heading of an expense day also says what is still unpaid. The two latest days are open, any day opens and closes, all at once too, and a search opens every day with a match. | Must | Done | 2026-12-22 |
| FR-F24 | The resort earns from more than rooms and its restaurant: it also sells rice, fish, shrimp and more. Managers keep the list of income sources themselves: add one from the income form, a row of a split receipt, the list of incomes or "Tìm nhanh" ("Bán lúa", "Bán cá" and "Bán tôm" are offered for one tap), rename it, hide one that is no longer used and bring it back. The same name is never there twice. Recorded incomes keep their source and show its new name. "Tiền phòng", "Nhà hàng" and "Quầy bar" keep their names, because the report and the reading of receipts go by them. A scanned receipt for farm produce gets its own source; a dish of fish or shrimp stays with the restaurant. | Must | Done | 2026-12-23 |

### Expenses

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-E01 | Managers keep a tree of expense categories (USALI-based) and departments. | Must | Proposed | 2026-12-17 |
| FR-E02 | Staff record expenses with date, amount, category, department, supplier and the account paid from. Changed: managers only for now; receptionists read. | Must | Done | 2026-12-17 |
| FR-E03 | Receipts and invoices can be attached to an expense (Supabase Storage). | Should | Proposed | 2026-12-17 |
| FR-E04 | Expenses at or above the approval threshold must be approved by a manager before they are paid. | Must | Removed | 2026-12-17 |
| FR-E05 | Managers edit and delete expenses (FR-F12). An expense is either not paid yet ("Chưa chi") or paid ("Đã chi"). Only paid expenses count as spending and reduce a fund. | Must | Changed | 2026-12-17 |
| FR-E06 | An expense lists the items bought, each with quantity, unit and unit price; the amount is their total, a discount is a negative item. The prices can be opened in the list of expenses, and an expense can be found by item name. A scanned receipt fills the items; when they do not add up to its total, the manager settles the difference before saving. An expense with only a total (salaries, electricity) is still possible. | Must | Done | 2026-12-18 |
| FR-E07 | The line total of an item is exact. When it is not quantity × price (6 brooms for 190.000 ₫), the unit price is the line total divided by the quantity, with decimals (31.666,67 ₫), both from a photo and when the manager types the line total. | Must | Done | 2026-12-18 |

### Inventory

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-I01 | Managers keep an item catalogue with SKU (numbered by itself when left empty), category, base unit and purchase-unit conversions. The base unit stays fixed once goods have moved. An item can be put out of use, or deleted while nothing uses it (FR-I12). | Must | Done | 2026-12-21 |
| FR-I02 | Stock is kept per warehouse (main store, kitchen, bar, housekeeping, maintenance at first). Managers add, rename and hide warehouses and item categories. | Must | Done | 2026-12-21 |
| FR-I03 | Goods receipts from suppliers record quantity, price and, for tracked items, lot and expiry date. Other kinds of receipt: opening stock, returned by a department, other. | Must | Done | 2026-12-21 |
| FR-I04 | Goods issues to departments and write-offs (damaged, expired, lost, returned to the supplier, other) record a reason. Goods leave at the weighted average cost of their warehouse; what expires first goes first, unless a lot is chosen. | Must | Done | 2026-12-21 |
| FR-I05 | Stock can be transferred between warehouses, with its value and lots. | Should | Done | 2026-12-21 |
| FR-I06 | Stock counts compare counted and booked quantities and post the differences when the manager approves. A count is refused when the stock changed after the sheet was opened. | Should | Done | 2026-12-21 |
| FR-I07 | Each item has a minimum stock level, for all warehouses together; items below it and lots that expired or expire within 30 days are flagged. | Must | Done | 2026-12-21 |
| FR-I08 | Managers keep suppliers with tax code, contact details, payment terms and amount owed. Owed are the unpaid expenses written from goods receipts; those older than the payment terms are marked overdue. | Must | Done | 2026-12-21 |
| FR-I09 | A stock report per month, for one warehouse or all: opening stock, in, out and closing stock of every item in quantity and value, where the goods went, and an Excel file with every line of every document. | Must | Done | 2026-12-21 |
| FR-I10 | Stock changes only through numbered documents (receipt, issue, transfer, count). A manager can edit a posted document (FR-I11), copy it into a new one, or delete it, which puts the goods back. A deleted document leaves the lists and stays readable under "Đã xóa"; a reason is optional. Stock is never below zero, today or on any past day. A purchase can write its expense in the same save, owed or paid; deleting the document asks whether to delete it. Managers write, all active staff read stock; suppliers and what is owed are for managers and receptionists. | Must | Done | 2026-12-21 |
| FR-I11 | Managers edit a receipt, issue or transfer in one step. The new version gets its own number and takes the place of the old one, which is kept under "Đã xóa" and says by what it was replaced. The expense of a purchase stays the same record and is brought up to date, or is deleted when the manager chooses "Không ghi". An edit that would make stock negative on any day is refused. A stock count is not edited: it is deleted and done again. | Must | Done | 2026-12-21 |
| FR-I12 | Managers delete items, suppliers, warehouses and item categories that nothing uses. One that is in use cannot be deleted; the app offers to take it out of use instead. | Must | Done | 2026-12-21 |
| FR-I13 | A goods receipt can be filled from photos or a PDF of the supplier's receipt, then corrected by hand and saved by the manager. An item is taken by itself only when its name is the same; otherwise similar items are proposed, or a new one is created. A unit the item does not have must be described first. Delivery and tax can be shared among the prices; a printed discount is taken off them. The form shows when its total differs from the receipt. Several receipts are checked and saved one by one. | Must | Done | 2026-12-21 |
| FR-I14 | Managers add up to 500 items at once from an Excel file, with a template to download. Every row is checked and shown before saving; rows with a mistake are left out. Quantities in the file open a goods receipt (up to 300 lines) that the manager checks and saves. | Should | Done | 2026-12-21 |

### Purchase requests

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-P01 | Active staff write a purchase request ("đề xuất mua hàng"): title, reason, department, date needed, and up to 100 items with quantity, unit, price, product link, picture and note. A price may be unknown and is shown as such, never as 0. Whoever wrote it, or a manager, can edit or delete it until it is approved. What is being typed is kept while the browser tab is open. | Must | Done | 2026-12-21 |
| FR-P02 | A request fills itself in from pasted product links, a list as written in a message, cells copied from Excel, or an Excel file. For a link the app looks up name, price and picture; when a shop does not give them (Shopee gives no price), it says so and the person types them. Only empty fields are filled, and everything can be corrected before sending. | Must | Done | 2026-12-21 |
| FR-P03 | A manager or director (FR-A09) approves a request with one button, or rejects it with a reason; both can be taken back. Nobody else can. An approved request can no longer change; changing a rejected one sends it again. A decision counts only for the version on the manager's screen. | Must | Done | 2026-12-21 |
| FR-P04 | A list of all requests by status, with search. The overview shows managers what waits for approval. | Must | Done | 2026-12-21 |
| FR-P05 | A request can be viewed, saved as an Excel file with working links, and printed or saved as PDF on one upright form with places to sign. | Must | Done | 2026-12-21 |
| FR-P06 | The address of a request can be sent to the manager. Who is not signed in signs in first and then lands on that request. | Should | Done | 2026-12-21 |
| FR-P07 | The director (FR-A09), and nobody else, is told in the app when a purchase request waits for approval: a bell with the number on every screen, and a card with the title, who asks and the amount that leads to the request in one tap. It stays until opened or put off, and comes again only when the request is changed and sent again. An open screen notices a new request within about a minute. After a decision one button leads to the next request. | Must | Done | 2026-12-21 |
| FR-P08 | A manager is told in the app, in the same way, when somebody else approved a purchase request: who, when, and one tap to open it. The bell counts approvals not seen yet and lists those of the last 7 days. Managers may still approve (FR-P03) and see what waits on the overview (FR-P04), but get no alert for it. | Must | Done | 2026-12-21 |

### Attendance

Plan: [attendance-plan.md](attendance-plan.md).

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-H01 | Managers keep employee records: code, name, department, job title, phone, start date, last day and usual day off. Employees need no account to sign in; records and accounts are separate. A record with attendance is not deleted, it gets a last day. | Must | Done | 2026-12-21 |
| FR-H02 | Attendance uses symbols for a day (full, half, annual leave, day off, sick...), each with its work days and paid days. Managers add symbols; the values of a used one are fixed. Managers keep the list of public holidays. | Must | Done | 2026-12-21 |
| FR-H03 | Managers mark a day by hand: one tap per person, one button for everybody not marked yet, with search and a filter by department. A day that is not marked is shown as such, never as absent. | Must | Done | 2026-12-21 |
| FR-H04 | Managers mark a whole month in a grid with keyboard, selection of several cells, copy and paste (also from Excel) and undo; on a phone, in a calendar per person. Changes are saved together, and never overwrite what somebody else changed meanwhile. | Must | Done | 2026-12-21 |
| FR-H05 | A day can have overtime hours (ordinary day, day off, holiday), times in and out, and a note. | Should | Done | 2026-12-21 |
| FR-H06 | Attendance of a month can be filled in from an Excel file, with a template that already lists the employees. Every cell is checked and shown before saving; an empty cell never deletes, and existing days are only replaced when the manager chooses so. | Must | Proposed | 2026-12-21 |
| FR-H07 | Names and symbols of a file that the app does not know are asked about, never guessed. A symbol can be remembered, and an unknown person added as an employee. | Should | Proposed | 2026-12-21 |
| FR-H08 | Managers close a month once every day is marked. A closed month cannot change until a manager opens it again with a reason. | Must | Done | 2026-12-21 |
| FR-H09 | A monthly summary per person (work days, leave, sick, absent, overtime) as an Excel file and on a printed form with places to sign. | Must | Done | 2026-12-21 |
| FR-H10 | The overview shows managers and the director today's attendance: at work, off or absent, not marked yet (a line of "Cần xử lý", FR-D11). | Should | Done | 2026-12-21 |
| FR-H11 | Managers set how pay is worked out: days off allowed per month (2 by default; the employee chooses the days; a day off is not paid, so a full month of work earns the salary), hours per day, and what overtime is worth as a multiple of the basic pay, for ordinary days, days off and holidays. Unused days off can pay extra. Rules hold from a month on. | Must | Done | 2026-12-22 |
| FR-H12 | Managers enter the fixed monthly salary of everybody in one list, from a month on, and if needed an own number of days off per person. Earlier months keep their salary. | Must | Done | 2026-12-21 |
| FR-H13 | While marking a day, each person shows the days off taken this month out of those allowed. | Should | Done | 2026-12-21 |
| FR-H14 | Pay is worked out from attendance, salary, overtime and days off. The screen starts with an overview (total, what it is made of, each department), then every person with the steps of the calculation. A missing salary or rule is shown as such, never as 0. A closed month keeps its rules and salaries. | Must | Done | 2026-12-21 |
| FR-H15 | The payroll of a month as an Excel file, by department with subtotals and a place to sign. | Should | Done | 2026-12-21 |
| FR-H16 | The pay of a person opens into steps a director can follow without the timesheet: one sentence with what was counted and the pay; the days of each symbol with what they count for; the days off allowed, taken (half days included) and over; then the daily pay, the pay for work and for overtime, and the total. Days not marked yet are named. | Should | Done | 2026-12-22 |

### Dashboard

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-D01 | The overview shows month-to-date income, expenses, profit and total fund balance, compared with the same days of last month. | Must | Done | 2026-12-17 |
| FR-D02 | The overview shows income by payment method and expenses by category. | Must | Done | 2026-12-17 |
| FR-D03 | The overview shows income and expenses per month for the last 6 months. | Should | Done | 2026-12-17 |
| FR-D04 | The overview shows unpaid expenses, fund balances and items to buy or about to expire (done, in "Cần xử lý" of FR-D11). Room status and today's arrivals and departures come with their modules. | Should | Proposed | 2026-12-21 |
| FR-D05 | A finance report screen for a month, quarter, year or any dates up to a year: what is left after spending, income and expenses, each compared with the previous period, the same period last year or nothing; income and expenses per day, week or month and added up; a 12-month trend; which month brought what from every income source (FR-F24); a table of categories by month. A running period is compared with the same number of days. Every figure comes from the same records as the lists and fund balances, however many there are. The period and what it is compared with are chosen in one dialog, with arrows to the one before and after, and stay in the address. Changed: it was one month, compared with the previous month only. | Must | Done | 2026-12-17 |
| FR-D06 | The report breaks income down by source and payment method, and expenses by category and department, with the share and change of each. A row opens to show its largest entries. | Must | Done | 2026-12-18 |
| FR-D07 | The report points out what stands out (a loss, large changes of an income source or expense category, a day that spent far more than the others, days without any income that may have been forgotten); less from a source that only pays now and then, such as a harvest, is mentioned and not warned about. It lists the largest incomes and expenses, and shows the difference before buying assets ("Đầu tư tài sản") when there are any. | Should | Done | 2026-12-18 |
| FR-D08 | The finance report can be saved as a detailed Excel file for any month, quarter or year, picked when exporting, or for the dates on screen: overview with comparison and chart, by month, by day, by source / category / department / supplier / payment method / fund, every income and expense, every item bought with its price, unpaid expenses, the deeper analysis of FR-D10 with the price of every item against the period compared with, and one sheet per month for a longer period. Numbers and dates are real ones. The report can also be printed or saved as PDF. Anyone who can open the report can export it (ADR 0011). | Must | Done | 2026-12-18 |
| FR-D09 | "Theo ngày", a day book in the report: everything taken in and paid out on one day belongs together. A calendar shows income, expenses or the difference of each day; one line per day has income, expenses, difference and the running total. A tap opens the day: income by source and expenses by category, each entry with its number, payment method, supplier and items, what is written down but not paid yet, and the average day beside it, with arrows to the days before and after. The best and the most expensive day, the average and the days that took in more than they paid out are named. A day has an address of its own. Longer periods are first a picture of the months. | Must | Done | 2026-12-22 |
| FR-D10 | "Phân tích", a deeper analysis in the report: where the income came from, source by source, and where it went, category by category, down to what is left; costs against income (food and drinks against the restaurant, salaries, energy, all running costs) with the change in points; who was paid; the items that cost most and those whose price went up or down, with what that cost; what each weekday brings in, without the sources that only pay now and then (they are named); the largest entries. The figures at the top name the source or category that moved them most. | Must | Done | 2026-12-22 |
| FR-D11 | The overview opens with today: income, expenses and difference against an average day, and the last 7 days, each opening its day (FR-D09). Until something is written down today it tells about yesterday. Below are the month so far, "Cần xử lý" (one list of what waits: requests to approve, unpaid expenses, stock to buy or about to expire, guest orders, attendance), four buttons for what each role does most, and the last 6 months, each opening its report. Staff who may not read incomes and expenses do not see those parts instead of zeros; a screen that they open all the same (incomes, expenses, the report, funds, suppliers, staff accounts) says who may read it. | Must | Done | 2026-12-22 |

### Restaurant (QR menu)

The guest menu records orders for the kitchen only: no payment, income, stock or guest record, so
FR-M04 still holds (ADR 0021).

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-Q01 | Every restaurant table and every room has its own QR code. A guest scans it with the phone camera and opens the menu without an app or an account; the order says which table or room it came from. A manager adds tables and rooms ("1-12", "A1-A4" at once), turns a code off, or gives it a new code when a printed one has to stop working. | Must | Done | 2026-12-22 |
| FR-Q02 | The menu shows dishes by category with sharp pictures that load fast on a phone: a manager uploads a photo, the browser cuts it to 4:3 and stores three sizes (400, 800 and 1600 px), and the phone takes the size it needs. Dishes carry tags (signature, spicy, vegetarian, vegan, seafood, nuts). | Must | Done | 2026-12-22 |
| FR-Q03 | A guest puts dishes in a cart with a quantity, the dish's own choices (FR-Q16) and a note, and sends the order. Prices and names come from the menu in the database, never from the phone. An order sent again after a lost answer is recorded once. The cart survives a reload for 6 hours. A line in the cart opens again to change its choices, note or quantity. | Must | Done | 2026-12-22 |
| FR-Q04 | The guest menu is in 20 languages (English, Vietnamese, Korean, Japanese, Chinese, Khmer, Thai, French, German, Spanish, Italian, Russian, Indonesian, Malay, Lao, Hindi, Portuguese, Dutch, Filipino, Turkish). Scanning a QR code opens the menu with a choice of language: every language in its own words and in English, the phone's own first; one tap opens the menu in it. The choice is remembered on that phone and can be changed at the top of the menu. A manager writes a dish in Vietnamese; the other languages are translated by Gemini on saving and can be corrected. | Must | Done | 2026-12-22 |
| FR-Q05 | A guest sees what happened to the orders sent from this phone: new, being cooked, served or cancelled with the reason, refreshed while any is open. | Should | Done | 2026-12-22 |
| FR-Q06 | Prices are shown in VND and, about, in the guest's currency (guessed from the phone, changeable), at the Vietcombank transfer rate, which the open menu loads again every 5 minutes. The rate and its time are shown. | Must | Done | 2026-12-22 |
| FR-Q07 | A manager prints the QR codes as cards on A4 or downloads one as a picture, with the table or room on it. | Must | Done | 2026-12-22 |
| FR-Q08 | A kitchen device prints each new order on a Bluetooth receipt printer (58 or 80 mm, ESC/POS) by itself: the place in large letters, number, time, guest name, dishes, options and notes in Vietnamese. The ticket reads as a bill ("Phiếu gọi món", never an invoice, FR-M04): each dish in bold with its quantity, unit price and amount in a column at the right, the number of plates, and the total in large figures. The kitchen screen shows each dish's amount and the total too. A picture mode prints every alphabet; a fast text mode prints without Vietnamese marks. With several printers each order is printed once. Without Bluetooth the order prints through the browser. | Must | Done | 2026-12-22 |
| FR-Q09 | Managers and receptionists have a kitchen screen with the orders as they come in (with a sound), and mark them being cooked, served or cancelled with a reason. | Must | Done | 2026-12-22 |
| FR-Q10 | The guest menu wears the holiday theme of the day (FR-M07) with a greeting in the guest's language. | Should | Done | 2026-12-22 |
| FR-Q11 | Managers and receptionists mark a dish sold out, and pause or open ordering, at once for every guest. A guest who orders a dish that just sold out is told which. | Must | Done | 2026-12-22 |
| FR-Q12 | A note a guest writes in another language is shown and printed for the kitchen with a Vietnamese translation. | Should | Done | 2026-12-22 |
| FR-Q13 | The menu serves 100–150 guests ordering at the same time: everybody orders from their own phone with their own cart and an optional name printed on the ticket, the menu is one shared copy for all, orders go straight to the database, and one code takes at most 60 orders in 10 minutes. | Must | Done | 2026-12-22 |
| FR-Q14 | The menu starts with the restaurant's printed menu: 14 categories and 81 dishes and drinks with their prices, named in all 20 languages. A dish in two sizes, and beer by the can or the case of 24, are separate dishes. Managers change it and add pictures afterwards. | Must | Done | 2026-12-22 |
| FR-Q15 | On a phone the guest's menu is a list that is easy to order from: every dish shows its whole name ("regular" and "large" must not look the same), its price, and its picture beside it when it has one. One tap on + adds a plate and turns it into − n +. A search box finds a dish typed without accents, in the guest's language, in Vietnamese or (for foreign guests) in English. Prices are written the same way on the server and on every phone, so the page never redraws itself. The search field is always in sight above the categories; the order says again which table or room it goes to, and one tap on the bin takes away the last plate of a line; the guest sees how far each order has come (received, being prepared, served) as a bar in three steps. | Must | Done | 2026-12-22 |
| FR-Q16 | Each dish has its own options, set by a manager on the dish: groups such as size, spice level, ice, sugar or extras, each required or optional, one choice or several up to a number, and a choice may add to the price. A guest sees only the dish's options; the price on the button follows the choices and the quantity; a required choice that is missing is pointed out before the dish is added, and the first choice of a required single group is chosen already. The database checks the choices and prices them. The kitchen screen and the ticket show them in Vietnamese, a group a row. The manager can copy the options of another dish. The restaurant's first menu starts with fitting free options (spice, no onion or coriander, ice, sugar, hot or iced coffee, a glass of ice with a can of beer). The same six requests for every dish are no longer offered. | Must | Done | 2026-12-22 |
| FR-Q17 | After sending, a guest sees again what they ordered: every order of today from this phone opens to show where it is (received, being prepared, served, or cancelled with the reason), each dish with its choices, note and amount, the order's note and total, and what all orders so far come to. "Order these again" puts the same dishes with the same choices in the cart, leaving out, with a word, what can no longer be ordered. Only orders of the same QR code from the last 24 hours, whose ids the phone keeps, are shown. | Must | Done | 2026-12-22 |
| FR-Q18 | The open dish is designed to the standard of the best hotel apps of 2026: a large photo with the details rising over it, marks with a sign and a word, the description, the options as large rows with radio buttons or check boxes, required or optional in words, a note that opens when wanted, an allergy line, the name in a bar once it scrolls away, and a fixed bar with the quantity and "Add to order" with the price. Checked on phones of 320, 390 and 768 px. | Must | Done | 2026-12-22 |

### Manager console

| ID | Requirement | Priority | Status | Added |
|----|-------------|----------|--------|-------|
| FR-M01 | Managers use one console with a sidebar grouped by Overview, Finance, Inventory, Purchasing, Restaurant (orders, menu, tables and rooms) and Staff (attendance, payroll, employee records, accounts); on a phone or tablet the menu is a board of tiles that rises from the bottom (see FR-M05). Changed: it was a drawer. | Must | Done | 2026-12-17 |
| FR-M02 | The console has screens for overview, incomes, expenses, money accounts, the finance report, exchange rates, inventory (stock, stock documents, stock report, items, suppliers), purchase requests, attendance, payroll, employee records and accounts, all with real data. Changed by FR-M06: it also had sample screens for modules without tables. | Must | Done | 2026-12-17 |
| FR-M03 | The UI is in Vietnamese; money is shown in VND and dates as dd/mm/yyyy in the Asia/Ho_Chi_Minh time zone. | Must | Done | 2026-12-17 |
| FR-M04 | The console has no guests, services or invoices screens, so managers focus on incomes and expenses. The restaurant orders (FR-Q01–Q14) record dishes for the kitchen only, without payment or income. | Must | Done | 2026-12-18 |
| FR-M05 | On a phone or tablet a bar that floats at the bottom opens the overview, the report, incomes, expenses and the menu with all screens in one tap. Staff who may not read incomes and expenses get purchase requests, stock and stock documents there instead. The bars for chosen rows, unsaved changes and decisions float above it. | Should | Done | 2026-12-19 |
| FR-M06 | The console shows real data only, never made-up figures. A screen for rooms, bookings, stock, transfers or settings is added when its module has tables. | Must | Done | 2026-12-20 |
| FR-M07 | The console and the sign-in page wear a holiday theme on holidays: colours, pictures, movement and music, in a module of its own (`src/festive`) where a theme is easy to add or change. Christmas is the first, then New Year and Tết, with pictures of Tây Ninh, where the resort is. The calendar picks the theme; each user can pick another or none, remembered in their browser. Music plays only after a tap; a song under copyright, such as "Last Christmas", plays from its official YouTube video in a small window. Figures, status colours, charts and printed pages stay as they are. | Should | Done | 2026-12-21 |
| FR-M08 | The app wears the resort's own identity, Retreat Tây Ninh: a logo with núi Bà Đen, the sun and a sugar palm (also the browser icon), the name in a serif face, warm ivory and forest green colours, and a landscape of Tây Ninh (no sea) on the home and sign-in pages and under the menu, and thin rounded scroll bars in the theme's colours. Page titles in the browser read "… · Retreat Tây Ninh". Status and chart colours, figures and printed pages stay as they are, and a holiday theme (FR-M07) still replaces the colours and the landscape on its days. | Should | Done | 2026-12-22 |
| FR-M09 | The console is designed to a 2026 standard on every device and size, from a phone of 320 px to a wide screen, upright and on its side: one frame, one style of cards, tables, tabs and forms for all screens, and one leading card per screen. "Tìm nhanh" (Ctrl K) opens any screen or starts a new record without typing accents. Each user picks light, dark or the device's appearance, remembered in their browser; the guests' menu stays light. The menu of a wide screen folds to icons. No tile, card or cell has a coloured line or area along its bottom. | Must | Done | 2026-12-22 |

## Non-functional requirements

| ID     | Requirement                                                                  | Status   | Added      |
|--------|------------------------------------------------------------------------------|----------|------------|
| NFR-01 | Data is stored in Supabase (PostgreSQL) with RLS enabled on every table.     | Accepted | 2026-12-17 |
| NFR-02 | The web app is built with Next.js, TypeScript, Tailwind CSS and shadcn/ui.  | Done     | 2026-12-17 |
| NFR-03 | Pages are responsive and usable on mobile, tablet and desktop.               | Accepted | 2026-12-17 |
| NFR-04 | Every change passes formatting, lint, type-check, tests and build in CI.     | Done     | 2026-12-17 |
| NFR-05 | No secrets are committed; configuration comes from environment variables.    | Done     | 2026-12-17 |
| NFR-06 | The app can be deployed to Vercel with a hosted Supabase project by following a documented guide with pre-deploy checks ([deployment.md](deployment.md)). | Done | 2026-12-17 |
| NFR-07 | "Xóa" deletes an income or expense for good (ADR 0005). Every insert, change and delete is written to an audit log, not shown on screen, with who, when and the old values. Numbers of deleted records are not reused. | Done | 2026-12-17 |
| NFR-08 | The console responds quickly: a screen shows its frame at once while data loads, a screen seen in the last minute opens without waiting, and long lists draw 50 rows at a time. Changes by other people appear within a minute; the user's own at once. Incomes and expenses are loaded before they are clicked, other screens when the user points at or touches their link (ADR 0013), and one stalled request does not hold up a screen. A screen that fails offers to try again (ADR 0007, ADR 0008). | Done | 2026-12-18 |
| NFR-09 | An open screen stays current and survives a bad network: it loads its figures again when the user returns after a minute or the network comes back, keeping the old ones on screen meanwhile. The header shows a lost network. A save that fails because of the network keeps what was typed and is never sent twice by itself. A part that could not read its data has a "Thử lại" button (ADR 0009). | Done | 2026-12-18 |
| NFR-10 | A slow network or server never leaves the user guessing, on phone, tablet or computer: a long wait is explained, loading data ends within about 10 seconds with the data or a "Thử lại" button, a new income or expense saved again after a lost answer is recorded once, what was typed survives a reload or a closed tab, and a page opened without a network shows the app's own page and comes back by itself (ADR 0010). | Done | 2026-12-18 |
| NFR-11 | Every screen works on a phone from 320 px wide: no sideways scrolling of the page, nothing overlapping or cut off, table rows shown as blocks where the table is too narrow for its columns, charts read by touch, forms and dialogs that fill the width with the save button always in reach, and controls large enough for a finger (about 44 px). | Done | 2026-12-19 |
| NFR-12 | The app runs within the free plans of Vercel and Supabase: work nobody asked for is not done ahead, answers that are the same for everybody come from a shared copy, and no paid service is needed (ADR 0013). | Done | 2026-12-19 |
| NFR-13 | Nothing jumps or stutters on a phone: placeholders have the size of what replaces them, text keeps its font once shown, sheets and dialogs slide in once using only transform and opacity, and choosing rows or reading a chart never moves the content under the finger. | Done | 2026-12-20 |

## Change history

Record every change to the requirements above, newest first.

| Date       | IDs | Change                                   | Requested by |
|------------|-----|------------------------------------------|--------------|
| 2026-12-23 | FR-F24, FR-D05, FR-D07, FR-D10 | Added FR-F24: besides the restaurant and the rooms there is also income from selling rice, fish, shrimp and more. Changed with it: the report starts from the sources, shows them month by month, and does not take a harvest for an average day or a missing one for a loss. | hieuminh |
| 2026-12-23 | FR-M09, FR-F06 | Changed: no coloured (blue or green) bottom in the tiles, and a nicer design of them. The filters of the lists are round buttons; the small trend lines and bars at the bottom of tiles and cells are gone, their figures stay. | hieuminh |
| 2026-12-23 | FR-M05, FR-D11 | Changed: found while testing each role for the request of 2026-12-22: housekeeping saw zeros on finance screens and links to them in the bar of a phone. | hieuminh |
| 2026-12-23 | FR-D08 | Changed: the Excel file also has the deeper analysis (FR-D10): costs against income, income per weekday, and the price of every item against the period compared with; suppliers are compared too. Part of the request of 2026-12-22. | hieuminh |
| 2026-12-22 | FR-F23, FR-D09, FR-D10, FR-D11, FR-D02, FR-D05, FR-D07, FR-F06, FR-H10 | Added: analyse the income and expense report again and see what can be improved, such as putting everything paid on one day together, and everything taken in on one day, with a deeper analysis so that managers and the boss follow income, expenses and the other parts easily. FR-D05, FR-D07, FR-F06 and FR-H10 changed with it. The earlier decision stays: no forecast, no donut charts, no second axis. | hieuminh |
| 2026-12-22 | FR-M09, FR-M01, FR-M05, NFR-11 | Added: review the design of the whole frontend on every device and size, and raise it to the best possible, to the trends of 2026. Changed FR-M01 (the menu of a phone is a board, not a drawer) and FR-M05 (the bar floats). | hieuminh |
| 2026-12-22 | FR-Q17 | Added: after ordering, the guest must be able to see again what they ordered. | hieuminh |
| 2026-12-22 | FR-Q03, FR-Q16, FR-Q18 | Changed FR-Q03 and added FR-Q16, FR-Q18: the guest ordering screens, above all the open dish, were still not attractive and the options were not specific to each dish; redesign to the standard of the largest hotels of 2026 or better, and test the screens thoroughly. | hieuminh |
| 2026-12-22 | FR-Q08 | Changed: print the dishes more clearly and the prices more clearly, as a professional bill. | hieuminh |
| 2026-12-22 | FR-Q15 | Changed: the guest’s ordering screens were still not attractive; redesign them to the standard of 2026 (search field always in sight, a menu sheet over the landscape, solid + buttons, the order’s place in the cart, a bin for the last plate, order progress in three steps). | hieuminh |
| 2026-12-22 | FR-Q15 | Added: the menu for choosing dishes was still ugly and failed when a guest scanned the QR code; redo it and test every screen thoroughly. | hieuminh |
| 2026-12-22 | FR-Q04 | Changed: scanning a QR code must open the menu, and the guest must be able to choose the language (a choice on opening, remembered). | hieuminh |
| 2026-12-22 | FR-Q04, FR-Q14 | Changed FR-Q04 from 12 to 20 languages (as many as possible); added FR-Q14: put the restaurant's printed menu into the system. | hieuminh |
| 2026-12-22 | FR-Q13 | Added: 100–150 guests order at the same time, each from their own phone. | hieuminh |
| 2026-12-22 | FR-Q01–Q12, FR-M04, FR-M07 | Added: a QR menu for guests at tables and in rooms, in many languages, with prices in their currency, printed for the kitchen on a Bluetooth printer, with holiday themes (New Year and Tết added to FR-M07). FR-M04 notes that orders are not income. | hieuminh |
| 2026-12-22 | FR-H11 | Changed: the 2 days off a month are allowed leave, not paid: a full month of work earns the salary, and each day off is a day's pay less. Before, days off within the allowance were paid. | hieuminh |
| 2026-12-22 | FR-H16 | Added: the details of a person's pay, more detailed so that the director understands them easily. | hieuminh |
| 2026-12-22 | FR-M08 | Changed: the scroll bars too, thin and rounded instead of the browser's white bar with arrows. | hieuminh |
| 2026-12-22 | FR-M08 | Added: redesign the interface and logo to suit the resort (its Booking.com page, Retreat Tây Ninh), attractive and smooth, to a 2026 standard. | hieuminh |
| 2026-12-21 | FR-P07, FR-P08 | Changed FR-P07: only the director is told what waits for approval; managers were told as well. Added FR-P08: managers are told when a request is approved. | hieuminh |
| 2026-12-21 | FR-P07 | Added: when a purchase request comes in, the account "dunghoa" gets a notification, and opening, reading and approving it is easy. It follows the right to approve, so managers get it too. Not included: a notification while the app is closed. | hieuminh |
| 2026-12-21 | FR-M07 | Changed: real recordings, free or licensed, instead of the music box sound. Four carols of the United States Air Force Band of Mid-America, in the public domain. | hieuminh |
| 2026-12-21 | FR-M07 | Added "Last Christmas" to the Christmas music. It is under copyright, so YouTube plays the official video instead of the app having a copy. | hieuminh |
| 2026-12-21 | FR-A09, FR-A10, FR-A01, FR-A07, FR-P03 | Added: an account for the boss that may only approve purchase requests and otherwise only looks. Managers can still approve too. The boss signs in with a name ("dunghoa") instead of an email. | hieuminh |
| 2026-12-21 | FR-M07 | Added: a separate module for holiday designs (Christmas, New Year, ...), with music if possible, easy to change and extend; Christmas first, to a modern UI/UX standard. The resort is a retreat in Tây Ninh, not at the sea, so the pictures show núi Bà Đen, sugar palms and a garden. | hieuminh |
| 2026-12-21 | FR-H11 | Changed: the standard is 2 paid days off per employee and month; before, the number had to be entered first. | hieuminh |
| 2026-12-21 | FR-H11 to FR-H15 | Added: pay is worked out by itself from the fixed salary, with adjustable overtime rates; days off are a number per month and the employee chooses the days. The overview must be modern and easy to read. Attendance of November 2026 (23 people, 3 departments) was entered from two pictures of the resort's Excel file; FR-H06 stays open. | hieuminh |
| 2026-12-21 | FR-H01–H05, FR-H08–H10, FR-M01, FR-M02 | Implemented by request, without the Excel import: the resort's own file will be sent later, so FR-H06 and FR-H07 wait for it. The screen "Nhân viên" (`/staff`) is now called "Tài khoản", because employee records are a screen of their own. | hieuminh |
| 2026-12-21 | FR-H01 to FR-H10 | Added as a plan, to be approved before building: attendance of the resort's employees, easy to use and manage, filled in by hand or from an Excel file. Confirmed: employees need no account. | hieuminh |
| 2026-12-21 | FR-F06 | Changed: asked for a way to edit incomes, with a modern design and careful tests that leave the real data alone. Editing existed, but only in the "⋯" menu, which a long description pushed off the screen. A pencil button was tried and dropped the same day: the menu is enough. | hieuminh |
| 2026-12-21 | FR-P01–P06, FR-M01, FR-M02 | Added purchase requests: staff send product links and lists that fill in the request, it can be viewed and exported, and the boss approves it with a button. "The boss" is anyone with the manager role, who may approve their own request too. FR-E04 stays removed: this approves buying, not expenses. | hieuminh |
| 2026-12-21 | FR-I01, FR-I10, FR-I11–I14 | Asked for editing, deleting and entering goods in the inventory, easy on every device and above all on a phone: by hand, by photo, and corrected by hand. Changed FR-I10 (posted documents could not be edited, and cancelling needed a reason) and FR-I01 (items were never deleted). Added FR-I11 (edit in one step, history kept), FR-I12 (delete unused entries), FR-I13 (photo of a receipt) and FR-I14 (Excel file). | hieuminh |
| 2026-12-21 | FR-I01–I10, FR-D04, FR-M01, FR-M02 | Asked to go on with the inventory: receipts, issues, stock on hand, with a modern and easy design and careful tests. FR-I01 to FR-I08 are implemented and made precise; added FR-I09 (stock report and Excel) and FR-I10 (documents, cancelling, expense from a receipt). Not included: consumption standards, purchase orders, supply requests by housekeeping. | hieuminh |
| 2026-12-20 | FR-M06, FR-M01, FR-M02, FR-D04 | Added FR-M06: remove the made-up data about rooms, housekeeping and the rest, keep only incomes and expenses. The screens that had nothing else (rooms, room types, bookings, stock, items, stock documents, suppliers, transfers, settings) are gone with it. The requirements of those modules stay `Proposed`. | hieuminh |
| 2026-12-20 | NFR-13 | Added: the phone layout still jerked and did not render properly; check and test every case. | hieuminh |
| 2026-12-19 | FR-F22, FR-F10 | Added FR-F22, from two photos of 8/12/2026: when two photos are sent and only one date is written, they are the same day, continued on the next page because there was too much to write. Changed FR-F10: photos picked together used to be separate records always. | hieuminh |
| 2026-12-19 | NFR-12, NFR-08 | Added NFR-12: Vercel and Supabase are on their free plans, so design for them. Changed NFR-08: the dashboard, the report and the previous month no longer load ahead by themselves, only when pointed at or touched, because that used most of the free CPU time. | hieuminh |
| 2026-12-19 | FR-F21 | Added: convert Vietnamese money to other currencies (US, Japan, Korea, ...) with rates that keep updating. Also asked how to make the app smoother, with caching or Kafka: Kafka was rejected (ADR 0012). | hieuminh |
| 2026-12-19 | FR-D08 | Changed: the Excel file had only a table by month and a list of entries, for the period on screen. It must be really detailed, for each month, quarter or year. | hieuminh |
| 2026-12-19 | NFR-11, FR-M05 | Added, from a photo of the income form with overlapping receipts: review all screens and charts on a phone so that the owner can read the report there, without any layout fault. | hieuminh |
| 2026-12-18 | NFR-10 | Added: a slow network or slow data from the server must not hurt the experience on laptop, PC, tablet, iPad or phone, in every case. | hieuminh |
| 2026-12-18 | FR-F20 | Added: on the website a photo was still being read after five minutes, without an answer. | hieuminh |
| 2026-12-18 | FR-F19, FR-F13 | Added FR-F19, from a sideways photo of the purchase book: reading expenses was slow and not accurate enough. Confirmed that "CK" is a bank transfer and "TM" is cash. Changed FR-F13: speed and accuracy now come before the number of requests, for expenses. | hieuminh |
| 2026-12-18 | NFR-09 | Added: improve how data loads, for the best user experience. | hieuminh |
| 2026-12-18 | NFR-08 | Changed: the whole web app, from sign-in to loading data, and above all incomes, expenses and the finance report, was still very slow. Main screens now load ahead, catalogues are shared, and stalled reads are sent again (ADR 0008). | hieuminh |
| 2026-12-18 | FR-D05, FR-D06, FR-D07, FR-D08 | Redesign of the finance report, asked to be attractive, fast, smooth and easy to use. Changed FR-D05: any period, not only a month. Added FR-D06 to FR-D08. No extra permission for viewing or exporting. Left out of the plan: forecast, donut charts and a second axis. | hieuminh |
| 2026-12-18 | NFR-08 | Added: the console rendered too slowly; make it fast, with proper loading states and code that is easy to extend and maintain. | hieuminh |
| 2026-12-18 | FR-F18 | Added: cash is the default payment method. Incomes already worked this way. | hieuminh |
| 2026-12-18 | FR-E07 | Added, from a page of the purchase book: 6 brooms for 190K lost money to rounding. The owner chose a unit price with decimals over keeping the price written on the paper (32K). | hieuminh |
| 2026-12-18 | FR-E04, FR-E05, FR-E06, FR-D04, FR-M02 | Removed FR-E04: expenses need no approval, whatever the amount. The approval screen, the threshold and the pending / approved / rejected steps are gone; "Nháp" is now "Chưa chi". | hieuminh |
| 2026-12-18 | FR-E06, FR-F17 | Added FR-E06: record the price of every item bought, with the expense screens redesigned for it. Changed FR-F17: the items now have their own list instead of a note in the description, so the two cannot disagree. | hieuminh |
| 2026-12-18 | FR-F17 | Added: keep the list of items in the description of a scanned expense. This replaces the earlier note under FR-F11 that expenses keep only their own description. | hieuminh |
| 2026-12-18 | FR-F16 | Added, from a sample photo of the daily purchase book: read it correctly. A page with two days used to lose or merge the second day. | hieuminh |
| 2026-12-18 | FR-F15 | Changed: the room comes first in the description (it was after the text), and the text starts with a capital letter. | hieuminh |
| 2026-12-18 | FR-F15 | Added: show which room a scanned room charge is for. | hieuminh |
| 2026-12-18 | FR-F14, FR-F10 | Added FR-F14, from a sample photo of three income receipts: several receipts in one photo, for incomes and for expenses. Incomes and expenses are never mixed in one photo. Changed FR-F10: a file used to be exactly one receipt. | hieuminh |
| 2026-12-18 | FR-F13 | Added: save Gemini quota while keeping the best reading. | hieuminh |
| 2026-12-18 | FR-F12, NFR-07, FR-F06, FR-E05 | Added FR-F12: delete several incomes or expenses at once. Changed NFR-07: "Xóa" used to cancel with a reason and keep the record; it now deletes it for good, without a reason. The owner chose to keep the audit log entry. Records cancelled earlier stay until deleted. | hieuminh |
| 2026-12-18 | FR-F11 | Added: one fixed wording for restaurant bills read from a photo, with the dishes as a note (in the description; there is no separate note column). Expenses keep their own description. | hieuminh |
| 2026-12-18 | FR-F10 | Added: send several receipt photos at once to fill incomes or expenses. Each record is still checked and saved by the manager (FR-F08). | hieuminh |
| 2026-12-18 | FR-M04, FR-M02, FR-G02, FR-G03, FR-S01, FR-S02, FR-BL01–BL04, FR-F03, FR-F08, FR-D05 | Removed the guests, services and invoices features (first hidden, then removed the same day) to focus on incomes and expenses. Incomes no longer link to an invoice on screen, receipts fill only the income and expense forms, and the report has no unpaid-invoice figures. The empty `invoices` and `invoice_lines` tables were dropped from the database (migration `drop_invoices`). | hieuminh |
| 2026-12-18 | FR-F09 | Added: receipts often mix room charges and food; record each income source separately, in one save. Expenses are not split, so that a split cannot avoid the approval threshold (FR-E04). | hieuminh |
| 2026-12-18 | FR-F08 | Changed: receipts are read by Gemini instead of Claude (ADR 0004). Added, from a sample restaurant bill: handwritten corrections (discount, amount paid, payment method) win over the print; a handwritten discount becomes an invoice line. | hieuminh |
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
