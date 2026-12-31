"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { saveRequest } from "@/app/(manager)/purchasing/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import type { EditorProps } from "@/components/finance/record-editor";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { ItemCard, type LinkState } from "@/components/purchasing/item-card";
import { QuickFill } from "@/components/purchasing/quick-fill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { departmentOptions } from "@/lib/finance/books";
import { MAX_ITEMS, parseQuantity } from "@/lib/finance/items";
import type { Department } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";
import {
  addBlank,
  addLines,
  clearPurchaseDraft,
  draftFrom,
  isFilled,
  newDraft,
  readStoredDraft,
  storeDraft,
  suggestedTitle,
  toSent,
  withInfo,
  type DraftItem,
  type RequestDraft,
} from "@/lib/purchasing/draft";
import { cleanUrl } from "@/lib/purchasing/forms";
import { fetchLinks, LINKS_PER_CALL } from "@/lib/purchasing/link-client";
import type { PastedLine } from "@/lib/purchasing/paste";
import {
  lineAmount,
  withoutPrice,
  type PurchaseRequest,
} from "@/lib/purchasing/types";

export type RequestCatalogs = { departments: Department[] };
export type RequestDefaults = {
  /** Without it, a new request is written. */
  request?: PurchaseRequest;
  onSaved?: (id: string) => void;
};

