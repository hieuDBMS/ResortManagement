import type { ComponentProps, ReactNode } from "react";

import { Checked } from "@/components/checked";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS } from "@/lib/domain";
import { STAFF_ROLES, type StaffRole } from "@/lib/staff";
import { cn } from "@/lib/utils";

/** Label, control and error message for one form field. */
export function Field({
  id,
  label,
  error,
  was,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  /** The saved value, once an edit has changed it. */
  was?: string;
  children: ReactNode;
}) {
  return (
    <Checked
      label={label}
      error={error}
      errorId={`${id}-error`}
      className="space-y-2"
    >
      {was === undefined ? (
        <Label htmlFor={id}>{label}</Label>
      ) : (
        // As high as the label alone, so that the fields stay where they are.
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={id} className="shrink-0">
            {label}
          </Label>
          <span
            title={was}
            className="-my-[3px] truncate text-xs leading-5 text-muted-foreground"
          >
            Trước: {was}
          </span>
        </div>
      )}
      {children}
    </Checked>
  );
}

/** ARIA props that tie a control to its Field error. */
export function errorProps(id: string, error?: string) {
  return {
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
  };
}

/** A native drop-down that looks like the other fields. */
export const SELECT_CLASS =
  "select-arrow h-9 w-full truncate rounded-md border border-input bg-card pl-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive pointer-fine:md:text-sm dark:bg-input/30 pointer-coarse:h-11";

/** Drop-down of the fixed staff roles. */
export function RoleSelect({
  roles = STAFF_ROLES,
  className,
  ...props
}: Omit<ComponentProps<"select">, "children"> & {
  roles?: readonly StaffRole[];
}) {
  return (
    <select className={cn(SELECT_CLASS, className)} {...props}>
      {roles.map((role) => (
        <option key={role} value={role}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </select>
  );
}
