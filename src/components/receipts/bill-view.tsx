"use client";

import { ChevronRight } from "lucide-react";

import { NavLink } from "@/components/manager/nav-link";
import { AddPictures, NOT_CONNECTED } from "@/components/receipts/add-pictures";
import { PictureGrid } from "@/components/receipts/picture-grid";
import { BOOKS } from "@/lib/finance/books";
import { formatDate, formatVND } from "@/lib/format";
import { keepPictures, shownPictures, useOutbox } from "@/lib/receipts/outbox";
import type { Bill } from "@/lib/receipts/queries";
import type { ReceiptOwner } from "@/lib/receipts/types";

const LABELS: Record<ReceiptOwner, string> = {
  income: "Khoản thu",
  expense: "Khoản chi",
  document: "Phiếu kho",
};

/** The list that a record stands in. */
const listOf = ({ owner, book }: Bill["record"]) =>
  owner === "document"
    ? "/inventory/documents"
    : BOOKS[book][owner === "income" ? "incomes" : "expenses"].href;

/** What a record is, and every photo of its bill (FR-F26). */
export function BillView({
  record,
  pictures: kept,
  ready,
  canEdit,
}: Bill & {
  /** Drive is connected. */
  ready: boolean;
  canEdit: boolean;
}) {
  const pictures = shownPictures(record.id, kept, useOutbox());
  return (
    <div className="space-y-4">
      <section className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              {LABELS[record.owner]} {record.number} · {formatDate(record.date)}
            </p>
            <p className="mt-0.5 font-medium break-words">{record.text}</p>
          </div>
          {record.amount !== null ? (
            <p className="text-lg font-semibold whitespace-nowrap tabular-nums">
              {formatVND(record.amount)}
            </p>
          ) : null}
        </div>
        <NavLink
          href={`${listOf(record)}?month=${record.date.slice(0, 7)}`}
          className="mt-2 flex w-fit items-center gap-1 rounded-sm text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring print:hidden pointer-coarse:min-h-11"
        >
          Mở danh sách tháng {Number(record.date.slice(5, 7))}
          <ChevronRight aria-hidden className="size-4" />
        </NavLink>
      </section>
      {pictures.length > 0 ? (
        <PictureGrid
          owner={record.owner}
          record={record.id}
          pictures={pictures}
          canEdit={canEdit}
          className="sm:grid-cols-3 lg:grid-cols-4"
        />
      ) : (
        <p className="panel px-4 py-10 text-center text-sm text-muted-foreground">
          {ready || !canEdit
            ? "Chứng từ này chưa có ảnh hóa đơn."
            : NOT_CONNECTED}
        </p>
      )}
      {canEdit && ready ? (
        <AddPictures
          onPick={(files) =>
            void keepPictures(files, record.owner, [record.id])
          }
        />
      ) : null}
    </div>
  );
}
