"use client";

import {
  BedDouble,
  ChefHat,
  Fish,
  Flame,
  Leaf,
  type LucideIcon,
  Minus,
  Nut,
  Plus,
  Sprout,
  Trash2,
  Utensils,
  UtensilsCrossed,
} from "lucide-react";
import { createContext, useContext } from "react";

import { toneDotClass } from "@/components/manager/status-badge";
import type { Tone } from "@/lib/domain";
import type { CurrencyCode } from "@/lib/exchange/rates";
import { fill, type MenuStrings } from "@/lib/menu/i18n";
import { menuImageSrcSet, menuImageUrl } from "@/lib/menu/images";
import { textIn, type LanguageCode } from "@/lib/menu/languages";
import { approximate, formatDong } from "@/lib/menu/money";
import type {
  GuestPlace,
  LineOption,
  MenuItem,
  MenuTag,
  OrderStatus,
} from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/** What every part of the guest's menu needs: the words and the money. */
export type GuestContextValue = {
  strings: MenuStrings;
  language: LanguageCode;
  currency: CurrencyCode | null;
  /** VND for one unit of `currency`. */
  rate: number | null;
};

export const GuestContext = createContext<GuestContextValue | null>(null);

export function useGuest(): GuestContextValue {
  const value = useContext(GuestContext);
  if (!value) throw new Error("useGuest outside GuestContext");
  return value;
}

/**
 * The guest's own sheets (the cart, a sent order): the menu's ivory, on which the white cards
 * show, a part that scrolls, and the total with the button at the foot. On a phone on its
 * side, or with the keyboard open there, the whole sheet scrolls and only the foot stays:
 * between a head and a foot that both stay, a slit would be left.
 */
export const GUEST_SHEET =
  "mx-auto max-h-[92dvh] gap-0 rounded-t-[1.75rem] bg-background sm:max-w-lg short:scroll-pb-20 short:overflow-y-auto short:overscroll-contain";
export const GUEST_SHEET_BODY =
  // A hair of room at the top: a card's edge lies outside it and was cut off.
  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-4 short:flex-none short:overflow-visible";
export const GUEST_SHEET_FOOT =
  "space-y-3 border-t bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] short:sticky short:bottom-0 short:z-10 short:py-2";
/** The total over the button, or beside it where the screen is low. */
export const GUEST_SHEET_ACTION =
  "space-y-3 short:flex short:items-center short:gap-4 short:space-y-0 short:*:min-w-0 short:*:flex-1";

/** "65.000 ₫" and under it "≈ US$2.52" in the guest's money. */
export function Price({
  vnd,
  className,
  inline = false,
}: {
  vnd: number;
  className?: string;
  inline?: boolean;
}) {
  const { language, currency, rate } = useGuest();
  const other = currency ? approximate(vnd, rate, currency, language) : null;
  return (
    <span
      className={cn(
        "tabular-nums",
        inline
          ? "inline-flex flex-wrap items-baseline gap-x-1.5"
          : "flex flex-col",
        className,
      )}
    >
      <span className="font-semibold">{formatDong(vnd, language)}</span>
      {other ? (
        <span className="text-xs font-normal text-muted-foreground">
          {other}
        </span>
      ) : null}
    </span>
  );
}

/** The dish's picture at its 4:3 size, or a quiet placeholder of the same size. */
export function DishImage({
  item,
  sizes,
  priority = false,
  large = false,
  className,
}: {
  item: MenuItem;
  sizes: string;
  priority?: boolean;
  /** The open dish: the sharp sizes. */
  large?: boolean;
  className?: string;
}) {
  const { language } = useGuest();
  return (
    <span
      className={cn(
        "relative block aspect-[4/3] overflow-hidden bg-muted",
        className,
      )}
    >
      {item.image_path ? (
        // Two ready sizes from Storage: no image work on the server (NFR-12).
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={menuImageUrl(item.image_path, large ? 800 : 400)}
          srcSet={menuImageSrcSet(item.image_path, large)}
          sizes={sizes}
          alt={textIn(item.name, language)}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className={cn(
            "absolute inset-0 size-full object-cover",
            !item.is_available && "grayscale",
          )}
        />
      ) : (
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,color-mix(in_oklch,var(--brand-sun)_25%,transparent),transparent_60%)] text-muted-foreground/50"
        >
          <UtensilsCrossed className="size-8" />
        </span>
      )}
    </span>
  );
}

const TAG_ICON: Record<MenuTag, LucideIcon> = {
  signature: ChefHat,
  spicy: Flame,
  vegetarian: Leaf,
  vegan: Sprout,
  seafood: Fish,
  nuts: Nut,
};

/** The marks of a dish: a small sign and always the word. */
export function TagList({
  tags,
  size = "sm",
  className,
}: {
  tags: MenuTag[];
  /** "md" in the open dish. */
  size?: "sm" | "md";
  className?: string;
}) {
  const { strings } = useGuest();
  if (tags.length === 0) return null;
  return (
    <span
      className={cn(
        "flex flex-wrap gap-1",
        size === "md" && "gap-1.5",
        className,
      )}
    >
      {tags.map((tag) => {
        const Icon = TAG_ICON[tag];
        return (
          <span
            key={tag}
            className={cn(
              "inline-flex items-center gap-1 rounded-full font-medium",
              size === "md"
                ? "px-2.5 py-1 text-xs"
                : "px-2 py-0.5 text-[0.7rem] leading-4",
              tag === "signature"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-foreground/70",
            )}
          >
            <Icon
              aria-hidden
              className={size === "md" ? "size-3.5" : "size-3"}
            />
            {strings[`tag_${tag}`]}
          </span>
        );
      })}
    </span>
  );
}

