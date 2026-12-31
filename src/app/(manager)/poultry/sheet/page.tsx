import type { Metadata } from "next";

import { SheetScreen } from "@/components/finance/report/sheet-screen";
import { BOOKS } from "@/lib/finance/books";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { RESORT_NAME } from "@/lib/resort";

export const metadata: Metadata = {
  title: `${BOOKS.poultry.paper} ngày, tuần · ${RESORT_NAME}`,
};

export default function PoultrySheetPage({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  return <SheetScreen book="poultry" searchParams={searchParams} />;
}
