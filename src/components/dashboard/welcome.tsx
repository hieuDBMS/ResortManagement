import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Boxes,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ChefHat,
  Coins,
  FileText,
  PackagePlus,
  ShoppingCart,
  Tags,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { prefetch } from "next/cache";

import { NavLink } from "@/components/manager/nav-link";
import { Loading, Skeleton } from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import {
  givenName,
  greetingAt,
  SHORTCUTS,
  shortcutsOf,
  type ShortcutId,
} from "@/lib/dashboard";
import { getHour, getToday } from "@/lib/finance/data";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Money in is blue and money out is orange, as in the charts. */
const LOOK: Record<ShortcutId, { icon: LucideIcon; tint?: string }> = {
  income: { icon: ArrowDownLeft, tint: "bg-chart-1/12 text-chart-1" },
  expense: { icon: ArrowUpRight, tint: "bg-chart-2/12 text-chart-2" },
  receipt: { icon: PackagePlus },
  attendance: { icon: CalendarCheck },
  days: { icon: CalendarDays },
  analysis: { icon: ChartNoAxesCombined },
  requests: { icon: ShoppingCart },
  payroll: { icon: Banknote },
  orders: { icon: ChefHat },
  request: { icon: ShoppingCart },
  menu: { icon: UtensilsCrossed },
  exchange: { icon: Coins },
  stock: { icon: Boxes },
  documents: { icon: FileText },
  items: { icon: Tags },
};

const BOX =
  "mb-3 flex flex-col gap-3 sm:mb-5 md:flex-row md:flex-wrap md:items-end md:justify-between short:mb-3";
const SHORTCUT_ROW =
  "grid shrink-0 grid-cols-4 gap-2 sm:flex md:gap-1.5 xl:gap-2 tiny:gap-1.5";

/** Who is here, which day it is, and what this person does most (FR-D11). */
export async function Welcome() {
  await prefetch();
  const [user, today, hour] = await Promise.all([
    getCurrentUser(),
    getToday(),
    getHour(),
  ]);
  return (
    <div className={BOX}>
      <div className="min-w-0">
        <p className="truncate font-display text-xl leading-8 font-semibold tracking-tight xl:text-[1.75rem] xl:leading-9">
          {greetingAt(hour)}, {givenName(user.name)}
        </p>
        <p className="text-sm text-muted-foreground">
          {WEEKDAY_NAMES[weekdayOf(today)]}, {formatDate(today)}
        </p>
      </div>
      <nav aria-label="Lối tắt" className={SHORTCUT_ROW}>
        {shortcutsOf(user.role).map((id) => {
          const { icon: Icon, tint } = LOOK[id];
          return (
            <NavLink
              key={id}
              href={SHORTCUTS[id].href}
              className="flex min-w-0 pressable flex-col items-center gap-1.5 panel px-1 pt-2.5 pb-2 text-xs font-medium outline-none hover:shadow-float focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:flex-row sm:gap-2 sm:rounded-full sm:py-0 sm:pr-3 sm:pl-1.5 sm:text-sm xl:pr-4 pointer-coarse:sm:h-11 tiny:text-[0.6875rem]"
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full sm:size-7 [&_svg]:size-4.5 sm:[&_svg]:size-4",
                  tint ?? "bg-primary/10 text-primary",
                )}
              >
                <Icon />
              </span>
              <span className="whitespace-nowrap">{SHORTCUTS[id].label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export function WelcomeSkeleton() {
  return (
    <Loading className={BOX}>
      <div>
        <Skeleton className="h-8 w-56 xl:h-9" />
        <Skeleton className="mt-0.5 h-4.5 w-36" />
      </div>
      <div className={SHORTCUT_ROW}>
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex h-19.5 flex-col items-center gap-2.5 panel pt-2.5 sm:h-10 sm:w-28 sm:flex-row sm:gap-2 sm:rounded-full sm:pt-0 sm:pl-1.5 pointer-coarse:sm:h-11"
          >
            <Skeleton className="size-9 rounded-full sm:size-7" />
            <Skeleton className="h-3 w-10" />
          </div>
        ))}
      </div>
    </Loading>
  );
}
