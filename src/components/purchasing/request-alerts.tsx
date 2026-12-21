import { Suspense } from "react";

import {
  BellPlaceholder,
  RequestBell,
} from "@/components/purchasing/request-bell";
import { getCurrentUser } from "@/lib/auth";
import { getAlertRequests } from "@/lib/purchasing/data";
import { alertKindFor, toAlert, type AlertKind } from "@/lib/purchasing/alerts";

/**
 * The bell in the header: for the director what waits (FR-P07), for managers what was
 * approved (FR-P08). Reads the session, so render it inside <Suspense>.
 */
export async function RequestAlerts() {
  const user = await getCurrentUser();
  const kind = alertKindFor(user.role);
  if (!kind) return null;
  return (
    <Suspense fallback={<BellPlaceholder />}>
      <LoadedBell kind={kind} userId={user.id} />
    </Suspense>
  );
}

async function LoadedBell({
  kind,
  userId,
}: {
  kind: AlertKind;
  userId: string;
}) {
  const found = await getAlertRequests(kind);
  return (
    <RequestBell
      kind={kind}
      userId={userId}
      initial={
        found.error === null
          ? found.data.map((row) => toAlert(row, kind, userId))
          : null
      }
    />
  );
}
