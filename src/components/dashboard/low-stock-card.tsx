import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import { RetryButton } from "@/components/manager/retry-button";
import { StatusBadge } from "@/components/manager/status-badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getToday } from "@/lib/finance/data";
import { getStock } from "@/lib/inventory/data";
import { formatStock, stockRows, stockStatus } from "@/lib/inventory/stock";

const SHOWN = 6;

/** Items to buy, and goods about to expire (FR-D04, FR-I07). */
export async function LowStockCard() {
  await prefetch();
  const [stock, today] = await Promise.all([getStock(), getToday()]);
  const rows = stock.data
    ? stockRows(stock.data, today).filter((row) => row.short || row.expiry)
    : [];
  return (
    <Card className="lg:col-span-2 xl:col-span-3">
      <CardHeader>
        <CardTitle>Kho cần chú ý</CardTitle>
        <CardDescription>
          {stock.error !== null
            ? stock.error
            : rows.length > 0
              ? `${rows.length} mặt hàng cần mua, cận hạn hoặc hết hạn`
              : "Không có mặt hàng nào cần mua hay cận hạn."}
        </CardDescription>
        <CardAction>
          <CardLink href="/inventory/stock">Tồn kho</CardLink>
        </CardAction>
      </CardHeader>
      {stock.error !== null || rows.length > 0 ? (
        <CardContent>
          {stock.error !== null ? <RetryButton /> : null}
          <ul className="grid grid-cols-1 gap-x-8 text-sm md:grid-cols-2 xl:grid-cols-3">
            {rows.slice(0, SHOWN).map((row) => (
              <li
                key={row.item.id}
                className="flex items-center justify-between gap-3 border-b py-2.5"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {row.item.name}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Còn {formatStock(row.total, row.item.base_unit)}
                    {row.item.min_stock > 0
                      ? ` / tối thiểu ${formatStock(row.item.min_stock)}`
                      : ""}
                  </span>
                </span>
                <StatusBadge {...stockStatus(row)} />
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  );
}
