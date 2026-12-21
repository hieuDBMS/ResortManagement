"use client";

import { Bell, BellRing, ChevronRight, CircleCheck } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { NavLink, NavPending } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import { ProductImage } from "@/components/purchasing/product-image";
import { useWaitingRequests } from "@/components/purchasing/use-waiting-requests";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDate, formatVND } from "@/lib/format";
import { markSeen, useSeen } from "@/lib/purchasing/seen";
import { waitingKey, type WaitingRequest } from "@/lib/purchasing/waiting";

const LIST = "/purchasing";
const pathOf = (row: WaitingRequest) => `${LIST}/${row.id}`;

/** Screens that show the same list: they must not differ from the bell. */
const SHOWS_LIST = ["/dashboard", LIST];

/**
 * Tells an approver what waits (FR-P07): a bell with the number on every screen,
 * a card for what is new, and a panel with all of it. One tap leads to the
 * request, so that its items are read before it is approved.
 */
export function RequestBell({
  userId,
  initial,
}: {
  userId: string;
  initial: WaitingRequest[] | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const rows = useWaitingRequests(initial, () => {
    if (!SHOWS_LIST.includes(pathname)) return;
    // Not behind an open form or dialog.
    if (document.querySelector('[role="dialog"]')) return;
    router.refresh();
  });
  const seen = useSeen(userId);
  /** The screen the panel was opened on, and what was new at that moment. */
  const [panel, setPanel] = useState<{ at: string; fresh: string[] }>();
  // The next screen is there: the panel has done its work.
  if (panel && panel.at !== pathname) setPanel(undefined);

  const fresh = seen
    ? rows.filter((row) => !row.own && !seen.has(waitingKey(row)))
    : [];
  // Next to the "Duyệt" of another request the card would invite a wrong tap:
  // there only the number goes up, and the card comes on the next screen.
  const announce =
    fresh.length > 0 && !panel && !pathname.startsWith(`${LIST}/`);
  const freshKeys = fresh.map(waitingKey);
  const see = () => markSeen(userId, freshKeys, rows.map(waitingKey));

  // Whoever opens a request, by whatever way, need not hear about it.
  useEffect(() => {
    const open = rows.find((row) => pathOf(row) === pathname);
    if (open) markSeen(userId, [waitingKey(open)], rows.map(waitingKey));
  }, [pathname, rows, userId]);

  function openPanel() {
    setPanel({ at: pathname, fresh: freshKeys });
    see();
  }
  const closePanel = () => setPanel(undefined);

  const label =
    rows.length > 0
      ? `${rows.length} đề xuất mua hàng chờ duyệt`
      : "Không có đề xuất chờ duyệt";
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="relative"
        aria-label={label}
        title={label}
        onClick={openPanel}
      >
        <Bell aria-hidden />
        {rows.length > 0 ? (
          <span
            aria-hidden
            className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-status-critical px-1 text-[0.6875rem] leading-none font-semibold text-white tabular-nums"
          >
            {rows.length > 99 ? "99+" : rows.length}
          </span>
        ) : null}
      </Button>

      <span role="status" className="sr-only">
        {announce ? `Có ${fresh.length} đề xuất mua hàng mới chờ duyệt` : ""}
      </span>
      {/* Outside the header, where a holiday theme changes the colours. */}
      {announce
        ? createPortal(
            <NewRequests
              key={freshKeys.join(" ")}
              rows={fresh}
              onLater={see}
              onShowAll={openPanel}
            />,
            document.body,
          )
        : null}

      <Sheet
        open={panel !== undefined}
        onOpenChange={(open) => !open && closePanel()}
      >
        <SheetContent className="gap-0 sm:max-w-md">
          <SheetHeader className="border-b">
            <SheetTitle>Đề xuất chờ duyệt</SheetTitle>
            <SheetDescription>
              {rows.length > 0
                ? `${rows.length} đề xuất, ${formatVND(rows.reduce((sum, row) => sum + row.total, 0))}`
                : "Đề xuất mới sẽ hiện ở đây."}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {rows.length > 0 ? (
              <ul className="divide-y">
                {rows.map((row) => (
                  <li key={row.id}>
                    <WaitingLink
                      row={row}
                      fresh={panel?.fresh.includes(waitingKey(row)) ?? false}
                      onClick={
                        pathOf(row) === pathname ? closePanel : undefined
                      }
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-sm text-muted-foreground">
                <CircleCheck aria-hidden className="size-8" />
                <p>Không có đề xuất nào đang chờ.</p>
              </div>
            )}
          </div>
          <div className="border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button asChild variant="outline" className="relative w-full">
              <NavLink
                href={LIST}
                onClick={pathname === LIST ? closePanel : undefined}
              >
                Xem tất cả đề xuất
                <NavPending className="absolute right-3" />
              </NavLink>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Same box as the button, while it is not known what waits. */
export function BellPlaceholder() {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled
      aria-label="Đề xuất chờ duyệt"
    >
      <Bell aria-hidden />
    </Button>
  );
}

/** What to know about a request before opening it. */
function Summary({ row }: { row: WaitingRequest }) {
  return (
    <>
      <span className="line-clamp-2 font-medium wrap-anywhere">
        {row.title}
      </span>
      <span className="block text-xs wrap-anywhere text-muted-foreground">
        {[row.requester, row.department, `${row.count} món`]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold tabular-nums">
          {formatVND(row.total)}
        </span>
        {row.unknown > 0 ? (
          <span className="text-xs text-muted-foreground">
            chưa gồm {row.unknown} món chưa có giá
          </span>
        ) : null}
      </span>
      {row.needed_by ? (
        <span className="block text-xs text-muted-foreground">
          Cần trước ngày {formatDate(row.needed_by)}
        </span>
      ) : null}
    </>
  );
}

function WaitingLink({
  row,
  fresh,
  onClick,
}: {
  row: WaitingRequest;
  fresh: boolean;
  onClick?: () => void;
}) {
  return (
    <NavLink
      href={pathOf(row)}
      onClick={onClick}
      className="flex items-center gap-3 p-4 transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <ProductImage src={row.image_url} className="self-start" />
      <span className="min-w-0 flex-1 space-y-0.5 text-sm">
        {fresh ? <StatusBadge label="Mới" tone="info" /> : null}
        <Summary row={row} />
      </span>
      <NavPending />
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </NavLink>
  );
}

/**
 * What came in since the last look. It stays until it is answered: a message that
 * goes away by itself is missed by whoever looks up too late.
 */
function NewRequests({
  rows,
  onLater,
  onShowAll,
}: {
  rows: WaitingRequest[];
  onLater: () => void;
  onShowAll: () => void;
}) {
  const [first] = rows;
  const single = rows.length === 1;
  return (
    <section
      aria-label="Đề xuất mới"
      className="fixed inset-x-3 top-[4.25rem] z-30 space-y-3 rounded-2xl border bg-popover p-4 text-popover-foreground shadow-xl motion-safe:animate-notice sm:left-auto sm:w-96 lg:right-8 print:hidden"
    >
      <p className="flex items-center gap-2 text-sm font-medium">
        <span className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground">
          <BellRing aria-hidden className="size-3.5" />
        </span>
        {single
          ? "Đề xuất mới chờ duyệt"
          : `${rows.length} đề xuất mới chờ duyệt`}
      </p>
      {single ? (
        <div className="flex gap-3">
          <ProductImage src={first.image_url} className="size-14" />
          <div className="min-w-0 space-y-0.5 text-sm">
            <Summary row={first} />
          </div>
        </div>
      ) : (
        <div className="space-y-1 text-sm">
          {rows.slice(0, 3).map((row) => (
            <p key={row.id} className="flex justify-between gap-3">
              <span className="truncate">{row.title}</span>
              <span className="shrink-0 tabular-nums">
                {formatVND(row.total)}
              </span>
            </p>
          ))}
          {rows.length > 3 ? (
            <p className="text-xs text-muted-foreground">
              và {rows.length - 3} đề xuất khác
            </p>
          ) : null}
        </div>
      )}
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button type="button" variant="outline" onClick={onLater}>
          Để sau
        </Button>
        {single ? (
          <Button asChild className="relative">
            <NavLink href={pathOf(first)}>
              Xem và duyệt
              <NavPending className="absolute right-3" />
            </NavLink>
          </Button>
        ) : (
          <Button type="button" onClick={onShowAll}>
            Xem {rows.length} đề xuất
          </Button>
        )}
      </div>
    </section>
  );
}
