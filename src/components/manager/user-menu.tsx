import { LogOut } from "lucide-react";

import { signOut } from "@/app/login/actions";
import { Skeleton } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/domain";

/** Signed-in user and sign-out button. Reads the session, so render it inside <Suspense>. */
export async function UserMenu() {
  const user = await getCurrentUser();

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium">{user.name}</p>
        <p className="text-xs text-muted-foreground">
          {ROLE_LABELS[user.role]}
        </p>
      </div>
      <form action={signOut}>
        <Button type="submit" variant="outline" size="sm">
          <LogOut aria-hidden />
          <span className="max-sm:sr-only">Đăng xuất</span>
        </Button>
      </form>
    </div>
  );
}

export function UserMenuSkeleton() {
  return <Skeleton className="h-8 w-40" />;
}
