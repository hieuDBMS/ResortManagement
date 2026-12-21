import { Suspense } from "react";

import {
  BellPlaceholder,
  RequestBell,
} from "@/components/purchasing/request-bell";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getPendingRequests } from "@/lib/purchasing/data";
import { toWaiting } from "@/lib/purchasing/waiting";

/**
 * The bell in the header, for who may approve purchase requests (FR-P07). Reads the
 * session, so render it inside <Suspense>.
 */
export async function RequestAlerts() {
  const user = await getCurrentUser();
  if (!can(user.role, "approvePurchases")) return null;
  return (
    <Suspense fallback={<BellPlaceholder />}>
      <LoadedBell userId={user.id} />
    </Suspense>
  );
}

async function LoadedBell({ userId }: { userId: string }) {
  const pending = await getPendingRequests();
  return (
    <RequestBell
      userId={userId}
      initial={
        pending.error === null
          ? pending.data.map((row) => toWaiting(row, userId))
          : null
      }
    />
  );
}
