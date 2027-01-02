import type { PayDue } from "@/lib/attendance/pay-due";
import { dayMonth } from "@/lib/calendar";
import { BOOKS } from "@/lib/finance/books";
import { monthPeriod, type Period } from "@/lib/finance/period";
import {
  addDays,
  daysBetween,
  isSheetPeriod,
  monthsOf,
  type ReportRange,
} from "@/lib/finance/range";
import { inRange, totals } from "@/lib/finance/report";
import type { FinanceReport } from "@/lib/finance/report-data";
import { WAGE_CATEGORY } from "@/lib/finance/result";
import type { FinanceEntry } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * What a business has to take in so that it can pay its people (FR-D17): what is left of the
 * income after everything that was spent has to be enough for the pay of the month, and for
 * its part in a day or a week. Worked out like every other figure of the report, so the
 * screen, the paper and the Excel file cannot disagree.
 */
export type TargetRow = {
  name: string;
  income: number;
  /** Without pay that is written down as an expense: that is in `pay` already. */
  spent: number;
  pay: number;
};

export type RevenueTarget = {
  /** The period; a day or a week also has the month up to then. */
  rows: TargetRow[];
  /** Month by month, where the period has several. */
  months: TargetRow[];
  /** One month day by day: what came in and went out, and what is left of it all up to then. */
  days: Array<{ date: string; income: number; spent: number; left: number }>;
  pay: PayDue[];
  notes: string[];
};

/** What is there to pay the people with; below zero when more was spent than came in. */
export const leftOf = ({
  income,
  spent,
}: Pick<TargetRow, "income" | "spent">) => income - spent;
export const gapOf = (row: TargetRow) => leftOf(row) - row.pay;
/** 1 is enough; 1.39 is 39% more than that. Nothing left is 0, never less. */
export const reachedOf = (row: TargetRow) => Math.max(0, leftOf(row)) / row.pay;

/** "Vượt 22.108.000 ₫", "Thiếu 50.072.000 ₫", "Vừa đủ". */
export function gapText(row: TargetRow): string {
  const gap = gapOf(row);
  return gap === 0
    ? "Vừa đủ"
    : `${gap > 0 ? "Vượt" : "Thiếu"} ${formatVND(Math.abs(gap))}`;
}

/** What is left, in words when it is a loss: never a minus (FR-D15). */
export const leftText = (row: TargetRow): string =>
  `${leftOf(row) < 0 ? "Lỗ " : ""}${formatVND(Math.abs(leftOf(row)))}`;

type Report = Pick<FinanceReport, "entries" | "monthEntries" | "lastDay">;

/**
 * The months whose pay the target needs; none where the report has no target. Of a longer
 * period those that have begun and have something written down: a month before the books were
 * kept would only look like a failure.
 */
export function targetMonths(
  range: ReportRange,
  today: string,
  {
    book,
    entries,
    trend,
    lastDay,
  }: Pick<FinanceReport, "book" | "entries" | "trend" | "lastDay">,
): string[] {
  if (!BOOKS[book].target) return [];
  const now = today.slice(0, 7);
  const keys = monthsOf(range).map(({ key }) => key);
  if (isSheetPeriod(range)) {
    const written = trend.at(-1)?.values.some((value) => value > 0);
    return written || lastDay.startsWith(now) ? keys : [];
  }
  return keys.filter(
    (key) =>
      key === now ||
      (key < now && entries.some((e) => e.entry_date.startsWith(key))),
  );
}

/** Null when the attendance does not say what has to be paid. */
export function revenueTarget({
  range,
  today,
  report,
  pay: known,
}: {
  range: ReportRange;
  today: string;
  report: Report;
  /** Of `targetMonths`, without those of which nothing is known. */
  pay: PayDue[];
}): RevenueTarget | null {
  const pay = known.filter(({ amount }) => amount > 0);
  const parts = pay.map((due) => partOf(due, range));
  const total = Math.round(parts.reduce((sum, part) => sum + part.pay, 0));
  if (total === 0) return null;
  const { entries, monthEntries, lastDay } = report;

  if (isSheetPeriod(range)) {
    // A week with a month missing would have too low a target.
    const month = monthPeriod(lastDay.slice(0, 7));
    const due = pay.find((one) => one.month === month.key);
    if (!due || pay.length < monthsOf(range).length) return null;
    const soFar = rowOf(
      lastDay === month.to
        ? month.label
        : `${month.label}, đến ${dayMonth(lastDay)}`,
      monthEntries,
      due.amount,
    );
    return {
      rows: [rowOf(range.label, entries, total), soFar],
      months: [],
      days: [],
      pay,
      notes: [
        ...leftNote(soFar, month, lastDay, today),
        ...payNotes(pay),
        "Lương một ngày là lương cả tháng chia cho số ngày trong tháng.",
        ...wageNote([...entries, ...monthEntries]),
      ],
    };
  }

  const months = parts.map(({ month, from, to, pay }) =>
    rowOf(
      from === month.from && to === month.to ? month.label : label(from, to),
      inRange(entries, from, to),
      Math.round(pay),
    ),
  );
  const sum = (key: "income" | "spent") =>
    months.reduce((all, row) => all + row[key], 0);
  const whole: TargetRow = {
    name: range.label,
    income: sum("income"),
    spent: sum("spent"),
    pay: total,
  };
  const days = range.kind === "month" ? daysOf(report, range) : [];
  const begun = monthsOf(range).filter(({ from }) => from <= today).length;
  const cut = parts.some(
    ({ month, from, to }) => from > month.from || to < month.to,
  );
  return {
    rows: [whole],
    months: months.length > 1 ? months : [],
    days,
    pay,
    // What to do comes first, then where the figures are from.
    notes: [
      `Doanh thu cần đạt là ${formatVND(whole.spent + total)}, gồm chi phí đã ghi và lương.`,
      ...metNote(whole, days),
      ...(range.kind === "month"
        ? leftNote(whole, parts[0].month, lastDay, today)
        : []),
      ...payNotes(pay),
      ...wageNote(parts.flatMap(({ from, to }) => inRange(entries, from, to))),
      ...(cut
        ? ["Tháng không tính đủ ngày thì lấy phần lương của những ngày đó."]
        : []),
      ...(months.length < begun
        ? ["Chỉ tính tháng đã ghi thu chi và có chấm công."]
        : []),
    ],
  };
}

