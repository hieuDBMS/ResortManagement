"use client";

import { useState, useTransition } from "react";

import { settleMonth } from "@/app/(manager)/finance/actions";
import { FormMessage, SlowNote } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";

/** Marks what an area spent in a month as paid back by the boss (FR-F30). */
export function SettleButton({
  book,
  month,
  total,
  count,
  running,
}: {
  book: FinanceBook;
  /** "2026-12" */
  month: string;
  total: number;
  count: number;
  /** The month is not over yet. */
  running: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function confirm() {
    if (!navigator.onLine) {
      setError("Đang mất mạng nên chưa ghi. Hãy thử lại khi có mạng.");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await settleMonth(book, month, total);
        if (state.ok) setOpen(false);
        else setError(state.message);
      } catch {
        setError("Mất kết nối. Hãy tải lại trang rồi xem đã ghi chưa.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setError(undefined);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Sếp đã trả
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Sếp đã trả {formatVND(total)} cho {BOOKS[book].name.toLowerCase()}?
          </DialogTitle>
          <DialogDescription>
            {count} khoản của {monthPeriod(month).label.toLowerCase()} sẽ được
            ghi là đã trả. Quỹ nhà hàng và các khu khác không đổi.
            {running
              ? " Tháng này chưa hết: khoản ghi thêm sau vẫn nằm ở phần chờ trả."
              : null}{" "}
            Bấm nhầm thì vào {BOOKS[book].expenses.title}, chọn các khoản đó rồi
            bấm {BOOKS[book].payer.change}.
          </DialogDescription>
        </DialogHeader>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setOpen(false)}
          >
            Quay lại
          </Button>
          <Button disabled={pending} onClick={confirm}>
            {pending ? "Đang ghi..." : "Đã trả đủ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
