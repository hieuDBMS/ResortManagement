"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";

import { useBook } from "@/components/finance/book";
import { NavLink } from "@/components/manager/nav-link";
import { useGlide } from "@/components/manager/use-glide";
import { BOOKS } from "@/lib/finance/books";

/**
 * The screens of a book that has one place in the menu (FR-F29): its report, incomes
 * and expenses, side by side. The sheet for paper shows none of them.
 */
export function BookTabs() {
  const { report, incomes, expenses } = BOOKS[useBook()];
  const pathname = usePathname();
  const box = useRef<HTMLElement>(null);
  useGlide(box);
  const tabs = [
    { name: "Báo cáo", href: report.href },
    { name: "Thu", href: incomes.href },
    { name: "Chi", href: expenses.href },
  ];
  if (!tabs.some(({ href }) => href === pathname)) return null;
  return (
    <nav
      ref={box}
      aria-label={report.title}
      className="mb-3 grid grid-cols-3 switch-box sm:mb-5 sm:w-fit print:hidden"
    >
      {tabs.map(({ name, href }) => (
        <NavLink
          key={href}
          href={href}
          preload="frame"
          aria-current={href === pathname ? "page" : undefined}
          className="switch-option grid h-9 place-items-center text-sm [--glide:var(--primary)] [--mark-foreground:var(--primary-foreground)] sm:min-w-24 sm:px-4 pointer-coarse:h-10"
        >
          {name}
        </NavLink>
      ))}
    </nav>
  );
}
