"use client";

import { Clock, RotateCcw, UserRound } from "lucide-react";

import {
  LineDetails,
  OrderProgress,
  OrderStatusBadge,
  PlaceChip,
  Price,
  useGuest,
} from "@/components/menu/guest-parts";
import type { GuestOrder } from "@/components/menu/use-guest-orders";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/manager/skeletons";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { fill } from "@/lib/menu/i18n";
import { textIn } from "@/lib/menu/languages";
import { formatClock, formatDong } from "@/lib/menu/money";
import type { GuestPlace, MenuItem } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/**
 * An order the guest has sent, as the kitchen got it (FR-Q17): how far it has come,
 * every dish with its choices and note, what each costs and the total. "Order these
 * again" puts the same dishes in the cart, for a second round.
 */
export function OrderSheet({
  order,
  place,
  items,
  onOrderAgain,
  onClose,
}: {
  order: GuestOrder;
  place: GuestPlace;
  /** The menu now: names in the guest's language, and what can still be ordered. */
  items: Map<string, MenuItem>;
  onOrderAgain: (() => void) | null;
  onClose: () => void;
}) {
  const { strings, language } = useGuest();
  const lines = order.lines;
  const plates = lines?.reduce((sum, line) => sum + line.quantity, 0) ?? 0;

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] gap-0 rounded-t-[1.75rem] sm:max-w-lg"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <SheetHeader className="gap-2.5 pt-5">
          <SheetTitle className="font-display text-2xl font-semibold tabular-nums">
            {fill(strings.orderTitle, { n: order.number })}
          </SheetTitle>
          <SheetDescription asChild>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
              <PlaceChip place={place} />
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock aria-hidden className="size-4" />
                {formatClock(order.created_at)}
              </span>
              {order.guest_name ? (
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <UserRound aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">{order.guest_name}</span>
                </span>
              ) : null}
            </div>
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4">
          <div
            className={cn(
              "space-y-3 rounded-3xl p-4 ring-1",
              order.status === "cancelled"
                ? "bg-muted/50 ring-border"
                : "bg-card ring-border/70",
            )}
          >
            <OrderStatusBadge status={order.status} />
            <OrderProgress status={order.status} labelled />
            {order.status === "cancelled" && order.cancel_reason ? (
              <p className="text-sm break-words text-muted-foreground">
                {fill(strings.reason, { reason: order.cancel_reason })}
              </p>
            ) : null}
          </div>

          {lines ? (
            <ul className="divide-y divide-border/70 rounded-3xl bg-card px-4 ring-1 ring-border/70">
              {lines.map((line, i) => {
                const item = items.get(line.item_id);
                const name = item ? textIn(item.name, language) : line.name;
                return (
                  <li key={i} className="flex gap-3 py-3.5">
                    <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-muted px-1.5 text-sm font-semibold tabular-nums">
                      {line.quantity}×
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="leading-snug font-medium text-pretty">
                        {name}
                      </p>
                      <LineDetails
                        choices={line.choices ?? []}
                        options={line.options}
                        note={line.note}
                      />
                    </div>
                    <span className="shrink-0 pt-0.5 text-sm font-medium tabular-nums">
                      {formatDong(line.price * line.quantity, language)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            // An order kept before its dishes were remembered: they come with the next answer.
            <div className="space-y-3 rounded-3xl p-4 ring-1 ring-border/70">
              {[0, 1].map((row) => (
                <div key={row} className="flex items-center gap-3">
                  <Skeleton className="size-7 rounded-lg" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
          )}

          {order.note ? (
            <p className="rounded-2xl bg-muted/60 p-3 text-sm break-words">
              <span className="font-medium">{strings.orderNote}: </span>
              {order.note}
            </p>
          ) : null}
        </div>

        <div className="space-y-3 border-t bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {order.total !== undefined ? (
            <div className="flex items-start justify-between gap-3">
              <span className="pt-0.5 text-muted-foreground">
                {strings.total}
                {plates > 0 ? (
                  <span className="ml-1.5 tabular-nums">· {plates}</span>
                ) : null}
              </span>
              <Price vnd={order.total} className="items-end text-xl" />
            </div>
          ) : null}
          {onOrderAgain && lines ? (
            <Button
              size="lg"
              variant="outline"
              className="h-12 w-full rounded-full text-base"
              onClick={onOrderAgain}
            >
              <RotateCcw aria-hidden className="size-5" />
              {strings.orderAgain}
            </Button>
          ) : (
            <Button
              size="lg"
              variant="secondary"
              className="h-12 w-full rounded-full text-base"
              onClick={onClose}
            >
              {strings.close}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
