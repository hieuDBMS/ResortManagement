"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import { FormMessage, SlowNote } from "@/components/finance/fields";
import type { Column } from "@/components/manager/data-table";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatVND } from "@/lib/format";

type MoneyRow = {
  id: string;
  number: string;
  amount: number;
  description: string;
};

/** A tick box that is easy to hit with a thumb. */
const TICK =
  "flex items-center gap-2 max-md:min-h-11 max-md:min-w-10 max-md:px-2.5 [&_input]:size-4 max-md:[&_input]:size-5";

/**
 * Ticked rows of a list. Only rows on screen count: a row hidden by a filter,
 * the search or another month is never deleted along with the others.
 */
export function useRowSelection<T extends MoneyRow>(shown: T[]) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const selected = shown.filter((row) => ids.has(row.id));
  const all = shown.length > 0 && selected.length === shown.length;

  const column: Column<T> = {
    key: "select",
    className: "w-8",
    phone: "lead",
    header: (
      <label className={TICK}>
        <input
          type="checkbox"
          aria-label="Chọn tất cả"
          disabled={shown.length === 0}
          checked={all}
          ref={(box) => {
            if (box) box.indeterminate = selected.length > 0 && !all;
          }}
          onChange={() =>
            setIds(new Set(all ? [] : shown.map((row) => row.id)))
          }
        />
        <span aria-hidden className="text-sm font-normal md:hidden">
          Chọn tất cả
        </span>
      </label>
    ),
    cell: (row) => (
      <label className={TICK}>
        <input
          type="checkbox"
          aria-label={`Chọn ${row.number}`}
          checked={ids.has(row.id)}
          onChange={(event) => {
            // Starts from the rows on screen, so hidden ticks are dropped.
            const next = new Set(selected.map((r) => r.id));
            if (event.target.checked) next.add(row.id);
            else next.delete(row.id);
            setIds(next);
          }}
        />
      </label>
    ),
  };

  return { selected, column, clear: () => setIds(new Set()) };
}

const total = (rows: MoneyRow[]) =>
  formatVND(rows.reduce((sum, row) => sum + row.amount, 0));

/**
 * Room below a list on a phone, so that its last line can be scrolled clear of
 * the round button and of SelectionBar.
 */
export const LIST_ABOVE_BUTTON = "max-md:pb-20";

/**
 * Shown while rows are ticked: above the table, and on a phone over the round
 * button at the bottom, so that the rows under the finger stay where they are.
 */
export function SelectionBar({
  rows,
  onClear,
  onDelete,
}: {
  rows: MoneyRow[];
  onClear: () => void;
  onDelete: () => void;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(var(--tab-bar)+0.75rem)] max-md:z-20 max-md:rounded-xl max-md:bg-popover max-md:shadow-lg">
      <span className="flex-1 tabular-nums max-sm:basis-full">
        Đã chọn {rows.length} khoản · {total(rows)}
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="max-sm:flex-1"
        onClick={onClear}
      >
        Bỏ chọn
      </Button>
      <Button
        variant="destructive"
        size="sm"
        className="max-sm:flex-1"
        onClick={onDelete}
      >
        <Trash2 aria-hidden />
        Xóa {rows.length} khoản
      </Button>
    </div>
  );
}

/** Asks once before deleting one or more records for good (FR-F12). */
export function DeleteDialog({
  rows,
  noun,
  action,
  onClose,
  onDone,
}: {
  rows: MoneyRow[];
  noun: "khoản thu" | "khoản chi";
  action: (ids: string[]) => Promise<FormState>;
  onClose: () => void;
  onDone: (state: FormState) => void;
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const one = rows.length === 1 ? rows[0] : undefined;

  function confirm() {
    if (!navigator.onLine) {
      setError("Đang mất mạng nên chưa xóa. Hãy thử lại khi có mạng.");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await action(rows.map((row) => row.id));
        if (state.ok) onDone(state);
        else setError(state.message);
      } catch {
        setError("Không kết nối được máy chủ. Tải lại trang rồi kiểm tra.");
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {one ? `Xóa ${noun} ${one.number}?` : `Xóa ${rows.length} ${noun}?`}
          </DialogTitle>
          <DialogDescription>
            {one
              ? `${formatVND(one.amount)} · ${one.description}.`
              : `Tổng cộng ${total(rows)}.`}{" "}
            Xóa vĩnh viễn, không khôi phục được. Tổng thu chi và số dư quỹ sẽ
            được tính lại.
          </DialogDescription>
        </DialogHeader>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button variant="destructive" disabled={pending} onClick={confirm}>
            {pending ? "Đang xóa..." : "Xóa vĩnh viễn"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
