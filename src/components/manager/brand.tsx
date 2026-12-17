import { Palmtree } from "lucide-react";

export function Brand() {
  return (
    <span className="flex items-center gap-2">
      <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Palmtree className="size-4" aria-hidden />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-sm font-semibold">ResortManagement</span>
        <span className="text-xs font-normal text-muted-foreground">
          Bảng quản lý
        </span>
      </span>
    </span>
  );
}
