"use client";

import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { importItems } from "@/app/(manager)/inventory/actions";
import { FormFooter, FormMessage, SlowNote } from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { StatusBadge } from "@/components/manager/status-badge";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { downloadFile } from "@/lib/finance/export-client";
import { formatDate, formatVND } from "@/lib/format";
import type { DraftLine } from "@/lib/inventory/document-draft";
import {
  importedLines,
  readImport,
  type ImportResult,
  type ImportRow,
} from "@/lib/inventory/import";
import type { Item, ItemCategory } from "@/lib/inventory/types";

const MAX_BYTES = 5 * 1024 * 1024;

/** "24 lon · 480.000 ₫ · HSD 31/12/2026" */
const goodsOf = ({ line }: ImportRow) =>
  line
    ? [
        `${line.quantity} ${line.unit}`,
        line.amount === null ? "chưa có tiền" : formatVND(line.amount),
        line.expiry_date ? `HSD ${formatDate(line.expiry_date)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Chỉ thêm vào danh mục";

/**
 * Items and the goods that are there, from an Excel file (FR-I14). Shows every
 * row before anything is saved. Mount it to open it.
 */
export function ImportSheet({
  items,
  categories,
  onClose,
  onDone,
}: {
  items: Item[];
  categories: ItemCategory[];
  onClose: () => void;
  /** `lines` are for a receipt that is still to be checked and saved. */
  onDone: (message: string, lines: DraftLine[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"template" | "reading" | null>(null);
  const [pending, startTransition] = useTransition();

  const rows = result?.rows ?? [];
  const bad = rows.filter((row) => row.problem);
  const good = rows.filter((row) => !row.problem);
  const lines = importedLines(rows);
  const added = result?.items ?? [];
  // What needs a correction in the file comes first.
  const { visible, more } = useRowLimit([...bad, ...good]);

  async function read(picked: File) {
    setError(undefined);
    setResult(null);
    setFile(picked.name);
    if (!/\.xlsx$/i.test(picked.name)) {
      setError(
        "Chỉ nhận file Excel .xlsx. File .xls cũ hãy lưu lại thành .xlsx.",
      );
      return;
    }
    if (picked.size > MAX_BYTES) {
      setError("File quá lớn (tối đa 5 MB).");
      return;
    }
    setBusy("reading");
    try {
      const { readSheet } = await import("read-excel-file/browser");
      setResult(readImport(await readSheet(picked), { items, categories }));
    } catch {
      setError("Không đọc được file này. Hãy dùng file mẫu rồi thử lại.");
    }
    setBusy(null);
  }

  function save() {
    if (added.length === 0) {
      onDone("", lines);
      return;
    }
    if (!navigator.onLine) {
      setError("Đang mất mạng nên chưa lưu. Hãy thử lại khi có mạng.");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await importItems(added);
        if (state.ok) onDone(state.message ?? "", lines);
        else setError(state.message);
      } catch {
        // The items keep their ids, so a second try adds none twice.
        setError("Mất kết nối khi đang lưu. Hãy bấm lại khi có mạng.");
      }
    });
  }

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title="Nhập từ Excel"
      description="Thêm nhiều mặt hàng cùng lúc, kèm số hàng đang có trong kho."
      wide
    >
      <div className="flex flex-1 flex-col gap-4 px-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            disabled={busy !== null}
            onClick={async () => {
              setBusy("template");
              setError(
                await downloadFile(
                  "/inventory/items/template",
                  "mau-nhap-mat-hang.xlsx",
                ),
              );
              setBusy(null);
            }}
          >
            {busy === "template" ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <Download aria-hidden />
            )}
            Tải file mẫu
          </Button>
          <Button
            variant={result?.rows ? "outline" : "default"}
            disabled={busy !== null || pending}
            onClick={() => inputRef.current?.click()}
          >
            {busy === "reading" ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <FileSpreadsheet aria-hidden />
            )}
            {file ? "Chọn file khác" : "Chọn file đã điền"}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            aria-label="Chọn file Excel"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              event.target.value = ""; // the corrected file has the same name
              if (picked) void read(picked);
            }}
          />
        </div>

        {result?.rows ? (
          <>
            <p role="status" className="text-sm">
              <span className="font-medium">{file}</span>: {added.length} mặt
              hàng mới, {lines.length} dòng có hàng nhập kho
              {bad.length > 0 ? (
                <span className="text-destructive">
                  , {bad.length} dòng lỗi sẽ bị bỏ qua
                </span>
              ) : null}
              .
            </p>
            <ul className="divide-y rounded-xl border text-sm">
              {visible.map((row) => (
                <li
                  key={row.row}
                  className="flex items-start justify-between gap-3 px-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block font-medium break-words">
                      {row.name}
                    </span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      Dòng {row.row} · {row.problem ?? goodsOf(row)}
                    </span>
                  </span>
                  <span className="shrink-0">
                    {row.problem ? (
                      <StatusBadge label="Lỗi" tone="critical" />
                    ) : row.isNew ? (
                      <StatusBadge label="Hàng mới" tone="info" />
                    ) : (
                      <StatusBadge label="Đã có" tone="good" />
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {more}
          </>
        ) : (
          <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            Tải file mẫu, điền mỗi mặt hàng một dòng rồi chọn file đó ở đây. Bạn
            xem lại từng dòng trước khi lưu.
          </p>
        )}

        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage message={error ?? result?.error} />
          <SlowNote pending={pending} />
          <Button
            className="w-full"
            disabled={pending || busy !== null || good.length === 0}
            onClick={save}
          >
            {pending
              ? "Đang lưu..."
              : added.length > 0
                ? `Thêm ${added.length} mặt hàng${lines.length > 0 ? " và mở phiếu nhập" : ""}`
                : lines.length > 0
                  ? "Mở phiếu nhập để kiểm tra"
                  : "Không có gì để thêm"}
          </Button>
        </FormFooter>
      </div>
    </RecordSheet>
  );
}