/**
 * What was asked of a plate, under its name: the choices ("Large · No onion"), what a
 * choice adds to the price, the requests of the first menu, and the note.
 */
export function LineDetails({
  choices,
  options = [],
  note,
  className,
}: {
  choices: { name: string; price: number }[];
  options?: LineOption[];
  note?: string | null;
  className?: string;
}) {
  const { strings, language } = useGuest();
  const words = [
    ...choices.map((choice) =>
      choice.price > 0
        ? `${choice.name} (+${formatDong(choice.price, language)})`
        : choice.name,
    ),
    ...options.map((option) => strings[`option_${option}`]),
  ];
  if (words.length === 0 && !note) return null;
  return (
    <span
      className={cn(
        "flex flex-col gap-0.5 text-sm text-muted-foreground",
        className,
      )}
    >
      {words.length > 0 ? (
        <span className="text-pretty">{words.join(" · ")}</span>
      ) : null}
      {note ? <span className="break-words italic">“{note}”</span> : null}
    </span>
  );
}

/**
 * − 2 + in one pill, with buttons large enough for a finger. With `removable`, the
 * last plate shows a bin instead of −: one more tap takes the line away.
 */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 20,
  label,
  size = "md",
  removable = false,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  size?: "md" | "lg";
  removable?: boolean;
}) {
  const { strings } = useGuest();
  const button = cn(
    "flex items-center justify-center rounded-full transition-[transform,background-color] outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring active:scale-90 disabled:opacity-35 pointer-fine:hover:bg-background",
    size === "lg" ? "size-11" : "size-9 pointer-coarse:size-11",
  );
  const bin = removable && value === 1;
  return (
    <span
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 items-center rounded-full bg-muted p-0.5"
    >
      <button
        type="button"
        className={cn(button, bin && "text-destructive")}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label={bin ? strings.remove : strings.less}
      >
        {bin ? (
          <Trash2 className="size-4" aria-hidden />
        ) : (
          <Minus className="size-4" strokeWidth={2.5} aria-hidden />
        )}
      </button>
      <span
        aria-live="polite"
        className="min-w-7 text-center text-base font-semibold tabular-nums"
      >
        {value}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={strings.more}
      >
        <Plus className="size-4" strokeWidth={2.5} aria-hidden />
      </button>
    </span>
  );
}

/** "Bàn 1" or "Phòng 204" with its sign: where the order goes. */
export function PlaceChip({
  place,
  className,
}: {
  place: GuestPlace;
  className?: string;
}) {
  const { strings } = useGuest();
  const Icon = place.kind === "room" ? BedDouble : Utensils;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground",
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {fill(strings[place.kind], { label: place.label })}
    </span>
  );
}

const STATUS_TONE: Record<OrderStatus, Tone> = {
  new: "warning",
  printed: "info",
  done: "good",
  cancelled: "neutral",
};

/** What became of an order, as a dot and words. */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { strings } = useGuest();
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          toneDotClass(STATUS_TONE[status]),
          (status === "new" || status === "printed") &&
            "motion-safe:animate-pulse",
        )}
      />
      {strings[`status_${status}`]}
    </span>
  );
}

/** How far an order has come: received, being prepared, served. */
const STEPS_DONE: Record<OrderStatus, number> = {
  new: 1,
  printed: 2,
  done: 3,
  cancelled: 0,
};

/**
 * Three bars that fill as the kitchen works, as a delivery app shows it. Decoration
 * only: the badge beside it says the same in words.
 */
export function OrderProgress({
  status,
  labelled = false,
}: {
  status: OrderStatus;
  /** The name of each step under its bar, in the open order. */
  labelled?: boolean;
}) {
  const { strings } = useGuest();
  if (status === "cancelled") return null;
  const done = STEPS_DONE[status];
  if (labelled) {
    const steps = ["new", "printed", "done"] as const;
    return (
      <ol aria-hidden className="grid grid-cols-3 gap-1.5">
        {steps.map((step, i) => (
          <li key={step} className="space-y-1.5">
            <span
              className={cn(
                "block h-1.5 rounded-full",
                i < done ? "bg-primary" : "bg-muted",
                i + 1 === done && done < 3 && "motion-safe:animate-pulse",
              )}
            />
            <span
              className={cn(
                "block text-xs leading-tight",
                i < done
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {strings[`status_${step}`]}
            </span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <span aria-hidden className="flex gap-1">
      {[1, 2, 3].map((step) => (
        <span
          key={step}
          className={cn(
            "h-1.5 flex-1 rounded-full",
            step <= done ? "bg-primary" : "bg-muted",
            step === done && done < 3 && "motion-safe:animate-pulse",
          )}
        />
      ))}
    </span>
  );
}
