import { LoadError } from "@/components/finance/load-error";
import { BreakdownCard } from "@/components/finance/report/breakdown-card";
import { ItemsCard } from "@/components/finance/report/items-card";
import { CardSkeleton } from "@/components/manager/skeletons";
import { itemTotals, priceChanges } from "@/lib/finance/analysis";
import { getExpensesBetween } from "@/lib/finance/data";
import type { Comparison, ReportRange } from "@/lib/finance/range";
import { breakdown } from "@/lib/finance/report";
import type { FinanceReport } from "@/lib/finance/report-data";
import { formatCompactVND } from "@/lib/format";

/** Sent to the browser of the many items of a year. */
const MAX_ITEMS = 30;
const NOT_WRITTEN = "Không ghi";

/** Who was paid and for what (FR-D10), from the suppliers and items of the expenses. */
export async function Purchases({
  report,
  range,
  comparison,
}: {
  report: Pick<FinanceReport, "entries" | "sides">;
  range: ReportRange;
  comparison: Comparison;
}) {
  const [now, before] = await Promise.all([
    getExpensesBetween(range.from, range.to),
    comparison ? getExpensesBetween(comparison.from, comparison.to) : null,
  ]);
  if (now.error !== null) return <LoadError message={now.error} />;

  // Without the earlier period the lists still say who and what.
  const earlier = before?.data ?? null;
  const suppliers = new Map(
    [...(earlier ?? []), ...now.data].map((e) => [e.id, e.supplier_name]),
  );
  const rows = breakdown(
    report.entries,
    "expense",
    (entry) => suppliers.get(entry.id) || NOT_WRITTEN,
    earlier ? report.sides : null,
  );
  const unknown = rows.find((row) => row.label === NOT_WRITTEN)?.value ?? 0;
  const items = itemTotals(now.data);

  return (
    <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2 print:grid-cols-2">
      <BreakdownCard
        title="Mua của ai"
        description={
          unknown > 0
            ? `Còn ${formatCompactVND(unknown)} không ghi tên người bán.`
            : undefined
        }
        color="var(--chart-2)"
        upIsGood={false}
        empty="Chưa có khoản chi nào ghi nhà cung cấp."
        views={[
          {
            name: "Nhà cung cấp",
            rows: rows.filter((row) => row.label !== NOT_WRITTEN),
          },
        ]}
      />
      <ItemsCard
        items={items.slice(0, MAX_ITEMS)}
        changes={
          earlier &&
          priceChanges(items, itemTotals(earlier)).slice(0, MAX_ITEMS)
        }
        compared={comparison?.label ?? null}
      />
    </div>
  );
}

export function PurchasesSkeleton() {
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
      <CardSkeleton bodyClassName="h-80" />
      <CardSkeleton bodyClassName="h-80" />
    </div>
  );
}
