"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** The look of the arrows on both sides, links in the report and buttons on the overview. */
export const PERIOD_ARROW =
  "grid w-10 shrink-0 pressable place-items-center rounded-full outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 pointer-coarse:w-11 [&_svg]:size-4";

/**
 * A period between two arrows, as one control. A tap on the period opens every other choice
 * (`PeriodForm`).
 */
export function PeriodControl({
  name,
  note,
  title,
  showing,
  pending,
  open,
  onOpenChange,
  before,
  after,
  children,
  className,
}: {
  name: string;
  /** Under the name on a phone. */
  note?: ReactNode;
  /** Of the dialog. */
  title: string;
  /** "tháng 12/2026" */
  showing: string;
  /** True while another period is on its way from the server. */
  pending: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  before: ReactNode;
  after: ReactNode;
  /** In the dialog. */
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 rounded-full border border-input bg-card shadow-xs max-sm:flex-1 sm:h-9 print:hidden pointer-coarse:h-11",
        className,
      )}
    >
      {before}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger className="flex min-w-0 flex-1 flex-col items-center justify-center border-x border-input px-2 text-sm leading-tight outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-w-40 sm:px-3">
          <span className="flex max-w-full items-center gap-1 font-medium">
            <span aria-live="polite" className="truncate">
              {name}
            </span>
            {pending ? (
              <Loader2
                aria-hidden
                data-pending
                className="size-4 shrink-0 animate-spin text-muted-foreground"
              />
            ) : (
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
            )}
          </span>
          {note}
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>Đang xem {showing}.</DialogDescription>
          </DialogHeader>
          {/* Mounted on opening: starts again from the period on screen. */}
          {children}
        </DialogContent>
      </Dialog>
      {after}
    </div>
  );
}
