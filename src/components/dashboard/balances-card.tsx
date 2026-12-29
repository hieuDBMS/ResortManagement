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
import { getCurrentUser } from "@/lib/auth";
import { shortText } from "@/lib/finance/cash-first";
import { getBalances } from "@/lib/finance/data";
import { formatCompactVND, formatVND } from "@/lib/format";
import { can } from "@/lib/permissions";

/** Balance of every money account. */
export async function BalancesCard({ className }: { className?: string }) {
  await prefetch();
  const [user, balances] = await Promise.all([getCurrentUser(), getBalances()]);
  if (!can(user.role, "readFinance")) return null;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Số dư các quỹ</CardTitle>
        <CardDescription>Vào và ra từ khi bắt đầu ghi sổ.</CardDescription>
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
          <ul className="divide-y divide-border/70 text-sm">
            {balances.data!.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{a.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Vào {formatCompactVND(a.total_in)} · Ra{" "}
                    {formatCompactVND(a.total_out)}
                  </span>
                  {a.short > 0 ? (
                    <span className="block text-xs text-pretty text-muted-foreground tabular-nums">
                      {shortText(a.short)}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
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
