import type { ReactNode } from "react";

import { BrandMark, RESORT_NAME } from "@/components/manager/brand";
import { NavLink } from "@/components/manager/nav-link";
import {
  dayTitle,
  paidInto,
  type PeriodSheet,
  type SheetLine,
  type SheetSide,
} from "@/lib/finance/period-sheet";
import { formatDate, formatVND } from "@/lib/format";
import { reportTotals, type ReportLine } from "@/lib/inventory/report";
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

      <dl className="mt-4 grid grid-cols-2 gap-2 @2xl:grid-cols-4">
        <Figure name={`Số dư đầu ${unit}`} value={total.opening} />
        <Figure name="Thu" value={total.income} sign="+" />
        <Figure name="Chi" value={total.expense} sign="−" />
        <Figure name={`Số dư cuối ${unit}`} value={total.closing} strong />
      </dl>

      <Part title="1. Báo cáo quỹ">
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
        {unpaid.count > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Chưa tính {unpaid.count} khoản đã ghi nhưng chưa chi:{" "}
            {formatVND(unpaid.amount)}.
          </p>
        ) : null}
        {unit === "tuần" ? <Days days={days} /> : null}
      </Part>

      <Part title="2. Chi tiết thu tiền">
        <Lines side={income} weekly={unit === "tuần"} kind="thu" unit={unit} />
      </Part>
      <Part title="3. Chi tiết chi tiền">
        <Lines side={expense} weekly={unit === "tuần"} kind="chi" unit={unit} />
      </Part>
      {stock && stock.length > 0 ? (
        <Part title="4. Báo cáo hàng tồn">
          <Stock lines={stock} unit={unit} />
        </Part>
      ) : null}
    </article>
  );
}

function Figure({
  name,
  value,
  sign = "",
  strong,
}: {
  name: string;
  value: number;
  sign?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-2 tiny:px-2",
        strong && "border-foreground/40 bg-muted",
      )}
    >
      <dt className="text-xs text-muted-foreground">{name}</dt>
      <dd className="mt-0.5 text-base font-semibold whitespace-nowrap tabular-nums @md:text-lg tiny:text-sm">
        {value !== 0 ? sign : ""}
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

function Days({ days }: Pick<PeriodSheet, "days">) {
  return (
    <table className="mt-4 w-full border-collapse">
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
          <th scope="col" className={cn(HEAD, NUM, WIDE)}>
            Còn lại
          </th>
          <th scope="col" className={cn(HEAD, NUM)}>
            <span className={WIDE}>Số dư cuối ngày</span>
            <span className="@2xl:hidden">Số dư</span>
          </th>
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
              </span>
            </td>
            <td className={cn(CELL, NUM, WIDE)}>{plain(income)}</td>
            <td className={cn(CELL, NUM, WIDE)}>{plain(expense)}</td>
            <BothCell income={income} expense={expense} className={CELL} />
            <td className={cn(CELL, NUM, WIDE)}>{plain(income - expense)}</td>
            <td className={cn(CELL, NUM, "font-medium")}>{plain(closing)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Lines({
  side: { days, columns, total },
  weekly,
  kind,
  unit,
}: {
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
  const positions = new Map(lines.map(({ id }, index) => [id, index + 1]));
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(HEAD, "w-9 text-center")}>
            STT
          </th>
          <th scope="col" className={HEAD}>
            Nội dung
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
                {dayTitle(day.date)}
              </th>
              {amounts(day.lines, day.total, GROUP)}
            </tr>
          ) : null}
          {day.lines.map((line) => (
            <tr key={line.id} className="break-inside-avoid">
              <td className={cn(CELL, "text-center text-muted-foreground")}>
                {positions.get(line.id)}
              </td>
              <td className={cn(CELL, "wrap-break-word")}>
                <span className="font-medium">{line.description}</span>
                {line.detail ? (
                  <span className={SMALL}>{line.detail}</span>
                ) : null}
                <span className={cn(SMALL, "text-muted-foreground")}>
                  {[line.number, line.category, line.party]
                    .filter(Boolean)
                    .join(" · ")}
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
              {amounts([line], line.amount, CELL)}
            </tr>
          ))}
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

const count = (value: number) => (value === 0 ? "–" : formatStock(value));

function Stock({ lines, unit }: { lines: ReportLine[]; unit: string }) {
  const categories = [...new Set(lines.map((line) => line.category))];
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th scope="col" className={HEAD}>
            Mặt hàng
          </th>
          <th scope="col" className={cn(HEAD, WIDE)}>
            Đơn vị
          </th>
          <th scope="col" className={cn(HEAD, NUM)}>
            <span className={WIDE}>Tồn đầu {unit}</span>
            <span className="@2xl:hidden">Đầu</span>
          </th>
          <th scope="col" className={cn(HEAD, NUM)}>
            Nhập
          </th>
          <th scope="col" className={cn(HEAD, NUM)}>
            Xuất
          </th>
          <th scope="col" className={cn(HEAD, NUM)}>
            <span className={WIDE}>Tồn cuối {unit}</span>
            <span className="@2xl:hidden">Cuối</span>
          </th>
          <th scope="col" className={cn(HEAD, NUM, WIDE)}>
            Giá trị tồn
          </th>
        </tr>
      </thead>
      {categories.map((category) => {
        const own = lines.filter((line) => line.category === category);
        return (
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
                  {line.name}
                  <span className="text-muted-foreground @2xl:hidden">
                    {" "}
                    ({line.unit})
                  </span>
                </td>
                <td className={cn(CELL, WIDE)}>{line.unit}</td>
                <td className={cn(CELL, NUM)}>
                  {count(line.opening_quantity)}
                </td>
                <td className={cn(CELL, NUM)}>{count(line.in_quantity)}</td>
                <td className={cn(CELL, NUM)}>{count(line.out_quantity)}</td>
                <td className={cn(CELL, NUM, "font-medium")}>
                  {count(line.closing_quantity)}
                </td>
                <td className={cn(CELL, NUM, WIDE)}>
                  {plain(line.closing_value)}
                </td>
              </tr>
            ))}
          </tbody>
        );
      })}
      <tfoot className={FOOT}>
        <tr>
          <th
            scope="row"
            colSpan={7}
            className={cn(TOTAL, "text-right tabular-nums")}
          >
            Tổng giá trị hàng tồn: {formatVND(reportTotals(lines).closing)}
          </th>
        </tr>
      </tfoot>
    </table>
  );
}
