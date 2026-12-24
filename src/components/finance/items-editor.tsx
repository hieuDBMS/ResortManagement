"use client";

import { Check, Percent, Plus, Trash2 } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

import {
  errorProps,
  Field,
  MoneyInput,
  PriceInput,
} from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  blankItem,
  draftAmount,
  draftPrice,
  draftTotal,
  finishedItem,
  isBlank,
  nextKey,
  switchWay,
  toSentItems,
  type AmountDraft,
  type DraftItem,
  type SentItem,
} from "@/lib/finance/amount-draft";
import {
  formatPriceLine,
  itemAmount,
  parseQuantity,
} from "@/lib/finance/items";
import { suggestItems, type KnownItem } from "@/lib/finance/sales";
import { formatUnitPrice, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

export type SetAmount = (change: (now: AmountDraft) => AmountDraft) => void;

type AmountProps = {
  money: AmountDraft;
  setMoney: SetAmount;
  /** What the first empty line shows, so that it is clear what belongs there. */
  example?: { name: string; unit?: string };
  /** Offered with their price while a name is typed. */
  known?: KnownItem[];
  /** "khoản 2" when a form has several amounts; the form then sends them itself. */
  part?: string;
};

/**
 * The amount of an income or expense: a list of items with prices that adds up to it
 * (FR-E06, FR-F25), or only a total. The link below leads from one to the other.
 */
export function AmountFields({
  legend = "Các món",
  totalOnly = "Chỉ ghi tổng tiền",
  named,
  was,
  errors = {},
  children,
  ...props
}: AmountProps & {
  legend?: string;
  totalOnly?: string;
  /** What an empty list starts with, when the record says what it was for. */
  named?: () => SentItem[];
  /** The saved amount, once an edit has changed it. */
  was?: string;
  errors?: { items?: string; amount?: string };
  /** More ways to write it down, beside the link. */
  children?: ReactNode;
}) {
  const ownId = useId();
  const { money, setMoney, part } = props;
  const id = part ? ownId : "amount";
  return (
    <div className="space-y-2">
      {money.itemized ? (
        <ItemsEditor
          {...props}
          legend={legend}
          was={was}
          error={errors.items}
        />
      ) : (
        <Field
          id={id}
          label={part ? `Số tiền ${part}` : "Số tiền"}
          error={errors.amount}
          was={was}
        >
          <MoneyInput
            id={id}
            name={part ? undefined : "amount"}
            value={money.total}
            onValueChange={(total) => setMoney((now) => ({ ...now, total }))}
            required
            {...errorProps(id, errors.amount)}
          />
        </Field>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto px-0"
          onClick={() => setMoney((now) => switchWay(now, named?.()))}
        >
          {money.itemized ? totalOnly : "Ghi chi tiết giá từng món"}
        </Button>
        {children}
      </div>
    </div>
  );
}

/**
 * One line where there is room for it, a small card on a phone. In the narrowest place
 * (`@max-xs`) price and amount have a line each, or their digits would be cut off.
 */
const GRID =
  "grid grid-cols-[4.25rem_4.5rem_minmax(0,1fr)_auto] gap-2 @max-xs/items:grid-cols-[5rem_minmax(0,1fr)_auto] @2xl/items:grid-cols-[minmax(0,1fr)_4.25rem_4.5rem_7.5rem_8.5rem_auto] @2xl/items:items-center";

/** Places of a line that can get the focus, as `data-field`. "line" is the whole line. */
type Place = "line" | "name" | "quantity" | "unit" | "price" | "amount";

const finishedKeys = (items: DraftItem[]) =>
  new Set(items.filter(finishedItem).map((item) => item.key));

/**
 * The items with their prices, like the lines of a printed bill. Their total is the
 * amount, so it is never typed. On a phone a finished line is one row to read that opens
 * for a change; where there is room every line stays open.
 */
function ItemsEditor({
  money: { items, expected },
  setMoney,
  legend,
  example = { name: "Mực" },
  known = [],
  part,
  was,
  error,
}: AmountProps & { legend: string; was?: string; error?: string }) {
  const id = useId();
  const listRef = useRef<HTMLOListElement>(null);
  /** The lines that are one row on a phone. A tap opens or closes, never typing. */
  const [closed, setClosed] = useState(() => finishedKeys(items));
  const total = draftTotal(items);
  const difference = expected === undefined ? 0 : expected - total;

  const setItems = (change: (now: DraftItem[]) => DraftItem[]) =>
    setMoney((now) => ({ ...now, items: change(now.items) }));

  /** The place in this line, or the line itself: that brings up no keyboard. */
  function focusOn(key: number, place?: Place) {
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-key="${key}"]`,
    );
    const field = place
      ? row?.querySelector<HTMLElement>(`[data-field="${place}"]`)
      : row;
    field?.focus();
  }

  function open(key: number) {
    const others = finishedKeys(items);
    others.delete(key);
    flushSync(() => setClosed(others));
    focusOn(key);
  }

  function close(key: number) {
    flushSync(() => setClosed(finishedKeys(items)));
    focusOn(key, "line");
  }

  function add(item: Partial<DraftItem>, place?: Place) {
    const key = nextKey(items);
    // Drawn at once: a phone brings up its keyboard only while it handles the tap.
    flushSync(() => {
      setItems((now) => [
        ...now.filter((row) => !item.name || !isBlank(row)),
        { ...blankItem(key), ...item },
      ]);
      setClosed(finishedKeys(items));
    });
    focusOn(key, place);
  }

  /** Enter goes through the bill field by field; it never saves half a list. */
  function onKeyDown(event: React.KeyboardEvent<HTMLOListElement>) {
    const target = event.target as HTMLElement;
    if (event.key !== "Enter" || target.tagName !== "INPUT") return;
    event.preventDefault();
    if (event.nativeEvent.isComposing) return; // still typing an accent
    const { key: rowKey } = target.closest<HTMLElement>("[data-key]")!.dataset;
    const index = items.findIndex(({ key }) => String(key) === rowKey);
    const item = items[index];
    const place = target.dataset.field as Place;
    if (isBlank(item)) return;
    if (place === "name") return focusOn(item.key, "quantity");
    if (
      (place === "quantity" || place === "unit") &&
      draftAmount(item) === null
    ) {
      return focusOn(item.key, "price");
    }
    const next = items[index + 1];
    if (!next) return add({}, "name");
    setClosed(finishedKeys(items));
    const line = listRef.current?.querySelector<HTMLElement>(
      `[data-key="${next.key}"] [data-field="line"]`,
    );
    // Only there on a phone.
    focusOn(next.key, line?.offsetParent ? "line" : "name");
  }

  return (
    <div role="group" aria-labelledby={`${id}-legend`} className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p id={`${id}-legend`} className="text-sm leading-none font-medium">
          {legend}
        </p>
        {was === undefined ? null : (
          <span className="-my-[3px] truncate text-xs leading-5 text-muted-foreground">
            Trước: {was}
          </span>
        )}
      </div>
      {part ? null : (
        <input
          type="hidden"
          name="items"
          value={JSON.stringify(toSentItems(items))}
        />
      )}
      <div aria-hidden className="@container/items">
        <div
          className={cn(
            GRID,
            "hidden text-xs text-muted-foreground @2xl/items:grid",
          )}
        >
          <span>Tên món</span>
          <span className="text-right">SL</span>
          <span>Đơn vị</span>
          <span className="text-right">Đơn giá</span>
          <span className="text-right">Thành tiền</span>
          <span className="w-9 pointer-coarse:w-11" />
        </div>
      </div>
      <ol ref={listRef} onKeyDown={onKeyDown}>
        {items.map((item, index) => (
          <ItemRow
            key={item.key}
            item={item}
            index={index}
            part={part}
            example={example}
            known={item.discount ? [] : known}
            closed={closed.has(item.key)}
            onOpen={() => open(item.key)}
            onClose={() => close(item.key)}
            onChange={(patch) =>
              setItems((now) =>
                now.map((row) =>
                  row.key === item.key ? { ...row, ...patch } : row,
                ),
              )
            }
            onRemove={() =>
              setItems((now) =>
                now.length === 1
                  ? [blankItem(nextKey(now))]
                  : now.filter((row) => row.key !== item.key),
              )
            }
            focusOn={(place) => focusOn(item.key, place)}
          />
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => add({}, "name")}
        >
          <Plus aria-hidden />
          Thêm món
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => add({ name: "Giảm giá", discount: true }, "price")}
        >
          <Percent aria-hidden />
          Giảm giá
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
        <p className="flex justify-between gap-3 text-base font-semibold tabular-nums">
          <span>{part ? `Tổng ${part}` : "Tổng tiền"}</span>
          <span>{formatVND(total)}</span>
        </p>
        {difference !== 0 ? (
          <div role="status" className="space-y-2">
            <p className="text-destructive">
              Tổng các món {difference > 0 ? "thiếu" : "dư"}{" "}
              {formatVND(Math.abs(difference))} so với số tiền đã ghi (
              {formatVND(expected!)}). Sửa lại giá các món, hoặc chọn:
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  add({
                    name: difference > 0 ? "Khoản khác" : "Giảm giá",
                    unit_price: Math.abs(difference),
                    discount: difference < 0,
                  })
                }
              >
                Thêm dòng chênh lệch
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setMoney((now) => ({ ...now, expected: undefined }))
                }
              >
                Lấy theo tổng các món
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ItemRow({
  item,
  index,
  part,
  example,
  known,
  closed,
  onOpen,
  onClose,
  onChange,
  onRemove,
  focusOn,
}: {
  item: DraftItem;
  index: number;
  part?: string;
  example: { name: string; unit?: string };
  known: KnownItem[];
  closed: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChange: (patch: Partial<DraftItem>) => void;
  onRemove: () => void;
  focusOn: (place: Place) => void;
}) {
  const finished = finishedItem(item);
  const line = closed ? finished : null;
  const n = part ? `${index + 1}, ${part}` : `${index + 1}`;
  const first = index === 0;
  return (
    <li
      data-key={item.key}
      tabIndex={-1}
      // Its open suggestions lie over whatever follows, also over the save button.
      className="@container/items relative outline-none has-[[role=listbox]]:z-20"
    >
      {first ? null : (
        <div className="border-t @2xl/items:border-t-0 @2xl/items:pt-2" />
      )}
      {line ? (
        <button
          type="button"
          data-field="line"
          aria-label={`Sửa món ${n}: ${line.name}, ${formatVND(itemAmount(line))}`}
          onClick={onOpen}
          className="flex min-h-13 w-full items-center gap-2.5 rounded-md py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @2xl/items:hidden"
        >
          <span className="min-w-4 self-start text-xs leading-5 text-muted-foreground tabular-nums">
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 leading-5">
            <span className="block font-medium break-words">{line.name}</span>
            <span className="block text-xs text-muted-foreground tabular-nums">
              {formatPriceLine(line)}
            </span>
          </span>
          <span className="font-medium tabular-nums">
            {formatVND(itemAmount(line))}
          </span>
        </button>
      ) : null}
      <div
        className={cn(
          GRID,
          "@max-2xl/items:my-2 @max-2xl/items:rounded-xl @max-2xl/items:bg-muted/50 @max-2xl/items:p-2.5",
          line && "@max-2xl/items:hidden",
        )}
      >
        <div className="relative col-span-3 @max-xs/items:col-span-2 @2xl/items:col-span-1">
          <NameInput
            label={`Tên món ${n}`}
            placeholder={
              item.discount
                ? "Giảm giá"
                : first
                  ? `Ví dụ: ${example.name}`
                  : "Tên món"
            }
            value={item.name}
            known={known}
            onValueChange={(name) => onChange({ name })}
            onPick={({ name, unit, unit_price }) => {
              onChange({
                name,
                unit: unit || item.unit,
                unit_price,
                amount: null,
              });
              focusOn("quantity");
            }}
          />
        </div>
        <Input
          data-field="quantity"
          aria-label={`Số lượng món ${n}`}
          aria-invalid={parseQuantity(item.quantity) === null}
          inputMode="decimal"
          enterKeyHint="next"
          autoComplete="off"
          className="row-start-2 px-2 text-right tabular-nums @2xl/items:row-start-auto"
          value={item.quantity}
          // Typing takes the place of the 1 that it starts with.
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => onChange({ quantity: event.target.value })}
        />
        <Input
          data-field="unit"
          aria-label={`Đơn vị món ${n}`}
          placeholder={first && !item.discount ? example.unit : undefined}
          enterKeyHint="next"
          autoComplete="off"
          className="row-start-2 @2xl/items:row-start-auto"
          maxLength={20}
          value={item.unit}
          onChange={(event) => onChange({ unit: event.target.value })}
        />
        <div className="col-span-2 row-start-2 @max-xs/items:contents @2xl/items:col-span-1 @2xl/items:row-start-auto">
          <span
            aria-hidden
            className="col-start-1 row-start-3 hidden self-center text-sm text-muted-foreground @max-xs/items:block"
          >
            Đơn giá
          </span>
          <div className="@max-xs/items:col-span-2 @max-xs/items:row-start-3">
            <PriceInput
              data-field="price"
              aria-label={
                item.discount ? `Số tiền giảm ${n}` : `Đơn giá món ${n}`
              }
              placeholder="Đơn giá"
              enterKeyHint="next"
              value={draftPrice(item)}
              onValueChange={(unit_price) =>
                onChange({ unit_price, amount: null })
              }
            />
          </div>
        </div>
        <div className="col-span-4 flex items-center justify-end gap-3 @max-xs/items:contents @2xl/items:col-span-1 @2xl/items:block">
          {finished ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mr-auto -ml-1 @max-xs/items:col-start-3 @max-xs/items:row-start-2 @max-xs/items:mx-0 @max-xs/items:h-full @2xl/items:hidden"
              aria-label={`Xong món ${n}`}
              onClick={onClose}
            >
              <Check aria-hidden />
              <span className="@max-xs/items:hidden">Xong</span>
            </Button>
          ) : null}
          <span className="col-start-1 row-start-4 self-center text-sm whitespace-nowrap text-muted-foreground @2xl/items:hidden">
            Thành tiền
          </span>
          <div className="w-36 @max-xs/items:col-span-2 @max-xs/items:row-start-4 @max-xs/items:w-auto @2xl/items:w-auto">
            <MoneyInput
              data-field="amount"
              aria-label={`Thành tiền món ${n}`}
              enterKeyHint="next"
              value={draftAmount(item)}
              onValueChange={(amount) => onChange({ amount, unit_price: null })}
            />
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="col-start-4 row-start-1 text-muted-foreground @max-xs/items:col-start-3 @2xl/items:col-start-auto @2xl/items:row-start-auto"
          aria-label={`Xóa món ${n}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
    </li>
  );
}

/** At the bottom of a form the list would open out of sight. */
const intoView = (list: HTMLElement | null) =>
  list?.scrollIntoView?.({ block: "nearest" });

/**
 * The name of an item. What is known already, such as the dishes of the menu, is offered
 * with its price while typing: a tap, or the arrow keys and Enter, fills in both. Any
 * other name stays as it is typed.
 */
function NameInput({
  label,
  value,
  known,
  onValueChange,
  onPick,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  label: string;
  value: string;
  known: KnownItem[];
  onValueChange: (value: string) => void;
  onPick: (item: KnownItem) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  /** -1: what was typed. */
  const [active, setActive] = useState(-1);
  const found = open ? suggestItems(known, value) : [];
  const listed = found.length > 0;

  function pick(item: KnownItem) {
    setOpen(false);
    onPick(item);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!listed) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      const places = found.length + 1;
      setActive(((active + 1 + step + places) % places) - 1);
    } else if (event.key === "Enter" && found[active]) {
      event.preventDefault();
      event.stopPropagation(); // the list of items would go on by itself
      pick(found[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <>
      <Input
        {...props}
        data-field="name"
        aria-label={label}
        enterKeyHint="next"
        autoComplete="off"
        maxLength={200}
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        {...(known.length > 0
          ? {
              role: "combobox",
              "aria-autocomplete": "list" as const,
              "aria-expanded": listed,
              "aria-controls": `${id}-list`,
              "aria-activedescendant":
                listed && active >= 0 ? `${id}-${active}` : undefined,
              onKeyDown,
              onBlur: () => setOpen(false),
            }
          : {})}
      />
      {listed ? (
        <ul
          ref={intoView}
          id={`${id}-list`}
          role="listbox"
          aria-label="Món đã biết giá"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-lg border bg-popover p-1 text-sm text-popover-foreground shadow-float @2xl/items:min-w-80"
        >
          {found.map((item, index) => (
            <li
              key={item.name}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              // Keeps the focus in the field, so the list stays until the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(item)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 hover:bg-accent pointer-coarse:min-h-11",
                index === active && "bg-accent",
              )}
            >
              <span className="min-w-0 flex-1 leading-5 break-words">
                {item.name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {formatUnitPrice(item.unit_price)}
                {item.unit ? `/${item.unit}` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
