"use client";

import { Plus, Search } from "lucide-react";
import { useId, useRef, useState, type RefObject } from "react";

import { Input } from "@/components/ui/input";
import type { Item } from "@/lib/inventory/types";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

const MAX_SHOWN = 30;

/** What is known of an item that can be picked; the code and category may be missing. */
export type PickedItem = Pick<Item, "id" | "name"> &
  Partial<Pick<Item, "sku" | "category">>;

export type PickerOption<T extends PickedItem = Item> = {
  item: T;
  /** Shown on the right, e.g. what is in stock. */
  hint: string;
  disabled?: boolean;
};

/**
 * Finds an item by name or code, without accents if need be, and adds it to a
 * document. Works with the arrow keys and Enter, so many lines can be entered
 * without the mouse.
 */
export function ItemPicker<T extends PickedItem = Item>({
  options,
  onPick,
  onCreate,
  inputRef,
  label = "Thêm mặt hàng",
  placeholder = "Tìm và thêm mặt hàng (tên hoặc mã)",
}: {
  options: PickerOption<T>[];
  onPick: (item: T) => void;
  /** Offers to add an item that is not in the catalogue yet. */
  onCreate?: (name: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  label?: string;
  placeholder?: string;
}) {
  const id = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const found = open
    ? options
        .filter(({ item }) =>
          matchesSearch(
            `${item.name} ${item.sku ?? ""} ${item.category ?? ""}`,
            query,
          ),
        )
        .slice(0, MAX_SHOWN)
    : [];
  const name = query.trim();
  const canCreate =
    onCreate &&
    name !== "" &&
    !options.some(({ item }) => item.name.toLowerCase() === name.toLowerCase());
  const count = found.length + (canCreate ? 1 : 0);
  const current = Math.min(active, Math.max(0, count - 1));

  function choose(index: number) {
    const option = found[index];
    if (option?.disabled) return;
    if (option) onPick(option.item);
    else if (canCreate) onCreate(name);
    else return;
    setQuery("");
    setActive(0);
    setOpen(false);
  }

  function move(to: number) {
    const next = (to + count) % Math.max(1, count);
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView?.({ block: "nearest" });
  }

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Search
        aria-hidden
        className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={
          open && count > 0 ? `${id}-${current}` : undefined
        }
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={placeholder}
        className="h-11 pl-9"
        value={query}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            if (open) move(current + 1);
            else setOpen(true);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            move(current - 1);
          } else if (event.key === "Enter") {
            // Never saves the document. An accent may still be being typed.
            event.preventDefault();
            if (open && !event.nativeEvent.isComposing) choose(current);
          } else if (event.key === "Escape" && open) {
            // Closes the list, not the sheet around it.
            event.stopPropagation();
            event.nativeEvent.stopImmediatePropagation();
            setOpen(false);
          }
        }}
      />
      {open ? (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg">
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label="Mặt hàng"
            className="max-h-72 overflow-y-auto overscroll-contain p-1"
          >
            {found.map(({ item, hint, disabled }, index) => (
              <li
                key={item.id}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === current}
                aria-disabled={disabled}
                // Keeps the focus in the input, so the list stays open.
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => index !== current && setActive(index)}
                onClick={() => choose(index)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm pointer-coarse:min-h-11",
                  index === current && "bg-accent",
                  disabled && "cursor-not-allowed opacity-50",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {item.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[item.sku, item.category].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {hint}
                </span>
              </li>
            ))}
            {canCreate ? (
              <li
                id={`${id}-${found.length}`}
                role="option"
                aria-selected={current === found.length}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => setActive(found.length)}
                onClick={() => choose(found.length)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm font-medium pointer-coarse:min-h-11",
                  current === found.length && "bg-accent",
                )}
              >
                <Plus aria-hidden className="size-4 shrink-0" />
                <span className="truncate">Tạo mặt hàng “{name}”</span>
              </li>
            ) : null}
          </ul>
          {count === 0 ? (
            <p className="px-4 pb-4 text-center text-sm text-muted-foreground">
              {name || options.length > 0
                ? "Không tìm thấy mặt hàng nào."
                : "Chưa có mặt hàng nào. Gõ tên để tạo."}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
