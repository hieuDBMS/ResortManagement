import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Run on every path except static files, images, music, the public rates and
    // the guests' menu (/m/<code>, FR-Q01): guests have no session to refresh.
    "/((?!_next/static|_next/image|api/exchange-rates|m/|favicon.ico|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3)$).*)",
  ],
};
