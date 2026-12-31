import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LotsView } from "@/components/fish/lots-view";
import { LoadError } from "@/components/finance/load-error";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import {
  Loading,
  ControlSkeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/finance/data";
import { getFishBook } from "@/lib/fish/data";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Sổ cân cá · Retreat Tây Ninh" };

export default function FishPage() {
  return (
    <>
      <PageHeader
        title="Sổ cân cá"
        description="Cân cá với thương lái: từng rổ, từng hộp, từng đợt."
      />
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <ControlSkeleton className="ml-auto w-36 max-md:hidden" />
            <TableSkeleton rows={4} />
          </Loading>
        }
      >
        <FishContent />
      </Suspense>
    </>
  );
}

async function FishContent() {
  await prefetch();
  const [book, user, today] = await Promise.all([
    getFishBook(),
    getCurrentUser(),
    getToday(),
  ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (book.error !== null) {
    return <LoadError title="Chưa đọc được sổ cân cá" message={book.error} />;
  }
  return (
    <LotsView initial={book.data} today={today} canWrite={user.isManager} />
  );
}