const label = (from: string, to: string) =>
  `${dayMonth(from)} – ${dayMonth(to)}/${to.slice(0, 4)}`;

const wagesIn = (entries: FinanceEntry[]) =>
  entries.filter(
    ({ kind, category }) => kind === "expense" && category === WAGE_CATEGORY,
  );

function rowOf(name: string, entries: FinanceEntry[], pay: number): TargetRow {
  const { income, expense } = totals(entries);
  return {
    name,
    income,
    spent: expense - totals(wagesIn(entries)).expense,
    pay,
  };
}

/** The days of a period that lie in one month, and their part of its pay. */
function partOf({ month: key, amount }: PayDue, range: ReportRange) {
  const month = monthPeriod(key);
  const from = range.from > month.from ? range.from : month.from;
  const to = range.to < month.to ? range.to : month.to;
  return {
    month,
    from,
    to,
    pay: (amount * daysBetween(from, to)) / month.days,
  };
}

function daysOf(
  { entries, lastDay }: Report,
  { from }: ReportRange,
): RevenueTarget["days"] {
  const last = [lastDay, ...entries.map((e) => e.entry_date)].sort().at(-1)!;
  let left = 0;
  return Array.from({ length: daysBetween(from, last) }, (_, i) => {
    const date = addDays(from, i);
    const { income, spent } = rowOf("", inRange(entries, date, date), 0);
    left += income - spent;
    return { date, income, spent, left };
  });
}

const STATE: Record<PayDue["state"], string> = {
  closed: "đã chốt công",
  counted: "tính từ chấm công, chưa chốt",
  // The sheet of the Excel file says it for every person.
  expected: "dự kiến theo chấm công và tháng trước",
};

function payNotes(pay: PayDue[]): string[] {
  const name = ({ month }: PayDue) => monthPeriod(month).label.toLowerCase();
  const unmarked = pay.reduce((sum, due) => sum + due.unmarked, 0);
  const missing = new Set(
    pay.flatMap(({ people }) =>
      people.filter(({ amount }) => amount === null).map(({ id }) => id),
    ),
  ).size;
  const expected = pay.filter(({ state }) => state === "expected");
  return [
    ...(pay.length <= 2
      ? pay.map(
          (due) =>
            `Lương ${name(due)} của ${due.people.length} nhân viên là ${formatVND(due.amount)}, ${STATE[due.state]}.`,
        )
      : expected.map((due) => `Lương ${name(due)} là ${STATE.expected}.`)),
    ...(unmarked > 0
      ? [`Còn ${unmarked} ngày chưa chấm công, tạm tính là có đi làm.`]
      : []),
    ...(missing > 0 ? [`Chưa gồm ${missing} người chưa có mức lương.`] : []),
  ];
}

/** Said where nobody would look for it: the expenses here are lower than in the report. */
function wageNote(entries: FinanceEntry[]): string[] {
  return wagesIn(entries).length > 0
    ? [
        "Khoản chi ghi là lương không trừ thêm lần nữa, vì đã có trong lương phải trả.",
      ]
    : [];
}

/** Since when it has been enough: a large expense later can take that away again. */
const metNote = ({ pay }: TargetRow, days: RevenueTarget["days"]): string[] => {
  const met = days[days.findLastIndex(({ left }) => left < pay) + 1];
  return met
    ? [`Từ ngày ${dayMonth(met.date)}, tiền còn lại đã đủ trả lương.`]
    : [];
};

/** What every day to come has to leave; only said of now, not of a day gone by. */
function leftNote(
  row: TargetRow,
  month: Period,
  lastDay: string,
  today: string,
): string[] {
  if (lastDay !== today || today >= month.to || gapOf(row) >= 0) return [];
  const days = daysBetween(addDays(today, 1), month.to);
  const each = Math.ceil(-gapOf(row) / days / 1000) * 1000;
  return [
    `Còn ${days} ngày, mỗi ngày thu phải hơn chi ${formatVND(each)} mới đủ trả lương ${month.label.toLowerCase()}.`,
  ];
}
