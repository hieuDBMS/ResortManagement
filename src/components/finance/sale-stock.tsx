"use client";

import { ChevronDown, PackageMinus } from "lucide-react";
import { useState, type ReactNode } from "react";

import {
  SaleItemChooser,
  soldName,
} from "@/components/inventory/sale-item-chooser";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { goodsOf, itemKey, type LineItem } from "@/lib/finance/items";
import {
  leftFor,
  matchSale,
  planSale,
  withLinks,
  type SaleDocument,
  type SaleLink,
  type SaleStock,
  type SoldLine,
} from "@/lib/inventory/sales";
import { formatStock, round3 } from "@/lib/inventory/stock";
import { cn } from "@/lib/utils";

/**
 * What an income takes out of the stock when it is saved (FR-I15): each item with what is
 * left of it, and a question for a name that looks like one of the items. An answer is
 * remembered for every bill to come. Nothing here stops the income from being saved.
 */
export function SaleStockPanel({
  sold,
  stock,
  document,
  date,
  choices,
  onChoose,
}: {
  sold: LineItem[];
  stock: SaleStock;
  /** The goods issue that the income has already, when it is edited. */
  document?: SaleDocument;
  date: string;
  /** Answered in this form, saved with it. */
  choices: SaleLink[];
  onChoose: (link: SaleLink) => void;
}) {
  const [all, setAll] = useState(false);
  const goods = distinctLines(sold);
  // Bills from before the start day were sold from a stock that was not counted yet.
  if (goods.length === 0 || (!document && date < stock.from)) return null;
  if (!stock.warehouse || !stock.items.some((item) => item.is_active)) {
    return null;
  }

  const rules = { ...stock, links: withLinks(stock.links, choices) };
  const { lines, unknown } = planSale(sold, rules);
  const keyOf = (line: SoldLine) => itemKey(line.name, line.unit);
  const answered = choices.filter(({ key }) =>
    goods.some((line) => keyOf(line) === key),
  );
  /** Answered ones stay in view: how much one of it takes may still have to be put right. */
  const asked = goods.filter(
    (line) =>
      answered.some(({ key }) => key === keyOf(line)) ||
      unknown.some(
        (other) => other.similar.length > 0 && keyOf(other) === keyOf(line),
      ),
  );
  const others = goods.filter(
    (line) => placeOf(line, rules) === NOT_IN_STOCK && !asked.includes(line),
  ).length;
  const chooser = (line: SoldLine) => {
    const key = keyOf(line);
    return (
      <SaleItemChooser
        line={line}
        items={stock.items}
        hintOf={(item) =>
          formatStock(leftFor(item.id, stock, document), item.base_unit)
        }
        value={rules.links.find((link) => link.key === key) ?? null}
        onChange={onChoose}
      />
    );
  };

  return (
    <section
      aria-label="Trừ kho"
      className="space-y-3 rounded-xl border p-3 text-sm"
    >
      <div className="flex items-center gap-2">
        <PackageMinus aria-hidden className="size-4 text-muted-foreground" />
        <h3 className="flex-1 font-medium">
          {lines.length > 0
            ? `Trừ kho ${lines.length} mặt hàng`
            : "Chưa có món nào trừ kho"}
        </h3>
        <span className="text-xs text-muted-foreground">
          {stock.warehouse.name}
        </span>
      </div>
      {lines.length > 0 ? (
        <ul className="divide-y divide-border/70 border-y">
          {lines.map(({ item, quantity }) => {
            const left = leftFor(item.id, stock, document);
            const missing = round3(quantity - left);
            return (
              <li key={item.id} className="flex items-baseline gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="wrap-break-word">{item.name}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {missing > 0 ? (
                      <StatusBadge
                        tone="warning"
                        className="mt-0.5 whitespace-normal"
                        label={`Kho còn ${formatStock(left, item.base_unit)}, thiếu ${formatStock(missing, item.base_unit)}`}
                      />
                    ) : (
                      `Còn lại ${formatStock(round3(left - quantity), item.base_unit)}`
                    )}
                  </span>
                </span>
                <span className="shrink-0 font-medium whitespace-nowrap tabular-nums">
                  −{formatStock(quantity, item.base_unit)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {lines.some(
        ({ item, quantity }) => leftFor(item.id, stock, document) < quantity,
      ) ? (
        <p className="text-xs text-muted-foreground">
          Khoản thu vẫn lưu được. Nhập hàng xong, bấm “Trừ kho” ở danh sách.
        </p>
      ) : null}

      {all
        ? null
        : asked.map((line) => (
            <Question key={keyOf(line)} line={line}>
              {chooser(line)}
            </Question>
          ))}

      {all ? (
        <ul className="divide-y divide-border/70 border-t">
          {goods.map((line) => (
            <SoldRow key={keyOf(line)} line={line} says={placeOf(line, rules)}>
              {chooser(line)}
            </SoldRow>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        aria-expanded={all}
        onClick={() => setAll(!all)}
        className="flex items-center gap-1 rounded-sm text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:-my-2 pointer-coarse:min-h-11"
      >
        <ChevronDown
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 transition-transform",
            all && "rotate-180",
          )}
        />
        {all
          ? "Thu gọn"
          : others > 0
            ? `${others} món khác không trừ kho. Chọn lại`
            : "Sửa món trừ kho"}
      </button>
      {answered.length > 0 ? (
        <p role="status" className="text-xs text-muted-foreground">
          Lưu khoản thu là máy nhớ lựa chọn này cho các hóa đơn sau.
        </p>
      ) : null}
      <input type="hidden" name="sale_links" value={JSON.stringify(answered)} />
    </section>
  );
}

/** Every name and unit on the bill, once. */
export function distinctLines(sold: LineItem[]): SoldLine[] {
  const lines = new Map<string, SoldLine>();
  for (const { name, unit } of goodsOf(sold)) {
    const key = itemKey(name, unit);
    if (name.trim() && !lines.has(key)) lines.set(key, { name, unit });
  }
  return [...lines.values()];
}

type Rules = Pick<SaleStock, "items" | "links">;

const NOT_IN_STOCK = "Không trừ kho";

/** What becomes of a sold line, in words. */
export function placeOf(line: SoldLine, rules: Rules): string {
  const match = matchSale(line, rules);
  if (match.kind === "none") return NOT_IN_STOCK;
  if (match.kind === "unknown") {
    return match.similar.length > 0 ? "Chưa chọn" : NOT_IN_STOCK;
  }
  return `Trừ ${formatStock(match.each, match.item.base_unit)} ${match.item.name}`;
}

function Question({ line, children }: { line: SoldLine; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={`${soldName(line)} trong kho`}
      className="space-y-2.5 rounded-lg bg-muted/50 p-3"
    >
      <p>
        <span className="font-medium">“{soldName(line)}”</span> là mặt hàng nào
        trong kho?
      </p>
      {children}
    </div>
  );
}

/** A sold line that says what it is in the stock; "Sửa" opens the choice. */
export function SoldRow({
  line,
  says,
  children,
}: {
  line: SoldLine;
  says: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="space-y-2.5 py-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block wrap-break-word">{soldName(line)}</span>
          <span className="block text-xs text-muted-foreground">{says}</span>
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-label={`${open ? "Xong" : "Sửa"} ${soldName(line)}`}
          onClick={() => setOpen(!open)}
        >
          {open ? "Xong" : "Sửa"}
        </Button>
      </div>
      {open ? children : null}
    </li>
  );
}
