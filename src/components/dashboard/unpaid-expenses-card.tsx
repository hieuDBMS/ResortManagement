import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import { RetryButton } from "@/components/manager/retry-button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getUnpaidExpenses } from "@/lib/finance/data";
import { formatVND } from "@/lib/format";

/** Expenses written down but not paid yet, of every month. */
export async function UnpaidExpensesCard() {
  await prefetch();
  const unpaid = await getUnpaidExpenses();
  const rows = unpaid.data ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Khoản chưa chi</CardTitle>
        <CardDescription>
          {unpaid.error
            ? "Chưa đọc được dữ liệu."
            : `${rows.length} khoản, ${formatVND(rows.reduce((sum, e) => sum + e.amount, 0))}`}
        </CardDescription>
        <CardAction>
          <CardLink href="/finance/expenses">Khoản chi</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {unpaid.error ? <RetryButton /> : null}
        <ul className="space-y-3 text-sm">
          {rows.slice(0, 5).map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3">
              <span>
                <span className="block font-medium">{e.description}</span>
                <span className="text-xs text-muted-foreground">
                  {e.department}
                  {e.created_by_name ? ` · ${e.created_by_name}` : ""}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">
                {formatVND(e.amount)}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
