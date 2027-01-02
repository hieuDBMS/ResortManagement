import {
  Boxes,
  CalendarCheck,
  Check,
  ChefHat,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  HandCoins,
  ReceiptText,
  ShoppingCart,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { prefetch } from "next/cache";
import { Suspense, type ReactNode } from "react";

import { OwedMonths } from "@/components/dashboard/owed-months";
import { NavLink } from "@/components/manager/nav-link";
import { RetryButton } from "@/components/manager/retry-button";
import { Skeleton } from "@/components/manager/skeletons";
import { StatusBadge } from "@/components/manager/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getTodaySummary } from "@/lib/attendance/data";
import { getCurrentUser } from "@/lib/auth";
import {
  attendanceAttention,
  ordersAttention,
  owedAttention,
  pondsAttention,
  requestsAttention,
  stockAttention,
  unpaidAttention,
  type Attention,
} from "@/lib/dashboard";
import { owedByMonth, SETTLED } from "@/lib/finance/boss";
import { BOOK_ORDER } from "@/lib/finance/books";
import { getHour, getOwed, getToday, getUnpaid } from "@/lib/finance/data";
import { loadFinanceOverview } from "@/lib/finance/overview";
import type { Loaded } from "@/lib/finance/queries";
import { rangeAt } from "@/lib/finance/range";
import { getStock } from "@/lib/inventory/data";
import { stockRows } from "@/lib/inventory/stock";
import { getOrderCounts } from "@/lib/menu/data";
import { can } from "@/lib/permissions";
import { getFarm, getLotSales } from "@/lib/ponds/data";
import { farmViews } from "@/lib/ponds/view";
import { getPendingRequests } from "@/lib/purchasing/data";
import { cn } from "@/lib/utils";

/**
 * "Cần xử lý" (FR-D11): one line for each part of the resort, always in the same place,
 * so that a glance says what waits and what is in order. A line with something behind it
 * opens in place. Each line loads by itself and has one size from the start.
 */
export function AttentionCard({ className }: { className?: string }) {
  return (
    <Card className={cn("gap-1 sm:gap-2", className)}>
      <CardHeader>
        <CardTitle>Cần xử lý</CardTitle>
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        <ul className="divide-y divide-border/60">
          {[
            RequestsLine,
            OwedLine,
            UnpaidLine,
            StockLine,
            PondsLine,
            OrdersLine,
            AttendanceLine,
          ].map((Line) => (
            <Suspense key={Line.name} fallback={<LineSkeleton />}>
              <Line />
            </Suspense>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

async function RequestsLine() {
  await prefetch();
  return (
    <AttentionLine
      icon={ShoppingCart}
      name="Đề xuất mua hàng"
      {...say(await getPendingRequests(), requestsAttention)}
    />
  );
}

/** What the areas without a fund spent, for the boss to pay back (FR-F30). */
async function OwedLine() {
  await prefetch();
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readFinance")) return null;
  const month = today.slice(0, 7);
  // The entries are those of the board above while it shows a period of these months.
  const [owed, overview] = await Promise.all([
    getOwed(),
    loadFinanceOverview(rangeAt("month", today), today),
  ]);
  const months = owedByMonth(owed.data ?? []);
  const settled = BOOK_ORDER.map((book) => ({
    book,
    total: (overview.data?.entries[book] ?? [])
      .filter(
        ({ account, entry_date }) =>
          account === SETTLED && entry_date.startsWith(month),
      )
      .reduce((sum, { amount }) => sum + amount, 0),
  }));
  return (
    <AttentionLine
      icon={HandCoins}
      name="Sếp trả cuối tháng"
      {...say(owed, () => owedAttention(months, { month, settled }))}
    >
      {months.length > 0 ? (
        <OwedMonths
          months={months}
          thisMonth={month}
          canSettle={user.isManager}
        />
      ) : null}
    </AttentionLine>
  );
}

async function UnpaidLine() {
  await prefetch();
  const [user, unpaid] = await Promise.all([getCurrentUser(), getUnpaid()]);
  if (!can(user.role, "readFinance")) return null;
  return (
    <AttentionLine
      icon={ReceiptText}
      name="Khoản chưa chi"
      {...say(unpaid, unpaidAttention)}
    />
  );
}

async function StockLine() {
  await prefetch();
  const [stock, today] = await Promise.all([getStock(), getToday()]);
  return (
    <AttentionLine
      icon={Boxes}
      name="Kho"
      {...say(stock, (data) => stockAttention(stockRows(data, today)))}
    />
  );
}

async function PondsLine() {
  await prefetch();
  const [user, today, hour] = await Promise.all([
    getCurrentUser(),
    getToday(),
    getHour(),
  ]);
  if (!can(user.role, "readFinance")) return null;
  const farm = await getFarm();
  // The weighing book only says how many fish are gone: not asked where nothing was sold.
  const lots = farm.data?.crops.some(({ harvests }) =>
    harvests.some(({ lot_id }) => lot_id),
  )
    ? await getLotSales()
    : [];
  return (
    <AttentionLine
      icon={Waves}
      name="Nuôi cá"
      {...say(farm, (data) =>
        pondsAttention(
          farmViews(data, { today, hour, lots }).ponds.flatMap(
            ({ crop }) => crop ?? [],
          ),
        ),
      )}
    />
  );
}

async function OrdersLine() {
  await prefetch();
  return (
    <AttentionLine
      icon={ChefHat}
      name="Đơn gọi món"
      {...say(await getOrderCounts(await getToday()), ordersAttention)}
    />
  );
}

/** Attendance is for managers and directors (FR-H10). */
async function AttendanceLine() {
  await prefetch();
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readPeople")) return null;
  return (
    <AttentionLine
      icon={CalendarCheck}
      name="Chấm công"
      {...say(await getTodaySummary(today), attendanceAttention)}
    />
  );
}

type Said = { attention: Attention; error?: undefined } | { error: string };

const say = <T,>(loaded: Loaded<T>, words: (data: T) => Attention): Said =>
  loaded.error === null
    ? { attention: words(loaded.data) }
    : { error: loaded.error };

/** Room for two lines of detail, so that no line grows when its text arrives (NFR-13). */
const SIZE = "flex min-h-17 items-center gap-3 px-2 py-2 md:max-xl:min-h-14";
const ROW = `${SIZE} w-full rounded-lg text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring`;

function AttentionLine({
  icon,
  name,
  children,
  ...said
}: {
  icon: LucideIcon;
  name: string;
  /** What the line opens to, where links do not say it all. */
  children?: ReactNode;
} & Said) {
  if (said.error !== undefined) {
    return (
      <li className={cn(SIZE, "items-start")}>
        <Mark icon={CircleAlert} waits />
        <div className="space-y-2 text-sm">
          <p className="font-medium">{name}: chưa đọc được</p>
          <p className="text-xs text-muted-foreground">{said.error}</p>
          <RetryButton />
        </div>
      </li>
    );
  }
  const { waits, title, detail, value, href, screen, items } = said.attention;
  const words = (
    <>
      <Mark icon={icon} waits={waits} />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-sm",
            waits ? "font-semibold" : "font-medium",
          )}
        >
          {title}
        </span>
        <span className="line-clamp-2 text-xs text-muted-foreground">
          {detail}
        </span>
      </span>
      {value ? (
        <span className="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
          {value}
        </span>
      ) : null}
    </>
  );

  if (items.length === 0 && !children) {
    return (
      <li className="py-0.5">
        <NavLink href={href} className={ROW}>
          {words}
          <Tail>{waits ? <ChevronRight /> : <Check />}</Tail>
        </NavLink>
      </li>
    );
  }
  return (
    <li className="py-0.5">
      {/* Opens without any script, so it works while the page is still loading. */}
      <details className="group/line">
        <summary
          className={cn(
            ROW,
            "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
          )}
        >
          {words}
          <Tail>
            <ChevronDown className="transition-transform group-open/line:rotate-180 motion-reduce:transition-none" />
          </Tail>
        </summary>
        {children}
        <ul className="mb-1 ml-6.5 border-l-2 pl-1 empty:hidden sm:ml-14">
          {items.map((item) => (
            <li key={item.id}>
              <NavLink
                href={item.href}
                className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
              >
                <span className="min-w-0">
                  <span className="line-clamp-2">{item.label}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">
                    {item.note}
                  </span>
                </span>
                {item.status ? <StatusBadge {...item.status} /> : null}
                {item.value ? (
                  <span className="shrink-0 tabular-nums">{item.value}</span>
                ) : null}
              </NavLink>
            </li>
          ))}
        </ul>
        <NavLink
          href={href}
          className="mb-2 ml-6.5 inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:ml-14 pointer-coarse:min-h-11"
        >
          Mở {screen.toLocaleLowerCase("vi")}
          <ChevronRight aria-hidden className="size-4" />
        </NavLink>
      </details>
    </li>
  );
}

const Mark = ({ icon: Icon, waits }: { icon: LucideIcon; waits: boolean }) => (
  <span
    aria-hidden
    className={cn(
      "grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-4.5",
      waits ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
    )}
  >
    <Icon />
  </span>
);

const Tail = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="shrink-0 text-muted-foreground [&_svg]:size-4">
    {children}
  </span>
);

const LineSkeleton = () => (
  <li className="py-0.5">
    <div className={SIZE}>
      <Skeleton className="size-9 rounded-xl" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-28" />
      </div>
    </div>
  </li>
);
