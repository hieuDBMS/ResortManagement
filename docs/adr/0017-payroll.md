# 0017. Payroll: worked out from attendance, never stored

- Status: accepted
- Date: 2026-12-21, changed 2026-12-29 and 2026-12-31
- Builds on: [ADR 0016](0016-attendance.md),
  [ADR 0011](0011-detailed-excel-with-native-chart.md)

## Context

The resort pays a fixed monthly salary. Overtime is paid at a multiple of the basic
pay that the manager wants to set. Each employee may take a number of days off per
month and chooses the days, so there is no fixed weekday off. Until now this was
an Excel file with three departments: Nhà hàng, Vườn and Ao tôm.

## Decision

- **Pay is computed, not stored**, by `payrollOf()`, from the marked days, the rules and
  the salary. Screen and Excel file use the same function.
- **A day is worth salary / days of the month.** Whoever works every day of the month gets
  exactly the salary, in a month of any length. The total in the resort's
  own file (182.491.667 ₫ for November) also fits a division by 30.
- **Days off are paid up to the allowance** (changed 2026-12-29). More are taken off the pay,
  by the day; the free half of a half day is half a day off. Sick, unpaid and unexcused
  days are never paid and do not use up the allowance. From 2026-12-22 to 2026-12-29 the
  days off were allowed but not paid, and November 2026 was paid that way. So this is a
  part of the rules (`days_off_paid`), which hold from a month on: changing it for
  everybody at once would have changed a month that was paid.
- **Days off that are not taken become time off in lieu**, not money (2026-12-29). A month
  adds them once it is over and fully marked, for people who were here all of it.
  The days of a month are used before those saved. The balance is worked out, not stored:
  `days_off_carried()` asks for the terms of the month before, which carry the balance
  brought into that one, and stops at a closed month, whose copy has it. A debt is never
  carried: days over the balance were already taken off the pay.
- **Some people are paid by the day** (2026-12-29). `employee_pay` has either a monthly salary or a
  daily wage. A wage is paid for the days worked, half days by half; there is no paid day
  off, annual leave or holiday, nothing is taken off, and no days are saved (those saved
  before stay). A blank day filled in with one press becomes a day off for them: a full day
  would be money for a day nobody saw. Overtime uses the wage as the daily pay.
- **A daily wage may have paid days off** (2026-12-31). The resort pays most of the restaurant a round amount for
  a day and still gives them days off. A monthly salary cannot say that: divided by the days of the month it is
  another amount in a month of 28, 30 or 31 days. So `days_off` beside a `daily_wage` means days off that are paid at
  the wage, and such a person is treated like one with a salary in all else (leave, holidays, days saved). An empty
  `days_off` keeps meaning "only the days worked", so nobody's pay changed.
- **Some people work one session a day** (2026-12-29). `half_day` makes half a day their whole
  one: a session worked leaves no half day off, a day off is half a day, and the days allowed
  are as many sessions. The salary stays that of whole days, as in the resort's own file, so
  the pay of a session is the same as before and November did not change; the form
  says what a full month brings in. The sums stay in days; only the texts speak of sessions.
- **Overtime** = hours × (daily pay / hours per day) × a rate, one rate each for ordinary
  days, days off and holidays.
- **Rules and salaries hold from a month on** (`payroll_rules`, `employee_pay`), so a raise
  does not change earlier months. An employee can have an own number of days off.
- **Closing a month keeps a copy** of rules and salaries, by a trigger on
  `attendance_periods`. Opening it again drops the copy.
- **Nothing is assumed about money.** Without rules or a salary the pay is "Chưa tính",
  never 0. Two days off a month are the standard of the
  resort (confirmed by the owner) and hold until other rules are saved.

## Consequences

- The manager confirms the rules and enters the salaries once before the first payroll.
- Payroll writes no expense: what is paid out is still recorded under "Khoản chi",
  as the resort does today.
- Allowances, bonuses, advances, insurance and tax are not part of it.
- Amounts are rounded to 1 ₫ per person and part; totals add up the rounded amounts.
