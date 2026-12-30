"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";

import { useBook } from "@/components/finance/book";
import { DaySheet } from "@/components/finance/report/day-sheet";
import { NavLink } from "@/components/manager/nav-link";
import type {
  BookEntry,
  BookFacts,
  DayDetails,
  DayTotal,
} from "@/lib/finance/day-book";
import { addDays, dayHref, parseCompare } from "@/lib/finance/range";

export type DayBook = {
  today: string;
  /** Every day of the period so far, oldest first. */
  days: DayTotal[];
  average: BookFacts["average"];
  /** Null for a long period: its days open in the report of their month. */
  entries: BookEntry[] | null;
  /** Items sold and bought, suppliers and unpaid bills, on their way; null when they failed. */
  details: Promise<DayDetails | null> | null;
};

type DayOpener = {
  /** False when a day opens in the report of its month instead. */
  here: boolean;
  open: (date: string) => void;
  href: (date: string) => string;
};

const DayOpenerContext = createContext<DayOpener | null>(null);

/** How to open a day of the report; null outside of it. */
export const useDayOpener = () => useContext(DayOpenerContext);

const never = () => () => {};
/** False while React takes over the page from the server: too early for a dialog. */
const useTakenOver = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/**
 * Lets any part of the report open a day (FR-D09): `?day=2026-12-05` in the address,
 * so that "Back" closes it and a link to it can be sent.
 */
export function DayBookProvider({
  book,
  children,
}: {
  book: DayBook;
  children: ReactNode;
}) {
  const params = useSearchParams();
  const moneyBook = useBook();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const compare = parseCompare(Object.fromEntries(params));
  const date = params.get("day");
  const ready = useTakenOver() && book.entries !== null;
  const day = ready ? book.days.find((d) => d.date === date) : undefined;
  const isOpen = day !== undefined;

  /** Opened from this page: closing it is the same as "Back". */
  const pushed = useRef(false);
  useEffect(() => {
    if (!isOpen) pushed.current = false;
  }, [isOpen]);

  const address = (next: string | null) => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("day", next);
    else url.searchParams.delete("day");
    return url;
  };

  function open(next: string) {
    if (!book.entries || !book.days.some((item) => item.date === next)) {
      // The day before the first one belongs to the report of another month.
      pushed.current = false;
      const url = dayHref(moneyBook, next, compare);
      startTransition(() =>
        isOpen
          ? router.replace(url, { scroll: false })
          : router.push(url, { scroll: false }),
      );
    } else if (isOpen) {
      window.history.replaceState(null, "", address(next));
    } else {
      pushed.current = true;
      window.history.pushState(null, "", address(next));
    }
  }

  function close() {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else {
      window.history.replaceState(null, "", address(null));
    }
  }

  return (
    <DayOpenerContext
      value={{
        here: book.entries !== null,
        open,
        href: (next) => dayHref(moneyBook, next, compare),
      }}
    >
      {children}
      <DaySheet
        day={day}
        book={book}
        previous={day ? addDays(day.date, -1) : null}
        // Days that have not come yet hold nothing to look at.
        next={
          day &&
          (day.date < book.today || day.date < (book.days.at(-1)?.date ?? ""))
            ? addDays(day.date, 1)
            : null
        }
        pending={pending}
        onOpen={open}
        onClose={close}
      />
    </DayOpenerContext>
  );
}

/** Opens a day over the report, or in the report of its month when the period is long. */
export function OpenDay({
  date,
  children,
  ...rest
}: { date: string; children: ReactNode } & Pick<
  ComponentProps<"button">,
  "className" | "title" | "aria-label"
>) {
  const opener = useDayOpener();
  if (!opener) return <div {...rest}>{children}</div>;
  if (!opener.here) {
    return (
      <NavLink href={opener.href(date)} {...rest}>
        {children}
      </NavLink>
    );
  }
  return (
    <button type="button" onClick={() => opener.open(date)} {...rest}>
      {children}
    </button>
  );
}
