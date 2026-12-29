import { dayMonth } from "@/lib/calendar";
import { bookFacts, quietDays, type DayTotal } from "@/lib/finance/day-book";
import {
  margin,
  topEntries,
  type BreakdownRow,
  type Totals,
} from "@/lib/finance/report";
import type { FinanceEntry } from "@/lib/finance/types";
import { resultName } from "@/lib/finance/result";
import { formatCompactVND, formatPercent } from "@/lib/format";

/**
 * Short remarks on what stands out in the report. Fixed rules, no guessing:
 * a change must be large both in percent and in money to be mentioned.
 */

export type Insight = {
  tone: "good" | "warning" | "critical" | "info";
  title: string;
  detail: string;
  /** The day it is about: a tap opens it (FR-D09). */
  day?: string;
};

const MIN_CHANGE_RATIO = 0.2;
const MIN_CHANGE_VND = 5_000_000;
/** Drop of the margin, in points (0.05 = 5 điểm %). */
const MIN_MARGIN_DROP = 0.05;
const MAX_INSIGHTS = 4;

const ORDER = { critical: 0, warning: 1, good: 2, info: 3 };

/** What needs attention first; the order within a tone stays. */
export const byTone = (insights: Insight[]): Insight[] =>
  insights.toSorted((a, b) => ORDER[a.tone] - ORDER[b.tone]);

/** "lãi 12%", "lỗ 37,5%" */
const share = (margin: number) =>
  `${resultName(margin).toLowerCase()} ${formatPercent(Math.abs(margin))}`;

export function buildInsights({
  current,
  compared,
  income,
  expense,
  occasional = new Set(),
}: {
  /** The whole period. */
  current: Totals;
  /** Both sides of the comparison, over the same days; null without one. */
  compared: { current: Totals; previous: Totals; label: string } | null;
  /** Breakdowns by income source and by expense category. */
  income: BreakdownRow[];
  expense: BreakdownRow[];
  /** Sources that bring in money now and then: less of them is no alarm (FR-F24). */
  occasional?: Set<string>;
}): Insight[] {
  const found: Array<Insight & { size: number }> = [];

  if (current.net < 0) {
    found.push({
      tone: "critical",
      title: `Lỗ ${formatCompactVND(-current.net)}, chi nhiều hơn thu`,
      detail: `Thu ${formatCompactVND(current.income)}, chi ${formatCompactVND(current.expense)}.`,
      size: -current.net,
    });
  }

  // Without any earlier record everything would look like growth.
  const base =
    compared && (compared.previous.income > 0 || compared.previous.expense > 0)
      ? compared
      : null;

  if (base) {
    const now = margin(base.current);
    const before = margin(base.previous);
    if (now !== null && before !== null && before - now > MIN_MARGIN_DROP) {
      found.push({
        tone: "warning",
        title:
          now < 0
            ? `Từ ${share(before)} thành ${share(now)} tổng thu`
            : `Tỷ lệ lãi giảm từ ${formatPercent(before)} xuống ${formatPercent(now)}`,
        detail: `Lãi hoặc lỗ so với tổng thu, bên cạnh ${base.label}.`,
        size: base.current.income * (before - now),
      });
    }
    const [seasonal, steady] = split(income, ({ label }) =>
      occasional.has(label),
    );
    found.push(...changes("Thu", steady, base.label));
    found.push(...seasonalChanges(seasonal, base.label));
    found.push(...changes("Chi", expense, base.label));
  }

  if (found.length === 0) {
    return [quiet(base?.label, compared?.label)];
  }
  return found
    .sort((a, b) => ORDER[a.tone] - ORDER[b.tone] || b.size - a.size)
    .slice(0, MAX_INSIGHTS)
    .map(({ tone, title, detail }) => ({ tone, title, detail }));
}

function split<T>(rows: T[], test: (row: T) => boolean): [T[], T[]] {
  return [rows.filter(test), rows.filter((row) => !test(row))];
}

