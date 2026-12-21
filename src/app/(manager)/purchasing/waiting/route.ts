import { approverClient } from "@/lib/auth";
import { listPending } from "@/lib/purchasing/queries";
import { toWaiting } from "@/lib/purchasing/waiting";

/**
 * What waits for a decision (FR-P07), for the bell of a screen that stays open.
 * A route and not a Server Action, because it must not hold up a decision.
 */
export async function GET() {
  try {
    const supabase = await approverClient();
    if (!supabase) return new Response(null, { status: 403 });
    const [pending, { data }] = await Promise.all([
      listPending(supabase),
      supabase.auth.getClaims(),
    ]);
    const userId = data?.claims.sub;
    if (pending.error !== null || !userId) {
      return new Response(null, { status: 503 });
    }
    return Response.json(
      { requests: pending.data.map((row) => toWaiting(row, userId)) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    // The database did not answer; the bell asks again in a minute.
    return new Response(null, { status: 503 });
  }
}
