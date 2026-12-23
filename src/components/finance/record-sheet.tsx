"use client";

import { MoreHorizontal } from "lucide-react";
import { createContext, useContext, type ReactNode } from "react";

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
import { cn } from "@/lib/utils";

/** True for a sheet that takes the place of RecordSheetLoading. */
export const SheetAlreadyOpen = createContext(false);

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
  const alreadyOpen = useContext(SheetAlreadyOpen);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        still={alreadyOpen}
        onOpenAutoFocus={(event) => {
          // A field that takes the focus by itself can bring up the keyboard.
          if (!window.matchMedia?.("(pointer: coarse)").matches) return;
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        className={cn(
          "gap-0 sm:w-[calc(100%-1rem)]",
          wide ? "sm:max-w-3xl" : "sm:max-w-md",
        )}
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
export function RecordSheetLoading({
  wide,
  failed,
  onRetry,
  onClose,
}: {
  wide?: boolean;
  failed: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={failed ? "Chưa mở được biểu mẫu" : "Đang mở..."}
      wide={wide}
    >
      {failed ? (
        <div role="alert" className="space-y-3 px-4 text-sm">
          <p>Không tải được biểu mẫu. Hãy kiểm tra mạng rồi thử lại.</p>
          <Button onClick={onRetry}>Thử lại</Button>
        </div>
      ) : (
        <Loading className="space-y-4 px-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </Loading>
      )}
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

/**
 * Polite confirmation shown above a table after a save or cancel. It takes no
 * room while there is nothing to say; always rendered, so that it is read out.
 */
export function Notice({ message }: { message?: string }) {
  return (
    <p
      role="status"
      className="rounded-xl bg-accent px-3 py-2 text-sm text-accent-foreground empty:sr-only print:hidden"
    >
      {message}
    </p>
  );
}