/** More of a harvest is good news; less only says that it is not the season. */
function seasonalChanges(rows: BreakdownRow[], period: string) {
  return changes("Thu", rows, period).map((change) =>
    change.tone === "good"
      ? change
      : {
          ...change,
          tone: "info" as const,
          detail: `${change.detail} Nguồn này chỉ có tiền theo đợt.`,
        },
  );
}

function changes(side: "Thu" | "Chi", rows: BreakdownRow[], period: string) {
  return rows.flatMap(({ label, change }) => {
    if (!change) return [];
    const diff = change.current - change.previous;
    const size = Math.abs(diff);
    const up = diff > 0;
    if (size < MIN_CHANGE_VND || size < change.previous * MIN_CHANGE_RATIO) {
      return [];
    }
    // Spending less needs no attention.
    if (side === "Chi" && !up) return [];
    const percent =
      change.previous > 0 ? ` ${formatPercent(size / change.previous)}` : "";
    return [
      {
        tone: side === "Thu" && up ? ("good" as const) : ("warning" as const),
        title: `${side} “${label}” ${up ? "tăng" : "giảm"}${percent}`,
        detail: `${formatCompactVND(change.previous)} → ${formatCompactVND(change.current)}, so với ${period}.`,
        size,
      },
    ];
  });
}

/** A day that paid out this many times as much as the others, and at least this much. */
const UNUSUAL_TIMES = 3;
const UNUSUAL_VND = 10_000_000;
/** Dates named before "và n ngày khác". */
const NAMED_DAYS = 4;

/** Remarks about single days: one with unusual spending, and days without income. */
export function dayRemarks(
  /** Days that have gone by. */
  days: DayTotal[],
  entries: FinanceEntry[],
  today: string,
): Insight[] {
  const remarks: Insight[] = [];
  const { mostSpent } = bookFacts(days);
  if (mostSpent && days.length > 1) {
    const others = days.filter((day) => day !== mostSpent);
    const usual = bookFacts(others).average.expense;
    const times = usual > 0 ? mostSpent.expense / usual : Infinity;
    if (mostSpent.expense >= UNUSUAL_VND && times >= UNUSUAL_TIMES) {
      const [largest] = topEntries(
        entries.filter((entry) => entry.entry_date === mostSpent.date),
        "expense",
        1,
      );
      remarks.push({
        tone: "info",
        title: `Ngày ${dayMonth(mostSpent.date)} chi ${formatCompactVND(mostSpent.expense)}`,
        detail: `${
          Number.isFinite(times)
            ? `Gấp ${Math.round(times)} lần một ngày khác. `
            : ""
        }Lớn nhất: ${largest.description || largest.category}, ${formatCompactVND(largest.amount)}.`,
        day: mostSpent.date,
      });
    }
  }
  const quietOnes = quietDays(days, today);
  if (quietOnes.length > 0) {
    const named = quietOnes.slice(-NAMED_DAYS).map(dayMonth).join(", ");
    const more = quietOnes.length - NAMED_DAYS;
    remarks.push({
      tone: "warning",
      title: `${quietOnes.length} ngày chưa có khoản thu nào`,
      detail: `${named}${more > 0 ? ` và ${more} ngày khác` : ""}. Kiểm tra xem có quên ghi không.`,
      day: quietOnes.at(-1),
    });
  }
  return remarks;
}

function quiet(base?: string, compared?: string): Insight {
  if (base) {
    return {
      tone: "info",
      title: "Không có biến động lớn",
      detail: `Không khoản mục nào lệch từ ${formatPercent(MIN_CHANGE_RATIO)} và ${formatCompactVND(MIN_CHANGE_VND)} trở lên so với ${base}.`,
    };
  }
  return {
    tone: "info",
    title: "Chưa có gì để so sánh",
    detail: compared
      ? `Chưa có số liệu ${compared}.`
      : "Chọn một kỳ so sánh ở thanh phía trên.",
  };
}
