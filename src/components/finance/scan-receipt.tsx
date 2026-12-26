"use client";

import {
  Camera,
  FileUp,
  Loader2,
  RotateCw,
  ScanText,
  Split,
} from "lucide-react";
import { useRef } from "react";

import {
  MAX_BATCH,
  type ScanItem,
  type ScanQueue,
} from "@/components/finance/use-scan-queue";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import type { Labelled } from "@/lib/domain";
import { LOOK_AGAIN } from "@/lib/finance/scan";
import { prepareScan } from "@/lib/finance/scan-client";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const ITEM_STATUS: Record<ScanItem["status"], Labelled> = {
  waiting: { label: "Chờ đọc", tone: "neutral" },
  reading: { label: "Đang đọc", tone: "info" },
  ready: { label: "Chưa lưu", tone: "warning" },
  failed: { label: "Không đọc được", tone: "critical" },
  saved: { label: "Đã lưu", tone: "good" },
  skipped: { label: "Bỏ qua", tone: "neutral" },
};

/** "2/3 trong ảnh · HĐ 170008" for a receipt that shares its photo with others. */
function partLabel({ part, result }: ScanItem): string {
  if (!part) return "";
  const number = result?.document_number;
  return `${part.index + 1}/${part.count} trong ảnh${number ? ` · HĐ ${number}` : ""}`;
}

/** The photos of a receipt, one for each page of the purchase book. */
const previewsOf = (item: ScanItem) => [
  ...new Set((item.pages ?? [item]).flatMap(({ preview }) => preview ?? [])),
];

/**
 * "Chụp hóa đơn": take a photo (or pick images / PDFs) and fill the form
 * below with what was read (FR-F08). Several files (FR-F10), or several
 * receipts in one photo (FR-F14), are checked and saved one by one.
 */
