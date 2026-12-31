"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { RESORT_NAME } from "@/components/manager/brand";
import { BOOK_ORDER, BOOKS } from "@/lib/finance/books";
import { MANAGER_NAV, activeHref } from "@/lib/navigation";

const SCREENS = [
  // Every book under its own name (FR-F29): "Khoản chi nhà hàng", not only "Khoản chi".
  ...BOOK_ORDER.flatMap((book) => {
    const { report, incomes, expenses } = BOOKS[book];
    return [report, incomes, expenses];
  }),
  ...MANAGER_NAV.flatMap((group) => group.items),
  // Opened from a report or a file, not from the menu.
  { href: "/finance/bill", title: "Ảnh hóa đơn" },
];

/**
 * On a phone the name of the screen stands in the bar at the top, beside the logo,
 * so that it takes no line of its own and stays in view. PageHeader keeps the real
 * heading for screen readers.
 */
export function ScreenTitle() {
  return (
    <Suspense fallback={null}>
      <Title />
    </Suspense>
  );
}

function Title() {
  const pathname = usePathname();
  const href = activeHref(
    pathname,
    SCREENS.map((screen) => screen.href),
  );
  const title =
    href === "/dashboard"
      ? RESORT_NAME
      : (SCREENS.find((screen) => screen.href === href)?.title ?? RESORT_NAME);
  return (
    <span
      aria-hidden
      className="min-w-0 truncate font-display text-base font-semibold tracking-tight sm:hidden tiny:text-[0.9375rem]"
    >
      {title}
    </span>
  );
}
