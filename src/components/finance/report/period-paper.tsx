import { Fragment, type ReactNode } from "react";

import { BrandMark, RESORT_NAME } from "@/components/manager/brand";
import { NavLink } from "@/components/manager/nav-link";
import { dayMonth, WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { besideFundsNote } from "@/lib/finance/boss";
import { BOOKS, paperPath, type FinanceBook } from "@/lib/finance/books";
import { formatQuantity, itemAmount, type LineItem } from "@/lib/finance/items";
import {
  dayTitle,
  paidInto,
  type PeriodSheet,
  type SheetLine,
  type SheetSide,
} from "@/lib/finance/period-sheet";
import { RESULT, resultName } from "@/lib/finance/result";
import {
  gapText,
  leftText,
  reachedOf,
  type RevenueTarget,
  type TargetRow,
} from "@/lib/finance/target";
import {
  formatDate,
  formatPercent,
  formatUnitPrice,
  formatVND,
} from "@/lib/format";
import {
  isUnpriced,
  reportTotals,
  type PeriodStock,
  type StockLine,
} from "@/lib/inventory/report";
import { formatStock } from "@/lib/inventory/stock";
import { billPath } from "@/lib/receipts/types";
import { cn } from "@/lib/utils";

/** "1.250.000", or "–" for nothing: the unit is said once, above. */
const plain = (value: number) =>
  value === 0 ? "–" : formatVND(value).replace(/\s*₫$/, "");

/** A column that needs the width of a sheet of paper; a phone says it under the text. */
const WIDE = "@max-2xl:hidden";
const HEAD =
  "border-y border-foreground/25 bg-muted px-2 py-1.5 text-left align-bottom text-xs font-semibold tiny:px-1 print:py-1 print:text-[0.6875rem]";
const CELL =
  "border-b border-border px-2 py-1.5 align-top tiny:px-1 print:py-1";
const NUM = "text-right whitespace-nowrap tabular-nums";
/** One item of an entry: close to the others, with a faint line that leads to its amount. */
const ITEM =
  "border-b border-border/50 px-2 py-1 align-top tiny:px-1 print:py-0.5";
/** A dish and "3 lon × 25.000" beside it; under it where many funds leave little room. */
const ITEM_GRID = "@2xl:flex @2xl:flex-wrap @2xl:justify-between @2xl:gap-x-3";
const TOTAL =
  "border-y border-foreground/25 bg-muted px-2 py-1.5 font-semibold tiny:px-1 print:py-1";
/** The heading of a day or of a kind of goods inside a table. */
const GROUP = "border-b bg-muted/50 px-2 py-1.5 tiny:px-1 print:py-1";
/** The second line of an entry. */
const SMALL = "block text-xs print:text-[0.6875rem] print:leading-snug";
/** On paper a footer would come back at the bottom of every page, like a head. */
const FOOT = "print:table-row-group";

/** What came in over what went out: a phone has no room for them side by side. */
function BothCell({
  income,
  expense,
  className,
}: {
  income: number;
  expense: number;
  className: string;
}) {
  return (
    <td className={cn(className, NUM, "@2xl:hidden")}>
      {income === 0 && expense === 0 ? "–" : null}
      {income !== 0 ? <span className="block">+{plain(income)}</span> : null}
      {expense !== 0 ? <span className="block">−{plain(expense)}</span> : null}
    </td>
  );
}

const BothHead = () => (
  <th scope="col" className={cn(HEAD, NUM, "@2xl:hidden")}>
    Thu, chi
  </th>
);

/**
 * The report of one day or one week as a sheet of paper (FR-D12): the funds, every income
 * and expense, and the stock. It is read on a phone as well: there the columns of the
 * funds become a line under the text.
 */
export function PeriodPaper({
  sheet,
  today,
}: {
  sheet: PeriodSheet;
  today: string;
}) {
  const { unit, total, funds, income, expense, stock, unpaid, days } = sheet;
  const beside = besideFundsNote(sheet.beside);
  const { results } = sheet;
  const net = income.total - expense.total;
  const hasFunds = BOOKS[sheet.book].funds;
  /** The parts that this report has are numbered without a gap. */
  const parts = [
    ...(hasFunds ? ["Báo cáo quỹ"] : []),
    ...(sheet.target ? ["Mục tiêu doanh thu theo lương"] : []),
    ...(results.length > 1 || unit === "tuần" ? ["Lãi lỗ"] : []),
    "Chi tiết thu tiền",
    "Chi tiết chi tiền",
    `Hàng trong kho${unit === "tuần" ? " từng ngày" : ""}`,
  ];
  const numbered = (name: string) => `${parts.indexOf(name) + 1}. ${name}`;
  const notPaid =
    unpaid.count > 0 ? (
      <p className="mt-2 text-xs text-muted-foreground">
        Chưa tính {unpaid.count} khoản đã ghi nhưng chưa chi:{" "}
        {formatVND(unpaid.amount)}.
      </p>
    ) : null;
  return (
    <article className="@container panel p-4 text-sm sm:p-5 print:break-inside-auto print:rounded-none print:border-0 print:bg-white print:p-px print:text-xs print:text-black print:[page:request] tiny:text-[0.8125rem]">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b pb-4">
        <BrandMark className="size-11" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">
            {RESORT_NAME}
          </p>
          <h2 className="font-display text-xl leading-7 font-semibold @md:text-2xl">
            {sheet.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {sheet.subtitle}. Lập ngày {formatDate(today)}. Đơn vị: đồng.
          </p>
        </div>
      </header>

      <dl
        className={cn(
          "mt-4 grid grid-cols-2 gap-2",
          hasFunds ? "@2xl:grid-cols-5" : "@2xl:grid-cols-3",
        )}
      >
        <Figure name="Thu" value={income.total} />
        <Figure name="Chi" value={expense.total} />
        <Figure
          name={`${resultName(net)} trong ${unit}`}
          value={Math.abs(net)}
          className="border-foreground/40 bg-muted @max-2xl:col-span-2"
        />
        {hasFunds ? (
          <>
            <Figure name={`Số dư đầu ${unit}`} value={total.opening} />
            <Figure name={`Số dư cuối ${unit}`} value={total.closing} />
          </>
        ) : null}
      </dl>
      {hasFunds ? null : (
        <>
          {sheet.beside.map(({ name, total }) => (
            <p key={name} className="mt-2 text-xs text-muted-foreground">
              Trong phần chi có {formatVND(total)} sếp trả cuối tháng.
            </p>
          ))}
          {notPaid}
        </>
      )}

      {hasFunds ? (
        <Part title={numbered("Báo cáo quỹ")}>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th scope="col" className={HEAD}>
                  Quỹ
                </th>
                <th scope="col" className={cn(HEAD, NUM, WIDE)}>
                  Số dư đầu {unit}
                </th>
                <th scope="col" className={cn(HEAD, NUM, WIDE)}>
                  Thu
                </th>
                <th scope="col" className={cn(HEAD, NUM, WIDE)}>
                  Chi
                </th>
                <BothHead />
                <th scope="col" className={cn(HEAD, NUM)}>
                  <span className={WIDE}>Số dư cuối {unit}</span>
                  <span className="@2xl:hidden">Còn</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {funds.map((fund) => (
                <tr key={fund.id}>
                  <td className={CELL}>{fund.name}</td>
                  <td className={cn(CELL, NUM, WIDE)}>{plain(fund.opening)}</td>
                  <td className={cn(CELL, NUM, WIDE)}>{plain(fund.income)}</td>
                  <td className={cn(CELL, NUM, WIDE)}>{plain(fund.expense)}</td>
                  <BothCell {...fund} className={CELL} />
                  <td className={cn(CELL, NUM, "font-medium")}>
                    {plain(fund.closing)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className={FOOT}>
              <tr>
                <th scope="row" className={cn(TOTAL, "text-left")}>
                  Tổng
                </th>
                <td className={cn(TOTAL, NUM, WIDE)}>{plain(total.opening)}</td>
                <td className={cn(TOTAL, NUM, WIDE)}>{plain(total.income)}</td>
                <td className={cn(TOTAL, NUM, WIDE)}>{plain(total.expense)}</td>
                <BothCell {...total} className={TOTAL} />
                <td className={cn(TOTAL, NUM)}>{plain(total.closing)}</td>
              </tr>
            </tfoot>
          </table>
          {[...sheet.notes, ...(beside ? [beside] : [])].map((note) => (
            <p key={note} className="mt-2 text-xs text-muted-foreground">
              {note}
            </p>
          ))}
          {notPaid}
        </Part>
      ) : null}

      {sheet.target ? (
        <Part title={numbered("Mục tiêu doanh thu theo lương")}>
          <Target target={sheet.target} />
        </Part>
      ) : null}

      {parts.includes("Lãi lỗ") ? (
        <Part title={numbered("Lãi lỗ")}>
          {results.length > 1 ? <Results results={results} /> : null}
          {unit === "tuần" ? <Days days={days} hasFunds={hasFunds} /> : null}
        </Part>
      ) : null}

      <Part title={numbered("Chi tiết thu tiền")}>
        <Lines
          book={sheet.book}
          side={income}
          weekly={unit === "tuần"}
          kind="thu"
          unit={unit}
        />
      </Part>
      <Part title={numbered("Chi tiết chi tiền")}>
        <Lines
          book={sheet.book}
          side={expense}
          weekly={unit === "tuần"}
          kind="chi"
          unit={unit}
        />
      </Part>
      {stock.start ? (
        <Part title={numbered(parts[parts.length - 1])}>
          {stock.lines.length === 0 ? (
            <p className="border-y py-3 text-muted-foreground">
              Kho được ghi từ ngày {formatDate(stock.start)}, nên{" "}
              {unit === "ngày" ? "ngày" : "tuần"} này chưa có số tồn.
            </p>
          ) : unit === "ngày" ? (
            <StockOfDay lines={stock.lines} />
          ) : (
            <StockOfWeek stock={stock} />
          )}
        </Part>
      ) : null}
    </article>
  );
}

function Figure({
  name,
  value,
  className,
}: {
  name: string;
  value: number;
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg border px-3 py-2 tiny:px-2", className)}>
      <dt className="text-xs text-muted-foreground">{name}</dt>
      <dd className="mt-0.5 text-base font-semibold whitespace-nowrap tabular-nums @md:text-lg tiny:text-sm">
        {plain(value) === "–" ? "0" : plain(value)}
      </dd>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 print:mt-4">
      <h3 className="mb-2 break-after-avoid font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** "Lãi 1.250.000": a whole word, as paper has no colours. */
const resultCell = (net: number) =>
  net === 0 ? "–" : `${resultName(net)} ${plain(Math.abs(net))}`;

/** From what came in down to what is missing (FR-D17): of these days, and of the month so far. */
const TARGET_LINES: Array<
  [name: string, value: (row: TargetRow) => string, strong?: true]
> = [
  ["Đã thu", (row) => amount(row.income)],
  ["Đã chi", (row) => amount(row.spent)],
  ["Còn lại (thu\u00a0−\u00a0chi)", (row) => noUnit(leftText(row)), true],
  ["Lương phải trả", (row) => amount(row.pay)],
  ["Vượt / thiếu", (row) => noUnit(gapText(row)), true],
  ["Đạt", (row) => formatPercent(reachedOf(row))],
];

function Target({ target: { rows, notes } }: { target: RevenueTarget }) {
  return (
    <>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={HEAD}>
              Khoản
            </th>
            {rows.map(({ name }) => (
              <th
                key={name}
                scope="col"
                className={cn(HEAD, "w-[35%] text-right")}
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TARGET_LINES.map(([name, value, strong]) => (
            <tr
              key={name}
              className={cn("break-inside-avoid", strong && "font-semibold")}
            >
              <td className={CELL}>{name}</td>
              {rows.map((row) => (
                // On a phone "Thiếu" goes above its amount.
                <td
                  key={row.name}
                  className={cn(CELL, NUM, "@max-2xl:whitespace-normal")}
                >
                  {value(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {notes.map((note) => (
        <p key={note} className="mt-2 text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </>
  );
}

/** Nothing yet is a figure here: 0. */
const amount = (value: number) => (value === 0 ? "0" : plain(value));
/** The unit is said once, above. */
const noUnit = (value: string) => value.replace(/\s*₫$/, "");

/** What every department brought in and spent (FR-D15). */
function Results({ results }: Pick<PeriodSheet, "results">) {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th scope="col" className={HEAD}>
            Bộ phận
          </th>
          <th scope="col" className={cn(HEAD, NUM, WIDE)}>
            Thu
          </th>
          <th scope="col" className={cn(HEAD, NUM, WIDE)}>
            Chi
          </th>
          <BothHead />
          <th scope="col" className={cn(HEAD, NUM)}>
            {RESULT}
          </th>
        </tr>
      </thead>
      <tbody>
        {results.map(({ name, income, expense, net }) => (
          <tr key={name} className="break-inside-avoid">
            <td className={CELL}>{name}</td>
            <td className={cn(CELL, NUM, WIDE)}>{plain(income)}</td>
            <td className={cn(CELL, NUM, WIDE)}>{plain(expense)}</td>
            <BothCell income={income} expense={expense} className={CELL} />
            <td className={cn(CELL, NUM, "font-medium")}>{resultCell(net)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Days({
  days,
  hasFunds,
}: Pick<PeriodSheet, "days"> & { hasFunds: boolean }) {
  return (
    <table className="w-full border-collapse not-first:mt-4">
      <thead>
        <tr>
          <th scope="col" className={HEAD}>
            Từng ngày
          </th>
          <th scope="col" className={cn(HEAD, NUM, WIDE)}>
            Thu
          </th>
          <th scope="col" className={cn(HEAD, NUM, WIDE)}>
            Chi
          </th>
          <BothHead />
          <th scope="col" className={cn(HEAD, NUM)}>
            {RESULT}
          </th>
          {hasFunds ? (
            <th scope="col" className={cn(HEAD, NUM, WIDE)}>
              Số dư cuối ngày
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {days.map(({ date, income, expense, closing }) => (
          <tr key={date}>
            <td className={CELL}>
              <span className={WIDE}>{dayTitle(date)}</span>
              <span className="@2xl:hidden">
                {dayTitle(date)
                  .replace(/\/\d{4}$/, "")
                  .replace("Thứ ", "")}
                {hasFunds ? (
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    Quỹ còn {plain(closing) === "–" ? "0" : plain(closing)}
                  </span>
                ) : null}
              </span>
            </td>
            <td className={cn(CELL, NUM, WIDE)}>{plain(income)}</td>
            <td className={cn(CELL, NUM, WIDE)}>{plain(expense)}</td>
            <BothCell income={income} expense={expense} className={CELL} />
            <td className={cn(CELL, NUM, "font-medium")}>
              {resultCell(income - expense)}
            </td>
            {hasFunds ? (
              <td className={cn(CELL, NUM, WIDE)}>{plain(closing)}</td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "3 lon × 25.000"; one discount is its amount, and a free dish has no price. */
function timesPrice(item: LineItem) {
  if (item.unit_price === 0) return `SL ${formatQuantity(item)}`;
  if (item.unit_price < 0 && item.quantity === 1) return "";
  const price = formatUnitPrice(item.unit_price).replace(/\s*₫$/, "");
  return `${formatQuantity(item)} × ${price}`;
}

/** A dish, and its amount in the column of the fund only: the entry above has the sums. */
function ItemRow({
  item,
  line,
  columns,
  sumClass,
  last,
}: {
  item: LineItem;
  line: SheetLine;
  columns: SheetSide["columns"];
  sumClass: string;
  last: boolean;
}) {
  const cell = cn(ITEM, last && "border-border pb-2 print:pb-1");
  const paid = { ...line, amount: itemAmount(item) };
  const amount = cn(cell, NUM, "text-muted-foreground");
  return (
    <tr className="break-inside-avoid">
      <td className={cell} />
      <td className={cell}>
        <span className={ITEM_GRID}>
          <span className="block min-w-0 wrap-break-word @2xl:flex-1 @2xl:basis-30">
            {item.name}
          </span>
          <span className="block text-muted-foreground tabular-nums @max-2xl:text-xs">
            {timesPrice(item)}
          </span>
        </span>
      </td>
      {columns.map((column) => (
        <td key={column.name} className={cn(amount, WIDE)}>
          {column.accounts.has(line.account_id) ? plain(paid.amount) : ""}
        </td>
      ))}
      <td className={cn(amount, sumClass)}>
        <span className="@2xl:hidden">{plain(paid.amount)}</span>
      </td>
    </tr>
  );
}

function Lines({
  book,
  side: { days, columns, total },
  weekly,
  kind,
  unit,
}: {
  book: FinanceBook;
  side: SheetSide;
  weekly: boolean;
  kind: "thu" | "chi";
  unit: string;
}) {
  const lines = days.flatMap((day) => day.lines);
  if (lines.length === 0) {
    return (
      <p className="border-y py-3 text-muted-foreground">
        {unit === "ngày" ? "Ngày" : "Tuần"} này không có khoản {kind} nào.
      </p>
    );
  }
  /** On paper one fund needs no sum beside it; a phone always shows the sum. */
  const sumClass = columns.length === 1 ? "@2xl:hidden" : "";
  const amounts = (rows: SheetLine[], sum: number, className: string) => (
    <>
      {columns.map((column) => (
        <td key={column.name} className={cn(className, NUM, WIDE)}>
          {plain(rows.reduce((all, line) => all + paidInto(line, column), 0))}
        </td>
      ))}
      <td className={cn("font-medium", className, NUM, sumClass)}>
        {plain(sum)}
      </td>
    </>
  );
  // A week has room for the names only: its days lead to their own report.
  const itemsOf = (line: SheetLine) => (weekly ? [] : line.items);
  const listed = lines.some((line) => itemsOf(line).length > 0);
  const positions = new Map(lines.map(({ id }, index) => [id, index + 1]));
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(HEAD, "w-9 text-center")}>
            STT
          </th>
          <th scope="col" className={HEAD}>
            {listed ? (
              <span className={ITEM_GRID}>
                Nội dung
                <span className={WIDE}>Số lượng × đơn giá</span>
              </span>
            ) : (
              "Nội dung"
            )}
          </th>
          {columns.map(({ name }) => (
            <th
              key={name}
              scope="col"
              className={cn(HEAD, "max-w-24 min-w-20 text-right", WIDE)}
            >
              {name}
            </th>
          ))}
          <th scope="col" className={cn(HEAD, NUM, sumClass)}>
            <span className={WIDE}>Tổng cộng</span>
            <span className="@2xl:hidden">Số tiền</span>
          </th>
        </tr>
      </thead>
      {days.map((day) => (
        <tbody key={day.date}>
          {weekly ? (
            <tr className="break-after-avoid">
              <th
                scope="rowgroup"
                colSpan={2}
                className={cn(GROUP, "text-left font-medium")}
              >
                <NavLink
                  href={`${paperPath(book)}?date=${day.date}`}
                  className="inline-block underline decoration-foreground/30 underline-offset-2 hover:decoration-foreground print:no-underline pointer-coarse:-my-2 pointer-coarse:py-2.5"
                >
                  {dayTitle(day.date)}
                </NavLink>
              </th>
              {amounts(day.lines, day.total, GROUP)}
            </tr>
          ) : null}
          {day.lines.map((line) => {
            const items = itemsOf(line);
            const row = cn(CELL, items.length > 0 && "border-border/50");
            return (
              <Fragment key={line.id}>
                <tr
                  className={cn(
                    "break-inside-avoid",
                    items.length > 0 && "break-after-avoid",
                  )}
                >
                  <td className={cn(row, "text-center text-muted-foreground")}>
                    {positions.get(line.id)}
                  </td>
                  <td className={cn(row, "wrap-break-word")}>
                    <span className="font-medium">{line.description}</span>
                    {weekly && line.detail ? (
                      <span className={SMALL}>{line.detail}</span>
                    ) : null}
                    <span className={cn(SMALL, "text-muted-foreground")}>
                      {[line.number, line.category].filter(Boolean).join(" · ")}
                      {/* How it was paid says less than the fund, which a phone names. */}
                      {line.party ? (
                        <span className={kind === "thu" ? WIDE : ""}>
                          {" · "}
                          {line.party}
                        </span>
                      ) : null}
                      <span className="@2xl:hidden"> · {line.account}</span>
                      {line.photos > 0 ? (
                        <>
                          {" · "}
                          <NavLink
                            href={billPath(line.id)}
                            className="font-medium text-primary underline underline-offset-2 print:text-[#2a78d6]"
                          >
                            Xem hóa đơn
                          </NavLink>
                        </>
                      ) : null}
                    </span>
                  </td>
                  {amounts(
                    [line],
                    line.amount,
                    cn(row, items.length > 0 && "font-semibold"),
                  )}
                </tr>
                {items.map((item, index) => (
                  <ItemRow
                    key={index}
                    item={item}
                    line={line}
                    columns={columns}
                    sumClass={sumClass}
                    last={index === items.length - 1}
                  />
                ))}
              </Fragment>
            );
          })}
        </tbody>
      ))}
      <tfoot className={FOOT}>
        <tr>
          <th scope="row" colSpan={2} className={cn(TOTAL, "text-left")}>
            Tổng {kind} · {lines.length} khoản
          </th>
          {amounts(lines, total, TOTAL)}
        </tr>
      </tfoot>
    </table>
  );
}

/** Keeps "Bán hàng 47" and "14 thùng" on one line each. */
const together = (text: string, at: RegExp) => text.replace(at, "\u00a0");
const count = (value: number) => (value === 0 ? "–" : formatStock(value));
/** What is left: nothing is a word, since "0" and "–" are easily overlooked. */
const left = (value: number) => (value === 0 ? "Hết" : formatStock(value));

/** What every item is worth, and which ones have no price yet. */
function StockValue({ lines }: { lines: StockLine[] }) {
  const unpriced = lines.filter(isUnpriced);
  return (
    <div className={cn(TOTAL, "border-t-0")}>
      Tổng giá trị hàng tồn: {formatVND(reportTotals(lines).closing)}
      {unpriced.length > 0 ? (
        <span className={cn(SMALL, "font-normal text-muted-foreground")}>
          Chưa tính {unpriced.map(({ name }) => name).join(", ")}: chưa có giá
          mua.
        </span>
      ) : null}
    </div>
  );
}

const byCategory = (lines: StockLine[]): Array<[string, StockLine[]]> =>
  [...new Set(lines.map((line) => line.category))].map((category) => [
    category,
    lines.filter((line) => line.category === category),
  ]);

/** One day: what was there in the morning, what came and went, what is left. */
function StockOfDay({ lines }: { lines: StockLine[] }) {
  return (
    <>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={HEAD}>
              Mặt hàng
            </th>
            <th scope="col" className={cn(HEAD, NUM)}>
              <span className={WIDE}>Đầu ngày</span>
              <span className="@2xl:hidden">Đầu</span>
            </th>
            <th scope="col" className={cn(HEAD, NUM)}>
              Nhập
            </th>
            <th scope="col" className={cn(HEAD, NUM)}>
              Xuất
            </th>
            <th scope="col" className={cn(HEAD, NUM)}>
              <span className={WIDE}>Còn cuối ngày</span>
              <span className="@2xl:hidden">Còn</span>
            </th>
            <th scope="col" className={cn(HEAD, WIDE)}>
              Tức là
            </th>
            <th scope="col" className={cn(HEAD, NUM, WIDE)}>
              Giá trị
            </th>
          </tr>
        </thead>
        {byCategory(lines).map(([category, own]) => (
          <tbody key={category}>
            <tr className="break-after-avoid">
              <th
                scope="rowgroup"
                colSpan={7}
                className={cn(GROUP, "text-left font-medium")}
              >
                {category}
              </th>
            </tr>
            {own.map((line) => (
              <tr key={line.item_id} className="break-inside-avoid">
                <td className={cn(CELL, "wrap-break-word")}>
                  {line.name}{" "}
                  <span className="text-muted-foreground">({line.unit})</span>
                  {line.why ? (
                    <span className={cn(SMALL, "text-muted-foreground")}>
                      {together(line.why, / (?=[−+]?\d)/g)}
                    </span>
                  ) : null}
                  {line.packs ? (
                    <span
                      className={cn(SMALL, "text-muted-foreground @2xl:hidden")}
                    >
                      Còn {together(line.packs, /(?<=\d) /g)}
                    </span>
                  ) : null}
                </td>
                <td className={cn(CELL, NUM)}>
                  {count(line.opening_quantity)}
                </td>
                <td className={cn(CELL, NUM)}>{count(line.in_quantity)}</td>
                <td className={cn(CELL, NUM)}>{count(line.out_quantity)}</td>
                <td className={cn(CELL, NUM, "font-semibold")}>
                  {left(line.closing_quantity)}
                </td>
                <td
                  className={cn(
                    CELL,
                    WIDE,
                    "whitespace-nowrap text-muted-foreground",
                  )}
                >
                  {line.packs}
                </td>
                <td className={cn(CELL, NUM, WIDE)}>
                  {isUnpriced(line) ? (
                    <span className="text-muted-foreground">Chưa có giá</span>
                  ) : (
                    plain(line.closing_value)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <StockValue lines={lines} />
    </>
  );
}

/**
 * One week: what was left every evening. An evening on which something had moved stands
 * out from those that only repeat the day before.
 */
function StockOfWeek({ stock: { days, lines } }: { stock: PeriodStock }) {
  const evening = (line: StockLine, index: number) => {
    const value = line.evenings[index];
    const before =
      index > 0 ? line.evenings[index - 1] : line.opening_quantity || null;
    return (
      <span
        className={cn(
          value === before ? "text-muted-foreground" : "font-semibold",
        )}
      >
        {value === null ? "" : left(value)}
      </span>
    );
  };
  const moved = (line: StockLine) =>
    [
      line.in_quantity !== 0 ? `nhập ${formatStock(line.in_quantity)}` : "",
      line.out_quantity !== 0 ? `xuất ${formatStock(line.out_quantity)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <>
      <p className="mb-2 text-xs text-muted-foreground">
        Số còn lại cuối mỗi ngày. Ngày có nhập, xuất được in đậm.
      </p>
      <table className={cn("w-full border-collapse", WIDE)}>
        <thead>
          <tr>
            <th scope="col" className={HEAD}>
              Mặt hàng
            </th>
            {days.map((day) => (
              <th key={day} scope="col" className={cn(HEAD, NUM)}>
                {WEEKDAYS[weekdayOf(day)]}
                <span className="block font-normal">{dayMonth(day)}</span>
              </th>
            ))}
            <th scope="col" className={cn(HEAD, NUM)}>
              Nhập
            </th>
            <th scope="col" className={cn(HEAD, NUM)}>
              Xuất
            </th>
          </tr>
        </thead>
        {byCategory(lines).map(([category, own]) => (
          <tbody key={category}>
            <tr className="break-after-avoid">
              <th
                scope="rowgroup"
                colSpan={days.length + 3}
                className={cn(GROUP, "text-left font-medium")}
              >
                {category}
              </th>
            </tr>
            {own.map((line) => (
              <tr key={line.item_id} className="break-inside-avoid">
                <td className={cn(CELL, "wrap-break-word")}>
                  {line.name}{" "}
                  <span className="text-muted-foreground">({line.unit})</span>
                </td>
                {days.map((day, index) => (
                  <td key={day} className={cn(CELL, NUM)}>
                    {evening(line, index)}
                  </td>
                ))}
                <td className={cn(CELL, NUM)}>{count(line.in_quantity)}</td>
                <td className={cn(CELL, NUM)}>{count(line.out_quantity)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {/* Seven days fit a phone when the name stands above them. */}
      <div className="@2xl:hidden">
        <div className="grid grid-cols-7 border-y border-foreground/25 bg-muted px-1 py-1.5 text-right text-xs font-semibold">
          {days.map((day) => (
            <span key={day}>
              {WEEKDAYS[weekdayOf(day)]}
              <span className="block font-normal">{Number(day.slice(8))}</span>
            </span>
          ))}
        </div>
        <ul>
          {lines.map((line) => (
            <li key={line.item_id} className="border-b px-1 py-1.5">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="wrap-break-word">
                  {line.name}{" "}
                  <span className="text-muted-foreground">({line.unit})</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {moved(line)}
                </span>
              </p>
              <p className="grid grid-cols-7 text-right text-xs tabular-nums">
                {days.map((day, index) => (
                  <Fragment key={day}>{evening(line, index)}</Fragment>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </div>
      <StockValue lines={lines} />
    </>
  );
}
