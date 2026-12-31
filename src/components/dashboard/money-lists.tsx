import { AreaDays } from "@/components/dashboard/area-days";
import { ShareRow, TONES, type Tone } from "@/components/dashboard/share-row";
import type { FinanceBook } from "@/lib/finance/books";
import type { DepartmentResult } from "@/lib/finance/department-book";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = {
  book: FinanceBook;
  /** The largest first. */
  parts: DepartmentResult[];
  /** "2026-12": the lists of records show one month. */
  month: string;
};

/**
 * An area that is one business (FR-D14): where its money came from and what it went to, side by
 * side on a wide screen. Its profit or loss stands beside them and belongs to all of it.
 */
export const MoneyLists = ({
  income,
  expense,
  parts,
  ...props
}: Props & { income: number; expense: number }) => (
  <div className="grid items-start gap-x-8 gap-y-6 @2xl:grid-cols-2">
    <MoneyList
      {...props}
      title="Thu từ đâu"
      tone="income"
      total={income}
      parts={parts.filter(({ side }) => side === "income")}
    />
    <MoneyList
      {...props}
      title="Chi vào việc gì"
      tone="expense"
      total={expense}
      parts={parts.filter(({ side }) => side === "expense")}
    />
  </div>
);

/** Days that an opened line starts with: the restaurant earns on every one. */
const FIRST_DAYS = 8;

function MoneyList({
  title,
  tone,
  total,
  book,
  parts,
  month,
}: Props & { title: string; tone: Tone; total: number }) {
  return (
    <section aria-label={title} className="@container min-w-0">
      <div className="flex items-baseline justify-between gap-3 border-b px-2 pb-2 text-sm">
        <h3 className="flex items-center gap-1.5 text-muted-foreground">
          <span
            aria-hidden
            className={cn("size-2.5 shrink-0 rounded-sm", TONES[tone])}
          />
          {title}
        </h3>
        <span className="font-semibold whitespace-nowrap tabular-nums">
          {formatVND(total)}
        </span>
      </div>
      {parts.length === 0 ? (
        <p className="px-2 py-4 text-sm text-muted-foreground">
          Chưa có khoản {tone === "income" ? "thu" : "chi"} nào.
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {parts.map((part) => {
            const amount = part.income + part.expense;
            return (
              <ShareRow
                key={part.name}
                name={part.name}
                tone={tone}
                amount={amount}
                share={amount / total}
              >
                <AreaDays
                  book={book}
                  part={part}
                  month={month}
                  first={FIRST_DAYS}
                />
              </ShareRow>
            );
          })}
        </ul>
      )}
    </section>
  );
}
