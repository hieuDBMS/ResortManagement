"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { postDocument } from "@/app/(manager)/inventory/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import { askToLeave } from "@/components/manager/ask";
import type { EditorProps } from "@/components/finance/record-editor";
import { RecordSheet } from "@/components/finance/record-sheet";
import { ScanReceipt } from "@/components/finance/scan-receipt";
import { addNotes, useScanQueue } from "@/components/finance/use-scan-queue";
import { useSubmit } from "@/components/finance/use-submit";
import { CountLines, countSummary } from "@/components/inventory/count-lines";
import { DocumentLineCard } from "@/components/inventory/document-lines";
import {
  ItemEditor,
  type ItemDefaults,
} from "@/components/inventory/item-editor";
import {
  ItemPicker,
  type PickerOption,
} from "@/components/inventory/item-picker";
import { Choices, FormSection } from "@/components/inventory/parts";
import { SupplierEditor } from "@/components/inventory/supplier-editor";
import { UnmatchedLine } from "@/components/inventory/unmatched-line";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { payersFor } from "@/lib/finance/boss";
import { departmentOptions } from "@/lib/finance/books";
import { cashDefaults } from "@/lib/finance/forms";
import { monthPeriod } from "@/lib/finance/period";
import type { Department, FinanceCatalogs } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";
import {
  baseQuantity,
  blankLine,
  clearStored,
  countRows,
  hasContent,
  lineTotal,
  nextKey,
  readStored,
  toSentDocument,
  withoutDocument,
  writeStored,
  type DocumentDraft,
  type DraftLine,
} from "@/lib/inventory/document-draft";
import type { PaymentChoice } from "@/lib/inventory/forms";
import {
  draftFromScan,
  spreadAmount,
  unitFor,
} from "@/lib/inventory/receipt-scan";
import { formatStock, round3 } from "@/lib/inventory/stock";
import {
  DOCUMENT_LABELS,
  ISSUE_REASONS,
  RECEIPT_REASONS,
  type InventoryCatalogs,
  type Item,
  type StockData,
  type StockDocumentType,
  type Supplier,
} from "@/lib/inventory/types";
import { keepPictures } from "@/lib/receipts/outbox";
import { newRequestId } from "@/lib/request-id";
import { cn } from "@/lib/utils";

/** Everything the forms of a stock document choose from. */
export type DocumentCatalogs = InventoryCatalogs & {
  stock: StockData;
  suppliers: Supplier[];
  finance: FinanceCatalogs;
  /** Of every area: goods may go to the garden or the ponds, too. */
  departments: Department[];
  today: string;
  /** Google Drive is connected: photos of a receipt are kept (FR-F26). */
  keepsPictures?: boolean;
};

export type DocumentDefaults = Partial<DocumentDraft> & {
  type: StockDocumentType;
};

const DESCRIPTION: Record<StockDocumentType, string> = {
  receipt: "Hàng vào kho, tính theo giá mua.",
  issue: "Hàng ra khỏi kho, tính theo giá bình quân của kho.",
  transfer: "Chuyển hàng giữa hai kho, tổng tồn không đổi.",
  count: "Nhập số đếm được. Tồn kho được sửa theo số đếm khi bạn duyệt.",
};

const options = (rows: Array<{ id: string; name: string }>) =>
  rows.map((row) => ({ value: row.id, label: row.name }));
const choices = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as Array<[T, string]>).map(([value, label]) => ({
    value,
    label,
  }));

function newDraft(
  defaults: DocumentDefaults,
  { warehouses, finance, today }: DocumentCatalogs,
): DocumentDraft {
  const active = warehouses.filter((w) => w.is_active);
  const cash = cashDefaults(finance);
  return {
    id: newRequestId(),
    doc_date: today,
    warehouse_id: active[0]?.id ?? "",
    to_warehouse_id: "",
    supplier_id: "",
    department_id: "",
    reason:
      defaults.type === "receipt"
        ? "purchase"
        : defaults.type === "issue"
          ? "use"
          : "",
    note: "",
    payment: "none",
    expense_category_id: null,
    expense_department_id: "",
    account_id: cash.account_id ?? "",
    payment_method_id: cash.payment_method_id ?? "",
    lines: [],
    counted: {},
    found: [],
    ...defaults,
  };
}

