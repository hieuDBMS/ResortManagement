# 0017. Payroll: worked out from attendance, never stored

- Status: accepted
- Date: 2026-12-21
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
- **Days off are allowed, not paid** (changed 2026-12-22; first, days within the allowance
  were paid). The allowance is how many days off a month are fine; more are shown as over
  it. The free half of a half day is half a day off. Sick, unpaid and unexcused days are
  not paid either and do not use up the allowance.
- **Overtime** = hours × (daily pay / hours per day) × a rate, one rate each for ordinary
  days, days off and holidays.
- **Unused days off** pay extra only if the manager sets a rate, and only for a whole,
  fully marked month that is over.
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
