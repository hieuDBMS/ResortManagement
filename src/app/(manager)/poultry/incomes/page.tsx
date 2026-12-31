import type { Metadata } from "next";

import { IncomesScreen } from "@/components/finance/incomes-screen";
import { BOOKS } from "@/lib/finance/books";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { RESORT_NAME } from "@/lib/resort";

export const metadata: Metadata = {
  title: `${BOOKS.poultry.incomes.title} · ${RESORT_NAME}`,
};

export default function PoultryIncomesPage({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  return <IncomesScreen book="poultry" searchParams={searchParams} />;
}
