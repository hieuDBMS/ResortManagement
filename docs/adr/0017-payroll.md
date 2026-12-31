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
- **Days off that are not taken become time off in lieu for the next month**, not money (2026-12-29, changed
  2026-12-31). A month leaves them once it is over and fully marked, for people who were here all of it.
  They do not add up: a month leaves what it gave itself and was not taken, never what was brought into it.
  First they were added up without an end, which made each month depend on all before it, back to the last closed one.
  Now `days_off_carried()` looks at one month only, with the rules and pay of its closing if it is closed
  (`payroll_rates()` gives those of an open one, without anything brought in).
- **Some people are paid by the day** (2026-12-29). `employee_pay` has either a monthly salary or a
  daily wage. A wage is paid for the days worked, half days by half; there is no paid day
  off, annual leave or holiday, and nothing is taken off. A blank day filled in with one press becomes a day off for them: a full day
  would be money for a day nobody saw. Overtime uses the wage as the daily pay.
- **A daily wage may have paid days off** (2026-12-31). The resort pays most of the restaurant a round amount for
  a day and still gives them days off. A monthly salary cannot say that: divided by the days of the month it is
  another amount in a month of 28, 30 or 31 days. So `days_off` beside a `daily_wage` means days off that are paid at
  the wage, and such a person is treated like one with a salary in all else (leave, holidays, days left for the next month). An empty
  `days_off` keeps meaning "only the days worked", so nobody's pay changed.
- **Some people are paid by the session** (2026-12-29, changed 2026-12-31). `half_day` makes half a day their whole
  one, and `daily_wage` is then the amount for a session: a session worked leaves no half day off, a whole day counts
  as two, and days off are paid only if they are given beside the wage, in sessions. First such a person had half
  of a salary with two sessions off; the owner agreed on an amount for the session and no days off. The migration turned
  the salary into what a session was worth in a month of 30 days. The sums stay in days; only the texts and
  the Excel file speak of sessions, so that amount times sessions is the pay.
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
