import { ChevronRight } from "lucide-react";
import { useRef, type CSSProperties, type ReactNode } from "react";

import { Delta } from "@/components/finance/report/delta";
import { NavLink } from "@/components/manager/nav-link";
import { useSettle } from "@/components/manager/use-settle";
import type { BoardComparison, BoardPeriod } from "@/lib/finance/board";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { resultName, resultText } from "@/lib/finance/result";
import { formatCompactVND, formatMillions, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The line under the figures: where the money of the area lies, or who owes it some. */
export type Foot = { label: string; amount: number; href: string };

/**
 * The area that is chosen (FR-D16): its period in three figures. Its columns are the periods
 * beside that one, and a tap on one shows it. Its parts follow its own width: it fills a phone,
 * and a third of a wide screen.
 */
export function ResultCard({
  book,
  periods,
  shown,
  onPick,
  comparison,
  average,
  foot,
  past,
  className,
}: {
  book: FinanceBook;
  periods: BoardPeriod[];
  shown: BoardPeriod;
  onPick: (period: BoardPeriod) => void;
  comparison: BoardComparison | null;
  average: { income: number; expense: number };
  foot: Foot | null;
  /** The period is over: what lies in the funds now is not of then. */
  past: boolean;
  className?: string;
}) {
  const figures = useRef<HTMLDivElement>(null);
  useSettle(figures, `${book} ${shown.range.query}`);
  const { report } = BOOKS[book];
  const { income, expense, count, range } = shown;
  const net = income - expense;
  const change = (side: "income" | "expense" | "net") => {
    if (!comparison?.previous) return null;
    const { current, previous } = comparison;
    return side === "net" ? (
      <Delta
        as="result"
        current={current.income - current.expense}
        previous={previous.income - previous.expense}
      />
    ) : (
      <Delta
        current={current[side]}
        previous={previous[side]}
        upIsGood={side === "income"}
      />
    );
  };
  const beside = (side: "income" | "expense") =>
    range.kind === "day"
      ? `Thường ngày ${formatCompactVND(Math.round(average[side]))}`
      : change(side);
  return (
    <section
      data-surface="feature"
      aria-label={`${report.title}, ${shown.name}`}
      className={cn(
        "@container/result flex min-w-0 flex-col justify-between gap-3 panel p-4 sm:gap-4 sm:p-5",
        className,
      )}
    >
      <div ref={figures}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 truncate font-semibold">{report.title}</h2>
          <NavLink
            href={`${report.href}?${range.query}`}
            className="-my-2 -mr-2 flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-2 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:-my-3 pointer-coarse:py-3"
          >
            Báo cáo
            <ChevronRight aria-hidden className="size-4" />
          </NavLink>
        </div>
        <p className="text-xs text-muted-foreground">
          {comparison
            ? comparison.previous
              ? `So với ${comparison.label}`
              : "Chưa có số liệu kỳ trước để so"
            : count > 0
              ? `${count} khoản thu, chi`
              : "Chưa ghi khoản nào"}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 @lg/result:grid-cols-3">
          <Amount name="Thu" color="var(--chart-1)" value={income}>
            {beside("income")}
          </Amount>
          <Amount name="Chi" color="var(--chart-2)" value={expense}>
            {beside("expense")}
          </Amount>
          <Amount name={resultName(net)} value={Math.abs(net)} last>
            {change("net")}
          </Amount>
        </dl>
      </div>

      {/* Dates of one's own have no others beside them. */}
      {periods.length > 1 ? (
        <Columns book={book} periods={periods} shown={shown} onPick={onPick} />
      ) : null}

      {foot ? (
        <NavLink
          href={foot.href}
          className="-mx-2 -mb-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
        >
          <span className="text-muted-foreground">
            {foot.label}
            {past ? " hiện nay" : null}
          </span>
          <span className="flex items-center gap-1 font-semibold whitespace-nowrap tabular-nums">
            {formatVND(foot.amount)}
            <ChevronRight
              aria-hidden
              className="size-4 text-muted-foreground"
            />
          </span>
        </NavLink>
      ) : null}
    </section>
  );
}

function Amount({
  name,
  value,
  color,
  last = false,
  children,
}: {
  name: string;
  value: number;
  color?: string;
  /** In a narrow card beside its name, in one line under the others. */
  last?: boolean;
  /** What it is set against; its place is kept, so that nothing moves without it. */
  children: ReactNode;
}) {
  const text = formatVND(value);
  return (
    <div
      className={cn(
        "min-w-0",
        last &&
          "@max-lg/result:col-span-2 @max-lg/result:grid @max-lg/result:grid-cols-[auto_minmax(0,1fr)] @max-lg/result:items-center @max-lg/result:gap-x-3 @max-lg/result:border-t @max-lg/result:pt-3",
      )}
    >
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {color ? (
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-sm"
            style={{ background: color }}
          />
        ) : null}
        {name}
      </dt>
      {/* As large as its place allows, so billions fit half a phone. */}
      <dd
        className="@container/amount font-semibold tracking-tight"
        style={
          { "--fit": `${(170 / text.length).toFixed(1)}cqw` } as CSSProperties
        }
      >
        <span
          className={cn(
            "block text-[clamp(0.875rem,var(--fit),1.75rem)] leading-9 whitespace-nowrap tabular-nums",
            last && "@max-lg/result:text-right",
          )}
        >
          {text}
        </span>
      </dd>
      <dd
        className={cn(
          "flex h-5 items-center text-xs whitespace-nowrap text-muted-foreground",
          last && "@max-lg/result:col-span-2 @max-lg/result:justify-end",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/**
 * "Lãi 5,5" in millions, short enough for a seventh of a small phone. Years and quarters have
 * room for the unit, and need it: "Lãi 1,4 tỷ".
 */
const shortResult = (net: number, roomy: boolean) => {
  if (net === 0) return "–";
  const amount = Math.abs(net);
  return `${resultName(net)} ${
    roomy || amount >= 1e9
      ? formatCompactVND(amount)
      : formatMillions(
          amount < 10_000_000 ? amount : Math.round(amount / 1e6) * 1e6,
        )
  }`;
};

/** Income and expenses of each period side by side; a tap shows that one. */
function Columns({
  book,
  periods,
  shown,
  onPick,
}: {
  book: FinanceBook;
  periods: BoardPeriod[];
  shown: BoardPeriod;
  onPick: (period: BoardPeriod) => void;
}) {
  const largest = Math.max(
    1,
    ...periods.flatMap(({ income, expense }) => [income, expense]),
  );
  const box = useRef<HTMLDivElement>(null);
  useSettle(box, `${book} ${periods[0].range.query}`);
  return (
    <div
      ref={box}
      role="group"
      aria-label="Chọn kỳ khác"
      className="-mx-1.5 grid max-h-80 flex-1 auto-cols-fr grid-flow-col"
    >
      {periods.map((period) => {
        const { range, name, short, income, expense } = period;
        const net = income - expense;
        const chosen = range.query === shown.range.query;
        return (
          <button
            key={range.query}
            type="button"
            aria-pressed={chosen}
            aria-label={`${name}: thu ${formatVND(income)}, chi ${formatVND(expense)}, ${resultText(net).toLowerCase()}`}
            title={`${name}\nThu ${formatVND(income)}\nChi ${formatVND(expense)}\n${resultText(net)}`}
            onClick={() => onPick(period)}
            className="flex min-w-0 pressable flex-col items-center rounded-xl px-0.5 pt-2 pb-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-muted"
          >
            <span
              aria-hidden
              className="relative min-h-14 w-full flex-1 md:min-h-16 short:min-h-10"
            >
              <span className="absolute inset-0 flex items-end justify-center gap-0.5">
                <Column part={income / largest} color="var(--chart-1)" />
                <Column part={expense / largest} color="var(--chart-2)" />
              </span>
            </span>
            <span
              className={cn(
                "mt-1.5 text-xs",
                chosen ? "font-semibold" : "text-muted-foreground",
              )}
            >
              {short}
            </span>
            <span className="text-[0.6875rem] whitespace-nowrap text-muted-foreground tabular-nums tiny:text-[0.625rem]">
              {shortResult(net, periods.length <= 4)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const Column = ({ part, color }: { part: number; color: string }) => (
  <span
    className="w-full max-w-3 rounded-t-[4px]"
    style={{
      height: part === 0 ? "1px" : `max(3px, ${part * 100}%)`,
      background: color,
    }}
  />
);
