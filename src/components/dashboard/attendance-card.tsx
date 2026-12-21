import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import { RetryButton } from "@/components/manager/retry-button";
import { StatusBadge } from "@/components/manager/status-badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getTodaySummary } from "@/lib/attendance/data";
import { CATEGORY, type AttendanceCategory } from "@/lib/attendance/types";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/finance/data";
import { can } from "@/lib/permissions";

/** Who works today and who is not marked yet, for managers and directors (FR-H10). */
export async function AttendanceCard() {
  await prefetch();
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readPeople")) return null;
  const { data, error } = await getTodaySummary(today);
  const counts = Object.entries(data?.counts ?? {}) as Array<
    [AttendanceCategory, number]
  >;
  return (
    <Card className="lg:col-span-2 xl:col-span-3">
      <CardHeader>
        <CardTitle>Chấm công hôm nay</CardTitle>
        <CardDescription>
          {error !== null
            ? error
            : data.employed === 0
              ? "Chưa có hồ sơ nhân viên nào."
              : `${data.marked}/${data.employed} người đã chấm${data.expected > 0 ? `, còn ${data.expected} người chưa chấm` : ""}.`}
        </CardDescription>
        <CardAction>
          <CardLink href="/attendance">Chấm công</CardLink>
        </CardAction>
      </CardHeader>
      {error !== null ? (
        <CardContent>
          <RetryButton />
        </CardContent>
      ) : counts.length > 0 ? (
        <CardContent>
          <ul className="flex flex-wrap gap-2">
            {counts.map(([category, count]) => (
              <li key={category}>
                <StatusBadge
                  label={`${CATEGORY[category].label}: ${count}`}
                  tone={CATEGORY[category].tone}
                />
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  );
}
