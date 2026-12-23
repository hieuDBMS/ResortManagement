import { FlowChart } from "@/components/finance/report/flow-chart";
import { MonthTable } from "@/components/finance/report/month-table";
import { CardSkeleton } from "@/components/manager/skeletons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ReportRange } from "@/lib/finance/range";
import type { FinanceReport } from "@/lib/finance/report-data";

/** "Theo tháng": the last twelve months, and every category month by month. */
export function MonthsPart({
  report,
  range,
  today,
}: {
  report: FinanceReport;
  range: ReportRange;
  today: string;
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Xu hướng 12 tháng</CardTitle>
          <CardDescription className="print:hidden">
            Bấm vào một tháng để xem báo cáo của tháng đó.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FlowChart
            title="Thu và chi 12 tháng"
            data={report.trend}
            buckets={report.trendMonths}
            unit="tháng"
            today={today}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Bảng thu chi theo tháng</CardTitle>
          <CardDescription>
            {range.kind === "month"
              ? `6 tháng, đến ${range.label.toLowerCase()}.`
              : `${range.label}. Chỉ tính các ngày trong kỳ.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MonthTable matrix={report.matrix} />
        </CardContent>
      </Card>
    </>
  );
}

export function MonthsSkeleton() {
  return (
    <>
      <CardSkeleton bodyClassName="h-80" />
      <CardSkeleton bodyClassName="h-120" />
    </>
  );
}
