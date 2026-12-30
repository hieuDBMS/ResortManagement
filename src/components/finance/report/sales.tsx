import { LoadError } from "@/components/finance/load-error";
import { SoldCard } from "@/components/finance/report/sold-card";
import { CardSkeleton } from "@/components/manager/skeletons";
import { soldBySource } from "@/lib/finance/analysis";
import { getSoldTotals } from "@/lib/finance/data";
import type { Comparison, ReportRange } from "@/lib/finance/range";
import { inRange } from "@/lib/finance/report";
import type { FinanceReport } from "@/lib/finance/report-data";

/** Sent to the browser of the many items of a year. */
const MAX_ITEMS = 30;

/** What each source of income sold (FR-F25, FR-D10), from the items of the incomes. */
export async function Sales({
  report: { book, entries, sides, lastDay },
  range,
  comparison,
}: {
  report: Pick<FinanceReport, "book" | "entries" | "sides" | "lastDay">;
  range: ReportRange;
  comparison: Comparison;
}) {
  // Up to today, as the days it is compared with.
  const [now, before] = await Promise.all([
    getSoldTotals(book, range.from, lastDay),
    comparison ? getSoldTotals(book, comparison.from, comparison.to) : null,
  ]);
  if (now.error !== null) return <LoadError message={now.error} />;

  const sources = soldBySource(
    { totals: now.data, entries: inRange(entries, range.from, lastDay) },
    before?.data && sides
      ? { totals: before.data, entries: sides.previous }
      : null,
  );
  return (
    <SoldCard
      sources={sources.map(({ items, ...rest }) => ({
        ...rest,
        most: items.filter((item) => item.amount > 0).slice(0, MAX_ITEMS),
        often: items
          .toSorted((a, b) => b.quantity - a.quantity || b.amount - a.amount)
          .slice(0, MAX_ITEMS),
      }))}
      compared={comparison?.label ?? null}
    />
  );
}

export const SalesSkeleton = () => (
  <CardSkeleton description bodyClassName="h-96" />
);
