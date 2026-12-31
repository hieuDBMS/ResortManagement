import type { Metadata } from "next";

import { ReportScreen } from "@/components/finance/report/report-screen";
import { BOOKS } from "@/lib/finance/books";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { RESORT_NAME } from "@/lib/resort";

export const metadata: Metadata = {
  title: `${BOOKS.garden.report.title} · ${RESORT_NAME}`,
};

export default function GardenReportPage({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  return <ReportScreen book="garden" searchParams={searchParams} />;
}
