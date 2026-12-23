"use client";

import { OpenDay } from "@/components/finance/report/day-book";
import { dayMonth } from "@/lib/calendar";
import type { EntryLine } from "@/lib/finance/report";
import { formatVND } from "@/lib/format";

/** Incomes or expenses behind a total: what, when, number and amount. A line opens its day. */
export function EntryLines({ entries }: { entries: EntryLine[] }) {
  return (
    <ul className="divide-y divide-border/70 text-sm">
      {entries.map((entry) => (
        <li key={entry.id}>
          <OpenDay
            date={entry.entry_date}
            className="flex w-full items-start justify-between gap-4 rounded-md py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:-mx-2 sm:w-[calc(100%+1rem)] sm:px-2"
          >
            <span className="min-w-0">
              <span
                className="line-clamp-2 break-words"
                title={entry.description}
              >
                {entry.description || "Không có mô tả"}
              </span>
              <span className="block text-xs text-muted-foreground tabular-nums">
                {dayMonth(entry.entry_date)} · {entry.number}
              </span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">
              {formatVND(entry.amount)}
            </span>
          </OpenDay>
        </li>
      ))}
    </ul>
  );
}