export function ScanReceipt({
  queue,
  onSkip,
}: {
  queue: ScanQueue;
  /** Leaves the receipt in the form unsaved and goes to the next one. */
  onSkip: () => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { items, batch } = queue;
  const reading = items.some(
    (item) => item.status === "reading" || item.status === "waiting",
  );
  const busy = !batch && reading;
  const shown = items.find((item) => item.id === queue.shown?.id);
  const result = shown?.result;
  const error = batch ? shown?.error : items[0]?.error;

  const onPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    queue.pick(Array.from(event.target.files ?? []));
    event.target.value = ""; // the same file can be picked again
  };

  return (
    <section
      aria-label="Nhập từ ảnh hóa đơn"
      className="mx-4 space-y-3 rounded-md border border-dashed p-3"
    >
      <div className="flex items-start gap-2">
        <ScanText
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
        />
        <p className="text-sm text-muted-foreground">
          Chụp hoặc tải ảnh / PDF hóa đơn để tự điền các ô bên dưới. Có thể chọn
          nhiều ảnh cùng lúc (tối đa {MAX_BATCH}); một ảnh có nhiều hóa đơn sẽ
          được tách ra từng hóa đơn.
          {queue.kind === "expense"
            ? " Trang sổ không ghi ngày được gộp vào ngày của trang trước."
            : null}{" "}
          Kiểm tra lại trước khi lưu.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="max-sm:flex-1"
          size="sm"
          disabled={busy}
          onClick={() => {
            prepareScan();
            cameraRef.current?.click();
          }}
        >
          <Camera aria-hidden />
          Chụp hóa đơn
        </Button>
        <Button
          type="button"
          variant="outline"
          className="max-sm:flex-1"
          size="sm"
          disabled={busy}
          onClick={() => {
            prepareScan();
            fileRef.current?.click();
          }}
        >
          <FileUp aria-hidden />
          Chọn ảnh / PDF
        </Button>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          aria-label="Chụp ảnh hóa đơn"
          onChange={onPick}
        />
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/heic,application/pdf"
          className="hidden"
          aria-label="Chọn tệp hóa đơn"
          onChange={onPick}
        />
      </div>

      {batch ? (
        <ol
          aria-label="Các hóa đơn đã chọn"
          className="max-h-64 divide-y overflow-y-auto rounded-md border text-sm"
        >
          {items.map((item, index) => (
            <li
              key={item.id}
              aria-current={item.id === shown?.id ? "step" : undefined}
              className={cn(
                "flex items-center gap-3 px-3 py-2",
                item.id === shown?.id && "bg-muted font-medium",
              )}
            >
              {/* Two lines on each side: on a phone there is no room for the
                  name, the number, the amount and the status in one line. */}
              <span className="min-w-0 flex-1">
                <span className="block truncate">
                  {index + 1}.{" "}
                  {[
                    ...new Set(
                      (item.pages ?? [item]).map(({ file }) => file.name),
                    ),
                  ].join(" + ")}
                </span>
                {item.part ? (
                  <span className="block truncate text-xs font-normal text-muted-foreground">
                    {partLabel(item)}
                  </span>
                ) : null}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {item.result?.amount ? (
                  <span className="tabular-nums">
                    {formatVND(item.result.amount)}
                  </span>
                ) : null}
                <StatusBadge {...ITEM_STATUS[item.status]} />
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      <div aria-live="polite" className="space-y-2 text-sm">
        {queue.limited ? (
          <p className="text-destructive">
            Mỗi lần tối đa {MAX_BATCH} ảnh; các ảnh còn lại chưa được thêm.
          </p>
        ) : null}
        {busy || queue.waiting ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Đang đọc hóa đơn...
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : null}
        {shown && (result || batch) ? (
          <div className="flex flex-wrap gap-3">
            {previewsOf(shown).map((preview, index, all) => (
              <a
                key={preview}
                href={preview}
                target="_blank"
                rel="noreferrer"
                className="shrink-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                <img
                  src={preview}
                  alt={
                    all.length > 1
                      ? `Trang ${index + 1} vừa đọc (mở ảnh lớn)`
                      : "Ảnh hóa đơn vừa đọc (mở ảnh lớn)"
                  }
                  className="h-20 w-16 rounded border object-cover"
                />
              </a>
            ))}
            <div className="min-w-40 flex-1 space-y-1">
              <p role="status">
                {batch
                  ? `Hóa đơn ${items.indexOf(shown) + 1}/${items.length}${
                      shown.part && result?.document_number
                        ? ` · HĐ ${result.document_number}`
                        : ""
                    }: `
                  : null}
                {result
                  ? "Đã điền từ hóa đơn. Hãy kiểm tra các ô bên dưới trước khi lưu."
                  : shown.part
                    ? "Một hóa đơn trong ảnh này không đọc được. Nhập tay các ô bên dưới, hoặc bỏ qua rồi chụp riêng hóa đơn đó."
                    : "Nhập tay các ô bên dưới, đọc lại hoặc bỏ qua."}
              </p>
              {result && result.warnings.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                  {result.warnings.map((warning) => (
                    <li
                      key={warning}
                      // A figure that may be wrong stands out from the notes.
                      className={cn(
                        warning.endsWith(LOOK_AGAIN) &&
                          "text-sm font-medium text-foreground",
                      )}
                    >
                      {warning}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}
        {shown && (batch || shown.pages) ? (
          <div className="flex flex-wrap gap-2">
            {shown.pages ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => queue.split(shown.id)}
              >
                <Split aria-hidden />
                Tách lại từng trang
              </Button>
            ) : null}
            {/* Reading the photo again would repeat its other receipts. */}
            {shown.status === "failed" && !shown.part ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => queue.retry(shown.id)}
              >
                <RotateCw aria-hidden />
                Đọc lại
              </Button>
            ) : null}
            {batch ? (
              <Button type="button" variant="ghost" size="sm" onClick={onSkip}>
                Bỏ qua hóa đơn này
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
