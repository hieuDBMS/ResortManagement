"use client";

import { usePathname } from "next/navigation";

/** Screens whose figures all come from the database. */
const REAL = [
  "/finance/reports",
  "/finance/incomes",
  "/finance/expenses",
  "/finance/accounts",
  "/finance/exchange",
  "/staff",
];

/** Says in the header that a screen shows sample data, where it does. */
export function SampleDataBadge() {
  const pathname = usePathname();
  if (REAL.some((path) => pathname.startsWith(path))) return null;
  return (
    <span
      className="min-w-0 truncate rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground"
      title="Thu chi, quỹ và báo cáo dùng dữ liệu thật. Phòng, đặt phòng, chuyển quỹ, kho và cài đặt vẫn là dữ liệu mẫu."
    >
      {pathname === "/dashboard" ? "Một phần dữ liệu mẫu" : "Dữ liệu mẫu"}
    </span>
  );
}
