"use client";

import { MoreHorizontal } from "lucide-react";
import type { ReactNode } from "react";

import { Loading, Skeleton } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

/** Side sheet that holds a create / edit form. */
export function RecordSheet({
  open,
  onOpenChange,
  title,
  description,
  wide = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={
          wide ? "gap-0 sm:w-full sm:max-w-3xl" : "gap-0 sm:w-full sm:max-w-md"
        }
      >
        <SheetHeader className="border-b">
          <SheetTitle>{title}</SheetTitle>
          {description ? (
            <SheetDescription>{description}</SheetDescription>
          ) : null}
        </SheetHeader>
        {open ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain pt-4">
            {children}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** The sheet while its form is still being downloaded. */
export function RecordSheetLoading({ wide }: { wide?: boolean }) {
  return (
    <RecordSheet open onOpenChange={() => {}} title="Đang mở..." wide={wide}>
      <Loading className="space-y-4 px-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
      </Loading>
    </RecordSheet>
  );
}

export type RowAction = {
  label: string;
  onSelect: () => void;
  destructive?: boolean;
};

/** "⋯" menu with the actions of one table row. */
export function RowActions({
  label,
  actions,
}: {
  label: string;
  actions: RowAction[];
}) {
  if (actions.length === 0) return null;
  return (
    // Not modal: the menu closes before a sheet or dialog opens from it.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Thao tác: ${label}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map((action) => (
          <DropdownMenuItem
            key={action.label}
            variant={action.destructive ? "destructive" : "default"}
            onSelect={action.onSelect}
          >
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Polite confirmation shown above a table after a save or cancel. */
export function Notice({ message }: { message?: string }) {
  return (
    <p role="status" className="min-h-5 text-sm text-muted-foreground">
      {message}
    </p>
  );
}
