# Attendance plan (chấm công)

> Status: steps 1, 2 and 4 are built (2026-12-21); step 3, the Excel import, waits for the resort's file. Requested by: hieuminh.
> Requirements: FR-H01 to FR-H10 in [requirements.md](requirements.md).
> Decisions: [ADR 0016](adr/0016-attendance.md).

## 1. Goal and scope

A manager records who worked each day in about a minute, by hand or from an Excel
file, and closes the month with a timesheet that can be printed, signed and used to
work out pay.

| In this plan | Later, only if asked |
|--------------|----------------------|
| Employee records, also for people without an account | Advances, bonuses, writing salaries as expenses |
| Marking a day, marking a month, overtime | Shift planning, leave requests and leave balance |
| Filling in from Excel | Staff clocking in themselves (QR, GPS), direct link to a fingerprint machine |
| Closing a month, summary, Excel file, print | Staff seeing their own timesheet (would need accounts) |

## 2. Main decisions

1. **An employee is not an account.** A `profiles` row needs a sign-in, but gardeners,
   cooks and guards may never open the app. A new `employees` table holds them,
   without any link to accounts (confirmed by the owner, 2026-12-21).
2. **One symbol per person per day**, as on the paper timesheet: `X`, `X/2`, `P`...
   Overtime, times in and out and a note are optional extras.
3. **Empty means "not marked yet"**, never "absent". The app does not guess: the manager
   fills the rest with one button and sees it before saving.
4. **Excel fills the same grid.** Changes from a file wait in the grid, highlighted, until
   the manager saves. There is one way to save, so one set of rules.
5. **Explicit save, no autosave.** A bar shows "12 thay đổi · Hoàn tác · Lưu". This follows
   ADR 0009 and needs few server calls (NFR-12).
6. **A closed month cannot change**, enforced by the database, until a manager opens it
   again with a reason.

### Symbols at first

| Symbol | Meaning | Work days | Paid days | Group |
|--------|---------|-----------|-----------|-------|
| `X` | Đủ công | 1 | 1 | work |
| `X/2` | Nửa công | 0.5 | 0.5 | work |
| `X/P` | Nửa công, nửa phép | 0.5 | 1 | work |
| `CT` | Công tác | 1 | 1 | work |
| `P` | Nghỉ phép năm | 0 | 1 | paid leave |
| `L` | Nghỉ lễ | 0 | 1 | paid leave |
| `NB` | Nghỉ bù | 0 | 0 | rest |
| `OFF` | Ngày nghỉ | 0 | 0 | rest |
| `O` | Nghỉ ốm | 0 | 0 | sick, counted apart |
| `K` | Nghỉ không lương | 0 | 0 | unpaid |
| `KP` | Vắng không phép | 0 | 0 | absent |

Managers can add symbols and change names. The day values of a symbol are fixed once it
is used, so old months keep their totals. The resort should confirm the values,
`NB` and `O` above all, before the first month is closed.

`X+2` means a full day and 2 hours of overtime, in the grid and in Excel. Overtime
is counted in three kinds: ordinary day, weekly day off, public holiday. The kind is proposed from
the holiday list and the employee's usual day off, and can be corrected.
Work on a day off or a holiday is written `OFF+8` or `L+8`, not `X`, so the day is not
paid twice.

## 3. Screens

The menu group "Nhân viên" gets three entries:

| Entry | Route | Content |
|-------|-------|---------|
| Chấm công | `/attendance` | Day and month view, Excel, closing |
| Hồ sơ nhân viên | `/attendance/employees` | Employee records |
| Tài khoản | `/staff` | Today's "Nhân viên" screen, only renamed |

The overview gets one card, "Chấm công hôm nay": marked, absent, not marked yet.

### 3.1 Day view: the daily job, designed for a phone

```text
┌────────────────────────────────────┐
│ Chấm công             [Ngày|Tháng] │
│ ‹  Thứ Hai, 21/12/2026  ›  Hôm nay │
│ 32/38 đã chấm  ▓▓▓▓▓▓▓▓▓░░         │
│ [Tìm tên...]        [Bộ phận: tất cả]│
│ [✓ Đủ công cho 6 người chưa chấm]  │
├────────────────────────────────────┤
│ BUỒNG PHÒNG · 12 người             │
│ Nguyễn Thị A            ● Đủ công  │
│ [ X ] [X/2] [ P ] [OFF] [ ⋯ ]      │
│ Trần Văn B           ○ Chưa chấm   │
│ [ X ] [X/2] [ P ] [OFF] [ ⋯ ]      │
├────────────────────────────────────┤
│ 7 thay đổi       Hoàn tác   [ Lưu ]│
└────────────────────────────────────┘
```

