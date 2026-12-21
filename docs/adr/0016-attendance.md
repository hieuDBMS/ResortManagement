# 0016. Attendance: one symbol a day, saved together, closed by month

- Status: accepted
- Date: 2026-12-21
- Builds on: [ADR 0009](0009-fresh-and-offline-safe-screens.md),
  [ADR 0010](0010-slow-network-and-safe-resave.md),
  [ADR 0011](0011-detailed-excel-with-native-chart.md)

## Context

The resort keeps a paper or Excel timesheet: a row per employee, a column per day
and a symbol in each cell. The manager wants the same in the app, by hand or from a
file (FR-H01 to FR-H10). Pay is worked out from it, so a finished month must not
change unnoticed. Most employees never open the app.

## Decision

- **An employee is not an account.** `employees` has no link to `profiles`.
- **One row per person and day, one symbol per row.** No row means "Chưa chấm",
  never "absent". Overtime, times and a note are extras of that row.
- **What a symbol is worth is data**, in `attendance_codes`, and is fixed by the
  database once the symbol is used. Totals are computed, never stored.
- **Work on a day off is `OFF+8`**, on a holiday `L+8`: overtime of its own kind, so the
  day is not counted twice.
- **Changes wait in the browser** until "Lưu", with undo, and survive a reload of the
  tab. `save_attendance()` takes all of them or none.
- **A version per day.** A change names the version that was on the screen. If somebody
  else changed that day, nothing is saved and the screen shows both values. A
  day that already is as asked is fine, so sending twice is safe.
- **The database closes the month.** Saving and closing lock the same row. A closed
  month refuses every change and keeps a copy of the names and departments of that
  time. Opening it again needs a reason.
- **A month is read as one JSON value**, because rows would pass the limit of 1000
  per answer at about 33 employees.
- **No grid library.** The grid is our own table with one focused cell: small, and it
  follows our rules for phones.

## Consequences

- Managers only, for now: there is no approval step and no view for employees.
- A wrong value of a used symbol cannot be corrected, only replaced by a new symbol.
  The resort has to confirm the values before the first month is closed.
- An Excel import (FR-H06, FR-H07) has to fill the same unsaved changes, so it needs
  no second way to save.
- Pay is not worked out here, see [ADR 0017](0017-payroll.md).
