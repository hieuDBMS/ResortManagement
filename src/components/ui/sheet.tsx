"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { XIcon } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";

import { leaving } from "@/components/ui/leave";
import { pullDown } from "@/components/ui/swipe";

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn("fixed inset-0 z-50 bg-brand-ink/35", className)}
      {...props}
      ref={leaving}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  closeLabel = "Đóng",
  still = false,
  onEscapeKeyDown,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
  /** What a screen reader says for the cross: the guest's menu has other languages. */
  closeLabel?: string;
  /** Appear without moving: it replaces a sheet that is already open. */
  still?: boolean;
}) {
  return (
    <SheetPortal>
      <SheetOverlay data-still={still || undefined} />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        data-side={side}
        data-still={still || undefined}
        className={cn(
          "fixed z-50 flex flex-col gap-4 outline-none",
          // Glass where it only covers a part; a form that fills the screen is solid.
          side === "bottom" ? "pane" : "bg-background shadow-float",
          // The whole screen of a phone; a panel with a rim of page around it elsewhere.
          side === "right" &&
            "inset-y-0 right-0 h-dvh w-full overflow-hidden sm:inset-y-2 sm:right-2 sm:h-[calc(100dvh-1rem)] sm:w-3/4 sm:max-w-sm sm:rounded-3xl sm:border",
          side === "left" &&
            "inset-y-0 left-0 h-dvh w-3/4 border-r sm:max-w-sm",
          side === "top" && "inset-x-0 top-0 h-auto border-b",
          side === "bottom" && "inset-x-0 bottom-0 h-auto",
          className,
        )}
        onEscapeKeyDown={(event) => {
          // Open suggestions close first; the sheet hears of the key before they do.
          if (
            document.activeElement?.matches(
              '[role="combobox"][aria-expanded="true"]',
            )
          ) {
            event.preventDefault();
          }
          onEscapeKeyDown?.(event);
        }}
        {...props}
        ref={leaving}
      >
        {children}
        {showCloseButton && side === "bottom" ? (
          <div aria-hidden onPointerDown={pullDown} className="sheet-grip" />
        ) : null}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-sheet-close
            className="absolute top-2 right-2 z-20 flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none"
          >
            <XIcon className="size-5" />
            <span className="sr-only">{closeLabel}</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4 pr-14", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-base font-semibold text-foreground", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
