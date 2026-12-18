import "server-only";

import { cacheLife } from "next/cache";
import { redirect } from "next/navigation";

import { SCREEN_LIFE } from "@/lib/cache";
import type { UserRole } from "@/lib/domain";
import { accountStatus } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  name: string;
  role: UserRole;
  isManager: boolean;
};

/**
 * The signed-in staff member, for deciding what a screen shows. Sends anyone
 * else away: the console is for active staff only (FR-A07, FR-A08), so a
 * pending, locked or guest session is signed out, even if it got a cookie
 * elsewhere. Row level security still guards the data; a Server Action must
 * check again with managerClient().
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  "use cache: private";
  cacheLife(SCREEN_LIFE);

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role, is_active, requested_role")
    .eq("id", claims.sub)
    .maybeSingle();
  // A failed read says nothing about the account: do not sign the user out.
  if (error) throw new Error(`Cannot read the profile: ${error.message}`);
  if (!profile || accountStatus(profile) !== "active") {
    redirect("/auth/denied");
  }

  const email = typeof claims.email === "string" ? claims.email : "Người dùng";
  const role = profile.role as UserRole;
  return {
    name: profile.full_name || email,
    role,
    isManager: role === "manager",
  };
}

/** For Server Actions: the caller's client, or null if not a manager. Never cached. */
export async function managerClient() {
  const supabase = await createClient();
  // GET, not the default POST, so that a stalled check is sent again (ADR 0008).
  const { data } = await supabase.rpc("is_manager", undefined, { get: true });
  return data === true ? supabase : null;
}
