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
import {
  memo,
  Suspense,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { AppearancePicker } from "@/components/manager/appearance";
import { NavIcon, NavLink } from "@/components/manager/nav-link";
import { SidebarNav } from "@/components/manager/sidebar-nav";
import { useChosen } from "@/components/manager/use-chosen";
import { useGlide } from "@/components/manager/use-glide";
import { useWhenIdle } from "@/components/manager/use-when-idle";
import { ReadySheet } from "@/components/ui/ready-sheet";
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
  "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] leading-4 font-medium text-(--option-foreground) outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/**
 * Bottom bar of the console on phones and tablets (FR-M05): the one pane of glass that floats
 * over the page (FR-M10).
 */
export function MobileTabBar({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLElement>(null);
  useGlide(bar);
  const [ready] = useWhenIdle(open);
  const close = useCallback(() => setOpen(false), []);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-2 pb-(--tab-bar-gap) lg:hidden print:hidden">
      <nav
        ref={bar}
        aria-label="Điều hướng nhanh"
        className="pointer-events-auto relative mx-auto flex h-15 max-w-lg rounded-full glass p-1 floating-switch"
      >
        {children}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className={ITEM}
        >
          <LayoutGrid aria-hidden className="size-5" />
          Menu
        </button>
        {ready ? (
          <ReadySheet
            open={open}
            onClose={close}
            title="Mọi màn hình"
            className="mx-auto max-h-[90dvh] max-w-xl border-x pt-2 lg:hidden"
          >
            <MenuContent onClose={close} />
          </ReadySheet>
        ) : null}
      </nav>
    </div>
  );
}

/** Every screen, the appearance and the holiday decoration. Opening it draws nothing anew. */
const MenuContent = memo(function MenuContent({
  onClose,
}: {
  onClose: () => void;
}) {
  return (
    <div className="space-y-5">
      <SidebarNav as="tiles" onNavigate={onClose} />
      <div className="space-y-2 border-t pt-4">
        <AppearancePicker />
        <div className="flex items-center justify-between gap-3 pl-1 text-sm">
          Trang trí ngày lễ và nhạc
          <FestiveMenu />
        </div>
      </div>
    </div>
  );
});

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
  const { chosen, choose } = useChosen(current);
  return tabs.map(({ title, href, icon }) => {
    const active = href === chosen;
    return (
      <NavLink
        key={href}
        href={href}
        preload="frame"
        onNavigate={() => choose(href)}
        aria-current={active ? "page" : undefined}
        className={cn(ITEM, "glide", active && "font-semibold text-primary")}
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
