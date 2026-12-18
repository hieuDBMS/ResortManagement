"use client";

import { Loader2 } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useState, type ComponentProps } from "react";

import { cn } from "@/lib/utils";

/**
 * A link to a console screen. Every visible link loads the screen's static
 * frame ahead; pointing at (or touching, or focusing) this one also starts
 * loading its data, so most screens are ready when the click lands. Loading
 * the data of every link in the sidebar up front would cost far more queries.
 */
export function NavLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const { onMouseEnter, onTouchStart, onFocus, ...rest } = props;
  const [likely, setLikely] = useState(false);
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
