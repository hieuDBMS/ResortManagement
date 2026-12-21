import type { UserRole } from "@/lib/domain";

/**
 * What a role may do besides reading finance and stock (FR-A09, ADR 0019). Every
 * other write is for the manager alone (`isManager`). This only decides what a screen
 * shows: the database has the same rules, in the function named next to each.
 */
const ALLOWED = {
  /** Accounts, employees, attendance and pay: `can_read_people()`. */
  readPeople: ["manager", "director"],
  /** Write a purchase request: `can_request_purchases()`. */
  requestPurchases: ["manager", "receptionist", "housekeeping"],
  /** Approve or reject one: `can_approve_purchases()`. */
  approvePurchases: ["manager", "director"],
} satisfies Record<string, UserRole[]>;

export type Permission = keyof typeof ALLOWED;

export const can = (role: UserRole, permission: Permission): boolean =>
  (ALLOWED[permission] as UserRole[]).includes(role);
