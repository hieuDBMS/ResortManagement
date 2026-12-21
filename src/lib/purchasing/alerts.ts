import type { UserRole } from "@/lib/domain";
import { withoutPrice, type PurchaseRequest } from "@/lib/purchasing/types";

/**
 * What the bell in the header tells (FR-P07, FR-P08): the director hears what waits
 * for a decision, a manager what was approved. A manager may approve as well (FR-P03),
 * but is not called to it.
 */
export type AlertKind = "pending" | "approved";

export const alertKindFor = (role: UserRole): AlertKind | null =>
  role === "director" ? "pending" : role === "manager" ? "approved" : null;

/** An approval is news for a week. */
export const APPROVED_DAYS = 7;

export type RequestAlert = {
  id: string;
  version: number;
  title: string;
  requester: string | null;
  department: string | null;
  needed_by: string | null;
  decided_at: string | null;
  decided_by_name: string | null;
  image_url: string | null;
  count: number;
  /** Items without a price, so not in the total. */
  unknown: number;
  total: number;
  /** Sent, or approved, by the person looking: nothing new to them. */
  own: boolean;
};

/** Leaves the items out: a request can have 100 of them. */
export const toAlert = (
  request: PurchaseRequest,
  kind: AlertKind,
  userId: string,
): RequestAlert => ({
  id: request.id,
  version: request.version,
  title: request.title,
  requester: request.created_by_name,
  department: request.department,
  needed_by: request.needed_by,
  decided_at: request.decided_at,
  decided_by_name: request.decided_by_name,
  image_url: request.items.find((item) => item.image_url)?.image_url ?? null,
  count: request.items.length,
  unknown: withoutPrice(request.items),
  total: request.total_amount,
  own:
    (kind === "pending" ? request.created_by : request.decided_by) === userId,
});

/** A request that was changed and sent, or approved, again is news again. */
export const alertKey = (row: Pick<RequestAlert, "id" | "version">) =>
  `${row.id}:${row.version}`;

const TIMEOUT_MS = 10_000;

/** Null when there is no answer: what is on screen stays. */
export async function fetchAlerts(): Promise<RequestAlert[] | null> {
  try {
    const response = await fetch("/purchasing/alerts", {
      cache: "no-store",
      // Signed out meanwhile: the sign-in page is not an answer.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const { requests } = (await response.json()) as {
      requests?: RequestAlert[];
    };
    return Array.isArray(requests) ? requests : null;
  } catch {
    return null;
  }
}
