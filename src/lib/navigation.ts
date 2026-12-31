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
  Egg,
  Fish,
  Scale,
  LayoutDashboard,
  QrCode,
  ShoppingCart,
  Sprout,
  UserCog,
  UtensilsCrossed,
  Users,
  Wallet,
  Waves,
  Wheat,
  type LucideIcon,
} from "lucide-react";

import type { Preload } from "@/components/manager/nav-link";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";

/** The picture of each area, the same in the menu and on the overview (FR-F29). */
export const BOOK_ICONS: Record<FinanceBook, LucideIcon> = {
  resort: UtensilsCrossed,
  fish: Fish,
  garden: Sprout,
  field: Wheat,
  poultry: Egg,
};

/** The money of an area of the farm: incomes and expenses are tabs on its screen. */
const moneyOf = (book: FinanceBook): NavItem => ({
  title: BOOKS[book].report.title,
  href: BOOKS[book].report.href,
  icon: BOOK_ICONS[book],
});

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
    title: "Thu chi nhà hàng",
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
      { title: "Nuôi cá", href: "/fish/ponds", icon: Waves },
      { title: "Sổ cân cá", href: "/fish", icon: Scale },
      // Each a money book of its own (FR-F29).
      moneyOf("fish"),
      moneyOf("garden"),
      moneyOf("field"),
      moneyOf("poultry"),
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
