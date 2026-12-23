"use client";

import { Merge, Plus, Trash2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { MoneyInput } from "@/components/finance/fields";
import { SourceSelect } from "@/components/finance/source-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ScanPart } from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

export type DraftPart = {
  key: number;
  category_id: string;
  amount: number | null;
  description: string;
};

export const toDraftParts = (parts: ScanPart[]): DraftPart[] =>
  parts.map((part, index) => ({
    key: index,
    category_id: part.category_id ?? "",
    amount: part.amount || null,
    description: part.description,
  }));

/**
 * The income sources of one receipt, e.g. room and food (FR-F09). Each row
 * becomes its own income; they share the date, payment method and account.
 */
export function IncomeParts({
  parts,
  setParts,
  expected,
  catalogs,
  error,
  onMerge,
}: {
  parts: DraftPart[];
  setParts: Dispatch<SetStateAction<DraftPart[] | null>>;
  /** Total of the receipt, to point out a difference. */
  expected?: number;
  catalogs: FinanceCatalogs;
  error?: string;
  onMerge: () => void;
}) {
  const total = parts.reduce((sum, part) => sum + (part.amount ?? 0), 0);
  const update = (key: number, patch: Partial<DraftPart>) =>
    setParts(
      (current) =>
        current?.map((part) =>
          part.key === key ? { ...part, ...patch } : part,
        ) ?? null,
    );

  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-medium">
        Các nguồn thu trên hóa đơn
      </legend>
      <input
        type="hidden"
        name="parts"
        value={JSON.stringify(
          parts.map(({ category_id, amount, description }) => ({
            category_id,
            amount,
            description,
          })),
        )}
      />
      {parts.map((part, index) => (
        <div
          key={part.key}
          className="grid grid-cols-[1fr_auto] gap-2 rounded-md border p-3"
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <SourceSelect
              aria-label={`Nguồn thu khoản ${index + 1}`}
              value={part.category_id}
              onValueChange={(category_id) => update(part.key, { category_id })}
              placeholder="Chọn nguồn thu"
              options={catalogs.incomeCategories.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
              required
            />
            <MoneyInput
              name={`part_amount_${part.key}`}
              aria-label={`Số tiền khoản ${index + 1}`}
              placeholder="Số tiền"
              value={part.amount}
              onValueChange={(amount) => update(part.key, { amount })}
              required
            />
            <Input
              aria-label={`Diễn giải khoản ${index + 1}`}
              placeholder="Diễn giải"
              className="sm:col-span-2"
              value={part.description}
              onChange={(event) =>
                update(part.key, { description: event.target.value })
              }
              required
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Xóa khoản ${index + 1}`}
            disabled={parts.length === 1}
            onClick={() =>
              setParts(
                (current) => current?.filter((p) => p.key !== part.key) ?? null,
              )
            }
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setParts((current) => [
              ...(current ?? []),
              {
                key: Math.max(-1, ...(current ?? []).map((p) => p.key)) + 1,
                category_id: "",
                amount: null,
                description: "",
              },
            ])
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
      <div className="space-y-1 rounded-md bg-muted/40 p-3 text-sm tabular-nums">
        <p className="flex justify-between font-medium">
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
    </fieldset>
  );
}
