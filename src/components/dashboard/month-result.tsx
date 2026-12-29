import type { ReactNode } from "react";

import { ResultText } from "@/components/finance/result";
import { NavLink } from "@/components/manager/nav-link";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The month under its departments (FR-D15): incomes less expenses, and what is left of that
 * after the pay, which no expense holds until somebody writes it down (FR-H11).
 */
export function MonthResult({
  name,
  net,
  wages,
}: {
  /** "tháng 12/2026" */
  name: string;
  net: number;
  /**
   * "recorded": among the expenses already. "unknown": not worked out, or not for this
   * reader to know. Otherwise what the attendance comes to.
   */
  wages: "recorded" | "unknown" | { label: string; amount: number };
}) {
  const pay = typeof wages === "object" ? wages : null;
  return (
    <section
      aria-label={`Lãi lỗ ${name}`}
      className="mt-4 rounded-xl border bg-muted/40 p-3 sm:px-4"
    >
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
        <Figure name="Thu trừ chi">
          <ResultText net={net} />
        </Figure>
        {pay ? (
          <>
            <Figure name={pay.label}>
              <span className="font-semibold">{formatVND(pay.amount)}</span>
            </Figure>
            <Figure name="Sau khi trừ lương" className="max-sm:col-span-2">
              <ResultText net={net - pay.amount} />
            </Figure>
          </>
        ) : null}
      </dl>
      <p className="mt-2 text-xs text-pretty text-muted-foreground">
        {wages === "recorded" ? (
          "Đã gồm lương ghi trong khoản chi."
        ) : pay ? (
          <>
            Lương tính từ{" "}
            <NavLink
              href="/attendance/payroll"
              className="underline underline-offset-2 hover:text-foreground"
            >
              chấm công
            </NavLink>
            , chưa ghi vào khoản chi nào.
          </>
        ) : (
          "Chưa trừ lương nhân viên."
        )}
      </p>
    </section>
  );
}

const Figure = ({
  name,
  children,
  className,
}: {
  name: string;
  children: ReactNode;
  className?: string;
}) => (
  <div className={cn("min-w-0 text-sm tabular-nums", className)}>
    <dt className="text-xs text-muted-foreground">{name}</dt>
    <dd className="mt-0.5 whitespace-nowrap">{children}</dd>
  </div>
);
