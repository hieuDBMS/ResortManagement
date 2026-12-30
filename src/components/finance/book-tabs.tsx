"use client";

import { usePathname } from "next/navigation";

import { useBook } from "@/components/finance/book";
import { NavLink } from "@/components/manager/nav-link";
import { BOOKS } from "@/lib/finance/books";

/**
 * The screens of a book that has one place in the menu (FR-F29): its report, incomes
 * and expenses, side by side. The sheet for paper shows none of them.
 */
export function BookTabs() {
  const { report, incomes, expenses } = BOOKS[useBook()];
  const pathname = usePathname();
  const tabs = [
    { name: "Báo cáo", href: report.href },
    { name: "Thu", href: incomes.href },
    { name: "Chi", href: expenses.href },
  ];
  if (!tabs.some(({ href }) => href === pathname)) return null;
  return (
    <nav
      aria-label={report.title}
      className="mb-3 grid grid-cols-3 gap-2 sm:mb-5 sm:flex print:hidden"
    >
      {tabs.map(({ name, href }) => (
        <NavLink
          key={href}
          href={href}
          preload="frame"
          aria-current={href === pathname ? "page" : undefined}
          className="grid h-9 place-items-center rounded-full border bg-card text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground sm:min-w-22 sm:px-4 pointer-coarse:h-11"
        >
          {name}
        </NavLink>
      ))}
    </nav>
  );
}
