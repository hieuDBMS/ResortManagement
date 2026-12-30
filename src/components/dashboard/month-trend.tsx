"use client";

import { useRouter } from "next/navigation";

import {
  ColumnChart,
  type ColumnDatum,
} from "@/components/charts/column-chart";
import { BOOKS } from "@/lib/finance/books";
import { FINANCE_SERIES } from "@/lib/finance/report";

/** Income and expenses per month; a month opens its report. */
export function MonthTrend({
  data,
  months,
}: {
  data: ColumnDatum[];
  /** "2026-12" of each column. */
  months: string[];
}) {
  const router = useRouter();
  return (
    <div className="[--trend:220px] xl:[--trend:18.5rem]">
      <ColumnChart
        height="var(--trend)"
        title="Thu và chi theo tháng"
        data={data}
        series={FINANCE_SERIES}
        showDifference
        onOpen={(index) =>
          router.push(`${BOOKS.resort.report.href}?month=${months[index]}`)
        }
        openLabel="Mở tháng"
      />
    </div>
  );
}
