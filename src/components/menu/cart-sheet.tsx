"use client";

import {
  AlertCircle,
  ChevronRight,
  Info,
  Loader2,
  Send,
  ShoppingBag,
} from "lucide-react";

import {
  DishImage,
  GUEST_SHEET,
  GUEST_SHEET_ACTION,
  GUEST_SHEET_BODY,
  GUEST_SHEET_FOOT,
  LineDetails,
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
  type CartLine,
} from "@/lib/menu/cart";
import { fill } from "@/lib/menu/i18n";
import { textIn } from "@/lib/menu/languages";
import { formatDong } from "@/lib/menu/money";
import { chosenLabels, unitPrice, unmetGroups } from "@/lib/menu/options";
import type { GuestPlace, MenuItem } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/** A word to the guest, and the dishes it is about (FR-Q11). */
export type Said = { text: string; dishes: string[] };

function SaidText({ text, dishes }: Said) {
  return (
    <span className="min-w-0">
      {text}
      {dishes.length > 0 ? (
        <span className="mt-0.5 block font-semibold">{dishes.join(" · ")}</span>
      ) : null}
    </span>
  );
}

/** The guest's order before it goes to the kitchen (FR-Q03). */
export function CartSheet({
  cart,
  items,
  place,
  onCartChange,
  onSend,
  sending,
  message,
  note,
  canOrder,
  guestName,
  onGuestName,
  onEdit,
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
  message: Said | null;
  /** A word about what is in it: dishes of an earlier order that can no longer be had. */
  note: Said | null;
  canOrder: boolean;
  /** Many people may order from one table or room: the kitchen sees who (FR-Q13). */
  guestName: string;
  onGuestName: (name: string) => void;
  /** Opens a line in the dish's sheet to change its choices, note or quantity. */
  onEdit: (line: CartLine) => void;
  onClose: () => void;
}) {
  const { strings, language } = useGuest();
  const priceOf = (line: CartLine) => {
    const item = items.get(line.itemId);
    return item ? unitPrice(item, line.choices) : 0;
  };
  const total = cartTotal(cart, priceOf);
  const count = cartCount(cart);
  const empty = cart.lines.length === 0;
  /** A dish given a required choice since it went in the cart: the guest makes it first. */
  const incomplete = cart.lines.some((line) => {
    const item = items.get(line.itemId);
    return item ? unmetGroups(item.options, line.choices).length > 0 : false;
  });

  return (
    <Sheet open onOpenChange={(open) => !open && !sending && onClose()}>
      <SheetContent
        side="bottom"
        closeLabel={strings.close}
        className={GUEST_SHEET}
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
        <div className={cn(GUEST_SHEET_BODY, "space-y-5")}>
          {note ? (
            <p
              role="status"
              className="flex items-start gap-2.5 rounded-2xl bg-muted px-3.5 py-3 text-sm text-pretty"
            >
              <Info
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              />
              <SaidText {...note} />
            </p>
          ) : null}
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
                const name = textIn(item.name, language);
                const missing = unmetGroups(item.options, line.choices)[0];
                return (
                  <li key={key} className="flex gap-3 py-4">
                    {item.image_path ? (
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-hidden
                        onClick={() => onEdit(line)}
                        className="shrink-0 self-start overflow-hidden rounded-xl [-webkit-tap-highlight-color:transparent]"
                      >
                        <DishImage
                          item={item}
                          sizes="64px"
                          priority
                          className="aspect-square size-16"
                        />
                      </button>
                    ) : null}
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      {/* The dish opens again to change what was asked of it. */}
                      <button
                        type="button"
                        onClick={() => onEdit(line)}
                        aria-label={`${strings.edit}: ${name}`}
                        className="-m-1.5 flex flex-col items-start gap-0.5 rounded-xl p-1.5 text-left outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/70 pointer-fine:hover:bg-accent/40"
                      >
                        <span className="flex w-full items-start justify-between gap-2">
                          <span className="leading-snug font-medium text-pretty">
                            {name}
                          </span>
                          <span className="inline-flex shrink-0 items-center pt-0.5 text-xs font-semibold text-primary">
                            {strings.edit}
                            <ChevronRight aria-hidden className="size-3.5" />
                          </span>
                        </span>
                        <LineDetails
                          choices={chosenLabels(
                            item.options,
                            line.choices,
                            language,
                          )}
                          options={line.options}
                          note={line.note}
                        />
                        {missing ? (
                          <span className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                            <AlertCircle
                              aria-hidden
                              className="size-4 shrink-0"
                            />
                            {fill(strings.missingChoice, {
                              group: textIn(missing.name, language),
                            })}
                          </span>
                        ) : null}
                      </button>
                      {/* On a narrow phone the − n + goes under the price. */}
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                        <Price
                          vnd={priceOf(line) * line.quantity}
                          className="text-[0.95rem]"
                        />
                        <span className="ml-auto">
                          <Stepper
                            value={line.quantity}
                            max={MAX_QUANTITY}
                            removable
                            onChange={(quantity) =>
                              onCartChange(setQuantity(cart, key, quantity))
                            }
                            label={`${strings.quantity}: ${name}`}
                          />
                        </span>
                      </div>
                    </div>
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
        <div className={GUEST_SHEET_FOOT}>
          {message ? (
            <p
              role="alert"
              className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
            >
              <SaidText {...message} />
            </p>
          ) : null}
          {!canOrder && !message ? (
            <p role="status" className="text-sm text-muted-foreground">
              {strings.closed}
            </p>
          ) : null}
          <div className={GUEST_SHEET_ACTION}>
            <div className="flex items-start justify-between gap-3">
              <span className="pt-0.5 text-muted-foreground">
                {strings.total}
              </span>
              <Price vnd={total} className="items-end text-xl" />
            </div>
            <Button
              size="lg"
              className="h-14 w-full rounded-full text-base shadow-[0_10px_24px_-10px_color-mix(in_oklch,var(--primary)_70%,transparent)] short:h-12"
              disabled={empty || sending || !canOrder || incomplete}
              onClick={onSend}
            >
              {sending ? (
                <Loader2 className="size-5 animate-spin" aria-hidden />
              ) : (
                <Send className="size-5" aria-hidden />
              )}
              <span className="line-clamp-2 min-w-0 leading-tight whitespace-normal">
                {sending ? strings.sending : strings.send}
              </span>
              {!sending && !empty ? (
                <span className="tabular-nums opacity-80 max-[359px]:hidden short:hidden">
                  · {formatDong(total, language)}
                </span>
              ) : null}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
