"use client";

import { FileText, ImageOff, Loader2, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { removePicture } from "@/app/(manager)/finance/receipts/actions";
import { ask } from "@/components/manager/ask";
import { Button } from "@/components/ui/button";
import {
  dropPicture,
  forgetSent,
  type ShownPicture,
} from "@/lib/receipts/outbox";
import type { ReceiptOwner } from "@/lib/receipts/types";
import { cn } from "@/lib/utils";

/**
 * The pictures of one record (FR-F26). A tap opens one on its own, where the phone's own
 * fingers can make it larger. Managers can take one away.
 */
export function PictureGrid({
  owner,
  record,
  pictures,
  canEdit,
  className,
}: {
  owner: ReceiptOwner;
  record: string;
  pictures: ShownPicture[];
  canEdit: boolean;
  className?: string;
}) {
  const [error, setError] = useState<string>();
  const [removing, startRemoving] = useTransition();

  async function remove(picture: ShownPicture) {
    const sure = await ask({
      title: "Bỏ ảnh này khỏi chứng từ?",
      yes: "Bỏ ảnh",
      destructive: true,
    });
    if (!sure) return;
    setError(undefined);
    startRemoving(async () => {
      if (picture.waiting) return dropPicture(picture.waiting);
      try {
        const state = await removePicture(owner, record, picture.id);
        if (state.ok) forgetSent(record, picture.id);
        else setError(state.message);
      } catch {
        setError("Không kết nối được máy chủ nên chưa bỏ ảnh. Hãy thử lại.");
      }
    });
  }

  return (
    <div className="space-y-2">
      <ul
        aria-label="Ảnh hóa đơn"
        aria-busy={removing}
        className={cn("grid grid-cols-2 gap-3", className)}
      >
        {pictures.map((picture, index) => (
          <li key={picture.id} className="min-w-0 space-y-1">
            <a
              href={picture.src}
              target="_blank"
              rel="noreferrer"
              className="relative block aspect-3/4 overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Picture picture={picture} number={index + 1} />
            </a>
            <div className="flex min-h-8 items-center gap-2 text-xs text-muted-foreground">
              <span className="min-w-0 flex-1 break-words">
                {picture.waiting
                  ? (picture.waiting.refused ?? "Đang chờ gửi lên Drive")
                  : `Ảnh ${index + 1}`}
              </span>
              {canEdit ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  aria-label={`Bỏ ảnh ${index + 1}`}
                  disabled={removing}
                  onClick={() => remove(picture)}
                >
                  <Trash2 aria-hidden />
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Picture({
  picture,
  number,
}: {
  picture: ShownPicture;
  number: number;
}) {
  const [status, setStatus] = useState<"loading" | "shown" | "failed">(
    "loading",
  );
  const middle =
    "absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted-foreground";
  if (picture.type === "application/pdf") {
    return (
      <span className={middle}>
        <FileText aria-hidden className="size-8" />
        <span className="line-clamp-4 break-words">{picture.name}</span>
        <span className="font-medium text-foreground">Mở tệp PDF</span>
      </span>
    );
  }
  return (
    <>
      {status === "loading" ? (
        <span className={middle}>
          <Loader2
            aria-hidden
            className="size-5 animate-spin motion-reduce:animate-none"
          />
        </span>
      ) : null}
      {status === "failed" ? (
        <span className={middle}>
          <ImageOff aria-hidden className="size-6" />
          Chưa mở được ảnh. Bấm để thử lại.
        </span>
      ) : (
        // Private and already small: nothing for next/image to do.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={picture.src}
          src={picture.src}
          alt={`Ảnh hóa đơn ${number}`}
          loading="lazy"
          onLoad={() => setStatus("shown")}
          onError={() => setStatus("failed")}
          className="absolute inset-0 size-full object-contain"
        />
      )}
    </>
  );
}
