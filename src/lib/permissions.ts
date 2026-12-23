import type { UserRole } from "@/lib/domain";

/**
 * What a role may do besides reading stock (FR-A09, ADR 0019). Every other write is
 * for the manager alone (`isManager`). This only decides what a screen
 * shows: the database has the same rules, in the function named next to each.
 */
const ALLOWED = {
  /**
   * Incomes, expenses, funds and suppliers: `can_read_finance()`. Others get no rows,
   * not an error: show `NoAccess` to them, never zeros.
   */
  readFinance: ["manager", "director", "receptionist"],
  /** Accounts, employees, attendance and pay: `can_read_people()`. */
  readPeople: ["manager", "director"],
  /** Write a purchase request: `can_request_purchases()`. */
  requestPurchases: ["manager", "receptionist", "housekeeping"],
  /** Approve or reject one: `can_approve_purchases()`. */
  approvePurchases: ["manager", "director"],
  /** Print and serve orders, mark a dish sold out, pause ordering: `can_handle_orders()`. */
  handleOrders: ["manager", "receptionist"],
} satisfies Record<string, UserRole[]>;

export type Permission = keyof typeof ALLOWED;

export const can = (role: UserRole, permission: Permission): boolean =>
  (ALLOWED[permission] as UserRole[]).includes(role);
