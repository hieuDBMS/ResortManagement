"use client";

import { Monitor, Moon, PanelLeft, Sun } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import {
  APPEARANCE_KEY,
  SIDEBAR_KEY,
  applyAppearance,
  readAppearance,
  type Appearance,
} from "@/lib/appearance";
import { readStored, useStoredText } from "@/lib/stored";
import { cn } from "@/lib/utils";

const CHOICES: Array<{ value: Appearance; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Sáng", icon: Sun },
  { value: "dark", label: "Tối", icon: Moon },
  { value: "system", label: "Theo máy", icon: Monitor },
];

/** Once per page: follows the choice, also of another tab, and the phone's own switch. */
export function AppearanceSync() {
  const [choice] = useStoredText(APPEARANCE_KEY);
  const [sidebar] = useStoredText(SIDEBAR_KEY);

  useEffect(() => {
    const system = window.matchMedia?.("(prefers-color-scheme: dark)");
    // Read again: while the page starts, `choice` is not known yet.
    const apply = () =>
      applyAppearance(
        readAppearance(readStored(APPEARANCE_KEY)),
        system?.matches ?? false,
      );
    apply();
    system?.addEventListener("change", apply);
    return () => system?.removeEventListener("change", apply);
  }, [choice]);

  useEffect(() => {
    const rail = readStored(SIDEBAR_KEY) === "rail";
    if (rail) document.documentElement.setAttribute("data-sidebar", "rail");
    else document.documentElement.removeAttribute("data-sidebar");
  }, [sidebar]);

  return null;
}

/** Light, dark, or as the phone or computer has it. */
export function AppearancePicker({ className }: { className?: string }) {
  const [stored, setStored] = useStoredText(APPEARANCE_KEY);
  const current = readAppearance(stored);
  return (
    <div
      role="radiogroup"
      aria-label="Giao diện"
      className={cn(
        "grid grid-cols-3 gap-1 rounded-xl bg-muted p-1",
        className,
      )}
    >
      {CHOICES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={current === value}
          onClick={() => setStored(value === "light" ? null : value)}
          className="flex h-8 items-center justify-center gap-1.5 rounded-lg px-1 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-sm pointer-coarse:h-10"
        >
          <Icon aria-hidden className="size-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}

/** Folds the menu of a wide screen to its icons, for more room for the figures. */
export function SidebarToggle() {
  const [stored, setStored] = useStoredText(SIDEBAR_KEY);
  const folded = stored === "rail";
  const label = folded ? "Mở rộng menu" : "Thu gọn menu";
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="-ml-2 text-muted-foreground max-lg:hidden"
      aria-pressed={folded}
      aria-label={label}
      title={label}
      onClick={() => setStored(folded ? null : "rail")}
    >
      <PanelLeft aria-hidden />
    </Button>
  );
}
