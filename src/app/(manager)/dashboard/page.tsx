import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import { StatTile } from "@/components/manager/stat-tile";
import { StatusBadge, toneDotClass } from "@/components/manager/status-badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { BOOKING_STATUS, ROOM_STATUS, type RoomStatus } from "@/lib/domain";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { parsePeriod } from "@/lib/finance/period";
import {
  financeContext,
  listExpenses,
  loadBalances,
} from "@/lib/finance/queries";
import { sumBy } from "@/lib/finance/report";
import {
  formatCompactVND,
  formatNumber,
  formatPercent,
  formatVND,
  percentChange,
} from "@/lib/format";
import { SAMPLE_TODAY, bookings, rooms, stockByItem } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Tổng quan · ResortManagement" };

const ROOM_STATUS_ORDER: RoomStatus[] = [
  "occupied",
  "available",
  "cleaning",
  "maintenance",
];

export default function DashboardPage() {
  const roomCounts = ROOM_STATUS_ORDER.map((status) => ({
    status,
    count: rooms.filter((room) => room.status === status).length,
  }));
  const occupied = roomCounts[0].count;
  const sellable = rooms.filter((room) => room.status !== "maintenance").length;

  const arrivals = bookings.filter(
    (b) =>
      b.check_in === SAMPLE_TODAY &&
      (b.status === "confirmed" || b.status === "pending"),
  );
  const departures = bookings.filter(
    (b) => b.check_out === SAMPLE_TODAY && b.status === "checked_in",
  );
  const lowStock = stockByItem().filter((row) => row.isLow);

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description="Tình hình resort hôm nay. Số liệu thu chi lấy từ sổ thu chi, tính từ đầu tháng; phòng, đặt phòng và kho vẫn là dữ liệu mẫu."
      />

      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-lg bg-muted" />}
      >
        <FinanceOverview />
      </Suspense>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Tình trạng phòng</CardTitle>
            <CardDescription>
              Công suất {formatPercent(occupied / sellable)} ({occupied}/
              {sellable} phòng đang bán)
            </CardDescription>
            <CardAction>
              <Link
                href="/rooms"
                className="text-sm underline-offset-4 hover:underline"
              >
                Sơ đồ phòng
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress
              value={(occupied / sellable) * 100}
              aria-label="Công suất phòng"
            />
            <ul className="grid grid-cols-2 gap-3">
              {roomCounts.map(({ status, count }) => (
                <li key={status} className="rounded-md border p-3">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span
                      aria-hidden
                      className={`size-2 rounded-full ${toneDotClass(ROOM_STATUS[status].tone)}`}
                    />
                    {ROOM_STATUS[status].label}
                  </p>
                  <p className="mt-1 text-xl font-semibold">{count}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Khách đến và đi hôm nay</CardTitle>
            <CardDescription>
              {arrivals.length} lượt đến, {departures.length} lượt trả phòng
            </CardDescription>
            <CardAction>
              <Link
                href="/bookings"
                className="text-sm underline-offset-4 hover:underline"
              >
                Đặt phòng
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <section>
              <h3 className="mb-2 text-xs font-medium text-muted-foreground uppercase">
                Sắp đến
              </h3>
              <ul className="space-y-2">
                {arrivals.map((b) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      <span className="font-medium">{b.guest_name}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · P.{b.rooms.join(", ")}
                      </span>
                    </span>
                    <StatusBadge {...BOOKING_STATUS[b.status]} />
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-2 text-xs font-medium text-muted-foreground uppercase">
                Trả phòng
              </h3>
              <ul className="space-y-2">
                {departures.map((b) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      <span className="font-medium">{b.guest_name}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · P.{b.rooms.join(", ")}
                      </span>
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      Còn nợ {formatVND(b.total_amount - b.paid_amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </CardContent>
        </Card>

        <Suspense fallback={<Card className="h-48 animate-pulse" />}>
          <UnpaidExpensesCard />
        </Suspense>

        <Suspense
          fallback={
            <Card className="h-48 animate-pulse lg:col-span-2 xl:col-span-2" />
          }
        >
          <BalancesCard />
        </Suspense>

        <Card>
          <CardHeader>
            <CardTitle>Hàng dưới mức tồn tối thiểu</CardTitle>
            <CardDescription>
              {lowStock.length} mặt hàng cần đặt thêm
            </CardDescription>
            <CardAction>
              <Link
                href="/inventory/stock"
                className="text-sm underline-offset-4 hover:underline"
              >
                Tồn kho
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm">
              {lowStock.map(({ item, qty }) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3"
                >
                  <span>
                    <span className="block font-medium">{item.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.sku}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    {formatNumber(qty)} / {formatNumber(item.min_stock)}{" "}
                    {item.base_unit}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

const SERIES = [
  { name: "Thu", color: "var(--chart-1)" },
  { name: "Chi", color: "var(--chart-2)" },
];

/** Month-to-date income, expenses and profit (FR-D01–D03), from finance_entries. */
async function FinanceOverview() {
  const { supabase, today } = await financeContext();
  const period = parsePeriod(undefined, today);
  const [overview, balances] = await Promise.all([
    loadFinanceOverview(supabase, period, today),
    loadBalances(supabase),
  ]);
  const error = overview.error ?? balances.error;
  if (error) return <LoadError message={error} />;
  const o = overview.data!;
  const totalFunds = balances.data!.reduce((sum, a) => sum + a.balance, 0);
  const change = (a: number, b: number) => ({
    ratio: percentChange(a, b),
    period: o.comparePeriod,
  });

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label={`Doanh thu ${period.label.toLowerCase()}`}
          value={formatCompactVND(o.current.income)}
          change={change(o.current.income, o.previous.income)}
        />
        <StatTile
          label={`Chi phí ${period.label.toLowerCase()}`}
          value={formatCompactVND(o.current.expense)}
          upIsGood={false}
          change={change(o.current.expense, o.previous.expense)}
        />
        <StatTile
          label={`Lợi nhuận ${period.label.toLowerCase()}`}
          value={formatCompactVND(o.current.net)}
          change={change(o.current.net, o.previous.net)}
        />
        <StatTile
          label="Tổng số dư các quỹ"
          value={formatCompactVND(totalFunds)}
          hint={`${balances.data!.length} tài khoản: tiền mặt, ngân hàng, ví, OTA`}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Thu và chi 6 tháng gần nhất</CardTitle>
            <CardDescription>Tháng này tính đến hôm nay.</CardDescription>
            <CardAction>
              <Link
                href="/finance/reports"
                className="text-sm underline-offset-4 hover:underline"
              >
                Báo cáo thu chi
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ColumnChart
              title="Thu và chi theo tháng"
              data={o.monthly}
              series={SERIES}
              showDifference
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Thu theo phương thức thanh toán</CardTitle>
            <CardDescription>{period.label}, tất cả nguồn thu.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarList
              title="Thu theo phương thức thanh toán"
              data={sumBy(o.month, "income", (e) => e.payment_method)}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

/** Expenses written down but not paid yet, of every month. */
async function UnpaidExpensesCard() {
  const { supabase } = await financeContext();
  const unpaid = await listExpenses(supabase, { status: "draft" });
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
          <Link
            href="/finance/expenses"
            className="text-sm underline-offset-4 hover:underline"
          >
            Khoản chi
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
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

async function BalancesCard() {
  const { supabase } = await financeContext();
  const balances = await loadBalances(supabase);
  return (
    <Card className="lg:col-span-2 xl:col-span-2">
      <CardHeader>
        <CardTitle>Số dư các quỹ</CardTitle>
        <CardDescription>Tổng vào và ra từ khi bắt đầu ghi sổ.</CardDescription>
        <CardAction>
          <Link
            href="/finance/accounts"
            className="text-sm underline-offset-4 hover:underline"
          >
            Tài khoản quỹ
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {balances.error ? (
          <p className="text-sm text-muted-foreground">{balances.error}</p>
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
