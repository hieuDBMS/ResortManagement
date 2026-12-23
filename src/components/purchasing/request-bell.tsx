"use client";

import { Bell, BellRing, ChevronRight, CircleCheck } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { NavLink, NavPending } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import { ProductImage } from "@/components/purchasing/product-image";
import { useRequestAlerts } from "@/components/purchasing/use-request-alerts";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDate, formatDateTime, formatVND } from "@/lib/format";
import { markSeen, useSeen } from "@/lib/purchasing/seen";
import {
  alertKey,
  APPROVED_DAYS,
  type AlertKind,
  type RequestAlert,
} from "@/lib/purchasing/alerts";

const LIST = "/purchasing";
const pathOf = (row: RequestAlert) => `${LIST}/${row.id}`;

/** Screens that show the same list: they must not differ from the bell. */
const SHOWS_LIST = ["/dashboard", LIST];

const WORDS = {
  pending: {
    title: "Đề xuất chờ duyệt",
    count: (n: number) => `${n} đề xuất mua hàng chờ duyệt`,
    none: "Không có đề xuất nào đang chờ.",
    hint: "Đề xuất mới sẽ hiện ở đây.",
    news: (n: number) =>
      n === 1 ? "Đề xuất mới chờ duyệt" : `${n} đề xuất mới chờ duyệt`,
    open: "Xem và duyệt",
    later: "Để sau",
  },
  approved: {
    title: "Đề xuất đã duyệt",
    count: (n: number) => `${n} đề xuất mua hàng vừa được duyệt`,
    none: `Không có đề xuất nào được duyệt trong ${APPROVED_DAYS} ngày qua.`,
    hint: "Đề xuất vừa được duyệt sẽ hiện ở đây.",
    news: (n: number) =>
      n === 1 ? "Đề xuất đã được duyệt" : `${n} đề xuất đã được duyệt`,
    open: "Xem đề xuất",
    later: "Đã biết",
  },
} satisfies Record<AlertKind, object>;

/**
 * Tells the director what waits (FR-P07) and managers what was approved (FR-P08): a
 * bell with the number on every screen, a card for what is new, and a panel with
 * all of it. One tap leads to the request, so that its items are read before it is
 * approved.
 */
export function RequestBell({
  kind,
  userId,
  initial,
}: {
  kind: AlertKind;
  userId: string;
  initial: RequestAlert[] | null;
}) {
  const words = WORDS[kind];
  const router = useRouter();
  const pathname = usePathname();
  const rows = useRequestAlerts(initial, () => {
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
    ? rows.filter((row) => !row.own && !seen.has(alertKey(row)))
    : [];
  // Next to the "Duyệt" of another request the card would invite a wrong tap:
  // there only the number goes up, and the card comes on the next screen.
  const announce =
    fresh.length > 0 && !panel && !pathname.startsWith(`${LIST}/`);
  const freshKeys = fresh.map(alertKey);
  const see = () => markSeen(userId, freshKeys, rows.map(alertKey));

  // Whoever opens a request, by whatever way, need not hear about it.
  useEffect(() => {
    const open = rows.find((row) => pathOf(row) === pathname);
    if (open) markSeen(userId, [alertKey(open)], rows.map(alertKey));
  }, [pathname, rows, userId]);

  function openPanel() {
    setPanel({ at: pathname, fresh: freshKeys });
    see();
  }
  const closePanel = () => setPanel(undefined);

  // What waits is counted until it is decided; an approval only until it is seen.
  const count = kind === "pending" ? rows.length : fresh.length;
  const label = count > 0 ? words.count(count) : words.title;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="relative rounded-full pointer-coarse:size-10"
        aria-label={label}
        title={label}
        onClick={openPanel}
      >
        <Bell aria-hidden />
        {count > 0 ? (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-status-critical px-1 text-[0.6875rem] leading-none font-semibold text-white tabular-nums ring-2 ring-background"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Button>

      <span role="status" className="sr-only">
        {announce ? words.news(fresh.length) : ""}
      </span>
      {/* Outside the header, where a holiday theme changes the colours. */}
      {announce
        ? createPortal(
            <NewRequests
              key={freshKeys.join(" ")}
              kind={kind}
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
            <SheetTitle>{words.title}</SheetTitle>
            <SheetDescription>
              {rows.length > 0
                ? `${rows.length} đề xuất, ${formatVND(rows.reduce((sum, row) => sum + row.total, 0))}`
                : words.hint}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {rows.length > 0 ? (
              <ul className="divide-y">
                {rows.map((row) => (
                  <li key={row.id}>
                    <AlertLink
                      kind={kind}
                      row={row}
                      fresh={panel?.fresh.includes(alertKey(row)) ?? false}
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
                <p>{words.none}</p>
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

/** Same box as the button, while it is not known what there is to tell. */
export function BellPlaceholder() {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled
      aria-label="Thông báo đề xuất mua hàng"
    >
      <Bell aria-hidden />
    </Button>
  );
}

/** What to know about a request before opening it. */
function Summary({ kind, row }: { kind: AlertKind; row: RequestAlert }) {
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
      {kind === "approved" && row.decided_at ? (
        <span className="block text-xs text-muted-foreground">
          {row.decided_by_name ?? "Người duyệt"} duyệt{" "}
          {formatDateTime(row.decided_at)}
        </span>
      ) : null}
      {row.needed_by ? (
        <span className="block text-xs text-muted-foreground">
          Cần trước ngày {formatDate(row.needed_by)}
        </span>
      ) : null}
    </>
  );
}

function AlertLink({
  kind,
  row,
  fresh,
  onClick,
}: {
  kind: AlertKind;
  row: RequestAlert;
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
        <Summary kind={kind} row={row} />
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
  kind,
  rows,
  onLater,
  onShowAll,
}: {
  kind: AlertKind;
  rows: RequestAlert[];
  onLater: () => void;
  onShowAll: () => void;
}) {
  const words = WORDS[kind];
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
        {words.news(rows.length)}
      </p>
      {single ? (
        <div className="flex gap-3">
          <ProductImage src={first.image_url} className="size-14" />
          <div className="min-w-0 space-y-0.5 text-sm">
            <Summary kind={kind} row={first} />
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
          {words.later}
        </Button>
        {single ? (
          <Button asChild className="relative">
            <NavLink href={pathOf(first)}>
              {words.open}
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
