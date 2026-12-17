"use client";

import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";

import { approveExpense, rejectExpense } from "@/app/(manager)/finance/actions";
import { ReasonDialog } from "@/components/finance/reason-dialog";
import { Notice } from "@/components/finance/record-sheet";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ExpenseRow } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";

/** One card per expense waiting for approval, with approve / reject (FR-E04). */
export function ApprovalCards({
  rows,
  canApprove,
}: {
  rows: ExpenseRow[];
  canApprove: boolean;
}) {
  const [rejecting, setRejecting] = useState<ExpenseRow | null>(null);
  const [notice, setNotice] = useState<string>();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function approve(row: ExpenseRow) {
    const formData = new FormData();
    formData.set("id", row.id);
    setBusyId(row.id);
    startTransition(async () => {
      const state = await approveExpense(formData);
      setNotice(state.message);
      setBusyId(null);
    });
  }

  if (rows.length === 0) {
    return (
      <>
        <Notice message={notice} />
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Không có khoản chi nào chờ duyệt.
        </p>
      </>
    );
  }

  return (
    <>
      <Notice message={notice} />
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {rows.map((expense) => (
          <Card key={expense.id}>
            <CardHeader>
              <CardTitle className="text-base">{expense.description}</CardTitle>
              <CardDescription>
                <span className="font-mono">{expense.number}</span> ·{" "}
                {expense.category} · {expense.department}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-2xl font-semibold tabular-nums">
                {formatVND(expense.amount)}
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-muted-foreground">Ngày</dt>
                <dd>{formatDate(expense.expense_date)}</dd>
                <dt className="text-muted-foreground">Nhà cung cấp</dt>
                <dd>{expense.supplier_name ?? "—"}</dd>
                <dt className="text-muted-foreground">Người lập</dt>
                <dd>{expense.created_by_name ?? "—"}</dd>
              </dl>
            </CardContent>
            {canApprove ? (
              <CardFooter className="gap-2">
                <Button
                  className="flex-1"
                  disabled={busyId === expense.id}
                  onClick={() => approve(expense)}
                >
                  <Check aria-hidden />
                  {busyId === expense.id ? "Đang duyệt..." : "Duyệt"}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setRejecting(expense)}
                >
                  <X aria-hidden />
                  Từ chối
                </Button>
              </CardFooter>
            ) : null}
          </Card>
        ))}
      </div>
      {rejecting ? (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setRejecting(null)}
          id={rejecting.id}
          action={rejectExpense}
          title={`Từ chối khoản chi ${rejecting.number}?`}
          description={`${formatVND(rejecting.amount)} · ${rejecting.description}.`}
          confirmLabel="Từ chối"
          onDone={(state) => setNotice(state.message)}
        />
      ) : null}
    </>
  );
}
