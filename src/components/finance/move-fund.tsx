"use client";

import { useState, useTransition } from "react";

import { moveExpenses, type FormState } from "@/app/(manager)/finance/actions";
import { useBook } from "@/components/finance/book";
import {
  Field,
  FormMessage,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BOOKS } from "@/lib/finance/books";
import { payerOptions } from "@/lib/finance/boss";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * Changes where the money of several expenses came from: a fund, or the boss at the end of
 * the month (FR-F30). Says how much that is for every department.
 */
export function MoveFundDialog({
  title,
  rows,
  catalogs,
  onClose,
  onDone,
}: {
  /** "Đổi quỹ" */
  title: string;
  rows: ExpenseRow[];
  catalogs: Pick<FinanceCatalogs, "accounts">;
  onClose: () => void;
  onDone: (state: FormState) => void;
}) {
  const payers = payerOptions(catalogs.accounts);
  const { funds } = BOOKS[useBook()];
  const [payer, setPayer] = useState(funds ? "" : payers[0].value);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const departments = new Map<string, { count: number; total: number }>();
  for (const { department, amount } of rows) {
    const { count, total } = departments.get(department) ?? {
      count: 0,
      total: 0,
    };
    departments.set(department, { count: count + 1, total: total + amount });
  }
  const sum = rows.reduce((all, { amount }) => all + amount, 0);

  function confirm() {
    if (!navigator.onLine) {
      setError("Đang mất mạng nên chưa chuyển. Hãy thử lại khi có mạng.");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await moveExpenses(
          rows.map((row) => row.id),
          payer,
        );
        if (state.ok) onDone(state);
        else setError(state.message);
      } catch {
        setError(
          "Mất kết nối khi đang chuyển. Hãy bấm lại khi có mạng, không khoản nào bị tính hai lần.",
        );
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {title} của {rows.length} khoản chi
          </DialogTitle>
          <DialogDescription>
            Chỉ đổi nơi tiền được lấy ra. Ngày, nội dung và số tiền giữ nguyên.
          </DialogDescription>
        </DialogHeader>
        <Field id="move-fund" label="Chuyển sang">
          <NativeSelect
            id="move-fund"
            placeholder="Chọn nơi trả"
            value={payer}
            onChange={(event) => setPayer(event.target.value)}
            options={payers}
          />
        </Field>
        <dl
          aria-label="Theo bộ phận"
          className="divide-y rounded-xl border text-sm"
        >
          {[...departments]
            .sort(([, a], [, b]) => b.total - a.total)
            .map(([name, { count, total }]) => (
              <Line key={name} name={name} count={count} total={total} />
            ))}
          {departments.size > 1 ? (
            <Line name="Tổng" count={rows.length} total={sum} />
          ) : null}
        </dl>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button disabled={pending || !payer} onClick={confirm}>
            {pending ? "Đang chuyển..." : `Chuyển ${rows.length} khoản`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const Line = ({
  name,
  count,
  total,
}: {
  name: string;
  count: number;
  total: number;
}) => (
  <div className="flex items-baseline justify-between gap-3 px-3 py-2">
    <dt className="min-w-0">
      {name}{" "}
      <span className="text-xs whitespace-nowrap text-muted-foreground">
        {count} khoản
      </span>
    </dt>
    <dd className="shrink-0 font-medium tabular-nums">{formatVND(total)}</dd>
  </div>
);
