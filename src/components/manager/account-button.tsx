"use client";

import { ChevronDown, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useRef } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { APPEARANCE_KEY, readAppearance } from "@/lib/appearance";
import { useStoredText } from "@/lib/stored";

const LOOKS = [
  { value: "light", label: "Sáng", icon: Sun },
  { value: "dark", label: "Tối", icon: Moon },
  { value: "system", label: "Theo máy", icon: Monitor },
];

/** "Nguyễn Minh Hiếu" → "MH": the given name comes last in Vietnamese. */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => [...word][0] ?? "")
    .join("")
    .toLocaleUpperCase("vi");
}

/** Round button with the person's initials; name and role beside it on a wide screen. */
export function AccountButton({
  name,
  role,
  signOut,
}: {
  name: string;
  role: string;
  signOut: () => Promise<void>;
}) {
  const [look, setLook] = useStoredText(APPEARANCE_KEY);
  // Outside the menu, which is gone by the time the form is sent.
  const form = useRef<HTMLFormElement>(null);
  return (
    <>
      <form ref={form} action={signOut} hidden />
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Tài khoản: ${name}, ${role}`}
          className="flex h-9 shrink-0 items-center gap-2 rounded-full outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:rounded-xl lg:px-1.5 pointer-coarse:h-10"
        >
          <span
            aria-hidden
            className="grid size-9 place-items-center rounded-full bg-primary text-xs font-semibold tracking-wide text-primary-foreground lg:size-7 lg:text-[0.625rem] pointer-coarse:size-10 pointer-coarse:lg:size-8"
          >
            {initialsOf(name)}
          </span>
          <span className="hidden max-w-40 text-left leading-tight lg:block">
            <span className="block truncate text-[0.8125rem] font-medium">
              {name}
            </span>
            <span className="block truncate text-[0.6875rem] text-muted-foreground">
              {role}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className="hidden size-3.5 text-muted-foreground lg:block"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="flex items-center gap-3 py-2">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
            >
              {initialsOf(name)}
            </span>
            <span className="min-w-0 text-sm">
              <span className="block truncate font-medium">{name}</span>
              <span className="block text-xs font-normal text-muted-foreground">
                {role}
              </span>
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            Giao diện
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            aria-label="Giao diện"
            value={readAppearance(look)}
            onValueChange={(value) => setLook(value === "light" ? null : value)}
          >
            {LOOKS.map(({ value, label, icon: Icon }) => (
              <DropdownMenuRadioItem key={value} value={value}>
                <Icon aria-hidden />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => form.current?.requestSubmit()}>
            <LogOut aria-hidden />
            Đăng xuất
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
