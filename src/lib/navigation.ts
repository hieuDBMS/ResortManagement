import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Coins,
  LayoutDashboard,
  UserCog,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { Preload } from "@/components/manager/nav-link";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** What to load ahead. Each one costs server time on every page load (ADR 0013). */
  preload?: Preload;
};
export type NavGroup = { title: string; items: NavItem[] };

/** Sidebar of the manager console. Every href must be covered by PROTECTED_PREFIXES. */
export const MANAGER_NAV: NavGroup[] = [
  {
    title: "Tổng quan",
    items: [
      {
        title: "Tổng quan",
        href: "/dashboard",
        icon: LayoutDashboard,
        preload: "frame",
      },
    ],
  },
  {
    title: "Thu chi & quỹ",
    items: [
      {
        title: "Báo cáo thu chi",
        href: "/finance/reports",
        icon: BarChart3,
        preload: "frame",
      },
      {
        title: "Khoản thu",
        href: "/finance/incomes",
        icon: ArrowDownLeft,
        preload: "data",
      },
      {
        title: "Khoản chi",
        href: "/finance/expenses",
        icon: ArrowUpRight,
        preload: "data",
      },
      { title: "Tài khoản quỹ", href: "/finance/accounts", icon: Wallet },
      { title: "Đổi ngoại tệ", href: "/finance/exchange", icon: Coins },
    ],
  },
  {
    title: "Nhân viên",
    items: [{ title: "Nhân viên", href: "/staff", icon: UserCog }],
  },
];

/**
 * The nav href that best matches the current path: the longest href that is
 * the path itself or a parent of it, so "/a/b" wins over "/a".
 */
export function activeHref(
  pathname: string,
  hrefs: string[],
): string | undefined {
  return hrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}
