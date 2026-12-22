import { FestiveBrand } from "@/festive/components/festive-parts";
import { cn } from "@/lib/utils";

/** The resort's name, everywhere it is written out. */
export const RESORT_NAME = "Retreat Tây Ninh";

/**
 * The logo: núi Bà Đen in the morning sun behind a sugar palm (thốt nốt), the
 * tree of Tây Ninh. Drawn with the theme's colours, so a holiday theme that
 * turns the header dark turns the logo with it. `src/app/icon.svg` is the same
 * picture with fixed colours.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative flex size-9 shrink-0 rounded-[30%] bg-primary shadow-[inset_0_-1px_0_rgb(0_0_0/0.12)]",
        className,
      )}
    >
      <span className="absolute inset-0 overflow-hidden rounded-[inherit]">
        <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
          <circle cx="32" cy="15.5" r="5.5" className="fill-brand-sun" />
          {/* Núi Bà Đen with its two shoulders. */}
          <path
            d="M-1 41C6 39 10 33 14 28.5 16 26.5 17.5 24 19.5 21.5 21.4 19.1 23.6 19 25.5 21.4 29.5 26.6 33 30.5 37.5 33 41 35 45 36 49 36.5V49H-1Z"
            className="fill-primary-foreground"
            opacity="0.94"
          />
          <path
            d="M-1 44C12 40.5 30 40 49 42.5V49H-1Z"
            className="fill-primary"
            opacity="0.28"
          />
          {/* The sugar palm: a thin trunk and a round crown of fan leaves. */}
          <g
            className="stroke-primary"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M14.6 46C14.9 40 14.6 34.5 13.9 29.5" strokeWidth="2" />
            <path
              d="M13.9 29 8 27.4M13.9 29 8.9 23.6M13.9 29 12.6 22M13.9 29 16.4 22.3M13.9 29 19.2 24.6M13.9 29 19.9 28.6M13.9 29 9 31.4M13.9 29 18.6 32"
              strokeWidth="1.9"
            />
          </g>
        </svg>
      </span>
      <FestiveBrand />
    </span>
  );
}

/** `compact` leaves the words out on a phone. */
export function Brand({
  compact = false,
  size = "md",
}: {
  compact?: boolean;
  size?: "md" | "lg";
}) {
  const large = size === "lg";
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark className={large ? "size-12" : undefined} />
      <span
        className={cn(
          "flex flex-col leading-none",
          compact && "max-sm:sr-only",
        )}
      >
        <span
          className={cn(
            "font-display font-semibold tracking-tight",
            large ? "text-2xl" : "text-lg",
          )}
        >
          Retreat
        </span>
        <span
          className={cn(
            "mt-1 font-medium tracking-[0.22em] text-muted-foreground uppercase",
            large ? "text-xs" : "text-[0.625rem]",
          )}
        >
          Tây Ninh
        </span>
      </span>
    </span>
  );
}
