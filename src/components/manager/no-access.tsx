import type { ReactNode } from "react";

/**
 * In place of a screen that a role may not read (FR-A02). The database answers with
 * no rows, not an error, and those would show as zeros that are not true.
 */
export function NoAccess({ children }: { children: ReactNode }) {
  return (
    <p className="panel px-4 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/** Incomes, expenses, funds and their report (`readFinance`). */
export function FinanceReadersOnly() {
  return (
    <NoAccess>
      Chỉ quản lý, giám đốc và lễ tân xem được thu chi và quỹ.
    </NoAccess>
  );
}
