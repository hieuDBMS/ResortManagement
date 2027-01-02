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
  /** Whose pay that is: "Lương cả tháng của 8 người", "Lương một ngày". */
  payOf: string;
};

/**
 * In the order of the questions that it answers: is it enough, what is missing, and what every
 * day to come has to bring. Nobody should have to compare two columns for that.
 */
export type RevenueTarget = {
  /** The month, up to the last day of a day or a week; or the longer period. */
  whole: TargetRow;
  /** "đã qua 1 trên 31 ngày"; null once it is over. */
  passed: string | null;
  /** The first day since when it has been enough; null where it is not, or not known. */
  since: string | null;
  /** What each day that is left of the month has to leave; null where nothing is missing. */
  ahead: { days: number; each: number } | null;
  /** The day or the week by itself, against its part of the pay. */
  part: TargetRow | null;
  /** Month by month, where the period has several. */
  months: TargetRow[];
  /** One month day by day: what came in and went out, and what is left of it all up to then. */
  days: Array<{ date: string; income: number; spent: number; left: number }>;
  pay: PayDue[];
  /** Small print: where the pay is from. */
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

/** "Dư 22.108.000 ₫", "Thiếu 50.072.000 ₫", "Còn thiếu ..." while there are days to come. */
export function gapText(row: TargetRow, running = false): string {
  const gap = gapOf(row);
  if (gap === 0) return "Vừa đủ";
  const name = gap > 0 ? "Dư" : running ? "Còn thiếu" : "Thiếu";
  return `${name} ${formatVND(Math.abs(gap))}`;
}

/** The answer in one sentence. */
export function verdictOf({ whole, passed }: RevenueTarget): string {
  const gap = gapText(whole, passed !== null);
  return gapOf(whole) < 0
    ? `${whole.name} ${gap.charAt(0).toLowerCase()}${gap.slice(1)} ${passed ? "nữa mới đủ" : "để"} trả lương.`
    : `${whole.name} đã đủ trả lương${gapOf(whole) > 0 ? `, dư ${formatVND(gapOf(whole))}` : ""}.`;
}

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
    const soFar: TargetRow = {
      ...rowOf(month.label, monthEntries, due.amount),
      payOf: wholeMonth(due),
    };
    const length = daysBetween(range.from, range.to);
    return {
      whole: soFar,
      passed: passedOf(month, lastDay),
      since: null,
      ahead: aheadOf(soFar, month, lastDay, today),
      part: {
        ...rowOf(nameOf(range), entries, total),
        payOf: length === 1 ? "Lương một ngày" : `Lương ${length} ngày`,
      },
      months: [],
      days: [],
      pay,
      notes: [
        ...payNotes(pay),
        "Lương một ngày là lương tháng chia đều cho các ngày trong tháng.",
        ...wageNote([...entries, ...monthEntries]),
      ],
    };
  }

  const months = parts.map(({ due, month, from, to, pay }) => {
    const all = from === month.from && to === month.to;
    return {
      ...rowOf(
        all ? month.label : label(from, to),
        inRange(entries, from, to),
        Math.round(pay),
      ),
      payOf: all ? wholeMonth(due) : `Lương ${daysBetween(from, to)} ngày`,
    };
  });
  const sum = (key: "income" | "spent") =>
    months.reduce((all, row) => all + row[key], 0);
  const begun = monthsOf(range).filter(({ from }) => from <= today).length;
  const cut = parts.some(
    ({ month, from, to }) => from > month.from || to < month.to,
  );
  const whole: TargetRow = {
    name: range.label,
    income: sum("income"),
    spent: sum("spent"),
    pay: total,
    payOf:
      months.length === 1
        ? months[0].payOf
        : cut
          ? `Lương ${parts.reduce((all, { from, to }) => all + daysBetween(from, to), 0)} ngày`
          : `Lương ${months.length} tháng`,
  };
  const single = range.kind === "month" ? parts[0].month : null;
  const days = single ? daysOf(report, range) : [];
  return {
    whole,
    passed: single
      ? passedOf(single, lastDay)
      : lastDay < range.to
        ? `tính đến ${dayMonth(lastDay)}`
        : null,
    since:
      days[days.findLastIndex(({ left }) => left < total) + 1]?.date ?? null,
    ahead: single ? aheadOf(whole, single, lastDay, today) : null,
    part: null,
    months: months.length > 1 ? months : [],
    days,
    pay,
    notes: [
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

/** "Ngày 01/01", "Tuần 28/12 – 03/01": the year stands beside it, with the month. */
const nameOf = ({ from, to }: ReportRange) =>
  from === to
    ? `Ngày ${dayMonth(from)}`
    : `Tuần ${dayMonth(from)}\u00a0–\u00a0${dayMonth(to)}`;

const wholeMonth = ({ people }: PayDue) =>
  `Lương cả tháng của ${people.filter(({ amount }) => amount !== null).length} người`;

const passedOf = (month: Period, lastDay: string) =>
  lastDay < month.to
    ? `đã qua ${daysBetween(month.from, lastDay)} trên ${month.days} ngày`
    : null;

const label = (from: string, to: string) =>
  `${dayMonth(from)} – ${dayMonth(to)}/${to.slice(0, 4)}`;

const wagesIn = (entries: FinanceEntry[]) =>
  entries.filter(
    ({ kind, category }) => kind === "expense" && category === WAGE_CATEGORY,
  );

function rowOf(
  name: string,
  entries: FinanceEntry[],
  pay: number,
): Omit<TargetRow, "payOf"> {
  const { income, expense } = totals(entries);
  return {
    name,
    income,
    spent: expense - totals(wagesIn(entries)).expense,
    pay,
  };
}

/** The days of a period that lie in one month, and their part of its pay. */
function partOf(due: PayDue, range: ReportRange) {
  const month = monthPeriod(due.month);
  const from = range.from > month.from ? range.from : month.from;
  const to = range.to < month.to ? range.to : month.to;
  return {
    due,
    month,
    from,
    to,
    pay: (due.amount * daysBetween(from, to)) / month.days,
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
  expected: "là dự kiến, theo chấm công và tháng trước",
};

function payNotes(pay: PayDue[]): string[] {
  const name = ({ month }: PayDue) => monthPeriod(month).label.toLowerCase();
  const unmarked = pay.reduce((sum, due) => sum + due.unmarked, 0);
  const missing = new Set(
    pay.flatMap(({ people }) =>
      people.filter(({ amount }) => amount === null).map(({ id }) => id),
    ),
  ).size;
  return [
    ...pay
      .filter(({ state }) => pay.length <= 2 || state === "expected")
      .map((due) => `Lương ${name(due)} ${STATE[due.state]}.`),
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
        "Khoản chi ghi là lương không tính vào chi ở đây, để không trừ lương hai lần.",
      ]
    : [];
}

/** While the month still runs, also seen from a day of it that is over. */
function aheadOf(
  row: Omit<TargetRow, "payOf">,
  month: Period,
  lastDay: string,
  today: string,
): RevenueTarget["ahead"] {
  const missing = row.pay - leftOf(row);
  if (today > month.to || lastDay >= month.to || missing <= 0) return null;
  const days = daysBetween(addDays(lastDay, 1), month.to);
  return { days, each: Math.ceil(missing / days / 1000) * 1000 };
}
