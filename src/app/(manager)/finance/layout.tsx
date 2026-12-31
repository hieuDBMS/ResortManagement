import { Suspense } from "react";

import { BookBar } from "@/components/finance/book-bar";

/** The money of the resort; its report, incomes and expenses lead to the other areas (FR-F29). */
export default function FinanceLayout({ children }: LayoutProps<"/finance">) {
  return (
    <>
      {/* A page of one bill is not known before somebody asks for it. */}
      <Suspense fallback={null}>
        <BookBar />
      </Suspense>
      {children}
    </>
  );
}
