"use client";

import { Camera, FileUp, Loader2, ScanText } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { scanFinanceDocument } from "@/app/(manager)/finance/scan-action";
import { Button } from "@/components/ui/button";
import {
  SCAN_MAX_BYTES,
  type ScanKind,
  type ScanResult,
} from "@/lib/finance/scan";

/** Longest side sent to the model; enough for small print on a receipt. */
const MAX_SIDE = 2000;

/**
 * Shrinks a photo to MAX_SIDE and re-encodes it as JPEG, so a 12 MP phone
 * picture uploads in well under a megabyte. PDFs and files the browser
 * cannot decode are sent as they are.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1_500_000 && file.type !== "image/heic") {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  return blob
    ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
        type: "image/jpeg",
      })
    : file;
}

/**
 * "Chụp hóa đơn": take a photo (or pick an image / PDF) and fill the form
 * below with what was read (FR-F08). The person checks before saving.
 */
export function ScanReceipt({
  kind,
  onScanned,
}: {
  kind: ScanKind;
  onScanned: (result: ScanResult) => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<ScanResult>();
  const [preview, setPreview] = useState<string>();

  function scan(picked: File | undefined) {
    if (!picked) return;
    setError(undefined);
    setResult(undefined);
    startTransition(async () => {
      const file = await shrinkImage(picked);
      if (file.size > SCAN_MAX_BYTES) {
        setError("Tệp quá lớn (tối đa 4 MB). Chụp lại hoặc nén tệp.");
        return;
      }
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : undefined;
      });
      const formData = new FormData();
      formData.set("kind", kind);
      formData.set("file", file);
      try {
        const state = await scanFinanceDocument(formData);
        if (state.ok) {
          setResult(state.data);
          onScanned(state.data);
        } else {
          setError(state.message);
        }
      } catch {
        setError("Không gửi được ảnh. Kiểm tra mạng rồi thử lại.");
      }
    });
  }

  const onPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    scan(event.target.files?.[0]);
    event.target.value = ""; // the same file can be picked again
  };

  return (
    <section
      aria-label="Nhập từ ảnh hóa đơn"
      className="mx-4 space-y-3 rounded-md border border-dashed p-3"
    >
      <div className="flex items-start gap-2">
        <ScanText aria-hidden className="mt-0.5 size-4 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Chụp hoặc tải ảnh / PDF hóa đơn để tự điền các ô bên dưới. Kiểm tra
          lại trước khi lưu.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera aria-hidden />
          Chụp hóa đơn
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => fileRef.current?.click()}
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
          accept="image/jpeg,image/png,image/webp,image/gif,image/heic,application/pdf"
          className="hidden"
          aria-label="Chọn tệp hóa đơn"
          onChange={onPick}
        />
      </div>

      <div aria-live="polite" className="space-y-2 text-sm">
        {pending ? (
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
        {result && !pending ? (
          <div className="flex gap-3">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local blob preview
              <img
                src={preview}
                alt="Ảnh hóa đơn vừa đọc"
                className="h-20 w-16 shrink-0 rounded border object-cover"
              />
            ) : null}
            <div className="space-y-1">
              <p role="status">
                Đã điền từ hóa đơn. Hãy kiểm tra các ô bên dưới trước khi lưu.
              </p>
              {result.warnings.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                  {result.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
