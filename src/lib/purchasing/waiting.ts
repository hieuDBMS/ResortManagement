import { withoutPrice, type PurchaseRequest } from "@/lib/purchasing/types";

/** What waits for a decision, as the bell in the header shows it (FR-P07). */

export type WaitingRequest = {
  id: string;
  version: number;
  title: string;
  requester: string | null;
  department: string | null;
  needed_by: string | null;
  image_url: string | null;
  count: number;
  /** Items without a price, so not in the total. */
  unknown: number;
  total: number;
  /** Written by the person looking: nothing new to them. */
  own: boolean;
};

/** Leaves the items out: a request can have 100 of them. */
export const toWaiting = (
  request: PurchaseRequest,
  userId: string,
): WaitingRequest => ({
  id: request.id,
  version: request.version,
  title: request.title,
  requester: request.created_by_name,
  department: request.department,
  needed_by: request.needed_by,
  image_url: request.items.find((item) => item.image_url)?.image_url ?? null,
  count: request.items.length,
  unknown: withoutPrice(request.items),
  total: request.total_amount,
  own: request.created_by === userId,
});

/** A request that was changed and sent again is news again. */
export const waitingKey = (row: Pick<WaitingRequest, "id" | "version">) =>
  `${row.id}:${row.version}`;

const TIMEOUT_MS = 10_000;

/** Null when there is no answer: what is on screen stays. */
export async function fetchWaiting(): Promise<WaitingRequest[] | null> {
  try {
    const response = await fetch("/purchasing/waiting", {
      cache: "no-store",
      // Signed out meanwhile: the sign-in page is not an answer.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const { requests } = (await response.json()) as {
      requests?: WaitingRequest[];
    };
    return Array.isArray(requests) ? requests : null;
  } catch {
    return null;
  }
}
