"use client";

import { Loader2, Send } from "lucide-react";

import { Price, Stepper, useGuest } from "@/components/menu/guest-parts";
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
  cartTotal,
  lineKey,
  setQuantity,
  type Cart,
} from "@/lib/menu/cart";
import { textIn } from "@/lib/menu/languages";
import type { MenuItem } from "@/lib/menu/types";

/** The guest's order before it goes to the kitchen (FR-Q03). */
export function CartSheet({
  cart,
  items,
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

  return (
    <Sheet open onOpenChange={(open) => !open && !sending && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] gap-0 rounded-t-2xl sm:max-w-lg"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <SheetHeader className="border-b">
          <SheetTitle className="font-display text-xl">
            {strings.yourOrder}
          </SheetTitle>
          <SheetDescription className="sr-only">
            {strings.allergy}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {cart.lines.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">
              {strings.emptyCart}
            </p>
          ) : (
            <ul className="divide-y">
              {cart.lines.map((line) => {
                const item = items.get(line.itemId);
                if (!item) return null;
                const key = lineKey(line);
                return (
                  <li key={key} className="flex gap-3 py-3 first:pt-0">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-medium">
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
                        className="text-sm"
                      />
                    </div>
                    <Stepper
                      value={line.quantity}
                      max={MAX_QUANTITY}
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
          {cart.lines.length > 0 ? (
            <div className="space-y-2">
              <label htmlFor="guest-name" className="text-sm font-medium">
                {strings.yourName}
              </label>
              <Input
                id="guest-name"
                maxLength={40}
                autoComplete="given-name"
                value={guestName}
                onChange={(event) => onGuestName(event.target.value)}
              />
            </div>
          ) : null}
          {cart.lines.length > 0 ? (
            <div className="space-y-2">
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
              />
              <p className="text-sm text-muted-foreground">{strings.allergy}</p>
            </div>
          ) : null}
        </div>
        <div className="space-y-3 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {message ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {message}
            </p>
          ) : null}
          {!canOrder ? (
            <p role="status" className="text-sm text-muted-foreground">
              {strings.closed}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">{strings.total}</span>
            <Price vnd={total} className="items-end text-lg" />
          </div>
          <Button
            size="lg"
            className="h-12 w-full text-base"
            disabled={cart.lines.length === 0 || sending || !canOrder}
            onClick={onSend}
          >
            {sending ? (
              <Loader2 className="size-5 animate-spin" aria-hidden />
            ) : (
              <Send className="size-5" aria-hidden />
            )}
            {sending ? strings.sending : strings.send}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