- One tap marks a person; tapping the same symbol again clears it. Buttons are 44 px high.
- "⋯" opens a sheet with all symbols, overtime, times in and out, and a note.
- Typical day: one tap for everybody, then change the two or three exceptions, then save.
- On a wide screen the same list becomes a table.

### 3.2 Month view: a grid as fast as Excel

```text
 Tháng 12/2026 · Đang mở    [Nhập Excel] [Xuất Excel] [Chốt công]
┌──────────────┬──┬──┬──┬──┬──┬──┬───┬──┬─────┬────┬───┬─────┐
│ Nhân viên    │T3│T4│T5│T6│T7│CN│...│T5│ Công│Phép│Ốm │T.ca │
│              │ 1│ 2│ 3│ 4│ 5│ 6│   │31│     │    │   │     │
├──────────────┼──┼──┼──┼──┼──┼──┼───┼──┼─────┼────┼───┼─────┤
│ Nguyễn Thị A │X │X │P │X │X │X │   │  │ 17  │ 1  │ 0 │ 2h  │
│ Trần Văn B   │X │KP│X │X │X │X │   │  │ 16,5│ 0  │ 0 │ 0h  │
└──────────────┴──┴──┴──┴──┴──┴──┴───┴──┴─────┴────┴───┴─────┘
```

- Name column, day row and totals stay in place; only the grid scrolls, never the page.
- Keyboard: arrows, type a symbol, Shift + arrows to select, Delete, Ctrl+C / Ctrl+V
  (also from Excel), Ctrl+Z, Ctrl+S. Mouse: drag over cells, then choose a symbol.
- Rest days are shaded, holidays carry their name, today is marked, unsaved cells have a corner mark.
- Days before the start date or after the last day of an employee cannot be marked.
- Colour is only an extra: every cell shows its symbol, with the meaning for screen readers.
- On a phone the grid becomes a list of people with their totals; tapping one opens
  a calendar of seven columns to mark days.

### 3.3 Filling in from Excel

1. **Choose a file.** "Tải file mẫu" gives the month on screen with codes and names
   already filled in, and a sheet that explains the symbols. A resort's own file also works when it has
   a name or code column and columns for the days 1 to 31.
2. **Match.** The month is read from the file and confirmed. People match by code,
   else by the same name with accents. Two people with one name, or an unknown name,
   are asked about; an unknown name can be added as a new employee.
   Unknown symbols (`+`, `1`, `8`) are mapped once and can be remembered.
3. **Check.** The preview counts new, changed, unchanged and faulty cells, faults first.
   The default is to fill only empty cells; "Ghi đè theo file" is a choice. An empty cell
   in the file never deletes anything.
4. **Save.** The cells land in the grid as unsaved changes. The manager looks and saves.

Excel turns `1/2` into a date, so the symbol for half a day is `X/2`, template
cells are formatted as text, and a date in a day cell is asked about, not guessed.

The file is read in the browser with `read-excel-file`, as in FR-I14.
Files of a fingerprint machine (one row per time in or out) differ per brand. Support
for one is added once we have a real sample.

### 3.4 Closing a month

"Chốt công" lists what is still open (empty cells, absence without a note, more than 40 hours of overtime
in a month) with a link to each cell. Empty cells block closing; the rest only warns.
A closed month is read-only, and shows who closed it and when. "Mở lại" needs a reason.

The Excel file has three sheets: timesheet, summary per person, and details of overtime and notes.
The printed form is A4 landscape with places to sign.

### 3.5 Every state

Skeletons have the size of the grid (NFR-13). No employees yet: "Thêm nhân viên" and
"Nhập từ Excel". Lost network: marking goes on, saving waits. Unsaved changes survive a reload
and are asked about before leaving. If somebody else changed a cell meanwhile, nothing
is overwritten: both values are shown and the manager chooses.

## 4. Data model

