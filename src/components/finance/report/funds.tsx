import { StatTilesSkeleton } from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import type {
  getBalances,
  getSoldTotals,
  getUnpaidExpenses,
} from "@/lib/finance/data";
import { soldByWeight } from "@/lib/finance/sales";
import { formatDate, formatUnitPrice, formatVND } from "@/lib/format";
import { formatKg } from "@/lib/fish/kg";

/**
 * Figures of the report that it does not wait for. An error here never takes the report
 * down. The first one takes the whole width under the others on a phone.
 */
const LAST_ON_A_PHONE = "max-sm:order-last max-sm:col-span-2";

/** Money in hand: as of now, whatever period is on screen, and it says so. */
export async function FundsTile({
  balances,
}: {
  balances: ReturnType<typeof getBalances>;
}) {
  const { data } = await balances;
  return (
    <StatTile
      href="/finance/accounts"
      className={LAST_ON_A_PHONE}
      label="Số dư các quỹ, hiện tại"
      value={
        data ? formatVND(data.reduce((sum, a) => sum + a.balance, 0)) : "—"
      }
      hint={
        data
          ? `${data.length} tài khoản: tiền mặt, ngân hàng, ví, OTA`
          : "Chưa đọc được số dư."
      }
    />
  );
}

/** What a book without funds sold in the period: kilos, and what one of them brought. */
export async function SoldTile({
  sold,
}: {
  sold: ReturnType<typeof getSoldTotals>;
}) {
  const { data } = await sold;
  const { kg, average } = soldByWeight(data ?? []);
  return (
    <StatTile
      className={LAST_ON_A_PHONE}
      label="Đã bán trong kỳ"
      value={data ? `${formatKg(kg)} kg` : "—"}
      hint={
        !data
          ? "Chưa đọc được số kg đã bán."
          : average === null
            ? "Tính từ các khoản thu có ghi số kg."
            : `Bình quân ${formatUnitPrice(average)} một kg.`
      }
    />
  );
}

/** Money still to pay, of every period. */
export async function UnpaidTile({
  href,
  unpaid,
}: {
  /** The list of expenses. */
  href: string;
  unpaid: ReturnType<typeof getUnpaidExpenses>;
}) {
  const { data } = await unpaid;
  const oldest = data?.at(-1)?.expense_date;
  return (
    <StatTile
      // The list shows one month: open the one with the oldest bill.
      href={`${href}${oldest ? `?month=${oldest.slice(0, 7)}` : ""}`}
      label="Chưa chi, mọi kỳ"
      value={data ? formatVND(data.reduce((sum, e) => sum + e.amount, 0)) : "—"}
      hint={
        !data
          ? "Chưa đọc được khoản chưa chi."
          : oldest
            ? `${data.length} khoản, cũ nhất ngày ${formatDate(oldest)}`
            : "Không còn khoản nào phải trả."
      }
    />
  );
}

export function FundTilesSkeleton() {
  return (
    <>
      <StatTilesSkeleton count={1} hint="h-8 xl:h-4" />
      <StatTilesSkeleton
        count={1}
        className={LAST_ON_A_PHONE}
        hint="h-4 sm:h-8 xl:h-4"
      />
    </>
  );
}
