import { Palmtree } from "lucide-react";

import { FestiveBrand } from "@/festive/components/festive-parts";
import { cn } from "@/lib/utils";

/** `compact` leaves the words out on a phone. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="relative flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Palmtree className="size-4" aria-hidden />
        <FestiveBrand />
      </span>
      <span
        className={cn(
          "flex flex-col leading-tight",
          compact && "max-sm:sr-only",
        )}
      >
        <span className="text-sm font-semibold">ResortManagement</span>
        <span className="text-xs font-normal text-muted-foreground">
          Bảng quản lý
        </span>
      </span>
    </span>
  );
}
