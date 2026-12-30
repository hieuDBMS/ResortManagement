import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Boxes,
  CalendarCheck,
  ChefHat,
  ClipboardList,
  FileText,
  Tags,
  Truck,
  BarChart3,
  Coins,
  Fish,
  HandCoins,
  LayoutDashboard,
  QrCode,
  ShoppingCart,
  UserCog,
  UtensilsCrossed,
  Users,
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
    title: "Nông trại",
    items: [
      { title: "Sổ cân cá", href: "/fish", icon: Fish },
      // Its incomes and expenses are tabs on the screen (FR-F29).
      { title: "Thu chi cá", href: "/fish/money", icon: HandCoins },
    ],
  },
  {
    title: "Kho",
    items: [
      { title: "Tồn kho", href: "/inventory/stock", icon: Boxes },
      { title: "Phiếu kho", href: "/inventory/documents", icon: FileText },
      {
        title: "Nhập xuất tồn",
        href: "/inventory/report",
        icon: ClipboardList,
      },
      { title: "Mặt hàng", href: "/inventory/items", icon: Tags },
      { title: "Nhà cung cấp", href: "/inventory/suppliers", icon: Truck },
    ],
  },
  {
    title: "Nhà hàng",
    items: [
      { title: "Đơn gọi món", href: "/orders", icon: ChefHat },
      { title: "Thực đơn", href: "/menu", icon: UtensilsCrossed },
      { title: "Bàn, phòng & mã QR", href: "/menu/places", icon: QrCode },
    ],
  },
  {
    title: "Mua hàng",
    items: [
      { title: "Đề xuất mua hàng", href: "/purchasing", icon: ShoppingCart },
    ],
  },
  {
    title: "Nhân viên",
    items: [
      { title: "Chấm công", href: "/attendance", icon: CalendarCheck },
      { title: "Bảng lương", href: "/attendance/payroll", icon: Banknote },
      {
        title: "Hồ sơ nhân viên",
        href: "/attendance/employees",
        icon: Users,
      },
      { title: "Tài khoản", href: "/staff", icon: UserCog },
    ],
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
