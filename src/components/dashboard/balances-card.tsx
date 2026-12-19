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
import { getBalances } from "@/lib/finance/data";
import { formatCompactVND, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Balance of every money account. */
export async function BalancesCard() {
  await prefetch();
  const balances = await getBalances();
  return (
    <Card className="lg:col-span-2 xl:col-span-2">
      <CardHeader>
        <CardTitle>Số dư các quỹ</CardTitle>
        <CardDescription>Tổng vào và ra từ khi bắt đầu ghi sổ.</CardDescription>
        <CardAction>
          <CardLink href="/finance/accounts">Tài khoản quỹ</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {balances.error ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{balances.error}</p>
            <RetryButton />
          </div>
        ) : (
          <ul className="divide-y text-sm">
            {balances.data!.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="min-w-0">
                  <span className="block">{a.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Vào {formatCompactVND(a.total_in)} · Ra{" "}
                    {formatCompactVND(a.total_out)}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 font-medium tabular-nums",
                    a.balance < 0 && "text-destructive",
                  )}
                >
                  {formatVND(a.balance)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