/** Writes or changes a purchase request (FR-P01, FR-P02). Mount it to open it. */
export function RequestEditor({
  catalogs: { departments },
  defaults: { request, onSaved },
  onClose,
  onDone,
}: EditorProps<RequestCatalogs, RequestDefaults>) {
  const isNew = !request;
  const [draft, setDraft] = useState<RequestDraft>(() =>
    request ? draftFrom(request) : newDraft(),
  );
  const { items } = draft;
  const [offered, setOffered] = useState(() =>
    isNew ? readStoredDraft() : null,
  );
  const [links, setLinks] = useState<Record<number, LinkState>>({});
  /** The address last read for an item: leaving its field does not repeat it. */
  const [firstUrls] = useState(
    () => new Map(items.map((item) => [item.key, cleanUrl(item.url)])),
  );
  const readUrls = useRef(firstUrls);
  const list = useRef<HTMLUListElement>(null);
  const { state, pending, onSubmit, errors } = useSubmit(
    saveRequest,
    (result) => {
      if (isNew) clearPurchaseDraft();
      if (result.id) onSaved?.(result.id);
      onDone(result.message);
    },
  );

  // A new list survives a reload or a closed tab (NFR-10).
  useEffect(() => {
    if (!isNew || pending || state.ok || !items.some(isFilled)) return;
    const timer = setTimeout(() => storeDraft(draft), 400);
    return () => clearTimeout(timer);
  }, [isNew, pending, state.ok, items, draft]);

  const set = (patch: Partial<RequestDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const setItem = (key: number, change: (item: DraftItem) => DraftItem) =>
    setDraft((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.key === key ? change(item) : item,
      ),
    }));

  /** Reads the pages a few at a time; each fills its item when it is there. */
  async function readPages(wanted: DraftItem[]) {
    const targets = wanted.flatMap(({ key, url }) => {
      const address = cleanUrl(url);
      return address ? [{ key, url: address }] : [];
    });
    if (targets.length === 0) return;
    for (const { key, url } of targets) readUrls.current.set(key, url);
    const note = (group: typeof targets, state: LinkState) =>
      setLinks((current) => ({
        ...current,
        ...Object.fromEntries(group.map(({ key }) => [key, state])),
      }));
    note(targets, "reading");
    for (let i = 0; i < targets.length; i += LINKS_PER_CALL) {
      const group = targets.slice(i, i + LINKS_PER_CALL);
      const found = await fetchLinks(group.map(({ url }) => url));
      // An address changed meanwhile: the answer is about another product.
      const current = group.flatMap(({ key, url }, at) =>
        readUrls.current.get(key) === url ? [{ key, url, at }] : [],
      );
      for (const { key, at } of current) {
        if (found) setItem(key, (item) => withInfo(item, found[at]));
        else readUrls.current.delete(key); // leaving the field tries again
      }
      note(current, found ? "read" : "failed");
    }
  }

  function takeLines(lines: PastedLine[]): string {
    const room = lines.slice(
      0,
      Math.max(0, MAX_ITEMS - items.filter(isFilled).length),
    );
    const left = lines.length - room.length;
    if (room.length === 0) return `Đã đủ ${MAX_ITEMS} món, không thêm được.`;
    const next = addLines(items, room);
    set({ items: next });
    setOffered(null);
    void readPages(next.slice(-room.length));
    return (
      `Đã thêm ${room.length} món, hãy kiểm tra lại bên dưới.` +
      (left > 0 ? ` Bỏ ${left} món vì tối đa ${MAX_ITEMS}.` : "")
    );
  }

  const total = items.reduce((sum, item) => {
    const quantity = parseQuantity(item.quantity) ?? 0;
    return sum + (lineAmount({ quantity, unit_price: item.unit_price }) ?? 0);
  }, 0);
  const unknown = withoutPrice(items);
  const reading = Object.values(links).includes("reading");

  return (
    <RecordSheet
      open
      wide
      onOpenChange={(open) => !open && !pending && onClose()}
      title={request ? `Sửa đề xuất ${request.number}` : "Đề xuất mua hàng"}
      description={
        request
          ? "Lưu xong, đề xuất được gửi lại để duyệt."
          : "Dán link hoặc danh sách, kiểm tra lại rồi gửi để duyệt."
      }
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="request_id" value={draft.request_id} />
        <input
          type="hidden"
          name="request"
          value={JSON.stringify(toSent(draft))}
        />
        {offered ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          >
            <span className="flex-1">
              Còn một đề xuất chưa gửi ({offered.items.length} món).
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                clearPurchaseDraft();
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
                setDraft(offered);
                setOffered(null);
                // The tab closed before these were read.
                void readPages(offered.items.filter((item) => !item.name));
              }}
            >
              Dùng lại
            </Button>
          </div>
        ) : null}

        <QuickFill onLines={takeLines} />

        <section aria-label="Danh sách cần mua" className="space-y-3">
          {items.length > 0 ? (
            <ul ref={list} className="space-y-3">
              {items.map((item, index) => (
                <ItemCard
                  key={item.key}
                  item={item}
                  index={index}
                  link={links[item.key]}
                  onChange={(patch) =>
                    setItem(item.key, (current) => ({ ...current, ...patch }))
                  }
                  onLink={() => {
                    if (readUrls.current.get(item.key) !== cleanUrl(item.url)) {
                      void readPages([item]);
                    }
                  }}
                  onRemove={() =>
                    set({ items: items.filter((i) => i.key !== item.key) })
                  }
                />
              ))}
            </ul>
          ) : null}
          {errors.items ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.items}
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="w-full border-dashed"
            disabled={items.length >= MAX_ITEMS}
            onClick={() => {
              const next = addBlank(items);
              set({ items: next });
              const { key } = next[next.length - 1];
              requestAnimationFrame(() =>
                list.current
                  ?.querySelector<HTMLInputElement>(`[data-item="${key}"]`)
                  ?.focus(),
              );
            }}
          >
            <Plus aria-hidden />
            Thêm món bằng tay
          </Button>
        </section>

        <Field id="title" label="Tên đề xuất" error={errors.title}>
          <Input
            id="title"
            autoComplete="off"
            maxLength={200}
            // Used as it is when nothing is typed.
            placeholder={suggestedTitle(draft) || "Ví dụ: Mua khăn cho phòng"}
            value={draft.title}
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        <Field id="reason" label="Lý do cần mua">
          <Textarea
            id="reason"
            rows={2}
            maxLength={1000}
            value={draft.reason}
            onChange={(event) => set({ reason: event.target.value })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="department_id" label="Bộ phận">
            <NativeSelect
              id="department_id"
              value={draft.department_id}
              onChange={(event) => set({ department_id: event.target.value })}
              placeholder="Không chọn"
              options={departmentOptions(departments)}
            />
          </Field>
          <Field id="needed_by" label="Cần trước ngày" error={errors.needed_by}>
            <Input
              id="needed_by"
              type="date"
              value={draft.needed_by}
              onChange={(event) => set({ needed_by: event.target.value })}
              {...errorProps("needed_by", errors.needed_by)}
            />
          </Field>
        </div>

        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <div className="flex items-center justify-between gap-4">
            <p className="min-w-0 text-sm">
              <span className="block text-xs text-muted-foreground">
                {items.length} món
                {unknown > 0 ? `, ${unknown} chưa có giá` : ""}
              </span>
              <span className="text-lg font-semibold tabular-nums">
                {formatVND(total)}
              </span>
            </p>
            <Button type="submit" disabled={pending || reading}>
              {pending
                ? "Đang gửi..."
                : reading
                  ? "Đang đọc link..."
                  : request
                    ? "Lưu và gửi duyệt"
                    : "Gửi đề xuất"}
            </Button>
          </div>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}
