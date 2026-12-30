"use client";

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";

/** Search box above a list. */
export function SearchInput({
  label,
  placeholder,
  value,
  onValueChange,
}: {
  /** Accessible name, e.g. "Tìm khoản thu". */
  label: string;
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <div className="relative flex-1">
      <Search
        aria-hidden
        className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className="rounded-full pl-9"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
    </div>
  );
}
