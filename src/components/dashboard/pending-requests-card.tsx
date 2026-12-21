import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import { NavLink } from "@/components/manager/nav-link";
import { RetryButton } from "@/components/manager/retry-button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatVND } from "@/lib/format";
import { getPendingRequests } from "@/lib/purchasing/data";

const SHOWN = 6;

/** Purchase requests that wait for the manager, the oldest first (FR-P04). */
export async function PendingRequestsCard() {
  await prefetch();
  const pending = await getPendingRequests();
  const rows = pending.data ?? [];
  return (
    <Card className="lg:col-span-2 xl:col-span-3">
      <CardHeader>
        <CardTitle>Đề xuất mua hàng chờ duyệt</CardTitle>
        <CardDescription>
          {pending.error !== null
            ? pending.error
            : rows.length > 0
              ? `${rows.length} đề xuất, ${formatVND(rows.reduce((sum, r) => sum + r.total_amount, 0))}`
              : "Không có đề xuất nào đang chờ."}
        </CardDescription>
        <CardAction>
          <CardLink href="/purchasing">Đề xuất</CardLink>
        </CardAction>
      </CardHeader>
      {pending.error !== null || rows.length > 0 ? (
        <CardContent>
          {pending.error !== null ? <RetryButton /> : null}
          <ul className="grid grid-cols-1 gap-x-8 text-sm md:grid-cols-2 xl:grid-cols-3">
            {rows.slice(0, SHOWN).map((request) => (
              <li key={request.id} className="border-b">
                <NavLink
                  href={`/purchasing/${request.id}`}
                  className="group flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium group-hover:underline">
                      {request.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {request.items.length} món
                      {request.created_by_name
                        ? ` · ${request.created_by_name}`
                        : ""}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatVND(request.total_amount)}
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  );
}
