"use client";

import type { ReactNode } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import { RecordSheet } from "@/components/finance/record-sheet";
import { ScanReceipt } from "@/components/finance/scan-receipt";
import { useScanQueue } from "@/components/finance/use-scan-queue";
import type { ScanKind, ScanResult } from "@/lib/finance/scan";

/** What a list passes to the editor of its records. */
export type EditorProps<Catalogs, Defaults> = {
  catalogs: Catalogs;
  /** Values to start from; with an `id` the record is edited, not created. */
  defaults: Defaults;
  onClose: () => void;
  /** Everything is saved; `message` says what was. */
  onDone: (message?: string) => void;
};

/**
 * The side sheet that creates or edits one kind of record, with receipt
 * scanning for new ones (FR-F08) and several receipts in a row (FR-F10).
 * Mount it to open it. Load it with next/dynamic: the forms and the scanning
 * code are large, and the list does not need them to appear.
 */
export function RecordEditor<Defaults extends { id?: string }>({
  kind,
  defaults,
  fieldsFromScan,
  onClose,
  onDone,
  children,
  ...sheet
}: {
  kind: ScanKind;
  defaults: Defaults;
  fieldsFromScan: (scan: ScanResult) => Partial<Defaults>;
  title: string;
  description?: string;
  wide?: boolean;
  onClose: () => void;
  onDone: (message?: string) => void;
  /** The form. Use `key` as its React key: it starts again for each receipt. */
  children: (form: {
    key: string | number;
    defaults: Defaults;
    onDone: (state: FormState) => void;
  }) => ReactNode;
}) {
  const queue = useScanQueue(kind);
  const { shown } = queue;

  /** After a save or skip: the next receipt of the batch, or close (FR-F10). */
  function advance(status: "saved" | "skipped", message?: string) {
    const { done, saved } = queue.finish(shown?.id, status);
    if (done) onDone(saved > 0 ? `Đã lưu ${saved} hóa đơn.` : message);
  }

  return (
    <RecordSheet
      {...sheet}
      open
      onOpenChange={(open) => {
        if (open) return;
        if (
          queue.left > 0 &&
          !window.confirm(
            `Còn ${queue.left} hóa đơn chưa lưu. Đóng và bỏ các hóa đơn này?`,
          )
        ) {
          return;
        }
        onClose();
      }}
    >
      {defaults.id ? null : (
        <ScanReceipt queue={queue} onSkip={() => advance("skipped")} />
      )}
      {queue.waiting
        ? null
        : children({
            key: shown?.id ?? "new",
            defaults: shown?.result
              ? { ...defaults, ...fieldsFromScan(shown.result) }
              : defaults,
            onDone: (state) => advance("saved", state.message),
          })}
    </RecordSheet>
  );
}
