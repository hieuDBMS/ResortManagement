"use client";

import { XIcon } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { pullDown } from "@/components/ui/swipe";
import { cn } from "@/lib/utils";

const STOPS =
  'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]';

/**
 * A sheet at the bottom of a phone that is on the page before it is opened (FR-M10): opening it
 * only slides a finished layer up, so it follows the finger at once, also while it is still on
 * its way. For the one that is opened all day; it holds nothing that could be lost, so it
 * stays after it is closed. Every other sheet is a <Sheet>, built when it opens.
 */
export function ReadySheet({
  open,
  onClose,
  title,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const all = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  // Whoever opened it gets the focus back, unless it went elsewhere by itself.
  useEffect(() => {
    const node = sheet.current;
    if (!open || !node) return;
    const before = document.activeElement;
    node.focus({ preventScroll: true });
    return () => {
      const { activeElement } = document;
      if (activeElement !== document.body && !node.contains(activeElement)) {
        return;
      }
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [open]);

  // Where a finger left it: from there it goes on its way.
  useLayoutEffect(() => {
    if (sheet.current) sheet.current.style.transform = "";
  }, [open]);

  // The page behind it stays where it is; only the sheet's own list scrolls.
  useEffect(() => {
    const node = all.current;
    if (!open || !node) return;
    const hold = (event: Event) => {
      const list =
        event.target instanceof Element
          ? event.target.closest("[data-sheet-list]")
          : null;
      if (list && list.scrollHeight > list.clientHeight) return;
      if ("touches" in event && (event as TouchEvent).touches.length > 1)
        return;
      event.preventDefault();
    };
    node.addEventListener("touchmove", hold, { passive: false });
    node.addEventListener("wheel", hold, { passive: false });
    return () => {
      node.removeEventListener("touchmove", hold);
      node.removeEventListener("wheel", hold);
    };
  }, [open]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // A menu inside of it has closed itself with the same key.
    if (event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(STOPS)];
    const at = document.activeElement;
    const leaves = event.shiftKey
      ? at === stops[0] || at === event.currentTarget
      : at === stops.at(-1);
    if (!leaves) return;
    event.preventDefault();
    stops.at(event.shiftKey ? -1 : 0)?.focus();
  }

  const state = open ? "open" : "closed";
  return createPortal(
    <div ref={all} className="print:hidden">
      <div
        aria-hidden
        data-slot="ready-sheet-shade"
        data-state={state}
        onClick={onClose}
        className="fixed inset-0 z-50 touch-none bg-brand-ink/35"
      />
      <div
        ref={sheet}
        // Not one while it is closed: others ask the page whether a dialog is open.
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-label={title}
        tabIndex={-1}
        data-slot="ready-sheet"
        data-state={state}
        onKeyDown={onKeyDown}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-3xl pane outline-none",
          className,
        )}
      >
        <h2
          aria-hidden
          className="p-4 pr-14 font-display text-lg font-semibold"
        >
          {title}
        </h2>
        <div
          data-sheet-list
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          {children}
        </div>
        <div aria-hidden onPointerDown={pullDown} className="sheet-grip" />
        <button
          type="button"
          data-sheet-close
          onClick={onClose}
          className="absolute top-2 right-2 z-20 flex size-11 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <XIcon className="size-5" />
          <span className="sr-only">Đóng</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
