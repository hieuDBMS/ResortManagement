"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  LayoutDashboard,
  Menu,
} from "lucide-react";
import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";

import { Brand } from "@/components/manager/brand";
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
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** The screens opened all day, one tap away. The rest is under "Menu". */
const TABS = [
  { title: "Tổng quan", href: "/dashboard", icon: LayoutDashboard },
  { title: "Báo cáo", href: "/finance/reports", icon: BarChart3 },
  { title: "Thu", href: "/finance/incomes", icon: ArrowDownLeft },
  { title: "Chi", href: "/finance/expenses", icon: ArrowUpRight },
];

const ITEM =
  "flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** Bottom bar of the console on phones and tablets (FR-M05). */
export function MobileTabBar() {
  const [open, setOpen] = useState(false);

  return (
    <nav
      aria-label="Điều hướng nhanh"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgb(0_0_0/0.08)] lg:hidden print:hidden"
    >
      <Suspense fallback={<TabLinks />}>
        <ActiveTabLinks />
      </Suspense>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger className={ITEM}>
          <span className="flex h-6 items-center">
            <Menu aria-hidden className="size-5" />
          </span>
          Menu
        </SheetTrigger>
        <SheetContent
          side="left"
          className="w-72 gap-0 bg-[color-mix(in_oklch,var(--secondary)_50%,var(--background))] p-0"
        >
          <SheetHeader className="border-b">
            <SheetTitle asChild>
              <div>
                <Brand />
              </div>
            </SheetTitle>
            <SheetDescription className="sr-only">
              Tất cả màn hình của bảng quản lý
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <SidebarNav onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}

function ActiveTabLinks() {
  const current = activeHref(
    usePathname(),
    TABS.map((tab) => tab.href),
  );
  return <TabLinks current={current} />;
}

function TabLinks({ current }: { current?: string }) {
  return TABS.map(({ title, href, icon }) => {
    const active = href === current;
    return (
      <NavLink
        key={href}
        href={href}
        preload="frame"
        aria-current={active ? "page" : undefined}
        className={cn(ITEM, active && "text-primary")}
      >
        <TabIcon icon={icon} active={active} />
        {title}
      </NavLink>
    );
  });
}

function TabIcon({
  icon,
  active,
}: {
  icon: (typeof TABS)[number]["icon"];
  active: boolean;
}) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={cn(
        "flex h-6 w-12 items-center justify-center rounded-full transition-colors [&_svg]:size-5",
        (active || pending) && "bg-primary/12",
      )}
    >
      <NavIcon icon={icon} />
    </span>
  );
}
