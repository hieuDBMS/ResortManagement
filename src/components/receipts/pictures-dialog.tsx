"use client";

import { AddPictures, NOT_CONNECTED } from "@/components/receipts/add-pictures";
import { PictureGrid } from "@/components/receipts/picture-grid";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { keepPictures, shownPictures, useOutbox } from "@/lib/receipts/outbox";
import type { Receipt, ReceiptOwner } from "@/lib/receipts/types";

/** The pictures of the bill of one record, and adding more (FR-F26). */
export function PicturesDialog({
  owner,
  record,
  title,
  kept,
  ready,
  canEdit,
  onClose,
}: {
  owner: ReceiptOwner;
  record: string;
  /** What the record is, "PC-2612-0004 · Nước đá". */
  title: string;
  kept: Receipt[] | undefined;
  /** Drive is connected. */
  ready: boolean;
  canEdit: boolean;
  onClose: () => void;
}) {
  const pictures = shownPictures(record, kept, useOutbox());
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Ảnh hóa đơn</DialogTitle>
          <DialogDescription className="break-words">{title}</DialogDescription>
        </DialogHeader>
        {pictures.length > 0 ? (
          <PictureGrid
            owner={owner}
            record={record}
            pictures={pictures}
            canEdit={canEdit}
            className="sm:grid-cols-3"
          />
        ) : (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            {ready || !canEdit
              ? "Khoản này chưa có ảnh hóa đơn."
              : NOT_CONNECTED}
          </p>
        )}
        {canEdit && ready ? (
          <AddPictures
            onPick={(files) => void keepPictures(files, owner, [record])}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
