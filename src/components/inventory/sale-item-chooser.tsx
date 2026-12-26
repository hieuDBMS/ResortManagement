"use client";

import { useId, useState } from "react";

import { NativeSelect } from "@/components/finance/fields";
import { ItemPicker } from "@/components/inventory/item-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { itemKey } from "@/lib/finance/items";
import {
  eachOf,
  similarGoods,
  type SaleItem,
  type SaleLink,
  type SoldLine,
} from "@/lib/inventory/sales";
import {
  parseStockQuantity,
  quantityInput,
  round3,
  unitsOf,
} from "@/lib/inventory/stock";

/** "Tiger" or "Tiger (két)", as it is written on the bill. */
export const soldName = ({ name, unit }: SoldLine) =>
  unit ? `${name} (${unit})` : name;

const CHIP =
  "h-auto min-h-8 max-w-full rounded-full whitespace-normal pointer-coarse:min-h-11 pointer-coarse:px-4";

/**
 * Says once what a line of a bill is in the stock (FR-I15): one of the items, and how much
 * of it, or nothing. The choice is given back at once; the caller saves it.
 */
export function SaleItemChooser({
  line,
  items,
  hintOf,
  value,
  onChange,
  disabled,
}: {
  line: SoldLine;
  items: SaleItem[];
  /** Shown beside an item, such as what is left of it. */
  hintOf: (item: SaleItem) => string;
  value: SaleLink | null;
  onChange: (link: SaleLink) => void;
  disabled?: boolean;
}) {
  const active = items.filter((item) => item.is_active);
  const similar = similarGoods(line.name, active);
  const chosen = value?.item_id
    ? active.find(({ id }) => id === value.item_id)
    : undefined;
  const link = (item: SaleItem | null, quantity = 1): SaleLink => ({
    key: itemKey(line.name, line.unit),
    name: line.name,
    unit: line.unit,
    item_id: item?.id ?? null,
    quantity,
  });

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-2">
        {similar.map((item) => (
          <Button
            key={item.id}
            type="button"
            variant={item.id === chosen?.id ? "default" : "outline"}
            size="sm"
            className={CHIP}
            aria-pressed={item.id === chosen?.id}
            disabled={disabled}
            onClick={() => onChange(link(item, eachOf(item, line.unit) ?? 1))}
          >
            {item.name}
          </Button>
        ))}
        <Button
          type="button"
          variant={value && !value.item_id ? "default" : "outline"}
          size="sm"
          className={CHIP}
          aria-pressed={Boolean(value && !value.item_id)}
          disabled={disabled}
          onClick={() => onChange(link(null))}
        >
          Không trừ kho
        </Button>
      </div>
      <ItemPicker
        options={active.map((item) => ({ item, hint: hintOf(item) }))}
        onPick={(item) => onChange(link(item, eachOf(item, line.unit) ?? 1))}
        label={`Mặt hàng trong kho của ${soldName(line)}`}
        placeholder={
          similar.length > 0 ? "Tìm mặt hàng khác" : "Tìm mặt hàng trong kho"
        }
      />
      {chosen && value ? (
        <EachField
          key={chosen.id}
          line={line}
          item={chosen}
          each={value.quantity}
          disabled={disabled}
          onChange={(quantity) => onChange(link(chosen, quantity))}
        />
      ) : null}
    </div>
  );
}

/** "Mỗi két bán ra trừ 24 lon": the usual 1 is right for a can or a bottle. */
function EachField({
  line,
  item,
  each,
  disabled,
  onChange,
}: {
  line: SoldLine;
  item: SaleItem;
  each: number;
  disabled?: boolean;
  onChange: (quantity: number) => void;
}) {
  const id = useId();
  const units = unitsOf(item);
  // The largest unit that divides it: 24 cans are shown as one case.
  const [start] = useState(() => {
    const unit = [...units]
      .sort((a, b) => b.factor - a.factor)
      .find(({ factor }) => Number.isInteger(round3(each / factor)));
    return unit ?? units[0];
  });
  const [unit, setUnit] = useState(start.name);
  const [text, setText] = useState(quantityInput(round3(each / start.factor)));
  const quantity = parseStockQuantity(text);
  const wrong = quantity === null || quantity === 0;

  function change(nextText: string, nextUnit: string) {
    setText(nextText);
    setUnit(nextUnit);
    const typed = parseStockQuantity(nextText);
    const factor = units.find(({ name }) => name === nextUnit)?.factor ?? 1;
    if (typed) onChange(round3(typed * factor));
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor={id}>Bán 1 {line.unit || "phần"} thì trừ</label>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        className="w-18 text-right"
        aria-invalid={wrong}
        disabled={disabled}
        value={text}
        onChange={(event) => change(event.target.value, unit)}
      />
      {units.length > 1 ? (
        <NativeSelect
          aria-label={`Đơn vị trừ kho của ${soldName(line)}`}
          className="w-auto"
          disabled={disabled}
          value={unit}
          onChange={(event) => change(text, event.target.value)}
          options={units.map(({ name }) => ({ value: name, label: name }))}
        />
      ) : (
        <span>{item.base_unit}</span>
      )}
      {wrong ? (
        <span role="alert" className="basis-full text-destructive">
          Nhập số lớn hơn 0.
        </span>
      ) : null}
    </div>
  );
}
