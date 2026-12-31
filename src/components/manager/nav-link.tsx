"use client";

import { Loader2, type LucideIcon } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useEffect, useState, type ComponentProps } from "react";

import { savesData } from "@/lib/connection";
import { noteLoading } from "@/lib/freshness";
import { cn } from "@/lib/utils";

const DATA_DELAY_MS = 800;

/** What a link loads before anybody points at it. */
export type Preload =
  /** The screen's static frame. */
  | "frame"
  /** Also its data: only for screens opened all day whose reads are small. */
  | "data";

/**
 * A link to a console screen. Pointing at it (or touching, or focusing) starts
 * loading the screen with its data, so most screens are ready when the click
 * lands. Loading more than that ahead uses up the free plan's CPU time (ADR
 * 0013), so a link does it only with `preload`. "data" waits until this screen
 * has had a moment to load its own data, and is skipped when the connection is
 * slow or the browser is saving data.
 */
export function NavLink({
  preload,
  onMouseEnter,
  onMouseLeave,
  onTouchStart,
  onFocus,
  ...rest
}: Omit<ComponentProps<typeof Link>, "prefetch"> & { preload?: Preload }) {
  const [likely, setLikely] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (preload !== "data" || savesData()) return;
    const timer = setTimeout(() => setSettled(true), DATA_DELAY_MS);
    return () => clearTimeout(timer);
  }, [preload]);
  const withData = likely || (preload === "data" && settled);
  const { href } = rest;
  useEffect(() => {
    if (withData && typeof href === "string") noteLoading(href);
  }, [withData, href]);
  return (
    <Link
      {...rest}
      prefetch={withData ? true : preload ? "auto" : false}
      onMouseEnter={(event) => {
        setLikely(true);
        onMouseEnter?.(event);
      }}
      // Next.js loads a link again whenever its copy is out of date: stop that
      // for a link that was only passed over.
      onMouseLeave={(event) => {
        setLikely(false);
        onMouseLeave?.(event);
      }}
      onTouchStart={(event) => {
        setLikely(true);
        onTouchStart?.(event);
      }}
      onFocus={(event) => {
        setLikely(true);
        onFocus?.(event);
      }}
    />
  );
}

/** Put inside a link: a spinner while that link's page is on its way. */
export function NavPending({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <Loader2
      aria-hidden
      data-pending={pending || undefined}
      className={cn(
        // Always takes its space, and waits a moment so fast pages never flash it.
        "size-3.5 shrink-0 opacity-0",
        pending && "animate-spin opacity-100 transition-opacity delay-150",
        className,
      )}
    />
  );
}

/** The icon of an icon-only link; turns into a spinner while its page loads. */
export function NavIcon({ icon: Icon }: { icon: LucideIcon }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className="grid place-items-center *:col-start-1 *:row-start-1"
    >
      <Icon
        className={cn(pending && "opacity-0 transition-opacity delay-150")}
      />
      <NavPending />
    </span>
  );
}
