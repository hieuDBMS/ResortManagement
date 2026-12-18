import { Banknote, Landmark, Smartphone, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  CardSkeleton,
  Loading,
  StatTilesSkeleton,
} from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MONEY_ACCOUNT_KIND, type MoneyAccountKind } from "@/lib/domain";
import { getBalances, getEntries, getToday } from "@/lib/finance/data";
import { monthPeriod } from "@/lib/finance/period";
import { byAccount } from "@/lib/finance/report";
import { formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Tài khoản quỹ · ResortManagement" };

const KIND_ICON: Record<MoneyAccountKind, typeof Wallet> = {
  cash: Banknote,
  bank: Landmark,
  ewallet: Smartphone,
  clearing: Wallet,
};

export default function AccountsPage() {
  return (
    <>
      <PageHeader
        title="Tài khoản quỹ"
        description="Số dư = số dư đầu + các khoản thu − các khoản chi đã chi. Luôn tính từ sổ thu chi, không sửa tay. Phiếu chuyển quỹ chưa được tính (sẽ có cùng màn hình Chuyển quỹ)."
      />
      <Suspense fallback={<AccountsSkeleton />}>
        <AccountsContent />
      </Suspense>
    </>
  );
}

function AccountsSkeleton() {
  return (
    <Loading className="space-y-4">
      <StatTilesSkeleton count={4} className="sm:grid-cols-2 xl:grid-cols-4" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <CardSkeleton bodyClassName="h-24" />
        <CardSkeleton bodyClassName="h-24" />
        <CardSkeleton bodyClassName="h-24" />
      </div>
    </Loading>
  );
}

async function AccountsContent() {
  await prefetch(); // Query only when the user heads here, not for every link.
  const month = monthPeriod((await getToday()).slice(0, 7));
  const [balances, entries] = await Promise.all([
    getBalances(),
    getEntries(month.from, month.to),
  ]);
  const error = balances.error ?? entries.error;
  if (error) return <LoadError message={error} />;

  const accounts = balances.data!.filter((a) => a.is_active || a.balance !== 0);
  const monthly = byAccount(entries.data!);
  const totalOf = (kinds: MoneyAccountKind[]) =>
    accounts
      .filter((a) => kinds.includes(a.kind))
      .reduce((sum, a) => sum + a.balance, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Tổng tất cả quỹ"
          value={formatVND(totalOf(["cash", "bank", "ewallet", "clearing"]))}
        />
        <StatTile label="Tiền mặt" value={formatVND(totalOf(["cash"]))} />
        <StatTile label="Ngân hàng" value={formatVND(totalOf(["bank"]))} />
        <StatTile
          label="Ví điện tử và OTA"
          value={formatVND(totalOf(["ewallet", "clearing"]))}
          hint="OTA thu hộ, chờ chuyển về"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((account) => {
          const Icon = KIND_ICON[account.kind];
          const m = monthly.get(account.id) ?? { in: 0, out: 0 };
          return (
            <Card key={account.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {account.name}
                </CardTitle>
                <CardDescription>
                  {MONEY_ACCOUNT_KIND[account.kind]}
                  {account.account_no ? ` · ${account.account_no}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p
                  className={
                    account.balance < 0
                      ? "text-2xl font-semibold text-destructive tabular-nums"
                      : "text-2xl font-semibold tabular-nums"
                  }
                >
                  {formatVND(account.balance)}
                </p>
                {account.balance < 0 ? (
                  <p className="text-xs text-destructive">
                    Số dư âm: kiểm tra số dư đầu kỳ hoặc khoản chi chọn nhầm
                    quỹ.
                  </p>
                ) : null}
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Vào trong tháng
                    </dt>
                    <dd className="tabular-nums">{formatVND(m.in)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Ra trong tháng
                    </dt>
                    <dd className="tabular-nums">{formatVND(m.out)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
