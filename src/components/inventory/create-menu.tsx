"use client";

import { Plus } from "lucide-react";

import { DOCUMENT_ICON, FLOATING_BUTTON } from "@/components/inventory/parts";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DOCUMENT_LABELS,
  DOCUMENT_TYPES,
  type StockDocumentType,
} from "@/lib/inventory/types";
import { cn } from "@/lib/utils";

const HINT: Record<StockDocumentType, string> = {
  receipt: "Chụp hóa đơn hoặc nhập tay",
  issue: "Sử dụng, hư hỏng, hết hạn",
  transfer: "Giữa hai kho",
  count: "So số đếm với sổ",
};

/** "Lập phiếu": on a phone a round button in reach of the thumb. */
export function CreateMenu({
  onCreate,
  onLoad,
  className,
}: {
  onCreate: (type: StockDocumentType) => void;
  /** The button is pointed at: the form will be needed soon. */
  onLoad: () => void;
  className?: string;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          className={cn(FLOATING_BUTTON, className)}
          onMouseEnter={onLoad}
          onFocus={onLoad}
        >
          <Plus aria-hidden />
          Lập phiếu
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {DOCUMENT_TYPES.map((type) => {
          const Icon = DOCUMENT_ICON[type];
          return (
            <DropdownMenuItem
              key={type}
              className="gap-3 pointer-coarse:min-h-13"
              onSelect={() => onCreate(type)}
            >
              <Icon aria-hidden />
              <span>
                <span className="block font-medium">
                  {DOCUMENT_LABELS[type].create}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {HINT[type]}
                </span>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
