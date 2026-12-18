"use client";

import { Loader2, type LucideIcon } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useEffect, useState, type ComponentProps } from "react";

import { savesData } from "@/lib/connection";
import { cn } from "@/lib/utils";

const EAGER_DELAY_MS = 800;

/**
 * A link to a console screen. Every visible link loads the screen's static
 * frame ahead; pointing at (or touching, or focusing) this one also starts
 * loading its data, so most screens are ready when the click lands. Loading
 * the data of every link in the sidebar up front would cost far more queries;
 * `eager` does it for the few screens people open all day, once this screen
 * has had a moment to load its own data, unless the connection is slow or
 * the browser is saving data.
 */
export function NavLink({
  eager = false,
  onMouseEnter,
  onTouchStart,
  onFocus,
  ...rest
}: Omit<ComponentProps<typeof Link>, "prefetch"> & { eager?: boolean }) {
  const [likely, setLikely] = useState(false);
  useEffect(() => {
    if (!eager || savesData()) return;
    const timer = setTimeout(() => setLikely(true), EAGER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [eager]);
  return (
    <Link
      {...rest}
      prefetch={likely ? true : "auto"}
      onMouseEnter={(event) => {
        setLikely(true);
        onMouseEnter?.(event);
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
