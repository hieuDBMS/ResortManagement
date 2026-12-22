import "server-only";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cacheLife } from "next/cache";
import { redirect } from "next/navigation";

import { SCREEN_LIFE } from "@/lib/cache";
import type { UserRole } from "@/lib/domain";
import { accountStatus, loginName } from "@/lib/staff";
import { isUnanswered } from "@/lib/supabase/unanswered";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  name: string;
  role: UserRole;
  isManager: boolean;
};

/**
 * The signed-in staff member, for deciding what a screen shows. Sends anyone
 * else away: the console is for active staff only (FR-A07, FR-A08), so a
 * pending, locked or guest session is signed out, even if it got a cookie
 * elsewhere. Row level security still guards the data; a Server Action must
 * check again with managerClient() or approverClient().
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  "use cache: private";
  cacheLife(SCREEN_LIFE);

  const supabase = await createClient();
  const { data, error: authError } = await supabase.auth.getClaims();
  // No answer is not the same as signed out: show "Thử lại", not the sign-in.
  if (isAuthRetryableFetchError(authError)) {
    throw new Error(`Cannot check the session: ${authError.message}`);
  }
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

  const email =
    typeof claims.email === "string" ? loginName(claims.email) : "Người dùng";
  const role = profile.role as UserRole;
  return {
    id: claims.sub,
    name: profile.full_name || email,
    role,
    isManager: role === "manager",
  };
}

/**
 * The caller's client, or null if the database says no. Never cached. Throws
 * when the database does not answer, so that a bad network is not reported as
 * a missing permission.
 */
async function clientIf(
  check: "is_manager" | "can_approve_purchases" | "can_handle_orders",
) {
  const supabase = await createClient();
  // GET, not the default POST, so that a stalled check is sent again (ADR 0008).
  const { data, error } = await supabase.rpc(check, undefined, {
    get: true,
  });
  if (isUnanswered(error)) {
    throw new Error(`Cannot check the role: ${error?.message}`);
  }
  return data === true ? supabase : null;
}

/** For Server Actions: null if the caller is not a manager. */
export const managerClient = () => clientIf("is_manager");

/** For deciding on purchase requests: a manager or a director (FR-A09). */
export const approverClient = () => clientIf("can_approve_purchases");

/** For the kitchen: a manager or a receptionist (FR-Q09). */
export const orderHandlerClient = () => clientIf("can_handle_orders");
