"use client";

import { useState, useTransition } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import {
  deleteEntry,
  setInUse,
  type InventoryTable,
} from "@/app/(manager)/inventory/actions";
import { FormMessage, SlowNote } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type EntryToDelete = {
  table: InventoryTable;
  id: string;
  name: string;
  is_active: boolean;
};

const NOUN: Record<InventoryTable, string> = {
  items: "mặt hàng",
  suppliers: "nhà cung cấp",
  warehouses: "kho",
  item_categories: "nhóm hàng",
};

const OFFLINE = "Đang mất mạng nên chưa làm được. Hãy thử lại khi có mạng.";
const NO_ANSWER = "Không kết nối được máy chủ. Hãy bấm lại khi có mạng.";

/**
 * Deletes an entry of a catalogue for good (FR-I12). One that documents use
 * stays, because old reports need it: the dialog then offers to stop using it.
 */
export function DeleteEntryDialog({
  entry,
  onClose,
  onDone,
}: {
  entry: EntryToDelete;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const [refused, setRefused] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const noun = NOUN[entry.table];

  function run(action: () => Promise<FormState & { inUse?: boolean }>) {
    if (!navigator.onLine) {
      setError(OFFLINE);
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await action();
        if (state.ok) onDone(`${state.message} (${entry.name})`);
        else if (state.inUse) setRefused(true);
        else setError(state.message);
      } catch {
        // Doing either of them twice changes nothing more.
        setError(NO_ANSWER);
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {refused
              ? `Không xóa được ${noun} này`
              : `Xóa ${noun} “${entry.name}”?`}
          </DialogTitle>
          <DialogDescription>
            {refused
              ? `“${entry.name}” đã có dữ liệu đang dùng, xóa đi thì phiếu và báo cáo cũ sẽ sai. ${
                  entry.is_active
                    ? "Bạn có thể ngừng dùng: không chọn được khi lập phiếu mới, dữ liệu cũ giữ nguyên."
                    : "Mục này đã ngừng dùng nên không hiện khi lập phiếu mới."
                }`
              : "Chỉ xóa được khi chưa có dữ liệu nào dùng đến. Xóa rồi không khôi phục được."}
          </DialogDescription>
        </DialogHeader>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            {refused && !entry.is_active ? "Đóng" : "Quay lại"}
          </Button>
          {!refused ? (
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => run(() => deleteEntry(entry.table, entry.id))}
            >
              {pending ? "Đang xóa..." : "Xóa"}
            </Button>
          ) : entry.is_active ? (
            <Button
              disabled={pending}
              onClick={() => run(() => setInUse(entry.table, entry.id, false))}
            >
              {pending ? "Đang lưu..." : "Ngừng dùng"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
