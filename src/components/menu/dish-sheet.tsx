"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";

import {
  DishImage,
  Price,
  Stepper,
  TagList,
  useGuest,
} from "@/components/menu/guest-parts";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { MAX_QUANTITY, type CartLine } from "@/lib/menu/cart";
import { formatDong } from "@/lib/menu/money";
import { textIn } from "@/lib/menu/languages";
import { LINE_OPTIONS, type LineOption, type MenuItem } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/**
 * One dish, large (FR-Q02): the sharp picture, what it is, the guest's requests in one
 * tap each, a note and how many. Mount it to open it.
 */
export function DishSheet({
  item,
  canOrder,
  onAdd,
  onClose,
}: {
  item: MenuItem;
  canOrder: boolean;
  onAdd: (line: CartLine) => void;
  onClose: () => void;
}) {
  const { strings, language } = useGuest();
  const [quantity, setQuantity] = useState(1);
  const [options, setOptions] = useState<LineOption[]>([]);
  const [note, setNote] = useState("");
  const name = textIn(item.name, language);
  const description = textIn(item.description, language);
  const orderable = canOrder && item.is_available;

  const toggle = (option: LineOption) =>
    setOptions((current) =>
      current.includes(option)
        ? current.filter((o) => o !== option)
        : [...current, option],
    );

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] gap-0 overflow-hidden rounded-t-[1.75rem] sm:max-w-lg"
        onOpenAutoFocus={(event) => event.preventDefault()}
        showCloseButton={!item.image_path}
      >
        {item.image_path ? (
          // On a photo the plain X can vanish: a round white button shows on any picture.
          <SheetClose
            aria-label={strings.close}
            className="absolute top-3 right-3 z-20 flex size-10 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 pointer-coarse:size-11"
          >
            <X className="size-5" aria-hidden />
          </SheetClose>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {/* No picture yet: no empty frame, the name comes first. */}
          {item.image_path ? (
            <DishImage
              item={item}
              sizes="(min-width: 640px) 512px, 100vw"
              priority
              large
            />
          ) : null}
          <div className={cn("space-y-5 p-5", !item.image_path && "pt-7")}>
            <div className="space-y-2.5">
              <SheetTitle
                className={cn(
                  "font-display text-2xl leading-tight font-semibold text-balance",
                  // Clear of the close button in the corner.
                  !item.image_path && "pr-10",
                )}
              >
                {name}
              </SheetTitle>
              {language !== "vi" && item.name.vi !== name ? (
                <p lang="vi" className="text-sm text-muted-foreground">
                  {item.name.vi}
                </p>
              ) : null}
              <TagList tags={item.tags} />
              {description ? (
                <SheetDescription className="text-base text-pretty text-foreground/80">
                  {description}
                </SheetDescription>
              ) : (
                <SheetDescription className="sr-only">{name}</SheetDescription>
              )}
              <Price vnd={item.price} inline className="pt-1 text-xl" />
            </div>

            {orderable ? (
              <>
                <fieldset className="space-y-2.5 border-t pt-5">
                  <legend className="sr-only">{strings.requests}</legend>
                  <p aria-hidden className="text-sm font-semibold">
                    {strings.requests}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {LINE_OPTIONS.map((option) => {
                      const on = options.includes(option);
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(option)}
                          className={cn(
                            "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1 transition-[transform,background-color] outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 pointer-coarse:min-h-11",
                            on
                              ? "bg-primary text-primary-foreground ring-primary"
                              : "bg-muted/60 ring-border/70 hover:bg-accent",
                          )}
                        >
                          {on ? (
                            <Check className="size-3.5" aria-hidden />
                          ) : null}
                          {strings[`option_${option}`]}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <div className="space-y-2">
                  <label htmlFor="dish-note" className="text-sm font-semibold">
                    {strings.note}
                  </label>
                  <Textarea
                    id="dish-note"
                    rows={2}
                    maxLength={200}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder={strings.notePlaceholder}
                    // 16 px text: an iPhone zooms into anything smaller.
                    className="rounded-xl text-base md:text-base"
                  />
                </div>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-3 border-t bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {orderable ? (
            <>
              <Stepper
                value={quantity}
                onChange={setQuantity}
                min={1}
                max={MAX_QUANTITY}
                label={strings.quantity}
                size="lg"
              />
              <Button
                size="lg"
                className="h-12 min-w-0 flex-1 rounded-full text-base shadow-[0_10px_24px_-10px_color-mix(in_oklch,var(--primary)_70%,transparent)]"
                onClick={() => {
                  onAdd({ itemId: item.id, quantity, options, note });
                  onClose();
                }}
              >
                <span className="truncate">{strings.addToOrder}</span>
                <span className="tabular-nums opacity-80 max-[359px]:hidden">
                  {formatDong(item.price * quantity, language)}
                </span>
              </Button>
            </>
          ) : (
            <Button
              size="lg"
              variant="secondary"
              className="h-12 flex-1 rounded-full"
              onClick={onClose}
            >
              {item.is_available ? strings.close : strings.soldOut}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
