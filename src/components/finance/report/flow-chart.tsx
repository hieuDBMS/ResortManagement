"use client";

import {
  ColumnChart,
  type ColumnDatum,
} from "@/components/charts/column-chart";
import { useDayOpener } from "@/components/finance/report/day-book";
import { useReportAddress } from "@/components/finance/report/use-report-address";
import type { Bucket } from "@/lib/finance/range";
import { FINANCE_SERIES } from "@/lib/finance/report";

/**
 * Income and expenses per day, week or month. A column leads one step closer: a day
 * opens, a week or a month becomes the period of the report.
 */
export function FlowChart({
  title,
  data,
  buckets,
  unit,
  today,
}: {
  title: string;
  data: ColumnDatum[];
  /** The dates of each column. */
  buckets: Bucket[];
  unit: "ngày" | "tuần" | "tháng";
  today: string;
}) {
  const opener = useDayOpener();
  const { href, go } = useReportAddress(today);

  function open(index: number) {
    const { from, to } = buckets[index];
    if (unit === "ngày") opener?.open(from);
    else if (unit === "tháng") go(href(`month=${from.slice(0, 7)}`));
    else go(href(`from=${from}&to=${to}`));
  }

  return (
    <ColumnChart
      title={title}
      data={data}
      series={FINANCE_SERIES}
      showDifference
      onOpen={open}
      openLabel={`Mở ${unit}`}
    />
  );
}
