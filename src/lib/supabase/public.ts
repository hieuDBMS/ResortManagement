import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabaseEnv } from "@/lib/env";
import { supabaseFetch } from "@/lib/supabase/fetch";
import type { Database } from "@/types/database";

/**
 * Supabase client without a session, as a guest who is not signed in: it sees what
 * row level security gives `anon`, the same for everybody. For data kept in a
 * shared cache ("use cache"), such as the guests' menu (ADR 0021). Never use it for
 * anything a person should see only for themselves.
 */
export function createPublicClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createClient<Database>(url, publishableKey, {
    global: { fetch: supabaseFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
