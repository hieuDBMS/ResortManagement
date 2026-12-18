import type { EntryLine } from "@/lib/finance/report";
import { formatDate, formatVND } from "@/lib/format";

/** Incomes or expenses behind a total: what, when, number and amount. */
export function EntryLines({ entries }: { entries: EntryLine[] }) {
  return (
    <ul className="divide-y text-sm">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="flex items-start justify-between gap-4 py-2"
        >
          <div className="min-w-0">
            <p className="line-clamp-2 break-words" title={entry.description}>
              {entry.description || "Không có mô tả"}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatDate(entry.entry_date)} · {entry.number}
            </p>
          </div>
          <span className="shrink-0 font-medium tabular-nums">
            {formatVND(entry.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}
