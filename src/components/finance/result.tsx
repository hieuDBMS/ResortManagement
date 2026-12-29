import { toneDotClass } from "@/components/manager/status-badge";
import { resultName, type Result } from "@/lib/finance/result";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "Lãi 1.250.000 ₫" with its dot (FR-D15): never the colour alone, and no minus sign. */
export function ResultText({
  net,
  shared = false,
  className,
}: {
  net: number;
  /** Spent for the whole resort: no loss of this department. */
  shared?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-1.5 whitespace-nowrap tabular-nums",
        className,
      )}
    >
      {net !== 0 ? (
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 self-center rounded-full",
            toneDotClass(shared ? "neutral" : net > 0 ? "good" : "critical"),
          )}
        />
      ) : null}
      {net !== 0 ? (
        <span className="font-normal text-muted-foreground">
          {shared ? "Chi chung" : resultName(net)}
        </span>
      ) : null}
      <span className="font-semibold">{formatVND(Math.abs(net))}</span>
    </span>
  );
}

/** What came in over what went out, on the scale that all rows share. */
export function ResultBars({
  row: { income, expense },
  largest,
}: {
  row: Pick<Result, "income" | "expense">;
  /** The largest amount of all rows. */
  largest: number;
}) {
  return (
    <span className="mt-1.5 block space-y-1">
      {(
        [
          ["Thu", income, "bg-chart-1"],
          ["Chi", expense, "bg-chart-2"],
        ] as const
      ).map(([name, amount, color]) =>
        amount > 0 ? (
          <span
            key={name}
            className="flex items-center gap-2 text-xs text-muted-foreground"
          >
            <span className="w-6 shrink-0">{name}</span>
            <span aria-hidden className="h-2 flex-1">
              <span
                className={cn("block h-full min-w-1 rounded-full", color)}
                style={{ width: `${(amount / largest) * 100}%` }}
              />
            </span>
            <span className="w-24 shrink-0 text-right whitespace-nowrap tabular-nums">
              {formatVND(amount)}
            </span>
          </span>
        ) : null,
      )}
    </span>
  );
}

export const largestOf = (rows: Pick<Result, "income" | "expense">[]) =>
  Math.max(1, ...rows.flatMap(({ income, expense }) => [income, expense]));

/** Every department of a period, without what is behind it: for the report (FR-D15). */
export function ResultList({ results }: { results: Result[] }) {
  const largest = largestOf(results);
  return (
    <ul className="grid gap-x-10 gap-y-4 md:grid-cols-2 print:grid-cols-2">
      {results.map((row) => (
        <li key={row.name} className="min-w-0 break-inside-avoid text-sm">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">{row.name}</span>
            <ResultText net={row.net} shared={row.shared} />
          </span>
          <ResultBars row={row} largest={largest} />
        </li>
      ))}
    </ul>
  );
}
