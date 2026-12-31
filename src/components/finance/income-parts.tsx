"use client";

import { Merge, Plus, Trash2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { Checked } from "@/components/checked";
import { AmountFields } from "@/components/finance/items-editor";
import { SourceSelect } from "@/components/finance/source-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  amountOf,
  blankItem,
  finishedItems,
  itemsOf,
  startAmount,
  toDraftItems,
  type AmountDraft,
  type SentItem,
} from "@/lib/finance/amount-draft";
import { describeSale, saleExample, type KnownItem } from "@/lib/finance/sales";
import type { FinanceCatalogs } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/** A part as a scan or a draft gives it; what is missing is still to be filled in. */
export type PartDefaults = {
  category_id?: string;
  amount?: number;
  description: string;
  items?: SentItem[];
};

export type DraftPart = {
  key: number;
  category_id: string;
  money: AmountDraft;
  description: string;
};

/** The parts of a receipt only have to agree with it together, not each by itself. */
const startMoney = (part: Pick<PartDefaults, "amount" | "items">) => ({
  ...startAmount({ ...part, amount: part.amount || undefined }),
  expected: undefined,
});

export const toDraftParts = (parts: PartDefaults[]): DraftPart[] =>
  parts.map((part, key) => ({
    key,
    category_id: part.category_id ?? "",
    money: startMoney(part),
    description: part.description,
  }));

const blankPart = (key: number, like?: DraftPart): DraftPart => ({
  key,
  category_id: "",
  money: { ...startMoney({}), itemized: like?.money.itemized ?? true },
  description: "",
});

/** One income in two: the first part keeps everything, the second is still empty. */
export function splitInTwo(part: Omit<DraftPart, "key">): DraftPart[] {
  const first = {
    ...part,
    key: 0,
    money: { ...part.money, expected: undefined },
  };
  return [first, blankPart(1, first)];
}

const totalOf = (parts: DraftPart[]) =>
  parts.reduce((sum, { money }) => sum + (amountOf(money) ?? 0), 0);

/** All parts as one income again. Among lists, a part with only a total is one line. */
export function mergeMoney(
  parts: DraftPart[],
  nameOf: (id: string) => string,
): AmountDraft {
  if (!parts.some(({ money }) => money.itemized)) {
    return {
      ...startMoney({}),
      itemized: false,
      total: totalOf(parts) || null,
    };
  }
  const items = parts.flatMap(({ category_id, description, money }) =>
    money.itemized
      ? (itemsOf(money) ?? [])
      : money.total
        ? [
            {
              name: description.trim() || nameOf(category_id) || "Khoản khác",
              quantity: 1,
              unit: "",
              unit_price: money.total,
            },
          ]
        : [],
  );
  return {
    ...startMoney({}),
    items: items.length > 0 ? toDraftItems(items) : [blankItem()],
  };
}

/**
 * The income sources of one receipt, e.g. room and food (FR-F09), each with its own list
 * of items or total (FR-F25). Each becomes its own income; they share the date, payment
 * method and account.
 */
export function IncomeParts({
  parts,
  setParts,
  expected,
  catalogs,
  known,
  nameOf,
  error,
  onMerge,
}: {
  parts: DraftPart[];
  setParts: Dispatch<SetStateAction<DraftPart[] | null>>;
  /** Total of the receipt, to point out a difference. */
  expected?: number;
  catalogs: FinanceCatalogs;
  known: KnownItem[];
  /** The name of a source of income. */
  nameOf: (id: string) => string;
  error?: string;
  onMerge: () => void;
}) {
  const total = totalOf(parts);
  const update = (key: number, change: (part: DraftPart) => DraftPart) =>
    setParts(
      (current) =>
        current?.map((part) => (part.key === key ? change(part) : part)) ??
        null,
    );
  /** What the part is called when nobody describes it. */
  const usual = ({ category_id, money }: DraftPart) =>
    money.itemized
      ? describeSale(nameOf(category_id), finishedItems(money.items))
      : "";

  return (
    <div
      role="group"
      aria-label="Các nguồn thu trên hóa đơn"
      className="space-y-3"
    >
      <p aria-hidden className="text-sm leading-none font-medium">
        Các nguồn thu trên hóa đơn
      </p>
      <input
        type="hidden"
        name="parts"
        value={JSON.stringify(
          parts.map((part) => ({
            category_id: part.category_id,
            amount: amountOf(part.money),
            description: part.description,
            default_description: usual(part) || undefined,
            items: itemsOf(part.money),
          })),
        )}
      />
      {parts.map((part, index) => {
        const n = index + 1;
        const fallback = usual(part);
        return (
          <div key={part.key} className="space-y-3 rounded-xl border p-3">
            <div className="flex gap-2">
              <Checked label="Nguồn thu" className="min-w-0 flex-1 space-y-2">
                <SourceSelect
                  aria-label={`Nguồn thu khoản ${n}`}
                  value={part.category_id}
                  onValueChange={(category_id) =>
                    update(part.key, (now) => ({ ...now, category_id }))
                  }
                  placeholder="Chọn nguồn thu"
                  options={catalogs.incomeCategories.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  required
                />
              </Checked>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground"
                aria-label={`Xóa khoản ${n}`}
                disabled={parts.length === 1}
                onClick={() =>
                  setParts(
                    (current) =>
                      current?.filter((p) => p.key !== part.key) ?? null,
                  )
                }
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
            <AmountFields
              part={`khoản ${n}`}
              money={part.money}
              setMoney={(change) =>
                update(part.key, (now) => ({
                  ...now,
                  money: change(now.money),
                }))
              }
              example={saleExample(nameOf(part.category_id))}
              known={known}
            />
            <Checked label="Diễn giải" className="space-y-2">
              <Input
                aria-label={`Diễn giải khoản ${n}`}
                placeholder={fallback || "Diễn giải"}
                value={part.description}
                onChange={(event) =>
                  update(part.key, (now) => ({
                    ...now,
                    description: event.target.value,
                  }))
                }
                required={!fallback}
              />
            </Checked>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setParts((current) => {
              const now = current ?? [];
              const key = Math.max(-1, ...now.map((p) => p.key)) + 1;
              return [...now, blankPart(key, now.at(-1))];
            })
          }
        >
          <Plus aria-hidden />
          Thêm nguồn thu
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onMerge}>
          <Merge aria-hidden />
          Gộp thành một khoản
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm tabular-nums">
        <p className="flex justify-between gap-3 text-base font-semibold">
          <span>Tổng cộng</span>
          <span>{formatVND(total)}</span>
        </p>
        {expected && expected !== total ? (
          <p role="status" className="text-destructive">
            Lệch {formatVND(Math.abs(expected - total))} so với tổng hóa đơn{" "}
            {formatVND(expected)}.
          </p>
        ) : null}
      </div>
    </div>
  );
}
