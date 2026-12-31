"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { saveSaleRules } from "@/app/(manager)/inventory/actions";
import {
  Field,
  FormFooter,
  FormMessage,
  NativeSelect,
  SaveButton,
} from "@/components/finance/fields";
import { askToLeave } from "@/components/manager/ask";
import { RecordSheet } from "@/components/finance/record-sheet";
import {
  distinctLines,
  placeOf,
  SoldRow,
} from "@/components/finance/sale-stock";
import { useSubmit } from "@/components/finance/use-submit";
import { FormSection } from "@/components/inventory/parts";
import { SaleItemChooser } from "@/components/inventory/sale-item-chooser";
import { Input } from "@/components/ui/input";
import { itemKey, type LineItem } from "@/lib/finance/items";
import {
  leftFor,
  matchSale,
  withLinks,
  type SaleLink,
  type SaleStock,
  type SoldLine,
} from "@/lib/inventory/sales";
import { formatStock } from "@/lib/inventory/stock";
import { cn } from "@/lib/utils";

/**
 * Which sold names take goods from the stock: those of the month on screen and all that
 * were ever chosen (FR-I15). Mount it to open it, with usePart: it is opened now and then.
 */
export function SaleItemsSheet({
  stock,
  sold,
  onClose,
  onDone,
}: {
  stock: SaleStock;
  sold: LineItem[];
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const [choices, setChoices] = useState<SaleLink[]>([]);
  const [others, setOthers] = useState(false);
  const { state, pending, onSubmit } = useSubmit(
    (form) =>
      saveSaleRules({
        links: choices,
        warehouse_id: String(form.get("warehouse_id") ?? ""),
        from: String(form.get("from") ?? ""),
      }),
    (result) => onDone(result.message),
  );

  const rules = { ...stock, links: withLinks(stock.links, choices) };
  const lines = distinctLines([
    ...sold,
    ...stock.links.map((link) => ({ ...link, unit_price: 0 })),
  ]).sort((a, b) => a.name.localeCompare(b.name, "vi"));
  // Sorted by what is saved, so that a line stays where it is while it is being chosen.
  const groups: Record<"ask" | "item" | "none", SoldLine[]> = {
    ask: [],
    item: [],
    none: [],
  };
  for (const line of lines) {
    const match = matchSale(line, stock);
    const asks = match.kind === "unknown" && match.similar.length > 0;
    groups[match.kind === "item" ? "item" : asks ? "ask" : "none"].push(line);
  }

  const list = (rows: SoldLine[]) => (
    <ul className="-my-2 divide-y divide-border/70 text-sm">
      {rows.map((line) => {
        const key = itemKey(line.name, line.unit);
        return (
          <SoldRow key={key} line={line} says={placeOf(line, rules)}>
            <SaleItemChooser
              line={line}
              items={stock.items}
              hintOf={(item) =>
                formatStock(leftFor(item.id, stock), item.base_unit)
              }
              value={rules.links.find((link) => link.key === key) ?? null}
              onChange={(link) => setChoices((now) => withLinks(now, [link]))}
            />
          </SoldRow>
        );
      })}
    </ul>
  );

  return (
    <RecordSheet
      open
      onOpenChange={async (open) => {
        if (open) return;
        if (
          choices.length > 0 &&
          !(await askToLeave("Các lựa chọn chưa được lưu."))
        ) {
          return;
        }
        onClose();
      }}
      title="Món trừ kho"
      description="Ghi khoản thu có các món này là kho tự trừ. Món trùng tên mặt hàng trong kho được nhận ra ngay."
    >
      <form onSubmit={onSubmit} className="flex flex-1 flex-col px-4">
        <div className="flex-1 space-y-4 pb-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="warehouse_id" label="Trừ ở kho">
              <NativeSelect
                id="warehouse_id"
                name="warehouse_id"
                defaultValue={stock.warehouse?.id}
                options={stock.warehouses.map(({ id, name }) => ({
                  value: id,
                  label: name,
                }))}
                required
              />
            </Field>
            <Field id="from" label="Trừ từ ngày">
              <Input
                id="from"
                name="from"
                type="date"
                defaultValue={stock.from}
                required
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Hóa đơn trước ngày này không trừ kho, vì hàng bán lúc đó chưa có
            trong sổ.
          </p>
          {groups.ask.length > 0 ? (
            <FormSection
              title="Cần chọn"
              hint="Tên gần giống mặt hàng trong kho."
            >
              {list(groups.ask)}
            </FormSection>
          ) : null}
          {groups.item.length > 0 ? (
            <FormSection title="Đang trừ kho">{list(groups.item)}</FormSection>
          ) : null}
          {groups.none.length > 0 ? (
            <section className="rounded-xl border p-3 sm:p-4">
              <button
                type="button"
                aria-expanded={others}
                onClick={() => setOthers(!others)}
                className="flex w-full items-center gap-2 rounded-sm text-left text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:min-h-11"
              >
                <span className="flex-1">
                  {groups.none.length} món không trừ kho
                </span>
                <ChevronDown
                  aria-hidden
                  className={cn(
                    "size-4 text-muted-foreground transition-transform",
                    others && "rotate-180",
                  )}
                />
              </button>
              {others ? <div className="mt-4">{list(groups.none)}</div> : null}
            </section>
          ) : null}
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Tháng này chưa có khoản thu nào ghi từng món.
            </p>
          ) : null}
        </div>
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SaveButton pending={pending} amount={null}>
            Lưu
          </SaveButton>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}
