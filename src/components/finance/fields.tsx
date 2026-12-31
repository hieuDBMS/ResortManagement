"use client";

import { useState, type ComponentProps, type ReactNode } from "react";

import { useSlow } from "@/components/manager/use-slow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SELECT_CLASS } from "@/components/staff-fields";
import { formatVND, groupDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export { errorProps, Field } from "@/components/staff-fields";

/** A native drop-down styled like the other inputs (works without JavaScript). */
type SelectOption = { value: string; label: string; group?: string };

export function NativeSelect({
  options,
  placeholder,
  className,
  ...props
}: Omit<ComponentProps<"select">, "children"> & {
  /** Those of one `group` stand under its name; they follow one another. */
  options: SelectOption[];
  placeholder?: string;
}) {
  const groups = [...new Set(options.map(({ group }) => group))];
  return (
    <select className={cn(SELECT_CLASS, className)} {...props}>
      {placeholder ? <option value="">{placeholder}</option> : null}
      {groups.map((group) => {
        const own = options
          .filter((option) => option.group === group)
          .map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ));
        return group ? (
          <optgroup key={group} label={group}>
            {own}
          </optgroup>
        ) : (
          own
        );
      })}
    </select>
  );
}

/**
 * VND amount with thousands separators while typing ("1.250.000"). The form
 * submits the digits only, under `name`; without a name it submits nothing.
 */
export function MoneyInput({
  name,
  defaultValue,
  value,
  onValueChange,
  className,
  ...props
}: Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type"
> & {
  name?: string;
  defaultValue?: number | null;
  /** Controlled value in VND; leave out for an uncontrolled field. */
  value?: number | null;
  onValueChange?: (value: number | null) => void;
}) {
  const [own, setOwn] = useState(defaultValue ? String(defaultValue) : "");
  const digits =
    value !== undefined ? (value === null ? "" : String(value)) : own;

  return (
    <div className="relative">
      <Input
        {...props}
        inputMode="numeric"
        autoComplete="off"
        className={cn("pr-8 text-right tabular-nums", className)}
        value={groupDigits(digits)}
        onChange={(event) => {
          const next = event.target.value
            .replace(/\D/g, "")
            .replace(/^0+(?=\d)/, "");
          setOwn(next);
          onValueChange?.(next ? Number(next) : null);
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
      >
        ₫
      </span>
      {name ? <input type="hidden" name={name} value={digits} /> : null}
    </div>
  );
}

const showPrice = (value: number | null) =>
  value === null
    ? ""
    : value.toLocaleString("vi-VN", { maximumFractionDigits: 2 });

/** "31.666,67" → 31666.67; dots group thousands, a comma starts decimals. */
function readPrice(text: string) {
  const [whole, ...rest] = text.replace(/[^\d,]/g, "").split(",");
  const digits = whole.replace(/^0+(?=\d)/, "");
  const decimals = rest.join("").slice(0, 2);
  return {
    text: groupDigits(digits) + (rest.length > 0 ? `,${decimals}` : ""),
    value:
      digits || decimals ? Number(`${digits || 0}.${decimals || 0}`) : null,
  };
}

/**
 * Unit price in VND that may have decimals (FR-E07), or an amount in another
 * currency, named by `unit`. Not a form field itself.
 */
export function PriceInput({
  value,
  onValueChange,
  unit = "₫",
  className,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "name"> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  unit?: string;
}) {
  // What is being typed, e.g. "31.666,"; otherwise the value is shown.
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="relative">
      <Input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        className={cn(
          "text-right tabular-nums",
          unit.length > 1 ? "pr-13" : "pr-8",
          className,
        )}
        value={typed ?? showPrice(value)}
        onChange={(event) => {
          const next = readPrice(event.target.value);
          setTyped(next.text);
          onValueChange(next.value);
        }}
        onBlur={() => setTyped(null)}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
      >
        {unit}
      </span>
    </div>
  );
}

/**
 * The save button of a form. On a phone it stays at the bottom of the sheet,
 * so a long form never has to be scrolled to its end to be saved.
 */
export function FormFooter({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t bg-background px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}

/** Saves a record. The amount stands on it, in view however long the list of items is. */
export function SaveButton({
  pending,
  disabled,
  amount,
  children,
}: {
  pending: boolean;
  disabled?: boolean;
  amount: number | null;
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      className="w-full tabular-nums"
      disabled={pending || disabled}
    >
      {pending ? (
        "Đang lưu..."
      ) : (
        <span>
          {children}
          {amount ? ` · ${formatVND(amount)}` : null}
        </span>
      )}
    </Button>
  );
}

/** Says that a save still runs when it takes long, so nobody closes the page. */
export function SlowNote({ pending }: { pending: boolean }) {
  const slow = useSlow(pending, 6000);
  if (!slow) return null;
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Mạng chậm, vẫn đang gửi. Xin đừng đóng trang.
    </p>
  );
}

/** The result line under a form: success as a status, failure as an alert. */
export function FormMessage({
  ok,
  message,
}: {
  ok?: boolean;
  message?: string;
}) {
  if (!message) return null;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={ok ? "text-sm text-foreground" : "text-sm text-destructive"}
    >
      {message}
    </p>
  );
}
