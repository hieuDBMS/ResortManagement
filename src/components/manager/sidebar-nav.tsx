"use client";

import { usePathname } from "next/navigation";
import { memo, Suspense, useEffect, useRef } from "react";

import { NavIcon, NavLink, NavPending } from "@/components/manager/nav-link";
import { useChosen } from "@/components/manager/use-chosen";
import { useGlide } from "@/components/manager/use-glide";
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

type LinkProps = {
  item: NavGroup["items"][number];
  /** Marked: the screen that is open, or the one that was just tapped. */
  isActive: boolean;
  /** Its screen is open. */
  isHere: boolean;
  choose: (href: string) => void;
  onNavigate?: () => void;
};

/**
 * One link of the list. Kept as it is (`memo`) while others change: a change of screen
 * draws two of these again and not all of them, twice.
 */
const ListLink = memo(function ListLink({
  item: { title, href, icon: Icon, preload },
  isActive,
  isHere,
  choose,
  onNavigate,
}: LinkProps) {
  return (
    <NavLink
      href={href}
      preload={isHere ? undefined : preload}
      onClick={isHere ? onNavigate : undefined}
      onNavigate={() => choose(href)}
      aria-current={isActive ? "page" : undefined}
      title={title}
      className={cn(
        "group glide flex h-9 items-center gap-2.5 rounded-full px-3 text-sm outline-none [--glide-shadow:var(--elevation-mark)] focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11 rail:justify-center rail:px-0",
        isActive
          ? "font-medium text-foreground"
          : "text-foreground/75 hover:bg-accent hover:text-accent-foreground",
      )}
    >
      <Icon
        className={cn(
          "size-4.5 shrink-0",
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
});

/** One tile of the phone's menu, kept the same way. */
const TileLink = memo(function TileLink({
  item: { title, href, icon },
  isActive,
  isHere,
  choose,
  onNavigate,
}: LinkProps) {
  return (
    <NavLink
      href={href}
      onClick={isHere ? onNavigate : undefined}
      onNavigate={() => choose(href)}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex min-h-19 pressable flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2.5 text-center text-xs leading-tight font-medium text-balance outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
});

function NavList({ onNavigate, current }: LinksProps) {
  const list = useRef<HTMLElement>(null);
  useGlide(list);
  const { chosen, choose } = useChosen(current);
  return (
    <nav
      ref={list}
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
          {group.items.map((item) => (
            <ListLink
              key={item.href}
              item={item}
              isActive={item.href === chosen}
              isHere={item.href === current}
              choose={choose}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      ))}
    </nav>
  );
}

/** Groups of one tile would each take a whole row: they join a neighbour. */
const TILE_GROUPS: NavGroup[] = [
  {
    title: "Thu chi nhà hàng",
    items: groupItems("Tổng quan", "Thu chi nhà hàng"),
  },
  { title: "Nông trại", items: groupItems("Nông trại") },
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
  const { chosen, choose } = useChosen(current);
  return (
    <nav aria-label="Điều hướng quản lý" className="space-y-4">
      {TILE_GROUPS.map((group) => (
        <section key={group.title} className="space-y-2">
          <h3 className="px-1 text-xs font-medium text-muted-foreground">
            {group.title}
          </h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {group.items.map((item) => (
              <TileLink
                key={item.href}
                item={item}
                isActive={item.href === chosen}
                isHere={item.href === current}
                choose={choose}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}
