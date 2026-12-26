"use client";

import { Paperclip } from "lucide-react";
import { useState } from "react";

import type { RowAction } from "@/components/finance/record-sheet";
import { PicturesDialog } from "@/components/receipts/pictures-dialog";
import { keepPictures, shownPictures, useOutbox } from "@/lib/receipts/outbox";
import type { PictureBook, ReceiptOwner } from "@/lib/receipts/types";

type Bill = { id: string; title: string };

/**
 * The pictures of bills in a list of records (FR-F26): how many a row has, its menu entry,
 * and the dialog that shows them. Render `dialog` once in the list.
 */
export function usePictures(
  owner: ReceiptOwner,
  { ready, byRecord }: PictureBook,
  canEdit: boolean,
) {
  const outbox = useOutbox();
  const [open, setOpen] = useState<Bill | null>(null);
  const count = (id: string) => shownPictures(id, byRecord[id], outbox).length;

  return {
    /** The photos of a receipt that was just saved go along with its records. */
    keep: ready
      ? (files: File[], ids: string[]) => void keepPictures(files, owner, ids)
      : undefined,
    /** "2 ảnh" of a row; nothing while there are none. */
    badge: (bill: Bill) => {
      const pictures = count(bill.id);
      return pictures > 0 ? (
        <button
          type="button"
          onClick={() => setOpen(bill)}
          aria-label={`Xem ${pictures} ảnh hóa đơn: ${bill.title}`}
          className="flex w-fit shrink-0 items-center gap-1 rounded-sm py-0.5 text-xs whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:-mb-2 pointer-coarse:min-h-10"
        >
          <Paperclip aria-hidden className="size-3.5" />
          {pictures} ảnh
        </button>
      ) : null;
    },
    /** For the menu of a row. */
    action: (bill: Bill): RowAction => ({
      label: count(bill.id) > 0 ? "Xem ảnh hóa đơn" : "Thêm ảnh hóa đơn",
      onSelect: () => setOpen(bill),
    }),
    dialog: open ? (
      <PicturesDialog
        owner={owner}
        record={open.id}
        title={open.title}
        kept={byRecord[open.id]}
        ready={ready}
        canEdit={canEdit}
        onClose={() => setOpen(null)}
      />
    ) : null,
  };
}
