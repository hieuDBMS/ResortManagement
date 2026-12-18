import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabaseEnv } from "@/lib/env";
import { supabaseFetch } from "@/lib/supabase/fetch";
import type { Database } from "@/types/database";

/**
 * Supabase client with the secret key, or null when SUPABASE_SECRET_KEY is
 * not set (callers then show SETUP_MESSAGES.secretKey instead of crashing).
 * It bypasses row level security, so use it only in server code, only after
 * checking the caller's role, and only for what the publishable key cannot
 * do (creating and deleting auth users).
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!secretKey) {
    console.error(
      "Missing SUPABASE_SECRET_KEY. Add it to .env.local (Supabase dashboard: Project Settings > API Keys > Secret keys), then restart npm run dev.",
    );
    return null;
  }

  return createClient<Database>(url, secretKey, {
    global: { fetch: supabaseFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
