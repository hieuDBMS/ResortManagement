"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { useDayOpener } from "@/components/finance/report/day-book";
import {
  DataTable,
  type Column,
  type RowGroup,
} from "@/components/manager/data-table";
import { dayMonth, dayName } from "@/lib/calendar";
import {
  ledgerRows,
  type DayTotal,
  type LedgerRow as Row,
} from "@/lib/finance/day-book";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Longer than this, the days go under headings of their months. */
const MAX_FLAT = 62;

/**
 * The day book (FR-D09): one line per day with everything that came in and went out,
 * the latest first. A line opens its day.
 */
export function DayLedger({
  days,
  today,
}: {
  /** Oldest first. */
  days: DayTotal[];
  today: string;
}) {
  const opener = useDayOpener();
  const months = [...new Set(days.map((day) => day.date.slice(0, 7)))];
  const [open, setOpen] = useState(() => new Set(months.slice(-1)));

  const rows = ledgerRows(days);

  const columns: Column<Row>[] = [
    {
      key: "date",
      header: "Ngày",
      phone: "title",
      cell: (row) => (
        <button
          type="button"
          className="rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="mr-2 font-medium whitespace-nowrap">
            {dayName(row.date, today)}, {dayMonth(row.date)}
          </span>
          <span className="block text-xs whitespace-nowrap text-muted-foreground stacked:inline-block">
            {row.count > 0 ? `${row.count} khoản` : "Chưa ghi gì"}
          </span>
        </button>
      ),
    },
    {
      key: "income",
      header: "Thu",
      align: "right",
      cell: (row) => amount(row.income),
    },
    {
      key: "expense",
      header: "Chi",
      align: "right",
      cell: (row) => amount(row.expense),
    },
    {
      key: "net",
      header: "Chênh lệch",
      align: "right",
      phone: "value",
      cell: (row) => <Signed value={row.net} />,
    },
    {
      key: "running",
      header: "Cộng dồn",
      align: "right",
      phone: "hidden",
      className: "text-muted-foreground",
      cell: (row) => formatVND(row.running).replace("-", "−"),
    },
    {
      key: "open",
      header: <span className="sr-only">Mở</span>,
      align: "right",
      phone: "action",
      className: "w-10 print:hidden",
      cell: () => (
        <ChevronRight
          aria-hidden
          className="inline size-4 text-muted-foreground stacked:mt-2.5 stacked:mr-2 stacked:block"
        />
      ),
    },
  ];

  const table = {
    columns,
    rowKey: (row: Row) => row.date,
    onRowClick: opener ? (row: Row) => opener.open(row.date) : undefined,
    empty: "Kỳ này chưa có ngày nào.",
  };
  if (days.length <= MAX_FLAT) return <DataTable {...table} rows={rows} />;

  const groups = months.reverse().map((key): RowGroup<Row> => {
    // Over a long period only the days with something in them.
    const all = rows.filter((row) => row.date.startsWith(key) && row.count > 0);
    const isOpen = open.has(key);
    return {
      key,
      label: (
        <span className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-semibold">{monthPeriod(key).label}</span>
          <span className="text-xs text-muted-foreground">
            {all.length} ngày có thu chi
          </span>
        </span>
      ),
      value: <Signed value={all.reduce((sum, row) => sum + row.net, 0)} />,
      rows: isOpen ? all : [],
      open: isOpen,
      onToggle: () => {
        const next = new Set(open);
        if (!next.delete(key)) next.add(key);
        setOpen(next);
      },
    };
  });
  return <DataTable {...table} groups={groups} />;
}

const amount = (value: number) => (value > 0 ? formatVND(value) : "–");

function Signed({ value }: { value: number }) {
  return (
    <span className={cn("font-medium", value < 0 && "text-destructive")}>
      {value > 0 ? "+" : ""}
      {formatVND(value).replace("-", "−")}
    </span>
  );
}
