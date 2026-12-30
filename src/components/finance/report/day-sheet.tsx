"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Paperclip,
} from "lucide-react";
import {
  Fragment,
  Suspense,
  use,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { useBook } from "@/components/finance/book";
import type { DayBook } from "@/components/finance/report/day-book";
import { NavLink } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  dayMonth,
  dayName,
  WEEKDAY_NAMES,
  WEEKDAYS,
  weekdayOf,
} from "@/lib/calendar";
import { EXPENSE_STATUS } from "@/lib/domain";
import { BOOKS } from "@/lib/finance/books";
import {
  dayParts,
  netOf,
  type BookEntry,
  type DayDetails,
  type DayTotal,
} from "@/lib/finance/day-book";
import {
  formatPriceLine,
  goodsOf,
  itemAmount,
  type LineItem,
} from "@/lib/finance/items";
import { resultName, resultText } from "@/lib/finance/result";
import { formatCompactVND, formatDate, formatVND } from "@/lib/format";
import { billPath } from "@/lib/receipts/types";
import { cn } from "@/lib/utils";

/** More items than this start folded. */
const ITEMS_SHOWN = 3;

/**
 * Everything of one day in one place (FR-D09): what came in and went out, set against
 * an average day, then every entry under its source or category.
 */
export function DaySheet({
  day,
  book,
  previous,
  next,
  pending,
  onOpen,
  onClose,
}: {
  /** Undefined while no day is open. */
  day: DayTotal | undefined;
  book: DayBook;
  previous: string | null;
  next: string | null;
  /** True while a day of another month is on its way. */
  pending: boolean;
  onOpen: (date: string) => void;
  onClose: () => void;
}) {
  const turn = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const date = { ArrowLeft: previous, ArrowRight: next }[event.key];
    if (date) onOpen(date);
  };
  return (
    <Sheet open={day !== undefined} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        onKeyDown={turn}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        className="gap-0 sm:w-[calc(100%-1rem)] sm:max-w-lg"
      >
        {day ? (
          <>
            <SheetHeader className="gap-0.5 border-b bg-card short:py-2">
              <SheetTitle aria-live="polite" className="font-display text-xl">
                {WEEKDAY_NAMES[weekdayOf(day.date)]}, {formatDate(day.date)}
              </SheetTitle>
              <SheetDescription>{subtitle(day, book.today)}</SheetDescription>
            </SheetHeader>
            <div
              // A new day starts at its top.
              key={day.date}
              className={cn(
                "min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 transition-opacity",
                pending && "opacity-60 delay-150",
              )}
            >
              <Figures
                day={day}
                // One day is its own average.
                average={book.days.length > 1 ? book.average : undefined}
              />
              <Suspense fallback={<Entries day={day} book={book} />}>
                <DetailedEntries day={day} book={book} />
              </Suspense>
            </div>
            <SheetFooter className="grid grid-cols-2 border-t bg-card pb-[max(1rem,env(safe-area-inset-bottom))] short:py-2">
              <TurnButton date={previous} pending={pending} onOpen={onOpen} />
              <TurnButton
                date={next}
                pending={pending}
                onOpen={onOpen}
                forward
              />
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** A report of one day shows its entries where longer ones show their days (FR-D12). */
export function OneDay({ book }: { book: DayBook }) {
  const day = book.days[0];
  if (!day) return null;
  return (
    <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2">
      <Suspense fallback={<Entries day={day} book={book} />}>
        <DetailedEntries day={day} book={book} />
      </Suspense>
    </div>
  );
}

function subtitle(day: DayTotal, today: string): string {
  const name = dayName(day.date, today);
  const count = day.count > 0 ? `${day.count} khoản thu chi` : "Chưa ghi gì";
  return name.startsWith("Hôm") ? `${name} · ${count}` : count;
}

function TurnButton({
  date,
  forward = false,
  pending,
  onOpen,
}: {
  date: string | null;
  forward?: boolean;
  pending: boolean;
  onOpen: (date: string) => void;
}) {
  const Icon = pending ? Loader2 : forward ? ChevronRight : ChevronLeft;
  const icon = <Icon aria-hidden className={cn(pending && "animate-spin")} />;
  return (
    <Button
      variant="outline"
      disabled={!date}
      aria-label={forward ? "Ngày sau" : "Ngày trước"}
      className={cn("justify-between", forward ? "pl-4" : "pr-4")}
      onClick={() => date && onOpen(date)}
    >
      {forward ? null : icon}
      <span className="tabular-nums">
        {date ? `${WEEKDAYS[weekdayOf(date)]}, ${dayMonth(date)}` : "–"}
      </span>
      {forward ? icon : null}
    </Button>
  );
}

function Figures({
  day,
  average,
}: {
  day: DayTotal;
  average?: DayBook["average"];
}) {
  const net = netOf(day);
  return (
    <dl className="grid grid-cols-3 divide-x divide-border/70 panel py-3">
      <Figure
        label="Thu"
        amount={day.income}
        note={average && `TB ${formatCompactVND(Math.round(average.income))}`}
        color="var(--chart-1)"
      />
      <Figure
        label="Chi"
        amount={day.expense}
        note={average && `TB ${formatCompactVND(Math.round(average.expense))}`}
        color="var(--chart-2)"
      />
      <Figure
        label={resultName(net)}
        amount={Math.abs(net)}
        bad={net < 0}
        note={
          average &&
          `TB ${resultText(
            Math.round(average.income - average.expense),
            formatCompactVND,
          ).toLowerCase()}`
        }
      />
    </dl>
  );
}

function Figure({
  label,
  amount,
  bad = false,
  note,
  color,
}: {
  label: string;
  amount: number;
  /** A loss. */
  bad?: boolean;
  /** What an ordinary day has. */
  note?: string;
  color?: string;
}) {
  return (
    <div className="min-w-0 px-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {color ? (
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-sm"
            style={{ background: color }}
          />
        ) : null}
        <span className="truncate">{label}</span>
      </dt>
      <dd
        className={cn(
          "mt-0.5 text-xl font-semibold tracking-tight whitespace-nowrap tiny:text-lg",
          bad && "text-destructive",
        )}
        title={formatVND(amount)}
      >
        {formatCompactVND(amount)}
      </dd>
      {note ? (
        <dd className="truncate text-xs text-muted-foreground">{note}</dd>
      ) : null}
    </div>
  );
}

/** The entries again, now with items and suppliers. */
function DetailedEntries({ day, book }: { day: DayTotal; book: DayBook }) {
  const details = book.details ? use(book.details) : null;
  return <Entries day={day} book={book} details={details} />;
}

function Entries({
  day,
  book,
  details,
}: {
  day: DayTotal;
  book: DayBook;
  /** Undefined while loading, null when it failed. */
  details?: DayDetails | null;
}) {
  const { incomes, expenses } = BOOKS[useBook()];
  const entries = (book.entries ?? []).filter((e) => e.entry_date === day.date);
  const unpaid =
    details?.unpaid.filter((bill) => bill.expense_date === day.date) ?? [];
  const owed = unpaid.reduce((sum, bill) => sum + bill.amount, 0);
  const month = day.date.slice(0, 7);
  return (
    <>
      <Side
        title="Thu"
        total={day.income}
        color="var(--chart-1)"
        empty="Chưa ghi khoản thu nào."
        href={`${incomes.href}?month=${month}`}
        link="Mở danh sách thu"
      >
        <Parts entries={entries} kind="income" details={details} />
      </Side>
      <Side
        title="Chi"
        total={day.expense}
        color="var(--chart-2)"
        empty="Chưa chi khoản nào."
        href={`${expenses.href}?month=${month}`}
        link="Mở danh sách chi"
      >
        <Parts entries={entries} kind="expense" details={details} />
      </Side>
      {unpaid.length > 0 ? (
        <section className="panel p-4">
          <h3 className="flex items-center justify-between gap-3">
            <StatusBadge {...EXPENSE_STATUS.draft} />
            <span className="font-semibold tabular-nums">
              {formatVND(owed)}
            </span>
          </h3>
          <ul className="mt-2 divide-y divide-border/70">
            {unpaid.map((bill) => (
              <Line
                key={bill.id}
                name={bill.description || bill.category}
                meta={[bill.supplier, bill.number]}
                amount={bill.amount}
                bill={details?.photos[bill.id] ? billPath(bill.id) : undefined}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {details === null && book.details ? (
        <p className="text-xs text-muted-foreground">
          Chưa đọc được từng món và nhà cung cấp. Mở lại báo cáo để thử lại.
        </p>
      ) : null}
    </>
  );
}

function Side({
  title,
  total,
  color,
  empty,
  href,
  link,
  children,
}: {
  title: string;
  total: number;
  color: string;
  empty: string;
  href: string;
  link: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="overflow-hidden panel">
      <h3 className="flex items-center gap-2 bg-secondary px-4 py-2.5 font-semibold">
        <span
          aria-hidden
          className="size-2.5 rounded-sm"
          style={{ background: color }}
        />
        {title}
        <span className="ml-auto tabular-nums">{formatVND(total)}</span>
      </h3>
      {total > 0 ? (
        children
      ) : (
        <p className="px-4 pt-3 text-sm text-muted-foreground">{empty}</p>
      )}
      <NavLink
        href={href}
        className="flex items-center gap-1 px-4 py-3 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {link}
        <ChevronRight aria-hidden className="size-4" />
      </NavLink>
    </section>
  );
}

function Parts({
  entries,
  kind,
  details,
}: {
  entries: BookEntry[];
  kind: BookEntry["kind"];
  details?: DayDetails | null;
}) {
  return (
    <ul className="divide-y divide-border/70 border-b border-border/70">
      {dayParts(entries, kind).map((part) => (
        <li key={part.label} className="px-4 py-3">
          <p className="flex items-baseline justify-between gap-3 text-sm font-semibold">
            <span className="min-w-0 break-words">{part.label}</span>
            <span className="shrink-0 tabular-nums">
              {formatVND(part.total)}
            </span>
          </p>
          <ul className="mt-0.5">
            {part.entries.map((entry) => {
              const bought = details?.bought[entry.id];
              const items = bought?.items ?? details?.sold[entry.id] ?? [];
              return (
                <Line
                  key={entry.id}
                  name={entry.description || "Không có mô tả"}
                  meta={[bought?.supplier, entry.payment_method, entry.number]}
                  // One entry alone is the total above it.
                  amount={part.entries.length > 1 ? entry.amount : null}
                  bill={
                    details?.photos[entry.id] ? billPath(entry.id) : undefined
                  }
                >
                  {items.length > 0 ? <Items items={items} /> : null}
                </Line>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function Line({
  name,
  meta,
  amount,
  bill,
  children,
}: {
  name: string;
  meta: Array<string | null | undefined>;
  amount: number | null;
  /** The page with the photos of its bill. */
  bill?: string;
  children?: ReactNode;
}) {
  return (
    <li className="py-1.5 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words">{name}</p>
          <p className="text-xs break-words text-muted-foreground">
            {meta.filter(Boolean).map((text, i) => (
              <Fragment key={i}>
                {i > 0 ? " · " : null}
                {/* Whole: "PT-2612-0033" would break at its hyphens. */}
                <span className="inline-block max-w-full">{text}</span>
              </Fragment>
            ))}
          </p>
          {bill ? (
            <NavLink
              href={bill}
              className="flex w-fit items-center gap-1 rounded-sm text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-2"
            >
              <Paperclip aria-hidden className="size-3.5" />
              Xem hóa đơn
            </NavLink>
          ) : null}
        </div>
        {amount !== null ? (
          <span className="shrink-0 tabular-nums">{formatVND(amount)}</span>
        ) : null}
      </div>
      {children}
    </li>
  );
}

/** What was sold or bought, with prices: a few items at once, a long list folded. */
function Items({ items }: { items: LineItem[] }) {
  const list = (
    <ul className="mt-1 space-y-0.5 border-l-2 pl-3 text-xs">
      {items.map((item, i) => (
        <li key={i} className="flex justify-between gap-3">
          <span className="min-w-0 break-words">
            {item.name}{" "}
            <span className="inline-block text-muted-foreground tabular-nums">
              {formatPriceLine(item)}
            </span>
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {formatVND(itemAmount(item))}
          </span>
        </li>
      ))}
    </ul>
  );
  if (items.length <= ITEMS_SHOWN) return list;
  return (
    <details className="group">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-2 [&::-webkit-details-marker]:hidden">
        {goodsOf(items).length} món
        <ChevronDown
          aria-hidden
          className="size-3.5 transition-transform group-open:rotate-180"
        />
      </summary>
      {list}
    </details>
  );
}
