import { signOut } from "@/app/login/actions";
import { AccountButton } from "@/components/manager/account-button";
import { Skeleton } from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/domain";

/** Who is signed in, the look of the app, and signing out. Reads the session, so render it inside <Suspense>. */
export async function UserMenu() {
  const user = await getCurrentUser();
  return (
    <AccountButton
      name={user.name}
      role={ROLE_LABELS[user.role]}
      signOut={signOut}
    />
  );
}

/** Same box as AccountButton. */
export function UserMenuSkeleton() {
  return (
    <Skeleton className="size-9 rounded-full lg:w-44 lg:rounded-xl pointer-coarse:size-10 pointer-coarse:lg:w-44" />
  );
}
