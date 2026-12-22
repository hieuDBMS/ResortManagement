"use client";

import {
  BedDouble,
  Minus,
  Plus,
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

export function TagList({
  tags,
  className,
}: {
  tags: MenuTag[];
  className?: string;
}) {
  const { strings } = useGuest();
  if (tags.length === 0) return null;
  return (
    <span className={cn("flex flex-wrap gap-1", className)}>
      {tags.map((tag) => (
        <span
          key={tag}
          className={cn(
            "rounded-full px-2 py-0.5 text-[0.7rem] leading-4 font-medium",
            tag === "signature"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {strings[`tag_${tag}`]}
        </span>
      ))}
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
export function OrderProgress({ status }: { status: OrderStatus }) {
  if (status === "cancelled") return null;
  const done = STEPS_DONE[status];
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
