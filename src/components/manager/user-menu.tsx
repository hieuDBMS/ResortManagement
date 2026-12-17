import { LogOut } from "lucide-react";
import { redirect } from "next/navigation";

import { signOut } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS, type UserRole } from "@/lib/domain";
import { accountStatus } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";

/** Signed-in user and sign-out button. Reads the session, so render it inside <Suspense>. */
export async function UserMenu() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) redirect("/login");

  const email = typeof claims.email === "string" ? claims.email : "Người dùng";
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, is_active, requested_role")
    .eq("id", claims.sub)
    .maybeSingle();

  // The console is for active staff only (FR-A07, FR-A08): a pending, locked
  // or guest session is signed out here, even if it got a cookie elsewhere.
  if (!profile || accountStatus(profile) !== "active") {
    redirect("/auth/denied");
  }
  const role = profile.role as UserRole;

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium">{profile.full_name || email}</p>
        <p className="text-xs text-muted-foreground">{ROLE_LABELS[role]}</p>
      </div>
      <form action={signOut}>
        <Button type="submit" variant="outline" size="sm">
          <LogOut aria-hidden />
          Đăng xuất
        </Button>
      </form>
    </div>
  );
}

export function UserMenuSkeleton() {
  return <div className="h-8 w-40 animate-pulse rounded-md bg-muted" />;
}
