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
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 text-left font-medium">Tài khoản</th>
                <th className="pb-2 text-right font-medium">Vào</th>
                <th className="pb-2 text-right font-medium">Ra</th>
                <th className="pb-2 text-right font-medium">Số dư</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {balances.data!.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="py-2">{a.name}</td>
                  <td className="py-2 text-right text-muted-foreground">
                    {formatCompactVND(a.total_in)}
                  </td>
                  <td className="py-2 text-right text-muted-foreground">
                    {formatCompactVND(a.total_out)}
                  </td>
                  <td className="py-2 text-right font-medium">
                    {formatVND(a.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