| Table | Columns | Rules |
|-------|---------|-------|
| `employees` | `code` (NV001) unique, `full_name`, `department_id`, `job_title`, `phone`, `start_date`, `end_date`, `usual_day_off` | Deleted only without attendance; otherwise set the last day |
| `attendance_codes` | `code` unique, `name`, `category`, `work_days`, `paid_days`, `sort_order` (step 3 adds remembered spellings), `is_active` | Values fixed once used |
| `holidays` | `day` primary key, `name` | Entered by the manager each year; no dates are assumed |
| `attendance_days` | `employee_id`, `work_date`, `code_id`, `overtime_minutes`, `overtime_kind`, `time_in`, `time_out`, `note`, `version` | One row per person and day; a night shift belongs to the day it starts |
| `attendance_periods` | `month` primary key, `closed_at`, `closed_by`, `people` | `people` keeps names and departments as they were at closing |

Every row has a symbol; clearing a cell deletes its row. Totals are always computed from `attendance_days`, never stored.
No ID number or bank account is kept. Salaries came later, in tables of their own
([ADR 0017](adr/0017-payroll.md)).

Functions, all checking `is_manager()`:

- `attendance_month(month)`: the month as one compact JSON value. Plain rows would pass the 1000-row limit
  of Supabase at about 33 people. Called with `{ get: true }`.
- `save_attendance(month, changes)`: all changes or none, in one transaction. It locks
  the month, refuses a closed one and compares `version` per cell. Sending the
  same changes again changes nothing, so a lost answer is harmless.
- `close_attendance(month)` and `reopen_attendance(month, reason)`.

Access: only managers read and write. The app has no direct write access to
`attendance_days` and `attendance_periods`. Every change goes to `audit_log`.

## 5. Code

| Place | Content |
|-------|---------|
| `supabase/migrations/*_attendance.sql` | Tables, functions, policies, first symbols |
| `src/lib/attendance/` | `types`, `queries`, `data` (`ATTENDANCE_TAG`), `forms`, `errors`, `days.ts` (reads `X+2`, totals), `draft.ts` (changes, undo), `workbook.ts`; step 3 adds `import.ts` and `import-template.ts` |
| `src/components/attendance/` | Day list, month grid, phone calendar, cell sheet, save bar, import sheet, closing dialog |
| `src/app/(manager)/attendance/` | Screens, Server Actions, routes for template and export |

- Reused: `DataTable`, `RecordSheet`, `FormFooter`, `StatusBadge`, `usePart`, `useRowLimit`, `downloadFile`.
- No new package. The grid is our own `role="grid"` table: a grid library is large and would
  not follow our phone rules.
- `/attendance` is added to `PROTECTED_PREFIXES`; its links do not load data ahead (ADR 0013).
- ADR 0016 records decisions 1, 3, 4 and 6 of section 2 together with the code.

## 6. Steps

Each step is one pull request that can be used on its own.

| # | Content | IDs | Done when |
|---|---------|-----|-----------|
| 1 | Migration, employee records, menu | FR-H01, FR-H02 | An employee without an account can be added; a receptionist reads nothing |
| 2 | Day view, month grid, save, dashboard card | FR-H03 to FR-H05, FR-H10 | 40 people are marked in under a minute on a 390 px phone |
| 3 | Template and import from Excel | FR-H06, FR-H07 | The resort's own file of a past month gives the same totals as on paper |
| 4 | Closing, summary, Excel file, print | FR-H08, FR-H09 | A closed month refuses every write, also from a second open tab |

Tests:

- SQL in PGlite (`supabase/tests`): access per role, closed month, two people saving the same cell, dates outside employment, saving twice.
- Units: `X+2`, totals with half days, `1/2` read as a date, 31 in a short month, two equal names, pasted cells.
- By hand: 320, 390, 768 and 1440 px, keyboard only, offline, and the exported file opened in Excel (ADR 0011).

## 7. Risks

| Risk | Answer |
|------|--------|
| 50 people × 31 days is slow on a weak computer | Rows are memoised, one cell takes focus; measured in step 2 before more is added |
| The resort's Excel file has merged cells or several tables | Get a real file before step 3 |
| Symbol values do not match how the resort pays | Confirmed in step 1; changing them later needs new symbols |
| Free plan limits | One read per month and one write per save. 40 people make about 14,600 rows a year, plus their audit entries |

## 8. Questions for the resort

Without an answer the default is built.

| # | Question | Default |
|---|----------|---------|
| 1 | Is there an Excel file in use, or a fingerprint machine? A real file is needed before step 3. | Our template, and files with days in columns |
| 2 | Who marks attendance? | Managers only |
| 3 | Do the symbols and their values fit, `NB` and `O` above all? | The table in section 2 |
| 4 | Is pay to be worked out in the app later? | Answered 2026-12-21: yes, see FR-H11 to FR-H15 and [ADR 0017](adr/0017-payroll.md) |
