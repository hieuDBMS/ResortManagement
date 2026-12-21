import type { Labelled, UserRole } from "@/lib/domain";
import { itemAmount } from "@/lib/finance/items";
import { can } from "@/lib/permissions";

/** Purchase requests (FR-P01 to FR-P06, ADR 0015). */

export type PurchaseItem = {
  name: string;
  quantity: number;
  /** "cái", "thùng"; "" when not given. */
  unit: string;
  /** Whole VND; null while nobody knows the price. */
  unit_price: number | null;
  /** The product page. */
  url: string | null;
  image_url: string | null;
  note: string;
};

export type PurchaseStatus = "pending" | "approved" | "rejected";

export const PURCHASE_STATUS: Record<PurchaseStatus, Labelled> = {
  pending: { label: "Chờ duyệt", tone: "warning" },
  approved: { label: "Đã duyệt", tone: "good" },
  rejected: { label: "Từ chối", tone: "critical" },
};

export type PurchaseRequest = {
  id: string;
  number: string;
  request_date: string;
  title: string;
  reason: string | null;
  department_id: string | null;
  department: string | null;
  needed_by: string | null;
  items: PurchaseItem[];
  total_amount: number;
  status: PurchaseStatus;
  /** Goes up with every change; a decision names the one it is about. */
  version: number;
  decision_note: string | null;
  decided_at: string | null;
  decided_by: string | null;
  decided_by_name: string | null;
  created_at: string;
  created_by: string | null;
  created_by_name: string | null;
};

/** What the signed-in person may do; the database checks the same. */
export function permissionsFor(
  request: Pick<PurchaseRequest, "status" | "created_by">,
  user: { id: string; role: UserRole },
) {
  const isManager = user.role === "manager";
  const own =
    isManager ||
    (request.created_by === user.id && can(user.role, "requestPurchases"));
  const open = request.status !== "approved";
  return {
    edit: own && open,
    remove: isManager || (own && open),
    decide: can(user.role, "approvePurchases"),
  };
}

/** Null while the price is not known. */
export const lineAmount = (
  item: Pick<PurchaseItem, "quantity" | "unit_price">,
): number | null =>
  item.unit_price === null
    ? null
    : itemAmount({ quantity: item.quantity, unit_price: item.unit_price });

export const withoutPrice = (items: Pick<PurchaseItem, "unit_price">[]) =>
  items.filter((item) => item.unit_price === null).length;

/** "https://www.dienmayxanh.com/noi/..." → "dienmayxanh.com" */
export function shopOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^(www|m)\./, "");
  } catch {
    return null;
  }
}

/** "Khăn tắm và 3 món khác": a title for a list that has none. */
export function titleFor(names: string[]): string {
  const known = names.map((name) => name.trim()).filter(Boolean);
  if (known.length === 0) return "";
  const first =
    known[0].length > 80 ? `${known[0].slice(0, 79).trimEnd()}…` : known[0];
  return known.length === 1
    ? `Mua ${first}`
    : `Mua ${first} và ${known.length - 1} món khác`;
}
