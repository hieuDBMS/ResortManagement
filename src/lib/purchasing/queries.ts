import "server-only";

import { failed, readAll, type Loaded } from "@/lib/finance/queries";
import { PURCHASING_SETUP_MESSAGE } from "@/lib/purchasing/errors";
import { APPROVED_DAYS, type AlertKind } from "@/lib/purchasing/alerts";
import type { PurchaseRequest } from "@/lib/purchasing/types";
import type { createClient } from "@/lib/supabase/server";

/**
 * Database reads for purchase requests, with the user's own session. Screens use
 * the cached versions in `data.ts`.
 */

type Client = Awaited<ReturnType<typeof createClient>>;

const COLUMNS = `id, number, request_date, title, reason, department_id, needed_by,
  items, total_amount, status, version, decision_note, decided_at, decided_by,
  decided_by_name, created_at, created_by, created_by_name, departments (name)`;

type Raw = Omit<PurchaseRequest, "department"> & {
  departments: { name: string } | null;
};
const toRequest = ({ departments, ...row }: Raw): PurchaseRequest => ({
  ...row,
  department: departments?.name ?? null,
});

/** All requests, the newest first. */
export async function listRequests(
  supabase: Client,
): Promise<Loaded<PurchaseRequest[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("purchase_requests")
      .select(COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (error) return failed(error, PURCHASING_SETUP_MESSAGE);
  return { data: (data as Raw[]).map(toRequest), error: null };
}

/** The requests that wait for a decision, the oldest first. */
export async function listPending(
  supabase: Client,
): Promise<Loaded<PurchaseRequest[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("purchase_requests")
      .select(COLUMNS, { count: "exact" })
      .eq("status", "pending")
      .order("created_at")
      .order("id")
      .range(from, to),
  );
  if (error) return failed(error, PURCHASING_SETUP_MESSAGE);
  return { data: (data as Raw[]).map(toRequest), error: null };
}

/** What was approved since `since` (an ISO time), the latest first. */
export async function listApproved(
  supabase: Client,
  since: string,
): Promise<Loaded<PurchaseRequest[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("purchase_requests")
      .select(COLUMNS, { count: "exact" })
      .eq("status", "approved")
      .gte("decided_at", since)
      .order("decided_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (error) return failed(error, PURCHASING_SETUP_MESSAGE);
  return { data: (data as Raw[]).map(toRequest), error: null };
}

/** What the bell tells about, for its kind (FR-P07, FR-P08). */
export const listForAlerts = (supabase: Client, kind: AlertKind) =>
  kind === "pending"
    ? listPending(supabase)
    : listApproved(
        supabase,
        new Date(Date.now() - APPROVED_DAYS * 86_400_000).toISOString(),
      );

/** One request; `data` is null when there is none with this id. */
export async function loadRequest(
  supabase: Client,
  id: string,
): Promise<Loaded<PurchaseRequest | null>> {
  const { data, error } = await supabase
    .from("purchase_requests")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) return failed(error, PURCHASING_SETUP_MESSAGE);
  return {
    data: data ? toRequest(data as unknown as Raw) : null,
    error: null,
  };
}
