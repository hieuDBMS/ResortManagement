"use client";

import {
  AlertCircle,
  Check,
  ChevronDown,
  Info,
  NotebookPen,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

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
import { pullDown } from "@/components/ui/swipe";
import { Textarea } from "@/components/ui/textarea";
import { MAX_QUANTITY, type CartLine } from "@/lib/menu/cart";
import { fill } from "@/lib/menu/i18n";
import { textIn } from "@/lib/menu/languages";
import { formatDong } from "@/lib/menu/money";
import {
  choiceKey,
  defaultChoices,
  groupRule,
  isRequired,
  knownChoices,
  takenIn,
  toggleChoice,
  unitPrice,
  unmetGroups,
  type MenuOptionGroup,
} from "@/lib/menu/options";
import type { MenuItem } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/**
 * One dish, large (FR-Q02, FR-Q16): the sharp picture, what it is, the dish's own
 * choices group by group with what each adds to the price, a note, how many, and the
 * price of it all on the button. Opened from the cart with `line`, it changes that line.
 * Mount it to open it.
 */
export function DishSheet({
  item,
  line,
  canOrder,
  onSubmit,
  onClose,
}: {
  item: MenuItem;
  /** The cart's line being changed; none for a new plate. */
  line?: CartLine;
  canOrder: boolean;
  onSubmit: (line: CartLine) => void;
  onClose: () => void;
}) {
  const { strings, language } = useGuest();
  const [quantity, setQuantity] = useState(line?.quantity ?? 1);
  const [chosen, setChosen] = useState<string[]>(() =>
    line
      ? knownChoices(item.options, line.choices)
      : defaultChoices(item.options),
  );
  const [note, setNote] = useState(line?.note ?? "");
  const [noteOpen, setNoteOpen] = useState(Boolean(line?.note));
  /** Set when the guest tried to add with a choice missing: the groups say so. */
  const [checked, setChecked] = useState(false);
  /** The name has scrolled away under the top: a bar keeps it in sight. */
  const [titleGone, setTitleGone] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  const name = textIn(item.name, language);
  const description = textIn(item.description, language);
  const orderable = canOrder && item.is_available;
  const photo = Boolean(item.image_path);
  const unmet = unmetGroups(item.options, chosen);
  const price = unitPrice(item, chosen);

  useEffect(() => {
    const box = scroller.current;
    const heading = title.current;
    if (!box || !heading) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      setTitleGone(
        heading.getBoundingClientRect().bottom <
          box.getBoundingClientRect().top + 56,
      );
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      box.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  function submit() {
    if (unmet.length > 0) {
      setChecked(true);
      document
        .getElementById(`group-${unmet[0].id}`)
        ?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      return;
    }
    onSubmit({
      itemId: item.id,
      quantity,
      choices: chosen,
      // A line from before FR-Q16 keeps its requests.
      options: line?.options ?? [],
      note,
    });
    onClose();
  }

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[94dvh] gap-0 overflow-hidden rounded-t-[1.75rem] sm:max-w-lg"
        onOpenAutoFocus={(event) => event.preventDefault()}
        showCloseButton={false}
      >
        {/* The name in a bar once it has scrolled away; it only fades (NFR-13). */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 z-10 flex h-14 items-center border-b bg-background pr-16 pl-5 transition-opacity duration-200",
            titleGone ? "opacity-100" : "opacity-0",
          )}
        >
          <span className="truncate font-display text-lg font-semibold">
            {name}
          </span>
        </div>
        <div
          aria-hidden
          onPointerDown={pullDown}
          className={cn(
            "sheet-grip",
            // Light on a photo, as the cross is.
            photo && !titleGone && "after:bg-white/90 after:shadow-sm",
          )}
        />
        <SheetClose
          data-sheet-close
          aria-label={strings.close}
          className={cn(
            "absolute top-2.5 right-3 z-20 flex size-10 items-center justify-center rounded-full transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 pointer-coarse:size-11",
            // On a photo a plain X can vanish: a white round button shows on any picture.
            photo && !titleGone
              ? "bg-background/95 text-foreground shadow-md"
              : "bg-muted text-foreground",
          )}
        >
          <X className="size-5" aria-hidden />
        </SheetClose>

        <div
          ref={scroller}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {photo ? (
            <DishImage
              item={item}
              sizes="(min-width: 640px) 512px, 100vw"
              priority
              large
            />
          ) : null}

          {/* Rises over the picture with round corners, as the menu does over the landscape. */}
          <div
            className={cn(
              "relative bg-background px-5 pb-6",
              photo ? "-mt-6 rounded-t-[1.75rem] pt-6" : "pt-7",
            )}
          >
            <div className="space-y-3">
              <TagList tags={item.tags} size="md" />
              <SheetTitle asChild>
                <h2
                  ref={title}
                  className={cn(
                    "font-display text-[1.75rem] leading-[1.15] font-semibold text-balance",
                    // Clear of the close button in the corner.
                    !photo && "pr-12",
                  )}
                >
                  {name}
                </h2>
              </SheetTitle>
              {language !== "vi" && item.name.vi !== name ? (
                <p lang="vi" className="-mt-1.5 text-sm text-muted-foreground">
                  {item.name.vi}
                </p>
              ) : null}
              {description ? (
                <SheetDescription className="text-[0.975rem] leading-relaxed text-pretty text-foreground/75">
                  {description}
                </SheetDescription>
              ) : (
                <SheetDescription className="sr-only">{name}</SheetDescription>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <Price vnd={item.price} inline className="text-xl" />
                {!item.is_available ? (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                    {strings.soldOut}
                  </span>
                ) : null}
              </div>
            </div>

            {orderable && item.options.length > 0 ? (
              <div className="mt-6 space-y-7 border-t pt-6">
                {item.options.map((group) => (
                  <ChoiceGroup
                    key={group.id}
                    group={group}
                    chosen={chosen}
                    flagged={checked && unmet.includes(group)}
                    onToggle={(choiceId) =>
                      setChosen((current) =>
                        toggleChoice(item.options, current, group.id, choiceId),
                      )
                    }
                  />
                ))}
              </div>
            ) : null}

            {orderable ? (
              <div
                className={cn(
                  "mt-7",
                  item.options.length === 0 && "mt-6 border-t pt-6",
                )}
              >
                {noteOpen ? (
                  <div className="space-y-2">
                    <label
                      htmlFor="dish-note"
                      className="flex items-center gap-2 text-base font-semibold"
                    >
                      <NotebookPen
                        aria-hidden
                        className="size-4 text-muted-foreground"
                      />
                      {strings.note}
                    </label>
                    <Textarea
                      id="dish-note"
                      rows={2}
                      maxLength={200}
                      autoFocus={!line?.note}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder={strings.notePlaceholder}
                      // 16 px text: an iPhone zooms into anything smaller.
                      className="rounded-2xl text-base md:text-base"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setNoteOpen(true)}
                    aria-expanded={false}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left ring-1 ring-border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-accent pointer-fine:hover:bg-accent/50"
                  >
                    <NotebookPen
                      aria-hidden
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{strings.note}</span>
                      <span className="truncate text-sm text-muted-foreground">
                        {strings.notePlaceholder}
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                  </button>
                )}
                <p className="mt-4 flex gap-2 text-sm text-pretty text-muted-foreground">
                  <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {strings.allergy}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="border-t bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {checked && unmet.length > 0 ? (
            <p
              role="alert"
              className="mb-2.5 flex items-center gap-2 text-sm font-medium text-destructive"
            >
              <AlertCircle aria-hidden className="size-4 shrink-0" />
              {fill(strings.missingChoice, {
                group: textIn(unmet[0].name, language),
              })}
            </p>
          ) : null}
          <div className="flex items-center gap-3">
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
                  className="h-12 min-w-0 flex-1 justify-between gap-2 rounded-full px-5 text-base shadow-[0_10px_24px_-10px_color-mix(in_oklch,var(--primary)_70%,transparent)] tiny:px-3 tiny:text-sm"
                  onClick={submit}
                >
                  {/* Two lines where a language needs them: half a word is no button. */}
                  <span className="line-clamp-2 min-w-0 text-left leading-tight whitespace-normal max-[359px]:w-full max-[359px]:text-center">
                    {line ? strings.update : strings.addToOrder}
                  </span>
                  <span
                    key={price * quantity}
                    className="animate-pop font-semibold tabular-nums motion-reduce:animate-none max-[359px]:hidden"
                  >
                    {formatDong(price * quantity, language)}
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
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * One group of choices: its name, its rule ("Choose up to 2"), whether it is required,
 * and the choices as rows a finger can hit. A group of one choice to make uses radio
 * buttons; any other uses check boxes, so a choice can be taken back.
 */
function ChoiceGroup({
  group,
  chosen,
  flagged,
  onToggle,
}: {
  group: MenuOptionGroup;
  chosen: string[];
  /** A required choice is missing and the guest tried to add the dish. */
  flagged: boolean;
  onToggle: (choiceId: string) => void;
}) {
  const { strings, language } = useGuest();
  const required = isRequired(group);
  const radio = group.min === 1 && group.max === 1;
  const taken = takenIn(group, chosen);
  const full = !radio && group.max > 1 && taken >= group.max;
  const met = taken >= group.min;
  const rule = groupRule(group);
  const ruleText =
    rule.kind === "exactly"
      ? fill(strings.chooseExactly, { n: rule.n })
      : rule.kind === "upTo"
        ? fill(strings.chooseUpTo, { n: rule.n })
        : fill(strings.chooseBetween, { min: rule.min, max: rule.max });
  const name = textIn(group.name, language);
  const headingId = `group-${group.id}-name`;

  return (
    <section
      id={`group-${group.id}`}
      aria-labelledby={headingId}
      className="scroll-mt-20"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={headingId} className="text-base leading-snug font-semibold">
            {name}
          </h3>
          <p
            className={cn(
              "mt-0.5 flex items-center gap-1.5 text-sm",
              flagged
                ? "font-medium text-destructive"
                : "text-muted-foreground",
            )}
          >
            {flagged ? (
              <AlertCircle aria-hidden className="size-4 shrink-0" />
            ) : null}
            {ruleText}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
            !required
              ? "bg-muted text-muted-foreground"
              : met
                ? "bg-status-good/15 text-foreground"
                : flagged
                  ? "bg-destructive text-white"
                  : "bg-foreground text-background",
          )}
        >
          {required && met ? (
            <Check aria-hidden className="size-3.5" strokeWidth={3} />
          ) : null}
          {required ? strings.required : strings.optional}
        </span>
      </div>
      <div
        role={radio ? "radiogroup" : "group"}
        aria-labelledby={headingId}
        aria-required={required || undefined}
        className={cn(
          "divide-y overflow-hidden rounded-2xl ring-1 transition-shadow",
          flagged ? "ring-2 ring-destructive" : "ring-border",
        )}
      >
        {group.choices.map((choice) => {
          const key = choiceKey(group.id, choice.id);
          const on = chosen.includes(key);
          const disabled = full && !on;
          return (
            <label
              key={choice.id}
              className={cn(
                "relative flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3 transition-colors select-none [-webkit-tap-highlight-color:transparent] has-[:focus-visible]:z-10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-inset",
                on ? "bg-primary/[0.08]" : "active:bg-accent/70",
                disabled && "cursor-not-allowed opacity-45",
              )}
            >
              <input
                type={radio ? "radio" : "checkbox"}
                name={`choice-${group.id}`}
                className="sr-only"
                checked={on}
                disabled={disabled}
                onChange={() => onToggle(choice.id)}
              />
              <span
                className={cn(
                  "min-w-0 flex-1 text-[0.975rem] leading-snug text-pretty",
                  on && "font-medium",
                )}
              >
                {textIn(choice.name, language)}
              </span>
              {choice.price > 0 ? (
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                  +{formatDong(choice.price, language)}
                </span>
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center border-2 transition-colors",
                  group.max === 1 ? "rounded-full" : "rounded-md",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-muted-foreground/40 bg-background",
                )}
              >
                {on ? (
                  group.max === 1 ? (
                    <span className="size-2.5 rounded-full bg-primary-foreground" />
                  ) : (
                    <Check className="size-4" strokeWidth={3} />
                  )
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
