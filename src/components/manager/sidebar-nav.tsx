"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

import { NavIcon, NavLink, NavPending } from "@/components/manager/nav-link";
import { MANAGER_NAV, activeHref, type NavGroup } from "@/lib/navigation";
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
  /** A list beside the screen, or a board of tiles for a phone. */
  as?: "list" | "tiles";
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

function NavLinks({
  as = "list",
  ...props
}: Omit<Props, "as"> & { as?: Props["as"]; current?: string }) {
  return as === "tiles" ? <NavTiles {...props} /> : <NavList {...props} />;
}

type LinksProps = { onNavigate?: () => void; current?: string };

function NavList({ onNavigate, current }: LinksProps) {
  return (
    <nav
      aria-label="Điều hướng quản lý"
      className="flex flex-col gap-4 p-3 rail:gap-2 rail:px-2"
    >
      {MANAGER_NAV.map((group) => (
        <div
          key={group.title}
          className="space-y-0.5 rail:not-first:border-t rail:not-first:pt-2"
        >
          {group.items.length > 1 ? (
            <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground rail:sr-only">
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
                title={title}
                className={cn(
                  "group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11 rail:justify-center rail:px-0",
                  // A bar at the edge marks the screen that is open.
                  "before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-primary before:opacity-0 before:transition-opacity rail:before:-left-2",
                  isActive
                    ? "bg-card font-medium text-foreground shadow-card before:opacity-100"
                    : "text-foreground/75 hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "size-4.5 shrink-0 transition-colors",
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground group-hover:text-accent-foreground",
                  )}
                  aria-hidden
                />
                <span className="flex-1 truncate rail:sr-only">{title}</span>
                <NavPending className="rail:absolute rail:right-1 rail:bottom-1" />
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Groups of one tile would each take a whole row: they join a neighbour. */
const TILE_GROUPS: NavGroup[] = [
  {
    title: "Thu chi & nông trại",
    items: groupItems("Tổng quan", "Thu chi & quỹ", "Nông trại"),
  },
  { title: "Kho & mua hàng", items: groupItems("Kho", "Mua hàng") },
  ...MANAGER_NAV.filter((group) =>
    ["Nhà hàng", "Nhân viên"].includes(group.title),
  ),
];

function groupItems(...titles: string[]) {
  return MANAGER_NAV.filter((group) => titles.includes(group.title)).flatMap(
    (group) => group.items,
  );
}

function NavTiles({ onNavigate, current }: LinksProps) {
  return (
    <nav aria-label="Điều hướng quản lý" className="space-y-4">
      {TILE_GROUPS.map((group) => (
        <section key={group.title} className="space-y-2">
          <h3 className="px-1 text-xs font-medium text-muted-foreground">
            {group.title}
          </h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {group.items.map(({ title, href, icon }) => {
              const isActive = href === current;
              return (
                <NavLink
                  key={href}
                  href={href}
                  onClick={isActive ? onNavigate : undefined}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex min-h-19 flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2.5 text-center text-xs leading-tight font-medium text-balance transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]",
                    isActive
                      ? "border-primary/40 bg-accent text-accent-foreground"
                      : "bg-card hover:bg-accent/60",
                  )}
                >
                  <span
                    className={cn(
                      "[&_svg]:size-5",
                      isActive ? "text-primary" : "text-primary/80",
                    )}
                  >
                    <NavIcon icon={icon} />
                  </span>
                  {title}
                </NavLink>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );
}
