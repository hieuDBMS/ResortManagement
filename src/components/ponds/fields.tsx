"use client";

import type { ComponentProps, ReactNode } from "react";

import { CHIP } from "@/components/finance/list-parts";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Small parts of the forms of a pond, filled in at the water with one thumb. */

/** A number with decimals and its unit. The form checks and rounds it (`readNumber`). */
export function NumberInput({
  unit,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { unit?: string }) {
  return (
    <div className="relative">
      <Input
        inputMode="decimal"
        autoComplete="off"
        maxLength={14}
        className={cn(
          "text-right tabular-nums",
          unit && (unit.length > 2 ? "pr-13" : "pr-10"),
          className,
        )}
        {...props}
      />
      {unit ? (
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
        >
          {unit}
        </span>
      ) : null}
    </div>
  );
}

/** Offers that fill a field, or filter a list, with one tap. */
export function Offers<T extends string>({
  label,
  options,
  value,
  onPick,
  className,
}: {
  label: string;
  options: { value: T; label: string }[];
  value?: string;
  onPick: (value: T) => void;
  className?: string;
}) {
  if (options.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onPick(option.value)}
          className={cn(
            CHIP,
            "aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-accent-foreground aria-pressed:shadow-none pointer-coarse:h-10",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Names used before, offered while typing. */
export const Names = ({ id, names }: { id: string; names: string[] }) => (
  <datalist id={id}>
    {names.map((name) => (
      <option key={name} value={name} />
    ))}
  </datalist>
);

/** The words under a field: what is good, or what was worked out. */
export const Hint = ({
  id,
  children,
  className,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) => (
  <p id={id} className={cn("text-xs text-muted-foreground", className)}>
    {children}
  </p>
);
