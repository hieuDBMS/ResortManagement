import type { Metadata } from "next";

import { ExpensesScreen } from "@/components/finance/expenses-screen";
import { BOOKS } from "@/lib/finance/books";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { RESORT_NAME } from "@/lib/resort";

export const metadata: Metadata = {
  title: `${BOOKS.fish.expenses.title} · ${RESORT_NAME}`,
};

export default function FishExpensesPage({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  return <ExpensesScreen book="fish" searchParams={searchParams} />;
}
