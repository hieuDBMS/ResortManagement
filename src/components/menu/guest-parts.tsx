"use client";

import { Minus, Plus, UtensilsCrossed } from "lucide-react";
import { createContext, useContext } from "react";

import { toneDotClass } from "@/components/manager/status-badge";
import type { Tone } from "@/lib/domain";
import type { CurrencyCode } from "@/lib/exchange/rates";
import type { MenuStrings } from "@/lib/menu/i18n";
import { menuImageSrcSet, menuImageUrl } from "@/lib/menu/images";
import { textIn, type LanguageCode } from "@/lib/menu/languages";
import { approximate, formatDong } from "@/lib/menu/money";
import type { MenuItem, MenuTag, OrderStatus } from "@/lib/menu/types";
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
            "rounded-full border px-2 py-0.5 text-[0.7rem] leading-4 font-medium",
            tag === "signature"
              ? "border-transparent bg-primary text-primary-foreground"
              : "bg-background text-muted-foreground",
          )}
        >
          {strings[`tag_${tag}`]}
        </span>
      ))}
    </span>
  );
}

/** − 2 + with buttons large enough for a finger. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 20,
  label,
  size = "md",
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  size?: "md" | "lg";
}) {
  const { strings } = useGuest();
  const button = cn(
    "flex items-center justify-center rounded-full border bg-background transition-colors hover:bg-accent disabled:opacity-40",
    size === "lg" ? "size-11" : "size-9 pointer-coarse:size-11",
  );
  return (
    <span
      role="group"
      aria-label={label}
      className="inline-flex items-center gap-1"
    >
      <button
        type="button"
        className={button}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label={strings.less}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <span
        aria-live="polite"
        className="min-w-8 text-center text-base font-semibold tabular-nums"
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
        <Plus className="size-4" aria-hidden />
      </button>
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
    <span className="inline-flex items-center gap-1.5 text-sm">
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
