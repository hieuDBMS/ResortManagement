"use client";

import { ArrowDown, ArrowUp, Copy, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MAX_CHOICES,
  MAX_CHOICE_PRICE,
  MAX_GROUPS,
  newOptionId,
  type MenuChoice,
  type MenuOptionGroup,
} from "@/lib/menu/options";
import type { MenuItem } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/**
 * The dish's own choices (FR-Q16), for the manager: groups such as "Cỡ", "Độ cay" or
 * "Thêm", each with its choices and what a choice adds to the price. Written in
 * Vietnamese; a name changed here loses its translations, which are made again on
 * saving. The whole list goes to the form as JSON in `options`.
 */
export function MenuOptionsEditor({
  defaultValue,
  otherItems,
  error,
}: {
  defaultValue: MenuOptionGroup[];
  /** Dishes whose choices can be copied, e.g. the same sizes for every juice. */
  otherItems: MenuItem[];
  error?: string;
}) {
  const [groups, setGroups] = useState<MenuOptionGroup[]>(defaultValue);
  const sources = otherItems.filter((item) => item.options.length > 0);

  const setGroup = (index: number, group: MenuOptionGroup) =>
    setGroups((all) => all.map((g, i) => (i === index ? group : g)));
  const move = (index: number, by: number) =>
    setGroups((all) => {
      const next = [...all];
      const [group] = next.splice(index, 1);
      next.splice(index + by, 0, group);
      return next;
    });

  return (
    <fieldset
      className="min-w-0 space-y-3"
      aria-describedby={error ? "options-error" : undefined}
    >
      <legend className="text-sm font-medium">Tùy chọn cho khách</legend>
      <p className="-mt-1 text-xs text-muted-foreground">
        Ví dụ: cỡ phần, độ cay, đá, đường, món thêm. Khách chỉ thấy các tùy chọn
        của món này; giá thêm được cộng vào giá món.
      </p>
      <input type="hidden" name="options" value={JSON.stringify(groups)} />

      {groups.map((group, index) => (
        <GroupCard
          key={group.id}
          group={group}
          first={index === 0}
          last={index === groups.length - 1}
          onChange={(next) => setGroup(index, next)}
          onMove={(by) => move(index, by)}
          onRemove={() => setGroups((all) => all.filter((_, i) => i !== index))}
        />
      ))}

      {error ? (
        <p id="options-error" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={groups.length >= MAX_GROUPS}
          onClick={() =>
            setGroups((all) => [
              ...all,
              {
                id: newOptionId(),
                name: { vi: "" },
                min: 0,
                max: 1,
                choices: [{ id: newOptionId(), name: { vi: "" }, price: 0 }],
              },
            ])
          }
        >
          <Plus aria-hidden />
          Thêm nhóm tùy chọn
        </Button>
        {sources.length > 0 ? (
          <label className="relative inline-flex max-w-full min-w-0">
            <span className="sr-only">Chép tùy chọn từ món khác</span>
            <Copy
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <select
              value=""
              onChange={(event) => {
                const source = sources.find(
                  (item) => item.id === event.target.value,
                );
                if (source) setGroups(structuredClone(source.options));
              }}
              className="h-9 w-full min-w-0 select-arrow rounded-md border border-input bg-card pl-9 text-base shadow-xs dark:bg-input/30 pointer-coarse:h-11 pointer-fine:text-sm"
            >
              <option value="">Chép từ món khác…</option>
              {sources.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name.vi} ({item.options.length} nhóm)
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
    </fieldset>
  );
}

function GroupCard({
  group,
  first,
  last,
  onChange,
  onMove,
  onRemove,
}: {
  group: MenuOptionGroup;
  first: boolean;
  last: boolean;
  onChange: (group: MenuOptionGroup) => void;
  onMove: (by: number) => void;
  onRemove: () => void;
}) {
  const single = group.max === 1;
  const required = group.min > 0;
  const nameId = `group-${group.id}`;

  const setChoices = (choices: MenuChoice[]) =>
    onChange({
      ...group,
      choices,
      // "Up to n" never asks for more than there are; "all of them" grows with them.
      max: single
        ? 1
        : group.max === group.choices.length
          ? choices.length
          : Math.max(1, Math.min(group.max, choices.length)),
      min: Math.min(group.min, choices.length),
    });

  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={nameId} className="text-xs font-medium">
            Tên nhóm
          </label>
          <Input
            id={nameId}
            maxLength={60}
            placeholder="Ví dụ: Cỡ phần, Độ cay, Thêm"
            value={group.name.vi ?? ""}
            // A new Vietnamese name is translated again on saving.
            onChange={(event) =>
              onChange({ ...group, name: { vi: event.target.value } })
            }
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Đưa nhóm lên"
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Đưa nhóm xuống"
          disabled={last}
          onClick={() => onMove(1)}
        >
          <ArrowDown aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Xóa nhóm"
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label="Khách chọn"
          className="inline-flex rounded-md border bg-background p-0.5"
        >
          {[
            { value: true, label: "Chọn 1" },
            { value: false, label: "Chọn nhiều" },
          ].map((option) => (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={single === option.value}
              // Several out of one is one.
              disabled={!option.value && group.choices.length < 2}
              onClick={() =>
                onChange({
                  ...group,
                  max: option.value ? 1 : Math.max(1, group.choices.length),
                  min: Math.min(group.min, 1),
                })
              }
              className={cn(
                "min-h-8 rounded px-3 text-sm font-medium disabled:opacity-40 pointer-coarse:min-h-10",
                single === option.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm has-checked:border-primary pointer-coarse:min-h-11">
          <input
            type="checkbox"
            checked={required}
            onChange={(event) =>
              onChange({ ...group, min: event.target.checked ? 1 : 0 })
            }
            className="size-4 accent-primary"
          />
          Bắt buộc chọn
        </label>
        {!single ? (
          <label className="flex items-center gap-2 text-sm">
            Tối đa
            <Input
              type="number"
              inputMode="numeric"
              // One at most is "Chọn 1".
              min={2}
              max={group.choices.length}
              value={group.max}
              onChange={(event) => {
                const value = Math.round(Number(event.target.value));
                if (value >= 2 && value <= group.choices.length) {
                  onChange({
                    ...group,
                    max: value,
                    min: Math.min(group.min, value),
                  });
                }
              }}
              className="h-9 w-16 pointer-coarse:h-11"
            />
          </label>
        ) : null}
      </div>
      {single && required ? (
        <p className="text-xs text-muted-foreground">
          Lựa chọn đầu tiên được chọn sẵn cho khách: đặt lựa chọn thường gặp lên
          đầu.
        </p>
      ) : null}

      <ul className="space-y-2">
        {group.choices.map((choice, index) => (
          <li key={choice.id} className="flex items-center gap-2">
            <Input
              aria-label={`Lựa chọn ${index + 1}`}
              maxLength={80}
              placeholder={index === 0 ? "Ví dụ: Phần lớn" : "Lựa chọn"}
              value={choice.name.vi ?? ""}
              onChange={(event) =>
                setChoices(
                  group.choices.map((c) =>
                    c === choice
                      ? { ...c, name: { vi: event.target.value } }
                      : c,
                  ),
                )
              }
              className="min-w-0 flex-1"
            />
            <div className="relative w-32 shrink-0">
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground"
              >
                +
              </span>
              <Input
                aria-label={`Giá thêm của lựa chọn ${index + 1} (đồng)`}
                inputMode="numeric"
                placeholder="0"
                value={choice.price ? grouped(choice.price) : ""}
                onChange={(event) => {
                  const digits = event.target.value.replace(/\D/g, "");
                  const price = Math.min(Number(digits || 0), MAX_CHOICE_PRICE);
                  setChoices(
                    group.choices.map((c) =>
                      c === choice ? { ...c, price } : c,
                    ),
                  );
                }}
                className="pr-7 pl-7 text-right tabular-nums"
              />
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
              >
                ₫
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Bỏ lựa chọn ${index + 1}`}
              disabled={group.choices.length === 1}
              onClick={() =>
                setChoices(group.choices.filter((c) => c !== choice))
              }
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={group.choices.length >= MAX_CHOICES}
        onClick={() =>
          setChoices([
            ...group.choices,
            { id: newOptionId(), name: { vi: "" }, price: 0 },
          ])
        }
      >
        <Plus aria-hidden />
        Thêm lựa chọn
      </Button>
    </div>
  );
}

/** "15.000": the amount as it is typed in Vietnam. */
const grouped = (vnd: number) =>
  String(vnd).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
