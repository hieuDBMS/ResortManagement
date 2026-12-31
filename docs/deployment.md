# Deploying to Vercel

How to put ResortManagement in production: the Next.js app on
[Vercel](https://vercel.com) and the database, auth and storage on a hosted
[Supabase](https://supabase.com) project (NFR-06).

Work through the sections in order the first time. For later releases, only
[Before every deploy](#1-before-every-deploy) and
[Releasing an update](#6-releasing-an-update) apply.

## Overview

```text
Browser ──> Vercel (Next.js 16, src/proxy.ts, Server Actions)
               │  NEXT_PUBLIC_SUPABASE_URL / _PUBLISHABLE_KEY  (browser + server)
               │  SUPABASE_SECRET_KEY                          (server only)
               ▼
            Supabase (Postgres + RLS, Auth)
```

| Variable                               | Where it is used        | Secret? |
|----------------------------------------|-------------------------|---------|
| `NEXT_PUBLIC_SUPABASE_URL`             | browser and server      | no      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser and server      | no      |
| `SUPABASE_SECRET_KEY`                  | server only: staff sign-up, "Thêm nhân viên", reject sign-up | **yes** |

Never give the secret key a `NEXT_PUBLIC_` prefix: Next.js would put it in
the JavaScript sent to every browser.

## 1. Before every deploy

### 1.1 Automated checks

Run these on the branch you will deploy. CI runs the same ones on every PR.

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

### 1.2 Check against the production Supabase project

Point `.env.local` at the Supabase project you are deploying to, then:

```bash
npm run test:e2e
```

It creates throw-away `e2e-*@example.com` accounts and checks, against the
real database, that:

- sign-up needs no confirmation email but grants no access,
- a pending account cannot give itself a role or read other profiles,
- a receptionist cannot approve, and a manager can,
- a manager cannot change their own role,
- rejecting deletes the account.

All 15 checks must print `PASS`. The script deletes its accounts even when a
check fails.

Then check the finance rules on the same project:

```bash
npm run test:e2e:finance
```

With a throw-away manager, receptionist and housekeeper it creates, edits
and cancels incomes and expenses dated January 2001 (a
month no real document uses), and checks totals,
split receipts, approvals, cancelling, report totals, fund balances, the audit
log and who may read or write what. At the end, also after a failure, it
deletes every test document, its audit rows, the `0101` number counters and
the accounts, and checks that nothing is left. Every check must print
`PASS`.

Then check the QR menu (FR-Q01–Q14):

```bash
npm run test:e2e:menu
```

As a guest without an account and as throw-away staff it reads the menu in every
language, sends orders (also the same order twice, wrong ones, a sold-out dish and a
paused kitchen), moves them through the kitchen, listens on Realtime, uploads a dish
picture, and sends 150 orders at once from 10 tables. At the end it deletes its
tables, orders, picture and accounts and checks that ordering is open and every dish
available. Every check must print `PASS`.

Set `NEXT_PUBLIC_SITE_URL` to the public address before printing QR codes: they lead
there.

To use "Chụp hóa đơn" (FR-F08) in production, set `GEMINI_API_KEY` in the
Vercel project's environment variables (server only).

"Đổi ngoại tệ" (FR-F21) needs no key. After the first deployment, open it and
check that it names Vietcombank as the source: the bank may refuse Vercel's servers,
and the screen then shows "Nguồn dự phòng" with a daily middle rate (ADR 0012).

### 1.3 Manual smoke test (local, against the same project)

Run `npm run dev` and go through this list in a browser. Use made-up
addresses such as `ten.thu@example.com`, and delete the accounts on
`/staff` or in the Supabase dashboard afterwards.

| #  | Step | Expected |
|----|------|----------|
| 1  | Open `/dashboard` while signed out | Redirected to `/login?next=/dashboard` |
| 2  | Sign in with a wrong password | "Email hoặc mật khẩu không đúng.", email kept |
| 3  | **Đăng ký** tab, passwords that differ | "Hai mật khẩu không khớp.", fields kept |
| 4  | **Đăng ký** with valid data | "Đăng ký thành công…" |
| 5  | Same email again | "Email này đã được đăng ký." |
| 6  | Sign in with the new account | "Tài khoản đang chờ quản lý duyệt…" |
| 7  | Sign in as manager → **Tài khoản** | The request is under **Chờ duyệt** with the requested role |
| 8  | **Duyệt** | Row moves to the staff list; the new account can sign in |
| 9  | Another sign-up → **Từ chối** → Cancel, then OK | Cancel keeps it; OK deletes it, and it can no longer sign in |
| 10 | **Thêm nhân viên** | "Đã tạo tài khoản…"; that account signs in at once |
| 11 | Sign in as receptionist → `/staff` | A line that says who may see the accounts; no **Thêm nhân viên**, no **Chờ duyệt** |
| 12 | **Đăng xuất**, then browser Back and reload | Stays on `/login` |
| 13 | Phone width (375 px): `/login`, `/dashboard`, `/staff` | No sideways scrolling; menu and **Đăng xuất** reachable |

### Inventory (Kho)

Apply the `inventory` migration (`npm run db:push`) **before** deploying the
code that needs it. Until then the inventory screens say that the tables are missing.

| # | Do | Expect |
|---|----|--------|
| 1 | **Mặt hàng** → add an item with "1 thùng = 24" | Numbered `VT-...` |
| 2 | **Tồn kho** → **Nhập kho**, 2 thùng, owed to a supplier | Stock 48; an unpaid expense in **Khoản chi**; the supplier is owed the total |
| 3 | **Xuất kho** more than there is | "Không đủ hàng", the save button is off |
| 4 | **Phiếu kho** → **Sửa** the receipt to 3 thùng | Stock 72; the same expense has the new total; the old version is under "Đã xóa" |
| 5 | On a phone: **Lập phiếu** → **Nhập kho** → **Chụp hóa đơn** | The lines are filled in; unknown names ask which item they are |
| 6 | **Phiếu kho** → **Xóa** the receipt and its expense | Stock 0, the document is only under "Đã xóa" |
| 7 | **Mặt hàng** → **Nhập từ Excel** with the filled template | Every row is shown first; then the receipt opens with the quantities |
| 8 | **Mặt hàng** → **Xóa** the item used above | Refused, offers **Ngừng dùng** |
| 9 | **Nhập xuất tồn** → **Xuất Excel** | The file opens in Excel; totals match the screen |

### Purchase requests (Đề xuất mua hàng)

Apply the `purchase_requests` migration (`npm run db:push`) **before** deploying
the code that needs it.

| # | Do | Expect |
|---|----|--------|
| 1 | As a receptionist: **Đề xuất mua hàng** → **Tạo đề xuất**, paste a product link and "10 khăn tắm - 85k", **Điền tự động** | Two items; the link gives name, picture and, from most shops, the price |
| 2 | **Gửi đề xuất** | Numbered `DX-...`, "Chờ duyệt", no **Duyệt** button for the receptionist |
| 3 | **Gửi link**, open it signed out, sign in as manager | Lands on that request |
| 4 | **Từ chối** without a reason, then with one | Refused; then "Từ chối" with the reason |
| 5 | As the receptionist: **Sửa**, change a quantity, save | "Chờ duyệt" again; it is on the manager's overview |
| 6 | As the manager: **Duyệt** | "Đã duyệt" with name and time; the receptionist can no longer edit or delete it |
| 7 | **Xuất Excel**, **In / PDF** | Links work in the file; the print is one upright form |

### Director (Giám đốc)

Apply the `director_role` and `director_access` migrations (`npm run db:push`) **before**
deploying: without them nobody can approve a purchase request.

| # | Do | Expect |
|---|----|--------|
| 1 | Sign in as the director, open every screen | All figures, also **Chấm công** and **Bảng lương**; no button to add, edit, delete or close |
| 2 | Open a pending purchase request | **Duyệt** and **Từ chối**, but no **Sửa** or **Xóa** |
| 3 | Stay on the overview while a receptionist sends a request | Within a minute a card with **Xem và duyệt**, and a number on the bell |
| 4 | **Xem và duyệt**, then **Duyệt** | The number goes down; **Xem đề xuất tiếp theo** if another one waits |
| 5 | Stay on the overview as a manager meanwhile | No card for the new request; within a minute after the approval a card **Đề xuất đã được duyệt** |

### Attendance (Chấm công)

Apply the `attendance`, `payroll` and `days_off_and_daily_pay` migrations (`npm run db:push`) **before**
deploying the code that needs them. Check the values of the symbols, `NB` and `O` above all, before the first month is
closed: they are fixed once used.

| # | Do | Expect |
|---|----|--------|
| 1 | As a manager: **Hồ sơ nhân viên** → add two people | Numbered `NV...` |
| 2 | **Chấm công** → **Ngày**: mark one, then everybody else with one button, **Lưu** | All marked; the overview shows the same numbers |
| 3 | **Tháng**: type `X+2`, copy cells from Excel, Ctrl+Z, **Lưu** | Totals follow; reload keeps what was saved |
| 4 | Change the same day in two tabs, save both | The second save shows both values and overwrites nothing |
| 5 | Phone width (390 px): **Tháng** → tap a person | A calendar to mark days; no sideways scrolling |
| 6 | **Chốt công** a finished month with empty days | Refused, with the days that are missing |
| 7 | **Xuất Excel**, **In** | Opens in Excel; A4 landscape on a printer that has A4 |
| 8 | As a receptionist | `/attendance` says that only managers and the director see it |
| 9 | **Bảng lương**: **Quy tắc**, then **Mức lương** for two people | The total follows; the arrow of a person shows the calculation |
| 10 | Close a month, then look at **Bảng lương** | **Quy tắc** and **Mức lương** are locked for that month |
| 11 | **Quy tắc** of a month: **Có lương**, then somebody with 3 days off | One day is taken off the pay; the month before is as it was |
| 12 | **Mức lương**: one person **Ngày** | The pay is the days worked × the wage; the day list says "tính lương theo ngày" |
| 13 | **Mức lương**: one person **Buổi** | The amount stays; the line below says what a full month brings in; days off are shown in "buổi" |

### Dishes with prices on incomes

Apply the `income_items` migration (`npm run db:push`) **before** deploying the code that needs it
(FR-F25, ADR 0024). It adds a column, a check and a function, and changes no income.

| # | Do | Expect |
|---|----|--------|
| 1 | **Khoản thu** → **Ghi khoản thu**: type the start of a dish, pick it, type the quantity | The price is filled in, the button carries the total |
| 2 | Save, then open the prices under the income in the list | Quantity, unit price and amount of every dish |
| 3 | **Từ ảnh**: a photo of a printed bill | Every line with its price; the total equals the one on the bill |
| 4 | Open an older income | Still its total and description, nothing else changed |
| 5 | **Báo cáo thu chi** → **Phân tích** | **Món đã bán** lists the dishes just written down |

### Sold goods, photos of bills, reports by day and week

Apply the migrations `sales_from_stock` and `receipt_files` (`npm run db:push`) **before** deploying the code
that needs them (FR-I15, FR-F26, FR-D12, ADR 0026, ADR 0027). They add three tables, two settings, a column on
stock documents, functions and triggers, and change no record. Sales leave the stock from the day of the
migration on; the day can be changed in **Khoản thu** → **Món trừ kho**.

| # | Do | Expect |
|---|----|--------|
| 1 | **Khoản thu** → photo of a bill with drinks | Under the form: what leaves the stock and what is left; a name that looks alike is asked about |
| 2 | Save it | "Đã trừ kho ..."; **Phiếu kho** has a goods issue "Bán hàng" with the same quantities |
| 3 | Change the quantity of a drink, then delete the income | The stock follows both times and ends where it was |
| 4 | Row → "..." → **Xem ảnh hóa đơn** (Drive connected, section 3.4) | The photo of the bill; it is also in Drive under the month |
| 5 | Switch the network off, add a photo, switch it on | The header counts it, then it is sent by itself |
| 6 | **Báo cáo thu chi** → period → **Ngày**, **Tuần** → **In / PDF** and **Xuất Excel** | Funds, incomes, expenses and stock; the balances match **Tài khoản quỹ** |

### Fish weighing book

Apply the `fish_weighing` migration (`npm run db:push`) **before** deploying the code that needs it
(FR-W01–W14, ADR 0025). It adds three tables, their functions and a trigger on new incomes, and changes no
record that is already there.

| # | Do | Expect |
|---|----|--------|
| 1 | On a phone: **Sổ cân cá** → **Đợt cân mới**, a box is full at 5 baskets, type 6 baskets | The table of the full box stays in sight; the sixth basket goes into the next number by itself |
| 2 | Take the last baskets back, then bring them back | The number goes down and up again; no empty number is left |
| 3 | Switch the network off, weigh a few baskets, close the page and open it again, then switch the network on | "Chờ mạng" with the number of changes; the baskets are still there; then "Đã lưu", each basket once |
| 4 | Open the lot: type the trader's kilos beside a box | The difference in kilos, with a likely reason |
| 5 | **Ghi khoản thu** | An income with the kilos and prices as items; the lot shows its number. An income of the same sum that was there before is offered instead |
| 6 | As a receptionist or the director | The book can be read, nothing can be changed |

### Money book of the fish

Apply the `finance_books` migration (`npm run db:push`) **before** deploying the code that needs it (FR-F29,
ADR 0029). It adds a column to four catalogues and the source, kinds of expense and department of the fish, and
changes no income or expense. Until the code is deployed, the old forms show the new kinds and "Tiền bán cá"
too; the database refuses to mix the books.

| # | Do | Expect |
|---|----|--------|
| 1 | Note the totals of **Báo cáo thu chi** and **Tài khoản quỹ** before, and look again after | The same figures |
| 2 | **Sổ cân cá** → a closed lot → **Ghi khoản thu** | "Ghi khoản thu cá", with the kilos and prices; it asks how it was paid, and for no fund |
| 3 | **Thu chi cá** → **Báo cáo**, **Thu**, **Chi** | The income is there, with the kilos sold and their average price |
| 4 | **Chi** → **Tạo khoản chi** | "Ai trả" says "Sếp trả cuối tháng"; saved so, it waits in "Cần xử lý" on the overview with "Ao cá" |
| 5 | **Tổng quan** | "Thu chi cá" is a line under the departments and in none of the figures above it |
| 6 | **Báo cáo thu chi**, **Khoản thu**, **Tài khoản quỹ** | Nothing of the fish |

### Money books of the areas

Apply `area_book_names` and `area_books` (`npm run db:push`, both at once) **before** deploying the code that needs
them (FR-F29, ADR 0033). They move the expenses of the garden, the ponds and the poultry from the resort's book to
their own and change no day, amount or payer; if one of them was paid from a fund of the resort, nothing
is moved and the message says so. Note the totals of the month for every department before, and compare after.

| # | Do | Expect |
|---|----|--------|
| 1 | **Tổng quan** | The areas side by side; the spending of the farm is the total noted before, that of the restaurant is lower by it |
| 2 | Tap an area, then **Tuần** and a column | Its result, departments and days follow; the funds stand under the restaurant only |
| 3 | **Thu chi vườn** → **Chi** | The expenses of the garden with their days and items; the switch above leads to the same month of another area |
| 4 | **Tài khoản quỹ** | The same balances as before |
| 5 | **Chi** of any area → **Nhập từ Excel** with a file entered before | Every sheet names its area, and nothing is new |

### Rice fields

Apply `field_book_name` and `field_book` (`npm run db:push`, both at once) **before** deploying the code that needs
them (FR-F29, ADR 0033). They add the book "Ruộng" with its department, kinds of expenses and source "Bán lúa", and
change no income or expense. Until the code is deployed, "Bán lúa" is missing from the sources of the garden.

| # | Do | Expect |
|---|----|--------|
| 1 | **Tổng quan** | "Vườn" with the same figures as "Trồng trọt" before, and "Ruộng" with "Chưa ghi khoản" |
| 2 | **Thu chi ruộng** → **Chi** → **Tạo khoản chi** | The kinds of the rice fields, "Ruộng" as department, "Sếp trả cuối tháng" |
| 3 | **Thu chi ruộng** → **Thu** → **Tạo khoản thu** | "Bán lúa" as source |

### Daily wage with paid days off

Apply `daily_wage_with_days_off` (`npm run db:push`) **before** deploying the code that needs it (FR-H20, ADR 0017).
It loosens one check and replaces one function; no pay changes until a manager gives a daily wage days off.

| # | Do | Expect |
|---|----|--------|
| 1 | **Bảng lương**, this month and a closed or paid month | The same totals as before |
| 2 | **Mức lương**: "Ngày", an amount and "2" days off for one person | The amount of a full month below the line; after saving, days worked and up to 2 days off are paid |

### Pay by the session, days off left for the next month only

Deploy the code **first**, then apply `pay_by_the_session` (`npm run db:push`) at once (FR-H17, FR-H19, ADR 0017). The code
reads a salary for one session a day as before until the migration has turned it into a wage for the session; the
older code would show half of that wage. In between, nobody can be changed to "Buổi".

| # | Do | Expect |
|---|----|--------|
| 1 | **Bảng lương**, a month that was paid | The same total as before |
| 2 | **Bảng lương**, this month: who works one session a day | "…/buổi", the sessions worked, "Không tính" for days off; the amount times the sessions is the pay |
| 3 | The same screen, once the month is marked to its last day | "Nghỉ bù tháng sau": the days off of the month less those taken, for a salary |
| 4 | The next month | Those days beside its own: "0/3 ngày" |

### Fish farming

Apply the `fish_farming` migration (`npm run db:push`) **before** deploying the code that needs it (FR-N01–N11,
ADR 0034). It adds three tables and a function and changes no record that is already there.

| # | Do | Expect |
|---|----|--------|
| 1 | **Nuôi cá** → **Thêm ao đầu tiên**, with its area and depth | The pond, empty, with "Bắt đầu vụ mới" |
| 2 | **Bắt đầu vụ mới** | The steps of the preparation with the kilos of lime for this pond |
| 3 | **Đo nước** → pH 6 | "Quá thấp" beside it at once; after saving, "Cần làm ngay" with the lime for this pond |
| 4 | **Xử lý nước** → lime | The job is gone; the next day it asks for a new reading |
| 5 | **Tổng quan** → **Cần xử lý** | One line with the jobs of all ponds |
| 6 | **Sổ nhật ký** → **In hoặc lưu PDF** | The form "Nhật ký nuôi" on A4 |
| 7 | As the director | Everything can be read, there is no button to write |

### Report by day and appearance

Needs no migration: the days are worked out from the incomes and expenses (ADR 0023), and income
sources are rows of a table that is already there (FR-F24).

| # | Do | Expect |
|---|----|--------|
| 1 | **Báo cáo thu chi** → **Theo ngày** → tap a day | Its incomes and expenses with the totals; the arrows open the days around it, Back closes it |
| 2 | Compare the total of the month with **Khoản thu** and **Khoản chi** | The same figures |
| 3 | **Khoản thu** → tap a filter button, then tap it again | Only that source, then everything |
| 4 | Sign in as housekeeping on a phone | No money figures on the overview; the bar has **Đề xuất**, **Tồn kho**, **Phiếu kho** |
| 5 | Account menu → **Tối**, reload, then **Sáng** | Dark from the first moment, then light |
| 6 | **Khoản thu** → **Thêm, sửa nguồn thu** → **Bán lúa** | It is on the list, and among the sources of **Ghi khoản thu** |

## 2. Supabase production project (once)

1. Create a project at [supabase.com](https://supabase.com). Pick a region
   close to the users, for example **Southeast Asia (Singapore)**.
2. Copy from **Project Settings → API Keys**: the project URL, the
   **publishable** key and a **secret** key.
3. Apply the migrations:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npm run db:push
   ```

   Or paste `supabase/migrations/*.sql` into the **SQL Editor** in file-name
   order.
4. **Authentication → Sign In / Providers → Email**:
   - turn **Confirm email** off;
   - turn **Allow new users to sign up** off (recommended). The app creates
     every account through the server-side Admin API (`signUp`,
     `createStaffAccount`, `npm run user:create`), and that keeps working when
     this is off. Turning it off stops anyone from creating accounts by
     calling the public Supabase Auth API with the publishable key.

     After changing it, run `npm run test:e2e` and smoke-test step 4 again.
5. **Authentication → URL Configuration**: set **Site URL** to the production
   domain, for example `https://resort.example.vn`. The app sends no auth
   emails, so this only matters if emails are turned on later.

Use a **separate** Supabase project for testing and Preview deployments, so
that tests and previews never touch real guests and bookings.

## 3. Vercel project (once)

### 3.1 With the dashboard

1. **Add New → Project** and import the GitHub repository.
2. Framework preset: **Next.js** (auto-detected). Keep the default build
   command (`npm run build`), install command and output directory.
3. **Settings → Build and Deployment → Node.js Version: 22.x**, the same as
   `.nvmrc`. `package.json` only says `>=22`, so set it here explicitly.
4. **Settings → Environment Variables**:

   | Name | Value | Environments |
   |------|-------|--------------|
   | `NEXT_PUBLIC_SUPABASE_URL` | production project URL | Production |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | production publishable key | Production |
   | `SUPABASE_SECRET_KEY` | production secret key, marked **Sensitive** | Production |
   | `GEMINI_API_KEY` | Gemini key for reading receipts, marked **Sensitive** | Production |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` | from section 3.4, of the type **Secret** | Production |
   | the first three names | values of the **test** project | Preview (and Development) |

5. The functions run in Singapore (`sin1`, set in `vercel.json`), next to the
   database. If the Supabase project is in another region, change it there:
   functions far from the database make every screen slow.
6. **Deploy**.

`NEXT_PUBLIC_*` values are built into the JavaScript bundle. After changing
one, **redeploy** so that the change takes effect.

### 3.2 With the CLI (optional)

```bash
npx vercel link
npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
npx vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY production
npx vercel env add SUPABASE_SECRET_KEY production --sensitive
npx vercel --prod
```

### 3.3 Domain

To use your own domain, add it under **Settings → Domains**, then update the
Supabase **Site URL** (section 2, step 5).

### 3.4 Google Drive for the photos of bills (once)

The photos go to the Drive of whoever does these steps (FR-F26, ADR 0026). Use the owner's Google account.

1. Open <https://console.cloud.google.com/auth/overview/personal>, choose **Create a new project** and
   **Desktop app**, accept the terms and continue. **Personal mode** matters: an ordinary project in
   "Testing" loses its access after 7 days.
2. **Download JSON**. The secret is not shown again after the window is closed.
3. Run `npm run drive:connect -- --client "<path of the JSON file>"`. The browser opens; choose the account
   that did step 1 and allow access to the files that the app makes. When the default browser is signed in
   to another account, paste the printed address into the right one.
4. The **Google Drive API** of a new project is off: the command opens its page. Press **Enable** and wait;
   the command goes on by itself and writes the three `GOOGLE_...` values to `.env.local`.
5. Copy the three values to Vercel (section 3.1, step 4) and redeploy. Delete the JSON file.

Without these values the app works and says that no photo is kept. When Google takes the access back
(after 6 months without use, or when it is removed under "Third-party apps" of the account), run step 3
again; photos wait on the phones until then.

## 4. First manager (once)

No one can sign in until there is a manager. Point `.env.local` at the
**production** Supabase project and run:

```bash
npm run user:create -- --email quanly@resort.vn --password "<at least 8 characters>" --role manager --name "Nguyễn Văn A"
```

Then point `.env.local` back at the test project. Other staff can then sign
up on `/login`, or the manager adds them on **Tài khoản → Thêm nhân viên**.

## 5. After the deploy

On the production URL, sign in as the manager and repeat steps 1, 2, 7, 11
and 12 of the [smoke test](#13-manual-smoke-test-local-against-the-same-project).
Check **Vercel → Logs** for errors such as `SUPABASE_SECRET_KEY` missing.

## 6. Releasing an update

1. Merge to `main` through a PR with green CI. Vercel deploys `main` to
   Production, and every PR gets a Preview URL that uses the test project.
2. If the release has new files in `supabase/migrations`, run
   `npm run db:push` against production **before** merging. Write
   migrations so that the code already live still works after they run
   (add columns first; remove old ones in a later release).
3. Run the [after-deploy checks](#5-after-the-deploy).

**Rolling back:** in **Vercel → Deployments**, open the last good
deployment and choose **Instant Rollback**. This does not undo database
migrations. To undo a migration, write a new one that reverses it.

## 7. Troubleshooting

| Symptom | Cause and fix |
|---------|---------------|
| "Missing Supabase environment variables" in the build or logs | `NEXT_PUBLIC_SUPABASE_URL` or the publishable key is missing for that environment; add it and redeploy |
| Đăng ký or **Thêm nhân viên** says the secret key is missing | Add `SUPABASE_SECRET_KEY` for that environment and redeploy |
| Sign-in says the tables are missing | Migrations were not applied to this project; run `npm run db:push` |
| Sign-in works but you are sent back to `/login` | The account is pending, locked or `guest`; check `public.profiles` |
| A photo of a bill keeps waiting | Tap the picture sign in the header: it says why (Drive full, access taken back, no network). It is tried again by itself every 5 minutes at most |
| Old Supabase values still used | `NEXT_PUBLIC_*` was changed without a redeploy |

## 8. Running on the free plans

The app is designed for Vercel Hobby and Supabase Free (NFR-12, ADR 0013). What
the plans do not give:

- **Commercial use**: Vercel's terms allow Hobby for "personal or non-commercial
  use" only. A resort that runs its business on it should plan for Vercel Pro
  or another host; Vercel can stop a project that breaks its terms.
- **Backups**: Supabase Free makes none, and "Xóa" in the app is permanent. Until
  backups are automatic, export the data regularly: the Excel report of each month,
  or a full copy with `npx supabase db dump --linked --data-only -f backup.sql`
  (needs Docker; keep the file private and out of Git).
- **Rest**: a Supabase project without use for a week is paused, and has to be
  started again from its dashboard. Think of this before closing for a season.

Once a week, look at **Usage** in Vercel (Active CPU: 4 hours a month) and in
Supabase (egress: 5 GB a month, database: 500 MB).

## 9. Known issues (test run of 2026-12-17)

Found by browser and API testing against a real Supabase project. Nothing
here blocks a deploy, but check this list before you release:

- After **Duyệt** or **Từ chối**, no confirmation message stays on screen: the
  message is part of the row, and the row disappears when the list refreshes.
  The change itself is saved.
- Sign-in always goes to `/dashboard`; it ignores `?next=`.
- Phone numbers are not checked for format (`abc!@#` is accepted).
- After **Đăng xuất**, a copy of the old session cookie still opens the
  console until its access token expires (60 minutes). Supabase revokes the
  session, but `getClaims()` checks the token locally. If this matters, check
  the session with `getUser()` on console pages, or shorten the JWT expiry
  in Supabase (**Project Settings → JWT**).
