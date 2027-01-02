import { WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import { MONEY_ACCOUNT_KIND } from "@/lib/domain";
import { besideFunds, isBoss, type DepartmentTotal } from "@/lib/finance/boss";
import { fundOf, insteadNote } from "@/lib/finance/cash-first";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import {
  closingByDay,
  shortNotes,
  type Fund,
  type FundLine,
  type PeriodFunds,
} from "@/lib/finance/funds";
import { formatQuantity, goodsOf, type LineItem } from "@/lib/finance/items";
import type { ReportRange } from "@/lib/finance/range";
import { resultsByDepartment, type Result } from "@/lib/finance/result";
import type { FinanceReport } from "@/lib/finance/report-data";
import type { RevenueTarget } from "@/lib/finance/target";
import type { ExpenseRow, FinanceEntry, SoldItems } from "@/lib/finance/types";
import { formatDate } from "@/lib/format";
import type { PeriodStock } from "@/lib/inventory/report";

/**
 * The report of one day or one week (FR-D12): what the funds held, every income and
 * expense with the way it was paid, and what is left in the stock. The Excel file and the
 * page for paper are made of this, so they cannot disagree.
 */

export type SheetLine = {
  id: string;
  date: string;
  number: string;
  description: string;
  /** "2 lon Bia Tiger, 1 Lẩu cá lăng"; "" when only a total is known. */
  detail: string;
  /** The same one by one with prices, discounts included. */
  items: LineItem[];
  category: string;
  /** How an income was paid; whom an expense went to and for which department. */
  party: string;
  /** The fund. In a book without funds how an income was paid, and who pays an expense. */
  account_id: string;
  account: string;
  amount: number;
  /** How many pictures of the bill there are (FR-F26). */
  photos: number;
};

/** The incomes or expenses of one day. */
export type SheetDay = { date: string; total: number; lines: SheetLine[] };

/** One column of amounts: a fund (`account_id`), or all funds of one kind when there are many. */
export type MoneyColumn = { name: string; accounts: ReadonlySet<string> };

export type SheetSide = {
  total: number;
  days: SheetDay[];
  columns: MoneyColumn[];
};

export type PeriodSheet = {
  /** Whose money it is (FR-F29). */
  book: FinanceBook;
  /** "Báo cáo ngày 23/12/2026" */
  title: string;
  /** "Ngày 23/12/2026" */
  period: string;
  /** "Thứ Bảy", or "Từ thứ Hai 21/12 đến Chủ Nhật 27/12". */
  subtitle: string;
  /** "ngày" or "tuần": "Số dư đầu ngày". */
  unit: "ngày" | "tuần";
  funds: Fund[];
  total: FundLine;
  /** Spent by departments without a fund (FR-F30): listed, but in no fund above. */
  beside: DepartmentTotal[];
  /** Where the bank paid for the cash fund, or more was spent than there was (FR-F31). */
  notes: string[];
  /** What came in against the pay of the month (FR-D17); null where it is not known or not shown. */
  target: RevenueTarget | null;
  /** Profit or loss of every department (FR-D15), whoever pays its expenses. */
  results: Result[];
  income: SheetSide;
  expense: SheetSide;
  /** What came in and was spent every day, and what the funds held in the evening. */
  days: Array<{
    date: string;
    income: number;
    expense: number;
    closing: number;
  }>;
  /** Written down and not paid yet: not in any total above. */
  unpaid: { count: number; amount: number };
  /** What is left of every item, evening by evening. */
  stock: PeriodStock;
};

const MOST_COLUMNS = 4;

/** "2 lon Bia Tiger, 1,5 kg Tôm sú" */
export const itemsText = (items: LineItem[]): string =>
  goodsOf(items)
    .map((item) => `${formatQuantity(item)} ${item.name}`)
    .join(", ");

export const dayTitle = (date: string): string =>
  `${WEEKDAY_NAMES[weekdayOf(date)]}, ${formatDate(date)}`;

/**
 * The funds that the money of these lines went through, the usual order of the funds. What
 * the boss pays back comes last, in one column.
 */
function moneyColumns(lines: SheetLine[], funds: Fund[] | null): MoneyColumn[] {
  const used = new Map(lines.map((line) => [line.account_id, line.account]));
  if (funds === null) {
    return [...used]
      .map(([id, name]) => ({ name, accounts: new Set([id]) }))
      .sort(
        (a, b) =>
          Number(isBoss(a)) - Number(isBoss(b)) ||
          a.name.localeCompare(b.name, "vi"),
      );
  }
  const own = funds.filter((fund) => used.has(fund.id));
  const owed = lines.filter(({ account }) => isBoss({ name: account }));
  const last: MoneyColumn[] =
    owed.length > 0
      ? [{ name: "Sếp trả", accounts: new Set(owed.map((l) => l.account_id)) }]
      : [];
  if (own.length + last.length <= MOST_COLUMNS) {
    return [
      ...own.map(({ id, name }) => ({ name, accounts: new Set([id]) })),
      ...last,
    ];
  }
  return [
    ...[...new Set(own.map((fund) => fund.kind))].map((kind) => ({
      name: MONEY_ACCOUNT_KIND[kind],
      accounts: new Set(own.filter((f) => f.kind === kind).map((f) => f.id)),
    })),
    ...last,
  ];
}

function side(lines: SheetLine[], funds: Fund[] | null): SheetSide {
  const days = new Map<string, SheetDay>();
  for (const line of lines) {
    const day = days.get(line.date) ?? { date: line.date, total: 0, lines: [] };
    day.total += line.amount;
    day.lines.push(line);
    days.set(line.date, day);
  }
  return {
    total: lines.reduce((sum, { amount }) => sum + amount, 0),
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    columns: moneyColumns(lines, funds),
  };
}

export const paidInto = (line: SheetLine, column: MoneyColumn): number =>
  column.accounts.has(line.account_id) ? line.amount : 0;

export function periodSheet({
  range,
  report,
  expenses,
  sold,
  funds: { funds, total, short },
  photos,
  stock,
  target,
}: {
  range: ReportRange;
  report: Pick<FinanceReport, "book" | "entries" | "days">;
  expenses: ExpenseRow[];
  sold: SoldItems;
  funds: PeriodFunds;
  /** Pictures of the bill by the id of the income or expense. */
  photos: Record<string, readonly unknown[]>;
  stock: PeriodStock;
  target: RevenueTarget | null;
}): PeriodSheet {
  const { departments, funds: hasFunds, paper } = BOOKS[report.book];
  const bought = new Map(expenses.map((row) => [row.id, row]));
  /** Without funds an income is told apart by how it was paid (FR-F29). */
  const placeOf = (entry: FinanceEntry) =>
    hasFunds || entry.kind === "expense"
      ? { account_id: entry.account_id, account: fundOf(entry) }
      : {
          account_id: entry.payment_method ?? "",
          account: entry.payment_method ?? "Không ghi",
        };
  const lineOf = (entry: FinanceEntry): SheetLine => {
    const row = bought.get(entry.id);
    const items = (entry.kind === "income" ? sold[entry.id] : row?.items) ?? [];
    return {
      id: entry.id,
      date: entry.entry_date,
      number: entry.number,
      description: entry.description,
      detail: itemsText(items),
      items,
      category: entry.category,
      party:
        entry.kind === "income"
          ? (entry.payment_method ?? "")
          : [row?.supplier_name, departments ? entry.department : null]
              .filter(Boolean)
              .join(" · "),
      ...placeOf(entry),
      amount: entry.amount,
      photos: photos[entry.id]?.length ?? 0,
    };
  };
  const of = (kind: FinanceEntry["kind"]) =>
    side(
      report.entries.filter((entry) => entry.kind === kind).map(lineOf),
      hasFunds ? funds : null,
    );
  const unpaid = expenses.filter(
    (row) =>
      !row.void_reason &&
      ["draft", "pending_approval", "approved"].includes(row.status),
  );
  const closing = closingByDay(
    funds,
    report.entries,
    report.days.map(({ date }) => date),
  );
  const unit = range.kind === "day" ? "ngày" : "tuần";
  return {
    book: report.book,
    title: `${paper} ${range.label.toLowerCase()}`,
    period: range.label,
    subtitle:
      range.kind === "day"
        ? WEEKDAY_NAMES[weekdayOf(range.from)]
        : `Từ ${dayTitle(range.from)} đến ${dayTitle(range.to)}`,
    unit,
    funds,
    total,
    beside: besideFunds(report.entries),
    notes: [insteadNote(report.entries), ...shortNotes(short, unit)].filter(
      (note) => note !== null,
    ),
    target,
    results: resultsByDepartment(report),
    income: of("income"),
    expense: of("expense"),
    days: report.days.map(({ date, income, expense }) => ({
      date,
      income,
      expense,
      closing: closing.get(date)!,
    })),
    unpaid: {
      count: unpaid.length,
      amount: unpaid.reduce((sum, row) => sum + row.amount, 0),
    },
    stock,
  };
}
