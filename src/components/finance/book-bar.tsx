"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useRef } from "react";

import { useBook } from "@/components/finance/book";
import { NavLink } from "@/components/manager/nav-link";
import { useGlide } from "@/components/manager/use-glide";
import { BOOK_ORDER, BOOKS, type FinanceBook } from "@/lib/finance/books";

const SCREENS = ["report", "incomes", "expenses"] as const;
type Screen = (typeof SCREENS)[number];

/** What only the area that is open has: a filter, a form. The period goes along. */
const LEFT_BEHIND = ["new", "source", "department"];

/**
 * Whose money is on screen (FR-F29): every area has a book of its own, and a tap shows the same
 * screen and period of another one. The areas of the farm have one place each in the menu, so
 * their report, incomes and expenses stand beside it. The sheet for paper shows neither.
 */
export function BookBar() {
  const book = useBook();
  const pathname = usePathname();
  const screen = SCREENS.find((one) => BOOKS[book][one].href === pathname);
  if (!screen) return null;
  return (
    <div className="mb-3 flex flex-wrap justify-between gap-x-4 gap-y-2 sm:mb-5 print:hidden">
      <Suspense fallback={<Areas book={book} screen={screen} />}>
        <AreasInPeriod book={book} screen={screen} />
      </Suspense>
      {BOOKS[book].funds ? null : <Tabs book={book} screen={screen} />}
    </div>
  );
}

function AreasInPeriod(props: { book: FinanceBook; screen: Screen }) {
  const params = new URLSearchParams(useSearchParams());
  for (const name of LEFT_BEHIND) params.delete(name);
  const query = params.toString();
  return <Areas {...props} query={query && `?${query}`} />;
}

const BOX = "grid switch-box max-sm:w-full";
const OPTION =
  "switch-option grid h-9 place-items-center text-sm sm:px-4 pointer-coarse:h-10";

function Areas({
  book,
  screen,
  query = "",
}: {
  book: FinanceBook;
  screen: Screen;
  query?: string;
}) {
  const box = useRef<HTMLElement>(null);
  useGlide(box);
  return (
    <nav
      ref={box}
      aria-label="Sổ của khu vực"
      className={`${BOX} grid-flow-col`}
    >
      {BOOK_ORDER.map((one) => (
        <NavLink
          key={one}
          href={`${BOOKS[one][screen].href}${query}`}
          preload="frame"
          aria-current={one === book ? "page" : undefined}
          className={`${OPTION} [--glide:var(--primary)] [--mark-foreground:var(--primary-foreground)]`}
        >
          {BOOKS[one].name}
        </NavLink>
      ))}
    </nav>
  );
}

const NAMES: Record<Screen, string> = {
  report: "Báo cáo",
  incomes: "Thu",
  expenses: "Chi",
};

function Tabs({ book, screen }: { book: FinanceBook; screen: Screen }) {
  const box = useRef<HTMLElement>(null);
  useGlide(box);
  return (
    <nav
      ref={box}
      aria-label={BOOKS[book].report.title}
      className={`${BOX} grid-cols-3`}
    >
      {SCREENS.map((one) => (
        <NavLink
          key={one}
          href={BOOKS[book][one].href}
          preload="frame"
          aria-current={one === screen ? "page" : undefined}
          className={OPTION}
        >
          {NAMES[one]}
        </NavLink>
      ))}
    </nav>
  );
}
