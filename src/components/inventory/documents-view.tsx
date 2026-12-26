"use client";

import { ChevronDown, Copy, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useDeferredValue, useState, useTransition } from "react";

import { voidDocument } from "@/app/(manager)/inventory/actions";
import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import { Field, FormMessage, SlowNote } from "@/components/finance/fields";
import {
  Notice,
  RowActions,
  type RowAction,
} from "@/components/finance/record-sheet";
import { CreateMenu } from "@/components/inventory/create-menu";
import type { DocumentCatalogs } from "@/components/inventory/document-editor";
import { DocumentIcon } from "@/components/inventory/parts";
import { useDocumentEditor } from "@/components/inventory/use-document-editor";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { useNewParam } from "@/components/manager/use-new-param";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { usePictures } from "@/components/receipts/use-pictures";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EXPENSE_STATUS } from "@/lib/domain";
import { formatDate, formatVND } from "@/lib/format";
import { copyOf, editOf } from "@/lib/inventory/document-draft";
import { formatDifference, formatStock } from "@/lib/inventory/stock";
import {
  DOCUMENT_LABELS,
  DOCUMENT_STATUS,
  DOCUMENT_TYPES,
  reasonLabel,
  SALE_REASON,
  type StockDocument,
  type StockDocumentType,
} from "@/lib/inventory/types";
import { NO_PICTURES, type PictureBook } from "@/lib/receipts/types";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

