import type { ReactNode } from "react";

import { ResultText } from "@/components/finance/result";
import { NavLink } from "@/components/manager/nav-link";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * What is known of the pay of a month. "recorded": it is among the expenses already.
 * Otherwise what the attendance comes to, and the payroll it is taken from.
 */
export type Pay = "recorded" | { label: string; amount: number; href: string };

/**
 * The period under its departments (FR-D15): incomes less expenses, and for a month what is
 * left of that after the pay, which no expense holds until somebody writes it down (FR-H11).
 */
export function MonthResult({
  name,
  net,
  pay = null,
}: {
  /** "tháng 12/2026" */
  name: string;
  net: number;
  /** Null when it is not worked out, or not for this reader to know. */
  pay?: Pay | null;
}) {
  if (pay === null || pay === "recorded") {
    return (
      <p className="text-xs text-pretty text-muted-foreground">
        {pay === "recorded"
          ? "Đã gồm lương ghi trong khoản chi."
          : "Chưa trừ lương nhân viên."}
      </p>
    );
  }
  return (
    <section
      aria-label={`Lãi lỗ ${name} sau khi trừ lương`}
      className="rounded-xl border bg-muted/40 p-3 sm:px-4"
    >
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 tiny:grid-cols-1">
        <Figure name="Thu trừ chi">
          <ResultText net={net} />
        </Figure>
        <Figure name={pay.label}>
          <span className="font-semibold">{formatVND(pay.amount)}</span>
        </Figure>
        <Figure
          name="Sau khi trừ lương"
          className="max-sm:col-span-2 tiny:col-span-1"
        >
          <ResultText net={net - pay.amount} />
        </Figure>
      </dl>
      <p className="mt-2 text-xs text-pretty text-muted-foreground">
        Lương tính từ{" "}
        <NavLink
          href={pay.href}
          className="underline underline-offset-2 hover:text-foreground"
        >
          chấm công
        </NavLink>
        , chưa ghi vào khoản chi nào.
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
