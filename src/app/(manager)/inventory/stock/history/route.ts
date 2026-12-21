import type { NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { parseIds } from "@/lib/finance/forms";
import { loadHistory } from "@/lib/inventory/queries";
import { createClient } from "@/lib/supabase/server";

/** The stock card of one item, read when it is opened: `?item=<id>`. */
export async function GET(request: NextRequest) {
  await getCurrentUser();
  const [item] = parseIds([request.nextUrl.searchParams.get("item")]) ?? [];
  if (!item) return new Response("Thiếu mặt hàng.", { status: 400 });
  const history = await loadHistory(await createClient(), item);
  if (history.error !== null) {
    return new Response(history.error, { status: 503 });
  }
  return Response.json(history.data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
