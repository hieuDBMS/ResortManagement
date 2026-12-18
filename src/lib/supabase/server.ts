import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

import { getSupabaseEnv } from "@/lib/env";
import { supabaseFetch } from "@/lib/supabase/fetch";
import type { Database } from "@/types/database";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Create a new client for every request; never share one between requests.
 */
export async function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  const cookieStore = await cookies();
  // Auth helpers such as getClaims() read the clock to check token expiry;
  // keep that out of every prerender (Cache Components, Next.js 16.3+).
  await io();

  return createServerClient<Database>(url, publishableKey, {
    global: { fetch: supabaseFetch },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Safe to ignore: the proxy refreshes the session on each request.
        }
      },
    },
  });
}
