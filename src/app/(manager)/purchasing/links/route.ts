import { readLink } from "@/lib/purchasing/fetch-page";
import { cleanUrl } from "@/lib/purchasing/forms";
import { LINKS_PER_CALL } from "@/lib/purchasing/link-client";
import { createClient } from "@/lib/supabase/server";

/** Seconds; the pages are read side by side, each within 9 s. */
export const maxDuration = 20;

/**
 * Reads the product pages behind pasted links (FR-P02): `{ urls }` in,
 * `{ links }` out in the same order. A route and not a Server Action, because
 * it saves nothing and must not hold up a save (FR-F20).
 */
export async function POST(request: Request) {
  // Not open to everybody: it opens web pages for the caller.
  const supabase = await createClient();
  const { data: mayRequest } = await supabase.rpc(
    "can_request_purchases",
    undefined,
    { get: true },
  );
  if (mayRequest !== true) return new Response(null, { status: 403 });

  let sent: unknown;
  try {
    sent = ((await request.json()) as { urls?: unknown } | null)?.urls;
  } catch {
    sent = null;
  }
  const urls = Array.isArray(sent) ? sent.map(cleanUrl) : [];
  if (
    urls.length === 0 ||
    urls.length > LINKS_PER_CALL ||
    !urls.every((url) => url !== null)
  ) {
    return new Response(null, { status: 400 });
  }
  return Response.json({ links: await Promise.all(urls.map(readLink)) });
}