/**
 * Records a receipt, an issue, a transfer or a stock count, or the corrected
 * version of one (FR-I11). Photos fill a new receipt (FR-I13): several are
 * checked and saved one after another, as the finance forms do. Mount it to open it.
 */
export function DocumentEditor({
  catalogs,
  defaults,
  onClose,
  onDone,
}: EditorProps<DocumentCatalogs, DocumentDefaults>) {
  const { warehouses, categories, suppliers, finance, today } = catalogs;
  const { type } = defaults;
  const [initial] = useState(() => newDraft(defaults, catalogs));
  const [draft, setDraft] = useState(initial);
  const { replaces } = draft;
  // An edited document is worked out as if its old version had never been.
  const stock = useMemo(
    () =>
      replaces ? withoutDocument(catalogs.stock, replaces) : catalogs.stock,
    [catalogs.stock, replaces],
  );
  const scannable = type === "receipt" && !replaces;
  const queue = useScanQueue("expense", () => null);
  const [filledFrom, setFilledFrom] = useState<number | null>(null);
  // Only for an empty form: a copy or a chosen item is what was asked for.
  const [offered, setOffered] = useState(() =>
    defaults.lines?.length ? null : readStored(type),
  );
  const [creating, setCreating] = useState<{
    defaults: ItemDefaults;
    /** The line of the receipt that the new item is for. */
    line?: number;
  } | null>(null);
  const [newSupplier, setNewSupplier] = useState<string | null>(null);
  /** In which other month the saved ones are, over all receipts (FR-F27). */
  const [notes, setNotes] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const { state, pending, sent, onSubmit, errors } = useSubmit(
    postDocument,
    (result) => {
      if (catalogs.keepsPictures && result.id) {
        void keepPictures(queue.photos, "document", [result.id]);
      }
      advance("saved", result.message, result.elsewhere);
    },
  );

  /** After a save or a skip: the next receipt of the batch, or close. */
  function advance(
    status: "saved" | "skipped",
    message?: string,
    elsewhere?: string,
  ) {
    if (!replaces) clearStored(type);
    const left = addNotes(notes, elsewhere);
    setNotes(left);
    const { done, saved } = queue.finish(queue.shown?.id, status);
    if (!done) {
      setDraft(newDraft({ type }, catalogs));
      return;
    }
    const what = saved > 0 ? `Đã lưu ${saved} phiếu nhập.` : message;
    onDone([what, ...left].filter(Boolean).join(" ") || undefined);
  }

  // Another photo was read: it fills the form once, then it can be corrected.
  if (queue.shown && queue.shown.id !== filledFrom) {
    const { id, result } = queue.shown;
    setFilledFrom(id);
    setOffered(null);
    const read = result
      ? draftFromScan(result, { items: catalogs.stock.items, suppliers }, today)
      : {};
    // Lines typed before the first photo stay, unless they may be saved already.
    const typed = filledFrom === null && !sent ? draft.lines : [];
    const first = nextKey(read.lines ?? []);
    setDraft({
      ...newDraft({ type }, catalogs),
      warehouse_id: draft.warehouse_id,
      ...read,
      lines: [
        ...(read.lines ?? []),
        ...typed.map((line, index) => ({ ...line, key: first + index })),
      ],
    });
  }

  const set = (patch: Partial<DocumentDraft>) => {
    setOffered(null);
    setDraft((current) => ({ ...current, ...patch }));
  };

  // Phones close a background tab: keep what was entered (NFR-10).
  useEffect(() => {
    // Nothing to keep: untouched, or still there to be edited again.
    if (draft === initial || draft.replaces || !hasContent(draft)) return;
    const timer = setTimeout(() => writeStored(draft), 400);
    return () => clearTimeout(timer);
  }, [draft, initial]);

  const itemOf = useMemo(
    () => new Map(stock.items.map((item) => [item.id, item])),
    [stock.items],
  );
  const availableOf = useMemo(
    () =>
      new Map(
        stock.balances
          .filter((b) => b.warehouse_id === draft.warehouse_id)
          .map((b) => [b.item_id, b.quantity]),
      ),
    [stock.balances, draft.warehouse_id],
  );
  const toCount = useMemo(
    () =>
      type === "count" ? countRows(stock, draft.warehouse_id, draft.found) : [],
    [type, stock, draft.warehouse_id, draft.found],
  );

  const taken = new Map<string, number>();
  for (const line of draft.lines) {
    const item = itemOf.get(line.item_id);
    if (!item) continue;
    const base = baseQuantity(line, item);
    taken.set(item.id, round3((taken.get(item.id) ?? 0) + base));
  }
  const tooMuch =
    (type === "issue" || type === "transfer") &&
    [...taken].some(([id, base]) => base > (availableOf.get(id) ?? 0));
  const total = draft.lines.reduce((sum, l) => sum + (lineTotal(l) ?? 0), 0);

  // The category of the dearest item, until the manager chooses another.
  const dearest = [...draft.lines].sort(
    (a, b) => (lineTotal(b) ?? 0) - (lineTotal(a) ?? 0),
  )[0];
  const proposed = categories.find(
    (c) => c.id === itemOf.get(dearest?.item_id ?? "")?.category_id,
  )?.expense_category_id;
  const expenseCategory = draft.expense_category_id ?? proposed ?? "";

  function pick(item: Item) {
    if (type === "count") {
      if (!toCount.some((row) => row.item.id === item.id)) {
        set({ found: [...draft.found, item.id] });
      }
      focus(`input[id^="count-${item.id}"]`);
      return;
    }
    const key = nextKey(draft.lines);
    set({ lines: [blankLine(key, item), ...draft.lines] });
    focus(`[data-line="${key}"]`);
  }

  /** The new row is in the page after the next render. */
  function focus(selector: string) {
    setTimeout(() =>
      formRef.current?.querySelector<HTMLInputElement>(selector)?.focus(),
    );
  }

  const change = (key: number, patch: Partial<DraftLine>) =>
    set({
      lines: draft.lines.map((line) =>
        line.key === key ? { ...line, ...patch } : line,
      ),
    });

  const pickable: PickerOption[] = stock.items
    .filter((item) => item.is_active || (availableOf.get(item.id) ?? 0) > 0)
    .map((item) => {
      const quantity = availableOf.get(item.id) ?? 0;
      const leaving = type === "issue" || type === "transfer";
      return {
        item,
        hint:
          quantity > 0
            ? `Còn ${formatStock(quantity, item.base_unit)}`
            : leaving
              ? "Hết trong kho này"
              : "Chưa có trong kho",
        disabled: leaving && quantity <= 0,
      };
    });

  const active = warehouses.filter(
    (w) =>
      w.is_active ||
      w.id === replaces?.warehouse_id ||
      w.id === replaces?.to_warehouse_id,
  );
  const unmatched = draft.lines.filter((line) => !line.item_id).length;
  const paperTotal = draft.paper?.total ?? null;
  const count = countSummary(toCount, draft.counted);
  const labels = DOCUMENT_LABELS[type];
  const buying = type === "receipt" && draft.reason === "purchase";
  const activeSuppliers = suppliers.filter(
    (s) => s.is_active || s.id === draft.supplier_id,
  );

  return (
    <RecordSheet
      open
      onOpenChange={async (open) => {
        if (open || pending) return;
        if (
          queue.left > 0 &&
          !(await askToLeave(`Còn ${queue.left} hóa đơn chưa lưu.`))
        ) {
          return;
        }
        onClose();
      }}
      title={replaces ? `Sửa phiếu ${replaces.number}` : labels.create}
      description={
        replaces
          ? "Khi lưu, phiếu mới thay phiếu cũ và tồn kho được tính lại. Phiếu cũ vẫn xem được ở mục Đã xóa."
          : DESCRIPTION[type]
      }
      wide
    >
      {scannable ? (
        <ScanReceipt queue={queue} onSkip={() => advance("skipped")} />
      ) : null}
      {draft.paper && draft.paper.notes.length > 0 ? (
        <ul className="mx-4 list-disc space-y-0.5 pl-4 text-sm text-muted-foreground">
          {draft.paper.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      {offered ? (
        <div
          role="status"
          className="mx-4 flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
        >
          <span className="flex-1">Còn một phiếu chưa lưu.</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              clearStored(type);
              setOffered(null);
            }}
          >
            Bỏ
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setDraft(offered.draft);
              setOffered(null);
            }}
          >
            Dùng lại
          </Button>
        </div>
      ) : null}

      <form
        ref={formRef}
        onSubmit={onSubmit}
        noValidate
        // While the first photos are read there is nothing to check yet.
        className={cn(
          "flex flex-1 flex-col gap-4 px-4",
          queue.waiting && "hidden",
        )}
      >
        <input
          type="hidden"
          name="document"
          value={JSON.stringify(toSentDocument(draft, stock, expenseCategory))}
        />

        {type === "receipt" ? (
          <Choices
            legend="Loại nhập"
            name="reason"
            value={draft.reason as keyof typeof RECEIPT_REASONS}
            onChange={(reason) => set({ reason })}
            options={choices(RECEIPT_REASONS)}
            error={errors.reason}
          />
        ) : null}
        {type === "issue" ? (
          <Choices
            legend="Lý do xuất"
            name="reason"
            value={draft.reason as keyof typeof ISSUE_REASONS}
            onChange={(reason) => set({ reason })}
            options={choices(ISSUE_REASONS)}
            error={errors.reason}
          />
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="warehouse_id"
            label={
              type === "receipt"
                ? "Nhập vào kho"
                : type === "count"
                  ? "Kho kiểm kê"
                  : "Xuất từ kho"
            }
            error={errors.warehouse_id}
          >
            <NativeSelect
              id="warehouse_id"
              value={draft.warehouse_id}
              onChange={(event) =>
                set({
                  warehouse_id: event.target.value,
                  // Lots and counted numbers belong to the other warehouse.
                  counted: {},
                  found: [],
                  lines:
                    type === "receipt"
                      ? draft.lines
                      : draft.lines.map((line) => ({
                          ...line,
                          lot_no: "",
                          expiry_date: "",
                        })),
                })
              }
              placeholder={active.length === 0 ? "Chưa có kho" : undefined}
              options={options(active)}
              {...errorProps("warehouse_id", errors.warehouse_id)}
            />
          </Field>
          {type === "transfer" ? (
            <Field
              id="to_warehouse_id"
              label="Đến kho"
              error={errors.to_warehouse_id}
            >
              <NativeSelect
                id="to_warehouse_id"
                value={draft.to_warehouse_id}
                onChange={(event) =>
                  set({ to_warehouse_id: event.target.value })
                }
                placeholder="Chọn kho nhận"
                options={options(
                  active.filter((w) => w.id !== draft.warehouse_id),
                )}
                {...errorProps("to_warehouse_id", errors.to_warehouse_id)}
              />
            </Field>
          ) : null}
          {type === "issue" ||
          (type === "receipt" && draft.reason === "return") ? (
            <Field
              id="department_id"
              label={
                type === "receipt"
                  ? "Bộ phận trả lại"
                  : draft.reason === "use"
                    ? "Bộ phận nhận"
                    : "Bộ phận (nếu có)"
              }
              error={errors.department_id}
            >
              <NativeSelect
                id="department_id"
                value={draft.department_id}
                onChange={(event) => set({ department_id: event.target.value })}
                placeholder="Chọn bộ phận"
                options={departmentOptions(catalogs.departments)}
                {...errorProps("department_id", errors.department_id)}
              />
            </Field>
          ) : null}
          {buying || draft.reason === "supplier_return" ? (
            <Field
              id="supplier_id"
              label="Nhà cung cấp (nếu có)"
              error={errors.supplier_id}
            >
              <NativeSelect
                id="supplier_id"
                value={draft.supplier_id}
                onChange={(event) => set({ supplier_id: event.target.value })}
                placeholder="Không ghi"
                options={options(activeSuppliers)}
                {...errorProps("supplier_id", errors.supplier_id)}
              />
              {draft.paper?.supplier && !draft.supplier_id ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0 flex-1 basis-40">
                    Trên hóa đơn: {draft.paper.supplier}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setNewSupplier(draft.paper!.supplier)}
                  >
                    Thêm nhà cung cấp này
                  </Button>
                </div>
              ) : null}
            </Field>
          ) : null}
          {type !== "count" ? (
            <Field id="doc_date" label="Ngày" error={errors.doc_date}>
              <Input
                id="doc_date"
                type="date"
                max={today}
                value={draft.doc_date}
                onChange={(event) => set({ doc_date: event.target.value })}
                {...errorProps("doc_date", errors.doc_date)}
              />
              {draft.doc_date &&
              draft.doc_date.slice(0, 7) !== today.slice(0, 7) ? (
                <p className="text-xs text-muted-foreground">
                  Phiếu sẽ nằm ở danh sách{" "}
                  {monthPeriod(draft.doc_date.slice(0, 7)).label.toLowerCase()}.
                  {draft.reason === "purchase" && !replaces
                    ? " Hàng đã đếm trong số tồn đầu thì không nhập lại."
                    : ""}
                </p>
              ) : null}
            </Field>
          ) : null}
        </div>

        <div className="space-y-3">
          <ItemPicker
            inputRef={pickerRef}
            options={pickable}
            onPick={pick}
            onCreate={
              type === "receipt"
                ? (name) => setCreating({ defaults: { name } })
                : undefined
            }
            {...(type === "count"
              ? {
                  label: "Tìm mặt hàng để đếm",
                  placeholder: "Tìm mặt hàng để đếm (tên hoặc mã)",
                }
              : {})}
          />
          {errors.lines ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.lines}
            </p>
          ) : null}
          {type === "count" ? (
            <CountLines
              rows={toCount}
              counted={draft.counted}
              onCount={(key, value) =>
                set({ counted: { ...draft.counted, [key]: value } })
              }
            />
          ) : draft.lines.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              Tìm ở ô trên để thêm mặt hàng. Bấm Enter để thêm, gõ số lượng, rồi
              Enter để tìm món tiếp theo.
            </p>
          ) : (
            <ol
              // Another receipt is another list: its fields start again.
              key={draft.id}
              className="space-y-3"
              aria-label="Mặt hàng trong phiếu"
            >
              {draft.lines.map((line) => {
                const remove = () =>
                  set({ lines: draft.lines.filter((l) => l.key !== line.key) });
                if (!line.item_id) {
                  const others = draft.lines.filter((l) => l.key !== line.key);
                  const spread = spreadAmount(others, line.amount ?? 0);
                  return (
                    <UnmatchedLine
                      key={line.key}
                      line={line}
                      options={pickable}
                      onPick={(item) =>
                        change(line.key, {
                          item_id: item.id,
                          unit: unitFor(item, line.paper?.unit ?? ""),
                        })
                      }
                      onCreate={(name) =>
                        setCreating({
                          defaults: { name, base_unit: line.paper?.unit },
                          line: line.key,
                        })
                      }
                      onSpread={
                        line.amount && spread !== others
                          ? () => set({ lines: spread })
                          : undefined
                      }
                      onRemove={remove}
                    />
                  );
                }
                const item = itemOf.get(line.item_id);
                // Just created: it comes with the next refresh of the screen.
                if (!item) return null;
                return (
                  <DocumentLineCard
                    key={line.key}
                    type={type}
                    line={line}
                    item={item}
                    available={availableOf.get(item.id) ?? 0}
                    others={round3(
                      (taken.get(item.id) ?? 0) - baseQuantity(line, item),
                    )}
                    lots={stock.lots.filter(
                      (lot) =>
                        lot.item_id === item.id &&
                        lot.warehouse_id === draft.warehouse_id,
                    )}
                    onChange={(patch) => change(line.key, patch)}
                    onRemove={remove}
                    onNext={() => pickerRef.current?.focus()}
                    onAddUnit={(name) =>
                      setCreating({
                        defaults: {
                          ...item,
                          units: [...item.units, { name, factor: 0 }],
                        },
                      })
                    }
                  />
                );
              })}
            </ol>
          )}
        </div>

        {buying ? (
          <FormSection
            title="Tiền hàng"
            hint="Ghi luôn khoản chi từ phiếu này, hoặc bỏ qua nếu khoản chi đã được ghi ở màn hình Khoản chi."
          >
            <Choices<PaymentChoice>
              legend="Khoản chi"
              name="payment"
              value={draft.payment}
              onChange={(payment) => set({ payment })}
              options={[
                { value: "none", label: "Không ghi" },
                { value: "draft", label: "Còn nợ nhà cung cấp" },
                { value: "paid", label: "Đã trả tiền" },
              ]}
            />
            {replaces?.expense_number ? (
              <p
                className={cn(
                  "text-sm",
                  draft.payment === "none"
                    ? "text-destructive"
                    : "text-muted-foreground",
                )}
              >
                {draft.payment === "none"
                  ? `Khoản chi ${replaces.expense_number} sẽ bị xóa khi lưu.`
                  : `Khoản chi ${replaces.expense_number} được cập nhật theo phiếu này.`}
              </p>
            ) : null}
            {draft.payment !== "none" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="expense_category_id"
                  label="Hạng mục chi"
                  error={errors.expense_category_id}
                >
                  <NativeSelect
                    id="expense_category_id"
                    value={expenseCategory}
                    onChange={(event) =>
                      set({ expense_category_id: event.target.value })
                    }
                    placeholder="Chọn hạng mục"
                    options={options(finance.expenseCategories)}
                    {...errorProps(
                      "expense_category_id",
                      errors.expense_category_id,
                    )}
                  />
                </Field>
                <Field
                  id="expense_department_id"
                  label="Tính cho bộ phận"
                  error={errors.expense_department_id}
                >
                  <NativeSelect
                    id="expense_department_id"
                    value={draft.expense_department_id}
                    onChange={(event) =>
                      set({ expense_department_id: event.target.value })
                    }
                    placeholder="Chọn bộ phận"
                    options={options(finance.departments)}
                    {...errorProps(
                      "expense_department_id",
                      errors.expense_department_id,
                    )}
                  />
                </Field>
                {draft.payment === "paid" ? (
                  <>
                    <Field id="payment_method_id" label="Phương thức">
                      <NativeSelect
                        id="payment_method_id"
                        value={draft.payment_method_id}
                        onChange={(event) => {
                          const method = finance.paymentMethods.find(
                            (m) => m.id === event.target.value,
                          );
                          set({
                            payment_method_id: event.target.value,
                            account_id:
                              method?.default_account_id ?? draft.account_id,
                          });
                        }}
                        placeholder="—"
                        options={options(finance.paymentMethods)}
                      />
                    </Field>
                    <Field
                      id="account_id"
                      label="Chi từ quỹ"
                      error={errors.account_id}
                    >
                      <NativeSelect
                        id="account_id"
                        value={draft.account_id}
                        onChange={(event) =>
                          set({ account_id: event.target.value })
                        }
                        placeholder="Chọn quỹ"
                        options={options(
                          payersFor(finance.accounts, draft.account_id),
                        )}
                        {...errorProps("account_id", errors.account_id)}
                      />
                    </Field>
                  </>
                ) : null}
              </div>
            ) : null}
          </FormSection>
        ) : null}

        <Field
          id="note"
          label={draft.reason === "other" ? "Lý do cụ thể" : "Ghi chú"}
          error={errors.note}
        >
          <Textarea
            id="note"
            rows={2}
            maxLength={500}
            value={draft.note}
            onChange={(event) => set({ note: event.target.value })}
            {...errorProps("note", errors.note)}
          />
        </Field>

        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage
            ok={state.ok}
            message={
              state.message ??
              (state.errors
                ? "Chưa lưu: hãy xem lại các ô được đánh dấu đỏ."
                : undefined)
            }
          />
          <SlowNote pending={pending} />
          <div className="flex items-center gap-4">
            <p className="min-w-0 flex-1 text-sm tabular-nums">
              {type === "count" ? (
                <>
                  <span className="block text-xs text-muted-foreground">
                    {count.wrong > 0
                      ? `${count.wrong} dòng lệch`
                      : "Không lệch"}
                  </span>
                  <span className="font-semibold">
                    {count.value > 0 ? "+" : ""}
                    {formatVND(count.value)}
                  </span>
                </>
              ) : (
                <>
                  <span className="block text-xs text-muted-foreground">
                    {unmatched > 0
                      ? `${unmatched} dòng chưa chọn mặt hàng`
                      : `${draft.lines.length} mặt hàng`}
                  </span>
                  {type === "receipt" ? (
                    <span className="font-semibold">{formatVND(total)}</span>
                  ) : null}
                  {paperTotal !== null && paperTotal !== total ? (
                    <span className="block text-xs text-destructive">
                      Hóa đơn ghi {formatVND(paperTotal)}
                    </span>
                  ) : null}
                </>
              )}
            </p>
            <Button
              type="submit"
              className="min-w-36"
              disabled={pending || tooMuch}
            >
              {pending
                ? "Đang lưu..."
                : replaces
                  ? "Lưu thay đổi"
                  : type === "count"
                    ? "Duyệt kiểm kê"
                    : `Lưu ${labels.title.toLowerCase()}`}
            </Button>
          </div>
        </FormFooter>
      </form>

      {/* Outside the form above: a form inside a form would submit both. */}
      {creating !== null ? (
        <ItemEditor
          catalogs={{ categories }}
          defaults={creating.defaults}
          onClose={() => setCreating(null)}
          onDone={() => setCreating(null)}
          onSaved={(id) => {
            // A unit was added to an item that is in the document already.
            if (creating.defaults.id) return;
            if (creating.line !== undefined) {
              // Its unit is the one on the receipt; the card asks if it differs.
              change(creating.line, { item_id: id });
              return;
            }
            const key = nextKey(draft.lines);
            set({
              lines: [
                // The unit is set below, once the item has arrived.
                {
                  key,
                  item_id: id,
                  unit: "",
                  quantity: "",
                  unit_price: null,
                  amount: null,
                  lot_no: "",
                  expiry_date: "",
                },
                ...draft.lines,
              ],
            });
          }}
        />
      ) : null}
      {newSupplier !== null ? (
        <SupplierEditor
          defaults={{ name: newSupplier }}
          onClose={() => setNewSupplier(null)}
          onDone={() => setNewSupplier(null)}
          onSaved={(supplier_id) => set({ supplier_id })}
        />
      ) : null}
    </RecordSheet>
  );
}