/** "Sử dụng · Nhà hàng", "Mua hàng · Đại lý Hải Âu", "Kho tổng → Kho bếp". */
function titleOf(doc: StockDocument): string {
  if (doc.type === "transfer") return `${doc.warehouse} → ${doc.to_warehouse}`;
  if (doc.type === "count") return `Kiểm kê ${doc.warehouse}`;
  return [
    reasonLabel(doc.type, doc.reason),
    doc.type === "receipt" ? (doc.supplier ?? doc.department) : null,
    doc.type === "issue" ? (doc.department ?? doc.supplier) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

const billOf = (doc: StockDocument) => ({
  id: doc.id,
  title: `${doc.number} · ${titleOf(doc)}`,
});

const matches = (doc: StockDocument, query: string) =>
  matchesSearch(
    `${doc.number} ${titleOf(doc)} ${doc.warehouse} ${doc.note ?? ""} ${doc.lines.map((l) => `${l.item} ${l.sku}`).join(" ")}`,
    query,
  );

type Filter = "all" | StockDocumentType | "deleted";

/** The stock documents of a month (FR-I10): find, open, edit, copy, delete. */
export function DocumentsView({
  rows,
  catalogs,
  pictures: pictureBook = NO_PICTURES,
  canEdit,
}: {
  rows: StockDocument[];
  catalogs: DocumentCatalogs;
  /** Photos of the bills of goods received (FR-F26). */
  pictures?: PictureBook;
  canEdit: boolean;
}) {
  const [notice, setNotice] = useState<string>();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
  const [deleting, setDeleting] = useState<StockDocument | null>(null);
  const documents = useDocumentEditor(catalogs, canEdit, setNotice);
  const pictures = usePictures("document", pictureBook, canEdit);
  // "?new=receipt", from the overview and the quick search.
  useNewParam((what) => {
    const type = DOCUMENT_TYPES.find((name) => name === what);
    if (type && canEdit) documents.show({ type });
  }, documents.load);

  const found = rows.filter((doc) => !search || matches(doc, search));
  const inTab = (tab: Filter) =>
    found.filter((doc) =>
      tab === "deleted"
        ? doc.void_reason
        : !doc.void_reason && (tab === "all" || doc.type === tab),
    );
  const deleted = inTab("deleted").length;
  // The last deleted one may have left with the search or the month.
  const tab = filter === "deleted" && deleted === 0 ? "all" : filter;
  const shown = inTab(tab);
  const { visible, more } = useRowLimit(shown);
  const total = (type: StockDocumentType) =>
    shown
      .filter((doc) => doc.type === type && !doc.void_reason)
      .reduce((sum, doc) => sum + doc.total_value, 0);

  function toggle(id: string) {
    setOpenIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** A count compares with one moment: it is deleted and done again. */
  function actionsFor(doc: StockDocument): RowAction[] {
    const actions: RowAction[] = [];
    // What was sold is put right in the income: the goods follow it (FR-I15).
    const own = doc.type !== "count" && doc.reason !== SALE_REASON;
    if (own && !doc.void_reason) {
      actions.push({
        label: "Sửa",
        onSelect: () => documents.open({ ...editOf(doc), type: doc.type }),
      });
    }
    if (own) {
      actions.push({
        label: "Sao chép thành phiếu mới",
        onSelect: () => documents.open({ ...copyOf(doc), type: doc.type }),
      });
    }
    if (doc.type === "receipt") actions.push(pictures.action(billOf(doc)));
    if (!doc.void_reason) {
      actions.push({
        label: "Xóa",
        destructive: true,
        onSelect: () => setDeleting(doc),
      });
    }
    return actions;
  }

  return (
    <div className={cn("space-y-3", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm phiếu kho"
          placeholder="Tìm số phiếu, mặt hàng, nhà cung cấp"
          value={query}
          onValueChange={setQuery}
        />
        {canEdit ? (
          <CreateMenu
            onLoad={documents.load}
            onCreate={(type) => documents.open({ type })}
          />
        ) : null}
      </div>

      <Tabs value={tab} onValueChange={(value) => setFilter(value as Filter)}>
        <TabsList>
          {(["all", ...DOCUMENT_TYPES] as const).map((type) => (
            <TabsTrigger key={type} value={type}>
              {type === "all" ? "Tất cả" : DOCUMENT_LABELS[type].short} (
              {inTab(type).length})
            </TabsTrigger>
          ))}
          {deleted > 0 ? (
            <TabsTrigger value="deleted">Đã xóa ({deleted})</TabsTrigger>
          ) : null}
        </TabsList>
      </Tabs>
      <Notice message={notice} />

      <DataTable<StockDocument>
        rows={visible}
        rowKey={(doc) => doc.id}
        empty="Không có phiếu kho nào trong tháng này."
        detail={(doc) =>
          openIds.has(doc.id) ? (
            <DocumentDetail
              doc={doc}
              actions={canEdit ? actionsFor(doc) : []}
            />
          ) : null
        }
        footer={
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
            <span className="text-muted-foreground">{shown.length} phiếu</span>
            <span className="flex flex-wrap gap-x-6 tabular-nums">
              <span>
                Nhập{" "}
                <span className="font-medium">
                  {formatVND(total("receipt"))}
                </span>
              </span>
              <span>
                Xuất{" "}
                <span className="font-medium">{formatVND(total("issue"))}</span>
              </span>
            </span>
          </div>
        }
        columns={[
          {
            key: "date",
            header: "Ngày",
            phone: "meta",
            cell: (doc) => (
              <span className="whitespace-nowrap">
                <span className="block stacked:mr-2 stacked:inline">
                  {formatDate(doc.doc_date)}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {doc.number}
                </span>
              </span>
            ),
          },
          {
            key: "content",
            header: "Nội dung",
            phone: "title",
            cell: (doc) => (
              <span className="flex items-start gap-3">
                <DocumentIcon type={doc.type} className="max-[359px]:hidden" />
                <span className="min-w-0">
                  <span
                    className={cn(
                      "line-clamp-3 font-medium",
                      doc.void_reason && "line-through",
                    )}
                  >
                    {titleOf(doc)}
                  </span>
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-expanded={openIds.has(doc.id)}
                      aria-label={`${doc.lines.length} mặt hàng của ${doc.number}`}
                      onClick={() => toggle(doc.id)}
                      className="flex max-w-80 min-w-0 items-center gap-1 rounded-sm py-0.5 text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @5xl/table:max-w-lg pointer-coarse:min-h-10 stacked:max-w-full"
                    >
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          "size-3.5 shrink-0 transition-transform",
                          openIds.has(doc.id) && "rotate-180",
                        )}
                      />
                      <span className="line-clamp-1 stacked:line-clamp-2">
                        {doc.lines.length} mặt hàng:{" "}
                        {doc.lines.map((line) => line.item).join(", ")}
                      </span>
                    </button>
                    {pictures.badge(billOf(doc))}
                  </span>
                </span>
              </span>
            ),
          },
          {
            key: "warehouse",
            header: "Kho",
            phone: "meta",
            cell: (doc) => doc.warehouse,
          },
          {
            key: "value",
            header: "Giá trị",
            align: "right",
            phone: "value",
            cell: (doc) => (
              <span
                className={cn(
                  "font-medium",
                  doc.void_reason && "text-muted-foreground line-through",
                )}
              >
                {formatVND(doc.total_value)}
              </span>
            ),
          },
          {
            key: "status",
            header: "Trạng thái",
            phone: "meta",
            cell: (doc) => (
              <span className="flex flex-wrap gap-1.5">
                {doc.void_reason ? (
                  <StatusBadge {...DOCUMENT_STATUS.void} />
                ) : doc.expense ? (
                  <StatusBadge {...EXPENSE_STATUS[doc.expense.status]} />
                ) : (
                  <StatusBadge {...DOCUMENT_STATUS.posted} />
                )}
              </span>
            ),
          },
          ...(canEdit
            ? [
                {
                  key: "actions",
                  header: "",
                  align: "right" as const,
                  className: "w-10",
                  phone: "action" as const,
                  cell: (doc: StockDocument) => (
                    <RowActions label={doc.number} actions={actionsFor(doc)} />
                  ),
                },
              ]
            : []),
        ]}
      />
      {more}

      {documents.editor}
      {pictures.dialog}
      {deleting ? (
        <DeleteDocumentDialog
          doc={deleting}
          onClose={() => setDeleting(null)}
          onDone={(message) => {
            setDeleting(null);
            setNotice(message);
          }}
        />
      ) : null}
    </div>
  );
}

const ACTION_ICON: Record<string, typeof Copy> = {
  Sửa: Pencil,
  Xóa: Trash2,
  "Thêm ảnh hóa đơn": Paperclip,
  "Xem ảnh hóa đơn": Paperclip,
};

/** What a document says, line by line, and what can be done with it. */
function DocumentDetail({
  doc,
  actions,
}: {
  doc: StockDocument;
  actions: RowAction[];
}) {
  const counted = doc.type === "count";
  return (
    <div className="max-w-3xl space-y-2 py-1 text-sm whitespace-normal unstacked:pl-12">
      <ul className="divide-y border-y">
        {doc.lines.map((line) => (
          <li
            key={line.position}
            className="flex items-start justify-between gap-4 py-2"
          >
            <span className="min-w-0">
              <span className="block font-medium">{line.item}</span>
              <span className="block text-xs text-muted-foreground tabular-nums">
                {[
                  line.sku,
                  line.expiry_date
                    ? `HSD ${formatDate(line.expiry_date)}`
                    : null,
                  line.lot_no ? `lô ${line.lot_no}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              {counted ? (
                <>
                  <span className="block font-medium">
                    {line.base_quantity === 0
                      ? "Khớp"
                      : formatDifference(line.base_quantity, line.base_unit)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Sổ {formatStock(line.booked_quantity ?? 0)}, đếm{" "}
                    {formatStock(line.quantity)}
                  </span>
                </>
              ) : (
                <>
                  <span className="block font-medium">
                    {formatStock(line.quantity, line.unit)}
                    {line.factor !== 1 ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        = {formatStock(line.base_quantity, line.base_unit)}
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {formatVND(line.value)}
                  </span>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {[
          doc.note ? `Ghi chú: ${doc.note}` : null,
          doc.expense
            ? `Khoản chi ${doc.expense.number} (${EXPENSE_STATUS[doc.expense.status].label.toLowerCase()})`
            : null,
          doc.created_by_name ? `Lập bởi ${doc.created_by_name}` : null,
          doc.void_reason ? `Đã xóa: ${doc.void_reason}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {actions.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {actions.map(({ label, onSelect, destructive }) => {
            const Icon = ACTION_ICON[label] ?? Copy;
            return (
              <Button
                key={label}
                variant="outline"
                size="sm"
                className={cn(
                  "max-sm:flex-1",
                  destructive && "text-destructive hover:text-destructive",
                )}
                onClick={onSelect}
              >
                <Icon aria-hidden />
                {label === "Sao chép thành phiếu mới" ? "Sao chép" : label}
              </Button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function DeleteDocumentDialog({
  doc,
  onClose,
  onDone,
}: {
  doc: StockDocument;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [deleteExpense, setDeleteExpense] = useState(true);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function confirm() {
    if (!navigator.onLine) {
      setError("Đang mất mạng nên chưa xóa. Hãy thử lại khi có mạng.");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await voidDocument(
          doc.id,
          reason,
          Boolean(doc.expense) && deleteExpense,
        );
        if (state.ok) onDone(state.message);
        else setError(state.message);
      } catch {
        // Deleting twice changes nothing more.
        setError("Không kết nối được máy chủ. Hãy bấm lại khi có mạng.");
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xóa phiếu {doc.number}?</DialogTitle>
          <DialogDescription>
            {titleOf(doc)} · {formatVND(doc.total_value)}. Tồn kho trở lại như
            chưa có phiếu này. Phiếu vẫn xem lại được ở mục Đã xóa.
          </DialogDescription>
        </DialogHeader>
        <form
          id="delete-document"
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            confirm();
          }}
        >
          <Field id="void_reason" label="Lý do (nếu có)">
            <Input
              id="void_reason"
              autoComplete="off"
              maxLength={500}
              placeholder="Ví dụ: nhập nhầm số lượng"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {doc.expense ? (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-primary"
                checked={deleteExpense}
                onChange={(event) => setDeleteExpense(event.target.checked)}
              />
              <span>
                <span className="block font-medium">
                  Xóa luôn khoản chi {doc.expense.number}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {formatVND(doc.expense.amount)},{" "}
                  {EXPENSE_STATUS[doc.expense.status].label.toLowerCase()}. Xóa
                  vĩnh viễn, số dư quỹ được tính lại.
                </span>
              </span>
            </label>
          ) : null}
        </form>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            type="submit"
            form="delete-document"
            variant="destructive"
            disabled={pending}
          >
            {pending ? "Đang xóa..." : "Xóa phiếu"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
