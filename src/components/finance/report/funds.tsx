import Link from "next/link";

import { NavLink } from "@/components/manager/nav-link";
import { StatTilesSkeleton } from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import type { getBalances, getUnpaidExpenses } from "@/lib/finance/data";
import { formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Money in hand and money still to pay. Both are as of now, whatever period
 * is on screen, and say so. An error here never takes the report down.
 */
export async function FundTiles({
  balances,
  unpaid,
}: {
  balances: ReturnType<typeof getBalances>;
  unpaid: ReturnType<typeof getUnpaidExpenses>;
}) {
  const [funds, bills] = await Promise.all([balances, unpaid]);
  const oldest = bills.data?.at(-1)?.expense_date;
  const focus =
    "rounded-xl outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <>
      <NavLink
        href="/finance/accounts"
        className={cn(focus, "max-sm:order-last max-sm:col-span-2")}
      >
        <StatTile
          label="Số dư các quỹ, hiện tại"
          value={
            funds.data
              ? formatVND(funds.data.reduce((sum, a) => sum + a.balance, 0))
              : "—"
          }
          hint={
            funds.data
              ? `${funds.data.length} tài khoản: tiền mặt, ngân hàng, ví, OTA`
              : "Chưa đọc được số dư."
          }
        />
      </NavLink>
      <Link
        // The list shows one month: open the one with the oldest bill.
        href={`/finance/expenses${oldest ? `?month=${oldest.slice(0, 7)}` : ""}`}
        className={focus}
      >
        <StatTile
          label="Chưa chi, mọi kỳ"
          value={
            bills.data
              ? formatVND(bills.data.reduce((sum, e) => sum + e.amount, 0))
              : "—"
          }
          hint={
            !bills.data
              ? "Chưa đọc được khoản chưa chi."
              : oldest
                ? `${bills.data.length} khoản, cũ nhất ngày ${formatDate(oldest)}`
                : "Không còn khoản nào phải trả."
          }
        />
      </Link>
    </>
  );
}

export function FundTilesSkeleton() {
  return (
    <>
      <StatTilesSkeleton count={1} hint="h-8" />
      <StatTilesSkeleton
        count={1}
        className="max-sm:order-last max-sm:col-span-2"
        hint="h-4 sm:h-8"
      />
    </>
  );
}
