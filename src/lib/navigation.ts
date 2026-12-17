import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Boxes,
  CalendarCheck,
  ClipboardCheck,
  ConciergeBell,
  FileText,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  Tags,
  Truck,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { title: string; href: string; icon: LucideIcon };
export type NavGroup = { title: string; items: NavItem[] };

/** Sidebar of the manager console. Every href must be covered by PROTECTED_PREFIXES. */
export const MANAGER_NAV: NavGroup[] = [
  {
    title: "Tổng quan",
    items: [{ title: "Tổng quan", href: "/dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Phòng & đặt phòng",
    items: [
      { title: "Sơ đồ phòng", href: "/rooms", icon: BedDouble },
      { title: "Loại phòng & giá", href: "/rooms/types", icon: Tags },
      { title: "Đặt phòng", href: "/bookings", icon: CalendarCheck },
      { title: "Khách hàng", href: "/guests", icon: Users },
      { title: "Dịch vụ", href: "/services", icon: ConciergeBell },
      { title: "Hóa đơn", href: "/invoices", icon: Receipt },
    ],
  },
  {
    title: "Thu chi & quỹ",
    items: [
      { title: "Báo cáo thu chi", href: "/finance/reports", icon: BarChart3 },
      { title: "Khoản thu", href: "/finance/incomes", icon: ArrowDownLeft },
      { title: "Khoản chi", href: "/finance/expenses", icon: ArrowUpRight },
      { title: "Duyệt chi", href: "/finance/approvals", icon: ClipboardCheck },
      { title: "Tài khoản quỹ", href: "/finance/accounts", icon: Wallet },
      { title: "Chuyển quỹ", href: "/finance/transfers", icon: ArrowLeftRight },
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
