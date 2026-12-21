import { getCurrentUser } from "@/lib/auth";
import { alertKindFor, toAlert } from "@/lib/purchasing/alerts";
import { listForAlerts } from "@/lib/purchasing/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * What the bell tells about (FR-P07, FR-P08), for a screen that stays open. A route
 * and not a Server Action, because it must not hold up a decision.
 */
export async function GET() {
  const user = await getCurrentUser();
  const kind = alertKindFor(user.role);
  if (!kind) return new Response(null, { status: 403 });
  const found = await listForAlerts(await createClient(), kind);
  // The bell keeps what it shows and asks again in a minute.
  if (found.error !== null) return new Response(null, { status: 503 });
  return Response.json(
    { requests: found.data.map((row) => toAlert(row, kind, user.id)) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
