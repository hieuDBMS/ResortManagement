"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Boxes,
  FileText,
  LayoutDashboard,
  LayoutGrid,
  ShoppingCart,
} from "lucide-react";
import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";

import { AppearancePicker } from "@/components/manager/appearance";
import { NavIcon, NavLink } from "@/components/manager/nav-link";
import { SidebarNav } from "@/components/manager/sidebar-nav";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { FestiveMenu } from "@/festive/components/festive-menu";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** The screens opened all day, one tap away. The rest is under "Menu". */
const FINANCE_TABS = [
  { title: "Tổng quan", href: "/dashboard", icon: LayoutDashboard },
  { title: "Báo cáo", href: "/finance/reports", icon: BarChart3 },
  { title: "Thu", href: "/finance/incomes", icon: ArrowDownLeft },
  { title: "Chi", href: "/finance/expenses", icon: ArrowUpRight },
];
/** The same for who may not read incomes and expenses (`readFinance`). */
const OTHER_TABS: typeof FINANCE_TABS = [
  { title: "Tổng quan", href: "/dashboard", icon: LayoutDashboard },
  { title: "Đề xuất", href: "/purchasing", icon: ShoppingCart },
  { title: "Tồn kho", href: "/inventory/stock", icon: Boxes },
  { title: "Phiếu kho", href: "/inventory/documents", icon: FileText },
];

const ITEM =
  "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.125rem] text-[0.6875rem] leading-4 font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/**
 * Bottom bar of the console on phones and tablets (FR-M05). It floats over the
 * page, which fades out behind it; solid, because a blur would have to be drawn
 * again for every line that scrolls past (NFR-13).
 */
export function MobileTabBar({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-2 pb-(--tab-bar-gap) lg:hidden print:hidden">
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-[calc(var(--tab-bar)+0.75rem)] bg-linear-to-t from-background from-35% to-transparent"
      />
      <nav
        aria-label="Điều hướng nhanh"
        className="pointer-events-auto relative mx-auto flex h-15 max-w-lg rounded-[1.375rem] border bg-card p-1 shadow-float"
      >
        {children}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className={ITEM}>
            <LayoutGrid aria-hidden className="size-5" />
            Menu
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="mx-auto max-h-[90dvh] max-w-xl gap-0 rounded-t-3xl border-x"
          >
            <SheetHeader>
              <SheetTitle className="font-display text-lg">
                Mọi màn hình
              </SheetTitle>
              <SheetDescription className="sr-only">
                Tất cả màn hình của bảng quản lý
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <SidebarNav as="tiles" onNavigate={() => setOpen(false)} />
              <div className="space-y-2 border-t pt-4">
                <AppearancePicker />
                <div className="flex items-center justify-between gap-3 pl-1 text-sm">
                  Trang trí ngày lễ và nhạc
                  <FestiveMenu />
                </div>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </div>
  );
}

/** The four screens beside "Menu". */
export function MobileTabs({ finance = true }: { finance?: boolean }) {
  const tabs = finance ? FINANCE_TABS : OTHER_TABS;
  return (
    <Suspense fallback={<TabLinks tabs={tabs} />}>
      <ActiveTabLinks tabs={tabs} />
    </Suspense>
  );
}

type TabsProps = { tabs: typeof FINANCE_TABS };

function ActiveTabLinks({ tabs }: TabsProps) {
  const current = activeHref(
    usePathname(),
    tabs.map((tab) => tab.href),
  );
  return <TabLinks tabs={tabs} current={current} />;
}

function TabLinks({ tabs, current }: TabsProps & { current?: string }) {
  return tabs.map(({ title, href, icon }) => {
    const active = href === current;
    return (
      <NavLink
        key={href}
        href={href}
        preload="frame"
        aria-current={active ? "page" : undefined}
        className={cn(ITEM, active && "bg-primary text-primary-foreground")}
      >
        <TabIcon icon={icon} />
        {title}
      </NavLink>
    );
  });
}

function TabIcon({ icon }: { icon: (typeof FINANCE_TABS)[number]["icon"] }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={cn(
        "flex size-5 items-center justify-center [&_svg]:size-5",
        pending && "text-primary",
      )}
    >
      <NavIcon icon={icon} />
    </span>
  );
}
