"use client";

import { Loader2, Send, ShoppingBag } from "lucide-react";

import {
  DishImage,
  PlaceChip,
  Price,
  Stepper,
  useGuest,
} from "@/components/menu/guest-parts";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_QUANTITY,
  cartCount,
  cartTotal,
  lineKey,
  setQuantity,
  type Cart,
} from "@/lib/menu/cart";
import { textIn } from "@/lib/menu/languages";
import { formatDong } from "@/lib/menu/money";
import type { GuestPlace, MenuItem } from "@/lib/menu/types";

/** The guest's order before it goes to the kitchen (FR-Q03). */
export function CartSheet({
  cart,
  items,
  place,
  onCartChange,
  onSend,
  sending,
  message,
  canOrder,
  guestName,
  onGuestName,
  onClose,
}: {
  cart: Cart;
  items: Map<string, MenuItem>;
  /** Where the order goes, said again before it is sent. */
  place: GuestPlace;
  onCartChange: (cart: Cart) => void;
  onSend: () => void;
  sending: boolean;
  /** Why it was not sent, in the guest's language. */
  message: string | null;
  canOrder: boolean;
  /** Many people may order from one table or room: the kitchen sees who (FR-Q13). */
  guestName: string;
  onGuestName: (name: string) => void;
  onClose: () => void;
}) {
  const { strings, language } = useGuest();
  const total = cartTotal(cart, (id) => items.get(id)?.price ?? 0);
  const count = cartCount(cart);
  const empty = cart.lines.length === 0;

  return (
    <Sheet open onOpenChange={(open) => !open && !sending && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] gap-0 rounded-t-[1.75rem] sm:max-w-lg"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <SheetHeader className="gap-2 pt-5">
          <SheetTitle className="flex items-baseline gap-2 font-display text-2xl font-semibold">
            {strings.yourOrder}
            {count > 0 ? (
              <span className="font-sans text-sm font-medium text-muted-foreground tabular-nums">
                {count}
              </span>
            ) : null}
          </SheetTitle>
          <PlaceChip place={place} className="self-start" />
          <SheetDescription className="sr-only">
            {strings.allergy}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-4">
          {empty ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center text-muted-foreground">
              <span className="flex size-14 items-center justify-center rounded-full bg-muted">
                <ShoppingBag aria-hidden className="size-6" />
              </span>
              <p className="max-w-xs text-balance">{strings.emptyCart}</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/70 rounded-3xl bg-card px-4 ring-1 ring-border/70">
              {cart.lines.map((line) => {
                const item = items.get(line.itemId);
                if (!item) return null;
                const key = lineKey(line);
                return (
                  <li key={key} className="flex items-center gap-3 py-3.5">
                    {item.image_path ? (
                      <DishImage
                        item={item}
                        sizes="56px"
                        priority
                        className="aspect-square size-14 shrink-0 rounded-xl"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="leading-snug font-medium text-pretty">
                        {textIn(item.name, language)}
                      </p>
                      {line.options.length > 0 ? (
                        <p className="text-sm text-muted-foreground">
                          {line.options
                            .map((option) => strings[`option_${option}`])
                            .join(" · ")}
                        </p>
                      ) : null}
                      {line.note ? (
                        <p className="text-sm break-words text-muted-foreground italic">
                          “{line.note}”
                        </p>
                      ) : null}
                      <Price
                        vnd={item.price * line.quantity}
                        inline
                        className="pt-0.5 text-sm"
                      />
                    </div>
                    <Stepper
                      value={line.quantity}
                      max={MAX_QUANTITY}
                      removable
                      onChange={(quantity) =>
                        onCartChange(setQuantity(cart, key, quantity))
                      }
                      label={strings.quantity}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {!empty ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="guest-name" className="text-sm font-medium">
                  {strings.yourName}
                </label>
                <Input
                  id="guest-name"
                  maxLength={40}
                  autoComplete="given-name"
                  value={guestName}
                  onChange={(event) => onGuestName(event.target.value)}
                  // 16 px text: an iPhone zooms into anything smaller.
                  className="h-12 rounded-xl text-base md:text-base pointer-coarse:h-12"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="order-note" className="text-sm font-medium">
                  {strings.orderNote}
                </label>
                <Textarea
                  id="order-note"
                  rows={2}
                  maxLength={300}
                  value={cart.note}
                  onChange={(event) =>
                    onCartChange({ ...cart, note: event.target.value })
                  }
                  placeholder={strings.notePlaceholder}
                  className="rounded-xl text-base md:text-base"
                />
                <p className="text-sm text-muted-foreground">
                  {strings.allergy}
                </p>
              </div>
            </div>
          ) : null}
        </div>
        <div className="space-y-3 border-t bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {message ? (
            <p
              role="alert"
              className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
            >
              {message}
            </p>
          ) : null}
          {!canOrder ? (
            <p role="status" className="text-sm text-muted-foreground">
              {strings.closed}
            </p>
          ) : null}
          <div className="flex items-start justify-between gap-3">
            <span className="pt-0.5 text-muted-foreground">
              {strings.total}
            </span>
            <Price vnd={total} className="items-end text-xl" />
          </div>
          <Button
            size="lg"
            className="h-14 w-full rounded-full text-base shadow-[0_10px_24px_-10px_color-mix(in_oklch,var(--primary)_70%,transparent)]"
            disabled={empty || sending || !canOrder}
            onClick={onSend}
          >
            {sending ? (
              <Loader2 className="size-5 animate-spin" aria-hidden />
            ) : (
              <Send className="size-5" aria-hidden />
            )}
            <span className="truncate">
              {sending ? strings.sending : strings.send}
            </span>
            {!sending && !empty ? (
              <span className="tabular-nums opacity-80 max-[359px]:hidden">
                · {formatDong(total, language)}
              </span>
            ) : null}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
