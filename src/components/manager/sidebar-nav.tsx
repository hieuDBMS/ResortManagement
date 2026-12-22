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
            <p className="px-2 pb-1 text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground/90 uppercase">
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
                  "group relative flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors duration-150 pointer-coarse:py-2.5",
                  // A bar at the edge marks the screen that is open.
                  "before:absolute before:inset-y-1.5 before:-left-3 before:w-1 before:rounded-r-full before:bg-primary before:opacity-0 before:transition-opacity",
                  isActive
                    ? "bg-primary/10 font-medium text-primary before:opacity-100"
                    : "text-foreground/75 hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "size-4 transition-colors",
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground group-hover:text-accent-foreground",
                  )}
                  aria-hidden
                />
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
