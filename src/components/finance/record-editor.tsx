"use client";

import { useRef, useState, type ReactNode } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import { useBook } from "@/components/finance/book";
import { RecordSheet } from "@/components/finance/record-sheet";
import { ScanReceipt } from "@/components/finance/scan-receipt";
import { useDraft } from "@/components/finance/use-draft";
import { addNotes, useScanQueue } from "@/components/finance/use-scan-queue";
import { Button } from "@/components/ui/button";
import { draftKey, draftOf, type Draft } from "@/lib/finance/drafts";
import type { ScanKind, ScanResult } from "@/lib/finance/scan";

/** What a list passes to the editor of its records. */
export type EditorProps<Catalogs, Defaults> = {
  catalogs: Catalogs;
  /** Values to start from; with an `id` the record is edited, not created. */
  defaults: Defaults;
  onClose: () => void;
  /** Everything is saved; `message` says what was. */
  onDone: (message?: string) => void;
  /** The photos that a saved receipt was read from, for its records (FR-F26). */
  onPictures?: (files: File[], recordIds: string[]) => void;
};

/**
 * The side sheet that creates or edits one kind of record, with receipt
 * scanning for new ones (FR-F08) and several receipts in a row (FR-F10).
 * What is typed in a new one is kept as a draft until it is saved (NFR-10).
 * Mount it to open it. Load it with usePart: the forms and the scanning
 * code are large, and the list does not need them to appear.
 */
export function RecordEditor<Defaults extends { id?: string }>({
  kind,
  defaults,
  fieldsFromScan,
  fieldsFromDraft,
  onClose,
  onDone,
  onPictures,
  children,
  ...sheet
}: {
  kind: ScanKind;
  defaults: Defaults;
  fieldsFromScan: (scan: ScanResult) => Partial<Defaults>;
  fieldsFromDraft: (draft: Draft) => Partial<Defaults>;
  title: string;
  description?: string;
  wide?: boolean;
  onClose: () => void;
  onDone: (message?: string) => void;
  onPictures?: (files: File[], recordIds: string[]) => void;
  /** The form. Use `key` as its React key: it starts again for each receipt. */
  children: (form: {
    key: string | number;
    defaults: Defaults;
    onDone: (state: FormState) => void;
  }) => ReactNode;
}) {
  const formRef = useRef<HTMLDivElement>(null);
  const queue = useScanQueue(kind, () => {
    const form = formRef.current?.querySelector("form");
    return form && !form.dataset.sent ? draftOf(form) : null;
  });
  const { shown } = queue;
  const draft = useDraft(formRef, draftKey(useBook(), kind), {
    enabled: !defaults.id,
    filled: Boolean(shown?.result),
  });
  const { restored } = draft;
  /**
   * What to know about the saved records, over all receipts: goods that did not leave the
   * stock (FR-I15), another month (FR-F27).
   */
  const [warnings, setWarnings] = useState<string[]>([]);

  /** After a save or skip: the next receipt of the batch, or close (FR-F10). */
  function advance(status: "saved" | "skipped", state?: FormState) {
    draft.clear();
    const left = addNotes(warnings, state?.warning, state?.elsewhere);
    setWarnings(left);
    const records = state?.ids ?? (state?.id ? [state.id] : []);
    if (status === "saved" && queue.photos.length > 0 && records.length > 0) {
      onPictures?.(queue.photos, records);
    }
    const { done, saved } = queue.finish(shown?.id, status);
    if (!done) return;
    onDone(
      [
        ...(saved > 0
          ? [`Đã lưu ${saved} hóa đơn.`]
          : [state?.message, state?.note]),
        ...left,
      ]
        .filter(Boolean)
        .join(" ") || undefined,
    );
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
        // An edit is not kept as a draft, so closing would lose it (FR-F06).
        if (
          formRef.current?.querySelector("form")?.dataset.changed &&
          !window.confirm("Thay đổi chưa được lưu. Đóng và bỏ các thay đổi?")
        ) {
          return;
        }
        onClose();
      }}
    >
      {defaults.id ? null : (
        <ScanReceipt queue={queue} onSkip={() => advance("skipped")} />
      )}
      {draft.offered && !shown ? (
        <DraftOffer
          savedAt={draft.offered.savedAt}
          onRestore={draft.restore}
          onDiscard={draft.clear}
        />
      ) : null}
      <div ref={formRef} onChange={draft.onChange}>
        {queue.waiting
          ? null
          : children({
              key: shown?.id ?? (restored ? "draft" : "new"),
              defaults: shown?.result
                ? { ...defaults, ...fieldsFromScan(shown.result) }
                : restored
                  ? { ...defaults, ...fieldsFromDraft(restored) }
                  : defaults,
              onDone: (state) => advance("saved", state),
            })}
      </div>
    </RecordSheet>
  );
}

const timeOf = (ms: number) =>
  new Date(ms).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });

/** What was typed last time and never saved. */
function DraftOffer({
  savedAt,
  onRestore,
  onDiscard,
}: {
  savedAt: number;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <div
      role="status"
      className="mx-4 flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
    >
      <span className="flex-1">
        Còn nội dung chưa lưu lúc {timeOf(savedAt)}.
      </span>
      <Button type="button" variant="ghost" size="sm" onClick={onDiscard}>
        Bỏ
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={onRestore}>
        Dùng lại
      </Button>
    </div>
  );
}
