import type { Metadata } from "next";
import { Suspense } from "react";

import { ApprovalCards } from "@/components/finance/approval-cards";
import { LoadError, TableSkeleton } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  financeContext,
  listExpenses,
  loadCatalogs,
} from "@/lib/finance/queries";
import { formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Duyệt chi · ResortManagement" };

export default function ApprovalsPage() {
  return (
    <>
      <PageHeader
        title="Duyệt chi"
        description="Các khoản chi đang chờ quản lý duyệt, mọi tháng. Duyệt xong, khoản chi chuyển sang “Đã duyệt” và có thể chi."
      />
      <Suspense fallback={<TableSkeleton />}>
        <ApprovalsContent />
      </Suspense>
    </>
  );
}

async function ApprovalsContent() {
  const { supabase, isManager } = await financeContext();
  const [pending, catalogs] = await Promise.all([
    listExpenses(supabase, { status: "pending_approval" }),
    loadCatalogs(supabase),
  ]);
  if (pending.error !== null || catalogs.error !== null) {
    return <LoadError message={(pending.error ?? catalogs.error)!} />;
  }
  const total = pending.data.reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {pending.data.length} khoản chờ duyệt, tổng{" "}
        <span className="font-medium text-foreground tabular-nums">
          {formatVND(total)}
        </span>
        . Ngưỡng cần duyệt: {formatVND(catalogs.data.approvalThreshold)}.
      </p>
      <ApprovalCards rows={pending.data} canApprove={isManager} />
    </div>
  );
}
