"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

import { NavLink, NavPending } from "@/components/manager/nav-link";
import { MANAGER_NAV, activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const ALL_HREFS = MANAGER_NAV.flatMap((group) =>
  group.items.map((item) => item.href),
);

type Props = {
  /**
   * The new screen is there. Not called on the click: on a slow network the
   * phone menu would close over the old screen, hiding the link's spinner.
   */
  onNavigate?: () => void;
};

/**
 * The console menu. The current path is only known at request time (dynamic
 * routes such as /finance/reports?month=), so the highlighted item streams in behind
 * Suspense while the links themselves are part of the prerendered shell.
 */
export function SidebarNav(props: Props) {
  return (
    <Suspense fallback={<NavLinks {...props} />}>
      <ActiveSidebarNav {...props} />
    </Suspense>
  );
}

function ActiveSidebarNav(props: Props) {
  const { onNavigate } = props;
  const pathname = usePathname();
  const shown = useRef(pathname);
  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    onNavigate?.();
  }, [pathname, onNavigate]);
  return <NavLinks {...props} current={activeHref(pathname, ALL_HREFS)} />;
}

function NavLinks({ onNavigate, current }: Props & { current?: string }) {
  return (
    <nav aria-label="Điều hướng quản lý" className="flex flex-col gap-5 p-3">
      {MANAGER_NAV.map((group) => (
        <div key={group.title} className="space-y-1">
          {group.items.length > 1 ? (
            <p className="px-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {group.title}
            </p>
          ) : null}
          {group.items.map(({ title, href, icon: Icon, preload }) => {
            const isActive = href === current;
            return (
              <NavLink
                key={href}
                href={href}
                preload={isActive ? undefined : preload}
                onClick={isActive ? onNavigate : undefined}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors pointer-coarse:py-2.5",
                  isActive
                    ? "bg-primary font-medium text-primary-foreground"
                    : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
                <span className="flex-1">{title}</span>
                <NavPending />
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
