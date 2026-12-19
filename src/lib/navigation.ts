import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Boxes,
  CalendarCheck,
  Coins,
  FileText,
  LayoutDashboard,
  Package,
  Settings,
  Tags,
  Truck,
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
    title: "Phòng & đặt phòng",
    items: [
      { title: "Sơ đồ phòng", href: "/rooms", icon: BedDouble },
      { title: "Loại phòng & giá", href: "/rooms/types", icon: Tags },
      { title: "Đặt phòng", href: "/bookings", icon: CalendarCheck },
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
      { title: "Chuyển quỹ", href: "/finance/transfers", icon: ArrowLeftRight },
      { title: "Đổi ngoại tệ", href: "/finance/exchange", icon: Coins },
    ],
  },
  {
    title: "Kho vật tư",
    items: [
      { title: "Tồn kho", href: "/inventory/stock", icon: Boxes },
      { title: "Mặt hàng", href: "/inventory/items", icon: Package },
      { title: "Phiếu kho", href: "/inventory/documents", icon: FileText },
      { title: "Nhà cung cấp", href: "/inventory/suppliers", icon: Truck },
    ],
  },
  {
    title: "Nhân viên & cài đặt",
    items: [
      { title: "Nhân viên", href: "/staff", icon: UserCog },
      { title: "Cài đặt", href: "/settings", icon: Settings },
    ],
  },
];

/**
 * The nav href that best matches the current path: the longest href that is
 * the path itself or a parent of it, so "/rooms/types" wins over "/rooms".
 */
export function activeHref(
  pathname: string,
  hrefs: string[],
): string | undefined {
  return hrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}
